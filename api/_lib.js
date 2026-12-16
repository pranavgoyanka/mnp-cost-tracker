import crypto from "node:crypto";

export const COOKIE = "wm_auth";
const MAX_AGE = 60 * 60 * 24 * 365; // stay signed in for a year

/* ---------- auth ----------
 * The password is either fixed by the APP_PASSWORD env var, or (if that is unset) chosen by
 * whoever opens the app first. A chosen password is stored in Redis as a salted scrypt hash,
 * together with a random secret used to sign the sign-in cookie. */
const AUTH_CACHE_MS = 5 * 60 * 1000;
let authCache = null; // { at, rec } – avoids one Redis read per request on warm instances

function envPassword() { return process.env.APP_PASSWORD || ""; }

async function authRecord(fresh) {
  if (envPassword()) return null;
  if (!fresh && authCache && authCache.rec && Date.now() - authCache.at < AUTH_CACHE_MS) return authCache.rec;
  const [raw] = await tx([["GET", KEY_AUTH]]);
  const rec = raw ? JSON.parse(raw) : null;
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
  const [ok] = await tx([["SET", KEY_AUTH, JSON.stringify(rec), "NX"]]);
  authCache = null;
  return ok === "OK";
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

/* ---------- storage: Upstash Redis REST API (Vercel Marketplace) ---------- */
const memory = { hash: {}, ver: 0, kv: {} }; // only used for local testing (WM_MEMORY_STORE=1)

function redisConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const tok = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && tok) return { url: url.replace(/\/$/, ""), tok };
  if (process.env.WM_MEMORY_STORE === "1") return null;
  throw new HttpError(500, "Storage is not configured – connect an Upstash Redis database to this Vercel project");
}

// Runs commands atomically (MULTI/EXEC); returns an array of results.
export async function tx(cmds) {
  const cfg = redisConfig();
  if (!cfg) return cmds.map(memoryCmd);
  const r = await fetch(cfg.url + "/multi-exec", {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.tok}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
  });
  const body = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(body)) throw new HttpError(502, "Storage error: " + ((body && body.error) || r.status));
  return body.map((x) => { if (x.error) throw new HttpError(502, "Storage error: " + x.error); return x.result; });
}
function memoryCmd([cmd, ...a]) {
  switch (cmd) {
    case "GET": return a[0] === KEY_VER ? String(memory.ver) : (memory.kv[a[0]] ?? null);
    case "SET": if (a[2] === "NX" && a[0] in memory.kv) return null; memory.kv[a[0]] = a[1]; return "OK";
    case "INCR": return ++memory.ver;
    case "HSET": memory.hash[a[1]] = a[2]; return 1;
    case "HGETALL": return Object.entries(memory.hash).flat();
  }
  throw new Error("unsupported " + cmd);
}

export const KEY_DOCS = "wm2:docs";
export const KEY_VER = "wm2:ver";
export const KEY_AUTH = "wm2:auth";
