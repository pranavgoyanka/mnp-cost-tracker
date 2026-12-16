import crypto from "node:crypto";

export const COOKIE = "wm_auth";
const MAX_AGE = 60 * 60 * 24 * 365; // stay signed in for a year

/* ---------- auth ---------- */
function password() {
  const pw = process.env.APP_PASSWORD;
  if (!pw) throw new HttpError(500, "APP_PASSWORD is not set on the server");
  return pw;
}
// The session token is derived from the password, so changing APP_PASSWORD signs everyone out.
function token() {
  return crypto.createHmac("sha256", password()).update("wedding-masterfile-session-v1").digest("base64url");
}
function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
export function checkPassword(pw) {
  return typeof pw === "string" && safeEqual(pw, password());
}
export function sessionCookie() {
  return `${COOKIE}=${token()}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;
}
export function isAuthed(req) {
  const raw = req.headers.cookie || "";
  const m = raw.split(/;\s*/).find((c) => c.startsWith(COOKIE + "="));
  return !!m && safeEqual(m.slice(COOKIE.length + 1), token());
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
const memory = { hash: {}, ver: 0 }; // only used for local testing (WM_MEMORY_STORE=1)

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
    case "GET": return a[0] === KEY_VER ? String(memory.ver) : null;
    case "INCR": return ++memory.ver;
    case "HSET": memory.hash[a[1]] = a[2]; return 1;
    case "HGETALL": return Object.entries(memory.hash).flat();
  }
  throw new Error("unsupported " + cmd);
}

export const KEY_DOCS = "wm2:docs";
export const KEY_VER = "wm2:ver";
