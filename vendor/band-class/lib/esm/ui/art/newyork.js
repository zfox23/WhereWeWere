/**
 * Band Class art — New York City across the East River from Brooklyn, and
 * Central Park of an evening: both after photographs taken there.
 */
import { hex, mix, rng } from '../pixel';
import { noise, rough, speck, tone, vivid } from './canvas';
import { CITY, DECK, cloth, glints, glitter, hears, low, note, painted, reflect, showLights } from './city';
import { bar, facade } from './lights';
import { along, block, boulder, bridgeLights, cableOf, clouds, dye, empire, folk, leafy, sea, skyline, soil, tinter, tones, tuft } from './land';
import { rippleOut } from './places';
import { birds, daylight, isDark, ripples, sky } from './scenery';
import { INK, blob, box, distance, ell, extra, glint, glowAt, growing, limb, mod, paint, ramp, shadow, wire, within } from './stage';
const { abs, floor, max, min, round, sin, PI } = Math;
const GOLD = [255, 206, 104];
/** A tower that narrows as it goes: half its width at each height, from the ground. */
function slender(p, x, base, tall, half, wall, look, side, seed) {
    for (let j = 0; j < tall; j++) {
        const w = half(j);
        for (let i = -round(w); i <= round(w); i++) {
            let col = tone(wall, 0.48 + (w > 1 ? i / w : 0) * side * 0.34 + (j % 2 ? 0.05 : -0.05), x + i, j);
            if (w > 1.5 && j % 3 && (i + 40) % 2 === 0 && abs(i) < w - 0.5)
                col = speck(i + 40, floor(j / 3), seed) < look.lit ? look.on : mix(col, look.off, 0.4);
            p.set(x + i, base - j, col);
        }
    }
}
export function newyork(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'dusk' ? { sky: ['#6a58a8', '#a878b0', '#e090a0', '#ffa468', '#ffc878'], amb: [240, 196, 176] } : time === 'dawn' ? { sky: ['#6a78b4', '#a894c0', '#e4a8b4', '#ffc8a4', '#ffe4bc'] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[146, 288], [340, 288], [14, 290], [506, 290]];
    c.wall = [];
    c.gear = [302, 285];
    const sun = time === 'day' ? [150, 32] : time === 'night' ? [166, 38] : [176, 122];
    sky(c, L, T, R - L, 184 - T, { sun, r: 14, hour: h, clouds: 0, stars: 0.5, arc: { x0: 60, x1: 380, hz: 160 } });
    clouds(c, { cols: time === 'dusk' ? ['#8a5c9c', '#e08898', '#ffc890'] : DECK[time], cover: time === 'night' ? 0.1 : 0.4, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 18 } });
    const look = { ...CITY[time], on: dark ? GOLD : CITY[time].on, mist: 0.36, ...(time === 'day' ? { lit: 0.04 } : {}) };
    const hz = mix(look.haze, hex(h.sky[h.sky.length - 1]), 0.4);
    const at = (v, far) => dye(v, h.amb, hz, far);
    const RIVER = 194;
    const water = mix(mix(hex('#3a6a86'), hex(h.sky[h.sky.length - 2]), time === 'day' ? 0.2 : 0.5), look.wall[0], time === 'night' ? 0.6 : 0.2);
    // New Jersey, and everything behind.
    skyline(bg, c, { base: RIVER, look: { ...look, wall: look.wall.map((v) => mix(v, look.haze, 0.45)), lit: look.lit * 0.6 }, side: h.side, seed: 801, low: 16, high: 52, wide: 12 });
    sea(bg, c, { y0: RIVER, y1: 244, far: mix(water, hz, 0.3), near: water });
    distance(c, 0.06);
    // --- Manhattan, end to end ---
    const was = painted(bg);
    const lit = skyline(bg, c, { base: RIVER, look, side: h.side, seed: 802, low: 14, high: 40, wide: 11 });
    const brick = at(tones('#4e342e', '#744c40', '#9c6c58', '#c49a7c'), 0.1);
    const pale = at(tones('#7a6e60', '#a29484', '#c8baa6', '#ecdfca'), 0.08);
    const glass = at(tones('#34506a', '#4e7088', '#7c9cb0', '#bcd2dc'), 0.08);
    const near = { ...look, mist: 0.18 };
    // Downtown.
    const DOWN = [[-30, 13, 66, 'flat', 0], [-14, 12, 82, 'step', 1], [0, 14, 74, 'flat', 2], [52, 12, 80, 'flat', 2], [66, 13, 62, 'point', 1], [82, 12, 86, 'step', 1], [96, 14, 58, 'flat', 0], [112, 12, 44, 'tank', 0], [128, 14, 36, 'flat', 0]];
    // Midtown.
    const MID = [[196, 14, 42, 'tank', 0], [212, 11, 54, 'flat', 1], [226, 12, 48, 'step', 1], [240, 14, 58, 'flat', 2], [258, 13, 72, 'slant', 2], [274, 12, 62, 'flat', 1], [314, 12, 50, 'step', 0], [350, 12, 56, 'flat', 1], [396, 13, 60, 'flat', 2], [430, 13, 66, 'flat', 0], [446, 14, 50, 'tank', 0], [462, 12, 72, 'flat', 2], [478, 14, 46, 'flat', 1], [500, 12, 58, 'step', 1]];
    for (const [k, [x, w, hh, top, wall]] of [...DOWN, ...MID].entries())
        lit.push(...block(bg, RIVER, x, w, hh, top, { ...near, wall: [brick, pale, glass][wall] }, h.side, 810 + k).slice(0, 5));
    // One World Trade Center: a square that turns as it rises, and its spire.
    const W1 = 34;
    for (let j = 0; j < 128; j++) {
        const w = j < 14 ? 9 : 9 - (j - 14) * 0.028;
        const edge = -w + ((j - 14) / 114) * w * 2;
        for (let i = -round(w); i <= w; i++) {
            let col = tone(glass, (i < edge === h.side > 0 ? 0.3 : 0.78) + (j % 3 ? 0.04 : -0.08), W1 + i, j);
            if (j > 14 && j % 3 && speck(i + 20, floor(j / 3), 831) < near.lit * 0.8)
                col = near.on;
            bg.set(W1 + i, RIVER - j, col);
        }
    }
    for (let j = 128; j < 166; j++)
        bg.set(W1, RIVER - j, glass[3]);
    // The Empire State, the Chrysler, One Vanderbilt, and the pencils on 57th Street.
    empire(bg, 334, RIVER, 146, near, h.side);
    const CX = 374;
    slender(bg, CX, RIVER, 112, (j) => (j < 60 ? 7 : j < 76 ? 5.4 : j < 100 ? 5.4 * (1 - (j - 76) / 26) ** 0.7 : 0.4), pale, near, h.side, 832);
    for (let j = 76; j < 98; j += 4)
        for (let i = -4; i <= 4; i++)
            if (abs(i) < 5 * (1 - (j - 76) / 24))
                bg.set(CX + i, RIVER - j - round(2 * (1 - (i / 5) ** 2)), at([hex('#f0ece0')], 0.04)[0]);
    const VX = 300;
    slender(bg, VX, RIVER, 134, (j) => (j < 96 ? 9 - j * 0.028 : j < 118 ? 6.2 - (j - 96) * 0.2 : 0.5), glass, near, h.side, 833);
    slender(bg, 418, RIVER, 138, () => 4, pale, near, h.side, 834);
    slender(bg, 488, RIVER, 146, (j) => (j < 60 ? 3.4 : j < 100 ? 2.6 : j < 128 ? 1.8 : 0.6), glass, near, h.side, 835);
    reflect(c, was, { y0: RIVER, y1: 232, tint: water, a: time === 'night' ? 0.5 : 0.6, squash: 1.9, wob: 5 });
    if (dark)
        for (const [k, [x, w, hh]] of [DOWN[2], DOWN[6], MID[3], MID[8], MID[11]].entries())
            within(c, (p, m) => facade(p, m, { x, w, base: RIVER, top: RIVER - hh, cols: showLights(pal)[k % 3], seed: k }));
    c.touch.push({ id: 'crowns', kind: 'flip', x: 286, y: 44, w: 100, h: 100, far: true });
    const crowns = c.is('crowns', dark);
    // The sun on all that glass.
    const panes = [...lit, ...Array.from({ length: 80 }, (_, k) => {
            const [x, w, hh] = [...DOWN, ...MID][k % (DOWN.length + MID.length)];
            return [x + 1 + floor(speck(k, 1, 842) * (w - 2)), RIVER - 4 - floor(speck(k, 2, 842) * (hh - 6))];
        }), ...Array.from({ length: 24 }, (_, k) => [[W1, VX][k % 2] + floor(speck(k, 3, 842) * 9) - 4, RIVER - 10 - floor(speck(k, 4, 842) * 88)])];
    within(c, (p, m) => {
        ripples(p, L, R - L, RIVER + 2, 236, m, mix(hz, [255, 255, 255], 0.3), glint(c, h.sun));
        glitter(p, m, c, { y0: RIVER + 3, y1: 238, n: 200, col: dark ? [255, 224, 160] : [255, 255, 255], seed: 843, a: dark ? 0.6 : 0.9 });
        if (!dark)
            glints(p, m, c, panes, time === 'day' ? 1 : 0.8, h.sun);
        if (dark)
            rippleOut(p, m, lit, 210, 160, [GOLD, [255, 240, 206], [160, 214, 255]]);
        if (!crowns)
            return;
        // The tops of the tall ones: each its own colour, each its own part of the music, with what it does to the water.
        const a = vivid(mod(floor(m.t / 8), 2) ? pal.accent : pal.primary, 0.64);
        const v = (k) => (m.on ? 0.35 + 0.65 * bar(m, k, 6) : 0.5);
        for (let j = 0; j < 38 * v(0); j++)
            p.set(W1, RIVER - 128 - j, [90, 130, 255]);
        glowAt(p, W1, RIVER - 146, 9, 30, [80, 120, 255], 0.6 * v(0));
        for (let j = 100; j < 146; j++) {
            const w = j < 102 ? 7 : j < 112 ? 6 : j < 118 ? 4 : j < 128 ? 2 : 0;
            if ((j - 100) / 46 < v(1))
                for (let i = -w; i <= w; i += 2)
                    p.set(334 + i, RIVER - j, a, 0.85);
        }
        glowAt(p, 334, RIVER - 116, 20, 30, a, 0.3 + 0.5 * m.pulse);
        for (let j = 96; j < 96 + 26 * v(3); j++)
            for (let i = -round(6 - (j - 96) * 0.2); i <= 6 - (j - 96) * 0.2; i += 2)
                p.set(VX + i, RIVER - j, [70, 140, 255], 0.9);
        glowAt(p, VX, RIVER - 112, 16, 22, [70, 140, 255], 0.55 * v(3));
        for (let k = 0; k < 6; k++)
            for (let i = -5 + k; i <= 5 - k; i += 1)
                if (k / 6 < v(4))
                    p.set(CX + i, RIVER - 78 - k * 4 - round(2 * (1 - (i / 6) ** 2)), [255, 250, 226]);
        glowAt(p, CX, RIVER - 88, 12, 20, [255, 244, 210], 0.5 * v(4));
        for (const [x, col, k] of [[W1, [80, 120, 255], 0], [334, a, 1], [VX, [70, 140, 255], 3], [CX, [255, 240, 200], 4]])
            for (let j = 0; j < 34; j += 2)
                p.rect(x - 3 + sin(m.clock * 2 + j) * 2, RIVER + 3 + j, 7, 1, col, 0.4 * v(k) * (1 - j / 40));
    });
    distance(c, 0.08);
    // --- the Brooklyn Bridge, coming ashore on the left ---
    const bridge = { x0: max(L, -190), x1: 196, deck: (x) => 184 - 9 * sin(max(0, min(1, (x + 190) / 386)) * PI), towers: [{ x: -76, top: 108, foot: 226, w: 20 }, { x: 92, top: 124, foot: 214, w: 16 }], cols: at(tones('#5a4a3c', '#86705a', '#b49a7e', '#dcc6a6'), 0.06), every: 5 };
    const cable = cableOf(bridge);
    const rope = at(tones('#4a4644', '#7a7470', '#a8a29a'), 0.1);
    for (let x = bridge.x0; x <= bridge.x1; x++) {
        const y = cable(x);
        const d = bridge.deck(x);
        bg.set(x, y, rope[1]);
        bg.set(x, y + 1, rope[0]);
        if (mod(x, 5) === 0)
            for (let j = y + 2; j < d; j++)
                bg.set(x, j, rope[0], 0.55);
        for (let j = 0; j < 5; j++)
            bg.set(x, d + j, j === 0 ? rope[2] : j === 4 || mod(x + j * 2, 6) < 1 ? rope[1] : j === 1 ? rope[0] : mix(rope[0], hz, 0.35));
    }
    for (const w of bridge.towers) {
        // The stays that fan out from each tower, that no other bridge has so many of.
        for (let k = 1; k < 9; k++)
            for (const e of [-1, 1])
                if (w.x + e * k * 8 > bridge.x0 && w.x + e * k * 8 < bridge.x1)
                    bg.line(w.x + e * 3, w.top + 3, w.x + e * k * 8, bridge.deck(w.x + e * k * 8), mix(rope[0], hz, 0.2));
        for (let y = w.top; y < w.foot; y++)
            for (let i = -w.w / 2; i <= w.w / 2; i++) {
                const d = bridge.deck(w.x);
                // Two pointed arches over the road.
                const arch = [-1, 1].some((e) => {
                    const u = abs(i - e * w.w * 0.23);
                    return u < w.w * 0.14 && y < d && y > w.top + 13 + (u / (w.w * 0.14)) ** 2 * 7;
                });
                if (arch)
                    continue;
                const course = floor((y - w.top) / 3);
                const joint = mod(y - w.top, 3) === 0 || mod(i + (course % 2) * 2, 5) === 0;
                bg.set(w.x + i, y, tone(bridge.cols, 0.52 + (i / w.w) * h.side * 0.6 - (joint ? 0.14 : 0) + (y < w.top + 4 ? 0.26 : 0) + (speck(round(i / 2), course, 841) - 0.5) * 0.3, w.x + i, y));
            }
    }
    // A flag on each tower, as there is: big ones, that want the bass to lift them.
    for (const w of bridge.towers)
        bg.rect(w.x, w.top - 20, 1, 20, rope[1]);
    const strung = c.is('bridge', dark);
    c.touch.push({ id: 'bridge', kind: 'flip', x: -110, y: 106, w: 240, h: 84, far: true });
    within(c, (p, m) => {
        if (strung)
            bridgeLights(p, m, bridge, [[255, 240, 206], vivid(pal.accent, 0.66), [160, 210, 255], vivid(pal.primary, 0.64)], 4);
        for (const [k, w] of bridge.towers.entries())
            cloth(p, m, { x: w.x + 1, y: w.top - 20, len: 19 - k * 3, hh: 9 - k, v: hears(m, 'bass', 0.3), k, light: t, col: (u, v) => (u < 0.42 && v < 0.55 ? (mod(floor(u * 20) + floor(v * 9), 2) ? hex('#2c3c78') : hex('#8c98c8')) : mod(floor(v * 9), 2) ? hex('#f4f0ea') : hex('#c03a40')) });
        // The ferry, and something slower with a tug.
        const x = L - 40 + mod(m.clock * 5.4, R - L + 120);
        // (It heaves on the bass.)
        const y = 216 + round(1.8 * hears(m, 'bass', 0.2) * sin(m.clock * 1.5));
        paint(p, blob([[x - 22, y - 5], [x + 24, y - 5], [x + 18, y + 2], [x - 20, y + 2]]), ramp(t(hex('#f4f4f0'))), { sh: 2, hi: 1 });
        p.rect(x - 20, y - 2, 40, 1, t(hex('#2f6fc0')));
        paint(p, box(round(x - 17), y - 11, 30, 6), ramp(t(hex('#e8ecf0'))), { sh: 1, hi: 1 });
        for (let k = -14; k < 12; k += 4)
            p.rect(x + k, y - 9, 3, 2, dark ? GOLD : t(hex('#4a6478')));
        for (let k = -12; k < 8; k += 5)
            p.rect(x + k, y - 14 - (m.on ? round(m.dip * mod(k, 2)) : 0), 2, 3, t(hex(['#e2574c', '#f0c653', '#4fa3c7'][mod(k, 3)])));
        p.line(x - 24, y + 3, x - 46, y + 5, t([240, 246, 250]), 0.6);
        if (dark)
            glowAt(p, x + 16, y - 6, 16, 9, [255, 244, 210], 0.7);
    });
    birds(c, 84, 5);
    c.rate = 0.14;
    // --- our side: boulders at the water's edge, a boardwalk, bulbs strung over it ---
    const shore = (x) => 240 + 3 * sin(x * 0.03) + (rough(x / 10, 1, 851, 2) - 0.5) * 6;
    const plank = tones('#6a5444', '#8a705a', '#aa8e74', '#c8ae92', '#e0caae');
    soil(fg, c, { y0: shore, cols: tones('#3c3a3e', '#56525a', '#74707a', '#98929a', '#beb8ba'), horizon: 180, seed: 850, grit: 0.004 });
    for (let y = 256; y < B; y++) {
        const z = (y - 180) / 78;
        const row = floor(34 / z);
        for (let x = L; x < R; x++) {
            const u = (x - 240) / z / 52 + (row % 3) * 0.37;
            const joint = 34 / z - row < 0.09 || u - floor(u) < 0.012;
            fg.set(x, y, tone(plank, 0.5 + (speck(floor(u) + 90, row, 852) - 0.5) * 0.34 + (rough(x / 26, y / 1.4, 853, 2) - 0.5) * 0.28 - (joint ? 0.36 : 0), x, y));
        }
    }
    const q = rng(c.seed + 85);
    for (let k = 0; k < (R - L) / 13; k++) {
        const x = L + (k + q() * 0.8) * 13;
        boulder(fg, x, shore(x) + 8 + q() * 6, 8 + q() * 8, 7 + q() * 7, tones('#2c2a30', '#48444c', '#68626a', '#8e8788', '#b8b0ac'), h.side, 860 + k);
    }
    for (let x = floor(L / 44) * 44 + 14; x < R; x += 44)
        paint(fg, box(x, 232, 3, 28), ramp('#3c4650'), { sh: 1, hi: 1 });
    for (const y of [233, 240, 247])
        for (let x = L; x < R; x++)
            fg.rect(x, y, 1, y === 233 ? 2 : 1, hex(y === 233 ? '#5a6670' : '#46525c'));
    const POSTS = [-108, 22, 456, 588];
    for (const x of POSTS)
        if (x > L && x < R) {
            paint(fg, box(x, 124, 3, 136), ramp('#4a4e58'), { sh: 1, hi: 1 });
            fg.rect(x - 2, 256, 7, 5, hex('#363a44'));
        }
    const bulbs = c.is('bulbs', dark);
    c.touch.push({ id: 'bulbs', kind: 'flip', x: -108, y: 122, w: 130, h: 34 }, { id: 'bulbs', kind: 'flip', x: 456, y: 122, w: 132, h: 34 });
    if (bulbs)
        for (const x of [-44, 522])
            c.lights.push({ x, y: 262, rx: 110, ry: 46, col: [255, 212, 140], a: 0.8 });
    c.live.push((p, m) => {
        for (const [n, [x0, x1]] of [[-107, 23], [457, 589]].entries()) {
            wire(p, [x0, 126], [x1, 126], 22, 13).forEach(([x1, y], k) => {
                // (The middle of the song sets them swinging.)
                const x = x1 + round(2.4 * hears(m, 'mids', 0.2) * sin((PI * m.t) / 2 + k * 0.7));
                const v = !bulbs ? 0.1 : m.on ? 0.3 + 0.7 * bar(m, (k + n * 5) % 10, 10) : 0.7;
                p.rect(x - 1, y, 3, 3, mix(t(hex('#a8a098')), [255, 228, 160], v));
                if (bulbs)
                    glowAt(p, x, y + 1, 11, 11, [255, 206, 120], 0.75 * v);
            });
        }
        // Pigeons. Somebody runs at them, they go up, they come back.
        const s = m.since('pigeons');
        const up = s < 5 ? sin((s / 5) * PI) : 0;
        for (let k = 0; k < 9; k++) {
            const x = 372 + mod(k * 29, 92) + up * sin(k * 2.4 + m.clock) * 46 + sin(m.clock * 0.5 + k) * 3;
            const y = 268 + (k % 3) * 6 - up * (70 + (k % 4) * 16);
            // Quick little pecks, for the highs.
            const peck = up < 0.05 && m.on && mod(m.near + k, 3) === 0 ? round(4 * m.highs * max(0.25, m.dip)) : 0;
            const col = t(hex(['#7a8494', '#6a7484', '#9aa2ae'][k % 3]));
            if (up > 0.05) {
                const f = floor(m.clock * 14 + k) % 2 ? -5 : 3;
                p.line(x - 5, y + f, x, y, col);
                p.line(x, y, x + 5, y + f, col);
                p.rect(x - 1, y - 1, 3, 2, col);
                continue;
            }
            p.rect(x, y - 1, 1, 2, t(hex('#d87a5a')));
            paint(p, ell(round(x), round(y - 3), 3, 2), ramp(col), { sh: 1, hi: 1, line: false });
            p.rect(x + 2, y - 7 + peck, 2, 3, t(hex('#4a6a6a')));
            p.set(x + 4, y - 6 + peck, t(hex('#e8c890')));
        }
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, 48, 272, { top: '#f4f0ea', bottom: '#5a7aa8', skin: '#eec1a0', hair: '#7a4a2c', hairStyle: 'cap', arms: m.energy > 0.55 ? 'up' : 'glass', shade }, m.t, 0.5 * m.energy, m.pace);
        extra(p, 72, 274, { top: '#4a6ea0', bottom: '#2c2c3a', skin: '#d9a07a', hair: '#3a2630', hairStyle: 'long', arms: m.energy > 0.45 ? 'up' : 'one', shade }, m.t + 1, 0.5 * m.energy, m.pace);
    });
    c.touch.push({ id: 'pigeons', kind: 'poke', x: 366, y: 256, w: 106, h: 30 });
    // A bicycle against the rail.
    for (const x of [-72, -44])
        for (let k = 0; k < 40; k++)
            fg.set(x + 9 * Math.cos(k * 0.157), 254 + 9 * sin(k * 0.157), hex('#2c2c34'));
    for (const [a, b, e, f] of [[-72, 254, -63, 242], [-63, 242, -50, 242], [-50, 242, -58, 254], [-58, 254, -63, 242], [-58, 254, -72, 254], [-50, 242, -44, 254], [-51, 238, -50, 242]])
        fg.line(a, b, e, f, hex('#d84a3a'));
    fg.rect(-67, 239, 7, 2, INK);
    fg.rect(-54, 237, 6, 1, INK);
    for (const e of [-1, 1])
        for (let k = 0; k < 26; k++) {
            const v = q();
            const x = (e < 0 ? c.edge.l : c.edge.r) - e * v * v * 86;
            const tall = 62 * (0.3 + q() * 0.7) * (1.1 - v * 0.7);
            paint(c.close, limb([[x, B + 4], [x + (q() - 0.5) * 20, B - tall]], [1.4, 0.6]), ramp(['#6a6a4a', '#8a8258', '#52583e'][k % 3]), { sh: 1, hi: 1, line: false });
        }
}
// --- Central Park ---------------------------------------------------------------------------------------
export function centralpark(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'dusk' ? { sky: ['#2c4488', '#5068a8', '#8488b8', '#c8a0a8', '#f4c49c'], amb: [180, 176, 206] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[146, 288], [340, 288], [22, 290], [506, 290]];
    c.wall = [];
    c.gear = [302, 285];
    const sun = time === 'day' ? [92, 34] : time === 'night' ? [104, 38] : [96, 116];
    sky(c, L, T, R - L, 170 - T, { sun, r: 12, hour: h, clouds: 0, stars: 0.6, arc: { x0: 20, x1: 330, hz: 140 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.05 : 0.3, to: 130, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 } });
    const look = { ...CITY[time], on: dark ? GOLD : CITY[time].on, mist: 0.4, ...(time === 'day' ? { lit: 0.04 } : {}) };
    const hz = mix(look.haze, hex(h.sky[h.sky.length - 1]), 0.4);
    const at = (v, far) => dye(v, h.amb, hz, far);
    const BASE = 172;
    skyline(bg, c, { base: BASE, look: { ...look, wall: look.wall.map((v) => mix(v, look.haze, 0.4)), lit: look.lit * 0.6 }, side: h.side, seed: 901, low: 20, high: 52, wide: 13 });
    distance(c, 0.05);
    // --- along 59th Street ---
    const pale = at(tones('#7a6c5c', '#a49280', '#cab8a2', '#ecdec8'), 0.1);
    const glass = at(tones('#2c4258', '#48647c', '#7896aa', '#b8ced8'), 0.1);
    const slate = at(tones('#1e2836', '#30404e', '#4c5e6c', '#7c8e98'), 0.08);
    const near = { ...look, mist: 0.2 };
    const lit = [];
    const SOUTH = [[-60, 16, 50, 'flat', 0], [-38, 14, 66, 'step', 0], [-6, 16, 58, 'flat', 1], [34, 15, 48, 'tank', 0], [126, 14, 56, 'step', 0], [146, 16, 44, 'flat', 1], [196, 34, 82, 'flat', 0], [240, 15, 52, 'flat', 1], [262, 16, 64, 'flat', 2], [286, 14, 46, 'step', 0], [306, 17, 60, 'flat', 2], [330, 14, 50, 'flat', 0], [404, 16, 58, 'flat', 1], [426, 14, 70, 'step', 0], [448, 16, 46, 'flat', 0], [476, 15, 62, 'flat', 1], [500, 16, 48, 'tank', 0]];
    for (const [k, [x, w, hh, top, wall]] of SOUTH.entries())
        lit.push(...block(bg, BASE, x, w, hh, top, { ...near, wall: [pale, glass, slate][wall] }, h.side, 910 + k).slice(0, 5));
    // The Sherry-Netherland and the Plaza: steep green roofs.
    const copper = at(tones('#2f5a4c', '#4a8068', '#76a88c', '#aed0b4'), 0.08);
    slender(bg, 92, BASE, 74, () => 8, pale, near, h.side, 930);
    for (let j = 0; j < 20; j++)
        for (let i = -round(8 * (1 - j / 20)); i <= 8 * (1 - j / 20); i++)
            bg.set(92 + i, BASE - 74 - j, tone(copper, 0.5 + (i / 8) * h.side * 0.5, 92 + i, j));
    bg.rect(92, BASE - 102, 1, 9, copper[3]);
    // 432 Park, Steinway Tower, Central Park Tower: thinner than anything has a right to be.
    slender(bg, 226, BASE, 150, () => 5, pale, { ...near, lit: near.lit * 0.8 }, h.side, 931);
    slender(bg, 364, BASE, 152, (j) => (j < 70 ? 4 : j < 108 ? 3 : j < 136 ? 2 : 0.8), at(tones('#6a5a48', '#96826a', '#c4ae90', '#ead8b8'), 0.08), near, h.side, 932);
    slender(bg, 392, BASE, 160, (j) => (j < 96 ? 6 : j < 134 ? 5 : 4), glass, near, h.side, 933);
    // The Solow Building, its foot swept out.
    for (let j = 0; j < 70; j++) {
        const flare = max(0, 24 - j) ** 1.5 * 0.1;
        for (let i = -13 - flare; i <= 13 + flare; i++)
            bg.set(560 + i, BASE - j, tone(slate, 0.4 + (i / 16) * h.side * 0.4 + (j % 3 ? 0 : -0.14), round(560 + i), j));
    }
    if (dark)
        for (const [k, n] of [2, 6, 8, 13].entries()) {
            const [x, w, hh, top] = SOUTH[n];
            within(c, (p, m) => facade(p, m, { x, w: n === 6 ? 24 : w, base: BASE, top: BASE - round(hh * (top === 'step' ? 0.68 : 1)), cols: showLights(pal)[k % 3], seed: k }));
        }
    const panes = [...lit, ...Array.from({ length: 90 }, (_, k) => {
            const [x, w, hh] = SOUTH[k % SOUTH.length];
            return [x + 1 + floor(speck(k, 1, 943) * (w - 2)), BASE - 8 - floor(speck(k, 2, 943) * (hh - 12))];
        }), ...Array.from({ length: 30 }, (_, k) => [392 + floor(speck(k, 3, 943) * 9) - 4, BASE - 20 - floor(speck(k, 4, 943) * 130)])];
    within(c, (p, m) => {
        if (!dark)
            return glints(p, m, c, panes, 0.9, h.sun);
        rippleOut(p, m, lit, 230, 140, [GOLD, [255, 240, 206], [160, 210, 255]]);
        for (const [x, tall, w, k, col] of [[226, 150, 4, 1, [255, 240, 200]], [364, 152, 1, 3, vivid(pal.accent, 0.66)], [392, 160, 4, 5, [120, 190, 255]]]) {
            const v = m.on ? bar(m, k, 6) : 0.4;
            for (let j = tall - 2; j > tall - 4 - 40 * v; j -= 3)
                p.rect(x - w, BASE - j, w * 2 + 1, 1, col, 0.8);
            glowAt(p, x, BASE - tall + 8, 14, 22, col, 0.2 + 0.45 * v);
        }
    });
    distance(c, 0.08);
    // --- trees, the lake, and Bow Bridge over it ---
    const FALL = [tones('#5a2c20', '#8a4426', '#b8642c', '#dc9040', '#f0c060'), tones('#4c2a28', '#743630', '#a04838', '#c86c48', '#e09a68'), tones('#3a3a22', '#5c5a2c', '#84803a', '#b0a850', '#d8d078'), tones('#1c3420', '#2e5030', '#4a7040', '#76984e', '#aabe6a')];
    const under = at(tones('#2c2418', '#4a3820', '#6a4c28'), 0.2);
    for (let x = L; x < R; x++)
        for (let y = floor(183 + 3 * Math.sin(x * 0.19) + 2 * Math.sin(x * 0.07)); y < 204; y++)
            bg.set(x, y, under[(x * 7 + y * 5) % 11 < 4 ? 2 : (x + y * 3) % 5 < 2 ? 0 : 1]);
    for (let r = 0; r < 3; r++)
        for (let x = L - 10 + r * 7, k = 0; x < R + 10; x += 14 + r * 3, k++)
            leafy(bg, x, 182 + r * 6 + (k % 3), 24 + r * 6 + speck(k, r, 940) * 12, at(FALL[floor(speck(k, r, 941) * 4)], 0.24 - r * 0.08), h.side, 940 + r * 70 + k, { full: 0.75 });
    distance(c, 0.18);
    const LAKE = 196;
    const bank = (x) => 226 + 5 * sin(x * 0.021 + 1) + 4 * noise(x / 14, 1, 950);
    const deep = dark ? mix(hex('#18263e'), hz, 0.12) : mix(hex('#4a7070'), hex(h.sky[1]), 0.35);
    for (let x = L; x < R; x++)
        for (let y = LAKE - 6; y < 236; y++)
            bg.set(x, y, y < LAKE - 2 + 2 * noise(x / 8, 1, 951) ? at(FALL[3], 0.1)[1] : mix(deep, hz, max(0, 0.4 - (y - LAKE) * 0.012)));
    const iron = at(tones('#8a7a66', '#b4a48c', '#d8cab0', '#f4ead4'), 0.06);
    const span = (x) => 200 - 13 * max(0, 1 - ((x - 132) / 74) ** 2);
    for (let x = 58; x <= 206; x++) {
        const y = round(span(x));
        for (let j = 0; j < 4; j++)
            bg.set(x, y + j, iron[j === 0 ? 3 : j === 3 ? 0 : 2]);
        // Its railing: circles, one after another.
        bg.set(x, y - 8, iron[3]);
        const a = mod(x, 8) - 3.5;
        for (let j = 1; j < 8; j++)
            if (abs(Math.hypot(a, j - 4) - 3.2) < 0.6 || mod(x, 8) === 0)
                bg.set(x, y - j, iron[mod(x, 8) === 0 ? 2 : 1]);
        // And upside down in the water.
        for (let j = 0; j < 12; j++)
            bg.set(x + round(sin(j * 1.3 + x * 0.2)), 204 + (204 - y) + j - 2, mix(iron[j < 4 ? 1 : 0], deep, 0.45 + j * 0.03));
    }
    for (const x of [58, 206])
        paint(bg, box(x - 5, 188, 11, 18), ramp(iron[2]), { sh: 2, hi: 1 });
    for (let r = 0; r < 2; r++)
        for (const [x, s] of [[34, 30], [20, 24], [226, 28], [244, 34], [-20, 34], [266, 24]])
            leafy(bg, x + r * 9, 206 + r * 3, s, at(FALL[(x + r * 3 + 60) % 4], 0.08), h.side, 960 + x + r, { full: 0.7 });
    within(c, (p, m) => {
        ripples(p, L, R - L, LAKE + 6, 232, m, mix(hz, [255, 255, 255], 0.34), glint(c, h.sun), (x, y) => y < bank(x) && !(x > 52 && x < 212 && y < 206));
        glitter(p, m, c, { y0: LAKE + 4, y1: 232, n: 210, col: dark ? [255, 220, 150] : [255, 255, 255], seed: 952, a: dark ? 0.55 : 0.9, at: (x, y) => y < bank(x) - 1 && !(x > 50 && x < 214 && y < 208) });
        // Rowing boats, going round in circles as they do.
        for (const [k, [x0, y0]] of [[300, 212], [402, 218], [-40, 214]].entries()) {
            // (The bass rocks them.)
            const y = y0 + round(1.6 * hears(m, 'bass', 0.2) * sin((PI * m.t) / 2 + k * 2));
            const x = round(x0 + 26 * sin(m.clock * 0.07 + k * 2));
            const d = Math.cos(m.clock * 0.07 + k * 2) > 0 ? 1 : -1;
            paint(p, blob([[x - 13, y - 4], [x + 13, y - 4], [x + 9, y + 1], [x - 9, y + 1]]), ramp(t(hex(['#4a7a5a', '#a84a3a', '#3a6a94'][k]))), { sh: 1, hi: 1 });
            for (const [e, col, hair] of [[-4, '#e8c890', '#4a2f22'], [5, '#d86a7a', '#2b2333']]) {
                p.rect(x + e - 1, y - 9, 4, 5, t(hex(col)));
                paint(p, ell(x + e + 1, y - 11, 2, 2), ramp(t(hex('#d9a07a'))), { sh: 0, hi: 0, line: false });
                p.rect(x + e - 1, y - 14, 4, 2, t(hex(hair)));
            }
            const oar = m.on ? sin(m.roll * PI * 0.5 + k) : sin(m.clock + k);
            p.line(x + d, y - 6, x - d * (8 + 5 * oar), y + 2, t(hex('#c8a070')));
            if (dark)
                glowAt(p, x + d * 12, y - 6, 8, 6, GOLD, 0.6);
        }
    });
    distance(c, 0.3);
    // --- a slope of lawn, lamps along a path ---
    const lawn = at(tones('#24401e', '#3a5c28', '#567c34', '#82a448', '#b4c868'), 0.02);
    for (let x = L; x < R; x++)
        for (let y = round(bank(x)); y < 262; y++)
            bg.set(x, y, tone(lawn, 0.5 + (rough(x / 20, y / 5, 971, 2) - 0.5) * 0.9 - (y - 226) * 0.004, x, y));
    const PATH = along([[-400, 240], [-80, 244], [60, 238], [200, 242], [330, 236], [460, 242], [620, 238], [1000, 242]]);
    for (let x = L; x < R; x++)
        for (let j = 0; j < 6; j++)
            bg.set(x, PATH(x) + j, at([hex(j ? '#b4a898' : '#8a7e70')], 0)[0]);
    const LAMPS = [-150, -64, 22, 108, 284, 370, 456, 542, 640, 760, 880];
    for (const x of LAMPS) {
        if (x > R)
            continue;
        const y = round(PATH(x));
        for (let j = 0; j < 40; j++)
            for (let i = 0; i < 2; i++)
                bg.set(x + i, y - j, at([hex(i ? '#4a5a50' : '#26322e')], 0)[0]);
        for (const [j, w] of [[0, 3], [1, 3], [2, 2], [36, 2], [40, 3], [50, 3], [51, 2], [53, 1]])
            bg.rect(x - w + 1, y - j, w * 2, 1, at([hex('#26322e')], 0)[0]);
        for (let j = 41; j < 50; j++)
            for (let i = -2; i <= 3; i++)
                bg.set(x + i, y - j, dark ? [255, 244, 206] : at([hex('#dce4dc')], 0)[0]);
    }
    const lamplight = c.is('lamps', dark);
    c.touch.push({ id: 'lamps', kind: 'flip', x: -90, y: 184, w: 640, h: 16, far: true });
    c.liveBg.push((p, m) => {
        if (lamplight)
            for (const [k, x] of LAMPS.entries()) {
                if (x < c.from - 40 || x > c.to + 40)
                    continue;
                const v = m.on ? 0.45 + 0.55 * bar(m, k % 8, 8) : 0.7;
                glowAt(p, x, PATH(x) - 45, 30, 28, [255, 214, 130], 0.85 * v);
                glowAt(p, x, PATH(x) + 2, 46, 10, [255, 206, 120], 0.55 * v);
            }
        for (let k = 0; k < 10; k++) {
            const d = k % 2 ? 1 : -1;
            const x = L + mod(d * m.clock * (4 + (k % 4) * 1.4) + k * 113, R - L + 40) - 20;
            folk(p, round(x), round(PATH(x)) + 5, 19 + (k % 3), k + 3, 1 + (floor(m.clock * 3 + k) % 2), t);
        }
    });
    c.rate = 0.5;
    // --- where we are: bare schist, a bench, leaves coming down ---
    soil(fg, c, { y0: (x) => 254 + 2 * sin(x * 0.03) + (rough(x / 12, 1, 981, 2) - 0.5) * 4, cols: tones('#2e4422', '#46602c', '#628038', '#8ca44c', '#bcc46c'), horizon: 180, seed: 980, grit: 0.006 });
    const q = rng(c.seed + 97);
    const SCHIST = tones('#3a383e', '#56525a', '#76707a', '#9a9298', '#c4bcbc');
    const crag = along([[-260, 214], [-150, 206], [-96, 210], [-50, 224], [-6, 240], [40, 256], [70, 272]]);
    for (let x = L; x < 70; x++)
        for (let y = round(crag(x) + (rough(x / 6, 1, 982, 2) - 0.5) * 6); y < 276 - max(0, x - 20) * 0.1; y++) {
            // Folded, and scraped smooth by the ice, all one way.
            const f = (y + x * 0.34) / 5.4 + rough(x / 20, y / 12, 983, 2) * 1.6;
            const seam = f - floor(f);
            fg.set(x, y, tone(SCHIST, 0.54 + (speck(floor(f), 1, 984) - 0.5) * 0.3 + (seam < 0.14 ? -0.34 : seam > 0.8 ? 0.16 : 0) + (rough(x / 3.4, y / 2.6, 985, 2) - 0.5) * 0.4 - (y - crag(x)) * 0.004, x, y));
        }
    growing(c, () => {
        for (let k = 0; k < (R - L) / 6; k++) {
            const x = 60 + q() * (R - 60);
            const y = 260 + q() * (B - 262);
            if (abs(x - 240) < 38)
                continue;
            tuft(fg, x, y, 0.36 + (y - 250) / 140, tones('#3a5426', '#587432', '#7c9640', '#a8b858', '#d0cc78'), q, 9);
        }
        for (let k = 0; k < (R - L) / 3; k++)
            fg.rect(L + q() * (R - L), 258 + q() * (B - 260), 2, 1, hex(['#d8802c', '#b8482c', '#e8b83c', '#8a5a2c'][k % 4]));
    });
    shadow(fg, 432, 264, 32, 0.3);
    for (const x of [404, 432, 459])
        paint(fg, limb([[x, 240], [x - 2, 252], [x, 264]], [1.6, 1.8, 1.8]), ramp('#2c3834'), { sh: 1, hi: 1 });
    for (const y of [236, 241, 246, 252])
        paint(fg, box(400, y, 64, 4), ramp(y === 252 ? '#5c7a58' : '#4c6a4c'), { sh: 1, hi: 1 });
    // The tree that stands by itself, its leaves thinning.
    const bark = ramp('#4a3a34');
    paint(fg, limb([[548, 268], [544, 230], [550, 190], [546, 150]], [8, 6, 5, 3.4]), bark, { sh: 3, hi: 1 });
    for (const [a, b, d, e] of [[548, 200, 510, 150], [548, 190, 592, 142], [546, 164, 524, 116], [547, 158, 570, 108], [522, 166, 488, 142], [574, 162, 614, 148]])
        paint(fg, limb([[a, b], [(a + d) / 2, (b + e) / 2 - 5], [d, e]], [3.4, 2.4, 1.2]), bark, { sh: 1, hi: 1 });
    for (const [k, [x, y, s]] of [[506, 146, 38], [540, 112, 42], [576, 104, 40], [600, 138, 36], [486, 140, 26], [620, 146, 26], [556, 136, 34]].entries())
        leafy(fg, x, y + s * 0.4, s, FALL[k % 2 ? 0 : 2], h.side, 990 + k, { full: 0.42, tall: 0.5, trunk: hex('#4a3a34') });
    c.live.push((p, m) => {
        // Leaves let go, more of them the more there's going on.
        const many = 18 + 50 * hears(m, 'highs');
        for (let k = 0; k < many; k++) {
            const u = mod(m.clock * (0.07 + (k % 5) * 0.012) + k * 0.137, 1);
            const x = L + mod(k * 83.7 + sin(m.clock * 0.9 + k) * 16 + u * 30, R - L);
            if (x < c.from || x > c.to)
                continue;
            const y = 96 + u * 184;
            const turn = sin(m.clock * 3 + k * 2);
            p.rect(x, y, abs(turn) > 0.4 ? 3 : 1, 2, t(hex(['#e89a3c', '#d0542c', '#f0c850', '#a86a34'][k % 4])), min(1, (1 - u) * 6, many - k));
        }
        // And those that are down lift off the grass with the bass, turn over, and settle.
        const gust = hears(m, 'bass', 0.12);
        for (let k = 0; k < 46; k++) {
            const x0 = L + speck(k, 1, 986) * (R - L);
            if (x0 < c.from || x0 > c.to || (x0 < 74 && x0 > L))
                continue;
            const hop = max(0, sin((PI * m.t) / 2 + k * 1.3)) * gust;
            p.rect(x0 + hop * 7 * sin(k), 264 + speck(k, 2, 986) * 26 - hop * (7 + (k % 4) * 3), hop > 0.3 && k % 2 ? 1 : 3, 2, t(hex(['#e89a3c', '#d0542c', '#f0c850', '#b8482c'][k % 4])));
        }
        // Fireflies over the grass, coming on together.
        if (dark)
            for (let k = 0; k < 46; k++) {
                const x = L + mod(k * 97.3 + sin(m.clock * 0.3 + k) * 20, R - L);
                if (x < c.from || x > c.to)
                    continue;
                const y = 232 + mod(k * 31.7, 44) + sin(m.clock * 0.8 + k * 2) * 5;
                const v = m.on ? (mod(m.near + (k % 2), 2) === 0 ? m.dip : 0.1) : max(0, sin(m.clock * 1.4 + k * 1.7)) ** 3;
                p.set(x, y, [236, 255, 140], 0.2 + 0.8 * v);
                if (v > 0.15)
                    glowAt(p, x, y, 7, 7, [206, 255, 90], 0.85 * v);
            }
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        // Somebody with a saxophone, his case open.
        extra(p, 104, 268, { top: '#8a3a3a', bottom: '#2c2c3a', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'cap', arms: 'glass', shade }, m.t, 0.3 + 0.5 * m.energy, m.pace);
        const dy = m.on ? round(m.dip) : 0;
        paint(p, limb([[106, 240 + dy], [111, 243 + dy], [112, 253 + dy], [117, 256 + dy], [120, 250 + dy]], [0.8, 1.2, 1.8, 2.2, 3]), ramp(t(hex('#e8b83a'))), { sh: 1, hi: 1 });
        // What he's playing: it's all in the middle.
        const air = hears(m, 'mids', 0);
        if (air > 0.08)
            for (let k = 0; k < 4; k++) {
                const u = mod(m.roll * 0.22 + k / 4, 1);
                note(p, 122 + u * 26 + sin(u * 7 + k) * 5, 240 - u * 46, k, vivid(k % 2 ? pal.accent : pal.primary, 0.66), air * (1 - u));
            }
        paint(p, blob([[120, 270], [146, 270], [142, 262], [124, 262]]), ramp(t(hex('#3a2c34'))), { sh: 1, hi: 1 });
        p.rect(125, 264, 16, 3, t(hex('#a83a4a')));
        for (let k = 0; k < 6; k++)
            p.rect(127 + k * 2.4, 264 + (k % 2), 1, 1, t(hex('#f0d060')));
        // A squirrel, up the crag and down again.
        const s = m.since('squirrel');
        const go = s < 2 ? s / 2 : 0;
        const sx = round(-52 + 40 * sin(go * PI));
        const sy = round(crag(sx)) + 1 - (go ? abs(round(5 * sin(go * PI * 5))) : 0);
        const fur = ramp(t(hex('#8a7a70')));
        const flick = m.on ? round(2 * m.dip) : round(sin(m.clock * 2));
        paint(p, limb([[sx - 5, sy - 3], [sx - 10, sy - 9], [sx - 7, sy - 16 - flick]], [2, 3.2, 2.4]), fur, { sh: 1, hi: 1 });
        paint(p, blob([[sx - 6, sy], [sx - 5, sy - 7], [sx, sy - 9], [sx + 3, sy - 4], [sx + 3, sy]]), fur, { sh: 1, hi: 1 });
        paint(p, ell(sx + 3, sy - 10, 3, 3), fur, { sh: 1, hi: 1 });
        p.set(sx + 4, sy - 11, INK);
        p.rect(sx + 5, sy - 6, 2, 2, t(hex('#b87a3a')));
    });
    c.touch.push({ id: 'squirrel', kind: 'poke', x: -68, y: 200, w: 40, h: 34 });
    for (const [x0, d] of [[c.edge.l, 1], [c.edge.r, -1]])
        for (let k = 0; k < 7; k++)
            leafy(c.close, x0 + d * (k * 12 - 4), T + 18 + ((k * 7) % 14), 30 - k * 2, tones('#5a3420', '#8a5228', '#b87a34', '#dca450'), h.side, 1010 + k + d, { full: 0.6, tall: 0.4 });
}
