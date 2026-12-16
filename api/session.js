import { handler, send, isAuthed } from "./_lib.js";

export default handler(async (req, res) => {
  send(res, isAuthed(req) ? 200 : 401, { authed: isAuthed(req) });
});
