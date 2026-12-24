/**
 * Band Class art — what the science fiction rooms are made of: deep space,
 * worlds seen from outside, decks hung over nothing, towers without end,
 * traffic in the air, and holograms.
 *
 * A deck needn't be big (four can stand on one), but whoever comes to visit
 * walks in from the edge of the picture, so it has a gangway to either side.
 */
import { hex, mix, rng } from '../pixel';
import { bayer, noise, rough, screen, speck, tone } from './canvas';
import { INK, glowAt, laid, mod, paint, poly, ramp } from './stage';
const { abs, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math;
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Black with gas drifting in it, and stars of every size. In a room with no sky, end its layer with `distance(c, 0.02)`. */
export function deep(c, o) {
    const { bg, L, R, T, B } = c;
    const to = min(o.to ?? 340, B);
    bg.rect(L, T, R - L, B - T, o.base);
    for (let y = T; y < to; y++)
        for (let x = L; x < R; x++) {
            const n = rough(x / 74 + 3, y / 46, o.seed, 5);
            const near = o.band ? max(0, 1 - abs(y - o.band.y(x)) / (o.band.wide * (0.7 + 0.6 * noise(x / 40, 2, o.seed)))) : 0;
            const v = clamp((n - 0.46) * 3.4) * o.a + near * (0.2 + 0.9 * (rough(x / 17, y / 14, o.seed + 5, 4) - 0.2)) * 0.8;
            const k = floor(v * 7 + bayer(x, y)) / 7;
            if (k > 0)
                bg.set(x, y, mix(o.base, mix(o.gas[0], o.gas[1], clamp(k * 1.2)), min(0.85, k * 0.8)));
            if (near > 0 && speck(x, y, o.seed + 9) < near * 0.05)
                bg.set(x, y, speck(x, y, 7) < 0.3 ? [255, 222, 190] : [226, 230, 255], 0.3 + 0.6 * speck(y, x, 3));
        }
    const q = rng(o.seed * 7 + c.seed);
    const n = ((R - L) * (to - T) * o.stars) / 1000;
    for (let k = 0; k < n; k++) {
        const [x, y] = [L + q() * (R - L), T + q() * (to - T)];
        const col = k % 7 === 0 ? [255, 216, 170] : k % 5 === 0 ? [176, 206, 255] : [240, 240, 255];
        bg.set(x, y, col, 0.25 + 0.75 * q() ** 2);
        if (k % 23 === 0) {
            bg.set(x, y, [255, 255, 255]);
            for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
                bg.set(x + i, y + j, col, 0.55);
            if (k % 69 === 0)
                for (const [i, j] of [[-2, 0], [2, 0], [0, -2], [0, 2]])
                    bg.set(x + i, y + j, col, 0.25);
        }
    }
}
/** Stars that answer the highs, here and there, over what's painted. */
export function twinkle(p, m, o) {
    for (let k = 0; k < o.n; k++) {
        const x = o.span[0] + speck(k, 1, o.seed) * (o.span[1] - o.span[0]);
        if (x < o.from || x > o.to)
            continue;
        const y = o.y0 + speck(k, 2, o.seed) * (o.y1 - o.y0);
        if (o.at && !o.at(x, y))
            continue;
        const v = m.on ? (mod(k + m.near, 4) === 0 ? m.dip : 0) * 0.8 + 0.4 * m.highs * speck(k, floor(m.clock * 2), 5) : max(0, sin(m.clock * 0.9 + k * 2)) ** 4;
        if (v < 0.08)
            continue;
        p.set(x, y, [255, 255, 255], v);
        for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
            p.set(x + i, y + j, [190, 214, 255], 0.5 * v);
    }
}
/** A world from outside, or as much of it as is in the picture. */
export function globe(p, c, o) {
    const h = hypot(...o.sun);
    const [sx, sy, sz] = o.sun.map((v) => v / h);
    const halo = o.halo ?? 0;
    const reach = o.r + halo;
    for (let y = max(c.T, floor(o.y - reach)); y <= min(c.B, o.y + reach); y++)
        for (let x = max(c.L, floor(o.x - reach)); x <= min(c.R, o.x + reach); x++) {
            if (o.at && !o.at(x, y))
                continue;
            const [i, j] = [(x - o.x) / o.r, (y - o.y) / o.r];
            const d = sqrt(i * i + j * j);
            if (d > 1) {
                if (!o.air || !halo)
                    continue;
                const v = 1 - ((d - 1) * o.r) / halo;
                const lit = clamp(((i * sx + j * sy) / d) * 0.8 + 0.42 + sz * 0.2);
                if (v > 0)
                    screen(p, x, y, o.air, v * v * lit * 0.75);
                continue;
            }
            const z = sqrt(max(0, 1 - i * i - j * j));
            const lit = clamp((i * sx + j * sy + z * sz) * 1.5 + 0.12);
            const [u, v] = [Math.atan2(i, z) / (PI / 2), Math.asin(j) / (PI / 2)];
            const k = floor(lit * 9 + bayer(x, y) * 0.9) / 9;
            let col = mix(o.dark, o.face(u, v, x, y), min(1, k));
            if (k < 0.2)
                col = o.after?.(u, v, x, y) ?? col;
            if (o.air)
                col = mix(col, o.air, clamp((d - 0.86) / 0.14) ** 2 * 0.75 * clamp(lit * 1.6));
            p.set(x, y, col);
        }
}
/** Whether (x, y) is on a deck. */
export const onDeck = (o) => {
    const mid = o.middle ?? 240;
    const [w0, w1] = o.way ?? [262, 285];
    return (x, y) => {
        if (y >= w0 && y < w1)
            return true;
        if (y < o.y0 || y >= o.y1)
            return false;
        // Eight-sided: drawn in at the back, and its front corners cut.
        const v = (y - o.y0) / (o.y1 - o.y0);
        const half = o.half * (v < 0.42 ? 0.68 + 0.32 * (v / 0.42) : v > 0.8 ? 1 - (v - 0.8) * 0.9 : 1);
        return abs(x - mid) < half;
    };
};
/** A deck hung in the air, with a gangway off to either side: plating, beams under the glass, a lit edge, and what holds it up. */
export function deck(c, o) {
    const { fg, L, R, B } = c;
    const on = onDeck(o);
    const mid = o.middle ?? 240;
    const thick = o.thick ?? 9;
    const edge = ramp(o.trim);
    // What's under it first: ribs drawing in to a keel.
    const keel = ramp(mix(o.cols[1], INK, 0.35));
    for (let j = 0; j < 74; j++) {
        const y = o.y1 + thick - 2 + j;
        const half = o.half * 0.74 * (1 - j / 74) ** 0.7 + 7;
        for (let x = round(mid - half); x <= mid + half; x++) {
            const u = (x - mid) / half;
            const rib = mod(x - mid, 26) < 3 || j % 19 < 2;
            fg.set(x, y, abs(u) > 0.97 ? keel[3] : rib ? keel[2] : tone([keel[0], keel[1]], 0.5 + u * 0.4 + (speck(floor(x / 13), floor(j / 9), o.seed) - 0.5) * 0.7, x, y));
        }
    }
    for (let y = o.y1 + thick + 70; y < B; y++)
        fg.rect(mid - 7, y, 15, 1, keel[mod(y, 24) < 2 ? 3 : 1]);
    for (let x = L; x < R; x++) {
        let last = -1;
        for (let y = o.y0; y < o.y1; y++) {
            if (!on(x, y))
                continue;
            last = y;
            const z = 100 / (y - o.hz);
            const [u, v] = [(x - mid) * z, 60 * z];
            const own = o.plate?.(u, v, x, y);
            if (own) {
                fg.set(x, y, own);
                continue;
            }
            const [pu, pv] = [mod(u, 34), mod(v, 13)];
            const seam = pu < z * 1.1 || pv < z * 0.32;
            const beam = pu < z * 5 || pv < z * 1.8;
            const id = speck(floor(u / 34), floor(v / 13), o.seed);
            const col = seam ? o.cols[0] : tone(o.cols, 0.5 + (id - 0.5) * 0.3 + (rough(x / 9, y / 2, o.seed + 2, 2) - 0.5) * 0.35 + (pv < z * 0.9 ? 0.16 : 0), x, y);
            if (o.glass !== undefined && !beam)
                fg.set(x, y, mix(col, o.trim, 0.12), o.glass + (mod(u + v * 2, 34) < 5 ? 0.1 : 0));
            else
                fg.set(x, y, col);
        }
        if (last < 0)
            continue;
        // Its edge: a bright lip, a band, and the dark under it.
        const y = last + 1;
        fg.rect(x, y - 1, 1, 2, edge[4]);
        for (let j = 1; j < thick; j++)
            fg.set(x, y + j, j === 1 ? edge[3] : j < thick * 0.6 ? (mod(x - mid, 26) < 2 ? edge[1] : edge[2]) : j === thick - 1 ? keel[0] : edge[1]);
    }
    // (And the back of it, where it stops.)
    for (let x = L; x < R; x++)
        for (let y = o.y0; y < o.y1; y++)
            if (on(x, y)) {
                fg.set(x, y, edge[3]);
                break;
            }
    laid(c, o.hz, (x) => {
        for (let y = o.y0; y < o.y1; y++)
            if (on(x, y))
                return y;
        return o.y1;
    });
    return on;
}
/** The light along a deck's front edge: it runs out from the middle with the beat. */
export function edgeLight(c, o, col, k = 1) {
    const on = onDeck(o);
    const mid = o.middle ?? 240;
    const foot = new Int16Array(c.R - c.L);
    for (let x = c.L; x < c.R; x++)
        for (let y = o.y1 - 1; y >= o.y0; y--)
            if (on(x, y)) {
                foot[x - c.L] = y + 4;
                break;
            }
    return (p, m) => {
        for (let x = max(c.L, c.from); x < min(c.R, c.to); x++) {
            if (mod(x - mid, 13) > 8)
                continue;
            const wave = m.on ? max(0, 1 - mod(m.t - abs(x - mid) / 70, 2) / 1.3) ** 2 * (0.35 + 0.65 * m.energy) : 0.25 + 0.15 * sin(m.clock - abs(x - mid) * 0.03);
            p.rect(x, foot[x - c.L], 1, 2, mix(col, [255, 255, 255], 0.5 * wave), k * (0.4 + 0.6 * wave));
            if (mod(x - mid, 13) === 4)
                glowAt(p, x, foot[x - c.L] + 1, 13, 9, col, k * (0.2 + 0.5 * wave));
        }
    };
}
/** A railing along the back of a deck, from `x0` to `x1`, its foot at `y`: posts, a bar, and glass between them. */
export function railing(p, x0, x1, y, h, metal, glass, every = 32) {
    const r = ramp(metal);
    for (let x = round(x0); x < x1; x++)
        for (let j = 3; j < h - 2; j++)
            p.set(x, y - j, mix(glass, [255, 255, 255], mod(x + j, every) < 4 ? 0.5 : 0), mod(x + j, every) < 4 ? 0.3 : 0.16);
    for (let x = round(x0); x <= x1; x += every) {
        p.rect(x, y - h, 2, h, r[1]);
        p.rect(x, y - h, 1, h, r[3]);
        p.rect(x - 1, y - 2, 4, 2, r[1]);
    }
    p.rect(x0, y - h - 1, x1 - x0 + 2, 1, r[4]);
    p.rect(x0, y - h, x1 - x0 + 2, 2, r[2]);
    p.rect(x0, y - 4, x1 - x0 + 2, 1, r[1]);
}
/** A lamp on a deck: a slim post with a bar of light up it. Returns where its light is. */
export function mast(c, x, y, h, metal, col, on) {
    const r = ramp(metal);
    paint(c.fg, poly([[x - 5, y], [x - 3, y - 6], [x + 3, y - 6], [x + 5, y]]), r, { sh: 2, hi: 1 });
    c.fg.rect(x - 1, y - h, 3, h - 5, r[2]);
    c.fg.rect(x + 1, y - h, 1, h - 5, r[1]);
    paint(c.fg, poly([[x - 6, y - h], [x + 7, y - h], [x + 4, y - h - 4], [x - 3, y - h - 4]]), r, { sh: 1, hi: 1 });
    if (on) {
        c.lights.push({ x, y: y - 6, rx: 84, ry: 42, col, a: 0.75 });
        c.emit.push((p) => {
            p.rect(x - 5, y - h + 1, 11, 2, mix(col, [255, 255, 255], 0.6));
            p.rect(x, y - h + 4, 1, h - 14, mix(col, [255, 255, 255], 0.3));
        });
        c.live.push((p, m) => glowAt(p, x, y - h + 3, 26, 22, col, 0.4 + 0.3 * m.pulse));
    }
    return [x, y - h];
}
// --- things that fly ------------------------------------------------------------------------------
/** A flying car, side on: `s` is half its length, `d` which way it's going. Far off, only its lights. */
export function flyer(p, x, y, s, d, col, light, dark) {
    const e = d < 0 ? -1 : 1;
    if (s < 2.2) {
        p.rect(x - s, y, max(1, s * 2), 1, dark ? mix(light(col), [255, 236, 200], 0.35) : light(col));
        p.set(x + e * s, y, dark ? [255, 250, 226] : [250, 250, 255]);
        p.set(x - e * s, y, [255, 80, 70], dark ? 1 : 0.7);
        return;
    }
    const r = ramp(light(col));
    paint(p, poly([[x - e * s, y - s * 0.1], [x - e * s * 0.6, y - s * 0.34], [x + e * s * 0.5, y - s * 0.3], [x + e * s, y + s * 0.04], [x + e * s * 0.8, y + s * 0.26], [x - e * s * 0.9, y + s * 0.26]]), r, { sh: s > 6 ? 2 : 1, hi: 1, line: s > 5 });
    paint(p, poly([[x - e * s * 0.42, y - s * 0.3], [x - e * s * 0.2, y - s * 0.6], [x + e * s * 0.2, y - s * 0.58], [x + e * s * 0.5, y - s * 0.26]]), ramp(dark ? hex('#ffd28a') : hex('#7fb0d0')), { sh: 1, hi: 1, line: false });
    p.rect(x - s * 0.6, y + s * 0.3, s * 1.2, 1, [130, 226, 255], 0.8);
    p.rect(x + e * s - (e > 0 ? 1 : 0), y, 2, 1, [255, 250, 224]);
    p.rect(x - e * s, y - 1, 1, 2, [255, 70, 60]);
    if (!dark)
        return;
    glowAt(p, x + e * (s + 3), y, 5 + s, 3 + s * 0.4, [255, 240, 200], 0.55);
    glowAt(p, x - e * s, y, 4 + s * 0.5, 4, [255, 60, 50], 0.5);
    glowAt(p, x, y + s * 0.5, s, 3 + s * 0.2, [110, 210, 255], 0.35);
}
const CARS = ['#e2574a', '#4f86c8', '#f0c04a', '#e8e6ee', '#5fb09a', '#9a6ac8', '#e88a4a', '#3a4a6a'].map(hex);
/** Traffic along a lane in the sky. It goes by the clock, never the music. */
export function traffic(p, c, m, lanes, light, dark) {
    for (const l of lanes) {
        const [a, b, e] = l.way;
        for (let k = 0; k < l.n; k++) {
            const u0 = mod((k + speck(k, 1, l.seed) * 0.7) / l.n + m.clock * l.speed, 1);
            const u = u0 ** (l.bunch ?? 1);
            const at = (i) => (1 - u) ** 2 * a[i] + 2 * u * (1 - u) * b[i] + u * u * e[i];
            const [x, y] = [at(0), at(1)];
            const s = l.size[0] + (l.size[1] - l.size[0]) * u;
            if (x < c.from - s - 6 || x > c.to + s + 6)
                continue;
            const dx = 2 * (1 - u) * (b[0] - a[0]) + 2 * u * (e[0] - b[0]);
            flyer(p, round(x), round(y + (speck(k, 2, l.seed) - 0.5) * s * 1.6), s, dx * (l.speed < 0 ? -1 : 1), CARS[floor(speck(k, 3, l.seed) * CARS.length)], light, dark);
        }
    }
}
// --- made of light ----------------------------------------------------------------------------------
/** A shape as a hologram: lines of light, brighter at its edge, with a band that climbs it. */
export function hologram(p, s, col, a, clock) {
    const sweep = mod(clock * 26, s.h * 1.8);
    for (let j = 0; j < s.h; j++) {
        const y = s.y + j;
        const row = (mod(y, 3) === 0 ? 0.3 : 1) * (1 + 0.7 * max(0, 1 - abs(s.h - j - sweep) / 9));
        for (let i = 0; i < s.w; i++) {
            if (!s.bits[j * s.w + i])
                continue;
            const x = s.x + i;
            const rim = !s.has(x - 1, y) || !s.has(x + 1, y) || !s.has(x, y - 1) || !s.has(x, y + 1);
            screen(p, x, y, rim ? mix(col, [255, 255, 255], 0.55) : col, min(1, a * row * (rim ? 1 : 0.5)));
        }
    }
}
/** A tower that goes on up, and down into the haze: floors of windows, bands, ledges, buttresses. */
export function spire(p, o) {
    const h = o.base - o.top;
    const w1 = o.w1 ?? o.w * 0.8;
    const kind = floor(speck(o.seed, 1, 4) * 4);
    const step = 26 + floor(speck(o.seed, 2, 4) * 26);
    const inset = speck(o.seed, 3, 4) > 0.4;
    for (let y = o.top; y < o.base; y++) {
        const j = y - o.top;
        const v = j / h;
        const tier = floor(j / step);
        let half = w1 + (o.w - w1) * v ** 1.3;
        if (inset)
            half -= (tier % 2) * max(1, o.w * 0.09);
        if (o.crown === 'dome' && j < half)
            half *= sqrt(1 - (1 - j / half) ** 2);
        const fade = clamp(o.mist * (0.12 + v ** 1.4 * 1.2));
        for (let i = -round(half); i <= half; i++) {
            if (o.crown === 'slant' && j < (o.side > 0 ? half - i : half + i) * 0.7)
                continue;
            if (o.crown === 'fork' && j < h * 0.12 && abs(i) < half * 0.3)
                continue;
            const e = i / max(1, half);
            let k = 0.42 + e * o.side * 0.3 + (speck(floor(i / 4), tier, o.seed) - 0.5) * 0.12;
            if (mod(j, step) < 2)
                k += 0.26;
            if (mod(j, step) === 2)
                k -= 0.3;
            if (abs(e) > 0.9)
                k += e * o.side > 0 ? 0.2 : -0.14;
            let col = tone(o.walls, k, o.x + i, y);
            const [wx, wy] = kind === 0 ? [3, 4] : kind === 1 ? [99, 3] : kind === 2 ? [2, 5] : [5, 6];
            const win = abs(e) < 0.9 && mod(j, step) > 3 && (kind === 1 ? mod(j, wy) === 0 : mod(i + 60, wx) !== 0 && mod(j, wy) > (kind === 2 ? 1 : 0) && mod(j, wy) < 3);
            if (win) {
                const id = speck(floor((i + 90) / (kind === 1 ? 7 : wx)), floor(j / wy), o.seed + 1);
                col = id < o.lit ? mix(o.on, id < o.lit * 0.2 ? [150, 226, 255] : [255, 170, 100], id < o.lit * 0.2 ? 0.7 : speck(tier, floor(i / 3), 3) * 0.4) : mix(col, [14, 18, 44], 0.32);
            }
            if (o.trim && abs(i) === round(half) - 1 && mod(j, 5))
                col = mix(col, o.trim, 0.75);
            if (o.green && mod(j, step) < 4 && speck(o.x + i, y, o.seed + 2) < 0.75)
                col = tone(o.green, 0.7 - mod(j, step) * 0.16 + (speck(i, j, 8) - 0.5) * 0.5, o.x + i, y);
            p.set(o.x + i, y, mix(col, o.haze, floor(fade * 10 + bayer(round(o.x + i), y)) / 10));
        }
    }
    if (o.crown === 'needle' || o.crown === 'ring')
        for (let j = 0; j < h * 0.2; j++)
            for (let i = -round((1 - j / (h * 0.2)) ** 2 * w1 * 0.5); i <= round((1 - j / (h * 0.2)) ** 2 * w1 * 0.5); i++)
                p.set(o.x + i, o.top - j, mix(o.walls[i * o.side > 0 ? o.walls.length - 1 : 1], o.haze, o.mist * 0.12));
    if (o.crown === 'ring')
        for (let k = 0; k < 90; k++) {
            const a = (k / 90) * PI * 2;
            p.set(o.x + cos(a) * w1 * 1.7, o.top - h * 0.05 + sin(a) * w1 * 0.4, mix(o.walls[sin(a) > 0 ? o.walls.length - 1 : 1], o.haze, o.mist * 0.15));
        }
}
