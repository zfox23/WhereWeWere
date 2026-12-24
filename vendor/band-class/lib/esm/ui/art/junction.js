/**
 * Band Class art — Sky junction: the balcony of a signal box above a sea of
 * cloud, and in front of it the Knot, where a dozen railway lines go over,
 * under and through each other.
 *
 * The Knot is a model in three dimensions, seen a little from above: `x`
 * across, `d` toward us, `h` up. Everything painted in it goes through one
 * depth map (`Model`), so what passes behind what comes by itself, for the
 * trains that run on it live, too. Trains keep their own time.
 */
import { hex, mix, rng } from '../pixel';
import { bayer, noise, rough, screen, speck, tone, vivid } from './canvas';
import { globe, twinkle } from './future';
import { COATS, clouds, dye, folk, leafy, milkyWay, tinter, tones, tuft } from './land';
import { bar } from './lights';
import { bigText, cat, daylight, isDark, sky, steam } from './scenery';
import { INK, blob, boards, box, distance, ell, extra, glowAt, limb, mod, paint, passing, plant, poly, ramp, secret, shadow, stands, within } from './stage';
import { billows } from './worlds';
const { abs, atan2, ceil, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const WHITE = [255, 255, 255];
/** Where the clouds lie at d = 0; and how far down the picture a step toward us is. */
const SEA = 205;
const TILT = 0.28;
const yOf = (d, h) => SEA + d * TILT - h;
/** A picture that knows how near everything in it is. */
class Model {
    p;
    w;
    ox;
    oy;
    near;
    constructor(p, w = p.w, ox = p.ox, oy = p.oy) {
        this.p = p;
        this.w = w;
        this.ox = ox;
        this.oy = oy;
        this.near = new Float32Array(p.w * p.h).fill(-1e9);
    }
    at(x, y) {
        const i = round(x + this.ox);
        const j = round(y + this.oy);
        return i < 0 || j < 0 || i >= this.w || j >= this.p.h ? -1 : j * this.w + i;
    }
    /** Paint a point, if nothing nearer is there already. */
    put(x, d, h, col) {
        this.dot(x, yOf(d, h), d, col);
    }
    /** The same, by where it is in the picture. */
    dot(x, y, d, col) {
        const i = this.at(x, y);
        if (i < 0 || d < this.near[i] - 0.02)
            return;
        this.near[i] = d;
        this.p.set(x, y, col);
    }
    /** Would something here, this near, be seen? */
    seen(x, y, d) {
        const i = this.at(x, y);
        return i >= 0 && d >= this.near[i];
    }
    /** What's been painted since `was` is in front of everything. */
    cover(was) {
        const now = new Uint32Array(this.p.data.buffer);
        for (let i = 0; i < now.length; i++)
            if (now[i] !== was[i])
                this.near[i] = 1e9;
    }
}
/** A smooth line through these points. */
function lay(pts, closed = false) {
    const at = (i) => (closed ? pts[mod(i, pts.length)] : pts[clamp(i, 0, pts.length - 1)]);
    const fine = [];
    const last = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < last; i++) {
        const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        for (let s = 0; s < 60; s++) {
            const t = s / 60;
            const f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t ** 3);
            fine.push([f(0), f(1), f(2)]);
        }
    }
    fine.push(at(last));
    const out = [];
    let left = 0;
    for (let i = 1; i < fine.length; i++) {
        const [a, b] = [fine[i - 1], fine[i]];
        const long = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        for (; left < long; left++)
            out.push([a[0] + ((b[0] - a[0]) * left) / long, a[1] + ((b[1] - a[1]) * left) / long, a[2] + ((b[2] - a[2]) * left) / long]);
        left -= long;
    }
    const n = out.length;
    const l = { n, x: new Float32Array(n), d: new Float32Array(n), h: new Float32Array(n), ax: new Float32Array(n), ad: new Float32Array(n), round: closed };
    out.forEach(([x, d, h], i) => {
        const a = out[closed ? mod(i - 2, n) : max(0, i - 2)];
        const b = out[closed ? mod(i + 2, n) : min(n - 1, i + 2)];
        const [tx, td] = [b[0] - a[0], b[1] - a[1]];
        const long = hypot(tx, td) || 1;
        [l.x[i], l.d[i], l.h[i], l.ax[i], l.ad[i]] = [x, d, h, -td / long, tx / long];
    });
    return l;
}
/** Round and round a spire at (x, d), `r` from it, from height `h0` to `h1`: `turns` of it, from angle `a` on (0: to the right, a quarter: toward us). */
const coil = (x, d, r, h0, h1, turns, a) => {
    const n = ceil(abs(turns) * 8);
    return Array.from({ length: n + 1 }, (_, i) => {
        const t = (a + (turns * i) / n) * PI * 2;
        return [x + cos(t) * r, d + sin(t) * r, h0 + ((h1 - h0) * i) / n];
    });
};
const HALF = 3;
/** The way itself: ballast, sleepers and two rails. */
function way(m, l, o, i, half = HALF) {
    for (let w = -half; w <= half; w += 0.5) {
        const [x, d] = [l.x[i] + l.ax[i] * w, l.d[i] + l.ad[i] * w];
        const rail = abs(abs(w) - 1.5) < 0.3;
        m.put(x, d, l.h[i], o.air(rail ? o.bed[4] : i % 4 < 2 && abs(w) < 2.3 ? o.bed[1] : tone(o.bed, 0.5 + (speck(round(x), round(d), o.seed) - 0.5) * 0.4, round(x), i), d, l.h[i]));
    }
}
/** A viaduct of stone, arch on arch, down into the cloud. */
function stone(m, l, o) {
    const deep = 4;
    const tall = o.bay * 1.7;
    const r = o.bay * 0.36;
    for (let i = 0; i < l.n; i++) {
        way(m, l, o, i);
        const u = mod(i, o.bay) - o.bay / 2;
        const pier = abs(u) > r;
        const legs = !o.legs || o.legs(l.x[i], l.d[i], l.h[i]);
        for (const e of [-1, 1]) {
            const [x, d] = [l.x[i] + l.ax[i] * HALF * e, l.d[i] + l.ad[i] * HALF * e];
            const lit = 0.5 + 0.24 * l.ax[i] * e * o.side + 0.1 * l.ad[i] * e;
            // A kerb, and then the wall under it.
            m.put(x, d, l.h[i] + 1, o.air(tone(o.cols, lit + 0.3, i, 0), d, l.h[i]));
            for (let j = 0; j < l.h[i] + 24; j++) {
                const row = floor((j - deep) / tall);
                const k = mod(j - deep, tall);
                const arch = j < deep || (row < (o.tiers ?? 1) && (k < r - sqrt(max(0, r * r - u * u)) || (k > tall - deep && legs)));
                if (!arch && !(pier && legs)) {
                    if (row >= (o.tiers ?? 1) || !legs)
                        break;
                    continue;
                }
                const block = speck(floor((i + (floor(j / 2) % 2) * 2) / 4), floor(j / 2), o.seed);
                const v = lit + (block - 0.5) * 0.3 + (j === deep - 1 || (k < 1 && j > deep) ? -0.22 : 0) - (pier && abs(u) < r + 1 ? 0.1 : 0) + (rough(x / 9, j / 9, o.seed, 2) - 0.5) * 0.35;
                m.put(x, d, l.h[i] - j, o.air(tone(o.cols, v, round(x), j), d, l.h[i] - j));
            }
        }
        // The flanks of the piers, in shade.
        if (pier && legs && abs(u) < r + 1.5)
            for (let w = -HALF + 0.5; w < HALF; w += 0.5)
                for (let j = deep; j < l.h[i] + 24; j++) {
                    const [x, d] = [l.x[i] + l.ax[i] * w, l.d[i] + l.ad[i] * w];
                    m.put(x, d, l.h[i] - j, o.air(o.cols[j % 5 === 0 ? 0 : 1], d, l.h[i] - j));
                }
    }
}
/** A girder bridge on lattice pylons. */
function iron(m, l, o) {
    const deep = 6;
    for (let i = 0; i < l.n; i++) {
        way(m, l, o, i, 2.5);
        const u = mod(i, 8) / 8;
        for (const e of [-1, 1]) {
            const [x, d] = [l.x[i] + l.ax[i] * 2.5 * e, l.d[i] + l.ad[i] * 2.5 * e];
            const lit = 0.5 + 0.26 * l.ax[i] * e * o.side + 0.12 * l.ad[i] * e;
            m.put(x, d, l.h[i] + 1, o.air(tone(o.cols, lit + 0.3, i, 0), d, l.h[i]));
            for (let j = 0; j <= deep; j++) {
                const v = j === 0 || j === deep ? lit : abs(u - j / deep) < 0.1 || abs(1 - u - j / deep) < 0.1 ? lit - 0.08 : u < 0.1 ? lit - 0.16 : -1;
                if (v >= 0)
                    m.put(x, d, l.h[i] - j, o.air(tone(o.cols, v, i, j), d, l.h[i] - j));
            }
        }
        // A pylon: two legs, spreading as they go down, laced together.
        if (mod(i, o.bay) !== floor(o.bay / 2) || (o.legs && !o.legs(l.x[i], l.d[i], l.h[i])))
            continue;
        for (let j = deep; j < l.h[i] + 24; j++) {
            const half = 2.5 + j * 0.022;
            const f = mod(j, 9) / 9;
            for (let w = -half; w <= half; w += 0.5) {
                const v = abs(w) > half - 1 ? 0.5 + (w > 0 ? 0.2 : -0.12) * o.side : f < 0.12 ? 0.4 : abs(w / half - (f * 2 - 1)) < 0.24 ? 0.3 : -1;
                if (v >= 0)
                    m.put(l.x[i] + w, l.d[i], l.h[i] - j, o.air(tone(o.cols, v, i, j), l.d[i], l.h[i] - j));
            }
        }
    }
}
/** The line that's hung: which way is up from its rail, for each px of it, as it loops (in the plane of the picture). */
function ups(l) {
    return Array.from({ length: l.n }, (_, i) => {
        const [a, b] = [max(0, i - 2), min(l.n - 1, i + 2)];
        const [tx, th] = [l.x[b] - l.x[a], l.h[b] - l.h[a]];
        const long = hypot(tx, th) || 1;
        return [-th / long, tx / long];
    });
}
/** Its rail: a fat red tube with the running rails under it, held up by the shoulder from pylons behind. */
function hung(m, l, up, o) {
    for (let i = 0; i < l.n; i++) {
        const [ux, uh] = up[i];
        for (let j = -1; j <= 3; j += 0.5) {
            const v = j < 0 ? 0.12 : 0.52 + 0.19 * (j - 1) * uh + 0.14 * (j - 1) * ux * o.side;
            m.put(l.x[i] + ux * j, l.d[i] + 1, l.h[i] + uh * j, o.air(j < 0 && i % 4 === 0 ? o.bed[4] : tone(o.cols, v, i, round(j)), l.d[i], l.h[i]));
        }
    }
    for (const px of o.posts) {
        // The first time it comes by there.
        let i = 0;
        while (i < l.n - 1 && l.x[i] < px)
            i++;
        const [x, d, h] = [l.x[i], l.d[i] - 6, l.h[i]];
        for (let j = -10; j < h + 24; j++)
            for (let w = -1.5; w <= 1.5; w += 0.5)
                m.put(x - 5 + w, d, h - j, o.air(tone(o.bed, 0.5 + (w / 3) * o.side, i, j), d, h - j));
        for (let w = -7; w <= 1; w += 0.5)
            for (let j = 0; j < 3; j++)
                m.put(x + w, d, h + 10 - j - max(0, w + 1) * 2, o.air(o.bed[j ? 2 : 4], d, h));
        for (let j = 3; j < 9; j++)
            m.put(x, d, h + j, o.air(o.bed[3], d, h));
    }
}
/** A spire of rock standing in the cloud, grass on its top. `r(v)`: how thick, from its foot (0) to its top (1). */
function crag(m, o) {
    const foot = -34;
    const wide = (a, h) => o.r(clamp((h - foot) / (o.top - foot))) * (0.8 + 0.44 * rough(cos(a) * 2 + 5, h / 26, o.seed, 3)) + (noise(cos(a) * 7 + 9, h / 7, o.seed + 2) - 0.5) * 3;
    const most = max(o.r(0), o.r(0.5), o.r(1)) + 8;
    for (let h = foot; h <= o.top; h += 0.5)
        for (let a = -0.15; a <= PI + 0.15; a += 0.5 / most) {
            const r = wide(a, h);
            const [x, d] = [o.x + cos(a) * r, o.d + sin(a) * r];
            // Lit by which way it faces; beds of rock, and cracks down it.
            const face = (wide(a - 0.12, h) - wide(a + 0.12, h)) * 0.05 * o.side;
            const bed = speck(floor((h + 5 * noise(cos(a) * 3, h / 30, o.seed + 4)) / 7), 1, o.seed);
            let v = 0.46 + cos(a) * 0.24 * o.side - face + (bed - 0.5) * 0.22 + (rough(cos(a) * r * 0.24, h / 4, o.seed + 6, 3) - 0.5) * 0.8;
            if (abs(rough(cos(a) * 5, h / 40, o.seed + 8, 2) - 0.5) < 0.016)
                v -= 0.3;
            // Moss runs over the edge, and down.
            const moss = o.top - h < 3 + 11 * noise(cos(a) * 6 + 3, 1, o.seed + 9) || (rough(cos(a) * 4, h / 9, o.seed + 10, 3) > 0.62 && bed > 0.4);
            m.put(x, d, h, o.air(tone(moss ? o.grass : o.cols, v + (moss ? 0.08 : 0), round(x), round(h)), d, h));
        }
    for (let q = 0; q <= 1; q += 0.5 / most)
        for (let a = 0; a < PI * 2; a += 0.5 / max(1, most * q)) {
            const r = wide(abs(a > PI ? 2 * PI - a : a), o.top) * q;
            const [x, d] = [o.x + cos(a) * r, o.d + sin(a) * r];
            m.put(x, d, o.top, o.air(tone(o.grass, 0.62 + (rough(x / 5, d / 6, o.seed + 11, 3) - 0.5) * 0.9, round(x), round(d)), d, o.top));
        }
}
/** Where a line goes into a hill or comes out of it: a stone mouth round the dark. */
function mouths(m, l, hill, o) {
    let was = false;
    for (let i = 0; i < l.n; i++) {
        const in_ = hypot(l.x[i] - hill.x, l.d[i] - hill.d) < hill.r;
        if (in_ !== was && i) {
            const out = in_ ? -1 : 1;
            for (let w = -6; w <= 6; w += 0.5)
                for (let j = -1; j < 14; j += 0.5) {
                    const q = hypot(w, max(0, j - 5));
                    if (q > 6.2 || (j > 10.6 && abs(w) > 3))
                        continue;
                    const [x, d] = [l.x[i] + l.ax[i] * w, l.d[i] + l.ad[i] * w];
                    const deep = q < 4;
                    // (A few px out of the rock, so it stands proud of it.)
                    m.put(x, d + (deep ? 6 : 9), l.h[i] + j + (deep ? 6 : 9) * TILT, o.air(deep ? [22, 16, 34] : tone(o.cols, 0.62 + (floor(atan2(j - 5, w) * 3) % 2 ? 0.16 : -0.06), round(x), round(j)), d, l.h[i] + j));
                }
            i += out > 0 ? 8 : 4;
        }
        was = in_;
    }
}
const CAR = 13;
/** Is this bit of a car a window? */
const pane = (l, engine, a, j) => engine ? a < -0.22 && j > 3 && j < 6 : (l.load === 'coach' || l.load === 'sleeper') && j >= 3 && j < 5 && abs(a) < 0.44 && mod(a * CAR + 0.5, 3) < 2;
/** One side of a car: what's `a` along it (-0.5 to 0.5) and `j` up. Null: nothing. */
function flank(l, engine, a, j, k, glow, lit) {
    if (j < 1)
        return abs(abs(a) - 0.3) < 0.1 ? INK : l.engine[0];
    if (engine) {
        // The boiler, low; the cab at the back; the chimney at the front.
        if (a < -0.22)
            return j > 6 ? l.roof : j > 3 && j < 6 ? mix(l.engine[1], glow, lit) : l.engine[2];
        if (j > 4.5)
            return a > 0.24 && a < 0.38 ? INK : abs(a - 0.02) < 0.07 && j < 6 ? hex('#e8b84a') : null;
        return abs(a - 0.1) < 0.03 || abs(a + 0.12) < 0.03 ? hex('#e8b84a') : l.engine[j > 3 ? 3 : 2];
    }
    if (l.load === 'timber')
        return j < 2 ? l.body[1] : j < 5.5 && abs(a) < 0.44 ? tones('#7a4c2c', '#a8703e', '#d09a5c')[(floor(j) + (a > 0 ? 1 : 0)) % 3] : null;
    if (l.load === 'fruit')
        return j < 4 ? l.body[mod(round(a * 10), 3) ? 2 : 1] : j < 5.6 && abs(a) < 0.42 ? tones('#f08a3a', '#e0483a', '#f2cc4a', '#8ac04a')[k % 4] : null;
    if (l.load === 'milk')
        return j < 2 ? l.body[1] : j < 6 && mod(a * 10 + 5, 2.5) < 1.9 ? (j > 5 ? hex('#8a94a4') : hex('#e2e8ee')) : null;
    if (j >= 6)
        return l.roof;
    if (pane(l, false, a, j))
        return mix(hex('#46566e'), glow, l.load === 'sleeper' && speck(k, floor(a * CAR / 3), 5) < 0.3 ? lit * 0.25 : lit);
    return j < 3 ? l.body[2] : l.body[4];
}
const wrap = (l, s) => (l.round ? mod(s, l.n) : s);
/** Steps along a car, and up it. */
const ALONG = 15;
/** A car's side, lit: a colour for each of ALONG by 8 places, or nothing. (The same few are asked for every frame.) */
const sides = new WeakMap();
function sideOf(l, k, light, glow, lit) {
    let all = sides.get(l);
    if (!all)
        sides.set(l, (all = []));
    // (The engine; and four cars, over and over.)
    const n = k ? 1 + (k % 4) : 0;
    return (all[n] ??= Array.from({ length: ALONG * 8 }, (_, q) => {
        const [a, j] = [floor(q / 8) / (ALONG - 1) - 0.5, q % 8];
        const col = flank(l, !k, a, j, n, glow, lit);
        return col && (lit > 0.3 && pane(l, !k, a, j) ? col : light(col));
    }));
}
/** A train on the Knot: engine first, everything hidden that's behind something. */
function train(p, model, s, clock, c, light, glow, lit) {
    const l = s.line;
    const way = s.speed < 0 ? -1 : 1;
    const long = s.cars * (CAR + 1);
    const span = l.round ? l.n : l.n + long * 2;
    const head = mod(s.from * span + clock * abs(s.speed), span) - (l.round ? 0 : long * 0.5);
    let nose = null;
    for (let k = 0; k < s.cars; k++)
        for (let e = 0; e < ALONG; e++) {
            const a = e / (ALONG - 1) - 0.5;
            let q = head - k * (CAR + 1) + a * CAR;
            if (way < 0)
                q = l.n - q;
            q = wrap(l, q);
            if (q < 0 || q >= l.n)
                continue;
            const i = floor(q);
            const x = l.x[i];
            if (x < c.from - 6 || x > c.to + 6)
                continue;
            const side = sideOf(s.livery, k, light, glow, lit);
            const near = l.ad[i] < 0 ? -1 : 1;
            const [d, h] = [l.d[i], l.h[i]];
            // The side toward us; at its ends and along its roof, all the way across.
            const across = e === 0 || e === ALONG - 1 || abs(l.ad[i]) < 0.3;
            for (let j = 7; j >= 0; j--) {
                const col = side[e * 8 + j];
                if (!col)
                    continue;
                for (let w = across || j === 7 ? -2 : 2; w <= 2; w += 2) {
                    const [xx, dd] = [x + l.ax[i] * w * near, d + l.ad[i] * w * near];
                    const y = yOf(dd, h + 1 + j);
                    if (model.seen(xx, y, dd + 1.2))
                        p.set(xx, y, col);
                }
            }
            if (k === 0 && a > 0.4 && model.seen(x, yOf(d, h + 5), d + 3))
                nose = [x, yOf(d, h + 5)];
            if (k === 0 && s.steams && e === 11)
                for (let g = 0; g < 7; g++) {
                    // Its smoke, left behind where it was.
                    const age = mod(clock * 0.9 + g / 7, 1) * 0.9;
                    const was = wrap(l, q - way * age * abs(s.speed));
                    if (was < 0 || was >= l.n)
                        continue;
                    const w = floor(was);
                    const [gx, gy] = [l.x[w] + age * 3, yOf(l.d[w], l.h[w] + 9 + age * 13)];
                    const r = 1 + age * 3.4;
                    if (model.seen(gx, gy, l.d[w] + 3))
                        for (let v = -r; v <= r; v++)
                            for (let u = -r; u <= r; u++)
                                if (u * u + v * v <= r * r && (1 - age) > bayer(round(gx + u), round(gy + v)))
                                    p.set(gx + u, gy + v, light([244, 240, 246]), 0.75);
                }
        }
    return nose;
}
/** How long the hung train takes over every px of its line: quick below, slow over the top of the loop. */
function fall(l) {
    const most = l.h.reduce((a, b) => max(a, b), 0);
    const till = new Float32Array(l.n + 1);
    for (let i = 0; i < l.n; i++)
        till[i + 1] = till[i] + 1 / sqrt(26 ** 2 + 90 * (most - l.h[i]));
    const time = till[l.n];
    return {
        time,
        when: (i) => till[i],
        at: (t) => {
            let [a, b] = [0, l.n];
            while (b - a > 1) {
                const c = (a + b) >> 1;
                if (till[c] <= t)
                    a = c;
                else
                    b = c;
            }
            return a + (t - till[a]) / (till[a + 1] - till[a] || 1);
        },
    };
}
// --- the room -------------------------------------------------------------------------------------
/** Land hanging in the air: grass on top, rock tapering away under it. Gives how far down its rock goes at `x`. */
function island(put, o) {
    const under = (i) => {
        const e = max(0, 1 - (i / o.w) ** 2);
        return e ** 0.8 * o.deep * (0.45 + 0.9 * noise(i / 7, 1, o.seed)) * (0.7 + 0.5 * noise(i / 2.6, 2, o.seed));
    };
    const lip = (i) => o.w * 0.09 * sqrt(max(0, 1 - (i / o.w) ** 2));
    for (let i = -o.w; i <= o.w; i++) {
        const to = under(i) + lip(i);
        const turf = lip(i) + 2 + 5 * noise(i / 4, 3, o.seed);
        for (let j = -lip(i); j < to; j++) {
            const [x, y] = [o.x + i, o.y + j];
            const lean = (i / o.w) * o.side;
            const v = 0.52 + lean * 0.26 + (rough(x / 5, y / 7, o.seed + 5, 3) - 0.5) * 0.9 - (j / max(1, to)) * 0.2;
            put(x, y, j < lip(i) ? tone(o.grass, 0.68 + (rough(x / 4, y / 2, o.seed + 6, 2) - 0.5) * 0.8, x, round(y)) : j < turf ? tone(o.grass, 0.24 + lean * 0.2 + (speck(x, round(y), o.seed) - 0.5) * 0.5, x, round(y)) : tone(o.rock, v, x, round(y)));
        }
    }
}
/** A cottage, gable to the side: `w` wide. Gives where its windows are. */
function cottage(put, x, y, w, wall, roof, side, seed) {
    const tall = round(w * 0.62);
    const panes = [];
    for (let i = 0; i < w; i++)
        for (let j = 0; j < tall; j++) {
            const pane = mod(i - 2, 5) < 2 && i > 1 && i < w - 2 && j > 1 && j < 5;
            if (pane && mod(i - 2, 5) === 0 && j === 2)
                panes.push([x + i, y - 4]);
            put(x + i, y - j, pane ? wall[0] : tone(wall, 0.6 + (i / w - 0.5) * 0.4 * side + (speck(i, j, seed) - 0.5) * 0.3, x + i, y - j));
        }
    const up = round(w * 0.5);
    for (let j = 0; j < up; j++)
        for (let i = -2 + j * 0.45; i < w + 2 - j * 0.45; i++)
            put(x + i, y - tall - j, tone(roof, (j % 2 ? 0.62 : 0.42) + (i / w - 0.5) * 0.36 * side, round(x + i), y - j));
    for (let j = 0; j < 4; j++)
        for (const i of [0, 1])
            put(x + round(w * 0.7) + i, y - tall - up + 1 - j, wall[1]);
    return panes;
}
export function junction(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const hours = {
        dawn: { sky: ['#5a6cb0', '#9a92c8', '#e2a8bc', '#ffc8a4', '#fff0c8'], amb: [236, 208, 210], fig: [248, 230, 228], rim: [255, 214, 170], rimA: 0.55 },
        day: { sky: ['#2f7ac8', '#58a4dc', '#92ccea', '#c8e8ee', '#f2f4dc'], amb: [255, 252, 244] },
        dusk: { sky: ['#2c2668', '#6a3c8c', '#c05484', '#f88a62', '#ffd284'], amb: [202, 150, 168], fig: [240, 202, 200], rim: [255, 164, 96], rimA: 0.7 },
        night: { sky: ['#05081f', '#0c1238', '#1a2258', '#2e3878', '#4a4c90'], amb: [92, 98, 156], fig: [186, 188, 228], rim: [170, 200, 255] },
    };
    const h = daylight(c, hours[time]);
    const t = tinter(c);
    const dark = isDark(time);
    const night = time === 'night';
    /** How much of the light there is comes from lamps. */
    const power = { dawn: 0.5, day: 0.3, dusk: 0.82, night: 1 }[time];
    const haze = ({ dawn: hex('#f4c4bc'), day: hex('#cfe6ee'), dusk: hex('#e08484'), night: hex('#30387a') })[time];
    const GLOW = [255, 214, 132];
    const lit = { dawn: 0.6, day: 0.12, dusk: 1, night: 1 }[time];
    const HUES = [hex('#ffb347'), hex('#4fd8ff'), hex('#ff6f91'), hex('#8dff9a'), hex('#c08cff'), hex('#ffe66b'), hex('#ff5a4a'), vivid(pal.accent, 0.64)];
    c.outdoors = true;
    c.floor = [[62, 290], [404, 292], [98, 294], [440, 294]];
    c.wall = [];
    c.gear = [304, 284];
    // --- the sky, and a moon that never sets ---
    sky(c, L, T, R - L, 200 - T, { r: 11, hour: h, clouds: 0, stars: 1.6, arc: { x0: 226, x1: 468, hz: 190, top: 150 } });
    if (night)
        milkyWay(c, 520, 250, 190, 38);
    const MOON = { x: 62, y: 46, r: 28.2 };
    const face = time === 'day' ? tones('#8cb8d8', '#a4cce2', '#bcdcea', '#d6ecf0') : tones('#8a7ca8', '#b4a2c0', '#d8c6d2', '#f2e4dc', '#fffaf0');
    globe(bg, c, {
        ...MOON, sun: { dawn: [0.8, 0.1, 0.4], day: [0.6, -0.6, 0.4], dusk: [0.8, 0.1, 0.5], night: [0.4, -0.2, 0.9] }[time], dark: hex(h.sky[1]), air: time === 'day' ? [224, 244, 250] : [255, 232, 220], halo: 9,
        face: (u, v, x, y) => {
            let k = 0.6 + (rough(u * 2.4 + 4, v * 2.4 + 2, 901, 4) - 0.5) * 1.6;
            for (const [a, b, r] of [[0.3, -0.24, 0.16], [-0.26, 0.3, 0.13], [-0.4, -0.3, 0.09], [0.16, 0.44, 0.08]]) {
                const d = hypot(u - a, v - b) / r;
                if (d < 1)
                    k -= d > 0.78 ? -0.26 : 0.2;
            }
            return tone(face, k, x, y);
        },
    });
    clouds(c, { cols: { dawn: ['#a88cb8', '#f0b0b4', '#fff0d8'], day: ['#a4c8dc', '#e4f0f2', '#ffffff'], dusk: ['#5c3478', '#d05c80', '#ffb070'], night: ['#0e1238', '#20264e', '#3c4478'] }[time], cover: 0.16, to: 150, low: time !== 'day', size: 74, seed: 903 });
    if (time !== 'day')
        within(c, (p, m) => twinkle(p, m, { from: c.from, to: c.to, y0: T + 4, y1: 130, n: night ? 90 : 30, seed: 904, span: [L, R], at: (x, y) => hypot(x - MOON.x, y - MOON.y) > 34 }));
    // The Last Express: made of stars (of cloud and gold, by day), it lays its own line, round the moon and away.
    const found = secret(c, ['bell', 'lamp', 'stationcat']);
    const PATH = lay([[660, 0, 92], [560, 0, 128], [450, 0, 168], [340, 0, 186], [230, 0, 184], [150, 0, 178], [84, 0, 200], [30, 0, 190], [16, 0, 156], [44, 0, 124], [90, 0, 124], [108, 0, 156], [86, 0, 186], [30, 0, 204], [-60, 0, 196], [-240, 0, 160]]);
    within(c, (p, m) => {
        const s = found(m);
        if (s > 13)
            return;
        const head = 60 + s * 116 - max(0, s - 4.2) * 40;
        const gone = clamp(13 - s);
        const [pale, warm] = time === 'day' ? [[255, 250, 226], [255, 206, 96]] : [[214, 232, 255], [255, 226, 150]];
        const spot = (q, up, col, a) => {
            const i = round(q);
            if (i < 2 || i >= PATH.n - 2 || PATH.x[i] < c.from - 4 || PATH.x[i] > c.to + 4)
                return;
            const [dx, dy] = [PATH.x[i + 2] - PATH.x[i - 2], PATH.h[i + 2] - PATH.h[i - 2]];
            const long = hypot(dx, dy) || 1;
            // (It runs right to left: up is to its right hand.)
            p.set(PATH.x[i] + (dy / long) * up, yOf(0, PATH.h[i]) + (dx / long) * up, col, a);
        };
        // The way, laid out of light a little ahead of it, and fading behind.
        for (let q = max(2, head - 430); q < min(PATH.n, head + 64); q++) {
            const a = gone * (q > head ? 1 - (q - head) / 64 : clamp(1 - (head - q - 260) / 170));
            for (const u of [0, -3])
                spot(q, u, pale, 0.85 * a);
            if (round(q) % 5 === 0)
                for (let u = -5; u < 2; u++)
                    spot(q, u, warm, 0.7 * a);
        }
        for (let k = 0; k < 8; k++)
            for (let a = 0; a < 32; a += 0.7) {
                const q = head - k * 34 - a;
                const e = a / 32;
                const tall = k ? 15 : e < 0.12 ? 9 : e < 0.62 ? 11 : 17;
                for (let j = 2; j < tall; j++) {
                    const edge = j < 4 || j > tall - 2 || a < 1.4 || a > 30.6;
                    const pane = k ? j > 7 && j < 12 && mod(a, 6) < 3.6 : e > 0.68 && j > 9 && j < 14;
                    const star = speck(round(a * 2) + k * 70, j, 906);
                    const shine = 0.5 + 0.5 * sin(m.clock * 5 + star * 40);
                    spot(q, j, pane ? warm : star > 0.93 ? WHITE : edge ? pale : mix(pale, hex(h.sky[1]), 0.45), gone * (pane ? 0.95 : star > 0.93 ? 0.4 + 0.6 * shine : edge ? 0.92 : 0.6));
                }
                if (!k && e > 0.16 && e < 0.26)
                    for (let j = 11; j < 18; j++)
                        spot(q, j, pale, gone);
                if (!k && mod(a, 8) < 5)
                    for (let j = 0; j < 4; j++)
                        spot(q, j, WHITE, 0.9 * gone);
            }
        // Stars come off its chimney.
        for (let k = 0; k < 60; k++) {
            const age = mod(m.clock * 0.5 + speck(k, 1, 907), 1);
            spot(head - 6 - age * 150, 19 + age * (6 + 16 * speck(k, 2, 907)) + 3 * sin(k + age * 9), k % 3 ? pale : warm, gone * (1 - age));
        }
        const i = clamp(round(head), 0, PATH.n - 1);
        glowAt(p, PATH.x[i], yOf(0, PATH.h[i]) - 7, 40, 34, warm, gone * (time === 'day' ? 0.5 : 0.8));
        for (let k = 1; k < 8; k += 2) {
            const q = clamp(round(head - k * 34 - 16), 0, PATH.n - 1);
            glowAt(p, PATH.x[q], yOf(0, PATH.h[q]) - 7, 32, 24, pale, gone * 0.45);
        }
    });
    distance(c, 0.02);
    // --- a long way off: islands, and lines from one to another ---
    const CLOUD = ({ dawn: tones('#a48cb8', '#d0a4bc', '#f4c4be', '#ffe2cc', '#fff8e4'), day: tones('#98bcd4', '#c0d8e6', '#deecf2', '#f4f9fa', '#ffffff'), dusk: tones('#5c3a7c', '#94488a', '#cc6488', '#f49480', '#ffcc94'), night: tones('#161c4a', '#232c62', '#364280', '#5462a0', '#8290c4') })[time];
    const ROCK = tones('#4a3c54', '#6e5a68', '#94807e', '#bca894', '#e2d2b2');
    const GRASS = tones('#22523c', '#38784a', '#5c9c52', '#92c060', '#cce088');
    const STONE = tones('#5c4a5a', '#8a7070', '#b49a84', '#d8c09a', '#f4e4bc');
    const COPPER = tones('#1e4a50', '#2f7470', '#4e9c8a', '#84c4a6', '#c4ead0');
    const RED = tones('#5a1c30', '#94303a', '#cc4a42', '#ec7a5c', '#ffb48c');
    const farRock = dye(ROCK, h.amb, haze, 0.6);
    const farGrass = dye(GRASS, h.amb, haze, 0.5);
    billows(bg, c, { y0: 178, y1: 236, size: [7, 20], cols: CLOUD, side: h.side, seed: 910, haze, mist: 0.6 });
    const ISLES = [[-96, 124, 27, 34], [18, 152, 18, 20], [160, 128, 15, 16], [330, 120, 19, 24], [452, 112, 25, 34], [566, 140, 28, 30], [-190, 146, 24, 26], [690, 118, 26, 30], [820, 146, 24, 26]];
    // Their lines first, so they run into the hills.
    const SPANS = [[-230, 140, -96, 119], [-96, 119, 18, 149], [18, 149, 160, 125], [160, 125, 330, 117], [330, 117, 452, 109], [452, 109, 566, 137], [566, 137, 690, 115], [690, 115, 1000, 146]];
    const faint = dye(STONE, h.amb, haze, 0.52);
    for (const [x0, y0, x1, y1] of SPANS)
        for (let x = x0; x < x1; x++) {
            const y = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
            bg.rect(x, y, 1, 2, faint[3]);
            const u = mod(x, 8);
            if (u < 2)
                for (let j = 2; j < 60; j++)
                    bg.set(x, y + j, mix(faint[u ? 1 : 2], haze, 0.1), max(0, 1 - j / 60));
            else if (u === 2 || u === 7)
                bg.set(x, y + 2, faint[2]);
        }
    for (const [k, [x, y, w, deep]] of ISLES.entries()) {
        island((a, b, col) => bg.set(a, b, col), { x, y, w, deep, rock: farRock, grass: farGrass, side: h.side, seed: 912 + k * 7 });
        for (let i = 0; i < 4; i++)
            leafy(bg, x - w * 0.6 + (i + speck(i, k, 913)) * w * 0.36, y, 8 + speck(k, i, 914) * 6, farGrass, h.side, 915 + k * 9 + i, { full: 0.7 });
        bg.rect(x + 2, y - 6, 4, 6, faint[4]);
        bg.rect(x + 1, y - 8, 6, 2, dye(RED, h.amb, haze, 0.5)[2]);
        if (dark)
            bg.rect(x + 3, y - 4, 2, 2, GLOW);
    }
    within(c, (p, m) => {
        for (const [k, [x, y, w]] of ISLES.entries())
            if (k % 2 === 0 && x > c.from - 9 && x < c.to + 9) {
                const fx = x - w * 0.5;
                for (let j = 0; j < 62; j++) {
                    const n = noise(fx + k, (j - m.clock * 13) / 4, 916);
                    p.rect(fx, y + 2 + j, 2, 1, mix(t([226, 240, 250]), haze, 0.25), (1 - j / 62) * (n > 0.5 ? 0.95 : 0.55));
                }
            }
        // Trains no longer than a fingernail.
        for (let k = 0; k < 5; k++) {
            const x = -230 + mod(m.clock * (3 + (k % 3)) * (k % 2 ? 1 : -1) + k * 251, 1230);
            const s = SPANS.find(([a, , b]) => x >= a && x < b);
            if (!s || x < c.from || x > c.to)
                continue;
            for (let i = 0; i < 16; i++) {
                const xx = x + i;
                const y = s[1] + ((s[3] - s[1]) * (xx - s[0])) / (s[2] - s[0]);
                if (i % 4 !== 3 && xx < s[2])
                    p.rect(xx, y - 2, 1, 2, dark && i % 2 ? GLOW : mix(t(COATS[k]), haze, 0.35));
            }
        }
    });
    distance(c, 0.04);
    // --- the Knot ---
    const model = new Model(bg);
    const air = (thin, foot = 44) => (col, d, hh) => {
        const v = clamp(thin - d * 0.0018) + 0.7 * clamp(1 - (hh + 8) / foot) ** 1.3;
        return mix(col, haze, floor(min(0.92, v) * 16) / 16);
    };
    const mist = air(0.2);
    const dyed = (v) => dye(v, h.amb);
    const stones = dyed(STONE);
    const bed = dyed(tones('#4a3a44', '#6a5450', '#8e7866', '#b49e82', '#eee2ca'));
    const grass = dyed(GRASS);
    const rock = dyed(ROCK);
    const HILL = { x: 240, d: 0, top: 70 };
    crag(model, { ...HILL, r: (v) => 40 + 20 * v ** 1.4, cols: rock, grass, air: mist, side: h.side, seed: 920 });
    crag(model, { x: 96, d: -10, top: 128, r: (v) => 21 - 4 * v + 5 * max(0, v - 0.86) * 7, cols: rock, grass, air: mist, side: h.side, seed: 930 });
    crag(model, { x: 386, d: -20, top: 110, r: (v) => 22 - 3 * v + 4 * max(0, v - 0.84) * 7, cols: rock, grass, air: mist, side: h.side, seed: 940 });
    const built = (cols, bay, seed, more = {}) => ({ cols: dyed(cols), air: mist, side: h.side, seed, bay, bed, ...more });
    const off = (x, d) => hypot(x - 96, d + 10) > 40 && hypot(x - 386, d + 20) > 41 && hypot(x - 240, d) > 60;
    const lines = {
        ring: lay(Array.from({ length: 16 }, (_, i) => [240 + 116 * cos((i / 8) * PI), 88 * sin((i / 8) * PI), 49]), true),
        // Up round one spire, over behind the clock, and down round the other.
        coils: lay([[-260, 30, 8], [-120, 34, 10], [0, 36, 14], ...coil(96, -10, 33, 20, 112, 3, 0.36), [170, -56, 118], [240, -64, 120], [316, -58, 112], ...coil(386, -20, 34, 100, 22, -2.5, 0.75), [480, 14, 18], [600, 30, 16], [1000, 30, 14]]),
        // A figure of eight, that goes through the hill twice.
        eight: lay([[240, 0, 50], [318, 40, 55], [392, 44, 62], [446, 0, 68], [412, -64, 68], [326, -58, 64], [240, 0, 58], [150, 44, 62], [84, 46, 68], [40, -2, 72], [78, -62, 68], [158, -52, 58]], true),
        long: lay([[-260, -70, 34], [-60, -74, 66], [110, -82, 92], [240, -88, 98], [370, -84, 100], [520, -72, 122], [700, -70, 146], [1000, -70, 180]]),
        low: lay([[-260, 40, 40], [-60, 62, 38], [90, 78, 36], [240, 84, 35], [400, 74, 37], [540, 40, 42], [760, 10, 46], [1000, 0, 50]]),
        // Out of the station, and up round everything.
        high: lay([[262, 40, 72], [330, 64, 80], [408, 50, 90], [450, 0, 102], [410, -66, 116], [330, -78, 130], [240, -80, 140], [140, -76, 146], [40, -60, 150], [-80, -40, 158], [-260, -30, 170]]),
        west: lay([[218, 40, 72], [160, 62, 78], [90, 56, 88], [46, 20, 98], [44, -36, 106], [92, -56, 108], [150, -40, 100], [200, -14, 84]]),
        hung: lay([[-260, 60, 96], [-120, 66, 74], [-20, 74, 88], [48, 82, 118], [92, 86, 122], [138, 88, 98], [186, 90, 72], [240, 90, 66], [292, 90, 68], [326, 90, 80], [336, 89, 102], [318, 88, 121], [296, 87, 117], [288, 86, 98], [302, 86, 78], [336, 86, 69], [386, 84, 86], [430, 80, 114], [474, 74, 118], [530, 66, 84], [620, 56, 74], [760, 50, 100], [1000, 40, 90]]),
    };
    const up = ups(lines.hung);
    const BRICK = tones('#4e2634', '#7c3e40', '#a85e4c', '#cc8a64', '#ecbc8c');
    const STEEL = tones('#22384c', '#36586a', '#548494', '#86b2b8', '#c4e0d8');
    stone(model, lines.ring, built(STONE, 25, 951, { tiers: 1 }));
    stone(model, lines.low, built(BRICK, 28, 952));
    stone(model, lines.eight, built(STONE, 21, 953, { tiers: 1, legs: (x, d) => off(x, d) }));
    iron(model, lines.coils, built(COPPER, 54, 954, { legs: (x, d) => off(x, d) && abs(x - 240) > 50 }));
    iron(model, lines.long, built(STEEL, 70, 955));
    iron(model, lines.high, built(COPPER, 74, 956, { legs: (x, d) => off(x, d) }));
    iron(model, lines.west, built(STEEL, 58, 957, { legs: (x, d) => off(x, d) }));
    hung(model, lines.hung, up, { ...built(RED, 20, 958), bed: dyed(tones('#5a4a3a', '#8a6c44', '#c4984c', '#ecc66c', '#fff0b4')), posts: [-190, -60, 70, 162, 240, 372, 452, 560, 700, 860] });
    for (const l of [lines.eight])
        mouths(model, l, { x: HILL.x, d: HILL.d, r: 57 }, built(STONE, 20, 959));
    // The station, on the hill: two glass halls, and the clock between.
    const FRONT = 34;
    const base = round(yOf(FRONT, HILL.top)) - 1;
    const put = (x, y, col) => model.dot(x, y, FRONT, mix(col, haze, 0.06));
    const copper = dyed(COPPER);
    const cream = dyed(tones('#7a6470', '#b09a92', '#d8c6aa', '#f2e6c8', '#fffae6'));
    const halls = [208, 272];
    for (const hx of halls)
        for (let i = -24; i <= 24; i++) {
            const arc = sqrt(max(0, 24.5 ** 2 - i * i));
            for (let j = 0; j < 13 + arc; j++) {
                const q = hypot(i, max(0, j - 13));
                const v = 0.62 + (i / 24) * 0.2 * h.side + (speck(floor(i / 3), floor(j / 2), 961) - 0.5) * 0.26;
                put(hx + i, base - j, q > 21.6 ? tone(copper, 0.55 + (i / 24) * 0.3 * h.side + (j > 30 ? 0.2 : 0), hx + i, j) : tone(cream, abs(i) > 19 ? v + 0.1 : j < 13 ? v - 0.08 : 0.3, hx + i, j));
            }
        }
    const TX = 240;
    for (let j = 0; j < 82; j++)
        for (let i = -9; i <= 9; i++) {
            const ledge = j === 44 || j === 45 || j > 79;
            const slit = abs(i) < 2 && mod(j, 14) > 5 && mod(j, 14) < 11 && j < 42 && j > 12;
            put(TX + i, base - j, slit ? cream[0] : tone(cream, (ledge ? 0.92 : 0.6) + (i / 9) * 0.3 * h.side + (abs(i) > 7 ? 0.12 : 0) + (speck(floor(i / 3), floor(j / 2), 962) - 0.5) * 0.18, TX + i, j));
        }
    for (const e of [-10, 10])
        for (const j of [44, 45, 80, 81])
            put(TX + e, base - j, cream[3]);
    for (let j = 0; j < 27; j++) {
        const w = j < 5 ? 10 - j * 0.6 : 7 * (1 - (j - 5) / 22) ** 1.3;
        for (let i = -round(w); i <= w; i++)
            put(TX + i, base - 82 - j, tone(copper, 0.5 + (i / max(1, w)) * 0.34 * h.side + (j % 5 === 0 ? 0.14 : 0), TX + i, j));
    }
    for (let j = 0; j < 6; j++)
        put(TX, base - 109 - j, dyed([hex('#f0c45a')])[0]);
    const CLOCK = [TX, base - 62];
    for (let j = -8; j <= 8; j++)
        for (let i = -8; i <= 8; i++)
            if (hypot(i, j) < 8.4)
                put(CLOCK[0] + i, CLOCK[1] + j, hypot(i, j) > 6.8 ? dyed([hex('#c8983c')])[0] : mix(cream[4], GLOW, dark ? 0.7 : 0));
    // Its boiler house: a chimney at each end.
    const VENTS = [[180, base - 40], [300, base - 40]];
    for (const [x, y] of VENTS)
        for (let j = 0; j < 40; j++)
            for (let i = -4; i <= 4; i++)
                if (abs(i) < 3 + (j < 4 || j > 30 ? 1.5 : 0))
                    put(x + i, y + j, j < 4 ? stones[j ? 3 : 4] : tone(dyed(BRICK), 0.5 + (i / 4) * 0.3 * h.side + (j % 3 === 0 ? -0.16 : 0), x + i, j));
    // What stands on the spires: a lamp to steer by, and a mill among trees.
    const onSpire = (d) => (x, y, col) => model.dot(x, y, d, mix(col, haze, 0.14));
    const west = round(yOf(-4, 128));
    for (let j = 0; j < 20; j++)
        for (let i = -4; i <= 4; i++)
            if (abs(i) <= 4 - j * 0.05)
                onSpire(-4)(96 + i, west - j, floor(j / 5) % 2 ? dyed(RED)[i * h.side > 1 ? 3 : 2] : cream[i * h.side > 1 ? 4 : i * h.side < -1 ? 1 : 2]);
    for (let j = 20; j < 31; j++)
        for (let i = -4; i <= 4; i++)
            if (j < 25 ? abs(i) < 4 : abs(i) < (31 - j) * 0.9)
                onSpire(-4)(96 + i, west - j, j < 25 ? (abs(i) > 2 ? copper[1] : mix(cream[4], GLOW, 0.6)) : dyed(RED)[i * h.side > 0 ? 3 : 1]);
    const east = round(yOf(-12, 110));
    const mill = cottage(onSpire(-12), 370, east, 15, cream, dyed(RED), h.side, 964);
    for (let j = 0; j < 24; j++)
        for (let i = -4; i <= 4; i++)
            if (abs(i) < 5 - j * 0.1)
                onSpire(-12)(396 + i, east - j, tone(cream, 0.6 + (i / 4) * 0.3 * h.side, i, j));
    for (let j = 0; j < 6; j++)
        for (let i = -4 + j; i <= 4 - j; i++)
            onSpire(-12)(396 + i, east - 24 - j, dyed(RED)[2]);
    // Who runs on what, at this hour.
    const car = (body, load = 'coach', engine = '#2c4a5c', roof = '#5a5460') => ({ body: ramp(body), roof: hex(roof), engine: ramp(engine), load });
    const cream_ = (body, engine) => {
        const v = car(body, 'coach', engine);
        return { ...v, body: [v.body[0], v.body[1], v.body[2], v.body[3], hex('#f6e8cc')] };
    };
    const [red, green, blue] = [cream_('#c43c3c', '#8c2c34'), cream_('#2f7a5c', '#24583f'), cream_('#3c68b0', '#2c4478')];
    const sleeper = car('#2c3a78', 'sleeper', '#24284c', '#8a90b8');
    const own = cream_('#b0503c');
    own.body = [...ramp(mix(pal.primary, hex('#a04a4a'), 0.4)).slice(0, 4), hex('#f6e8cc')];
    const goods = ({ dawn: [car('#7a8498', 'milk'), car('#7a8498', 'milk', '#8c2c34')], day: [car('#7a5236', 'timber'), car('#8a5c3a', 'fruit', '#24583f')], dusk: [green, blue], night: [sleeper, sleeper] })[time];
    const byDay = !night;
    // The lever on the balcony: which way the ring's trains go.
    const straight = c.is('points');
    const switched = straight ? lines.ring : lines.eight;
    const RUNS = [
        { line: switched, speed: 17, cars: 6, livery: byDay ? red : sleeper, from: 0.18, steams: true },
        { line: switched, speed: 17, cars: 4, livery: goods[1], from: 0.7, steams: true },
        { line: lines.eight, speed: -14, cars: 4, livery: byDay ? green : sleeper, from: 0.86, steams: true },
        { line: lines.coils, speed: 16, cars: 5, livery: byDay ? blue : sleeper, from: 0.24 },
        { line: lines.coils, speed: 16, cars: 4, livery: goods[0], from: 0.62, steams: true },
        { line: lines.coils, speed: 16, cars: 4, livery: red, from: 0.9 },
        { line: lines.long, speed: -26, cars: 8, livery: own, from: 0.5 },
        { line: lines.low, speed: 22, cars: 8, livery: goods[0], from: 0.4, steams: true },
        { line: lines.low, speed: 22, cars: 5, livery: byDay ? green : sleeper, from: 0.8, steams: true },
        { line: lines.high, speed: 13, cars: 4, livery: byDay ? red : sleeper, from: 0.52, steams: true },
        { line: lines.high, speed: 13, cars: 4, livery: byDay ? blue : own, from: 0.05, steams: true },
        { line: lines.west, speed: -12, cars: 3, livery: own, from: 0.4, steams: true },
    ];
    // The rails, each line in a colour of its own: at night they're the only lines there are.
    const ALL = [lines.ring, lines.coils, lines.eight, lines.long, lines.low, lines.high, lines.west];
    // (Both of these once the clouds are painted, that hide some of them.)
    const shown = [];
    const lightUp = () => ALL.forEach((l) => {
        const out = [];
        // (Along its nearer edge, where it can be seen from here.)
        const half = l === lines.ring || l === lines.eight || l === lines.low ? HALF : 2.5;
        for (let i = 0; i < l.n; i++) {
            const e = l.ad[i] < 0 ? -half : half;
            const [x, d] = [l.x[i] + l.ax[i] * e, l.d[i] + l.ad[i] * e];
            const y = yOf(d, l.h[i] + 1);
            const was = out[out.length - 1];
            if (x > L && x < R && !(was && round(was.x) === round(x) && round(was.y) === round(y)) && model.seen(x, y, d + 0.3))
                out.push({ x, y, s: i });
        }
        shown.push(out);
    });
    // Where one goes over another there are sparks.
    const CROSS = [];
    const findCrossings = () => {
        const by = new Map();
        ALL.forEach((l, k) => {
            for (let i = 0; i < l.n; i++) {
                const key = round(l.x[i]) * 4096 + round(yOf(l.d[i], l.h[i]));
                const o = by.get(key);
                const near = l.d[i] + 6;
                if (o !== undefined && o !== k && l.x[i] > L && l.x[i] < R && model.seen(l.x[i], yOf(l.d[i], l.h[i]) - 1, near) && !CROSS.some((q) => hypot(q.x - l.x[i], q.y - yOf(l.d[i], l.h[i])) < 9))
                    CROSS.push({ x: round(l.x[i]), y: round(yOf(l.d[i], l.h[i])), k: CROSS.length });
                by.set(key, k);
            }
        });
    };
    // At night one more line goes up from the clock's hill to the stars.
    const STARS = lay([[300, -30, 100], [352, -40, 128], [424, -44, 146], [470, -50, 164], [440, -54, 184], [400, -56, 196], [430, -60, 214], [560, -60, 236], [760, -60, 262]]);
    c.touch.push({ id: 'clock', kind: 'poke', x: TX - 19, y: CLOCK[1] - 18, w: 38, h: 40, far: true }, { id: 'loop', kind: 'poke', x: 286, y: 112, w: 56, h: 64, far: true });
    const FALLOFF = [[-1, 0.45], [1, 0.62], [2, 0.34], [3, 0.16]];
    const SHINES = HUES.map((v) => Array.from({ length: 9 }, (_, i) => mix(v, WHITE, 0.15 + (0.45 * i) / 8)));
    within(c, (p, m) => {
        ALL.forEach((_, k) => {
            const awake = clamp((m.on ? 0.42 + m.energy * 1.1 : 0.8) * 4 - k * 0.42);
            const a = power * (0.2 + 0.8 * awake);
            const col = HUES[k];
            for (const o of shown[k]) {
                if (o.x < c.from || o.x > c.to)
                    continue;
                const wave = max(0, 1 - mod(o.s / 74 - m.roll * 0.5, 1) * 2.4);
                const v = m.on ? 0.25 + 0.75 * m.mids * (0.45 + 0.55 * wave) : 0.42 + 0.3 * wave;
                const b = a * v;
                p.set(o.x, o.y, SHINES[k][round(wave * 8)], min(1, b * 1.5));
                if (!dark)
                    continue;
                for (const [e, f] of FALLOFF)
                    screen(p, o.x, o.y + e, col, b * f);
            }
        });
        if (night)
            for (let i = 0; i < STARS.n; i++) {
                const [x, y] = [STARS.x[i], yOf(STARS.d[i], STARS.h[i])];
                if (x < c.from || x > c.to || !model.seen(x, y, STARS.d[i]))
                    continue;
                const v = clamp(i / 30) * (0.45 + 0.55 * max(0, 1 - mod(i / 60 - m.roll * 0.5, 1) * 2) * (m.on ? 0.3 + 0.7 * m.mids : 0.8));
                p.set(x, y, [226, 236, 255], 0.9 * v);
                if (i % 6 === 0)
                    for (let w = -2; w <= 4; w++)
                        p.set(x + STARS.ax[i] * 2, y + w - 1, HUES[5], 0.45 * v);
                if (i % 24 === 0)
                    glowAt(p, x, y, 8, 8, [200, 220, 255], 0.5 * v);
            }
    });
    within(c, (p, m) => {
        for (const s of RUNS) {
            const nose = train(p, model, s, m.clock, c, t, GLOW, lit);
            if (nose && dark)
                glowAt(p, nose[0], nose[1], 10, 8, [255, 240, 200], 0.8);
        }
        if (night) {
            const nose = train(p, model, { line: STARS, speed: 18, cars: 4, livery: { ...sleeper, body: ramp('#8ca0e0'), roof: hex('#dce4ff') }, from: 0.42 }, m.clock, c, (v) => mix(v, [200, 214, 255], 0.4), GLOW, 1);
            if (nose)
                glowAt(p, nose[0], nose[1], 12, 10, WHITE, 0.8);
        }
    });
    // The one that hangs: seats slung under the rail, and round the loop with everybody's feet in the air.
    const ride = fall(lines.hung);
    const SEATS = 7;
    /** When it's a second short of the loop (its lowest, just before). */
    const LOOP = ride.when(lines.hung.x.findIndex((x) => x > 290)) - 1;
    // Its carriages, lit: `a` along, `j` under the rail. The engine, and two colours of coach.
    const CARS = [hex('#3a56c0'), hex('#ffc22e'), hex('#fff0cc')].map((body, k) => {
        const out = [];
        for (const e of [-3.5, 3.5])
            for (let j = 1.5; j < 5; j += 0.7)
                for (const w of [0, 0.7])
                    out.push([e + w, -j, t(j < 3 ? INK : hex('#5a5068'))]);
        for (let a = -5.6; a <= 5.6; a += 0.7)
            for (let j = 4.5; j <= 11.2; j += 0.67) {
                const nose = !k && a > 3.5 && j > 8;
                const rim = abs(a) > 5 || j > 10.5;
                const glass = j > 6 && j < 9 && abs(a) < 4.6 && mod(a + 4.5, 3) < 2;
                const col = j < 5.5 ? hex('#6a3040') : nose ? hex('#ffe9a8') : glass ? mix(hex('#3c4c68'), GLOW, lit) : rim ? mix(body, INK, 0.5) : j > 9.4 ? mix(body, hex('#c83c34'), 0.8) : body;
                out.push([a, -j, glass && lit > 0.3 ? col : t(col)]);
            }
        return out;
    });
    const LEGS = COATS.map(t);
    const BOOT = t(hex('#2c2440'));
    within(c, (p, m) => {
        const l = lines.hung;
        const s = m.since('loop');
        for (const n of [0, 1, 2]) {
            // Touched, another is let go just before the loop.
            let head = ride.at(mod(m.clock + n * 0.5 * ride.time, ride.time));
            let shows = 1;
            if (n === 2) {
                if (s > 9)
                    continue;
                // Clear of the other two, wherever they were when it was let go.
                let gap = 0;
                for (const q of [0, 1]) {
                    const off = mod(m.clock - s + q * 0.5 * ride.time - LOOP + ride.time / 2, ride.time) - ride.time / 2;
                    if (abs(off) < 2.2)
                        gap = off >= 0 ? off - 2.2 : off + 2.2;
                }
                head = ride.at(max(0.1, LOOP + gap + s));
                shows = min(1, s / 0.5, (9 - s) / 0.6);
            }
            for (let k = 0; k < SEATS; k++) {
                const i = round(head) - k * 13;
                if (i < 3 || i >= l.n - 3 || l.x[i] < c.from - 14 || l.x[i] > c.to + 14)
                    continue;
                const [ux, uh] = up[i];
                const [tx, th] = [uh, -ux];
                const at = (a, j, col) => {
                    const [x, y] = [l.x[i] + tx * a + ux * j, yOf(l.d[i], l.h[i] + th * a + uh * j)];
                    if (model.seen(x, y, l.d[i] + 3))
                        p.set(x, y, col, shows);
                };
                // Its wheels on the rail, two hangers, and the carriage under them: its roof is to the rail, whichever way up that is.
                for (const [a, j, col] of CARS[k ? 1 + (k % 2) : 0])
                    at(a, j, col);
                // It has no floor: that's what everybody's feet are doing.
                const kick = m.on ? m.dip * 1.6 : 0.4 * sin(m.clock * 2 + k);
                for (const e of [-3, 0, 3]) {
                    at(e, -11.5, LEGS[mod(k * 2 + e, 8)]);
                    at(e - kick * 0.5, -12.5, LEGS[mod(k * 2 + e, 8)]);
                    at(e - kick, -13.5, BOOT);
                }
            }
            const i = clamp(round(head), 0, l.n - 1);
            if (dark && l.x[i] > c.from && l.x[i] < c.to)
                glowAt(p, l.x[i], yOf(l.d[i], l.h[i]), 13, 11, [255, 226, 150], 0.7);
        }
        // Lamps all along its rail, running with the song.
        for (let i = 6; i < l.n; i += 7) {
            if (l.x[i] < c.from || l.x[i] > c.to)
                continue;
            const [x, y] = [l.x[i] + up[i][0] * 4, yOf(l.d[i], l.h[i] + up[i][1] * 4)];
            if (!model.seen(x, y, l.d[i] + 2))
                continue;
            const v = m.on ? 0.2 + 0.8 * m.mids * max(0, 1 - mod(i / 7 / 6 - m.near / 2, 1) * 1.6) : 0.4;
            p.set(x, y, [255, 240, 190], (0.25 + 0.75 * power) * (0.4 + 0.6 * v));
            if (dark && i % 14 === 6)
                glowAt(p, x, y, 6, 6, [255, 190, 90], power * v);
        }
    });
    within(c, (p, m) => {
        // Sparks, for the highs; and at each crossing a signal, which answers the beat.
        for (const o of CROSS) {
            if (o.x < c.from - 8 || o.x > c.to + 8)
                continue;
            const v = m.on ? m.highs * (0.45 + 0.55 * speck(o.k, floor(m.roll * 2), 966)) : max(0, sin(m.clock * 1.3 + o.k * 2.1)) ** 6 * 0.6;
            if (v < 0.05)
                continue;
            glowAt(p, o.x, o.y, 7, 6, [255, 226, 150], (0.4 + 0.6 * power) * v);
            p.set(o.x, o.y, WHITE, min(1, 0.4 + v));
            for (let k = 0; k < 7; k++) {
                const age = mod(m.clock * 1.7 + speck(k, o.k, 967), 1);
                const a = speck(k, o.k, 968) * PI;
                p.set(o.x + cos(a) * age * 9 * v, o.y - sin(a) * age * 8 * v + age * age * 9, k % 2 ? [255, 244, 200] : [255, 190, 90], (1 - age) * min(1, v * 1.4));
            }
        }
        for (let k = 0; k < CROSS.length; k += 3) {
            const o = CROSS[k];
            if (o.x < c.from - 8 || o.x > c.to + 8)
                continue;
            const mine = mod(m.near + k / 3, 2) === 0;
            const v = m.on ? (mine ? m.pulse : 0) : 0.2;
            const [x, y] = [o.x + 5, o.y - 1];
            p.rect(x, y - 9, 1, 9, t(hex('#3a3448')));
            const lift = m.on && mine ? round(m.dip * 3) : 0;
            p.line(x, y - 8, x - 4, y - 8 - lift, t(hex('#d8403c')));
            const col = mine ? [120, 255, 150] : [255, 110, 90];
            p.rect(x, y - 10, 2, 2, mix(col, WHITE, 0.3), 0.6 + 0.4 * power);
            glowAt(p, x + 0.5, y - 9, 9, 9, col, (0.2 + 0.4 * power) + 0.6 * v);
        }
    });
    const DULL = t([70, 90, 120]);
    /** The panes of a fan window; and its pixels, each with which pane it's in. Its leading is painted. */
    const PANES = Array.from({ length: 27 }, (_, k) => [k % 9, floor(k / 9)]);
    const GLASS = [];
    for (let j = 0; j <= 19; j++)
        for (let i = -19; i <= 19; i++) {
            const q = hypot(i, j);
            if (q > 19.4)
                continue;
            const turn = (atan2(j, i) / PI) * 9;
            const lead = abs(turn - round(turn)) * q * 0.35 < 0.42 || abs(q - round(q / 6.6) * 6.6) < 0.5;
            if (lead)
                for (const hx of halls)
                    put(hx + i, base - 13 - j, t(hex('#3a4a50')));
            else
                GLASS.push([i, j, min(8, floor(turn)) + 9 * min(2, floor(q / 6.6))]);
        }
    within(c, (p, m) => {
        // The station: coloured glass for the middle of the song.
        for (const [n, hx] of halls.entries()) {
            if (hx < c.from - 20 || hx > c.to + 20)
                continue;
            const lights = PANES.map(([wedge, ring]) => {
                const v = m.on ? bar(m, 3 + mod(wedge + ring * 2 + n, 4), 9) * 0.6 + 0.4 * m.mids : 0.45 + 0.1 * sin(m.clock * 0.6 + wedge);
                const col = HUES[mod(wedge * 3 + ring * 2 + n, 7)];
                return mix(mix(col, DULL, 0.45), mix(col, WHITE, 0.35), (0.25 + 0.75 * power) * v);
            });
            for (const [i, j, k] of GLASS)
                p.set(hx + i, base - 13 - j, lights[k]);
        }
        for (const hx of halls)
            glowAt(p, hx, base - 20, 38, 28, [255, 196, 140], power * (0.1 + 0.4 * (m.on ? m.mids : 0.4)));
        // Its doors open when the clock is touched, and light falls out of them.
        const s = m.since('clock');
        const wide = s < 7 ? clamp(s * 2) * clamp(7 - s) : 0;
        for (const hx of [...halls, TX]) {
            p.rect(hx - 5, base - 9, 11, 10, t(hex('#6a4030')));
            const w = 1 + round(4 * wide);
            p.rect(hx - w, base - 9, w * 2 + 1, 10, mix(t(hex('#3a2430')), [255, 226, 150], max(lit * 0.8, wide)));
            if (wide)
                glowAt(p, hx, base - 2, 20, 12, GLOW, 0.8 * wide);
        }
        // The time: it goes round with the day.
        const [cx, cy] = CLOCK;
        const turn = s < 5 ? (1 - (1 - s / 5) ** 3) * 6 * PI : 0;
        const hour = -c.now.lean * (c.now.kind === 'sun' ? 1.4 : 0.6) * PI;
        for (const [a, long, w] of [[hour, 4, 1], [hour * 12, 6, 0]])
            p.line(cx, cy, cx + sin(a + turn * (w ? 1 : 3)) * long, cy - cos(a + turn * (w ? 1 : 3)) * long, INK);
        glowAt(p, cx, cy, 15, 15, GLOW, power * 0.5 + (s < 5 ? 0.4 * (1 - s / 5) : 0));
        // Passengers: hardly any at dawn, a crowd for the evening trains.
        const many = { dawn: 7, day: 12, dusk: 30, night: 6 }[time];
        for (let k = 0; k < many; k++) {
            const x = 186 + speck(k, 1, 971) * 108 + 3 * sin(m.clock * 0.3 + k * 2);
            const hop = m.on && m.energy > 0.25 + 0.12 * (k % 5) ? round(1.4 * (mod(m.near + k, 2) ? m.dip : 0)) : 0;
            if (abs(x - TX) > 4)
                folk(p, x, base + 3 + (k % 3) - hop, 7, k, floor(m.clock * 2 + k) % 2, t);
        }
        // The lamp on the west spire goes slowly round.
        const a = m.clock * 0.5;
        const near = 0.5 + 0.5 * sin(a);
        glowAt(p, 96, west - 22, 12 + 10 * near, 11 + 8 * near, GLOW, 0.25 + 0.6 * power * near);
        // Sails, and lights in the mill.
        for (const [x, y] of mill)
            if (lit > 0.3)
                p.rect(x, y, 2, 3, GLOW);
        for (let k = 0; k < 4; k++)
            for (let j = 2; j < 13; j++) {
                const b = m.clock * 0.45 + m.ran.energy * 0.5 + (k * PI) / 2;
                const [dx, dy] = [cos(b), sin(b)];
                p.set(396 + dx * j, east - 22 + dy * j, t(hex('#6a5048')));
                if (j > 4)
                    for (const w of [1, 2])
                        p.set(396 + dx * j - dy * w, east - 22 + dy * j + dx * w, t(hex('#f4ead2')));
            }
    });
    within(c, (p, m) => {
        // Steam from the boiler house: the bass; it climbs with how hard the song goes.
        const v = m.on ? m.bass : 0.35;
        for (const [n, [x, y]] of VENTS.entries())
            for (let k = 11; k >= 0; k--) {
                const age = mod(m.clock * 0.16 + m.ran.bass * 0.12 + k / 12 + n * 0.04, 1);
                const r = 2 + age * (5 + 10 * v);
                const cx = x + (n ? 1 : -1) * age * age * 26 + sin(age * 7 + k) * 3;
                const cy = y - 2 - age * (34 + 34 * (m.on ? m.energy : 0.3));
                for (let j = -ceil(r); j <= r; j++)
                    for (let i = -ceil(r); i <= r; i++) {
                        const q = (i * i + j * j) / (r * r);
                        if (q > 1 || (1 - age) * 1.5 * (1.1 - q) < bayer(round(cx + i), round(cy + j)))
                            continue;
                        p.set(cx + i, cy + j, tone(CLOUD, 0.72 - (j / r) * 0.3 + (i / r) * 0.16 * h.side, round(cx + i), round(cy + j)), 0.8);
                    }
            }
        for (const [x, y] of VENTS)
            glowAt(p, x, y, 13, 11, [255, 140, 60], (0.25 + 0.75 * power) * v);
        glowAt(p, TX, base + 4, 74, 13, [255, 150, 70], (0.08 + 0.34 * power) * v);
        // Birds, always; and when the bell goes, all of them.
        const s = m.since('bell');
        const n = night ? 0 : 5;
        for (let k = 0; k < (s < 7 ? 34 : n); k++) {
            const flown = s < 7 && k >= n;
            const x = flown ? 150 + speck(k, 1, 972) * 190 + (speck(k, 2, 972) - 0.5) * s * 90 : L + mod(m.clock * (7 + k) + k * 190, R - L);
            const y = flown ? 128 - speck(k, 3, 972) * 40 - s * (12 + 12 * speck(k, 4, 972)) : 40 + k * 14 + 5 * sin(m.clock * 0.6 + k);
            const f = floor(m.clock * 6 + k) % 3 - 1;
            const col = t(k % 3 ? hex('#f8f4ee') : hex('#4a4258'));
            p.set(x, y, col);
            for (const e of [-1, 1]) {
                p.set(x + e, y - (f > 0 ? 1 : 0), col);
                p.set(x + e * 2, y - f, col);
            }
        }
    });
    // Cloud round its foot: at dawn, up to its waist.
    const before = new Uint32Array(bg.data.buffer).slice();
    const deepAt = { dawn: 24, day: 0, dusk: 4, night: 3 }[time];
    billows(bg, c, { y0: 202 - deepAt, y1: 246, size: [9, 26], cols: CLOUD, side: h.side, seed: 974, haze, mist: 0.24, top: (x) => (deepAt ? 9 * sin(x / 37) * (deepAt / 24) : 0) + 7 * noise(x / 40, 1, 975) });
    model.cover(before);
    lightUp();
    findCrossings();
    distance(c, 0.1);
    // --- two islands nearer to us ---
    const side = new Model(bg);
    const clear = air(0.02, 30);
    const paved = (o) => ({ ...o, air: clear });
    const spurs = [lay([[-300, 0, 54], [-170, 14, 44], [-90, 4, 38], [-24, -4, 38]]), lay([[500, -4, 46], [560, 6, 46], [660, 10, 54], [1010, 0, 66]])];
    for (const l of spurs)
        stone(side, l, paved(built(STONE, 30, 976)));
    const [VX, VY, OX, OY] = [10, 168, 478, 160];
    const onto = (d) => (x, y, col) => side.dot(x, y, d, col);
    island(onto(0), { x: VX, y: VY, w: 45, deep: 40, rock, grass, side: h.side, seed: 981 });
    island(onto(0), { x: OX, y: OY, w: 47, deep: 44, rock, grass, side: h.side, seed: 984 });
    const windows = [];
    const ROOFS = [RED, tones('#3a2e50', '#5c4a74', '#80689a', '#a890bc', '#d8c4dc'), RED, COPPER, RED].map(dyed);
    for (const [k, [x, y, w]] of [[-26, -2, 14], [-9, -5, 13], [20, -4, 15], [5, 1, 14], [36, 0, 11], [-18, 3, 12]].entries())
        windows.push(...cottage(onto(k + 1), VX + x - 2, VY + y, w, cream, ROOFS[k % 5], h.side, 985 + k));
    // A steeple.
    for (let j = 0; j < 36; j++)
        for (let i = -3; i <= 3; i++)
            if (j < 21 || abs(i) < (36 - j) * 0.25)
                side.dot(VX + 1 + i, VY - 5 - j, 1, j < 21 ? tone(cream, 0.6 + i * 0.1 * h.side, i, j) : ROOFS[1][i * h.side > 0 ? 3 : 2]);
    const blossom = dyed({ dawn: tones('#7a4a6a', '#b46c8c', '#e49cb0', '#f8c8cc', '#fff0ea'), day: tones('#a05a80', '#d484a0', '#f4acbc', '#fdd4d6', '#fff4f0'), dusk: tones('#8a4a78', '#c4709c', '#eca0b8', '#fcc8cc', '#ffece0'), night: tones('#6a5a90', '#9884bc', '#c4b0dc', '#e4d6f0', '#fbf4ff') }[time]);
    const trees = [[-34, -1, 21], [-19, 2, 25], [0, -1, 23], [30, 2, 20], [16, 3, 25]];
    for (const [k, [x, y, s]] of trees.entries())
        leafy(bg, OX + x, OY + y, s, blossom, h.side, 990 + k, { full: 0.8 });
    for (let k = 0; k < 40; k++)
        bg.set(OX - 40 + speck(k, 1, 995) * 80, OY - 2 + speck(k, 2, 995) * 6, blossom[3]);
    if (time === 'day') {
        // Ladders and baskets: it's picking time, for something.
        for (const e of [0, 3])
            bg.line(OX + 6 + e, OY + 2, OX + 10 + e, OY - 16, stones[1]);
        for (let j = 0; j < 5; j++)
            bg.rect(OX + 7 + j * 0.9, OY - 1 - j * 3, 3, 1, stones[2]);
    }
    c.touch.push({ id: 'village', kind: 'flip', x: VX - 32, y: VY - 42, w: 74, h: 48, far: true }, { id: 'orchard', kind: 'poke', x: OX - 34, y: OY - 30, w: 80, h: 32, far: true }, { id: 'falls', kind: 'poke', x: OX - 50, y: OY + 4, w: 32, h: 46, far: true });
    const home = c.is('village');
    const NEARBY = [
        { line: spurs[0], speed: 13, cars: 5, livery: own, from: 0.55, steams: true },
        { line: spurs[1], speed: -15, cars: 6, livery: goods[1], from: 0.4, steams: true },
    ];
    const FALL = OX - 36;
    within(c, (p, m) => {
        for (const s of NEARBY)
            train(p, side, s, m.clock, c, t, GLOW, lit);
        // Windows, for the middle of the song.
        for (const [k, [x, y]] of windows.entries()) {
            const v = home ? (0.3 + 0.7 * max(lit, 0.35)) * (m.on ? 0.55 + 0.45 * bar(m, 3 + (k % 4), 9) : 0.8) : 0;
            p.rect(x, y, 2, 3, mix(t(hex('#4a4a60')), [255, 222, 140], v));
            if (home && k % 2 === 0)
                glowAt(p, x + 1, y + 1, 9, 8, GLOW, power * 0.55 * v);
        }
        // Its bell rings when it's touched.
        const rung = m.since('village');
        if (rung < 3)
            glowAt(p, VX + 1, VY - 24, 16, 14, GLOW, 0.8 * (1 - rung / 3));
        if (time === 'day') {
            // Washing, and kites.
            for (let k = 0; k < 7; k++)
                p.rect(VX - 40 + k * 4, VY - 6 + round(abs(k - 3) * -0.3 + sin(m.clock * 2 + k)), 3, 4, t(k % 3 ? hex('#fbf8f0') : COATS[k]));
            for (let k = 0; k < 2; k++) {
                const [x, y] = [VX - 16 + k * 44 + 6 * sin(m.clock * 0.5 + k), VY - 84 + k * 14 + 5 * sin(m.clock * 0.8 + k * 2) - (m.on ? 3 * m.dip : 0)];
                p.line(x, y, VX - 8 + k * 26, VY - 16, t(hex('#f4f0e6')), 0.4);
                for (let j = -4; j <= 5; j++)
                    for (let i = -3; i <= 3; i++)
                        if (abs(i) * 1.4 + abs(j) < 5)
                            p.set(x + i, y + j, t(i * j > 0 ? COATS[k * 2] : COATS[k * 2 + 2]));
                for (let j = 0; j < 9; j++)
                    p.set(x + 1.6 * sin(j * 0.8 + m.clock * 4), y + 5 + j, t(COATS[2]));
            }
        }
        // Water off the edge of the world; the highs glint in it.
        const s = m.since('falls');
        const [y0, y1] = [OY + 3, 216];
        for (let j = 0; j < y1 - y0; j++) {
            const half = 3.5 + (j / 50) * 3;
            for (let i = -half; i <= half; i++) {
                const n = noise((FALL + i) / 1.5, (j - m.clock * 40) / 8, 996);
                const glint = m.on ? m.highs * speck(round(i), floor(j / 2 - m.clock * 14), 997) : 0;
                p.set(FALL + i, y0 + j, mix(t(n > 0.6 ? [255, 255, 255] : n > 0.4 ? [206, 230, 246] : [134, 178, 214]), WHITE, glint > 0.45 ? 0.9 : 0), 0.95 * (1 - (j / (y1 - y0)) ** 3));
            }
        }
        if (m.on)
            glowAt(p, FALL, y0 + 26, 13, 30, [210, 236, 255], (0.25 + 0.35 * power) * m.highs);
        if (s < 6) {
            const a = min(1, s * 2) * min(1, 6 - s);
            if (night)
                glowAt(p, FALL, y0 + 24, 40, 44, [110, 220, 255], 0.9 * a);
            // A bow in its spray.
            for (let g = 0; g <= 90; g++)
                for (let r = 0; r < 8; r++) {
                    const w = (g / 90) * PI;
                    const at = 26 + r;
                    screen(p, FALL + cos(w) * at, y1 - 8 - sin(w) * at * 1.1, vivid([[160, 90, 255], [90, 110, 255], [60, 190, 255], [70, 230, 130], [240, 240, 80], [255, 200, 60], [255, 140, 50], [255, 80, 70]][r], 0.6), 0.8 * a);
                }
        }
        // Petals: a few, and a whole gust when it's touched.
        const gust = m.since('orchard');
        for (let k = 0; k < (gust < 6 ? 70 : 12); k++) {
            const age = k < 12 ? mod(m.clock * 0.09 + speck(k, 1, 998), 1) : gust / 6;
            const x = OX - 36 + speck(k, 2, 998) * 76 - age * (50 + (k < 12 ? 0 : 70 * speck(k, 3, 998))) + 4 * sin(m.clock + k);
            const y = OY - 20 + speck(k, 4, 998) * 18 + age * (k < 12 ? 50 : 34 * (speck(k, 5, 998) - 0.3));
            if (x > c.from && x < c.to)
                p.rect(x, y, k % 3 ? 2 : 1, 1, blossom[k % 2 ? 3 : 4], 1 - age);
        }
    });
    within(c, (p, m) => {
        // The sea of cloud heaves with the bass.
        const swell = m.on ? m.bass : 0.25;
        for (let x = c.from; x < c.to; x++) {
            const n = noise(x / 26 + m.clock * 0.05, 1, 999) + 0.4 * noise(x / 8 - m.clock * 0.08, 2, 999);
            const top = 205 - n * (3 + 11 * swell);
            for (let y = floor(top); y < 214; y++)
                p.set(x, y, tone(CLOUD, 0.86 - (y - top) * 0.05 + (n - 0.7) * 0.3, x, y), clamp((y - top + 1) / 3) * 0.9);
        }
    });
    distance(c, 0.2);
    // --- the long viaduct, just below us: every arch a bar of the song ---
    const VIA = 207;
    const via = dyed(BRICK);
    const [BAY, WIDE] = [32, 24];
    const archTop = (i) => VIA + 7 + (WIDE / 2 - sqrt(max(0, (WIDE / 2) ** 2 - i * i))) * 0.9;
    const HOLLOW = mix(mix(via[0], INK, 0.35), haze, time === 'day' ? 0.5 : time === 'dawn' ? 0.35 : 0.06);
    for (let x = L; x < R; x++) {
        const i = mod(x - 240, BAY) - BAY / 2;
        for (let y = VIA - 2; y < B; y++) {
            const hole = abs(i) < WIDE / 2 && y > archTop(i);
            if (hole) {
                // Its far side, in the dark, and cloud beyond.
                bg.set(x, y, HOLLOW);
                continue;
            }
            const ring = abs(i) < WIDE / 2 + 2 && y > archTop(min(WIDE / 2, abs(i))) - 3 && y > VIA + 3;
            const course = floor(y / 3);
            const brick = speck(floor((x + (course % 2) * 3) / 6), course, 1001);
            const line = y % 3 === 0 || mod(x + (course % 2) * 3, 6) === 0;
            const v = y < VIA ? 0.9 : y < VIA + 2 ? 0.3 : ring ? 0.74 + (mod(atan2(y - VIA - 14, i) * 9, 2) < 1 ? 0.1 : -0.1) : 0.48 + (brick - 0.5) * 0.4 - (line ? 0.16 : 0) + (i / BAY) * 0.24 * h.side - max(0, y - VIA - 34) * 0.002;
            bg.set(x, y, tone(via, v, x, y));
        }
    }
    c.touch.push({ id: 'viaduct', kind: 'poke', x: -110, y: 196, w: 700, h: 32, far: true });
    const arches = Array.from({ length: ceil((R - L) / BAY) + 2 }, (_, k) => 240 + BAY / 2 + (k + floor((L - 256) / BAY)) * BAY);
    c.liveBg.push((p, m) => {
        // Bass to the left, highs to the right, of whatever part of it's in the picture.
        const [a, z] = [-110, 590];
        for (const [k, x] of arches.entries()) {
            if (x < c.from - 16 || x > c.to + 16)
                continue;
            const u = clamp((x - a) / (z - a));
            const v = bar(m, round(u * 21), 22);
            const col = mix(mix(HUES[2], HUES[0], clamp(u * 2)), HUES[1], clamp(u * 2 - 1));
            const up_ = 4 + v * 34;
            for (let y = 250; y > 250 - up_ && y > VIA + 7; y--) {
                // How wide the arch is here.
                const half = y > VIA + 7 + WIDE * 0.45 ? WIDE / 2 - 1 : floor(sqrt(max(0, (WIDE / 2) ** 2 - (WIDE / 2 - (y - VIA - 7) / 0.9) ** 2)) - 0.5);
                if (half > 0)
                    p.rect(x - half, y, half * 2 + 1, 1, mix(HOLLOW, mix(col, WHITE, (time === 'day' ? 0.15 : 0.45) * (1 - (250 - y) / 38)), (0.62 + 0.36 * power) * (1 - ((250 - y) / 46) ** 2)));
            }
            glowAt(p, x, 244, 20, 18, col, (0.15 + 0.5 * power) * v);
            if (k % 2 === 0) {
                p.rect(x + BAY / 2, VIA - 11, 1, 10, t(hex('#3a3040')));
                p.rect(x + BAY / 2 - 1, VIA - 13, 3, 3, mix(t(hex('#d8d0c0')), GLOW, lit));
                if (dark)
                    glowAt(p, x + BAY / 2, VIA - 12, 10, 9, GLOW, 0.5 + 0.35 * m.pulse);
            }
        }
        // The express: now and then, or for whoever touches the viaduct.
        const lasts = (R - L + 560) / 240;
        const s = passing(m, 'viaduct', 41, lasts, 9);
        if (s > lasts)
            return;
        const head = L - 6 + s * 240;
        const CARS = 6;
        for (let k = 0; k < CARS; k++) {
            const x0 = head - k * 56;
            if (x0 < c.from - 60 || x0 > c.to + 60)
                continue;
            const g = k ? red.body : red.engine;
            for (let i = 0; i < 54; i++)
                for (let j = 0; j < 16; j++) {
                    const x = x0 - i;
                    const y = VIA - 3 - j;
                    let col;
                    if (j < 3)
                        col = mod(i, 14) > 3 && mod(i, 14) < 9 ? (mod(i - floor(m.clock * 30), 3) ? INK : g[1]) : j === 2 ? g[0] : null;
                    else if (!k) {
                        if (i < 34)
                            col = j > 11 ? (i > 6 && i < 11 && j < 16 ? INK : i > 19 && i < 24 && j < 14 ? hex('#ecc04c') : null) : j === 11 ? g[3] : i % 11 === 3 ? hex('#ecc04c') : i < 2 ? INK : g[j > 8 ? 3 : j > 5 ? 2 : 1];
                        else
                            col = j > 13 ? hex('#4a4452') : j > 7 && j < 13 && i > 38 && i < 48 ? mix(hex('#56667c'), GLOW, lit) : g[2];
                    }
                    else
                        col = j > 13 ? hex('#7a7480') : j > 7 && j < 13 && mod(i, 9) > 1 && i > 2 && i < 51 ? mix(hex('#56667c'), GLOW, lit) : j > 6 ? g[4] : j === 6 ? hex('#ecc04c') : g[2];
                    if (col)
                        p.set(x, y, lit > 0.3 && j > 7 && j < 13 ? col : t(col));
                }
        }
        if (dark)
            glowAt(p, head + 4, VIA - 11, 38, 14, [255, 240, 200], 0.8);
        for (let k = 0; k < 38; k++) {
            const age = mod(m.clock * 0.8 + k / 38, 1);
            const [x, y, r] = [head - 8 - age * 200, VIA - 21 - age * 11 + 2 * sin(k * 3) * age, 3 + age * 5];
            for (let j = -ceil(r); j <= r; j++)
                for (let i = -ceil(r); i <= r; i++)
                    if (i * i + j * j < r * r && (1 - age) > bayer(round(x + i), round(y + j)))
                        p.set(x + i, y + j, tone(CLOUD, 0.7 - (j / r) * 0.3, round(x + i), round(y + j)), 0.8);
        }
    });
    c.rate = 0.4;
    balcony(c, h, { t, lit, power, dark, GLOW, HUES, CLOUD });
}
/** Where we stand: the signal box, its levers and bell, the map, a stove, and the signal itself. */
function balcony(c, h, o) {
    const { fg, L, R, B, pal, time } = c;
    const { t, power, dark, GLOW, HUES } = o;
    const BACK = 246;
    boards(c, BACK, 168, hex('#a8764e'), 15);
    weeds(c);
    // The edge of the boards, and the railing along it.
    const metal = ramp('#3f5a5c');
    const brass = ramp('#d8a23c');
    const wood = ramp('#8a5a3a');
    for (let x = max(L, -62); x < R; x++) {
        fg.rect(x, BACK - 1, 1, 2, wood[3]);
        fg.rect(x, 229, 1, 1, metal[4]);
        fg.rect(x, 230, 1, 2, metal[2]);
        fg.rect(x, 239, 1, 1, metal[1]);
    }
    for (let x = -60; x < R; x += 48) {
        fg.rect(x, 227, 3, 20, metal[1]);
        fg.rect(x, 227, 1, 20, metal[3]);
        paint(fg, ell(x + 1, 225, 2, 2), brass, { sh: 1, hi: 1, line: false });
    }
    // --- the box, on the left ---
    const EDGE = -64;
    if (L < EDGE) {
        const wall = ramp('#3f7466');
        const trim = ramp('#f0e2c0');
        for (let x = L; x < EDGE; x++)
            for (let y = 104; y < BACK + 12; y++) {
                const plank = mod(y, 7);
                fg.set(x, y, y > 206 ? tone(ramp('#a85e4c'), 0.5 + (speck(floor((x + (floor(y / 4) % 2) * 4) / 8), floor(y / 4), 1011) - 0.5) * 0.36 - (y % 4 === 0 || mod(x + (floor(y / 4) % 2) * 4, 8) === 0 ? 0.2 : 0), x, y) : plank === 0 ? wall[1] : plank === 1 ? wall[3] : tone([wall[1], wall[2], wall[3]], 0.5 + (rough(x / 14, y, 1012, 2) - 0.5) * 0.7, x, y));
            }
        fg.rect(L, 203, EDGE - L + 2, 4, trim[2]);
        fg.rect(L, 206, EDGE - L + 2, 1, trim[0]);
        fg.rect(EDGE - 4, 104, 4, 100, trim[2]);
        fg.rect(EDGE - 1, 104, 1, BACK - 92, trim[1]);
        // The roof, and its eaves, out over the end of the balcony.
        for (let y = 76; y < 104; y++)
            for (let x = L; x < -34 - (104 - y) * 0.9; x++)
                fg.set(x, y, tone(ramp('#5a5872'), 0.5 + (mod(y, 5) === 0 ? -0.24 : 0) + (speck(floor((x + (floor(y / 5) % 2) * 4) / 8), floor(y / 5), 1013) - 0.5) * 0.5, x, y));
        fg.rect(L, 103, -33 - L, 3, trim[2]);
        fg.rect(L, 106, -33 - L, 1, trim[0]);
        for (let x = -36; x > L; x -= 6)
            fg.rect(x, 107, 3, 3, trim[2]);
        // A long window; the signalman's in, with his tea.
        for (const x0 of [-122, -178, -234]) {
            if (x0 + 44 < L)
                continue;
            paint(fg, box(x0, 126, 48, 52), trim, { sh: 1, hi: 1 });
            const pane = box(x0 + 4, 130, 40, 44);
            c.emit.push((p) => {
                for (let j = 0; j < pane.h; j++)
                    for (let i = 0; i < pane.w; i++) {
                        const [x, y] = [pane.x + i, pane.y + j];
                        const bar_ = i === 13 || i === 26 || j === 14;
                        p.set(x, y, bar_ ? t(trim[2]) : mix(mix(t(hex('#5c7c94')), t(hex('#a8c8d4')), clamp(0.6 - (i + j) / 70)), [255, 206, 126], (0.3 + 0.7 * power) * (0.95 - 0.5 * hypot(i - 20, j - 8) / 44)));
                    }
            });
            c.lights.push({ x: x0 + 24, y: 200, rx: 70, ry: 66, col: [255, 196, 118], a: 0.9 * power });
        }
        bigText(fg, -120, 190, 'KNOT BOX', trim[4], 1);
        fg.rect(-124, 187, 40, 1, trim[1]);
        c.live.push((p, m) => {
            const nod = m.on ? round(1.6 * m.dip) : 0;
            const [x, y] = [-100, 174];
            const s = mix(t(hex('#3a3048')), [40, 26, 40], 0.4);
            p.rect(x - 8, y - 11, 17, 11, s);
            p.rect(x - 4, y - 20 + nod, 9, 9, mix(s, [150, 96, 70], 0.5));
            p.rect(x - 5, y - 23 + nod, 11, 4, s);
            p.rect(x + 3, y - 20 + nod, 5, 1, s);
            p.rect(x + 10, y - 9, 4, 4, t(hex('#f0ead8')));
            steam(p, x + 12, y - 10, m, 0.3);
            if (dark)
                glowAt(p, x + 2, 150, 40, 34, GLOW, 0.16 + 0.12 * (m.on ? m.mids : 0.4));
        });
        // Chimes under the eaves, for the highs.
        c.live.push((p, m) => {
            p.rect(-60, 111, 24, 2, t(hex('#6a4632')));
            for (let k = 0; k < 6; k++) {
                const x = -59 + k * 4;
                const v = m.on ? bar(m, 14 + k, 20) : 0.15;
                const sway = sin(m.clock * (1.4 + k * 0.17) + k) * (0.6 + 2.4 * m.highs);
                const long = 15 + ((k * 5) % 13);
                p.line(x, 107, x + sway * 0.4, 113, t(hex('#6a5a50')));
                for (let j = 0; j < long; j++)
                    for (const i of [0, 1])
                        p.set(x + sway * (0.4 + (j / long) * 0.6) + i, 113 + j, mix(t(hex(i ? '#a8743a' : '#f0c870')), WHITE, v * 0.6));
                if (v > 0.2)
                    glowAt(p, x + sway, 113 + long * 0.6, 8, 11, [214, 236, 255], (0.35 + 0.5 * power) * v);
            }
        });
    }
    // --- the levers ---
    shadow(fg, 69, 258, 40, 0.3);
    paint(fg, box(32, 244, 74, 13), ramp('#46506a'), { sh: 3, hi: 2 });
    for (let k = 0; k < 6; k++)
        fg.rect(38 + k * 11, 246, 7, 3, INK);
    for (let k = 0; k < 6; k++)
        fg.rect(37 + k * 11, 252, 9, 3, brass[2]);
    const thrown = !c.is('points');
    c.touch.push({ id: 'points', kind: 'flip', x: 32, y: 204, w: 72, h: 52 });
    const LEVERS = ['#4a6ab0', '#e8e4dc', '#d0342c', '#3a3a48', '#e8c040', '#4a6ab0'].map(hex);
    stands(c, box(36, 212, 66, 34), 256);
    c.live.push((p, m) => {
        const go = min(1, m.since('points') / 0.4);
        for (let k = 0; k < 6; k++) {
            const mine = k === 2;
            const over = mine ? (thrown ? go : 1 - (Number.isFinite(m.since('points')) ? go : 1)) : k === 4 ? 1 : 0;
            const x = 41 + k * 11;
            const [tx, ty] = [x + 1 + over * 9 - (m.on && !mine && mod(m.near + k, 4) === 0 ? round(m.dip * 2) : 0), 211 + over * 2 - (mine ? 5 : 0)];
            const col = ramp(t(LEVERS[k]));
            for (const [i, q] of [[-1, 1], [0, 3], [1, 2]])
                p.line(x + i, 246, tx + i, ty + 8, col[q]);
            const steel = ramp(t(hex('#c8d0d8')));
            for (const [i, q] of [[-1, 1], [0, 4], [1, 2]])
                p.line(tx + i, ty + 8, tx + i, ty, steel[q]);
            if (mine)
                glowAt(p, tx, ty + 3, 9, 9, thrown ? [120, 255, 150] : [255, 120, 90], 0.3 + 0.4 * power);
        }
    });
    // --- the bell ---
    shadow(fg, 118, 258, 7, 0.3);
    fg.rect(117, 186, 3, 72, wood[1]);
    fg.rect(117, 186, 1, 72, wood[3]);
    paint(fg, box(113, 253, 11, 5), wood, { sh: 1, hi: 1 });
    paint(fg, box(104, 184, 26, 3), wood, { sh: 1, hi: 1 });
    c.touch.push({ id: 'bell', kind: 'poke', x: 100, y: 182, w: 28, h: 38 });
    c.live.push((p, m) => {
        const s = m.since('bell');
        const a = s < 5 ? sin(s * 8) * 0.55 * (1 - s / 5) : 0.03 * sin(m.clock);
        const g = ramp(t(hex('#e0a83c')));
        const turn = (i, j) => [109 + i * cos(a) - j * sin(a), 187 + j * cos(a) + i * sin(a)];
        paint(p, poly([[-2, 0], [2, 0], [4, 5], [5, 13], [8, 17], [-8, 17], [-5, 13], [-4, 5]].map(([i, j]) => turn(i, j))), g, { sh: 2, hi: 1 });
        const [x, y] = turn(-a * 9, 19);
        p.rect(x - 1, y - 1, 3, 3, g[0]);
        p.rect(105, 196, 1, 4, g[4]);
        if (s < 3)
            for (const e of [0, 0.45, 0.9])
                if (s > e)
                    for (let k = 0; k < 40; k++)
                        screen(p, 109 + cos(k * 0.157) * (s - e) * 26, 198 + sin(k * 0.157) * (s - e) * 26, [255, 226, 140], 0.7 * (1 - s / 3));
    });
    // --- a crate with a cushion, and whose it is ---
    shadow(fg, 4, 260, 24, 0.3);
    paint(fg, box(-16, 246, 42, 15), ramp('#b08050'), { sh: 3, hi: 1 });
    for (const y of [250, 255])
        fg.rect(-14, y, 38, 1, ramp('#b08050')[1]);
    paint(fg, box(-14, 242, 38, 5), ramp(mix(pal.accent, hex('#b04a5a'), 0.4)), { sh: 1, hi: 1 });
    cat(c, 'stationcat', 6, 242, hex('#8a8494'), 1);
    // --- the map: every line in its colour, and one that isn't in the key ---
    const MX = 362;
    shadow(fg, MX + 28, 258, 26, 0.3);
    for (const e of [6, 48])
        paint(fg, limb([[MX + e, 236], [MX + e + (e < 20 ? -4 : 4), 258]], [1.4, 1.2]), wood, { sh: 1, hi: 0 });
    paint(fg, box(MX, 190, 56, 48), wood, { sh: 2, hi: 1 });
    fg.rect(MX + 3, 193, 50, 42, hex('#f2e6c8'));
    for (let y = 193; y < 235; y++)
        for (let x = MX + 3; x < MX + 53; x++)
            if (rough(x / 6, y / 6, 1021, 2) > 0.58)
                fg.set(x, y, hex('#e4d2a8'));
    const plan = (pts, col) => pts.slice(1).forEach((q, k) => {
        fg.line(MX + pts[k][0], 190 + pts[k][1], MX + q[0], 190 + q[1], col);
        fg.line(MX + pts[k][0], 191 + pts[k][1], MX + q[0], 191 + q[1], col);
    });
    plan([[5, 24], [16, 14], [40, 14], [50, 22]], hex('#3a6ab8'));
    plan([[5, 12], [20, 26], [36, 26], [50, 12]], hex('#d0423a'));
    plan([[10, 34], [10, 8]], hex('#4a9a5a'));
    plan([[5, 18], [50, 18]], hex('#e0a030'));
    plan([[44, 32], [44, 8]], hex('#8a5ab0'));
    // The silver one, from a bell by a lamp to a cat.
    const STOPS = [[MX + 11, 224], [MX + 28, 215], [MX + 45, 224]];
    const silver = (p, a, col) => {
        for (const [k, q] of STOPS.slice(1).entries())
            for (const j of [0, 1])
                p.line(STOPS[k][0], STOPS[k][1] + 4 + j, q[0], q[1] + 4 + j, col, a);
    };
    silver(fg, 1, hex('#8f9cb4'));
    const ICONS = [
        ['...#...', '..###..', '.#####.', '.#####.', '#######', '...#...'],
        ['..###..', '...#...', '.#####.', '.#ooo#.', '.#ooo#.', '.#####.'],
        ['.#...#.', '.##.##.', '.#####.', '#o###o#', '#######', '.#####.'],
    ];
    for (const [k, [x, y]] of STOPS.entries()) {
        fg.rect(x - 5, y - 4, 11, 10, hex('#fffaf0'));
        ICONS[k].forEach((row, j) => [...row].forEach((ch, i) => ch !== '.' && fg.set(x - 3 + i, y - 2 + j, ch === 'o' ? hex('#e8a030') : hex('#4a5672'))));
    }
    c.touch.push({ id: 'map', kind: 'poke', x: MX, y: 190, w: 56, h: 48 });
    c.live.push((p, m) => {
        // Now and then it catches the light; touched, it goes from stop to stop.
        const s = m.since('map');
        const u = s < 5 ? s / 1.2 : mod(m.clock, 13) / 1.2;
        if (u > 3.6)
            return;
        silver(p, 0.8 * clamp(3.6 - u), WHITE);
        for (const [k, [x, y]] of STOPS.entries())
            if (u > k * 0.8)
                glowAt(p, x + 0.5, y + 1, 11, 10, [255, 236, 170], clamp(3.6 - u) * (s < 5 ? 0.95 : 0.45));
    });
    // --- the stove, and its kettle ---
    const [SX, SY] = [448, 260];
    shadow(fg, SX, SY, 18, 0.34);
    const black = ramp('#4a4858');
    paint(fg, blob([[SX - 11, SY - 4], [SX - 13, SY - 16], [SX - 9, SY - 29], [SX + 9, SY - 29], [SX + 13, SY - 16], [SX + 11, SY - 4]]), black, { sh: 4, hi: 2 });
    for (const e of [-9, 7])
        fg.rect(SX + e, SY - 4, 3, 5, black[0]);
    paint(fg, box(SX - 13, SY - 32, 27, 3), black, { sh: 1, hi: 1 });
    fg.rect(SX - 6, SY - 19, 13, 9, black[0]);
    c.emit.push((p) => p.rect(SX - 5, SY - 18, 11, 7, [255, 130, 50]));
    c.lights.push({ x: SX, y: SY - 8, rx: 54, ry: 34, col: [255, 150, 70], a: 0.4 + 0.7 * power });
    c.touch.push({ id: 'kettle', kind: 'poke', x: SX - 16, y: SY - 52, w: 32, h: 50 });
    c.live.push((p, m) => {
        const v = m.on ? m.bass : 0.4;
        for (let k = 0; k < 9; k++)
            p.rect(SX - 5 + k * 1.3, SY - 12 - round((2 + 5 * v) * noise(k, m.clock * 5, 1023)), 1, 4, k % 2 ? [255, 210, 90] : [255, 150, 60]);
        for (const i of [-2, 2])
            p.rect(SX + i, SY - 19, 1, 9, black[0]);
        glowAt(p, SX, SY - 13, 24, 18, [255, 140, 60], (0.25 + 0.4 * power) * (0.3 + 0.7 * v));
        const s = m.since('kettle');
        const shake = s < 4 ? round(sin(s * 40)) : 0;
        const k = ramp(t(mix(pal.primary, hex('#3a7ab0'), 0.4)));
        paint(p, blob([[SX - 8 + shake, SY - 33], [SX - 8 + shake, SY - 40], [SX + shake, SY - 44], [SX + 8 + shake, SY - 40], [SX + 8 + shake, SY - 33]]), k, { sh: 2, hi: 1 });
        p.line(SX - 8 + shake, SY - 37, SX - 13 + shake, SY - 42, k[2]);
        p.line(SX - 8 + shake, SY - 36, SX - 13 + shake, SY - 41, k[1]);
        for (let g = 0; g <= 10; g++)
            p.set(SX + shake + cos((g / 10) * PI) * 6, SY - 43 - sin((g / 10) * PI) * 6, INK);
        steam(p, SX - 14, SY - 43, m, 0.4);
        if (s < 4)
            for (let g = 0; g < 26; g++) {
                const age = mod(m.clock * 1.4 + g / 26, 1);
                const r = 1 + age * 5;
                for (let j = -r; j <= r; j++)
                    for (let i = -r; i <= r; i++)
                        if (i * i + j * j <= r * r && (1 - age) * clamp(4 - s) > bayer(round(SX + i), round(j + g)))
                            p.set(SX - 15 - age * 28 + i, SY - 43 - age * 24 + j, [250, 248, 252], 0.8);
            }
    });
    // --- a lamp on a post ---
    const on = c.is('lamp', time !== 'day');
    shadow(fg, 505, 260, 8, 0.3);
    fg.rect(504, 176, 3, 84, metal[1]);
    fg.rect(504, 176, 1, 84, metal[3]);
    paint(fg, box(500, 255, 11, 6), metal, { sh: 1, hi: 1 });
    fg.rect(488, 178, 18, 2, metal[2]);
    for (let g = 0; g < 9; g++)
        fg.set(503 - g, 188 - g, metal[2]);
    fg.rect(489, 180, 1, 5, metal[0]);
    paint(fg, poly([[484, 189], [487, 184], [492, 184], [495, 189]]), brass, { sh: 1, hi: 1 });
    paint(fg, box(484, 203, 12, 3), brass, { sh: 1, hi: 1 });
    fg.rect(485, 189, 10, 14, on ? hex('#ffe2a0') : hex('#7c93a4'));
    for (const x of [484, 495])
        fg.rect(x, 189, 1, 14, brass[1]);
    c.touch.push({ id: 'lamp', kind: 'flip', x: 476, y: 178, w: 28, h: 34 });
    if (on) {
        c.lights.push({ x: 490, y: 214, rx: 112, ry: 84, col: [255, 200, 120], a: 0.35 + 0.9 * power });
        c.emit.push((p) => {
            p.rect(485, 189, 10, 14, [255, 226, 152]);
            p.rect(488, 193, 4, 7, [255, 252, 232]);
        });
    }
    c.live.push((p, m) => {
        if (on)
            glowAt(p, 490, 196, 32, 28, GLOW, 0.35 + 0.35 * power + 0.2 * m.pulse);
        // Moths, when there are any.
        if (on && dark)
            for (let k = 0; k < 4; k++)
                p.set(490 + cos(m.clock * (2 + k * 0.4) + k * 2) * (10 + k * 3), 197 + sin(m.clock * (2.7 + k * 0.3) + k) * 10, [255, 246, 214], 0.9);
    });
    // --- what's waiting for a train, at this hour ---
    const things = {
        dawn: () => {
            for (const [x, y] of [[528, 254], [544, 256], [536, 262]]) {
                const g = ramp('#b4bcc8');
                paint(fg, blob([[x - 7, y], [x - 7, y - 14], [x - 3, y - 19], [x - 3, y - 23], [x + 3, y - 23], [x + 3, y - 19], [x + 7, y - 14], [x + 7, y]]), g, { sh: 3, hi: 2 });
                paint(fg, box(x - 5, y - 25, 11, 3), g, { sh: 1, hi: 1 });
            }
        },
        day: () => {
            for (const [k, [x, y]] of [[522, 256], [540, 262], [531, 244]].entries()) {
                paint(fg, box(x - 10, y - 12, 21, 12), ramp('#b8864e'), { sh: 2, hi: 1 });
                fg.rect(x - 9, y - 7, 19, 1, ramp('#b8864e')[1]);
                if (k)
                    for (let i = 0; i < 6; i++)
                        paint(fg, ell(x - 7 + i * 3, y - 13, 2, 2), ramp(['#e0503c', '#f0a03c', '#8cb84a'][(i + k) % 3]), { sh: 1, hi: 1, line: false });
            }
        },
        dusk: () => {
            for (const [x, y, w, hh, col] of [[522, 258, 26, 17, '#8a4a34'], [540, 262, 20, 13, '#3f6a7a'], [522, 241, 20, 10, '#c89a4c']]) {
                paint(fg, box(x - w / 2, y - hh, w, hh), ramp(col), { sh: 3, hi: 1 });
                for (const e of [0.24, 0.72])
                    fg.rect(x - w / 2 + w * e, y - hh + 1, 2, hh - 2, ramp(col)[0]);
                fg.rect(x - 3, y - hh - 2, 6, 1, INK);
            }
        },
        night: () => {
            paint(fg, box(514, 250, 34, 4), wood, { sh: 1, hi: 1 });
            for (const x of [516, 543])
                fg.rect(x, 254, 3, 8, wood[1]);
            paint(fg, box(530, 239, 15, 11), ramp('#8a4a34'), { sh: 2, hi: 1 });
            paint(fg, box(516, 246, 12, 5), ramp(mix(pal.primary, hex('#5a6ab0'), 0.4)), { sh: 1, hi: 1 });
        },
    };
    shadow(fg, 532, 262, 24, 0.3);
    things[time]();
    // --- the signal ---
    const GX = 572;
    shadow(fg, GX, 260, 9, 0.34);
    for (let y = 74; y < 260; y++) {
        const w = 2 + (y - 74) * 0.008;
        for (let i = -ceil(w); i <= w; i++)
            fg.set(GX + i, y, (y > 224 ? ramp('#3a3848') : ramp('#f0ece0'))[i < -w + 1 ? 3 : i > w - 1 ? 1 : 2]);
    }
    paint(fg, ell(GX, 72, 3, 3), ramp('#d0342c'), { sh: 1, hi: 1 });
    for (let y = 112; y < 256; y += 6)
        fg.rect(GX + 4, y, 6, 1, metal[2]);
    for (const x of [GX + 4, GX + 10])
        fg.rect(x, 108, 1, 150, metal[1]);
    const clear = c.is('signal');
    c.touch.push({ id: 'signal', kind: 'flip', x: GX - 34, y: 76, w: 44, h: 62 });
    c.live.push((p, m) => {
        // The upper arm is whoever's touching it; the lower one keeps time.
        const s = min(1, m.since('signal') / 0.5);
        const e = Number.isFinite(m.since('signal')) ? (clear ? s : 1 - s) : clear ? 1 : 0;
        for (const [k, y] of [90, 122].entries()) {
            const a = k ? 0.12 + (m.on ? (mod(m.near, 2) ? 0.1 : 0.62) * m.dip : 0.1 + 0.08 * sin(m.clock * 0.6)) : e * 0.75;
            const g = ramp(t(k ? hex('#ecb83c') : hex('#d6382e')));
            for (let i = 3; i < 31; i += 0.5)
                for (let j = -3; j <= 3; j += 0.5) {
                    if (k && i > 28 - abs(abs(j) - 3) * 1.1 && i > 27)
                        continue;
                    p.set(GX - i * cos(a) + j * sin(a), y - i * sin(a) - j * cos(a), i > 22 && i < 25 ? (k ? INK : t(hex('#f8f4ea'))) : j < -2 ? g[1] : j > 2 ? g[3] : g[2]);
                }
            const go = k ? m.on && mod(m.near, 2) === 0 : clear;
            const col = go ? [110, 255, 160] : k ? [255, 206, 90] : [255, 96, 80];
            p.rect(GX + 3, y - 4, 5, 7, t(hex('#3a3848')));
            p.rect(GX + 4, y - 3, 3, 4, mix(col, WHITE, 0.3));
            glowAt(p, GX + 5, y - 1, 17, 16, col, (0.3 + 0.4 * power) * (k ? 0.5 + 0.7 * m.pulse : 1));
        }
    });
    // A porter, who's seen it all before, and still taps a foot.
    c.live.push((p, m) => {
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, 606, 262, { top: '#34406e', bottom: '#2c2c44', skin: '#8d5636', hair: '#2b2333', hairStyle: 'cap', arms: m.energy > 0.6 ? 'one' : 'fold', shade }, m.t, 0.7 * m.energy, m.pace);
    });
    // Flowers in a tub, by the box.
    plant(fg, -42, 262, 26, hex('#7a5a44'), hex('#5a9a58'), 5);
    for (let k = 0; k < 9; k++)
        paint(fg, ell(-54 + speck(k, 1, 1031) * 26, 232 + speck(k, 2, 1031) * 14, 2, 2), ramp(k % 2 ? '#e86a8a' : '#f4c04a'), { sh: 1, hi: 1, line: false });
    // --- close to us ---
    const { close, edge } = c;
    for (const e of [-1, 1]) {
        const x0 = e < 0 ? edge.l : edge.r;
        const g = ramp('#5a7c7c');
        const [px] = [x0 - e * 34];
        paint(close, box(px - 5, 214, 11, B - 214 + 8), g, { sh: 4, hi: 2 });
        paint(close, box(px - 8, 208, 17, 7), g, { sh: 2, hi: 1 });
        paint(close, ell(px, 200, 7, 8), ramp('#e0b04c'), { sh: 3, hi: 2 });
        const out = e < 0 ? [L - 140, px - 5] : [px + 5, R + 140];
        for (const y of [226, 262])
            close.rect(out[0], y, out[1] - out[0], 5, g[2]);
        for (const y of [231, 267])
            close.rect(out[0], y, out[1] - out[0], 1, g[0]);
        // Ivy, that's got hold of it.
        const q = rng(1040 + e);
        for (let k = 0; k < 90; k++) {
            const [x, y] = [px - 14 + q() * 28 + e * q() * 30, 222 + q() ** 0.8 * 90];
            const v = ramp(k % 4 ? '#5c9a5a' : '#8cbc64');
            paint(close, blob([[x - 4, y], [x, y - 4], [x + 4, y], [x, y + 5]], 3), v, { sh: 1, hi: 1, line: k % 3 === 0 });
        }
        for (let k = 0; k < 7; k++)
            tuft(close, px - e * (k * 5 - 8), B + 6, 1.8, tones('#2e5c44', '#4c8a54', '#7cb468', '#b8dc90'), q, 12);
    }
}
/** Moss and a few weeds between the boards. */
function weeds(c) {
    for (let k = 0; k < 50; k++) {
        const [x, y] = [c.L + speck(k, 1, 1050) * (c.R - c.L), 250 + speck(k, 2, 1050) * 60];
        for (let i = 0; i < 6; i++)
            c.fg.set(x + i * 1.3, y + (speck(k, i, 1051) - 0.5) * 2, hex(i % 2 ? '#6a8a4a' : '#8a6a44'), 0.7);
    }
}
