/**
 * Band Class art — a ski resort high over Lake Tahoe. It isn't any one of the
 * real ones: it's put together from the user's photographs of several.
 *
 * It's about the far peak, on the right, where the gondola comes in from the
 * near one and skiers with lamps wind down at night under the northern
 * lights. The run comes down toward us on the left, from the near peak, with
 * a chairlift beside it (riders.ts has who's on the run; resort.ts, the lift,
 * the gondola, and where everybody comes from); the lodge, and the party on its deck, are at
 * our side on the right. People are half as big here as in other rooms.
 */
import { drift, hex, mix, rng, smoothly, sprite } from '../pixel';
import { sizeIn } from '../../core/catalog';
import { standBoard } from './boards';
import { bayer, noise, patch, rough, speck, tone, vivid } from './canvas';
import { bar as level, curtains, heard, starlight } from './lights';
import { along, campfire, clouds, dye, fir, soil, tinter, tones } from './land';
import { ARRIVE, HEAD_AT, LIFT, Stood, UPPER_TOWERS, TOWERS, chairlift, farHouse, footpath, gondola, gondolaWires, housefronts, inTheWood, liftFoot, liftHead, nearHouse, onLift, onThePeak, overTheBrow, pisteAt, throughTrees, upperLift, zoomAt } from './resort';
import { massif, paintMassif } from './massif';
import { LONG, glideBy, onSlope, riders, riding, slopeAt, tallAt, unit } from './riders';
import { bigText, daylight, isDark, sky, steam } from './scenery';
import { INK, box, distance, ell, extra, flat, glowAt, limb, mod, paint, poly, ramp, screen, secret, shadow, stands, wire, within } from './stage';
const { sin, cos, max, min, abs, round, floor, hypot, sqrt, PI } = Math;
const clamp01 = (v) => max(0, min(1, v));
const smooth = (v) => clamp01(v) ** 2 * (3 - 2 * clamp01(v));
const SNOW = tones('#7f97c6', '#a6bbdf', '#c9d8ee', '#e6eef9', '#f8fbff', '#ffffff');
const FIR = tones('#0f2326', '#1a3833', '#2a5040', '#426c4c', '#6a8c58');
/** A low sun on snow. */
const SUNLIT = { dawn: [255, 206, 176], dusk: [255, 164, 122] };
/** Old volcanoes' rock: nearly black where it's in the shade. */
const CRAG = tones('#1c1d2a', '#31303d', '#4c4650', '#6e625f', '#94826f', '#b8a488');
const LOG = tones('#3c241c', '#5e3a28', '#845436', '#a87248', '#c8945e');
/** The far peak's outline, the near one's, and how far down the snow goes that the run's on. */
const PEAK = along([[186, 162], [214, 147], [236, 131], [256, 117], [272, 108], [286, 95], [296, 91], [306, 83], [314, 78], [327, 77], [334, 69], [341, 60], [346, 50], [351, 45], [355, 36], [360, 30], [364, 23], [367, 22], [371, 27], [375, 25], [379, 31], [383, 40], [389, 42], [396, 52], [404, 56], [413, 66], [421, 64], [430, 69], [442, 81], [456, 88], [472, 89], [488, 84], [498, 87], [514, 98], [534, 103], [560, 119], [604, 130], [660, 122], [720, 131], [1000, 128]]);
const NEAR = along([[-600, 70], [-300, 92], [-190, 84], [-130, 96], [-84, 88], [-50, 74], [-26, 58], [-12, 54], [0, 58], [12, 50], [24, 55], [34, 61], [52, 62], [62, 68], [78, 84], [98, 102], [124, 124], [156, 150], [200, 176], [230, 200]]);
const BROW = along([[-600, 112], [-200, 126], [-60, 128], [30, 129], [112, 130], [142, 142], [176, 164], [220, 186], [270, 199], [340, 207], [460, 211], [1000, 204]]);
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
    // (The same people at every hour: one fades into the next, and nobody ought to with it.)
    const people = riders();
    /** (Before the lifts open, there's nobody but the snowcat.) */
    const open = time !== 'dawn';
    /** How many of the lift's chairs are taken. */
    const busy = open ? 0.86 : 0;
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
    // Two ranges, the further one higher and paler: snow down to about the trees, dark woods below it to the shore.
    const low = { dawn: 1, day: 0.9, dusk: 1, night: 0.9 }[time];
    for (const [n, far] of [0.42, 0.25].entries()) {
        const tops = (x) => 112 + n * 7 - (25 - n * 10) * rough(x / (64 - n * 20), 1, 21 + n, 3) ** 1.2 - 3.5 * noise(x / 8, 2, 21 + n);
        const shape = massif(`shore${n}`, { top: tops, foot: 126, from: L, to: R, peaks: [{ x: 120, reach: 400 }], spur: 13 - n * 3, relief: 11 - n * 3, craggy: 2.6, deep: 26, seed: 221 + n });
        const woods = dye(tones('#22405c', '#30566c', '#46707c'), h.amb, haze, far);
        paintMassif(bg, shape, { snow: snowOf(far), rock: dye(CRAG, h.amb, haze, far * 0.85), side: h.side, low, bare: 0.62, fresh: 0, sun: SUNLIT[time], seed: 231 + n }, (col, x, y, high) => {
            const line = 0.34 + 0.24 * (rough(x / 7, 1, 241 + n, 3) - 0.5) + 0.3 * n;
            return high < line - 0.12 * bayer(x, y) && speck(x, y, 243) > 0.12 ? woods[min(2, floor(speck(x, floor(y / 2), 242) * 2.2 + high * 1.4))] : col;
        });
    }
    const BLUE = { dawn: ['#d8a8b8', '#5a70a8'], day: ['#5aa6dc', '#0f56a8'], dusk: ['#d88a94', '#3c3c80'], night: ['#1c5068', '#0a2246'] };
    const shores = snowOf(0.2);
    const [deep, pale] = [hex(BLUE[time][1]), hex(BLUE[time][0])];
    for (let y = 124; y < 166; y++) {
        const v = (y - 124) / 40;
        for (let x = L; x < R; x++) {
            // Pale where it meets the sky's light, far off; then the blue it's known for. Broad paths on it that the wind's passed by.
            const calm = smooth((rough(x / 95, y / 5.5, 61, 3) - 0.5) * 4);
            let col = mix(pale, deep, clamp01(0.3 + 0.95 * v ** 0.7 - 0.28 * calm * (1 - 0.5 * v)));
            // The far shore, upside down in it, broken up by the waves.
            const under = (1 - (y - 124) / (7 + 4 * noise(x / 18, 1, 62))) * (rough(x / 4, y / 0.9, 63, 2) > 0.42 ? 1 : 0.35);
            if (under > 0)
                col = mix(col, mix(dye(tones('#22405c'), h.amb, haze, 0.3)[0], shores[2], 0.25 * noise(x / 9, 2, 64)), 0.55 * under);
            const n = rough(x / (4 + v * 20), y / (0.8 + v * 2.6), 65, 3) - 0.5;
            col = n > 0 ? mix(col, pale, n * 0.5) : mix(col, [6, 20, 58], -n * 0.55);
            bg.set(x, y, col);
        }
    }
    /** How far along there's any water to be seen, down each row of it: the far peak's in front of the rest. */
    const ends = Array.from({ length: 40 }, (_, j) => {
        let x = 186;
        while (x < 344 && PEAK(x) > 124 + j)
            x++;
        return x + 8;
    });
    const foam = mix(pale, night ? [150, 240, 226] : [255, 255, 255], 0.55);
    c.touch.push({ id: 'lake', kind: 'poke', x: 136, y: 120, w: 86, h: 32, far: true });
    within(c, (p, m) => {
        // The same wind that's on the peak, much gentler down here: low waves going by, more of them where it's touching the water.
        const [x0, x1] = [max(c.from, 92), min(c.to, 300)];
        if (x1 > x0) {
            const wave = patch((x, y) => {
                const v = (y - 124) / 40;
                return noise(x / (5 + v * 15) - m.clock * (0.34 + 0.12 * v), y / (1 + v * 2.2) + m.clock * 0.1, 66);
            }, x0, x1, 4, 1);
            const gust = patch((x, y) => noise(x / 52 - m.clock * 0.11, y / 9, 67), x0, x1, 8, 4);
            for (let y = 126; y < 164; y++) {
                const [n, g] = [wave(y), gust(y)];
                const v = (y - 124) / 40;
                for (let i = 0; i < min(n.length, ends[y - 124] - x0); i++) {
                    const much = (0.35 + 0.9 * smooth((g[i] - 0.35) * 3)) * (0.5 + 0.5 * v);
                    const a = (n[i] - 0.5) * 0.62 * much;
                    if (a > 0.015)
                        p.set(x0 + i, y, foam, min(0.3, a));
                    else if (a < -0.015)
                        p.set(x0 + i, y, [8, 26, 66], min(0.24, -a));
                }
            }
        }
        // Light on the water, and the rings from whatever that was.
        for (let k = 0; k < 170; k++) {
            const x = 90 + speck(k, 1, 23) * 170;
            const y = 125 + speck(k, 2, 23) ** 1.3 * 34;
            // (Each comes up and goes again in its own time.)
            const v = (m.on ? 0.95 * m.highs : 0.3) * max(0, sin(m.clock * (0.9 + 0.5 * speck(k, 3, 23)) + k * 2)) ** 2;
            if (v > 0.03)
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
    const { sky: crest, x0: crest0 } = bigPeak(c, snowOf, haze, h);
    const farCol = (v) => dye([v], h.amb, haze, 0.14)[0];
    farHouse(bg, 0, farCol, dark, PEAK);
    within(c, spindrift(c, crest, crest0, mix(snowOf(0.05)[5], SUNLIT[time] ?? [255, 255, 255], time === 'night' ? 0.12 : 0.5)));
    if (dark)
        within(c, (p, m) => {
            glowAt(p, ARRIVE[0] + 4, 67, 13, 9, [255, 206, 120], 0.7);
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
    const inWood = new Stood(bg);
    trees.sort((a, b) => a.y - b.y).forEach(({ x, y }, k) => {
        const tall = 7 + (y - 150) * 0.16 + speck(k, 1) * 4;
        inWood.paint(x, y, tall, () => fir(bg, round(x), round(y), tall, dye(FIR, h.amb, haze, 0.27 - (y - 150) * 0.003), h.side, k, k % 7 === 0));
    });
    // Those who've come off the far peak go on down between the trees, till our own hill hides them.
    if (open) {
        const ways = throughTrees(trees, wood, 214);
        for (const o of ways)
            for (const [i, [x, y]] of o.path.entries())
                if (i > 8 && inWood.clear(x, y))
                    for (const e of [-1, 1])
                        bg.set(x + e, y, VALLEY[2], 0.55);
        const dim = (v) => dye([v], h.amb.map((q) => min(255, q * (dark ? 1.25 : 1))), haze, 0.12)[0];
        within(c, inTheWood(ways, wood, inWood, dim, dark, () => ways.length));
    }
    // (Behind our own hill, and thinning out to nothing before it's anywhere near its own end.)
    within(c, (p, m) => {
        // Mist lying in it, that breathes with the middle of the song.
        const v = (m.on ? 0.12 + 0.9 * m.mids : 0.3) * { dawn: 1, day: 0.6, dusk: 0.7, night: 0.62 }[time];
        const from = max(c.from, 120);
        if (c.to <= from)
            return;
        const at = patch((x, y) => noise(x / 46 + m.clock * 0.06, y / 7, 45) * 0.6 + noise(x / 19 - m.clock * 0.05, y / 4, 46) * 0.4, from, c.to, 6, 3);
        const col = mix(haze, night ? [96, 190, 200] : [255, 255, 255], 0.4);
        for (let y = 152; y < 190; y++) {
            const n = at(y);
            const e = sin(((y - 152) / 38) * PI);
            for (let i = 0; i < n.length; i++) {
                const a = (n[i] - 0.34) * 2.1 * e * v * smooth((from + i - 124) / 90);
                if (a > 0.03)
                    p.set(from + i, y, col, min(0.8, a));
            }
        }
    });
    distance(c, 0.12);
    // --- the near peak, on the left: old volcano, worn down to its ribs ---
    const old = massif('near', { top: NEAR, foot: 232, from: L, to: min(R, 236), peaks: [{ x: 14, reach: 110 }, { x: -190, reach: 120 }], spur: 21, relief: 25, craggy: 5, deep: 150, seed: 151 });
    paintMassif(bg, old, { snow: snowOf(0.03), rock: dye(CRAG, h.amb, haze, 0.03), side: h.side, low: { dawn: 0.9, day: 0.4, dusk: 1, night: 0.6 }[time], bare: 0.56, fresh: 0.5, sun: SUNLIT[time], seed: 161 });
    // The way down it, groomed, from where the chairlift ends to the brow of the run.
    const near = snowOf(0.05);
    for (let y = 84; y < 150; y++) {
        const [mid, half] = pisteAt(y);
        for (let x = round(mid - half - 3); x <= mid + half + 3; x++) {
            const e = abs(x - mid) / half + (noise(x / 5, y / 4, 56) - 0.5) * 0.3;
            if (e > 1.12)
                continue;
            const cut = abs(sin((x - mid) * (9 / half) + 3 * sin(y * 0.16))) < 0.16;
            bg.set(x, y, tone(near, e > 1 ? 0.42 : 0.78 - (cut ? 0.24 : 0) + (rough(x / 9, y / 4, 57) - 0.5) * 0.3, x, y));
        }
    }
    const peakCol = (v) => dye([v], h.amb, haze, 0.05)[0];
    const onPeak = new Stood(bg);
    const firs = [];
    for (let k = 0; k < 130; k++) {
        const x = L + speck(k, 1, 55) * (200 - L);
        const y = NEAR(x) + 30 + speck(k, 2, 55) * 46;
        const [mid, half] = pisteAt(y);
        // (Clear of the piste, the lift, and the house and its path.)
        if ((y > 82 && abs(x - mid) < half + 5) || (y > 78 && abs(x - HEAD_AT[0] - (y - HEAD_AT[1])) < 8) || (x > 2 && x < 66 && y < 100))
            continue;
        firs.push({ x, y, s: 9 + speck(k, 3, 55) * 7 });
    }
    footpath(bg, near, peakCol);
    nearHouse(bg, peakCol, dark, false);
    liftHead(bg, HEAD_AT[0], HEAD_AT[1] + 1, peakCol, dark);
    for (const d of [...UPPER_TOWERS].reverse()) {
        const k = zoomAt(d);
        const [x, y] = onLift(0, d, 0);
        const [, top] = onLift(0, d, 0.68);
        bg.rect(x, top, 1, y - top + 1, peakCol(hex('#1f5a46')));
        bg.rect(x - 0.17 * k, top, 0.34 * k + 1, 1, peakCol(hex('#2f8460')));
    }
    for (const [k, w] of firs.sort((a, b) => a.y - b.y).entries())
        onPeak.paint(w.x, w.y, w.s, () => fir(bg, round(w.x), round(w.y), w.s, dye(FIR, h.amb, haze, 0.14), h.side, k + 300, k % 3 === 0));
    c.touch.push({ id: 'gondola', kind: 'poke', x: 84, y: 50, w: 150, h: 58, far: true });
    if (open)
        within(c, onThePeak(people, onPeak, (v) => dye([v], h.amb, haze, 0.05)[0]));
    within(c, upperLift(c, { rate: 0.35, peakRate: NEAR_RATE, busy, stood: onPeak }));
    const behind = housefronts();
    const wires = gondolaWires(t, haze, behind);
    within(c, (p, m) => {
        // (The far peak goes by more slowly, so its end moves against ours.)
        const shift = (c.past / NEAR_RATE) * (NEAR_RATE - PEAK_RATE);
        gondola(p, m, { shift, t, behind, wires, rates: [NEAR_RATE, PEAK_RATE], haze, dark, open, ringing: (k) => (m.on ? 0.55 + 0.45 * level(m, 3 + (k % 5), 11) : 0.7) });
        if (dark)
            glowAt(p, 52, 54, 22, 15, [255, 200, 120], 0.5);
    });
    distance(c, NEAR_RATE);
    // --- the run, coming down to us ---
    c.rate = 0.35;
    const lampOn = floods ? { dawn: 0.35, day: 0, dusk: 0.8, night: 1 }[time] : 0;
    const plain = snowOf(0);
    const lit = dye(SNOW, [222, 228, 236]);
    /** Where the brow really is, at each x: whoever's beyond it is hidden. */
    const brow = (x) => round(BROW(x) + (rough(x / 8, 1, 60, 2) - 0.5) * 3);
    /** Snow on the run, this light, with what falls on it from its lamps. */
    const lamped = (v, x, y) => {
        const [u, d] = slopeAt(x, y);
        const a = lampOn && d < LONG + 1 ? lamplight(u, d) * lampOn : 0;
        const k = tone(plain, v, x, y);
        return a > 0 ? mix(k, tone(lit, v + 0.08, x, y), floor(a * 6 + bayer(x, y)) / 6) : k;
    };
    for (let x = L; x < R; x++)
        for (let y = brow(x); y < 268; y++) {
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
            bg.set(x, y, lamped(v, x, y));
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
        // (Clear of the foot of the lift, and the line for it.)
        if ((x > -80 && x < 48 && y > 190) || (x < 48 && abs(y - 207) < 13))
            continue;
        wooded.push({ x, y, s: tallAt(d) * (2.6 + speck(k, 3, 65) * 1.6) });
    }
    for (const [k, x] of [366, 384, 398, 566, 584, 606, 640, 690, 740].entries())
        wooded.push({ x, y: 224 + (k % 3) * 5, s: 34 + (k % 4) * 7 });
    wooded.sort((a, b) => a.y - b.y);
    const GREEN = dye(FIR, h.amb);
    const onRun = new Stood(bg);
    liftFoot(c, (v) => dye([v], h.amb)[0], lamped, dark);
    for (const [k, w] of wooded.entries()) {
        for (let i = 0; i < w.s * 0.5; i++)
            bg.rect(w.x + i * 0.9 * -h.side, w.y + i * 0.12, 2, max(1, w.s * 0.05), mix(plain[0], plain[1], 0.4), 0.55);
        onRun.paint(w.x, w.y, w.s, () => fir(bg, round(w.x), round(w.y), w.s, GREEN, h.side, 400 + k, k % 4 !== 0));
    }
    lamps(c, floods, lampOn);
    towers(c, h);
    chairlift(c, { busy, dark, stood: onRun });
    if (open) {
        onTheRun(c, h, people, dark, lampOn);
        c.liveBg.push((p, m) => overTheBrow(p, people, m, brow, t, onRun));
    }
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
    const cabins = [{ x: 640, y: 254, w: 66 }, { x: -178, y: 250, w: 56 }];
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
        // (How many goes by how much is going on, not each beat: they'd come and go in mid-air.)
        const own = m.on ? 0.25 + 0.75 * m.energy : 0.15;
        const white = t([250, 252, 255]);
        for (const [n, [x, y, size]] of [[TREE.x, TREE.y, TREE.s], [592, 262, 96], [-128, 264, 92], [574, 252, 74], [-112, 258, 74]].entries()) {
            for (let k = 0; k < 34; k++) {
                const a = mod(m.clock * (0.34 + speck(k, n, 92) * 0.2) + speck(k, n, 93), 1);
                const some = clamp01((own * 1.1 - speck(k, n, 94)) * 6);
                if (!some)
                    continue;
                const v = 0.15 + 0.8 * speck(k, n, 95);
                const fall = y - size * (1 - v) + a * size * (1 - v);
                drift(p, x + (speck(k, n, 96) - 0.5) * size * 0.4 * (0.3 + v) + 2 * sin(a * 5 + k), fall, white, (1 - a * 0.5) * some * min(1, a * 12, (1 - a) * 6), k % 3 ? 1 : 2, k % 4 ? 1 : 2);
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
    boardRack(c);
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
        const n = 12 + 70 * (m.on ? m.energy : 0.1);
        const [white, blue] = [t([255, 255, 255]), t([148, 172, 220])];
        for (let k = 0; k < n; k++) {
            const long = 20 + (k % 3) * 5;
            const x = L + mod(speck(k, 1, 99) * 1200 + m.clock * (24 + (k % 4) * 7), R - L);
            if (x < c.from - long || x > c.to)
                continue;
            const y = edge(x) + 6 + speck(k, 2, 99) * 46;
            // (Soft at both ends, so that it goes by like a breath of it, and nothing on its way blinks.)
            for (let i = Math.ceil(x); i < x + long; i++) {
                const at = y + sin(x * 0.03 + (i - x) * 0.14) * 1.4;
                const a = 0.5 * sin(((i - x) / long) * PI) ** 2 * min(1, n - k);
                const f = at - floor(at);
                p.set(i, floor(at), k % 2 ? white : blue, a * (1 - f));
                p.set(i, floor(at) + 1, k % 2 ? white : blue, a * f);
            }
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
    const white = snowOf(0.05);
    const shape = massif('peak', { top: PEAK, foot: 190, from: max(L, 180), to: R, peaks: [{ x: 366, reach: 95 }, { x: 488, reach: 70 }, { x: 640, reach: 120 }, { x: 262, reach: 50 }], spur: 17, relief: 21, craggy: 5, deep: 118, seed: 101 });
    paintMassif(bg, shape, { snow: white, rock: dye(CRAG, h.amb, haze, 0.07), side: h.side, low: { dawn: 0.9, day: 0.4, dusk: 1, night: 0.6 }[c.time], bare: 0.7, fresh: 1, sun: SUNLIT[c.time], seed: 111 });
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
    return shape;
}
/**
 * The wind has the snow off the far peak: the more bass, the further. It's all
 * the one sheet of it, streaming up the face, over the crest and on, so that
 * it's seen where it comes from: thin over the snow it lifts, thickest where it
 * leaves the ridge, and drawn out from the summit in a long plume.
 */
function spindrift(c, crest, x0, col) {
    const [FROM, TO] = [322, 600];
    const ridge = (x) => crest[max(0, min(crest.length - 1, x - x0))];
    const SUMMIT = 366;
    // How much each stretch of the ridge gives: most at the top, some along the lee side of it, and from the second top.
    const gives = Float32Array.from({ length: TO - FROM }, (_, i) => {
        const x = FROM + i;
        const at = (mid, wide) => Math.exp(-(((x - mid) / wide) ** 2));
        return min(1, at(SUMMIT + 4, x < SUMMIT ? 16 : 30) + 0.5 * at(SUMMIT + 62, 40) + 0.62 * at(492, 30)) * smooth((x - FROM) / 14) * smooth((TO - x) / 50);
    });
    return (p, m) => {
        const v = m.on ? 0.25 + 0.75 * m.bass : 0.36;
        const gone = m.clock * 17 + m.ran.bass * 9;
        // Along the ridge: `up` from it, below 0 on the face.
        const sheet = patch((x, up) => 0.62 * noise((x - gone - up * 1.1) / 13, up / 5 - m.clock * 0.35, 31) + 0.38 * noise((x - gone * 1.25 - up * 0.8) / 5.5, up / 3 - m.clock * 0.6, 32), FROM, 540, 5, 3);
        for (let up = -14; up < 5 + 17 * v; up++) {
            const n = sheet(up);
            for (let i = 0; i < n.length; i++) {
                const g = gives[i];
                if (g < 0.06)
                    continue;
                const tall = (5 + 17 * v) * g;
                if (up >= tall)
                    continue;
                const e = up >= 0 ? max(0, 1 - up / tall) ** 1.3 : (1 + up / 15) * 0.62;
                const a = clamp01((n[i] - 0.3) * 3.4) * e * (0.45 + 0.55 * g) * (0.65 + 0.35 * v);
                if (a > 0.02)
                    p.set(FROM + i, ridge(FROM + i) - up, col, min(0.85, a));
            }
        }
        // And the plume, from the snow on the very top.
        const long = 60 + 125 * v;
        const y0 = ridge(SUMMIT) + 2;
        const row = patch((x, y) => 0.6 * noise((x - gone * 1.15) / 17, y / 5 + m.clock * 0.25, 33) + 0.4 * noise((x - gone * 1.4) / 7, y / 3, 34), SUMMIT - 6, SUMMIT - 6 + Math.ceil(long), 5, 3);
        // (It gathers over the snow on this side of the top, before it's off it.)
        // (What's the same all the way up a column of it, once for each.)
        const many = Math.ceil(long);
        const [mids, wides, much, solid] = Array.from({ length: 4 }, () => new Float32Array(many));
        for (let i = 0; i < many; i++) {
            const u = i / long;
            mids[i] = y0 - 15 * u ** 0.8 + 2.4 * sin(i * 0.045 - m.clock * 0.8) * u;
            wides[i] = 2.4 + 15 * u ** 0.75;
            much[i] = smooth((i + 1) / 9) * (1 - u) ** 1.05 * (0.62 + 0.38 * v);
            solid[i] = smooth(u * 5);
        }
        for (let y = y0 - 34; y < y0 + 8; y++) {
            const n = row(y);
            for (let i = 0; i < min(n.length, many); i++) {
                const off = (y - mids[i]) / wides[i];
                const e = 1 - off * off;
                if (e <= 0)
                    continue;
                // (Ragged further on; all but solid to begin with.)
                const a = min(1, e * 1.12) * much[i] * (0.95 * (1 - solid[i]) + clamp01((n[i] - 0.26) * 2.9) * solid[i]);
                if (a > 0.02)
                    p.set(SUMMIT - 6 + i, y, col, min(0.9, a));
            }
        }
    };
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
/** The chairlift's pylons, down beside the run. */
function towers(c, h) {
    const { bg } = c;
    const green = dye(tones('#123c30', '#1c5c46', '#2f8460', '#5cb084'), h.amb);
    for (const d of TOWERS) {
        const k = unit(d);
        const [x, y] = onSlope(LIFT, d);
        const [, top] = onSlope(LIFT, d, 0.68);
        const w = max(1, round(k * 0.045));
        for (let i = 0; i < w; i++)
            bg.rect(x - w / 2 + i, top, 1, y - top + 1, green[min(3, i + 1)]);
        bg.rect(x - 0.17 * k - 1, top - 1, 0.34 * k + 2, max(1, round(k * 0.03)), green[2]);
        for (const e of [-1, 1])
            bg.rect(x + e * 0.17 * k - k * 0.03, top, max(1, k * 0.06), max(1, round(k * 0.03)), green[0]);
        bg.rect(x - w, y - 1, w * 2 + 1, 2, dye([hex('#8a90a4')], h.amb)[0]);
    }
    c.touch.push({ id: 'chairlift', kind: 'poke', x: -20, y: 134, w: 62, h: 78, far: true });
}
/** Everybody on the run, furthest first. */
function onTheRun(c, h, all, dark, power) {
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
            glideBy(p, x, y, tallAt(a.d), r, a, lit, m.clock, m.on ? 0.55 + 0.45 * m.energy : 0.6);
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
        const [w, hh] = [round(k * 0.36), round(k * 0.25)];
        const red = ramp(t([226, 62, 46]));
        sprite(p, x, y, [w * 0.65 + 3, hh * 1.2 + 2, hh * 0.2 + 5], (q, x, y) => {
            for (const e of [-1, 1])
                q.rect(x + e * w * 0.36 - w * 0.13, y - hh * 0.36, w * 0.26, hh * 0.4, t([34, 34, 46]));
            q.rect(x - w * 0.4, y - hh * 0.62, w * 0.8, hh * 0.4, red[2]);
            q.rect(x - w * 0.3, y - hh, w * 0.6, hh * 0.42, red[1]);
            q.rect(x - w * 0.24, y - hh * 0.92, w * 0.48, hh * 0.28, t([150, 206, 230]));
            q.rect(x - w * 0.62, y - hh * 0.12, w * 1.24, hh * 0.24, t([246, 190, 50]));
            for (let i = -w * 0.6; i < w * 0.6; i += 2)
                q.set(x + i, y + hh * 0.14 + mod(i * 7, 3), [255, 255, 255]);
            for (const e of [-1, 1])
                q.rect(x + e * w * 0.3 - 1, y - hh * 0.5, 2, 2, [255, 250, 214]);
            q.rect(x - 1, y - hh * 1.12, 2, 2, [255, 176, 50]);
        });
        for (const e of [-1, 1])
            glowAt(p, x + e * w * 0.3, y - hh * 0.3, 12 + k * 0.1, 10, [255, 240, 190], 0.55);
        // (Its lamp goes round in time.)
        const v = m.on ? 0.5 * m.bass + 0.5 * m.dip : 0.5 + 0.5 * sin(m.clock * 5);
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
        // (Soft at its edges: it's never the same pixels twice.)
        for (let j = floor(sy - r); j <= sy + r + 1; j++)
            for (let i = floor(sx - r); i <= sx + r + 1; i++)
                p.set(i, j, col, e * 0.6 * clamp01((r * 0.95 - hypot(i - sx, j - sy)) / 1.6 + 0.5));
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
            smoothly(p, x + 5, top + 3, 8, (q) => {
                for (let i = 0; i < 9; i += 0.34)
                    q.rect(x + 1 + i, top + 1.3 * sin(m.clock * 5 - i * 0.7 + k), 0.34, 6 - i * 0.35, mix(col, INK, 0.12 * (1 + sin(m.clock * 5 - i * 0.7 + k))));
            });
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
                        drift(p, x + cos((g / 13) * PI) * (10 + 7 * mod(m.roll, 1)), 240 + sin((g / 13) * PI) * (13 + 7 * mod(m.roll, 1)), NEON[1], 0.6 * m.bass * (1 - mod(m.roll, 1)));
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
/** Below the lift: a rail to stand skis and boards against, a sign that says which way it is, and what somebody's dropped on the way to the tub. */
function boardRack(c) {
    const { fg } = c;
    const [x, y] = [-39, 274];
    shadow(fg, x, y, 17, 0.2);
    for (const e of [-15, 14])
        fg.rect(x + e, y - 17, 2, 18, LOG[1]);
    fg.rect(x - 16, y - 17, 33, 2, LOG[3]);
    fg.rect(x - 16, y - 15, 33, 1, LOG[0]);
    for (const [i, [kind, skin, colours]] of [
        ['snowboard', 'sunset', ['#2b2150', '#e8508a', '#ffc850', '#171226']],
        ['skis', 'chevrons', ['#f4f1e8', '#d8403c', '#2f6fc4', '#26263a']],
        ['snowboard', 'waves', ['#e9f6f2', '#1f9a8a', '#f29a38', '#16323a']],
    ].entries())
        standBoard(fg, kind, x - 13 + i * 11, y + 2 + (i % 2), 0.5, { skin, colours }, 0.06);
    for (let i = -18; i <= 19; i++)
        for (let j = 0; j < 2 + 2 * noise(i / 5, 1, 213); j++)
            fg.set(x + i, y + 3 - j, SNOW[j ? 5 : 4]);
    // This way up.
    const [sx, sy] = [28, 262];
    fg.rect(sx, sy - 25, 2, 26, LOG[1]);
    paint(fg, poly([[sx - 9, sy - 25], [sx + 10, sy - 25], [sx + 10, sy - 16], [sx - 9, sy - 16], [sx - 14, sy - 20.5]]), ramp(hex('#2f8460')), { sh: 1, hi: 1 });
    fg.text(sx - 8, sy - 23, 'LIFT', [244, 246, 236]);
    fg.rect(sx - 9, sy - 27, 19, 2, SNOW[5]);
    shadow(fg, sx + 1, sy + 1, 5, 0.2);
    // Two pairs of boots, by the tub.
    for (const [k, col] of [[27, '#2f6fc4'], [34, '#d8403c']])
        for (const e of [0, 3]) {
            fg.rect(k + e - 1, 278, 2, 4, hex(col));
            fg.rect(k + e - 1, 281, 3, 2, hex('#26263a'));
        }
}
/** Somebody has the right idea. */
function hotTub(c, t, dark) {
    const { fg } = c;
    const [x, y] = [0, 268];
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
