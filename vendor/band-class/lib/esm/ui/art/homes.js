/** Band Class art — rooms to stay in: the bedroom studio, the café, the library, the recording studio and the diner. */
import { hex, mix, rng } from '../pixel';
import { beam, speck, stroke, vivid } from './canvas';
import { INK, blob, boards, box, ell, extra, flat, floor3d, glowAt, leaning, limb, mod, motes, paint, plant, poly, ramp, screen, shadow } from './stage';
import { hang } from './prints';
import { BOOKS, HOURS, bigText, cat, curtains, hills, indoorLight, isDark, lamp, shelves, sky, snooze, steam, table, tree, window_ } from './scenery';
const INDOOR = { dawn: [184, 162, 186], day: [242, 232, 220], dusk: [150, 114, 134], night: [84, 76, 122] };
/** Sun (or moon) through a window onto the floor, crossing it as the day goes: `lean`, how far to either side. */
function shaft(c, x, y, w, lean, a = 0.26) {
    const h = HOURS[c.time];
    const leanAt = leaning(c, lean);
    c.lights.push({ x: x + w / 2 + leanAt * 0.5, y: 190, rx: 170, ry: 130, col: h.sun, a: c.time === 'night' ? 0.25 : 0.55 });
    c.live.push((p, m) => {
        const to = leaning(c, lean);
        beam(p, [[x, y], [x + w, y], [x + w + to * 1.03 + lean * 0.22, 294], [x + to * 1.03 - lean * 0.22, 294]], h.sun, a * c.now.a * (c.now.kind === 'sun' ? 1 : 0.4), 0.55);
        if (c.time !== 'night')
            motes(p, x, y + 30, w + Math.abs(lean), 190, 16, m.clock, h.sun, 0.7, 2 + 5 * m.energy);
    });
}
export function bedroom(c) {
    const { bg, fg, L, R, T, pal, time } = c;
    indoorLight(c, INDOOR);
    c.floor = [[176, 288], [352, 290], [136, 262], [392, 294]];
    c.wall = [[208, 34], [262, 26], [300, 78]];
    // Out of the window: the street's roofs, a tree, someone going by.
    sky(c, 28, 30, 120, 104, { sun: time === 'day' ? [118, 52] : [112, 78], r: 8, clouds: 2 });
    hills(bg, 28, 148, 112, 136, 8, mix(hex('#5f8f5a'), hex(HOURS[time].far), 0.5), 3, 1);
    for (const [x, w, col] of [[32, 30, '#b5655a'], [70, 26, '#7f8fb0'], [104, 34, '#c9a06a']]) {
        const k = mix(hex(col), hex(HOURS[time].far), time === 'day' ? 0.15 : 0.55);
        paint(bg, box(x, 106, w, 30), ramp(k), { sh: 3 });
        paint(bg, poly([[x - 3, 107], [x + w / 2, 92], [x + w + 3, 107]]), ramp(mix(k, [70, 50, 70], 0.4)), { sh: 3 });
        for (const u of [5, w - 11])
            bg.rect(x + u, 113, 6, 7, isDark(time) ? hex('#ffd27a') : hex('#cfe3ee'));
    }
    tree(bg, 146, 138, 46, mix(hex('#4f9a55'), hex(HOURS[time].far), time === 'day' ? 0 : 0.5));
    c.liveBg.push((p, m) => {
        const x = 20 + mod(m.clock * 9, 190);
        if (x < 146 && time !== 'night') {
            p.rect(x, 122, 3, 6, pal.accent);
            p.rect(x, 119, 3, 3, hex('#e9c2a2'));
            for (const s of [-3, 4])
                p.circle(x + s, 131, 2, INK);
        }
    });
    // The wall: a band of paint, a picture rail, stickers, a pennant and photos.
    const wall = mix(pal.secondary, hex('#d7cfe4'), 0.72);
    const wr = ramp(wall);
    fg.rect(L, T, R - L, 216 - T, wall);
    for (let x = Math.floor(L / 12) * 12; x < R; x += 12)
        fg.rect(x, T, 6, 140 - T, mix(wall, wr[3], 0.4));
    fg.rect(L, 140, R - L, 76, mix(wall, wr[1], 0.55));
    paint(fg, box(L - 2, 138, R - L + 4, 4), wr, { sh: 1, hi: 1 });
    paint(fg, box(L - 2, 208, R - L + 4, 9), ramp('#f0e8e2'), { sh: 2, hi: 1 });
    window_(c, 28, 30, 120, 104, hex('#f4ece4'));
    curtains(c, 'curtains', 28, 30, 120, 104, pal.primary);
    shaft(c, 34, 40, 108, 90, 0.22);
    // LED strip along the ceiling, stepping through colours.
    const leds = [vivid(pal.accent), vivid(pal.primary), vivid(pal.secondary)];
    c.touch.push({ id: 'leds', kind: 'flip', x: L, y: 0, w: R - L, h: 14 });
    c.live.push((p, m) => {
        if (!c.is('leds'))
            return;
        const col = leds[mod(Math.floor(m.t / 2), 3)];
        p.rect(L, 5, R - L, 2, mix(col, [255, 255, 255], 0.3 + 0.5 * m.pulse));
        for (let y = 7; y < 34; y++)
            for (let x = L; x < R; x += 1)
                if ((1 - (y - 7) / 27) * (0.28 + 0.4 * m.pulse + 0.2 * m.highs) * (time === 'day' ? 0.4 : 1) > ((x * 7 + y * 13) % 17) / 17)
                    screen(p, x, y, col, 0.35);
    });
    // Places they've been, pinned up.
    ['fuji', 'bridge', 'gate', 'stars', 'kirkjufell', 'balloon', 'cove', 'lanterns', 'titmouse'].forEach((id, k) => {
        const [x, y] = [174 + (k % 3) * 20, 82 + Math.floor(k / 3) * 18];
        hang(fg, x, y, id, null, 2);
        fg.rect(x + 7, y - 2, 2, 2, [pal.accent, pal.primary, hex('#f0c653')][k % 3]);
    });
    // A guitar on a hook, fairy-lit polaroids on a string, a corkboard of plans.
    paint(fg, box(296, 60, 5, 34), ramp('#7a4a34'), { sh: 1 });
    paint(fg, box(294, 52, 9, 9), ramp('#5d3a2c'), { sh: 1 });
    paint(fg, blob([[298, 92], [306, 91], [305, 99], [310, 108], [305, 118], [292, 118], [287, 108], [292, 99], [290, 91]]), ramp(pal.accent), { sh: 3, hi: 1 });
    fg.rect(295, 104, 7, 1, INK);
    fg.line(298, 62, 298, 112, [240, 236, 246]);
    for (let k = 0; k < 6; k++) {
        const x = 168 + k * 17;
        fg.line(x, 146 + (k % 2), x + 17, 146 + ((k + 1) % 2), hex('#8a7a8a'));
        paint(fg, box(x + 3, 148, 11, 13), ramp('#fbf6f0'), { sh: 0, hi: 0 });
        fg.rect(x + 5, 150, 7, 7, mix([pal.primary, pal.secondary, pal.accent][k % 3], hex('#8fb4d2'), 0.35));
    }
    // Desk: a computer making something, monitors, a lamp, mugs.
    table(fg, 316, 216, 152, 52, hex('#b98552'));
    paint(fg, box(424, 178, 40, 38), ramp('#a87546'), { sh: 3 });
    for (const y of [186, 200])
        fg.rect(438, y, 12, 2, INK);
    paint(fg, box(352, 116, 62, 42), ramp('#3a3448'), { sh: 1, hi: 1 });
    paint(fg, poly([[378, 158], [388, 158], [392, 165], [374, 165]]), ramp('#4a4460'), { sh: 1 });
    c.touch.push({ id: 'computer', kind: 'poke', x: 352, y: 116, w: 62, h: 42 });
    c.live.push((p, m) => {
        p.rect(355, 119, 56, 36, hex('#151a30'));
        // The project: tracks of clips, a playhead, a spectrum.
        for (let r = 0; r < 4; r++)
            for (let k = 0; k < 6; k++)
                if ((k * 5 + r * 3) % 4)
                    p.rect(357 + k * 9, 121 + r * 5, 8, 4, [leds[r % 3], hex('#6ff2d4')][k & 1], 0.85);
        p.rect(357 + mod(m.t * 6, 52), 120, 1, 21, [255, 255, 255]);
        for (let k = 0; k < 18; k++) {
            const v = k < 6 ? m.bass : k < 12 ? m.mids : m.highs;
            const h = 1 + Math.round(10 * v * (0.6 + 0.4 * Math.sin(k * 2.1 + m.t * 3)));
            p.rect(357 + k * 3, 154 - h, 2, h, mix(leds[0], hex('#6ff2d4'), k / 18));
        }
        glowAt(p, 383, 138, 70, 46, hex('#7fb4ff'), 0.24 + (m.since('computer') < 1 ? 0.4 * (1 - m.since('computer')) : 0));
    });
    for (const x of [332, 420]) {
        paint(fg, box(x, 132, 17, 32), ramp('#4a4258'), { sh: 2, hi: 1 });
        paint(fg, ell(x + 8, 139, 3), ramp('#2a2438'), { sh: 0 });
        c.live.push((p, m) => {
            paint(p, ell(x + 8, 152, 6), ramp('#2f2840'), { sh: 1, hi: 0 });
            flat(p, ell(x + 8, 152, 2 + Math.round(2.4 * m.bass * (0.4 + 0.6 * m.pulse))), mix(pal.accent, [60, 50, 80], 0.4));
        });
    }
    lamp(c, 'desk-lamp', 456, 164, 'table', pal.accent, { rx: 90, ry: 70 });
    paint(fg, box(360, 160, 44, 4), ramp('#e8e2ee'), { sh: 1, hi: 0 });
    paint(fg, box(342, 157, 7, 8), ramp(pal.secondary), { sh: 1 });
    // Desk chair, pushed back.
    paint(fg, blob([[366, 186], [368, 168], [396, 168], [398, 186]]), ramp(pal.primary), { sh: 3, hi: 1 });
    paint(fg, blob([[362, 206], [364, 196], [400, 196], [402, 206]]), ramp(pal.primary), { sh: 2, hi: 1 });
    fg.rect(381, 206, 3, 14, INK);
    for (const s of [-1, 0, 1])
        fg.line(382, 220, 382 + s * 13, 226, INK);
    // Shelf over the desk; a guitar hung beside it.
    paint(fg, box(330, 86, 132, 5), ramp('#b98552'), { sh: 1, hi: 1 });
    const r = rng(c.seed + 2);
    for (let x = 334; x < 424;) {
        const w = 3 + Math.floor(r() * 4);
        const h = 14 + Math.floor(r() * 9);
        paint(fg, box(x, 86 - h, w, h), ramp(BOOKS[Math.floor(r() * 7)]), { sh: 1, hi: 0 });
        x += w;
    }
    plant(fg, 446, 86, 20, pal.accent, hex('#5fa35a'), 7);
    // Bed: under the window, an unmade duvet in their colours, a cat when there's one.
    const wood = hex('#a87546');
    paint(fg, box(-8, 176, 12, 78), ramp(wood), { sh: 3, hi: 1 });
    paint(fg, box(0, 226, 146, 24), ramp(wood), { sh: 4, hi: 1 });
    paint(fg, blob([[2, 230], [2, 208], [20, 204], [140, 206], [148, 214], [146, 234]]), ramp('#f0e9ef'), { sh: 3 });
    const du = blob([[44, 238], [38, 206], [62, 199], [120, 202], [152, 208], [154, 240], [130, 244], [98, 238], [70, 246]]);
    const dr = ramp(pal.primary);
    paint(fg, du, dr, { sh: 5, hi: 2 });
    for (let y = du.y; y < du.y + du.h; y++)
        for (let x = du.x; x < du.x + du.w; x++)
            if (du.has(x, y) && du.has(x + 2, y + 2) && du.has(x - 1, y - 1) && mod(x + Math.floor(y / 9) * 7, 14) < 3 && y % 9 < 3)
                fg.set(x, y, pal.secondary);
    for (const q of [60, 96, 126])
        stroke(fg, [[q, 204], [q - 6, 222], [q + 3, 238]], dr[1], du);
    paint(fg, blob([[6, 212], [8, 196], [34, 194], [38, 206], [34, 214]]), ramp('#fbf6f4'), { sh: 3, hi: 1 });
    for (const x of [6, 138])
        fg.rect(x, 250, 6, 7, wood);
    boards(c, 216, 146, hex('#b98a5c'), 14);
    // (The bed stands on the boards.)
    paint(fg, box(0, 236, 146, 14), ramp(wood), { sh: 4, hi: 1 });
    for (const x of [6, 138])
        fg.rect(x, 250, 6, 7, mix(wood, INK, 0.3));
    paint(fg, du.and((_, y) => y >= 214), dr, { sh: 5, hi: 0 });
    shadow(fg, 73, 256, 74, 0.2);
    // A round rug, a jumper on the floor, headphones, a pedal and its lead.
    const rug = ell(240, 279, 92, 15);
    paint(fg, rug, ramp(mix(pal.accent, hex('#e8dfe8'), 0.45)), { sh: 3, hi: 1 });
    for (let a = 0; a < 200; a++)
        fg.set(240 + Math.cos(a * 0.0314) * 76, 279 + Math.sin(a * 0.0314) * 11.5, a % 8 < 5 ? pal.primary : hex('#f6efe8'));
    paint(fg, blob([[164, 248], [172, 241], [186, 243], [196, 240], [200, 249], [188, 254], [172, 254]]), ramp(mix(pal.secondary, [120, 100, 130], 0.3)), { sh: 2, hi: 1 });
    // A lava lamp on the bedside crate.
    paint(fg, box(154, 190, 24, 28), ramp('#c69a64'), { sh: 3, hi: 1 });
    paint(fg, poly([[162, 190], [172, 190], [170, 184], [164, 184]]), ramp('#c9ced8'), { sh: 1 });
    paint(fg, poly([[164, 162], [170, 162], [169, 157], [165, 157]]), ramp('#c9ced8'), { sh: 1 });
    c.touch.push({ id: 'lava', kind: 'flip', x: 158, y: 156, w: 18, h: 34 });
    c.live.push((p, m) => {
        const on = c.is('lava');
        flat(p, poly([[164, 184], [170, 184], [172, 176], [170, 162], [164, 162], [162, 176]]), on ? mix(pal.primary, [255, 120, 160], 0.5) : hex('#6a5a78'));
        if (!on)
            return;
        for (let k = 0; k < 4; k++)
            p.rect(165 + (k % 2) * 3, 165 + mod(k * 7 - m.clock * 3 - m.ran.bass * 3, 18), 2 + (k % 2), 3, [255, 226, 140]);
        glowAt(p, 167, 173, 26, 30, [255, 130, 170], 0.45);
    });
}
export function cafe(c) {
    const { bg, fg, L, R, T, pal, time } = c;
    indoorLight(c, { ...INDOOR, day: [248, 236, 218], night: [104, 80, 92] });
    c.floor = [[190, 262], [58, 294], [364, 292], [146, 292]];
    c.wall = [[300, 34], [238, 134]];
    // The street outside, with people going by.
    sky(c, 20, 40, 156, 60, { sun: [142, 62], r: 7, clouds: 2 });
    const far = hex(HOURS[time].far);
    const dim = (v) => mix(v.map((q, i) => (q * Math.min(255, HOURS[time].amb[i] + 24)) / 255), far, 0.08);
    const shop = isDark(time) || time === 'dawn';
    for (let y = 40; y < 141; y++)
        for (let x = 16; x < 182; x++) {
            const [row, j] = [Math.floor(y / 4), y % 4];
            const red = x > 48 && x < 158;
            const seam = j === 0 || mod(x + (row % 2) * 4, 8) === 0;
            bg.set(x, y, dim(mix(hex(red ? '#c42a2e' : x < 49 ? '#4a4450' : '#b0503e'), INK, (seam ? 0.3 : 0) + speck(Math.floor((x + (row % 2) * 4) / 8), row, 5) * 0.2)));
        }
    paint(bg, box(54, 44, 98, 21), ramp(dim(hex('#f4eee0'))), { sh: 1, hi: 1 });
    bigText(bg, 60, 47, 'PORTO RICO', dim(hex('#5a2c2c')), 2);
    for (let i = 0; i < 74; i++)
        if (i % 9 < 7)
            bg.rect(66 + i, 60, 1, 1, dim(hex('#a84438')));
    for (let j = 0; j < 17; j++)
        for (let i = -j * 0.35; i < 98 + j * 0.35; i++)
            bg.set(54 + i, 68 + j, dim(mix(hex('#b8262c'), INK, (mod(i, 14) < 1 ? 0.24 : 0) + (j > 13 ? 0.18 : 0) - (j < 2 ? 0.1 : 0))));
    bigText(bg, 71, 74, 'COFFEE TEA', dim(hex('#fff2dc')), 1);
    // Lamps, sacks and shelves of it through the glass.
    bg.rect(56, 87, 62, 42, dim(hex('#6a2024')));
    for (let y = 89; y < 127; y++)
        for (let x = 58; x < 116; x++)
            bg.set(x, y, mix(hex('#ffc85a'), hex('#8a4a20'), (y - 89) / 60 + (y % 7 < 1 ? 0.4 : 0) + speck(Math.floor(x / 3), Math.floor(y / 7), 4) * 0.34));
    for (const x of [70, 90, 104]) {
        glowAt(bg, x, 95, 12, 10, [255, 240, 180], shop ? 0.8 : 0.5);
        bg.rect(x - 2, 93, 5, 3, [255, 252, 230]);
    }
    for (let k = 0; k < 6; k++)
        paint(bg, ell(63 + k * 10, 124, 5, 6), ramp(hex(k % 2 ? '#c8a06a' : '#a88050')), { sh: 1, hi: 1, line: false });
    bg.rect(121, 87, 27, 54, dim(hex('#8a1c22')));
    bg.rect(124, 90, 21, 34, mix(hex('#ffc050'), hex('#8a5a30'), 0.3));
    bg.rect(134, 90, 1, 50, dim(hex('#6a1418')));
    bg.rect(58, 133, 52, 2, dim(hex('#d83034')));
    for (const x of [60, 106])
        bg.rect(x, 135, 2, 6, dim(hex('#a02024')));
    bg.rect(16, 140, 166, 20, mix(hex('#8d8796'), far, 0.25));
    c.liveBg.push((p, m) => {
        for (let k = 0; k < 4; k++) {
            const d = k % 2 ? 1 : -1;
            const x = -4 + mod(d * m.clock * (7 + k * 2) + k * 57, 204);
            extra(p, x, 160, { top: ['#c8483f', '#4f86b8', '#e0b04a', '#5f9a6a'][k], skin: ['#eec1a0', '#8d5636', '#d9a07a', '#5e3a26'][k], hairStyle: ['short', 'long', 'cap', 'bun'][k], shade: { ambient: HOURS[time].fig, rim: HOURS[time].rim, a: 0.3, side: 1 } }, m.clock * 1.6 + k, 0.7);
        }
    });
    // Plaster over brick; a long shelf of cups; the menu.
    fg.rect(L, T, R - L, 216 - T, hex('#f0dfc6'));
    const br = ramp('#b8654a');
    for (let y = 112, row = 0; y < 208; y += 7, row++)
        for (let x = Math.floor(L / 16) * 16 - (row % 2) * 8; x < R; x += 16) {
            fg.rect(x, y, 16, 7, mix(br[1], br[0], 0.3));
            paint(fg, box(x, y, 15, 6), (row * 3 + x / 8) % 5 < 1 ? ramp(mix(br[2], br[3], 0.5)) : br, { sh: 1, hi: 1, line: false });
        }
    paint(fg, box(L - 2, 106, R - L + 4, 6), ramp('#8a5a3c'), { sh: 1, hi: 1 });
    window_(c, 20, 40, 156, 116, hex('#4a3f4a'), { bars: [2, 0] });
    shaft(c, 24, 44, 150, 80, 0.2);
    hang(fg, 196, 92, 'titmouse', hex('#6a4430'));
    hang(fg, 246, 92, 'castle', hex('#c89a4a'));
    paint(fg, box(206, 26, 82, 58), ramp('#7a4d34'), { sh: 2, hi: 1 });
    fg.rect(210, 30, 74, 50, hex('#26342f'));
    bigText(fg, 217, 33, 'MENU', hex('#f4efe0'), 2);
    for (let k = 0; k < 5; k++) {
        fg.rect(215, 49 + k * 6, 26 + ((k * 7) % 14), 2, [216, 220, 204]);
        fg.rect(270, 49 + k * 6, 8, 2, pal.accent);
    }
    // The counter: a machine, a grinder, cakes under glass, a till.
    for (const y of [66, 92]) {
        paint(fg, box(318, y, 150, 4), ramp('#8a5a3c'), { sh: 1, hi: 1 });
        for (let k = 0; k < 14; k++) {
            const col = [hex('#f4efe6'), pal.primary, hex('#c98a4a'), pal.secondary][(k * 5 + y) % 4];
            if (k % 4 === 3)
                paint(fg, box(322 + k * 10, y - 15, 7, 15), ramp(col), { sh: 1, hi: 1 });
            else {
                paint(fg, box(322 + k * 10, y - 7, 7, 7), ramp(col), { sh: 1, hi: 0 });
                fg.set(329 + k * 10, y - 5, col);
            }
        }
    }
    const pr = ramp(mix(pal.primary, hex('#5a4048'), 0.35));
    c.live.push((p, m) => {
        // Behind it, someone making coffee, and another at the till when it's busy.
        const sh = { ambient: c.figure.ambient, rim: c.figure.rim.col, a: 0.4, side: -1 };
        extra(p, 380, 178, { top: '#3a3448', skin: '#d9a07a', hair: '#c8662c', hairStyle: 'bun', arms: 'glass', shade: sh }, m.t, 0.45 * m.energy);
        if (time !== 'dawn')
            extra(p, 446, 180, { top: '#3a3448', skin: '#8d5636', hair: '#2b2333', hairStyle: 'short', arms: 'fold', shade: sh }, m.t + 0.5, 0.35 * m.energy);
    });
    const lit = (v) => v.map((q, i) => (q * Math.min(255, c.figure.ambient[i])) / 255);
    const counter = ramp(lit(pr[2]));
    c.live.push((p, m) => {
        paint(p, box(306, 178, Math.max(200, R - 304), 48), counter, { sh: 5, hi: 1 });
        for (let x = 314; x < R; x += 24)
            paint(p, box(x, 188, 18, 32), counter, { sh: 2, hi: 1 });
        paint(p, box(300, 172, Math.max(206, R - 298), 7), ramp(lit(hex('#c99a64'))), { sh: 2, hi: 2 });
        // The machine, hissing on the beat.
        const st = ramp(lit(hex('#c9ced8')));
        paint(p, box(392, 146, 40, 26), st, { sh: 4, hi: 2 });
        paint(p, box(388, 142, 48, 6), st, { sh: 1, hi: 1 });
        p.rect(396, 152, 32, 5, lit(pal.accent));
        for (const x of [402, 420])
            p.rect(x, 162, 4, 5, INK);
        for (const x of [401, 419])
            p.rect(x, 168, 6, 4, [250, 246, 240]);
        steam(p, 432, 146, m, 0.35 + 0.4 * m.pulse);
        if (m.since('machine') < 3)
            steam(p, 398, 142, m, 0.8);
        // Cakes.
        paint(p, box(318, 152, 56, 20), ramp(lit(hex('#dfeaf0'))), { sh: 0, hi: 1 });
        [['#8a4f3a', '#f4d9c0'], ['#e9a0b8', '#fff0f4'], ['#f0c65a', '#fff3c9'], ['#6a4030', '#d8344e']].forEach(([a, b], k) => {
            paint(p, box(322 + k * 13, 162, 11, 8), ramp(lit(hex(a))), { sh: 1, hi: 0 });
            p.rect(323 + k * 13, 160, 9, 3, lit(hex(b)));
        });
        p.rect(320, 153, 52, 1, [255, 255, 255], 0.6);
    });
    c.touch.push({ id: 'machine', kind: 'poke', x: 388, y: 140, w: 50, h: 34 });
    for (const [k, x] of [332, 384, 436].entries())
        lamp(c, `pendant-${k}`, x, 44, 'hang', pal.accent, { on: time !== 'day', rx: 86, ry: 110, a: 0.8 });
    // Tables by the window, with someone reading and someone typing.
    floor3d(c, fg, 216, 130, (u, v) => ((Math.floor(u / 20) + Math.floor(v / 8)) % 2 ? hex('#e9dfd0') : hex('#5a5264')));
    fg.rect(L, 214, R - L, 3, INK, 0.4);
    c.live.push((p, m) => {
        const sh = { ambient: c.figure.ambient, rim: c.figure.rim.col, a: 0.35, side: -1 };
        extra(p, 34, 238, { top: '#5f8f7a', skin: '#eec1a0', hair: '#4a2f22', hairStyle: 'long', arms: 'glass', shade: sh }, m.t, 0.3 * m.energy);
        if (time !== 'dawn')
            extra(p, 118, 236, { top: '#d9a13f', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'short', arms: 'glass', shade: sh }, m.t + 1, 0.3 * m.energy);
        const w = ramp(lit(hex('#a9713f')));
        for (const [x, k] of [[46, 0], [130, 1]]) {
            if (k && time === 'dawn')
                continue;
            p.rect(x - 1, 226, 3, 26, lit(hex('#4a4048')));
            paint(p, blob([[x - 26, 224], [x - 20, 221], [x + 20, 221], [x + 26, 224], [x + 20, 228], [x - 20, 228]]), w, { sh: 1, hi: 1 });
            p.rect(x - 8, 252, 17, 2, lit(hex('#4a4048')));
            if (k) {
                paint(p, poly([[x - 12, 221], [x + 2, 221], [x + 5, 211], [x - 9, 211]]), ramp(lit(hex('#b8bcc8'))), { sh: 1, hi: 0 });
                p.set(x - 2, 216, [255, 255, 255]);
            }
            else {
                paint(p, poly([[x - 12, 220], [x - 1, 222], [x + 10, 220], [x + 10, 215], [x - 1, 217], [x - 12, 215]]), ramp(lit(hex('#f4efe2'))), { sh: 0, hi: 0 });
            }
            p.rect(x + 13, 215, 6, 6, [250, 246, 240]);
            steam(p, x + 15, 213, m, 0.3);
        }
    });
    plant(fg, 192, 222, 44, hex('#c9a06a'), hex('#4f8f5a'), 6);
    for (let x = R - 30; x > 500; x -= 90)
        plant(fg, x, 236, 40, hex('#c9a06a'), hex('#4f8f5a'), 9);
}
export function library(c) {
    const { bg, fg, L, R, T, pal, time } = c;
    indoorLight(c, { dawn: [168, 138, 142], day: [214, 188, 160], dusk: [134, 92, 92], night: [78, 60, 84] });
    c.floor = [[178, 274], [80, 292], [366, 292], [144, 292]];
    c.wall = [[240, 132], [172, 132], [308, 132]];
    // A tall arched window at the end of the stacks.
    sky(c, 196, 18, 88, 118, { sun: time === 'day' ? [258, 44] : [240, 92], r: 9, clouds: 1 });
    tree(bg, 214, 140, 60, mix(hex('#5f9a55'), hex(HOURS[time].far), time === 'day' ? 0 : 0.55));
    hills(bg, 196, 284, 128, 142, 6, mix(hex('#5f8f5a'), hex(HOURS[time].far), 0.5), 5, 1);
    const wood = hex('#7a4a34');
    const w = ramp(wood);
    fg.rect(L, T, R - L, 216 - T, w[1]);
    const cols = [...BOOKS, pal.primary, pal.secondary, pal.accent];
    let k = 0;
    // Stacks up to the ceiling, with a gallery half way.
    const bay = (x) => {
        shelves(fg, x, Math.min(8, 8), 84, 4, 26, wood, cols, c.seed + k++ * 7);
        shelves(fg, x, 128, 84, 3, 27, wood, cols, c.seed + k++ * 7 + 3);
        paint(fg, box(x - 4, T, 6, 216 - T), w, { sh: 2, hi: 1 });
    };
    for (const x of [14, 100, 296, 382])
        bay(x);
    for (let x = -72; x > L - 86; x -= 86)
        bay(x);
    for (let x = 468; x < R; x += 86)
        bay(x);
    paint(fg, box(186, T, 108, 216 - T), ramp('#8f5a3e'), { sh: 3, hi: 1 });
    fg.rect(196, 18, 88, 118, w[0]);
    window_(c, 196, 18, 88, 118, hex('#5a3a30'), { bars: [3, 3] });
    for (let y = 18; y < 48; y++)
        for (const s of [0, 1]) {
            const cut = 44 - Math.sqrt(Math.max(0, 44 * 44 - (62 - y - 0) ** 2)) * 1;
            for (let i = 0; i < Math.min(44, cut); i++)
                fg.set(s ? 283 - i : 196 + i, y, w[2]);
        }
    shaft(c, 202, 40, 76, 60, 0.24);
    // The gallery and its rail; a ladder that rolls along it.
    paint(fg, box(L - 2, 116, 198 - L, 10), ramp('#9a6240'), { sh: 2, hi: 2 });
    paint(fg, box(284, 116, R - 282, 10), ramp('#9a6240'), { sh: 2, hi: 2 });
    for (let x = Math.floor(L / 9) * 9; x < R; x += 9)
        if (x < 190 || x > 288)
            fg.rect(x, 98, 2, 18, hex('#c9a04a'));
    for (const [a, b] of [[L, 192], [288, R]])
        paint(fg, box(a, 95, b - a, 3), ramp('#c9a04a'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'ladder', kind: 'flip', x: 70, y: 116, w: 60, h: 100 });
    c.live.push((p, m) => {
        const s = Math.min(1, m.since('ladder') / 0.8);
        const k1 = c.is('ladder') ? 1 - s : s;
        const x = 80 + 56 * (Number.isFinite(k1) ? k1 : c.is('ladder') ? 0 : 1);
        const r = ramp(hex('#c08a54').map((v, i) => (v * c.figure.ambient[i]) / 255));
        for (const u of [0, 16])
            paint(p, limb([[x + u, 120], [x + u - 10, 216]], [1.4, 1.4]), r, { sh: 1 });
        for (let y = 130; y < 214; y += 11)
            p.rect(x - (y - 120) * 0.104 + 1, y, 16, 2, r[1]);
    });
    // A bust, a globe, a long table with green lamps and readers.
    boards(c, 216, 140, hex('#7f4e33'), 15);
    for (let y = 224; y < c.B; y++) {
        const s = (y - 140) / 160;
        const a = Math.round(240 - 100 * s);
        const b = Math.round(240 + 100 * s);
        fg.rect(a, y, b - a, 1, mix(pal.primary, hex('#5a2f38'), 0.45));
        for (const x of [a + 3, b - 5])
            fg.rect(x, y, 2, 1, hex('#e3b85a'));
    }
    paint(fg, box(26, 204, 20, 24), ramp('#c9c0b8'), { sh: 3 });
    paint(fg, blob([[27, 204], [30, 192], [42, 192], [45, 204]]), ramp('#e8e2da'), { sh: 3 });
    paint(fg, ell(36, 184, 7, 8), ramp('#e8e2da'), { sh: 3, hi: 1 });
    c.touch.push({ id: 'globe', kind: 'poke', x: 428, y: 186, w: 36, h: 52 });
    paint(fg, limb([[446, 236], [446, 220]], [2, 2]), w, { sh: 1 });
    for (const s of [-1, 1])
        paint(fg, limb([[446, 226], [446 + s * 12, 238]], [1.6, 1.4]), w, { sh: 1 });
    c.live.push((p, m) => {
        const f = c.figure.ambient;
        const sea = ramp(hex('#4f86b0').map((v, i) => (v * f[i]) / 255));
        const g = ell(446, 206, 14);
        paint(p, g, sea, { sh: 4, hi: 2 });
        // (Twice round, so it ends where it would have been.)
        const sp = m.clock * 5 + (m.since('globe') < 3 ? 80 * (1 - (1 - m.since('globe') / 3) ** 2) : 0);
        for (let q = 0; q < 6; q++) {
            const lx = 446 - 20 + mod(q * 17 + sp, 40);
            for (let j = -5; j < 6; j++)
                for (let i = -4; i < 5; i++)
                    if (i * i + j * j < 14 + q && g.has(Math.round(lx + i) - 2, 200 + ((q * 7) % 14) + j) && g.has(Math.round(lx + i) + 2, 200 + ((q * 7) % 14) + j))
                        p.set(lx + i, 200 + ((q * 7) % 14) + j, hex('#a9b86a').map((v, z) => (v * f[z]) / 255));
        }
        p.line(446, 190, 446, 222, hex('#c9a04a'));
    });
    c.live.push((p, m) => {
        const sh = { ambient: c.figure.ambient, rim: [255, 214, 140], a: 0.4, side: 1 };
        extra(p, 372, 236, { top: '#5a6fa0', skin: '#b97a52', hair: '#2b2333', hairStyle: 'short', arms: 'glass', shade: sh }, m.t, 0.25 * m.energy);
        if (time !== 'night')
            extra(p, 432, 238, { top: '#a05a6a', skin: '#f0c8a8', hair: '#e0bd6a', hairStyle: 'bun', arms: 'fold', shade: sh }, m.t + 0.5, 0.25 * m.energy);
        else {
            // Asleep on their book at this hour.
            snooze(p, 398, 206, m.clock);
        }
    });
    const f = c.figure.ambient;
    const tw = ramp(hex('#8a5438').map((v, i) => (v * f[i]) / 255));
    c.live.push((p, m) => {
        paint(p, box(322, 226, 112, 8), tw, { sh: 2, hi: 2 });
        for (const x of [326, 424])
            paint(p, box(x, 234, 6, 22), tw, { sh: 2 });
        paint(p, box(334, 234, 88, 5), tw, { sh: 1 });
        for (const [x, id] of [[344, 'reading-1'], [410, 'reading-2']]) {
            const on = c.is(id, true);
            p.rect(x - 4, 224, 9, 2, hex('#c9a04a'));
            p.rect(x, 214, 1, 10, hex('#c9a04a'));
            paint(p, blob([[x - 10, 215], [x - 8, 208], [x + 8, 208], [x + 10, 215]]), ramp(on ? '#3fa06a' : '#2f6a4c'), { sh: 1, hi: 1 });
            if (on) {
                p.rect(x - 8, 215, 17, 1, [255, 246, 200]);
                glowAt(p, x, 220, 40, 24, [255, 226, 140], 0.45 + 0.2 * m.pulse);
            }
        }
        for (const [x, q] of [[372, pal.primary], [386, pal.accent]]) {
            p.rect(x - 8, 222, 16, 3, q);
            p.rect(x - 7, 219, 14, 3, [244, 238, 224]);
        }
    });
    c.touch.push({ id: 'reading-1', kind: 'flip', x: 333, y: 206, w: 22, h: 20 }, { id: 'reading-2', kind: 'flip', x: 399, y: 206, w: 22, h: 20 });
    for (const [x, id] of [[344, 'reading-1'], [410, 'reading-2']])
        if (c.is(id))
            c.lights.push({ x, y: 226, rx: 90, ry: 60, col: [255, 220, 140], a: isDark(time) ? 0.9 : 0.4 });
    for (const x of [148, 332])
        lamp(c, `sconce-${x}`, x, 66, 'hang', hex('#c9a04a'), { on: time !== 'day', rx: 110, ry: 120, a: 0.8 });
}
export function studio(c) {
    const { fg, L, R, T, pal, time } = c;
    // No daylight here: the hour shows in who's still about, and which lights are on.
    const amb = { dawn: [132, 112, 124], day: [206, 194, 190], dusk: [140, 114, 134], night: [92, 78, 116] };
    indoorLight(c, amb, { side: 1, rim: { night: vivid(pal.accent), dusk: vivid(pal.accent), dawn: [255, 190, 150] } });
    c.dark = true;
    c.floor = [[170, 280], [68, 292], [378, 294], [124, 290]];
    c.wall = [[238, 28], [212, 92], [268, 92]];
    const foam = ramp(mix(pal.primary, hex('#4a4a60'), 0.72));
    for (let y = Math.floor(T / 24) * 24; y < 214; y += 24)
        for (let x = Math.floor(L / 24) * 24; x < R; x += 24) {
            const across = mod(x / 24 + y / 24, 2) === 0;
            for (let q = 0; q < 24; q += 6) {
                const [a, b, w, h] = across ? [x, y + q, 24, 6] : [x + q, y, 6, 24];
                fg.rect(a, b, w, h, foam[2]);
                if (across) {
                    fg.rect(a, b, w, 1, foam[3]);
                    fg.rect(a, b + 4, w, 2, foam[1]);
                }
                else {
                    fg.rect(a, b, 1, h, foam[3]);
                    fg.rect(a + 4, b, 2, h, foam[1]);
                }
            }
            fg.rect(x, y, 24, 1, foam[0], 0.5);
            fg.rect(x, y, 1, 24, foam[0], 0.5);
        }
    for (const x of [8, 302, 470])
        paint(fg, box(x, T, 10, 214 - T), ramp('#9a6a44'), { sh: 3, hi: 1 });
    // The booth: glass, a mic, and a singer when there's a take on.
    paint(fg, box(24, 46, 160, 106), ramp('#8a5c3c'), { sh: 3, hi: 2 });
    c.touch.push({ id: 'booth', kind: 'flip', x: 30, y: 52, w: 148, h: 94 });
    const lit = c.is('booth');
    c.live.push((p, m) => {
        const back = lit ? mix(pal.secondary, hex('#5a4a5c'), 0.55) : hex('#221c30');
        p.rect(31, 53, 146, 92, back);
        const bw = ramp(back);
        for (let x = 31; x < 177; x += 12)
            p.rect(x, 53, 6, 70, bw[lit ? 3 : 1], 0.35);
        p.rect(31, 123, 146, 22, bw[1]);
        if (lit)
            glowAt(p, 104, 66, 86, 60, [255, 206, 140], 0.5 + 0.15 * m.pulse);
        // The mic, its pop shield, and headphones on a hook.
        p.line(122, 145, 122, 86, INK);
        p.line(122, 86, 108, 80, INK);
        paint(p, limb([[106, 74], [106, 84]], [4, 4]), ramp('#c9ced8'), { sh: 2, hi: 1 });
        const pop = ell(94, 80, 7);
        for (let j = pop.y; j < pop.y + pop.h; j++)
            for (let i = pop.x; i < pop.x + pop.w; i++)
                if (pop.has(i, j) && (i + j) % 2)
                    p.set(i, j, INK, 0.7);
        if (lit && time !== 'dawn')
            extra(p, 78, 146, { top: '#d9566b', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: m.energy > 0.6 ? 'one' : 'glass', shade: { ambient: [235, 214, 204], rim: [255, 214, 150], a: 0.5, side: 1 } }, m.t, 0.2 + 0.7 * m.energy);
        for (const [x, w] of [[44, 12], [62, 4], [150, 16]])
            for (let y = 53; y < 145; y++)
                p.rect(x + (y - 53) * 0.35, y, w, 1, [255, 255, 255], 0.07);
    });
    // ON AIR.
    paint(fg, box(202, 58, 76, 22), ramp('#2c2438'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'on-air', kind: 'flip', x: 202, y: 58, w: 76, h: 22 });
    c.live.push((p, m) => {
        const on = c.is('on-air', m.on || time !== 'dawn');
        const a = on ? 0.65 + 0.35 * m.pulse : 0;
        p.rect(205, 61, 70, 16, mix(hex('#3a1420'), hex('#e8303a'), a));
        bigText(p, 217, 64, 'ON AIR', mix(hex('#6a3a40'), [255, 240, 230], a), 2);
        if (on)
            glowAt(p, 240, 69, 74, 40, [255, 60, 60], 0.3 * a);
    });
    // Gold records, a wall of cables, racks of gear with meters.
    for (const [x, col] of [[212, '#e3ab3a'], [252, '#c9ced8']]) {
        paint(fg, box(x - 14, 142, 30, 34), ramp('#3a3040'), { sh: 1, hi: 1 });
        paint(fg, ell(x + 1, 156, 11), ramp(col), { sh: 3, hi: 2 });
        flat(fg, ell(x + 1, 156, 3), pal.primary);
        fg.rect(x - 5, 170, 12, 2, hex('#e9d9a8'));
    }
    hang(fg, 338, 60, 'jelly', hex('#2c2834'));
    hang(fg, 376, 60, 'stars', hex('#2c2834'));
    for (let k = 0; k < 7; k++)
        stroke(fg, [[290 + (k % 2), 106], [286 + k * 2, 134], [292, 160 + k * 3]], hex(['#d8344e', '#3f86d8', '#f0c653', '#3fae7a'][k % 4]));
    paint(fg, box(424, 90, 44, 126), ramp('#3a3448'), { sh: 3, hi: 1 });
    c.live.push((p, m) => {
        for (let u = 0; u < 8; u++) {
            const y = 94 + u * 15;
            p.rect(428, y, 36, 12, mix(hex('#4a4460'), c.ambient, 0.18));
            if (u % 3 === 0)
                for (let q = 0; q < 14; q++)
                    p.rect(430 + q * 2, y + 4, 1, 4, q / 14 < [m.bass, m.mids, m.highs][(u / 3) % 3] ? (q > 10 ? [255, 90, 70] : [110, 255, 150]) : [44, 40, 58]);
            else if (u % 3 === 1)
                for (let q = 0; q < 6; q++)
                    p.circle(432 + q * 5, y + 6, 1, [200, 196, 214]);
            else {
                p.rect(430, y + 3, 16, 6, [20, 34, 44]);
                p.rect(431 + mod(m.t * 5, 13), y + 4, 2, 4, [110, 240, 220]);
                p.rect(452, y + 5, 2, 2, m.pulse > 0.3 ? [255, 90, 80] : [90, 40, 44]);
                p.rect(457, y + 5, 2, 2, [120, 255, 150]);
            }
        }
    });
    // Monitors on stands, and the desk: faders, meters, two screens.
    for (const x of [322, 398]) {
        paint(fg, box(x - 11, 100, 24, 44), ramp('#443c58'), { sh: 3, hi: 1 });
        fg.rect(x, 144, 3, 40, INK);
        c.live.push((p, m) => {
            paint(p, ell(x + 1, 111, 5), ramp('#2a2438'), { sh: 1, hi: 0 });
            paint(p, ell(x + 1, 130, 9), ramp('#2a2438'), { sh: 2, hi: 1 });
            flat(p, ell(x + 1, 130, 3 + Math.round(4 * m.bass * (0.4 + 0.6 * m.pulse))), mix(hex('#e8c25a'), [90, 70, 60], 0.35));
        });
    }
    const f = c.figure.ambient;
    const tint = (v) => v.map((q, i) => (q * f[i]) / 255);
    boards(c, 214, 140, hex('#8f6248'), 15);
    c.live.push((p, m) => {
        // The engineer, nodding along.
        extra(p, 316, 214, { top: '#5a7f6a', skin: time === 'dawn' ? '#d9a07a' : '#eec1a0', hair: '#7a4b2c', hairStyle: 'cap', arms: 'glass', shade: { ambient: f, rim: [130, 200, 255], a: 0.5, side: 1 } }, m.t, 0.25 + 0.5 * m.energy);
        const d = ramp(tint(hex('#4a4260')));
        const w = ramp(tint(hex('#a9713f')));
        for (const [x, k] of [[332, 0], [372, 1]]) {
            paint(p, box(x, 172, 36, 22), ramp(tint(hex('#3a3448'))), { sh: 1, hi: 1 });
            p.rect(x + 2, 174, 32, 18, hex('#141c30'));
            if (k)
                for (let q = 0; q < 32; q++) {
                    const h = Math.abs(Math.sin(q * 0.7 + Math.floor(m.t * 4)) * Math.sin(q * 0.23 + 1)) * 7 * (0.25 + m.energy);
                    p.rect(x + 2 + q, 183 - h, 1, h * 2 + 1, pal.accent);
                }
            else
                for (let r = 0; r < 4; r++)
                    for (let q = 0; q < 5; q++)
                        if ((q * 3 + r) % 4)
                            p.rect(x + 3 + q * 6, 175 + r * 4, 5, 3, [pal.primary, pal.secondary, hex('#6ff2d4')][r % 3]);
            glowAt(p, x + 18, 183, 34, 24, [130, 190, 255], 0.25);
        }
        paint(p, poly([[310, 200], [420, 200], [434, 228], [298, 228]]), d, { sh: 2, hi: 2 });
        paint(p, box(294, 226, 144, 9), w, { sh: 2, hi: 1 });
        for (const x of [300, 424])
            paint(p, box(x, 235, 8, 26), w, { sh: 2 });
        for (let ch = 0; ch < 15; ch++) {
            const x = 314 + ch * 7;
            const v = [m.bass, m.mids, m.highs][ch % 3] * (0.55 + 0.45 * Math.sin(ch * 2.3 + m.t * 2));
            for (let q = 0; q < 6; q++)
                p.rect(x, 208 - q * 1, 3, 1, q / 6 < v ? (q > 4 ? [255, 90, 70] : q > 3 ? [255, 214, 90] : [110, 255, 150]) : [50, 46, 66]);
            p.rect(x + 1, 211, 1, 14, INK);
            p.rect(x - 1, 214 + ((ch * 5) % 8), 5, 3, [232, 228, 240]);
        }
    });
    // A sofa for listening back, a rug, a guitar on a stand, takeaway boxes late on.
    const so = ramp(mix(pal.accent, hex('#6a4a4a'), 0.4));
    paint(fg, blob([[8, 232], [10, 198], [22, 190], [146, 190], [156, 198], [158, 232]]), so, { sh: 5, hi: 2 });
    for (const x of [16, 82])
        paint(fg, blob([[x, 238], [x, 222], [x + 64, 222], [x + 64, 238]]), so, { sh: 3, hi: 2 });
    for (const x of [2, 150])
        paint(fg, blob([[x, 250], [x, 214], [x + 14, 214], [x + 14, 250]]), so, { sh: 3, hi: 2 });
    paint(fg, box(6, 238, 152, 12), so, { sh: 3 });
    paint(fg, blob([[30, 220], [32, 202], [50, 204], [48, 222]]), ramp(pal.secondary), { sh: 2, hi: 1 });
    if (time === 'night' || time === 'dawn')
        c.live.push((p, m) => {
            if (time === 'dawn') {
                const s = Math.sin(m.clock * 1.4);
                paint(p, blob([[70, 222], [74, 212 - s * 0.5], [110, 210 - s * 0.5], [136, 216], [138, 224]]), ramp(tint(hex('#6f8fb0'))), { sh: 3, hi: 1 });
                paint(p, ell(62, 214, 9, 8), ramp(tint(hex('#d9a07a'))), { sh: 2 });
                paint(p, blob([[52, 214], [54, 205], [64, 203], [72, 208], [60, 210]]), ramp(tint(hex('#4a2f22'))), { sh: 1 });
                p.rect(58, 215, 3, 1, INK);
                p.rect(64, 215, 3, 1, INK);
                snooze(p, 74, 200, m.clock);
            }
            else
                extra(p, 104, 234, { top: '#e0b04a', skin: '#5e3a26', hair: '#8a5ad6', hairStyle: 'long', arms: 'glass', shade: { ambient: f, rim: vivid(pal.accent), a: 0.5, side: 1 } }, m.t, 0.4 * m.energy);
        });
    const rug = ell(240, 279, 104, 15);
    paint(fg, rug, ramp(mix(pal.primary, hex('#7a3a4a'), 0.4)), { sh: 3, hi: 1 });
    for (let a = 0; a < 240; a++)
        for (const q of [0.88, 0.62])
            fg.set(240 + Math.cos(a * 0.0262) * 104 * q, 279 + Math.sin(a * 0.0262) * 15 * q, a % 12 < 7 ? hex('#e9c98a') : pal.secondary);
    for (let k = 0; k < 3; k++)
        stroke(fg, [[300 + k * 3, 262], [270 - k * 8, 296], [180 + k * 14, 272 + k * 5]], INK);
    if (time !== 'day') {
        paint(fg, box(96, 262, 18, 8), ramp('#f4efe6'), { sh: 1 });
        paint(fg, poly([[118, 270], [116, 258], [130, 258], [128, 270]]), ramp('#d8344e'), { sh: 1 });
    }
    lamp(c, 'studio-lamp', 184, 236, 'floor', mix(pal.secondary, [250, 226, 180], 0.4), { on: true, a: 0.9 });
}
export function diner(c) {
    const { bg, fg, L, R, T, pal, time } = c;
    indoorLight(c, { dawn: [196, 174, 190], day: [248, 240, 230], dusk: [170, 126, 146], night: [128, 104, 136] }, { rim: { night: [255, 90, 160], dusk: [255, 130, 130] }, side: 1 });
    c.floor = [[178, 286], [330, 262], [126, 294], [384, 294]];
    c.wall = [[208, 34], [208, 96], [326, 34]];
    // The highway outside.
    sky(c, 10, 46, 176, 60, { sun: [150, 72], r: 8, clouds: 2 });
    const far = hex(HOURS[time].far);
    hills(bg, 10, 186, 104, 124, 8, mix(hex('#a9805a'), far, 0.55), 2, 1);
    bg.rect(10, 122, 176, 30, mix(hex('#5a5564'), far, 0.25));
    for (let x = 14; x < 186; x += 18)
        bg.rect(x, 137, 10, 2, hex('#f0d35c'));
    bg.rect(40, 74, 2, 50, INK);
    c.liveBg.push((p, m) => {
        // The sign by the road, and cars.
        const on = time === 'day' ? 0.3 : 0.6 + 0.4 * m.pulse;
        paint(p, box(26, 60, 32, 18), ramp(mix(hex('#5a3a4a'), hex('#e8436a'), on)), { sh: 1 });
        bigText(p, 31, 66, 'GAS', [255, 244, 220], 2, on);
        for (let k = 0; k < 3; k++) {
            const d = k % 2 ? 1 : -1;
            const x = Math.round(-20 + mod(d * m.clock * (34 + k * 9) + k * 83, 240));
            const y = d > 0 ? 146 : 132;
            const col = ramp([hex('#d8282c'), hex('#e8e2ee'), hex('#4f86b8')][k]);
            if (isDark(time))
                for (let i = 0; i < 90; i++)
                    for (const e of [0, 2])
                        screen(p, x - d * (14 + i), y - 4 - e, d > 0 ? [255, 60, 50] : [255, 70, 60], 0.75 * (1 - i / 90));
            paint(p, blob([[x - 14, y], [x - 14, y - 5], [x - 7, y - 6], [x - 4, y - 11], [x + 6, y - 11], [x + 9, y - 6], [x + 14, y - 5], [x + 14, y]]), col, { sh: 2, hi: 1 });
            p.rect(x - 3, y - 10, 8, 4, hex('#bfe0ee'));
            for (const u of [-8, 8])
                p.circle(x + u, y, 2, INK);
            if (isDark(time))
                glowAt(p, x + d * 17, y - 3, 18, 8, [255, 240, 190], 0.7);
        }
    });
    // Tile, chrome, neon.
    const wall = mix(pal.secondary, hex('#f4ead8'), 0.7);
    fg.rect(L, T, R - L, 128 - T, wall);
    fg.rect(L, 128, R - L, 90, hex('#e8f0ea'));
    for (let y = 134; y < 216; y += 10)
        fg.rect(L, y, R - L, 1, hex('#bfd4cc'));
    for (let x = Math.floor(L / 10) * 10; x < R; x += 10)
        fg.rect(x, 128, 1, 88, hex('#bfd4cc'));
    for (const [y, col] of [[122, hex('#c9ced8')], [127, pal.accent], [131, hex('#c9ced8')]])
        paint(fg, box(L - 2, y, R - L + 4, 4), ramp(col), { sh: 1, hi: 1 });
    window_(c, 10, 46, 176, 106, hex('#c9ced8'), { bars: [2, 0] });
    // DINER in neon tubes, with an arrow that chases.
    c.touch.push({ id: 'neon', kind: 'flip', x: 236, y: 30, w: 220, h: 50 });
    if (c.is('neon'))
        c.lights.push({ x: 344, y: 70, rx: 170, ry: 110, col: [255, 90, 150], a: isDark(time) ? 0.8 : 0.2 });
    c.live.push((p, m) => {
        const on = c.is('neon');
        const a = !on ? 0.1 : m.on ? 0.72 + 0.28 * m.pulse : mod(m.clock, 6) < 0.12 ? 0.3 : 0.95;
        'DINER'.split('').forEach((ch, k) => bigText(p, 250 + k * 34, 38, ch, mix(hex('#8a5a70'), k % 2 ? hex('#5fe9ff') : hex('#ff5fa2'), a), 7));
        for (let k = 0; k < 26; k++) {
            const lit = on && mod(k - Math.floor(m.t * 2), 4) < 2;
            p.rect(248 + k * 7, 77, 4, 3, lit ? [255, 232, 140] : [170, 130, 110]);
        }
        if (on)
            glowAt(p, 332, 56, 130, 44, [255, 110, 170], 0.34 * a);
    });
    // The counter with a pass behind it, stools, a cook and a waitress.
    paint(fg, box(236, 98, 128, 42), ramp('#c9ced8'), { sh: 2, hi: 1 });
    c.live.push((p, m) => {
        const f = c.figure.ambient;
        p.rect(241, 103, 118, 32, mix(hex('#6a5a5c'), hex('#ffd9a0'), 0.35));
        for (let k = 0; k < 6; k++)
            p.rect(246 + k * 19, 104, 12, 3, [255, 240, 200]);
        extra(p, 268, 158, { top: '#f4f0ea', skin: '#d9a07a', hair: '#f4f0ea', hairStyle: 'cap', arms: m.energy > 0.5 ? 'one' : 'glass', shade: { ambient: f, rim: [255, 220, 160], a: 0.4, side: 1 } }, m.t, 0.4 * m.energy);
        // Orders on the rail, a bell.
        for (let k = 0; k < 7; k++)
            p.rect(296 + k * 8, 108 + (m.on && mod(Math.floor(m.t) + k, 2) ? 1 : 0), 6, 9, [250, 246, 232]);
        p.rect(241, 134, 118, 3, [236, 240, 246]);
        paint(p, blob([[344, 134], [345, 129], [351, 129], [352, 134]]), ramp('#e3ab3a'), { sh: 1 });
        if (m.since('bell') < 0.6)
            glowAt(p, 348, 130, 20, 16, [255, 240, 160], 0.8);
    });
    c.touch.push({ id: 'bell', kind: 'poke', x: 338, y: 122, w: 20, h: 16 });
    // Checked floor.
    floor3d(c, fg, 216, 132, (u, v) => ((Math.floor(u / 17) + Math.floor(v / 6.5)) % 2 ? hex('#d8404a') : hex('#f6f0ea')));
    fg.rect(L, 212, R - L, 4, hex('#7f8a90'));
    c.live.push((p, m) => {
        const f = c.figure.ambient;
        const t = (v) => v.map((q, i) => (q * f[i]) / 255);
        const sh = { ambient: f, rim: [255, 120, 170], a: 0.45, side: 1 };
        extra(p, 330, 192, { top: '#7fc4c0', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: sh }, m.t, 0.35 * m.energy);
        const red = ramp(t(pal.primary));
        paint(p, box(226, 180, 150, 38), red, { sh: 4, hi: 1 });
        for (let x = 230; x < 372; x += 9)
            p.rect(x, 184, 5, 30, red[3], 0.35);
        paint(p, box(222, 174, 158, 7), ramp(t(hex('#d6dae4'))), { sh: 2, hi: 2 });
        // Pie, a milkshake, ketchup.
        paint(p, blob([[244, 174], [246, 167], [262, 167], [264, 174]]), ramp(t(hex('#d99a4e'))), { sh: 1, hi: 1 });
        p.rect(248, 165, 12, 2, [250, 240, 230]);
        paint(p, poly([[286, 160], [295, 160], [293, 174], [288, 174]]), ramp(t(hex('#f2a7c3'))), { sh: 1, hi: 1 });
        p.line(291, 160, 295, 152, hex('#d8344e'));
        paint(p, box(306, 164, 5, 10), ramp(t(hex('#d8344e'))), { sh: 1 });
        paint(p, box(313, 164, 5, 10), ramp(t(hex('#f0c653'))), { sh: 1 });
        for (const x of [246, 282, 318, 354]) {
            p.rect(x - 1, 206, 3, 22, t(hex('#b9bfd0')));
            p.rect(x - 7, 227, 15, 2, t(hex('#8a90a4')));
            paint(p, blob([[x - 10, 206], [x - 9, 200], [x + 9, 200], [x + 10, 206]]), red, { sh: 1, hi: 1 });
        }
    });
    // Booths under the window, with people late at night or at lunch.
    c.live.push((p, m) => {
        const f = c.figure.ambient;
        const t = (v) => v.map((q, i) => (q * f[i]) / 255);
        const sh = { ambient: f, rim: HOURS[time].rim, a: 0.4, side: -1 };
        const seat = ramp(t(pal.primary));
        for (const x of [-2, 128]) {
            paint(p, blob([[x, 236], [x, 172], [x + 6, 166], [x + 34, 166], [x + 40, 172], [x + 40, 236]]), seat, { sh: 4, hi: 2 });
            for (const u of [13, 26])
                p.rect(x + u, 170, 1, 60, seat[1]);
            paint(p, box(x, 166, 41, 5), ramp(t(hex('#d6dae4'))), { sh: 1, hi: 1 });
        }
        extra(p, 34, 236, { top: '#5f8f7a', skin: '#eec1a0', hair: '#c8662c', hairStyle: 'long', arms: 'glass', shade: sh }, m.t, 0.4 * m.energy);
        if (time !== 'dawn')
            extra(p, 124, 236, { top: '#d9a13f', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'cap', arms: m.energy > 0.6 ? 'one' : 'glass', shade: sh }, m.t + 1, 0.4 * m.energy);
        paint(p, box(46, 206, 68, 6), ramp(t(hex('#e8ecf2'))), { sh: 2, hi: 1 });
        p.rect(78, 212, 5, 34, t(hex('#b9bfd0')));
        p.rect(68, 245, 25, 3, t(hex('#8a90a4')));
        paint(p, blob([[54, 206], [55, 200], [68, 200], [69, 206]]), ramp(t(hex('#c98a4a'))), { sh: 1 });
        p.rect(55, 203, 14, 1, t(hex('#6fae5a')));
        p.rect(92, 197, 7, 9, [250, 246, 240]);
        steam(p, 95, 195, m, 0.35);
    });
    // The jukebox: bubbles up its tubes, a colour for every beat.
    c.touch.push({ id: 'jukebox', kind: 'poke', x: 396, y: 126, w: 62, h: 116 });
    c.lights.push({ x: 427, y: 190, rx: 110, ry: 90, col: [255, 150, 90], a: isDark(time) ? 0.9 : 0.25 });
    const body = blob([[398, 240], [398, 160], [406, 138], [427, 128], [448, 138], [456, 160], [456, 240]]);
    paint(fg, body, ramp('#b8343f'), { sh: 5, hi: 2 });
    c.live.push((p, m) => {
        const beat = Math.floor(m.t) + (m.since('jukebox') < 3 ? Math.floor(m.clock * 8) : 0);
        const cols = [[255, 226, 120], [255, 120, 180], [110, 240, 230], [170, 140, 255]];
        const arch = blob([[404, 236], [404, 162], [411, 144], [427, 135], [443, 144], [450, 162], [450, 236]]);
        for (let j = arch.y; j < arch.y + arch.h; j++)
            for (let i = arch.x; i < arch.x + arch.w; i++)
                if (arch.has(i, j) && !(arch.has(i - 5, j) && arch.has(i + 5, j) && arch.has(i, j - 5)))
                    p.set(i, j, mix(cols[mod(beat + Math.floor(j / 14), 4)], [255, 255, 255], 0.25 * m.pulse));
        for (let k = 0; k < 12; k++)
            for (const x of [406, 447])
                p.rect(x, 236 - mod(k * 9 + m.clock * 14 + m.ran.mids * 14, 78), 2, 2, [255, 255, 255], 0.8);
        p.rect(411, 158, 33, 22, hex('#33202c'));
        paint(p, ell(427, 170, 11, 5), ramp('#2a2434'), { sh: 0, hi: 1 });
        p.rect(425, 170, 5, 1, pal.accent);
        p.set(427 + Math.cos(m.t * 1.6) * 8, 170 + Math.sin(m.t * 1.6) * 3, [240, 236, 250]);
        p.rect(411, 184, 33, 14, [246, 234, 200]);
        for (let r = 0; r < 3; r++)
            for (let q = 0; q < 2; q++)
                p.rect(413 + q * 16, 186 + r * 4, 13, 2, [170, 90, 90]);
        for (let y = 204; y < 232; y += 4)
            p.rect(412, y, 31, 2, hex('#e3ab3a'));
        glowAt(p, 427, 186, 60, 66, cols[mod(beat, 4)], (isDark(time) ? 0.32 : 0.12) + 0.2 * m.pulse);
    });
    for (let x = 520; x < R; x += 64)
        paint(fg, blob([[x, 236], [x, 172], [x + 40, 172], [x + 40, 236]]), ramp(pal.primary), { sh: 4, hi: 2 });
    if (time === 'night')
        cat(c, 'diner-cat', 392, 252, hex('#d98a4a'), -1);
}
