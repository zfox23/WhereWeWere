/**
 * Band Class art — mountains with a shape. A height for every place on them,
 * seen from in front and a little above: spurs that fan out from the tops and
 * branch on their way down, gullies between, each side of each lit by which way
 * it faces. Snow lies where it can, in the gullies and on whatever isn't steep;
 * rock shows where it can't, and where the wind has the crests bare.
 *
 * Working out the shape takes a while and is the same at every hour, so it's
 * kept: `massif` gives what's seen at each pixel, and `paintMassif` colours it.
 */
import { mix } from '../pixel';
import { bayer, noise, rough, speck } from './canvas';
const { abs, max, min, sqrt, floor } = Math;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => clamp01(v) ** 2 * (3 - 2 * clamp01(v));
/** Lines of crests: 1 on one, down to 0 between. */
const ridged = (x, y, seed) => {
    const v = 1 - abs(2 * noise(x, y, seed) - 1);
    return v * v;
};
const STEPS = 170;
const made = new Map();
/** (`name`: what it's kept by, with how far it's drawn.) */
export function massif(name, o) {
    const key = `${name}|${o.from}|${o.to}`;
    let m = made.get(key);
    if (!m) {
        if (made.size > 12)
            made.clear();
        made.set(key, (m = raise(o)));
    }
    return m;
}
function raise(o) {
    const { from, to } = o;
    const w = to - from;
    let y0 = Infinity;
    for (let x = from; x < to; x++)
        y0 = min(y0, floor(o.top(x)) - 6);
    const h = o.foot - y0;
    // Its height, on a grid: across, and back from its foot (0) to its crest (STEPS).
    const W = w + 2;
    const H = new Float32Array(W * (STEPS + 1));
    const crestAt = new Float32Array(W);
    for (let i = 0; i < W; i++)
        crestAt[i] = o.top(from + i - 1);
    const slope = 0.3 * (o.foot - y0);
    for (let i = 0; i < W; i++) {
        const x = from + i - 1;
        // Which top it belongs to, by how near.
        let near = o.peaks[0];
        let best = Infinity;
        for (const p of o.peaks) {
            const d = abs(x - p.x) / p.reach;
            if (d < best)
                [best, near] = [d, p];
        }
        for (let j = 0; j <= STEPS; j++) {
            const t = j / STEPS;
            const down = 1 - t;
            // Spurs spread as they come down, and wander.
            const wander = (rough(x / 46, t * 2.6, o.seed + 5, 3) - 0.5) * 34 * down;
            const fan = 1 + 1.25 * down * clamp01(1.5 - best);
            const a = (x + wander - near.x) / (o.spur * fan);
            const spurs = 0.7 * ridged(a, t * 1.1 + near.x, o.seed) + 0.22 * ridged(a * 2.3 + 7, t * 2.4, o.seed + 1) + 0.08 * ridged(a * 5.1 + 3, t * 5, o.seed + 2);
            const fine = rough(x / 5, t * 26, o.seed + 3, 3) - 0.5;
            // Steep at the top, easing off below.
            const line = 0.22 * t + 0.78 * t ** 1.75;
            const tall = o.foot - slope * t - crestAt[i];
            const body = 4 * t * down;
            // (Where it's all but down to its foot there's nothing left to stand out.)
            const some = clamp01((tall - 0.035 * h) / (0.26 * h));
            H[j * W + i] = tall * line + some * o.relief * (spurs - 0.42) * (0.25 + 0.95 * body) * min(1, down * 7 + 0.12) + some * o.craggy * fine * (0.35 + 0.65 * t);
        }
    }
    const n = w * h;
    const out = { x0: from, y0, w, h, is: new Uint8Array(n), aside: new Float32Array(n), up: new Float32Array(n), crest: new Float32Array(n), high: new Float32Array(n), sky: new Int16Array(w) };
    const back = o.deep / STEPS;
    for (let i = 0; i < w; i++) {
        // From the front to the back: each place shows above what's nearer than it.
        let last = o.foot;
        for (let j = 0; j <= STEPS && last > y0; j++) {
            const k = j * W + i + 1;
            const y = o.foot - slope * (j / STEPS) - H[k];
            if (y >= last)
                continue;
            const [b, f] = [max(0, j - 1), min(STEPS, j + 1)];
            const dx = (H[k + 1] - H[k - 1]) / 2;
            const dz = (H[f * W + i + 1] - H[b * W + i + 1]) / ((f - b) * back);
            const long = sqrt(1 + dx * dx + dz * dz);
            // How it is against what's a little way off, to both sides.
            const [l, r] = [max(0, i + 1 - 4), min(W - 1, i + 1 + 4)];
            const stands = H[k] - (H[j * W + l] + H[j * W + r]) / 2;
            for (let q = max(y0, floor(y)); q < last; q++) {
                const at = (q - y0) * w + i;
                if (out.is[at])
                    continue;
                out.is[at] = 1;
                out.aside[at] = -dx / long;
                out.up[at] = 1 / long;
                out.crest[at] = stands;
                out.high[at] = clamp01((o.foot - q) / max(1, o.foot - crestAt[i + 1]));
            }
            last = min(last, floor(y));
        }
        out.sky[i] = last;
    }
    return out;
}
/** One of these, or between two of them; a little dithered, so that they don't band. */
export function shadeOf(cols, v, x, y) {
    const at = clamp01(v) * (cols.length - 1);
    const k = min(cols.length - 2, floor(at));
    const f = at - k;
    return mix(cols[k], cols[k + 1], clamp01((floor(f * 5) + (f * 5 - floor(f * 5) > bayer(x, y) ? 1 : 0)) / 5));
}
export function paintMassif(p, m, o, tint) {
    const { w, h, x0, y0 } = m;
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            const k = j * w + i;
            if (!m.is[k])
                continue;
            const [x, y] = [x0 + i, y0 + j];
            const high = m.high[k];
            const steep = 1 - m.up[k];
            const lit = 0.52 + m.aside[k] * o.side * (0.5 + 0.32 * o.low) + (m.up[k] - 0.6) * 0.4;
            // Rock: on what's steep and what sticks out, in streaks down the fall of it; scree, where it's thin.
            const streak = rough(x / 3.2 + (y - y0) * 0.09 * (noise(x / 40, 1, o.seed) - 0.5), y / 8, o.seed + 11, 3);
            const patchy = rough(x / 22, y / 15, o.seed + 12, 3);
            const cover = o.fresh * smooth((high - 0.8) / 0.16) * (0.65 + 0.7 * noise(x / 6, y / 5, o.seed + 13));
            const rock = steep * 0.95 + clamp01(m.crest[k] / 6) * 0.6 - clamp01(-m.crest[k] / 5) * 0.35 + (streak - 0.5) * 0.7 + (patchy - 0.5) * 1.15 + 0.3 * high - cover * 0.45;
            const line = 1.28 - o.bare * 0.62;
            const scree = rock > line - 0.16 && speck(x, y, o.seed + 14) < 0.5 * smooth((rock - line + 0.16) / 0.16);
            let col;
            if (rock > line || scree)
                col = shadeOf(o.rock, lit * 0.8 + (rough(x / 2.3, y / 4, o.seed + 15, 2) - 0.5) * 0.75 + clamp01(m.crest[k] / 8) * 0.14, x, y);
            else {
                // Snow: blue in the folds; ribbed a little by the wind; brightest along a crest.
                const wind = (rough(x / 9, y / 2.6, o.seed + 16, 2) - 0.5) * 0.16;
                col = shadeOf(o.snow, lit * 1.05 + 0.06 + wind + clamp01(m.crest[k] / 9) * 0.16 - clamp01(-m.crest[k] / 9) * 0.2, x, y);
                // The shade of the rock just above it, on the side away from the light.
                if (j > 1 && m.is[k - w]) {
                    const above = 1 - m.up[k - w];
                    if (above > steep + 0.2)
                        col = mix(col, o.snow[0], 0.35);
                }
            }
            // (Most of it on the snow, high up, where nothing's in the way.)
            if (o.sun) {
                const on = clamp01(m.aside[k] * o.side * 2.2 + 0.12) * (0.25 + 0.75 * high) * (rock > line ? 0.3 : 0.52);
                col = [col[0] + (o.sun[0] - col[0]) * on, col[1] + (o.sun[1] - col[1]) * on, col[2] + (o.sun[2] - col[2]) * on];
            }
            p.set(x, y, tint ? tint(col, x, y, high) : col);
        }
}
