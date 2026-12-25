/**
 * Band Class art — a ski resort high over Lake Tahoe. It isn't any one of the
 * real ones: it's put together from the user's photographs of several.
 *
 * It's about the far peak, on the right, where the gondola comes in from the
 * near one and skiers with lamps wind down at night under the northern
 * lights. The run and its chairlift come down toward us on the left
 * (riders.ts has who's on it); the lodge, and the party on its deck, are at
 * our side on the right. People are half as big here as in other rooms.
 */
import { hex, mix, rng } from '../pixel';
import { sizeIn } from '../../core/catalog';
import { bayer, noise, patch, rough, speck, tone, vivid } from './canvas';
import { bar as level, curtains, heard, starlight } from './lights';
import { along, campfire, clouds, dye, fir, range, sea, soil, tinter, tones } from './land';
import { LONG, drawRider, onSlope, riders, riding, slopeAt, tallAt, unit } from './riders';
import { bigText, daylight, isDark, sky, steam } from './scenery';
import { INK, box, distance, ell, extra, flat, glowAt, limb, mod, paint, poly, ramp, screen, secret, shadow, stands, wire, within } from './stage';
const { sin, cos, max, min, abs, round, floor, hypot, sqrt, PI } = Math;
const clamp01 = (v) => max(0, min(1, v));
const smooth = (v) => clamp01(v) ** 2 * (3 - 2 * clamp01(v));
const SNOW = tones('#7f97c6', '#a6bbdf', '#c9d8ee', '#e6eef9', '#f8fbff', '#ffffff');
const FIR = tones('#0f2326', '#1a3833', '#2a5040', '#426c4c', '#6a8c58');
const ROCK = tones('#2c2a36', '#4a4450', '#6c6064', '#928078', '#b8a694');
const LOG = tones('#3c241c', '#5e3a28', '#845436', '#a87248', '#c8945e');
/** The far peak's outline, the near one's, and how far down the snow goes that the run's on. */
const PEAK = along([[186, 162], [214, 148], [240, 132], [264, 121], [286, 103], [304, 86], [314, 77], [327, 76], [333, 69], [340, 55], [347, 50], [352, 38], [357, 33], [361, 25], [366, 22], [370, 27], [375, 29], [379, 40], [387, 44], [394, 56], [404, 60], [414, 74], [432, 80], [448, 93], [470, 96], [492, 92], [512, 101], [534, 104], [560, 122], [604, 132], [660, 124], [720, 132], [1000, 128]]);
const NEAR = along([[-600, 70], [-300, 92], [-190, 84], [-130, 96], [-84, 88], [-50, 74], [-26, 58], [-12, 54], [0, 58], [12, 50], [24, 55], [34, 61], [52, 62], [62, 68], [78, 84], [98, 102], [124, 124], [156, 150], [200, 176], [230, 200]]);
const BROW = along([[-600, 112], [-200, 126], [-60, 128], [30, 129], [112, 130], [142, 142], [176, 164], [220, 186], [270, 199], [340, 207], [460, 211], [1000, 204]]);
/** The gondola: from the near peak's station to the far one's, which is four times as far off. */
const DEPART = [52, 50];
const ARRIVE = [320, 66];
const FAR_OFF = 4;
/** The rates of the two peaks' layers. */
const NEAR_RATE = 0.2;
const PEAK_RATE = 0.05;
/** Where the parade comes down, from the summit station to the trees. */
const ROUTE = [[330, 78], [342, 82], [352, 88], [348, 94], [334, 98], [326, 103], [334, 109], [354, 112], [374, 117], [380, 123], [368, 129], [346, 132], [334, 138], [342, 145], [366, 149], [390, 154], [396, 161], [382, 168]];
const LEGS = ROUTE.slice(1).map(([x, y], i) => hypot(x - ROUTE[i][0], y - ROUTE[i][1]));
const WHOLE = LEGS.reduce((a, b) => a + b, 0);
/** `u` of the way down it, 0 to 1. */
function onRoute(u) {
    let left = clamp01(u) * WHOLE;
    for (const [i, long] of LEGS.entries()) {
        if (left <= long || i === LEGS.length - 1) {
            const f = min(1, left / long);
            const [[x0, y0], [x1, y1]] = [ROUTE[i], ROUTE[i + 1]];
            return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f];
        }
        left -= long;
    }
    return ROUTE[0];
}
/** White, from candle-warm to the blue of an LED lamp. */
const WHITES = tones('#ffb870', '#ffcb94', '#ffdeb8', '#fff0dc', '#fffcf8', '#e8f0ff', '#cadcff', '#aecbff');
/** Everyone in it: how long they take to come down (seconds), where they were to begin with, their line, and their lamp. */
const PARADE = Array.from({ length: 19 }, (_, k) => ({
    k,
    takes: 75 + 150 * speck(k, 1, 171) ** 1.3,
    from: speck(k, 2, 171),
    aside: (speck(k, 3, 171) - 0.5) * 5,
    bright: 0.65 + 0.35 * speck(k, 4, 171),
    col: WHITES[floor(speck(k, 5, 171) * WHITES.length)],
}));
/** The chairlift, beside the run: how far across, and its towers down it. */
const LIFT = -1.3;
const TOWERS = [0.4, 3.4, 6, 8.2, 10, 11.4];
/** How many chairs there are on each cable, and how fast they go (units of the slope a second). */
const CHAIRS = 11;
const CHAIR_PACE = 0.17;
/** The cable that goes up, with people on it (-1: the left one); the other comes back down empty. */
export const GOES_UP = -1;
/** How far down the slope chair `k` of a cable is. */
export const chairAt = (cable, k, clock) => mod((k / CHAIRS) * LONG + (cable === GOES_UP ? -1 : 1) * clock * CHAIR_PACE, LONG);
/** Lamps down both sides of the run: across, and down. */
const LAMPS = [[1.12, 0.8], [1.12, 5.2], [1.12, 8.7], [1.12, 11.2], [-1.12, 3.1], [-1.12, 7.1], [-1.12, 10.1]];
/** How much lamplight falls at (u, d), 0..1. */
function lamplight(u, d) {
    let v = 0;
    for (const [lu, ld] of LAMPS)
        v = max(v, 1 - hypot((u - lu * 0.5) / 1.05, (d - ld - 0.2) / 1.02));
    return 0.08 + 0.92 * smooth(v * 1.2);
}
export function tahoe(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const hours = {
        dawn: { sky: ['#4c5a9c', '#8a7ab8', '#d898b4', '#f8b8a4', '#ffe0bc'], amb: [226, 200, 218], fig: [246, 228, 234], rim: [255, 206, 170] },
        day: { sky: ['#1f64b4', '#3d8ad2', '#74b4e6', '#b4dcf4', '#e2f2fa'], amb: [255, 254, 250], sun: [255, 250, 226] },
        dusk: { sky: ['#1c2258', '#4a3880', '#9a4c8c', '#e87c78', '#ffc488'], amb: [170, 142, 184], fig: [226, 198, 214], rim: [255, 170, 110] },
        night: { sky: ['#040818', '#081430', '#0e2348', '#173a5c', '#20506a'], amb: [84, 102, 158], fig: [196, 200, 232], rim: [150, 255, 210], rimA: 0.55 },
    };
    const h = daylight(c, hours[time]);
    const night = time === 'night';
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.size = sizeIn('tahoe');
    c.floor = [[176, 289], [306, 289], [150, 293], [334, 293]];
    c.wall = [];
    c.gear = [272, 282];
    const floods = c.is('floodlights', dark);
    const bulbs = c.is('string', time !== 'day');
    const mapOn = c.is('map', dark);
    const fire = c.is('firepit', time !== 'dawn');
    const found = secret(c, ['map', 'bell', 'lake']);
    // --- the sky, and what's in it ---
    sky(c, L, T, R - L, 146 - T, { r: 10, hour: h, clouds: 0, stars: 1.9, arc: { x0: 70, x1: 520, hz: 138, top: 122 } });
    clouds(c, { cols: { dawn: ['#a87ca4', '#eaa8b0', '#ffe0cc'], day: ['#a9bfdc', '#e2ecf6', '#ffffff'], dusk: ['#4c3470', '#b05a84', '#ffa888'], night: ['#0c1830', '#152a48', '#24425e'] }[time], cover: { dawn: 0.2, day: 0.4, dusk: 0.24, night: -0.5 }[time], to: 126, low: time !== 'day' && !night, seed: 12, size: 110 });
    /** The northern lights gather themselves up into her, and let go again. */
    const gathered = (m) => {
        const s = found(m);
        return s < 11 ? smooth(s / 0.8) * smooth((11 - s) / 1.6) : 0;
    };
    if (night) {
        const veils = (m) => [2, 1, 0].map((b) => ({
            foot: (x) => 118 - b * 30 + 17 * sin(x * 0.012 + m.clock * 0.12 + b * 2.1) + 7 * sin(x * 0.035 - m.clock * 0.19 + b),
            tall: 128 - b * 22, a: (0.95 - b * 0.1) * (1 - 0.72 * gathered(m)), wide: 17 + b * 6, seed: b + 3, soft: 9 + b * 3,
        }));
        // (Not where the peaks are, whichever way we look: nobody'd see it.)
        const behind = (x) => min(124, max(NEAR(x - 30), NEAR(x - 15), NEAR(x), NEAR(x + 15), NEAR(x + 30)) + 5, max(PEAK(x - 5), PEAK(x), PEAK(x + 5)) + 5);
        within(c, (p, m) => curtains(p, m, { x0: -130, x1: 610, from: c.from, to: c.to }, veils(m), max(T, -p.oy), behind));
        within(c, (p, m) => starlight(p, m, { x0: L, x1: R, top: T + 2, below: () => 100, n: 110, seed: 61, from: c.from, to: c.to }));
        within(c, (p, m) => {
            const s = found(m);
            if (s < 11)
                tessie(p, 196 + s * 17, 62, m.clock, gathered(m));
        });
    }
    distance(c, 0.02);
    const haze = mix(hex(h.sky[h.sky.length - 1]), hex(h.sky[h.sky.length - 2]), 0.45);
    const snowOf = (far, amb = h.amb) => dye(SNOW, amb, haze, far);
    // --- the lake, and the mountains on its other side ---
    for (const [n, far] of [0.52, 0.36].entries()) {
        const shore = dye(tones('#34507e', '#4c6a96', '#6c88ae'), h.amb, haze, far);
        for (let x = L; x < R; x++) {
            const top = 112 + n * 6 - (13 - n * 5) * noise(x / (44 - n * 14), 1, 21 + n) - 4 * noise(x / 13, 2, 21 + n);
            for (let y = round(top); y < 126; y++) {
                const lean = noise((x + (y - top) * 0.9) / 7, 3, 23 + n) - noise((x - (y - top) * 0.9) / 7, 3, 23 + n);
                bg.set(x, y, y < top + 7 - n * 3 + 5 * lean ? tone(snowOf(far), 0.55 + lean * h.side * 1.2, x, y) : tone(shore, 0.5 + lean * h.side, x, y));
            }
        }
    }
    const BLUE = { dawn: ['#d8a8b8', '#5a70a8'], day: ['#5aa6dc', '#0f56a8'], dusk: ['#d88a94', '#3c3c80'], night: ['#1c5068', '#0a2246'] };
    sea(bg, c, { y0: 124, y1: 164, far: hex(BLUE[time][0]), near: hex(BLUE[time][1]), rough: 0.6 });
    c.touch.push({ id: 'lake', kind: 'poke', x: 136, y: 120, w: 86, h: 32, far: true });
    within(c, (p, m) => {
        // Light on the water, and the rings from whatever that was.
        for (let k = 0; k < 170; k++) {
            const x = 90 + speck(k, 1, 23) * 170;
            const y = 125 + speck(k, 2, 23) ** 1.3 * 34;
            const v = m.on ? m.highs * (0.4 + 0.6 * abs(sin(m.clock * 2 + k))) : 0.3 * max(0, sin(m.clock * 1.2 + k * 2));
            if (v > 0.1)
                p.rect(x, y, 1 + (k % 3), 1, night ? [120, 255, 214] : [255, 252, 236], v);
        }
        const s = m.since('lake');
        if (s < 4)
            for (let q = 0; q < 3; q++) {
                const a = s - q * 0.45;
                if (a < 0)
                    continue;
                const rx = 4 + a * 17;
                for (let g = 0; g < 90; g++)
                    p.set(178 + cos((g / 45) * PI) * rx, 139 + sin((g / 45) * PI) * rx * 0.2, night ? [190, 255, 240] : [255, 255, 255], 0.95 * max(0, 1 - a / 3));
            }
        if (s < 0.9)
            for (let k = 0; k < 16; k++)
                p.set(178 + (speck(k, 3) - 0.5) * 22 * s, 138 - 34 * s * (1 - s / 0.9) * (0.5 + speck(k, 4)), [255, 255, 255]);
        // By day she only comes up to look.
        const up = found(m);
        if (!night && up < 11) {
            const rise = smooth(up / 1.2) * smooth((11 - up) / 1.4);
            const x = 204 + up * 1.2;
            const g = ramp(mix(hex('#1c6e54'), haze, 0.06));
            for (let k = 0; k < 4; k++) {
                const r = 6 - k;
                const top = r * rise * (0.85 + 0.15 * sin(m.clock * 2 + k));
                for (let i = -r; i <= r; i++)
                    for (let j = 0; j < top * sqrt(1 - (i / (r + 0.4)) ** 2); j++)
                        p.set(x - 11 - k * 11 + i, 141 - j, j > top * 0.6 ? g[3] : g[2]);
            }
            for (let j = 0; j < 19 * rise; j++)
                p.rect(x + sin(j * 0.2) * 2, 141 - j, 4, 1, g[j % 4 ? 2 : 3]);
            if (rise > 0.8) {
                p.rect(x - 1, 122, 8, 4, g[2]);
                p.rect(x - 1, 121, 5, 1, g[3]);
                p.set(x + 3, 123, INK);
            }
            for (let i = -46; i < 12; i++)
                if (mod(i + floor(m.clock * 3), 3))
                    p.set(x + i, 142, [255, 255, 255], 0.8 * rise);
        }
    });
    distance(c, 0.03);
    // --- the far peak ---
    // The wind has the snow off its top: the more bass, the further.
    within(c, (p, m) => {
        const v = m.on ? 0.18 + 0.82 * m.bass : 0.3;
        const long = 46 + 104 * v;
        const row = patch((x, y) => noise((x - m.clock * 26) / 15, y / 5 + m.clock * 0.3, 31), 362, 520, 4, 2);
        for (let y = -2; y < 48; y++) {
            const n = row(y);
            for (let i = 0; i < min(158, long); i++) {
                const u = i / long;
                const mid = 27 - u * 14 + 3 * sin(i * 0.05 - m.clock);
                const e = 1 - abs(y - mid) / (2.5 + u * 17);
                const a = e * (1 - u) * (0.35 + 1.1 * n[i]) * (0.35 + 0.75 * v);
                if (a > 0.05)
                    p.set(362 + i, y, night ? [120, 190, 200] : time === 'day' ? [255, 255, 255] : [255, 226, 214], min(0.92, a));
            }
        }
    });
    bigPeak(c, snowOf, haze, h);
    station(bg, ARRIVE[0], PEAK(ARRIVE[0]) + 2, 0.62, (v, a = 0.12) => dye([v], h.amb, haze, a)[0], dark);
    if (dark)
        within(c, (p, m) => {
            glowAt(p, ARRIVE[0] + 2, 70, 13, 9, [255, 206, 120], 0.7);
            // The parade: lamps coming down, each at its own pace, so that they catch each other up and go by. They set off
            // as the sun goes, and by midnight reach the trees.
            const gone = c.now.kind === 'moon' ? 0.2 + 1.7 * clamp01((1 - c.now.lean) / 2) : 0.2 * clamp01((-0.5 - c.now.lean) / 0.5);
            for (const o of PARADE) {
                // (Not quite steadily.)
                const u = mod(m.clock / o.takes + o.from, 1);
                const v = u + 0.012 * sin(u * 2 * PI * 7 + o.k);
                if (v > gone)
                    continue;
                const [rx, ry] = onRoute(v);
                // Each keeps their own line down it.
                const [x, y] = [rx + o.aside, ry + o.aside * 0.25];
                const a = min(1, u * 18, (1 - u) * 18) * (0.9 + 0.1 * sin(m.clock * 5 + o.k * 2.3)) * o.bright;
                glowAt(p, x, y, 9, 7, o.col, 0.72 * a);
                p.set(x, y + 1, [40, 34, 62], 0.7 * a);
                p.set(x, y, mix(o.col, [255, 255, 255], 0.15), min(1, a * 1.25));
                if (o.bright > 0.85)
                    p.set(x + 1, y, o.col, 0.6 * a);
            }
            // Those still waiting for their turn at the top.
            if (gone < 0.9)
                for (const o of PARADE.slice(0, 7)) {
                    const x = 325 + o.k * 2.1;
                    p.set(x, 74 + (o.k % 3), o.col, 0.8 + 0.2 * sin(m.clock * 4 + o.k));
                    if (o.k % 3 === 0)
                        glowAt(p, x, 75, 8, 6, o.col, 0.5);
                }
        });
    distance(c, PEAK_RATE);
    // --- the valley between: a dark wood with clearings in it ---
    const wood = (x) => 158 + 7 * sin(x * 0.013 + 1) - 9 * noise(x / 60, 2, 41) + 12 * clamp01((x - 470) / 120) * -1;
    const VALLEY = snowOf(0.16);
    for (let x = L; x < R; x++)
        for (let y = round(wood(x)); y < 226; y++)
            bg.set(x, y, tone(VALLEY, 0.42 + (rough(x / 20, y / 6, 42) - 0.5) * 1.3, x, y));
    const q = rng(77);
    const trees = [];
    for (let k = 0; k < 1900; k++) {
        const x = L - 10 + q() * (R - L + 20);
        const y = wood(x) + 3 + q() ** 1.2 * 62;
        if (rough(x / 34, y / 11, 44, 3) < 0.44)
            continue;
        trees.push({ x, y });
    }
    trees.sort((a, b) => a.y - b.y).forEach(({ x, y }, k) => fir(bg, round(x), round(y), 7 + (y - 150) * 0.16 + speck(k, 1) * 4, dye(FIR, h.amb, haze, 0.27 - (y - 150) * 0.003), h.side, k, k % 7 === 0));
    c.liveBg.push((p, m) => {
        // Mist lying in it, that breathes with the middle of the song.
        const v = (m.on ? 0.12 + 0.9 * m.mids : 0.3) * { dawn: 1, day: 0.6, dusk: 0.7, night: 0.62 }[time];
        const from = max(c.from, 150);
        if (c.to <= from)
            return;
        const at = patch((x, y) => noise(x / 46 + m.clock * 0.06, y / 7, 45) * 0.6 + noise(x / 19 - m.clock * 0.05, y / 4, 46) * 0.4, from, c.to, 6, 3);
        const col = mix(haze, night ? [96, 190, 200] : [255, 255, 255], 0.4);
        for (let y = 152; y < 190; y++) {
            const n = at(y);
            const e = sin(((y - 152) / 38) * PI);
            for (let i = 0; i < n.length; i++) {
                const a = (n[i] - 0.34) * 2.1 * e * v;
                if (a > 0.03)
                    p.set(from + i, y, col, min(0.8, a));
            }
        }
    });
    distance(c, 0.12);
    // --- the near peak, on the left: old volcano, worn down to its ribs ---
    range(bg, c, { top: NEAR, till: 228, to: (x) => min(214, NEAR(x) + 130), cols: dye(ROCK, h.amb, haze, 0.08), side: h.side, seed: 51, sx: 9, sy: 20, relief: 3.4, snow: (x) => 92 + 26 * noise(x / 22, 1, 52), snowCols: snowOf(0.05) });
    for (let x = L; x < 236; x++)
        for (let y = round(NEAR(x)) + 34; y < 216; y++)
            if (rough(x / 26, y / 13, 53) + (y - NEAR(x)) * 0.006 > 0.68 - 0.3 * bayer(x, y))
                bg.set(x, y, tone(snowOf(0.05), 0.5 + (rough(x / 12, y / 7, 54) - 0.5) * 1.3, x, y));
    for (let k = 0; k < 90; k++) {
        const x = L + speck(k, 1, 55) * (200 - L);
        fir(bg, round(x), round(NEAR(x) + 30 + speck(k, 2, 55) * 46), 9 + speck(k, 3, 55) * 7, dye(FIR, h.amb, haze, 0.14), h.side, k + 300, k % 3 === 0);
    }
    station(bg, DEPART[0] - 8, NEAR(DEPART[0] - 8) + 3, 1.15, (v, a = 0.04) => dye([v], h.amb, haze, a)[0], dark);
    c.touch.push({ id: 'gondola', kind: 'poke', x: 84, y: 50, w: 150, h: 58, far: true });
    within(c, (p, m) => gondola(p, m, c, t, dark));
    distance(c, NEAR_RATE);
    // --- the run, coming down to us ---
    c.rate = 0.35;
    const lampOn = floods ? { dawn: 0.35, day: 0, dusk: 0.8, night: 1 }[time] : 0;
    const plain = snowOf(0);
    const lit = dye(SNOW, [222, 228, 236]);
    for (let x = L; x < R; x++)
        for (let y = round(BROW(x) + (rough(x / 8, 1, 60, 2) - 0.5) * 3); y < 268; y++) {
            const [u, d] = slopeAt(x, y);
            const z = max(3, y - 100);
            const edge = 1 + (noise(y / 5, 2, 61) - 0.5) * 0.12;
            let v = 0.56 + (rough((x * 26) / z, 420 / z, 62) - 0.5) * 1.1;
            if (abs(u) < edge) {
                // Groomed: smooth, in fine cords at dawn; by evening it's all cut up.
                v = 0.7 + (rough(x / 17, y / 7, 63) - 0.5) * 0.36;
                if (time === 'dawn')
                    v += mod(floor(u * 34), 2) ? 0.09 : -0.1;
                else
                    for (let w = 0; w < 9; w++) {
                        const off = abs(u - (speck(w, 1, 64) * 1.7 - 0.85) - 0.24 * sin(d * (1.1 + speck(w, 2, 64) * 1.6) + w * 2));
                        if (off < 0.012 + 0.008 * speck(w, 3, 64))
                            v -= 0.3;
                    }
            }
            else if (abs(u) < edge + 0.05)
                v -= 0.2;
            const a = lampOn && d < LONG + 1 ? lamplight(u, d) * lampOn : 0;
            const k = tone(plain, v, x, y);
            bg.set(x, y, a > 0 ? mix(k, tone(lit, v + 0.08, x, y), floor(a * 6 + bayer(x, y)) / 6) : k);
        }
    // Trees along both sides, nearer and nearer.
    const wooded = [];
    for (let k = 0; k < 210; k++) {
        const d = speck(k, 1, 65) ** 0.7 * LONG;
        const side = k % 3 ? 1 : -1;
        const u = side > 0 ? 1.3 + speck(k, 2, 65) ** 1.6 * 2.6 : -1.75 - speck(k, 2, 65) * 4;
        const [x, y] = onSlope(u, d);
        if (x < L - 20 || x > R + 20 || y < BROW(x) + 3 || y > 262 || x > 348)
            continue;
        wooded.push({ x, y, s: tallAt(d) * (2.6 + speck(k, 3, 65) * 1.6) });
    }
    for (const [k, x] of [366, 384, 398, 566, 584, 606, 640, 690, 740].entries())
        wooded.push({ x, y: 224 + (k % 3) * 5, s: 34 + (k % 4) * 7 });
    wooded.sort((a, b) => a.y - b.y);
    const GREEN = dye(FIR, h.amb);
    for (const [k, w] of wooded.entries()) {
        for (let i = 0; i < w.s * 0.5; i++)
            bg.rect(w.x + i * 0.9 * -h.side, w.y + i * 0.12, 2, max(1, w.s * 0.05), mix(plain[0], plain[1], 0.4), 0.55);
        fir(bg, round(w.x), round(w.y), w.s, GREEN, h.side, 400 + k, k % 4 !== 0);
    }
    lamps(c, floods, lampOn);
    lift(c, h, t, dark);
    if (dark || time === 'day')
        onTheRun(c, h, dark, lampOn);
    if (time === 'dawn')
        snowcat(c, t);
    // --- our own bit of snow ---
    const edge = (x) => 241 + 3 * sin(x * 0.021 + 1) + (rough(x / 16, 1, 71, 2) - 0.5) * 5 - 4 * clamp01((x - 320) / 60);
    soil(fg, c, { y0: edge, cols: SNOW, horizon: 176, seed: 72, grit: 0 });
    // A lip along its edge, so that it's plain the run is beyond and below.
    for (let x = L; x < R; x++)
        for (let j = 0; j < 4; j++)
            fg.set(x, round(edge(x)) + j, SNOW[j < 2 ? 5 : 3]);
    for (let x = L; x < R; x++)
        for (let j = 1; j < 13; j++)
            bg.set(x, round(edge(x)) - j, plain[0], 0.6 * (1 - j / 13) ** 1.4);
    // Tracks across it: boots, skis, somebody's dog.
    for (let k = 0; k < 9; k++) {
        const y0 = 262 + speck(k, 1, 73) * 40;
        for (let x = L; x < R; x++) {
            const y = y0 + 9 * sin(x * 0.007 + k * 1.7) + 2 * sin(x * 0.03 + k);
            if (y < edge(x) + 5)
                continue;
            if (k % 3 === 0 ? mod(x, 9) < 3 : true)
                for (const e of k % 3 ? [0, 4] : [0])
                    fg.set(x, y + e + (k % 3 === 0 && mod(floor(x / 9), 2) ? 3 : 0), SNOW[k % 3 ? 1 : 0], 0.65);
        }
    }
    const cabins = [{ x: -66, y: 252, w: 60 }, { x: 640, y: 254, w: 66 }, { x: -178, y: 250, w: 56 }];
    for (const b of cabins)
        cabin(c, b.x, b.y, b.w, dark);
    for (const [x, y, s] of [[-112, 258, 74], [-128, 264, 92], [574, 252, 74], [592, 262, 96], [716, 262, 90], [-216, 262, 86]])
        fir(fg, x, y, s, FIR, h.side, 80 + x, true);
    lodge(c, m2(c), bulbs, time, dark);
    // The tree by the deck, which has had enough of its snow.
    const TREE = { x: 326, y: 257, s: 66 };
    shadow(fg, TREE.x, TREE.y, 14, 0.2);
    fir(fg, TREE.x, TREE.y, TREE.s, FIR, h.side, 91, true);
    c.touch.push({ id: 'fir', kind: 'poke', x: TREE.x - 14, y: TREE.y - TREE.s, w: 28, h: TREE.s - 6 });
    c.live.push((p, m) => {
        // The bass shakes it down out of all of them; a hand, all at once.
        const s = m.since('fir');
        const own = m.on ? m.bass : 0.15;
        const white = t([250, 252, 255]);
        for (const [n, [x, y, size]] of [[TREE.x, TREE.y, TREE.s], [592, 262, 96], [-128, 264, 92], [574, 252, 74], [-112, 258, 74]].entries()) {
            for (let k = 0; k < 34; k++) {
                const a = mod(m.clock * (0.34 + speck(k, n, 92) * 0.2) + speck(k, n, 93), 1);
                if (speck(k, n, 94) > own * 1.1)
                    continue;
                const v = 0.15 + 0.8 * speck(k, n, 95);
                const fall = y - size * (1 - v) + a * size * (1 - v);
                p.rect(x + (speck(k, n, 96) - 0.5) * size * 0.4 * (0.3 + v) + 2 * sin(a * 5 + k), fall, k % 3 ? 1 : 2, k % 4 ? 1 : 2, white, 1 - a * 0.5);
            }
        }
        if (s < 1.6)
            for (let k = 0; k < 90; k++) {
                const v = speck(k, 1, 97);
                const y = TREE.y - TREE.s * (1 - v) + 70 * max(0, s - v * 0.3) ** 2 * 1.6;
                if (y < TREE.y + 3)
                    p.rect(TREE.x + (speck(k, 2, 97) - 0.5) * TREE.s * 0.5 * (0.2 + v), y, 2 + (k % 3), 2, white);
                else
                    p.rect(TREE.x + (speck(k, 2, 97) - 0.5) * (30 + s * 24), TREE.y + 2 - 8 * speck(k, 3, 97) * max(0, 1.6 - s), 2, 1, white, 1.6 - s);
            }
    });
    trailMap(c, mapOn);
    firePit(c, fire);
    snowman(c, t);
    hotTub(c, t, dark);
    c.live.push((p, m) => {
        // Glitter: every crystal its own part of the highs.
        for (let k = 0; k < 260; k++) {
            const x = L + speck(k, 1, 98) * (R - L);
            if (x < c.from || x > c.to)
                continue;
            const y = edge(x) + 5 + speck(k, 2, 98) * (min(B, 330) - 252);
            const v = m.on ? m.highs * (0.45 + 0.55 * sin(m.clock * (2 + (k % 5) * 0.5) + k * 2.4)) : 0.5 * max(0, sin(m.clock * 1.3 + k * 2)) ** 5;
            if (v < 0.12)
                continue;
            const col = [[255, 255, 255], [160, 226, 255], [255, 214, 240]][k % 3];
            p.set(x, y, col, min(1, v * 1.5));
            if (k % 2 === 0)
                for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
                    p.set(x + i, y + j, mix(col, [90, 140, 230], dark ? 0.3 : 0.55), v);
        }
        // Loose snow running along the ground, further with more going on.
        const n = round(12 + 70 * (m.on ? m.energy : 0.1));
        for (let k = 0; k < n; k++) {
            const x = L + mod(speck(k, 1, 99) * 1200 + m.clock * (34 + (k % 4) * 9), R - L);
            if (x < c.from - 12 || x > c.to)
                continue;
            const y = edge(x) + 6 + speck(k, 2, 99) * 46;
            for (let i = 0; i < 12; i++)
                p.set(x + i, y + sin(x * 0.05 + i * 0.2) * 1.4, k % 2 ? t([255, 255, 255]) : t([148, 172, 220]), 0.75 * sin((i / 12) * PI));
        }
    });
    nearUs(c);
}
/** (The deck is where most things that hear the song are, so what they have in common is worked out once.) */
const m2 = (c) => ({ ambient: c.figure.ambient, rim: c.figure.rim.col, a: c.figure.rim.a, side: c.figure.rim.side });
// --- far off ------------------------------------------------------------------------------
/** The far peak: a crag with its ribs showing, over long white slopes with a run cut down them. */
function bigPeak(c, snowOf, haze, h) {
    const { bg, L, R } = c;
    const white = snowOf(0.06);
    const rock = dye(ROCK, h.amb, haze, 0.1);
    const SUMMIT = 365;
    // Its ribs: where each leaves the skyline, where it's got to at the foot, and how much it stands out.
    const RIBS = [[250, 226, 0.7], [288, 262, 0.8], [312, 292, 0.7], [336, 306, 1], [352, 332, 1.1], [366, 356, 1.2], [380, 398, 1.1], [398, 432, 1], [424, 462, 0.8], [452, 500, 0.8], [492, 530, 0.9], [534, 574, 0.7], [600, 630, 0.6], [670, 690, 0.6]];
    for (let x = max(L, 180); x < R; x++) {
        const near = max(0, 1 - abs(x - SUMMIT) / 66);
        const top = round(PEAK(x) + (rough(x / 3.4, 1, 101, 3) - 0.5) * (2.5 + 5 * near));
        for (let y = top; y < 186; y++) {
            // How far it is to the rib on either side: one flank's in the sun, the other's blue.
            const v = clamp01((y - 24) / 150);
            const wob = (rough(x / 17, y / 21, 102) - 0.5) * 20 * (0.4 + v);
            let [left, right, high] = [-999, 999, 0];
            for (const [from, to, k] of RIBS) {
                const at = from + (to - from) * v + wob;
                if (at <= x && at > left)
                    [left, high] = [at, k];
                if (at > x && at < right)
                    right = at;
            }
            const f = left < -900 || right > 900 ? 0.5 : (x - left) / max(1, right - left);
            const flank = f < 0.42 ? 1 : f > 0.62 ? -1 : 1 - (f - 0.42) * 10;
            const crest = min(x - left, right - x);
            let k = 0.56 + flank * -h.side * 0.27 * (0.5 + 0.5 * high) * (1 - v * 0.45) + (rough(x / 7, y / 6, 103, 3) - 0.5) * 0.42 + (y < top + 2 ? 0.2 : 0);
            if (crest < 2)
                k += 0.12;
            // Rock: the crag at the top, and wherever a rib's too steep to hold snow.
            const crag = near * (1 - clamp01((y - top) / (16 + 46 * near)));
            const bare = crag * 0.5 + (0.3 * high * (1 - v * 0.75)) / (1 + crest * 0.32) + rough(x / 4.5, y / 7, 104, 3) * 0.8;
            bg.set(x, y, bare > 0.68 ? tone(rock, 0.42 + flank * -h.side * 0.2 + (rough(x / 2, y / 5, 105, 2) - 0.5) * 0.95, x, y) : tone(white, k, x, y));
        }
    }
    // The piste the parade takes, smoother than what's round it.
    for (let k = 0; k <= 700; k++) {
        const [x, y] = onRoute(k / 700);
        for (let i = -3; i <= 3; i++)
            for (let j = -1; j <= 1; j++)
                if (bayer(round(x + i), round(y + j)) > abs(i) * 0.2)
                    bg.set(x + i, y + j, tone(white, 0.74 - (j > 0 ? 0.2 : 0), round(x + i), round(y + j)));
    }
    // Bands of trees low down, with gaps where people ski.
    for (let k = 0; k < 420; k++) {
        const x = 200 + speck(k, 1, 106) * (R - 200);
        const y = 128 + speck(k, 2, 106) * 44;
        if (y < PEAK(x) + 26 || rough(x / 20, y / 9, 107, 3) < 0.5)
            continue;
        if (ROUTE.some(([a, b]) => abs(a - x) < 11 && b > y - 8 && b < y + 5))
            continue;
        fir(bg, round(x), round(y), 4 + speck(k, 3, 106) * 3, dye(FIR, h.amb, haze, 0.36), h.side, k, k % 4 === 0);
    }
}
/** Where a gondola line ends: a barn of a place, one side of it open. */
function station(p, x, y, s, col, dark) {
    const [w, hh] = [round(24 * s), round(11 * s)];
    p.rect(x - w / 2, y - hh, w, hh + 3, col(hex('#6a4632')));
    for (let i = 0; i < w; i += 3)
        p.rect(x - w / 2 + i, y - hh, 1, hh + 2, col(hex('#4c3024')));
    p.rect(x + w / 2 - round(9 * s), y - hh + 2, round(9 * s), hh - 2, dark ? [255, 206, 130] : col(hex('#2c2430')));
    for (const e of [0.22, 0.42])
        p.rect(x - w / 2 + w * e, y - hh * 0.6, max(1, round(3 * s)), max(1, round(3 * s)), dark ? [255, 222, 150] : col(hex('#3c5468')));
    for (let j = 0; j < 7 * s; j++)
        p.rect(x - w / 2 - 2 * s + j * 1.7, y - hh - j, w + 4 * s - j * 3.4, 1, col(j > 1 ? [246, 250, 255] : [176, 192, 224]));
}
/** The gondola: both its cables and all its cabins, each end fast to its own mountain. */
function gondola(p, m, c, t, dark) {
    // (It's on the near peak's layer; the far one goes by more slowly, so its end moves against ours.)
    const pan = c.past / NEAR_RATE;
    const end = [ARRIVE[0] + pan * (NEAR_RATE - PEAK_RATE), ARRIVE[1]];
    const at = (w, side) => {
        const z = 1 + (FAR_OFF - 1) * w;
        const f = (FAR_OFF * w) / z;
        return [DEPART[0] + (end[0] - DEPART[0]) * f, DEPART[1] + (end[1] - DEPART[1]) * f + 4 * 27 * f * (1 - f) + (side * 4) / z, 1 / z];
    };
    const steel = t([52, 54, 72]);
    for (const side of [-1, 1]) {
        let [px, py] = at(0, side);
        for (let i = 1; i <= 60; i++) {
            const [x, y] = at(i / 60, side);
            p.line(px, py, x, y, steel, side < 0 ? 0.65 : 0.95);
            [px, py] = [x, y];
        }
    }
    const s = m.since('gondola');
    const swing = s < 4 ? sin(s * 5) * (1 - s / 4) : 0;
    const N = 9;
    const cabins = [-1, 1].flatMap((side) => Array.from({ length: N }, (_, k) => {
        const w = mod(k / N + (side < 0 ? -1 : 1) * m.clock * 0.0075 + (side < 0 ? 0.05 : 0), 1);
        return { w, side, k: k + (side < 0 ? N : 0) };
    })).sort((a, b) => b.w - a.w);
    for (const { w, side, k } of cabins) {
        const [x, y, z] = at(w, side);
        const size = 15 * z;
        const hang = 7 * z;
        const lean = swing * size * 0.45;
        const [cw, ch] = [max(3, round(size * 0.86)), max(3, round(size * 0.9))];
        const x0 = round(x - cw / 2 + lean);
        const y0 = round(y + hang);
        p.line(x, y, x + lean, y0, steel);
        const red = t([214, 40, 44]);
        p.rect(x0, y0, cw, ch, red);
        p.rect(x0, y0 + ch - 1, cw, 1, t([128, 20, 38]));
        p.rect(x0 + 1, y0 - 1, max(1, cw - 2), 1, t([240, 246, 252]));
        // Lit up inside like lanterns, a little brighter with the voices.
        const v = m.on ? 0.55 + 0.45 * level(m, 3 + (k % 5), 11) : 0.7;
        const near = s < 2.4 ? max(0, sin(s * 7 - w * 9)) : 0;
        const glass = dark ? mix([196, 120, 60], [255, 240, 190], min(1, v + near)) : mix(t([120, 190, 226]), [255, 255, 255], 0.6 * near + 0.2 * (m.on ? m.mids : 0));
        const gh = max(1, round(ch * 0.44));
        p.rect(x0 + (cw > 5 ? 1 : 0), y0 + max(1, round(ch * 0.2)), cw - (cw > 5 ? 2 : 0), gh, glass);
        if (cw > 7)
            for (const e of [0.36, 0.68])
                p.rect(x0 + round(cw * e), y0 + 1, 1, ch - 2, red);
        if (cw > 9)
            p.rect(x0 + 3 + (k % 3), y0 + round(ch * 0.36), 2, 3, t([60, 50, 80]));
        if (dark)
            glowAt(p, x + lean, y0 + ch * 0.45, 4 + size, 4 + size * 0.8, [255, 190, 100], 0.55 * v + 0.35 * near);
        else if (near > 0.1)
            glowAt(p, x + lean, y0 + ch * 0.45, 5 + size, 4 + size, [255, 250, 220], 0.7 * near);
    }
}
/** Tahoe's own monster, all of northern lights: her nose at `x`, swimming to the right. */
function tessie(p, x, y, clock, a) {
    const LIGHT = [[150, 255, 190], [90, 250, 200], [110, 190, 255], [190, 120, 250]];
    const lay = (px, py, k, v) => screen(p, px, py, LIGHT[max(0, min(3, floor(k * 4)))], a * v);
    // Her back, in humps, that go along her as she swims.
    const spine = (i) => y + 18 - 20 * max(0, sin(i * 0.085 - clock * 1.5)) * (1 - i / 190) - 4 * sin(i * 0.03 + clock);
    for (let i = 22; i < 176; i++) {
        const top = spine(i);
        const thick = 15 * (1 - (i - 22) / 160) ** 0.7 + 1;
        for (let j = 0; j < thick; j++)
            lay(x - i, top + j, j / thick * 0.6, j < 2 ? 1 : 0.62 - 0.3 * (j / thick));
        // She trails light under her, as they do.
        const long = 9 + 9 * noise(i / 5, clock * 0.8, 111);
        for (let j = 0; j < long; j++)
            lay(x - i, top + thick + j, 0.5 + (0.5 * j) / long, 0.34 * (1 - j / long));
    }
    // Fins, tail, a long neck, and a head that's looking where it's going.
    for (const [at, dir] of [[52, 1], [104, 1]])
        for (let j = 0; j < 20; j++)
            for (let i = 0; i < 9 - j * 0.35; i++)
                lay(x - at - i - j * 0.7 * dir - 5 * sin(clock * 2.4 + at), spine(at) + 11 + j, 0.4, 0.6);
    for (const e of [-1, 1])
        for (let j = 0; j < 20; j++)
            for (let i = 0; i < 5; i++)
                lay(x - 172 - j * 0.8 + i, spine(172) + e * j * 0.75 + 3 * sin(clock * 2), 0.55, 0.7 * (1 - j / 24));
    for (let i = 0; i <= 46; i++) {
        const v = i / 46;
        const [nx, ny] = [x - 28 + 22 * v + 9 * sin(v * PI) + 2 * sin(clock * 1.7 + v * 3), floor(spine(24)) + 5 - i];
        const w = 10 - 5 * v;
        for (let k = -w / 2; k < w / 2; k++)
            lay(nx + k, ny, 0.12 + 0.3 * abs(k / w), 0.78);
    }
    const [hx, hy] = [x - 2 + 2 * sin(clock * 1.7 + 3), floor(spine(24)) - 43];
    for (let i = -8; i <= 13; i++)
        for (let j = -6; j <= 5; j++)
            if ((i / (i > 0 ? 13.5 : 8)) ** 2 + (j / (i > 4 ? 4 : 6)) ** 2 <= 1)
                lay(hx + i, hy + j, 0.1, 0.9);
    for (const e of [-4, 1])
        for (let j = 0; j < 6; j++)
            lay(hx + e, hy - 6 - j, 0.7, 0.9);
    p.rect(hx + 3, hy - 3, 2, 3, [8, 24, 44], a);
    p.set(hx + 4, hy - 3, [255, 255, 255], a);
    glowAt(p, hx, hy, 30, 22, [120, 255, 200], 0.5 * a);
    glowAt(p, x - 80, y + 12, 110, 40, [80, 240, 190], 0.4 * a);
}
// --- on the run ----------------------------------------------------------------------------
function lamps(c, on, power) {
    const { bg } = c;
    const steel = dye(tones('#2c3040', '#5c647c'), c.ambient);
    const order = [...LAMPS].sort((a, b) => a[1] - b[1]);
    for (const [u, d] of order) {
        const k = unit(d);
        const [x, y] = onSlope(u, d);
        const [, top] = onSlope(u, d, 0.72);
        for (let j = top; j < y; j++)
            bg.rect(x, j, k > 60 ? 2 : 1, 1, steel[k > 60 && j % 2 ? 1 : 0]);
        const e = u > 0 ? -1 : 1;
        bg.rect(min(x, x + e * k * 0.09), top, max(2, k * 0.1), max(1, k * 0.035), steel[1]);
    }
    c.touch.push({ id: 'floodlights', kind: 'flip', x: 170, y: 166, w: 44, h: 62, far: true });
    c.liveBg.push((p, m) => {
        const s = m.since('floodlights');
        const v = on ? max(power, 0.55) * (s < 1.2 ? (s < 0.25 || (s > 0.4 && s < 0.5) ? 0.25 : 1) : 1) : 0;
        if (!v)
            return;
        for (const [u, d] of order) {
            const k = unit(d);
            const [x, y] = onSlope(u, d, 0.72);
            const e = u > 0 ? -1 : 1;
            p.rect(x + (e < 0 ? -k * 0.09 : 0), y, max(2, k * 0.1), max(1, k * 0.03), [255, 255, 240]);
            glowAt(p, x + e * k * 0.05, y + 1, 6 + k * 0.3, 5 + k * 0.24, [214, 232, 255], 0.75 * v);
        }
    });
}
/** The chairlift: pylons, cable, and chairs going up with people in them and coming down with none. */
function lift(c, h, t, dark) {
    const { bg, time } = c;
    const green = dye(tones('#123c30', '#1c5c46', '#2f8460', '#5cb084'), h.amb);
    const HIGH = 0.66;
    const ARM = 0.17;
    // The hut at the top.
    const [hx, hy] = onSlope(LIFT, 0.1);
    bg.rect(hx - 9, hy - 7, 14, 8, dye([hex('#7a4c36')], h.amb)[0]);
    bg.rect(hx - 10, hy - 9, 16, 3, dye([hex('#f4f8ff')], h.amb)[0]);
    bg.rect(hx - 1, hy - 5, 3, 3, dark ? [255, 214, 140] : dye([hex('#2c3448')], h.amb)[0]);
    for (const d of TOWERS) {
        const k = unit(d);
        const [x, y] = onSlope(LIFT, d);
        const [, top] = onSlope(LIFT, d, HIGH);
        const w = max(1, round(k * 0.045));
        for (let i = 0; i < w; i++)
            bg.rect(x - w / 2 + i, top, 1, y - top + 1, green[min(3, i + 1)]);
        bg.rect(x - ARM * k - 1, top - 1, ARM * k * 2 + 2, max(1, round(k * 0.03)), green[2]);
        for (const e of [-1, 1])
            bg.rect(x + e * ARM * k - k * 0.03, top, max(1, k * 0.06), max(1, round(k * 0.03)), green[0]);
    }
    c.touch.push({ id: 'chairlift', kind: 'poke', x: 0, y: 134, w: 42, h: 66, far: true });
    const people = riders();
    c.liveBg.push((p, m) => {
        const steel = t([44, 48, 66]);
        for (const e of [-1, 1]) {
            const [a, b] = [onSlope(LIFT + e * ARM, 0, HIGH), onSlope(LIFT + e * ARM, LONG, HIGH)];
            p.line(a[0], a[1], b[0], b[1], steel);
        }
        const s = m.since('chairlift');
        const far = [1, -1].flatMap((e) => Array.from({ length: CHAIRS }, (_, k) => ({ e, k, d: chairAt(e, k, m.clock) }))).sort((a, b) => a.d - b.d);
        for (const { e, k, d } of far) {
            const z = unit(d);
            const [x, y] = onSlope(LIFT + e * ARM, d, HIGH);
            const sw = s < 4 ? sin(s * 6 + k) * (1 - s / 4) : 0.12 * sin(m.clock * 0.9 + k);
            const [cw, drop] = [max(2, z * 0.15), z * 0.17];
            const cx = x + sw * z * 0.05;
            p.line(x, y, cx, y + drop, steel);
            const seat = y + drop;
            p.rect(cx - cw / 2, seat, cw, max(1, z * 0.02), t([60, 160, 120]));
            p.rect(cx - cw / 2, seat - z * 0.07, cw, 1, t([60, 160, 120]));
            // (Going up on the left, their backs to us; none before the lifts open.)
            if (e === GOES_UP && time !== 'dawn' && (k * 7) % 11 < (dark ? 6 : 9))
                for (const [n, o] of [-0.28, 0.24].entries()) {
                    if (n && k % 4 === 0)
                        continue;
                    const px = cx + o * cw;
                    const tall = z * 0.1;
                    const w = max(1, round(z * 0.045));
                    const who = people[(k * 5 + n * 3) % people.length].k;
                    p.rect(px - w / 2, seat - tall * 0.75, w, tall * 0.7, t([[214, 48, 62], [38, 118, 206], [246, 176, 40], [30, 158, 128], [122, 78, 190]][who % 5]));
                    p.rect(px - w / 2, seat - tall * 1.05, w, max(1, tall * 0.35), t([[34, 34, 46], [240, 240, 244], [214, 60, 50]][who % 3]));
                    // Their skis hang down, and swing when they're made to.
                    const kick = s < 3 ? sin(s * 9 + n * 2) * (1 - s / 3) * z * 0.06 : 0;
                    p.line(px, seat + 1, px + kick, seat + tall * 0.6, t([40, 44, 66]));
                    p.line(px + kick - z * 0.03, seat + tall * 0.6 + 1, px + kick + z * 0.03, seat + tall * 0.6, t([232, 80, 70]));
                }
        }
    });
}
/** Everybody on the run, furthest first. */
function onTheRun(c, h, dark, power) {
    const all = riders().filter((r) => c.time !== 'dusk' || r.k % 3);
    c.liveBg.push((p, m) => {
        const now = all.flatMap((r) => {
            const a = riding(r, m.clock);
            return a ? [{ r, a }] : [];
        }).sort((u, v) => u.a.d - v.a.d);
        for (const { r, a } of now) {
            const [x, y] = onSlope(a.u, a.d);
            if (y > 262)
                continue;
            const v = dark ? lamplight(a.u, a.d) * power : 0;
            const amb = h.amb.map((q, i) => (min(255, q) * (1 - v) + [255, 250, 236][i] * v) / 255);
            const lit = (q) => [q[0] * amb[0], q[1] * amb[1], q[2] * amb[2]];
            drawRider(p, x, y, tallAt(a.d), r, a, lit, m.clock, m.on ? 0.55 + 0.45 * m.highs : 0.6);
        }
    });
}
/** Before the lifts open, the snowcat's up and down it, leaving cords. */
function snowcat(c, t) {
    c.liveBg.push((p, m) => {
        const u = mod(m.clock * 0.011, 2);
        const down = u < 1;
        const d = 2.5 + 7.6 * (down ? u : 2 - u);
        const k = unit(d);
        const [x, y] = onSlope(0.1, d);
        const [w, hh] = [k * 0.36, k * 0.25];
        const red = ramp(t([226, 62, 46]));
        for (const e of [-1, 1])
            p.rect(x + e * w * 0.36 - w * 0.13, y - hh * 0.36, w * 0.26, hh * 0.4, t([34, 34, 46]));
        p.rect(x - w * 0.4, y - hh * 0.62, w * 0.8, hh * 0.4, red[2]);
        p.rect(x - w * 0.3, y - hh, w * 0.6, hh * 0.42, red[1]);
        p.rect(x - w * 0.24, y - hh * 0.92, w * 0.48, hh * 0.28, t([150, 206, 230]));
        p.rect(x - w * 0.62, y - hh * 0.12, w * 1.24, hh * 0.24, t([246, 190, 50]));
        for (let i = -w * 0.6; i < w * 0.6; i += 2)
            p.set(x + i, y + hh * 0.14 + mod(i * 7, 3), [255, 255, 255]);
        for (const e of [-1, 1]) {
            p.rect(x + e * w * 0.3 - 1, y - hh * 0.5, 2, 2, [255, 250, 214]);
            glowAt(p, x + e * w * 0.3, y - hh * 0.3, 12 + k * 0.1, 10, [255, 240, 190], 0.55);
        }
        const v = m.on ? m.bass : 0.5 + 0.5 * sin(m.clock * 5);
        p.rect(x - 1, y - hh * 1.12, 2, 2, [255, 176, 50]);
        glowAt(p, x, y - hh * 1.1, 26, 18, [255, 160, 40], 0.2 + 0.7 * v);
    });
}
// --- on our side of it ----------------------------------------------------------------------
/** Walls of logs. */
function logs(p, x, y, w, hh, seed, cols = LOG) {
    for (let j = 0; j < hh; j++)
        for (let i = 0; i < w; i++) {
            const row = floor(j / 4);
            const f = j % 4;
            p.set(x + i, y + j, tone(cols, 0.52 + (f === 0 ? 0.26 : f === 3 ? -0.4 : 0) + (rough((x + i) / 9, row * 3 + seed, seed, 2) - 0.5) * 0.7, x + i, y + j));
        }
}
/** Snow lying along a roof from (x0, y0) to (x1, y1), `deep` px of it, hanging over the end. */
function snowed(p, x0, y0, x1, y1, deep, seed) {
    const n = max(abs(x1 - x0), 1);
    for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n;
        const y = y0 + ((y1 - y0) * i) / n;
        const up = deep * (0.75 + 0.5 * noise(x / 9, 1, seed));
        for (let j = 0; j < up; j++)
            p.set(x, y - j, tone(SNOW, 0.3 + (j / up) * 0.75, round(x), round(y - j)));
    }
}
function cabin(c, x, y, w, dark) {
    const { fg } = c;
    const hh = 24;
    shadow(fg, x, y + 1, w >> 1, 0.2);
    logs(fg, x - w / 2, y - hh, w, hh, x);
    // Its gable to us.
    for (let j = 0; j < 22; j++)
        fg.rect(x - w / 2 + 2 + j * (w / 2 / 23), y - hh - j, w - 4 - j * (w / 23), 1, LOG[j % 4 === 3 ? 0 : 2]);
    for (const e of [-1, 1])
        snowed(fg, x + e * (w / 2 + 5), y - hh + 3, x, y - hh - 21, 6, x + e);
    fg.rect(x - 4, y - 16, 9, 16, hex('#6a2c2c'));
    fg.rect(x - 3, y - 15, 7, 15, hex('#8c3c34'));
    fg.set(x + 2, y - 8, hex('#f0c860'));
    const panes = [[x - w * 0.33, y - 16], [x + w * 0.2, y - 16], [x - 4, y - 34]];
    for (const [i, j] of panes) {
        fg.rect(i - 1, j - 1, 11, 10, LOG[0]);
        fg.rect(i - 1, j + 9, 11, 1, SNOW[4]);
    }
    const chimney = x + w * 0.24;
    fg.rect(chimney, y - 52, 7, 18, hex('#6a6068'));
    for (let j = 0; j < 18; j += 3)
        fg.rect(chimney, y - 52 + j, 7, 1, hex('#4a424e'));
    fg.rect(chimney - 1, y - 54, 9, 3, SNOW[4]);
    if (dark)
        c.lights.push({ x, y: y - 4, rx: w * 0.9, ry: 26, col: [255, 180, 96], a: 0.75 });
    c.live.push((p, m) => {
        if (x < c.from - w || x > c.to + w)
            return;
        for (const [n, [i, j]] of panes.entries()) {
            const v = dark ? 0.8 + 0.2 * sin(m.clock * 0.7 + n) : 0;
            p.rect(i, j, 9, 8, dark ? mix([190, 110, 50], [255, 220, 140], v) : mix([90, 124, 150], [170, 206, 226], (i % 3) * 0.2));
            p.rect(i + 4, j, 1, 8, LOG[1]);
            p.rect(i, j + 3, 9, 1, LOG[1]);
            if (dark)
                glowAt(p, i + 4, j + 4, 13, 11, [255, 190, 100], 0.4 * v);
        }
        smoke(p, m, chimney + 3, y - 56, dark, 0.7);
    });
}
/** Wood smoke, going up and off to the right; there's more of it with the middle of the song. */
function smoke(p, m, x, y, dark, big) {
    const v = m.on ? 0.35 + 0.75 * m.mids : 0.5;
    for (let k = 0; k < 22; k++) {
        const a = mod(m.clock * 0.085 + k / 22, 1);
        const r = (2 + a * 9) * big * (0.55 + 0.6 * v);
        const [sx, sy] = [x + a * a * 26 + 4 * sin(a * 7 + m.clock * 0.5), y - a * 52 * big];
        const col = dark ? [122, 130, 168] : [226, 230, 242];
        const e = v * (1 - a) * 0.6;
        for (let j = -r; j <= r; j++)
            for (let i = -r; i <= r; i++)
                if (hypot(i, j) < r * (0.75 + 0.3 * bayer(round(sx + i), round(sy + j))))
                    p.set(sx + i, sy + j, col, e * 0.6);
    }
}
const PARTY = [
    { x: 372, at: 0.1, top: '#d8323e', bottom: '#2c3048', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'long', arms: 'up' },
    { x: 389, at: 0.35, top: '#2a78c8', bottom: '#4a4658', skin: '#8d5636', hair: '#2b2333', hairStyle: 'cap', arms: 'one' },
    { x: 406, at: 0, top: '#f0b030', bottom: '#2c3048', skin: '#d9a07a', hair: '#4a2f22', hairStyle: 'bun', arms: 'glass' },
    { x: 423, at: 0.5, top: '#2a9a7a', bottom: '#5a4a5a', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'short', arms: 'up' },
    { x: 524, at: 0.2, top: '#e86aa8', bottom: '#3a3f5c', skin: '#eec1a0', hair: '#e0bd6a', hairStyle: 'bun', arms: 'up' },
    { x: 541, at: 0.05, top: '#7a50b8', bottom: '#2c3048', skin: '#b97a52', hair: '#2b2333', hairStyle: 'long', arms: 'glass' },
    { x: 558, at: 0.42, top: '#f07a34', bottom: '#4a4658', skin: '#f0c8a8', hair: '#a3a3ab', hairStyle: 'cap', arms: 'one' },
];
/** The lodge, its deck, and whoever's on it. */
function lodge(c, shade, bulbs, time, dark) {
    const { fg, pal } = c;
    const night = time === 'night';
    const t = tinter(c);
    const [X, BASE, WALL] = [480, 253, 209];
    const NEON = [[255, 90, 150], [90, 210, 255], [255, 196, 70], [150, 110, 255], vivid(pal.accent, 0.62)];
    // The long wing, then the big gable in front of it.
    logs(fg, 396, 216, 172, BASE - 216, 121);
    for (let j = 0; j < 18; j++)
        fg.rect(390 + j * 1.3, 216 - j, 184 - j * 2.6, 1, tone(SNOW, 0.35 + j * 0.035, j, 0));
    for (let x = 391; x < 573; x++)
        if (abs(x - X) > 44)
            for (let j = 0; j < 3 + 7 * speck(floor(x / 3), 1, 122) * (x % 3 === 1 ? 1 : 0.3); j++)
                fg.set(x, 217 + j, [206, 230, 250]);
    const roof = (x) => 156 + abs(x - X) * 0.86;
    for (let x = X - 58; x <= X + 58; x++)
        for (let y = round(roof(x)); y < BASE; y++)
            if (y > WALL || abs(x - X) < 58) {
                const f = mod(x - X, 6);
                if (abs(x - X) < 52)
                    fg.set(x, y, tone(LOG, 0.44 + (f === 0 ? -0.3 : f === 1 ? 0.2 : 0) + (rough(x / 3, y / 16, 123, 2) - 0.5) * 0.6, x, y));
            }
    for (const e of [-1, 1]) {
        paint(fg, limb([[X + e * 62, roof(X + 62) + 3], [X, 158]], [2.6, 2.6]), ramp(hex('#6a4028')), { sh: 1, hi: 1 });
        snowed(fg, X + e * 65, roof(X + 65) + 1, X, 155, 8, 124 + e);
    }
    // The chimney, of round stones.
    for (let x = 532; x < 550; x++)
        for (let y = 160; y < 210; y++)
            fg.set(x, y, tone(tones('#4a4652', '#6e6872', '#948c90', '#bab0ac'), 0.5 + (speck(floor((x + (floor(y / 5) % 2) * 3) / 6), floor(y / 5), 125) - 0.5) * 0.8 - (y % 5 === 0 ? 0.4 : 0) + (x < 535 ? 0.2 : x > 546 ? -0.25 : 0), x, y));
    fg.rect(530, 157, 22, 4, SNOW[4]);
    fg.rect(530, 160, 22, 1, SNOW[1]);
    // Glass, to the top of the gable: each pane is a part of the song.
    const panes = [];
    for (let i = -4; i < 4; i++) {
        const px = X + i * 11 + 1;
        const top = max(roof(px), roof(px + 9)) + 9;
        for (const [n, [y0, y1]] of [[0, 188], [190, 206], [212, 234]].entries()) {
            const y = max(y0, round(top));
            if (y1 - y > 4)
                panes.push({ x: px, y, w: 9, h: y1 - y, k: (i + 4) * 3 + n });
        }
    }
    for (const x of [404, 418, 542, 556])
        panes.push({ x, y: 224, w: 10, h: 13, k: x });
    for (const w of panes)
        fg.rect(w.x - 1, w.y - 1, w.w + 2, w.h + 2, LOG[0]);
    // A sign, and a pair of old skis crossed over the door.
    paint(fg, box(X - 21, 196, 43, 11), ramp(hex('#3c5a4a')), { sh: 1, hi: 1 });
    bigText(fg, X - 17, 199, 'BASECAMP', [250, 240, 214], 1);
    // The deck.
    const [D0, D1, DY] = [356, 578, 251];
    for (let y = DY; y < DY + 9; y++)
        for (let x = D0; x < D1; x++)
            fg.set(x, y, tone(LOG, 0.66 + (y === DY ? 0.2 : 0) + (mod(x + y * 3, 13) === 0 ? -0.4 : 0) + (speck(floor((x + y * 3) / 13), 1, 126) - 0.5) * 0.35, x, y));
    for (let x = D0; x < D1; x++)
        for (let y = DY + 9; y < DY + 15; y++)
            fg.set(x, y, LOG[mod(x, 8) < 2 ? 1 : 0]);
    for (let k = 0; k < 3; k++)
        fg.rect(D0 - 5 - k * 4, DY + 3 + k * 4, 5 + k * 0, 12 - k * 4, LOG[3 - k]);
    for (let x = D0; x < D1; x++)
        if (speck(floor(x / 5), 3, 127) > 0.35)
            fg.rect(x, DY + 13 - 3 * noise(x / 6, 1, 128), 1, 5, SNOW[3]);
    // Skis stuck in the snow in front of it, while their people are otherwise engaged.
    for (let k = 0; k < 10; k++) {
        const x = 386 + k * 8 + (k > 4 ? 88 : 0) + (speck(k, 1, 129) - 0.5) * 4;
        const col = ramp([hex('#e04a50'), hex('#2f8ac8'), hex('#f0b440'), hex('#3a9a78'), hex('#f0f0f6'), hex('#7a54b0')][k % 6]);
        const y = 276 - (k % 3) * 2;
        if (time === 'dawn')
            break;
        const lean = (speck(k, 2, 129) - 0.5) * 5;
        paint(fg, limb([[x, y], [x + lean, y - (k % 4 === 0 ? 19 : 25)]], k % 4 === 0 ? [2, 2.2] : [0.8, 0.8]), col, { sh: 0, hi: 1, line: k % 4 === 0 });
        if (k % 4)
            paint(fg, limb([[x + 3, y], [x + 3 + lean, y - 24]], [0.8, 0.8]), col, { sh: 1, hi: 0, line: false });
        for (let i = -3; i < 6; i++)
            fg.set(x + i, y + 1, SNOW[1]);
    }
    stands(c, box(X - 60, 170, 120, 80), BASE);
    // The bell on its post.
    const BELL = [350, 234];
    fg.rect(BELL[0] - 6, 226, 2, 32, LOG[1]);
    fg.rect(BELL[0] - 6, 226, 11, 2, LOG[2]);
    fg.rect(BELL[0] - 6, 224, 12, 2, SNOW[4]);
    c.touch.push({ id: 'bell', kind: 'poke', x: BELL[0] - 9, y: 222, w: 19, h: 28 });
    c.touch.push({ id: 'dj', kind: 'poke', x: 460, y: 212, w: 40, h: 40 });
    // Strings of bulbs: from the gable to a pole at either end of the deck.
    const strung = [];
    for (const [a, b] of [[[X - 6, 164], [362, 206]], [[X + 6, 164], [574, 204]], [[362, 206], [424, 214]], [[574, 204], [536, 213]]])
        strung.push(...wire(fg, a, b, 12, 7));
    for (const x of [362, 574])
        fg.rect(x, 205, 2, 50, LOG[1]);
    c.touch.push({ id: 'string', kind: 'flip', x: 366, y: 188, w: 62, h: 26 }, { id: 'string', kind: 'flip', x: 520, y: 184, w: 50, h: 24 });
    if (bulbs)
        c.lights.push({ x: 420, y: 236, rx: 100, ry: 50, col: [255, 196, 120], a: dark ? 0.9 : 0.25 }, { x: 545, y: 236, rx: 70, ry: 50, col: [255, 196, 120], a: dark ? 0.9 : 0.25 });
    if (dark)
        c.lights.push({ x: X, y: 262, rx: 150, ry: 42, col: [255, 176, 110], a: 0.95 });
    // Flags along the eaves: by day they're what plays the whole song.
    const FLAGS = 19;
    const party = { dawn: 0, day: 0.35, dusk: 0.5, night: 1 }[time];
    c.live.push((p, m) => {
        // The windows: at night they go up and down with the bass, and all their colours with what's over it.
        const dj = m.since('dj');
        const drop = dj < 5 ? smooth(dj / 0.3) * (1 - dj / 5) : 0;
        for (const w of panes) {
            const col = NEON[mod(w.k + floor(m.near / 4), 5)];
            const v = m.on ? 0.2 + 0.85 * m.bass * (0.75 + 0.25 * sin(w.k * 2 + m.roll)) + 0.2 * m.dip : 0.45;
            const inside = night ? mix(mix([96, 44, 50], [255, 206, 120], min(1, v)), col, 0.3 + 0.3 * drop) : dark ? mix([170, 96, 52], [255, 212, 130], min(1, 0.3 + 0.7 * v)) : mix(t([70, 104, 136]), t([190, 224, 242]), clamp01(0.25 + ((w.x + w.y) % 23) / 40 + 0.55 * (m.on ? m.bass : 0)));
            p.rect(w.x, w.y, w.w, w.h, inside);
            if (w.h > 12)
                p.rect(w.x, w.y + (w.h >> 1), w.w, 1, LOG[1]);
            if (dark && w.k % 2 === 0)
                glowAt(p, w.x + 4, w.y + w.h / 2, 17, 15, night ? mix([255, 190, 100], col, 0.4) : [255, 190, 100], (night ? 0.55 : 0.3) * min(1, v));
        }
        // People inside, seen against it.
        if (time !== 'dawn')
            for (let k = 0; k < 5; k++) {
                const x = X - 38 + k * 18 + 3 * sin(m.clock * 0.3 + k * 2);
                p.rect(x, 219 + (m.on ? m.dip * (k % 2) : 0), 4, 4, [50, 28, 44], 0.75);
                p.rect(x - 1, 223 + (m.on ? m.dip * (k % 2) : 0), 6, 11, [50, 28, 44], 0.75);
            }
        smoke(p, m, 541, 154, dark, 1.05);
    });
    c.live.push((p, m) => {
        // The flags.
        for (let k = 0; k < FLAGS; k++) {
            const u = k / (FLAGS - 1);
            const x = 394 + u * 170;
            if (abs(x - X) < 60)
                continue;
            const v = m.on ? 0.25 + 0.75 * heard(m, u) : 0.35 + 0.1 * sin(m.clock + k);
            const top = 208 - 22 * v;
            p.line(x, 208, x, top, t([90, 70, 70]));
            const col = t(NEON[k % 5]);
            for (let i = 0; i < 9; i++)
                p.rect(x + 1 + i, top + 1.3 * sin(m.clock * 5 - i * 0.7 + k), 1, 6 - i * 0.35, mix(col, INK, 0.12 * (1 + sin(m.clock * 5 - i * 0.7 + k))));
        }
        if (bulbs)
            for (const [k, [x, y]] of strung.entries()) {
                if (x < c.from || x > c.to)
                    continue;
                const v = m.on ? 0.35 + 0.65 * m.mids * (0.7 + 0.3 * sin(k * 1.7 + m.roll)) : 0.75;
                p.rect(x, y, 2, 2, mix([190, 120, 60], [255, 246, 200], v));
                glowAt(p, x + 1, y + 1, 8, 8, [255, 200, 110], (dark ? 0.8 : 0.4) * v);
            }
    });
    c.live.push((p, m) => {
        const dj = m.since('dj');
        const drop = dj < 5 ? smooth(dj / 0.3) * (1 - dj / 5) : 0;
        if (time === 'dawn') {
            // Somebody sweeping last night off the deck.
            const x = 420 + 26 * sin(m.clock * 0.16);
            extra(p, x, DY + 5, { top: '#4a6a8a', bottom: '#3a3444', skin: '#d9a07a', hair: '#a3a3ab', hairStyle: 'cap', arms: 'mop', shade }, m.t, 0.2, m.pace, 0.52);
        }
        else {
            // Speakers, and the DJ between them.
            for (const x of [444, 516]) {
                p.rect(x - 8, 226, 17, 27, [26, 24, 34]);
                p.rect(x - 8, 226, 17, 1, [80, 76, 96]);
                for (const [y, r] of [[232, 3], [244, 6]]) {
                    const v = m.on ? m.bass * (0.6 + 0.4 * m.dip) : 0;
                    flat(p, ell(x, y, r), mix([64, 60, 82], [150, 146, 176], v));
                    flat(p, ell(x, y, max(1, round(r * (0.35 + 0.45 * v)))), mix([24, 22, 32], NEON[1], 0.8 * v));
                }
                if (m.on && m.bass > 0.25)
                    for (let g = 0; g < 26; g++)
                        p.set(x + cos((g / 13) * PI) * (10 + 7 * mod(m.roll, 1)), 240 + sin((g / 13) * PI) * (13 + 7 * mod(m.roll, 1)), NEON[1], 0.6 * m.bass * (1 - mod(m.roll, 1)));
            }
            extra(p, X, DY - 2, { top: dark ? '#f0f0f8' : '#d8323e', bottom: '#2c3048', skin: '#8d5636', hair: '#2b2333', hairStyle: 'cap', arms: drop > 0.1 ? 'up' : 'one', shade }, m.t, 0.5 + 0.5 * m.energy, m.pace, 0.62);
            p.rect(X - 17, 238, 35, 14, [34, 30, 46]);
            p.rect(X - 18, 237, 37, 2, [92, 88, 112]);
            for (let k = 0; k < 11; k++) {
                const v = level(m, k, 11);
                for (let j = 0; j < 4; j++)
                    p.rect(X - 15 + k * 3, 249 - j * 3, 2, 2, NEON[j], 0.16 + 0.84 * clamp01(v * 4 - j));
            }
            for (const e of [-1, 1])
                p.rect(X + e * 9 - 3, 235, 6, 2, [180, 180, 200]);
        }
        // Lamps over them, once it's dark: they swing about, and don't flash.
        if (dark)
            for (const [k, x] of [404, 432, 528, 556].entries()) {
                const col = NEON[k % 5];
                const at = x + 16 * sin((m.on ? m.roll * 0.4 : m.clock * 0.3) + k * 1.6);
                const v = (night ? 0.5 : 0.25) * (m.on ? 0.3 + 0.7 * m.energy : 0.3) + 0.4 * drop;
                glowAt(p, at, DY + 3, 24, 9, col, v);
                glowAt(p, at, DY - 14, 14, 22, col, v * 0.45);
            }
        if (drop > 0)
            for (let k = 0; k < 130; k++) {
                // The drop: all the paper there is.
                const a = dj * (0.55 + 0.5 * speck(k, 1, 131));
                const x = X + (speck(k, 2, 131) - 0.5) * 230 * min(1, a * 1.2) + 4 * sin(a * 4 + k);
                const y = 232 - 74 * sin(min(PI / 2, a * 2)) * (0.4 + 0.6 * speck(k, 3, 131)) + 30 * max(0, a - 0.7) ** 1.4;
                if (y < DY + 8)
                    p.rect(x, y, mod(floor(dj * 7) + k, 3) ? 2 : 1, mod(floor(dj * 7) + k, 3) ? 1 : 2, NEON[k % 5]);
            }
        // And the party: in their boots, on the beat. The louder it is, the more of them.
        if (party)
            for (const g of PARTY) {
                if (g.x < c.from - 20 || g.x > c.to + 20)
                    continue;
                const keen = max(m.on ? m.energy : 0, drop);
                const there = night ? 1 : g.at < party ? 1 : 0;
                if (!there)
                    continue;
                const up = keen > g.at + 0.12;
                extra(p, g.x, DY + 5, { ...g, arms: up ? g.arms : 'glass', shade }, m.t + (g.x % 2), up ? 0.6 + 0.4 * keen : 0.15, m.pace, 0.55);
                for (const e of [-1, 1])
                    p.rect(g.x + e * 2 - 1, DY + 3, 3, 3, [40, 40, 54]);
            }
        // The rail in front of them all.
        const wood = t(LOG[3]);
        for (let x = D0; x <= D1; x += 12)
            p.rect(x, DY - 4, 1, 12, t(LOG[2]));
        p.rect(D0, DY - 4, D1 - D0, 1, wood);
        p.rect(D0, DY - 5, D1 - D0, 1, t(SNOW[4]));
        if (dark)
            p.rect(D0, DY - 4, D1 - D0, 1, [255, 190, 110], 0.4);
        // The bell.
        const s = m.since('bell');
        const sw = s < 3 ? sin(s * 11) * 3.4 * (1 - s / 3) : 0;
        const brass = ramp(t(hex('#e0a83c')));
        paint(p, poly([[BELL[0] - 2 + sw * 0.3, 229], [BELL[0] + 2 + sw * 0.3, 229], [BELL[0] + 5 + sw, 238], [BELL[0] - 5 + sw, 238]]), brass, { sh: 1, hi: 1 });
        p.rect(BELL[0] - 1 + sw * 1.5, 238, 2, 2, brass[0]);
        if (s < 1.6)
            for (let q = 0; q < 3; q++) {
                const r = 8 + (s + q * 0.25) * 17;
                for (let g = 0; g < 40; g++)
                    if (g % 2)
                        p.set(BELL[0] + cos((g / 20) * PI) * r, 234 + sin((g / 20) * PI) * r, [255, 224, 130], max(0, 1 - s / 1.6));
            }
    });
}
/** The board with the runs on it. There's something small and green in the lake, and next to it, a bell. */
function trailMap(c, on) {
    const { fg } = c;
    const [x, y] = [116, 228];
    for (const e of [3, 41])
        fg.rect(x + e, y, 3, 37, LOG[1]);
    shadow(fg, x + 23, y + 37, 24, 0.18);
    fg.rect(x, y, 47, 28, LOG[0]);
    fg.rect(x + 1, y + 1, 45, 26, hex('#9cc8e8'));
    for (let i = 0; i < 45; i++) {
        const top = 15 - 11 * max(0, 1 - abs(i - 30) / 15) - 7 * max(0, 1 - abs(i - 9) / 11);
        for (let j = round(top); j < 26; j++)
            fg.set(x + 1 + i, y + 1 + j, j > 20 && i < 21 ? hex('#2c74b8') : (i * 5 + j * 3) % 11 < 1 ? hex('#5a9070') : hex('#f2f6fb'));
    }
    for (const [k, col] of ['#2e9a54', '#2468c8', '#24242e'].entries())
        for (let j = 0; j < 13; j++)
            fg.set(x + 27 + k * 5 + round(2 * sin(j * 0.8 + k)), y + 8 + j + k, hex(col));
    // Her.
    for (const [i, j] of [[5, 22], [5, 21], [6, 20], [8, 22], [9, 21], [10, 22], [12, 22], [13, 21], [14, 22]])
        fg.set(x + i, y + j + 1, hex('#1c6a3c'));
    fg.rect(x + 18, y + 22, 3, 2, hex('#e8a824'));
    fg.set(x + 19, y + 21, hex('#e8a824'));
    fg.set(x + 19, y + 24, hex('#8a5a14'));
    for (let i = -2; i < 49; i++)
        for (let j = 0; j < 3 + 2 * noise(i / 7, 1, 141); j++)
            fg.set(x + i, y - 1 - j, SNOW[j ? 4 : 2]);
    c.touch.push({ id: 'map', kind: 'flip', x: x - 1, y: y - 3, w: 49, h: 34 });
    if (on)
        c.lights.push({ x: x + 23, y: y + 14, rx: 44, ry: 30, col: [255, 232, 180], a: 0.9 });
    c.live.push((p, m) => {
        if (on) {
            p.rect(x + 6, y - 1, 35, 1, [255, 246, 210]);
            glowAt(p, x + 23, y + 6, 32, 20, [255, 226, 160], 0.4);
        }
        // Touched, the runs light up one after another; then she does, and the bell.
        const s = m.since('map');
        if (s < 6)
            for (let k = 0; k < 3; k++)
                for (let j = 0; j < min(13, (s - k * 0.35) * 22); j++)
                    p.set(x + 27 + k * 5 + round(2 * sin(j * 0.8 + k)), y + 8 + j + k, [[120, 255, 150], [120, 200, 255], [255, 220, 120]][k]);
        if (s > 1 && s < 9) {
            const v = 0.5 + 0.5 * sin(s * 6);
            glowAt(p, x + 9, y + 22, 11, 7, [110, 255, 160], 0.8 * v);
            glowAt(p, x + 19, y + 23, 7, 6, [255, 210, 90], 0.8 * (1 - v));
        }
    });
}
function firePit(c, on) {
    const { fg } = c;
    const [x, y] = [90, 270];
    shadow(fg, x, y + 3, 17, 0.25);
    for (let k = 0; k < 9; k++)
        paint(fg, ell(round(x + cos((k / 9) * 2 * PI) * 12), round(y + sin((k / 9) * 2 * PI) * 4), 3, 2), ramp(hex(k % 2 ? '#7a7280' : '#928a94')), { sh: 1, hi: 1 });
    for (let i = -16; i <= 16; i++)
        for (let j = -6; j <= 8; j++)
            if (hypot(i / 9, j / 3) < 1)
                fg.set(x + i, y + j, hex('#2c2430'));
    // Two logs to sit on.
    for (const e of [-1, 1])
        paint(fg, limb([[x + e * 23 - 5, y + 5], [x + e * 23 + 5, y + 7]], [2.6, 2.6]), ramp(LOG[2]), { sh: 1, hi: 1 });
    c.touch.push({ id: 'firepit', kind: 'flip', x: x - 16, y: y - 22, w: 32, h: 30 });
    if (on)
        c.lights.push({ x, y: y - 4, rx: 86, ry: 40, col: [255, 150, 70], a: isDark(c.time) ? 1.1 : 0.25 });
    c.live.push((p, m) => {
        if (on)
            campfire(p, x, y + 1, m, 0.62);
        else
            steam(p, x, y - 4, m, 0.6);
    });
}
function snowman(c, t) {
    const { fg, pal } = c;
    const [x, y] = [54, 264];
    const white = [SNOW[0], SNOW[2], SNOW[4], SNOW[5], SNOW[5]];
    shadow(fg, x, y, 12, 0.24);
    paint(fg, ell(x, y - 7, 9, 8), white, { sh: 3, hi: 1, line: false });
    paint(fg, ell(x, y - 19, 6, 6), white, { sh: 2, hi: 1, line: false });
    for (const j of [0, 4, 8])
        fg.rect(x, y - 21 + j, 1, 1, INK);
    for (const e of [-1, 1])
        fg.line(x + e * 6, y - 19, x + e * 14, y - 25 + (e > 0 ? 3 : 0), LOG[0]);
    c.touch.push({ id: 'snowman', kind: 'poke', x: x - 12, y: y - 42, w: 24, h: 42 });
    stands(c, box(x - 7, y - 36, 14, 36), y);
    c.live.push((p, m) => {
        // He nods along, and tips his hat to anybody who asks.
        const s = m.since('snowman');
        const tip = s < 2.4 ? sin(min(1, s / 0.4) * (PI / 2)) * min(1, (2.4 - s) / 0.4) : 0;
        const nod = m.on ? round(m.dip * 1.6) : 0;
        const w = white.map(t);
        paint(p, ell(x, y - 28 + nod, 5, 5), w, { sh: 2, hi: 0, line: false });
        for (const e of [-1, 1])
            p.rect(x + e * 2, y - 30 + nod, 1, 2, INK);
        p.rect(x, y - 28 + nod, 4, 1, t([244, 130, 40]));
        for (const i of [-2, -1, 0, 1, 2])
            p.set(x + i, y - 25 + nod - (abs(i) === 2 ? 1 : 0), INK);
        const scarf = ramp(t(pal.primary));
        p.rect(x - 5, y - 24 + nod, 11, 2, scarf[2]);
        p.rect(x + 3, y - 23 + nod, 2, 7, scarf[1]);
        const [hx, hy] = [x + tip * 9, y - 33 + nod - tip * 9];
        p.rect(hx - 6, hy, 13, 1, t([40, 34, 52]));
        p.rect(hx - 3, hy - 6, 7, 6, t([52, 46, 66]));
        p.rect(hx - 3, hy - 2, 7, 1, t(pal.accent));
        if (tip > 0.5)
            p.rect(x - 2, y - 34 + nod, 5, 1, t(SNOW[4]));
    });
}
/** Somebody has the right idea. */
function hotTub(c, t, dark) {
    const { fg } = c;
    const [x, y] = [0, 266];
    shadow(fg, x, y + 1, 21, 0.24);
    for (let i = -19; i <= 19; i++)
        for (let j = 0; j < 14; j++)
            fg.set(x + i, y - 13 + j + 2 * sqrt(1 - (i / 20) ** 2), tone(LOG, 0.55 + (mod(i, 5) === 0 ? -0.4 : 0) - i * 0.012, x + i, j));
    for (const j of [3, 9])
        for (let i = -19; i <= 19; i++)
            fg.set(x + i, y - 13 + j + 2 * sqrt(1 - (i / 20) ** 2), hex('#4c4a5a'));
    c.touch.push({ id: 'hottub', kind: 'poke', x: x - 20, y: y - 32, w: 40, h: 34 });
    if (dark)
        c.lights.push({ x, y: y - 10, rx: 44, ry: 24, col: [90, 220, 255], a: 0.7 });
    c.live.push((p, m) => {
        if (x < c.from - 30 || x > c.to + 30)
            return;
        const s = m.since('hottub');
        for (let i = -18; i <= 18; i++)
            for (let j = -4; j <= 3; j++)
                if (hypot(i / 18.5, j / 4) < 1) {
                    const n = noise(i / 4 + m.clock, j / 1.4 - m.clock, 151);
                    p.set(x + i, y - 13 + j, dark ? mix([40, 150, 200], [170, 246, 255], n) : t(mix([70, 160, 200], [220, 246, 255], n)));
                }
        for (const [k, e] of [-9, 7].entries()) {
            const wave = s < 3.4;
            const up = wave ? round(2 * abs(sin(s * 4 + k))) : m.on ? round(m.dip) : 0;
            const [hx, hy] = [x + e, y - 21 - up];
            const skin = ramp(t(hex(k ? '#8d5636' : '#f0c8a8')));
            p.rect(hx - 4, hy + 6, 9, 4 + up, skin[2]);
            paint(p, ell(hx, hy + 2, 4, 4), skin, { sh: 1, hi: 0 });
            p.rect(hx - 4, hy - 3, 9, 3, t(k ? [230, 80, 90] : [60, 130, 210]));
            p.rect(hx - 1, hy - 5, 3, 2, t([250, 250, 255]));
            for (const q of [-2, 2])
                p.set(hx + q, hy + 2, INK);
            if (wave) {
                const a = sin(s * 12 + k) * 3;
                p.line(hx + (k ? 4 : -4), hy + 7, hx + (k ? 8 : -8) + a, hy - 5, skin[2]);
                p.rect(hx + (k ? 7 : -9) + a, hy - 7, 3, 3, skin[3]);
            }
        }
        if (s < 1.2)
            for (let k = 0; k < 26; k++)
                p.set(x + (speck(k, 1, 152) - 0.5) * (30 + 26 * s), y - 14 - 40 * s * (1 - s / 1.2) * speck(k, 2, 152), [220, 246, 255]);
        for (const e of [-11, 2, 13])
            steam(p, x + e, y - 22, m, 0.5);
    });
}
/** Close to: boughs with snow on them at the top corners, a rack of skis and a drift at the bottom ones. */
function nearUs(c) {
    const { close, edge, T, B } = c;
    for (const e of [-1, 1]) {
        const x0 = e < 0 ? edge.l : edge.r;
        for (let k = 0; k < 5; k++) {
            const [y, long] = [T + 4 + k * 13, 92 - k * 13];
            for (let i = 0; i < long; i++) {
                const [x, by] = [x0 - e * i, y + i * 0.2 + 3 * sin(i * 0.05 + k)];
                close.rect(x, by, 1, 2, FIR[0]);
                const w = 9 * (1 - i / long) + 2;
                for (let j = 0; j < w; j++)
                    close.set(x - e * j * 0.5, by + 1 + j, FIR[1 + ((i + j) % 3)]);
                if (noise(i / 7, k, 161) > 0.42)
                    for (let j = 0; j < 3; j++)
                        close.set(x, by - j, SNOW[j ? 4 : 2]);
            }
        }
        for (let i = 0; i < 108; i++) {
            const top = 25 * (1 - i / 108) ** 1.4 + 3 * noise(i / 13, 1, 162);
            for (let j = 0; j < top; j++)
                close.set(x0 - e * i, B - j, tone(SNOW, 0.45 + (j / top) * 0.5 + (rough(i / 9, j / 4, 163, 2) - 0.5) * 0.4, i, j));
        }
    }
    const x = edge.l + 22;
    for (const [k, col] of ['#e04a50', '#2f8ac8', '#f0b440', '#7a54b0'].entries()) {
        const r = ramp(hex(col));
        for (const s of [0, 5])
            paint(close, limb([[x + k * 14 + s, B - 12], [x + k * 14 + s + 3, B - 66 + (k % 2) * 7]], [1.6, 1.6]), r, { sh: 1, hi: 1 });
    }
    close.rect(x - 8, B - 44, 66, 4, LOG[2]);
    close.rect(x - 8, B - 45, 66, 2, SNOW[4]);
}
