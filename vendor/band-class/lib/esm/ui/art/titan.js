/**
 * Band Class art — Titan, some way into the future: a city on the clouds of
 * Saturn's biggest moon, white towers and gardens under glass, with Saturn
 * coming up behind it, as big as the sky will hold. (Its haze would hide
 * everything from below, so they've built above it. Saturn never moves from
 * there; it goes through its hours instead.)
 */
import { hex, mix, rng } from '../pixel';
import { bayer, noise, rough, screen, speck, tone, vivid } from './canvas';
import { deck, edgeLight, globe, mast, railing, spire, traffic, twinkle } from './future';
import { bar } from './lights';
import { dye, leafy, tinter, tones } from './land';
import { daylight, isDark, sky } from './scenery';
import { blob, box, distance, ell, extra, glowAt, limb, mod, paint, passing, poly, ramp, shadow, stands, within } from './stage';
import { billows } from './worlds';
const { abs, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math;
/** Where Saturn is, how its rings lean, and how far open they are to us. */
const SATURN = { x: 292, y: 146, r: 142, lean: 0.56, flat: 0.25 };
/** How much there is of Saturn's rings, `q` of its radius out: the C ring, the B, a gap, the A with a hair of a gap in it. */
const ringAt = (q) => (q < 1.24 || q > 2.27 ? 0 : q < 1.52 ? 0.3 + 0.12 * sin(q * 90) : q < 1.95 ? 0.86 + 0.14 * sin(q * 70) * sin(q * 31) : q < 2.02 ? 0.05 : abs(q - 2.21) < 0.008 ? 0.1 : 0.64 + 0.08 * sin(q * 110));
function saturn(c, o) {
    const { bg, L, R, T } = c;
    const { x: X, y: Y, r, lean, flat } = SATURN;
    const [cl, sl] = [cos(lean), sin(lean)];
    const FACE = tones('#b08a62', '#c9a678', '#dcbf92', '#ead4ac', '#f5e6c6', '#fdf4de');
    const RING = tones('#7a6a62', '#a8947e', '#d0bc9e', '#efe2c8', '#fbf4e2');
    const len = hypot(...o.sun);
    const [sx, sz] = [o.sun[0] / len, o.sun[2] / len];
    const rings = (front) => {
        for (let y = T; y < 200; y++)
            for (let x = max(L, floor(X - r * 2.3)); x < min(R, X + r * 2.3); x++) {
                const [dx, dy] = [x - X, y - Y];
                const u = dx * cl + dy * sl;
                // (How near to us it is: we see them from above, so the near side crosses its face.)
                const w = -(dy * cl - dx * sl) / flat;
                if (w > 0 !== front)
                    continue;
                const q = hypot(u, w) / r;
                const a = ringAt(q);
                if (!a)
                    continue;
                // Saturn's own shadow lies across them, away from the sun.
                const away = -(u * sx + w * sz);
                const shade = away > 0 && abs(u * sz - w * sx) < r;
                const col = tone(RING, 0.16 + a * 0.72 + (speck(floor(q * 110), 1, 3) - 0.5) * 0.22, x, y);
                if (a > bayer(x, y) * 0.4)
                    bg.set(x, y, mix(mix(col, o.dark, shade ? 0.82 : 0), o.sky(y), o.veil), min(1, 0.3 + a * 0.7));
            }
    };
    rings(false);
    globe(bg, c, {
        x: X, y: Y, r, sun: o.sun, air: o.air, halo: 10, dark: mix(o.dark, o.sky(120), o.veil),
        at: (_x, y) => y < 200,
        face: (u, v, x, y) => {
            const lat = v * cl - u * sl * 0.8;
            const wave = noise(u * 7, lat * 12, 21) * 0.05;
            const belt = noise(3, lat * 9 + wave * 3, 22) * 0.55 + noise(5, lat * 26 + wave * 5, 23) * 0.3 + noise(8, lat * 60, 24) * 0.15;
            // The rings' shadow on it: two thin hoops.
            const hoop = abs(lat - 0.02 - u * u * 0.05) < 0.016 || abs(lat - 0.07 - u * u * 0.05) < 0.022 ? -0.28 : 0;
            return mix(tone(FACE, 0.08 + belt * 1.05 + hoop, x, y), o.sky(y), o.veil);
        },
    });
    rings(true);
}
export function titan(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const hours = {
        dawn: { sky: ['#3a3f8c', '#6a62b4', '#a884c4', '#e8a4b8', '#ffc4a0', '#ffe6bc'], amb: [244, 214, 206], fig: [255, 238, 230], rim: [255, 214, 160], rimA: 0.5, sun: [255, 226, 180] },
        day: { sky: ['#2c62b4', '#4c8cd0', '#80b4e0', '#b8d4e4', '#f0dcc0', '#ffe8b4'], amb: [255, 250, 238], fig: [255, 252, 246], rim: [255, 244, 210], rimA: 0.4, sun: [255, 246, 214] },
        dusk: { sky: ['#1e1c5c', '#4a2f86', '#9a4a98', '#e06a88', '#ff9a6c', '#ffcf86'], amb: [228, 176, 176], fig: [248, 216, 212], rim: [255, 176, 110], sun: [255, 190, 120] },
        night: { sky: ['#070a28', '#10164a', '#242a72', '#423e8c', '#6e5490', '#a8728a'], amb: [146, 142, 190], fig: [212, 206, 232], rim: [255, 232, 186], rimA: 0.65, side: 1, sun: [250, 230, 190] },
    };
    const h = daylight(c, hours[time]);
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[150, 282], [336, 284], [96, 284], [396, 284]];
    c.wall = [];
    c.gear = [304, 283];
    const HZ = 176;
    sky(c, L, T, R - L, HZ + 16 - T, { r: 5, hour: h, clouds: 0, stars: 1.6, arc: { x0: -40, x1: 330, hz: HZ, top: 138 } });
    c.heaven.own = { glow: [255, 226, 170], face: [255, 252, 238] };
    c.heaven.moonless = true;
    // Up here there are stars whatever the hour.
    const q = rng(c.seed + 12);
    for (let k = 0; k < (R - L) * 0.7; k++) {
        const v = q() ** 1.5;
        bg.set(L + q() * (R - L), T + v * (118 - T), k % 6 ? [236, 236, 255] : [255, 226, 186], (1 - v) * (time === 'day' ? 0.4 : 0.9) * (0.3 + 0.7 * q()));
    }
    const skyAt = (y) => {
        const k = max(0, min(4.999, ((y - T) / (HZ + 16 - T)) * 5));
        return mix(hex(h.sky[floor(k)]), hex(h.sky[floor(k) + 1]), k - floor(k));
    };
    saturn(c, {
        sun: { dawn: [-0.75, -0.3, 0.62], day: [-0.42, -0.5, 0.8], dusk: [0.8, -0.05, 0.6], night: [0.1, -0.12, 1] }[time],
        air: [255, 232, 190], dark: { dawn: [86, 66, 120], day: [66, 96, 150], dusk: [60, 30, 86], night: [14, 14, 48] }[time],
        veil: { dawn: 0.16, day: 0.24, dusk: 0.1, night: 0.02 }[time], sky: skyAt,
    });
    // Other moons, each with the sun on the same side.
    const from = time === 'dusk' ? 1 : time === 'night' ? 0 : -1;
    for (const [x, y, r] of [[34, 92, 6], [78, 128, 3], [-58, 60, 4], [520, 38, 5], [476, 84, 2]])
        for (let j = -r; j <= r; j++)
            for (let i = -r; i <= r; i++)
                if (i * i + j * j <= r * r + 1 && (from === 0 || i * from > (r - abs(j)) * -0.1))
                    bg.set(x + i, y + j, tone(tones('#b8aca8', '#dcd0c8', '#f8f2e8'), 0.6 - j / r / 4 + (speck(i, j, x) - 0.5) * 0.5, x + i, y + j));
    c.touch.push({ id: 'beacons', kind: 'flip', x: 98, y: 178, w: 24, h: 66 }, { id: 'beacons', kind: 'flip', x: 358, y: 178, w: 24, h: 66 });
    c.touch.push({ id: 'saturn', kind: 'poke', x: SATURN.x - 80, y: 10, w: 190, h: 130, far: true });
    within(c, (p, m) => {
        // The rings are strings: the bass on the inmost, the highs on the last, and light runs along each as it sounds.
        const s = m.since('saturn');
        const { x: X, y: Y, r, lean, flat } = SATURN;
        const [cl, sl] = [cos(lean), sin(lean)];
        for (let k = 0; k < 12; k++) {
            const v = s < 3 ? max(0, 1 - abs(s * 6 - k) / 3) : m.on ? bar(m, k, 12) : 0.16;
            if (v < 0.08)
                continue;
            const rr = r * (1.28 + k * 0.088);
            const col = mix([255, 236, 190], vivid(k % 2 ? pal.accent : pal.primary, 0.72), 0.5);
            const n = 420;
            for (let i = 0; i < n; i++) {
                const a = (i / n) * PI * 2;
                const [u, w] = [cos(a) * rr, sin(a) * rr * flat];
                const y = Y + u * sl - w * cl;
                if (y > HZ + 6 || y < T)
                    continue;
                const x = X + u * cl + w * sl;
                if (x < c.from || x > c.to || (w < 0 && hypot(x - X, y - Y) < r))
                    continue;
                const b = v * (0.2 + 0.8 * max(0, cos(a * 2 - m.clock * (0.5 + k * 0.04) - k * 0.8)) ** 5);
                if (b > 0.07)
                    screen(p, x, y, col, b);
            }
        }
        // And lights round its pole, with the middle of the song.
        const v = m.on ? 0.2 + 0.8 * m.mids : 0.3;
        for (let i = -46; i <= 46; i++) {
            const a = -PI / 2 + lean * 0.55 + i * 0.0125;
            const [x, y] = [X + cos(a) * (r - 7), Y + sin(a) * (r - 7)];
            const tall = 5 + 12 * v * (0.6 + 0.4 * sin(i * 0.5 + m.clock * 1.6));
            for (let j = 0; j < tall; j++)
                screen(p, x + cos(a) * j, y + sin(a) * j, j < tall * 0.5 ? [110, 255, 200] : [170, 140, 255], v * (0.62 - (0.6 * j) / tall) * (1 - abs(i) / 50));
        }
        twinkle(p, m, { from: c.from, to: c.to, y0: T + 4, y1: 100, n: 60, seed: 31, span: [L, R], at: (x, y) => hypot(x - X, y - Y) > r + 8 });
    });
    distance(c, 0.02);
    // --- the clouds, out to the edge of the world ---
    const far = mix(hex(h.sky[5]), hex(h.sky[4]), 0.4);
    const CLOUD = {
        dawn: tones('#a86a9a', '#d088a4', '#f0a8a8', '#ffc8ac', '#ffe2c0', '#fff6e2'), day: tones('#c8925a', '#e2b074', '#f4cc92', '#fde0b0', '#fff0ce', '#fffaea'),
        dusk: tones('#6a3478', '#a04684', '#d86684', '#f88e72', '#ffb87c', '#ffe0a8'), night: tones('#26265e', '#3c3878', '#5a4c8c', '#82689c', '#b490ac', '#e6c4bc'),
    };
    const side = h.side;
    billows(bg, c, { y0: HZ - 2, y1: HZ + 16, size: [5, 11], cols: CLOUD[time], side, seed: 50, haze: far, mist: 0.6 });
    distance(c, 0.04);
    // --- the city, all along it ---
    const PALE = tones('#7c7c9c', '#a8a6bc', '#d4d0d8', '#f4efea', '#fffdf6');
    const GREEN = tones('#2c5a3c', '#44804a', '#6ca65c', '#a0cc78');
    const LIT = [255, 220, 150];
    const haze = mix(CLOUD[time][4], far, 0.3);
    const trims = [vivid(pal.accent, 0.66), [120, 236, 240], vivid(pal.primary, 0.66), [255, 206, 110]];
    const cityLights = [];
    const quarter = (o) => {
        const walls = dye(PALE, h.amb, haze, o.far);
        const green = dye(GREEN, h.amb, haze, o.far * 0.8);
        for (let k = 0; k < o.n; k++) {
            const x = L - 10 + ((k + speck(k, 1, o.seed) * 0.8) / o.n) * (R - L + 20);
            const tall = (o.low + (o.high - o.low) * speck(k, 2, o.seed) ** 1.6) * o.peak(x);
            if (tall < 5)
                continue;
            const w = o.w * (0.6 + speck(k, 3, o.seed) * 0.8);
            const crown = ['dome', 'needle', 'dome', 'ring', 'slant', 'flat', 'needle'][floor(speck(k, 4, o.seed) * 7)];
            spire(bg, { x: round(x), w, w1: w * (0.4 + 0.5 * speck(k, 5, o.seed)), top: round(o.base - tall), base: o.base + 8, walls, on: LIT, lit: dark ? 0.55 : time === 'dawn' ? 0.16 : 0.05, haze, mist: 0.55, side, seed: o.seed * 40 + k, crown, trim: dark && k % 3 === 0 ? trims[k % 4] : undefined, green: k % 2 ? green : undefined });
            for (let j = 0; j < tall / 7; j++)
                cityLights.push([x + (speck(k, j, 61) - 0.5) * w, o.base - 4 - j * 7, x]);
            // Some have a garden under a bubble at their foot.
            if (k % 5 === 2) {
                const g = w * 1.7;
                for (let j = 0; j < g; j++)
                    for (let i = -round(sqrt(g * g - j * j)); i <= sqrt(g * g - j * j); i++) {
                        const rim = hypot(i, j) > g - 1.2;
                        const [px, py] = [round(x + w * 1.5 + i), round(o.base + 3 - j)];
                        if (rim)
                            bg.set(px, py, mix([214, 246, 255], haze, o.far), 0.9);
                        else if (j < g * (0.35 + 0.3 * noise(px / 3, 1, o.seed)))
                            bg.set(px, py, tone(green, 0.5 + (speck(px, py, 4) - 0.4) * 0.8, px, py));
                        else
                            bg.set(px, py, [200, 240, 255], 0.22);
                    }
            }
        }
    };
    quarter({ base: HZ + 12, low: 10, high: 46, w: 4, far: 0.42, n: round((R - L) / 11), seed: 70, peak: (x) => 0.55 + 0.6 * noise(x / 60, 1, 71) });
    billows(bg, c, { y0: HZ + 14, y1: HZ + 19, size: [8, 9], cols: CLOUD[time], side, seed: 52, haze: far, mist: 0.4 });
    // Towns under balloons, over it.
    const metal = dye(PALE, h.amb, far, 0.16);
    const lampOn = c.is('beacons', time !== 'day');
    const lamps = [];
    const station = (x, y, s, col) => {
        const env = ell(x, y - 30 * s, 30 * s, 13 * s);
        const [skin] = dye([col], h.amb, far, 0.12);
        paint(bg, env, ramp(skin), { sh: round(5 * s), hi: round(2 * s), dx: -side * 0.4, dy: 0.9, line: false });
        for (let k = -2; k <= 2; k++)
            for (let j = -13 * s; j < 13 * s; j++)
                bg.set(x + k * 11 * s * sqrt(max(0, 1 - (j / (13 * s)) ** 2)), y - 30 * s + j, ramp(skin)[k % 2 ? 4 : 1], 0.8);
        for (let k = -3; k <= 3; k++)
            bg.line(x + k * 8 * s, y - 30 * s + sqrt(max(0, 1 - (k / 3.75) ** 2)) * 13 * s, x + k * 5 * s, y - 6 * s, metal[0], 0.7);
        paint(bg, poly([[x - 22 * s, y - 6 * s], [x + 22 * s, y - 6 * s], [x + 16 * s, y], [x + 4 * s, y + 9 * s], [x - 4 * s, y + 9 * s], [x - 16 * s, y]]), [metal[0], metal[1], metal[2], metal[3], metal[4]], { sh: 2, hi: 1, line: false });
        for (const [e, hh] of [[-15, 6], [-8, 10], [1, 13], [9, 8], [15, 5]])
            bg.rect(x + e * s, y - (6 + hh) * s, max(1, 5 * s), hh * s, metal[e > 0 === side > 0 ? 4 : 2]);
        for (let k = -20; k < 20; k += 3)
            paint(bg, ell(x + k * s, y - 7 * s, 2 * s, 1.6 * s), ramp(dye([hex('#5c9a52')], h.amb, far, 0.12)[0]), { sh: 1, hi: 0, line: false });
        for (let k = 0; k < 16 * s; k++)
            lamps.push([x - 18 * s + speck(k, 1, x) * 36 * s, y - 2 * s - speck(k, 2, x) * 13 * s, k % 4 ? LIT : [150, 240, 255]]);
    };
    station(66, 128, 0.9, hex('#ff8a6a'));
    station(-76, 142, 0.7, hex('#5ac8c0'));
    station(168, 150, 0.4, hex('#f4c04a'));
    station(520, 128, 0.85, hex('#c890e8'));
    within(c, (p, m) => {
        // Its windows are an equalizer from one end of town to the other; the balloon towns answer the highs.
        for (const [k, [x, y, at]] of cityLights.entries()) {
            if (x < c.from || x > c.to)
                continue;
            const up = (HZ + 8 - y) / 50;
            const v = m.on ? max(0, min(1, (bar(m, mod(floor(at / 16), 12), 12) - up) * 4 + 0.2)) : 0.3 + 0.2 * sin(m.clock + k);
            if (v < 0.1)
                continue;
            p.rect(x, y, 2, 1, k % 3 ? [255, 236, 180] : trims[mod(floor(at / 16), 4)], v * (dark ? 1 : 0.7));
            if (dark && k % 2 === 0)
                glowAt(p, x, y, 6, 5, trims[mod(floor(at / 16), 4)], v * 0.6);
        }
        for (const [k, [x, y, col]] of lamps.entries()) {
            const v = (dark ? 0.9 : 0.4) * (m.on ? 0.35 + 0.65 * m.highs * speck(k, floor(m.clock * 2), 62) + 0.3 * m.pulse : 0.6);
            p.set(x, y, col, min(1, v));
            if (dark && k % 3 === 0)
                glowAt(p, x, y, 5, 5, col, min(1, v) * 0.7);
        }
        // Ships under sail on the light, going between them.
        for (const [k, sp, y0, s] of [[0, 5, 132, 1], [1, -3.4, 154, 0.6], [2, 2.6, 112, 0.5]]) {
            const x = L - 40 + mod(m.clock * sp + 210 + k * 330, R - L + 80);
            const y = y0 + sin(m.clock * 0.3 + k) * 3;
            const d = sp > 0 ? 1 : -1;
            const sail = ramp(t([mix(pal.accent, hex('#fff0d0'), 0.35), hex('#ffe9b8'), mix(pal.primary, hex('#ffffff'), 0.45)][k]));
            paint(p, poly([[x - d * 3 * s, y - 24 * s], [x + d * 17 * s, y - 5 * s], [x - d * 1 * s, y - 3 * s]]), sail, { sh: 2, hi: 1, line: false });
            paint(p, poly([[x - d * 6 * s, y - 21 * s], [x - d * 5 * s, y - 3 * s], [x - d * 19 * s, y - 4 * s]]), sail, { sh: 2, hi: 1, line: false });
            paint(p, blob([[x - 17 * s, y - 2 * s], [x + 17 * s, y - 2 * s], [x + 11 * s, y + 5 * s], [x - 11 * s, y + 5 * s]]), ramp(t(hex('#f0ece6'))), { sh: 1, hi: 1, line: false });
            if (dark)
                glowAt(p, x, y + 2, 12 * s, 6 * s, LIT, 0.5);
        }
    });
    distance(c, 0.07);
    // --- nearer: the towers to either side of us, with a bridge between, and the cloud they stand in ---
    quarter({ base: HZ + 34, low: 34, high: 112, w: 9, far: 0.1, n: round((R - L) / 26), seed: 80, peak: (x) => max(0, min(1, (abs(x - 236) - 126) / 90)) });
    const span = dye(PALE, h.amb, haze, 0.12);
    for (let x = L; x < R; x++) {
        // A high road through them, on arches.
        const y = 190 + ((x - 236) / 300) ** 2 * -14;
        bg.rect(x, y, 1, 3, span[3]);
        bg.set(x, y, span[4]);
        bg.set(x, y + 3, span[1]);
        const a = mod(x, 38) / 19 - 1;
        const arch = y + 4 + 17 * sqrt(max(0, 1 - a * a)) * 0.9;
        if (abs(a) > 0.82)
            bg.rect(x, y + 4, 1, 26, span[a > 0 ? 3 : 1]);
        else
            bg.rect(x, y + 4, 1, max(0, 21 - (arch - y)), span[2]);
    }
    within(c, (p, m) => {
        // A train along it, by the clock; lamps along it, by the beat.
        for (let k = 0; k < 40; k++) {
            const x = -230 + k * 25;
            if (x < c.from || x > c.to)
                continue;
            const y = 188 + ((x - 236) / 300) ** 2 * -14;
            const v = m.on ? max(0, 1 - mod(m.t - k * 0.5, 4) / 1.5) : 0.4;
            p.rect(x, y - 1, 2, 2, mix(LIT, [255, 255, 255], v), 0.5 + 0.5 * v);
            if (dark)
                glowAt(p, x, y, 8, 7, LIT, 0.35 + 0.55 * v);
        }
        const s = L - 100 + mod(m.clock * 34, (R - L) * 2.4);
        for (let i = 0; i < 74; i++) {
            const x = s + i;
            const y = 187 + ((x - 236) / 300) ** 2 * -14;
            p.rect(x, y - 3, 1, 4, t(i > 70 || i < 2 ? hex('#c8d4e0') : hex('#fbf8f4')));
            if (mod(i, 6) > 1 && i < 70)
                p.rect(x, y - 2, 1, 1, dark ? LIT : t(hex('#5a88a8')));
            p.set(x, y + 1, t(pal.accent));
        }
    });
    distance(c, 0.13);
    billows(bg, c, { y0: HZ + 32, y1: min(B, 330), size: [16, 40], cols: CLOUD[time], side, seed: 60, haze: far, mist: 0.2, top: (x) => 13 * (noise(x / 90, 2, 61) - 0.5) });
    if (B > 330)
        for (let y = 330; y < B; y++)
            for (let x = L; x < R; x++)
                bg.set(x, y, tone(CLOUD[time], 0.5 + (rough(x / 40, y / 22, 62, 4) - 0.5) * 1.5 - min(0.3, (y - 330) / 900), x, y));
    c.rate = 0.3;
    const LANES = [
        { way: [[-60, 176], [200, 214], [680, 150]], n: 9, speed: 0.014, size: [2, 6], seed: 91 },
        { way: [[700, 196], [300, 222], [-240, 184]], n: 8, speed: 0.012, size: [2.4, 5], seed: 92 },
    ];
    c.liveBg.push((p, m) => {
        // The sea of cloud heaves with the bass: its crests catch the light, one heap after another.
        for (let k = 0; k < 13; k++) {
            const x = L + ((k + speck(k, 1, 95)) / 13) * (R - L);
            const v = m.on ? m.bass * (0.5 + 0.5 * cos((PI * (m.t - k * 2)) / 4)) : 0.12 + 0.1 * sin(m.clock * 0.4 + k);
            glowAt(p, x, 212 + speck(k, 2, 95) * 18 - 4 * v, 40, 13, CLOUD[time][5], 0.75 * v);
        }
        traffic(p, c, m, LANES, t, dark);
    });
    // In air this thick, with next to no weight, people can fly: arms in a pair of wings.
    c.touch.push({ id: 'wings', kind: 'poke', x: 60, y: 176, w: 150, h: 44, far: true });
    c.liveBg.push((p, m) => {
        for (const [k, every, y0] of [[0, 41, 190], [1, 29, 128]]) {
            const s = passing(m, k ? 'none' : 'wings', every, 24, k * 13 + 14);
            if (s >= 24)
                continue;
            const d = k ? -1 : 1;
            const x = d > 0 ? L - 24 + (s / 24) * (R - L + 48) : R + 24 - (s / 24) * (R - L + 48);
            const y = y0 + sin(s * 0.8 + k) * 8;
            const size = k ? 0.6 : 1;
            // (A stroke to each two beats.)
            const flap = m.on ? cos(PI * m.t) : sin(m.clock * 2.2);
            const col = ramp(t(k ? pal.primary : pal.accent));
            for (const e of [-1, 1])
                paint(p, poly([[x - 1, y - 2], [x + e * 9 * size, y - (4 + flap * 5) * size], [x + e * 21 * size, y - flap * 11 * size], [x + e * 13 * size, y + (4 - flap * 3) * size], [x, y + 3 * size]]), col, { sh: 1, hi: 1 });
            paint(p, limb([[x - d * 9 * size, y + 2], [x + d * 5 * size, y]], [1.6 * size, 2.3 * size]), ramp(t(hex('#e8e0d4'))), { sh: 1, hi: 1 });
            paint(p, ell(round(x + d * 8 * size), round(y - 1), 2.4 * size), ramp(t(hex('#d9a07a'))), { sh: 1, hi: 0 });
        }
    });
    {
        // Rags of cloud going by under the deck.
        const col = CLOUD[time];
        c.liveBg.push((p, m) => {
            for (let k = 0; k < 7; k++) {
                const w = 40 + speck(k, 1, 71) * 50;
                const x = L - 90 + mod(speck(k, 2, 71) * 900 + m.clock * (5 + k), R - L + 180);
                const y = 216 + speck(k, 3, 71) * 84;
                if (x < c.from - w || x > c.to + w)
                    continue;
                for (let j = -5; j <= 5; j++) {
                    const half = w * sqrt(1 - (j / 5.5) ** 2) * (0.7 + 0.3 * sin(j * 2 + k));
                    for (let i = -round(half); i < half; i++)
                        if (1 - abs(i) / half > bayer(round(x + i), round(y + j)) * 1.1)
                            p.set(x + i, y + j, col[j < -1 ? 5 : 4], 0.5);
                }
            }
        });
    }
    // --- the terrace ---
    const TRIM = mix(vivid(pal.accent, 0.6), hex('#f4d8a0'), 0.45);
    const D = { y0: 236, y1: 295, half: 206, hz: 158, cols: tones('#9a92a0', '#bcb4bc', '#dcd4d2', '#f2ece4', '#fffaf0'), trim: TRIM, seed: 80, way: [261, 286] };
    const MOSAIC = [mix(pal.accent, hex('#f0e6da'), 0.35), mix(pal.primary, hex('#f0e6da'), 0.35), hex('#e8b458')];
    D.plate = (u, v, x, y) => {
        // Saturn, let into the floor: a sun of tiles, and its rings.
        const d = hypot(u * 0.72, (v - 59) * 3.1);
        const k = d < 22 ? 2 : d > 30 && d < 41 ? 0 : d > 44 && d < 56 ? 1 : d > 60 && d < 63 ? 2 : -1;
        if (k < 0)
            return null;
        return mod(d, 5.5) < 0.6 ? D.cols[1] : mix(MOSAIC[k], D.cols[3], 0.16 + (speck(floor(u / 4), floor(v * 1.4), 82) - 0.5) * 0.3 + (speck(x, y, 81) - 0.5) * 0.06);
    };
    deck(c, D);
    const pale = hex('#f0ebe4');
    railing(fg, 104, 376, 239, 17, pale, [214, 244, 255], 34);
    for (const [a, b] of [[L, 44], [436, R]])
        railing(fg, a, b, 263, 13, pale, [214, 244, 255], 30);
    // Trees in tubs, in flower: they were seeds from home.
    for (const [x, y, k] of [[78, 256, 0], [402, 256, 1], [10, 262, 2], [470, 262, 0]]) {
        shadow(fg, x, y + 1, 17, 0.28);
        leafy(fg, x, y - 8, 46, [tones('#a84a74', '#d0709a', '#ec9cbc', '#fcd0e0'), tones('#2c6a3c', '#4c9450', '#84bc62', '#c0e088'), tones('#c8862c', '#e8ac3c', '#fccc5c', '#fff0a0')][k], side, 85 + k, { full: 0.8 });
        paint(fg, poly([[x - 13, y - 12], [x + 13, y - 12], [x + 10, y], [x - 10, y]]), ramp('#fbf6ee'), { sh: 4, hi: 2 });
        fg.rect(x - 11, y - 8, 23, 2, TRIM);
    }
    // A house to come home to, on the left; round, against the wind.
    const hx = -84;
    shadow(fg, hx, 266, 52, 0.3);
    paint(fg, box(hx - 50, 246, 101, 18), ramp('#d8d0cc'), { sh: 4, hi: 2 });
    const dome = ell(hx, 246, 46, 44).and((_, y) => y < 248);
    paint(fg, dome, ramp('#faf4ea'), { sh: 9, hi: 3 });
    for (let k = 1; k < 5; k++)
        for (let j = 0; j < 44; j++) {
            const a = (k / 5) * PI;
            fg.set(hx + cos(a) * 46 * sqrt(1 - (j / 44) ** 2), 246 - j, ramp('#faf4ea')[1]);
        }
    for (let i = -44; i < 45; i++)
        if (dome.has(hx + i, 226))
            fg.set(hx + i, 226, ramp('#faf4ea')[1]);
    for (const e of [-24, 0, 24])
        paint(fg, ell(hx + e, 222, e ? 6 : 8, 8), ramp('#c0b8bc'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'home', kind: 'flip', x: hx - 46, y: 202, w: 92, h: 62 });
    const homeOn = c.is('home', dark);
    c.live.push((p, m) => {
        for (const [k, e] of [-24, 0, 24].entries()) {
            paint(p, ell(hx + e, 222, e ? 4 : 6, 6), ramp(homeOn ? [255, 206, 130] : t(hex('#6a86a0'))), { sh: homeOn ? 0 : 2, hi: 1, line: false });
            if (homeOn)
                glowAt(p, hx + e, 222, 20, 18, [255, 190, 110], 0.35 + 0.35 * bar(m, k * 2, 6));
            // Somebody's tomatoes.
            if (k === 1)
                for (let i = -4; i < 5; i += 2)
                    p.line(hx + i, 227, hx + i + round(sin(m.clock + i)), 221 - (i & 2), t(hex('#4a8a4a')));
        }
    });
    if (homeOn)
        c.lights.push({ x: hx, y: 266, rx: 80, ry: 40, col: [255, 190, 110], a: 0.6 });
    paint(fg, blob([[hx + 32, 264], [hx + 32, 242], [hx + 41, 236], [hx + 50, 242], [hx + 50, 264]], 4), ramp(mix(pal.accent, hex('#f0e8e0'), 0.4)), { sh: 2, hi: 1 });
    // A little ship on its pad, on the right.
    const sx = 556;
    shadow(fg, sx, 266, 56, 0.32);
    const hull = ramp(mix(hex('#e8e0d6'), pal.primary, 0.12));
    for (const e of [-26, 24])
        paint(fg, limb([[sx + e, 246], [sx + e * 1.3, 263]], [2, 1.6]), ramp('#6a5e64'), { sh: 1, hi: 1 });
    paint(fg, poly([[sx - 34, 236], [sx - 62, 212], [sx - 48, 212], [sx - 12, 230]]), ramp(pal.accent), { sh: 2, hi: 1 });
    paint(fg, blob([[sx - 58, 240], [sx - 44, 226], [sx + 2, 219], [sx + 42, 228], [sx + 60, 241], [sx + 40, 250], [sx - 44, 251]]), hull, { sh: 6, hi: 2 });
    paint(fg, blob([[sx + 12, 228], [sx + 20, 220], [sx + 34, 223], [sx + 46, 233], [sx + 30, 235]]), ramp('#5a86a8'), { sh: 2, hi: 2 });
    fg.rect(sx - 40, 239, 74, 2, pal.accent);
    fg.text(sx - 30, 243, 'HUYGENS 2', hex('#5a4e58'));
    for (let k = 0; k < 4; k++)
        paint(fg, ell(sx - 32 + k * 11, 233, 2, 2), ramp('#5a86a8'), { sh: 1, hi: 0, line: false });
    paint(fg, box(sx - 66, 234, 10, 12), ramp('#5e5258'), { sh: 2, hi: 1 });
    c.touch.push({ id: 'ship', kind: 'poke', x: sx - 64, y: 208, w: 126, h: 54 });
    c.live.push((p, m) => {
        // Touched, it warms its engine.
        const s = m.since('ship');
        const v = s < 4 ? sin((s / 4) * PI) : 0;
        if (v > 0.02) {
            for (let k = 0; k < 26; k++)
                p.rect(sx - 68 - k * v, 239 - (1 - k / 26) * 3, 2, 6 * (1 - k / 26) + 1, mix([255, 250, 230], [120, 190, 255], k / 26), v * (1 - k / 26));
            glowAt(p, sx - 76, 241, 40, 24, [130, 200, 255], v);
        }
        const b = m.on ? m.pulse : max(0, sin(m.clock * 2));
        p.rect(sx - 62, 210, 2, 2, [255, 90, 70], 0.4 + 0.6 * b);
        p.rect(sx + 58, 240, 2, 2, [120, 255, 170], 0.4 + 0.6 * b);
        if (dark)
            glowAt(p, sx - 61, 211, 9, 9, [255, 90, 70], b);
    });
    for (const x of [110, 370])
        mast(c, x, 246, 62, hex('#ece6e2'), [255, 226, 160], lampOn);
    c.live.push(edgeLight(c, D, mix([255, 190, 100], vivid(pal.accent, 0.66), 0.35), dark ? 1 : 0.6));
    c.live.push((p, m) => {
        // Blossom comes down off the trees with the highs.
        for (const [k, x, y] of [[0, 78, 222], [1, 402, 222], [2, 470, 228], [3, 78, 218], [4, 470, 222]])
            for (let i = 0; i < 9; i++) {
                const a = mod(m.clock * 0.16 + speck(i, k, 96), 1);
                const v = m.on ? min(1, m.highs * 1.6 - i * 0.1) : i < 2 ? 0.7 : 0;
                if (v < 0.05)
                    continue;
                p.rect(x - 18 + speck(i, k, 97) * 36 + a * 16 + sin(a * 9 + i) * 4, y + a * 40, 2, 1, t(hex(k === 1 ? '#c0e088' : k % 3 ? '#fcd0e0' : '#f4a8c8')), v * (1 - a * 0.6));
            }
    });
    // A windsock, and two people out in their coats: it's cold, but there's air enough to lean on.
    fg.rect(48, 196, 2, 66, hex('#d8d0d0'));
    c.live.push((p, m) => {
        for (let k = 0; k < 24; k++) {
            const y = 199 + sin(k * 0.3 - m.clock * 3) * (k / 12) + k * 0.1;
            p.rect(49 - k, y - 4 + k * 0.1, 1, 8 - k * 0.2, t(floor(k / 5) % 2 ? hex('#fffaf0') : hex('#ff7a5a')));
        }
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, 142, 252, { top: '#d8763a', bottom: '#4a4a5e', skin: '#8d5636', hair: '#e8d8c0', hairStyle: 'bun', arms: m.energy > 0.55 ? 'up' : 'fold', shade }, m.t, 0.6 * m.energy, m.pace);
        extra(p, 330, 251, { top: '#4a7a9a', bottom: '#3a3a50', skin: '#eec1a0', hair: '#8a4a2c', hairStyle: 'cap', arms: 'glass', shade }, m.t + 1, 0.5 * m.energy, m.pace);
    });
    stands(c, box(48, 196, 2, 66), 262);
    // Close to: a stay with a lamp on it, and the edge of a sail.
    const { close, edge } = c;
    paint(close, limb([[edge.l + 4, B + 4], [edge.l + 30, B - 70], [edge.l + 34, B - 96]], [5, 4, 3]), ramp('#d0c8c8'), { sh: 3, hi: 1 });
    paint(close, ell(edge.l + 35, B - 100, 7, 6), ramp(lampOn ? '#ffd89a' : '#a89888'), { sh: 1, hi: 2 });
    paint(close, poly([[edge.r + 6, B + 4], [edge.r - 10, B - 84], [edge.r - 78, B + 4]]), ramp(mix(pal.accent, hex('#a06a50'), 0.4)), { sh: 5, hi: 2 });
    for (let k = 1; k < 4; k++)
        close.line(edge.r - 10, B - 84, edge.r - k * 20, B + 4, ramp(pal.accent)[0]);
}
