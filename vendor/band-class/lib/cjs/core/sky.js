"use strict";
/**
 * Band Class — the Search Constellation: a sky in which each star is
 * something its person once searched for. Only they ever see it: it isn't
 * part of the class, so no visitor, link, camp or exported copy has it.
 *
 * Searches typed in steps are one star. Stars belong to groups, each in its
 * own part of the sky: the more a search is what its group is about, the
 * nearer it is to the middle; the least like it are out in the cloud at its
 * edge. A star's place comes from its own id, so nothing moves when others
 * come or go. Those that fit nowhere are scattered between.
 *
 * Pure: shapes, merging, and where everything is.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.GROUP_NAME = exports.isColour = exports.CLOUDS = exports.STEP_MS = exports.wordsOf = exports.SKY = void 0;
exports.rewords = rewords;
exports.starsFrom = starsFrom;
exports.layOut = layOut;
exports.starPlace = starPlace;
exports.joined = joined;
exports.sanitizeSky = sanitizeSky;
const hash_1 = require("./hash");
const state_1 = require("./state");
/** The sky, in its own units: y goes down, and the hill hides what's below about 780 until one looks up. */
exports.SKY = { w: 1600, h: 1000 };
/** However it was typed. */
const wordsOf = (s) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
exports.wordsOf = wordsOf;
/** Words that say nothing about what's being looked for. */
const EMPTY = new Set('a an and are as at be best by can do does for from how i in is it my near of on or the to vs was what when where which who why with you your me'.split(' '));
const tellingWords = (s) => new Set(s.split(' ').filter((w) => w && !EMPTY.has(w)));
/** Whether two words or phrases are at most `most` letters apart. */
function within(a, b, most) {
    if (Math.abs(a.length - b.length) > most)
        return false;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        let least = i;
        for (let j = 1; j <= b.length; j++) {
            next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            least = Math.min(least, next[j]);
        }
        if (least > most)
            return false;
        row = next;
    }
    return row[b.length] <= most;
}
/** Whether the second is the first typed on, corrected, or put another way. (Both as `wordsOf` has them.) */
function rewords(a, b) {
    if (!a || !b)
        return false;
    if (a === b)
        return true;
    const [short, long] = a.length <= b.length ? [a, b] : [b, a];
    if (short.length >= 2 && long.startsWith(short))
        return true;
    if (long.length <= 60 && short.length >= 5 && within(a, b, short.length >= 10 ? 2 : 1))
        return true;
    const [x, y] = [tellingWords(a), tellingWords(b)];
    const shared = [...x].filter((w) => y.has(w)).length;
    return shared >= 2 && shared / Math.min(x.size, y.size) >= 0.6;
}
/** How soon a search has to follow another to be the same one, still being typed. */
exports.STEP_MS = 10 * 60_000;
/** `searches` oldest first; so are the stars, by their last step. */
function starsFrom(searches) {
    const stars = [];
    /** Those that might still be being typed (two things are sometimes looked for at once), with their words. */
    let open = [];
    for (const s of searches) {
        const plain = (0, exports.wordsOf)(s.text) || s.text.trim();
        if (!plain)
            continue;
        open = open.filter((o) => s.at - o.star.at <= exports.STEP_MS).slice(-3);
        const same = [...open].reverse().find((o) => rewords(o.plain, plain));
        if (same) {
            same.star.steps.push(s);
            Object.assign(same.star, { id: s.id, text: s.text, at: s.at });
            same.plain = plain;
            open = [...open.filter((o) => o !== same), same];
        }
        else {
            const star = { id: s.id, text: s.text, at: s.at, steps: [s] };
            stars.push(star);
            open.push({ star, plain });
        }
    }
    return stars.sort((a, b) => a.at - b.at);
}
/** Colours for the clouds, told apart as well as two dozen can be; neighbours in the list are far apart. */
exports.CLOUDS = [
    '#e0688f', '#4fb3a9', '#d9a441', '#7a7be0', '#7fb85a', '#c267c9', '#4f97d8', '#e08a56',
    '#58bd86', '#a86fe0', '#c9b84c', '#e06a6a', '#53bfd1', '#d978b4', '#92a94a', '#6a8ce8',
    '#cf8b7a', '#45a88f', '#b48ad9', '#d8b06a', '#e57f73', '#5fa6c4', '#a9c06a', '#c4709a',
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Cut to fit, without half a character at the end. */
const tidy = (v, most) => (0, state_1.cleanText)(v, most).replace(/\p{Surrogate}/gu, '');
const num = (v, a, b, or) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : or);
const isColour = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
exports.isColour = isColour;
/** A number from 0 to 1 of `id`'s own; another for each `n`. */
const own = (id, n) => ((0, hash_1.seededHash)(id, n) >>> 0) / 2 ** 32;
/** Where groups of these sizes go: spread over the sky, apart from each other, clear of its edges and the hill. */
function layOut(sizes, seed) {
    const [left, right, top, bottom] = [70, exports.SKY.w - 70, 70, 760];
    const area = (right - left) * (bottom - top);
    const all = sizes.reduce((a, b) => a + Math.sqrt(b), 0) || 1;
    const at = (i, n) => own(`${seed}|${i}`, n);
    // By the square root, softened: a big one is seen to be big, and a small one is still somewhere to go.
    const groups = sizes.map((size, i) => ({
        x: left + at(i, 1) * (right - left),
        y: top + at(i, 2) * (bottom - top),
        r: clamp(Math.sqrt((0.92 * area * Math.sqrt(size)) / all / Math.PI), 56, 215),
        tilt: at(i, 3) * Math.PI,
        flat: 0.68 + at(i, 4) * 0.27,
    }));
    for (let round = 0; round < 600; round++) {
        const push = 0.5 * (1 - round / 900);
        for (let i = 0; i < groups.length; i++) {
            const a = groups[i];
            for (let j = i + 1; j < groups.length; j++) {
                const b = groups[j];
                const [dx, dy] = [b.x - a.x || at(i, 5) - 0.5, b.y - a.y || at(j, 5) - 0.5];
                const d = Math.hypot(dx, dy);
                // (Their edges run into each other: it's one sky.)
                const over = (a.r + b.r) * 0.92 - d;
                if (over <= 0)
                    continue;
                const k = (over * push * 0.5) / d;
                a.x -= dx * k;
                a.y -= dy * k;
                b.x += dx * k;
                b.y += dy * k;
            }
        }
        for (const g of groups) {
            g.x = clamp(g.x, left + g.r * 0.7, right - g.r * 0.7);
            g.y = clamp(g.y, top + g.r * 0.6, bottom - g.r * 0.6);
        }
    }
    return groups;
}
/** Something like a bell curve, -1 to 1. */
const bell = (a, b, c) => ((a + b + c) / 3 - 0.5) * 2;
/** Where a star is. `near`: from 0, the least like its group, to 1, the most; `group` null for one that fits nowhere. */
function starPlace(id, near, topic, group) {
    const [a, b, c, d, e] = [own(id, 11), own(id, 12), own(id, 13), own(id, 14), own(id, 15)];
    if (!group || !topic)
        return [a * exports.SKY.w, b * exports.SKY.h * 0.92];
    const off = 1 - clamp(near, 0, 1);
    // Those at the edge trail off into the dark, some a good way.
    const out = group.r * (0.02 + 0.8 * off ** 0.72 + bell(a, b, c) * 0.12 + (off > 0.6 ? d ** 3 * 0.62 * (off - 0.6) * 2.5 : 0));
    const round = topic.angle + bell(c, d, e) * (topic.spread * 0.9 + 0.35 + (1 - off) * 1.4);
    const [u, v] = [Math.cos(round) * out, Math.sin(round) * out * group.flat];
    const [cos, sin] = [Math.cos(group.tilt), Math.sin(group.tilt)];
    return [group.x + u * cos - v * sin, group.y + u * sin + v * cos];
}
/** The lines of a constellation: the shortest that join every point to the others. */
function joined(points) {
    const lines = [];
    if (points.length < 2)
        return lines;
    const far = points.map(() => ({ d: Infinity, from: 0 }));
    const left = new Set(points.keys());
    let at = 0;
    left.delete(0);
    while (left.size) {
        let best = -1;
        for (const i of left) {
            const d = Math.hypot(points[i][0] - points[at][0], points[i][1] - points[at][1]);
            if (d < far[i].d)
                far[i] = { d, from: at };
            if (best < 0 || far[i].d < far[best].d)
                best = i;
        }
        lines.push([far[best].from, best]);
        left.delete(best);
        at = best;
    }
    return lines;
}
// --- reading it back --------------------------------------------------------------------
exports.GROUP_NAME = 40;
const MOST_GROUPS = 40;
const MOST_TOPICS = 400;
/** A sky from the database, a backup or a hopeful caller; null when there's none in it. */
function sanitizeSky(raw) {
    const s = raw;
    if (!s || typeof s !== 'object' || !Array.isArray(s.groups) || !Array.isArray(s.topics))
        return null;
    const groups = s.groups.slice(0, MOST_GROUPS).flatMap((g, i) => {
        if (!g || typeof g !== 'object' || typeof g.id !== 'string' || !/^[a-z0-9-]{1,40}$/i.test(g.id))
            return [];
        return [{
                id: g.id,
                name: tidy(g.name, exports.GROUP_NAME) || `Group ${i + 1}`,
                about: tidy(g.about, 240),
                colour: (0, exports.isColour)(g.colour) ? g.colour.toLowerCase() : exports.CLOUDS[i % exports.CLOUDS.length],
                hidden: g.hidden === true,
                x: num(g.x, 0, exports.SKY.w, exports.SKY.w / 2),
                y: num(g.y, 0, exports.SKY.h, exports.SKY.h / 3),
                r: num(g.r, 10, 400, 90),
                tilt: num(g.tilt, -7, 7, 0),
                flat: num(g.flat, 0.3, 1, 0.8),
            }];
    });
    const known = new Set(groups.map((g) => g.id));
    if (!groups.length || known.size !== groups.length)
        return null;
    const topics = s.topics.slice(0, MOST_TOPICS).map((t) => ({
        group: typeof t?.group === 'string' && known.has(t.group) ? t.group : null,
        angle: num(t?.angle, -10, 10, 0),
        spread: num(t?.spread, 0, 7, 1),
    }));
    const remarks = {};
    if (s.remarks && typeof s.remarks === 'object')
        for (const [id, said] of Object.entries(s.remarks).slice(0, 80)) {
            const lines = (Array.isArray(said?.lines) ? said.lines : []).slice(0, 12).flatMap((l) => {
                const text = tidy(l?.text, 200);
                return text ? [{ text, group: typeof l.group === 'string' && known.has(l.group) ? l.group : null }] : [];
            });
            if (lines.length)
                remarks[id] = { name: tidy(said.name, 80), lines };
        }
    return {
        made_at: typeof s.made_at === 'string' && !Number.isNaN(Date.parse(s.made_at)) ? s.made_at : new Date(0).toISOString(),
        model: tidy(s.model, 200),
        groups,
        topics,
        remarks,
    };
}
