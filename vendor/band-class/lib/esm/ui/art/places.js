/**
 * Band Class art — cities by name, each from where its photograph was taken:
 * Cape Town from Signal Hill, Taipei from Elephant Mountain.
 */
import { hex, mix, rng } from '../pixel';
import { noise, patch, rough, speck, tone, vivid } from './canvas';
import { CITY, DECK, cloth, glints, glitter, hears, low, showLights } from './city';
import { bar, facade } from './lights';
import { along, block, boulder, clouds, dye, leafy, range, sea, soil, tinter, tones, tuft } from './land';
import { birds, daylight, isDark, ripples, sky } from './scenery';
import { INK, blob, box, distance, ell, extra, glint, glowAt, growing, limb, mod, paint, passing, ramp, shadow, within } from './stage';
const { abs, floor, hypot, max, min, round, sin } = Math;
/** Streets and streets of it, row in front of row, bigger as they come. Returns where windows are lit. */
export function sprawl(p, o) {
    const lit = [];
    for (let y = o.y0, r = 0; y < o.y1; r++) {
        const v = (y - o.y0) / (o.y1 - o.y0);
        const [wide, tall] = [2.6 + v * 6, 1.6 + v * 5];
        for (let x = o.x0 - speck(r, 1, o.seed) * wide, k = 0; x < o.x1; k++) {
            const id = (n) => speck(k, r * 9 + n, o.seed);
            const w = max(2, round(wide * (0.7 + id(1) * 0.8)));
            const at = round(x);
            x += w + (id(2) > 0.7 ? 1 : 0);
            if (o.not?.(at, y))
                continue;
            const fade = (1 - v) * o.look.mist;
            if (id(3) < o.green(at, y)) {
                const s = 1.4 + v * 3.4 * (0.6 + id(4));
                for (let j = -s; j <= s; j++)
                    for (let i = -s - 1; i <= s + 1; i++)
                        if (hypot(i / 1.3, j) <= s)
                            p.set(at + w / 2 + i, y - s + j, mix(tone(o.trees, 0.5 - j / s / 3 + (i * o.side) / s / 5 + (speck(at + round(i), y + round(j), 3) - 0.5) * 0.5, at + round(i), round(j)), o.look.haze, fade));
                continue;
            }
            const wall = o.walls[floor(id(5) * o.walls.length)];
            const h = max(1, round(tall * (0.6 + id(6) * 0.7) * o.high(at, y)));
            const roof = o.roofs[floor(id(7) * o.roofs.length)];
            for (let j = 0; j < h; j++)
                for (let i = 0; i < w; i++) {
                    let col = tone(wall, (o.side > 0 === i > w * 0.6 ? 0.82 : 0.44) + (id(8) - 0.5) * 0.3, at + i, y - j);
                    if (i > 0 && i < w - 1 && j > 0 && j < h - 1 && i % 2 && j % 2) {
                        if (speck(at + i, y - j, o.seed + 1) < o.look.lit) {
                            col = o.look.on;
                            if (speck(at + i, y - j, o.seed + 2) < 0.3)
                                lit.push([at + i, round(y) - j]);
                        }
                        else
                            col = mix(col, o.look.off, 0.5);
                    }
                    p.set(at + i, y - j, mix(col, o.look.haze, fade));
                }
            for (let i = 0; i < w; i++)
                p.set(at + i, y - h, mix(roof, o.look.haze, fade));
            if (v > 0.45 && h < 8)
                for (let i = 1; i < w - 1; i++)
                    p.set(at + i, y - h - 1, mix(roof, o.look.haze, fade));
        }
        y += 1.5 + v * 3.2;
    }
    return lit;
}
/** The city's lights answer the beat: a ring of them brightening, out from (x, y). */
export function rippleOut(p, m, lit, x, y, cols) {
    for (const [k, [a, b]] of lit.entries()) {
        const d = hypot(a - x, (b - y) * 3);
        const wave = m.on ? max(0, 1 - mod(m.t - d / 60, 4) / 1.1) : 0.2 + 0.2 * sin(m.clock * 1.3 + k);
        const v = wave * (m.on ? 0.35 + 0.65 * m.energy : 1);
        if (v < 0.06)
            continue;
        p.set(a, b, mix(cols[k % cols.length], [255, 255, 255], 0.4 * v), min(1, v * 1.2));
        if (k % 3 === 0)
            glowAt(p, a, b, 4, 4, cols[k % cols.length], 0.75 * v);
    }
}
// --- Cape Town ---------------------------------------------------------------------------------
/** Devil's Peak, the saddle, and the long flat top of Table Mountain, off a panorama from Signal Hill. */
const TABLE = along([[84, 172], [104, 162], [122, 146], [138, 126], [150, 110], [160, 98], [168, 90], [176, 88], [183, 90], [192, 100], [202, 109], [211, 112], [220, 104], [227, 92], [233, 84], [240, 80], [262, 79], [290, 77], [318, 75], [346, 74], [366, 74], [374, 80], [382, 97], [396, 118], [416, 138], [438, 154], [456, 164], [470, 172]]);
const LION = along([[352, 196], [392, 174], [424, 152], [448, 128], [463, 108], [471, 94], [477, 87], [484, 84], [492, 87], [498, 98], [508, 116], [524, 134], [546, 150], [590, 170], [720, 192], [1000, 200]]);
/** Sandstone in level beds over slopes of green: cliffs above, cut by gullies, spurs running out from under them. */
function sandstone(p, o) {
    const ROCK = o.dyed(tones('#322e34', '#544c4e', '#7a6e68', '#a09284', '#c4b49e', '#dccfb8'), 0.16);
    const SLOPE = o.dyed(tones('#26301c', '#3c4a28', '#586636', '#7a8446', '#a09c5c'), 0.14);
    for (let x = o.from; x < o.till; x++) {
        const top = round(o.top(x) + (rough(x / 4, 1, o.seed, 2) - 0.5) * 3);
        for (let y = top; y < o.to; y++) {
            const v = (y - top) / max(12, o.to - top);
            const deep = (q) => noise(q / 11, y / 70, o.seed + 1) + 0.5 * noise(q / 4.6, y / 34, o.seed + 2);
            const rib = (deep(x + 1.5 * o.side) - deep(x - 1.5 * o.side)) * -1;
            const edge = y < top + 2 ? 0.2 : 0;
            const foot = o.cliff + (noise(x / 8, 3, o.seed + 3) - 0.5) * 0.3;
            if (v < foot) {
                const bed = (y + (noise(x / 26, 4, o.seed) - 0.5) * 4) / 4.4;
                const f = bed - floor(bed);
                const green = f < 0.3 && noise(x / 6, bed, o.seed + 5) > 0.7;
                p.set(x, y, green ? tone(SLOPE, 0.5 + rib, x, y) : tone(ROCK, 0.45 + rib * 1.1 + edge + (f < 0.26 ? 0.2 : f > 0.76 ? -0.24 : 0) + (speck(floor(bed), 2, o.seed) - 0.5) * 0.2 + (rough(x / 2.6, y / 2.2, o.seed + 6, 2) - 0.5) * 0.4, x, y));
            }
            else {
                const spur = (rough((x + 2) / 15, y / 30, o.seed + 7) - rough((x - 2) / 15, y / 30, o.seed + 7)) * o.side * 2.6;
                const scree = noise(x / 5, y / 16, o.seed + 8) > 0.72 + (v - foot) * 0.8;
                p.set(x, y, tone(scree ? ROCK : SLOPE, 0.46 + spur + edge + (rough(x / 4, y / 3, o.seed + 9, 2) - 0.5) * 0.6, x, y));
            }
        }
    }
}
export function capetown(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#2f74c4', '#5a9ada', '#94c0e8', '#cfe2f0'] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[150, 286], [320, 288], [22, 290], [500, 290]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [70, 34] : time === 'night' ? [104, 38] : [66, 112];
    sky(c, L, T, R - L, 176 - T, { sun, r: 12, hour: h, clouds: 0, stars: 1.2, arc: { x0: 10, x1: 330 } });
    if (time === 'night')
        for (const [x, y, s] of [[34, 22, 2], [38, 50, 2], [24, 36, 2], [48, 33, 2], [42, 40, 1], [2, 44, 2], [-14, 40, 2]]) {
            // The Southern Cross, and the two that point to it.
            bg.rect(x, y, s, s, [255, 255, 255]);
            for (const [i, j] of [[-1, 0], [s, 0], [0, -1], [0, s]])
                bg.set(x + i, y + j, [190, 210, 255], 0.7);
        }
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.05 : 0.42, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 } });
    const look = { ...CITY[time], mist: 0.42, ...(time === 'day' ? { lit: 0.05 } : {}) };
    const hz = mix(look.haze, hex(h.sky[h.sky.length - 1]), 0.4);
    const at = (v, far) => dye(v, h.amb, hz, far);
    // Across the bay and the Flats, the Hottentots Holland, going blue.
    range(bg, c, { top: (x) => 160 - 10 * noise(x / 46, 2, 301) - 4 * noise(x / 15, 3, 301) - max(0, 6 - abs(x - 6) / 5), to: 178, cols: at(tones('#34466a', '#4e6284', '#7488a4', '#a0b0c0'), 0.45), side: h.side, seed: 302, relief: 1.4 });
    distance(c, 0.03);
    // --- the mountain ---
    range(bg, c, { top: along([[376, 140], [392, 124], [416, 120], [440, 126], [466, 140], [510, 158]]), to: 176, from: 376, till: 510, cols: at(tones('#34384a', '#505468', '#747688', '#a0a0a8'), 0.34), side: h.side, seed: 303, relief: 2 });
    sandstone(bg, { top: TABLE, from: 84, till: 470, to: 178, cliff: 0.46, side: h.side, seed: 310, dyed: at });
    const floods = c.is('floods', dark);
    c.touch.push({ id: 'floods', kind: 'flip', x: 150, y: 76, w: 220, h: 80, far: true });
    const cable = (u) => [372 - u * 20, 156 - u * 82 + sin(u * Math.PI) * 9];
    for (let k = 0; k <= 60; k++)
        bg.set(...cable(k / 60), INK, 0.55);
    bg.rect(347, 70, 9, 5, at(tones('#6a6460', '#a09890'), 0.1)[1]);
    within(c, (p, m) => {
        // The cable car, up and down; at night a lamp crossing the dark.
        for (const e of [0, 1]) {
            const u = 0.5 + 0.5 * sin(m.clock * 0.16 + e * Math.PI);
            const [x, y] = cable(u);
            p.rect(x - 2, y + 1, 5, 4, dark ? [255, 236, 170] : t([246, 244, 238]));
            p.rect(x - 2, y + 4, 5, 1, t([200, 50, 50]));
            if (dark)
                glowAt(p, x, y + 2, 8, 7, [255, 220, 140], 0.7);
        }
        if (!floods)
            return;
        // It's floodlit, and the light climbs the cliffs with the song.
        for (let k = 0; k < 9; k++) {
            const x = 160 + k * 25;
            const v = m.on ? bar(m, k, 9) : 0.3;
            const y = TABLE(x);
            glowAt(p, x, y + 44 - 20 * v, 21, 16 + 22 * v, mix([255, 196, 120], vivid(pal.accent, 0.64), 0.35), (0.14 + 0.32 * v) * (dark ? 1 : 0.6));
        }
        glowAt(p, 351, 71, 9, 8, [255, 230, 160], 0.5 + 0.4 * m.pulse);
    });
    within(c, (p, m) => {
        // The tablecloth: cloud heaped behind the edge, pouring over it and gone before it's half way down.
        const white = dark ? mix([120, 130, 180], [255, 255, 255], 0.12) : mix(hz, [255, 255, 255], time === 'day' ? 0.85 : 0.4);
        const [x0, x1] = [max(c.from, 226), min(c.to, 430)];
        if (x1 <= x0)
            return;
        // (The bass heaps it up, and sends it further down.)
        const heap = hears(m, 'bass', 0.35);
        const billow = patch((x, y) => noise((x - m.clock * 2.2) / 15, (y - m.clock * 3.4) / 8, 320) * 0.66 + noise((x - m.clock * 3) / 6, (y - m.clock * 6) / 4, 321) * 0.34, x0, x1, 3, 2);
        const cols = Array.from({ length: x1 - x0 }, (_, i) => ({ edge: TABLE(x0 + i), here: min(1, (x0 + i - 226) / 60) * min(1, (430 - x0 - i) / 46) }));
        for (let y = 44; y < 112; y++) {
            const row = billow(y);
            for (let x = x0; x < x1; x++) {
                const { edge, here } = cols[x - x0];
                const d = y - edge;
                const over = d < 0 ? 1 + d / (5 + 17 * here * max(0, (x - 300) / 110)) : 1 - d / (8 + (13 + 22 * heap) * here);
                const a = (row[x - x0] - 0.66 + over * 0.5) * here * 2.6;
                if (over > 0 && a > 0.04)
                    p.set(x, y, mix(white, [150, 160, 190], dark ? 0 : max(0, 0.4 - row[x - x0]) * 0.8), min(0.94, a));
            }
        }
    });
    distance(c, 0.05);
    // --- Lion's Head ---
    sandstone(bg, { top: LION, from: 352, till: min(R, 1000), to: 204, cliff: 0.24, side: h.side, seed: 330, dyed: (v, far) => at(v, far * 0.6) });
    within(c, (p, m) => {
        // Full moon or not, somebody's always walking up it with a torch.
        if (!dark)
            return;
        for (let k = 0; k < 9; k++) {
            const u = mod(k / 9 + m.clock * 0.008, 1);
            const x = 446 + 36 * u + 9 * sin(u * 13);
            p.set(x, LION(x) + 26 * (1 - u) ** 1.4 + 3, [255, 240, 190], 0.6 + 0.4 * m.pulse);
        }
    });
    distance(c, 0.09);
    // --- the city bowl, and the harbour ---
    const quay = (x) => 186 - max(0, x + 60) * 0.12;
    const water = (x, y) => x < 16 && y < quay(x);
    sea(bg, c, { y0: 170, y1: 188, far: mix(hex('#5a86a8'), hz, 0.5), near: dark ? mix(hex('#24406a'), hz, 0.3) : hex('#3a6a92'), at: water });
    const walls = [tones('#8a8680', '#b4b0a8', '#dcd8ce', '#f6f4ec'), tones('#8a7864', '#b49e84', '#d8c4a6', '#f0e2c8'), tones('#6e7480', '#949aa6', '#bcc2ca', '#e2e6ea')].map((v) => at(v, 0.08));
    const lit = sprawl(bg, {
        y0: 168, y1: 222, x0: L, x1: min(R, 640), walls, side: h.side, seed: 340, look: { ...look, lit: dark ? 0.5 : 0.04 }, not: (x, y) => water(x, y) || y < 160 + max(0, x - 400) * 0.2,
        roofs: at([hex('#b4563a'), hex('#c87850'), hex('#8a8c90'), hex('#c4c0b8'), hex('#a84a34')], 0.08), trees: at(tones('#22341e', '#36502a', '#527038', '#7c924c'), 0.06),
        green: (x, y) => 0.24 + 0.34 * noise(x / 40, y / 9, 341) + max(0, x - 260) * 0.0006, high: (x) => 1 + max(0, 1 - abs(x - 46) / 90) * 0.9,
    });
    // The towers of the Foreshore.
    const TOWERS = [[-40, 10, 30, 'flat', 202], [-26, 12, 44, 'flat', 205], [-10, 9, 34, 'step', 203], [3, 11, 38, 'flat', 206], [17, 10, 50, 'flat', 207], [32, 14, 40, 'flat', 208], [50, 9, 34, 'tank', 206], [63, 13, 46, 'flat', 209], [82, 9, 28, 'flat', 206], [98, 11, 36, 'step', 208], [118, 9, 42, 'flat', 210]];
    for (const [k, [x, w, hh, top, base]] of TOWERS.entries())
        lit.push(...block(bg, base, x, w, hh, top, { ...look, wall: k % 3 === 1 ? at(tones('#1e4a4e', '#2f6a6c', '#4c8e8c', '#8cc0b8'), 0.06) : k % 3 === 2 ? at(tones('#5e3e34', '#865c4c', '#ae8068', '#d4ac90'), 0.06) : walls[k % 2 ? 1 : 2], mist: 0.12 }, h.side, 350 + k).slice(0, 5));
    if (dark)
        for (const k of [1, 4, 7, 10]) {
            const [x, w, hh, , base] = TOWERS[k];
            within(c, (p, m) => facade(p, m, { x, w, base, top: base - hh, cols: showLights(pal)[k % 3], seed: k }));
        }
    // Cranes in the docks.
    const red = at(tones('#7a1c1c', '#c43a2c', '#ee6a4a'), 0.12);
    const CRANES = [-92, -78, -66, -30, -18];
    for (const x of CRANES) {
        for (const e of [0, 5])
            bg.rect(x + e, 168, 1, 12, red[1]);
        bg.rect(x - 1, 169, 8, 1, red[2]);
        bg.line(x + 5, 168, x - 6, 160, red[1]);
        bg.line(x + 5, 168, x + 10, 170, red[0]);
    }
    const panes = [...lit, ...Array.from({ length: 110 }, (_, k) => {
            const [x, w, hh, , base] = TOWERS[k % TOWERS.length];
            return [x + 1 + floor(speck(k, 1, 353) * (w - 2)), base - 4 - floor(speck(k, 2, 353) * (hh - 8))];
        })];
    c.liveBg.push((p, m) => {
        if (!dark)
            glints(p, m, c, panes, 0.9, h.sun);
        glitter(p, m, c, { y0: 171, y1: 187, x1: 16, n: 90, col: dark ? [255, 226, 170] : [255, 255, 255], seed: 354, a: dark ? 0.5 : 0.9, at: water });
        ripples(p, L, 16 - L, 171, 187, m, mix(hz, [255, 255, 255], 0.3), glint(c, h.sun), water);
        const s = mod(m.clock * 1.6, 130);
        if (water(-110 + s, 181)) {
            p.rect(-116 + s, 180, 12, 2, t(hex('#c84030')));
            p.rect(-108 + s, 177, 3, 3, t(hex('#f4f0e8')));
        }
        if (!dark)
            return;
        CRANES.forEach((x, k) => glowAt(p, x - 6, 160, 5, 5, [255, 70, 50], mod(k + floor(m.t), 2) ? 0.3 : 0.4 + 0.6 * m.pulse));
        rippleOut(p, m, lit, 40, 200, [look.on, [255, 240, 200], vivid(pal.accent, 0.66), vivid(pal.primary, 0.62)]);
    });
    birds(c, 60, 5);
    // Somebody's jumped off the hill with a wing over them, as they do all day.
    c.touch.push({ id: 'wing', kind: 'poke', x: 90, y: 100, w: 120, h: 40, far: true });
    c.liveBg.push((p, m) => {
        if (time === 'night')
            return;
        const s = passing(m, 'wing', 47, 30, 34);
        if (s >= 30)
            return;
        const x = L - 30 + (s / 30) * (R - L + 60);
        const y = 132 - 26 * sin((s / 30) * Math.PI) + 5 * sin(s * 0.9);
        const cols = [vivid(pal.accent, 0.56), hex('#f4e8d0'), vivid(pal.primary, 0.52), hex('#f0b43c')];
        for (let i = -15; i <= 15; i++)
            for (let j = 0; j < 5 - abs(i) * 0.14; j++)
                p.set(x + i, y + (i / 15) ** 2 * 7 + j, t(cols[mod(floor((i + 15) / 5), 4)]));
        for (const e of [-13, -5, 5, 13])
            p.line(x + e, y + 5 + abs(e) * 0.3, x, y + 25, t(INK), 0.45);
        p.rect(x - 1, y + 24, 3, 3, t(hex('#e8c0a0')));
        p.rect(x - 2, y + 27, 5, 5, t(hex('#c83a3a')));
        p.line(x + 1, y + 32, x + 5, y + 33, t(INK));
    });
    c.rate = 0.16;
    // --- our side of the hill ---
    const brow = (x) => 224 - 7 * sin(x * 0.011 + 1.2) + (rough(x / 12, 1, 360, 2) - 0.5) * 5;
    soil(fg, c, { y0: brow, cols: tones('#3a3a22', '#5a5630', '#7c7242', '#a09058', '#c4b078'), horizon: 176, seed: 361, grit: 0.006 });
    const q = rng(c.seed + 71);
    const FYNBOS = [tones('#2a3a20', '#42582c', '#64803c', '#94a854', '#c0c878'), tones('#3e4a2c', '#5e6c3c', '#8a9450', '#b8b868', '#dcd488')];
    for (let k = 0; k < (R - L) / 26; k++) {
        const x = L + q() * (R - L);
        boulder(fg, x, brow(x) + 5 + q() * 14, 5 + q() * 10, 4 + q() * 7, tones('#46403e', '#6a625c', '#928880', '#bab0a4', '#d8d0c2'), h.side, k + 360);
    }
    growing(c, () => {
        for (let k = 0; k < (R - L) / 4.4; k++) {
            const x = L + q() * (R - L);
            const y = brow(x) + 3 + q() * (B - brow(x) - 3);
            if (abs(x - 240) < 40 && y > 256)
                continue;
            tuft(fg, x, y, 0.45 + (y - 220) / 100, FYNBOS[k % 2], q, 12);
        }
    });
    // King proteas, in flower.
    for (const [x, y, s] of [[-84, 252, 1], [64, 246, 0.8], [178, 244, 0.7], [452, 262, 1.1], [566, 250, 0.9], [-46, 274, 1.2]]) {
        fg.line(x, y, x - 1, y + 14 * s, hex('#4a5a30'));
        for (const e of [-1, 1])
            paint(fg, limb([[x, y + 9 * s], [x + e * 7 * s, y + 5 * s]], [1.8, 1]), ramp('#5c7a3c'), { sh: 1, hi: 1, line: false });
        for (let k = -4; k <= 4; k++)
            paint(fg, limb([[x, y + 3 * s], [x + k * 2.1 * s, y - (8 - abs(k) * 0.9) * s]], [1.8 * s, 0.8]), ramp(k % 2 ? '#e0709a' : '#c84a7c'), { sh: 1, hi: 1, line: false });
        paint(fg, ell(round(x), round(y - 1 * s), 4 * s, 4 * s), ramp('#f4dce0'), { sh: 1, hi: 1, line: false });
    }
    // The mast the hill's named for: ships were told things from it by flag. The big one hears the bass, the middle one the middle, the little one the highs.
    shadow(fg, 34, 252, 8, 0.3);
    paint(fg, box(33, 150, 3, 102), ramp('#e8e4dc'), { sh: 1, hi: 1 });
    paint(fg, box(20, 160, 29, 2), ramp('#d8d4cc'), { sh: 1, hi: 0 });
    paint(fg, box(29, 246, 11, 6), ramp('#928880'), { sh: 1, hi: 1 });
    c.live.push((p, m) => {
        cloth(p, m, { x: 36, y: 151, len: 34, hh: 17, v: hears(m, 'bass', 0.3), light: t, col: (u, v) => {
                // South Africa's.
                const e = abs(v - 0.5);
                if (u < 0.34 && e < 0.42 - u * 1.2)
                    return u < 0.3 && e < 0.32 - u * 1.2 ? INK : hex('#f0b428');
                if (e < 0.13 || (u < 0.44 && abs(e - (0.46 - u)) < 0.12))
                    return hex('#1f8a56');
                if (e < 0.2 || (u < 0.5 && abs(e - (0.5 - u)) < 0.16))
                    return hex('#f4f2ec');
                return v < 0.5 ? hex('#d83c30') : hex('#26418c');
            } });
        cloth(p, m, { x: 35, y: 174, len: 22, hh: 12, k: 1, v: hears(m, 'mids', 0.3), light: t, col: (_u, v) => (v < 0.34 || v > 0.66 ? hex('#2f6fc0') : hex('#f4f2ec')) });
        cloth(p, m, { x: 34, y: 191, len: 16, hh: 9, k: 2, v: hears(m, 'highs', 0.3), light: t, col: (u, v) => (abs(u - 0.5) < 0.3 && abs(v - 0.5) < 0.28 ? hex('#d83c30') : hex('#f4c83c')) });
    });
    // The yellow frame, for having your picture taken in.
    c.touch.push({ id: 'frame', kind: 'poke', x: 338, y: 190, w: 88, h: 70 });
    shadow(fg, 382, 262, 48, 0.3);
    for (const [x, y, w, hh] of [[338, 190, 88, 7], [338, 249, 88, 8], [338, 190, 8, 67], [418, 190, 8, 67]])
        paint(fg, box(x, y, w, hh), ramp('#f4b81c'), { sh: 1, hi: 1 });
    fg.text(365, 191, 'CAPE TOWN', hex('#3a2a10'));
    c.live.push((p, m) => {
        const s = m.since('frame');
        const k = dark ? 0.25 + 0.75 * (m.on ? m.pulse : 0.2) : 0;
        if (dark)
            for (let i = 0; i < 26; i++) {
                const u = (i / 26) * 302;
                const [x, y] = u < 84 ? [340 + u, 193] : u < 144 ? [421, 193 + u - 84] : u < 228 ? [424 - (u - 144), 252] : [341, 252 - (u - 228) * 0.8];
                const on = mod(i - floor(m.t * 2), 4) === 0;
                p.rect(x, y, 2, 2, [255, 250, 214], on ? 1 : 0.45);
                if (on)
                    glowAt(p, x, y, 8, 8, [255, 214, 100], 0.4 + 0.4 * k);
            }
        // Touched, a camera goes off (once, and fades).
        if (s < 0.8)
            glowAt(p, 382, 224, 60, 44, [255, 255, 255], 0.8 * (1 - s / 0.8) ** 2);
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, 372, 254, { top: '#4fa3c7', bottom: '#e8dcc6', skin: '#8d5636', hair: '#2b2333', hairStyle: 'long', arms: m.energy > 0.5 ? 'up' : 'one', shade }, m.t, 0.5 * m.energy, m.pace);
        extra(p, 394, 255, { top: '#f0c653', bottom: '#4a5a7a', skin: '#eec1a0', hair: '#a04a2c', arms: 'glass', shade }, m.t + 1, 0.5 * m.energy, m.pace);
    });
    // Guineafowl, always in a hurry.
    c.touch.push({ id: 'fowl', kind: 'poke', x: -30, y: 250, w: 90, h: 24 });
    c.live.push((p, m) => {
        for (let k = 0; k < 4; k++) {
            const run = m.since('fowl') < 3 ? m.since('fowl') * 16 : 48;
            const x = round(-34 + mod(k * 23 + m.clock * 3 + (m.since('fowl') < Infinity ? run : 0), 110));
            const y = 262 + (k % 3) * 4;
            // (Pecking at the highs.)
            const peck = m.on ? sin(m.clock * 7 + k * 2.1) * m.highs > 0.3 : sin(m.clock * 2 + k * 2) > 0.6;
            for (const e of [-1, 2])
                p.rect(x + e, y - 3 - (mod(floor(m.clock * 7) + k + e, 2) ? 1 : 0), 1, 4, t(hex('#4a4a54')));
            paint(p, blob([[x - 6, y - 5], [x - 3, y - 10], [x + 4, y - 9], [x + 6, y - 5], [x + 1, y - 2]]), ramp(t(hex('#4c5060'))), { sh: 1, hi: 1 });
            for (let i = 0; i < 7; i++)
                p.set(x - 4 + ((i * 3) % 9), y - 8 + ((i * 5) % 5), t([220, 224, 232]));
            const hy = y - 12 + (peck ? 7 : 0);
            p.line(x + 4, y - 8, x + 7, hy + 1, t(hex('#3a5a9a')));
            p.rect(x + 6, hy - 1, 3, 3, t(hex('#4a86c8')));
            p.rect(x + 7, hy - 2, 1, 1, t(hex('#c85a3a')));
            p.set(x + 9, hy, t(hex('#e8b040')));
        }
    });
    // More of the bush, close to.
    for (const e of [-1, 1])
        for (let k = 0; k < 44; k++) {
            const v = q();
            const x = (e < 0 ? c.edge.l : c.edge.r) - e * v * v * 100;
            const up = 58 * (0.3 + q() * 0.7) * (1.1 - v * 0.7);
            const bend = (q() - 0.5) * 24;
            paint(c.close, limb([[x, B + 4], [x + bend * 0.3, B - up * 0.6], [x + bend, B - up]], [1.6, 1.2, 0.5]), ramp(['#5a6a34', '#7a7c40', '#465a2c'][k % 3]), { sh: 1, hi: 1, line: false });
            if (k % 9 === 0)
                paint(c.close, ell(round(x + bend), round(B - up), 4, 5), ramp('#d86a90'), { sh: 1, hi: 1 });
        }
}
// --- Taipei --------------------------------------------------------------------------------------
/** Taipei 101's outline: half its width at `y`, on a scale where it's 178 px tall and stands on `base`. Eight flared boxes on a tapering foot. */
const EIGHT = { top: 66, each: 10.6 };
function half101(j) {
    // `j`: px down from its tip.
    if (j < 22)
        return j < 6 ? 0.4 : j < 15 ? 1 : 1.8;
    if (j < 28)
        return 3.4;
    if (j < 42)
        return 5.4;
    if (j < 46)
        return 7.4;
    const k = (j - 46) / EIGHT.each;
    if (k < 8)
        return 13.2 - (k - floor(k)) * 3;
    return 10.6 + ((j - 46 - 8 * EIGHT.each) / 47) * 5.4;
}
export function taipei(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'dusk' ? { sky: ['#2c62a8', '#5878bc', '#8f8cc6', '#cfa0c8', '#f0c0c8'], amb: [204, 184, 214] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[150, 288], [336, 288], [28, 290], [500, 290]];
    c.wall = [];
    c.gear = [302, 285];
    const sun = time === 'day' ? [330, 34] : time === 'night' ? [334, 40] : [330, 118];
    sky(c, L, T, R - L, 170 - T, { sun, r: 12, hour: h, clouds: 0, stars: 0.6, arc: { x0: 180, x1: 470 } });
    clouds(c, { cols: time === 'dusk' ? ['#5a68a8', '#b494c4', '#f8d0d4'] : DECK[time], cover: time === 'night' ? 0.25 : 0.7, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 }, size: 74 });
    const GOLD = [255, 206, 96];
    const look = { ...CITY[time], on: dark ? GOLD : CITY[time].on, lit: { night: 0.5, dusk: 0.44, dawn: 0.12, day: 0.05 }[time], mist: 0.5, ...(time === 'dusk' ? { haze: hex('#b89cc0'), wall: tones('#4a4468', '#6c6088', '#9684a4', '#c8aebc') } : {}) };
    const hz = mix(look.haze, hex(h.sky[h.sky.length - 1]), 0.4);
    const at = (v, far) => dye(v, h.amb, hz, far);
    const ridge = (y, amp, far, seed) => range(bg, c, { top: (x) => y - amp * noise(x / 58, 1, seed) - amp * 0.3 * noise(x / 17, 2, seed) + max(0, 150 - x) * 0.05, to: 172, cols: at(tones('#2a4458', '#3e5c70', '#5c7c8c', '#8aa4ac'), far), side: h.side, seed, relief: 1.2, haze: hz, mist: 0.9 });
    ridge(150, 20, 0.62, 401);
    ridge(158, 16, 0.42, 402);
    distance(c, 0.03);
    // --- the basin, to the hills ---
    const walls = [tones('#7a7680', '#a29ea4', '#c8c4c4', '#ece8e2'), tones('#8a6e66', '#b0948a', '#d0b6a8', '#ecd8c8'), tones('#5a6272', '#7e8896', '#a8b0ba', '#d4dadc')].map((v) => at(v, 0.1));
    const trees = at(tones('#16301e', '#27482a', '#40663a', '#688a4c'), 0.06);
    const roofs = at([hex('#8a8c94'), hex('#a8a4a4'), hex('#6e8a88'), hex('#b07060'), hex('#c4c0bc')], 0.1);
    const lit = sprawl(bg, { y0: 164, y1: 208, x0: L, x1: R, walls, roofs, trees, green: (x, y) => 0.08 + 0.1 * noise(x / 30, y / 8, 411), high: (x) => 1.5 + 1.3 * noise(x / 26, 1, 412), look, side: h.side, seed: 410 });
    within(c, (p, m) => {
        if (dark)
            rippleOut(p, m, lit, 125, 190, [GOLD, [255, 236, 190], [255, 150, 90], [140, 230, 255]]);
    });
    distance(c, 0.06);
    // --- Xinyi: 101, and what stands round it ---
    const [X, TIP, BASE] = [125, 20, 206];
    const near = { ...look, mist: 0.16 };
    const BLOCKS = [[62, 14, 40, 'flat', 1], [80, 15, 44, 'flat', 2], [40, 12, 50, 'tank', 0], [18, 14, 38, 'step', 2], [-8, 13, 48, 'flat', 0], [-30, 16, 40, 'flat', 1], [146, 15, 40, 'flat', 0], [208, 12, 46, 'flat', 0], [218, 13, 58, 'point', 1], [235, 19, 70, 'flat', 1], [256, 13, 64, 'flat', 1], [273, 13, 80, 'flat', 2], [294, 14, 46, 'step', 1], [312, 12, 62, 'flat', 1], [327, 12, 60, 'flat', 1], [346, 22, 34, 'flat', 0], [376, 14, 42, 'flat', 2], [394, 16, 36, 'flat', 0], [418, 12, 48, 'tank', 1], [434, 13, 54, 'flat', 1]];
    for (const [k, [x, w, hh, top, wall]] of BLOCKS.entries())
        block(bg, BASE, x, w, hh, top, { ...near, wall: walls[wall] }, h.side, 420 + k);
    for (let x = 456, k = 0; x < R; x += 21, k++)
        block(bg, BASE, x, 15, 26 + ((k * 31) % 30), k % 3 ? 'flat' : 'tank', { ...near, wall: walls[k % 3] }, h.side, 450 + k);
    for (let x = -54, k = 0; x > L - 20; x -= 21, k++)
        block(bg, BASE, x, 15, 26 + ((k * 37) % 30), k % 3 ? 'flat' : 'step', { ...near, wall: walls[(k + 1) % 3] }, h.side, 480 + k);
    // Nan Shan Plaza: a dark blade, folded, gold down its edges.
    const blade = at(tones('#1a2030', '#2a3246', '#445068', '#74849c'), 0.05);
    for (let j = 0; j < 104; j++) {
        const w = 12.5 - j * 0.026;
        for (let i = -round(w); i <= w; i++) {
            const fold = -5 + j * 0.05;
            let col = tone(blade, (i < fold ? 0.3 : 0.62) + (j % 3 === 0 ? -0.16 : 0), 192 + i, j);
            if (j % 3 && i % 2 && j < 96 && speck(i + 40, floor(j / 3), 421) < near.lit * 0.6)
                col = near.on;
            if (abs(i - fold) < 0.6 || abs(i) > w - 1)
                col = dark ? mix(col, GOLD, 0.75) : blade[3];
            bg.set(192 + i, BASE - j, col);
        }
    }
    // 101.
    const jade = at(tones('#123834', '#1d524c', '#2e7268', '#549a8a', '#9ccfba'), 0.03);
    for (let y = TIP; y < BASE; y++) {
        const j = y - TIP;
        const w = half101(j);
        const k = (j - 46) / EIGHT.each;
        const f = k - floor(k);
        for (let i = -round(w); i <= round(w); i++) {
            const e = w > 1 ? i / w : 0;
            let v = 0.42 + e * h.side * 0.26 + (j % 2 ? 0.05 : -0.05) + (abs(i) % 4 === 2 ? 0.08 : 0);
            if (k >= 0 && k < 8)
                v += f < 0.12 ? 0.34 : f > 0.86 ? -0.3 : 0;
            if (abs(e) > 0.86)
                v += 0.14;
            let col = tone(jade, v, X + i, y);
            if (dark && k >= 0 && k < 8.1 && f > 0.6 && f < 0.9 && abs(e) < 0.75 && i % 2 === 0)
                col = mix(col, [214, 255, 226], 0.55);
            if (dark && j > 6 && j % 3 === 1 && speck(i + 60, j, 422) < 0.16)
                col = near.on;
            bg.set(X + i, y, col);
        }
    }
    for (const e of [-1, 1])
        paint(bg, ell(X + e * 8, TIP + 134, 2, 2), ramp(at([hex('#d8c890')], 0.05)[0]), { sh: 0, hi: 0, line: false });
    c.touch.push({ id: 'tower', kind: 'poke', x: X - 16, y: TIP, w: 32, h: 150, far: true });
    if (dark)
        for (const [k, [x, w, hh]] of [BLOCKS[1], BLOCKS[9], BLOCKS[12], BLOCKS[17]].entries())
            within(c, (p, m) => facade(p, m, { x, w, base: BASE, top: BASE - round(hh * (k === 2 ? 0.68 : 1)), cols: k === 1 ? [hex('#ff9a2c'), GOLD, [255, 246, 200]] : showLights(pal)[k % 3], seed: k + 2 }));
    const panes = [...Array.from({ length: 60 }, (_, k) => [X + floor(speck(k, 1, 423) * 21) - 10, TIP + 48 + floor(speck(k, 2, 423) * 120)]), ...Array.from({ length: 110 }, (_, k) => {
            const [x, w, hh] = BLOCKS[k % BLOCKS.length];
            return [x + 1 + floor(speck(k, 3, 423) * (w - 2)), BASE - 14 - floor(speck(k, 4, 423) * (hh - 18))];
        }), ...Array.from({ length: 24 }, (_, k) => [192 + floor(speck(k, 5, 423) * 17) - 8, BASE - 14 - floor(speck(k, 6, 423) * 84)])];
    if (!dark)
        within(c, (p, m) => glints(p, m, c, panes, 0.95, h.sun));
    within(c, (p, m) => {
        // Its eight tiers fill, one on another, with the song; its crown turns the colour of the day.
        if (!dark)
            return;
        const s = m.since('tower');
        const crown = vivid(mod(floor(m.t / 8), 2) ? pal.accent : hex('#b04cff'), 0.62);
        const v = s < 2 ? min(1, s) : m.on ? 0.12 + 0.88 * (0.5 * bar(m, 1, 6) + 0.5 * m.energy) : 0.35;
        for (let k = 0; k < 8; k++) {
            const on = max(0, min(1, v * 8.4 - (7 - k)));
            const y0 = TIP + 46 + k * EIGHT.each;
            if (on > 0.02) {
                for (let j = 0; j < EIGHT.each - 1; j += 2) {
                    const w = 13.2 - (j / EIGHT.each) * 3;
                    for (let i = -round(w) + 1; i < w; i += 2)
                        p.set(X + i, y0 + j, mix([90, 255, 200], crown, (7 - k) / 7), 0.75 * on);
                }
                glowAt(p, X, y0 + 5, 20, 8, mix([90, 255, 200], crown, (7 - k) / 7), 0.4 * on);
            }
            p.rect(X - 6, y0 + EIGHT.each - 3, 13, 1, [220, 255, 230], 0.5 + 0.5 * on);
        }
        for (let y = TIP + 28; y < TIP + 42; y += 2)
            p.rect(X - 4, y, 9, 1, crown, 0.65 + 0.35 * m.pulse);
        glowAt(p, X, TIP + 35, 17, 15, crown, 0.4 + 0.35 * m.pulse);
        glowAt(p, X, TIP + 2, 14, 14, [255, 250, 226], 0.55 + 0.4 * m.pulse);
        p.rect(X, TIP - 1, 1, 9, [255, 255, 240]);
        // The gold dome among the towers.
        glowAt(p, 301, BASE - 44, 14, 12, GOLD, 0.35 + 0.35 * bar(m, 3, 6));
    });
    distance(c, 0.09);
    // --- nearer: flats, an avenue running off to the hills ---
    sprawl(bg, { y0: 200, y1: 224, x0: L, x1: R, walls, roofs, trees, green: (x) => (x > 140 && x < 340 ? 0.7 : 0.26), high: (x) => 1.6 + 1.2 * noise(x / 22, 2, 431), look: { ...look, mist: 0.1 }, side: h.side, seed: 430, not: (x, y) => abs(x - 446 - (y - 200) * 0.5) < 9 });
    const pink = at(tones('#7a4a54', '#a86a74', '#cc909a', '#ecb8bc'), 0.02);
    for (const [x, w, hh] of [[336, 34, 22], [366, 46, 18]])
        for (let j = 0; j < hh; j++)
            for (let i = 0; i < w; i++) {
                const win = j % 5 > 1 && j % 5 < 4 && i % 5 > 1 && j < hh - 3;
                bg.set(x + i, 222 - j, win ? (speck(floor(i / 5) + x, floor(j / 5), 432) < look.lit * 1.4 ? look.on : mix(pink[0], INK, 0.4)) : tone(pink, 0.55 + (j > hh - 3 ? 0.3 : 0) + (i / w - 0.5) * h.side * 0.3, x + i, j));
            }
    const road = (y) => 446 + (y - 196) * 0.5;
    for (let y = 190; y < 226; y++)
        for (let i = -(y - 184) * 0.2; i <= (y - 184) * 0.2; i++)
            bg.set(road(y) + i, y, dark ? mix(at([hex('#5a4a44')], 0)[0], GOLD, 0.35) : at([hex('#74727a')], 0.1)[0]);
    within(c, (p, m) => {
        for (let k = 0; k < 22; k++) {
            const d = k % 2 ? 1 : -1;
            const u = mod(d * m.clock * 0.06 + k * 0.0913, 1);
            const y = 190 + u * u * 36;
            const x = road(y) + d * (y - 184) * 0.09;
            const w = max(1, round(u * 3));
            p.rect(x, y, w, max(1, w - 1), d > 0 ? [255, 246, 210] : [255, 80, 60], dark ? 1 : 0.6);
            if (dark && k % 2 === 0)
                glowAt(p, x, y, 3 + u * 6, 3 + u * 3, d > 0 ? [255, 226, 150] : [255, 80, 50], 0.5);
        }
        if (dark)
            glowAt(p, road(212), 210, 24, 24, GOLD, 0.25 + 0.2 * (m.on ? m.bass : 0.3));
    });
    distance(c, 0.15);
    // --- the shoulder of the mountain, deep in leaves ---
    const wood = [at(tones('#10261a', '#1e3e24', '#335c30', '#54803e', '#86a850'), 0.02), at(tones('#1c2e18', '#32481f', '#506a2c', '#7e9440', '#b0b85c'), 0.02)];
    const lime = at(tones('#4a5a14', '#74881c', '#a4b82c', '#d0dc4c', '#eef08a'), 0);
    const mound = (x) => 214 - 26 * Math.exp(-(((x - 236) / 74) ** 2)) - 8 * Math.exp(-(((x + 90) / 60) ** 2)) - 10 * Math.exp(-(((x - 640) / 90) ** 2));
    for (let r = 0; r < 4; r++)
        for (let x = L - 10 + r * 5, k = 0; x < R + 10; x += 12 + r * 2, k++) {
            const bright = (k * 7 + r * 3) % 17 === 5;
            leafy(bg, x, mound(x) + 14 + r * 9, 20 + r * 5 + speck(k, r, 440) * 9, bright ? lime : wood[(k + r) % 2], h.side, 440 + r * 90 + k, { full: 0.8 });
        }
    c.rate = 0.4;
    // --- the lookout: big rocks, a deck, a rail ---
    soil(fg, c, { y0: (x) => 232 + (rough(x / 14, 1, 460, 2) - 0.5) * 5, cols: tones('#4a4642', '#686259', '#8c8476', '#b0a692', '#cec4ac'), horizon: 180, seed: 461, grit: 0.006 });
    const plank = tones('#5a4032', '#7a5a44', '#9c785a', '#bc9a76', '#d4b690');
    for (let y = 246; y < B; y++) {
        const z = (y - 180) / 70;
        const row = floor(40 / z);
        for (let x = L; x < R; x++) {
            if (y < 249 + (rough(x / 9, 2, 462, 2) - 0.5) * 3)
                continue;
            const u = (x - 240) / z / 46 + (row % 3) * 0.37;
            const joint = 40 / z - row < 0.1 || u - floor(u) < 0.012;
            fg.set(x, y, tone(plank, 0.5 + (speck(floor(u) + 90, row, 463) - 0.5) * 0.36 + (rough(x / 26, y / 1.4, 464, 2) - 0.5) * 0.3 - (joint ? 0.36 : 0), x, y));
        }
    }
    const STONE = tones('#3c3a3c', '#5a5656', '#7e7872', '#a49c90', '#c8c0b0');
    for (const [x, y, w, hh, k] of [[-96, 262, 40, 40, 1], [-52, 256, 24, 22, 2], [78, 246, 20, 13, 3], [392, 248, 26, 17, 4], [534, 262, 44, 46, 5], [584, 256, 26, 24, 6], [-190, 262, 40, 34, 7], [690, 262, 44, 34, 8]]) {
        shadow(fg, x, y + 1, w, 0.3);
        boulder(fg, x, y, w, hh, STONE, h.side, 470 + k);
    }
    for (let x = floor(L / 40) * 40; x < R; x += 40) {
        fg.rect(x, 228, 2, 24, hex('#8c9298'));
        fg.rect(x - 1, 227, 4, 2, hex('#c4c8cc'));
    }
    for (const y of [231, 238, 245])
        for (let x = L; x < R; x++)
            fg.set(x, y + 1.6 * sin((mod(x, 40) / 40) * Math.PI), hex(y === 231 ? '#d0d4d8' : '#9aa0a6'));
    paint(fg, box(398, 214, 56, 20), ramp('#5c3f2c'), { sh: 2, hi: 1 });
    for (const e of [404, 446])
        fg.rect(e, 234, 3, 16, hex('#4a3222'));
    fg.text(403, 217, 'ELEPHANT MTN', hex('#f4e6b8'));
    fg.text(417, 225, '183 M', hex('#f4e6b8'));
    // Tripods in a row, whatever the hour.
    c.touch.push({ id: 'photographers', kind: 'poke', x: -6, y: 214, w: 74, h: 50 });
    c.live.push((p, m) => {
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        for (const [k, x, top, hair, style] of [[0, 8, '#2f6fae', '#2b2333', 'cap'], [1, 52, '#c8303a', '#3a2630', 'long']]) {
            extra(p, x, 262, { top, bottom: '#4a4a5a', skin: k ? '#eec1a0' : '#d9a07a', hair, hairStyle: style, arms: 'glass', shade }, m.t + k, 0.4 * m.energy, m.pace);
            const g = t(hex('#2c2c36'));
            for (const e of [-6, 0, 6])
                p.line(x + 19, 238, x + 19 + e, 262, g);
            paint(p, box(x + 14, 231, 11, 7), ramp(g), { sh: 1, hi: 1 });
            p.rect(x + 17, 228, 4, 3, g);
            const s = m.since('photographers') - k * 0.35;
            if (s > 0 && s < 0.7)
                glowAt(p, x + 19, 230, 26, 22, [255, 255, 255], 0.8 * (1 - s / 0.7) ** 2);
        }
        // Someone's brought tea up, with pearls in it.
        const tea = (v) => t(hex(v));
        p.rect(461, 223, 8, 10, tea('#d8a878'));
        p.rect(460, 222, 10, 2, tea('#f4f0ea'));
        p.line(466, 222, 468, 214, tea('#e2577c'));
        for (let k = 0; k < 6; k++)
            p.set(462 + (k % 3) * 2 + (k > 2 ? 1 : 0), 231 - (k > 2 ? 2 : 0) - (m.on ? round(m.dip * m.bass) : 0), tea('#3a2420'));
    });
    // Swallowtails about the leaves by day: the highs flutter them. The middle of the song stirs the leaves they're on.
    const sprigs = Array.from({ length: 26 }, (_, k) => [L + 10 + ((k + speck(k, 1, 465) * 0.8) / 26) * (R - L - 20), 226 + speck(k, 2, 465) * 5]);
    // (They're behind the rail, with the trees.)
    c.liveBg.push((p, m) => {
        const stir = hears(m, 'mids', 0.15);
        for (const [k, [x, y]] of sprigs.entries()) {
            if (x < c.from - 12 || x > c.to + 12)
                continue;
            const bend = (1 + 5 * stir) * sin(m.clock * 2.2 + k * 1.3);
            for (const [e, up] of [[-1, 11], [1, 14], [0, 18]]) {
                const g = t(hex(['#4a8a3a', '#6aa840', '#386f34'][(k + e + 1) % 3]));
                p.line(x + e * 2, y + 8, x + e * 4 + bend * 0.5, y - up * 0.5, g);
                p.line(x + e * 4 + bend * 0.5, y - up * 0.5, x + e * 7 + bend, y - up, g);
                p.rect(x + e * 7 + bend - 1, y - up, 3, 2, g);
            }
        }
    });
    if (time !== 'night')
        c.live.push((p, m) => {
            const quick = hears(m, 'highs', 0.2);
            for (let k = 0; k < 7; k++) {
                const x = L + mod(speck(k, 3, 465) * (R - L) + m.clock * (5 + (k % 3) * 2) + 16 * sin(m.clock * 0.6 + k), R - L);
                if (x < c.from - 8 || x > c.to + 8)
                    continue;
                const y = 196 + (k % 4) * 8 + 9 * sin(m.clock * 0.9 + k * 2) - 10 * quick * abs(sin(m.clock * 1.7 + k));
                const open = 2 + 4.6 * abs(sin(m.clock * (4 + k % 3) + k));
                const col = t(hex(['#4a90f0', '#f8d040', '#f4f0f8'][k % 3]));
                for (const e of [-1, 1]) {
                    for (let i = 0; i < open; i++)
                        p.rect(x + e * (i + 1), y - 3 - i * 0.5, 1, 6 - i * 0.3, i > open - 1.2 ? t(INK) : col);
                    p.rect(x + e * open * 0.6, y + 3, 1, 3, t(INK));
                }
                p.rect(x, y - 2, 1, 5, t(INK));
            }
        });
    // Red lanterns, strung over the way up.
    const on = c.is('lanterns', dark);
    c.touch.push({ id: 'lanterns', kind: 'flip', x: -110, y: 96, w: 120, h: 50 }, { id: 'lanterns', kind: 'flip', x: 470, y: 96, w: 120, h: 50 });
    for (const [x0, x1] of [[-120, 6], [474, 604]])
        for (const x of [x0, x1]) {
            if (x < L || x > R)
                continue;
            fg.rect(x, 100, 3, 150, hex('#5a4030'));
            fg.rect(x, 100, 1, 150, hex('#7e5e46'));
        }
    if (on)
        c.lights.push({ x: -56, y: 250, rx: 90, ry: 50, col: [255, 110, 70], a: 0.7 }, { x: 538, y: 250, rx: 90, ry: 50, col: [255, 110, 70], a: 0.7 });
    c.live.push((p, m) => {
        for (const [n, [x0, x1]] of [[-120, 6], [474, 604]].entries()) {
            const hang = (x) => 103 + 26 * sin(((x - x0) / (x1 - x0)) * Math.PI);
            for (let x = x0 + 2; x < x1; x++)
                p.set(x, hang(x), t(INK), 0.8);
            for (let k = 0; k < 5; k++) {
                const x = x0 + ((k + 0.5) / 5) * (x1 - x0);
                const sway = round(m.on ? sin((Math.PI * (m.t + k + 1)) / 2 + Math.PI / 2) * (0.4 + 3.4 * m.bass) : sin(m.clock + k));
                const shiver = 2.6 * hears(m, 'highs', 0.1);
                const [cx, cy] = [round(x + sway), round(hang(x) + 12)];
                const v = m.on ? bar(m, n * 5 + k, 10) : 0.35;
                const s = ell(cx, cy, 9, 7);
                paint(p, s, ramp(on ? mix([226, 40, 30], [255, 176, 96], 0.12 + 0.5 * v) : t(hex('#d8281e'))), { sh: 3, hi: 2 });
                for (const e of [-5, 0, 5])
                    for (let j = -5; j < 6; j++)
                        p.set(cx + e * Math.sqrt(1 - (j / 8) ** 2), cy + j, t(hex('#8a1414')), 0.4);
                p.rect(cx - 3, cy - 8, 7, 2, t(hex('#e8b83a')));
                p.rect(cx - 3, cy + 6, 7, 2, t(hex('#e8b83a')));
                for (let j = 0; j < 8; j++)
                    p.set(cx + (j / 7) * shiver * sin(m.clock * 6 + k * 2 - j * 0.5), cy + 8 + j, t(hex('#e8b83a')));
                if (on)
                    glowAt(p, cx, cy, 22, 20, [255, 84, 44], 0.3 + 0.6 * v);
            }
        }
    });
    // Broad leaves close to.
    const q = rng(c.seed + 91);
    for (const e of [-1, 1])
        for (let k = 0; k < 20; k++) {
            const v = q();
            const x = (e < 0 ? c.edge.l : c.edge.r) - e * v * v * 88;
            const up = 64 * (0.35 + q() * 0.65) * (1.1 - v * 0.8);
            const lean = -e * (8 + q() * 24);
            const g = ramp(['#2c5a30', '#3e7038', '#1f4628'][k % 3]);
            paint(c.close, limb([[x, B + 4], [x + lean * 0.4, B - up * 0.7]], [1.4, 1]), g, { sh: 0, hi: 0, line: false });
            paint(c.close, blob([[x + lean * 0.4, B - up * 0.7], [x + lean * 0.9 - 4, B - up - 3], [x + lean * 1.7, B - up * 0.92], [x + lean * 1.1 + 3, B - up * 0.66]]), g, { sh: 2, hi: 1 });
        }
}
