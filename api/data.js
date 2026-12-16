import { handler, send, readJson, isAuthed, tx, KEY_DOCS, KEY_VER, HttpError } from "./_lib.js";

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export default handler(async (req, res) => {
  if (!(await isAuthed(req))) throw new HttpError(401, "Not signed in");
  const url = new URL(req.url, "http://x");

  if (req.method === "GET") {
    // Cheap poll: if the client already has the latest version, only the counter is read.
    const known = url.searchParams.get("ver");
    if (known !== null && known !== "-1") {
      const [v] = await tx([["GET", KEY_VER]]);
      const ver = Number(v || 0);
      if (ver === Number(known)) return send(res, 200, { ver, changed: false });
    }
    const [v, flat] = await tx([["GET", KEY_VER], ["HGETALL", KEY_DOCS]]);
    const docs = {};
    for (let i = 0; i + 1 < (flat || []).length; i += 2) {
      try { docs[flat[i]] = JSON.parse(flat[i + 1]); } catch {}
    }
    return send(res, 200, { ver: Number(v || 0), changed: true, docs });
  }

  if (req.method === "PUT") {
    const id = url.searchParams.get("id") || "";
    if (!ID.test(id)) throw new HttpError(400, "Bad page id");
    const data = await readJson(req).catch(() => { throw new HttpError(400, "Invalid JSON"); });
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new HttpError(400, "Expected an object");
    const [, ver] = await tx([["HSET", KEY_DOCS, id, JSON.stringify(data)], ["INCR", KEY_VER]]);
    return send(res, 200, { ok: true, ver: Number(ver) });
  }

  throw new HttpError(405, "Method not allowed");
});
