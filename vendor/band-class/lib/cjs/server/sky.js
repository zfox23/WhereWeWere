"use strict";
/**
 * Band Class — someone's Search Constellation: what's kept of it, what its
 * page is given, and what they change. For its owner alone: nothing that
 * builds a view for anybody else (class.ts, camp.ts) may read any of this.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.forgetStars = exports.textHash = void 0;
exports.searchesOf = searchesOf;
exports.loadSky = loadSky;
exports.saveSky = saveSky;
exports.updateSky = updateSky;
exports.savePlaces = savePlaces;
exports.placesOf = placesOf;
exports.forgetSky = forgetSky;
exports.skyBackup = skyBackup;
exports.skyRestore = skyRestore;
exports.columns = columns;
exports.skyView = skyView;
exports.starView = starView;
exports.deleteStar = deleteStar;
exports.mountSkyRoutes = mountSkyRoutes;
const node_crypto_1 = require("node:crypto");
const node_util_1 = require("node:util");
const node_zlib_1 = require("node:zlib");
const core_1 = require("../core");
const http_1 = require("./http");
/** What a star is told apart by: the same words are the same thing, however they were typed. */
const textHash = (text) => (0, node_crypto_1.createHash)('md5').update((0, core_1.wordsOf)(text) || text.trim()).digest('hex');
exports.textHash = textHash;
function searchesOf(host) {
    if (!host.searches)
        throw new http_1.Refusal(404, 'Not found');
    return host.searches;
}
// --- kept ---------------------------------------------------------------------------------
async function loadSky(host, personId, db = host.db, lock = false) {
    const row = (await db.query(`SELECT sky, frame FROM band_skies WHERE person_id = $1${lock ? ' FOR UPDATE' : ''}`, [personId])).rows[0];
    const sky = row && (0, core_1.sanitizeSky)(row.sky);
    return sky ? { sky, frame: row.frame } : null;
}
async function saveSky(personId, sky, frame, db) {
    await db.query(`INSERT INTO band_skies (person_id, sky, frame) VALUES ($1, $2::jsonb, $3::jsonb)
     ON CONFLICT (person_id) DO UPDATE SET sky = EXCLUDED.sky, frame = EXCLUDED.frame, updated_at = NOW()`, [personId, JSON.stringify((0, core_1.sanitizeSky)(sky)), JSON.stringify(frame)]);
}
/** Change the sky under a row lock. */
async function updateSky(host, personId, change) {
    return host.db.transaction(async (db) => {
        const kept = await loadSky(host, personId, db, true);
        if (!kept)
            throw new http_1.Refusal(404, 'There’s no sky yet.');
        change(kept.sky);
        const sky = (0, core_1.sanitizeSky)(kept.sky);
        await db.query('UPDATE band_skies SET sky = $2::jsonb, updated_at = NOW() WHERE person_id = $1', [personId, JSON.stringify(sky)]);
        return sky;
    });
}
async function savePlaces(personId, placed, db) {
    for (let i = 0; i < placed.length; i += 5000) {
        const some = placed.slice(i, i + 5000);
        await db.query(`INSERT INTO band_sky_texts (person_id, hash, topic, near, fit)
       SELECT $1, h, t, n, f FROM unnest($2::text[], $3::smallint[], $4::real[], $5::real[]) AS x(h, t, n, f)
       ON CONFLICT (person_id, hash) DO UPDATE SET topic = EXCLUDED.topic, near = EXCLUDED.near, fit = EXCLUDED.fit`, [personId, some.map((p) => p.hash), some.map((p) => p.topic), some.map((p) => p.near), some.map((p) => p.fit)]);
    }
}
async function placesOf(personId, db) {
    const { rows } = await db.query('SELECT hash, topic, near, fit FROM band_sky_texts WHERE person_id = $1 AND topic IS NOT NULL', [personId]);
    return new Map(rows.map((r) => [r.hash, r]));
}
async function forgetSky(personId, db) {
    await db.query('DELETE FROM band_skies WHERE person_id = $1', [personId]);
    await db.query('DELETE FROM band_sky_texts WHERE person_id = $1', [personId]);
    recent.delete(personId);
}
// --- in and out of the app's backups -----------------------------------------------------------
/** The sky as it is, without what can be made again; null when there's none. */
async function skyBackup(host, personId) {
    const kept = await loadSky(host, personId);
    if (!kept)
        return null;
    return { ...kept, places: [...(await placesOf(personId, host.db)).values()].map((p) => [p.hash, p.topic, p.near, p.fit]) };
}
async function skyRestore(host, personId, raw, db = host.db) {
    const b = raw;
    const sky = (0, core_1.sanitizeSky)(b?.sky);
    const f = b?.frame;
    if (!sky || !f || typeof f.mean !== 'string' || !Array.isArray(f.centres) || !Array.isArray(f.anchors) || !f.groups || typeof f.loose !== 'number' || !Array.isArray(b.places))
        return;
    const placed = b.places.flatMap((p) => {
        if (!Array.isArray(p))
            return [];
        const [hash, topic, near, fit] = p;
        if (typeof hash !== 'string' || !/^[0-9a-f]{32}$/.test(hash) || !Number.isInteger(topic) || topic < -1 || topic >= sky.topics.length || !Number.isFinite(near) || !Number.isFinite(fit))
            return [];
        return [{ hash, topic, near, fit }];
    });
    await db.query('UPDATE band_sky_texts SET topic = NULL WHERE person_id = $1', [personId]);
    await saveSky(personId, sky, f, db);
    await savePlaces(personId, placed, db);
    recent.delete(personId);
}
// --- shown --------------------------------------------------------------------------------
/** Someone's stars for a minute or so, while they look at one after another. */
const recent = new Map();
async function starsOf(host, personId, fresh = false) {
    const had = recent.get(personId);
    if (!fresh && had && Date.now() - had.at < 60_000)
        return had.stars;
    const stars = (0, core_1.starsFrom)(await searchesOf(host).all(personId));
    recent.set(personId, { stars, at: Date.now() });
    setTimeout(() => {
        if ((recent.get(personId)?.at ?? 0) < Date.now() - 55_000)
            recent.delete(personId);
    }, 60_000).unref();
    return stars;
}
const forgetStars = (personId) => void recent.delete(personId);
exports.forgetStars = forgetStars;
/** The columns the page draws from. */
function columns(stars, places, sky, anchors) {
    const out = { id: [], text: [], at: [], topic: [], near: [], anchors: [] };
    const hidden = new Set(sky.groups.filter((g) => g.hidden).map((g) => g.id));
    /** The most typical there is of each topic, in case its own has been deleted. */
    const best = new Map();
    let waiting = 0;
    for (const s of stars) {
        const hash = (0, exports.textHash)(s.text);
        const p = places.get(hash);
        if (!p) {
            waiting++;
            continue;
        }
        const group = sky.topics[p.topic]?.group ?? null;
        if (group && hidden.has(group))
            continue;
        out.id.push(s.id);
        out.text.push(s.text);
        out.at.push(s.at);
        out.topic.push(group ? p.topic : -1);
        out.near.push(Math.round(p.near * 255));
        const fit = anchors[p.topic] === hash ? 2 : p.fit;
        if (group && fit > (best.get(p.topic)?.fit ?? -Infinity))
            best.set(p.topic, { at: out.id.length - 1, fit });
    }
    out.anchors = [...best.values()].map((b) => b.at).sort((a, b) => a - b);
    return { stars: out, waiting };
}
async function skyView(host, personId) {
    const searches = searchesOf(host);
    const [stars, kept, llm, embedder, job] = await Promise.all([
        starsOf(host, personId, true),
        loadSky(host, personId),
        searches.llm(personId),
        searches.embedder(personId),
        searches.activeSky(personId),
    ]);
    const makers = {
        llm: llm && { name: llm.name, where: llm.where, cloud: llm.cloud },
        embeddings: embedder && { name: embedder.name, where: embedder.where, cloud: embedder.cloud },
    };
    if (!kept)
        return { total: stars.length, sky: null, stars: null, waiting: 0, makers, job_id: job };
    const { stars: shown, waiting } = columns(stars, await placesOf(personId, host.db), kept.sky, kept.frame.anchors);
    const hidden = new Set(kept.sky.groups.filter((g) => g.hidden).map((g) => g.id));
    const remarks = Object.fromEntries(Object.entries(kept.sky.remarks).map(([id, said]) => [id, { ...said, lines: said.lines.filter((l) => !l.group || !hidden.has(l.group)) }]));
    return { total: stars.length, sky: { ...kept.sky, remarks }, stars: shown, waiting, makers, job_id: job };
}
/** Pages opened this long after a search are taken to be from it, unless something else was looked for first. */
const SOON_MS = 15 * 60_000;
const OTHERS = 12;
const pagesAfter = async (host, personId, stars, i) => {
    const next = stars.slice(i + 1).find((s) => s.steps[0].at > stars[i].at);
    return searchesOf(host).pages(personId, stars[i].steps[0].at, Math.min(stars[i].at + SOON_MS, next?.steps[0].at ?? Infinity));
};
async function findStar(host, personId, id, fresh = false) {
    const stars = await starsOf(host, personId, fresh);
    const i = stars.findIndex((s) => s.id === id);
    if (i < 0)
        throw new http_1.Refusal(404, 'That star is gone. Open the page again to see the sky as it is.');
    return { stars, i };
}
async function starView(host, personId, id) {
    const { stars, i } = await findStar(host, personId, id);
    const star = stars[i];
    const hash = (0, exports.textHash)(star.text);
    const others = stars.filter((s) => s !== star && (0, exports.textHash)(s.text) === hash).reverse();
    const [about, pages, kept, places] = await Promise.all([
        searchesOf(host).about(personId, [...star.steps, ...others.slice(0, OTHERS)].map((s) => s.id)),
        pagesAfter(host, personId, stars, i),
        loadSky(host, personId),
        host.db.query('SELECT topic FROM band_sky_texts WHERE person_id = $1 AND hash = $2', [personId, hash]),
    ]);
    const known = new Map(about.map((a) => [a.id, a]));
    const here = known.get(star.id);
    if (!here)
        throw new http_1.Refusal(404, 'That star is gone. Open the page again to see the sky as it is.');
    return {
        id,
        text: star.text,
        at: star.at,
        day: here.day,
        time: here.time,
        steps: star.steps.slice(0, -1).map((s) => ({ text: s.text, at: s.at })),
        places: [...new Set(star.steps.flatMap((s) => known.get(s.id)?.places ?? []))],
        group: kept?.sky.topics[places.rows[0]?.topic]?.group ?? null,
        pages: pages.map(({ title, url, at, ad }) => ({ title, url, at, ad })),
        others: others.slice(0, OTHERS).flatMap((s) => (known.has(s.id) ? [{ id: s.id, day: known.get(s.id).day }] : [])),
        others_total: others.length,
    };
}
/** Delete what a star is made of for good: every step of it and, if asked, the pages opened from it. */
async function deleteStar(host, personId, id, pages) {
    const { stars, i } = await findStar(host, personId, id, true);
    const star = stars[i];
    const opened = pages ? await pagesAfter(host, personId, stars, i) : [];
    await searchesOf(host).remove(personId, [...star.steps, ...opened].map((s) => s.id));
    recent.delete(personId);
    const hash = (0, exports.textHash)(star.text);
    if (!stars.some((s) => s !== star && (0, exports.textHash)(s.text) === hash))
        await host.db.query('DELETE FROM band_sky_texts WHERE person_id = $1 AND hash = $2', [personId, hash]);
    // Nobody goes on talking about it.
    const words = (0, core_1.wordsOf)(star.text);
    if (words && (await loadSky(host, personId)))
        await updateSky(host, personId, (s) => {
            for (const said of Object.values(s.remarks))
                said.lines = said.lines.filter((l) => !` ${(0, core_1.wordsOf)(l.text)} `.includes(` ${words} `));
        });
}
// --- asked for --------------------------------------------------------------------------------
const zipped = (0, node_util_1.promisify)(node_zlib_1.gzip);
/**
 *   GET    /sky               the sky (SkyView)
 *   POST   /sky/draw          { fresh? } -> { job }: draw it, or put new stars in it; `fresh`: start over
 *   PATCH  /sky/groups/:id    { name?, colour?, hidden? } -> the group
 *   GET    /sky/stars/:id     one star (StarView)
 *   DELETE /sky/stars/:id     ?pages=1: with the pages opened from it. For good.
 */
function mountSkyRoutes(router, host) {
    if (!host.searches)
        return;
    router.get('/sky', (0, http_1.route)('loading your sky', async (req, res) => {
        const view = await skyView(host, host.userId(req));
        // Tens of thousands of stars are megabytes of text.
        if (!view.stars || !/\bgzip\b/.test(String(req.headers['accept-encoding'] ?? '')))
            return view;
        res.set({ 'Content-Encoding': 'gzip', 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', Vary: 'Accept-Encoding' });
        res.end(await zipped(JSON.stringify(view), { level: 4 }));
    }));
    router.post('/sky/draw', (0, http_1.route)('starting to draw the sky', async (req, res) => {
        const me = host.userId(req);
        const searches = searchesOf(host);
        if (!(await searches.embedder(me)))
            throw new http_1.Refusal(400, 'Set up an embedding model first.');
        if (!(await searches.llm(me)))
            throw new http_1.Refusal(400, 'Set up the LLM first.');
        const result = await searches.startSky(me, { fresh: (0, http_1.bodyOf)(req).fresh === true });
        if ('conflict' in result)
            return void res.status(409).json({ error: 'The sky is already being drawn.', job_id: result.conflict });
        res.status(202).json({ job: result.job });
    }));
    router.patch('/sky/groups/:id', (0, http_1.route)('changing the group', async (req) => {
        const id = (0, http_1.param)(req, 'id');
        const b = (0, http_1.bodyOf)(req);
        const sky = await updateSky(host, host.userId(req), (s) => {
            const g = s.groups.find((x) => x.id === id);
            if (!g)
                throw new http_1.Refusal(404, 'No such group');
            const name = (0, core_1.cleanText)(b.name, core_1.GROUP_NAME);
            if (name && name !== g.name) {
                // Whoever calls it by its old name doesn't, any more.
                const old = g.name.toLowerCase();
                for (const said of Object.values(s.remarks))
                    said.lines = said.lines.filter((l) => !l.text.toLowerCase().includes(old));
                g.name = name;
            }
            if ((0, core_1.isColour)(b.colour))
                g.colour = b.colour;
            if (typeof b.hidden === 'boolean')
                g.hidden = b.hidden;
        });
        return sky.groups.find((g) => g.id === id);
    }));
    router.get('/sky/stars/:id', (0, http_1.route)('loading the star', (req) => starView(host, host.userId(req), (0, http_1.param)(req, 'id'))));
    router.delete('/sky/stars/:id', (0, http_1.route)('deleting the search', (req) => deleteStar(host, host.userId(req), (0, http_1.param)(req, 'id'), req.query.pages === '1')));
}
