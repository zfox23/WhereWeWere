/**
 * Band Class art — three cities of the future, from the bottom up: an alley in
 * the rain, a ledge halfway up towers with no end to them, and a platform over
 * a city that goes all the way round its world.
 *
 * Their towers share the song out among them, lows to the left, highs to the
 * right; what's made of light (whales, koi, dancers) has a part of its own.
 * Traffic goes by the clock.
 */
import { hex, mix, rng } from '../pixel';
import { bayer, noise, rough, screen, speck, tone, vivid } from './canvas';
import { deck, edgeLight, mast, railing, spire, traffic, twinkle } from './future';
import { bar } from './lights';
import { clouds, dye, falls, folk, leafy, tinter, tones, tuft } from './land';
import { bigText, cat, daylight, isDark, sky, steam } from './scenery';
import { INK, blob, box, distance, ell, extra, floor3d, glowAt, growing, limb, mod, moved, paint, passing, plant, poly, ramp, shadow, wire, within } from './stage';
const { abs, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math;
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const WHITE = [255, 255, 255];
function ghostOf(s) {
    const [x, y, rim] = [[], [], []];
    for (let j = 0; j < s.h; j++)
        for (let i = 0; i < s.w; i++) {
            if (!s.bits[j * s.w + i])
                continue;
            const [a, b] = [s.x + i, s.y + j];
            x.push(a);
            y.push(b);
            rim.push(s.has(a - 1, b) && s.has(a + 1, b) && s.has(a, b - 1) && s.has(a, b + 1) ? 0 : 1);
        }
    return { x: Int16Array.from(x), y: Int16Array.from(y), rim: Uint8Array.from(rim), top: s.y, tall: s.h };
}
/** Draw one at (x, y): scan lines, a bright edge, and a band of light going up it. By day it's a stain on the air as much as a light. */
function ghost(p, g, x, y, col, a, clock, day, flip = false) {
    const sweep = g.top + g.tall - mod(clock * 22, g.tall * 1.7);
    const pale = mix(col, WHITE, 0.6);
    const [x0, y0] = [round(x), round(y)];
    for (let i = 0; i < g.x.length; i++) {
        const yy = y0 + g.y[i];
        const near = max(0, 1 - abs(g.y[i] - sweep) / 7);
        const v = min(1, a * (yy % 3 === 0 ? 0.45 : 1) * (g.rim[i] ? 1 : 0.42 + 0.4 * near));
        const xx = x0 + (flip ? -g.x[i] : g.x[i]);
        if (day)
            p.set(xx, yy, g.rim[i] ? pale : col, v * 0.8);
        else
            screen(p, xx, yy, g.rim[i] ? pale : col, v);
    }
}
/** Light climbing a tower: it's one bar of the song. */
function climb(p, m, o) {
    const v = bar(m, o.k, o.n);
    const tall = (o.base - o.top) * (0.08 + 0.92 * v);
    const half = max(1, round(o.w));
    for (let j = 0; j < tall; j += 3) {
        const u = j / max(1, o.base - o.top);
        const col = mix(o.cols[0], o.cols[1], u);
        const e = min(1, (tall - j) / 9);
        if (half < 5)
            p.rect(o.x - half + 1, o.base - j, half * 2 - 1, 1, col, o.a * e);
        else
            for (const q of [-1, 1])
                p.rect(o.x + q * half * 0.62 - 1, o.base - j, 3, 2, col, o.a * e);
        if (half >= 9)
            p.rect(o.x - 1, o.base - j, 3, 2, mix(col, WHITE, 0.35), o.a * e);
    }
    glowAt(p, o.x, o.base - tall, half * 1.5 + 5, 13, o.cols[1], o.a * (0.2 + 0.4 * v));
}
/** Letters of no alphabet there is yet: strokes in a box of five, the same both ways about. */
function glyph(p, x, y, k, col, z = 1, a = 1) {
    for (let j = 0; j < 5; j++)
        for (let i = 0; i < 5; i++) {
            const u = min(i, 4 - i);
            const on = j % 2 === 0 ? speck(j, k, 91) > 0.32 && (u > 0 || speck(j, k, 92) > 0.4) : u === (speck(j, k, 93) > 0.5 ? 2 : 0) || (u === 1 && speck(j, k, 94) > 0.8);
            if (on)
                p.rect(x + i * z, y + j * z, z, z, col, a);
        }
}
/** Somebody under an umbrella, `s` px tall. */
function brolly(p, x, y, s, k, col, step, light) {
    folk(p, x, y, s, k, step, light);
    const w = s * 0.5;
    const top = y - s * 1.18;
    p.rect(x + 1, top, 1, s * 0.62, light(INK));
    const r = ramp(light(col));
    for (let i = -round(w); i <= w; i++) {
        const h = sqrt(1 - (i / (w + 0.4)) ** 2) * w * 0.62;
        for (let j = 0; j <= h; j++)
            p.set(x + i, top + w * 0.35 - j, j > h - 1 ? r[4] : i > w * 0.3 ? r[1] : r[2]);
    }
}
// --- the city planet ----------------------------------------------------------------------------
/** A bird made of light, as wide as a street: `f` how high its wings are, -1 to 1. */
const birdAt = (f) => {
    const wing = (e) => blob([[e * 3, -3], [e * 16, -10 - f * 9], [e * 34, -9 - f * 20], [e * 47, 2 - f * 23], [e * 33, 1 - f * 13], [e * 30, 6 - f * 11], [e * 21, 3 - f * 6], [e * 17, 8 - f * 5], [e * 4, 6]]);
    return ghostOf(wing(-1).or(wing(1)).or(blob([[0, -17], [4, -10], [5, 2], [3, 14], [9, 30], [0, 25], [-9, 30], [-3, 14], [-5, 2], [-4, -10]])));
};
const BIRD = Array.from({ length: 9 }, (_, i) => birdAt(i / 4 - 1));
export function metropolis(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const hours = {
        dawn: { sky: ['#5468ac', '#9088c4', '#dca0bc', '#ffc4a8', '#ffe6c6'], amb: [244, 212, 208], fig: [250, 230, 226] },
        day: { sky: ['#2f7cc8', '#62abe2', '#a2d4ee', '#dcf0ee', '#fbf6e2'] },
        dusk: { sky: ['#2c2c6c', '#6c4292', '#cc5c90', '#ff8c6c', '#ffd08a'], amb: [222, 162, 172], fig: [240, 204, 206] },
        night: { sky: ['#060a24', '#0e1848', '#1e2e70', '#444c94', '#80649a'], amb: [104, 114, 176], fig: [190, 192, 230] },
    };
    const h = daylight(c, hours[time]);
    const dark = isDark(time);
    const night = time === 'night';
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[150, 282], [334, 284], [94, 284], [398, 284]];
    c.wall = [];
    c.gear = [304, 283];
    const HZ = 176;
    sky(c, L, T, R - L, HZ + 26 - T, { r: 12, hour: h, clouds: 0, stars: 1.1, arc: { x0: 60, x1: 420, hz: HZ - 6, top: 132 } });
    // Two moons, always up, pale by day.
    for (const [x, y, r, seed] of [[392, 52, 25, 3], [66, 34, 9, 5]])
        for (let j = -r; j <= r; j++)
            for (let i = -r; i <= r; i++) {
                if (i * i + j * j > (r + 0.3) ** 2)
                    continue;
                // (The sun's off to one side of them, so they're a little short of full.)
                const lit = clamp(((i * -0.75 - j * 0.35) / r + sqrt(max(0, 1 - (i * i + j * j) / r / r)) * 0.8) * 1.5 + 0.25);
                const k = floor(lit * 6 + bayer(x + i, y + j)) / 6;
                const v = 0.4 + 0.6 * min(1, k) - (rough((x + i) / 8, (y + j) / 7, seed) > 0.54 ? 0.13 : 0);
                if (k > 0)
                    bg.set(x + i, y + j, mix(hex(h.sky[1]), [255, 244, 226], v), { dawn: 0.6, day: 0.42, dusk: 0.7, night: 0.95 }[time] * min(1, k * 1.5));
            }
    clouds(c, { cols: { dawn: ['#9a88b4', '#e8b0b8', '#ffe6cc'], day: ['#a8c4d8', '#e4eef2', '#ffffff'], dusk: ['#7a4488', '#e06c84', '#ffc088'], night: ['#141a44', '#242e64', '#4a4c86'] }[time], cover: night ? 0.1 : 0.32, to: 160, low: time === 'dawn' || time === 'dusk', size: 88, seed: 1304 });
    const haze = ({ dawn: hex('#f8c4b4'), day: hex('#cfe4ea'), dusk: hex('#f08a78'), night: hex('#40488e') })[time];
    const deepest = ({ dawn: hex('#a87ca8'), day: hex('#7ea6c0'), dusk: hex('#823c74'), night: hex('#1c2058') })[time];
    const CREAM = tones('#7c6e78', '#ac9c98', '#d6c8b6', '#f2e6d0', '#fffaf0');
    const ROSE = tones('#7a5c66', '#a88484', '#d2aca0', '#eccfbe', '#fbeee0');
    const GLASS = tones('#24485a', '#3a6c7c', '#62989e', '#9accc8', '#d8f4ec');
    const GREEN = tones('#1e4a34', '#33704a', '#5c9c58', '#a0c878');
    const wall = [CREAM, ROSE, CREAM, GLASS].map((v) => dye(v, h.amb));
    const green = dye(GREEN, h.amb);
    const on = dark ? [255, 218, 142] : time === 'dawn' ? [255, 228, 180] : [214, 238, 244];
    const lit = { dawn: 0.2, day: 0.12, dusk: 0.42, night: 0.5 }[time];
    const CROWNS = ['needle', 'dome', 'flat', 'needle', 'ring', 'slant', 'dome', 'fork'];
    const put = (o) => spire(bg, { on, lit, haze, side: h.side, walls: wall[mod(o.kind ?? o.seed, 4)], ...o });
    const X = 262;
    // --- out to the horizon: there's nothing here but city ---
    for (let y = HZ - 8; y < B; y++) {
        const v = clamp((y - HZ) / 150);
        bg.rect(L, y, R - L, 1, mix(haze, deepest, v * v * (3 - 2 * v)));
    }
    for (let r = 0; r < 5; r++)
        for (let k = 0, x = L - 6; x < R + 6; k++) {
            const w = 2 + speck(k, 1, 1310 + r) * (2 + r);
            const big = speck(k, 5, 1310 + r) > 0.9 ? 2.2 : 1;
            put({ x: round(x), w: w * (big > 1 ? 1.5 : 1), w1: w * 0.5, top: round(HZ + r * 3 - (5 + r * 3 + speck(k, 2, 1310 + r) ** 2 * 17) * big), base: HZ + 12 + r * 5, mist: 0.94 - r * 0.07, seed: 1320 + r * 97 + k, crown: CROWNS[k % 8] });
            x += w * 1.6 + 1;
        }
    // The great ones that can be seen from anywhere.
    for (const [k, x, w, top] of [[0, -62, 9, 92], [1, 128, 13, 78], [2, 516, 11, 86], [3, 322, 7, 112], [5, 214, 6, 122]])
        put({ x, w, w1: w * 0.24, top, base: 212, mist: 0.74, seed: 1400 + k, crown: 'needle', kind: k % 2 });
    // One's a ring, stood on its edge, with a town all round it.
    for (let k = 0; k < 420; k++)
        for (let g = 0; g < 5; g++) {
            const a = (k / 420) * PI * 2;
            const [x, y] = [432 + cos(a) * (31 - g), 142 + sin(a) * (31 - g)];
            if (y < 190)
                bg.set(x, y, mix(tone(wall[0], 0.5 - sin(a) * 0.2 + cos(a) * h.side * 0.2 + (g < 1 ? 0.2 : g > 3 ? -0.2 : 0), round(x), round(y)), haze, 0.6));
        }
    within(c, (p, m) => {
        // The highs: lamps on the farthest tips, and round the ring.
        twinkle(p, m, { from: c.from, to: c.to, y0: HZ - 20, y1: HZ + 14, n: 46, seed: 1330, span: [L, R] });
        for (let k = 0; k < 24; k++) {
            const a = (k / 24) * PI * 2 + m.clock * 0.05;
            const y = 142 + sin(a) * 29;
            if (y < 172)
                p.set(432 + cos(a) * 29, y, dark ? [255, 232, 170] : WHITE, (dark ? 0.35 : 0.2) + 0.65 * bar(m, k % 12 + 12, 24));
        }
        for (const [x, top] of [[-62, 92], [128, 78], [516, 86], [322, 112], [214, 122]])
            glowAt(p, x, top - 20, 9, 9, [255, 236, 200], (dark ? 0.25 : 0.1) + 0.6 * m.highs * (mod(m.near + x, 2) ? 1 : 0.4));
    });
    distance(c, 0.03);
    // --- great ships, coming down out of the sky ---
    c.touch.push({ id: 'liner', kind: 'poke', x: 170, y: 40, w: 150, h: 56, far: true });
    within(c, (p, m) => {
        const s = passing(m, 'liner', 74, 52, 30);
        if (s >= 52)
            return;
        const u = s / 52;
        const [x, y] = [round(L - 80 + u * (R - L + 160)), round(58 + 46 * u * u)];
        const hull = ramp(mix(t(hex('#e4dccc')), haze, 0.32));
        paint(p, blob([[x - 58, y - 4], [x - 40, y - 12], [x + 6, y - 14], [x + 44, y - 7], [x + 62, y + 1], [x + 40, y + 8], [x - 20, y + 11], [x - 52, y + 6]]), hull, { sh: 5, hi: 2, line: false });
        paint(p, poly([[x - 50, y - 10], [x - 62, y - 25], [x - 48, y - 25], [x - 24, y - 12]]), ramp(mix(t(pal.accent), haze, 0.25)), { sh: 2, hi: 1, line: false });
        for (let k = 0; k < 30; k++)
            p.set(x - 44 + k * 3, y - 2 + (k % 2) * 3, dark ? [255, 226, 150] : [120, 150, 170]);
        p.rect(x - 40, y + 5, 72, 1, vivid(pal.accent, 0.66), 0.8);
        for (const e of [-34, -6, 24])
            glowAt(p, x + e, y + 12, 16, 9, [140, 220, 255], 0.55);
    });
    // --- the canyon: tower behind tower, down either side of it ---
    const lights = [[], [], []];
    const wallOf = (r, d, w, apart, tops, base, mist, seed) => {
        for (const e of [-1, 1])
            for (let k = 0, x = X + e * (d + w); e < 0 ? x > L - w * 2 : x < R + w * 2; x += e * apart * (0.8 + speck(k, 4, seed) * 0.5), k++) {
                const id = seed + k * 2 + (e > 0 ? 1 : 0);
                const hw = w * (0.75 + speck(id, 1, 9) * 0.5);
                const top = round(tops[0] + (tops[1] - tops[0]) * speck(id, 2, 9));
                put({ x: round(x), w: hw, w1: hw * (0.55 + speck(id, 3, 9) * 0.4), top, base, mist, seed: id, crown: CROWNS[mod(id, 8)], green: r > 0 && speck(id, 4, 9) > 0.35 ? green : undefined, trim: dark && speck(id, 5, 9) > 0.72 ? vivid(pal.primary, 0.68) : undefined });
                if (speck(id, 6, 9) > 0.4)
                    lights[r].push({ x: round(x), w: hw * 0.8, top: top + 6, base: min(base - 30, 236) });
            }
    };
    const COLS = [[hex('#ffb454'), hex('#fff0c0')], [vivid(pal.accent, 0.6), hex('#ffe6f0')], [vivid(pal.primary, 0.6), hex('#e6f6ff')]];
    /** Its towers are the song, one to a bar: lows on the left, highs on the right. */
    const plays = (r) => (p, m) => {
        const all = lights[r];
        for (const [i, o] of all.entries()) {
            if (o.x < c.from - 30 || o.x > c.to + 30)
                continue;
            climb(p, m, { ...o, k: clamp((o.x - L) / (R - L)) * 15, n: 16, cols: COLS[(i + r) % 3], a: dark ? 0.85 : time === 'dawn' ? 0.5 : 0.36 });
        }
    };
    wallOf(0, 26, 7, 19, [116, 150], 262, 0.62, 1500);
    lights[0].sort((a, b) => a.x - b.x);
    within(c, plays(0));
    const thin = [
        { way: [[X, 186], [150, 176], [L - 10, 168]], n: 26, speed: 0.012, size: [0.5, 1.2], seed: 1 },
        { way: [[R + 10, 160], [380, 172], [X, 186]], n: 26, speed: 0.012, size: [1.2, 0.5], seed: 2 },
        { way: [[L - 10, 196], [240, 188], [R + 10, 198]], n: 30, speed: 0.01, size: [1, 1], seed: 3 },
    ];
    within(c, (p, m) => traffic(p, c, m, thin, t, dark));
    distance(c, 0.05);
    wallOf(1, 60, 13, 38, [84, 136], 350, 0.6, 1600);
    // Gardens hung off the towers; and rivers let go from them, falling out of sight.
    const FALLS = [[-46, 150, 262, 5], [156, 158, 266, 6], [372, 148, 262, 7], [560, 160, 262, 5]];
    for (const [x, y] of FALLS) {
        for (let i = -15; i <= 15; i++)
            for (let j = 0; j < 5 - abs(i) / 4; j++)
                bg.set(x + i, y + j, mix(wall[0][j ? 1 : 3], haze, 0.3));
        for (let i = -14; i <= 14; i += 3) {
            const r = 2 + speck(i, x, 3) * 2.5;
            for (let b = -r; b <= r; b++)
                for (let a = -r; a <= r; a++)
                    if (a * a + b * b <= r * r)
                        bg.set(x + i + a, y - 2 + b, mix(tone(green, 0.5 - b / r / 3 + (speck(a, b, x + i) - 0.5) * 0.5, x + i, y), haze, 0.25));
        }
    }
    within(c, (p, m) => {
        for (const [x, y0, y1, w] of FALLS) {
            if (x < c.from - 20 || x > c.to + 20)
                continue;
            falls(p, x, y0, y1, w, m.clock * 0.7, (v) => mix(t(v), haze, 0.25), 0.8);
            // Lit from behind after dark, by the middle of the song.
            if (dark)
                glowAt(p, x, y0 + 30, 14, 44, vivid(pal.secondary, 0.66), 0.16 + 0.5 * m.mids);
            glowAt(p, x, y1, 22, 13, mix(haze, WHITE, 0.5), 0.5);
        }
    });
    within(c, plays(1));
    // Bridges from one to another, with trains in them.
    const BRIDGES = [[-10, 172, 158, 190], [300, 396, 146, 178], [396, 520, 176, 182]];
    for (const [x0, x1, y] of BRIDGES)
        for (let x = x0; x < x1; x++) {
            const yy = y - round(4 * sin(((x - x0) / (x1 - x0)) * PI));
            for (let j = 0; j < 4; j++)
                bg.set(x, yy + j, mix(wall[0][j === 0 ? 4 : j === 3 ? 0 : mod(x, 5) ? 2 : 1], haze, 0.32));
        }
    within(c, (p, m) => {
        for (const [k, [x0, x1, y]] of BRIDGES.entries())
            for (let i = 0; i < 15; i++) {
                const u = mod(m.clock * 0.07 * (k % 2 ? -1 : 1) + k * 0.4 - i * 0.016, 1.3);
                if (u < 1)
                    p.rect(x0 + u * (x1 - x0), y - round(4 * sin(u * PI)) - 2, 2, 2, i % 5 ? (dark ? [255, 236, 180] : t(WHITE)) : t(pal.accent));
            }
    });
    distance(c, 0.08);
    // --- rivers of it, coming at us, and going down into the streets below the streets ---
    const river = [
        { way: [[X - 3, 190], [212, 186], [L - 30, 134]], n: 22, speed: 0.035, size: [0.6, 8], seed: 11, bunch: 1.7 },
        { way: [[X + 3, 190], [312, 184], [R + 30, 126]], n: 22, speed: 0.032, size: [0.6, 8], seed: 12, bunch: 1.7 },
        { way: [[X, 194], [230, 206], [60, 300]], n: 16, speed: 0.045, size: [0.6, 9], seed: 13, bunch: 1.8 },
        { way: [[440, 330], [306, 214], [X, 194]], n: 16, speed: 0.045, size: [9, 0.6], seed: 14, bunch: 0.6 },
        // Over the edge, and down.
        { way: [[L - 20, 176], [206, 168], [232, 330]], n: 13, speed: 0.04, size: [2.4, 6], seed: 15 },
        { way: [[R + 20, 168], [330, 164], [292, 330]], n: 13, speed: 0.036, size: [2.4, 6], seed: 16 },
    ];
    within(c, (p, m) => {
        // The bass is a long way down: the light at the bottom of the canyon.
        const v = m.on ? m.bass : 0.35;
        for (const [x, y, r] of [[X, 232, 66], [150, 262, 80], [386, 262, 80], [-60, 270, 80], [560, 270, 80]])
            glowAt(p, x, y, r, 40, dark ? [255, 176, 96] : [255, 244, 214], (dark ? 0.16 : 0.08) + (dark ? 0.44 : 0.26) * v);
    });
    within(c, (p, m) => traffic(p, c, m, river, t, dark));
    c.touch.push({ id: 'bird', kind: 'poke', x: 176, y: 60, w: 110, h: 76, far: true });
    within(c, (p, m) => {
        // The city's own bird, made of light: a beat of its wings to every two of the song's, bright with the middle of it.
        const s = m.since('bird');
        const swoop = s < 4 ? sin((s / 4) * PI) * 26 : 0;
        const f = m.on ? cos(PI * m.t) : sin(m.clock * 1.3);
        const [x, y] = [226 + sin(m.clock * 0.17) * 62, 104 + sin(m.clock * 0.31) * 12 + swoop - f * 2];
        const v = (dark ? 0.55 : 0.62) + 0.45 * (m.on ? m.mids : 0.2);
        ghost(p, BIRD[round((f + 1) * 4)], x, y, vivid(pal.accent, dark ? 0.62 : 0.55), v, m.clock, !dark);
        if (dark)
            glowAt(p, x, y, 62, 40, vivid(pal.accent, 0.6), 0.14 + 0.3 * m.mids);
    });
    distance(c, 0.14);
    // --- the nearest walls of it, too tall to see the tops of ---
    for (const [k, x, w, top, kind] of [[0, -142, 40, -60, 0], [1, -52, 21, 60, 3], [2, 548, 24, 44, 1], [3, 636, 42, -60, 0], [4, -250, 50, -60, 1], [5, 760, 50, -60, 3], [6, 900, 50, -60, 0]]) {
        if (x < L - 60 || x > R + 60)
            continue;
        put({ x, w, w1: w * 0.9, top: max(T - 6, top), base: min(max(B, 340), 420), mist: 0.34, seed: 1700 + k * 7, kind, crown: 'flat', green, trim: dark ? vivid(k % 2 ? pal.accent : pal.primary, 0.66) : undefined });
        if (k > 3)
            continue;
        // A balcony with trees.
        const y = [196, 128, 122, 190][k];
        for (let i = -w - 7; i <= w + 7; i++)
            for (let j = 0; j < 7; j++)
                bg.set(x + i, y + j, mix(wall[0][j < 2 ? 4 : j > 5 ? 0 : 2], haze, 0.12));
        for (let i = -w; i <= w; i += 11)
            leafy(bg, x + i, y, 20 + speck(i, k, 8) * 9, green, h.side, 1720 + k * 9 + i, { full: 0.7 });
    }
    lights[2].push({ x: -142, w: 34, top: T + 10, base: 240 }, { x: -52, w: 16, top: 66, base: 240 }, { x: 548, w: 19, top: 50, base: 240 }, { x: 636, w: 36, top: T + 10, base: 240 });
    within(c, plays(2));
    c.rate = 0.24;
    const close = [
        { way: [[L - 40, 224], [240, 214], [R + 40, 226]], n: 5, speed: 0.05, size: [9, 9], seed: 21 },
        { way: [[R + 40, 150], [240, 166], [L - 40, 146]], n: 4, speed: 0.042, size: [7, 7], seed: 22 },
        { way: [[L - 40, 322], [240, 312], [R + 40, 322]], n: 5, speed: 0.06, size: [11, 11], seed: 23 },
    ];
    c.liveBg.push((p, m) => traffic(p, c, m, close, t, dark));
    // --- the platform: pale stone, brass, and a garden ---
    const D = { y0: 236, y1: 295, half: 212, hz: 160, cols: tones('#8a7c80', '#b4a6a0', '#d4c8ba', '#eadfce', '#faf4e6'), trim: mix(hex('#d8a850'), pal.accent, 0.2), seed: 1800, way: [260, 286] };
    const STAR = [ramp(mix(pal.primary, hex('#5a7a90'), 0.4)), ramp('#c89a4a')];
    D.plate = (u, v, x, y) => {
        // A compass laid in it, with sixteen points: from here you can go anywhere.
        const [a, b] = [u, (v - 53) * 3.6];
        const d = hypot(a, b);
        if (d > 88)
            return null;
        if (d > 80)
            return tone(STAR[1], 0.55 + (speck(x, y, 5) - 0.5) * 0.2, x, y);
        const turn = mod((Math.atan2(b, a) / PI) * 8, 2);
        const reach = 74 * (1 - abs(turn - 1)) + 10;
        if (d < reach)
            return tone(STAR[turn < 1 ? 0 : 1], 0.4 + (turn < 1 ? 0 : 0.2), x, y);
        return null;
    };
    deck(c, D);
    const pale = hex('#d8c49a');
    railing(fg, 110, 372, 239, 16, pale, [220, 244, 250], 33);
    for (const [a, b] of [[L, 40], [440, R]])
        railing(fg, a, b, 262, 13, pale, [220, 244, 250], 30);
    const stone = ramp('#e4d8c6');
    // Planters, with trees in blossom.
    const BLOOM = tones('#8a3a62', '#c4628a', '#ec96b0', '#ffc8d4', '#fff0f0');
    for (const [k, x, y, s] of [[0, 78, 262, 54], [1, 402, 262, 58], [2, -106, 264, 62], [3, 470, 262, 40]]) {
        shadow(fg, x, y, 21, 0.3);
        leafy(fg, x, y - 12, s, k % 2 ? tones('#1e4a34', '#33704a', '#5c9c58', '#a0c878', '#dcec9c') : BLOOM, h.side, 1810 + k, { full: 0.6, tall: 0.72 });
        paint(fg, poly([[x - 19, y - 13], [x + 19, y - 13], [x + 15, y], [x - 15, y]]), stone, { sh: 4, hi: 2 });
        fg.rect(x - 17, y - 9, 34, 1, STAR[1][2]);
    }
    growing(c, () => {
        const q = rng(c.seed + 5);
        for (const x of [78, 402, -106, 470])
            for (let i = 0; i < 4; i++)
                tuft(fg, x - 12 + i * 8, (x === -106 ? 264 : 262) - 12, 0.4, GREEN, q, 9);
    });
    // The whole of this world, in the palm of a pedestal: touch it to put it out.
    c.touch.push({ id: 'atlas', kind: 'flip', x: 6, y: 196, w: 46, h: 68 });
    const atlas = c.is('atlas');
    shadow(fg, 28, 264, 17, 0.3);
    paint(fg, poly([[18, 264], [21, 246], [15, 240], [41, 240], [35, 246], [38, 264]]), stone, { sh: 4, hi: 2 });
    paint(fg, box(13, 237, 31, 4), STAR[1], { sh: 1, hi: 1 });
    if (atlas)
        c.lights.push({ x: 28, y: 258, rx: 62, ry: 34, col: [140, 226, 255], a: dark ? 0.9 : 0.2 });
    c.live.push((p, m) => {
        if (!atlas)
            return;
        const cx = 28;
        const cy = 215;
        const r = 18;
        const turn = m.clock * 0.35;
        for (let j = -r; j <= r; j++)
            for (let i = -r; i <= r; i++) {
                const d = (i * i + j * j) / r / r;
                if (d > 1)
                    continue;
                const lon = Math.asin(i / (sqrt(1 - (j / r) ** 2) * r + 0.5));
                const u = lon / PI * 16 + turn * 5;
                const line = mod(u, 2) < 0.24 || j % 6 === 0;
                const town = speck(floor(u * 2) & 31, j, 6) > 0.72;
                const v = d > 0.86 ? 0.9 : line ? 0.5 : town ? 0.35 + 0.65 * bar(m, (floor(u) & 7) + 8, 16) : 0.16;
                p.set(cx + i, cy + j, town ? [255, 232, 170] : [150, 230, 255], v);
            }
        const [mx, my] = [cos(turn * 1.7) * 26, sin(turn * 1.7) * 7];
        if (my > 0 || abs(mx) > r)
            p.rect(cx + mx - 1, cy + my - 1, 3, 3, [255, 246, 220]);
        glowAt(p, cx, cy, 36, 32, [120, 214, 255], (dark ? 0.35 : 0.16) + 0.25 * m.mids);
    });
    // Lamps.
    const lamps = c.is('lamps', time !== 'day');
    for (const x of [118, 364]) {
        c.touch.push({ id: 'lamps', kind: 'flip', x: x - 12, y: 180, w: 24, h: 64 });
        mast(c, x, 245, 60, hex('#c8a868'), [255, 220, 150], lamps);
    }
    c.live.push(edgeLight(c, D, mix([255, 210, 130], vivid(pal.accent, 0.66), 0.3), dark ? 1 : 0.5));
    // A taxi drops down onto the right-hand gangway's pad, waits, and is off again.
    const px = 548;
    fg.rect(px - 48, 264, 96, 1, STAR[1][3]);
    fg.rect(px - 52, 283, 104, 1, STAR[1][1]);
    bigText(fg, px - 11, 269, 'TAXI', STAR[1][1], 2);
    c.touch.push({ id: 'taxi', kind: 'poke', x: px - 44, y: 214, w: 88, h: 52 });
    c.live.push((p, m) => {
        const s = m.since('taxi');
        const own = mod(m.clock + 9, 38);
        // (Down, there, and up again. Touched, it's off, and soon back.)
        const up = s < 9 ? sin((s / 9) * PI) ** 0.7 : own < 5 ? (1 - own / 5) ** 2 : own > 33 ? ((own - 33) / 5) ** 2 : 0;
        const [x, y] = [px + up * 120, 246 - up * 260 + (up ? 0 : sin(m.clock * 2) * 1.2)];
        if (y < T - 30)
            return;
        if (y > 200)
            shadow(p, x, 265, round(34 * (1 - up)), 0.3 * (1 - up * 2));
        const body = ramp(t(hex('#f2b82e')));
        paint(p, blob([[x - 40, y + 2], [x - 34, y - 9], [x - 16, y - 12], [x - 6, y - 23], [x + 14, y - 23], [x + 26, y - 11], [x + 40, y - 5], [x + 41, y + 6], [x + 28, y + 11], [x - 32, y + 11]]), body, { sh: 5, hi: 2 });
        paint(p, blob([[x - 11, y - 12], [x - 4, y - 21], [x + 3, y - 21], [x + 3, y - 11]]), ramp(dark ? hex('#ffd890') : hex('#7ab0c8')), { sh: 2, hi: 1 });
        paint(p, blob([[x + 6, y - 11], [x + 6, y - 21], [x + 13, y - 21], [x + 22, y - 11]]), ramp(dark ? hex('#ffd890') : hex('#7ab0c8')), { sh: 2, hi: 1 });
        for (let i = -34; i < 36; i++)
            p.set(x + i, y + 1 + (mod(floor(i / 3), 2) ? 1 : 0), INK, 0.9);
        p.rect(x - 1, y - 27, 9, 4, dark ? [255, 246, 200] : t(hex('#fff4d0')));
        p.rect(x + 39, y - 2, 3, 3, [255, 250, 220]);
        p.rect(x - 41, y - 2, 2, 4, [255, 70, 60]);
        for (const e of [-22, 20]) {
            p.rect(x + e - 7, y + 11, 15, 2, [160, 236, 255]);
            glowAt(p, x + e, y + 15, 17, 9, [120, 220, 255], 0.55);
        }
        if (dark)
            glowAt(p, x + 48, y, 22, 12, [255, 240, 200], 0.6);
    });
    // An envoy, and a droid that carries the bags.
    const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
    c.touch.push({ id: 'droid', kind: 'poke', x: 318, y: 214, w: 26, h: 38 });
    c.live.push((p, m) => {
        extra(p, 146, 251, { top: '#7a4a9a', bottom: '#5a3478', skin: '#5e3a26', hair: '#e8e2f0', hairStyle: 'bun', arms: m.energy > 0.6 ? 'up' : 'fold', shade }, m.t, 0.5 * m.energy, m.pace);
        extra(p, 168, 250, { top: '#e8dcc0', bottom: '#4a6a7a', skin: '#eec1a0', hair: '#3a2630', hairStyle: 'long', arms: 'one', shade }, m.t + 1, 0.5 * m.energy, m.pace);
        const s = m.since('droid');
        const y = 250 - (s < 0.6 ? round(10 * sin((s / 0.6) * PI)) : 0) - (m.on ? round(1.5 * m.dip) : 0);
        shadow(p, 331, 251, 10, 0.28);
        const met = ramp(t(hex('#d8dce4')));
        paint(p, blob([[322, y - 4], [322, y - 18], [327, y - 22], [335, y - 22], [340, y - 18], [340, y - 4], [335, y], [327, y]], 4), met, { sh: 3, hi: 1 });
        paint(p, ell(331, y - 27, 8, 7), met, { sh: 2, hi: 1 });
        p.rect(326, y - 29, 11, 4, t(hex('#1c2a3c')));
        const look = round(sin(m.clock * 0.7) * 2);
        for (const e of [-2, 2])
            p.rect(331 + e + look - 1, y - 28, 2, 2, [140, 240, 255]);
        p.rect(327, y - 13, 8, 2, t(pal.accent));
        if (s < 1.4)
            p.text(341, round(y - 38 - s * 4), 'BIP', [180, 246, 255], min(1, 1.4 - s));
    });
    // Pennants, either side.
    c.live.push((p, m) => {
        for (const [x, col] of [[-30, pal.accent], [500, pal.primary]]) {
            const r = ramp(t(col));
            p.rect(x, 176, 2, 86, t(hex('#c8a868')));
            for (let i = 0; i < 34; i++) {
                const y = 180 + sin(i * 0.26 - m.clock * 3.2) * (i / 11) + i * 0.12;
                const tall = 17 - i * 0.36;
                p.rect(x + 2 + i, y, 1, tall, r[sin(i * 0.26 - m.clock * 3.2 + 1) > 0.2 ? 3 : sin(i * 0.26 - m.clock * 3.2 + 1) < -0.5 ? 1 : 2]);
                if (i < 24)
                    p.rect(x + 2 + i, y + tall / 2 - 1, 1, 2, t(hex('#fff2d0')));
            }
        }
    });
    // Blossom close to, and a brass finial.
    const q = rng(c.seed + 44);
    const { close: cl, edge } = c;
    for (let k = 0; k < 42; k++) {
        const v = q();
        const x = edge.l + v * v * 92;
        const y = B - 6 - (78 - v * v * 70) * q();
        paint(cl, ell(round(x), round(y), 4 + (k % 3), 4), ramp(k % 4 ? '#e88aa8' : '#ffd0dc'), { sh: 2, hi: 1, line: false });
    }
    paint(cl, limb([[edge.r - 26, B + 4], [edge.r - 26, B - 52]], [7, 5]), STAR[1], { sh: 4, hi: 2 });
    paint(cl, ell(round(edge.r - 26), B - 62, 13, 13), STAR[1], { sh: 5, hi: 3 });
    cl.rect(edge.r - 74, B - 30, 100, 5, STAR[1][2]);
}
const neonSize = (n) => (typeof n.s === 'string' ? [n.s.length * 4 * n.z + 7, 5 * n.z + 8] : [5 * n.z + 8, n.s * 7 * n.z + 6]);
function neon(p, m, n, on, t, glare) {
    const [w, h] = neonSize(n);
    if (n.board !== false) {
        p.rect(n.x - 1, n.y - 1, w + 2, h + 2, t(hex('#3a3648')));
        p.rect(n.x, n.y, w, h, t(hex('#16142a')));
    }
    const v = !on ? 0 : 0.5 + 0.5 * (m.on ? bar(m, n.k, 12) : 0.5 + 0.2 * sin(m.clock * 1.7 + n.k * 2));
    const tube = on ? mix(mix(n.col, INK, 0.35 * (1 - v)), WHITE, 0.45 * v) : t(mix(n.col, hex('#6a6478'), 0.75));
    if (typeof n.s === 'string')
        bigText(p, n.x + 4, n.y + 4, n.s, tube, n.z);
    else
        for (let i = 0; i < n.s; i++)
            glyph(p, n.x + 4, n.y + 4 + i * 7 * n.z, n.k * 17 + i * 5 + n.x, tube, n.z);
    if (n.board !== false && on)
        for (let i = 0; i < w; i++)
            for (const y of [n.y, n.y + h - 1])
                p.set(n.x + i, y, n.col, 0.4 + 0.5 * v);
    if (n.board !== false && on)
        for (let j = 0; j < h; j++)
            for (const x of [n.x, n.x + w - 1])
                p.set(x, n.y + j, n.col, 0.4 + 0.5 * v);
    if (on)
        glowAt(p, n.x + w / 2, n.y + h / 2, w * 0.7 + 14, h * 0.7 + 12, n.col, glare * (0.2 + 0.5 * v));
}
/** Koi made of light: `k` of eight through a flick of the tail. */
const KOI = Array.from({ length: 8 }, (_, k) => {
    const f = sin((k / 8) * PI * 2);
    return ghostOf(blob([[24, 0], [17, -6], [4, -8], [-10, -4 + f], [-17, f * 3], [-10, 4 + f], [4, 7], [17, 5]])
        .or(poly([[-15, f * 3 - 1], [-30, f * 9 - 9], [-25, f * 8], [-31, f * 9 + 8], [-15, f * 3 + 2]]))
        .or(poly([[6, -7], [-2, -13 + f], [-7, -5]]))
        .or(poly([[9, 5], [2, 14 - f * 2], [-1, 6]])));
});
// --- the alley --------------------------------------------------------------------------------------
/** A block of flats, front on: lit rooms, balconies, boxes that hum, somebody's washing. */
function flats(p, o) {
    const z = o.z ?? 1;
    const [cw, ch] = [round(11 * z), round(15 * z)];
    const at = (x, y, col) => p.set(x, y, mix(col, o.haze, o.far));
    for (let y = o.top; y < o.base; y++)
        for (let i = 0; i < o.w; i++) {
            const v = 0.44 + (i < 2 ? o.side * -0.14 : i > o.w - 3 ? o.side * 0.2 : 0) + (rough((o.x + i) / 9, y / 13, o.seed, 3) - 0.5) * 0.5 + (y < o.top + 2 ? 0.3 : 0);
            at(o.x + i, y, tone(o.walls, v, o.x + i, y));
        }
    const n = max(1, floor((o.w - 3) / cw));
    const x0 = o.x + round((o.w - n * cw) / 2);
    for (let r = 0, y = o.top + round(5 * z); y + ch < o.base; r++, y += ch)
        for (let k = 0; k < n; k++) {
            const id = (q) => speck(k + r * 31, q, o.seed);
            const [x, w, h] = [x0 + k * cw + round(2 * z), cw - round(4 * z), round(8 * z)];
            const lit = id(1) < o.lit;
            const glow = mix(id(2) < 0.22 ? [130, 226, 240] : id(2) < 0.34 ? [255, 130, 190] : o.on, [255, 170, 110], id(3) * 0.4);
            for (let j = 0; j < h; j++)
                for (let i = 0; i < w; i++) {
                    const frame = i === floor(w / 2) && id(4) > 0.4;
                    at(x + i, y + j, frame ? o.walls[0] : lit ? mix(glow, INK, (id(5) > 0.5 && j < h * 0.4 ? 0.35 : 0) + (speck(i, j, r) > 0.85 ? 0.16 : 0)) : mix(o.walls[1], [14, 16, 42], 0.55 + (i + j) * 0.02));
                }
            if (lit && id(6) > 0.72)
                for (let j = 1; j < h * 0.8; j++)
                    for (let i = -1; i < 2; i++)
                        at(x + w / 2 + i, y + h - j, mix(glow, INK, 0.72));
            if (id(7) > 0.56) {
                // A balcony, with something growing on it.
                for (let i = -1; i <= w; i++) {
                    at(x + i, y + h, o.walls[o.walls.length - 1]);
                    at(x + i, y + h + 1, o.walls[0]);
                    if (i % 2 === 0)
                        for (let j = 1; j < 4 * z; j++)
                            at(x + i, y + h - j, o.walls[2]);
                }
                if (id(8) > 0.4)
                    for (let i = 0; i < w; i++)
                        for (let j = 0; j < 4 * z * id(9) + 1; j++)
                            if (speck(x + i, y + j, 5) < 0.7)
                                at(x + i, y + h - 1 - j, [[46, 104, 70], [84, 148, 84], [226, 120, 140]][floor(speck(i, j, r + k) * 2.3)]);
            }
            else if (id(7) < 0.2)
                for (let j = 0; j < 4 * z; j++)
                    for (let i = 0; i < 5 * z; i++)
                        at(x + w * 0.3 + i, y + h + 1 + j, j === 0 ? o.walls[4] : j % 2 ? o.walls[3] : o.walls[1]);
        }
    // A pipe down it.
    if (speck(o.seed, 3, 3) > 0.4)
        for (let y = o.top + 3; y < o.base; y++) {
            const x = o.x + (speck(o.seed, 4, 3) > 0.5 ? 1 : o.w - 3);
            at(x, y, y % 17 < 2 ? o.walls[4] : o.walls[3]);
            at(x + 1, y, o.walls[0]);
        }
}
export function neonrain(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const hours = {
        dawn: { sky: ['#5c5a8c', '#9a7aa4', '#dc9cac', '#ffd0b0'], amb: [190, 166, 186], fig: [240, 222, 228], rim: [255, 170, 190], rimA: 0.55 },
        day: { sky: ['#7290ac', '#94b0c2', '#bccfd4', '#e4e8dc'], amb: [204, 212, 216], fig: [246, 246, 246], rim: [220, 246, 255], rimA: 0.4 },
        dusk: { sky: ['#2e2458', '#6a3676', '#c4527e', '#ff9a72'], amb: [150, 118, 156], fig: [228, 202, 218], rim: [255, 110, 180], rimA: 0.75 },
        night: { sky: ['#0a0a22', '#16133a', '#2a1e54', '#472c6a'], amb: [104, 92, 142], fig: [214, 200, 230], rim: [90, 226, 255], rimA: 0.75 },
    };
    const h = daylight(c, hours[time]);
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[156, 288], [342, 290], [122, 292], [366, 292]];
    c.wall = [];
    c.gear = [302, 285];
    const [X, GROUND] = [250, 212];
    sky(c, L, T, R - L, GROUND - T, { r: 9, hour: h, clouds: 0, stars: 0.4, arc: { x0: 190, x1: 316, hz: 152, top: 116 } });
    clouds(c, { cols: { dawn: ['#6e6090', '#b88aa8', '#ffc8b4'], day: ['#7e98aa', '#aabcc4', '#eceee6'], dusk: ['#4a2c68', '#9c4680', '#ffa07c'], night: ['#12102c', '#241c48', '#44306a'] }[time], cover: 0.6, to: 160, low: time !== 'day', seed: 2001, size: 50 });
    const haze = mix(hex(h.sky[3]), hex(h.sky[2]), 0.4);
    const on = [255, 206, 130];
    const lit = { dawn: 0.4, day: 0.3, dusk: 0.62, night: 0.62 }[time];
    const WALLS = [tones('#2a2438', '#4a4058', '#6e6078', '#94849a', '#c0b0be'), tones('#1e2c3c', '#34495c', '#527080', '#7c9ca4', '#b0c8c8'), tones('#3a2430', '#5e3c46', '#865a5c', '#b0827a', '#dcb4a0')].map((v) => dye(v, h.amb));
    const PINK = hex('#ff4f9e');
    const CYAN = hex('#3fe0ff');
    const LIME = hex('#8dff7a');
    const GOLD = hex('#ffc24a');
    const VIOLET = hex('#a86bff');
    const HUES = [PINK, CYAN, GOLD, vivid(pal.accent, 0.62), VIOLET, LIME, vivid(pal.primary, 0.62)];
    const signs = c.is('signs');
    const glare = dark ? 0.9 : time === 'dawn' ? 0.6 : 0.4;
    // --- over the roofs: towers whose tops are in the cloud ---
    bg.rect(L, 176, R - L, GROUND + 14 - 176, haze);
    for (const [k, x, w, top] of [[0, 214, 11, 34], [1, 246, 8, 66], [2, 274, 13, 22], [3, 300, 8, 58], [4, 190, 9, 60], [5, 232, 7, 88], [6, 260, 6, 96], [7, 160, 14, 40], [8, 326, 13, 46]])
        spire(bg, { x, w, w1: w * 0.75, top, base: GROUND, walls: WALLS[k % 2], on, lit: lit * 0.7, haze, mist: 0.6, side: h.side, seed: 2010 + k, crown: ['needle', 'flat', 'slant', 'dome'][k % 4] });
    within(c, (p, m) => {
        for (const [k, x, w, top] of [[0, 214, 9, 38], [2, 274, 10, 32], [3, 300, 6, 62], [1, 246, 6, 70]])
            climb(p, m, { x, w, top, base: 190, cols: [HUES[k], mix(HUES[k + 1], WHITE, 0.3)], k: x > 260 ? k + 7 : k, n: 12, a: dark ? 0.8 : 0.4 });
    });
    distance(c, 0.06);
    // --- the alley, block by block, down to where it turns ---
    const boards = [[], [], []];
    const row = (r, d, w, lows, more, far, z) => {
        for (const e of [-1, 1])
            for (let k = 0; k < 9; k++) {
                const x = e < 0 ? X - d - (k + 1) * w : X + d + k * w;
                if (x > R || x + w < L)
                    continue;
                const id = 2100 + r * 60 + k * 2 + (e > 0 ? 1 : 0);
                const top = round(GROUND - lows - speck(id, 1, 7) * more);
                flats(bg, { x, w, top, base: GROUND + 2, walls: WALLS[id % 3], on, lit, haze, far, seed: id, side: h.side, z });
                // A shop at the foot of it, open late.
                const g = HUES[id % 7];
                for (let i = 2; i < w - 2; i++)
                    for (let j = 0; j < 15 * z; j++)
                        bg.set(x + i, GROUND - j, mix(j > 12 * z ? g : mix([255, 214, 150], INK, speck(floor(i / 3), floor(j / 4), id) * 0.5 + (i % 7 === 0 ? 0.4 : 0)), haze, far * 0.7));
            }
    };
    row(0, 17, 17, 104, 44, 0.34, 0.62);
    for (let k = 0; k < 5; k++)
        boards[0].push({ x: k % 2 ? X + 18 + k * 7 : X - 32 - k * 6, y: 104 + ((k * 23) % 62), s: 2 + (k % 2), col: HUES[k], z: 1, k: k * 2 + 1 });
    within(c, (p, m) => boards[0].forEach((n) => neon(p, m, n, signs, t, glare * 0.8)));
    distance(c, 0.16);
    row(1, 40, 32, 150, 40, 0.18, 0.85);
    // The tram's track, across from roof to roof.
    const steel = dye(tones('#2c3040', '#4c5264', '#747c8e', '#a4acb8'), h.amb, haze, 0.14);
    for (let x = L; x < R; x++)
        for (let j = 0; j < 8; j++)
            bg.set(x, 104 + j, steel[j === 0 ? 3 : j > 6 ? 0 : j > 2 && mod(x + j, 12) < 2 ? 3 : 1]);
    for (const x of [X - 38, X + 36])
        bg.rect(x, 112, 4, GROUND - 112, steel[1]);
    boards[1].push({ x: X - 60, y: 126, s: 5, col: CYAN, z: 1, k: 2 }, { x: X + 43, y: 122, s: 'BAR', col: PINK, z: 1, k: 8 }, { x: X + 46, y: 140, s: 4, col: GOLD, z: 1, k: 5 }, { x: X - 78, y: 148, s: 'HOTEL', col: VIOLET, z: 1, k: 6 }, { x: X + 74, y: 132, s: 5, col: LIME, z: 1, k: 10 });
    c.touch.push({ id: 'tram', kind: 'poke', x: 180, y: 78, w: 140, h: 34, far: true });
    within(c, (p, m) => {
        boards[1].forEach((n) => neon(p, m, n, signs, t, glare));
        const s = passing(m, 'tram', 27, 9, 22);
        if (s >= 9)
            return;
        const x = round(L - 190 + (s / 9) * (R - L + 380));
        for (let k = 0; k < 3; k++) {
            const u = x - k * 56;
            paint(p, box(u - 54, 86, 54, 18), ramp(t(mix(hex('#e8e4ec'), pal.accent, 0.12))), { sh: 3, hi: 2 });
            p.rect(u - 53, 98, 52, 2, t(pal.accent));
            for (let i = 0; i < 5; i++) {
                p.rect(u - 50 + i * 10, 89, 7, 7, [255, 236, 180]);
                if (speck(i, k, 4) > 0.4)
                    p.rect(u - 48 + i * 10, 91, 3, 5, [96, 66, 72]);
            }
            glowAt(p, u - 27, 94, 40, 18, [255, 226, 160], dark ? 0.4 : 0.15);
        }
        glowAt(p, x + 6, 98, 26, 12, [255, 246, 214], 0.7);
    });
    distance(c, 0.3);
    row(2, 78, 46, 210, 30, 0.05, 1.15);
    // Wires, from wall to wall, and lanterns on one of them.
    for (const [y, sag] of [[52, 10], [70, 13], [124, 8]])
        wire(bg, [X - 80, y], [X + 80, y - 6], sag, 99);
    boards[2].push({ x: X - 97, y: 60, s: 6, col: PINK, z: 1, k: 1 }, { x: X + 82, y: 66, s: 6, col: CYAN, z: 1, k: 9 }, { x: X - 108, y: 128, s: 'TEA', col: LIME, z: 1, k: 4 }, { x: X + 84, y: 136, s: 'BOOKS', col: GOLD, z: 1, k: 7 });
    // Down the middle of it, people going home under umbrellas.
    const lane = (y) => 14 + (y - GROUND + 14) * 1.5;
    for (let y = GROUND - 14; y < 236; y++)
        for (let x = L; x < R; x++)
            if (y >= GROUND || abs(x - X) < lane(y)) {
                const wet = rough(x / 14, y / 2.4, 2040, 3);
                bg.set(x, y, mix(tone(dye(tones('#1c1c32', '#2e2e48', '#464662', '#6a6a84'), h.amb), 0.4 + (wet - 0.5) * 1.3, x, y), haze, wet > 0.56 ? 0.36 : 0.08));
            }
    const BROLLIES = [PINK, hex('#f0c04a'), hex('#e8e6f0'), hex('#4a8ad0'), vivid(pal.accent, 0.55), hex('#5ab08a')];
    c.touch.push({ id: 'fish', kind: 'poke', x: 196, y: 26, w: 110, h: 70, far: true });
    within(c, (p, m) => {
        for (const [i, x, col] of [[0, X - 14, PINK], [1, X + 12, CYAN], [2, X - 2, GOLD], [3, X + 26, VIOLET], [4, X - 30, LIME]])
            for (let j = 0; j < 30; j++) {
                const n = noise(j / 2.4, m.clock * 1.6 + i * 5, 2050);
                p.rect(x + (n - 0.5) * 6 - 2, GROUND - 12 + j, 3 + n * 4, 1, col, (dark ? 0.5 : 0.24) * (signs ? 0.3 + 0.7 * bar(m, i * 2 + 1, 12) : 0.1));
            }
        for (let k = 0; k < 6; k++) {
            const u = mod(k / 6 + m.clock * 0.016 * (k % 2 ? 1 : -1), 1);
            const y = GROUND - 9 + u * u * 26;
            const s = 11 + u * u * 25;
            brolly(p, round(X + (k % 2 ? 1 : -1) * (5 + u * 24) + sin(k * 4) * 5), round(y), round(s), k, BROLLIES[k], mod(floor(m.clock * 4 + k), 2), t);
        }
    });
    within(c, (p, m) => {
        boards[2].forEach((n) => neon(p, m, n, signs, t, glare));
        // Lanterns on the lowest wire: the bass swings in them.
        for (let k = 0; k < 9; k++) {
            const u = (k + 0.5) / 9;
            const x = round(X - 80 + u * 160 + (m.on ? cos(PI * (m.t + k)) * m.bass * 1.6 : sin(m.clock + k)));
            const y = round(124 - 6 * u + 32 * u * (1 - u)) + 5;
            const v = m.on ? 0.3 + 0.7 * m.bass : 0.5;
            paint(p, ell(x, y, 4, 4), ramp(mix([222, 50, 40], [255, 190, 110], 0.2 + 0.5 * v)), { sh: 1, hi: 1 });
            glowAt(p, x, y, 13, 12, [255, 90, 50], (dark ? 0.7 : 0.4) * v);
        }
    });
    within(c, (p, m) => {
        // Two koi, made of light, going round and round each other over it all; the middle of the song is what they're made of.
        const s = m.since('fish');
        const v = min(1, 0.65 + 0.5 * (m.on ? m.mids : 0.3));
        for (const e of [0, 1]) {
            const a = m.clock * 0.42 + e * PI + (s < 3 ? sin((s / 3) * PI * 0.5) * PI * 2 : 0);
            const [x, y] = [X + cos(a) * 36, 58 + sin(a) * 19 + e * 4];
            ghost(p, KOI[floor(mod(m.on ? m.roll * 4 + e * 3 : m.clock * 5 + e * 3, 8))], x, y, e ? [255, 120, 90] : [120, 220, 255], v, m.clock + e, !dark, sin(a) > 0);
            if (dark)
                glowAt(p, x, y, 40, 22, e ? [255, 110, 90] : [90, 200, 255], 0.3 * v);
        }
    });
    c.rate = 0.48;
    // --- on the left, the noodle counter ---
    const brick = ramp('#6a5264');
    const wallAt = (x0, x1, seed, base) => {
        for (let x = max(L, x0); x < min(R, x1); x++)
            for (let y = T; y < 238; y++) {
                const [bx, by] = [floor((x + (floor(y / 6) % 2) * 6) / 12), floor(y / 6)];
                const seam = mod(y, 6) === 0 || mod(x + (by % 2) * 6, 12) === 0;
                fg.set(x, y, tone(base, 0.46 + (speck(bx, by, seed) - 0.5) * 0.26 + (seam ? -0.3 : 0) + (rough(x / 11, y / 30, seed + 1, 3) - 0.5) * 0.6, x, y));
            }
    };
    const LX = 112;
    const RX = 392;
    wallAt(L, LX, 2200, tones('#33283a', '#4e3e52', '#6c566a', '#8c7484', '#ae98a2'));
    wallAt(RX, R, 2210, tones('#263240', '#3a4c5c', '#546c78', '#789298', '#a4babc'));
    for (const [x, w] of [[LX - 5, 7], [RX - 2, 7]])
        paint(fg, box(x, T, w, 238 - T), brick, { sh: 2, hi: 1 });
    // Windows upstairs, somebody in.
    const upstairs = (x, y, w, hh, id, col) => {
        paint(fg, box(x - 3, y - 3, w + 6, hh + 6), ramp('#8a7a88'), { sh: 1, hi: 1 });
        const lamp = c.is(id);
        c.touch.push({ id, kind: 'flip', x: x - 3, y: y - 3, w: w + 6, h: hh + 6 });
        fg.rect(x, y, w, hh, lamp ? mix(col, INK, 0.2) : hex('#2a3048'));
        if (lamp)
            c.emit.push((p) => {
                p.vgrad(x, y, w, hh, mix(col, WHITE, 0.15), mix(col, hex('#c86a4a'), 0.4));
                // Blind, plant, and a shelf.
                p.rect(x, y, w, hh * 0.24, mix(col, INK, 0.35));
                paint(p, blob([[x + 3, y + hh], [x + 2, y + hh - 9], [x + 7, y + hh - 14], [x + 11, y + hh - 8], [x + 9, y + hh]]), ramp('#3a7a52'), { sh: 1, hi: 1 });
            });
        fg.rect(x + w / 2 - 1, y, 2, hh, ramp('#8a7a88')[1]);
        c.emit.push((p) => p.rect(x + w / 2 - 1, y, 2, hh, t(hex('#6a5c6c'))));
        c.live.push((p, m) => {
            if (lamp)
                glowAt(p, x + w / 2, y + hh / 2, w, hh, col, (dark ? 0.3 : 0.12) + 0.12 * m.mids);
            // They come to the window for a loud part.
            if (lamp && m.energy > 0.4) {
                const hx = x + w * 0.72 + round(cos(PI * m.t) * 1.5);
                p.rect(hx - 4, y + hh - 9 + round(m.dip * 2), 9, 9 - round(m.dip * 2), mix(INK, col, 0.2));
                paint(p, ell(round(hx), y + hh - 13 + round(m.dip * 2), 4), ramp(mix(INK, col, 0.16)), { sh: 0, hi: 0, line: false });
            }
        });
    };
    upstairs(2, 36, 30, 34, 'upstairs', [255, 206, 130]);
    upstairs(-78, 30, 30, 36, 'nextdoor', [255, 150, 170]);
    upstairs(452, 28, 32, 34, 'opposite', [140, 226, 240]);
    upstairs(540, 34, 30, 34, 'topfloor', [255, 206, 130]);
    // What grows on the walls, and window boxes.
    const IVY = tones('#183628', '#28543a', '#437a48', '#74a65a', '#b4d078');
    const vine = (x0, x1, seed, deepest) => {
        for (let x = max(L, x0); x < min(R, x1); x++) {
            const down = T + 14 + deepest * noise(x / 13, 1, seed) ** 1.6 + 9 * speck(x, 2, seed);
            for (let y = T; y < down; y++)
                if (speck(x, y, seed) < 0.84 - ((y - T) / (down - T)) * 0.4)
                    fg.set(x, y, tone(IVY, 0.5 + (noise(x / 3, y / 3, seed + 1) - 0.5) * 1.3, x, y));
        }
    };
    vine(L, LX - 6, 2260, 92);
    vine(RX + 6, R, 2270, 86);
    for (const [x, y, w] of [[-1, 74, 36], [-81, 70, 36], [449, 66, 38], [537, 72, 36]]) {
        paint(fg, box(x, y, w, 7), ramp('#8a5a4a'), { sh: 2, hi: 1 });
        for (let i = 0; i < w; i++)
            for (let j = 0; j < 3 + 6 * noise(i / 3, x, 9); j++)
                if (speck(i, j, x) < 0.75)
                    fg.set(x + i, y - j, j > 4 && speck(i, j, 5) > 0.5 ? [[240, 110, 140], [255, 200, 90], [240, 236, 246]][(i >> 2) % 3] : tone(IVY, 0.6 + (speck(i, j, 6) - 0.5) * 0.6, x + i, y));
    }
    // Little bulbs along both walls: the highs run along them.
    for (const [x0, x1] of [[-118, LX - 10], [RX + 10, 604]]) {
        const all = [];
        for (let x = x0; x < x1 - 20; x += 36)
            all.push(...wire(fg, [x, 12], [min(x1, x + 36), 12], 6, 6));
        c.live.push((p, m) => all.forEach(([x, y], k) => {
            const v = m.on ? 0.3 + 0.7 * m.highs * (mod(k - floor(m.t * 4), 5) < 2 ? 1 : 0.3) : 0.55;
            p.rect(x, y, 2, 2, mix([150, 120, 90], [255, 236, 180], v));
            if (k % 2 === 0)
                glowAt(p, x, y, 9, 9, [255, 206, 120], (dark ? 0.8 : 0.4) * v);
        }));
    }
    // Boxes that hum, pipes, a fire escape.
    for (const [x, y] of [[42, 46], [-36, 52], [414, 44], [506, 52]]) {
        paint(fg, box(x, y, 24, 16), ramp('#a09aa8'), { sh: 3, hi: 1 });
        c.live.push((p, m) => {
            const a = m.clock * 5 + x;
            for (let k = 0; k < 4; k++)
                p.line(x + 9, y + 8, x + 9 + cos(a + k * PI / 2) * 5, y + 8 + sin(a + k * PI / 2) * 5, t(hex('#4a4456')));
        });
        fg.rect(x + 18, y + 4, 3, 1, hex('#4a4456'));
        fg.rect(x + 4, y + 16, 2, 20, hex('#5a5262'));
    }
    // The counter: a warm box in the wall.
    const [NX, NW] = [-104, 200];
    fg.rect(NX, 124, NW, 84, hex('#c87a48'));
    c.emit.push((p) => {
        p.vgrad(NX, 124, NW, 84, dark ? [255, 206, 128] : [246, 196, 128], dark ? [206, 106, 62] : [200, 112, 72], 9);
        for (let x = NX; x < NX + NW; x += 14)
            p.rect(x, 124, 1, 84, [184, 96, 60], 0.5);
        // Shelves: bowls, jars, bottles.
        for (const y of [150, 168]) {
            p.rect(NX + 4, y, NW - 8, 2, [122, 66, 48]);
            for (let k = 0, x = NX + 8; x < NX + NW - 14; k++) {
                const kind = floor(speck(k, y, 6) * 4);
                const col = [hex('#e8e0d4'), hex('#4a8a7a'), hex('#c8483a'), hex('#e0b04a'), hex('#5a6aa0')][floor(speck(k, y, 7) * 5)];
                if (kind === 0)
                    for (let i = 0; i < 3; i++)
                        p.rect(x + 1 - (i === 2 ? 1 : 0), y - 2 - i * 2, 8 + (i === 2 ? 2 : 0), 2, mix(col, INK, i % 2 ? 0.2 : 0));
                else if (kind === 1)
                    paint(p, box(x + 1, y - 9, 6, 9), ramp(col), { sh: 1, hi: 1 });
                else if (kind === 2) {
                    p.rect(x + 2, y - 8, 4, 8, col);
                    p.rect(x + 3, y - 12, 2, 4, mix(col, WHITE, 0.3));
                }
                else
                    paint(p, blob([[x, y], [x + 1, y - 6], [x + 4, y - 8], [x + 7, y - 6], [x + 8, y]]), ramp(col), { sh: 1, hi: 1 });
                x += 11 + floor(speck(k, y, 8) * 5);
            }
        }
        // What there is today.
        for (let k = 0; k < 9; k++) {
            const x = NX + 8 + k * 21;
            p.rect(x, 128, 9, 13, [255, 246, 220]);
            glyph(p, x + 2, 130, k + 5, [170, 40, 40]);
            p.rect(x + 2, 137, 5, 1, [90, 60, 60]);
        }
    });
    c.lights.push({ x: -4, y: 226, rx: 170, ry: 60, col: [255, 176, 96], a: dark ? 1.5 : 0.7 });
    c.touch.push({ id: 'cook', kind: 'poke', x: -34, y: 150, w: 66, h: 56 });
    c.live.push((p, m) => {
        // The cook, who tosses it when asked; and a pot that's never off.
        const s = m.since('cook');
        extra(p, -6, 218, { top: '#f4efe6', bottom: '#4a4a5a', skin: '#d9a07a', hair: '#e8443a', hairStyle: 'cap', arms: s < 1.6 ? 'up' : 'glass' }, m.t, 0.3 + 0.4 * m.energy, m.pace);
        if (s < 1.6)
            for (let k = 0; k < 9; k++) {
                const u = s / 1.6;
                p.line(8 + k * 2 + sin(k + s * 9) * 3, 184 - sin(u * PI) * 34 + (k % 3) * 3, 10 + k * 2 + sin(k + s * 9 + 1) * 4, 190 - sin(u * PI) * 34, [255, 236, 170]);
            }
        for (const [x, w] of [[36, 15], [62, 12], [-60, 14]]) {
            paint(p, box(x - w, 190, w * 2, 16), ramp(t(hex('#8a90a0'))), { sh: 4, hi: 2 });
            p.rect(x - w - 2, 189, w * 2 + 4, 2, t(hex('#c8ccd6')));
            steam(p, x, 187, m, 0.4 + 0.25 * m.energy);
            steam(p, x + 6, 178, { ...m, clock: m.clock + 1.3 }, 0.3);
            glowAt(p, x, 208, w, 7, [255, 130, 60], 0.5 + 0.4 * m.pulse * m.bass);
        }
    });
    // Its counter, over them; its curtain; its awning.
    c.live.push((p, m) => {
        const wood = ramp(t(hex('#8a4e38')));
        paint(p, box(NX - 4, 204, NW + 8, 7), ramp(t(hex('#c07a4c'))), { sh: 2, hi: 1 });
        paint(p, box(NX, 211, NW, 28), wood, { sh: 4, hi: 0 });
        for (let x = NX + 9; x < NX + NW; x += 14)
            p.rect(x, 212, 1, 26, wood[1]);
        for (const [x, col] of [[-84, '#e8e0d4'], [-28, '#c8483a'], [88, '#e8e0d4']]) {
            paint(p, blob([[x - 8, 198], [x + 8, 198], [x + 5, 204], [x - 5, 204]]), ramp(t(hex(col))), { sh: 1, hi: 1 });
            steam(p, x, 196, { ...m, clock: m.clock + x }, 0.3);
        }
        // Cloth in the doorway of it, that a beat goes along.
        for (let k = 0; k < 11; k++) {
            const x = NX + 3 + k * 18;
            const sway = m.on ? cos(PI * (m.t + (k >> 1))) * (0.5 + 1.8 * m.bass) : sin(m.clock * 1.2 + k);
            const r = ramp(t(mix(hex('#2a4a9a'), pal.primary, 0.3)));
            for (let j = 0; j < 17; j++)
                p.rect(x + (sway * j) / 17, 110 + j, 16, 1, r[j < 2 ? 3 : 2]);
            if (k % 2 === 0)
                glyph(p, round(x + 5 + sway * 0.6), 114, 40 + k, t(hex('#f4ecdc')));
            p.rect(x + 15 + sway, 112, 1, 15, r[1]);
        }
    });
    for (let x = NX - 8; x < NX + NW + 8; x++)
        for (let j = 0; j < 16; j++) {
            const y = 96 + j + (x > NX + NW ? 0 : 0);
            fg.set(x, y, tone(ramp(floor((x - NX) / 13) % 2 ? '#d8453c' : '#f2e4d0'), 0.75 - j * 0.035 + (j > 13 ? -0.2 : 0), x, y));
        }
    // Stools, and two who've got in out of the wet.
    for (const x of [-70, -36, 34, 70]) {
        shadow(fg, x, 251, 9, 0.3);
        fg.rect(x - 1, 236, 3, 15, hex('#8a8a98'));
        paint(fg, box(x - 7, 249, 15, 3), ramp('#6a6a78'), { sh: 1, hi: 1 });
        paint(fg, box(x - 8, 232, 17, 5), ramp('#d8453c'), { sh: 2, hi: 1 });
    }
    const shade = { ambient: h.fig, rim: dark ? [255, 170, 100] : h.rim, a: 0.6, side: -1 };
    c.live.push((p, m) => {
        extra(p, -36, 240, { top: '#e0a83a', bottom: '#3a4a6a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'long', arms: 'fold', shade }, m.t, 0.4 * m.energy, m.pace);
        extra(p, 34, 240, { top: '#4a9a8a', bottom: '#4a3a5a', skin: '#eec1a0', hair: '#c8662c', arms: 'one', shade }, m.t + 1, 0.4 * m.energy, m.pace);
    });
    // --- on the right, a doorway with a cat in it, and a shop that mends things ---
    moved(c, 8, () => {
        paint(fg, box(394, 134, 44, 104), ramp('#8a6a5a'), { sh: 3, hi: 2 });
        fg.rect(400, 140, 32, 98, hex('#3a4a5e'));
        paint(fg, box(403, 143, 26, 95), ramp(mix(pal.secondary, hex('#4a6a7a'), 0.5)), { sh: 3, hi: 1 });
        for (const y of [150, 194])
            paint(fg, box(407, y, 18, y === 150 ? 34 : 34), ramp(mix(pal.secondary, hex('#3a566a'), 0.6)), { sh: 2, hi: 1 });
        fg.rect(425, 190, 2, 4, hex('#f0c860'));
        paint(fg, box(388, 236, 56, 7), ramp('#9a94a0'), { sh: 2, hi: 1 });
        const porch = c.is('porch', time !== 'day');
        c.touch.push({ id: 'porch', kind: 'flip', x: 404, y: 116, w: 26, h: 26 });
        paint(fg, poly([[408, 130], [411, 122], [421, 122], [424, 130]]), ramp('#4a5466'), { sh: 1, hi: 1 });
        if (porch) {
            c.lights.push({ x: 416, y: 220, rx: 60, ry: 90, col: [255, 210, 140], a: dark ? 1.3 : 0.5 });
            c.live.push((p, m) => {
                p.rect(410, 130, 13, 3, [255, 246, 206]);
                glowAt(p, 416, 134, 34, 30, [255, 206, 130], 0.5 + 0.2 * m.pulse);
            });
        }
    });
    cat(c, 'cat', 440, 248, hex('#e09a52'), -1);
    const [SX, SW] = [474, 104];
    paint(fg, box(SX - 6, 128, SW + 12, 110), ramp('#4a5a72'), { sh: 4, hi: 2 });
    fg.rect(SX, 136, SW, 72, hex('#4a8a9a'));
    c.emit.push((p) => {
        p.vgrad(SX, 136, SW, 72, dark ? [150, 236, 236] : [150, 206, 210], dark ? [58, 120, 156] : [80, 136, 156], 8);
        // Old radios, a robot's head, a cello with no strings.
        p.rect(SX, 172, SW, 2, [44, 72, 96]);
        for (const [x, y, w, hh, col] of [[8, 172, 22, 13, '#c87a4a'], [36, 172, 14, 17, '#e8e0d4'], [58, 172, 24, 11, '#5a5a8a'], [86, 172, 13, 15, '#d8b04a'], [66, 208, 26, 18, '#8a4a5a'], [6, 208, 18, 22, '#6a8a6a']]) {
            paint(p, box(SX + x, y - hh, w, hh), ramp(col), { sh: 2, hi: 1 });
            paint(p, ell(SX + x + round(w * 0.3), y - round(hh / 2), max(2, round(hh * 0.26))), ramp('#3a3248'), { sh: 0, hi: 1 });
            p.rect(SX + x + w * 0.58, y - hh * 0.7, w * 0.3, 2, [255, 236, 170]);
        }
    });
    c.lights.push({ x: SX + SW / 2, y: 232, rx: 100, ry: 50, col: [120, 226, 236], a: dark ? 1.2 : 0.4 });
    c.touch.push({ id: 'robot', kind: 'poke', x: SX + 24, y: 172, w: 44, h: 38 });
    c.live.push((p, m) => {
        const s = m.since('robot');
        // The robot in the window's nearly mended: it nods to the song.
        const [x, y] = [SX + 44, 194 + round(2 * m.dip) - (s < 0.5 ? round(sin((s / 0.5) * PI) * 6) : 0)];
        const met = ramp(t(hex('#d8dce6')));
        paint(p, box(x - 11, y - 9, 22, 16), met, { sh: 3, hi: 1 });
        p.rect(x - 8, y - 5, 16, 6, hex('#1c2438'));
        const wink = s < 2 || mod(m.clock, 5) < 0.2;
        for (const e of [-5, 3])
            p.rect(x + e, y - (wink && e > 0 ? 2 : 4), 3, wink && e > 0 ? 1 : 3, [140, 255, 200]);
        p.line(x, y - 9, x + round(sin(m.clock * 2) * 1), y - 15, INK);
        p.rect(x - 1, y - 17, 3, 3, m.pulse > 0.3 ? [255, 130, 110] : t(hex('#a04a50')));
        paint(p, box(x - 8, y + 8, 17, 7), met, { sh: 2, hi: 0 });
        for (let i = 0; i < SW; i += 1)
            if (mod(i + 40, 52) < 9)
                for (let j = 0; j < 72; j += 1)
                    if (mod(i + j, 52) < 5)
                        p.set(SX + i, 136 + j, WHITE, 0.12);
    });
    // A machine that sells hot cans.
    const vx = -160;
    for (const [x, col] of [[vx, pal.primary], [622, pal.accent]]) {
        if (x < L - 40 || x > R + 10)
            continue;
        shadow(fg, x + 17, 244, 21, 0.3);
        paint(fg, box(x, 170, 36, 74), ramp(col), { sh: 4, hi: 2 });
        c.emit.push((p) => {
            p.rect(x + 4, 176, 28, 34, [226, 246, 250]);
            for (let j = 0; j < 3; j++)
                for (let i = 0; i < 5; i++)
                    p.rect(x + 6 + i * 5, 179 + j * 11, 3, 7, HUES[(i + j * 2) % 7]);
            p.rect(x + 6, 230, 24, 6, INK);
        });
    }
    // The big signs, out over our heads.
    const near = [
        { x: 20, y: 76, s: 'NOODLES', col: GOLD, z: 2, k: 1 }, { x: 104, y: 26, s: 7, col: PINK, z: 2, k: 3 }, { x: -92, y: 74, s: 'HOT', col: vivid(pal.accent, 0.62), z: 2, k: 0 },
        { x: 376, y: 36, s: 5, col: CYAN, z: 2, k: 9 }, { x: 478, y: 102, s: 'REPAIRS', col: CYAN, z: 2, k: 10 }, { x: 588, y: 60, s: 6, col: VIOLET, z: 2, k: 11 },
    ];
    c.touch.push({ id: 'signs', kind: 'flip', x: 100, y: 24, w: 24, h: 106 }, { id: 'signs', kind: 'flip', x: 374, y: 34, w: 22, h: 78 }, { id: 'signs', kind: 'flip', x: 18, y: 74, w: 66, h: 20 });
    if (signs)
        c.lights.push({ x: 104, y: 160, rx: 90, ry: 120, col: PINK, a: dark ? 0.9 : 0.35 }, { x: 386, y: 150, rx: 90, ry: 120, col: CYAN, a: dark ? 0.9 : 0.35 }, { x: 594, y: 150, rx: 70, ry: 110, col: VIOLET, a: dark ? 0.9 : 0.3 });
    // --- the wet street ---
    const SETT = tones('#23233a', '#38384f', '#52526a', '#70708a', '#9898ac');
    const pool = (x, y) => rough((x - 240) / (1.1 * (y - 168)) + 4, y / 11, 2300, 3);
    const mirrorCol = hex(h.sky[1]);
    floor3d(c, fg, 238, 172, (u, v, x, y) => {
        const seam = mod(u + (floor(v / 5) % 2) * 9, 18) < 1 || mod(v, 5) < 0.55;
        const n = pool(x, y);
        if (n > 0.57)
            return mix(tone(SETT, 0.24, x, y), mirrorCol, 0.4 + (n > 0.6 ? 0.2 : 0));
        return seam ? SETT[0] : tone(SETT, 0.46 + (speck(floor((u + (floor(v / 5) % 2) * 9) / 18), floor(v / 5), 2301) - 0.5) * 0.36 + (n > 0.54 ? -0.14 : 0), x, y);
    });
    for (let x = L; x < R; x++)
        for (let y = 238; y < 243; y++)
            fg.set(x, y, tone(SETT, y < 240 ? 0.95 : y > 241 ? 0.1 : 0.6, x, y));
    const puddle = new Uint8Array((R - L) * max(1, min(B, 330) - 243));
    for (let y = 243; y < min(B, 330); y++)
        for (let x = L; x < R; x++)
            puddle[(y - 243) * (R - L) + x - L] = pool(x, y) > 0.57 ? 1 : 0;
    c.live.push((p, m) => {
        // Every sign again, long and broken, in the wet.
        const end = min(B, 330);
        const all = [...near.map((n) => ({ x: n.x + neonSize(n)[0] / 2, col: n.col, k: n.k, w: 13, on: signs })), { x: -4, col: [255, 176, 100], k: 2, w: 44, on: true }, { x: 526, col: [130, 230, 236], k: 8, w: 34, on: true }, { x: 214, col: PINK, k: 5, w: 9, on: signs }, { x: 250, col: GOLD, k: 4, w: 9, on: signs }, { x: 286, col: CYAN, k: 7, w: 9, on: signs }];
        for (const q of all) {
            if (!q.on || q.x < c.from - 50 || q.x > c.to + 50)
                continue;
            const v = (dark ? 0.6 : 0.3) * (0.4 + 0.6 * bar(m, q.k, 12));
            for (let y = 244; y < end; y++) {
                const n = noise(y / 2.2, m.clock * 1.5 + q.x, 2310);
                if (n < 0.28)
                    continue;
                const w = q.w * (0.4 + n * 0.8);
                const x0 = round(q.x + (n - 0.5) * 9 - w / 2);
                const fade = 1 - ((y - 244) / 86) * 0.7;
                for (let x = max(x0, c.from); x < min(x0 + w, c.to); x++)
                    screen(p, x, y, q.col, v * fade * (puddle[(y - 243) * (R - L) + x - L] ? 1 : 0.34));
            }
        }
    });
    c.live.push((p, m) => {
        near.forEach((n) => {
            const [w] = neonSize(n);
            if (n.x > c.to + 30 || n.x + w < c.from - 30)
                return;
            if (typeof n.s === 'number')
                for (const y of [n.y + 6, n.y + 40])
                    p.rect(n.x < 240 ? n.x - 6 : n.x + w, y, 7, 2, t(hex('#6a6478')));
            neon(p, m, n, signs, t, glare);
        });
        // A bowl over the counter, with steam in tubes.
        const [bx, by] = [68, 58];
        const v = signs ? 0.55 + 0.45 * bar(m, 2, 12) : 0;
        const tube = (col) => (signs ? mix(mix(col, INK, 0.3 * (1 - v)), WHITE, 0.4 * v) : t(hex('#6a6478')));
        for (let i = -15; i <= 15; i++) {
            p.set(bx + i, by, tube(GOLD));
            p.set(bx + i, by + round(sqrt(1 - (i / 15.5) ** 2) * 12), tube(GOLD));
        }
        for (let k = 0; k < 3; k++)
            for (let j = 0; j < 12; j++)
                if (!signs || mod(j - floor(m.t * 3) + k * 2, 6) < 4)
                    p.set(bx - 8 + k * 8 + round(sin(j * 0.7 + k) * 1.6), by - 3 - j, tube(PINK));
        p.line(bx + 4, by - 2, bx + 20, by - 14, tube(CYAN));
        p.line(bx + 7, by - 1, bx + 23, by - 12, tube(CYAN));
        if (signs)
            glowAt(p, bx, by, 34, 28, GOLD, glare * 0.5 * v);
    });
    // The red lanterns under the awning: the bass, each on its own string.
    const lanterns = c.is('lanterns');
    c.touch.push({ id: 'lanterns', kind: 'flip', x: NX, y: 110, w: NW, h: 24 });
    c.live.push((p, m) => {
        for (let k = 0; k < 6; k++) {
            const x = round(NX + 17 + k * 33.4 + (m.on ? cos(PI * (m.t + k)) * (0.6 + 2 * m.bass) : sin(m.clock + k)));
            const v = !lanterns ? 0 : m.on ? 0.25 + 0.75 * m.bass * (mod(m.near + k, 2) ? 1 : 0.6) : 0.5;
            p.rect(x, 110, 1, 6, t(INK));
            paint(p, ell(x, 124, 9, 8), ramp(lanterns ? mix([216, 40, 32], [255, 184, 104], 0.14 + 0.5 * v) : t(hex('#a83028'))), { sh: 3, hi: 2 });
            for (const y of [120, 124, 128])
                p.rect(x - 7, y, 15, 1, t(hex('#7a1a1a')), 0.4);
            p.rect(x - 3, 115, 7, 2, t(hex('#3a2a2a')));
            p.rect(x - 3, 131, 7, 2, t(hex('#3a2a2a')));
            if (lanterns)
                glowAt(p, x, 124, 26, 24, [255, 80, 44], (dark ? 0.35 : 0.2) + 0.45 * v);
        }
    });
    // Bikes, crates, a pot of bamboo.
    for (const [x, y, s] of [[368, 254, 34], [456, 252, 26]]) {
        shadow(fg, x, y, 11, 0.3);
        plant(fg, x, y, s, hex('#4a6a8a'), hex('#4d9a5b'), x);
    }
    for (const [x, y, w, hh, col] of [[100, 256, 24, 13, '#d8a23a'], [102, 243, 20, 12, '#4a86a8'], [590, 254, 26, 15, '#b8584a']]) {
        shadow(fg, x + w / 2, y, w * 0.6, 0.26);
        paint(fg, box(x, y - hh, w, hh), ramp(col), { sh: 2, hi: 1 });
        for (let i = 3; i < w - 2; i += 5)
            fg.rect(x + i, y - hh + 4, 3, hh - 7, ramp(col)[0]);
    }
    // Somebody going by under an umbrella; and the rain.
    c.live.push((p, m) => {
        const s = mod(m.clock + 6, 31);
        if (s < 19) {
            const x = R + 40 - (s / 19) * (R - L + 80);
            const step = mod(floor(m.clock * 4), 2);
            extra(p, x, 257 - step, { top: '#e8c04a', bottom: '#3a4468', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'short', arms: 'fold', shade }, m.clock * 2, 0.2);
            p.rect(x - 8, 196 - step, 1, 34, t(INK));
            const r = ramp(t(vivid(pal.accent, 0.56)));
            for (let i = -24; i <= 24; i++) {
                const hh = sqrt(1 - (i / 24.5) ** 2) * 17;
                for (let j = 0; j < hh; j++)
                    p.set(x - 8 + i, 211 - step - j, j > hh - 2 ? r[4] : mod(i + 24, 12) === 0 ? r[1] : i > 8 ? r[1] : r[2]);
            }
        }
    });
    c.front.push((p, m) => {
        // Rain, lit by whatever it falls past; the highs are in it, and the bass is in the puddles.
        const k = m.clock;
        const end = min(B, 330);
        const tall = end - T;
        const [span, base, n] = [R - L + 20, dark ? 0.26 : 0.34, round((R - L) * 0.3)];
        for (let i = 0; i < n; i++) {
            const fall = T + mod(i * 71.3 + k * 300 * (1 + (i % 3) * 0.22), tall);
            const x = L + mod(i * 47.9 - k * 36, span);
            if (x < c.from || x > c.to)
                continue;
            const col = x < 150 ? mix([190, 206, 236], PINK, signs ? 0.35 : 0) : x > 330 ? mix([190, 206, 236], CYAN, signs ? 0.4 : 0) : [200, 208, 236];
            p.line(x, fall, x - 1, fall + 6 + (i % 3) * 2, col, base + 0.3 * m.highs * (i % 4 === 0 ? 1 : 0.3));
        }
        for (let i = 0; i < (R - L) / 18; i++) {
            const a = mod(k * (1.1 + (i % 4) * 0.2) + i * 0.37, 1);
            const id = floor(k * (1.1 + (i % 4) * 0.2) + i * 0.37);
            const x = L + speck(id, i, 11) * (R - L - 1);
            if (x < c.from || x > c.to)
                continue;
            const y = 247 + speck(id, i, 12) * (min(end, 306) - 250);
            if (!puddle[floor(y - 243) * (R - L) + floor(x) - L]) {
                p.rect(x - a * 3, y - a * 2, 1, 1, [220, 232, 255], 0.7 * (1 - a));
                p.rect(x + a * 3, y - a * 2, 1, 1, [220, 232, 255], 0.7 * (1 - a));
                continue;
            }
            const r = 1 + a * (5 + 5 * m.bass);
            for (let g = 0; g < 18; g++)
                p.set(x + cos(g * 0.35) * r, y + sin(g * 0.35) * r * 0.32, [220, 236, 255], (0.35 + 0.4 * m.bass) * (1 - a));
        }
    });
    // Close to: a dripping awning's end, and a sign's back.
    const { close, edge } = c;
    paint(close, poly([[edge.l - 8, T - 2], [edge.l + 86, T - 2], [edge.l + 62, T + 22], [edge.l - 8, T + 34]]), ramp('#c8483c'), { sh: 4, hi: 1 });
    for (let k = 0; k < 6; k++)
        close.rect(edge.l + 4 + k * 12, T + 32 - k * 2, 1, 6 + (k * 5) % 7, hex('#c8dcf0'));
    paint(close, box(round(edge.r - 58), B - 46, 70, 60), ramp('#4a5a7a'), { sh: 5, hi: 2 });
    for (let k = 0; k < 3; k++)
        paint(close, box(round(edge.r - 52 + k * 19), B - 40, 15, 30), ramp('#33405a'), { sh: 2, hi: 0 });
    plant(close, round(edge.r - 30), B - 44, 34, hex('#c87a4a'), hex('#4a8a5a'), 5);
}
// --- halfway up -----------------------------------------------------------------------------------------
/** A whale made of light: `k` of ten through a stroke of its tail. */
const WHALE = Array.from({ length: 10 }, (_, k) => {
    const a = (k / 10) * PI * 2;
    const [f, g] = [sin(a), sin(a - 0.9)];
    return ghostOf(blob([[62, 2], [56, -9], [34, -17], [4, -17], [-24, -9 + f * 2], [-48, -2 + f * 6], [-62, f * 10], [-48, 4 + f * 6], [-22, 9 + f * 2], [10, 16], [40, 14], [58, 9]])
        .or(blob([[-58, f * 9], [-70, g * 14 - 9], [-84, g * 17 - 13], [-76, g * 15 - 1], [-84, g * 17 + 9], [-68, g * 14 + 6]]))
        .or(blob([[24, 12], [16, 22 + g * 3], [2, 31 + g * 6], [6, 20 + g * 2], [12, 11]]))
        .or(poly([[-18, -9], [-30, -17], [-33, -7]])));
});
/** Lines along its throat, and an eye. */
const PLEATS = Array.from({ length: 5 }, (_, k) => k).flatMap((k) => Array.from({ length: 22 - k * 3 }, (_, i) => [54 - i * 2 - k * 2, 5 + k * 2 + round(sin(i * 0.12) * 3)]));
/** A dancer as tall as a house, all light: how far over (-2 to 2), how far down (0 to 2), and which way the arms go. */
const dancers = new Map();
function dancer(side, down, pose) {
    const key = (side + 2) * 100 + down * 10 + pose;
    let g = dancers.get(key);
    if (!g) {
        const [d, x] = [down * 2.5, side * 3];
        const hip = [x, -40 + d];
        const chest = [x * 1.7, -64 + d];
        const legs = [-1, 1].map((e) => limb([hip, [x * 0.5 + e * (7 + d), -21 + d * 0.6], [e * (6 + abs(side)), 0]], [4.6, 3.4, 2]));
        const [a, b] = [[[-15, -10, -19, -30], [15, -8, 21, -28]], [[-14, 6, -25, -6], [13, -12, 24, -26]], [[-13, -12, -24, -26], [14, 6, 25, -6]], [[-16, 2, -29, 1], [16, 2, 29, 1]]][pose];
        const arm = (q) => limb([[chest[0] + Math.sign(q[0]) * 5, chest[1]], [chest[0] + q[0], chest[1] + q[1]], [chest[0] + q[2] + side * 1.5, chest[1] + q[3]]], [2.6, 2.1, 1.5]);
        const hd = [chest[0] * 1.25, chest[1] - 14];
        const skirt = poly([[hip[0] - 5, hip[1] - 5], [hip[0] + 5, hip[1] - 5], [hip[0] + 15 - side * 3, hip[1] + 13], [hip[0] - 15 - side * 3, hip[1] + 13]]);
        const all = [limb([hip, [x * 1.4, -52 + d], chest], [5, 4, 5.6]), ...legs, arm(a), arm(b), skirt, ell(round(hd[0]), round(hd[1]), 7, 8), limb([[hd[0], hd[1] - 5], [hd[0] - 9 - side * 3, hd[1] - 1], [hd[0] - 15 - side * 6, hd[1] + 13]], [4.5, 3.6, 1.4])];
        dancers.set(key, (g = ghostOf(all.reduce((u, v) => u.or(v)))));
    }
    return g;
}
export function highrise(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const hours = {
        dawn: { sky: ['#4c5a9c', '#8a80bc', '#d898b0', '#ffc09c', '#ffe4bc'], amb: [226, 194, 202], fig: [248, 226, 226], rim: [255, 196, 150] },
        day: { sky: ['#3a86b4', '#6cb4cc', '#a8d8d4', '#e2eed0', '#fbf0c4'], amb: [244, 246, 232], fig: [252, 252, 244] },
        dusk: { sky: ['#241c5c', '#6a2c84', '#cc3e84', '#ff7458', '#ffc46a'], amb: [186, 134, 168], fig: [236, 198, 212], rim: [255, 120, 150], rimA: 0.75 },
        night: { sky: ['#05061c', '#0c0e36', '#1c1a58', '#38286e', '#5c3a7c'], amb: [104, 100, 164], fig: [208, 200, 236], rim: [90, 226, 255], rimA: 0.75 },
    };
    const h = daylight(c, hours[time]);
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[152, 284], [338, 285], [120, 286], [372, 286]];
    c.wall = [];
    c.gear = [304, 284];
    sky(c, L, T, R - L, 220 - T, { r: 11, hour: h, clouds: 0, stars: 0.9, arc: { x0: 120, x1: 372, hz: 168, top: 128 } });
    clouds(c, { cols: { dawn: ['#7c6ca4', '#d090ac', '#ffd4b4'], day: ['#8cb8c0', '#d0e4dc', '#fffdf0'], dusk: ['#4c2470', '#c03c7c', '#ff9468'], night: ['#0e0e34', '#221c54', '#4a3474'] }[time], cover: 0.4, to: 170, low: time !== 'day', size: 70, seed: 2501 });
    const haze = ({ dawn: hex('#f0b4b0'), day: hex('#c4e0d4'), dusk: hex('#e85c7c'), night: hex('#3a2a78') })[time];
    const deepest = ({ dawn: hex('#7c5c94'), day: hex('#5c98a4'), dusk: hex('#5c1c64'), night: hex('#160e44') })[time];
    const SLATE = tones('#1c2238', '#303c5a', '#4c5e80', '#7890ac', '#b4cad8');
    const PLUM = tones('#2c1e3a', '#4a3258', '#6e4e7a', '#9c7ca2', '#d0b4cc');
    const RUST = tones('#38262c', '#5e4044', '#8a625c', '#b88e7c', '#e4c4a8');
    const TEAL = tones('#122e38', '#1e4c58', '#36747c', '#6aa6a4', '#b2dccc');
    const walls = [SLATE, PLUM, TEAL, SLATE, RUST].map((v) => dye(v, h.amb));
    const GREEN = tones('#17402e', '#2a6644', '#4f9254', '#8cc068', '#d0e88c');
    const green = dye(GREEN, h.amb);
    const on = dark ? [255, 206, 128] : time === 'dawn' ? [255, 222, 170] : [226, 244, 236];
    const lit = { dawn: 0.32, day: 0.18, dusk: 0.56, night: 0.6 }[time];
    const PINK = hex('#ff4f9e');
    const CYAN = hex('#3fe0ff');
    const GOLD = hex('#ffc24a');
    const VIOLET = hex('#a86bff');
    const LIME = hex('#8dff7a');
    const HUES = [CYAN, PINK, GOLD, VIOLET, vivid(pal.accent, 0.62), LIME, vivid(pal.primary, 0.62)];
    const signs = c.is('signs');
    const CROWNS = ['flat', 'needle', 'slant', 'fork', 'dome', 'ring', 'flat', 'needle'];
    const put = (o) => spire(bg, { on, lit, haze, side: h.side, walls: walls[mod(o.kind ?? o.seed, 5)], ...o });
    // --- towers past counting ---
    for (let y = 150; y < B; y++) {
        const v = clamp((y - 176) / 170);
        bg.rect(L, y, R - L, 1, mix(haze, deepest, v * v * (3 - 2 * v)));
    }
    for (let r = 0; r < 2; r++)
        for (let k = 0, x = L - 8; x < R + 8; k++) {
            const id = 2600 + r * 200 + k;
            const w = 4 + r * 2 + speck(id, 1, 3) * 5;
            put({ x: round(x + w), w, w1: w * (0.4 + speck(id, 2, 3) * 0.5), top: round(130 - r * 14 - speck(id, 3, 3) ** 1.6 * 100), base: 262, mist: 0.86 - r * 0.14, seed: id, crown: CROWNS[id % 8] });
            x += w * 1.9 + 1 + speck(id, 4, 3) * 5;
        }
    within(c, (p, m) => {
        // The highs: the lamps on all those tips.
        twinkle(p, m, { from: c.from, to: c.to, y0: 24, y1: 170, n: 70, seed: 2610, span: [L, R] });
        for (let k = 0; k < 16; k++) {
            const x = L + ((k + 0.5) / 16) * (R - L);
            climb(p, m, { x: round(x + (speck(k, 1, 5) - 0.5) * 20), w: 3, base: 226, top: 90 - speck(k, 2, 5) * 40, cols: [HUES[k % 7], mix(HUES[k % 7], WHITE, 0.5)], k, n: 16, a: dark ? 0.62 : 0.28 });
        }
    });
    const thin = [
        { way: [[L - 10, 128], [240, 140], [R + 10, 122]], n: 26, speed: 0.016, size: [1, 1], seed: 31 },
        { way: [[R + 10, 176], [240, 184], [L - 10, 172]], n: 26, speed: 0.014, size: [1.1, 1.1], seed: 32 },
    ];
    within(c, (p, m) => traffic(p, c, m, thin, t, dark));
    distance(c, 0.04);
    // --- nearer: whole towns, stood on end ---
    const MID = [[-104, 20, 20, 0], [-40, 17, 54, 2], [22, 24, -30, 1], [92, 16, 66, 0], [150, 20, 26, 4], [208, 13, 92, 2], [292, 15, 74, 3], [346, 22, 14, 1], [410, 17, 62, 2], [470, 25, -30, 0], [538, 18, 44, 4], [600, 22, 10, 1]];
    const mids = [...MID];
    for (let x = 660, k = 0; x < R + 30; x += 58, k++)
        mids.push([x, 22, 10 + ((k * 37) % 60), k % 5]);
    for (let x = -160, k = 0; x > L - 30; x -= 58, k++)
        mids.push([x, 22, 16 + ((k * 41) % 60), k % 5]);
    for (const [k, [x, w, top, kind]] of mids.entries())
        put({ x, w, w1: w * (0.72 + speck(k, 1, 6) * 0.28), top: max(T - 4, top), base: 330, mist: 0.6, seed: 2700 + k * 3, kind, crown: top < 0 ? 'flat' : CROWNS[(k * 3) % 8], green: k % 3 === 0 ? green : undefined, trim: k % 4 === 1 ? HUES[k % 7] : undefined });
    // Streets between them, up in the air.
    const WALKS = [[-24, 6, 148], [44, 80, 118], [166, 280, 152], [366, 396, 108], [424, 450, 160], [494, 524, 130]];
    for (const [x0, x1, y] of WALKS)
        for (let x = x0; x < x1; x++)
            for (let j = 0; j < 6; j++)
                bg.set(x, y + j, mix(walls[0][j === 0 ? 4 : j < 3 ? (mod(x, 6) ? 1 : 3) : j === 5 ? 0 : 2], haze, 0.24));
    within(c, (p, m) => {
        // Lifts up the outsides, and people on the bridges.
        for (const [k, [x, w, top]] of MID.entries()) {
            if (x < c.from - 30 || x > c.to + 30)
                continue;
            const u = 0.5 + 0.5 * sin(m.clock * 0.22 + k * 1.9);
            const y = max(T, top) + 14 + u * 190;
            p.rect(x + w - 3, y, 4, 6, [255, 240, 196]);
            if (dark)
                glowAt(p, x + w - 1, y + 3, 9, 9, [255, 220, 150], 0.6);
        }
        for (const [x0, x1, y] of WALKS)
            for (let k = 0; k < (x1 - x0) / 9; k++) {
                const u = mod(k * 0.37 + m.clock * 0.02 * (k % 2 ? 1 : -1), 1);
                p.rect(x0 + 2 + u * (x1 - x0 - 4), y - 3, 1, 3, k % 3 ? t(hex('#e8dcd0')) : t(PINK));
            }
    });
    within(c, (p, m) => {
        for (const [k, [x, w, top]] of MID.entries())
            if (k % 2 === 0)
                climb(p, m, { x, w: w * 0.8, base: 250, top: max(8, top + 12), cols: [HUES[k % 7], mix(HUES[(k + 1) % 7], WHITE, 0.3)], k, n: 12, a: dark ? 0.8 : 0.34 });
    });
    within(c, (p, m) => {
        // The bass: the glow from streets nobody up here has ever seen.
        const v = m.on ? m.bass : 0.35;
        for (let k = 0; k < 6; k++)
            glowAt(p, -80 + k * 128, 256, 74, 40, HUES[[1, 2, 0, 4, 3, 1][k]], (dark ? 0.16 : 0.06) + (dark ? 0.44 : 0.2) * v);
    });
    const FAR = [[10, 40, 7, 1], [34, 70, 5, 3], [146, 60, 6, 0], [160, 96, 'HOME', 2], [286, 92, 6, 3], [340, 34, 8, 1], [352, 84, 'ORBIT', 0], [468, 24, 8, 2], [480, 76, 'NOVA', 5], [-46, 74, 7, 2], [540, 62, 6, 0], [212, 116, 5, 5], [404, 78, 5, 4]].map(([x, y, n, k], i) => ({ x, y, s: n, col: HUES[k], z: 1, k: i % 12 }));
    within(c, (p, m) => FAR.forEach((n) => neon(p, m, n, signs, t, dark ? 0.7 : 0.3)));
    distance(c, 0.09);
    // --- what's made of light ---
    c.touch.push({ id: 'whale', kind: 'poke', x: 130, y: 50, w: 170, h: 60, far: true });
    within(c, (p, m) => {
        // The whale: it goes round the towers all day and all night, and it is the bass. Touched, it sings.
        const s = m.since('whale');
        const u = mod(m.clock * 0.011 + 0.44, 1);
        const [x, y] = [c.L - 100 + u * (c.R - c.L + 200), 84 + sin(m.clock * 0.23) * 14 - (s < 5 ? sin((s / 5) * PI) * 16 : 0)];
        if (x < c.from - 100 || x > c.to + 100)
            return;
        const v = min(1, 0.6 + 0.55 * (m.on ? m.bass : 0.2));
        const k = floor(mod(m.on ? m.roll * 1.25 : m.clock * 1.4, 10));
        const col = [96, 206, 255];
        ghost(p, WHALE[k], x, y, col, v, m.clock, !dark);
        for (const [i, j] of PLEATS)
            p.set(x + i, y + j, WHITE, 0.4 * v);
        p.rect(x + 38, y - 3, 3, 2, WHITE);
        if (dark)
            glowAt(p, x, y, 96, 40, col, 0.14 + 0.32 * v * m.bass);
        if (s < 5)
            for (const e of [0, 0.7, 1.4])
                if (s > e)
                    for (let g = 0; g < 60; g++)
                        screen(p, x + 60 + cos(g * 0.105) * (s - e) * 34, y + sin(g * 0.105) * (s - e) * 22, [170, 236, 255], 0.8 * (1 - s / 5));
    });
    distance(c, 0.12);
    // --- across the street ---
    const FACES = [[-128, 38, 1], [-216, 44, 3], [592, 40, 2], [684, 46, 0], [782, 46, 4], [880, 46, 1], [978, 46, 2]];
    for (const [k, [x, w, kind]] of FACES.entries())
        if (x > L - 60 && x < R + 60)
            put({ x, w, w1: w, top: T - 6, base: max(400, min(B, 420)), mist: 0.32, seed: 2800 + k * 5, kind, crown: 'flat', green, trim: k % 2 ? CYAN : PINK });
    put({ x: 62, w: 22, w1: 20, top: 96, base: 400, mist: 0.36, seed: 2841, kind: 4, crown: 'flat', green });
    put({ x: 428, w: 25, w1: 23, top: 112, base: 400, mist: 0.36, seed: 2850, kind: 2, crown: 'flat', green });
    // Roof gardens on the lower two.
    for (const [x, y, w] of [[62, 96, 22], [428, 112, 25]]) {
        for (let i = -w - 2; i <= w + 2; i++)
            for (let j = 0; j < 4; j++)
                bg.set(x + i, y + j, walls[0][j ? 1 : 4]);
        for (const e of [-0.72, 0.74])
            leafy(bg, x + e * w, y, 21, green, h.side, 2860 + x + round(e * 9), { full: 0.7 });
    }
    /** A screen the size of a house. */
    const screens = [[-128, 76, 56, 38, 0], [592, 60, 58, 40, 1]];
    c.touch.push({ id: 'dancer', kind: 'poke', x: 398, y: 22, w: 62, h: 92, far: true });
    within(c, (p, m) => {
        for (const [cx, y, w, hh, k] of screens) {
            const x = cx - w / 2;
            if (x > c.to || x + w < c.from)
                continue;
            p.rect(x - 2, y - 2, w + 4, hh + 4, t(hex('#20243c')));
            p.rect(x, y, w, hh, [18, 14, 48]);
            if (k === 0) {
                // One's an old-fashioned equalizer.
                for (let i = 0; i < 9; i++)
                    for (let j = 0; j < bar(m, i, 9) * 11; j++)
                        p.rect(x + 3 + i * 6, y + hh - 4 - j * 3, 4, 2, j < 6 ? CYAN : j < 9 ? GOLD : PINK);
            }
            else {
                // The other shows the middle of the song, as a sun with rings.
                for (let r = 0; r < 4; r++)
                    for (let g = 0; g < 50; g++) {
                        const q = 4 + r * 5 * (0.6 + 0.6 * (m.on ? m.mids : 0.4));
                        const [a, b] = [cx + cos(g * 0.126) * q * 1.3, y + hh / 2 + sin(g * 0.126) * q];
                        if (a > x && a < x + w && b > y && b < y + hh)
                            p.set(a, b, HUES[r + 1], 0.9);
                    }
                p.circle(cx, y + hh / 2, 3, [255, 240, 200]);
            }
            glowAt(p, cx, y + hh / 2, w * 0.9, hh, k ? PINK : CYAN, (dark ? 0.3 : 0.12) + 0.2 * m.mids);
        }
        // The dancer on the roof: a move to each beat.
        const s = m.since('dancer');
        const [x, y] = [428, 110];
        const on = m.on || s < 4;
        const beat = m.on ? m.t : m.clock * 1.2;
        const g = dancer(on ? round(cos(PI * beat / m.pace) * 2) : round(sin(m.clock * 0.8)), on ? round((m.on ? m.dip : 0.5 + 0.5 * cos(beat * PI * 2)) * 2) : 0, s < 2 ? 0 : on ? mod(floor((beat + 0.5) / 2), 4) : 3);
        const v = 0.62 + 0.38 * (m.on ? m.energy : 0.2);
        ghost(p, g, x, y, PINK, v, m.clock, !dark, mod(floor((beat + 0.5) / 8), 2) === 1);
        for (let i = -13; i <= 13; i++)
            p.set(x + i, y + 1 + round(abs(i) / 9), [255, 190, 226], 0.8);
        if (dark)
            glowAt(p, x, y - 42, 46, 62, PINK, 0.14 + 0.24 * m.energy + 0.16 * m.pulse);
    });
    const boards = [
        { x: 28, y: 118, s: 6, col: GOLD, z: 1, k: 2 }, { x: 456, y: 130, s: 7, col: CYAN, z: 1, k: 9 }, { x: 50, y: 108, s: 'SKY', col: PINK, z: 1, k: 4 }, { x: 404, y: 126, s: 'LUCKY', col: LIME, z: 1, k: 7 },
        { x: -88, y: 40, s: 8, col: VIOLET, z: 2, k: 0 }, { x: 534, y: 30, s: 8, col: GOLD, z: 2, k: 11 }, { x: -122, y: 150, s: 'HOTEL', col: CYAN, z: 2, k: 1 }, { x: 568, y: 146, s: 'RADIO', col: PINK, z: 2, k: 10 },
    ];
    c.touch.push({ id: 'signs', kind: 'flip', x: 26, y: 106, w: 60, h: 60, far: true }, { id: 'signs', kind: 'flip', x: 402, y: 124, w: 70, h: 60, far: true });
    within(c, (p, m) => {
        for (const n of boards)
            if (n.x < c.to + 40 && n.x > c.from - 60)
                neon(p, m, n, signs, t, dark ? 0.9 : 0.4);
    });
    const LANES = [
        { way: [[L - 30, 176], [240, 190], [R + 30, 170]], n: 13, speed: 0.032, size: [5, 5], seed: 41 },
        { way: [[R + 30, 206], [240, 212], [L - 30, 202]], n: 13, speed: 0.03, size: [6, 6], seed: 42 },
        { way: [[250, 172], [240, 210], [150, 340]], n: 9, speed: 0.05, size: [1.5, 11], seed: 43, bunch: 1.5 },
        { way: [[330, 340], [262, 214], [254, 172]], n: 9, speed: 0.05, size: [11, 1.5], seed: 44, bunch: 0.7 },
    ];
    distance(c, 0.2);
    c.liveBg.push((p, m) => traffic(p, c, m, LANES, t, dark));
    c.touch.push({ id: 'koi', kind: 'poke', x: 150, y: 150, w: 180, h: 60, far: true });
    c.liveBg.push((p, m) => {
        // A shoal of koi, nearer, between us and the towers: the middle of the song.
        const s = m.since('koi');
        const v = min(1, 0.62 + 0.45 * (m.on ? m.mids : 0.3));
        for (let k = 0; k < 5; k++) {
            const a = m.clock * 0.16 + k * 1.27 + (s < 4 ? (1 - (1 - s / 4) ** 2) * PI * 2 : 0);
            const [x, y] = [238 + cos(a) * (92 + k * 9), 158 + sin(a) * 26 + sin(m.clock * 0.7 + k * 2) * 6];
            ghost(p, KOI[floor(mod((m.on ? m.roll * 4 : m.clock * 5) + k * 3, 8))], x, y, k % 2 ? [255, 236, 226] : [255, 122, 74], v, m.clock + k, !dark, sin(a) > 0);
            if (dark)
                glowAt(p, x, y, 34, 18, [255, 130, 80], 0.3 * v);
        }
    });
    c.rate = 0.3;
    // --- the ledge ---
    const D = { y0: 234, y1: 295, half: 216, hz: 160, cols: tones('#38364e', '#56546c', '#77758a', '#9c9aaa', '#c4c2cc'), trim: mix(pal.accent, hex('#c04a7a'), 0.4), seed: 2900, way: [260, 286], thick: 10 };
    D.plate = (u, v, x, y) => {
        // Old boards laid over the concrete in the middle, and a rug somebody's given.
        if (abs(u) < 62 && v > 47 && v < 73) {
            const e = min(62 - abs(u), (v - 47) * 2.2, (73 - v) * 2.2);
            const a = ramp(mix(pal.primary, hex('#8a3a4a'), 0.45));
            const b = ramp(mix(pal.accent, hex('#e0b060'), 0.5));
            if (e < 3)
                return b[2];
            if (e < 6)
                return a[1];
            const d = mod(abs(u) * 0.5 + abs(v - 60) * 2.2, 16);
            return tone([a[1], a[2], a[3]], 0.5 + (speck(x, y, 7) - 0.5) * 0.5, x, y).map((q, i) => (d < 3 ? mix(a[2], b[3], 0.7)[i] : q));
        }
        return null;
    };
    deck(c, D);
    const metal = hex('#8a90a8');
    railing(fg, 112, 370, 237, 18, metal, [120, 220, 240], 32);
    for (const [a, b] of [[L, 30], [450, R]])
        railing(fg, a, b, 262, 14, metal, [120, 220, 240], 30);
    // A market stall on the left: dumplings, fruit, batteries.
    const [sx, sw] = [6, 92];
    shadow(fg, sx + sw / 2, 266, 52, 0.32);
    for (const x of [sx + 2, sx + sw - 5])
        fg.rect(x, 190, 3, 74, ramp('#9a6a4a')[2]);
    paint(fg, box(sx, 234, sw, 30), ramp('#b0704a'), { sh: 4, hi: 1 });
    for (let x = sx + 8; x < sx + sw; x += 11)
        fg.rect(x, 236, 1, 27, ramp('#b0704a')[1]);
    bigText(fg, sx + 45, 243, 'DUMPLINGS', hex('#ffe6b0'), 1);
    for (let k = 0; k < 4; k++)
        glyph(fg, sx + 49 + k * 7, 252, 70 + k, hex('#ffe6b0'));
    c.lights.push({ x: sx + sw / 2, y: 240, rx: 90, ry: 60, col: [255, 190, 110], a: dark ? 1.3 : 0.35 });
    const FRUIT = ['#f08a3a', '#e0483a', '#8ac04a', '#f0d04a', '#b04a8a'].map(hex);
    for (let k = 0; k < 3; k++) {
        paint(fg, poly([[sx + 34 + k * 19, 226], [sx + 51 + k * 19, 226], [sx + 49 + k * 19, 234], [sx + 36 + k * 19, 234]]), ramp('#7a5a3c'), { sh: 1, hi: 1 });
        for (let i = 0; i < 9; i++)
            paint(fg, ell(sx + 37 + k * 19 + (i % 5) * 3, 225 - floor(i / 5) * 3, 2, 2), ramp(FRUIT[(k * 2 + (i % 3 ? 0 : 1)) % 5]), { sh: 1, hi: 1, line: false });
    }
    // Its awning, striped, with bulbs under it.
    const STRIPES = [ramp(mix(pal.accent, hex('#e04a5a'), 0.4)), ramp('#f4e8d4')];
    for (let x = sx - 6; x < sx + sw + 6; x++) {
        const k = floor((x - sx + 6) / 11);
        const drop = 3 - abs(mod(x - sx + 6, 11) - 5) * 0.6;
        for (let j = 0; j < 15 + drop; j++)
            fg.set(x + (j < 13 ? round((13 - j) * 0.3) : 0), 180 + j, STRIPES[k & 1][j < 2 ? 3 : j > 12 ? 1 : 2]);
    }
    c.touch.push({ id: 'stall', kind: 'poke', x: sx, y: 180, w: sw, h: 60 });
    const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
    c.live.push((p, m) => {
        // The stallholder is behind it; so everything on it goes in front.
        const s = m.since('stall');
        extra(p, sx + 20, 246, { top: '#e8c04a', bottom: '#5a4a6a', skin: '#8d5636', hair: '#e8e2f0', hairStyle: 'bun', arms: s < 2 ? 'up' : m.energy > 0.6 ? 'one' : 'fold', shade }, m.t, 0.5 * m.energy, m.pace);
        const warm = (v) => (dark ? mix(t(hex(v)), hex(v), 0.7) : t(hex(v)));
        p.rect(sx + 2, 234, 32, 4, warm('#d08a5c'));
        p.rect(sx + 2, 238, 32, 10, warm('#b0704a'));
        for (let k = 0; k < 2; k++) {
            const y = 228 - k * 6 - (s < 2 ? round(sin((s / 2) * PI) * 7 * (k + 1)) : 0);
            paint(p, box(sx + 6, y, 19, 6), ramp(warm('#d8b070')), { sh: 1, hi: 1 });
        }
        steam(p, sx + 14, 216, m, 0.5 + 0.3 * m.bass);
        for (let k = 0; k < 6; k++) {
            const x = sx + 8 + k * 15;
            const v = m.on ? 0.4 + 0.6 * bar(m, k * 2, 12) : 0.6;
            p.rect(x, 198, 3, 4, mix([200, 130, 80], [255, 246, 200], v));
            glowAt(p, x + 1, 200, 13, 13, [255, 196, 110], (dark ? 0.8 : 0.35) * v);
        }
    });
    // On the right, the garden: beds, a tree, tomatoes, a glasshouse no bigger than a wardrobe.
    shadow(fg, 432, 264, 40, 0.3);
    leafy(fg, 412, 250, 66, GREEN, h.side, 2950, { full: 0.7, tall: 0.74 });
    for (let k = 0; k < 7; k++)
        paint(fg, ell(396 + ((k * 17) % 36), 196 + ((k * 11) % 22), 2, 2), ramp('#ffb03a'), { sh: 1, hi: 1, line: false });
    growing(c, () => {
        const q = rng(c.seed + 8);
        for (let k = 0; k < 16; k++)
            tuft(fg, 396 + q() * 76, 252, 0.5 + q() * 0.3, GREEN, q, 11);
    });
    for (const [x, y] of [[440, 238], [452, 232], [464, 240]]) {
        fg.line(x, 252, x, y - 4, hex('#a88a5a'));
        for (let k = 0; k < 8; k++)
            paint(fg, ell(x - 3 + ((k * 5) % 8), y + ((k * 7) % 14), 2, 2), ramp(k % 3 ? '#4f9254' : '#e8483a'), { sh: 1, hi: 1, line: false });
    }
    paint(fg, box(388, 251, 90, 13), ramp('#8a6a50'), { sh: 3, hi: 2 });
    for (let x = 402; x < 476; x += 15)
        fg.rect(x, 252, 1, 11, ramp('#8a6a50')[1]);
    const glass = c.is('glasshouse', dark);
    c.touch.push({ id: 'glasshouse', kind: 'flip', x: 496, y: 200, w: 56, h: 64 });
    shadow(fg, 524, 264, 32, 0.3);
    paint(fg, box(498, 250, 52, 14), ramp('#a88a6a'), { sh: 3, hi: 1 });
    for (let y = 206; y < 250; y++)
        for (let x = 498; x < 550; x++) {
            const half = y < 220 ? 26 * ((y - 204) / 16) : 26;
            if (abs(x - 524) > half)
                continue;
            const frame = abs(x - 524) > half - 1.5 || mod(x - 498, 13) === 0 || y === 220 || y === 235;
            fg.set(x, y, frame ? hex('#d8e4e0') : mix(glass ? hex('#a04a9a') : hex('#4a7a7c'), WHITE, mod(x + y, 26) < 4 ? 0.3 : 0));
        }
    for (let k = 0; k < 15; k++)
        paint(fg, ell(503 + ((k * 13) % 43), 247 - ((k * 7) % 17), 3, 3), ramp(k % 4 ? '#5cab5a' : '#e87aa0'), { sh: 1, hi: 1, line: false });
    if (glass) {
        c.lights.push({ x: 524, y: 236, rx: 70, ry: 50, col: [255, 130, 230], a: 0.9 });
        c.live.push((p, m) => glowAt(p, 524, 230, 46, 40, [255, 110, 220], (dark ? 0.4 : 0.22) + 0.3 * m.mids));
    }
    // The way in, on the far left: a door in the tower's side, with somebody's washing out.
    shadow(fg, -80, 266, 30, 0.3);
    paint(fg, box(-108, 176, 56, 88), ramp('#5a5878'), { sh: 5, hi: 2 });
    paint(fg, box(-96, 192, 32, 72), ramp(mix(pal.secondary, hex('#7a4a5a'), 0.5)), { sh: 3, hi: 1 });
    fg.rect(-90, 200, 20, 18, hex('#ffd890'));
    c.emit.push((p) => p.vgrad(-90, 200, 20, 18, [255, 226, 160], [240, 150, 90]));
    bigText(fg, -98, 181, 'LEVEL 212', hex('#e8e4f4'), 1);
    c.lights.push({ x: -80, y: 236, rx: 60, ry: 60, col: [255, 200, 130], a: dark ? 1 : 0.3 });
    const WASH = ['#e8e4f0', '#e2574a', '#4a86c8', '#f0c04a', '#5fae8a'].map(hex);
    c.live.push((p, m) => {
        const line = (x) => 186 + 7 * sin(((x + 50) / 56) * PI);
        for (let x = -50; x < 6; x++)
            p.set(x, line(x), t(INK), 0.8);
        for (let k = 0; k < 4; k++) {
            const x = -45 + k * 13;
            const y = round(line(x + 4)) + 1;
            const sw2 = sin(m.clock * 1.4 + k) * 1.6 + (m.on ? cos(PI * (m.t + k)) * m.energy : 0);
            const r = ramp(t(WASH[(k * 2) % 5]));
            const tall = [17, 12, 21, 14][k];
            for (let j = 0; j < tall; j++)
                for (let i = 0; i < (k === 1 ? 7 : 10); i++) {
                    if (k === 0 && j > 5 && (i < 2 || i > 7))
                        continue;
                    if (k === 2 && j > 7 && i > 3 && i < 6)
                        continue;
                    p.set(x + i + (sw2 * j) / tall, y + j, r[i > 7 || j > tall - 2 ? 1 : i < 1 ? 3 : 2]);
                }
        }
    });
    // On the far right, a water tank with a mural, and an aerial.
    if (R > 560) {
        shadow(fg, 594, 266, 26, 0.3);
        for (const e of [-18, 16])
            fg.rect(594 + e, 238, 3, 27, hex('#6a6c86'));
        paint(fg, box(570, 188, 49, 52), ramp(mix(hex('#c8ccd8'), pal.primary, 0.2)), { sh: 7, hi: 3 });
        paint(fg, blob([[568, 189], [576, 180], [594, 176], [612, 180], [621, 189]]), ramp('#8a90a8'), { sh: 3, hi: 1 });
        paint(fg, ell(594, 214, 14, 14), ramp(pal.accent), { sh: 0, hi: 0, line: false });
        paint(fg, poly([[582, 220], [590, 208], [596, 215], [600, 211], [607, 221]]), ramp('#f4ecdc'), { sh: 1, hi: 0, line: false });
    }
    const aerial = [486, 262];
    fg.line(aerial[0], aerial[1], aerial[0], 150, metal);
    for (const [y, w] of [[156, 9], [164, 13], [172, 7]])
        fg.rect(aerial[0] - w, y, w * 2 + 1, 1, metal);
    c.live.push((p, m) => {
        const v = m.on ? m.pulse : max(0, sin(m.clock * 2)) ** 3;
        p.rect(aerial[0] - 1, 147, 3, 3, mix([120, 50, 60], [255, 100, 90], v));
        glowAt(p, aerial[0], 148, 13, 13, [255, 80, 80], v * 0.8);
    });
    // Somebody writing a program on a crate; somebody watching the whale go by; a parcel, delivered.
    for (const [x, y, w, hh, col] of [[330, 251, 22, 11, '#d8a23a'], [100, 256, 18, 12, '#4a86a8']]) {
        shadow(fg, x + w / 2, y, w * 0.6, 0.28);
        paint(fg, box(x, y - hh, w, hh), ramp(col), { sh: 2, hi: 1 });
    }
    c.touch.push({ id: 'drone', kind: 'poke', x: 180, y: 196, w: 60, h: 40 });
    c.live.push((p, m) => {
        extra(p, 338, 249, { top: '#3a3a5a', bottom: '#2a2a44', skin: '#eec1a0', hair: '#3fe0c0', hairStyle: 'long', arms: 'glass', shade }, m.t, 0.4 * m.energy, m.pace);
        paint(p, poly([[330, 230], [345, 230], [347, 239], [328, 239]]), ramp(t(hex('#4a4e6a'))), { sh: 1, hi: 1 });
        glowAt(p, 338, 226, 15, 13, CYAN, 0.35 + 0.3 * m.highs);
        extra(p, 144, 250, { top: '#e2574a', bottom: '#4a5a7a', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'bun', arms: m.energy > 0.55 ? 'up' : 'one', shade }, m.t + 1, 0.6 * m.energy, m.pace);
        const s = passing(m, 'drone', 33, 14, 11);
        if (s >= 14)
            return;
        const near = sin((s / 14) * PI) ** 0.6;
        const x = 210 + (s < 7 ? -1 : 1) * (1 - near) * 330;
        const y = 216 - (1 - near) * 150 + sin(m.clock * 3) * 1.5;
        const body = ramp(t(hex('#e4e6ee')));
        paint(p, blob([[x - 9, y], [x - 6, y - 6], [x + 6, y - 6], [x + 9, y], [x + 5, y + 4], [x - 5, y + 4]]), body, { sh: 2, hi: 1 });
        for (const e of [-14, 14]) {
            p.line(x + e * 0.5, y - 3, x + e, y - 7, t(INK));
            p.rect(x + e - 6 + (floor(m.clock * 20) % 2) * 2, y - 8, 10, 1, WHITE, 0.6);
        }
        p.rect(x - 2, y - 2, 4, 2, LIME);
        if (s < 7.4)
            paint(p, box(round(x - 6), round(y + 5), 12, 9), ramp(t(hex('#c8955a'))), { sh: 2, hi: 1 });
        glowAt(p, x, y, 18, 12, LIME, 0.35);
    });
    c.live.push(edgeLight(c, D, mix(PINK, vivid(pal.accent, 0.66), 0.4), dark ? 1 : 0.55));
    // Bulbs strung over it all, from the stall to the tree.
    const bulbs = c.is('bulbs');
    c.touch.push({ id: 'bulbs', kind: 'flip', x: 110, y: 180, w: 270, h: 24 });
    for (const x of [106, 376])
        fg.rect(x, 176, 2, 76, hex('#6a6c86'));
    const strung = [...wire(fg, [107, 178], [242, 180], 6, 13), ...wire(fg, [242, 180], [377, 178], 6, 13)];
    fg.rect(241, 178, 2, 3, INK);
    c.live.push((p, m) => strung.forEach(([x, y], k) => {
        const v = !bulbs ? 0 : m.on ? 0.35 + 0.65 * (mod(k + m.near, 2) ? m.dip : m.highs) : 0.6;
        p.rect(x - 1, y, 3, 3, bulbs ? mix([170, 110, 80], [255, 240, 190], v) : t(hex('#8a8494')));
        if (bulbs)
            glowAt(p, x, y + 1, 13, 13, [255, 200, 120], (dark ? 0.7 : 0.35) * (0.4 + 0.6 * v));
    }));
    // Close to: leaves in a tin, and a cable with a bird's nest of others.
    const { close, edge } = c;
    plant(close, round(edge.l + 34), B + 2, 74, hex('#c8583c'), hex('#4f9a5c'), 3);
    plant(close, round(edge.l + 78), B + 6, 40, hex('#4a7ab0'), hex('#8ab04a'), 4);
    paint(close, limb([[edge.r - 2, B - 90], [edge.r - 26, B - 48], [edge.r - 70, B - 26], [edge.r - 96, B + 4]], [3, 3, 3, 3]), ramp('#4a4e6a'), { sh: 2, hi: 1 });
    paint(close, box(round(edge.r - 48), B - 34, 54, 44), ramp('#6a6e8e'), { sh: 5, hi: 2 });
    for (let k = 0; k < 4; k++)
        close.rect(edge.r - 40 + k * 10, B - 26, 5, 5, HUES[k]);
}
