import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";

export const COOKIE = "wm_auth";
const MAX_AGE = 60 * 60 * 24 * 365; // stay signed in for a year

/* ---------- auth ----------
 * The password is either fixed by the APP_PASSWORD env var, or (if that is unset) chosen by
 * whoever opens the app first. A chosen password is stored in the database as a salted scrypt hash,
 * together with a random secret used to sign the sign-in cookie. */
const AUTH_CACHE_MS = 5 * 60 * 1000;
let authCache = null; // { at, rec } – avoids one database read per request on warm instances

function envPassword() { return process.env.APP_PASSWORD || ""; }

async function authRecord(fresh) {
  if (envPassword()) return null;
  if (!fresh && authCache && authCache.rec && Date.now() - authCache.at < AUTH_CACHE_MS) return authCache.rec;
  const rec = await getAuth();
  authCache = { at: Date.now(), rec };
  return rec;
}
function hashPw(pw, salt) {
  return crypto.scryptSync(pw, Buffer.from(salt, "base64"), 32).toString("base64");
}
function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
// The cookie value is derived from the password (env) or the stored secret, so changing or
// resetting the password signs everyone out.
function tokenFor(rec) {
  const key = envPassword() || (rec && rec.secret);
  if (!key) return null;
  return crypto.createHmac("sha256", key).update("wedding-masterfile-session-v1").digest("base64url");
}

/** true when no password exists yet and the first visitor should choose one */
export async function needsSetup() {
  return !envPassword() && !(await authRecord(true));
}
export async function checkPassword(pw) {
  if (typeof pw !== "string") return false;
  if (envPassword()) return safeEqual(pw, envPassword());
  const rec = await authRecord(true);
  return !!rec && safeEqual(hashPw(pw, rec.salt), rec.hash);
}
/** Stores the first password. Returns false if someone already set one. */
export async function setupPassword(pw) {
  if (envPassword()) return false;
  const salt = crypto.randomBytes(16).toString("base64");
  const rec = { salt, hash: hashPw(pw, salt), secret: crypto.randomBytes(32).toString("base64url"), createdAt: new Date().toISOString() };
  const ok = await createAuth(rec);
  authCache = null;
  return ok;
}
export async function sessionCookie() {
  return `${COOKIE}=${tokenFor(await authRecord(true))}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;
}
export async function isAuthed(req) {
  const raw = req.headers.cookie || "";
  const m = raw.split(/;\s*/).find((c) => c.startsWith(COOKIE + "="));
  if (!m) return false;
  const tok = tokenFor(await authRecord(false));
  return !!tok && safeEqual(m.slice(COOKIE.length + 1), tok);
}

/* ---------- http helpers ---------- */
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}
export async function readJson(req) {
  if (req.body !== undefined) {
    if (typeof req.body === "string") return JSON.parse(req.body || "null");
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString("utf8") || "null");
    return req.body;
  }
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 2_000_000) throw new HttpError(413, "Too much data");
    chunks.push(c);
  }
  const s = Buffer.concat(chunks).toString("utf8");
  return s ? JSON.parse(s) : null;
}
export function handler(fn) {
  return async (req, res) => {
    try { await fn(req, res); }
    catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      send(res, e.status || 500, { error: e.message || "Server error" });
    }
  };
}

/* ---------- storage: Postgres (Neon via the Vercel Marketplace) ----------
 * Tables:
 *   wm_docs(id, data jsonb)   one row per planner section
 *   wm_meta(key, value)       'ver' = change counter (cheap polling), 'auth' = password record
 * Every query is a single statement, so each one is atomic on its own. */
let queryFn = null;   // (text, params) => Promise<rows>
let ready = null;     // schema creation, once per server instance

/** For tests: plug in another Postgres client. */
export function setQueryFn(fn) { queryFn = fn; ready = null; }

function rawQuery(text, params = []) {
  if (!queryFn) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new HttpError(500, "Storage is not configured – connect a Neon Postgres database to this Vercel project");
    const sql = neon(url);
    queryFn = (t, p) => sql.query(t, p);
  }
  return queryFn(text, params);
}
async function ensureSchema() {
  await rawQuery("CREATE TABLE IF NOT EXISTS wm_docs (id text PRIMARY KEY, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())");
  await rawQuery("CREATE TABLE IF NOT EXISTS wm_meta (key text PRIMARY KEY, value text NOT NULL)");
  await rawQuery("INSERT INTO wm_meta (key, value) VALUES ('ver', '0') ON CONFLICT (key) DO NOTHING");
}
export async function query(text, params) {
  if (!ready) ready = ensureSchema().catch((e) => { ready = null; throw e; });
  await ready;
  try { return await rawQuery(text, params); }
  catch (e) {
    if (e instanceof HttpError) throw e;
    console.error(e);
    throw new HttpError(502, "Database error – please try again");
  }
}

export async function getVer() {
  const rows = await query("SELECT value FROM wm_meta WHERE key = 'ver'");
  return Number(rows[0]?.value || 0);
}
export async function getAll() {
  const rows = await query(
    "SELECT (SELECT value FROM wm_meta WHERE key = 'ver') AS ver, " +
    "COALESCE((SELECT json_object_agg(id, data) FROM wm_docs), '{}'::json) AS docs");
  const docs = typeof rows[0].docs === "string" ? JSON.parse(rows[0].docs) : rows[0].docs;
  return { ver: Number(rows[0].ver || 0), docs: docs || {} };
}
/** Saves one section and bumps the change counter in the same statement; returns the new counter. */
export async function putDoc(id, data) {
  const rows = await query(
    "WITH d AS (INSERT INTO wm_docs (id, data, updated_at) VALUES ($1, $2::jsonb, now()) " +
    "ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()) " +
    "UPDATE wm_meta SET value = (value::bigint + 1)::text WHERE key = 'ver' RETURNING value",
    [id, JSON.stringify(data)]);
  return Number(rows[0].value);
}
async function getAuth() {
  const rows = await query("SELECT value FROM wm_meta WHERE key = 'auth'");
  return rows[0] ? JSON.parse(rows[0].value) : null;
}
/** Inserts the auth record only if none exists; returns true if this call created it. */
async function createAuth(rec) {
  const rows = await query(
    "INSERT INTO wm_meta (key, value) VALUES ('auth', $1) ON CONFLICT (key) DO NOTHING RETURNING key",
    [JSON.stringify(rec)]);
  return rows.length === 1;
}
