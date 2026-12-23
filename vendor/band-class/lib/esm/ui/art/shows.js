/** Band Class art — places for a crowd: the concert stage, the arcade, the festival, the fairground, and a station in space. */
import { hex, mix, rng } from '../pixel';
import { beam, bayer, vivid } from './canvas';
import { laid, INK, blob, boards, box, ell, extra, flat, floor3d, glowAt, limb, mod, motes, paint, poly, ramp, screen, shadow } from './stage';
import { bigText, daylight, hills, isDark, sky } from './scenery';
import { balloon, clouds, dye, leafy, tones } from './land';
const tintOf = (c) => (v) => v.map((q, i) => (q * Math.min(255, c.figure.ambient[i])) / 255);
const DECK = {
    dawn: ['#8a80aa', '#d09ab0', '#ffd8bc'], day: ['#a8b8cc', '#dfe6ec', '#ffffff'], dusk: ['#7a4478', '#d0607c', '#ffb87a'], night: ['#12153a', '#20244e', '#363a70'],
};
const TOPS = ['#e2657a', '#5a9ad0', '#f0c653', '#7a4fd0', '#3fae7a', '#e8e2f0', '#e27a3a', '#d8344e'];
const SKINS = ['#f0c8a8', '#8d5636', '#d9a07a', '#5e3a26', '#b97a52'];
const HAIRS = ['#2b2333', '#c8662c', '#e0bd6a', '#4a2f22', '#ec7fb2'];
const someone = (q, arms, shade) => ({
    top: TOPS[q % 8], bottom: q % 3 ? '#4a4e70' : '#6a5a8a', skin: SKINS[q % 5], hair: HAIRS[(q * 3) % 5], hairStyle: ['short', 'long', 'bun', 'cap'][q % 4], arms, shade,
});
/** A front row of heads and hands, dark, rim-lit in `cols`. */
function frontRow(c, cols, y0, clear = 46) {
    c.front.push((p, m) => {
        for (let q = 0, x0 = c.L + 12; x0 < c.R + 10; q++, x0 += 33) {
            const x = Math.round(x0 + ((q * 13) % 9));
            if (Math.abs(x - 240) < clear)
                continue;
            const bob = m.on ? Math.round(Math.max(0, 1 - mod(m.t + (q % 2) * 0.08, 1) * 1.7) * 4 * m.energy) : 0;
            const y = y0 + bob + (q % 3) * 3;
            const body = blob([[x - 17, c.B + 6], [x - 14, y + 11], [x - 5, y + 7], [x + 5, y + 7], [x + 14, y + 11], [x + 17, c.B + 6]]).or(ell(x, y - 3, 9, 9));
            const hair = q % 3 === 0 ? body.or(ell(x, y - 14, 5, 4)) : q % 3 === 1 ? body.or(ell(x, y - 4, 13, 12)) : body;
            const up = m.energy > 0.45 && q % 2 === 0;
            const s = up ? hair.or(limb([[x + 11, y + 10], [x + 15, y - 8], [x + 12 + Math.cos(Math.PI * m.t) * 4, y - 26 + bob]], [3.4, 2.8, 2.8])) : hair;
            flat(p, s, [24, 16, 42]);
            for (let j = s.y; j < s.y + s.h; j++)
                for (let i = s.x; i < s.x + s.w; i++)
                    if (s.has(i, j) && !s.has(i, j - 1))
                        screen(p, i, j, cols[q % cols.length], 0.7);
            // Phones held up in the quiet parts.
            if (m.on && m.energy < 0.4 && q % 3 === 0) {
                p.rect(x + 10, y - 20, 6, 9, [40, 36, 60]);
                p.rect(x + 11, y - 19, 4, 7, [170, 210, 255]);
                glowAt(p, x + 13, y - 16, 12, 12, [170, 210, 255], 0.5);
            }
        }
    });
}
export function stage(c) {
    const { fg, L, R, T, B, pal, time } = c;
    // A theatre has no windows: by day it's a rehearsal under work lights; at night, the show.
    const amb = { dawn: [120, 100, 122], day: [206, 192, 186], dusk: [104, 84, 122], night: [64, 48, 88] };
    c.ambient = amb[time];
    c.dark = true;
    const showOn = c.is('stage-lights', time !== 'day' && time !== 'dawn');
    c.figure = { ambient: showOn ? [236, 214, 226] : [232, 220, 214], rim: { col: showOn ? vivid(pal.accent, 0.68) : [255, 244, 224], a: showOn ? 0.8 : 0.4, side: 1 } };
    c.floor = [[172, 262], [404, 262], [112, 270], [356, 270]];
    c.wall = [[200, 60], [280, 60]];
    const neon = [vivid(pal.accent), vivid(pal.primary), vivid(pal.secondary), [255, 220, 150]];
    // The back wall: brick and a painted flat, a scaffold of lights.
    fg.rect(L, T, R - L, 222 - T, hex('#3f3550'));
    for (let y = Math.floor(T / 8) * 8, row = 0; y < 214; y += 8, row++)
        for (let x = Math.floor(L / 18) * 18 - (row % 2) * 9; x < R; x += 18)
            paint(fg, box(x, y, 17, 7), ramp((x / 9 + row * 3) % 5 < 1 ? '#5a4a66' : '#4d4060'), { sh: 1, hi: 1, line: false });
    // Drapes, tab after tab.
    const vel = ramp(mix(hex('#a8283c'), pal.primary, 0.2));
    const drape = (x, w, y1, amp) => {
        for (let i = 0; i < w; i++) {
            const f = Math.sin((x + i) * 0.52) + 0.4 * Math.sin((x + i) * 0.21);
            const col = f > 0.8 ? vel[3] : f > -0.2 ? vel[2] : f > -0.9 ? vel[1] : vel[0];
            fg.rect(x + i, T, 1, y1 - T + Math.round(Math.sin((x + i) * 0.26) * amp), col);
        }
    };
    drape(L, 84 - L, 226, 1);
    drape(396, R - 396, 226, 1);
    c.touch.push({ id: 'curtain', kind: 'poke', x: L, y: 40, w: 84 - L, h: 160 });
    for (const x of [80, 393]) {
        paint(fg, box(x, 126, 9, 7), ramp('#e3ab3a'), { sh: 1, hi: 1 });
        for (let k = 0; k < 5; k++)
            fg.rect(x + 1 + k * 2, 133, 1, 9 + (k % 2) * 3, hex('#e3ab3a'));
    }
    // A painted cloth behind: a sunburst in the student's colours, their name in lights.
    const cloth = box(112, 54, 256, 122);
    paint(fg, cloth, ramp(mix(pal.primary, hex('#2f2a4a'), 0.35)), { sh: 2, hi: 1 });
    const cr = ramp(mix(pal.primary, hex('#2f2a4a'), 0.35));
    for (let y = 57; y < 173; y++)
        for (let x = 115; x < 365; x++) {
            const a = Math.atan2(176 - y, x - 240);
            const d = Math.hypot(x - 240, 176 - y);
            if (d < 34)
                fg.set(x, y, d > 30 ? cr[0] : hex('#ffd36a'));
            else if (Math.floor((a / Math.PI) * 17) % 2)
                fg.set(x, y, cr[3]);
            if (d > 58 && d < 62)
                fg.set(x, y, pal.accent);
        }
    // The proscenium: gilt, with bulbs that chase.
    const gilt = ramp('#c9963e');
    paint(fg, box(L - 2, 28, R - L + 4, 12), gilt, { sh: 3, hi: 2 });
    for (let x = Math.floor(L / 24) * 24; x < R; x += 24)
        paint(fg, blob([[x, 40], [x + 3, 30], [x + 12, 27], [x + 21, 30], [x + 24, 40], [x + 12, 47]]), gilt, { sh: 2, hi: 1 });
    drape(L, R - L, 27, 0);
    for (let x = Math.floor(L / 40) * 40; x < R; x += 40)
        paint(fg, blob([[x, 24], [x + 40, 24], [x + 36, 36], [x + 20, 44], [x + 4, 36]]), vel, { sh: 3, hi: 1 });
    c.live.push((p, m) => {
        for (let x = Math.floor(L / 12) * 12, k = 0; x < R; x += 12, k++) {
            const on = showOn && (m.on ? mod(k - Math.floor(m.t * 2), 3) === 0 : mod(k - Math.floor(m.clock * 2), 4) === 0);
            p.rect(x + 5, 33, 3, 3, on ? [255, 248, 214] : [170, 130, 80]);
            if (on)
                glowAt(p, x + 6, 34, 9, 9, [255, 220, 140], 0.7);
        }
    });
    // The kit on risers behind: drums, keys, backing band; amps stacked either side.
    boards(c, 214, 142, hex('#8a5f48'), 14);
    paint(fg, box(150, 190, 180, 30), ramp('#4a4060'), { sh: 4, hi: 2 });
    for (let x = 156; x < 326; x += 12)
        fg.rect(x, 196, 1, 22, hex('#3a3250'));
    const t = tintOf(c);
    c.live.push((p, m) => {
        const shade = { ambient: showOn ? [150, 128, 176] : [220, 208, 204], rim: neon[mod(Math.floor(m.t), 3)], a: showOn ? 0.75 : 0.25, side: 1 };
        const amp = 0.2 + 0.8 * m.energy;
        if (time !== 'dawn') {
            extra(p, 178, 196, { ...someone(3, m.energy > 0.7 ? 'one' : 'glass', shade) }, m.t, amp);
            extra(p, 240, 184, { ...someone(6, 'up', shade), arms: m.on && mod(m.t, 1) < 0.5 ? 'up' : 'glass' }, m.t, amp);
            extra(p, 302, 196, { ...someone(1, 'glass', shade) }, m.t + 1, amp);
        }
        // Drums and keys in front of them.
        const d = ramp(t(pal.accent));
        paint(p, ell(240, 180, 12), d, { sh: 2, hi: 1 });
        paint(p, ell(240, 180, 9), ramp(t(hex('#f0e6d6'))), { sh: 1, hi: 0 });
        if (m.pulse > 0.5)
            flat(p, ell(240, 180, 6), [255, 250, 236]);
        for (const [x, r] of [[222, 8], [259, 9]])
            paint(p, box(x - r, 170, r * 2, 14), d, { sh: 2, hi: 1 });
        for (const [x, k] of [[214, 1], [268, -1]]) {
            p.line(x, 156, x, 188, t(hex('#b9bfd0')));
            paint(p, poly([[x - 10, 156 - k * 3 * m.pulse], [x, 154], [x + 10, 156 + k * 3 * m.pulse], [x, 158]]), ramp(t(hex('#e3ab3a'))), { sh: 0, hi: 1 });
        }
        paint(p, box(156, 172, 44, 8), ramp(t(hex('#4a4460'))), { sh: 1, hi: 1 });
        p.rect(158, 173, 40, 3, t([246, 242, 232]));
        for (let k = 0; k < 13; k++)
            p.rect(160 + k * 3, 173, 1, 2, INK);
        for (const x of [162, 192])
            p.line(x, 180, x + 2, 191, INK);
        paint(p, limb([[290, 176], [316, 166]], [2, 1.5]), ramp(t(hex('#6a4030'))), { sh: 0 });
        paint(p, blob([[282, 184], [284, 172], [294, 172], [298, 180], [292, 186]]), ramp(t(pal.secondary)), { sh: 2, hi: 1 });
    });
    for (const x of [96, 344])
        for (const [k, y] of [[0, 178], [1, 146], [2, 120]]) {
            const h = k === 2 ? 26 : 32;
            paint(fg, box(x, y, 40, h), ramp('#3b3448'), { sh: 3, hi: 1 });
            fg.rect(x + 3, y + 3, 34, h - 6, hex('#241e34'));
            c.live.push((p, m) => {
                for (const u of k === 2 ? [10, 30] : [12, 29]) {
                    const r = k === 2 ? 6 : 8;
                    paint(p, ell(x + u, y + h / 2, r), ramp(t(hex('#6a6284'))), { sh: 2, hi: 1 });
                    flat(p, ell(x + u, y + h / 2, 2 + Math.round((r - 4) * m.bass * (0.4 + 0.6 * m.pulse))), mix(t(hex('#3a3350')), pal.accent, 0.3 * m.pulse));
                }
            });
        }
    // The rig: a truss with moving heads, washes, and a followspot on the student.
    c.touch.push({ id: 'stage-lights', kind: 'flip', x: 90, y: 40, w: 300, h: 24 });
    fg.rect(84, 48, 312, 2, hex('#a9a4c0'));
    fg.rect(84, 56, 312, 2, hex('#7d7896'));
    for (let x = 84; x < 394; x += 9)
        fg.line(x, 50, x + 9, 56, hex('#8f8aa8'));
    c.live.push((p, m) => {
        const s = showOn ? (m.on ? 0.35 + 0.65 * m.energy : 0.3) : 0;
        [104, 146, 188, 292, 334, 376].forEach((x, q) => {
            const swing = Math.sin((Math.PI * m.t) / 2 + q * 1.1) * (0.3 + 0.3 * m.energy) + (240 - x) / 380;
            const col = neon[mod(q + Math.floor(m.t), 4)];
            if (s) {
                const ex = x + Math.sin(swing) * 260;
                const w = 22 + 10 * m.bass;
                beam(p, [[x - 2, 66], [x + 2, 66], [ex + w, 292], [ex - w, 292]], col, (0.22 + 0.26 * m.pulse) * s, 0.7);
            }
            paint(p, blob([[x - 5, 59], [x + 5, 59], [x + 5 + swing * 6, 69], [x - 5 + swing * 6, 69]]), ramp(t(hex('#4a4460'))), { sh: 2, hi: 1 });
            if (s) {
                flat(p, ell(Math.round(x + swing * 6), 69, 3, 2), mix(col, [255, 255, 255], 0.6));
                glowAt(p, x + swing * 6, 70, 17, 14, col, 0.8 * s);
            }
        });
        // Backlight fans on the loud parts, pyro at the very top.
        if (s && m.energy > 0.6)
            for (let q = 0; q < 14; q++) {
                const g = Math.PI + (q / 13) * Math.PI;
                const a = (m.energy - 0.6) * 1.5 * (0.3 + 0.7 * m.pulse);
                for (let d = 30; d < 170; d++)
                    screen(p, 240 + Math.cos(g + 0.1 * Math.sin(m.t)) * d, 178 + Math.sin(g) * d, neon[q % 3], a * (1 - d / 180));
            }
        if (s && m.energy > 0.82)
            for (const x of [128, 352])
                for (let k = -4; k <= 4; k++) {
                    const hh = (46 - Math.abs(k) * 8) * m.pulse;
                    for (let j = 0; j < hh; j++)
                        p.set(x + k + Math.sin(j * 0.4 + m.clock * 20) * 1.5, 214 - j, j < hh * 0.4 ? [255, 250, 200] : j < hh * 0.75 ? [255, 180, 70] : [240, 90, 50]);
                }
    });
    if (showOn) {
        c.lights.push({ x: 240, y: 262, rx: 120, ry: 70, col: [255, 240, 214], a: 1.5 }, { x: 240, y: 110, rx: 230, ry: 130, col: vivid(pal.accent, 0.7), a: 0.9 });
        c.live.push((p, m) => {
            beam(p, [[236, T], [244, T], [292, 286], [188, 286]], [255, 244, 220], 0.24 + 0.08 * m.pulse, 0.25);
            for (let i = -52; i <= 52; i++)
                for (let j = -9; j <= 9; j++)
                    if ((i / 52) ** 2 + (j / 9) ** 2 < 1 && bayer(i + 80, j + 80) < 0.5)
                        screen(p, 240 + i, 280 + j, [255, 244, 220], 0.3);
            motes(p, 190, 40, 100, 220, 26, m.clock, [255, 244, 220], 0.8, 3);
        });
    }
    else {
        c.lights.push({ x: 240, y: 150, rx: 300, ry: 190, col: [255, 240, 214], a: 0.4 });
        // A ghost light at dawn; a ladder, cases and a stagehand by day.
        c.live.push((p, m) => {
            if (time === 'dawn') {
                p.rect(338, 216, 2, 42, t(hex('#8a84a0')));
                p.rect(331, 257, 16, 3, t(hex('#8a84a0')));
                paint(p, ell(339, 212, 4, 5), ramp([255, 244, 200]), { sh: 0, hi: 0 });
                glowAt(p, 339, 212, 90, 70, [255, 226, 160], 0.75);
            }
            else {
                extra(p, 366, 246, { top: '#3a3448', skin: '#b97a52', hair: '#2b2333', hairStyle: 'cap', arms: 'mop', shade: { ambient: c.figure.ambient, rim: [255, 244, 224], a: 0.2, side: 1 } }, m.t, 0.4 * m.energy);
                for (const [x, y, w, h] of [[84, 228, 40, 24], [92, 212, 28, 17]]) {
                    paint(p, box(x, y, w, h), ramp(t(hex('#5a5474'))), { sh: 3, hi: 2 });
                    for (const i of [1, w - 4])
                        for (const j of [1, h - 4])
                            p.rect(x + i, y + j, 3, 3, t([214, 218, 236]));
                }
            }
        });
    }
    // Wedges, setlist, tape crosses, footlights; the crowd out front.
    for (const x of [148, 316]) {
        paint(fg, poly([[x - 17, 288], [x - 12, 272], [x + 14, 272], [x + 18, 288]]), ramp('#443c58'), { sh: 3, hi: 1 });
        fg.rect(x - 9, 277, 20, 8, hex('#241e34'));
    }
    paint(fg, poly([[196, 285], [207, 283], [209, 293], [198, 295]]), ramp('#f4efe2'), { sh: 0, hi: 0 });
    for (let k = 0; k < 4; k++)
        fg.line(199, 286 + k * 2, 206, 285 + k * 2, [120, 110, 130]);
    if (B > 292) {
        paint(fg, box(L - 2, 293, R - L + 4, 5), ramp('#6a4a3a'), { sh: 1, hi: 1 });
        fg.rect(L, 298, R - L, B - 298, hex('#1c1630'));
    }
    if (time === 'night' || time === 'dusk')
        frontRow(c, neon, Math.max(286, B - 22));
}
export function arcade(c) {
    const { fg, L, R, T, pal, time } = c;
    const amb = { dawn: [118, 104, 146], day: [196, 184, 206], dusk: [100, 86, 142], night: [76, 62, 122] };
    c.ambient = amb[time];
    c.dark = true;
    c.figure = { ambient: time === 'day' ? [246, 238, 246] : [212, 194, 234], rim: { col: [90, 240, 230], a: 0.7, side: 1 } };
    c.floor = [[172, 268], [404, 274], [112, 292], [370, 292]];
    c.wall = [[150, 26], [330, 26]];
    const neon = [hex('#ff5fa2'), hex('#5ff2e6'), vivid(pal.accent), hex('#f2e65f')];
    const wall = ramp('#3f3266');
    fg.rect(L, T, R - L, 216 - T, wall[2]);
    // Big shapes painted on the wall, 1988 style.
    const q = rng(12);
    for (let k = 0; k < Math.round((R - L) / 13); k++) {
        const x = L + q() * (R - L);
        const y = T + q() * (120 - T);
        const col = mix(wall[2], neon[k % 4], 0.35);
        if (k % 4 === 0)
            for (let i = 0; i < 24; i++)
                fg.rect(x + i, y + Math.abs((i % 12) - 6), 2, 3, col);
        else if (k % 4 === 1)
            paint(fg, poly([[x, y + 14], [x + 8, y], [x + 16, y + 14]]), ramp(col), { sh: 2, hi: 0, line: false });
        else if (k % 4 === 2)
            paint(fg, ell(Math.round(x), Math.round(y), 6), ramp(col), { sh: 2, hi: 0, line: false });
        else
            fg.rect(x, y, 18, 4, col);
    }
    // ARCADE, letter by letter.
    c.touch.push({ id: 'arcade-sign', kind: 'flip', x: 156, y: 12, w: 170, h: 38 });
    const signed = c.is('arcade-sign');
    c.live.push((p, m) => {
        'ARCADE'.split('').forEach((ch, k) => {
            const on = signed && (!m.on || mod(Math.floor(m.t) - k, 6) !== 0);
            const col = neon[k % 4];
            bigText(p, 162 + k * 27, 18, ch, on ? mix(col, [255, 255, 255], 0.25 + 0.4 * m.pulse) : mix(wall[1], col, 0.3), 6);
            if (on)
                glowAt(p, 171 + k * 27, 33, 28, 28, col, 0.4 + 0.25 * m.pulse);
        });
    });
    if (signed)
        c.lights.push({ x: 240, y: 60, rx: 200, ry: 120, col: [255, 110, 200], a: 0.6 });
    // Cabinets in a row, every one running its own game, with people at some.
    const xs = [14, 66, 118, 318, 370, 422];
    for (let x = -38; x > L - 50; x -= 52)
        xs.push(x);
    for (let x = 474; x < R; x += 52)
        xs.push(x);
    const NAMES = ['INVADE', 'MAZE', 'TENNIS', 'RACER', 'BLOX', 'SNAKE'];
    xs.forEach((x, k) => {
        const col = ramp([pal.primary, hex('#3f6fd0'), pal.accent, hex('#3fae8a'), pal.secondary, hex('#a04fd0')][mod(k, 6)]);
        paint(fg, poly([[x, 218], [x, 98], [x + 6, 86], [x + 42, 86], [x + 48, 98], [x + 48, 218]]), col, { sh: 5, hi: 2 });
        paint(fg, box(x + 4, 90, 40, 15), ramp('#2a2438'), { sh: 0, hi: 1 });
        fg.rect(x + 5, 110, 38, 34, hex('#17131f'));
        paint(fg, poly([[x + 2, 148], [x + 46, 148], [x + 50, 162], [x - 2, 162]]), ramp('#3a3350'), { sh: 1, hi: 1 });
        fg.rect(x + 13, 142, 2, 10, INK);
        paint(fg, ell(x + 14, 143, 3), ramp('#e2574c'), { sh: 1, hi: 1 });
        for (let b = 0; b < 3; b++)
            paint(fg, ell(x + 25 + b * 7, 154 - (b % 2) * 2, 2), ramp(neon[(b + k) % 4]), { sh: 0, hi: 1 });
        paint(fg, box(x + 14, 170, 20, 26), ramp('#2a2438'), { sh: 1, hi: 1 });
        for (const u of [18, 27]) {
            fg.rect(x + u, 176, 3, 6, hex('#e8a13a'));
            fg.rect(x + u, 186, 3, 2, INK);
        }
        for (let s = 0; s < 4; s++)
            fg.rect(x + 3 + s * 2, 200 - s * 14, 3, 12, neon[(s + k) % 4], 0.8);
        c.touch.push({ id: `game-${k}`, kind: 'poke', x, y: 86, w: 48, h: 130 });
        c.lights.push({ x: x + 24, y: 200, rx: 60, ry: 60, col: neon[k % 4], a: 0.45 });
        c.live.push((p, m) => {
            const win = m.since(`game-${k}`) < 2.4;
            p.rect(x + 5, 91, 38, 13, mix(neon[k % 4], [255, 255, 255], 0.15 + 0.4 * m.pulse));
            const nm = NAMES[mod(k, 6)];
            p.text(x + 24 - nm.length * 2, 95, nm, [40, 24, 56]);
            const sx = x + 7;
            const sy = 112;
            const at = (i, j, w, h, cl) => p.rect(sx + i, sy + j, w, h, cl);
            const n = Math.floor(m.t * 2);
            p.rect(sx, sy, 34, 30, [16, 14, 34]);
            if (win) {
                if (Math.floor(m.clock * 6) % 2)
                    p.rect(sx, sy, 34, 30, neon[Math.floor(m.clock * 6) % 4]);
                p.text(sx + 9, sy + 7, 'HIGH', [255, 255, 255]);
                p.text(sx + 7, sy + 16, 'SCORE', [255, 255, 255]);
            }
            else
                switch (mod(k, 6)) {
                    case 0:
                        for (let r = 0; r < 3; r++)
                            for (let i = 0; i < 5; i++) {
                                const u = 2 + i * 6 + (Math.floor(n / 2) % 4);
                                at(u, 3 + r * 6, 4, 3, neon[r]);
                                at(u + (n % 2 ? 0 : 1), 6 + r * 6, 1, 1, neon[r]);
                                at(u + (n % 2 ? 3 : 2), 6 + r * 6, 1, 1, neon[r]);
                            }
                        // The ship goes back and forth.
                        at(6 + 22 - Math.abs(mod(m.t * 5, 44) - 22), 27, 5, 2, [255, 255, 255]);
                        at(8 + 22 - Math.abs(mod(m.t * 5, 44) - 22), 24 - mod(m.clock * 30, 22), 1, 3, [255, 240, 120]);
                        break;
                    case 1: {
                        for (let i = 0; i < 34; i += 6)
                            for (let j = 0; j < 30; j += 6)
                                if ((i * 5 + j * 3) % 4)
                                    at(i + 1, j + 1, 4, 1, [70, 90, 220]);
                        const a = mod(m.t * 5, 84);
                        const [i, j] = a < 28 ? [a, 4] : a < 42 ? [28, 4 + a - 28] : a < 70 ? [70 - a, 18] : [0, 88 - a];
                        at(i + 2, j, 5, 5, [255, 220, 60]);
                        if (n % 2)
                            at(i + 5, j + 2, 2, 1, [16, 14, 34]);
                        const g = mod(a - 12, 84);
                        const [i2, j2] = g < 28 ? [g, 4] : g < 42 ? [28, 4 + g - 28] : g < 70 ? [70 - g, 18] : [0, 88 - g];
                        at(i2 + 2, j2, 5, 5, [255, 100, 120]);
                        break;
                    }
                    case 2: {
                        // The ball meets a bat on every beat.
                        const u = Math.abs(mod(m.t, 2) - 1);
                        const by = 14 + 9 * Math.sin(m.t * 1.3);
                        at(16, 0, 1, 30, [70, 70, 110]);
                        at(1, by - 3, 2, 8, [255, 255, 255]);
                        at(31, by - 3, 2, 8, [255, 255, 255]);
                        at(3 + u * 26, by, 2, 2, [255, 240, 120]);
                        break;
                    }
                    case 3:
                        at(0, 0, 34, 12, [250, 120, 140]);
                        at(12, 5, 10, 7, [255, 226, 120]);
                        for (let j = 12; j < 30; j++) {
                            const w = 2 + (j - 12) * 0.9;
                            const bend = Math.sin(m.t * 0.7) * (30 - j) * 0.3;
                            at(0, j, 34, 1, (j + n) % 4 < 2 ? [60, 150, 90] : [50, 130, 80]);
                            at(17 - w + bend, j, w * 2, 1, [80, 76, 100]);
                            if ((j + n * 2) % 6 < 3)
                                at(17 + bend, j, 1, 1, [255, 255, 255]);
                        }
                        at(14 + Math.sin(m.t) * 4, 24, 7, 4, pal.accent);
                        break;
                    case 4:
                        for (let i = 0; i < 8; i++)
                            for (let j = 0; j < ((i * 5) % 4) + 1; j++)
                                at(1 + i * 4, 26 - j * 4, 3, 3, neon[(i + j) % 4]);
                        for (const [i, j] of [[0, 0], [1, 0], [2, 0], [1, 1]])
                            at(9 + i * 4, mod(Math.floor(m.t * 2) * 3, 16) + j * 4, 3, 3, [255, 160, 60]);
                        break;
                    default:
                        for (let s = 0; s < 14; s++) {
                            const a = m.t * 2 - s * 0.32;
                            at(16 + Math.sin(a) * 12, 14 + Math.sin(a * 1.7) * 11, 2, 2, s ? [110, 240, 130] : [220, 255, 220]);
                        }
                        at(8 + ((n >> 3) * 7) % 20, 6 + ((n >> 3) * 5) % 18, 2, 2, [255, 80, 90]);
                }
            glowAt(p, x + 24, 126, 38, 34, neon[k % 4], 0.22 + 0.1 * m.highs);
        });
    });
    // Between them: a prize counter by the door, a claw machine in the middle.
    c.touch.push({ id: 'claw', kind: 'poke', x: 190, y: 70, w: 100, h: 140 });
    paint(fg, box(192, 66, 96, 152), ramp(vivid(pal.primary, 0.55)), { sh: 5, hi: 2 });
    paint(fg, box(196, 58, 88, 14), ramp(vivid(pal.accent, 0.6)), { sh: 2, hi: 2 });
    bigText(fg, 208, 60, 'PRIZES', hex('#fff6da'), 2);
    c.lights.push({ x: 240, y: 130, rx: 110, ry: 110, col: [255, 240, 230], a: 0.8 });
    c.live.push((p, m) => {
        p.rect(200, 78, 80, 84, [66, 54, 110]);
        for (let j = 78; j < 162; j += 6)
            p.rect(200, j, 80, 1, [84, 70, 134]);
        // Soft toys, and the claw going for one.
        const s = m.since('claw');
        const toys = [[210, 156, '#f2a7c3'], [224, 158, '#7fc4e0'], [238, 155, '#f0c653'], [252, 158, '#a98ae0'], [268, 156, '#8fd6a0'], [217, 146, '#e8875a'], [246, 146, '#f4efe6'], [260, 147, '#e2657a']];
        // Over to it, down, up, across, let go; then back to drifting.
        const drift = 240 + Math.sin(m.clock * 0.6) * 26;
        const going = s < 6 ? Math.min(1, s / 0.6, (6 - s) / 0.7) : 0;
        const got = s > 1.6 && s < 4.4;
        const cx = drift + (246 + Math.max(0, Math.min(1, (s - 3) / 1.4)) * 24 - drift) * going;
        const cy = 94 + (s < 3 ? 38 * Math.sin((s / 3) * Math.PI) : 0);
        toys.forEach(([x, y, col], i) => {
            const held = s > 1.6 && s < 6 && i === 6;
            const [a, b] = held ? (got ? [cx, cy + 15] : [270, 109 + (s - 4.4) * 65]) : [x, y - (m.on && mod(Math.floor(m.t) + i, 2) ? m.pulse * 1.5 : 0)];
            if (b > 162)
                return;
            const r = ramp(hex(col));
            for (const e of [-5, 5])
                paint(p, ell(Math.round(a + e), Math.round(b - 7), 3), r, { sh: 0, hi: 0 });
            paint(p, ell(Math.round(a), Math.round(b), 8, 7), r, { sh: 2, hi: 1 });
            for (const e of [-3, 3])
                p.rect(a + e, b - 2, 1, 2, INK);
            p.rect(a - 1, b + 1, 3, 1, INK);
        });
        p.rect(200, 84, 80, 2, [214, 216, 232]);
        p.line(cx, 86, cx, cy, [214, 216, 232]);
        paint(p, box(Math.round(cx) - 4, Math.round(cy), 9, 5), ramp('#c9ced8'), { sh: 1, hi: 1 });
        for (const e of [-1, 1]) {
            p.line(cx + e * 4, cy + 5, cx + e * (got ? 5 : 8), cy + 9, [214, 216, 232]);
            p.line(cx + e * (got ? 5 : 8), cy + 9, cx + e * (got ? 3 : 6), cy + 13, [214, 216, 232]);
        }
        for (const [x, w] of [[206, 9], [221, 3]])
            for (let y = 78; y < 162; y++)
                p.rect(x + (162 - y) * 0.22, y, w, 1, [255, 255, 255], 0.09);
        for (let k = 0; k < 20; k++) {
            const on = mod(k - Math.floor(m.t * 2), 4) === 0;
            const [x, y] = k < 10 ? [197, 76 + k * 9] : [282, 76 + (k - 10) * 9];
            p.rect(x, y, 2, 3, on ? [255, 250, 200] : [170, 110, 120]);
        }
    });
    paint(fg, box(198, 168, 84, 18), ramp('#3a3350'), { sh: 1, hi: 1 });
    paint(fg, ell(214, 175, 4), ramp('#e2574c'), { sh: 1, hi: 1 });
    paint(fg, box(226, 171, 20, 10), ramp('#f0c653'), { sh: 1, hi: 1 });
    paint(fg, box(252, 190, 26, 20), ramp('#2a2438'), { sh: 1, hi: 0 });
    // Carpet with a galaxy print, glowing under the UV.
    floor3d(c, fg, 216, 138, (u, v) => (mod(u, 60) < 1.2 ? hex('#2c2a5c') : hex('#34306a')));
    const f = rng(c.seed + 31);
    const bits = Array.from({ length: Math.round((R - L) * 0.55) }, (_, k) => [L + f() * (R - L), 219 + f() ** 0.8 * (c.B - 222), k]);
    c.live.push((p, m) => {
        for (const [x, y, k] of bits) {
            const s = (y - 190) / 60;
            const col = neon[k % 4];
            const a = (time === 'day' ? 0.5 : 0.75) + (m.on && k % 2 === Math.floor(m.t) % 2 ? 0.25 * m.pulse : 0);
            if (k % 5 === 0)
                for (let i = 0; i < 9 * s; i++)
                    p.set(x + i, y + Math.sin(i * 0.9) * 1.6, col, a);
            else if (k % 5 === 1) {
                p.rect(x - 1, y, 3, 1, col, a);
                p.rect(x, y - 1, 1, 3, col, a);
            }
            else
                p.rect(x, y, Math.max(1, 2 * s), 1, col, a);
        }
    });
    c.live.push((p, m) => {
        const shade = { ambient: time === 'day' ? [224, 214, 226] : [136, 118, 178], rim: neon[1], a: 0.7, side: 1 };
        const here = { dawn: [1], day: [0, 2, 4], dusk: [0, 1, 3, 5], night: [0, 1, 2, 3, 4, 5] }[time];
        for (const k of here) {
            const x = [38, 90, 146, 338, 396, 448][k];
            shadow(p, x, 238, 10, 0.3);
            extra(p, x, 237 + (k % 2) * 4, someone(k + 2, m.energy > 0.7 && k % 2 ? 'up' : 'glass', shade), m.t + k * 0.5, 0.25 + 0.75 * m.energy);
        }
    });
    if (time === 'dawn')
        c.live.push((p) => {
            p.rect(388, 239, 22, 2, hex('#3a3350'));
            paint(p, poly([[384, 256], [394, 232], [404, 256]]), ramp('#f7d23c'), { sh: 2, hi: 1 });
        });
    for (let x = Math.floor(L / 80) * 80 + 40; x < R; x += 80)
        c.live.push((p, m) => {
            p.rect(x - 24, 4, 48, 3, mix(hex('#8a5aff'), [255, 255, 255], 0.2 + 0.3 * m.pulse));
            glowAt(p, x, 7, 52, 26, hex('#8a5aff'), 0.4);
        });
}
export function festival(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c);
    c.outdoors = true;
    c.floor = [[170, 270], [404, 268], [112, 272], [364, 270]];
    c.wall = [];
    const t = tintOf(c);
    const far = hex(h.far);
    const dark = isDark(time);
    sky(c, L, T, R - L, 176 - T, { sun: time === 'day' ? [70, 40] : [60, 128], r: 15, clouds: 0, arc: { top: 168 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.1 : 0.45, to: 150, low: time === 'dawn' || time === 'dusk', hole: time === 'day' ? { x: 70, y: 40, r: 15 } : { x: 60, y: 128, r: 21 } });
    hills(bg, L, R, 146, 206, 14, mix(hex('#5f9a5a'), far, time === 'day' ? 0.35 : 0.7), 5, h.side);
    hills(bg, L, R, 170, 220, 7, mix(hex('#6fae5a'), far, time === 'day' ? 0.12 : 0.55), 8, h.side);
    const neon = [vivid(pal.accent), vivid(pal.primary), vivid(pal.secondary), [255, 230, 150]];
    // Tents up the hill, a wheel turning beyond, a big top.
    for (let k = 0; k < Math.round((R - L) / 13); k++) {
        const x = L + ((k * 47) % (R - L));
        const y = 172 + ((k * 13) % 17);
        if (x > 118 && x < 362)
            continue;
        const s = 5 + (y - 170) * 0.28;
        paint(bg, poly([[x - s, y], [x, y - s * 1.1], [x + s * 1.2, y]]), ramp(t(hex(TOPS[k % 8]))), { sh: 2, hi: 1 });
        if (dark && k % 3 === 0)
            bg.rect(x - 1, y - 3, 3, 3, [255, 220, 140]);
    }
    c.liveBg.push((p, m) => {
        const a0 = m.roll * 0.1;
        const [cx, cy] = [438, 118];
        const st = t(hex('#e8e4ee'));
        p.line(cx, cy, cx - 14, 172, st);
        p.line(cx, cy, cx + 14, 172, st);
        for (let k = 0; k < 60; k++)
            p.set(cx + Math.cos(k * 0.105) * 32, cy + Math.sin(k * 0.105) * 32, st);
        for (let k = 0; k < 10; k++) {
            const a = a0 + (k / 10) * Math.PI * 2;
            const x = cx + Math.cos(a) * 32;
            const y = cy + Math.sin(a) * 32;
            p.line(cx, cy, x, y, st, 0.6);
            p.rect(x - 2, y, 5, 4, t(hex(TOPS[k % 8])));
            if (dark)
                glowAt(p, x, y + 1, 7, 7, mod(k + Math.floor(m.t), 2) ? neon[k % 3] : [255, 240, 190], 0.8);
        }
    });
    // The main stage: a great arch, a screen, line arrays, a DJ in the middle.
    const steel = ramp('#5a5474');
    paint(fg, blob([[112, 208], [108, 96], [132, 52], [184, 30], [240, 24], [296, 30], [348, 52], [372, 96], [368, 208]], 7), ramp(mix(pal.primary, hex('#3a3454'), 0.45)), { sh: 6, hi: 3 });
    const mouth = blob([[128, 208], [126, 104], [146, 66], [190, 47], [240, 42], [290, 47], [334, 66], [354, 104], [352, 208]], 7);
    flat(fg, mouth, hex('#1c1730'));
    for (let k = 0; k < 30; k++) {
        const a = Math.PI + (k / 29) * Math.PI;
        fg.rect(240 + Math.cos(a) * 122 - 1, 118 + Math.sin(a) * 84, 3, 3, hex('#8a7a9a'));
    }
    // The arch's bulbs and the sky beams go on and off with a touch.
    const showing = c.is('fest-lights');
    c.touch.push({ id: 'fest-lights', kind: 'flip', x: 118, y: 22, w: 244, h: 34 });
    c.touch.push({ id: 'fest-stage', kind: 'poke', x: 150, y: 60, w: 180, h: 110 });
    c.live.push((p, m) => {
        const n = Math.floor(m.t);
        // Bulbs round the arch.
        for (let k = 0; k < 30; k++) {
            const a = Math.PI + (k / 29) * Math.PI;
            if (showing && mod(k - n * 2, 3) === 0) {
                p.rect(240 + Math.cos(a) * 122 - 1, 118 + Math.sin(a) * 84, 3, 3, [255, 246, 204]);
                if (dark)
                    glowAt(p, 240 + Math.cos(a) * 122, 119 + Math.sin(a) * 84, 10, 10, neon[k % 4], 0.8);
            }
        }
        // The screen: shapes folding outward on the beat, a face-off of colours.
        for (let j = 0; j < 17; j++)
            for (let i = 0; i < 27; i++) {
                const x = 160 + i * 6;
                const y = 62 + j * 6;
                const d = Math.abs(i - 13) * 0.9 + Math.abs(j - 8);
                const r = Math.cos((d - mod(m.t, 1) * 5) * 1.1 + n);
                const v = m.on ? Math.max(0, r) * (0.35 + 0.65 * m.energy) : 0.3 + 0.2 * Math.sin(d - m.clock);
                let col = mix([34, 28, 56], neon[mod(n + (d > 7 ? 1 : 0), 3)], v);
                if (d < 2 + 3 * m.bass)
                    col = mix(neon[mod(n + 2, 3)], [255, 255, 255], 0.4 * m.pulse);
                if (m.since('fest-stage') < 1.5 && Math.abs(d - m.since('fest-stage') * 14) < 1.5)
                    col = [255, 255, 255];
                p.rect(x, y, 5, 5, col);
            }
        if (dark)
            glowAt(p, 240, 112, 170, 110, neon[mod(n, 3)], 0.16 + 0.22 * m.pulse);
        // Fires at the sides when it drops.
        if (m.energy > 0.7)
            for (const x of [142, 338])
                for (let k = -5; k <= 5; k++) {
                    const hh = (64 - Math.abs(k) * 9) * m.pulse * (0.7 + 0.3 * Math.sin(m.clock * 30 + k));
                    for (let q = 0; q < hh; q++)
                        p.set(x + k + Math.sin(q * 0.3 + m.clock * 18) * 2, 178 - q, q < hh * 0.35 ? [255, 250, 200] : q < hh * 0.7 ? [255, 184, 70] : [240, 96, 50]);
                }
        const shade = { ambient: dark ? [150, 128, 176] : h.fig, rim: neon[mod(n, 3)], a: 0.7, side: 1 };
        extra(p, 240, 184, { top: '#f4f0ea', skin: '#8d5636', hair: '#2b2333', hairStyle: 'cap', arms: m.energy > 0.6 ? 'up' : 'glass', shade }, m.t, 0.3 + 0.7 * m.energy);
        paint(p, box(206, 164, 68, 18), ramp(t(hex('#3a3454'))), { sh: 2, hi: 1 });
        p.rect(210, 168, 60, 10, mix(neon[mod(n + 1, 3)], [30, 24, 50], 0.35));
        for (let k = 0; k < 14; k++)
            p.rect(212 + k * 4, 177 - Math.round(8 * (k % 3 ? m.mids : m.bass) * (0.5 + 0.5 * Math.sin(k * 2 + m.t * 3))), 2, 1, [255, 255, 255]);
    });
    paint(fg, box(118, 180, 244, 28), steel, { sh: 5, hi: 2 });
    for (let x = 124; x < 358; x += 14)
        fg.rect(x, 186, 1, 20, steel[1]);
    bigText(fg, 176, 187, 'BAND CLASS FEST', hex('#f4ecdc'), 2);
    for (const x of [98, 368]) {
        for (let y = 58; y < 152; y += 13)
            paint(fg, blob([[x, y], [x + 16, y], [x + 17 - (y - 58) * 0.03, y + 12], [x + 1, y + 12]]), ramp('#3b3448'), { sh: 2, hi: 1 });
        fg.rect(x + 7, 30, 2, 28, INK);
        for (let y = 154; y < 206; y += 20)
            paint(fg, box(x - 6, y, 30, 19), ramp('#3b3448'), { sh: 2, hi: 1 });
        c.live.push((p, m) => {
            for (let y = 154; y < 200; y += 20)
                flat(p, ell(x + 9, y + 9, 3 + Math.round(3 * m.bass)), t(hex('#6a6284')));
        });
    }
    // Skytracker beams, and lasers on the night's loudest parts.
    c.liveBg.push((p, m) => {
        if (!showing)
            return;
        const s = (dark ? 1 : time === 'dawn' ? 0.35 : 0.12) * (m.on ? 0.3 + 0.7 * m.energy : 0.2);
        for (let k = 0; k < 6; k++) {
            const x = 130 + k * 44;
            const a = Math.sin((Math.PI * m.t) / 4 + k * 1.2) * 0.7;
            beam(p, [[x - 2, 60], [x + 2, 60], [x + Math.sin(a) * 260 + 16, 60 - Math.cos(a) * 230], [x + Math.sin(a) * 260 - 16, 60 - Math.cos(a) * 230]], neon[k % 4], (0.3 + 0.25 * m.pulse) * s, 0);
        }
    });
    c.live.push((p, m) => {
        if (!dark || !m.on || m.energy < 0.5)
            return;
        for (let q = 0; q < 12; q++) {
            const g = Math.PI * (0.06 + (q / 11) * 0.88) + 0.1 * Math.sin(m.t);
            for (let d = 20; d < 330; d++) {
                const x = 240 + Math.cos(g) * d;
                const y = 100 + Math.sin(g) * d * 0.62;
                if (y > B || x < L || x > R)
                    break;
                screen(p, x, y, q % 2 ? [90, 255, 170] : neon[0], (m.energy - 0.4) * (1 - d / 380) * (0.35 + 0.65 * m.pulse));
            }
        }
    });
    // Flags on tall poles; balloons let go over the crowd.
    const poles = [30, 74, 410, 456];
    for (let x = -20; x > L; x -= 50)
        poles.push(x);
    for (let x = 506; x < R; x += 50)
        poles.push(x);
    poles.forEach((x, k) => {
        fg.rect(x, 74 + (k % 2) * 16, 2, 150, hex('#d9d4e2'));
        c.live.push((p, m) => {
            const col = ramp(t([pal.accent, pal.primary, pal.secondary, hex('#f0c653')][k % 4]));
            const y = 74 + (k % 2) * 16;
            for (let i = 0; i < 30; i++) {
                const w = Math.sin(i * 0.32 - m.clock * 5 + k) * (1 + i * 0.09) + (m.on ? m.pulse * 2 : 0);
                const hh = 40 - i * 0.7;
                p.rect(x + 2 + i, y + w, 1, hh, Math.cos(i * 0.32 - m.clock * 5 + k) > 0.3 ? col[3] : Math.cos(i * 0.32 - m.clock * 5 + k) < -0.4 ? col[1] : col[2]);
                if (i > 9 && i < 19)
                    p.rect(x + 2 + i, y + w + hh * 0.35, 1, hh * 0.3, t([250, 246, 236]));
            }
        });
    });
    // The crowd: rows deep, jumping turn about.
    const g = ramp('#6fa552');
    for (let y = 206; y < B; y++)
        for (let x = L; x < R; x++)
            fg.set(x, y, bayer(x, y) < 0.22 ? g[3] : bayer(x + 1, y) < 0.14 ? g[1] : g[2]);
    c.live.push((p, m) => {
        const amp = m.on ? 0.25 + 0.75 * m.energy : 0;
        for (let r = 0; r < 3; r++) {
            const y = 216 + r * 9;
            const step = 13 + r * 3;
            for (let k = 0, x0 = L + (r % 2) * 7; x0 < R; k++, x0 += step) {
                const x = Math.round(x0 + ((k * 7) % 5));
                const j = m.on && (k + r) % 2 === Math.floor(m.t) % 2 ? Math.round(6 * m.pulse * amp) : 0;
                const s = 3 + r * 0.6;
                const shirt = t(mix(hex(TOPS[(k * 3 + r) % 8]), [30, 24, 50], dark ? 0.35 : 0.1));
                const skin = t(mix(hex(SKINS[(k * 2 + r) % 5]), [30, 24, 50], dark ? 0.25 : 0));
                p.rect(x - s, y - j, s * 2 + 1, 12, shirt);
                flat(p, ell(x, y - 5 - j, Math.round(s + 0.5), Math.round(s + 0.5)), skin);
                p.rect(x - s, y - 9 - r - j, s * 2 + 1, 3 + (r >> 1), t(hex(HAIRS[(k * 3) % 5])));
                if (m.energy > 0.45 && (k * 5 + r) % 3 === 0)
                    for (const e of [-1, 1])
                        p.line(x + e * s, y - j, x + e * (s + 2), y - 12 - j - 2 * m.energy, skin);
                if (dark && m.energy < 0.4 && (k * 5 + r) % 6 === 0)
                    p.rect(x + 3, y - 14, 2, 3, [214, 232, 255]);
            }
        }
    });
    // Our patch: a barrier, a blanket, a cooler, cups, a totem.
    for (let y = 246; y < B; y++)
        for (let x = L; x < R; x++)
            fg.set(x, y, bayer(x, y) < 0.24 ? g[3] : bayer(x + 1, y) < 0.16 ? g[1] : g[2]);
    laid(c, 176, 207);
    c.live.push((p) => {
        const b = ramp(t(hex('#a9a4bc')));
        for (let x = Math.floor(L / 46) * 46; x < R; x += 46) {
            paint(p, box(x, 236, 44, 3), b, { sh: 1, hi: 1 });
            for (let i = 2; i < 44; i += 6)
                p.rect(x + i, 239, 1, 13, b[1]);
            p.rect(x, 252, 44, 2, b[2]);
            p.line(x + 3, 253, x - 2, 257, b[1]);
            p.line(x + 41, 253, x + 46, 257, b[1]);
        }
    });
    paint(fg, box(60, 266, 28, 17), ramp(pal.primary), { sh: 3, hi: 1 });
    paint(fg, box(57, 261, 34, 6), ramp('#f4efe6'), { sh: 1, hi: 1 });
    const q = rng(c.seed + 2);
    for (let k = 0; k < 24; k++) {
        const x = L + q() * (R - L);
        const y = 262 + q() * (B - 264);
        if (k % 4 === 0)
            paint(fg, poly([[x - 2, y - 5], [x + 3, y - 5], [x + 2, y], [x - 1, y]]), ramp('#e2574c'), { sh: 1, hi: 0 });
        else
            fg.rect(x, y, 2, 1, hex(['#f0c653', '#f2a7c3', '#fbf6ee'][k % 3]));
    }
    if (time === 'night' || time === 'dusk')
        frontRow(c, neon, Math.max(290, B - 16), 70);
}
export function carnival(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c);
    c.outdoors = true;
    c.floor = [[172, 276], [388, 282], [116, 290], [424, 292]];
    c.wall = [];
    const t = tintOf(c);
    const far = hex(h.far);
    const dark = isDark(time);
    const lights = c.is('fair-lights', time !== 'day');
    sky(c, L, T, R - L, 190 - T, { sun: time === 'day' ? [40, 36] : [46, 118], r: 15, clouds: 0 });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.1 : 0.45, to: 160, low: time === 'dawn' || time === 'dusk', hole: time === 'day' ? { x: 40, y: 36, r: 15 } : { x: 46, y: 118, r: 21 } });
    for (let x = L; x < R; x += 15)
        leafy(bg, x, 206, 38 + (Math.abs(x * 7) % 19), dye(tones('#26401f', '#3c6030', '#5c8a44', '#8ab45c', '#c0dc88'), h.amb, far, time === 'day' ? 0.16 : 0.3), h.side, 40 + x, { full: 0.5 });
    // Balloons tethered behind the tents, glowing in turn when their burners go.
    const envelopes = [[hex('#e8482c'), hex('#f0b42c'), hex('#e87a2c'), hex('#8a8a34')], [vivid(pal.accent, 0.56), hex('#f4e8d0')], [vivid(pal.primary, 0.5), hex('#f0c43c'), hex('#d8402c')]];
    c.touch.push({ id: 'balloons', kind: 'poke', x: 150, y: 40, w: 100, h: 90 });
    c.liveBg.push((p, m) => {
        for (const [k, x, y, r] of [[2, 132, 66, 15], [1, 226, 104, 20], [0, 178, 82, 30]]) {
            const s = m.since('balloons');
            const own = m.on ? Math.max(0, 1 - mod(m.t - k * 1.4, 4) / 1.5) : Math.max(0, Math.sin(m.clock * 0.7 + k * 2) - 0.6) * 2.4;
            const fire = Math.max(own * (dark ? 1 : 0.5), dark ? 0.4 : 0, s < 2.5 ? 1 - s / 2.5 : 0);
            const sway = Math.round(Math.sin(m.clock * 0.4 + k * 2) * 2);
            p.line(x + sway, y + r * 1.6, x, 210, t(INK), 0.5);
            balloon(p, x + sway, y, r, envelopes[k], fire, t, h.side, k !== 2);
        }
    });
    const bulbs = [[255, 226, 140], [255, 130, 150], [130, 230, 255], [255, 255, 240]];
    // The wheel: big, slow, lit; its spokes chase on the beat. Touch it to send it round.
    c.touch.push({ id: 'wheel', kind: 'poke', x: 258, y: 22, w: 160, h: 160 }, { id: 'fair-lights', kind: 'flip', x: 100, y: 40, w: 130, h: 30 });
    const [cx, cy, RR] = [338, 104, 78];
    c.liveBg.push((p, m) => {
        // (A whole turn, so it ends where it would have been.)
        const push = m.since('wheel') < 8 ? Math.PI * 2 * (1 - (1 - m.since('wheel') / 8) ** 2) : 0;
        const turn = m.clock * 0.05 + m.roll * 0.05 + push;
        const st = ramp(t(hex('#e8e2ec')));
        for (const e of [-1, 1])
            paint(p, limb([[cx, cy], [cx + e * 40, 214]], [2.6, 3.2]), ramp(t(pal.primary)), { sh: 1, hi: 1 });
        for (const r of [RR, RR - 7])
            for (let k = 0; k < r * 7; k++)
                p.set(cx + Math.cos((k / (r * 7)) * 6.2832) * r, cy + Math.sin((k / (r * 7)) * 6.2832) * r, st[r === RR ? 2 : 1]);
        for (let k = 0; k < 16; k++) {
            const a = turn + (k / 16) * Math.PI * 2;
            const [dx, dy] = [Math.cos(a), Math.sin(a)];
            p.line(cx, cy, cx + dx * RR, cy + dy * RR, st[1]);
            p.line(cx + dx * RR, cy + dy * RR, cx + Math.cos(a + 0.39) * (RR - 7), cy + Math.sin(a + 0.39) * (RR - 7), st[1]);
            if (lights)
                for (let d = 12; d < RR; d += 9) {
                    const on = m.on ? mod(Math.floor(d / 9) - Math.floor(m.t * 2) + k, 4) < 2 : mod(k + Math.floor(m.clock), 2);
                    const col = bulbs[mod(k + Math.floor(m.t / 4), 4)];
                    p.rect(cx + dx * d - 1, cy + dy * d - 1, 2, 2, on ? col : mix(col, [40, 36, 70], 0.6));
                }
        }
        // Going round with its lights on, it draws itself in rings.
        if (lights && dark)
            for (let d = 13; d < RR + 9; d++) {
                const ring = Math.floor(d / 3.2);
                const col = [hex('#ffe08a'), hex('#ff9a3c'), hex('#ff5a3c'), hex('#ffc23c'), hex('#b8e05a'), hex('#ff7a4c')][ring % 6];
                const v = (d > RR - 3 ? 0.62 : 0.5) * (0.45 + 0.4 * m.energy + 0.3 * m.pulse) * (d % 3.2 < 2 ? 1 : 0.3);
                const n = Math.round(d * 6.3);
                for (let k = 0; k < n; k++) {
                    const a = (k / n) * Math.PI * 2;
                    // The outer rim's a braid of two.
                    const w = d > RR - 3 ? d + 2.6 * Math.sin(a * 22 + (d % 2 ? 0 : Math.PI) - m.roll) : d;
                    if (v * 1.6 > bayer(Math.round(cx + Math.cos(a) * w), Math.round(cy + Math.sin(a) * w)))
                        screen(p, cx + Math.cos(a) * w, cy + Math.sin(a) * w, col, 0.5);
                }
            }
        if (lights)
            glowAt(p, cx, cy, 118, 118, bulbs[mod(Math.floor(m.t / 4), 4)], (dark ? 0.26 : 0.1) + 0.14 * m.pulse);
        paint(p, ell(cx, cy, 9), ramp(t(pal.accent)), { sh: 2, hi: 2 });
        for (let k = 0; k < 16; k += 2) {
            const a = turn + (k / 16) * Math.PI * 2;
            const x = Math.round(cx + Math.cos(a) * RR);
            const y = Math.round(cy + Math.sin(a) * RR);
            const col = ramp(t([pal.primary, pal.accent, pal.secondary, hex('#f0c653')][(k / 2) % 4]));
            paint(p, blob([[x - 9, y + 8], [x + 9, y + 8], [x + 7, y + 17], [x - 7, y + 17]]), col, { sh: 2, hi: 1 });
            paint(p, poly([[x - 10, y + 3], [x, y - 3], [x + 10, y + 3]]), col, { sh: 1, hi: 1 });
            for (const e of [-8, 8])
                p.rect(x + e, y + 3, 1, 6, INK);
            if (k % 4 === 0)
                flat(p, ell(x, y + 6, 2, 2), t(hex(SKINS[(k / 4) % 5])));
        }
    });
    // A coaster's hump, a car over it now and then.
    const track = (x) => 150 - 40 * Math.exp(-(((x - 440) / 26) ** 2)) - 22 * Math.exp(-(((x - 500) / 22) ** 2)) + 12;
    for (let x = 392; x < R; x++) {
        bg.rect(x, track(x), 1, 2, t(hex('#f4efe6')));
        if (x % 9 === 0)
            bg.rect(x, track(x) + 2, 1, 212 - track(x), t(hex('#b9b0c0')));
    }
    c.liveBg.push((p, m) => {
        const u = mod(m.clock * 60, Math.max(520, R - 392 + 60));
        for (let k = 0; k < 4; k++) {
            const x = 392 + u - k * 11;
            if (x > 394 && x < R)
                paint(p, box(Math.round(x), Math.round(track(x)) - 7, 9, 7), ramp(t(pal.accent)), { sh: 1, hi: 1 });
        }
    });
    // Ground: trodden, with straw. Stalls and the big top.
    const gr = ramp('#c39a6a');
    floor3d(c, fg, 210, 150, (u, v, x, y) => (bayer(x, y) < 0.2 + 0.1 * Math.sin(u * 0.1 + v * 0.4) ? gr[3] : bayer(x + 1, y + 2) < 0.12 ? gr[1] : gr[2]));
    const top = (x, w, k) => {
        const c1 = ramp(k ? pal.accent : pal.primary);
        const c2 = ramp('#fbf4e8');
        const y0 = 112;
        const wall = 164;
        for (let y = y0; y < wall; y++) {
            const s = ((y - y0) / (wall - y0)) ** 1.5;
            const half = 5 + s * (w / 2 - 5);
            for (let i = -half; i <= half; i++) {
                const b = Math.floor((i / half) * 6 + 6) % 2 ? c1 : c2;
                fg.set(x + i, y, Math.abs(i) > half - 1.2 ? c1[0] : i > half * 0.55 ? b[1] : i < -half * 0.6 ? b[3] : b[2]);
            }
        }
        for (let y = wall; y < 224; y++)
            for (let i = -w / 2 + 5; i <= w / 2 - 5; i++) {
                const b = Math.floor((i + w) / 10) % 2 ? c1 : c2;
                fg.set(x + i, y, i > w * 0.32 ? b[1] : b[2]);
            }
        for (let i = -w / 2; i < w / 2; i += 10)
            paint(fg, blob([[x + i, wall - 1], [x + i + 10, wall - 1], [x + i + 9, wall + 7], [x + i + 5, wall + 10], [x + i + 1, wall + 7]]), Math.floor((i + w) / 10) % 2 ? c2 : c1, { sh: 1, hi: 1 });
        paint(fg, poly([[x - 13, 224], [x - 10, 186], [x, 174], [x + 10, 186], [x + 13, 224]]), ramp(lights ? '#ffcf7a' : '#5a3a44'), { sh: lights ? 0 : 4, hi: 0 });
        fg.rect(x, y0 - 16, 1, 18, INK);
        c.live.push((p, m) => {
            const f = Math.sin(m.clock * 5 + k) > 0 ? 1 : 0;
            paint(p, poly([[x + 1, y0 - 16], [x + 15, y0 - 12 + f], [x + 1, y0 - 7]]), ramp(t(pal.secondary)), { sh: 1, hi: 1 });
            if (lights)
                for (let i = -w / 2; i <= w / 2; i += 9) {
                    const on = mod(Math.floor(i / 9) + Math.floor(m.t * 2), 3) === 0;
                    p.rect(x + i, wall - 2, 2, 2, on ? [255, 250, 214] : [230, 150, 90]);
                }
        });
        if (lights)
            c.lights.push({ x, y: 226, rx: 90, ry: 50, col: [255, 204, 120], a: dark ? 1.2 : 0.4 });
    };
    top(74, 132, 0);
    for (let x = -90; x > L - 60; x -= 150)
        top(x, 120, 1);
    // A hoopla stall and a popcorn cart, someone running each.
    c.touch.push({ id: 'popcorn', kind: 'poke', x: 158, y: 176, w: 48, h: 64 });
    c.live.push((p, m) => {
        const shade = { ambient: dark ? [204, 176, 186] : h.fig, rim: dark ? [255, 206, 130] : h.rim, a: 0.5, side: h.side };
        extra(p, 408, 236, { top: '#e2574c', skin: '#d9a07a', hair: '#c8662c', hairStyle: 'cap', arms: m.energy > 0.5 ? 'one' : 'glass', shade }, m.t, 0.4 + 0.5 * m.energy);
        const st = ramp(t(pal.accent));
        const wh = ramp(t(hex('#fbf4e8')));
        paint(p, box(372, 218, 78, 28), ramp(t(hex('#a9704a'))), { sh: 3, hi: 1 });
        for (let k = 0; k < 8; k++)
            paint(p, box(372 + k * 10, 222, 10, 24), k % 2 ? st : wh, { sh: 1, hi: 0, line: false });
        paint(p, box(368, 214, 86, 6), ramp(t(hex('#d9a468'))), { sh: 1, hi: 1 });
        for (const x of [372, 447])
            p.rect(x, 168, 3, 48, t(hex('#a9704a')));
        for (let k = 0; k < 9; k++)
            paint(p, poly([[366 + k * 10, 170], [376 + k * 10, 170], [377 + k * 10, 183], [371 + k * 10, 187], [366 + k * 10, 183]]), k % 2 ? st : wh, { sh: 1, hi: 1 });
        // Prizes: bears and ducks in a row.
        for (let k = 0; k < 5; k++) {
            const x = 382 + k * 14;
            const y = 208 - (m.on && mod(k + Math.floor(m.t), 2) ? 2 * m.pulse : 0);
            if (Math.abs(x - 408) < 9)
                continue;
            const r = ramp(t(hex(['#f2a7c3', '#f0c653', '#a98ae0', '#8fd6a0', '#7fc4e0'][k])));
            for (const e of [-3, 3])
                paint(p, ell(x + e, Math.round(y) - 5, 2), r, { sh: 0, hi: 0 });
            paint(p, ell(x, Math.round(y), 5, 5), r, { sh: 1, hi: 1 });
            for (const e of [-2, 2])
                p.set(x + e, y - 1, INK);
        }
        // Popcorn, jumping.
        const px = 182;
        paint(p, box(px - 19, 212, 38, 20), ramp(t(hex('#d8404a'))), { sh: 3, hi: 1 });
        for (const x of [px - 11, px + 11]) {
            paint(p, ell(x, 235, 6), ramp(t(hex('#4a4460'))), { sh: 1 });
            flat(p, ell(x, 235, 2), t(hex('#e3ab3a')));
        }
        p.rect(px - 17, 186, 34, 26, mix(t(hex('#d8ecf2')), [255, 226, 160], lights ? 0.6 : 0.1));
        for (let k = 0; k < 40; k++) {
            const jump = k % 4 === 0 ? (m.on ? 12 * m.pulse * (0.4 + 0.6 * m.highs) : 3 * Math.abs(Math.sin(m.clock * 2 + k))) + (m.since('popcorn') < 2 ? 9 * Math.abs(Math.sin(m.clock * 9 + k)) : 0) : 0;
            p.rect(px - 16 + ((k * 11) % 31), 210 - (k % 5) * 2 - Math.min(18, jump), 2, 2, k % 3 ? [255, 246, 214] : [250, 214, 130]);
        }
        for (const x of [px - 18, px + 17])
            p.rect(x, 184, 2, 30, t(hex('#e3ab3a')));
        paint(p, blob([[px - 23, 186], [px - 16, 176], [px + 16, 176], [px + 23, 186]]), ramp(t(hex('#d8404a'))), { sh: 2, hi: 1 });
        p.text(px - 11, 219, 'CORN', t([255, 246, 220]));
        if (lights)
            glowAt(p, px, 198, 40, 30, [255, 220, 140], 0.4);
        // People about: a child with a balloon, a pair sharing floss.
        if (time !== 'dawn') {
            extra(p, 140, 240, { top: '#f0c653', bottom: '#5a6a9a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'one', shade }, m.t, 0.3 + 0.6 * m.energy);
            const by = 176 - (m.on ? 2 * m.pulse : 0) + Math.sin(m.clock) * 2;
            p.line(154, 208, 157, by + 10, t([240, 236, 246]));
            paint(p, ell(157, Math.round(by), 8, 10), ramp(t(pal.primary)), { sh: 3, hi: 2 });
            extra(p, 36, 244, someone(2, 'glass', shade), m.t, 0.5 * m.energy);
            extra(p, 56, 246, someone(5, 'down', shade), m.t + 1, 0.5 * m.energy);
            paint(p, ell(47, 216, 7, 6), ramp(t(hex('#f7a9cc'))), { sh: 2, hi: 2 });
            p.line(47, 222, 46, 230, t([250, 246, 240]));
        }
        else
            extra(p, 120, 244, { top: '#5a7a8a', skin: '#d9a07a', hair: '#a3a3ab', hairStyle: 'cap', arms: 'mop', shade }, m.t, 0.3 * m.energy);
    });
    // Bunting and festoon bulbs from the tent to the wheel.
    c.live.push((p, m) => {
        for (const [a, b, y, sag] of [[L, 74, 104, 14], [74, 232, 96, 26], [232, R, 74, 34]]) {
            const n = Math.round(b - a);
            for (let i = 0; i <= n; i++) {
                const u = i / n;
                const x = a + i;
                const yy = y + sag * 4 * u * (1 - u);
                p.set(x, yy, INK, 0.7);
                if (i % 14 === 7) {
                    const k = Math.floor(i / 14);
                    if (k % 2)
                        paint(p, poly([[x - 4, yy + 1], [x + 4, yy + 1], [x, yy + 9 + (m.on ? m.pulse : 0)]]), ramp(t([pal.primary, pal.accent, pal.secondary][k % 3])), { sh: 1, hi: 0 });
                    else {
                        const on = lights && (!m.on || mod(k / 2 + Math.floor(m.t), 2) === 0);
                        p.rect(x - 1, yy + 1, 3, 3, on ? [255, 250, 220] : lights ? [220, 150, 90] : [170, 150, 150]);
                        if (on)
                            glowAt(p, x, yy + 2, 12, 12, bulbs[k % 3], 0.7);
                    }
                }
            }
        }
    });
    const q = rng(c.seed + 6);
    for (let k = 0; k < 60; k++) {
        const x = L + q() * (R - L);
        const y = 238 + q() * (B - 240);
        fg.line(x, y, x + 3 + q() * 4, y + (q() - 0.5) * 3, hex(k % 3 ? '#e8cf8a' : '#d9b46a'));
    }
    if (time === 'night') {
        // Fireworks when it gets loud.
        c.liveBg.push((p, m) => {
            const k = Math.floor(m.t / 2);
            const u = mod(m.t / 2, 1);
            if (!m.on || m.energy < 0.4)
                return;
            const x = 90 + mod(k * 83, 170);
            const y = 40 + mod(k * 37, 36);
            const col = [vivid(pal.accent), vivid(pal.primary), [255, 226, 140]][mod(k, 3)];
            for (let i = 0; i < 26; i++) {
                const a = (i / 26) * Math.PI * 2;
                for (let s = 0; s < 4; s++) {
                    const r = (6 + 34 * u ** 0.5) * (1 - s * 0.13);
                    p.set(x + Math.cos(a) * r, y + Math.sin(a) * r + u * u * 13, s ? col : [255, 255, 255], (1 - u) * (1 - s * 0.2));
                }
            }
            glowAt(p, x, y, 60, 50, col, 0.5 * (1 - u));
        });
    }
}
export function space(c) {
    const { bg, fg, L, R, T, pal, time } = c;
    // Out here the hour is the station's own: sunrise over the planet, or its night side.
    const amb = { dawn: [170, 158, 186], day: [222, 226, 236], dusk: [142, 122, 160], night: [86, 92, 146] };
    c.ambient = amb[time];
    c.figure = { ambient: time === 'night' ? [184, 190, 230] : [240, 236, 246], rim: { col: time === 'dawn' ? [255, 210, 160] : time === 'dusk' ? [255, 150, 120] : [130, 210, 255], a: 0.65, side: -1 } };
    c.floor = [[172, 284], [336, 292], [112, 292], [398, 292]];
    c.wall = [[404, 56], [76, 56]];
    bg.rect(L, T, R - L, 232 - T, hex('#05060f'));
    const q = rng(c.seed + 50);
    // Nebula and stars, always there; the planet turning below.
    for (let y = 30; y < 200; y++)
        for (let x = 90; x < 392; x++) {
            const n = Math.sin(x * 0.021 + y * 0.034) + Math.sin(x * 0.043 - y * 0.027 + 2) * 0.6 + Math.sin(y * 0.06 + x * 0.008) * 0.4;
            if (n > 0.5 && bayer(x, y) < (n - 0.5) * 0.55)
                bg.set(x, y, mix(vivid(pal.accent, 0.5), vivid(pal.primary, 0.5), y / 200), 0.4);
        }
    for (let k = 0; k < 420; k++)
        bg.set(80 + q() * 320, 24 + q() * 180, k % 7 ? [226, 230, 255] : [255, 220, 170], 0.3 + q() * 0.7);
    const lit = { dawn: 0.3, day: 0.95, dusk: 0.42, night: 0.05 }[time];
    const land = ramp(mix(hex('#6fae7a'), pal.primary, 0.35));
    const seaC = ramp(mix(hex('#3f86c0'), pal.secondary, 0.2));
    c.touch.push({ id: 'sky', kind: 'sky', x: 120, y: 120, w: 240, h: 80 });
    c.liveBg.push((p, m) => {
        // Its curve fills the bottom of the window: seas, lands, cloud, and city lights after dark.
        const RR = 260;
        const cy = 124 + RR;
        const spin = m.clock * 2.2;
        for (let x = 86; x < 396; x += 1) {
            const dx = x - 240;
            const top = cy - Math.sqrt(RR * RR - dx * dx);
            for (let y = Math.floor(top); y < 206; y += 1) {
                const d = y - top;
                const u = dx * (1 + d * 0.004) + spin;
                const v = d * 1.5;
                const n = Math.sin(u * 0.045 + v * 0.02) + Math.sin(u * 0.021 - v * 0.05 + 1) + 0.5 * Math.sin(u * 0.11 + v * 0.09);
                const day = lit > 0.9 ? 1 : Math.max(0, Math.min(1, lit * 2.4 - (dx + 150) / 260 + 0.12));
                const cl = Math.sin(u * 0.06 + v * 0.13 + 3) + Math.sin(u * 0.031 - v * 0.08) > 1.1;
                const l = day > bayer(x, y) * 0.9 + 0.06;
                const s = n > 0.55 ? land : seaC;
                let col = cl ? (l ? [246, 250, 255] : [52, 58, 100]) : l ? s[n > 1.1 ? 3 : 2] : mix(s[0], [10, 12, 34], 0.55);
                if (!l && n > 0.75 && !cl && (Math.floor(u) * 7 + Math.floor(v) * 13) % 23 === 0)
                    col = [255, 214, 130];
                if (d < 2)
                    col = mix(col, [150, 214, 255], lit * 0.8);
                p.set(x, y, col);
            }
            for (let g = 1; g < 7; g++)
                screen(p, x, top - g, [120, 190, 255], (0.5 - g * 0.07) * (0.35 + 0.65 * lit));
        }
        if (time === 'dawn' || time === 'dusk') {
            const sx = time === 'dawn' ? 128 : 134;
            const sy = 124 + RR - Math.sqrt(RR * RR - (sx - 240) ** 2) - 3;
            glowAt(p, sx, sy, 130, 70, time === 'dawn' ? [255, 226, 180] : [255, 150, 100], 0.9);
            flat(p, ell(Math.round(sx), Math.round(sy), 7), [255, 252, 236]);
        }
        // A ringed moon; ships; stars that streak when the song opens up.
        const rc = ramp(mix(pal.accent, hex('#e8c89a'), 0.4));
        paint(p, ell(316, 70, 17), rc, { sh: 6, hi: 2, line: false });
        for (let k = 0; k < 90; k++) {
            const a = (k / 90) * Math.PI * 2;
            if (Math.sin(a) < -0.1 && Math.abs(Math.cos(a) * 32) < 17)
                continue;
            for (const r of [28, 31, 33])
                p.set(316 + Math.cos(a) * r, 70 + Math.sin(a) * r * 0.24 - Math.cos(a) * 5, r === 31 ? rc[4] : rc[2]);
        }
        const go = m.on ? m.energy : 0;
        for (let k = 0; k < 44; k++) {
            const a = k * 2.39;
            const d = mod(k * 31 + m.clock * 6 + m.ran.energy * 90, 170);
            const x = 240 + Math.cos(a) * d;
            const y = 92 + Math.sin(a) * d * 0.55;
            const len = 1 + 12 * go * (d / 170) * (0.5 + 0.5 * m.pulse);
            const top = 124 + RR - Math.sqrt(Math.max(0, RR * RR - (x - 240) ** 2));
            if (y < top - 2 && x > 88 && x < 392)
                for (let j = 0; j < len; j++)
                    p.set(x + Math.cos(a) * j, y + Math.sin(a) * j * 0.55, [240, 246, 255], (d / 170) * (1 - j / (len + 1)));
        }
        const ship = Math.round(mod(m.clock * 15, 480) + 10);
        const sy = Math.round(50 + ship * 0.07);
        paint(p, poly([[ship, sy], [ship + 13, sy + 3], [ship, sy + 7], [ship + 3, sy + 3.5]]), ramp('#c9d0e0'), { sh: 1, hi: 1 });
        for (let j = 0; j < 14; j++)
            p.set(ship - j, sy + 4, [120, 220, 255], 1 - j / 14);
    });
    // The hull round a wide window; ribs, panels, pipes, lockers.
    const hull = ramp(mix(hex('#b9c0d4'), pal.secondary, 0.12));
    for (let y = T; y < 232; y++)
        for (let x = L; x < R; x++)
            fg.set(x, y, hull[2]);
    for (let x = Math.floor(L / 46) * 46; x < R; x += 46)
        for (let y = Math.floor(T / 38) * 38; y < 232; y += 38) {
            paint(fg, box(x, y, 45, 37), hull, { sh: 2, hi: 1, line: false });
            for (const [a, b] of [[3, 3], [40, 3], [3, 32], [40, 32]])
                fg.rect(x + a, y + b, 2, 2, hull[1]);
        }
    const win = blob([[112, 206], [92, 176], [88, 108], [104, 48], [148, 26], [240, 20], [332, 26], [376, 48], [392, 108], [388, 176], [368, 206]], 7);
    const rim = blob([[104, 214], [82, 180], [78, 106], [96, 40], [144, 16], [240, 10], [336, 16], [384, 40], [402, 106], [398, 180], [376, 214]], 7);
    paint(fg, rim, ramp('#7d86a0'), { sh: 4, hi: 3 });
    for (let k = 0; k < 22; k++) {
        const a = (k / 22) * Math.PI * 2;
        const x = Math.round(240 + Math.cos(a) * 157);
        const y = Math.round(113 + Math.sin(a) * 98);
        if (rim.has(x, y) && !win.has(x, y))
            paint(fg, ell(x, y, 2), ramp('#c9d0e0'), { sh: 1, hi: 0 });
    }
    for (let j = 0; j < win.h; j++)
        for (let i = 0; i < win.w; i++)
            if (win.bits[j * win.w + i]) {
                const k = (Math.round(win.y + j + fg.oy) * fg.w + Math.round(win.x + i + fg.ox)) * 4;
                fg.data[k + 3] = 0;
            }
    for (const [a, b] of [[176, 14], [300, 14]])
        paint(fg, limb([[a, b], [a + (a < 240 ? -8 : 8), 212]], [3, 3]), ramp('#7d86a0'), { sh: 2, hi: 1 });
    for (const x of [22, 34, 446, 458])
        paint(fg, limb([[x, T], [x, 230]], [4, 4]), ramp(x % 4 ? '#8f98b0' : mix(pal.accent, hex('#8f98b0'), 0.5)), { sh: 3, hi: 1 });
    for (const y of [70, 150])
        for (const x of [15, 440])
            paint(fg, box(x, y, 26, 7), ramp('#5f6880'), { sh: 1, hi: 1 });
    // Hydroponics on the left, a hatch on the right.
    paint(fg, box(44, 100, 36, 90), ramp('#dfe5f0'), { sh: 3, hi: 1 });
    c.touch.push({ id: 'grow', kind: 'flip', x: 44, y: 100, w: 36, h: 90 }, { id: 'hatch', kind: 'poke', x: 408, y: 104, w: 60, h: 112 });
    const grow = c.is('grow');
    c.live.push((p, m) => {
        for (let s = 0; s < 3; s++) {
            const y = 104 + s * 29;
            p.rect(48, y, 28, 25, grow ? [92, 44, 110] : [40, 44, 66]);
            p.rect(48, y, 28, 2, grow ? [255, 150, 240] : [90, 90, 110]);
            for (let k = 0; k < 6; k++) {
                const hh = 7 + ((k * 5 + s * 3) % 7) + (m.on && k % 2 === Math.floor(m.t) % 2 ? m.pulse * 2 : 0);
                p.line(51 + k * 4, y + 23, 50 + k * 4 + (k % 3), y + 23 - hh, grow ? [120, 220, 120] : [60, 110, 80]);
                p.rect(48 + k * 4 + (k % 3), y + 21 - hh, 4, 3, grow ? [150, 240, 130] : [70, 130, 90]);
            }
            if (grow)
                glowAt(p, 62, y + 10, 32, 24, [255, 120, 230], 0.35);
        }
    });
    paint(fg, blob([[410, 216], [410, 120], [422, 106], [454, 106], [466, 120], [466, 216]]), ramp('#7d86a0'), { sh: 3, hi: 2 });
    c.live.push((p, m) => {
        // The hatch slides, and a crewmate floats by.
        const s = m.since('hatch');
        const k = s < 4 ? Math.min(1, s * 2) * Math.min(1, (4 - s) * 2) : 0;
        p.rect(416, 116, 45, 98, [42, 48, 78]);
        if (k > 0) {
            extra(p, 438, 206 + Math.sin(m.clock * 2) * 4, { top: '#f4f0ea', bottom: '#e8e4ee', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'short', arms: 'one', shade: { ambient: [226, 230, 246], rim: [130, 210, 255], a: 0.6, side: -1 } }, m.t, 0.6);
        }
        const d = ramp(tintOf(c)(hex('#a9b2c8')));
        for (const e of [-1, 1]) {
            const x = e < 0 ? 416 - k * 20 : 439 + k * 20;
            const x0 = Math.max(416, x);
            const x1 = Math.min(461, x + 22);
            if (x1 > x0)
                paint(p, box(Math.round(x0), 116, Math.round(x1 - x0), 98), d, { sh: 2, hi: 1 });
        }
        if (k < 0.1) {
            for (let j = 0; j < 98; j += 1)
                if (Math.floor((j + 0) / 7) % 2)
                    p.rect(436, 116 + j, 6, 1, [240, 200, 70]);
                else
                    p.rect(436, 116 + j, 6, 1, [50, 46, 60]);
        }
        p.rect(434, 109, 10, 3, k ? [120, 255, 160] : m.pulse > 0.3 ? [255, 120, 100] : [150, 60, 60]);
    });
    // The console: lights, dials, a radar, someone at the helm.
    floor3d(c, fg, 230, 156, (u, v) => (mod(u, 24) < 1.4 || mod(v, 7) < 0.4 ? hex('#4a5268') : (Math.floor(u / 24) + Math.floor(v / 7)) % 2 ? hex('#737c94') : hex('#6a738a')));
    c.live.push((p, m) => {
        const f = c.figure.ambient;
        const shade = { ambient: f, rim: [130, 220, 255], a: 0.6, side: 1 };
        if (time !== 'night')
            extra(p, 334, 228, { top: '#e2734a', bottom: '#e2734a', skin: '#d9a07a', hair: '#e0bd6a', hairStyle: 'bun', arms: m.energy > 0.6 ? 'one' : 'glass', shade }, m.t, 0.4 * m.energy);
        extra(p, 148, 228, { top: '#4f86b8', bottom: '#4f86b8', skin: '#8d5636', hair: '#2b2333', hairStyle: 'short', arms: 'glass', shade }, m.t + 1, 0.4 * m.energy);
        const t = tintOf(c);
        const d = ramp(t(hex('#5a6480')));
        paint(p, poly([[92, 214], [388, 214], [408, 238], [72, 238]]), d, { sh: 3, hi: 2 });
        paint(p, poly([[72, 238], [408, 238], [398, 252], [82, 252]]), ramp(t(hex('#434b64'))), { sh: 3, hi: 1 });
        const cols = [vivid(pal.accent), [120, 255, 170], [255, 214, 90], [120, 210, 255]];
        for (let r = 0; r < 3; r++)
            for (let k = 0; k < 46; k++) {
                const x = 98 + k * 6.2 - r * 3;
                if (Math.abs(x - 240) < 34 || Math.abs(x - 148) < 0)
                    continue;
                const on = mod(k * 7 + r * 13 + Math.floor(m.t) * 5, 5) < 2;
                p.rect(x, 218 + r * 6, 3, 2, on ? mix(cols[(k + r) % 4], [255, 255, 255], 0.4 * m.pulse) : mix(cols[(k + r) % 4], [40, 44, 66], 0.75));
            }
        // Radar sweeps once a bar.
        flat(p, ell(240, 225, 26, 9), [20, 44, 50]);
        for (const s of [1, 0.6])
            for (let k = 0; k < 60; k++)
                p.set(240 + Math.cos(k * 0.105) * 26 * s, 225 + Math.sin(k * 0.105) * 9 * s, [80, 200, 170], 0.7);
        const a = (m.t / 4) * Math.PI * 2;
        for (let j = 0; j < 14; j++)
            for (let r = 0; r < 26; r += 1)
                p.set(240 + Math.cos(a - j * 0.05) * r, 225 + Math.sin(a - j * 0.05) * r * 0.35, [120, 255, 200], 0.55 * (1 - j / 14));
        for (const [x, y] of [[250, 222], [230, 229], [246, 230]])
            p.rect(x, y, 2, 1, [255, 240, 150]);
        glowAt(p, 240, 224, 70, 26, [100, 240, 200], 0.25 + 0.15 * m.pulse);
    });
    // Strip lights in the ceiling and floor; a red alert if you touch the beacon.
    c.touch.push({ id: 'beacon', kind: 'poke', x: 226, y: T, w: 28, h: 18 - T });
    for (const x of [L + 6, R - 10])
        c.live.push((p, m) => {
            for (let y = 20; y < 226; y += 12)
                p.rect(x, y, 4, 8, mod(Math.floor(y / 12) - Math.floor(m.t * 2), 5) === 0 ? vivid(pal.accent, 0.7) : [96, 104, 130]);
        });
    c.live.push((p, m) => {
        const s = m.since('beacon');
        const red = s < 5 ? 0.5 + 0.5 * Math.sin(s * 9) : 0;
        p.rect(232, 2, 17, 7, mix([120, 60, 70], [255, 80, 70], Math.max(red, m.pulse * 0.6)));
        if (red > 0.05)
            glowAt(p, 240, 60, 330, 220, [255, 40, 40], 0.4 * red);
        // Things adrift: a mug, a pen, a rubber duck.
        const w = (k) => [Math.sin(m.clock * 0.3 + k * 2) * 24, Math.cos(m.clock * 0.41 + k) * 10 - (m.on ? 3 * m.pulse * m.bass : 0)];
        const t = tintOf(c);
        const [ax, ay] = w(1);
        paint(p, box(Math.round(112 + ax), Math.round(66 + ay), 9, 9), ramp(t(pal.accent)), { sh: 2, hi: 1 });
        p.rect(121 + ax, 68 + ay, 2, 4, t(pal.accent));
        for (let k = 0; k < 4; k++)
            flat(p, ell(Math.round(117 + ax + Math.sin(m.clock + k) * 4), Math.round(58 + ay - k * 4), 1 + (k % 2)), t(hex('#8a5a3c')));
        const [bx, by] = w(4).map(Math.round);
        const dk = ramp(t(hex('#f5c83a')));
        paint(p, blob([[356 + bx, 104 + by], [360 + bx, 97 + by], [370 + bx, 98 + by], [374 + bx, 103 + by], [368 + bx, 108 + by]]), dk, { sh: 2, hi: 1 });
        paint(p, ell(Math.round(359 + bx), Math.round(94 + by), 4), dk, { sh: 1, hi: 1 });
        p.rect(353 + bx, 95 + by, 3, 2, t(hex('#e8803a')));
        p.set(358 + bx, 93 + by, INK);
    });
    c.lights.push({ x: 240, y: 250, rx: 240, ry: 70, col: [130, 220, 255], a: time === 'day' ? 0.15 : 0.5 }, { x: 240, y: 40, rx: 260, ry: 120, col: [220, 234, 255], a: time === 'night' ? 0.3 : 0.2 });
}
