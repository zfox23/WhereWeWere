/**
 * Band Class art — the sun and the moon, and the shadows they throw. Each
 * room has an arc: the sun comes up on the left, crosses and goes down on
 * the right, and then the moon does the same. They're drawn every frame
 * behind whatever stands in front of the sky, so they can be anywhere.
 *
 * Shadows are worked out, not painted. In a picture in perspective, the
 * shadow of an upright thing lies along the line from the point on the
 * horizon under the sun through the thing's foot, and ends where the line
 * from the sun through its top meets that. So they swing round as the sun
 * crosses and stretch as it sinks. The sun is as good as endlessly far off, so
 * it's in the same direction from everything in the room, wherever that is and
 * wherever we look: each thing's shadow falls as if we stood in front of it.
 * Pure (no DOM).
 */
import { hex, lay, mix, shine } from '../pixel';
import { bayer, ramp } from './canvas';
/** The arc of a room with no sky of its own to say. */
export const ARC = { x0: 56, x1: 424, hz: 150, top: 112 };
const mod = (a, n) => ((a % n) + n) % n;
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => clamp(v) ** 2 * (3 - 2 * clamp(v));
/** The sun is up from a little before dawn to a little after dusk (steps either side of midday); the moon the rest of the time. */
const SUN_UP = 1.4;
/** What's in the sky at `hours` (0 dawn, 1 day, 2 dusk, 3 night, and round again). */
export function nowAt(hours, arc = ARC, r = 13) {
    const d = mod(hours - 1 + 2, 4) - 2;
    const sun = Math.abs(d) <= SUN_UP;
    const half = sun ? SUN_UP : 2 - SUN_UP;
    const u = ((sun ? d : mod(hours - 3 + 2, 4) - 2) + half) / (half * 2);
    // It starts and ends out of sight, below the horizon.
    const under = r * 1.6;
    const e = (arc.top + under) * Math.sin(Math.PI * u) - under;
    return { kind: sun ? 'sun' : 'moon', x: arc.x0 + (arc.x1 - arc.x0) * u, y: arc.hz - e, high: clamp(e / arc.top), a: smooth((e + under * 0.6) / 26), lean: 1 - 2 * u, seen: 1 };
}
/** An eclipse: how far the moon is from the middle of the sun, in their diameters (it comes in from the right), and how much of the light is gone, 0..1. */
export function eclipsed(n) {
    if (n.kind !== 'sun')
        return { aside: 9, dark: 0, total: 0 };
    // (Steps of the day from noon, as the light leans; the last third of one, on either side, sees it all.)
    const aside = (n.lean * SUN_UP) / 0.36;
    const dark = clamp(1 - Math.abs(aside));
    return { aside, dark: dark ** 1.5, total: smooth((0.13 - Math.abs(aside)) / 0.1) };
}
/** Where the sun or moon is touched, on a canvas of its own coordinates (null when it's down). */
export const bodyZone = (n, r) => {
    const reach = Math.max(r + 6, 16);
    return n.a > 0.1 ? { x: n.x - reach, y: n.y - reach, w: reach * 2, h: reach * 2 } : null;
};
const words = (p) => new Uint32Array(p.data.buffer);
export function newHeaven(p, arc, r) {
    const n = p.w * p.h;
    return { arc, r, bare: new Uint32Array(n), clouded: new Uint32Array(n), open: new Uint8Array(n) };
}
/** Remember part of the sky as painted so far: `bare` before its clouds go on, then with them. */
export function skyPainted(h, p, x, y, w, hh, bare) {
    const d = words(p);
    const [x0, x1] = [Math.max(0, Math.round(x + p.ox)), Math.min(p.w, Math.round(x + w + p.ox))];
    for (let j = Math.max(0, Math.round(y + p.oy)); j < Math.min(p.h, y + hh + p.oy); j++)
        for (let i = x0; i < x1; i++) {
            const k = j * p.w + i;
            if (bare)
                h.bare[k] = d[k];
            if (h.bare[k])
                h.clouded[k] = d[k];
        }
}
const apart = (a, b) => Math.abs((a & 255) - (b & 255)) + Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) + Math.abs(((a >> 16) & 255) - ((b >> 16) & 255));
/** With the sky painted (`w` across): how much shows through its clouds. */
export function findOpen(h, w) {
    const cloudy = (i) => h.bare[i] && h.clouded[i] !== h.bare[i];
    const round = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
    for (let i = 0; i < h.open.length; i++) {
        if (!h.bare[i])
            continue;
        // (A pixel of cloud by itself is the ragged edge of one: over the moon it would only look like a hole in it.)
        let near = 0;
        if (cloudy(i))
            for (const o of round)
                if (cloudy(i + o))
                    near++;
        h.open[i] = near < 2 ? 255 : 255 * (1 - 0.8 * Math.min(1, apart(h.clouded[i], h.bare[i]) / 130));
    }
}
/** Points over the face of the sun or moon, for telling how much of it can be seen. */
export const FACE = [-2, -1, 0, 1, 2].flatMap((b) => [-2, -1, 0, 1, 2].filter((a) => a * a + b * b <= 5).map((a) => [a / 2, b / 2]));
/** How far from its middle the sun or moon and its glow reach (px). */
export const bodyReach = (r) => ({ x: Math.round(r * 9) + 1, y: Math.round(r * 6) + 1 });
/** Each pixel of the sun's or moon's face is looked at in this many places each way. */
const FINE = 4;
/** Shades of the glow round it, from none to all. */
const SHADES = 20;
/**
 * Draw the sun or moon, and the glow round it, wherever there's sky: what
 * stands in front of it is laid over them after. It's where it is, not at the
 * nearest whole pixel: each one at its edge has as much of it as falls there, so
 * it floats over them where it would hop from one to the next.
 */
export function drawBody(p, h, n, world) {
    // (`p` shows a part of the world; the sky was painted for all of it.)
    const [dx, dy] = [world.ox - p.ox, world.oy - p.oy];
    const openAt = (x, y) => (x + dx >= 0 && x + dx < world.w && y + dy >= 0 && y + dy < world.h ? h.open[(y + dy) * world.w + x + dx] : 0);
    const sun = n.kind === 'sun';
    if (!sun && h.moonless)
        return;
    const cx = n.x + p.ox;
    const cy = n.y + p.oy;
    const d = p.data;
    const up = clamp(n.high / 0.6);
    const copper = h.copper && !sun;
    const col = sun ? h.own?.glow ?? mix([255, 150, 84], [255, 246, 208], up) : copper ? [200, 90, 60] : [120, 130, 220];
    const rx = h.r * (sun ? 9 - 4 * up : copper ? 3 : 4);
    const ry = h.r * (sun ? 6 - up : copper ? 3 : 4);
    const over = h.eclipse && sun ? eclipsed(n) : null;
    const a0 = (sun ? 0.85 : copper ? 0.4 : 0.55) * n.a * (over ? 1 - 0.9 * over.dark : 1);
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(p.h, cy + ry); y++)
        for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(p.w, cx + rx); x++) {
            const i = y * p.w + x;
            if (!openAt(x, y))
                continue;
            const q = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2);
            if (q >= 1)
                continue;
            const v = (1 - q) * (1 - q) * (0.6 + 0.4 * (1 - q)) * SHADES;
            const b = Math.floor(v);
            const f = ((v - b > bayer(x, y) ? b + 1 : b) / SHADES) * a0;
            if (p.glass)
                shine(d, i * 4, col[0] * f, col[1] * f, col[2] * f);
            else
                for (let k = 0; k < 3; k++)
                    d[i * 4 + k] += (255 - d[i * 4 + k]) * (col[k] / 255) * f;
        }
    const R = sun ? h.r * (over ? 1 : 1.25 - 0.4 * up) : h.r;
    const face = sun ? h.own?.face ?? mix([255, 226, 164], [255, 250, 224], up) : [0, 0, 0];
    const pale = ramp('#efe8d2');
    const [red, gold, spot] = [hex('#a8482c'), hex('#e08a54'), hex('#cfc5b4')];
    /** What colour it is, this far from its middle; null where it's (still) sky; and how much of that there is. */
    let some = 1;
    const at = (a, b) => {
        if (a * a + b * b > (R + 0.35) ** 2)
            return null;
        some = 1;
        if (over && (a - over.aside * 2 * R) ** 2 + (b + over.aside * 0.5 * R) ** 2 <= (R + 0.6) ** 2) {
            // The moon: only more sky, until it's all there is.
            if (over.total <= 0)
                return null;
            some = over.total;
            return [8, 12, 22];
        }
        if (copper)
            return mix(mix(red, gold, 0.5 + 0.5 * Math.sin(a * 0.7 + 2) * Math.cos(b * 0.6)), [255, 236, 214], Math.min(0.9, Math.max(0, (a - b) / 21 - 0.35) * 1.3));
        if (sun)
            return face;
        if (R > 8)
            for (const [u, v, q] of [[-5, -3, 3], [4, 5, 2], [3, -6, 1]])
                if ((a - u) ** 2 + (b - v) ** 2 <= (q + 0.35) ** 2)
                    return spot;
        const s = Math.round(R / 3);
        return (a + s * 0.8) ** 2 + (b + s * 0.6) ** 2 > (R + 0.35) ** 2 ? pale[1] : pale[2];
    };
    for (let y = Math.max(0, Math.floor(cy - R - 1)); y < Math.min(p.h, cy + R + 2); y++)
        for (let x = Math.max(0, Math.floor(cx - R - 1)); x < Math.min(p.w, cx + R + 2); x++) {
            const o = openAt(x, y) / 255;
            if (!o)
                continue;
            let [r, g, b, a] = [0, 0, 0, 0];
            for (let j = 0; j < FINE; j++)
                for (let i = 0; i < FINE; i++) {
                    const c = at(x - cx + (i + 0.5) / FINE - 0.5, y - cy + (j + 0.5) / FINE - 0.5);
                    if (!c)
                        continue;
                    r += c[0] * some;
                    g += c[1] * some;
                    b += c[2] * some;
                    a += some;
                }
            if (!a)
                continue;
            const k = (y * p.w + x) * 4;
            const v = (a / FINE ** 2) * o;
            if (p.glass)
                lay(d, k, r / a, g / a, b / a, v);
            else
                [r, g, b].forEach((q, n) => (d[k + n] += (q / a - d[k + n]) * v));
        }
}
/** The ground is down, from `y0` (at x): what's painted on `p` after this stands on it. */
export function layGround(p, hz, y0) {
    const n = p.w * p.h;
    const at = new Uint8Array(n);
    for (let x = 0; x < p.w; x++)
        for (let y = Math.max(0, Math.round(y0(x - p.ox) + p.oy)); y < p.h; y++)
            if (p.data[(y * p.w + x) * 4 + 3] === 255)
                at[y * p.w + x] = 1;
    return { hz, laid: words(p).slice(), at, uprights: [], broad: [], shade: new Uint8Array(n), still: new Uint8Array(n), key: '' };
}
/** Whether a colour is only another one in the shade (the patch painted under a thing's feet). */
function shaded(is, was) {
    const g = (was >> 8) & 255;
    if (g < 24 || was >>> 24 < 200)
        return false;
    const a = (g - ((is >> 8) & 255)) / (g - 8);
    if (a < 0.02 || a > 0.6)
        return false;
    return Math.abs((was & 255) * (1 - a) + 14 * a - (is & 255)) < 5 && Math.abs(((was >> 16) & 255) * (1 - a) + 28 * a - ((is >> 16) & 255)) < 5;
}
/** Wider than this it's part of the place, not a thing in it. */
const WIDEST = 190;
/** Find what has been stood on the ground since it was laid (`near`: and on the layer over it), each piece by itself. */
export function findUprights(g, fg, near) {
    const { w, h } = fg;
    const now = words(fg);
    const n = words(near);
    const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && g.at[y * w + x] > 0;
    for (const covered of [(i) => now[i] !== g.laid[i] && now[i] >>> 24 > 200 && !shaded(now[i], g.laid[i]), (i) => n[i] >>> 24 > 200]) {
        const part = new Int32Array(w * h);
        let id = 0;
        const stack = [];
        for (let s = 0; s < part.length; s++) {
            if (part[s] || !covered(s))
                continue;
            id++;
            const own = id;
            const mine = [];
            let [x0, y0, x1, y1] = [w, h, 0, 0];
            stack.push(s);
            part[s] = own;
            while (stack.length) {
                const i = stack.pop();
                mine.push(i);
                const x = i % w;
                const y = (i - x) / w;
                x0 = Math.min(x0, x);
                x1 = Math.max(x1, x);
                y0 = Math.min(y0, y);
                y1 = Math.max(y1, y);
                for (let b = -1; b <= 1; b++)
                    for (let a = -1; a <= 1; a++) {
                        const [u, v] = [x + a, y + b];
                        if (u < 0 || v < 0 || u >= w || v >= h)
                            continue;
                        const j = v * w + u;
                        if (!part[j] && covered(j)) {
                            part[j] = own;
                            stack.push(j);
                        }
                    }
            }
            const [pw, ph] = [x1 - x0 + 1, y1 - y0 + 1];
            // Lying flat (a rug, a track, a leaf), it's as good as ground.
            if (ph < 9 || ph < pw * 0.18)
                continue;
            for (const i of mine)
                if (g.at[i])
                    g.at[i] = 1 + 128;
            const foot = mine.find((i) => Math.floor(i / w) === y1) % w;
            if (y1 < h - 1 && ![0, 1, 2, 3].some((k) => at(foot, y1 + k)))
                continue;
            const bits = new Uint8Array(pw * ph);
            for (const i of mine)
                bits[(Math.floor(i / w) - y0) * pw + (i % w) - x0] = 1;
            const whole = pw <= WIDEST && y1 < h - 1;
            (whole ? g.uprights : g.broad).push({ x: x0, y: y0, w: pw, h: ph, foot: y1, solid: (x, y) => bits[(y - y0) * pw + x - x0] === 1 });
        }
    }
    for (let i = 0; i < g.at.length; i++)
        g.at[i] = g.at[i] === 1 ? 2 : g.at[i] ? 1 : 0;
}
/** Lay one upright's shadow into `shade`, as dark as `a` (0..1) at its foot. */
export function throwShadow(shade, w, h, u, sun, hz, a) {
    const e = hz - sun.y;
    const d = u.foot - hz;
    const sunX = u.x + u.w / 2 + sun.aside;
    if (e < 1 || d < 4 || a <= 0)
        return;
    for (let gy = u.foot; gy < h; gy++) {
        // On this row falls the shadow of what stands `up` above the foot, `t` times as far from under the sun.
        const t = (gy - hz) / d;
        const up = e * (1 - 1 / t);
        if (up > u.h)
            break;
        const sy = Math.round(u.foot - up);
        const from = Math.max(0, Math.floor(sunX + (u.x - sunX) * t));
        const to = Math.min(w - 1, Math.ceil(sunX + (u.x + u.w - sunX) * t));
        const dark = Math.round(255 * a * (1 - 0.5 * Math.min(1, up / 90)));
        for (let gx = from; gx <= to; gx++) {
            const sx = Math.round(sunX + (gx - sunX) / t);
            if (sx < u.x || sx >= u.x + u.w || !u.solid(sx, sy))
                continue;
            const i = gy * w + gx;
            if (shade[i] < dark)
                shade[i] = dark;
        }
    }
}
const darken = (p, i, k) => {
    const d = p.data;
    // (Shade is a little blue: more of what's behind keeps its blue.)
    if (p.glass)
        return lay(d, i * 4, 0, 7, 36, k);
    d[i * 4] *= 1 - k;
    d[i * 4 + 1] *= 1 - k * 0.94;
    d[i * 4 + 2] *= 1 - k * 0.7;
};
/** Whether there's ground under a foot. */
const standing = (g, w, h, x, y) => x >= 0 && x < w && [0, 1, 2, 3].some((k) => y + k < h && y + k >= 0 && g.at[(y + k) * w + x] > 0);
/** Everything standing in the room, and `who` (a sprite with its top-left at x, y and its foot `foot` down): their shadows, on `p`. */
export function drawShadows(p, c, who = [], still = true) {
    const g = c.ground;
    const key = `${Math.round(c.sun.aside * 2)}|${Math.round(c.sun.y * 2)}|${Math.round(c.a * 200)}`;
    if (key !== g.key) {
        g.key = key;
        g.still.fill(0);
        for (const u of g.uprights)
            throwShadow(g.still, c.w, c.h, u, c.sun, c.hz, c.a);
    }
    g.shade.set(g.still);
    if (!still) {
        // What stands still has its shadows elsewhere: only what `who` adds to them.
        for (const w of who)
            throwOn(p, c, w.px, w.x + c.dx, w.y + c.dy, w.foot);
        return;
    }
    for (const w of who)
        throwOn(null, c, w.px, w.x + c.dx, w.y + c.dy, w.foot);
    for (let y = Math.max(0, -c.dy); y < p.h && y + c.dy < c.h; y++)
        for (let x = Math.max(0, -c.dx); x < p.w && x + c.dx < c.w; x++) {
            const i = (y + c.dy) * c.w + x + c.dx;
            if (g.shade[i] && g.at[i] === 2)
                darken(p, y * p.w + x, g.shade[i] / 255);
        }
}
/** The shadows of what stands still, as last worked out, on a picture the size of the ground. */
export function drawStill(p, g) {
    for (let i = 0; i < g.still.length; i++)
        if (g.still[i] && g.at[i] === 2)
            darken(p, i, g.still[i] / 255);
}
/**
 * Shadows of sprites as they were last worked out, by the picture that throws
 * them (the poses of everyone who dances are kept, and few: see `figureFrame`)
 * and then by its place and the light. Each is every stretch of ground in it:
 * where it starts, how long it is, how dark.
 */
const thrown = new WeakMap();
/** This many places or hours for each picture, and then from the start again. */
const MOST_THROWN = 24;
/** Where the shadow of `q` falls, with its top-left at (x, y) of the ground and its foot `foot` down. */
function shadowOf(q, x, y, foot, { sun, hz, a, w, h }) {
    let mine = thrown.get(q);
    if (!mine)
        thrown.set(q, (mine = new Map()));
    const key = `${x}|${y}|${foot}|${sun.aside}|${sun.y}|${hz}|${a}|${w}|${h}`;
    const had = mine.get(key);
    if (had)
        return had;
    const out = [];
    // (As in `throwShadow`, but for what's kept.)
    const e = hz - sun.y;
    const base = y + foot;
    const d = base - hz;
    const high = Math.min(q.h, foot + 1);
    const sunX = x + q.w / 2 + sun.aside;
    if (e >= 1 && d >= 4 && a > 0)
        for (let gy = base; gy < h; gy++) {
            const t = (gy - hz) / d;
            const up = e * (1 - 1 / t);
            if (up > high)
                break;
            const sy = Math.round(base - up) - y;
            if (sy < 0 || sy >= q.h)
                continue;
            const from = Math.max(0, Math.floor(sunX + (x - sunX) * t));
            const to = Math.min(w - 1, Math.ceil(sunX + (x + q.w - sunX) * t));
            const dark = Math.round(255 * a * (1 - 0.5 * Math.min(1, up / 90)));
            let start = -1;
            for (let gx = from; gx <= to + 1; gx++) {
                const sx = Math.round(sunX + (gx - sunX) / t) - x;
                const solid = gx <= to && sx >= 0 && sx < q.w && q.data[(sy * q.w + sx) * 4 + 3] > 200;
                if (solid === start >= 0)
                    continue;
                if (solid)
                    start = gx;
                else {
                    out.push(gy * w + start, gx - start, dark);
                    start = -1;
                }
            }
        }
    if (mine.size >= MOST_THROWN)
        mine.clear();
    const runs = Int32Array.from(out);
    mine.set(key, runs);
    return runs;
}
/** One more, drawn while the room is moving: a sprite about to be put at (x, y) of the canvas. */
export function castSprite(p, q, x, y, foot) {
    const c = p.casting;
    if (!c)
        return;
    const [u, v] = [x + c.dx, y + c.dy];
    if (!standing(c.ground, c.w, c.h, u + (q.w >> 1), v + foot))
        return;
    throwOn(p, c, q, u, v, foot);
}
/** A sprite's shadow on the ground, where there isn't one as dark already; and straight onto the picture, if there's one given: as much of it as that shows. */
function throwOn(p, c, q, x, y, foot) {
    const { at, shade } = c.ground;
    const runs = shadowOf(q, x, y, foot, c);
    const [from, to, end] = p ? [Math.max(0, c.dx), Math.min(c.w, c.dx + p.w), Math.min(c.h, c.dy + p.h)] : [0, c.w, c.h];
    for (let n = 0; n < runs.length; n += 3) {
        const gy = Math.floor(runs[n] / c.w);
        if (gy >= end)
            break;
        const row = gy * c.w;
        const dark = runs[n + 2];
        const last = Math.min(row + to, runs[n] + runs[n + 1]);
        for (let i = Math.max(row + from, runs[n]); i < last; i++) {
            const was = shade[i];
            if (was >= dark)
                continue;
            shade[i] = dark;
            if (p && at[i] === 2)
                darken(p, (gy - c.dy) * p.w + i - row - c.dx, 1 - (1 - dark / 255) / (1 - was / 255));
        }
    }
}
