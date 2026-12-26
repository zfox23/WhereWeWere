/**
 * Band Class art — drawing tools for the detailed pixel art: colour ramps
 * with shifted hues, shapes that shade themselves the way a pixel artist
 * would (a dark line, a band of shadow away from the light, a rim of light
 * toward it), ordered dithering, and a light map. Pure (no DOM).
 */
import { Px, hex, mix, shine } from '../pixel';
// --- colour --------------------------------------------------------------------
function toHsl([r, g, b]) {
    r /= 255;
    g /= 255;
    b /= 255;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const l = (mx + mn) / 2;
    const d = mx - mn;
    if (d === 0)
        return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
}
function fromHsl(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = Math.max(0, Math.min(1, s));
    l = Math.max(0, Math.min(1, l));
    const f = (n) => {
        const k = (n + h / 30) % 12;
        return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    };
    return [f(0), f(8), f(4)];
}
/** Turn a hue toward another by at most `by` degrees, the short way. */
function toward(h, target, by) {
    const d = ((target - h + 540) % 360) - 180;
    return h + Math.sign(d) * Math.min(Math.abs(d), by);
}
const ramps = new Map();
/** Five steps of a colour: shadows lean violet, lights lean yellow. */
export function ramp(base) {
    const c = typeof base === 'string' ? hex(base) : base;
    const key = c.map(Math.round).join();
    let r = ramps.get(key);
    if (!r) {
        const [h, s, l] = toHsl(c);
        r = [
            fromHsl(toward(h, 280, 26), s * (l > 0.6 ? 0.6 : 0.85) + 0.05, l * 0.36),
            fromHsl(toward(h, 300, 14), s * (l > 0.6 ? 0.72 : 0.98) + 0.02, l * (l > 0.6 ? 0.78 : 0.68)),
            c,
            fromHsl(toward(h, 52, 9), s * 1.02, l + (1 - l) * 0.2 + 0.02),
            fromHsl(toward(h, 52, 16), s * 0.95, l + (1 - l) * 0.46 + 0.03),
        ];
        if (ramps.size > 600)
            ramps.clear();
        ramps.set(key, r);
    }
    return r;
}
/** The same hue as light: bright and saturated (neon, screens, stage lights). */
export function vivid(c, l = 0.62) {
    const [h, s] = toHsl(c);
    return fromHsl(h, Math.max(0.85, s), l);
}
/** A set of pixels. */
export class Shape {
    x;
    y;
    w;
    h;
    bits;
    constructor(x, y, w, h, bits) {
        this.x = x;
        this.y = y;
        this.w = w;
        this.h = h;
        this.bits = bits;
    }
    has(x, y) {
        const i = x - this.x;
        const j = y - this.y;
        return i >= 0 && j >= 0 && i < this.w && j < this.h && this.bits[j * this.w + i] === 1;
    }
    static of(x0, y0, x1, y1, test) {
        x0 = Math.floor(x0);
        y0 = Math.floor(y0);
        const w = Math.max(1, Math.ceil(x1) - x0 + 1);
        const h = Math.max(1, Math.ceil(y1) - y0 + 1);
        const bits = new Uint8Array(w * h);
        for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++)
                if (test(x0 + i, y0 + j))
                    bits[j * w + i] = 1;
        return new Shape(x0, y0, w, h, bits);
    }
    and(test) {
        return Shape.of(this.x, this.y, this.x + this.w - 1, this.y + this.h - 1, (x, y) => this.has(x, y) && test(x, y));
    }
    or(o) {
        return Shape.of(Math.min(this.x, o.x), Math.min(this.y, o.y), Math.max(this.x + this.w, o.x + o.w) - 1, Math.max(this.y + this.h, o.y + o.h) - 1, (x, y) => this.has(x, y) || o.has(x, y));
    }
}
/** A polygon (straight sides). */
export function poly(pts) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of pts) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
    }
    x0 = Math.floor(x0);
    y0 = Math.floor(y0);
    const w = Math.max(1, Math.ceil(x1) - x0 + 1);
    const h = Math.max(1, Math.ceil(y1) - y0 + 1);
    const bits = new Uint8Array(w * h);
    const xs = [];
    for (let j = 0; j < h; j++) {
        const y = y0 + j + 0.01;
        xs.length = 0;
        for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
            const [ax, ay] = pts[a];
            const [bx, by] = pts[b];
            if (ay > y !== by > y)
                xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
        }
        xs.sort((m, n) => m - n);
        for (let k = 0; k + 1 < xs.length; k += 2) {
            const from = Math.max(0, Math.round(xs[k]) - x0);
            const to = Math.min(w - 1, Math.round(xs[k + 1]) - x0);
            for (let i = from; i <= to; i++)
                bits[j * w + i] = 1;
        }
    }
    return new Shape(x0, y0, w, h, bits);
}
/** A closed curve through the points (soft shapes: heads, hair, guitar bodies). */
export function blob(pts, steps = 5) {
    const out = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
        const a = pts[(i + n - 1) % n];
        const b = pts[i];
        const c = pts[(i + 1) % n];
        const d = pts[(i + 2) % n];
        for (let s = 0; s < steps; s++) {
            const t = s / steps;
            const t2 = t * t;
            const t3 = t2 * t;
            const f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3);
            out.push([f(0), f(1)]);
        }
    }
    return poly(out);
}
export const ell = (cx, cy, rx, ry = rx) => Shape.of(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => ((x - cx) / (rx + 0.35)) ** 2 + ((y - cy) / (ry + 0.35)) ** 2 <= 1);
export const box = (x, y, w, h) => Shape.of(x, y, x + w - 1, y + h - 1, () => true);
/** A tube along points, with a radius at each (arms, legs, necks). */
export function limb(pts, radii) {
    const pad = Math.max(...radii) + 1;
    const xs = pts.map((q) => q[0]);
    const ys = pts.map((q) => q[1]);
    return Shape.of(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad, (x, y) => {
        for (let i = 0; i + 1 < pts.length; i++) {
            const [ax, ay] = pts[i];
            const [bx, by] = pts[i + 1];
            const dx = bx - ax;
            const dy = by - ay;
            const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
            const r = radii[i] + (radii[i + 1] - radii[i]) * t;
            if ((x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2 <= r * r + 0.2)
                return true;
        }
        return false;
    });
}
/** Fill a shape in a ramp, shaded by its own edges. */
export function paint(p, s, r, { sh = 3, hi = 1, line = true, dx = 0.8, dy = 0.6 } = {}) {
    const sx = Math.round(sh * dx);
    const sy = Math.round(sh * dy);
    const hx = Math.round((hi + (line ? 1 : 0)) * dx);
    const hy = Math.round((hi + (line ? 1 : 0)) * dy);
    for (let j = 0; j < s.h; j++) {
        for (let i = 0; i < s.w; i++) {
            if (!s.bits[j * s.w + i])
                continue;
            const x = s.x + i;
            const y = s.y + j;
            let c = r[2];
            if (line && !(s.has(x - 1, y) && s.has(x + 1, y) && s.has(x, y - 1) && s.has(x, y + 1)))
                c = r[0];
            else if (sh > 0 && !s.has(x + sx, y + sy))
                c = r[1];
            else if (hi > 0 && !s.has(x - hx, y - hy))
                c = r[3];
            p.set(x, y, c);
        }
    }
}
/** Fill a shape flat. */
export function flat(p, s, c, a = 1) {
    for (let j = 0; j < s.h; j++)
        for (let i = 0; i < s.w; i++)
            if (s.bits[j * s.w + i])
                p.set(s.x + i, s.y + j, c, a);
}
/** Small hand-placed pixels: each character is a colour in `key`; '.' and ' ' are clear. */
export function dots(p, x, y, rows, key, flip = false) {
    rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
            const c = key[row[flip ? row.length - 1 - i : i]];
            if (c)
                p.set(x + i, y + j, c);
        }
    });
}
/** A curved stroke through three points (or straight between two), kept inside `clip` when given. */
export function stroke(p, pts, c, clip, a = 1) {
    const [p0, p1, p2] = pts.length === 2 ? [pts[0], [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], pts[1]] : pts;
    const n = Math.max(6, Math.ceil(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1])));
    let lx = NaN;
    let ly = NaN;
    for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = Math.round((1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * p1[0] + t * t * p2[0]);
        const y = Math.round((1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * p1[1] + t * t * p2[1]);
        if (x === lx && y === ly)
            continue;
        if (!clip || clip.has(x, y))
            p.set(x, y, c, a);
        lx = x;
        ly = y;
    }
}
/**
 * A picture made smaller, `k` of its size, about the point (`ox`, `oy`) it's
 * drawn from, which stays where it is. An edge is kept hard, and a cell takes
 * after whatever stands out in it, so that eyes and lines aren't lost.
 */
export function shrunk(src, k) {
    const [ax, ay] = [Math.ceil(src.ox * k), Math.ceil(src.oy * k)];
    const out = new Px(ax + Math.ceil((src.w - src.ox) * k), ay + Math.ceil((src.h - src.oy) * k));
    [out.ox, out.oy, out.glass] = [ax, ay, src.glass];
    const s = src.data;
    const d = out.data;
    for (let y = 0; y < out.h; y++) {
        const y0 = Math.max(0, Math.round(src.oy + (y - ay) / k));
        const y1 = Math.min(src.h, Math.round(src.oy + (y + 1 - ay) / k));
        for (let x = 0; x < out.w; x++) {
            const x0 = Math.max(0, Math.round(src.ox + (x - ax) / k));
            const x1 = Math.min(src.w, Math.round(src.ox + (x + 1 - ax) / k));
            let [r, g, b, a] = [0, 0, 0, 0];
            for (let j = y0; j < y1; j++)
                for (let i = x0, q = (j * src.w + x0) * 4; i < x1; i++, q += 4) {
                    const v = s[q + 3];
                    r += s[q] * v;
                    g += s[q + 1] * v;
                    b += s[q + 2] * v;
                    a += v;
                }
            const n = (y1 - y0) * (x1 - x0);
            if (n <= 0 || !a)
                continue;
            [r, g, b] = [r / a, g / a, b / a];
            // Whichever of them is furthest from the rest.
            let [far, at] = [-1, 0];
            for (let j = y0; j < y1; j++)
                for (let i = x0, q = (j * src.w + x0) * 4; i < x1; i++, q += 4) {
                    if (s[q + 3] < 200)
                        continue;
                    const e = Math.abs(s[q] - r) + Math.abs(s[q + 1] - g) + Math.abs(s[q + 2] - b);
                    if (e > far)
                        [far, at] = [e, q];
                }
            const even = a / n;
            const hard = far >= 0;
            if (hard && even < 120)
                continue;
            const pull = hard ? 0.35 : 0;
            const o = (y * out.w + x) * 4;
            d[o] = r + (s[at] - r) * pull;
            d[o + 1] = g + (s[at + 1] - g) * pull;
            d[o + 2] = b + (s[at + 2] - b) * pull;
            d[o + 3] = hard ? 255 : even;
        }
    }
    return out;
}
// --- dithering -----------------------------------------------------------------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
/** The dither threshold at a pixel, 0..1. */
export const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
/** A number 0..1 for a whole-numbered place, always the same one. */
export function speck(x, y, seed = 0) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2147483629);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smooth noise, 0..1, a bump about every unit. */
export function noise(x, y, seed = 0) {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = (x - i) ** 2 * (3 - 2 * (x - i));
    const v = (y - j) ** 2 * (3 - 2 * (y - j));
    const a = speck(i, j, seed) * (1 - u) + speck(i + 1, j, seed) * u;
    const b = speck(i, j + 1, seed) * (1 - u) + speck(i + 1, j + 1, seed) * u;
    return a * (1 - v) + b * v;
}
/**
 * Smooth noise along a row, for what's drawn live over a wide stretch: worked
 * out every `step` px (as `at` says) and drawn straight between, so keep the
 * bumps a few steps wide. Ask for x going up.
 */
export function gently(at, step = 4) {
    let i = NaN;
    let a = 0;
    let b = 0;
    return (x) => {
        const j = Math.floor(x / step);
        if (j !== i) {
            a = j === i + 1 ? b : at(j * step);
            b = at((j + 1) * step);
            i = j;
        }
        return a + (b - a) * (x / step - j);
    };
}
/**
 * Smooth noise over a wide patch, for fog, mist and light on water drawn live:
 * `at` is worked out on a grid `sx` by `sy` px and filled in evenly between.
 * Gives a row at a time, for y going up: its values from x = `from` to `to`.
 */
export function patch(at, from, to, sx = 4, sy = 3) {
    const n = Math.max(0, to - from);
    const many = Math.ceil(n / sx) + 1;
    const grid = [new Float32Array(many), new Float32Array(many)];
    const row = new Float32Array(n);
    const fill = (g, y) => {
        for (let i = 0; i < many; i++)
            g[i] = at(from + i * sx, y);
    };
    let j = NaN;
    return (y) => {
        const k = Math.floor(y / sy);
        if (k !== j) {
            if (k === j + 1)
                grid.reverse();
            else
                fill(grid[0], k * sy);
            fill(grid[1], (k + 1) * sy);
            j = k;
        }
        const v = y / sy - k;
        const [a, b] = grid;
        let left = a[0] + (b[0] - a[0]) * v;
        for (let i = 0, x = 0; x < n; i++) {
            const right = a[i + 1] + (b[i + 1] - a[i + 1]) * v;
            const d = (right - left) / sx;
            for (let q = 0; q < sx && x < n; q++)
                row[x++] = left + d * q;
            left = right;
        }
        return row;
    };
}
/** Noise on noise, finer and fainter each time: rock, cloud, dirt. About 0..1, mostly near a half. */
export function rough(x, y, seed = 0, octaves = 4) {
    let sum = 0;
    let amp = 0.5;
    let all = 0;
    for (let o = 0; o < octaves; o++) {
        sum += noise(x, y, seed + o * 101) * amp;
        all += amp;
        amp *= 0.5;
        x = x * 2.03 + 11.7;
        y = y * 2.03 + 5.3;
    }
    return sum / all;
}
/** One of several tones, dark to light: `v` 0..1, dithered from each to the next. */
export const tone = (cols, v, x, y) => cols[Math.max(0, Math.min(cols.length - 1, Math.floor(v * cols.length + bayer(x, y) - 0.5)))];
/** A vertical run through colours, in bands with dithered edges. */
export function ditherSky(p, x, y, w, h, stops, bands = 14) {
    const at = (t) => {
        const k = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1);
        const i = Math.floor(k);
        return mix(stops[i], stops[i + 1], k - i);
    };
    const cols = Array.from({ length: bands + 1 }, (_, i) => at(i / bands));
    for (let j = 0; j < h; j++) {
        const v = (j / Math.max(1, h - 1)) * bands;
        const b = Math.floor(v);
        // Only the last part of each band is dithered into the next.
        const f = Math.max(0, (v - b - 0.55) / 0.45);
        for (let i = 0; i < w; i++)
            p.set(x + i, y + j, cols[Math.min(bands, f > bayer(x + i, y + j) ? b + 1 : b)]);
    }
}
const STEPS = 6;
/** Lights that are drawn live go in finer steps than that, and are put down to the nearest quarter of a pixel, so that they don't crawl as they move. */
const LIVE_STEPS = 24;
const PLACES = 4;
/** Falloff in dithered steps, like shading by hand. */
function falloff(l, x, y) {
    const d = Math.sqrt(((x - l.x) / l.rx) ** 2 + ((y - l.y) / l.ry) ** 2);
    if (d >= 1)
        return 0;
    const v = (1 - d) * (1 - d) * (0.6 + 0.4 * (1 - d)) * STEPS;
    const b = Math.floor(v);
    return (b + (v - b > bayer(x, y) ? 1 : 0)) / STEPS;
}
/** Light a finished picture: everything × (ambient + lights). Coordinates are the canvas's own. */
export function relight(p, ambient, lights) {
    const { w, h, data } = p;
    const map = new Float32Array(w * h * 3);
    for (let i = 0; i < w * h; i++) {
        map[i * 3] = ambient[0] / 255;
        map[i * 3 + 1] = ambient[1] / 255;
        map[i * 3 + 2] = ambient[2] / 255;
    }
    for (const l of lights) {
        for (let y = Math.max(0, Math.floor(l.y - l.ry)); y < Math.min(h, l.y + l.ry); y++) {
            for (let x = Math.max(0, Math.floor(l.x - l.rx)); x < Math.min(w, l.x + l.rx); x++) {
                const f = falloff(l, x, y) * l.a;
                if (!f)
                    continue;
                const k = (y * w + x) * 3;
                map[k] += (l.col[0] / 255) * f;
                map[k + 1] += (l.col[1] / 255) * f;
                map[k + 2] += (l.col[2] / 255) * f;
            }
        }
    }
    for (let i = 0; i < w * h; i++) {
        for (let k = 0; k < 3; k++)
            data[i * 4 + k] = Math.min(255, data[i * 4 + k] * map[i * 3 + k]);
    }
}
const masks = new Map();
/** A glow's falloff over its box, before dithering (kept: glows repeat every frame). */
function maskOf(rx, ry, fx, fy) {
    const key = (((rx * 1024 + ry) * PLACES + fx) * PLACES) + fy;
    let m = masks.get(key);
    if (!m) {
        const w = rx * 2 + 1;
        m = new Float32Array(w * (ry * 2 + 1));
        for (let j = -ry; j <= ry; j++) {
            for (let i = -rx; i <= rx; i++) {
                const d = Math.sqrt(((i - fx / PLACES) / rx) ** 2 + ((j - fy / PLACES) / ry) ** 2);
                if (d < 1)
                    m[(j + ry) * w + i + rx] = (1 - d) * (1 - d) * (0.6 + 0.4 * (1 - d)) * LIVE_STEPS;
            }
        }
        if (masks.size > 700)
            masks.clear();
        masks.set(key, m);
    }
    return m;
}
/** Add light on top of what's drawn (glows): screen blending, in dithered steps. */
export function glow(p, l) {
    if (l.a <= 0.01)
        return;
    const rx = Math.max(1, Math.round(l.rx));
    const ry = Math.max(1, Math.round(l.ry));
    // (Its middle, in quarters of a pixel.)
    const [cx, cy] = [Math.round((l.x + p.ox) * PLACES), Math.round((l.y + p.oy) * PLACES)];
    const [ix, iy] = [Math.floor(cx / PLACES), Math.floor(cy / PLACES)];
    const m = maskOf(rx, ry, cx - ix * PLACES, cy - iy * PLACES);
    const w = rx * 2 + 1;
    const x0 = ix - rx;
    const y0 = iy - ry;
    const d = p.data;
    const [r, g, b] = l.col;
    const glass = p.glass;
    // (On a see-through picture it's always this colour, more of it or less: see `shine`.)
    const most = Math.max(r, g, b);
    const up = most ? 255 / most : 0;
    const [cr, cg, cb] = [r * up, g * up, b * up];
    const from = Math.max(0, -x0);
    const to = Math.min(w, p.w - x0);
    for (let j = Math.max(0, -y0); j <= ry * 2 && y0 + j < p.h; j++) {
        const y = y0 + j;
        const row = (y & 3) * 4;
        let k = (y * p.w + x0 + from) * 4;
        for (let i = from, q = j * w + from; i < to; i++, q++, k += 4) {
            const v = m[q];
            if (v === 0)
                continue;
            const n = v | 0;
            const f = ((v - n > BAYER[row + ((x0 + i) & 3)] ? n + 1 : n) / LIVE_STEPS) * l.a;
            if (f === 0)
                continue;
            if (glass && d[k + 3] !== 255) {
                const a = (most * f) / 255;
                if (most * f < 0.5)
                    continue;
                const under = d[k + 3];
                if (under === 0 || a >= 1) {
                    d[k] = cr;
                    d[k + 1] = cg;
                    d[k + 2] = cb;
                    d[k + 3] = a >= 1 ? 255 : a * 255;
                    continue;
                }
                const rest = (under / 255) * (1 - a);
                const all = a + rest;
                d[k] = (cr * a + d[k] * rest) / all;
                d[k + 1] = (cg * a + d[k + 1] * rest) / all;
                d[k + 2] = (cb * a + d[k + 2] * rest) / all;
                d[k + 3] = all * 255;
                continue;
            }
            d[k] += (255 - d[k]) * (r / 255) * f;
            d[k + 1] += (255 - d[k + 1]) * (g / 255) * f;
            d[k + 2] += (255 - d[k + 2]) * (b / 255) * f;
        }
    }
}
export function screen(p, x, y, c, a) {
    x = Math.round(x + p.ox);
    y = Math.round(y + p.oy);
    if (x < 0 || y < 0 || x >= p.w || y >= p.h)
        return;
    const i = (y * p.w + x) * 4;
    const d = p.data;
    if (p.glass)
        return shine(d, i, c[0] * a, c[1] * a, c[2] * a);
    for (let k = 0; k < 3; k++)
        d[i + k] = 255 - (255 - d[i + k]) * (1 - (c[k] / 255) * a);
}
/** A beam of light: a dithered polygon, fading along it from `y0` to `y1`. */
export function beam(p, pts, c, a, fade = 0.7) {
    if (a <= 0.01)
        return;
    const s = poly(pts);
    const d = p.data;
    const x0 = s.x + Math.round(p.ox);
    const y0 = s.y + Math.round(p.oy);
    for (let j = Math.max(0, -y0); j < s.h && y0 + j < p.h; j++) {
        const f = a * (1 - (fade * j) / s.h) * 4;
        const n = Math.floor(f);
        const rest = f - n;
        const y = y0 + j;
        for (let i = Math.max(0, -x0); i < s.w && x0 + i < p.w; i++) {
            if (!s.bits[j * s.w + i])
                continue;
            const x = x0 + i;
            const v = (rest > BAYER[(y & 3) * 4 + (x & 3)] ? n + 1 : n) / 4;
            if (!v)
                continue;
            const k = (y * p.w + x) * 4;
            if (p.glass) {
                shine(d, k, c[0] * v, c[1] * v, c[2] * v);
                continue;
            }
            d[k] += (255 - d[k]) * (c[0] / 255) * v;
            d[k + 1] += (255 - d[k + 1]) * (c[1] / 255) * v;
            d[k + 2] += (255 - d[k + 2]) * (c[2] / 255) * v;
        }
    }
}
/** Light a cut-out figure: ambient, then a coloured rim along the edge facing a light. */
export function lightFigure(p, ambient, rim) {
    const { w, h, data } = p;
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] > 0;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            if (!data[i + 3])
                continue;
            for (let k = 0; k < 3; k++)
                data[i + k] = Math.min(255, (data[i + k] * ambient[k]) / 255);
            if (!rim)
                continue;
            const edge = !solid(x + rim.side, y) || !solid(x, y - 1);
            const near = !solid(x + rim.side * 2, y) || !solid(x + rim.side, y - 1);
            const f = edge ? rim.a : near ? rim.a * 0.45 : 0;
            if (f)
                for (let k = 0; k < 3; k++)
                    data[i + k] = 255 - (255 - data[i + k]) * (1 - (rim.col[k] / 255) * f);
        }
    }
}
