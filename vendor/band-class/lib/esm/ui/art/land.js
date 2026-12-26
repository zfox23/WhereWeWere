/**
 * Band Class art — what the big outdoor rooms are made of: broken cloud,
 * mountains with the weather in them, trees leaf by leaf, boulders, open
 * water and what it reflects, city skylines, great bridges, balloons, and
 * people a long way off.
 *
 * Tones run dark to light. Things painted on the background are in their
 * final colours: `dye` gives a set of colours the hour's light first.
 */
import { drift, hex, mix } from '../pixel';
import { skyPainted } from './heavens';
import { bayer, noise, rough, speck, tone } from './canvas';
import { laid, INK, blob, ell, glowAt, limb, mod, paint, ramp, shadow } from './stage';
export const tones = (...h) => h.map(hex);
/** The hour's light on something drawn live. */
export const tinter = (c) => (v) => v.map((q, i) => (q * Math.min(255, c.figure.ambient[i])) / 255);
/** Colours as the hour lights them, and as `far` away as the haze between. */
export const dye = (cols, amb, haze = [0, 0, 0], far = 0) => cols.map((v) => mix(v.map((q, i) => (q * Math.min(255, amb[i])) / 255), haze, far));
/** A height along x through these points. */
export const along = (pts) => (x) => {
    if (x <= pts[0][0])
        return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
        const [x1, y1] = pts[i];
        if (x > x1)
            continue;
        const [x0, y0] = pts[i - 1];
        return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
    return pts[pts.length - 1][1];
};
export function* inside(s) {
    for (let j = 0; j < s.h; j++)
        for (let i = 0; i < s.w; i++)
            if (s.bits[j * s.w + i])
                yield [s.x + i, s.y + j];
}
// --- the sky ----------------------------------------------------------------------
/** A deck of broken cloud, seen from under it: big overhead, thin streaks toward the horizon at `to`. */
export function clouds(c, o) {
    const { bg, L, R, T } = c;
    const seed = c.seed + (o.seed ?? 31);
    const [shade, body, bright] = o.cols.map(hex);
    const cols = [shade, mix(shade, body, 0.55), body, mix(body, bright, 0.5), bright];
    // Lit from above, or from underneath when the sun's down at the edge.
    const toSun = o.low ? 0.3 : -0.3;
    const size = o.size ?? 62;
    for (let y = T; y < o.to; y++) {
        const far = 216 / (o.to + 8 - y + 40);
        for (let x = L; x < R; x++) {
            if (c.fixed && o.hole && Math.hypot(x - o.hole.x, y - o.hole.y) < o.hole.r)
                continue;
            const u = ((x - 240) * far) / size + 7;
            const v = far * 9;
            const n = rough(u, v, seed, 5);
            const dense = n + (noise(u * 0.4, v * 0.35, seed + 46) - 0.5) * 0.34 - (0.62 - o.cover * 0.2);
            if (dense * 9 < bayer(x, y))
                continue;
            const lit = (n - rough(u, v + toSun, seed, 5)) * 3.2;
            bg.set(x, y, tone(cols, 0.5 + lit - dense * 1.1, x, y), Math.min(1, 0.55 + dense * 5));
        }
    }
    if (c.heaven)
        skyPainted(c.heaven, bg, L, T, R - L, o.to - T, false);
}
/** The Milky Way from (x0, top) to (x1, `to`): a glow with dark lanes through it, thick with stars. */
export function milkyWay(c, x0, x1, to, wide = 44) {
    const { bg: p, L, R, T, seed } = c;
    for (let y = T; y < to; y++)
        for (let x = L; x < R; x++) {
            const v = (y - T) / (to - T);
            const d = Math.abs(x - x0 - v * (x1 - x0)) / (wide + wide * 0.5 * noise(y / 30, 3, seed));
            if (d > 1.3)
                continue;
            const n = rough(x / 26, y / 26, seed + 9);
            const lane = Math.abs(rough((x - v * (x1 - x0)) / 20, y / 60, seed + 4) - 0.5) < 0.045 && d < 0.6;
            const a = Math.max(0, 1 - d / 1.3) * (0.3 + 1.1 * (n - 0.25)) * (lane ? 0.25 : 1);
            if (a > bayer(x, y) * 0.75)
                p.set(x, y, mix([92, 84, 170], [214, 160, 196], Math.max(0, 1 - d * 1.5) * n * 1.4), 0.34);
            if (speck(x, y, seed) < a * 0.09)
                p.set(x, y, speck(x, y, 7) < 0.3 ? [255, 220, 190] : [232, 230, 255], 0.35 + 0.65 * speck(y, x, 3));
        }
    if (c.heaven)
        skyPainted(c.heaven, p, L, T, R - L, to - T, true);
}
/** A mountain, a hill or a cliff, with the relief the weather has given it. */
export function range(p, c, o) {
    const sx = o.sx ?? 12;
    const sy = o.sy ?? 26;
    const k = o.relief ?? 2.6;
    const sn = o.snowCols ?? tones('#7f8fb8', '#a9b8d8', '#d4deee', '#f6f9fd');
    for (let x = Math.max(c.L, o.from ?? c.L); x < Math.min(c.R, o.till ?? c.R); x++) {
        const top = Math.round(o.top(x) + (rough(x / 7, 3, o.seed, 3) - 0.5) * 4);
        const to = typeof o.to === 'number' ? o.to : o.to(x);
        for (let j = top; j < to; j++) {
            const d = j - top;
            const w = d / Math.max(1, to - top);
            const lean = x + d * 0.18 * Math.sin(x * 0.02 + o.seed);
            const rel = (rough((lean + 1.6) / sx, j / sy, o.seed) - rough((lean - 1.6) / sx, j / sy, o.seed)) * o.side;
            let v = 0.48 + rel * k + (rough(x / 5, j / 5, o.seed + 7, 2) - 0.5) * 0.34;
            if (d < 2)
                v += 0.18;
            let col;
            if (o.snow && j < o.snow(x) + (rough(x / 6, j / 8, o.seed + 3) - 0.5) * 34 - Math.abs(rel) * 60)
                col = tone(sn, v + 0.16, x, j);
            else
                col = tone(o.cols, v, x, j);
            if (o.haze && bayer(x, j) < w * (o.mist ?? 0.7) * 1.5 - 0.3)
                col = mix(col, o.haze, 0.55);
            p.set(x, j, col);
        }
    }
}
/** Ground in perspective from `y0(x)` down: drifts and grit, wider the nearer. */
export function soil(p, c, o) {
    const s = c.seed + (o.seed ?? 40);
    for (let x = Math.max(c.L, o.from ?? c.L); x < Math.min(c.R, o.till ?? c.R); x++)
        for (let y = Math.round(o.y0(x)); y < (o.to ?? c.B); y++) {
            const z = y - o.horizon + 7;
            const drift = rough(((x - 240) * 1.5) / z, 214 / z, s);
            const fine = rough(x / (2 + z * 0.09), y / (1 + z * 0.03), s + 1, 2);
            p.set(x, y, tone(o.cols, 0.5 + (drift - 0.5) * 1.2 + (fine - 0.5) * 0.7, x, y));
            const g = speck(x, y, s + 2);
            if (g > 1 - (o.grit ?? 0.008)) {
                p.set(x, y - 1, o.cols[o.cols.length - 1]);
                p.set(x, y, o.cols[0]);
            }
        }
    if (p === c.fg)
        laid(c, o.horizon - 7, o.y0);
}
/** Open water between two heights, wave on wave, from `far` at the horizon to `near`. `at` says where there is any. */
export function sea(p, c, o) {
    const s = c.seed + (o.seed ?? 70);
    const k = o.rough ?? 1;
    for (let y = o.y0; y < o.y1; y++) {
        const v = (y - o.y0) / (o.y1 - o.y0);
        const col = mix(o.far, o.near, v ** 0.8);
        const cols = [mix(col, [8, 14, 44], 0.3 * k), mix(col, [8, 14, 44], 0.13 * k), col, mix(col, [255, 255, 255], 0.13 * k), mix(col, [255, 255, 255], 0.34 * k)];
        for (let x = c.L; x < c.R; x++) {
            if (o.at && !o.at(x, y))
                continue;
            const n = rough(x / (5 + v * 26), y / (0.8 + v * 3.4), s);
            p.set(x, y, tone(cols, 0.5 + (n - 0.5) * 1.9, x, y));
        }
    }
}
/** Still water: what stands above `y0`, upside down and broken a little, down to `y1`. */
export function mirror(p, c, o) {
    const copy = new Uint8ClampedArray(p.data);
    for (let y = o.y0; y < o.y1; y++) {
        const d = y - o.y0;
        for (let x = c.L; x < c.R; x++) {
            if (o.at && !o.at(x, y))
                continue;
            const wob = (noise(x / 14, y / 1.6, c.seed + 5) - 0.5) * (o.wob ?? 3) * (0.5 + d / 40);
            const sy = Math.round(o.y0 - 1 - d * (o.squash ?? 1) + p.oy);
            const sx = Math.max(0, Math.min(p.w - 1, Math.round(x + wob + p.ox)));
            const i = (Math.max(0, sy) * p.w + sx) * 4;
            const streak = rough(x / 30, y / 1.4, c.seed + 6, 2);
            p.set(x, y, mix([copy[i], copy[i + 1], copy[i + 2]], o.tint, Math.min(1, o.a + d * 0.003 + (streak > 0.6 ? 0.16 : 0))));
        }
    }
}
/** A stone with a lit crown and a dark foot, sitting at (x, y): `w` either side, `h` tall. */
export function boulder(p, x, y, w, h, cols, side, seed) {
    for (let i = -Math.ceil(w); i <= w; i++) {
        const e = i / w;
        const top = h * Math.sqrt(Math.max(0, 1 - e * e)) ** 0.75 * (0.8 + 0.4 * noise(e * 2.5 + 9, seed, seed));
        for (let j = 0; j < top; j++) {
            const n = rough((x + i) / 6, (y - j) / 5, seed + 3, 3);
            const crack = Math.abs(rough((x + i) / 9, (y - j) / 13, seed + 8, 2) - 0.5) < 0.018;
            p.set(x + i, y - j, tone(cols, 0.4 + (j / Math.max(1, top) - 0.45) * 0.75 + e * 0.3 * side + (n - 0.5) * 0.9 - (crack ? 0.3 : 0), Math.round(x + i), Math.round(y - j)));
        }
    }
}
/** A conifer, bough over bough. */
export function fir(p, x, y, h, cols, side, seed, snow = false) {
    const each = Math.max(4, h / 9);
    p.rect(x - (h > 60 ? 1 : 0), y - h * 0.08, h > 60 ? 3 : 1, h * 0.08 + 1, mix(cols[0], hex('#4a3428'), 0.6));
    for (let j = 0; j < h * 0.95; j++) {
        const v = j / h;
        const f = mod(j + speck(seed, Math.floor(j / each), 2) * 2, each) / each;
        const w = h * 0.2 * (0.05 + v) * (0.6 + 0.55 * f);
        for (let i = -Math.ceil(w); i <= w; i++) {
            const s = speck(Math.round(x + i), j, seed);
            if (Math.abs(i) > w - 1.5 && s < 0.4)
                continue;
            const t = 0.5 + (w > 1 ? i / w : 0) * 0.3 * side + (s - 0.5) * 0.5 - (f < 0.22 ? 0.26 : 0) + (f > 0.7 ? 0.08 : 0);
            p.set(x + i, y - h + j, snow && f > 0.45 && s > 0.35 ? (i * side > -w * 0.2 ? [240, 245, 252] : [176, 190, 220]) : tone(cols, t, Math.round(x + i), j));
        }
    }
}
/** A broadleaf tree in full leaf, clump on clump, with sky through it. */
export function leafy(p, x, y, s, cols, side, seed, o = {}) {
    const tk = ramp(o.trunk ?? hex('#5f4434'));
    const cy = y - s * (o.tall ?? 0.68);
    const [rx, ry] = [s * 0.44, s * 0.38];
    paint(p, limb([[x, y], [x + s * 0.02, y - s * 0.4], [x + s * 0.05, cy]], [Math.max(0.8, s * 0.05), s * 0.035, 0.6]), tk, { sh: 1, hi: s > 40 ? 1 : 0, line: false });
    if (s > 30)
        for (const e of [-1, 1])
            paint(p, limb([[x, y - s * 0.36], [x + e * s * 0.2, cy + s * 0.04]], [s * 0.025, 0.6]), tk, { sh: 0, hi: 0, line: false });
    const g = Math.max(2.2, s * 0.13);
    for (let j = -Math.ceil(ry * 1.35); j <= ry * 1.3; j++)
        for (let i = -Math.ceil(rx * 1.35); i <= rx * 1.35; i++) {
            const n = rough((x + i) / g + seed, (cy + j) / g, seed, 3);
            if ((i / rx) ** 2 + (j / ry) ** 2 + (n - 0.5) * 2.2 > 1 + (o.full ?? 0) * 0.3)
                continue;
            const q = speck(Math.round(x + i), Math.round(cy + j), seed);
            if (n > 0.6 && q < 0.35)
                continue;
            p.set(x + i, cy + j, tone(cols, 0.52 + (i / rx) * side * 0.2 - (j / ry) * 0.24 - (n - 0.5) * 1.5 + (q - 0.5) * 0.36, Math.round(x + i), Math.round(cy + j)));
        }
}
/** Grass in a clump, bright in front of dark, some of it gone to seed. */
export function tuft(p, x, y, s, cols, q, n = 22) {
    for (let i = -7; i <= 7; i++)
        p.set(x + i * s, y + 1, cols[0], 0.55);
    for (let a = 0; a < n; a++) {
        const g = (q() - 0.5) * 2;
        const up = (8 + (1 - g * g) * 9 + q() * 4) * s;
        const x1 = x + g * 5 * s;
        const x2 = x1 + g * 8 * s + (q() - 0.5) * 2;
        const mid = [(x1 * 2 + x2) / 3, y - up * 0.55];
        const col = cols[Math.min(cols.length - 1, Math.floor((a / n) * (cols.length - 1) + q()))];
        p.line(x1, y, mid[0], mid[1], mix(col, cols[0], 0.4));
        p.line(mid[0], mid[1], x2, y - up, col);
    }
}
/** A waterfall down from (x, y0) to y1, `w` wide, always falling. */
export function falls(p, x, y0, y1, w, clock, dim, spread = 0.25) {
    const h = y1 - y0;
    for (let j = 0; j < h; j++) {
        const half = (w / 2) * (1 + (j / h) * spread);
        for (let i = -Math.round(half); i <= half; i++) {
            const strand = noise((x + i) / 1.7, 4, 9);
            const n = noise((x + i) / 1.4 + 40, (j - clock * (46 + strand * 26)) / 9, 3);
            if (Math.abs(i) > half - 1.5 && n < 0.5)
                continue;
            p.set(x + i, y0 + j, dim(n > 0.62 ? [255, 255, 255] : n > 0.42 ? [222, 236, 248] : strand < 0.3 ? [120, 150, 178] : [172, 200, 224]));
        }
    }
    // Spray where it lands.
    for (let k = 0; k < w * 1.4; k++) {
        const a = mod(clock * (0.7 + (k % 5) * 0.12) + k * 0.37, 1);
        p.set(x - w * 0.7 + ((k * 13) % (w * 1.4)), y1 - a * (5 + (k % 7)), dim([246, 250, 255]), 0.75 * (1 - a));
    }
}
/** One building, windows and all, standing on `base`. Returns windows that are dark, to be lit later. */
export function block(p, base, x, w, h, top, l, side, seed) {
    const dark = [];
    const kind = Math.floor(speck(seed, 1, 4) * 4);
    const [px, py] = [[3, 4], [2, 5], [4, 3], [3, 3]][kind];
    const tint = speck(seed, 2, 4) - 0.5;
    const at = (i, j, col) => p.set(x + i, base - j, bayer(x + i, base - j) < (1 - j / h) * l.mist ? mix(col, l.haze, 0.6) : col);
    const body = (x0, x1, y0, y1) => {
        for (let i = x0; i < x1; i++) {
            const e = (i - x0) / Math.max(1, x1 - x0 - 1);
            const lightSide = side > 0 ? e > 0.68 : e < 0.32;
            for (let j = y0; j < y1; j++) {
                const win = i > x0 && i < x1 - 1 && j < y1 - 2 && i % px !== 0 && j % py !== 0 && (kind !== 2 || j % py === 1);
                let col = tone(l.wall, (lightSide ? 0.82 : 0.42) + tint * 0.24 + (j > y1 - 2 ? 0.2 : 0), x + i, base - j);
                if (win) {
                    const id = speck(Math.floor(i / px) + seed * 7, Math.floor(j / py), 6);
                    if (id < l.lit)
                        col = mix(l.on, hex('#ff9a5a'), speck(i, j, seed) * 0.3);
                    else {
                        col = mix(col, l.off, 0.55);
                        if (i % px === 1 && j % py === 1)
                            dark.push([x + i, base - j]);
                    }
                }
                at(i, j, col);
            }
        }
    };
    if (top === 'step') {
        body(0, w, 0, h * 0.68);
        body(Math.round(w * 0.15), Math.round(w * 0.85), h * 0.68, h * 0.87);
        body(Math.round(w * 0.32), Math.round(w * 0.68), h * 0.87, h);
    }
    else if (top === 'slant') {
        body(0, w, 0, h - w * 0.6);
        for (let i = 0; i < w; i++)
            for (let j = Math.floor(h - w * 0.6); j < h - (side > 0 ? w - i : i) * 0.6; j++)
                at(i, j, l.wall[l.wall.length - 1]);
    }
    else
        body(0, w, 0, h);
    if (top === 'spire' || top === 'step')
        for (let j = 0; j < (top === 'spire' ? h * 0.2 : h * 0.08); j++)
            at(Math.floor(w / 2), h + j, l.wall[1]);
    if (top === 'point')
        for (let j = 0; j < w * 0.9; j++)
            for (let i = Math.round(j * 0.55); i < w - j * 0.55; i++)
                at(i, h + j, l.wall[i > w / 2 === side > 0 ? l.wall.length - 1 : 1]);
    if (top === 'tank') {
        for (let j = 0; j < 7; j++)
            for (let i = 0; i < 5; i++)
                if (j > 1 || i % 4 === 0)
                    at(Math.floor(w * 0.3) + i, h + j, l.wall[j === 6 ? 2 : 0]);
    }
    return dark;
}
/** A row of them, no two alike. */
export function skyline(p, c, o) {
    const dark = [];
    const tops = ['flat', 'flat', 'step', 'tank', 'flat', 'slant', 'spire', 'point'];
    for (let x = o.from ?? c.L - 4, k = 0; x < (o.till ?? c.R); k++) {
        const w = Math.round((o.wide ?? 13) * (0.7 + speck(k, 1, o.seed) * 0.8));
        const h = o.low + (o.high - o.low) * speck(k, 2, o.seed) ** 1.7;
        dark.push(...block(p, o.base, x, w, h, tops[Math.floor(speck(k, 3, o.seed) * 8)], o.look, o.side, o.seed * 31 + k));
        x += w + (speck(k, 4, o.seed) > 0.7 ? 2 : 0);
    }
    return dark;
}
/** The Empire State Building, from its setbacks to its mast. Its crown is at y = base - h * 0.78. */
export function empire(p, x, base, h, l, side) {
    const s = h / 100;
    for (const [half, a, b] of [[11, 0, 22], [8.5, 22, 34], [6.5, 34, 70], [5, 70, 77], [3.4, 77, 81], [2, 81, 87], [1, 87, 91], [0.4, 91, 100]]) {
        const w = half * s;
        for (let j = a * s; j < b * s; j++)
            for (let i = -Math.round(w); i <= w; i++) {
                const e = w > 1 ? i / w : 0;
                let col = tone(l.wall, 0.45 + e * side * 0.32 + (mod(i, 3) === 0 ? 0.12 : -0.06), Math.round(x + i), Math.round(j));
                if (b <= 77 && mod(i, 3) !== 0 && Math.floor(j) % 3 !== 0)
                    col = speck(i + 90, Math.floor(j / 3), 5) < l.lit ? l.on : mix(col, l.off, 0.5);
                if (bayer(Math.round(x + i), Math.round(j)) < (1 - j / h) * l.mist)
                    col = mix(col, l.haze, 0.6);
                p.set(x + i, base - j, col);
            }
    }
}
/** A suspension bridge: laced towers, cables slung between them, a deck hung from those. */
export function suspension(p, b) {
    const put = (x, y, col, a = 1) => p.set(x, y, b.fade ? mix(col, b.fade.to, Math.min(1, b.fade.at(x, y))) : col, b.fade ? a * (1 - Math.max(0, b.fade.at(x, y) - 0.6) * 1.2) : a);
    const ends = [{ x: b.x0, top: b.deck(b.x0) }, ...b.towers, { x: b.x1, top: b.deck(b.x1) }];
    for (let k = 1; k < ends.length; k++) {
        const [a, z] = [ends[k - 1], ends[k]];
        const span = k > 1 && k < ends.length - 1;
        for (let x = Math.round(a.x); x <= z.x; x++) {
            const u = (x - a.x) / Math.max(1, z.x - a.x);
            const straight = a.top + (z.top - a.top) * u;
            const low = b.deck(x) - 3;
            const sag = span ? 4 * u * (1 - u) * (low - (a.top + z.top) / 2) : u * (1 - u) * 0.9 * Math.abs(z.top - a.top);
            const y = Math.min(low, straight + sag);
            put(x, y, b.cols[2]);
            put(x, y + 1, b.cols[0]);
            if (mod(x, b.every) === 0)
                for (let j = y + 2; j < b.deck(x); j++)
                    put(x, j, b.cols[1], 0.6);
        }
    }
    for (let x = b.x0; x <= b.x1; x++) {
        const y = b.deck(x);
        put(x, y - 1, b.cols[3]);
        put(x, y, b.cols[1]);
        put(x, y + 1, mod(x, 4) < 2 ? b.cols[1] : b.cols[0]);
        put(x, y + 2, mod(x, 4) === 0 ? b.cols[0] : b.cols[1]);
        put(x, y + 3, b.cols[0]);
    }
    for (const t of b.towers) {
        const leg = Math.max(1, Math.round(t.w * 0.24));
        for (let j = t.top; j < t.foot; j++) {
            const w = t.w / 2 + ((j - t.top) / (t.foot - t.top)) * t.w * 0.08;
            for (let i = -Math.round(w); i <= w; i++) {
                const inLeg = Math.abs(i) > w - leg;
                const every = Math.max(9, t.w * 1.5);
                const strut = mod(j - t.top, every) < Math.max(2, t.w * 0.2);
                if (!inLeg && !strut)
                    continue;
                put(t.x + i, j, b.cols[i > w - leg + 1 || (strut && mod(j - t.top, every) < 1) ? 3 : i < -w + 1 ? 0 : 2]);
            }
        }
    }
}
/** How high a bridge's cable hangs at `x` (see `suspension`). */
export function cableOf(b) {
    const ends = [{ x: b.x0, top: b.deck(b.x0) }, ...b.towers, { x: b.x1, top: b.deck(b.x1) }];
    return (x) => {
        const k = Math.max(1, ends.findIndex((e, n) => n > 0 && x <= e.x));
        const [a, z] = [ends[k - 1], ends[k]];
        const u = Math.max(0, Math.min(1, (x - a.x) / Math.max(1, z.x - a.x)));
        const low = b.deck(x) - 3;
        const straight = a.top + (z.top - a.top) * u;
        const sag = k > 1 && k < ends.length - 1 ? 4 * u * (1 - u) * (low - (a.top + z.top) / 2) : u * (1 - u) * 0.9 * Math.abs(z.top - a.top);
        return Math.min(low, straight + sag);
    };
}
/** Lights along a bridge's cables, down its towers and its deck: each beat sends a wave of them out from the towers. */
export function bridgeLights(p, m, b, cols, every = 4) {
    const cable = cableOf(b);
    for (let x = b.x0; x <= b.x1; x += every) {
        const d = Math.min(...b.towers.map((t) => Math.abs(t.x - x)));
        const wave = m.on ? Math.max(0, 1 - mod(m.t - d / 26, 2) / 1.2) ** 1.5 : 0.3 + 0.2 * Math.sin(m.clock - d * 0.08);
        const v = 0.35 + 0.65 * wave * (m.on ? 0.4 + 0.6 * m.energy : 1);
        const col = cols[mod(Math.floor(d / 26 - (m.on ? Math.floor(m.t / 2) : 0)), cols.length)];
        const y = cable(x);
        p.rect(x, y, 1, 1, mix(col, [255, 255, 255], 0.5 * wave), v);
        if (wave > 0.3)
            glowAt(p, x, y, 5, 5, col, 0.7 * wave);
        // And down the hangers, as deep as the music's loud.
        if (x > b.towers[0].x && x < b.towers[b.towers.length - 1].x)
            for (let j = 2; j < (b.deck(x) - y) * (m.on ? m.energy : 0.3); j += 3)
                p.set(x, y + j, col, 0.5 * v);
        if (x % (every * 2) === 0)
            p.set(x, b.deck(x) - 2, [255, 226, 160], 0.9);
    }
    for (const t of b.towers)
        glowAt(p, t.x, (t.top + b.deck(t.x)) / 2, t.w * 1.6, (b.deck(t.x) - t.top) * 0.6, cols[0], 0.3 + 0.35 * m.pulse);
}
// --- things in the air ------------------------------------------------------------------
/** A hot air balloon: `r` its radius, (x, y) the middle of it. `fire` 0..1: how far its burner lights it. */
export function balloon(p, x, y, r, cols, fire, light, side, zig = true) {
    for (let j = -Math.round(r); j <= r * 1.34; j++) {
        const v = j / r;
        const half = v < 0.25 ? r * Math.sqrt(Math.max(0, 1 - v * v)) : r * (0.968 - ((v - 0.25) / 1.09) * 0.77);
        for (let i = -Math.round(half); i <= half; i++) {
            const e = i / Math.max(1, half);
            const gore = (Math.asin(Math.max(-1, Math.min(1, e))) / Math.PI + 0.5) * 9;
            const band = Math.floor((v + 1) * 3.4 + (zig ? Math.abs((gore % 1) - 0.5) * 1.6 : Math.floor(gore) % 2 ? 0.5 : 0));
            let col = cols[mod(band, cols.length)];
            col = mix(col, INK, Math.max(0, 0.14 - e * side * 0.24) + (gore % 1 < 0.12 ? 0.12 : 0));
            const glow = fire * Math.max(0.12, 1 - Math.hypot(e * 0.9, (v - 1.1) * 0.62));
            p.set(x + i, y + j, mix(light(col), mix(col, [255, 232, 150], 0.45 * glow), Math.min(1, glow * 1.5)));
        }
    }
    const b = y + r * 1.34;
    for (const e of [-1, 1])
        p.line(x + e * r * 0.18, b, x + e * r * 0.1, b + r * 0.22, light(INK));
    p.rect(x - r * 0.12, b + r * 0.22, Math.max(2, r * 0.26), Math.max(2, r * 0.18), light(hex('#8a5a3c')));
    if (fire > 0.15) {
        p.rect(x, b - r * 0.12 * fire, 1, Math.max(1, r * 0.2 * fire), [255, 240, 180]);
        glowAt(p, x, y + r * 0.5, r * 1.5, r * 1.6, [255, 170, 80], 0.3 * fire);
    }
}
/** A fire of sticks. */
export function campfire(p, x, y, m, s) {
    for (const q of [-1, 1])
        paint(p, limb([[x - 10 * q * s, y], [x + 10 * q * s, y - 4 * s]], [2.4 * s, 2.4 * s]), ramp('#6a4030'), { sh: 1 });
    const cols = tones('#c83c22', '#f67c2c', '#ffbe46', '#fff4b4');
    for (let i = -9 * s; i <= 9 * s; i++)
        for (let j = 0; j < 30 * s; j++) {
            const v = j / (30 * s);
            const n = noise(i / 3.4, (j + m.clock * 34) / 8, 4);
            const f = (1 - (i / (9 * s)) ** 2 * (0.6 + v) - v * 1.15) * (0.85 + 0.35 * m.energy + 0.3 * m.bass * m.pulse) + (n - 0.5) * 1.3 - 0.12;
            // (From one colour into the next, and thin at its edges: dithered, it would crackle.)
            if (f > 0) {
                const v = Math.min(cols.length - 1.001, f * 1.3 * cols.length - 0.5);
                const k = Math.max(0, Math.floor(v));
                p.set(x + i, y - 3 * s - j, mix(cols[k], cols[k + 1], Math.max(0, v - k)), Math.min(1, f * 9));
            }
        }
    for (let q = 0; q < 10; q++) {
        const a = mod(m.clock * 0.6 + q * 0.37, 1);
        drift(p, x - 8 + ((q * 13) % 17) + Math.sin(a * 7 + q) * 6, y - 16 - a * 56, [255, 206, 110], Math.min(1, a * 8) * (1 - a) * Math.min(1, 0.4 + m.energy));
    }
    glowAt(p, x, y - 8, 90 * s, 56 * s, [255, 150, 70], 0.42 + 0.2 * m.pulse);
}
// --- people, a long way off ----------------------------------------------------------------
export const COATS = tones('#c8483f', '#4f86b8', '#e0b04a', '#5f9a6a', '#7a4f8f', '#e8e2f0', '#2f3a5a', '#e2844a');
export const SKINS = tones('#f0c8a8', '#8d5636', '#d9a07a', '#5e3a26', '#b97a52');
export const HAIRS = tones('#2b2333', '#c8662c', '#e0bd6a', '#4a2f22', '#a3a3ab');
/** Someone far off: `s` px tall, in a coat or a wide skirt. */
export function walker(p, x, y, s, coat, skin, step, skirt) {
    const head = Math.round(s * 0.3);
    p.rect(x - 1, y - s, 3, head, skin);
    p.rect(x - 1, y - s - 1, 3, 2, mix(coat, INK, 0.6));
    p.rect(x - 2, y - s + head, 5, Math.round(s * 0.4), coat);
    if (skirt)
        for (let j = 0; j < s * 0.42; j++)
            p.rect(x - 2 - j * 0.4, y - s * 0.42 + j, 5 + j * 0.8, 1, skirt);
    else {
        p.rect(x - 2 + step, y - s * 0.32, 2, s * 0.32, coat);
        p.rect(x + 1 - step, y - s * 0.32, 2, s * 0.32, coat);
    }
}
/** Anyone: the `k`th person, walking or standing. */
export function folk(p, x, y, s, k, step, light) {
    const coat = light(COATS[mod(k * 5, 8)]);
    const legs = light(k % 3 ? hex('#3a3f5c') : hex('#5a4a4a'));
    const w = Math.max(3, Math.round(s * 0.26));
    const [hd, bd] = [Math.round(s * 0.28), Math.round(s * 0.4)];
    const x0 = Math.round(x - w / 2);
    p.rect(x0, y - s, w, hd, light(SKINS[mod(k * 3, 5)]));
    p.rect(x0, y - s, w, Math.ceil(hd * 0.45), light(HAIRS[mod(k * 7, 5)]));
    p.rect(x0 - 1, y - s + hd, w + 2, bd, coat);
    p.rect(x0 - 1, y - s + hd, 1, bd, mix(coat, INK, 0.3));
    const lh = s - hd - bd;
    p.rect(x0 + (step ? 0 : 1) - (step === 1 ? 1 : 0), y - lh, Math.max(1, w >> 1), lh, legs);
    p.rect(x0 + w - (w >> 1) - (step ? 0 : 1) + (step === 1 ? 1 : 0), y - lh, Math.max(1, w >> 1), lh, mix(legs, INK, 0.25));
}
/** Someone with their back to us, `s` px tall, shifting from foot to foot. */
export function onlooker(p, x, y, s, l, sway, rim) {
    shadow(p, x, y, 6, 0.26);
    const head = y - s + 4;
    for (const e of [-1, 1])
        p.rect(x + e * 2 - 1, y - 8, 2, 8, l.legs);
    for (const e of [-1, 1])
        p.rect(x + e * 2 - 1, y - 1, 3, 2, INK);
    const coat = ramp(l.coat);
    paint(p, blob([[x - 3 + sway, y - s + 9], [x + 3 + sway, y - s + 9], [x + 5, y - 13], [x + 5, y - 7], [x - 5, y - 7], [x - 5, y - 13]]), coat, { sh: 2, hi: 1 });
    if (l.fur)
        for (let i = 0; i < 16; i++)
            p.set(x - 4 + ((i * 5) % 9), y - s + 10 + ((i * 7) % 11), i % 2 ? coat[4] : coat[1]);
    else
        p.line(x + sway, y - s + 10, x, y - 8, coat[1]);
    if (l.pack)
        paint(p, blob([[x - 2 + sway, y - s + 11], [x + 2 + sway, y - s + 11], [x + 3, y - 13], [x - 3, y - 13]]), ramp(l.pack), { sh: 1, hi: 1 });
    if (l.tutu)
        for (let j = 0; j < 6; j++)
            for (let i = -4 - j * 0.7; i <= 4 + j * 0.7; i++)
                if (speck(Math.round(i), j, 3) > 0.12)
                    p.set(x + i, y - 14 + j, mix(l.tutu, [255, 255, 255], j > 3 ? 0.3 : 0));
    paint(p, ell(x + sway, head, 4), ramp(l.hair), { sh: 1, hi: 1 });
    p.rect(x - 3 + sway, head + 2, 7, 3, ramp(l.hair)[2]);
    if (l.hat) {
        p.rect(x - 6 + sway, head - 2, 13, 1, l.hat);
        p.rect(x - 3 + sway, head - 6, 7, 4, l.hat);
        p.rect(x - 3 + sway, head - 3, 7, 1, INK);
    }
    p.rect(x + 4 + sway, head - 1, 1, 3, rim, 0.7);
}
