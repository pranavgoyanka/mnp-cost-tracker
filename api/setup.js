import { handler, send, readJson, setupPassword, sessionCookie, HttpError } from "./_lib.js";

const MIN = 6;

export default handler(async (req, res) => {
  if (req.method !== "POST") throw new HttpError(405, "Method not allowed");
  const body = await readJson(req).catch(() => null);
  const pw = body && body.password;
  if (typeof pw !== "string" || pw.length < MIN) throw new HttpError(400, `Use at least ${MIN} characters`);
  if (pw.length > 200) throw new HttpError(400, "That password is too long");
  if (!(await setupPassword(pw))) throw new HttpError(409, "A password has already been set – please sign in");
  send(res, 200, { ok: true }, { "Set-Cookie": await sessionCookie() });
});
