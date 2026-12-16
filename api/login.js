import { handler, send, readJson, checkPassword, sessionCookie, HttpError } from "./_lib.js";

export default handler(async (req, res) => {
  if (req.method !== "POST") throw new HttpError(405, "Method not allowed");
  const body = await readJson(req).catch(() => null);
  if (!(await checkPassword(body && body.password))) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    throw new HttpError(401, "Wrong password");
  }
  send(res, 200, { ok: true }, { "Set-Cookie": await sessionCookie() });
});
