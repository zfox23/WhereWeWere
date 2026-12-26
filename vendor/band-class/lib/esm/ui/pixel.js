/**
 * Band Class — a tiny pixel canvas: an RGBA buffer with rectangles, lines,
 * circles and a 3×5 font. Pure (no DOM), so the art can be drawn in Node too
 * (see the preview script in the tests) and blitted with ImageData in the page.
 */
export function hex(h) {
    const s = h.replace('#', '');
    const n = parseInt(s.length === 3 ? s.replace(/./g, (c) => c + c) : s, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const toHex = (c) => `#${c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Lighter (f > 0) or darker (f < 0). */
export const shade = (c, f) => (f >= 0 ? mix(c, [255, 255, 255], f) : mix(c, [0, 0, 0], -f));
export const luminance = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
/** A deterministic random source (mulberry32). */
export function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
// 3×5 glyphs, rows top to bottom ("#" = on).
const GLYPHS = {
    'A': '.#.#.#####.##.#',
    'B': '##.#.###.#.###.',
    'C': '.###..#..#...##',
    'D': '##.#.##.##.###.',
    'E': '####..##.#..###',
    'F': '####..##.#..#..',
    'G': '.###..#.##.#.##',
    'H': '#.##.#####.##.#',
    'I': '###.#..#..#.###',
    'J': '..#..#..##.#.#.',
    'K': '#.##.###.#.##.#',
    'L': '#..#..#..#..###',
    'M': '#.########.##.#',
    'N': '##.#.##.##.##.#',
    'O': '.#.#.##.##.#.#.',
    'P': '##.#.###.#..#..',
    'Q': '.#.#.##.###..##',
    'R': '##.#.###.#.##.#',
    'S': '.###...#...###.',
    'T': '###.#..#..#..#.',
    'U': '#.##.##.##.####',
    'V': '#.##.##.##.#.#.',
    'W': '#.##.########.#',
    'X': '#.##.#.#.#.##.#',
    'Y': '#.##.#.#..#..#.',
    'Z': '###..#.#.#..###',
    '0': '.#.#.##.##.#.#.',
    '1': '.#.##..#..#.###',
    '2': '##...#.#.#..###',
    '3': '##...#.#...###.',
    '4': '#.##.####..#..#',
    '5': '####..##...###.',
    '6': '.###..####.####',
    '7': '###..#.#..#..#.',
    '8': '####.#####.####',
    '9': '####.####..###.',
    ' ': '...............',
    '.': '.............#.',
    '…': '............#.#',
    ',': '..........#.#..',
    "'": '.#..#..........',
    '’': '.#..#..........',
    '-': '......###......',
    '–': '......###......',
    ':': '....#.....#....',
    '!': '.#..#..#.....#.',
    '?': '##...#.#.....#.',
    '/': '..#..#.#.#..#..',
    '&': '.#.#.#.#.#.#.##',
    '·': '.......#.......',
    '+': '....#.###.#....',
    '#': '#.#####.#####.#',
    '(': '.#.#..#..#...#.',
    ')': '.#...#..#..#.#.',
};
/**
 * Lay a colour over a pixel of see-through paint (`k`: where its red is), so
 * that the two look right over whatever's put behind them later.
 */
export function lay(d, k, r, g, b, a) {
    const under = d[k + 3];
    if (a >= 1 || under === 0) {
        d[k] = r;
        d[k + 1] = g;
        d[k + 2] = b;
        d[k + 3] = a >= 1 ? 255 : a * 255;
        return;
    }
    const rest = (under / 255) * (1 - a);
    const all = a + rest;
    d[k] = (r * a + d[k] * rest) / all;
    d[k + 1] = (g * a + d[k + 1] * rest) / all;
    d[k + 2] = (b * a + d[k + 2] * rest) / all;
    d[k + 3] = all * 255;
}
/** Shine a light on it: `r`, `g`, `b` is how much of each is added (0..255). It shows on whatever's behind, too. */
export function shine(d, k, r, g, b) {
    if (d[k + 3] === 255) {
        d[k] += (255 - d[k]) * (r / 255);
        d[k + 1] += (255 - d[k + 1]) * (g / 255);
        d[k + 2] += (255 - d[k + 2]) * (b / 255);
        return;
    }
    const most = Math.max(r, g, b);
    if (most < 0.5)
        return;
    const up = 255 / most;
    lay(d, k, r * up, g * up, b * up, most / 255);
}
const inks = [new Uint8ClampedArray(4)];
const inkWord = new Uint32Array(inks[0].buffer);
/** A colour as a picture keeps it, whole: for laying down a pixel at once. `a`: 0..255. */
export function ink(r, g, b, a = 255) {
    const [d] = inks;
    d[0] = r;
    d[1] = g;
    d[2] = b;
    d[3] = a;
    return inkWord[0];
}
export const textWidth = (s) => Math.max(0, s.length * 4 - 1);
export class Px {
    w;
    h;
    data;
    /** Shift applied to every draw (for sprites drawn into a scene). */
    ox = 0;
    oy = 0;
    /** The light things drawn on this throw shadows in, if any. */
    casting;
    /** See-through: what's drawn on it will be put over something else (see `lay`). */
    glass = false;
    /** What it will be put over, for the few things that look at what's behind them. */
    behind;
    /** For what glides: the same picture, finer (see `Crisp`). Made when it's first drawn on; without it, `sprite` goes by whole pixels. */
    crisp;
    /**
     * For what's between two layers, and goes by at a speed of its own: `px` with
     * its (0, 0) at (x, y) of the room, at `rate`; if there's a `to`, its right
     * edge at that. The page moves it itself, so it keeps up however late it's
     * painted. (Not there when it's all one picture: draw it where it is just now.)
     */
    apart;
    /** Of a finished layer: which rows have nothing on them (0), and which are solid all along (2). */
    rows;
    /** How many places to each pixel there are to draw at, each way (see `Fine`). */
    fine = 1;
    constructor(w, h) {
        this.w = w;
        this.h = h;
        this.data = new Uint8ClampedArray(new ArrayBuffer(w * h * 4));
    }
    #words = null;
    #of = null;
    /** Its pixels, whole (see `ink`). */
    get words() {
        const { data } = this;
        if (this.#of !== data || !this.#words) {
            this.#of = data;
            this.#words = new Uint32Array(data.buffer, data.byteOffset, data.length >> 2);
        }
        return this.#words;
    }
    /** One made of pixels there already. */
    static of(w, h, data) {
        const p = new Px(0, 0);
        return Object.assign(p, { w, h, data });
    }
    set(x, y, c, a = 1) {
        x = Math.round(x + this.ox);
        y = Math.round(y + this.oy);
        if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0)
            return;
        const i = (y * this.w + x) * 4;
        const d = this.data;
        if (this.glass)
            return lay(d, i, c[0], c[1], c[2], a);
        if (a >= 1 || d[i + 3] === 0) {
            d[i] = c[0];
            d[i + 1] = c[1];
            d[i + 2] = c[2];
            d[i + 3] = a >= 1 ? 255 : a * 255;
            return;
        }
        d[i] += (c[0] - d[i]) * a;
        d[i + 1] += (c[1] - d[i + 1]) * a;
        d[i + 2] += (c[2] - d[i + 2]) * a;
        d[i + 3] = Math.max(d[i + 3], 255 * a);
    }
    get(x, y) {
        if (x < 0 || y < 0 || x >= this.w || y >= this.h)
            return null;
        const i = (y * this.w + x) * 4;
        const own = [this.data[i], this.data[i + 1], this.data[i + 2]];
        const a = this.data[i + 3];
        if (a === 255 || !this.behind)
            return a ? own : null;
        const b = this.behind;
        const under = b.get(x - this.ox + b.ox, y - this.oy + b.oy);
        return under ? mix(under, own, a / 255) : a ? own : null;
    }
    rect(x, y, w, h, c, a = 1) {
        if (a < 1) {
            for (let j = 0; j < h; j++)
                for (let i = 0; i < w; i++)
                    this.set(x + i, y + j, c, a);
            return;
        }
        // Opaque: whole rows at once.
        const x0 = Math.round(x + this.ox);
        const y0 = Math.round(y + this.oy);
        const from = Math.max(0, x0);
        const to = Math.min(this.w, x0 + Math.ceil(w));
        const end = Math.min(this.h, y0 + Math.ceil(h));
        if (from >= to)
            return;
        const d = this.words;
        const v = ink(c[0], c[1], c[2]);
        for (let j = Math.max(0, y0); j < end; j++) {
            const k = j * this.w;
            // (For a few, asking for them to be filled takes longer than doing it.)
            if (to - from > 24)
                d.fill(v, k + from, k + to);
            else
                for (let i = k + from; i < k + to; i++)
                    d[i] = v;
        }
    }
    /** A vertical gradient from `top` to `bottom`. */
    vgrad(x, y, w, h, top, bottom, steps = 0) {
        for (let j = 0; j < h; j++) {
            let t = h > 1 ? j / (h - 1) : 0;
            if (steps > 1)
                t = Math.floor(t * steps) / (steps - 1);
            this.rect(x, y + j, w, 1, mix(top, bottom, Math.min(1, t)));
        }
    }
    line(x0, y0, x1, y1, c, a = 1) {
        x0 = Math.round(x0);
        y0 = Math.round(y0);
        x1 = Math.round(x1);
        y1 = Math.round(y1);
        const dx = Math.abs(x1 - x0);
        const dy = -Math.abs(y1 - y0);
        const sx = x0 < x1 ? 1 : -1;
        const sy = y0 < y1 ? 1 : -1;
        let err = dx + dy;
        for (let n = 0; n < 2000; n++) {
            this.set(x0, y0, c, a);
            if (x0 === x1 && y0 === y1)
                return;
            const e2 = 2 * err;
            if (e2 >= dy) {
                err += dy;
                x0 += sx;
            }
            if (e2 <= dx) {
                err += dx;
                y0 += sy;
            }
        }
    }
    /** A filled ellipse (rx = ry for a circle). */
    ellipse(cx, cy, rx, ry, c, a = 1) {
        for (let y = -ry; y <= ry; y++) {
            for (let x = -rx; x <= rx; x++) {
                if ((x * x) / ((rx + 0.5) * (rx + 0.5)) + (y * y) / ((ry + 0.5) * (ry + 0.5)) <= 1)
                    this.set(cx + x, cy + y, c, a);
            }
        }
    }
    circle(cx, cy, r, c, a = 1) {
        this.ellipse(cx, cy, r, r, c, a);
    }
    /** Text in the 3×5 font (upper-cased; unknown characters are blank). */
    text(x, y, s, c, a = 1) {
        const str = s.toUpperCase();
        for (let k = 0; k < str.length; k++) {
            const g = GLYPHS[str[k]] ?? GLYPHS[' '];
            for (let j = 0; j < 5; j++)
                for (let i = 0; i < 3; i++)
                    if (g[j * 3 + i] === '#')
                        this.set(x + k * 4 + i, y + j, c, a);
        }
    }
    /** Draw another buffer onto this one (transparent pixels skipped). */
    blit(src, x, y, flip = false) {
        if (!flip) {
            const x0 = Math.round(x + this.ox);
            const y0 = Math.round(y + this.oy);
            const d = this.data;
            const s = src.data;
            const [into, of] = [this.words, src.words];
            const from = Math.max(0, -x0);
            const to = Math.min(src.w, this.w - x0);
            for (let j = Math.max(0, -y0); j < src.h && y0 + j < this.h; j++) {
                for (let i = from, n = j * src.w + from, o = (y0 + j) * this.w + x0 + from; i < to; i++, n++, o++) {
                    const v = of[n];
                    const a = v >>> 24;
                    if (!a)
                        continue;
                    if (a === 255 || into[o] >>> 24 === 0)
                        into[o] = v;
                    else {
                        const k = n * 4;
                        const q = o * 4;
                        if (this.glass) {
                            lay(d, q, s[k], s[k + 1], s[k + 2], a / 255);
                            continue;
                        }
                        const f = a / 255;
                        d[q] += (s[k] - d[q]) * f;
                        d[q + 1] += (s[k + 1] - d[q + 1]) * f;
                        d[q + 2] += (s[k + 2] - d[q + 2]) * f;
                        d[q + 3] = Math.max(d[q + 3], a);
                    }
                }
            }
            return;
        }
        for (let j = 0; j < src.h; j++) {
            for (let i = 0; i < src.w; i++) {
                const k = (j * src.w + (flip ? src.w - 1 - i : i)) * 4;
                const a = src.data[k + 3];
                if (a)
                    this.set(x + i, y + j, [src.data[k], src.data[k + 1], src.data[k + 2]], a / 255);
            }
        }
    }
    /** The same pixels, each `k`×`k` (chunkier, never blurred). */
    scaled(k) {
        if (k === 1)
            return this;
        const out = new Px(this.w * k, this.h * k);
        for (let y = 0; y < out.h; y++) {
            for (let x = 0; x < out.w; x++) {
                const i = (Math.floor(y / k) * this.w + Math.floor(x / k)) * 4;
                out.data.set(this.data.subarray(i, i + 4), (y * out.w + x) * 4);
            }
        }
        return out;
    }
    /** A 1-px outline around everything drawn (for hover highlights). */
    outline(c) {
        const out = new Px(this.w, this.h);
        for (let y = 0; y < this.h; y++) {
            for (let x = 0; x < this.w; x++) {
                if (this.data[(y * this.w + x) * 4 + 3])
                    continue;
                const near = [
                    [1, 0],
                    [-1, 0],
                    [0, 1],
                    [0, -1],
                ].some(([dx, dy]) => {
                    const xx = x + dx;
                    const yy = y + dy;
                    return xx >= 0 && yy >= 0 && xx < this.w && yy < this.h && this.data[(yy * this.w + xx) * 4 + 3] > 0;
                });
                if (near)
                    out.set(x, y, c);
            }
        }
        return out;
    }
}
/** Places to a pixel, each way, for what's drawn finely. */
const FINE = 3;
/**
 * Somewhere to draw something small that moves, FINE times as finely as the
 * picture, and lay it down with as much of it on each pixel as falls there: it
 * glides, where it would hop from pixel to pixel, each part of it when it
 * suited. Whatever draws on it goes by the same coordinates as ever; what's
 * rounded for the pixels' sake can be left as it is where `p.fine` is more than 1.
 */
class Fine extends Px {
    size;
    fine = FINE;
    /** How far there's anything on it (left, top, right, bottom), so that the rest needn't be looked at. */
    used = [Infinity, Infinity, 0, 0];
    /** `size`: across and down, in the picture's own px. */
    constructor(size) {
        super(size * FINE, size * FINE);
        this.size = size;
        this.glass = true;
    }
    block(x0, y0, w, h, c, a) {
        const d = this.data;
        const x1 = Math.min(this.w, x0 + w);
        const y1 = Math.min(this.h, y0 + h);
        x0 = Math.max(0, x0);
        y0 = Math.max(0, y0);
        if (x1 <= x0 || y1 <= y0)
            return;
        const { used } = this;
        if (x0 < used[0])
            used[0] = x0;
        if (y0 < used[1])
            used[1] = y0;
        if (x1 > used[2])
            used[2] = x1;
        if (y1 > used[3])
            used[3] = y1;
        for (let y = y0; y < y1; y++)
            for (let x = x0, i = (y * this.w + x) * 4; x < x1; x++, i += 4) {
                if (a < 1) {
                    lay(d, i, c[0], c[1], c[2], a);
                    continue;
                }
                d[i] = c[0];
                d[i + 1] = c[1];
                d[i + 2] = c[2];
                d[i + 3] = 255;
            }
    }
    set(x, y, c, a = 1) {
        if (a > 0)
            this.block(Math.round((x + this.ox) * FINE), Math.round((y + this.oy) * FINE), FINE, FINE, c, a);
    }
    rect(x, y, w, h, c, a = 1) {
        if (a > 0)
            this.block(Math.round((x + this.ox) * FINE), Math.round((y + this.oy) * FINE), Math.max(1, Math.round(w * FINE)), Math.max(1, Math.round(h * FINE)), c, a);
    }
    line(x0, y0, x1, y1, c, a = 1) {
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * (a < 1 ? 1 : 2)));
        for (let i = 0; i <= n; i++)
            this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c, a);
    }
}
const kept = new Map();
/**
 * Draw something at (x, y) that reaches no further than `r` from there, finely
 * (see `Fine`). `shows`: only on pixels it says (for what's behind something).
 */
export function smoothly(p, x, y, r, draw, shows) {
    // (Of a few sizes, to use again.)
    const size = Math.ceil((r * 2 + 2) / 8) * 8;
    let q = kept.get(size);
    if (!q)
        kept.set(size, (q = new Fine(size)));
    const half = size / 2;
    const [cx, cy] = [Math.round(x), Math.round(y)];
    if (cx + p.ox < -half || cx + p.ox > p.w + half || cy + p.oy < -half || cy + p.oy > p.h + half)
        return;
    const d = q.data;
    const { used } = q;
    // (Only what was drawn on last time wants wiping.)
    for (let y = used[1]; y < used[3]; y++)
        d.fill(0, (y * q.w + used[0]) * 4, (y * q.w + used[2]) * 4);
    used[0] = used[1] = Infinity;
    used[2] = used[3] = 0;
    [q.ox, q.oy] = [half - cx, half - cy];
    draw(q);
    const row = q.w * 4;
    const all = 255 * FINE * FINE;
    const ends = [Math.ceil(used[2] / FINE), Math.ceil(used[3] / FINE)];
    const starts = [Math.floor(used[0] / FINE), Math.floor(used[1] / FINE)];
    for (let j = starts[1]; j < ends[1]; j++)
        for (let i = starts[0]; i < ends[0]; i++) {
            let r0 = 0;
            let g0 = 0;
            let b0 = 0;
            let a0 = 0;
            for (let v = 0, o = j * FINE * row + i * FINE * 4; v < FINE; v++, o += row)
                for (let u = 0; u < FINE * 4; u += 4) {
                    const a = d[o + u + 3];
                    if (!a)
                        continue;
                    r0 += d[o + u] * a;
                    g0 += d[o + u + 1] * a;
                    b0 += d[o + u + 2] * a;
                    a0 += a;
                }
            if (!a0)
                continue;
            const px = i - q.ox;
            const py = j - q.oy;
            if (!shows || shows(px, py))
                p.set(px, py, [r0 / a0, g0 / a0, b0 / a0], a0 / all);
        }
}
/**
 * A picture of the same place as another, with `k`×`k` places for each of its
 * pixels, for small things that move. They're drawn in whole pixels, as sharp as
 * all the rest, and put down between them: as finely as the screen can show. (A
 * blurred edge would be as smooth, but on somebody four pixels tall there's
 * nothing but edges.)
 */
export class Crisp {
    k;
    px;
    /** How far there's anything on it (left, top, right, bottom). */
    used = [Infinity, Infinity, 0, 0];
    words = null;
    constructor(w, h, k) {
        this.k = k;
        this.px = new Px(w * k, h * k);
        this.px.glass = true;
    }
    clear() {
        const { used, px } = this;
        for (let y = used[1]; y < used[3]; y++)
            px.data.fill(0, (y * px.w + used[0]) * 4, (y * px.w + used[2]) * 4);
        used[0] = used[1] = Infinity;
        used[2] = used[3] = 0;
    }
    /** Put `q` down with its own (0, 0) at (x, y), counted from this picture's corner in the other's pixels. `shows`: by those pixels, too. `of`: how many of `q`'s there are to one of them. */
    put(q, x, y, shows, of = 1) {
        const { k, px, used } = this;
        /** Where each of its pixels starts, and the next: so many of them to one of the other picture's. */
        const edge = (i) => (of === 1 ? i * k : Math.round((i * k) / of));
        const d = px.data;
        // (A whole pixel at a time, where it covers what's there.)
        const words = (this.words ??= new Uint32Array(d.buffer));
        const s = q.data;
        const from = new Uint32Array(s.buffer);
        const x0 = Math.round(x * k);
        const y0 = Math.round(y * k);
        if (!shows) {
            // The most of them by far: nothing to ask, so straight on.
            const across = new Int32Array(q.w + 1);
            for (let i = 0; i <= q.w; i++)
                across[i] = Math.max(0, Math.min(px.w, x0 + edge(i - q.ox)));
            let [l, t, r, b] = [Infinity, Infinity, 0, 0];
            for (let j = 0, o = 0; j < q.h; j++) {
                const top = Math.max(0, y0 + edge(j - q.oy));
                const bottom = Math.min(px.h, y0 + edge(j - q.oy + 1));
                if (top >= bottom) {
                    o += q.w;
                    continue;
                }
                for (let i = 0; i < q.w; i++, o++) {
                    const c = from[o];
                    if (c >>> 24 === 0)
                        continue;
                    const [left, right] = [across[i], across[i + 1]];
                    if (left >= right)
                        continue;
                    if (left < l)
                        l = left;
                    if (right > r)
                        r = right;
                    if (top < t)
                        t = top;
                    b = bottom;
                    for (let e = top; e < bottom; e++)
                        for (let f = left, at = e * px.w + left; f < right; f++, at++) {
                            if (c >>> 24 === 255)
                                words[at] = c;
                            else
                                lay(d, at * 4, s[o * 4], s[o * 4 + 1], s[o * 4 + 2], (c >>> 24) / 255);
                        }
                }
            }
            if (r > l) {
                used[0] = Math.min(used[0], l);
                used[1] = Math.min(used[1], t);
                used[2] = Math.max(used[2], r);
                used[3] = Math.max(used[3], b);
            }
            return;
        }
        for (let j = 0, o = 0; j < q.h; j++)
            for (let i = 0; i < q.w; i++, o++) {
                const c = from[o];
                const a = c >>> 24;
                if (!a)
                    continue;
                const u = x0 + edge(i - q.ox);
                const v = y0 + edge(j - q.oy);
                const left = u < 0 ? 0 : u;
                const top = v < 0 ? 0 : v;
                const right = Math.min(px.w, x0 + edge(i - q.ox + 1));
                const bottom = Math.min(px.h, y0 + edge(j - q.oy + 1));
                if (left >= right || top >= bottom)
                    continue;
                if (left < used[0])
                    used[0] = left;
                if (top < used[1])
                    used[1] = top;
                if (right > used[2])
                    used[2] = right;
                if (bottom > used[3])
                    used[3] = bottom;
                // It's over four pixels at most: ask once for each.
                for (let n = top; n < bottom;) {
                    const row = Math.floor(n / k);
                    const down = Math.min(bottom, (row + 1) * k);
                    for (let m = left; m < right;) {
                        const col = Math.floor(m / k);
                        const along = Math.min(right, (col + 1) * k);
                        if (!shows || shows(col, row))
                            for (let e = n; e < down; e++)
                                for (let f = m, at = e * px.w + m; f < along; f++, at++) {
                                    if (a === 255)
                                        words[at] = c;
                                    else
                                        lay(d, at * 4, s[o * 4], s[o * 4 + 1], s[o * 4 + 2], a / 255);
                                }
                        m = along;
                    }
                    n = down;
                }
            }
    }
    /** As `put`, where each of its places is one px of what's put there: only those px there's anything on (`at`, counted along rows `wide` long), as the picture keeps their colours. (x, y): where the first of them is. */
    stamp(at, col, cols, wide, high, x, y) {
        const { px, used } = this;
        const words = (this.words ??= new Uint32Array(px.data.buffer));
        const whole = x >= 0 && y >= 0 && x + wide <= px.w && y + high <= px.h;
        if (x >= px.w || y >= px.h || x + wide <= 0 || y + high <= 0)
            return;
        for (let n = 0; n < at.length; n++) {
            const j = (at[n] / wide) | 0;
            const i = at[n] - j * wide;
            if (!whole && (x + i < 0 || x + i >= px.w || y + j < 0 || y + j >= px.h))
                continue;
            const o = (y + j) * px.w + x + i;
            const c = cols[col[n]];
            if (c >>> 24 === 255)
                words[o] = c;
            else
                lay(px.data, o * 4, c & 255, (c >>> 8) & 255, (c >>> 16) & 255, (c >>> 24) / 255);
        }
        used[0] = Math.min(used[0], Math.max(0, x));
        used[1] = Math.min(used[1], Math.max(0, y));
        used[2] = Math.max(used[2], Math.min(px.w, x + wide));
        used[3] = Math.max(used[3], Math.min(px.h, y + high));
    }
    /** What's on it, on `to` (a picture just big enough; made if there's none that is), and where that is on it. */
    cut(to) {
        const { used, px, k } = this;
        if (used[2] <= used[0])
            return null;
        // (To the nearest few pixels, so that its size seldom changes.)
        const step = 8 * k;
        const [x, y] = [Math.floor(used[0] / step) * step, Math.floor(used[1] / step) * step];
        const [w, h] = [Math.min(px.w, Math.ceil(used[2] / step) * step) - x, Math.min(px.h, Math.ceil(used[3] / step) * step) - y];
        const out = to(w, h);
        const [from, into] = [new Uint32Array(px.data.buffer), new Uint32Array(out.data.buffer)];
        for (let j = 0; j < h; j++)
            into.set(from.subarray((y + j) * px.w + x, (y + j) * px.w + x + w), j * w);
        return { px: out, x: x / k, y: y / k };
    }
}
const drawnOn = new Map();
/**
 * Draw somebody or something small that glides, standing (or hanging) at
 * (x, y) wherever between pixels that is. `draw` is given somewhere of its own to
 * do it, and where on it: whole numbers, so that it always comes out the same,
 * and no part of it moves without the rest. `reach`: how far it goes to either
 * side, up, and down. `shows`: only on pixels it says (for what's behind something).
 */
export function sprite(p, x, y, reach, draw, shows) {
    const [side, up, down] = reach.map((v) => Math.ceil(v / 4) * 4);
    if (x + side < -p.ox || x - side > p.w - p.ox || y + down < -p.oy || y - up > p.h - p.oy)
        return;
    const [w, h] = [side * 2 + 1, up + down + 1];
    const key = (side * 1024 + up) * 1024 + down;
    let q = drawnOn.get(key);
    if (!q)
        drawnOn.set(key, (q = Object.assign(new Px(w, h), { glass: true, ox: side, oy: up })));
    q.data.fill(0);
    draw(q, 0, 0);
    const at = shows && ((i, j) => shows(i - p.ox, j - p.oy));
    if (p.crisp)
        return p.crisp().put(q, x + p.ox, y + p.oy, at);
    const [x0, y0] = [Math.round(x + p.ox) - side, Math.round(y + p.oy) - up];
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            const o = (j * w + i) * 4;
            if (q.data[o + 3] && (!at || at(x0 + i, y0 + j)))
                p.set(x0 + i - p.ox, y0 + j - p.oy, [q.data[o], q.data[o + 1], q.data[o + 2]], q.data[o + 3] / 255);
        }
}
/** How much finer than the rest of a room its sharp layer is, and what's drawn with `sharply`. */
export const SHARP = 2;
/**
 * As `sprite`, for what's drawn SHARP times as finely as the room: (x, y) and
 * `reach` are in the room's px, but on what `draw` is given they're its own, SHARP to each.
 */
export function sharply(p, x, y, reach, draw, shows) {
    const [side, up, down] = reach.map((v) => Math.ceil((v * SHARP) / 8) * 8);
    if (x + side < -p.ox || x - side > p.w - p.ox || y + down < -p.oy || y - up > p.h - p.oy)
        return;
    const [w, h] = [side * 2 + 2, up + down + 2];
    const key = -((side * 1024 + up) * 1024 + down);
    let q = drawnOn.get(key);
    if (!q)
        drawnOn.set(key, (q = Object.assign(new Px(w, h), { glass: true, ox: side, oy: up })));
    q.data.fill(0);
    draw(q);
    const at = shows && ((i, j) => shows(i - p.ox, j - p.oy));
    if (p.crisp)
        return p.crisp().put(q, x + p.ox, y + p.oy, at, SHARP);
    // (Where there's nothing finer to put it on: to the nearest of its own px, and as much of each as there is.)
    const small = blunted(q, Math.round(x * SHARP), Math.round(y * SHARP));
    for (let j = 0, o = 0; j < small.h; j++)
        for (let i = 0; i < small.w; i++, o += 4) {
            const a = small.data[o + 3];
            if (a && (!at || at(i - small.ox + p.ox, j - small.oy + p.oy)))
                p.set(i - small.ox, j - small.oy, [small.data[o], small.data[o + 1], small.data[o + 2]], a / 255);
        }
}
/** As `sharply`, for something that's always the same and drawn already: `q`, with its own (0, 0) at (x, y). */
export function sharplyKept(p, x, y, q) {
    if (p.crisp)
        return p.crisp().put(q, x + p.ox, y + p.oy, undefined, SHARP);
    sharply(p, x, y, [q.ox / SHARP + 1, q.oy / SHARP + 1, (q.h - q.oy) / SHARP + 1], (o) => o.blit(q, -q.ox, -q.oy));
}
/** A sharp picture as the room's own px show it. (x, y): where its (0, 0) is, in its own px. */
export function blunted(q, x = 0, y = 0) {
    const [x0, y0] = [Math.floor((x - q.ox) / SHARP), Math.floor((y - q.oy) / SHARP)];
    const [dx, dy] = [x - q.ox - x0 * SHARP, y - q.oy - y0 * SHARP];
    const out = new Px(Math.ceil((q.w + dx) / SHARP), Math.ceil((q.h + dy) / SHARP));
    [out.ox, out.oy, out.glass] = [-x0, -y0, true];
    const [s, d] = [q.data, out.data];
    const words = new Uint32Array(s.buffer, s.byteOffset, q.w * q.h);
    const into = new Uint32Array(d.buffer);
    const [wide, high] = [out.w, out.h];
    // (Every frame, for all that glides on a coarse screen: so it's written out plainly.)
    for (let j = 0, o = 0; j < high; j++) {
        const n0 = j * SHARP - dy;
        const inside = n0 >= 0 && n0 + 1 < q.h;
        for (let i = 0; i < wide; i++, o++) {
            const m0 = i * SHARP - dx;
            if (inside && m0 >= 0 && m0 + 1 < q.w) {
                // Mostly there's nothing there, or all of one colour.
                const at = n0 * q.w + m0;
                const c = words[at];
                if (c === words[at + 1] && c === words[at + q.w] && c === words[at + q.w + 1]) {
                    if (c)
                        into[o] = c;
                    continue;
                }
            }
            let r = 0;
            let g = 0;
            let b = 0;
            let a = 0;
            for (let n = Math.max(0, n0); n < n0 + SHARP && n < q.h; n++)
                for (let m = Math.max(0, m0); m < m0 + SHARP && m < q.w; m++) {
                    const k = (n * q.w + m) * 4;
                    const e = s[k + 3];
                    r += s[k] * e;
                    g += s[k + 1] * e;
                    b += s[k + 2] * e;
                    a += e;
                }
            if (!a)
                continue;
            const to = o * 4;
            d[to] = r / a;
            d[to + 1] = g / a;
            d[to + 2] = b / a;
            d[to + 3] = a / (SHARP * SHARP);
        }
    }
    return out;
}
/** Room for the light round something that has a picture of its own (px). */
const ROUND_IT = 22;
/**
 * As `sprite`, for something between two layers, that goes by at a `rate` of its
 * own: it has a picture to itself, which the page moves. (x, y): where it is
 * looking straight ahead; `now`: how much further along the layer being painted
 * it is just now, for `shows`, and for a picture that's all one. `light`: what
 * shines round it, under it.
 */
export function spriteApart(p, id, x, y, { rate, now }, reach, draw, shows, light) {
    if (!p.apart) {
        light?.(p, x + now, y);
        return sprite(p, x + now, y, reach, draw, shows);
    }
    const [side, up, down] = reach.map((v) => Math.ceil(v) + (light ? ROUND_IT : 0));
    const px = Object.assign(new Px(side * 2 + 1, up + down + 1), { glass: true, ox: side, oy: up });
    light?.(px, 0, 0);
    // (`shows` goes by the layer's own pixels.)
    sprite(px, 0, 0, reach, draw, shows && ((i, j) => shows(Math.round(x + now) + i, Math.round(y) + j)));
    p.apart({ id, px, x, y, rate });
}
/** A speck of something, `w`×`h`, wherever it is: shared by the pixels it's over. */
export function drift(p, x, y, c, a = 1, w = 1, h = 1) {
    if (a <= 0)
        return;
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    for (let j = y0; j < y + h; j++) {
        const v = Math.min(j + 1, y + h) - Math.max(j, y);
        if (v > 0.02)
            for (let i = x0; i < x + w; i++) {
                const u = Math.min(i + 1, x + w) - Math.max(i, x);
                if (u > 0.02)
                    p.set(i, j, c, a * u * v);
            }
    }
}
