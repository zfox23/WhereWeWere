/**
 * Band Class art — more cities by name, seen from above them: Seoul from
 * Namsan, Barcelona from the hill behind it, San Francisco from a green slope
 * over the bay. From photographs, with a landmark or two moved up closer.
 */
import { hex, mix, rng } from '../pixel';
import { noise, patch, rough, speck, tone, vivid } from './canvas';
import { CITY, DECK, cloth, glints, glitter, hears, low, showLights } from './city';
import { bar, facade, laser, way } from './lights';
import { along, block, boulder, bridgeLights, clouds, dye, leafy, range, sea, soil, suspension, tinter, tones, tuft } from './land';
import { rippleOut, sprawl } from './places';
import { birds, daylight, isDark, ripples, sky } from './scenery';
import { INK, blob, box, distance, ell, extra, glint, glowAt, growing, limb, mod, paint, passing, poly, ramp, shadow, within } from './stage';
const { abs, floor, hypot, max, min, round, sin, PI } = Math;
const GOLD = [255, 206, 104];
const RAINBOW = [[255, 80, 90], [255, 170, 60], [255, 240, 90], [80, 240, 130], [80, 180, 255], [190, 110, 255]];
// --- Seoul --------------------------------------------------------------------------------------
/** A lotus of lit paper, on its box. `v`: how bright. */
function lotus(p, x, y, s, col, on, v, light) {
    paint(p, box(round(x - 11 * s), round(y - 9 * s), round(22 * s), round(10 * s)), ramp(light(hex('#5a3040'))), { sh: 2, hi: 1 });
    const petal = (k, tall, wide, c) => paint(p, blob([[x + k * 5 * s - wide * s, y - 11 * s], [x + k * 7.4 * s - wide * 0.6 * s, y - (11 + tall * 0.7) * s], [x + k * 8 * s, y - (11 + tall) * s], [x + k * 7.4 * s + wide * 0.6 * s, y - (11 + tall * 0.7) * s], [x + k * 5 * s + wide * s, y - 11 * s]]), ramp(on ? mix(c, [255, 246, 214], 0.15 + 0.4 * v) : light(c)), { sh: 2, hi: 2 });
    for (const k of [-1.1, 1.1])
        petal(k, 11, 3.6, col);
    for (const k of [-0.6, 0.6])
        petal(k, 16, 4, mix(col, [255, 220, 200], 0.2));
    petal(0, 20, 4.4, mix(col, [255, 220, 200], 0.35));
    if (on)
        glowAt(p, x, y - 18 * s, 30 * s, 26 * s, col, 0.4 + 0.6 * v);
}
export function seoul(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'dusk' ? { sky: ['#39507e', '#6478a0', '#9a9cb8', '#d0b4b8', '#f0ccb4'], amb: [190, 182, 206] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[146, 288], [340, 288], [10, 290], [500, 290]];
    c.wall = [];
    c.gear = [302, 285];
    const sun = time === 'day' ? [110, 34] : time === 'night' ? [120, 40] : [112, 112];
    sky(c, L, T, R - L, 170 - T, { sun, r: 12, hour: h, clouds: 0, stars: 0.6, arc: { x0: 30, x1: 340 } });
    clouds(c, { cols: time === 'dusk' ? ['#62709a', '#a8a0b8', '#f4d0c0'] : DECK[time], cover: time === 'night' ? 0.12 : 0.4, to: 130, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 } });
    const look = { ...CITY[time], on: dark ? GOLD : CITY[time].on, lit: { night: 0.5, dusk: 0.42, dawn: 0.12, day: 0.05 }[time], mist: 0.6, ...(time === 'dusk' ? { haze: hex('#8a90b4'), wall: tones('#3c4668', '#5c6888', '#8892aa', '#bcc0cc') } : {}) };
    const hz = mix(look.haze, hex(h.sky[h.sky.length - 1]), 0.35);
    const at = (v, far) => dye(v, h.amb, hz, far);
    // Bukhansan, all teeth, and the hills in front of it.
    const teeth = along([[-400, 150], [-100, 142], [-20, 132], [40, 136], [84, 124], [120, 118], [150, 112], [168, 104], [180, 99], [190, 103], [202, 98], [216, 105], [240, 116], [276, 124], [320, 122], [350, 130], [420, 138], [520, 132], [640, 142], [1000, 150]]);
    range(bg, c, { top: (x) => teeth(x) - 4 * noise(x / 9, 2, 501), to: 172, cols: at(tones('#2a3a4c', '#40546a', '#627688', '#94a4ac'), 0.42), side: h.side, seed: 502, relief: 2.4, sx: 9, haze: hz, mist: 0.6 });
    range(bg, c, { top: (x) => 156 - 14 * noise(x / 60, 1, 503) - 4 * noise(x / 14, 2, 503), to: 174, cols: at(tones('#1e3228', '#2f4a38', '#4a6a4c', '#7a9468'), 0.36), side: h.side, seed: 504, haze: hz, mist: 0.9 });
    distance(c, 0.03);
    // --- the city between the hills and the river ---
    const walls = [tones('#7a8088', '#a4aab0', '#ccd0d2', '#f0f0ec'), tones('#8c7c70', '#b2a294', '#d4c8b8', '#ece4d6'), tones('#5c6a78', '#808e9a', '#aab6be', '#d6dee0')].map((v) => at(v, 0.1));
    const trees = at(tones('#16301e', '#28482c', '#42683a', '#6c8c50'), 0.06);
    const roofs = at([hex('#8a9098'), hex('#4a7a6c'), hex('#b4b0ac'), hex('#5a7a94'), hex('#a86a54')], 0.1);
    const lit = sprawl(bg, { y0: 166, y1: 200, x0: L, x1: R, walls, roofs, trees, green: (x, y) => 0.08 + 0.16 * noise(x / 26, y / 7, 511), high: (x) => 1.3 + 1.8 * noise(x / 20, 1, 512), look, side: h.side, seed: 510 });
    // Avenues running through it, gold with cars.
    const ROADS = [[96, 0.9, 34], [214, -0.5, 30], [330, 0.7, 32], [-60, 0.6, 30], [470, -0.8, 30]];
    for (const [x, lean, len] of ROADS)
        for (let j = 0; j < len; j++)
            for (let i = 0; i < 1 + j * 0.09; i++)
                bg.set(x + j * lean + i, 170 + j, dark ? mix(hz, GOLD, 0.75) : at([hex('#a09c98')], 0.1)[0]);
    const TOWERS = [[238, 13, 52, 'flat', 0], [256, 10, 62, 'flat', 2], [272, 14, 44, 'step', 1], [292, 11, 58, 'flat', 2], [310, 15, 38, 'flat', 0], [70, 12, 42, 'flat', 2], [54, 11, 50, 'flat', 1], [148, 14, 46, 'flat', 0], [168, 10, 56, 'step', 2], [190, 12, 40, 'flat', 1], [450, 13, 46, 'flat', 0], [468, 11, 36, 'tank', 1], [500, 14, 52, 'flat', 2], [20, 12, 36, 'tank', 0], [-30, 14, 44, 'flat', 2]];
    for (const [k, [x, w, hh, top, wall]] of TOWERS.entries())
        lit.push(...block(bg, 198, x, w, hh, top, { ...look, wall: walls[wall], mist: 0.2 }, h.side, 520 + k).slice(0, 4));
    if (dark)
        for (const k of [1, 3, 6, 8, 12]) {
            const [x, w, hh, top] = TOWERS[k];
            within(c, (p, m) => facade(p, m, { x, w, base: 198, top: 198 - round(hh * (top === 'step' ? 0.68 : 1)), cols: showLights(pal)[k % 3], seed: k }));
        }
    const panes = [...lit, ...Array.from({ length: 110 }, (_, k) => {
            const [x, w, hh] = TOWERS[k % TOWERS.length];
            return [x + 1 + floor(speck(k, 1, 513) * (w - 2)), 194 - floor(speck(k, 2, 513) * (hh - 8))];
        })];
    within(c, (p, m) => {
        if (!dark)
            return glints(p, m, c, panes, 0.9, h.sun);
        rippleOut(p, m, lit, 230, 186, [GOLD, [255, 240, 206], [150, 214, 255], vivid(pal.accent, 0.66)]);
        for (const [x, lean, len] of ROADS)
            for (let k = 0; k < 7; k++) {
                const u = mod((k % 2 ? 1 : -1) * m.clock * 0.09 + k / 7, 1);
                p.set(x + u * len * lean + (k % 2) * 2, 170 + u * len, k % 2 ? [255, 90, 70] : [255, 255, 230]);
            }
    });
    distance(c, 0.06);
    // --- the Han, and the bridge that's a fountain ---
    const RIVER = 198;
    const shore = (x) => 226 - max(0, x - 170) * 0.36;
    const wet = (x, y) => y >= RIVER && y < shore(x) && x < 246;
    const water = dark ? mix(hex('#1c2c50'), hz, 0.25) : mix(hex('#5c8298'), hz, 0.3);
    sea(bg, c, { y0: RIVER, y1: 228, far: mix(water, hz, 0.4), near: water, at: wet });
    // (Its near bank: a park all along it.)
    for (let x = L; x < R; x++)
        for (let y = RIVER; y < 236; y++)
            if (!wet(x, y))
                bg.set(x, y, tone(trees, 0.44 + (rough(x / 7, y / 4, 529) - 0.5) * 1.1, x, y));
    const deck = (x) => 200 - (x + 40) * 0.012;
    const conc = at(tones('#54585e', '#7c8086', '#a8acb0', '#d0d2d2'), 0.06);
    for (let x = L; x < 236; x++) {
        for (let j = 0; j < 5; j++)
            bg.set(x, deck(x) + j, conc[j === 0 ? 3 : j < 3 ? 2 : 0]);
        if (mod(x, 26) < 4)
            for (let y = round(deck(x)) + 5; y < min(222, shore(x)); y++)
                bg.set(x, y, conc[mod(x, 26) < 1 ? 0 : mod(x, 26) > 2 ? 3 : 1]);
    }
    const playing = c.is('fountain', dark);
    c.touch.push({ id: 'fountain', kind: 'flip', x: -100, y: 192, w: 320, h: 34, far: true });
    within(c, (p, m) => {
        ripples(p, L, 246 - L, RIVER + 6, 226, m, mix(hz, [255, 255, 255], 0.3), glint(c, h.sun), wet);
        glitter(p, m, c, { y0: RIVER + 7, y1: 226, x1: 246, n: 110, col: dark ? [255, 226, 170] : [255, 255, 255], seed: 528, a: dark ? 0.5 : 0.9, at: wet });
        for (let x = Math.ceil(max(L, c.from) / 13) * 13; x < min(234, c.to); x += 13) {
            const y = deck(x) - 6;
            p.line(x, y, x, y + 6, conc[1]);
            if (!dark)
                continue;
            p.rect(x - 1, y - 1, 3, 1, [255, 255, 240]);
            glowAt(p, x, y, 5, 5, [255, 250, 224], 0.7);
            for (let j = 0; j < 9; j++)
                p.rect(x - 1 + sin(m.clock * 2 + j + x) * 1.4, 211 + j * 1.6, 2, 1, [255, 250, 224], 0.3 * (1 - j / 9));
        }
        if (!playing)
            return;
        // Jets all the way along, out and down to the water, a colour for each stretch, moving on with the beat.
        for (let x = max(-140, floor(c.from / 2) * 2); x < min(222, c.to); x += 2) {
            const k = (x + 140) / 362;
            const v = m.on ? 0.3 + 0.7 * bar(m, floor(k * 14), 14) : 0.45 + 0.12 * sin(m.clock * 1.4 + x * 0.05);
            const col = mix(RAINBOW[mod(floor(x / 24 - (m.on ? m.near : m.clock * 0.6)), 6)], [255, 255, 255], dark ? 0.12 : 0.6);
            for (let j = 0; j < 20; j++) {
                const u = j / 20;
                const y = deck(x) + 2 - 7 * v * sin(min(1, u * 2.2) * PI * 0.5) + u * u * 21;
                if (y < shore(x))
                    p.set(x - 9 * u * v, y, col, (0.75 - 0.5 * u) * (0.35 + 0.65 * v));
            }
            if (dark && x % 12 === 0)
                glowAt(p, x - 4, deck(x) + 10, 11, 10, col, 0.3 + 0.4 * v);
        }
    });
    distance(c, 0.08);
    // --- Namsan's own shoulder, and the tower on it ---
    const X = 392;
    const hill = (x) => 206 - 34 * Math.exp(-(((x - X) / 66) ** 2)) + 6 * noise(x / 16, 1, 530);
    const wood = [at(tones('#10261a', '#1e3e24', '#335c30', '#54803e', '#86a850'), 0.05), at(tones('#1c2e18', '#32481f', '#506a2c', '#7e9440', '#b0b85c'), 0.05)];
    for (let r = 0; r < 3; r++)
        for (let x = 262 + r * 4, k = 0; x < min(R + 10, 560); x += 9, k++)
            leafy(bg, x, hill(x) + 10 + r * 11, 15 + r * 5, wood[(k + r) % 2], h.side, 530 + r * 50 + k, { full: 0.8 });
    const steel = at(tones('#8a8e96', '#b4b8be', '#dcdee0', '#fafafa'), 0.04);
    const red = at(tones('#8a2620', '#c83c30', '#ee6a54'), 0.04);
    for (let y = 24; y < 178; y++) {
        const w = y < 44 ? 0.5 : y < 86 ? 1.5 + (y - 44) * 0.03 : y > 104 ? 3.4 + max(0, y - 160) * 0.1 : 3;
        const mast = y < 86;
        for (let i = -round(w); i <= w; i++)
            bg.set(X + i, y, mast ? (floor((y - 24) / 9) % 2 ? red[i > 0 ? 2 : 1] : steel[i > 0 ? 3 : 2]) : steel[max(0, min(3, round(1.4 + (i / w) * h.side * 1.4)))]);
    }
    for (const [y, w] of [[86, 8], [87, 10], [88, 10], [89, 11], [90, 11], [91, 9], [92, 12], [93, 13], [94, 13], [95, 12], [96, 10], [97, 12], [98, 12], [99, 11], [100, 9], [101, 7], [102, 5]])
        for (let i = -w; i <= w; i++)
            bg.set(X + i, y, [89, 90, 94, 95, 98].includes(y) ? (dark && i % 2 ? GOLD : at([hex('#3a4a5c')], 0.04)[0]) : steel[max(0, min(3, round(1.6 + (i / w) * h.side * 1.6)))]);
    const tower = c.is('tower', dark);
    c.touch.push({ id: 'tower', kind: 'flip', x: X - 16, y: 24, w: 32, h: 140, far: true });
    within(c, (p, m) => {
        if (!tower)
            return;
        // Its shaft's a meter; the pod turns blue on a clear night, or whatever the song makes it.
        const col = vivid([hex('#3a8cff'), pal.accent, pal.primary][mod(floor(m.t / 8), 3)], 0.62);
        const v = m.on ? 0.15 + 0.85 * m.bass : 0.4;
        for (let y = 104; y < 170; y += 2) {
            const on = max(0, min(1, v * 33 - (170 - y) / 2 + 1));
            p.rect(X - 3, y, 7, 1, mix(col, [255, 255, 255], (170 - y) / 200), 0.25 + 0.7 * on);
        }
        for (const y of [87, 92, 97, 100])
            p.rect(X - 10, y, 21, 1, col, 0.55 + 0.45 * m.pulse);
        glowAt(p, X, 95, 26, 20, col, 0.45 + 0.35 * m.pulse);
        glowAt(p, X, 138, 14, 40, col, 0.25 + 0.3 * v);
        for (let y = 26; y < 86; y += 10)
            p.rect(X - 1, y, 3, 2, [255, 70, 60], 0.5 + 0.5 * m.pulse);
        // Beams from its foot, crossing over the town.
        if (dark && m.on)
            for (let q = 0; q < 6; q++)
                laser(p, X, 100, way(m, (q - 2.5) / 2.5) * 1.25, 170, col, (0.1 + 0.42 * m.energy) * (q < 2 + 5 * m.energy ? 1 : 0));
    });
    distance(c, 0.15);
    // --- woods below the terrace, dipping to show it all ---
    const brow = (x) => 231 - 26 * (1 - Math.exp(-(((x - 210) / 190) ** 2))) + 5 * noise(x / 18, 2, 540);
    for (let r = 0; r < 3; r++)
        for (let x = L - 10 + r * 6, k = 0; x < R + 10; x += 14, k++)
            leafy(bg, x, brow(x) + 12 + r * 10, 19 + r * 6 + speck(k, r, 541) * 8, wood[(k * 3 + r) % 5 ? 0 : 1], h.side, 560 + r * 90 + k, { full: 0.8 });
    c.rate = 0.4;
    // --- the terrace: granite, and a fence that's all padlocks ---
    const slab = tones('#6c6866', '#8a8682', '#a8a49e', '#c4c0b8', '#dcd8d0');
    soil(fg, c, { y0: () => 236, cols: slab, horizon: 180, seed: 571, grit: 0.002 });
    for (let y = 236; y < B; y++) {
        const z = (y - 180) / 70;
        const row = floor(46 / z);
        for (let x = L; x < R; x++) {
            const u = (x - 240) / z / 34 + (row % 2) * 0.5;
            const joint = 46 / z - row < 0.08 || u - floor(u) < 0.03;
            fg.set(x, y, tone(slab, 0.52 + (speck(floor(u) + 90, row, 572) - 0.5) * 0.24 + (rough(x / 30, y / 9, 573, 2) - 0.5) * 0.24 - (joint ? 0.26 : 0), x, y));
        }
    }
    const LOCKS = ['#e2574c', '#f0b43c', '#4fa3c7', '#e889b0', '#7ac07a', '#c8b060', '#a98ae0', '#e8e4dc', '#d87a3a'].map(hex);
    for (let x = L; x < R; x++)
        for (let y = 222; y < 246; y++)
            if (mod(x + y, 6) === 0 || mod(x - y, 6) === 0)
                fg.set(x, y, hex(mod(x + y, 12) ? '#8a9096' : '#b8bcc0'));
    for (let x = L; x < R; x++)
        for (const y of [221, 222, 246])
            fg.set(x, y, hex(y === 221 ? '#d8dce0' : '#8a9096'));
    for (let x = floor(L / 48) * 48; x < R; x += 48)
        paint(fg, box(x, 218, 4, 31), ramp('#7c848c'), { sh: 1, hi: 1 });
    const q = rng(c.seed + 57);
    const shiny = [];
    for (let k = 0; k < (R - L) * 0.62; k++) {
        const [x, y] = [round(L + q() * (R - L)), round(225 + q() ** 0.8 * 17)];
        const col = LOCKS[floor(q() * LOCKS.length)];
        fg.rect(x + 1, y - 2, 2, 1, hex('#c8ccd0'));
        fg.rect(x, y - 1, 1, 1, hex('#a0a4a8'));
        fg.rect(x + 3, y - 1, 1, 1, hex('#a0a4a8'));
        fg.rect(x, y, 4, 4, col);
        fg.rect(x, y + 3, 4, 1, mix(col, INK, 0.3));
        fg.set(x + 1, y + 1, mix(col, [255, 255, 255], 0.6));
        if (k % 5 === 0)
            shiny.push([x, y, k]);
    }
    // Paper lanterns over the terrace, and lotuses from the festival along it.
    const lamps = c.is('lanterns', dark);
    c.touch.push({ id: 'lanterns', kind: 'flip', x: -110, y: 92, w: 250, h: 46 }, { id: 'lanterns', kind: 'flip', x: 470, y: 92, w: 120, h: 46 });
    const SPANS = [[-124, 6], [6, 136], [470, 600]];
    for (const x of [-124, 6, 136, 470, 600])
        if (x > L && x < R)
            paint(fg, box(x - 1, 96, 3, 148), ramp('#6a3c34'), { sh: 1, hi: 1 });
    const HUES = [[255, 150, 50], [255, 110, 150], [120, 220, 100], [255, 220, 90], [255, 90, 60]];
    if (lamps)
        for (const [x, k] of [[-58, 0], [70, 1], [536, 3]])
            c.lights.push({ x, y: 262, rx: 90, ry: 44, col: HUES[k], a: 0.7 });
    c.live.push((p, m) => {
        for (const [n, [x0, x1]] of SPANS.entries()) {
            const hang = (x) => 98 + 20 * sin(((x - x0) / (x1 - x0)) * PI);
            for (let x = x0 + 2; x < x1; x++)
                p.set(x, hang(x), t(INK), 0.8);
            for (let k = 0; k < 6; k++) {
                const x = x0 + ((k + 0.5) / 6) * (x1 - x0);
                const v = m.on ? bar(m, (n * 6 + k) % 12, 12) : 0.35;
                // (They swing with the bass, and their tassels shiver with the highs.)
                const cx = round(x + (m.on ? sin(((m.t + k + 1) * PI) / 2 + PI / 2) * (0.4 + 3.2 * m.bass) : sin(m.clock + k)));
                const shiver = 2.4 * hears(m, 'highs', 0.1);
                const cy = round(hang(x) + 9);
                const col = HUES[(n * 2 + k) % 5];
                paint(p, ell(cx, cy, 6, 6), ramp(lamps ? mix(col, [255, 250, 220], 0.15 + 0.45 * v) : t(col)), { sh: 2, hi: 2 });
                p.rect(cx - 2, cy - 6, 5, 1, t(hex('#6a3c34')));
                for (let j = 0; j < 7; j++)
                    p.set(cx + (j % 2) + (j / 6) * shiver * sin(m.clock * 6 + k * 2 - j * 0.5), cy + 7 + j, t(mix(col, INK, 0.2)));
                if (lamps)
                    glowAt(p, cx, cy, 17, 16, col, 0.3 + 0.6 * v);
            }
        }
        // The padlocks catch the light in turn.
        const h1 = hears(m, 'highs', 0);
        if (h1 > 0.05)
            for (const [x, y, k] of shiny) {
                if (x < c.from || x > c.to)
                    continue;
                const v = h1 * max(0, sin(m.clock * 1.5 + k * 1.1)) ** 3;
                if (v < 0.1)
                    continue;
                p.rect(x + 1, y, 2, 2, [255, 255, 255], v);
                p.set(x, y + 1, [255, 255, 255], v * 0.6);
                p.set(x + 3, y, [255, 255, 255], v * 0.6);
            }
    });
    // Ribbons with wishes on them, tied along the rail: the middle of the song goes through them.
    const wishes = Array.from({ length: 34 }, (_, k) => [L + 6 + ((k + speck(k, 1, 574) * 0.7) / 34) * (R - L), [hex('#e2574c'), hex('#f0c24c'), hex('#5a9ad8'), hex('#f4f0ea'), hex('#6ab87a')][k % 5]]);
    c.live.push((p, m) => {
        const v = hears(m, 'mids', 0.15);
        for (const [k, [x, col]] of wishes.entries()) {
            if (x < c.from - 12 || x > c.to)
                continue;
            for (let i = 0; i < 15; i++) {
                const u = i / 15;
                const turn = u * 4 - m.clock * 3 + k * 0.9;
                p.rect(x + i * (0.18 + 0.72 * v), 223 + i * (1 - 0.8 * v) + sin(turn) * u * (0.6 + 3.4 * v), 1, 2, t(Math.cos(turn) > 0.2 ? mix(col, [255, 255, 255], 0.16) : col));
            }
        }
    });
    c.live.push((p, m) => {
        for (const [k, [x, y, s, col]] of [[74, 266, 1, [255, 120, 110]], [-70, 268, 1.15, [255, 190, 80]], [436, 264, 1, [255, 140, 170]], [556, 270, 1.15, [255, 220, 110]]].entries()) {
            shadow(p, x, y + 1, round(14 * s), 0.3);
            lotus(p, x, y, s, col, lamps, m.on ? bar(m, k * 2, 8) : 0.4, t);
        }
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, 382, 258, { top: '#e8a0b8', bottom: '#f4f0ea', skin: '#eec1a0', hair: '#2b2333', hairStyle: 'long', arms: m.energy > 0.55 ? 'up' : 'one', shade }, m.t, 0.45 * m.energy, m.pace);
        extra(p, 404, 259, { top: '#4a5a8a', bottom: '#3a3a4a', skin: '#e0b088', hair: '#2b2333', arms: 'glass', shade }, m.t + 1, 0.45 * m.energy, m.pace);
    });
    for (const e of [-1, 1])
        for (let k = 0; k < 9; k++) {
            const x = (e < 0 ? c.edge.l : c.edge.r) - e * (k * 9 - 4);
            leafy(c.close, x, T + 20 + ((k * 7) % 14), 30 - k * 1.5, tones('#1c3a20', '#2f5a2c', '#4c7c38', '#80a850'), h.side, 590 + k + e, { full: 0.8, tall: 0.4 });
        }
}
// --- Barcelona ----------------------------------------------------------------------------------------
/** Spires of the Sagrada Família: how far along from its middle, how tall and how wide each is. Furthest back first. */
const SPIRES = [[-9, 66, 4, 0], [10, 68, 4, 0], [0, 104, 7, 1], [-14, 78, 4.4, 0], [15, 80, 4.4, 0], [-20, 58, 3.8, 2], [-7, 72, 4, 2], [5, 73, 4, 2], [20, 60, 3.8, 2]];
export function barcelona(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'dusk' ? { sky: ['#4a5cb4', '#7c78c8', '#b890cc', '#e8a8c4', '#f8c4b8'], amb: [226, 188, 200] } : time === 'day' ? { sky: ['#3a84c8', '#68aadc', '#a4cee8', '#dcecf0'] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[146, 288], [340, 288], [16, 290], [506, 290]];
    c.wall = [];
    c.gear = [302, 285];
    const sun = time === 'day' ? [96, 34] : time === 'night' ? [104, 42] : [90, 116];
    sky(c, L, T, R - L, 156 - T, { sun, r: 12, hour: h, clouds: 0, arc: { x0: 20, x1: 300, hz: 146 } });
    clouds(c, { cols: time === 'dusk' ? ['#6a60b0', '#c088c4', '#ffc4cc'] : DECK[time], cover: time === 'night' ? 0.06 : 0.3, to: 130, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 } });
    const look = { ...CITY[time], on: dark ? GOLD : CITY[time].on, lit: { night: 0.42, dusk: 0.3, dawn: 0.08, day: 0.02 }[time], mist: 0.4 };
    const hz = mix(look.haze, hex(h.sky[h.sky.length - 1]), 0.4);
    const at = (v, far) => dye(v, h.amb, hz, far);
    // The sea, to the edge of the sky.
    sea(bg, c, { y0: 146, y1: 170, far: mix(dark ? hex('#2c3e70') : hex('#4a86a8'), hz, 0.35), near: dark ? hex('#1c2c58') : hex('#3a7698') });
    within(c, (p, m) => {
        glitter(p, m, c, { y0: 147, y1: 158, n: 150, col: dark ? [214, 220, 255] : [255, 255, 255], seed: 602, a: dark ? 0.5 : 0.9 });
        ripples(p, L, R - L, 148, 160, m, mix(hz, [255, 255, 255], 0.35), glint(c, h.sun), (_x, y) => y < 160);
        for (const [k, y] of [[0, 150], [1, 154]]) {
            const x = L + mod(m.clock * (1.4 + k) + k * 190, R - L);
            p.rect(x, y, 5, 1, t(hex('#f4f0ea')));
            for (let j = 0; j < 5; j++)
                p.rect(x + 2, y - 5 + j, 1 + j * 0.5, 1, t(hex('#ffffff')));
        }
    });
    distance(c, 0.03);
    // --- the Eixample, block after block ---
    const walls = [tones('#8a6446', '#b88a62', '#dcb488', '#f6dcb4'), tones('#907060', '#b89480', '#dcbca4', '#f4e0cc'), tones('#8c8070', '#b4a894', '#d8ceba', '#f4eedc')].map((v) => at(v, 0.08));
    const trees = at(tones('#24381e', '#3a5428', '#587438', '#88984e'), 0.06);
    const roofs = at([hex('#b86244'), hex('#cc7e58'), hex('#a85238'), hex('#d8b894'), hex('#c49a78')], 0.06);
    // (Down to the streets at either end.)
    const mont = (x) => 178 - 30 * Math.exp(-(((x - 462) / 58) ** 2)) + 34 * min(1, max(0, 418 - x, x - 518) / 34) ** 2;
    const lit = sprawl(bg, { y0: 158, y1: 212, x0: L, x1: R, walls, roofs, trees, green: (x, y) => 0.05 + 0.22 * max(0, noise(x / 30, y / 9, 601) - 0.4), high: () => 1.35, look, side: h.side, seed: 600 });
    // Along the beach: the two tall ones; a chimney or three.
    for (const [k, [x, w, hh]] of [[74, 9, 38], [90, 10, 40], [-40, 8, 24]].entries())
        block(bg, 170, x, w, hh, 'flat', { ...look, wall: walls[2], mist: 0.35 }, h.side, 610 + k);
    if (dark)
        within(c, (p, m) => rippleOut(p, m, lit, 300, 196, [GOLD, [255, 232, 180], [255, 160, 90]]));
    distance(c, 0.05);
    // Torre Glòries: a great bullet, its skin all little lamps.
    const [GX, GY] = [168, 196];
    const half = (j) => 8.5 * Math.sqrt(max(0, 1 - max(0, (j - 26) / 40) ** 2.2));
    for (let j = 0; j < 66; j++)
        for (let i = -round(half(j)); i <= half(j); i++) {
            const e = i / 8.5;
            const tile = speck(i + 20, floor(j / 2), 620);
            bg.set(GX + i, GY - j, mix(at([[hex('#a83a4a'), hex('#4a6ab0'), hex('#c86a5a'), hex('#6a8ac8')][floor(tile * 4)]], 0.08)[0], [255, 255, 255], 0.1 + 0.16 * e * h.side));
        }
    const show = c.is('glories', dark);
    c.touch.push({ id: 'glories', kind: 'flip', x: GX - 12, y: GY - 68, w: 24, h: 60, far: true });
    if (show)
        within(c, (p, m) => {
            for (let j = 0; j < 66; j += 2)
                for (let i = -round(half(j)); i <= half(j); i += 2) {
                    const v = m.on ? bar(m, (i + 9) / 2, 9) : 0.4 + 0.1 * sin(m.clock + i);
                    const on = max(0, min(1, (v * 66 - j) / 5 + 0.5));
                    p.rect(GX + i, GY - j, 1, 1, mix(vivid(pal.primary, 0.55), j > 44 ? [255, 90, 110] : [90, 150, 255], 0.3 + 0.6 * (j / 66)), 0.25 + 0.75 * on);
                }
            glowAt(p, GX, GY - 32, 24, 42, [110, 120, 255], 0.25 + 0.3 * (m.on ? m.energy : 0.3));
        });
    // Montjuïc, its palace, and the searchlights behind it.
    range(bg, c, { top: mont, to: 210, from: 384, till: min(R, 560), cols: at(tones('#1e341c', '#345028', '#527038', '#84944e'), 0.12), side: h.side, seed: 625, relief: 1.6 });
    const stone = at(tones('#8a6c4c', '#b89468', '#dcbc8c', '#f6e2b8'), 0.06);
    const [PX, PY] = [462, 154];
    within(c, (p, m) => {
        if (!dark)
            return;
        const n = 9;
        for (let q = 0; q < n; q++) {
            const u = (q - 4) / 4;
            const on = m.on ? min(1, max(0, 3 + 8 * m.energy - abs(q - 4) * 1.6)) * (0.25 + 0.5 * m.energy) : 0.22;
            const a = u * (1.05 + 0.18 * (m.on ? sin((m.t * PI) / 4) : 0));
            for (const o of [-1, 0, 1])
                laser(p, PX + o, PY - 10, a + o * 0.012, 170, [150, 190, 255], on * (o ? 0.45 : 0.8));
        }
    });
    bg.rect(PX - 32, PY - 9, 65, 11, stone[2]);
    for (let x = PX - 30; x < PX + 32; x += 4)
        bg.rect(x, PY - 6, 2, 6, dark ? GOLD : stone[0]);
    for (const [x, w, hh] of [[0, 9, 20], [-27, 4, 16], [27, 4, 16], [-14, 3, 14], [14, 3, 14]]) {
        bg.rect(PX + x - w, PY - hh, w * 2 + 1, hh, stone[2]);
        for (let j = 0; j < w * 1.1; j++)
            for (let i = -round(Math.sqrt(max(0, 1 - (j / (w * 1.1)) ** 2)) * w); i <= Math.sqrt(max(0, 1 - (j / (w * 1.1)) ** 2)) * w; i++)
                bg.set(PX + x + i, PY - hh - j, stone[i * h.side > 0 ? 3 : 1]);
    }
    // The four bars over the palace: the bass flies them.
    bg.rect(PX, PY - 46, 1, 17, stone[1]);
    within(c, (p, m) => cloth(p, m, { x: PX + 1, y: PY - 46, len: 17, hh: 9, v: hears(m, 'bass', 0.3), light: t, col: (_u, v) => (mod(floor(v * 9), 2) ? hex('#d8382c') : hex('#f4c83c')) }));
    for (let k = 0; k < 14; k++)
        leafy(bg, PX - 52 + k * 8, PY + 14 + (k % 3) * 5, 12, trees, h.side, 630 + k, { full: 0.8 });
    // The Sagrada Família, still going up, with its crane.
    const [SX, SY] = [348, 206];
    const sand = at(tones('#6c4c38', '#94704e', '#bc9468', '#dcbc8c', '#f4dcb0'), 0.05);
    for (const [n, [dx, tall, w, row]] of SPIRES.entries())
        for (let j = 0; j < tall; j++) {
            const u = j / tall;
            const hw = w * (1 - u ** 2.2) ** 0.8;
            for (let i = -round(hw); i <= hw; i++) {
                const e = hw > 0.6 ? i / hw : 0;
                // Slots for the bells, in spirals up it.
                const slot = u > 0.22 && u < 0.86 && mod(j + i * 0.8, 4) < 1.6 && abs(i) < hw - 0.6 && mod(i + 20, 2) === 0;
                let col = tone(sand, 0.5 + e * h.side * 0.36 - (row === 0 ? 0.2 : 0) + (u > 0.9 ? 0.2 : 0) + (speck(SX + dx + i, j, 640 + n) - 0.5) * 0.24, SX + dx + i, SY - j);
                if (slot)
                    col = dark ? mix(GOLD, sand[1], 0.25) : mix(sand[0], INK, 0.35);
                if (row === 2 && u > 0.93)
                    col = at([hex(['#e8c23c', '#d84a3a', '#e8c23c', '#5a9a5a'][n % 4])], 0.03)[0];
                bg.set(SX + dx + i, SY - j, col);
            }
        }
    for (let y = SY - 24; y < SY + 2; y++)
        for (let i = -26; i <= 26; i++)
            if (y > SY - 24 + abs(i) * 0.5)
                bg.set(SX + i, y, mod(i + 40, 8) < 4 && y > SY - 13 ? (dark ? mix(GOLD, sand[1], 0.4) : sand[0]) : tone(sand, 0.52 + (i / 26) * h.side * 0.24 + (speck(i + 30, y, 650) - 0.5) * 0.3, SX + i, y));
    const crane = at([hex('#d87a4a')], 0.08)[0];
    for (let y = SY - 118; y < SY - 60; y++)
        if (y % 2)
            bg.rect(SX + 11, y, 2, 1, crane);
    for (let x = -10; x < 34; x++)
        bg.set(SX + 11 + x, SY - 114 - x * 0.35, crane);
    c.touch.push({ id: 'sagrada', kind: 'poke', x: SX - 26, y: SY - 104, w: 52, h: 90, far: true });
    within(c, (p, m) => {
        const s = m.since('sagrada');
        if (!dark && s > 3)
            return;
        for (const [n, [dx, tall]] of SPIRES.entries()) {
            const v = s < 3 ? max(0, 1 - abs(s - n * 0.2) / 0.8) : m.on ? bar(m, n, 9) : 0.35;
            const col = [[255, 190, 90], [120, 210, 255], [255, 120, 90], [140, 255, 150]][n % 4];
            glowAt(p, SX + dx, SY - tall * (0.3 + 0.5 * v), 6, tall * 0.34, [255, 196, 110], 0.18 + 0.4 * v);
            glowAt(p, SX + dx, SY - tall + 1, 7, 7, col, 0.3 + 0.7 * v);
            p.set(SX + dx, SY - tall, mix(col, [255, 255, 255], 0.6));
        }
        if (dark) {
            // The star on the tallest.
            for (const [i, j] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, 2], [-2, 2], [2, -2]])
                p.line(SX, SY - 105, SX + i, SY - 105 + j, [255, 250, 220], 0.7 + 0.3 * m.pulse);
            glowAt(p, SX, SY - 105, 18, 18, [255, 240, 190], 0.4 + 0.4 * m.pulse);
            p.rect(SX + 11, SY - 119, 2, 2, [255, 70, 60], 0.4 + 0.6 * m.pulse);
        }
    });
    distance(c, 0.08);
    // Nearer roofs.
    sprawl(bg, { y0: 204, y1: 234, x0: L, x1: R, walls, roofs, trees, green: (x) => 0.2 + 0.4 * noise(x / 24, 1, 661), high: () => 1.5, look: { ...look, mist: 0.08 }, side: h.side, seed: 660 });
    c.rate = 0.2;
    birds(c, 70, 5);
    // --- the terrace in the park: a bench of broken tiles, winding the whole way along ---
    const earth = tones('#a07850', '#c09a6c', '#d8b688', '#ead0a4', '#f6e4c0');
    soil(fg, c, { y0: () => 240, cols: earth, horizon: 180, seed: 671, grit: 0.006 });
    const wave = (x) => 229 + 5 * sin(x * 0.036);
    const TILES = ['#2f6fc0', '#f4f0ea', '#f0b43c', '#3fa07a', '#d84a3a', '#7ac4e0', '#f4f0ea', '#e88a3a', '#5a4aa0', '#f4e6b0'].map(hex);
    const cell = (x, y) => {
        // The nearest of a scatter of points: a shard for each.
        let [best, id] = [1e9, 0];
        const [gx, gy] = [floor(x / 5), floor(y / 5)];
        for (let a = -1; a <= 1; a++)
            for (let b = -1; b <= 1; b++) {
                const n = speck(gx + a, gy + b, 672);
                const d = hypot((gx + a + n) * 5 - x, (gy + b + speck(gx + a, gy + b, 673)) * 5 - y);
                if (d < best)
                    [best, id] = [d, floor(speck(gx + a, gy + b, 674) * 1000)];
            }
        return id;
    };
    const shards = [];
    for (let x = L; x < R; x++) {
        const y0 = round(wave(x));
        for (let y = y0 - 19; y < y0 + 17; y++) {
            const back = y < y0;
            const j = back ? y - y0 + 19 : y - y0;
            const id = cell(x, y);
            const patchy = floor(x / 34 + noise(x / 20, 1, 675) * 1.4);
            let col = TILES[mod(id % 3 === 0 ? id : patchy * 3 + (id % 2), TILES.length)];
            const grout = cell(x + 1, y) !== id || cell(x, y + 1) !== id;
            if (grout)
                col = mix(col, hex('#8a7a68'), 0.55);
            const curve = back ? (j < 3 ? 0.3 : 0.06) : j < 4 ? 0.24 : -0.16 - j * 0.012;
            col = curve > 0 ? mix(col, [255, 255, 255], curve) : mix(col, INK, -curve);
            col = mix(col, INK, max(0, -Math.cos(x * 0.036) * h.side * 0.16));
            fg.set(x, y, col);
            if (!grout && id % 47 === 0 && back)
                shards.push([x, y]);
        }
        fg.set(x, y0 - 20, mix(hex('#f4ead0'), INK, 0.12));
        for (let y = y0 + 17; y < y0 + 20; y++)
            fg.set(x, y, mix(earth[0], INK, 0.35));
    }
    // Two little belltowers off a roof below, yellow, tiled hats on.
    for (const x of [-84, 548]) {
        const y = 236;
        paint(fg, box(x - 12, y - 46, 25, 34), ramp('#e0ac58'), { sh: 3, hi: 1 });
        paint(fg, blob([[x - 5, y - 16], [x - 5, y - 30], [x, y - 36], [x + 5, y - 30], [x + 5, y - 16]]), ramp('#6a4a34'), { sh: 1, hi: 0 });
        paint(fg, box(x - 14, y - 50, 29, 5), ramp('#f4dca4'), { sh: 1, hi: 1 });
        for (const e of [-9, 0, 8])
            paint(fg, box(x + e - 1, y - 72, 3, 22), ramp('#f4e8cc'), { sh: 1, hi: 0 });
        paint(fg, box(x - 13, y - 75, 27, 4), ramp('#e8bc68'), { sh: 1, hi: 1 });
        paint(fg, poly([[x - 17, y - 75], [x - 8, y - 86], [x + 8, y - 86], [x + 17, y - 75]]), ramp('#a85a3c'), { sh: 2, hi: 1 });
        paint(fg, poly([[x - 7, y - 86], [x, y - 95], [x + 7, y - 86]]), ramp('#8a4630'), { sh: 1, hi: 1 });
        fg.rect(x, y - 108, 1, 14, hex('#2c3a34'));
        fg.rect(x - 2, y - 104, 5, 1, hex('#2c3a34'));
        paint(fg, ell(x, y - 98, 2, 2), ramp('#3a5a48'), { sh: 0, hi: 1 });
        c.live.push((p, m) => {
            // A bell in each: they swing in turn.
            // (The one on the left's a deep one; its sister answers the middle of the song.)
            const v = x > 0 ? m.mids : m.bass;
            const a = (m.on ? sin(((m.t + (x > 0 ? 1 : 0)) * PI) / 2 + PI / 2) * (0.15 + 1.5 * v) : 0.2 * sin(m.clock)) * 3;
            paint(p, blob([[x - 3 + a, y - 60], [x - 2 + a * 0.5, y - 67], [x + 2 + a * 0.5, y - 67], [x + 3 + a, y - 60]]), ramp(t(hex('#b8862a'))), { sh: 1, hi: 1 });
            if (dark)
                glowAt(p, x, y - 62, 18, 16, GOLD, 0.3 + 0.5 * (m.on ? v : 0.3));
        });
    }
    // The dragon, come up from the steps to sun himself.
    c.touch.push({ id: 'drac', kind: 'poke', x: 396, y: 236, w: 78, h: 34 });
    c.live.push((p, m) => {
        const s = m.since('drac');
        const x = 432;
        const y = 266;
        shadow(p, x, y + 1, 34, 0.3);
        const tail = m.on ? sin((m.t * PI) / 2 + PI / 2) * (1 + 5 * m.mids) : sin(m.clock) * 1.5;
        const skin = ramp(t(hex('#3a8ac0')));
        paint(p, limb([[x + 14, y - 6], [x + 28, y - 5], [x + 38, y - 10 + tail], [x + 42, y - 18 + tail]], [5, 3.6, 2.2, 1]), ramp(t(hex('#4aa884'))), { sh: 2, hi: 1 });
        for (const [a, b] of [[-14, -20], [10, 14]])
            for (const e of [a, b])
                paint(p, limb([[x + (a + b) / 2, y - 6], [x + e, y - 1]], [3, 2.4]), ramp(t(hex('#e8a83c'))), { sh: 1, hi: 1 });
        paint(p, blob([[x - 20, y - 5], [x - 14, y - 14], [x + 2, y - 16], [x + 16, y - 11], [x + 18, y - 4], [x, y - 2]]), skin, { sh: 3, hi: 2 });
        for (let k = 0; k < 24; k++)
            p.rect(x - 14 + ((k * 11) % 29), y - 13 + ((k * 7) % 9), 2, 2, t(TILES[k % 10]), 0.9);
        const up = s < 3 ? 5 * sin((s / 3) * PI) : m.on ? 2 * m.dip : 0;
        paint(p, blob([[x - 34, y - 9 - up], [x - 28, y - 16 - up], [x - 17, y - 15 - up * 0.5], [x - 15, y - 6], [x - 26, y - 5 - up]]), ramp(t(hex('#58b0d8'))), { sh: 2, hi: 1 });
        for (let k = 0; k < 6; k++)
            p.rect(x - 30 + k * 2.4, y - 14 - up + (k % 3), 1, 2, t(hex('#f4c43c')));
        p.rect(x - 28, y - 12 - up, 2, 2, INK);
        // Touched, he spouts, as he does.
        if (s < 3)
            for (let k = 0; k < 20; k++) {
                const u = mod(k / 20 + m.clock * 1.6, 1);
                p.set(x - 35 - u * 18, y - 8 - up + u * u * 16 - 5 * sin(u * PI), [190, 230, 255], 0.9 * (1 - u * 0.6));
            }
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, 58, 256, { top: '#d84a3a', bottom: '#f4e8d0', skin: '#d9a07a', hair: '#3a2630', hairStyle: 'long', arms: m.energy > 0.5 ? 'up' : 'glass', shade }, m.t, 0.5 * m.energy, m.pace);
        extra(p, 82, 258, { top: '#f0f0e4', bottom: '#5a6a8a', skin: '#8d5636', hair: '#2b2333', arms: 'one', shade }, m.t + 1, 0.5 * m.energy, m.pace);
        // Tiles gleam as the light catches them, with the highs.
        const gleam = hears(m, 'highs', 0.1);
        for (const [k, [a, b]] of shards.entries())
            if (a > c.from && a < c.to) {
                const v = gleam * max(0, sin(m.clock * 1.4 + k * 2.1)) ** 3 + (m.on && mod(k + m.near, 4) === 0 ? 0.5 * m.highs * m.pulse : 0);
                if (v < 0.1)
                    continue;
                p.rect(a, b, 2, 2, [255, 255, 255], min(1, v * 1.2));
                if (k % 3 === 0)
                    glowAt(p, a, b, 5, 5, TILES[k % 10], 0.7 * v);
            }
    });
    // Parakeets, loud and green.
    c.liveBg.push((p, m) => {
        if (time === 'night')
            return;
        const s = passing(m, 'drac', 31, 9, 12);
        if (s >= 9)
            return;
        for (let k = 0; k < 5; k++) {
            const x = R + 20 - (s / 9) * (R - L + 80) + k * 11;
            const y = 120 + (k % 3) * 7 + 5 * sin(s * 2 + k);
            p.rect(x, y, 5, 2, t(hex('#6ac83c')));
            p.rect(x + 5, y, 4, 1, t(hex('#3a9a5a')));
            const f = mod(floor(m.clock * 12) + k, 2);
            p.line(x + 2, y, x + 4, y + (f ? -4 : 3), t(hex('#4a9ad8')));
            p.set(x - 1, y, t(hex('#f0a040')));
        }
    });
    // Palm fronds hang in from both sides.
    for (const [x0, d] of [[c.edge.l, 1], [c.edge.r, -1]])
        for (let k = 0; k < 6; k++) {
            const g = ramp(['#3a6a34', '#4c7c3c', '#2c5a30'][k % 3]);
            const len = 62 + ((k * 13) % 26);
            const a = 0.2 + k * 0.26;
            let [px, py] = [x0 - d * 6, T + 6];
            for (let i = 0; i < len; i += 2) {
                const [nx, ny] = [px + d * 2 * Math.cos(a + i * 0.007), py + 2 * sin(a + i * 0.012) * 0.8];
                c.close.line(px, py, nx, ny, g[1]);
                for (const e of [-1, 1])
                    c.close.line(nx, ny, nx + d * 5, ny + e * (3 + 6 * sin((i / len) * PI)), g[e > 0 ? 2 : 3]);
                [px, py] = [nx, ny];
            }
        }
}
// --- San Francisco --------------------------------------------------------------------------------------
export function sanfrancisco(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'dusk' ? { sky: ['#4a6a9c', '#8a94b0', '#d8b498', '#ffc878', '#ffe09a'], amb: [238, 208, 176] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[146, 288], [340, 288], [16, 290], [506, 290]];
    c.wall = [];
    c.gear = [302, 285];
    const sun = time === 'day' ? [226, 34] : time === 'night' ? [230, 42] : [224, 122];
    sky(c, L, T, R - L, 170 - T, { sun, r: 13, hour: h, clouds: 0, arc: { x0: 120, x1: 420, hz: 160 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.05 : 0.22, to: 130, low: low(time), hole: { x: sun[0], y: sun[1], r: 18 } });
    const look = { ...CITY[time], on: dark ? GOLD : CITY[time].on, mist: 0.4, ...(time === 'day' ? { lit: 0.04 } : {}) };
    const hz = mix(look.haze, hex(h.sky[h.sky.length - 1]), 0.4);
    const at = (v, far) => dye(v, h.amb, hz, far);
    // The Headlands, and Tamalpais behind them.
    range(bg, c, { top: along([[-400, 150], [-120, 138], [-40, 128], [20, 134], [80, 144], [130, 150], [190, 157], [260, 160], [420, 158], [700, 152], [1000, 150]]), to: 172, cols: at(tones('#3a4638', '#58644a', '#7e8660', '#aeac80'), 0.5), side: h.side, seed: 701, relief: 1.6 });
    distance(c, 0.03);
    range(bg, c, { top: along([[-400, 138], [-90, 142], [-50, 148], [0, 158], [30, 168], [44, 176]]), to: 178, till: 46, cols: at(tones('#3e3a26', '#625a36', '#8a7e4c', '#b8a86c'), 0.24), side: h.side, seed: 702, relief: 2.2 });
    // The bay, and the Rock.
    const water = dark ? mix(hex('#1c3056'), hz, 0.2) : hex('#3f7a94');
    sea(bg, c, { y0: 168, y1: 204, far: mix(water, hz, 0.45), near: water });
    const rock = at(tones('#4a463c', '#6e6856', '#948c74', '#bcb498'), 0.16);
    for (let x = 206; x < 250; x++)
        for (let y = round(174 - 7 * Math.sqrt(max(0, 1 - ((x - 228) / 22) ** 2)) + noise(x / 4, 1, 703) * 2); y < 176; y++)
            bg.set(x, y, tone(rock, 0.5 + (rough(x / 3, y / 3, 704, 2) - 0.5), x, y));
    bg.rect(218, 163, 20, 5, rock[3]);
    bg.rect(212, 158, 2, 9, rock[3]);
    // --- the Golden Gate ---
    const orange = at(tones('#6a2018', '#a83a26', '#dc5a38', '#ff8a5c'), 0.08);
    const gate = { x0: max(L, -110), x1: 176, deck: (x) => 163 + abs(x - 50) * 0.018, towers: [{ x: -14, top: 92, foot: 178, w: 9 }, { x: 116, top: 92, foot: 180, w: 9 }], cols: orange, every: 4 };
    suspension(bg, gate);
    for (let x = 172; x < 206; x++)
        for (let y = 166; y < 178; y++)
            if (y > 166 + (x - 172) * 0.2)
                bg.set(x, y, tone(at(tones('#38442c', '#566236', '#7c8448'), 0.16), rough(x / 4, y / 3, 705), x, y));
    const lights = c.is('gate', dark);
    c.touch.push({ id: 'gate', kind: 'flip', x: -40, y: 90, w: 190, h: 80, far: true });
    within(c, (p, m) => {
        ripples(p, L, R - L, 170, 200, m, mix(hz, [255, 255, 255], 0.35), glint(c, h.sun), (x, y) => abs(x - 228) > 24 || y > 177);
        glitter(p, m, c, { y0: 171, y1: 202, n: 230, col: dark ? [255, 226, 170] : [255, 255, 255], seed: 706, a: dark ? 0.5 : 0.95, at: (x, y) => abs(x - 228) > 24 || y > 177 });
        const s = mod(m.clock * 2.2, R - L + 60);
        for (const [k, off] of [[0, 0], [1, 170]]) {
            const x = L - 20 + mod(s + off, R - L + 60);
            const y = 182 + k * 9;
            p.rect(x - 6, y, 13, 2, t(hex(k ? '#f4f0ea' : '#3a5a8a')));
            for (let j = 0; j < 12; j++)
                p.rect(x + 1, y - 12 + j, j * 0.5, 1, t([250, 250, 246]));
            for (let j = 0; j < 9; j++)
                p.rect(x - j * 0.4, y - 9 + j, j * 0.4, 1, t([226, 230, 236]));
        }
        if (lights)
            bridgeLights(p, m, gate, [[255, 150, 70], vivid(pal.accent, 0.64), [255, 220, 130], vivid(pal.primary, 0.62)]);
        if (dark && mod(m.clock, 5) < 1.4)
            glowAt(p, 213, 157, 12, 8, [255, 250, 220], 0.9 * sin((mod(m.clock, 5) / 1.4) * PI));
    });
    within(c, (p, m) => {
        // Karl: fog, in under the deck and over it, taking the towers up to their waists.
        const white = dark ? mix(hz, [190, 200, 230], 0.4) : mix(hz, [255, 255, 255], 0.72);
        const [x0, x1] = [max(c.from, L), min(c.to, 196)];
        if (x1 <= x0)
            return;
        // (It breathes: the bass brings it in.)
        const thick = 0.55 + 0.2 * hears(m, 'bass', 0.4);
        const bank = patch((x, y) => noise((x - m.clock * 4) / 30, y / 9, 710) * 0.62 + noise((x - m.clock * 7) / 11, y / 5, 711) * 0.38, x0, x1, 4, 2);
        for (let y = 134; y < 180; y++) {
            const row = bank(y);
            for (let x = x0; x < x1; x++) {
                const here = min(1, (196 - x) / 130) * (1 - abs(y - 162 - 5 * sin(x * 0.02)) / 24);
                const a = (row[x - x0] - 0.8 + here * thick) * 2.2;
                if (a > 0.05)
                    p.set(x, y, white, min(0.92, a));
            }
        }
    });
    distance(c, 0.05);
    // --- the city, up and down its hills ---
    const walls = [tones('#9a9890', '#c0beb6', '#e0ded6', '#faf8f2'), tones('#a08c78', '#c4b09a', '#e0d0ba', '#f6ecdc'), tones('#8494a0', '#a8b6c0', '#ccd6da', '#eef2f2')].map((v) => at(v, 0.08));
    const trees = at(tones('#1e3420', '#34502c', '#50703a', '#80964e'), 0.05);
    const roofs = at([hex('#a4a4a4'), hex('#c8c4bc'), hex('#8c8a8c'), hex('#b8785c'), hex('#dcd8d0')], 0.08);
    const up = (x) => 186 - 12 * Math.exp(-(((x - 286) / 26) ** 2)) - 10 * Math.exp(-(((x - 440) / 60) ** 2)) + max(0, 230 - x) * 0.2;
    const lit = sprawl(bg, { y0: 170, y1: 216, x0: L, x1: R, walls, roofs, trees, green: (x, y) => 0.12 + 0.2 * noise(x / 24, y / 8, 721), high: (x) => 1 + max(0, 1 - abs(x - 372) / 90) * 2, look, side: h.side, seed: 720, not: (x, y) => y < up(x) });
    const near = { ...look, mist: 0.2 };
    const DOWN = [[304, 13, 44, 'flat', 0], [330, 12, 66, 'flat', 2], [344, 17, 78, 'flat', 1], [362, 12, 58, 'step', 0], [392, 13, 62, 'flat', 2], [406, 12, 74, 'flat', 0], [420, 14, 50, 'slant', 2], [436, 11, 60, 'flat', 1], [450, 13, 40, 'flat', 0], [466, 11, 48, 'tank', 1]];
    for (const [k, [x, w, hh, top, wall]] of DOWN.entries())
        lit.push(...block(bg, 202, x, w, hh, top, { ...near, wall: k === 2 ? at(tones('#3a2a26', '#5a443c', '#7c6256', '#a48a7a'), 0.08) : walls[wall] }, h.side, 730 + k).slice(0, 4));
    if (dark)
        for (const k of [1, 5, 7]) {
            const [x, w, hh] = DOWN[k];
            within(c, (p, m) => facade(p, m, { x, w, base: 202, top: 202 - hh, cols: showLights(pal)[k % 3], seed: k }));
        }
    // The Transamerica Pyramid.
    const TX = 320;
    for (let j = 0; j < 104; j++) {
        const w = 11 * (1 - j / 104);
        for (let i = -round(w); i <= w; i++) {
            const win = j < 82 && j % 3 && i % 2 === 0 && abs(i) < w - 1;
            let col = tone(at(tones('#8a8e94', '#b4b8bc', '#dadcdc', '#f8f8f4'), 0.06), 0.5 + (i * h.side > 0 ? 0.3 : -0.16), TX + i, j);
            if (win)
                col = speck(i + 20, floor(j / 3), 741) < near.lit ? near.on : mix(col, near.off, 0.4);
            bg.set(TX + i, 202 - j, col);
        }
        if (j > 54 && j < 78)
            for (const e of [-1, 1])
                bg.set(TX + e * (w + 1), 202 - j, at([hex('#c8ccd0')], 0.06)[0]);
    }
    // Salesforce Tower: rounded shoulders, a crown of lamps.
    const FX = 383;
    const glass = at(tones('#4a6478', '#6c8a9c', '#9ab4c0', '#d0e0e4'), 0.08);
    const wide = (j) => 8.5 * (1 - max(0, (j - 60) / 62) ** 2.4);
    for (let j = 0; j < 112; j++)
        for (let i = -round(wide(j)); i <= wide(j); i++) {
            let col = tone(glass, 0.5 + (i / 9) * h.side * 0.4 + (j % 2 ? 0.08 : -0.06), FX + i, j);
            if (j < 92 && j % 3 && speck(i + 20, floor(j / 3), 742) < near.lit * 0.7)
                col = near.on;
            bg.set(FX + i, 202 - j, col);
        }
    // Coit Tower, on its hill.
    for (let j = 0; j < 22; j++)
        for (let i = -2; i <= 2; i++)
            bg.set(286 + i, 176 - j, at(tones('#a8a294', '#d0cabc', '#f0ece0'), 0.06)[i * h.side > 0 ? 2 : i ? 0 : 1]);
    for (let k = 0; k < 7; k++)
        leafy(bg, 270 + k * 5.5, 182 + (k % 2) * 3, 10, trees, h.side, 745 + k, { full: 0.8 });
    c.touch.push({ id: 'pyramid', kind: 'poke', x: 308, y: 98, w: 88, h: 100, far: true });
    // The Bay Bridge, going off behind it all; its lights were always a show.
    const bay = { x0: 470, x1: min(R, 700), deck: (x) => 184 - (x - 470) * 0.02, towers: [{ x: 506, top: 140, foot: 196, w: 6 }, { x: 572, top: 142, foot: 194, w: 6 }, { x: 640, top: 146, foot: 192, w: 5 }].filter((q) => q.x < R), cols: at(tones('#5a6470', '#848e9a', '#b0b8c0', '#dce0e4'), 0.16), every: 4 };
    if (bay.x1 > 600)
        suspension(bg, bay);
    const panes = [...lit, ...Array.from({ length: 110 }, (_, k) => {
            const [x, w, hh] = DOWN[k % DOWN.length];
            return [x + 1 + floor(speck(k, 1, 743) * (w - 2)), 194 - floor(speck(k, 2, 743) * (hh - 12))];
        }), ...Array.from({ length: 26 }, (_, k) => [FX + floor(speck(k, 3, 743) * 11) - 5, 192 - floor(speck(k, 4, 743) * 84)])];
    within(c, (p, m) => {
        const s = m.since('pyramid');
        if (!dark)
            glints(p, m, c, panes, 0.9, h.sun);
        if (dark) {
            if (bay.x1 > 600)
                bridgeLights(p, m, bay, [[230, 240, 255], [160, 200, 255]], 3);
            rippleOut(p, m, lit, 350, 196, [GOLD, [255, 240, 206], [150, 210, 255], vivid(pal.accent, 0.66)]);
            glowAt(p, TX, 98, 12, 12, [255, 255, 240], 0.45 + 0.5 * m.pulse);
            for (let j = 0; j < 100; j += 3)
                for (const e of [-1, 1])
                    p.set(TX + e * 11 * (1 - j / 104), 202 - j, vivid(pal.primary, 0.64), max(0.15, min(1, (m.on ? bar(m, 1, 5) : 0.4) * 34 - j / 3)));
            // The crown: pictures of the day going round it.
            for (let j = 78; j < 110; j += 2)
                for (let i = -round(wide(j)) + 1; i < wide(j); i += 2) {
                    const v = 0.5 + 0.5 * sin(i * 0.5 + j * 0.24 - (m.on ? m.roll * PI : m.clock));
                    p.set(FX + i, 202 - j, mix(vivid(pal.accent, 0.6), vivid(pal.secondary, 0.66), v), 0.35 + 0.65 * v * (m.on ? 0.4 + 0.6 * m.energy : 0.6));
                }
            glowAt(p, FX, 108, 20, 24, vivid(pal.accent, 0.6), 0.35 + 0.35 * m.pulse);
            glowAt(p, 286, 160, 9, 16, [255, 220, 160], 0.6);
        }
        if (s < 1.6)
            glowAt(p, TX, 202 - s * 66, 20, 14, [255, 250, 220], 0.9 * (1 - s / 1.6));
    });
    distance(c, 0.08);
    // --- the Painted Ladies, and a cable car going by at the end of the street ---
    sprawl(bg, { y0: 208, y1: 232, x0: L, x1: R, walls, roofs, trees, green: () => 0.4, high: () => 1.5, look: { ...look, mist: 0.06 }, side: h.side, seed: 750 });
    const PAINT = ['#8ab0c8', '#e8c890', '#c88a8a', '#9ab88a', '#e0dcc8', '#a898c0', '#d8a070'];
    const ladies = (x0, n, seed) => {
        for (let k = 0; k < n; k++) {
            const x = x0 + k * 23;
            const y = 236 - k * 0.7;
            const col = ramp(at([hex(PAINT[(k + seed) % 7])], 0.02)[0]);
            const trim = at([hex('#f8f4ea')], 0.02)[0];
            paint(bg, box(x, y - 34, 22, 36), col, { sh: 2, hi: 1 });
            paint(bg, poly([[x - 1, y - 33], [x + 11, y - 49], [x + 23, y - 33]]), col, { sh: 2, hi: 1 });
            bg.line(x - 1, y - 34, x + 11, y - 50, trim);
            bg.line(x + 11, y - 50, x + 23, y - 34, trim);
            for (const j of [34, 20, 6])
                bg.rect(x, y - j, 22, 1, trim);
            const pane = (a, b, w, hh) => {
                bg.rect(x + a - 1, y - b - 1, w + 2, hh + 2, trim);
                bg.rect(x + a, y - b, w, hh, dark && speck(k, a + b, 751) < 0.62 ? GOLD : at([hex('#4a5c70')], 0.02)[0]);
            };
            pane(9, 43, 4, 5);
            for (const b of [31, 17])
                for (const a of [3, 8, 14])
                    pane(a, b, 3, 8);
            bg.rect(x + 14, y - 5, 5, 7, at([hex('#6a3a34')], 0.02)[0]);
        }
    };
    ladies(34, 7, 0);
    ladies(-160, 5, 3);
    ladies(520, 5, 5);
    for (let x = L - 8, k = 0; x < R + 8; x += 22, k++)
        if ((x < 24 && x > -44) || (x > 204 && x < 512) || x < -170 || x > 640)
            leafy(bg, x, 238 + (k % 3), 20 + ((k * 7) % 9), trees, h.side, 760 + k, { full: 0.8 });
    c.rate = 0.2;
    // --- our slope: grass thick with yellow flowers ---
    const lawn = tones('#2c4a1e', '#446a28', '#669236', '#96b848', '#c8d868');
    const brow = (x) => 238 - 5 * sin(x * 0.012) + (rough(x / 14, 1, 771, 2) - 0.5) * 4;
    // (The street along the foot of it.)
    for (let x = L; x < R; x++)
        for (let y = 230; y < brow(x) + 3; y++)
            fg.set(x, y, y < 232 ? hex('#c8c4bc') : hex(y === 236 || y === 238 ? '#9a9aa2' : '#5c5a62'));
    soil(fg, c, { y0: brow, cols: lawn, horizon: 178, seed: 770, grit: 0.004 });
    const q = rng(c.seed + 77);
    const blooms = [];
    growing(c, () => {
        for (let k = 0; k < (R - L) / 5; k++) {
            const x = L + q() * (R - L);
            const y = brow(x) + 4 + q() * (B - brow(x) - 4);
            if (abs(x - 240) < 36 && y > 262)
                continue;
            tuft(fg, x, y, 0.4 + (y - 232) / 130, lawn, q, 9);
        }
        for (let k = 0; k < (R - L) * 0.8; k++) {
            const x = L + q() * (R - L);
            const y = brow(x) + 3 + q() ** 1.2 * (B - brow(x) - 3);
            if (noise(x / 24, y / 9, 772) < 0.44)
                continue;
            fg.rect(x, y, 2, 1, hex(k % 4 ? '#ffe23c' : '#fff49a'));
            if (k % 9 === 0)
                blooms.push([x, y]);
        }
    });
    c.touch.push({ id: 'cablecar', kind: 'poke', x: -110, y: 204, w: 700, h: 30 });
    c.live.push((p, m) => {
        const s = passing(m, 'cablecar', 34, 20, 26);
        if (s < 20) {
            const x = round(L - 40 + (s / 20) * (R - L + 80));
            const y = 237;
            paint(p, box(x - 26, y - 13, 52, 11), ramp(t(hex('#8a2430'))), { sh: 2, hi: 1 });
            p.rect(x - 26, y - 8, 52, 2, t(hex('#f0c45a')));
            for (let k = -22; k <= 22; k += 11)
                p.rect(x + k - 1, y - 27, 2, 14, t(hex('#e8dcc0')));
            p.rect(x - 9, y - 26, 18, 13, t(hex('#c89858')));
            for (let k = -6; k <= 6; k += 6)
                p.rect(x + k - 2, y - 24, 4, 8, dark ? GOLD : t(hex('#a8c8d8')));
            paint(p, box(x - 28, y - 31, 56, 5), ramp(t(hex('#e8dcc0'))), { sh: 1, hi: 1 });
            for (const k of [-19, -15, 14, 19]) {
                p.rect(x + k - 1, y - 20, 3, 7, t(hex(['#4fa3c7', '#e2574c', '#5cb87a', '#f0c653'][(k + 40) % 4])));
                paint(p, ell(x + k, y - 22 - (m.on ? round(m.dip * (k % 2 ? 1 : 0)) : 0), 2, 2), ramp(t(hex('#d9a07a'))), { sh: 0, hi: 0, line: false });
            }
            for (const k of [-16, 16])
                paint(p, ell(x + k, y - 1, 3), ramp(t(hex('#2c2a34'))), { sh: 1, hi: 0 });
            if (dark)
                glowAt(p, x, y - 18, 40, 20, GOLD, 0.6);
            if (dark)
                glowAt(p, x + 28, y - 9, 16, 8, [255, 250, 220], 0.7);
        }
        // Flowers open on the beat, as wide as the highs are bright.
        const wide = hears(m, 'highs', 0);
        if (wide > 0.05)
            for (const [k, [a, b]] of blooms.entries())
                if (a > c.from && a < c.to) {
                    const v = wide * (0.35 + 0.65 * (mod(k + m.near, 3) === 0 ? m.dip : 0));
                    p.rect(a, b - 1, 2, 2, t([255, 250, 170]), min(1, 1.3 * v));
                    if (v > 0.4)
                        for (const [i, j] of [[-1, 0], [2, 0], [0, -2], [1, 1]])
                            p.set(a + i, b + j - 1, t([255, 240, 120]), v);
                }
        // A kite, up off the hill: the middle of the song throws it about, the highs run down its tail.
        if (time !== 'night') {
            const v = hears(m, 'mids', 0.25);
            const kx = 486 + 15 * sin(m.clock * 0.5) + 16 * v * sin(m.t * PI / 4 + 0.6);
            const ky = 84 + 6 * sin(m.clock * 0.7 + 1) - 14 * v;
            const [ax, ay] = [449, 238];
            for (let i = 0; i <= 60; i++) {
                const u = i / 60;
                p.set(ax + (kx - ax) * u, ay + (ky - ay) * u + 26 * u * (1 - u) * (1 - 0.6 * v), t([244, 240, 232]), 0.5);
            }
            const [a, b] = [ramp(t(pal.accent)), ramp(t(pal.primary))];
            const lean = 3 * sin(m.t * PI / 4 + 0.6) * v;
            paint(p, poly([[kx + lean, ky - 13], [kx + 9, ky - 1], [kx - lean, ky + 13], [kx - 9, ky - 1]]), a, { sh: 3, hi: 1 });
            paint(p, poly([[kx + lean, ky - 12], [kx + 8, ky - 1], [kx, ky - 1]]), b, { sh: 1, hi: 1, line: false });
            const quick = hears(m, 'highs', 0.15);
            for (let i = 0; i < 38; i++) {
                const [tx, ty] = [kx - lean - i * 0.35 + sin(i * 0.34 - m.clock * 5) * (0.8 + 4.5 * quick) * (i / 38) ** 0.6, ky + 13 + i * 0.9];
                p.set(tx, ty, t(INK), 0.6);
                if (i % 8 === 6)
                    for (const e of [-1, 1])
                        p.rect(tx + (e > 0 ? 1 : -3), ty, 3, 2, t(i % 16 === 6 ? pal.accent : hex('#f4e6b0')));
            }
        }
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, 414, 268, { top: '#5a7a5a', bottom: '#4a5a7a', skin: '#eec1a0', hair: '#c89a4a', hairStyle: 'long', arms: m.energy > 0.5 ? 'up' : 'glass', shade }, m.t, 0.45 * m.energy, m.pace);
        extra(p, 438, 270, { top: '#e8a83c', bottom: '#3a3a4a', skin: '#8d5636', hair: '#2b2333', arms: 'one', shade }, m.t + 1, 0.45 * m.energy, m.pace);
    });
    // Rocks the colour of rust, and a cypress leaning away from the wind.
    for (const [x, y, w, hh, k] of [[540, 262, 34, 28, 1], [576, 268, 24, 20, 2], [506, 256, 14, 9, 3], [690, 264, 36, 28, 4]]) {
        shadow(fg, x, y + 1, w, 0.3);
        boulder(fg, x, y, w, hh, tones('#5a3c28', '#8a5e3c', '#b88654', '#dcb07c', '#f4d8a8'), h.side, 780 + k);
    }
    const bark = ramp('#6a4c3a');
    paint(fg, limb([[-58, 266], [-54, 210], [-44, 160], [-26, 120]], [7, 5.4, 4, 2.6]), bark, { sh: 3, hi: 1 });
    paint(fg, limb([[-52, 200], [-72, 160], [-84, 130]], [4, 3, 2]), bark, { sh: 2, hi: 1 });
    const cyp = tones('#16281a', '#243e24', '#385a2e', '#5a7c3c', '#8aa050');
    for (const [k, [x, y, s]] of [[-100, 124, 38], [-74, 110, 46], [-44, 112, 46], [-14, 104, 48], [14, 100, 40], [38, 104, 28], [-30, 92, 40], [-62, 94, 34], [4, 88, 30]].entries())
        leafy(fg, x, y + s * 0.34, s, cyp, h.side, 790 + k, { full: 0.55, tall: 0.5, trunk: hex('#5a4030') });
    for (const e of [-1, 1])
        for (let k = 0; k < 30; k++) {
            const v = q();
            const x = (e < 0 ? c.edge.l : c.edge.r) - e * v * v * 100;
            const tall = 44 * (0.3 + q() * 0.7) * (1.1 - v * 0.7);
            const bend = (q() - 0.5) * 20;
            paint(c.close, limb([[x, B + 4], [x + bend, B - tall]], [1.4, 0.6]), ramp(['#5a8a34', '#7aa03c', '#467028'][k % 3]), { sh: 1, hi: 1, line: false });
            if (k % 3 === 0)
                for (let i = 0; i < 5; i++)
                    paint(c.close, ell(round(x + bend + Math.cos(i * 1.257) * 3), round(B - tall + sin(i * 1.257) * 2), 2), ramp('#ffe23c'), { sh: 0, hi: 1, line: false });
        }
}
