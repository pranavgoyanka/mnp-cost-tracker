import { handler, send, readJson, isAuthed, getVer, getAll, putDoc, HttpError } from "./_lib.js";

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export default handler(async (req, res) => {
  if (!(await isAuthed(req))) throw new HttpError(401, "Not signed in");
  const url = new URL(req.url, "http://x");

  if (req.method === "GET") {
    // Cheap poll: if the client already has the latest version, only the counter is read.
    const known = url.searchParams.get("ver");
    if (known !== null && known !== "-1") {
      const ver = await getVer();
      if (ver === Number(known)) return send(res, 200, { ver, changed: false });
    }
    const { ver, docs } = await getAll();
    return send(res, 200, { ver, changed: true, docs });
  }

  if (req.method === "PUT") {
    const id = url.searchParams.get("id") || "";
    if (!ID.test(id)) throw new HttpError(400, "Bad page id");
    const data = await readJson(req).catch(() => { throw new HttpError(400, "Invalid JSON"); });
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new HttpError(400, "Expected an object");
    const ver = await putDoc(id, data);
    return send(res, 200, { ok: true, ver });
  }

  throw new HttpError(405, "Method not allowed");
});
