/**
 * Band Class art — crepuscular rays: sunlight (or moonlight) seen on the haze
 * between us and things, with the shadows of whatever is in its way.
 *
 * Worked out, not painted. Follow the air from our eye to what's seen at some
 * point of the picture: each bit of it is lit if nothing stands between it and
 * the sun. The sun is endlessly far off, so in the picture the way to it is a
 * straight line to where the sun is; a bit of air `z` away is in the shadow of
 * something `Z` away (z < Z) if that something is at z / Z of the way out from
 * the sun to it. So a ridge the sun has gone behind lets light over its top and
 * through its gaps and none across its face, clouds and trees comb it into
 * shafts, and a shaft goes behind what's nearer than it and stops at what it
 * reaches. How far off things are is what they already say by how fast they
 * slide (`distance`), and by where on the ground they stand.
 *
 * It's soft, so it's worked out on a coarse grid and filled in between; what it
 * stops at is cut to the pixel. Pure (no DOM).
 */
import { mix, shine } from '../pixel';
import { bayer } from './canvas';
/** The grid's step (px). */
export const CELL = 6;
/** Along each line of sight, this many bits of air are asked after. */
const BITS = 20;
/** How far from the sun rays can still be seen, at most (px). */
const REACH = 520;
/** What gets through `px`: `solid` says how much of a pixel (by its place in the data) is in the way, 0 to 255. */
export function blocker(px, z, under, solid) {
    const [w, h] = [Math.ceil(px.w / CELL), Math.ceil(px.h / CELL)];
    const through = new Uint8Array(w * h);
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            let sum = 0;
            let n = 0;
            for (let y = j * CELL; y < Math.min(px.h, (j + 1) * CELL); y++)
                for (let x = i * CELL; x < Math.min(px.w, (i + 1) * CELL); x++, n++)
                    sum += solid(y * px.w + x);
            through[j * w + i] = 255 - sum / n;
        }
    return { w, h, through, ox: px.ox, oy: px.oy, z, under };
}
/** It's in the light's way too. */
export function flying({ x, y, r, rate }) {
    const n = Math.ceil(r / CELL) * 2 + 3;
    const [ox, oy] = [(n * CELL) / 2 - x, (n * CELL) / 2 - y];
    const through = new Uint8Array(n * n);
    for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
            const d = Math.hypot((i + 0.5) * CELL - x - ox, (j + 0.5) * CELL - y - oy);
            through[j * n + i] = 255 * Math.max(0, Math.min(1, (d - r) / CELL + 0.5));
        }
    return { w: n, h: n, through, ox, oy, z: 1 / rate, under: 255 };
}
/** Work out where the light gets to. */
export function lightAir(o) {
    const [w, h] = [Math.ceil(o.w / CELL) + 1, Math.ceil(o.h / CELL) + 1];
    const far = Math.max(1, ...o.parts.map((p) => p[1]));
    // Bits of air that each send us as much light: closer together near us, where the haze between is least.
    const all = 1 - Math.exp(-far / o.haze);
    const zAt = (u) => -o.haze * Math.log(1 - u * all);
    const upTo = (z) => Math.min(1, (1 - Math.exp(-z / o.haze)) / all) * BITS;
    const spans = o.parts.map(([a, b]) => [upTo(a), upTo(b)]);
    const parts = o.parts.map(() => new Float32Array(w * h));
    const ground = o.ground ? new Float32Array(w * h) : null;
    const n = o.blockers.length;
    // How far out from the sun to look at each blocker, for each bit; a little different from cell to cell, so that no edges show between bits.
    const SHIFTS = 4;
    const outs = new Float32Array(SHIFTS * BITS * n);
    for (let s = 0; s < SHIFTS; s++)
        for (let i = 0; i < BITS; i++)
            for (let k = 0; k < n; k++) {
                const r = zAt((i + (s + 0.5) / SHIFTS) / BITS) / o.blockers[k].b.z;
                outs[(s * BITS + i) * n + k] = r < 1 ? r : -1;
            }
    const sum = new Float32Array(BITS + 1);
    /** The light from `a` to `b` bits out. */
    const between = (a, b) => {
        const at = (v) => {
            const i = Math.min(BITS - 1, Math.floor(v));
            return sum[i] + (sum[i + 1] - sum[i]) * (v - i);
        };
        return b > a ? (at(b) - at(a)) / BITS : 0;
    };
    // (All in flat numbers: this is the loop that costs.)
    const maps = o.blockers.map(({ b }) => b.through);
    const wide = Int32Array.from(o.blockers, ({ b }) => b.w);
    const tall = Int32Array.from(o.blockers, ({ b }) => b.h);
    const left = Float32Array.from(o.blockers, ({ b, slid }) => (o.sun.x + slid + b.ox) / CELL);
    const top = Float32Array.from(o.blockers, ({ b }) => (o.sun.y + b.oy) / CELL);
    const open = Uint8Array.from(o.blockers, ({ b }) => (b.under ? 1 : 0));
    for (let j = 0; j < h; j++) {
        const y = o.y + j * CELL;
        const dy = (y - o.sun.y) / CELL;
        const end = o.ground ? upTo(o.ground(y)) : 0;
        for (let i = 0; i < w; i++) {
            const dx = (o.x - o.sun.x) / CELL + i;
            if ((dx * dx + dy * dy) * CELL * CELL > REACH * REACH)
                continue;
            const s = ((i & 1) * 2 + ((i + j) & 1)) * BITS;
            for (let q = 0; q < BITS; q++) {
                let v = 1;
                for (let k = 0, at = (s + q) * n; k < n; k++, at++) {
                    const r = outs[at];
                    if (r < 0)
                        continue;
                    const cy = top[k] + dy * r;
                    if (cy < 0)
                        continue;
                    if (cy >= tall[k]) {
                        if (open[k])
                            continue;
                        v = 0;
                        break;
                    }
                    // (Between the cells round it, not whichever's nearest: as the sun goes over, that would jump.)
                    const map = maps[k];
                    const row = wide[k];
                    let px = left[k] + dx * r - 0.5;
                    px = px <= 0 ? 0 : px >= row - 1 ? row - 1 : px;
                    const py = cy <= 0.5 ? 0 : cy - 0.5;
                    const ix = px | 0;
                    const iy = py | 0;
                    const fx = px - ix;
                    const fy = py - iy;
                    const at0 = iy * row + ix;
                    const right = ix + 1 < row ? 1 : 0;
                    const upper = map[at0] + (map[at0 + right] - map[at0]) * fx;
                    const on = at0 + row;
                    const lower = iy + 1 >= tall[k] ? (open[k] ? 255 : 0) : map[on] + (map[on + right] - map[on]) * fx;
                    const t = upper + (lower - upper) * fy;
                    if (t >= 254.9)
                        continue;
                    v *= t / 255;
                    if (v < 0.02) {
                        v = 0;
                        break;
                    }
                }
                sum[q + 1] = sum[q] + v;
            }
            const c = j * w + i;
            for (let k = 0; k < parts.length; k++)
                parts[k][c] = between(spans[k][0], spans[k][1]);
            if (ground)
                ground[c] = between(0, end);
        }
    }
    const [cx, cy] = [(o.sun.x - o.x) / CELL, (o.sun.y - o.y) / CELL];
    const round = arcs(w, h, cx, cy);
    return { w, h, parts: parts.map((f) => comb(even(f, w, h), round)), ground: ground && comb(even(ground, w, h), round) };
}
/** Smoothed a little: cells are each asked after different bits of air, by turns, and this evens that out exactly. */
function even(f, w, h) {
    const across = new Float32Array(f.length);
    for (let y = 0, i = 0; y < h; y++)
        for (let x = 0; x < w; x++, i++)
            across[i] = (f[x ? i - 1 : i] + 2 * f[i] + f[x < w - 1 ? i + 1 : i]) / 4;
    const out = new Float32Array(f.length);
    for (let y = 0, i = 0; y < h; y++)
        for (let x = 0; x < w; x++, i++)
            out[i] = (across[y ? i - w : i] + 2 * across[i] + across[y < h - 1 ? i + w : i]) / 4;
    return out;
}
/** Round the sun, this far to either side (radians), is what a ray is told from. */
const ASIDE = [0.05, 0.1, 0.16, 0.23, 0.31].flatMap((a) => [[Math.cos(a), Math.sin(a)], [Math.cos(a), -Math.sin(a)]]);
/** How much of what's as bright all round is taken off, and how much more what's left is made of. */
const EVEN = 0.94;
const MORE = 13;
/** The most a ray brightens what's behind it, and the most the shade beside one darkens it. */
const MOST = 0.6;
const LEAST = 0.34;
/**
 * What's as bright all round is in the painted sky already: what's left is how
 * much brighter (or, below 0, darker) than that it is here. Compared along the
 * arc round the sun (at cx, cy), so that all it brings out is what runs
 * straight from there. Haze sends light on, mostly: rays are plainest looking
 * nearly at the sun.
 */
function comb(f, { sides, part, near, w }) {
    const out = new Float32Array(f.length);
    for (let i = 0, at = 0; i < f.length; i++, at += ASIDE.length) {
        if (!near[i])
            continue;
        let sum = 0;
        for (let k = at; k < at + ASIDE.length; k++) {
            const s = sides[k];
            const fx = part[k * 2];
            const fy = part[k * 2 + 1];
            const upper = f[s] + (fx ? (f[s + 1] - f[s]) * fx : 0);
            sum += fy ? upper + (f[s + w] + (fx ? (f[s + w + 1] - f[s + w]) * fx : 0) - upper) * fy : upper;
        }
        const v = (f[i] - (sum / ASIDE.length) * EVEN) * near[i];
        if (v === 0)
            continue;
        // (Strong ones level off.)
        out[i] = v > 0 ? MOST * (1 - Math.exp(-v / MOST)) : LEAST * (Math.exp(v / LEAST) - 1);
    }
    return out;
}
/** For each cell: those to either side of it, as far from the sun; and how plain rays are there (0: too far to see). */
function arcs(w, h, cx, cy) {
    const sides = new Int32Array(w * h * ASIDE.length);
    /** How far on from there to the next cell, across and down. */
    const part = new Float32Array(w * h * ASIDE.length * 2);
    const near = new Float32Array(w * h);
    for (let y = 0, i = 0, at = 0; y < h; y++)
        for (let x = 0; x < w; x++, i++, at += ASIDE.length) {
            const [dx, dy] = [x - cx, y - cy];
            const away = (Math.sqrt(dx * dx + dy * dy) * CELL) / REACH;
            if (away >= 1)
                continue;
            near[i] = (MORE * (1 - away) ** 1.6) / (0.5 + 1.3 * away);
            for (let k = 0; k < ASIDE.length; k++) {
                const [c, s] = ASIDE[k];
                const u = cx + dx * c - dy * s;
                const v = cy + dx * s + dy * c;
                // (Off the picture: as it is at its edge.)
                const [a, b] = [Math.max(0, Math.min(w - 1, u)), Math.max(0, Math.min(h - 1, v))];
                const [p, q] = [Math.floor(a), Math.floor(b)];
                sides[at + k] = q * w + p;
                part[(at + k) * 2] = a - p;
                part[(at + k) * 2 + 1] = b - q;
            }
        }
    return { sides, part, near, w };
}
/** The colour of the light just now, and how strongly it shows on the haze. */
export function raysOf(n, copper = false, own, moonless = false) {
    if (n.kind === 'moon' && moonless)
        return { col: [168, 184, 255], a: 0 };
    if (n.kind === 'moon')
        return { col: copper ? [214, 120, 86] : [168, 184, 255], a: 0.34 * n.a };
    const up = Math.min(1, n.high / 0.6);
    // (Low, it comes through more air, and all but level.)
    return { col: own ?? mix([255, 206, 138], [255, 250, 226], up), a: n.a * (1 - 0.45 * up) };
}
/** Brightness goes in steps of this much, dithered: too small to see, or they'd crawl as the sun goes over. */
const STEP = 0.008;
/** The colour of air in the shade. */
const SHADE = [34, 24, 66];
/**
 * Lay what's lit (`field`, from the grid) on an empty see-through picture whose
 * core is at its `ox`, `oy`; the grid begins at (x, y). `pick`: which field to
 * use for a pixel, by its place in the picture, null for none.
 */
export function layRays(p, lit, x, y, light, field, pick) {
    const d = new Uint32Array(p.data.buffer);
    const most = Math.max(...light.col);
    const [r, g, b] = light.col.map((v) => Math.round((v * 255) / most));
    const full = (r | (g << 8) | (b << 16)) >>> 0;
    // As many steps as there are, each ready made.
    const ink = (rgb, a) => (rgb | (Math.round(Math.min(1, a) * 255) << 24)) >>> 0;
    const steps = Array.from({ length: Math.ceil(1 / STEP) + 2 }, (_, n) => n);
    const inks = Uint32Array.from(steps, (n) => ink(full, (n * STEP * most) / 255));
    const darks = Uint32Array.from(steps, (n) => ink(SHADE[0] | (SHADE[1] << 8) | (SHADE[2] << 16), n * STEP));
    const k = light.a / STEP;
    const w = lit.w;
    const [x0, y0] = [x + p.ox, y + p.oy];
    // Fields a pixel might want, for passing over what none of them reach.
    const all = field ? [field] : [...lit.parts, ...(lit.ground ? [lit.ground] : [])];
    const least = 0.12 / Math.max(k, 0.01);
    const some = new Uint8Array(w * lit.h);
    for (const f of all)
        for (let i = 0; i < some.length; i++)
            if (f[i] > least || f[i] < -least)
                some[i] = 1;
    const grain = new Float32Array(4);
    for (let py = Math.max(0, y0); py < p.h; py++) {
        const v = (py - y0) / CELL;
        const j = Math.floor(v);
        if (j >= lit.h - 1)
            break;
        const fv = v - j;
        for (let q = 0; q < 4; q++)
            grain[q] = bayer(q, py);
        const row = py * p.w;
        for (let i = 0; i < w - 1; i++) {
            const c = j * w + i;
            if (!(some[c] | some[c + 1] | some[c + w] | some[c + w + 1]))
                continue;
            const from = x0 + i * CELL;
            let f = null;
            let s = 0;
            let by = 0;
            for (let q = from < 0 ? -from : 0, px = from + q; q < CELL && px < p.w; q++, px++) {
                const g = field ?? pick(px, py);
                if (g !== f) {
                    f = g;
                    if (!f)
                        continue;
                    const left = f[c] + (f[c + w] - f[c]) * fv;
                    by = (f[c + 1] + (f[c + w + 1] - f[c + 1]) * fv - left) * (k / CELL);
                    s = left * k + by * q;
                }
                else if (!f)
                    continue;
                const n = ((s < 0 ? -s : s) + grain[px & 3]) | 0;
                if (n)
                    d[row + px] = s > 0 ? inks[n] : darks[n];
                s += by;
            }
        }
    }
}
/** The row the student stands on: what's there is 1 away. */
const FEET = 278;
/** Things are sorted by how far off they are into as many as this. */
const EDGES = [1.25, 1.8, 3, 6, Infinity];
/** `walls`: indoors, what isn't something standing on the floor is as far as the wall behind it all. */
export function depths(fg, ground, horizon, walls = false) {
    const { w, h } = fg;
    const hz = ground?.hz ?? horizon;
    const zOf = (y) => (y - hz < 2 ? 60 : Math.max(0.5, (FEET - hz) / (y - hz)));
    const away = new Float32Array(w * h);
    const bare = new Uint8Array(w * h);
    // Where the floor starts, at the foot of the wall.
    let start = h;
    if (walls && ground)
        for (let i = 0; i < w * h && start === h; i++)
            if (ground.at[i] === 2)
                start = Math.floor(i / w);
    const wall = start < h ? zOf(start - fg.oy) : 0;
    for (let x = 0; x < w; x++) {
        let last = zOf(h - fg.oy);
        for (let y = h - 1; y >= 0; y--) {
            const i = y * w + x;
            if (fg.data[i * 4 + 3] < 200)
                continue;
            if (ground ? ground.at[i] === 2 : y - fg.oy > 226) {
                last = zOf(y - fg.oy);
                bare[i] = 1;
            }
            away[i] = y < start && wall ? wall : last;
        }
    }
    // Broad things, that may be several run together: each column of one, against the wall, is as far as where it comes down to the floor.
    if (wall)
        for (const u of ground?.broad ?? [])
            for (let x = Math.max(0, u.x); x < Math.min(w, u.x + u.w); x++) {
                const i = start * w + x;
                if (start >= h || bare[i] || !away[i] || start < u.y || start >= u.y + u.h || !u.solid(x, start))
                    continue;
                for (let y = start - 1; y >= u.y && u.solid(x, y); y--)
                    away[y * w + x] = away[i];
            }
    for (const u of ground?.uprights ?? []) {
        const z = zOf(u.foot - fg.oy);
        for (let y = Math.max(0, u.y); y < Math.min(h, u.y + u.h); y++)
            for (let x = Math.max(0, u.x); x < Math.min(w, u.x + u.w); x++)
                if (u.solid(x, y)) {
                    away[y * w + x] = z;
                    bare[y * w + x] = 0;
                }
    }
    return { away, bare, wall: wall || 2, ground: zOf };
}
/** Sort out what's where, and how far off. */
export function airspace(o) {
    const { fg } = o;
    const { w, h } = fg;
    const { away, bare, ground } = depths(fg, o.ground, o.hz);
    const sums = EDGES.map(() => [0, 0]);
    const which = new Uint8Array(w * h);
    for (let i = 0; i < away.length; i++)
        if (away[i] && !bare[i]) {
            const k = EDGES.findIndex((e) => away[i] < e);
            which[i] = k + 1;
            sums[k][0] += away[i];
            sums[k][1]++;
        }
    // (Those there are none of are left out.)
    const names = new Uint8Array(EDGES.length + 1);
    const things = [];
    sums.forEach(([sum, n], k) => {
        if (!n)
            return;
        things.push(blocker(fg, sum / n, 255, (i) => (which[i] === k + 1 ? 255 : 0)));
        names[k + 1] = things.length + 1;
    });
    const on = new Uint8Array(w * h);
    for (let i = 0; i < on.length; i++)
        on[i] = bare[i] ? 1 : names[which[i]];
    const layers = o.layers.map((l) => blocker(l.px, 1 / l.rate, 0, (i) => l.px.data[i * 4 + 3]));
    const far = Math.max(8, ...layers.map((l) => l.z));
    const clouds = blocker(fg, far * 1.25, 255, (i) => (o.open[i] ? Math.min(255, (255 - o.open[i]) * 1.5) : 0));
    return { clouds, layers, things, on, ground, haze: Math.max(3, far * 0.42) };
}
/**
 * Where a beam shows in a room. It comes from the far wall to the floor near
 * us, so it goes behind what's nearer to us than it is, in front of what's
 * further, and where it runs into something it ends, lighting it up. The
 * window's bars and curtains leave their shade all down it. `dx`: how far what's
 * being painted has been moved along (`moved`).
 */
export function fallen(fg, d, b, dx = 0) {
    const at = (x, y) => (Math.round(y) + fg.oy) * fg.w + Math.round(x + dx) + fg.ox;
    const inside = (x) => x + dx + fg.ox >= 0 && x + dx + fg.ox < fg.w;
    const clearAt = (x, y) => y + fg.oy >= 0 && fg.data[at(x, y) * 4 + 3] < 200;
    // How much glass there is in each column of the window.
    const glass = Array.from({ length: Math.round(b.w) }, (_, i) => {
        if (!inside(b.x + i) || i < (b.drawn ?? 0) || i >= b.w - (b.drawn ?? 0))
            return 0;
        if (b.panes)
            return b.panes.some(([from, to]) => i >= from && i < to) ? 60 : 0;
        let n = 0;
        for (let y = b.y; y < b.y + 60; y++)
            if (clearAt(b.x + i, y))
                n++;
        return n;
    });
    // (Panes a different height across the window are all as bright; a bar isn't.)
    const most = Math.max(1, ...glass);
    const through = glass.map((n) => Math.min(1, (n / most) * 1.25));
    const [x0, x1] = [Math.floor(Math.min(b.x, b.foot[0])), Math.ceil(Math.max(b.x + b.w, b.foot[1]))];
    const out = { x: x0, y: b.y, w: x1 - x0, h: b.end - b.y, a: new Uint8Array(Math.max(0, (x1 - x0) * (b.end - b.y))) };
    if (Math.max(...glass) < 8)
        return out;
    // Straight in the room is straight in the picture, and 1 / how far runs evenly down it.
    const [far, near] = [1 / d.wall, 1 / d.ground(b.end)];
    // Along each line of the light, from the glass on: what it meets. A few to each px across.
    const lines = Math.ceil(Math.max(b.w, b.foot[1] - b.foot[0]) * 1.5);
    for (let l = 0; l < lines; l++) {
        const u = (l + 0.5) / lines;
        const from = u * (b.w - 1);
        const i = Math.floor(from);
        const lit = through[i] + ((through[i + 1] ?? through[i]) - through[i]) * (from - i);
        if (lit < 0.03)
            continue;
        let behind = false;
        let landed = -1;
        for (let y = b.y; y < b.end; y++) {
            const t = (y - b.y) / (b.end - b.y);
            const x = Math.round(b.x + from + (b.foot[0] + u * (b.foot[1] - b.foot[0]) - b.x - from) * t);
            if (!inside(x))
                continue;
            const k = at(x, y);
            const z = 1 / (far + (near - far) * t);
            const thing = d.away[k] && !d.bare[k] && d.away[k] < 0.97 / far ? d.away[k] : 0;
            if (thing && thing < z * 0.9 && landed < 0) {
                behind = true;
                continue;
            }
            // From behind it to in front of it, or right at it: it has come down on top of it.
            if (thing && landed < 0 && (behind || thing < z * 1.12))
                landed = y;
            if (!thing)
                behind = false;
            if (landed >= 0 && y - landed > 7)
                break;
            const o = (y - b.y) * out.w + x - x0;
            const a = lit * (1 - b.fade * t) * Math.min(1, (b.end - y) / 16) * (landed < 0 ? 1 : 1.7 * (1 - (y - landed) / 8));
            if (out.a[o] < a * 150)
                out.a[o] = Math.min(255, a * 150);
        }
    }
    return out;
}
/** Lay a beam's light down, `a` strong. */
export function shineIn(p, f, col, a) {
    if (a <= 0.01)
        return;
    const [x0, y0] = [f.x + Math.round(p.ox), f.y + Math.round(p.oy)];
    const d = p.data;
    const k = (a * 6) / 150;
    for (let j = Math.max(0, -y0); j < f.h && y0 + j < p.h; j++)
        for (let i = Math.max(0, -x0); i < f.w && x0 + i < p.w; i++) {
            const v = f.a[j * f.w + i];
            if (!v)
                continue;
            const [x, y] = [x0 + i, y0 + j];
            const s = ((v * k + bayer(x, y)) | 0) / 6;
            if (!s)
                continue;
            const o = (y * p.w + x) * 4;
            if (p.glass)
                shine(d, o, col[0] * s, col[1] * s, col[2] * s);
            else
                for (let q = 0; q < 3; q++)
                    d[o + q] += (255 - d[o + q]) * (col[q] / 255) * s;
        }
}
