"use strict";
/** Small helpers for the routes. */
Object.defineProperty(exports, "__esModule", { value: true });
exports.sizeParam = exports.songParam = exports.param = exports.bodyOf = exports.route = exports.Refusal = void 0;
exports.ownId = ownId;
exports.sendBytes = sendBytes;
exports.sendMedia = sendMedia;
/** Something to tell the person who asked. */
class Refusal extends Error {
    status;
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
exports.Refusal = Refusal;
/** A route: what it returns is sent as JSON (nothing: 204, unless it has answered itself). */
const route = (what, work) => async (req, res) => {
    try {
        const out = await work(req, res);
        if (res.headersSent)
            return;
        if (out === undefined)
            res.status(204).end();
        else
            res.json(out);
    }
    catch (err) {
        if (res.headersSent)
            return void res.end();
        if (err instanceof Refusal)
            return void res.status(err.status).json({ error: err.message });
        console.error(`Band Class: error ${what}:`, err);
        res.status(500).json({ error: `Failed ${what}` });
    }
};
exports.route = route;
const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});
exports.bodyOf = bodyOf;
const param = (req, name) => String(req.params[name] ?? '');
exports.param = param;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** An id of ours from the address; anything else can't exist. */
function ownId(req, name) {
    const id = (0, exports.param)(req, name);
    if (!UUID.test(id))
        throw new Refusal(404, 'Not found');
    return id;
}
const songParam = (req) => {
    const key = req.query.song_key;
    if (typeof key !== 'string' || !key || key.length > 2000)
        throw new Refusal(400, 'song_key is required');
    return key;
};
exports.songParam = songParam;
const sizeParam = (req) => (req.query.size === 'large' ? 'large' : 'thumb');
exports.sizeParam = sizeParam;
/** Send bytes, or the part of them that's asked for: a browser can only move about in a song it can ask for parts of. */
function sendBytes(res, body) {
    res.set('Accept-Ranges', 'bytes');
    const parts = res.req.range(body.length);
    if (parts === -1)
        return void res.status(416).set('Content-Range', `bytes */${body.length}`).end();
    if (!Array.isArray(parts) || parts.type !== 'bytes' || parts.length !== 1)
        return void res.send(body);
    const [{ start, end }] = parts;
    res.status(206).set('Content-Range', `bytes ${start}-${end}/${body.length}`);
    // (Not `send`: it would hold the part up against what was kept of the whole.)
    res.set('Content-Length', String(end - start + 1)).end(res.req.method === 'HEAD' ? undefined : body.subarray(start, end + 1));
}
/**
 * Send a cover or a preview of somebody else's. Kept by the browser only for
 * a while: it stops being theirs to see when the invite (or link) does.
 */
function sendMedia(res, media) {
    if (!media)
        return void res.status(404).end();
    res.set('Cache-Control', 'private, max-age=3600');
    res.type(media.type);
    if ('file' in media)
        res.sendFile(media.file);
    else
        sendBytes(res, media.body);
}
