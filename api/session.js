import { handler, send, isAuthed, needsSetup } from "./_lib.js";

export default handler(async (req, res) => {
  if (await isAuthed(req)) return send(res, 200, { authed: true });
  send(res, 401, { authed: false, needsSetup: await needsSetup() });
});
