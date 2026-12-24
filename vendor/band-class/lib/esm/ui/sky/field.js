/**
 * Band Class — the Search Constellation's stars made ready to draw and to
 * point at: where each is, how bright and what colour, and the lines and
 * clouds of their groups. Pure.
 */
import { CLOUDS, SKY, joined, seededHash, starPlace, wordsOf } from '../../core';
import { hex, mix } from '../pixel';
import { PER_STAR } from './picture';
import { toScreen } from './view';
/** What stars look like, cool to warm. */
const TINTS = [[188, 208, 255], [225, 234, 255], [255, 252, 244], [255, 240, 214], [255, 214, 176]];
/** As many constellations' stars as make a figure and not a net. */
const MOST_POINTS = 9;
export function fieldOf(sky, stars) {
    const n = stars.id.length;
    const index = new Map(sky.groups.map((g, i) => [g.id, i]));
    const groupOfTopic = sky.topics.map((t) => (t.group ? (index.get(t.group) ?? -1) : -1));
    const colours = sky.groups.map((g, i) => hex(g.colour || CLOUDS[i % CLOUDS.length]));
    const at = new Float32Array(n * 2);
    const bright = new Float32Array(n);
    const group = new Int16Array(n);
    const data = new Float32Array(n * PER_STAR);
    const sizes = sky.groups.map(() => 0);
    const often = new Map();
    for (const t of stars.text)
        often.set(t, (often.get(t) ?? 0) + 1);
    const span = { from: stars.at[0] ?? 0, to: stars.at[n - 1] ?? 1 };
    const epoch = span.from;
    for (let i = 0; i < n; i++) {
        const topic = stars.topic[i];
        const g = topic < 0 ? -1 : groupOfTopic[topic];
        const near = stars.near[i] / 255;
        const [x, y] = starPlace(stars.id[i], near, g < 0 ? null : sky.topics[topic], g < 0 ? null : sky.groups[g]);
        at.set([x, y], i * 2);
        group[i] = g;
        if (g >= 0)
            sizes[g]++;
        const h = seededHash(stars.id[i], 21);
        const own = (h & 0xffff) / 0xffff;
        // Most are faint, as they are; what's asked again and again stands out.
        const b = g < 0 ? 0.05 + 0.2 * own ** 4 : 0.08 + 0.12 * near + 0.62 * own ** 9 + Math.min(0.3, Math.log2(often.get(stars.text[i])) * 0.08);
        bright[i] = Math.min(1, b);
        const tint = TINTS[(h >>> 16) % TINTS.length];
        const c = g < 0 ? tint : mix(tint, mix(colours[g], [255, 255, 255], 0.25), 0.5);
        data.set([x, y, c[0] / 255, c[1] / 255, c[2] / 255, bright[i], (stars.at[i] - epoch) / 86_400_000, ((h >>> 8) & 0xffff) / 0xffff], i * PER_STAR);
    }
    // A figure through the most typical star of each of its biggest topics.
    const inTopic = new Map();
    for (const t of stars.topic)
        inTopic.set(t, (inTopic.get(t) ?? 0) + 1);
    const points = sky.groups.map(() => []);
    for (const i of stars.anchors)
        if (group[i] >= 0)
            points[group[i]].push(i);
    const clouds = sky.groups.map((g, k) => {
        const chosen = points[k].sort((a, b) => inTopic.get(stars.topic[b]) - inTopic.get(stars.topic[a])).slice(0, MOST_POINTS);
        for (const i of chosen) {
            bright[i] = Math.max(bright[i], 0.72);
            data[i * PER_STAR + 5] = bright[i];
        }
        const spots = chosen.map((i) => [at[i * 2], at[i * 2 + 1]]);
        return { x: g.x, y: g.y, r: g.r, tilt: g.tilt, flat: g.flat, colour: colours[k], lines: joined(spots).flatMap(([a, b]) => [...spots[a], ...spots[b]]) };
    });
    return { stars, at, bright, group, drawn: { n, data, epoch }, clouds, sizes, span };
}
/** The first star that's not before `t` (they're in order). */
function firstAt(times, t) {
    let [a, b] = [0, times.length];
    while (a < b) {
        const m = (a + b) >> 1;
        if (times[m] < t)
            a = m + 1;
        else
            b = m;
    }
    return a;
}
/** The stars of a stretch of time: from one index to before another. */
export const within = (f, s) => [firstAt(f.stars.at, s.from), firstAt(f.stars.at, s.to + 1)];
/** The star nearest to a point in the picture, if it's within `reach` px; a bright one a little sooner. `found`: only those. */
export function starUnder(f, cam, box, px, py, reach, when, found) {
    const [from, to] = within(f, when);
    const [x, y] = [cam.x + (px - box.w / 2) / cam.z, cam.y + (py - box.h / 2) / cam.z];
    const far = reach / cam.z;
    let best = -1;
    let least = far;
    for (let i = from; i < to; i++) {
        const dx = f.at[i * 2] - x;
        if (dx > far || dx < -far || (found && !found[i]))
            continue;
        const d = Math.hypot(dx, f.at[i * 2 + 1] - y) * (1.15 - 0.45 * f.bright[i]);
        if (d < least) {
            least = d;
            best = i;
        }
    }
    return best;
}
/** The group a point in the picture is in (an index), or -1. */
export function groupUnder(sky, cam, box, px, py) {
    const [x, y] = [cam.x + (px - box.w / 2) / cam.z, cam.y + (py - box.h / 2) / cam.z];
    let best = -1;
    let least = 1.05;
    sky.groups.forEach((g, i) => {
        if (g.hidden)
            return;
        const d = Math.hypot(x - g.x, y - g.y) / g.r;
        if (d < least) {
            least = d;
            best = i;
        }
    });
    return best;
}
/** How each cloud glows: the more of what was looked for in this time is its, the brighter. */
export function glowOf(f, when) {
    const [from, to] = within(f, when);
    const n = f.sizes.map(() => 0);
    for (let i = from; i < to; i++)
        if (f.group[i] >= 0)
            n[f.group[i]]++;
    const most = Math.max(1, ...n);
    return n.map((x, i) => (f.sizes[i] ? 0.1 + 0.9 * Math.sqrt(x / most) : 0));
}
/** The stars whose words have all of these in them (each the beginning of a word), or null when nothing's asked. */
export function finding(f, ask) {
    const words = wordsOf(ask).split(' ').filter(Boolean);
    if (!words.length)
        return null;
    const found = new Float32Array(f.stars.id.length);
    const list = [];
    const seen = new Map();
    f.stars.text.forEach((text, i) => {
        let hit = seen.get(text);
        if (hit === undefined) {
            const plain = ` ${wordsOf(text)}`;
            seen.set(text, (hit = words.every((w) => plain.includes(` ${w}`))));
        }
        if (!hit)
            return;
        found[i] = 1;
        list.push(i);
    });
    return { found, list };
}
/** Which stars get their words beside them: the brightest in the picture, none over another. */
export function captions(f, cam, box, when, found, most, top = 0, bottom = box.h) {
    const [from, to] = within(f, when);
    const inView = [];
    const [hw, hh] = [box.w / 2 / cam.z, box.h / 2 / cam.z];
    for (let i = from; i < to; i++)
        if (Math.abs(f.at[i * 2] - cam.x) < hw && Math.abs(f.at[i * 2 + 1] - cam.y) < hh && (!found || found[i]))
            inView.push(i);
    inView.sort((a, b) => f.bright[b] - f.bright[a]);
    const taken = [];
    const out = [];
    for (const i of inView.slice(0, 400)) {
        const [x, y] = toScreen(cam, box, f.at[i * 2], f.at[i * 2 + 1]);
        const long = Math.min(34, f.stars.text[i].length) * 6.4 + 22;
        if (y < top || y > bottom || x + long > box.w || taken.some(([a, b, c]) => Math.abs(b - y) < 17 && x < a + c && a < x + long))
            continue;
        taken.push([x, y, long]);
        out.push(i);
        if (out.length >= most)
            break;
    }
    return out;
}
/** Stars in each month, for the strip along the bottom: `n` bars over the whole of it. */
export function tally(f, bars) {
    const out = new Array(bars).fill(0);
    const long = Math.max(1, f.span.to - f.span.from);
    for (const t of f.stars.at)
        out[Math.min(bars - 1, Math.floor(((t - f.span.from) / long) * bars))]++;
    return out;
}
/** Where to look to see all of these. */
export function around(f, list, box) {
    let [x0, y0, x1, y1] = [SKY.w, SKY.h, 0, 0];
    for (const i of list) {
        const [x, y] = [f.at[i * 2], f.at[i * 2 + 1]];
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.min(box.w / (x1 - x0 + 60), box.h / (y1 - y0 + 60)) * 0.8 };
}
