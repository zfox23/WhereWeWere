/** Band Class art — places for a crowd: the concert stage, the arcade, the festival, the fairground, and a station in space. */
import { hex, mix, rng } from '../pixel';
import { beam, bayer, noise, rough, speck, tone, vivid } from './canvas';
import { dip, leap, sway, swing } from './dance';
import { bar, flare, heard, laser, way } from './lights';
import { laid, distance, growing, moved, stands, INK, blob, boards, box, ell, extra, flat, floor3d, glowAt, limb, mod, motes, paint, poly, ramp, screen, shadow, within } from './stage';
import { HOURS, bigText, daylight, hills, isDark, sky } from './scenery';
import { deep, globe, twinkle } from './future';
import { balloon, clouds, dye, inside, leafy, tones } from './land';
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
/** A front row of heads and hands, dark, rim-lit in `cols`; nobody stands in the `gaps`. */
function frontRow(c, cols, y0, clear = 46, gaps = []) {
    c.front.push((p, m) => {
        for (let q = 0, x0 = c.L + 12; x0 < c.R + 10; q++, x0 += 33) {
            const x = Math.round(x0 + ((q * 13) % 9));
            if (Math.abs(x - 240) < clear || gaps.some(([a, b]) => x > a && x < b))
                continue;
            const bob = m.on ? Math.round(dip(m.t) * 4 * m.energy) : 0;
            const y = y0 + bob + (q % 3) * 3;
            const body = blob([[x - 17, c.B + 6], [x - 14, y + 11], [x - 5, y + 7], [x + 5, y + 7], [x + 14, y + 11], [x + 17, c.B + 6]]).or(ell(x, y - 3, 9, 9));
            const hair = q % 3 === 0 ? body.or(ell(x, y - 14, 5, 4)) : q % 3 === 1 ? body.or(ell(x, y - 4, 13, 12)) : body;
            const up = m.energy > 0.45 && q % 2 === 0;
            const s = up ? hair.or(limb([[x + 11, y + 10], [x + 15, y - 8], [x + 12 + swing(m.t) * 4, y - 26 + bob]], [3.4, 2.8, 2.8])) : hair;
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
    c.floor = [[158, 264], [366, 266], [8, 284], [476, 282]];
    c.wall = [[200, 60], [280, 60]];
    const neon = [vivid(pal.accent), vivid(pal.primary), vivid(pal.secondary), [255, 220, 150]];
    // The back wall: brick and a painted flat, a scaffold of lights.
    fg.rect(L, T, R - L, 222 - T, hex('#3f3550'));
    for (let y = Math.floor(T / 8) * 8, row = 0; y < 214; y += 8, row++)
        for (let x = Math.floor(L / 18) * 18 - (row % 2) * 9; x < R; x += 18)
            paint(fg, box(x, y, 17, 7), ramp((x / 9 + row * 3) % 5 < 1 ? '#5a4a66' : '#4d4060'), { sh: 1, hi: 1, line: false });
    // Drapes either side of the arch; past it, the wings.
    const [PL, PR] = [-84, 564];
    const vel = ramp(mix(hex('#a8283c'), pal.primary, 0.2));
    const drape = (x, w, y1, amp) => {
        for (let i = 0; i < w; i++) {
            const f = Math.sin((x + i) * 0.52) + 0.4 * Math.sin((x + i) * 0.21);
            const col = f > 0.8 ? vel[3] : f > -0.2 ? vel[2] : f > -0.9 ? vel[1] : vel[0];
            fg.rect(x + i, T, 1, y1 - T + Math.round(Math.sin((x + i) * 0.26) * amp), col);
        }
    };
    drape(PL, 24 - PL, 226, 1);
    drape(456, PR - 456, 226, 1);
    c.touch.push({ id: 'curtain', kind: 'poke', x: PL, y: 40, w: 24 - PL, h: 160 });
    const lit = (v) => v.map((q, i) => Math.min(255, (q * c.ambient[i]) / 255));
    for (const x of [20, 453]) {
        paint(fg, box(x, 126, 9, 7), ramp('#e3ab3a'), { sh: 1, hi: 1 });
        // Its tassel swings when the curtain's tugged.
        c.live.push((p, m) => {
            const s = m.since('curtain');
            const sway = s < 3 ? Math.sin(s * 7) * (1 - s / 3) * 0.6 : m.on ? 0.06 * swing(m.t) : 0;
            for (let k = 0; k < 5; k++)
                for (let j = 0; j < 9 + (k % 2) * 3; j++)
                    p.set(x + 1 + k * 2 + sway * j, 133 + j, lit(hex('#e3ab3a')));
        });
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
    paint(fg, box(PL, 28, PR - PL, 12), gilt, { sh: 3, hi: 2 });
    for (let x = PL; x < PR; x += 24)
        paint(fg, blob([[x, 40], [x + 3, 30], [x + 12, 27], [x + 21, 30], [x + 24, 40], [x + 12, 47]]), gilt, { sh: 2, hi: 1 });
    drape(PL, PR - PL, 27, 0);
    for (let x = PL + 4; x < PR - 30; x += 40)
        paint(fg, blob([[x, 24], [x + 40, 24], [x + 36, 36], [x + 20, 44], [x + 4, 36]]), vel, { sh: 3, hi: 1 });
    c.live.push((p, m) => {
        for (let x = PL, k = 0; x < PR; x += 12, k++) {
            const on = showOn && (m.on ? mod(k - Math.floor(m.t * 2), 3) === 0 : mod(k - Math.floor(m.clock * 2), 4) === 0);
            p.rect(x + 5, 33, 3, 3, on ? [255, 248, 214] : [170, 130, 80]);
            // (Bulbs are small and bright: they hear the highs.)
            if (on)
                glowAt(p, x + 6, 34, 9, 9, [255, 220, 140], m.on ? 0.3 + 0.7 * m.highs : 0.6);
            else if (showOn && m.on)
                p.rect(x + 5, 33, 3, 3, [255, 226, 160], 0.7 * m.highs);
        }
    });
    c.live.push((p, m) => {
        // Lamps round the painted sun: the lows at its left foot, up and over to the highs.
        for (let k = 0; k < 19; k++) {
            const a = Math.PI * (1 - (k + 0.5) / 19);
            const [x, y] = [240 + Math.cos(a) * 66, 176 - Math.sin(a) * 66];
            const v = showOn ? (m.on ? bar(m, k, 19) : 0.25) : m.on ? 0.35 * bar(m, k, 19) : 0;
            p.rect(x - 1, y - 1, 3, 3, mix(lit(hex('#6a5470')), mix(neon[k % 3], [255, 250, 226], 0.45), v));
            if (showOn && v > 0.25)
                glowAt(p, x, y, 10, 10, neon[k % 3], 0.65 * v);
        }
        // The cloth hangs from its top: the batten along its foot stirs with the middle of the song.
        const stir = m.on ? m.mids * 2.4 : 0.5;
        for (let x = 112; x < 368; x++)
            p.rect(x, 173 + Math.round(stir * Math.sin(x * 0.045 + m.clock * 1.7)), 1, 3, lit(hex((x >> 1) % 9 ? '#4a3658' : '#6a5476')));
    });
    boards(c, 214, 142, hex('#8a5f48'), 14);
    // Its two columns, fluted.
    for (const x of [PL - 18, PR - 2]) {
        paint(fg, box(x, T - 2, 20, 218 - T), gilt, { sh: 4, hi: 2 });
        for (const u of [5, 9, 13])
            fg.rect(x + u, 54, 1, 146, gilt[1]);
        for (const [y, h] of [[40, 8], [204, 14]])
            paint(fg, box(x - 4, y, 28, h), gilt, { sh: 2, hi: 2 });
    }
    wings(c, showOn, lit);
    // The kit on risers behind: drums, keys, backing band; amps stacked either side.
    paint(fg, box(150, 190, 180, 30), ramp('#4a4060'), { sh: 4, hi: 2 });
    for (let x = 156; x < 326; x += 12)
        fg.rect(x, 196, 1, 22, hex('#3a3250'));
    const t = tintOf(c);
    c.live.push((p, m) => {
        const shade = { ambient: showOn ? [150, 128, 176] : [220, 208, 204], rim: neon[mod(Math.floor(m.t), 3)], a: showOn ? 0.75 : 0.25, side: 1 };
        const amp = 0.2 + 0.8 * m.energy;
        if (time !== 'dawn') {
            extra(p, 178, 196, { ...someone(3, m.energy > 0.7 ? 'one' : 'glass', shade) }, m.t, amp, m.pace);
            extra(p, 240, 184, { ...someone(6, 'up', shade), arms: m.on && dip(m.t) < 0.5 ? 'up' : 'glass' }, m.t, amp, m.pace);
            extra(p, 302, 196, { ...someone(1, 'glass', shade) }, m.t + 1, amp, m.pace);
        }
        // Drums and keys in front of them.
        const d = ramp(t(pal.accent));
        paint(p, ell(240, 180, 12), d, { sh: 2, hi: 1 });
        paint(p, ell(240, 180, 9), ramp(t(hex('#f0e6d6'))), { sh: 1, hi: 0 });
        // The skin of the bass drum jumps with the bass; the brass rings with the highs.
        if (m.on)
            flat(p, ell(240, 180, 3 + Math.round(4 * m.bass)), [255, 250, 236], 0.35 + 0.5 * m.bass);
        for (const [x, r] of [[222, 8], [259, 9]])
            paint(p, box(x - r, 170, r * 2, 14), d, { sh: 2, hi: 1 });
        for (const [x, k] of [[214, 1], [268, -1]]) {
            p.line(x, 156, x, 188, t(hex('#b9bfd0')));
            const tip = Math.round(k * 3 * m.highs * Math.sin(m.clock * 17 + x));
            paint(p, poly([[x - 10, 156 - tip], [x, 154], [x + 10, 156 + tip], [x, 158]]), ramp(t(hex('#e3ab3a'))), { sh: 0, hi: 1 });
            if (m.highs > 0.15)
                for (const e of [-8, 0, 8])
                    screen(p, x + e, 155 - (e / 8) * tip, [255, 252, 226], m.highs);
        }
        paint(p, box(156, 172, 44, 8), ramp(t(hex('#4a4460'))), { sh: 1, hi: 1 });
        p.rect(158, 173, 40, 3, t([246, 242, 232]));
        for (let k = 0; k < 13; k++)
            p.rect(160 + k * 3, 173, 1, 2, INK);
        // (The keys go down where the middle of the song is.)
        if (m.on)
            for (let k = 0; k < 13; k++)
                if (bar(m, 4 + (k % 5), 13) > 0.45)
                    p.rect(158 + k * 3, 174, 2, 3, mix(t([246, 242, 232]), pal.accent, 0.75));
        for (const x of [162, 192])
            p.line(x, 180, x + 2, 191, INK);
        paint(p, limb([[290, 176], [316, 166]], [2, 1.5]), ramp(t(hex('#6a4030'))), { sh: 0 });
        paint(p, blob([[282, 184], [284, 172], [294, 172], [298, 180], [292, 186]]), ramp(t(pal.secondary)), { sh: 2, hi: 1 });
    });
    for (const x of [32, 408])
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
    // The rig: a truss with moving heads, washes, and a followspot on the student. Each pair hears its own part: the outmost, wide and slow, the bass; the next the middle; the inmost, thin as pins, the highs.
    c.touch.push({ id: 'stage-lights', kind: 'flip', x: 48, y: 40, w: 384, h: 24 });
    fg.rect(42, 48, 396, 2, hex('#a9a4c0'));
    fg.rect(42, 56, 396, 2, hex('#7d7896'));
    for (let x = 42; x < 434; x += 9)
        fg.line(x, 50, x + 9, 56, hex('#8f8aa8'));
    c.live.push((p, m) => {
        const s = showOn ? (m.on ? 0.2 + 0.8 * m.energy : 0.3) : 0;
        [62, 114, 166, 314, 366, 418].forEach((x, q) => {
            const rank = q < 3 ? q : 5 - q;
            const own = m.on ? [m.bass, m.mids, m.highs][rank] : 0.4;
            const every = rank === 0 ? 4 : 2;
            const aim = swing(m.t + q, every) * (0.2 + 0.1 * rank + 0.3 * m.energy) + (240 - x) / 380;
            const col = neon[mod(q + Math.floor(m.t / 4), 4)];
            const a = showOn ? 0.05 + 0.1 * s + 0.42 * own : 0;
            if (a) {
                const ex = x + Math.sin(aim) * 260;
                const w = [36, 22, 8][rank] * (0.8 + 0.4 * own);
                beam(p, [[x - 2, 66], [x + 2, 66], [ex + w, 292], [ex - w, 292]], col, rank === 2 ? a * 1.3 : a, 0.7);
            }
            paint(p, blob([[x - 5, 59], [x + 5, 59], [x + 5 + aim * 6, 69], [x - 5 + aim * 6, 69]]), ramp(t(hex('#4a4460'))), { sh: 2, hi: 1 });
            if (a) {
                flat(p, ell(Math.round(x + aim * 6), 69, 3, 2), mix(col, [255, 255, 255], 0.35 + 0.5 * own));
                glowAt(p, x + aim * 6, 70, 17, 14, col, 0.25 + 0.7 * own);
            }
        });
        // Smoke along the boards, lit from under: it swells with the bass.
        if (showOn)
            for (const [k, x] of [20, 130, 350, 460].entries())
                glowAt(p, x + 12 * Math.sin(m.clock * 0.3 + k), 222, 96, 20 + 12 * m.bass, neon[k % 3], (m.on ? 0.08 + 0.5 * m.bass : 0.14));
        // Backlight fans on the loud parts, pyro at the very top.
        if (s && m.energy > 0.6)
            for (let q = 0; q < 14; q++) {
                const g = Math.PI + (q / 13) * Math.PI;
                const a = (m.energy - 0.6) * 1.5 * (0.3 + 0.7 * m.pulse);
                for (let d = 30; d < 170; d++)
                    screen(p, 240 + Math.cos(g + 0.1 * Math.sin(m.t)) * d, 178 + Math.sin(g) * d, neon[q % 3], a * (1 - d / 180));
            }
        if (s && m.energy > 0.82)
            for (const x of [96, 384])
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
            motes(p, 190, 40, 100, 220, 26, m.clock, [255, 244, 220], m.on ? 0.35 + 0.65 * m.highs : 0.7, 3);
        });
    }
    else {
        c.lights.push({ x: 240, y: 150, rx: 300, ry: 190, col: [255, 240, 214], a: 0.4 });
        // Dust in the work lights: the highs stir it up.
        c.live.push((p, m) => motes(p, 60, 50, 360, 160, 60, m.clock, [255, 246, 224], m.on ? 0.15 + 0.75 * m.highs : 0.3, 2));
        // A ghost light at dawn; a ladder, cases and a stagehand by day.
        c.live.push((p, m) => {
            if (time === 'dawn') {
                p.rect(416, 216, 2, 42, t(hex('#8a84a0')));
                p.rect(409, 257, 16, 3, t(hex('#8a84a0')));
                paint(p, ell(417, 212, 4, 5), ramp([255, 244, 200]), { sh: 0, hi: 0 });
                glowAt(p, 417, 212, 90, 70, [255, 226, 160], 0.75);
            }
            else {
                extra(p, 432, 250, { top: '#3a3448', skin: '#b97a52', hair: '#2b2333', hairStyle: 'cap', arms: 'mop', shade: { ambient: c.figure.ambient, rim: [255, 244, 224], a: 0.2, side: 1 } }, m.t, 0.4 * m.energy, m.pace);
                for (const [x, y, w, h] of [[-60, 228, 40, 24], [-52, 212, 28, 17]]) {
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
    // We're looking from a box: its curtain hangs down either side.
    for (const [e, d] of [[c.edge.l, 1], [c.edge.r, -1]])
        for (let i = 0; i < 84; i++) {
            const v = i / 84;
            const f = Math.sin(i * 0.42 + v * 3) + 0.4 * Math.sin(i * 0.19);
            const y1 = T + (1 - v) ** 1.5 * 176 + Math.sin(i * 0.42) * 2;
            c.close.rect(e + d * i, T, 1, y1 - T, vel[f > 0.7 ? 3 : f > -0.3 ? 2 : f > -0.9 ? 1 : 0]);
            c.close.rect(e + d * i, y1, 1, 3, gilt[i % 4 ? 2 : 1]);
            if (i % 3 === 0)
                c.close.rect(e + d * i, y1 + 3, 1, 4, gilt[1]);
        }
}
/** Backstage, past the arch: ropes and costumes on the left, the stage manager and some guitars on the right. */
function wings(c, showOn, lit) {
    const { fg, T, pal } = c;
    const t = tintOf(c);
    // The ropes that fly the scenery, tied off at a rail; two have sandbags on.
    c.touch.push({ id: 'ropes', kind: 'poke', x: -236, y: 40, w: 116, h: 100 });
    c.live.push((p, m) => {
        for (let k = 0; k < 9; k++) {
            const x = -232 + k * 13;
            const buzz = m.on ? Math.sin(m.clock * 30 + k) * m.bass * m.pulse : 0;
            for (let y = T; y < 146; y++)
                p.set(x + buzz * Math.sin(((y - T) / (146 - T)) * Math.PI) * 1.6, y, lit(hex((y + k * 3) % 5 < 2 ? '#a98a5c' : '#d9bd88')));
        }
        const s = m.since('ropes');
        for (const [x, y, k] of [[-206, 84, 0], [-141, 104, 1]]) {
            const yy = Math.round(y + (s < 3 ? Math.sin(s * 8 + k * 2) * 12 * (1 - s / 3) : m.on ? 2 * swing(m.t + k * 2, 2) : 0));
            paint(p, blob([[x - 3, yy], [x + 3, yy], [x + 9, yy + 14], [x + 6, yy + 24], [x - 6, yy + 24], [x - 9, yy + 14]]), ramp(lit(hex('#b09a78'))), { sh: 3, hi: 1 });
            p.rect(x - 4, yy, 9, 2, lit(hex('#6a4a3a')));
        }
    });
    paint(fg, box(-242, 146, 128, 8), ramp('#8a5f48'), { sh: 2, hi: 1 });
    for (let k = 0; k < 9; k++) {
        const x = -232 + k * 13;
        fg.rect(x - 1, 141, 3, 18, hex('#e0b070'));
        paint(fg, ell(x, 166, 4, 8), ramp(k % 2 ? '#c0a070' : '#d9bd88'), { sh: 1, hi: 1 });
        fg.rect(x, 162, 1, 9, hex('#4a3f58'));
    }
    // A rail of costumes, sequins and all.
    shadow(fg, -178, 252, 46, 0.26);
    const rail = ramp('#b9bfd0');
    for (const x of [-222, -134]) {
        paint(fg, limb([[x, 250], [x, 186]], [1.4, 1.4]), rail, { sh: 0 });
        for (const e of [-6, 6])
            paint(fg, ell(x + e, 251, 2), ramp('#3a3448'), { sh: 0, hi: 0 });
        fg.rect(x - 7, 248, 15, 2, rail[1]);
    }
    paint(fg, box(-224, 184, 92, 3), rail, { sh: 1, hi: 1 });
    const racks = [[-210, pal.primary, 48], [-194, hex('#f0c653'), 34], [-178, pal.accent, 54], [-162, hex('#efe6f4'), 38], [-147, pal.secondary, 46]];
    for (const [x, col, long] of racks) {
        fg.line(x, 184, x, 189, INK);
        const flare = long > 45 ? 11 : 8;
        paint(fg, blob([[x - 3, 189], [x + 3, 189], [x + 8, 194], [x + 6, 206], [x + flare, 189 + long], [x - flare, 189 + long], [x - 6, 206], [x - 8, 194]], 4), ramp(col), { sh: 3, hi: 1 });
    }
    c.live.push((p, m) => {
        for (const [x, , long] of racks)
            for (let k = 0; k < 7; k++)
                if (mod(k * 5 + x + Math.floor(m.clock * 3 + m.t), 7) === 0) {
                    const [i, j] = [x - 5 + ((k * 7) % 11), 198 + ((k * 13) % (long - 14))];
                    p.rect(i - 1, j, 3, 1, [255, 250, 226]);
                    p.rect(i, j - 1, 1, 3, [255, 250, 226]);
                }
    });
    // A blue working light, so nobody trips in the dark.
    if (showOn)
        c.lights.push({ x: -178, y: 190, rx: 120, ry: 110, col: [120, 150, 255], a: 0.7 }, { x: 712, y: 214, rx: 70, ry: 60, col: [120, 150, 255], a: 0.7 });
    // A top hat on the end.
    paint(fg, box(-190, 174, 13, 10), ramp('#3a3050'), { sh: 2, hi: 1 });
    paint(fg, box(-194, 182, 21, 3), ramp('#3a3050'), { sh: 0, hi: 1 });
    // The stage manager's desk: the show on a little screen, a shaded lamp, a sign over it.
    c.touch.push({ id: 'cue', kind: 'poke', x: 608, y: 96, w: 52, h: 24 });
    paint(fg, box(606, 96, 56, 22), ramp('#2c2438'), { sh: 1, hi: 1 });
    c.lights.push({ x: 634, y: 206, rx: 70, ry: 54, col: [255, 206, 130], a: 0.9 });
    c.live.push((p, m) => {
        const go = m.since('cue') < 3;
        const on = showOn || go;
        const col = go ? [110, 255, 160] : [255, 90, 80];
        const s = go ? 'GO' : 'QUIET';
        bigText(p, 634 - s.length * 4, 102, s, on ? mix(col, [255, 255, 255], 0.2 + 0.3 * m.pulse) : [96, 66, 80], 2);
        if (on)
            glowAt(p, 634, 107, 44, 26, col, 0.4 + 0.2 * m.pulse);
        extra(p, 640, 244, { top: '#2f2a3a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: go ? 'one' : 'glass', shade: { ambient: showOn ? [170, 148, 168] : [220, 208, 204], rim: [255, 206, 130], a: 0.6, side: -1 } }, m.t, 0.1, m.pace);
        // (On a headset.)
        for (const e of [-11, 10])
            p.rect(640 + e, 209, 3, 5, INK);
        p.line(630, 214, 634, 219, INK);
        const wood = ramp(t(hex('#7a5444')));
        paint(p, box(602, 224, 64, 5), wood, { sh: 1, hi: 1 });
        paint(p, box(605, 229, 58, 26), wood, { sh: 4, hi: 1 });
        p.rect(610, 233, 48, 1, wood[1]);
        paint(p, box(606, 204, 26, 19), ramp(t(hex('#4a4460'))), { sh: 1, hi: 1 });
        p.rect(608, 206, 22, 14, [44, 26, 50]);
        p.rect(608, 216, 22, 4, [96, 60, 56]);
        p.rect(618, 211, 2, 5, pal.accent);
        if (showOn)
            for (const u of [611, 619, 627])
                p.line(u, 206, u + Math.round(swing(m.t + u) * 2), 215, [255, 236, 170], 0.5 + 0.5 * m.pulse);
        glowAt(p, 619, 213, 22, 18, [190, 160, 255], 0.35);
        p.line(660, 224, 656, 210, INK);
        paint(p, poly([[650, 214], [653, 207], [661, 209], [663, 216]]), ramp(t(hex('#3f8a6a'))), { sh: 1, hi: 1 });
        glowAt(p, 655, 220, 22, 12, [255, 220, 150], 0.6);
    });
    // Tonight's guitars, tuned and waiting.
    shadow(fg, 709, 250, 32, 0.26);
    for (const [k, col] of [pal.accent, hex('#e8dcc4'), pal.primary].entries()) {
        const x = 688 + k * 21;
        paint(fg, limb([[x, 226], [x - 3, 184]], [2, 1.6]), ramp('#8a5a40'), { sh: 1, hi: 1 });
        paint(fg, box(x - 6, 176, 6, 9), ramp('#3a2f40'), { sh: 1, hi: 1 });
        paint(fg, blob([[x - 9, 244], [x - 10, 234], [x - 6, 228], [x - 7, 219], [x, 222], [x + 7, 218], [x + 6, 228], [x + 10, 235], [x + 8, 245], [x, 247]]), ramp(col), { sh: 3, hi: 1 });
        fg.rect(x - 4, 229, 8, 2, INK);
        fg.rect(x - 4, 237, 8, 2, hex('#c9ced8'));
        fg.line(x, 237, x - 3, 186, hex('#d8d2e0'));
    }
    paint(fg, box(676, 246, 66, 4), ramp('#4a4460'), { sh: 1, hi: 1 });
    for (const x of [678, 737])
        fg.rect(x, 250, 3, 4, INK);
}
export function arcade(c) {
    const { fg, L, R, T, pal, time } = c;
    const amb = { dawn: [118, 104, 146], day: [196, 184, 206], dusk: [100, 86, 142], night: [76, 62, 122] };
    c.ambient = amb[time];
    c.dark = true;
    c.figure = { ambient: time === 'day' ? [246, 238, 246] : [212, 194, 234], rim: { col: [90, 240, 230], a: 0.7, side: 1 } };
    c.floor = [[158, 268], [372, 276], [22, 288], [472, 288]];
    c.wall = [[112, 28], [370, 28]];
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
    const lit = tintOf(c);
    c.live.push((p, m) => {
        'ARCADE'.split('').forEach((ch, k) => {
            const on = signed && (!m.on || mod(Math.floor(m.t) - k, 6) !== 0);
            const col = neon[k % 4];
            bigText(p, 162 + k * 27, 18, ch, on ? mix(col, [255, 255, 255], 0.25 + 0.4 * m.pulse) : mix(wall[1], col, 0.3), 6);
            if (on)
                glowAt(p, 171 + k * 27, 33, 28, 28, col, m.on ? 0.25 + 0.55 * bar(m, k, 6) : 0.4);
        });
    });
    if (signed)
        c.lights.push({ x: 240, y: 60, rx: 200, ry: 120, col: [255, 110, 200], a: 0.6 });
    // Cabinets in a row, every one running its own game, with people at some.
    const xs = [-172, 40, 92, 340, 392, 606, 658, -224];
    for (let x = -276; x > L - 50; x -= 52)
        xs.push(x);
    for (let x = 710; x < R; x += 52)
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
        const part = Math.max(0, Math.min(5, Math.floor((x + 60) / 90)));
        c.live.push((p, m) => {
            const win = m.since(`game-${k}`) < 2.4;
            // Each machine hears its own part of the song, the lows to the left of the row: it shows on its marquee, and up the lights on its side.
            const own = m.on ? bar(m, part, 6) : 0.3;
            p.rect(x + 5, 91, 38, 13, mix(mix(neon[k % 4], [30, 24, 56], 0.32), mix(neon[k % 4], [255, 255, 255], 0.4), own));
            for (let s = 0; s < 4; s++) {
                const v = Math.max(0, Math.min(1, own * 4.6 - s));
                p.rect(x + 3 + s * 2, 200 - s * 14, 3, 12, mix(lit(neon[(s + k) % 4]), mix(neon[(s + k) % 4], [255, 255, 255], 0.5), v));
                if (v > 0.4)
                    glowAt(p, x + 4 + s * 2, 206 - s * 14, 9, 11, neon[(s + k) % 4], 0.45 * v);
            }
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
            glowAt(p, x + 24, 126, 38, 34, neon[k % 4], 0.12 + 0.3 * own);
        });
    });
    // A claw machine in the middle.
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
            const [a, b] = held ? (got ? [cx, cy + 15] : [270, 109 + (s - 4.4) * 65]) : [x, y - (m.on && mod(m.near + i, 2) ? m.dip * 1.5 : 0)];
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
            p.rect(x, y, 2, 3, on ? [255, 250, 200] : mix([170, 110, 120], [255, 214, 170], m.highs));
            if (on)
                glowAt(p, x + 1, y + 1, 8, 8, [255, 226, 150], 0.7 * m.highs);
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
            // (Crosses with the highs, squiggles with the middle, and dashes on the beat.)
            const own = !m.on ? 0 : k % 5 === 1 ? m.highs : k % 5 === 0 ? m.mids : k % 2 === Math.floor(m.t) % 2 ? m.pulse : 0;
            const a = (time === 'day' ? 0.42 : 0.6) + 0.4 * own;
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
            const x = [64, 116, -148, 364, 418, -200][k];
            shadow(p, x, 238, 10, 0.3);
            extra(p, x, 237 + (k % 2) * 4, someone(k + 2, m.energy > 0.7 && k % 2 ? 'up' : 'glass', shade), m.t + k, 0.25 + 0.75 * m.energy, m.pace);
        }
    });
    if (time === 'dawn')
        c.live.push((p) => {
            p.rect(422, 243, 22, 2, hex('#3a3350'));
            paint(p, poly([[418, 260], [428, 236], [438, 260]]), ramp('#f7d23c'), { sh: 2, hi: 1 });
        });
    stepMachine(c, neon);
    photoBooth(c, neon);
    airHockey(c, neon);
    for (let x = Math.floor(L / 80) * 80 + 40; x < R; x += 80)
        c.live.push((p, m) => {
            p.rect(x - 24, 4, 48, 3, mix(hex('#8a5aff'), [255, 255, 255], 0.15 + 0.45 * m.mids));
            glowAt(p, x, 7, 52, 26, hex('#8a5aff'), m.on ? 0.24 + 0.36 * m.mids : 0.35);
        });
    // Close to: the controls of the machine we're at, and a drink left on a table.
    const [l, r] = [c.edge.l, c.edge.r];
    const { B, close } = c;
    paint(close, poly([[l - 4, B - 62], [l + 66, B - 48], [l + 84, B - 22], [l + 84, B + 4], [l - 4, B + 4]]), ramp('#5a4a8a'), { sh: 4, hi: 2 });
    paint(close, poly([[l - 4, B - 18], [l + 84, B - 16], [l + 84, B + 4], [l - 4, B + 4]]), ramp('#3a3064'), { sh: 0, hi: 2 });
    paint(close, limb([[l + 26, B - 38], [l + 31, B - 66]], [2, 2]), ramp('#8a84a8'), { sh: 1 });
    paint(close, ell(l + 32, B - 72, 9), ramp('#e2574c'), { sh: 4, hi: 2 });
    for (const [x, y, k] of [[52, 38, 0], [66, 32, 1], [57, 26, 3]])
        paint(close, ell(l + x, B - y, 6, 4), ramp(neon[k]), { sh: 2, hi: 1 });
    paint(close, ell(r - 26, B - 8, 78, 12), ramp('#6a5a9a'), { sh: 3, hi: 2 });
    paint(close, poly([[r - 46, B - 50], [r - 14, B - 50], [r - 19, B - 10], [r - 41, B - 10]]), ramp('#e2657a'), { sh: 5, hi: 2 });
    close.rect(r - 42, B - 38, 24, 9, hex('#f4ecdc'));
    paint(close, ell(r - 30, B - 51, 17, 4), ramp('#f4ecdc'), { sh: 1, hi: 1 });
    paint(close, limb([[r - 28, B - 52], [r - 24, B - 76], [r - 12, B - 80]], [2, 2, 2]), ramp('#5ff2e6'), { sh: 1 });
    for (let k = 0; k < 4; k++)
        paint(close, ell(r - 82 + (k % 2), B - 13 - k * 4, 8, 3), ramp('#f0c653'), { sh: 1, hi: 1 });
}
/** Four arrows: which way each lane of the dance machine points. */
const STEPS = [[-1, 0], [0, 1], [0, -1], [1, 0]];
function arrow(p, x, y, k, r, col) {
    const [a, b] = STEPS[k];
    flat(p, poly([[x + a * r, y + b * r], [x - b * r, y - a * r], [x + b * r, y + a * r]]), col);
}
/** A dance machine, someone on it: its arrows climb on the beat, and the pad lights under their feet. */
function stepMachine(c, neon) {
    const { fg } = c;
    const body = ramp('#c8386a');
    c.touch.push({ id: 'dance', kind: 'poke', x: -108, y: 62, w: 92, h: 190 });
    for (const x of [-108, -34]) {
        paint(fg, box(x, 92, 18, 126), body, { sh: 4, hi: 2 });
        for (const y of [112, 140, 168]) {
            paint(fg, ell(x + 9, y, 7), ramp('#3a3350'), { sh: 1, hi: 1 });
            flat(fg, ell(x + 9, y, 3), hex('#17131f'));
        }
    }
    paint(fg, box(-90, 84, 56, 134), ramp('#3a3064'), { sh: 4, hi: 1 });
    paint(fg, blob([[-108, 92], [-104, 66], [-62, 60], [-20, 66], [-16, 92]], 4), body, { sh: 4, hi: 2 });
    fg.rect(-86, 96, 48, 66, hex('#17131f'));
    c.lights.push({ x: -62, y: 200, rx: 96, ry: 76, col: neon[0], a: 0.7 });
    // The pad, and the rail behind it.
    const pad = poly([[-104, 226], [-20, 226], [-8, 252], [-116, 252]]);
    paint(fg, pad, ramp('#6a6284'), { sh: 0, hi: 2 });
    paint(fg, box(-116, 252, 109, 6), ramp('#4a4460'), { sh: 2, hi: 1 });
    c.live.push((p, m) => {
        const won = m.since('dance') < 2.4;
        const n = Math.floor(m.t);
        const name = 'STEP UP';
        bigText(p, -62 - name.length * 4, 73, name, mix(neon[3], [255, 255, 255], 0.2 + 0.6 * m.pulse), 2);
        p.rect(-86, 96, 48, 66, mix([26, 16, 52], neon[mod(n, 3)], 0.12 + 0.12 * m.pulse));
        // One arrow to a beat, up to the row at the top.
        for (let k = 0; k < 4; k++)
            arrow(p, -80 + k * 12, 103, k, 4, m.pulse > 0.3 && mod(n * 7, 4) === k ? [255, 255, 255] : [96, 88, 140]);
        for (let q = 0; q < 6; q++) {
            const k = mod((n + q) * 7 + (((n + q) >> 2) & 1), 4);
            const y = 103 + (q - mod(m.t, 1)) * 13;
            if (y > 98 && y < 158)
                arrow(p, -80 + k * 12, Math.round(y), k, 4, neon[k]);
        }
        if (won) {
            p.rect(-84, 122, 44, 12, neon[Math.floor(m.clock * 8) % 4]);
            p.text(-77, 126, 'PERFECT', [40, 24, 56]);
        }
        glowAt(p, -62, 128, 52, 48, neon[mod(n, 3)], 0.25 + 0.15 * m.pulse);
        // Its speakers: big ones at the foot for the bass, small ones at the top for the highs.
        for (const x of [-99, -25])
            for (const [y, v] of [[112, m.highs], [140, m.mids], [168, m.bass]])
                flat(p, ell(x, y, 3 + Math.round(3 * v)), mix([23, 19, 31], neon[0], 0.5 * v));
        for (let k = 0; k < 4; k++) {
            const x = -102 + k * 21;
            const x1 = -113 + k * 27;
            const on = won || mod(n * 7 + ((n >> 2) & 1), 4) === k;
            const col = on ? mix(neon[k], [255, 255, 255], 0.5 * m.pulse) : mix(neon[k], [50, 44, 76], 0.7);
            flat(p, poly([[x, 229], [x + 18, 229], [x1 + 23, 249], [x1, 249]]), col);
            arrow(p, Math.round((x + x1) / 2) + 10, 239, k, 5, on ? [255, 255, 255] : [40, 32, 66]);
            if (on)
                glowAt(p, x + 6, 236, 22, 20, neon[k], 0.5);
        }
        for (const x of [-98, -28])
            p.rect(x, 200, 3, 28, [160, 156, 190]);
        p.rect(-98, 199, 73, 3, [190, 186, 216]);
        if (c.time === 'dawn')
            return;
        const jump = won ? Math.abs(Math.sin(m.clock * 9)) * 5 : 0;
        shadow(p, -62, 244, 11, 0.3);
        extra(p, -62 + Math.round(sway(m.t, m.pace) * 5 * m.energy), 243 - jump, { top: '#5ff2e6', bottom: '#4a4e70', skin: '#8d5636', hair: '#2b2333', hairStyle: 'long', arms: won || m.energy > 0.5 ? 'up' : 'one', shade: { ambient: c.time === 'day' ? [224, 214, 226] : [160, 138, 196], rim: neon[0], a: 0.7, side: 1 } }, m.t, 0.4 + 0.6 * m.energy, m.pace);
    });
}
/** A photo booth: touch it and it flashes, then drops the strip. */
function photoBooth(c, neon) {
    const { fg } = c;
    c.touch.push({ id: 'booth', kind: 'poke', x: 484, y: 72, w: 82, h: 146 });
    const body = ramp('#e8dcc4');
    paint(fg, box(484, 86, 82, 132), body, { sh: 5, hi: 2 });
    paint(fg, box(480, 74, 90, 18), ramp('#2a2438'), { sh: 1, hi: 1 });
    fg.rect(520, 98, 40, 116, hex('#1c1730'));
    paint(fg, box(532, 188, 16, 4), ramp('#e2574c'), { sh: 1, hi: 1 });
    fg.rect(539, 192, 3, 20, hex('#8a84a0'));
    // Strips from earlier, and the slot the next one comes out of.
    for (const [x, y] of [[490, 100], [504, 104]]) {
        paint(fg, box(x, y, 11, 38), ramp('#fbf6ee'), { sh: 0, hi: 0 });
        for (let k = 0; k < 4; k++) {
            fg.rect(x + 2, y + 2 + k * 9, 7, 7, mix(neon[k], hex('#3a3350'), 0.5));
            flat(fg, ell(x + 5, y + 6 + k * 9, 2), hex(SKINS[(k + x) % 5]));
            fg.rect(x + 3, y + 3 + k * 9, 5, 2, hex(HAIRS[(k * 2 + x) % 5]));
        }
    }
    paint(fg, box(492, 158, 18, 30), ramp('#8a84a0'), { sh: 1, hi: 1 });
    fg.rect(495, 161, 12, 24, hex('#2a2438'));
    c.lights.push({ x: 525, y: 100, rx: 80, ry: 60, col: [255, 236, 210], a: 0.6 });
    c.live.push((p, m) => {
        const s = m.since('booth');
        const flash = s < 2.4 && mod(s, 0.6) < 0.16;
        'PHOTOS'.split('').forEach((ch, k) => bigText(p, 502 + k * 8, 79, ch, m.on && mod(k + Math.floor(m.t), 3) === 0 ? [255, 255, 255] : [255, 214, 120], 2));
        glowAt(p, 525, 84, 60, 22, [255, 214, 120], 0.35);
        const day = c.time === 'day';
        const dim = (v) => mix(v, [40, 28, 70], day ? 0.1 : 0.42);
        if (c.time !== 'dawn' || s < 8)
            for (const [x, col] of [[531, '#4a4e70'], [545, '#6a5a8a']])
                for (const e of [0, 5]) {
                    p.rect(x + e, 184, 4, 28, dim(hex(col)));
                    p.rect(x + e - 1, 211, 6, 3, INK);
                }
        // The curtain, stirring.
        const r = ramp(dim(hex('#3f5ac8')));
        for (let i = 0; i < 40; i++) {
            const f = Math.sin(i * 0.8 + Math.sin(m.clock * 0.9) * 0.4 + (m.on ? m.pulse * 0.5 : 0));
            p.rect(520 + i, 98, 1, 84 + Math.round(f), r[f > 0.5 ? 3 : f > -0.5 ? 2 : 1]);
        }
        p.rect(518, 97, 44, 2, [200, 196, 220]);
        if (flash) {
            p.rect(520, 98, 40, 84, [255, 255, 255], 0.5);
            glowAt(p, 540, 140, 110, 100, [255, 255, 255], 0.8);
        }
        if (s > 2.6 && s < 12) {
            const y = 162 + Math.min(18, (s - 2.6) * 16) - 18;
            for (let k = 0; k < 24; k++)
                if (y + k > 161 && y + k < 184)
                    p.rect(498, y + k, 7, 1, k % 6 < 1 ? [250, 246, 238] : neon[(k / 6) | 0]);
        }
    });
}
/** Air hockey: the puck crosses once a beat, and somebody's always there to send it back. */
function airHockey(c, neon) {
    const { fg } = c;
    c.touch.push({ id: 'puck', kind: 'poke', x: 596, y: 226, w: 108, h: 44 });
    shadow(fg, 650, 276, 56, 0.36);
    for (const x of [606, 686])
        paint(fg, box(x, 258, 9, 18), ramp('#2a2438'), { sh: 2, hi: 1 });
    paint(fg, poly([[610, 230], [690, 230], [706, 256], [594, 256]]), ramp('#3f6fd0'), { sh: 0, hi: 2 });
    paint(fg, box(594, 255, 113, 10), ramp('#2f4fa0'), { sh: 3, hi: 1 });
    c.lights.push({ x: 650, y: 240, rx: 84, ry: 40, col: [190, 224, 255], a: 0.9 });
    c.live.push((p, m) => {
        flat(p, poly([[615, 233], [685, 233], [698, 253], [602, 253]]), mix([206, 226, 250], [96, 90, 160], c.time === 'day' ? 0.1 : 0.35));
        p.rect(650, 233, 1, 20, neon[0]);
        for (let k = 0; k < 40; k++)
            p.set(650 + Math.cos(k * 0.157) * 12, 243 + Math.sin(k * 0.157) * 5, neon[0]);
        const s = m.since('puck');
        // (Touched, a rally twice as quick, a whole number of times across.)
        const at = m.t + (s < 4 ? 8 * (1 - (1 - s / 4) ** 2) : 0);
        const u = Math.abs(mod(at, 2) - 1);
        const y = 243 + 6 * Math.sin((at * Math.PI * 3) / 4);
        const look = (rim, side) => ({ ambient: c.time === 'day' ? [224, 214, 226] : [150, 132, 190], rim, a: 0.7, side });
        for (const [x, q, k, d] of [[584, 4, 1 - u, 1], [716, 7, u, -1]]) {
            shadow(p, x, 264, 11, 0.3);
            if (c.time !== 'dawn' || s < 4)
                extra(p, x + d * Math.round(4 * k), 263, someone(q, d > 0 ? 'one' : 'glass', look(neon[d > 0 ? 1 : 0], d > 0 ? 1 : -1)), m.t + q, 0.4 * m.energy, m.pace);
            const mx = Math.round(650 - d * (40 - 4 * k));
            paint(p, ell(mx, Math.round(y) + 1, 5, 3), ramp(neon[d > 0 ? 0 : 2]), { sh: 1, hi: 1 });
            paint(p, ell(mx, Math.round(y) - 2, 2, 2), ramp(neon[d > 0 ? 0 : 2]), { sh: 0, hi: 1 });
        }
        paint(p, ell(Math.round(617 + u * 66), Math.round(y), 3, 2), ramp('#e2342c'), { sh: 0, hi: 1 });
        glowAt(p, 650, 243, 70, 26, [190, 220, 255], 0.22);
    });
}
export function festival(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c);
    c.outdoors = true;
    c.floor = [[158, 272], [368, 272], [40, 284], [474, 284]];
    c.wall = [];
    const t = tintOf(c);
    const far = hex(h.far);
    const dark = isDark(time);
    sky(c, L, T, R - L, 176 - T, { sun: time === 'day' ? [70, 40] : [60, 128], r: 15, clouds: 0, arc: { top: 168 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.1 : 0.45, to: 150, low: time === 'dawn' || time === 'dusk', hole: time === 'day' ? { x: 70, y: 40, r: 15 } : { x: 60, y: 128, r: 21 } });
    hills(bg, L, R, 146, 206, 14, mix(hex('#5f9a5a'), far, time === 'day' ? 0.35 : 0.7), 5, h.side);
    distance(c, 0.06);
    hills(bg, L, R, 170, 220, 7, mix(hex('#6fae5a'), far, time === 'day' ? 0.12 : 0.55), 8, h.side);
    const neon = [vivid(pal.accent), vivid(pal.primary), vivid(pal.secondary), [255, 230, 150]];
    // Lasers are always the colours lasers are, whatever the student wears.
    const LASERS = [[80, 255, 150], vivid(pal.accent, 0.62), [90, 170, 255], [255, 70, 190]];
    /** How much of the show the daylight leaves. */
    const LIT = { night: 1, dusk: 0.9, dawn: 0.4, day: 0.2 }[time];
    // Tents up the hill, a wheel turning beyond, a big top.
    for (let k = 0; k < Math.round((R - L) / 13); k++) {
        const x = L + ((k * 47) % (R - L));
        const y = 172 + ((k * 13) % 17);
        const s = 5 + (y - 170) * 0.28;
        paint(bg, poly([[x - s, y], [x, y - s * 1.1], [x + s * 1.2, y]]), ramp(t(hex(TOPS[k % 8]))), { sh: 2, hi: 1 });
        if (dark && k % 3 === 0)
            bg.rect(x - 1, y - 3, 3, 3, [255, 220, 140]);
    }
    c.liveBg.push((p, m) => {
        const a0 = m.roll * 0.1;
        const [cx, cy] = [582, 118];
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
    distance(c, 0.2);
    // Trees behind the stage. (After them, what lights the sky from it.)
    const leaves = dye(tones('#26401f', '#3c6030', '#5c8a44', '#8ab45c', '#c0dc88'), h.amb, far, time === 'day' ? 0.06 : 0.2);
    for (const [x, s] of [[-262, 58], [-228, 46], [-30, 40], [6, 54], [58, 44], [420, 40], [452, 56], [650, 60], [686, 48]])
        leafy(bg, x, 212, s, leaves, h.side, 300 + x, { full: 0.5 });
    distance(c, 0.5);
    c.rate = 1;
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
                    glowAt(p, 240 + Math.cos(a) * 122, 119 + Math.sin(a) * 84, 10, 10, neon[k % 4], m.on ? 0.3 + 0.7 * m.highs : 0.6);
            }
        }
        // The screen: shapes folding outward on the beat, a face-off of colours.
        for (let j = 0; j < 17; j++)
            for (let i = 0; i < 27; i++) {
                const x = 160 + i * 6;
                const y = 62 + j * 6;
                const d = Math.abs(i - 13) * 0.9 + Math.abs(j - 8);
                const r = Math.cos((d - mod(m.t, 1) * 5) * 1.1 + n);
                // (From the middle out: the bass, the mids, the highs.)
                const v = m.on ? Math.max(0, r) * (0.2 + 0.3 * m.energy + 0.5 * heard(m, Math.min(1, d / 13))) : 0.3 + 0.2 * Math.sin(d - m.clock);
                let col = mix([34, 28, 56], neon[mod(n + (d > 7 ? 1 : 0), 3)], v);
                if (m.on && mod(Math.floor(m.t / 8), 2)) {
                    // Every other eight beats it's an equalizer, both ways from the middle.
                    const up = Math.max(0, Math.min(1, bar(m, Math.abs(i - 13), 14) * 9.5 - Math.abs(j - 8)));
                    p.rect(x, y, 5, 5, mix([30, 24, 52], mix(neon[mod(Math.floor(m.t / 8), 3)], neon[mod(Math.floor(m.t / 8) + 1, 3)], Math.abs(j - 8) / 8), up));
                    continue;
                }
                if (d < 2 + 3 * m.bass)
                    col = mix(neon[mod(n + 2, 3)], [255, 255, 255], 0.4 * m.pulse);
                if (m.since('fest-stage') < 1.5 && Math.abs(d - m.since('fest-stage') * 14) < 1.5)
                    col = [255, 255, 255];
                p.rect(x, y, 5, 5, col);
            }
        if (dark)
            glowAt(p, 240, 112, 170, 110, neon[mod(n, 3)], 0.12 + 0.3 * m.mids);
        // Smoke rolls off the front of the stage, lit by the bass.
        if (showing && m.on)
            for (const e of [-1, 0, 1])
                glowAt(p, 240 + e * 92 + 8 * Math.sin(m.clock * 0.4 + e), 206, 92, 18 + 16 * m.bass, mix(neon[mod(n >> 2, 3)], [255, 255, 255], 0.2), LIT * 0.6 * m.bass);
        // Fires at the sides when it drops.
        if (m.energy > 0.7)
            for (const x of [142, 338])
                for (let k = -5; k <= 5; k++) {
                    const hh = (64 - Math.abs(k) * 9) * m.pulse * (0.7 + 0.3 * Math.sin(m.clock * 30 + k));
                    for (let q = 0; q < hh; q++)
                        p.set(x + k + Math.sin(q * 0.3 + m.clock * 18) * 2, 178 - q, q < hh * 0.35 ? [255, 250, 200] : q < hh * 0.7 ? [255, 184, 70] : [240, 96, 50]);
                }
        const shade = { ambient: dark ? [150, 128, 176] : h.fig, rim: neon[mod(n, 3)], a: 0.7, side: 1 };
        extra(p, 240, 184, { top: '#f4f0ea', skin: '#8d5636', hair: '#2b2333', hairStyle: 'cap', arms: m.energy > 0.6 ? 'up' : 'glass', shade }, m.t, 0.3 + 0.7 * m.energy, m.pace);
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
    // Skytrackers behind the stage and out past the trees: two or three of them, slowly, in a quiet part; all of them when it's loud.
    const TRACKERS = [130, 350, 240, 174, 306, 24, 456, -70, 550];
    for (const some of [TRACKERS.slice(0, 5), TRACKERS.slice(5)])
        c.liveBg.push((p, m) => {
            if (!showing)
                return;
            some.forEach((x, k) => {
                const n = TRACKERS.indexOf(x);
                const s = LIT * (m.on ? Math.min(1, Math.max(0, 2.6 + 9 * m.energy - n)) * (0.16 + 0.24 * m.energy + 0.5 * m.bass) : n < 3 ? 0.16 : 0);
                if (s < 0.02)
                    return;
                const y = n < 5 ? 60 : 176;
                const a = way(m, (x - 240) / 320, 1) * 0.62;
                // (On past the top of the picture, however much sky there is.)
                const far = Math.max(1, (y - c.T + 10) / (Math.cos(a) * 250));
                const [tx, ty] = [x + Math.sin(a) * 260 * far, y - Math.cos(a) * 250 * far];
                const wide = 13 * far;
                beam(p, [[x - 2, y], [x + 2, y], [tx + wide, ty], [tx - wide, ty]], neon[mod(k + Math.floor(n / 5), 4)], s, 0.15);
            });
        });
    // Two towers in the field, for more lights.
    const TOWERS = [9, 451];
    for (const x of TOWERS) {
        for (const e of [-4, 4])
            fg.rect(x + e, 98, 2, 126, steel[2]);
        for (let y = 100; y < 220; y += 8) {
            fg.line(x - 4, y, x + 4, y + 8, steel[1]);
            fg.line(x + 4, y, x - 4, y + 8, steel[3]);
        }
        paint(fg, box(x - 9, 92, 19, 7), ramp('#3b3448'), { sh: 1, hi: 1 });
    }
    // Moving heads along the arch, down over the crowd.
    c.live.push((p, m) => {
        if (!showing)
            return;
        for (let q = 0; q < 9; q++) {
            const u = (q - 4) / 4;
            const [x, y] = [240 + u * 96, 58 + u * u * 22];
            const col = neon[mod(q + Math.floor(m.t / 4), 4)];
            const s = LIT * (m.on ? Math.min(1, Math.max(0, 2 + 11 * m.energy - Math.abs(q - 4) * 2)) * (0.1 + 0.25 * m.energy + 0.55 * m.mids) : 0.12);
            const a = way(m, u, 2) * 0.75 + u * 0.12;
            const [tx, ty] = [x + Math.sin(a) * 190, y + Math.cos(a) * 178];
            beam(p, [[x - 1, y], [x + 2, y], [tx + 15, ty], [tx - 15, ty]], col, s * 0.62, 0.75);
            p.rect(x - 2, y - 3, 5, 4, mix(hex('#4a4460'), col, Math.min(1, s * 1.4)));
            glowAt(p, x, y, 9, 8, col, Math.min(1, s * 1.2));
        }
    });
    // Meters up both stacks of speakers, along the lip of the stage, and round the arch.
    c.live.push((p, m) => {
        if (!showing)
            return;
        const dim = dark ? 1 : 0.75;
        for (const [e, x] of [[-1, 95], [1, 387]])
            for (let s = 0; s < 2; s++) {
                const v = bar(m, s * 3 + (e > 0 ? 1 : 0), 7) * 30;
                for (let r = 0; r < 30; r++) {
                    const on = Math.max(0, Math.min(1, v - r));
                    p.rect(x + (e > 0 ? s : -s) * 4, 203 - r * 5, 3, 3, r > 24 ? [255, 70, 90] : r > 17 ? [255, 214, 80] : neon[s], (0.12 + 0.88 * on) * dim);
                }
            }
        for (let k = 0; k < 40; k++) {
            const v = bar(m, Math.abs(k - 19.5) * 0.9, 18);
            const col = neon[k % 2];
            p.rect(120 + k * 6, 203, 5, 3, col, (0.15 + 0.85 * v) * dim);
            if (dark && v > 0.4 && k % 3 === 0)
                glowAt(p, 122 + k * 6, 204, 9, 8, col, 0.7 * v);
        }
    });
    // On the loud parts: lamps full on the crowd, every other beat, and jets of cold smoke each eight.
    c.live.push((p, m) => {
        if (!showing || !m.on)
            return;
        const loud = Math.min(1, Math.max(0, m.energy - 0.58) * 3.4);
        if (loud < 0.02)
            return;
        const k = flare(m.t) * loud;
        if (k > 0.02) {
            for (let q = 0; q < 8; q++) {
                const x = 156 + q * 24;
                const y = 50 + ((q - 3.5) / 3.5) ** 2 * 16;
                p.rect(x - 3, y - 2, 7, 5, mix([90, 80, 90], [255, 246, 214], k));
                glowAt(p, x, y, 22, 18, [255, 226, 170], 0.85 * k * (0.4 + 0.6 * LIT));
            }
            glowAt(p, 240, 214, 250, 46, [255, 220, 170], 0.5 * k * LIT);
        }
        const u = mod(m.t, 8) / 2.6;
        if (u < 1)
            for (const x of [136, 200, 280, 344])
                for (let q = 0; q < 11; q++) {
                    const up = Math.min(1, u * 3.2) * (q / 10);
                    const y = 178 - up * 96 * loud;
                    const r = 3 + q * 1.3 + u * 5;
                    glowAt(p, x + Math.sin(q * 1.9 + m.clock * 2) * q * 0.35, y, r, r, dark ? mix(neon[mod(Math.floor(m.t / 8), 4)], [255, 255, 255], 0.6) : [255, 255, 255], 0.75 * (1 - u) * (1 - q * 0.045));
                }
    });
    // Flags on tall poles; balloons let go over the crowd.
    const poles = [22, 62, 414, 458, -82];
    for (let x = -330; x > L; x -= 90)
        poles.push(x);
    for (let x = 800; x < R; x += 90)
        poles.push(x);
    danceTent(c, neon);
    trucks(c, neon);
    poles.forEach((x, k) => {
        fg.rect(x, 74 + (k % 2) * 16, 2, 150, hex('#d9d4e2'));
        c.live.push((p, m) => {
            const col = ramp(t([pal.accent, pal.primary, pal.secondary, hex('#f0c653')][k % 4]));
            const y = 74 + (k % 2) * 16;
            for (let i = 0; i < 30; i++) {
                const w = Math.sin(i * 0.32 - m.clock * 5 + k) * (1 + i * 0.09) + (m.on ? m.bass * (1 + i * 0.09) * 1.6 * Math.sin(i * 0.2 - m.clock * 3) : 0);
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
                if (x < c.from - 10 || x > c.to + 10)
                    continue;
                const j = m.on ? Math.round(6 * leap(m.t + k + r) * amp) : 0;
                const s = 3 + r * 0.6;
                const shirt = t(mix(hex(TOPS[(k * 3 + r) % 8]), [30, 24, 50], dark ? 0.35 : 0.1));
                const skin = t(mix(hex(SKINS[(k * 2 + r) % 5]), [30, 24, 50], dark ? 0.25 : 0));
                p.rect(x - s, y - j, s * 2 + 1, 12, shirt);
                flat(p, ell(x, y - 5 - j, Math.round(s + 0.5), Math.round(s + 0.5)), skin);
                p.rect(x - s, y - 9 - r - j, s * 2 + 1, 3 + (r >> 1), t(hex(HAIRS[(k * 3) % 5])));
                if (m.energy > 0.45 && (k * 5 + r) % 3 === 0)
                    for (const e of [-1, 1])
                        p.line(x + e * s, y - j, x + e * (s + 2), y - 12 - j - 2 * m.energy, skin);
                // Sunglasses and sequins catch the light with the highs.
                if (!dark && m.on && (k * 3 + r) % 4 === 0) {
                    const v = m.highs * Math.max(0, Math.sin(m.clock * 2.6 + k * 2.4 + r));
                    if (v > 0.1)
                        for (const [i, jj, q] of [[0, 0, 1], [1, 0, 0.7], [-1, 0, 0.7], [0, 1, 0.7], [0, -1, 0.7]])
                            p.set(x + 1 + i, y - 5 - j + jj, [255, 255, 250], Math.min(1, v * 1.5) * q);
                }
                if (dark && m.energy < 0.4 && (k * 5 + r) % 6 === 0)
                    p.rect(x + 3, y - 14, 2, 3, [214, 232, 255]);
                // Everybody has a band on their wrist that lights: waves of them, out from the stage.
                if (dark && showing && m.on) {
                    const wave = 0.5 + 0.5 * Math.cos(Math.PI * (m.t - Math.abs(x - 240) * 0.012 - r * 0.25));
                    const v = wave ** 3 * (0.3 + 0.7 * m.energy);
                    if (v > 0.08)
                        p.rect(x + ((k + r) % 2 ? s : -s - 1), y - (m.energy > 0.45 ? 13 : 1) - j, 2, 2, neon[mod(Math.floor((Math.abs(x - 240) + m.t * 20) / 70), 4)], v);
                }
            }
        }
    });
    // Lasers over everyone's heads: a fan from the arch, sheets from the towers, and up off the stage as it builds.
    c.live.push((p, m) => {
        if (!showing || !m.on)
            return;
        // (Thin and sharp: it's the highs that burn in these.)
        const s = LIT * (0.12 + 0.28 * m.energy + 0.7 * m.highs);
        const many = 3 + 17 * m.energy;
        for (let q = 0; q < 18; q++) {
            const u = ((q % 2 ? 1 : -1) * Math.ceil(q / 2)) / 9;
            laser(p, 240, 45, Math.PI + way(m, u) * 1.28, 330, LASERS[mod(Math.floor(m.t / 8), 4)], s * Math.min(1, Math.max(0, many - q)), B);
        }
    });
    c.live.push((p, m) => {
        if (!showing || !m.on)
            return;
        for (const [n, x] of TOWERS.entries()) {
            // The left tower plays the middle of the song, the right one the highs.
            const s = LIT * (0.12 + 0.28 * m.energy + 0.65 * (n ? m.highs : m.mids));
            const d = n ? -1 : 1;
            const col = LASERS[mod(Math.floor(m.t / 8) + 1 + n, 4)];
            for (let q = 0; q < 9; q++) {
                const on = Math.min(1, Math.max(0, 1.5 + 10 * m.energy - q));
                laser(p, x, 92, d * (0.95 + way(m, (q - 4) / 4, 1 + n) * 0.8), 300, col, s * on, B);
            }
            glowAt(p, x, 94, 16, 13, col, 0.8 * s);
            p.rect(x - 2, 93, 5, 3, mix(col, [255, 255, 255], 0.5), Math.min(1, s + 0.2));
        }
        // From the floor of the stage, past the top of the arch.
        const rise = Math.max(0, m.energy - 0.45) * 1.8;
        if (rise > 0.02)
            for (let q = 0; q < 12; q++)
                laser(p, 126 + q * 20.7, 180, way(m, (q - 5.5) / 5.5, 3) * 0.7, 210, LASERS[mod(q + Math.floor(m.t / 8), 2) + 2], LIT * rise * (0.2 + 0.7 * m.bass));
    });
    // Paper let go over everyone at the very loudest.
    c.live.push((p, m) => {
        const k = Math.min(1, Math.max(0, m.energy - 0.72) * 6);
        if (m.on && showing)
            for (let q = 0; q < 130 * k; q++) {
                const y = mod(q * 37.7 + m.clock * (26 + (q % 5) * 5), 250) - 10;
                const x = L + mod(q * 71.3, R - L) + Math.sin(m.clock * 1.4 + q) * 9;
                if (x < c.from || x > c.to)
                    continue;
                const turn = Math.sin(m.clock * 5 + q * 2);
                p.rect(x, y, Math.abs(turn) > 0.4 ? 3 : 1, 2, mix(neon[q % 4], [255, 255, 255], turn > 0 ? 0.35 : 0), dark ? 0.85 : 1);
            }
    });
    // Our patch: a barrier, a blanket, a cooler, cups, a totem.
    for (let y = 246; y < B; y++)
        for (let x = L; x < R; x++)
            fg.set(x, y, bayer(x, y) < 0.24 ? g[3] : bayer(x + 1, y) < 0.16 ? g[1] : g[2]);
    laid(c, 176, 207);
    c.live.push((p) => {
        const b = ramp(t(hex('#a9a4bc')));
        for (let x = Math.floor(c.from / 46) * 46; x < c.to; x += 46) {
            paint(p, box(x, 236, 44, 3), b, { sh: 1, hi: 1 });
            for (let i = 2; i < 44; i += 6)
                p.rect(x + i, 239, 1, 13, b[1]);
            p.rect(x, 252, 44, 2, b[2]);
            p.line(x + 3, 253, x - 2, 257, b[1]);
            p.line(x + 41, 253, x + 46, 257, b[1]);
        }
    });
    patch(c);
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
        frontRow(c, neon, Math.max(290, B - 16), 70, [[-196, -28], [540, 640]]);
    // Bunting strung over our heads, and the long grass at the edge of the field.
    const [l, e] = [c.edge.l, c.edge.r];
    for (const [x0, d] of [[l, 1], [e, -1]])
        for (let k = 0; k < 6; k++) {
            const at = (u) => T + 58 - (u / 108) ** 0.7 * 64;
            for (let i = 0; i < 18; i++)
                c.close.rect(x0 + d * (k * 18 + i), at(k * 18 + i), 1, 2, INK);
            const y = Math.round(at(k * 18 + 9));
            const x = x0 + d * (k * 18 + 9);
            paint(c.close, poly([[x - 8, y + 1], [x + 8, y + 1], [x, y + 20]]), ramp([pal.primary, hex('#f0c653'), pal.accent][k % 3]), { sh: 3, hi: 1 });
        }
    for (const [x0, d] of [[l, 1], [e, -1]])
        for (let k = 0; k < 34; k++) {
            const v = q();
            const x = x0 + d * v * v * 92;
            const up = (14 + q() * 34) * (1.1 - v * 0.7);
            const bend = (q() - 0.5) * 22;
            paint(c.close, limb([[x, B + 4], [x + bend * 0.3, B - up * 0.6], [x + bend, B - up]], [1.5, 1.2, 0.5]), ramp(k % 3 ? '#5f9a4a' : '#7fae52'), { sh: 1, hi: 1, line: false });
            if (k % 6 === 0)
                paint(c.close, ell(Math.round(x + bend), Math.round(B - up), 3), ramp(k % 4 ? '#f4efe6' : '#e2657a'), { sh: 1, hi: 1 });
        }
}
/** The dance tent, off to the left: white peaks, dark inside, and its own lights going. */
function danceTent(c, neon) {
    const { fg, pal } = c;
    const dark = isDark(c.time);
    const t = tintOf(c);
    const [x0, x1] = [-248, -112];
    c.touch.push({ id: 'dance-tent', kind: 'poke', x: x0, y: 112, w: x1 - x0, h: 94 });
    fg.rect(x0 + 6, 158, x1 - x0 - 12, 50, hex('#1c1730'));
    const cloth = ramp('#f4efe6');
    const top = (x) => {
        // Three peaks, slack between them.
        const u = mod((x - x0) / 45.4, 1);
        return 154 - 38 * Math.abs(u * 2 - 1) ** 1.9 * (x - x0 < 12 || x1 - x < 12 ? 0.3 : 1);
    };
    for (let x = x0; x <= x1; x++) {
        const y = Math.round(top(x));
        const hem = 166 + Math.round(3 * Math.sin(((x - x0) / 15.1) * Math.PI));
        const u = mod((x - x0) / 45.4, 1);
        for (let j = y; j < hem; j++)
            fg.set(x, j, j - y < 1 || hem - j < 2 ? cloth[0] : u < 0.5 ? cloth[bayer(x, j) < u * 1.4 ? 1 : 2] : cloth[bayer(x, j) < (u - 0.5) * 1.6 ? 3 : 2]);
        if (hem - 5 > y)
            fg.rect(x, hem - 5, 1, 3, Math.floor((x - x0) / 15.1) % 2 ? pal.primary : pal.accent);
    }
    for (const x of [x0 + 45, x0 + 91])
        fg.rect(x, 98, 1, 20, INK);
    for (const [x, d] of [[x0, -1], [x1, 1]]) {
        paint(fg, limb([[x - d * 3, 166], [x - d * 3, 206]], [1.6, 1.6]), ramp('#b9bfd0'), { sh: 1, hi: 1 });
        fg.line(x, 166, x + d * 18, 206, INK);
    }
    c.live.push((p, m) => {
        const s = m.since('dance-tent');
        const go = s < 3 ? 1 - s / 3 : 0;
        const n = Math.floor(m.t + (go ? m.clock * 6 : 0));
        const a = Math.min(1, (m.on ? 0.3 + 0.7 * m.energy : 0.25) + go);
        for (const x of [x0 + 45, x0 + 91])
            paint(p, poly([[x + 1, 98], [x + 13, 101 + Math.round(Math.sin(m.clock * 5 + x))], [x + 1, 106]]), ramp(t(pal.secondary)), { sh: 1, hi: 1 });
        // A ball of light, its beams sweeping the inside.
        for (let k = 0; k < 7; k++) {
            const g = 0.35 + (k / 6) * 2.45 + 0.22 * swing(m.t + k, 2);
            const col = neon[mod(k + n, 4)];
            for (let d = 8; d < 74; d++) {
                const [x, y] = [-180 + Math.cos(g) * d, 172 + Math.sin(g) * d * 0.5];
                const w = 1 + d * 0.07;
                if (y < 206 && x > x0 + 12 && x < x1 - 12)
                    for (let e = -w; e <= w; e++)
                        screen(p, x, y + e, col, (0.25 + 0.35 * m.pulse) * a * (1 - d / 100));
            }
        }
        flat(p, ell(-180, 172, 3), mix(neon[mod(n, 4)], [255, 255, 255], 0.7));
        glowAt(p, -180, 186, 74, 26, neon[mod(n, 4)], (dark ? 0.55 : 0.35) * a);
        // Hands up inside.
        for (let k = 0; k < 13; k++) {
            const x = x0 + 14 + k * 9;
            const j = m.on && m.on ? Math.round(3 * leap(m.t + k)) : 0;
            flat(p, ell(x, 198 - j, 3), [14, 10, 26]);
            p.rect(x - 4, 201 - j, 9, 6, [14, 10, 26]);
            p.rect(x - 1, 195 - j, 3, 1, neon[mod(n + k, 4)]);
            if (k % 3 === 0)
                p.line(x + 4, 202 - j, x + 6, 190 - j, [14, 10, 26]);
        }
    });
}
/** Two food trucks on the right, hatches up and a string of bulbs between. */
function trucks(c, neon) {
    const { fg, pal } = c;
    const dark = isDark(c.time);
    const t = tintOf(c);
    const trade = [[506, pal.accent, 'TACOS', '#c8662c', 2], [586, hex('#5fb8c0'), 'ICES', '#f2a7c3', 6]];
    for (const [x, col, name] of trade) {
        const r = ramp(col);
        paint(fg, blob([[x, 206], [x, 150], [x + 4, 144], [x + 58, 144], [x + 62, 150], [x + 70, 172], [x + 71, 206]], 3), r, { sh: 5, hi: 2 });
        fg.rect(x + 1, 186, 69, 6, hex('#f4efe6'));
        // The hatch, a counter under it.
        fg.rect(x + 8, 160, 42, 20, hex('#33263a'));
        paint(fg, box(x + 5, 180, 48, 4), ramp('#c9ced8'), { sh: 1, hi: 1 });
        paint(fg, poly([[x + 57, 156], [x + 62, 156], [x + 67, 174], [x + 57, 174]]), ramp('#8fc0d8'), { sh: 1, hi: 1 });
        for (const e of [14, 56]) {
            paint(fg, ell(x + e, 206, 8), ramp('#2f2a3a'), { sh: 1, hi: 1 });
            flat(fg, ell(x + e, 206, 3), hex('#b9bfd0'));
        }
        paint(fg, box(x + 10, 128, 42, 13), ramp('#2c2438'), { sh: 1, hi: 1 });
        for (const e of [16, 44])
            fg.rect(x + e, 141, 2, 4, INK);
        c.touch.push({ id: name === 'TACOS' ? 'tacos' : 'ices', kind: 'poke', x, y: 126, w: 72, h: 82 });
    }
    if (dark)
        c.lights.push({ x: 577, y: 176, rx: 110, ry: 46, col: [255, 214, 140], a: 0.8 });
    c.live.push((p, m) => {
        for (const [x, col, name, filling, who] of trade) {
            const s = m.since(name === 'TACOS' ? 'tacos' : 'ices');
            if (dark)
                p.rect(x + 8, 160, 42, 20, [220, 160, 96]);
            // (Only what's above the counter shows.)
            const crew = m.on ? Math.round(1.6 * m.pulse) : 0;
            const hx = x + 22 + (name === 'ICES' ? 8 : 0);
            paint(p, blob([[hx - 6, 180], [hx - 5, 173], [hx + 5, 173], [hx + 6, 180]]), ramp(t(hex('#f4f0ea'))), { sh: 1 });
            paint(p, ell(hx, 169 + crew, 6, 6), ramp(mix(hex(SKINS[who % 5]), [40, 30, 50], dark ? 0.12 : 0)), { sh: 1, hi: 0 });
            p.rect(hx - 6, 162 + crew, 13, 3, t(col));
            for (const e of [-2, 2])
                p.rect(hx + e, 169 + crew, 1, 2, INK);
            if (s < 4) {
                // One, coming right up.
                const up = Math.round(26 * Math.sin(Math.min(1, s / 4) * Math.PI));
                const fx = x + 40;
                if (name === 'TACOS') {
                    paint(p, blob([[fx - 8, 180 - up], [fx - 7, 173 - up], [fx, 170 - up], [fx + 7, 173 - up], [fx + 8, 180 - up]]), ramp(t(hex('#f0c653'))), { sh: 1, hi: 1 });
                    for (let k = -5; k < 6; k += 3)
                        p.rect(fx + k, 170 - up - (k & 1), 3, 2, t(hex(k % 2 ? '#5f9a4a' : filling)));
                }
                else {
                    paint(p, poly([[fx - 4, 174 - up], [fx + 4, 174 - up], [fx, 184 - up]]), ramp(t(hex('#d9a468'))), { sh: 1, hi: 0 });
                    paint(p, ell(fx, 171 - up, 5), ramp(t(hex(filling))), { sh: 1, hi: 1 });
                }
            }
            const r = ramp(t(col));
            const w = ramp(t(hex('#fbf4e8')));
            for (let k = 0; k < 6; k++)
                paint(p, poly([[x + 5 + k * 8, 154], [x + 13 + k * 8, 154], [x + 13 + k * 8, 162], [x + 9 + k * 8, 164], [x + 5 + k * 8, 162]]), k % 2 ? r : w, { sh: 1, hi: 0, line: false });
            bigText(p, x + 31 - name.length * 4, 130, name, mix(t([255, 226, 150]), [255, 255, 255], dark ? 0.6 * m.pulse : 0), 2);
            if (dark) {
                glowAt(p, x + 31, 134, 40, 18, [255, 214, 130], 0.35);
                glowAt(p, x + 29, 172, 40, 24, [255, 200, 120], 0.45);
            }
        }
        // Something on the grill.
        for (let q = 0; q < 5; q++) {
            const age = mod(m.clock * 0.3 + q / 5, 1);
            flat(p, ell(Math.round(564 + age * 9 + Math.sin(age * 6 + q) * 3), Math.round(142 - age * 30), 2 + Math.round(age * 4)), t([236, 232, 244]), 0.3 * (1 - age));
        }
        for (let i = 0; i <= 200; i++) {
            const u = mod(i, 100) / 100;
            const y = 122 + 48 * 0.5 * u * (1 - u);
            p.set(472 + i, y, INK, 0.8);
            if (i % 14 === 7) {
                const on = dark && (!m.on || mod((i / 14) | 0, 2) === mod(Math.floor(m.t), 2));
                p.rect(471 + i, y + 1, 3, 3, on ? [255, 248, 214] : t([236, 200, 140]));
                if (on)
                    glowAt(p, 472 + i, y + 2, 10, 10, neon[3], 0.6);
            }
        }
    });
    for (const x of [472, 572, 672])
        fg.rect(x, 120, 2, 88, hex('#8a6a4a'));
}
/** Our patch of grass: friends on a blanket with the cooler to the left, our tent to the right. */
function patch(c) {
    const { fg, near, pal } = c;
    const dark = isDark(c.time);
    const h = HOURS[c.time];
    const t = tintOf(c);
    const rug = poly([[-176, 262], [-84, 262], [-72, 288], [-190, 288]]);
    growing(c, () => {
        for (let y = 262; y < 288; y++)
            for (let x = -190; x < -72; x++)
                if (rug.has(x, y)) {
                    const u = Math.floor((x + 131) / (4 + (y - 250) * 0.16)) & 1;
                    const v = Math.floor((y - 262) / 5) & 1;
                    fg.set(x, y, u && v ? ramp(pal.accent)[1] : u || v ? pal.accent : hex('#f4efe6'));
                }
    });
    paint(fg, box(-66, 262, 28, 17), ramp(pal.primary), { sh: 3, hi: 1 });
    paint(fg, box(-69, 257, 34, 6), ramp('#f4efe6'), { sh: 1, hi: 1 });
    paint(fg, box(-60, 249, 4, 8), ramp('#5f9a6a'), { sh: 1, hi: 1 });
    paint(fg, box(-52, 251, 5, 6), ramp('#e2574c'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'friends', kind: 'poke', x: -168, y: 228, w: 80, h: 54 });
    c.live.push((p, m) => {
        // Sitting down, legs out; up on their feet when it's loud, or when they're called.
        const up = m.energy > 0.72 || m.since('friends') < 5;
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        for (const [x, q, col, legs, d] of [[-150, 4, '#f0c653', '#4a5a8a', 1], [-108, 3, '#5a9ad0', '#8a4a5a', -1]]) {
            const l = { ...someone(q, up ? 'up' : 'glass', shade), top: col, bottom: legs };
            if (up)
                extra(p, x, 276, l, m.t + q, 0.4 + 0.6 * m.energy, m.pace);
            else {
                shadow(p, x + d * 5, 278, 17, 0.26);
                const bob = Math.round(m.dip * 1.5);
                extra(p, x, 288 + bob, { ...l, bottom: legs }, m.t + q, 0.05, m.pace);
                // (Folded away under them.)
                for (let y = 278; y < 290; y++)
                    for (let i = x - 12; i < x + 13; i++)
                        if (rug.has(i, y)) {
                            const u = Math.floor((i + 131) / (4 + (y - 250) * 0.16)) & 1;
                            const v = Math.floor((y - 262) / 5) & 1;
                            p.set(i, y, t(u && v ? ramp(pal.accent)[1] : u || v ? pal.accent : hex('#f4efe6')));
                        }
                paint(p, limb([[x, 276], [x + d * 14, 273], [x + d * 25, 278]], [4, 3.4, 2.8]), ramp(t(hex(legs))), { sh: 1, hi: 1 });
                paint(p, box(x + d * 27 - 3, 273, 5, 6), ramp(t(hex('#3a3448'))), { sh: 1, hi: 0 });
            }
        }
    });
    // The tent, in front of the barrier: touch it for the lantern inside.
    const on = c.is('our-tent', dark);
    c.touch.push({ id: 'our-tent', kind: 'flip', x: 548, y: 226, w: 100, h: 56 });
    const cloth = ramp(on && dark ? '#ffb45a' : '#e88a3c');
    paint(near, poly([[600, 228], [648, 276], [624, 282], [582, 232]]), ramp(mix(hex('#e88a3c'), hex('#7a3a3a'), 0.3)), { sh: 4, hi: 0 });
    paint(near, poly([[588, 226], [602, 226], [626, 282], [548, 282]]), cloth, { sh: 5, hi: 2 });
    paint(near, poly([[588, 238], [604, 281], [572, 281]]), ramp(on ? '#fff0b8' : '#4a2f3a'), { sh: on ? 0 : 2, hi: 0 });
    near.line(588, 226, 588, 238, cloth[0]);
    for (const [a, b, u, v] of [[548, 282, 536, 288], [648, 276, 658, 281], [588, 226, 560, 286]])
        near.line(a, b, u, v, hex('#e8e2f0'));
    if (on) {
        c.lights.push({ x: 588, y: 276, rx: 90, ry: 40, col: [255, 200, 110], a: dark ? 1.3 : 0.2 });
        c.live.push((p, m) => glowAt(p, 588, 262, 44, 34, [255, 210, 130], (dark ? 0.5 : 0.2) + 0.12 * m.pulse));
    }
    // Boots left outside.
    for (const x of [610, 618])
        paint(near, blob([[x - 3, 288], [x - 3, 278], [x + 2, 278], [x + 2, 284], [x + 6, 286], [x + 6, 288]], 3), ramp('#4f86b8'), { sh: 1, hi: 1 });
}
export function carnival(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c);
    c.outdoors = true;
    c.floor = [[156, 280], [366, 280], [44, 290], [434, 290]];
    c.wall = [];
    const t = tintOf(c);
    const far = hex(h.far);
    const dark = isDark(time);
    const lights = c.is('fair-lights', time !== 'day');
    sky(c, L, T, R - L, 190 - T, { sun: time === 'day' ? [40, 36] : [46, 118], r: 15, clouds: 0 });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.1 : 0.45, to: 160, low: time === 'dawn' || time === 'dusk', hole: time === 'day' ? { x: 40, y: 36, r: 15 } : { x: 46, y: 118, r: 21 } });
    // (Undergrowth, so that there's no sky between their feet.)
    const under = dye(tones('#1c3018', '#2c4824', '#3f6430'), h.amb, far, time === 'day' ? 0.2 : 0.34);
    for (let x = L; x < R; x++)
        for (let y = Math.round(180 + 4 * Math.sin(x * 0.21) + 3 * Math.sin(x * 0.083)); y < 212; y++)
            bg.set(x, y, under[(x * 7 + y * 5) % 11 < 4 ? 2 : (x + y * 3) % 5 < 2 ? 0 : 1]);
    for (let x = L; x < R; x += 15)
        leafy(bg, x, 206, 38 + (Math.abs(x * 7) % 19), dye(tones('#26401f', '#3c6030', '#5c8a44', '#8ab45c', '#c0dc88'), h.amb, far, time === 'day' ? 0.16 : 0.3), h.side, 40 + x, { full: 0.5 });
    if (time === 'night') {
        // Fireworks when it gets loud.
        c.liveBg.push((p, m) => {
            const k = Math.floor(m.t / 2);
            const u = mod(m.t / 2, 1);
            if (!m.on || m.energy < 0.4)
                return;
            const x = 20 + mod(k * 163, 440);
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
    distance(c, 0.15);
    // The coaster, and a slide to come down on a mat.
    coaster(c);
    helter(c, lights);
    // Balloons tethered behind the tents, glowing in turn when their burners go.
    const envelopes = [[hex('#e8482c'), hex('#f0b42c'), hex('#e87a2c'), hex('#8a8a34')], [vivid(pal.accent, 0.56), hex('#f4e8d0')], [vivid(pal.primary, 0.5), hex('#f0c43c'), hex('#d8402c')]];
    c.touch.push({ id: 'balloons', kind: 'poke', x: 116, y: 40, w: 130, h: 90, far: true });
    const TETHERED = [[2, 132, 66, 15], [1, 226, 104, 20], [0, 178, 82, 30]];
    c.flyers.push(() => TETHERED.map(([, x, y, r]) => ({ x, y, r, rate: 0.35 })));
    c.liveBg.push((p, m) => {
        for (const [k, x, y, r] of TETHERED) {
            const s = m.since('balloons');
            const own = m.on ? Math.max(0, 1 - mod(m.t - k * 1.4, 4) / 1.5) : Math.max(0, Math.sin(m.clock * 0.7 + k * 2) - 0.6) * 2.4;
            const fire = Math.max(own * (dark ? 1 : 0.5), dark ? 0.4 : 0, s < 2.5 ? 1 - s / 2.5 : 0);
            const sway = Math.round(Math.sin(m.clock * 0.4 + k * 2) * 2);
            // (The bass lifts them on their ropes.)
            const up = m.on ? Math.round(3 * m.bass) : 0;
            p.line(x + sway, y - up + r * 1.6, x, 210, t(INK), 0.5);
            balloon(p, x + sway, y - up, r, envelopes[k], fire, t, h.side, k !== 2);
        }
    });
    distance(c, 0.35);
    c.rate = 0.55;
    const bulbs = [[255, 226, 140], [255, 130, 150], [130, 230, 255], [255, 255, 240]];
    // The wheel: big, slow, lit; its spokes chase on the beat. Touch it to send it round.
    c.touch.push({ id: 'wheel', kind: 'poke', x: 270, y: 22, w: 160, h: 160, far: true }, { id: 'fair-lights', kind: 'flip', x: 112, y: 92, w: 150, h: 22 });
    const [cx, cy, RR] = [350, 104, 78];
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
        // Going round with its lights on, it draws itself in rings: the bass at the hub, the highs at the rim.
        if (lights && dark)
            for (let d = 13; d < RR + 9; d++) {
                const ring = Math.floor(d / 3.2);
                const col = [hex('#ffe08a'), hex('#ff9a3c'), hex('#ff5a3c'), hex('#ffc23c'), hex('#b8e05a'), hex('#ff7a4c')][ring % 6];
                const v = (d > RR - 3 ? 0.62 : 0.5) * (0.3 + 0.25 * m.energy + (m.on ? 0.65 * heard(m, Math.min(1, d / RR)) : 0.15)) * (d % 3.2 < 2 ? 1 : 0.3);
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
            glowAt(p, cx, cy, 118, 118, bulbs[mod(Math.floor(m.t / 4), 4)], (dark ? 0.2 : 0.08) + 0.22 * m.mids);
        // By day the sun runs round its rim with the highs.
        if (!dark && m.on)
            for (let k = 0; k < 16; k++) {
                const v = m.highs * Math.max(0, Math.sin(k * 2.4 + m.clock * 1.8));
                const [x, y] = [cx + Math.cos(turn + k * 0.3927) * (RR - 3), cy + Math.sin(turn + k * 0.3927) * (RR - 3)];
                if (v > 0.1)
                    for (const [i, j, q] of [[0, 0, 1], [1, 0, 0.7], [-1, 0, 0.7], [0, 1, 0.7], [0, -1, 0.7], [2, 0, 0.3], [-2, 0, 0.3]])
                        p.set(x + i, y + j, [255, 255, 246], Math.min(1, v * 1.4) * q);
            }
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
                    p.rect(x + i, wall - 2, 2, 2, on ? [255, 250, 214] : mix([230, 150, 90], [255, 240, 200], 0.8 * m.highs));
                }
            // The canvas breathes with the bass.
            if (m.on)
                for (let i = -Math.round(w / 2) + 6; i < w / 2 - 6; i++) {
                    const v = m.bass * Math.max(0, Math.sin(i * 0.16 + m.clock * 1.1 + k));
                    if (v > 0.12 && Math.abs(i) > 15)
                        for (let y = 176; y < 222; y++)
                            if ((x + i + y) % 2)
                                p.set(x + i, y, t([255, 250, 236]), 0.2 * v);
                }
        });
        if (lights)
            c.lights.push({ x, y: 226, rx: 90, ry: 50, col: [255, 204, 120], a: dark ? 1.2 : 0.4 });
    };
    top(-72, 132, 0);
    for (let x = -238; x > L - 60; x -= 150)
        top(x, 120, 1);
    // A hoopla stall and a popcorn cart, someone running each.
    const shade = { ambient: dark ? [204, 176, 186] : h.fig, rim: dark ? [255, 206, 130] : h.rim, a: 0.5, side: h.side };
    moved(c, 86, () => c.live.push((p, m) => {
        extra(p, 408, 236, { top: '#e2574c', skin: '#d9a07a', hair: '#c8662c', hairStyle: 'cap', arms: m.energy > 0.5 ? 'one' : 'glass', shade }, m.t, 0.4 + 0.5 * m.energy, m.pace);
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
            const y = 208 - (m.on && mod(k + m.near, 2) ? 2 * m.dip : 0);
            if (Math.abs(x - 408) < 9)
                continue;
            const r = ramp(t(hex(['#f2a7c3', '#f0c653', '#a98ae0', '#8fd6a0', '#7fc4e0'][k])));
            for (const e of [-3, 3])
                paint(p, ell(x + e, Math.round(y) - 5, 2), r, { sh: 0, hi: 0 });
            paint(p, ell(x, Math.round(y), 5, 5), r, { sh: 1, hi: 1 });
            for (const e of [-2, 2])
                p.set(x + e, y - 1, INK);
        }
    }));
    moved(c, -96, () => {
        c.touch.push({ id: 'popcorn', kind: 'poke', x: 158, y: 176, w: 48, h: 64 });
        stands(c, box(163, 178, 38, 62), 240);
        c.live.push((p, m) => {
            // Popcorn, jumping.
            const px = 182;
            paint(p, box(px - 19, 212, 38, 20), ramp(t(hex('#d8404a'))), { sh: 3, hi: 1 });
            for (const x of [px - 11, px + 11]) {
                paint(p, ell(x, 235, 6), ramp(t(hex('#4a4460'))), { sh: 1 });
                flat(p, ell(x, 235, 2), t(hex('#e3ab3a')));
            }
            p.rect(px - 17, 186, 34, 26, mix(t(hex('#d8ecf2')), [255, 226, 160], lights ? 0.6 : 0.1));
            for (let k = 0; k < 40; k++) {
                const jump = k % 4 === 0 ? (m.on ? 14 * m.highs * Math.abs(Math.sin(m.clock * 7 + k * 1.3)) + 4 * m.pulse : 3 * Math.abs(Math.sin(m.clock * 2 + k))) + (m.since('popcorn') < 2 ? 9 * Math.abs(Math.sin(m.clock * 9 + k)) : 0) : 0;
                p.rect(px - 16 + ((k * 11) % 31), 210 - (k % 5) * 2 - Math.min(18, jump), 2, 2, k % 3 ? [255, 246, 214] : [250, 214, 130]);
            }
            for (const x of [px - 18, px + 17])
                p.rect(x, 184, 2, 30, t(hex('#e3ab3a')));
            paint(p, blob([[px - 23, 186], [px - 16, 176], [px + 16, 176], [px + 23, 186]]), ramp(t(hex('#d8404a'))), { sh: 2, hi: 1 });
            p.text(px - 11, 219, 'CORN', t([255, 246, 220]));
            if (lights)
                glowAt(p, px, 198, 40, 30, [255, 220, 140], 0.4);
        });
    });
    stands(c, box(456, 170, 82, 76), 246);
    // People about: a child with a balloon, a pair sharing floss.
    c.live.push((p, m) => {
        if (time !== 'dawn') {
            extra(p, 556, 244, { top: '#f0c653', bottom: '#5a6a9a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'one', shade }, m.t, 0.3 + 0.6 * m.energy, m.pace);
            const by = 176 - 2 * m.dip + Math.sin(m.clock) * 2;
            p.line(570, 212, 573, by + 10, t([240, 236, 246]));
            paint(p, ell(573, Math.round(by), 8, 10), ramp(t(pal.primary)), { sh: 3, hi: 2 });
            extra(p, -34, 246, someone(2, 'glass', shade), m.t, 0.5 * m.energy, m.pace);
            extra(p, -14, 248, someone(5, 'down', shade), m.t + 1, 0.5 * m.energy, m.pace);
            paint(p, ell(-23, 218, 7, 6), ramp(t(hex('#f7a9cc'))), { sh: 2, hi: 2 });
            p.line(-23, 224, -24, 232, t([250, 246, 240]));
        }
        else
            extra(p, -8, 246, { top: '#5a7a8a', skin: '#d9a07a', hair: '#a3a3ab', hairStyle: 'cap', arms: 'mop', shade }, m.t, 0.3 * m.energy, m.pace);
    });
    striker(c, lights, shade);
    carousel(c, lights, bulbs);
    // Bunting and festoon bulbs from tent to post to post to the carousel.
    for (const x of [104, 432]) {
        paint(fg, limb([[x, 232], [x, 82]], [1.8, 1.4]), ramp('#8a5a3c'), { sh: 1, hi: 1 });
        paint(fg, ell(x, 80, 3), ramp(pal.accent), { sh: 1, hi: 1 });
    }
    c.live.push((p, m) => {
        for (const [a, b, y, y1, sag] of [[L, -238, 100, 100, 14], [-238, -72, 100, 100, 24], [-72, 104, 100, 84, 24], [104, 432, 84, 84, 30], [432, 640, 84, 104, 26]]) {
            if (b < c.from || a > c.to)
                continue;
            const n = Math.round(b - a);
            for (let i = 0; i <= n; i++) {
                const u = i / n;
                const x = a + i;
                const yy = y + (y1 - y) * u + sag * 4 * u * (1 - u);
                p.set(x, yy, INK, 0.7);
                if (i % 14 === 7) {
                    const k = Math.floor(i / 14);
                    if (k % 2)
                        paint(p, poly([[x - 4, yy + 1], [x + 4, yy + 1], [x + (m.on ? 4 * m.mids * swing(m.t + (k >> 1), 2) : 0), yy + 9 + m.dip]]), ramp(t([pal.primary, pal.accent, pal.secondary][k % 3])), { sh: 1, hi: 0 });
                    else {
                        const on = lights && (!m.on || mod(k / 2 + Math.floor(m.t), 2) === 0);
                        p.rect(x - 1, yy + 1, 3, 3, on ? [255, 250, 220] : lights ? [220, 150, 90] : [170, 150, 150]);
                        if (on)
                            glowAt(p, x, yy + 2, 12, 12, bulbs[k % 3], m.on ? 0.35 + 0.6 * m.highs : 0.7);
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
    // Close to: a string of big bulbs low over us, straw bales to sit on.
    const { close } = c;
    for (const [e, d] of [[c.edge.l, 1], [c.edge.r, -1]]) {
        for (let i = 0; i < 104; i++)
            close.rect(e + d * i, T + 44 - (i / 104) ** 0.7 * 48, 1, 2, INK);
        for (let k = 0; k < 4; k++) {
            const [x, y] = [e + d * (12 + k * 24), Math.round(T + 47 - ((12 + k * 24) / 104) ** 0.7 * 48)];
            close.rect(x - 2, y, 5, 4, hex('#4a4460'));
            paint(close, ell(x, y + 9, 5, 6), ramp(lights ? '#ffe9a0' : '#c8b8b0'), { sh: lights ? 0 : 2, hi: 2, line: !lights });
        }
        paint(close, poly([[e - d * 6, B - 40], [e + d * 58, B - 38], [e + d * 66, B - 30], [e + d * 66, B + 4], [e - d * 6, B + 4]]), ramp('#d8b060'), { sh: 5, hi: 2 });
        for (let k = 0; k < 60; k++) {
            const [x, y] = [e + d * q() * 62, B - 34 + q() * 38];
            close.line(x, y, x + (q() - 0.5) * 12, y + (q() - 0.5) * 4, hex(k % 2 ? '#f0d488' : '#a87c3c'));
        }
        for (const x of [18, 46])
            close.rect(e + d * x, B - 39, 2, 43, hex('#8a4a3a'));
    }
}
/** The coaster: up out of the trees, two humps and away, a train on it now and then. */
function coaster(c) {
    const { bg, R, pal } = c;
    const t = tintOf(c);
    const x0 = 474;
    const track = (x) => 162 - 58 * Math.exp(-(((x - 560) / 28) ** 2)) - 34 * Math.exp(-(((x - 630) / 24) ** 2)) + 46 * Math.max(0, 1 - (x - x0) / 26) ** 2;
    for (let x = x0; x < R; x++) {
        bg.rect(x, track(x), 1, 2, t(hex('#f4efe6')));
        if (x % 9 === 0)
            bg.rect(x, track(x) + 2, 1, 212 - track(x), t(hex('#b9b0c0')));
    }
    c.liveBg.push((p, m) => {
        const u = mod(m.clock * 60, Math.max(520, R - x0 + 60));
        for (let k = 0; k < 4; k++) {
            const x = x0 + u - k * 11;
            if (x > x0 + 2 && x < R)
                paint(p, box(Math.round(x), Math.round(track(x)) - 7, 9, 7), ramp(t(pal.accent)), { sh: 1, hi: 1 });
        }
    });
}
/** A helter-skelter beyond the tents: someone's always on their way down. */
function helter(c, lights) {
    const { bg, pal } = c;
    const t = tintOf(c);
    const x = -18;
    const half = (y) => 9 + (y - 92) * 0.1;
    const a = ramp(t(hex('#fbf4e8')));
    const b = ramp(t(pal.secondary));
    for (let y = 92; y < 214; y++)
        for (let i = -Math.round(half(y)); i <= half(y); i++) {
            const r = Math.floor((y + i * 0.4) / 9) & 1 ? a : b;
            bg.set(x + i, y, Math.abs(i) > half(y) - 1 ? r[0] : i > half(y) * 0.4 ? r[1] : i < -half(y) * 0.5 ? r[3] : r[2]);
        }
    paint(bg, box(x - 13, 88, 27, 5), ramp(t(pal.accent)), { sh: 1, hi: 1 });
    paint(bg, box(x - 7, 74, 15, 14), a, { sh: 3, hi: 1 });
    bg.rect(x - 3, 78, 6, 10, t(hex('#5a3a44')));
    paint(bg, poly([[x - 12, 75], [x, 56], [x + 12, 75]]), ramp(t(pal.accent)), { sh: 3, hi: 1 });
    // The slide winds down round it: three turns, the far side of each hidden.
    const at = (u) => {
        const y = 96 + u * 106;
        return [x + Math.sin(u * Math.PI * 6) * (half(y) + 7), y, Math.cos(u * Math.PI * 6)];
    };
    const chute = ramp(t(hex('#e8a13a')));
    for (let k = 0; k < 900; k++) {
        const [i, y, z] = at(k / 900);
        if (z < -0.1)
            continue;
        bg.rect(i - 1, y - 2, 3, 1, chute[4]);
        bg.rect(i - 1, y - 1, 3, 3, chute[2]);
        bg.rect(i - 1, y + 2, 3, 2, chute[0]);
    }
    c.liveBg.push((p, m) => {
        for (const o of [0, 0.5]) {
            const [i, y, z] = at(mod(m.clock * 0.09 + o, 1));
            if (z < 0)
                continue;
            p.rect(i - 2, y - 5, 5, 5, t(hex(o ? '#5a9ad0' : '#e2657a')));
            p.rect(i - 1, y - 9, 4, 4, t(hex(SKINS[o ? 1 : 0])));
        }
        if (lights)
            for (let k = 0; k < 24; k++) {
                const [i, y, z] = at((k + 0.5) / 24);
                const on = mod(k + Math.floor(m.t * 2), 3) === 0;
                if (z > 0)
                    p.rect(i, y + 1, 2, 2, on ? [255, 250, 214] : [230, 150, 90]);
            }
        if (lights)
            glowAt(p, x, 80, 24, 24, [255, 226, 150], 0.4);
    });
}
/** Test your strength: the mallet comes down every other bar, further up the louder it is. Touch it and the bell rings. */
function striker(c, lights, shade) {
    const { fg, pal } = c;
    const t = tintOf(c);
    const [x, foot, bell] = [-170, 250, 104];
    c.touch.push({ id: 'striker', kind: 'poke', x: x - 16, y: 92, w: 60, h: 162 });
    paint(fg, box(x - 22, foot - 4, 58, 8), ramp('#8a5a3c'), { sh: 2, hi: 1 });
    paint(fg, box(x - 9, bell + 6, 19, foot - bell - 8), ramp(pal.primary), { sh: 3, hi: 2 });
    fg.rect(x - 4, bell + 12, 9, foot - bell - 20, hex('#fbf4e8'));
    for (let k = 0; k < 11; k++)
        fg.rect(x - 4, 236 - k * 11, 9, 5, mix(hex('#f0c653'), hex('#d8344e'), k / 10));
    fg.rect(x, bell + 10, 1, foot - bell - 18, INK);
    paint(fg, box(x + 16, foot - 9, 14, 5), ramp('#4a4460'), { sh: 1, hi: 1 });
    c.live.push((p, m) => {
        const s = m.since('striker');
        // Eight beats to a go: the blow lands on the first.
        const g = s < 4 ? s * 2 : mod(m.t, 8);
        const high = s < 4 ? 1 : 0.35 + 0.5 * m.energy;
        const u = g < 4 ? Math.sin((g / 4) * Math.PI) ** 0.7 : 0;
        const y = foot - 14 - u * high * (foot - bell - 26);
        paint(p, box(x - 4, Math.round(y), 9, 4), ramp(t(hex('#3a3448'))), { sh: 1, hi: 1 });
        const ring = s < 4 && s > 0.9 && s < 2.2;
        const wob = ring ? Math.round(Math.sin(s * 40) * 2) : 0;
        paint(p, blob([[x - 10 + wob, bell + 6], [x - 7 + wob, bell - 4], [x + wob, bell - 8], [x + 7 + wob, bell - 4], [x + 10 + wob, bell + 6]]), ramp(t(hex('#e3ab3a'))), { sh: 2, hi: 2 });
        if (ring) {
            glowAt(p, x, bell, 46, 40, [255, 236, 160], 0.8 * (1 - (s - 0.9) / 1.3));
            for (let k = 0; k < 10; k++)
                p.line(x + Math.cos(k * 0.628) * 14, bell + Math.sin(k * 0.628) * 12, x + Math.cos(k * 0.628) * (16 + s * 7), bell + Math.sin(k * 0.628) * (13 + s * 6), [255, 244, 190]);
        }
        if (lights)
            for (let k = 0; k < 11; k++)
                for (const e of [-8, 8]) {
                    const on = k / 11 < u * high || (!u && mod(k - Math.floor(m.t * 2), 4) === 0);
                    p.rect(x + e, 238 - k * 11, 2, 2, on ? [255, 250, 214] : [190, 110, 80]);
                }
        if (c.time === 'dawn' && s > 4)
            return;
        // Whoever's having a go, mallet over the shoulder and down.
        const down = g < 1.2;
        extra(p, x + 46, 252, { top: '#5a9ad0', bottom: '#4a4e70', skin: '#d9a07a', hair: '#c8662c', hairStyle: 'short', arms: down ? 'fold' : 'one', shade }, m.t, 0.4 * m.energy, m.pace);
        const [a, b] = down ? [[x + 40, 234], [x + 24, 240]] : [[x + 58, 220], [x + 68, 200]];
        paint(p, limb([a, b], [1.3, 1.3]), ramp(t(hex('#c99a62'))), { sh: 0, hi: 1 });
        paint(p, down ? box(b[0] - 5, b[1] - 5, 9, 9) : box(b[0] - 7, b[1] - 5, 14, 9), ramp(t(hex('#8a4a3a'))), { sh: 2, hi: 1 });
    });
}
/** The carousel, on the right: horses going round and up and down with the song. */
function carousel(c, lights, bulbs) {
    const { fg, pal } = c;
    const t = tintOf(c);
    const dark = isDark(c.time);
    const [x, w] = [640, 62];
    c.touch.push({ id: 'carousel', kind: 'poke', x: x - w, y: 112, w: w * 2, h: 136 });
    const cloth = [ramp(pal.secondary), ramp('#fbf4e8')];
    paint(fg, ell(x, 238, w + 4, 11), ramp('#8a5a6a'), { sh: 3, hi: 2 });
    paint(fg, box(x - 12, 150, 24, 82), ramp(pal.accent), { sh: 5, hi: 2 });
    for (const y of [160, 184, 208])
        paint(fg, box(x - 7, y, 14, 18), ramp('#d8ecf2'), { sh: 2, hi: 2 });
    // Its roof, in gores, scalloped at the edge.
    for (let y = 108; y < 146; y++) {
        const half = 4 + ((y - 108) / 38) ** 1.3 * w;
        for (let i = -half; i <= half; i++) {
            const g = cloth[Math.floor((Math.asin(i / (half + 0.5)) / Math.PI + 0.5) * 9) & 1];
            fg.set(x + i, y, Math.abs(i) > half - 1.2 ? g[0] : i > half * 0.5 ? g[1] : i < -half * 0.55 ? g[3] : g[2]);
        }
    }
    paint(fg, box(x - w - 4, 144, w * 2 + 9, 9), ramp('#e3ab3a'), { sh: 2, hi: 2 });
    for (let k = 0; k < 11; k++)
        paint(fg, blob([[x - w - 3 + k * 12, 152], [x - w + 9 + k * 12, 152], [x - w + 7 + k * 12, 159], [x - w + 3 + k * 12, 161], [x - w - 1 + k * 12, 159]]), cloth[k & 1], { sh: 1, hi: 1 });
    paint(fg, ell(x, 105, 4), ramp('#e3ab3a'), { sh: 1, hi: 1 });
    if (lights)
        c.lights.push({ x, y: 200, rx: 100, ry: 70, col: [255, 214, 140], a: dark ? 1.3 : 0.4 });
    const coats = ['#fbf4e8', '#8a5a3c', '#f2a7c3', '#5a4a5a', '#7fc4e0', '#f0c653'].map((v) => ramp(t(hex(v))));
    c.live.push((p, m) => {
        // (Touched, once round quicker; it ends where it would have been.)
        const s = m.since('carousel');
        const turn = m.clock * 0.16 + m.roll * 0.1 + (s < 5 ? Math.PI * 2 * (1 - (1 - s / 5) ** 2) : 0);
        const ride = coats.map((r, k) => ({ r, k, a: turn + (k / coats.length) * Math.PI * 2 })).sort((u, v) => Math.sin(u.a) - Math.sin(v.a));
        for (const { r, k, a } of ride) {
            const z = Math.sin(a);
            const hx = Math.round(x + Math.cos(a) * (w - 9));
            const hy = Math.round(214 + z * 7 + Math.sin(turn * 5 + k * 2) * 6);
            // (Behind the middle, it's hidden.)
            if (z < 0 && Math.abs(hx - x) < 17)
                continue;
            const d = z > 0 ? -1 : 1;
            p.rect(hx, 160, 2, 78 + z * 7, t(hex('#e3ab3a')));
            for (const [i, j] of [[-7, 8], [-3, 10], [4, 10], [8, 7]])
                paint(p, limb([[hx + d * i * 0.7, hy + 3], [hx + d * i, hy + j]], [1.5, 1.1]), r, { sh: 0, hi: 0 });
            paint(p, blob([[hx - d * 9, hy - 3], [hx + d * 7, hy - 4], [hx + d * 9, hy + 2], [hx + d * 5, hy + 5], [hx - d * 8, hy + 5]]), r, { sh: 2, hi: 1 });
            paint(p, limb([[hx + d * 7, hy - 1], [hx + d * 11, hy - 9]], [3.4, 2.4]), r, { sh: 1, hi: 1 });
            paint(p, limb([[hx + d * 11, hy - 10], [hx + d * 16, hy - 7]], [2.6, 1.8]), r, { sh: 0, hi: 1 });
            p.line(hx - d * 9, hy - 2, hx - d * 13, hy + 5, r[1]);
            p.rect(hx - 3, hy - 5, 7, 3, t([pal.primary, pal.accent, pal.secondary][k % 3]));
            p.set(hx + d * 12, hy - 10, INK);
        }
        if (lights)
            for (let k = 0; k < 16; k++) {
                const on = mod(k - Math.floor(m.t * 2), 3) === 0;
                p.rect(x - w - 1 + k * 8, 147, 3, 3, on ? [255, 250, 220] : [230, 150, 90]);
                if (on)
                    glowAt(p, x - w + k * 8, 148, 9, 9, bulbs[k % 4], 0.6);
            }
        if (lights && dark)
            glowAt(p, x, 190, 84, 56, [255, 214, 140], 0.28 + 0.12 * m.pulse);
    });
}
export function space(c) {
    const { bg, fg, L, R, T, pal, time } = c;
    // Out here the hour is the station's own: sunrise over the planet, or its night side.
    const amb = { dawn: [170, 158, 186], day: [222, 226, 236], dusk: [142, 122, 160], night: [86, 92, 146] };
    c.ambient = amb[time];
    c.figure = { ambient: time === 'night' ? [184, 190, 230] : [240, 236, 246], rim: { col: time === 'dawn' ? [255, 210, 160] : time === 'dusk' ? [255, 150, 120] : [130, 210, 255], a: 0.65, side: -1 } };
    c.floor = [[156, 284], [368, 290], [22, 290], [462, 288]];
    c.wall = [[446, 52], [34, 52]];
    // Nothing falls out here.
    c.dark = true;
    c.beyond = 400;
    c.touch.push({ id: 'sky', kind: 'sky', x: 120, y: 120, w: 240, h: 80 });
    deep(c, { base: [5, 6, 16], gas: [mix(vivid(pal.primary, 0.3), [16, 14, 52], 0.6), mix(vivid(pal.accent, 0.42), [44, 40, 110], 0.45)], a: 0.6, stars: 6, seed: 50, band: { y: (x) => 66 - (x - 240) * 0.16, wide: 40 }, to: 232 });
    // Which side of the world the sun's on.
    const sun = { dawn: [-0.92, -0.34, 0.16], day: [-0.12, -0.62, 0.78], dusk: [0.92, -0.34, 0.14], night: [0.5, 0.4, -0.9] }[time];
    // A ringed moon, and its rings go round behind it.
    const tan = tones('#6a4a3a', '#9a7050', '#c89a6c', '#ecc898', '#fbe8c4').map((v) => mix(v, pal.accent, 0.24));
    const [MX, MY, MR] = [318, 66, 19];
    const rings = (front) => {
        for (let y = MY - 20; y < MY + 20; y++)
            for (let x = MX - 46; x < MX + 46; x++) {
                const [u, w] = [(x - MX) * 0.98 + (y - MY) * 0.18, ((y - MY) * 0.98 - (x - MX) * 0.18) / 0.26];
                const d = Math.hypot(u, w) / MR;
                if (w > 0 !== front || d < 1.32 || d > 2.2 || (d > 1.78 && d < 1.88))
                    continue;
                bg.set(x, y, tan[d > 1.88 ? 2 : (Math.floor(d * 24) & 1) + 3], d > 1.88 ? 0.75 : 1);
            }
    };
    rings(false);
    globe(bg, c, { x: MX, y: MY, r: MR, sun: time === 'night' ? [0.6, -0.3, 0.7] : sun, dark: [14, 9, 24], face: (u, v, x, y) => tone(tan, 0.35 + noise(u * 2 + 3, v * 7, 52) * 0.6, x, y) });
    rings(true);
    // And a small blue world further out, to be seen from the porthole on the right.
    globe(bg, c, { x: 494, y: 92, r: 12, sun: [-0.7, -0.4, 0.5], dark: [8, 10, 26], air: [130, 200, 255], halo: 3, face: (u, v, x, y) => tone(tones('#1c4a7a', '#3a7ab0', '#7ab8d8', '#e8f4fa'), 0.4 + (noise(u * 4, v * 9, 53) - 0.4) * 1.4, x, y) });
    // --- the world we go round: seas, lands, cloud, and after dark its cities ---
    const W = { x: 240, y: 124 + 300, r: 300 };
    const seaC = tones('#0e2f60', '#184c88', '#2a70ae', '#58a0cc', '#9cd0e4').map((v) => mix(v, pal.secondary, 0.1));
    const land = tones('#234a34', '#3c7046', '#6a9856', '#a8ae68', '#dcc890').map((v) => mix(v, pal.primary, 0.14));
    const cities = [];
    const [sx, sy, sz] = sun.map((v) => v / Math.hypot(...sun));
    const rim0 = (x) => W.y - Math.sqrt(Math.max(0, W.r ** 2 - (x - W.x) ** 2));
    for (let x = Math.max(L, -56); x < Math.min(R, 537); x++) {
        const y0 = Math.floor(rim0(x));
        for (let y = y0; y < 232; y++) {
            const [i, j] = [(x - W.x) / W.r, (y - W.y) / W.r];
            const z = Math.sqrt(Math.max(0, 1 - i * i - j * j));
            const [u, v] = [i * 5, z * 6.4];
            const n = rough(u * 0.6 + 1.3, v * 0.6 + 4.2, 54, 6);
            const cl = rough(u * 1.1 + 2 * noise(u, v, 56), v * 1.7 + 3, 55, 6);
            const isLand = n > 0.53;
            let col = isLand ? tone(land, 0.45 + (n - 0.57) * 4.4 + (noise(u * 6, v * 9, 57) - 0.5) * 0.6, x, y) : tone(seaC, 0.55 - (0.53 - n) * 2.6 + (noise(u * 3, v * 8, 58) - 0.5) * 0.3, x, y);
            const cover = Math.max(0, Math.min(1, (cl - 0.52) * 7));
            if (cover > bayer(x, y) * 0.9)
                col = mix(col, tone(tones('#a8bcd4', '#d4e0ec', '#f4f8fc'), 0.35 + cover * 0.6, x, y), 0.5 + cover * 0.5);
            const lit = Math.max(0, Math.min(1, (i * sx + j * sy + z * sz) * 2.4 + (time === 'night' ? 0 : 0.14)));
            const low = Math.max(0, 1 - Math.abs(lit - 0.16) / 0.16);
            const q8 = Math.floor(lit * 9 + bayer(x, y)) / 9;
            col = mix(mix(mix([6, 9, 28], col, 0.14), col, Math.min(1, q8)), [255, 130, 84], low * 0.32);
            if (q8 < 0.3 && isLand && noise(u * 3.4, v * 4.2, 59) > 0.5 && speck(x, y, 60) < 0.12 && cover < 0.6) {
                cities.push([x, y, noise(u, v, 61)]);
                col = [255, 206, 124];
            }
            const d = W.r - Math.hypot(x - W.x, y - W.y);
            bg.set(x, y, mix(col, mix([110, 180, 255], [255, 170, 120], low * 0.6), Math.max(0, 1 - d / 18) ** 1.6 * (0.2 + 0.7 * Math.min(1, lit * 1.5))));
        }
        const lit = Math.max(0, Math.min(1, (((x - W.x) / W.r) * sx - 0.9 * sy) * 2 + 0.3));
        for (let g = 1; g < 15; g++)
            screen(bg, x, y0 - g, [100, 176, 255], (1 - g / 15) ** 2.2 * (0.14 + 0.7 * lit));
    }
    // (All of it's so far off that it goes by as one; so nothing in the sky may be drawn over the world or its moon.)
    const clearSky = (x, y) => y < rim0(x) - 5 && Math.hypot(x - MX, (y - MY) * 1.4) > MR * 2.2;
    within(c, (p, m) => {
        // The highs are in the stars; when the song opens up, they stream.
        twinkle(p, m, { from: c.from, to: c.to, y0: 22, y1: 128, n: 90, seed: 51, span: [L, R], at: clearSky });
        const go = m.on ? m.energy : 0;
        for (let q = 0; q < 44; q++) {
            const a = q * 2.39;
            const d = mod(q * 31 + m.clock * 6 + m.ran.energy * 90, 170);
            const [x, y] = [240 + Math.cos(a) * d, 92 + Math.sin(a) * d * 0.55];
            if (!clearSky(x, y))
                continue;
            const len = 1 + 12 * go * (d / 170) * (0.5 + 0.5 * m.pulse);
            for (let g = 0; g < len; g++)
                p.set(x + Math.cos(a) * g, y + Math.sin(a) * g * 0.55, [240, 246, 255], (d / 170) * (1 - g / (len + 1)));
        }
    });
    within(c, (p, m) => {
        if (time === 'dawn' || time === 'dusk') {
            const x = time === 'dawn' ? 128 : 352;
            const y = rim0(x) - 3;
            glowAt(p, x, y, 120, 62, time === 'dawn' ? [255, 216, 160] : [255, 150, 100], 0.85);
            glowAt(p, x, y, 30, 26, [255, 250, 232], 0.95);
            flat(p, ell(x, Math.round(y), 5), [255, 254, 244]);
        }
        // Lights at the pole, with the middle of the song; storms, with the bass.
        if (time !== 'day')
            for (let x = 120; x < 366; x++) {
                const n = (x - 120) / 41;
                const f = n - Math.floor(n);
                const v = m.on ? bar(m, 2 + (Math.floor(n) % 5), 8) * (1 - f) + bar(m, 2 + ((Math.floor(n) + 1) % 5), 8) * f : 0.25;
                const tall = 4 + 13 * v;
                const fade = Math.min(1, (x - 120) / 50, (366 - x) / 50) * (time === 'night' ? 1 : 0.5);
                const y = rim0(x) - 3;
                for (let j = 0; j < tall; j++)
                    screen(p, x, y - j, j < tall * 0.6 ? [90, 255, 170] : [170, 110, 255], fade * (0.2 + 0.6 * v) * (0.7 + 0.3 * Math.sin(x * 0.5 + 2 * Math.sin(x * 0.06 + m.clock * 0.4))) * (1 - j / tall));
            }
        for (const [n, x, y] of [[0, 132, 178], [1, 214, 158], [2, 300, 176], [3, 366, 196]]) {
            const v = m.on ? (mod(Math.floor(m.t / 2), 4) === n ? Math.max(0, 1 - mod(m.t, 2) / 1.6) ** 1.6 * m.bass : 0.2 * m.bass) : Math.max(0, Math.sin(m.clock * 0.8 + n * 1.7)) ** 16;
            if (v > 0.04)
                glowAt(p, x, y, 24, 9, [220, 230, 255], v * (time === 'day' ? 0.6 : 0.95));
        }
        for (const [n, [x, y, q]] of cities.entries()) {
            const v = m.on ? Math.max(0, 1 - mod(m.t - q * 5, 4) / 1.4) * m.mids : 0;
            if (v > 0.1)
                p.set(x, y, [255, 248, 220], v);
            if (n % 15 === 0)
                glowAt(p, x, y, 6, 4, [255, 190, 100], 0.2 + 0.7 * v);
        }
    });
    distance(c, 0.03);
    // Traffic, and one of the station's own wings, turned to the sun: out of the left porthole, and along the top of the window.
    const cell = ramp(mix(hex('#3a5ab8'), [20, 24, 60], isDark(time) ? 0.4 : 0));
    const strut = isDark(time) ? hex('#5a6486') : hex('#aab4cc');
    bg.rect(-60, 98, 110, 3, strut);
    for (const y of [79, 103])
        for (let n = 0; n < 7; n++) {
            paint(bg, box(-58 + n * 14, y, 13, 17), cell, { sh: 3, hi: 1 });
            bg.rect(-52 + n * 14, y + 1, 1, 15, cell[1]);
            bg.rect(-57 + n * 14, y + 8, 11, 1, cell[1]);
        }
    c.rate = 0.14;
    c.liveBg.push((p, m) => {
        // The cells drink the light: a gleam goes along them with the middle of the song.
        if (m.on)
            for (const y of [79, 103])
                for (let n = 0; n < 7; n++)
                    p.rect(-57 + n * 14, y + 1, 11, 6, [160, 200, 255], 0.5 * bar(m, 3 + n % 4, 9));
        if (mod(m.clock, 2) < 0.3)
            glowAt(p, -8, 98, 12, 12, [255, 90, 80], 0.9);
        // A ship coming in: its engines burn with the bass.
        const ship = Math.round(mod(m.clock * 15, R - L + 200) + L - 100);
        const y = Math.round(48 + (ship - 240) * 0.05);
        const burn = m.on ? m.bass : 0.35;
        for (let g = 0; g < 10 + 26 * burn; g++)
            for (const e of [-2, 2])
                p.set(ship - 16 - g, y + e, mix([220, 246, 255], [90, 140, 255], g / 30), 1 - g / (10 + 26 * burn));
        glowAt(p, ship - 18, y, 14 + 12 * burn, 8, [120, 200, 255], 0.3 + 0.6 * burn);
        const hullC = ramp(isDark(time) ? '#8a94b4' : '#d4dae6');
        paint(p, blob([[ship - 16, y - 4], [ship + 4, y - 5], [ship + 18, y], [ship + 4, y + 5], [ship - 16, y + 4]]), hullC, { sh: 2, hi: 1 });
        paint(p, poly([[ship - 14, y - 4], [ship - 20, y - 11], [ship - 8, y - 4]]), ramp(pal.accent), { sh: 1, hi: 1 });
        p.rect(ship + 4, y - 3, 6, 2, [150, 226, 255]);
        for (let n = 0; n < 4; n++)
            p.set(ship - 11 + n * 4, y, [255, 226, 150]);
    });
    // The hull round a wide window; ribs, panels, vents, pipes, lockers.
    const hull = ramp(mix(hex('#b9c0d4'), pal.secondary, 0.1));
    for (let y = T; y < 232; y++)
        for (let x = L; x < R; x++)
            fg.set(x, y, hull[2]);
    for (let x = Math.floor(L / 46) * 46; x < R; x += 46)
        for (let y = Math.floor(T / 38) * 38; y < 232; y += 38) {
            const id = speck(x, y, 62);
            paint(fg, box(x, y, 45, 37), id < 0.24 ? ramp(mix(hull[2], hull[1], 0.35)) : hull, { sh: 2, hi: 1, line: false });
            for (const [a, b] of [[3, 3], [40, 3], [3, 32], [40, 32]])
                fg.rect(x + a, y + b, 2, 2, hull[1]);
            if (id > 0.8)
                for (let n = 0; n < 5; n++) {
                    fg.rect(x + 11, y + 11 + n * 4, 23, 2, hull[0]);
                    fg.rect(x + 11, y + 13 + n * 4, 23, 1, hull[4]);
                }
            else if (id > 0.62) {
                fg.rect(x + 8, y + 9, 29, 19, hull[1]);
                paint(fg, box(x + 9, y + 10, 27, 17), hull, { sh: 1, hi: 1, line: false });
                fg.text(x + 12, y + 13, ['A-12', 'O2', 'B-07', 'H2O'][Math.floor(id * 90) % 4], hull[0]);
                for (let n = 0; n < 8; n++)
                    fg.rect(x + 12 + n * 3, y + 21, 2, 3, n % 2 ? hex('#e8b040') : hull[0]);
            }
        }
    // A dado: a dark band where hands and boots go, and a rail along it.
    paint(fg, box(L - 2, 206, R - L + 4, 25), ramp(mix(hull[1], hex('#5a6480'), 0.5)), { sh: 3, hi: 1 });
    for (let x = Math.floor(L / 23) * 23; x < R; x += 23)
        fg.rect(x, 208, 1, 22, hull[0]);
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
    /** Take the glass out. (Only what's in the picture: past its edge, a row's end is the next one's beginning.) */
    const cut = (g) => {
        for (const [x, y] of inside(g)) {
            const [i, j] = [Math.round(x + fg.ox), Math.round(y + fg.oy)];
            if (i >= 0 && j >= 0 && i < fg.w && j < fg.h)
                fg.data[(j * fg.w + i) * 4 + 3] = 0;
        }
    };
    cut(win);
    // A porthole to either side of it.
    for (const x of [-8, 490]) {
        paint(fg, ell(x, 96, 26), ramp('#7d86a0'), { sh: 4, hi: 3 });
        for (let k = 0; k < 8; k++)
            paint(fg, ell(Math.round(x + Math.cos(k * 0.785 + 0.39) * 23), Math.round(96 + Math.sin(k * 0.785 + 0.39) * 23), 1), ramp('#c9d0e0'), { sh: 0, hi: 0 });
        paint(fg, ell(x, 96, 20), ramp('#4a5268'), { sh: 0, hi: 0 });
        cut(ell(x, 96, 18));
    }
    for (const x of [22, 34, 446, 458])
        paint(fg, limb([[x, T], [x, 230]], [4, 4]), ramp(x % 4 ? '#8f98b0' : mix(pal.accent, hex('#8f98b0'), 0.5)), { sh: 3, hi: 1 });
    for (const y of [70, 150])
        for (const x of [15, 440])
            paint(fg, box(x, y, 26, 7), ramp('#5f6880'), { sh: 1, hi: 1 });
    // Strip lights up the walls: touch one to switch them all.
    const strips = [60, 416, -92, 606];
    const stripsOn = c.is('strips');
    for (const x of strips)
        c.touch.push({ id: 'strips', kind: 'flip', x: x - 5, y: 20, w: 14, h: 184 });
    // Hydroponics on the left, a hatch on the right.
    moved(c, -118, () => {
        paint(fg, box(44, 100, 36, 90), ramp('#dfe5f0'), { sh: 3, hi: 1 });
        c.touch.push({ id: 'grow', kind: 'flip', x: 44, y: 100, w: 36, h: 90 });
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
    });
    moved(c, 112, () => {
        c.touch.push({ id: 'hatch', kind: 'poke', x: 408, y: 104, w: 60, h: 112 });
        paint(fg, blob([[410, 216], [410, 120], [422, 106], [454, 106], [466, 120], [466, 216]]), ramp('#7d86a0'), { sh: 3, hi: 2 });
        c.live.push((p, m) => {
            // The hatch slides, and a crewmate floats by.
            const s = m.since('hatch');
            const k = s < 4 ? Math.min(1, s * 2) * Math.min(1, (4 - s) * 2) : 0;
            p.rect(416, 116, 45, 98, [42, 48, 78]);
            if (k > 0) {
                extra(p, 438, 206 + Math.sin(m.clock * 2) * 4, { top: '#f4f0ea', bottom: '#e8e4ee', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'short', arms: 'one', shade: { ambient: [226, 230, 246], rim: [130, 210, 255], a: 0.6, side: -1 } }, m.t, 0.6, m.pace);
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
    });
    // The console: lights, dials, a radar, someone at the helm.
    floor3d(c, fg, 230, 156, (u, v) => (mod(u, 24) < 1.4 || mod(v, 7) < 0.4 ? hex('#4a5268') : (Math.floor(u / 24) + Math.floor(v / 7)) % 2 ? hex('#737c94') : hex('#6a738a')));
    c.live.push((p, m) => {
        const f = c.figure.ambient;
        const shade = { ambient: f, rim: [130, 220, 255], a: 0.6, side: 1 };
        if (time !== 'night')
            extra(p, 334, 228, { top: '#e2734a', bottom: '#e2734a', skin: '#d9a07a', hair: '#e0bd6a', hairStyle: 'bun', arms: m.energy > 0.6 ? 'one' : 'glass', shade }, m.t, 0.4 * m.energy, m.pace);
        extra(p, 148, 228, { top: '#4f86b8', bottom: '#4f86b8', skin: '#8d5636', hair: '#2b2333', hairStyle: 'short', arms: 'glass', shade }, m.t + 1, 0.4 * m.energy, m.pace);
        const t = tintOf(c);
        const d = ramp(t(hex('#5a6480')));
        paint(p, poly([[92, 214], [388, 214], [408, 238], [72, 238]]), d, { sh: 3, hi: 2 });
        paint(p, poly([[72, 238], [408, 238], [398, 252], [82, 252]]), ramp(t(hex('#434b64'))), { sh: 3, hi: 1 });
        const cols = [vivid(pal.accent), [120, 255, 170], [255, 214, 90], [120, 210, 255]];
        for (let r = 0; r < 3; r++)
            for (let k = 0; k < 46; k++) {
                const x = 98 + k * 6.2 - r * 3;
                if (Math.abs(x - 240) < 34)
                    continue;
                // Three rows of lights: the top one's the highs, the next the middle, the last the bass, each filling from the middle of the desk.
                const own = m.on ? [m.highs, m.mids, m.bass][r] : 0.3;
                const on = Math.max(0, Math.min(1, own * 8 - Math.floor(Math.abs(x - 240) / 18) + 1.4 + (speck(k, r, 63) - 0.5)));
                const col = cols[(r * 2 + (k % 7 === 0 ? 1 : 0)) % 4];
                p.rect(x, 218 + r * 6, 3, 2, mix(mix(col, [40, 44, 66], 0.78), mix(col, [255, 255, 255], 0.3), on));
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
        // Under the desk, the hum of the engines.
        p.rect(84, 250, 312, 2, mix([40, 60, 96], [120, 226, 255], m.on ? 0.2 + 0.8 * m.bass : 0.35));
        for (const x of [130, 240, 350])
            glowAt(p, x, 252, 74, 15, [110, 210, 255], m.on ? 0.08 + 0.45 * m.bass : 0.15);
    });
    spacesuit(c);
    helper(c);
    // The strip lights run; a red alert if you touch the beacon.
    c.touch.push({ id: 'beacon', kind: 'poke', x: 226, y: T, w: 28, h: 18 - T });
    for (const x of strips)
        c.live.push((p, m) => {
            for (let y = 20; y < 202; y += 12) {
                // (They fill from the floor, the middle of the song in them, and one light runs up with the beat.)
                const v = !stripsOn ? 0 : Math.max(mod(Math.floor(y / 12) + Math.floor(m.t * 2), 5) === 0 ? 1 : 0, m.on ? 0.7 * Math.max(0, Math.min(1, m.mids * 15 - (190 - y) / 12)) : 0);
                p.rect(x, y, 4, 8, mix([96, 104, 130], vivid(pal.accent, 0.7), v));
                if (v > 0.6)
                    glowAt(p, x + 2, y + 4, 9, 9, vivid(pal.accent, 0.6), 0.3 * v);
            }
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
        paint(p, box(Math.round(44 + ax), Math.round(76 + ay), 9, 9), ramp(t(pal.accent)), { sh: 2, hi: 1 });
        p.rect(53 + ax, 78 + ay, 2, 4, t(pal.accent));
        for (let k = 0; k < 4; k++)
            flat(p, ell(Math.round(49 + ax + Math.sin(m.clock + k) * 4), Math.round(68 + ay - k * 4), 1 + (k % 2)), t(hex('#8a5a3c')));
        const [bx, by] = w(4).map((v, k) => Math.round(v) + (k ? 6 : 112));
        const dk = ramp(t(hex('#f5c83a')));
        paint(p, blob([[356 + bx, 104 + by], [360 + bx, 97 + by], [370 + bx, 98 + by], [374 + bx, 103 + by], [368 + bx, 108 + by]]), dk, { sh: 2, hi: 1 });
        paint(p, ell(Math.round(359 + bx), Math.round(94 + by), 4), dk, { sh: 1, hi: 1 });
        p.rect(353 + bx, 95 + by, 3, 2, t(hex('#e8803a')));
        p.set(358 + bx, 93 + by, INK);
    });
    c.lights.push({ x: 240, y: 250, rx: 240, ry: 70, col: [130, 220, 255], a: time === 'day' ? 0.15 : 0.5 }, { x: 240, y: 40, rx: 260, ry: 120, col: [220, 234, 255], a: time === 'night' ? 0.3 : 0.2 });
    // Close to: the back of the captain's chair, and a grab rail with a strap adrift from it.
    const { close, B } = c;
    const [l, r] = [c.edge.l, c.edge.r];
    const seat = ramp(mix(pal.accent, hex('#5a6480'), 0.55));
    paint(close, blob([[l - 10, B + 4], [l - 10, B - 78], [l + 10, B - 92], [l + 44, B - 88], [l + 58, B - 66], [l + 64, B + 4]]), seat, { sh: 6, hi: 3 });
    paint(close, blob([[l + 2, B - 16], [l + 2, B - 66], [l + 14, B - 76], [l + 36, B - 73], [l + 45, B - 58], [l + 48, B - 16]]), ramp(mix(pal.accent, hex('#3a4058'), 0.7)), { sh: 3, hi: 0 });
    paint(close, limb([[l + 60, B - 30], [l + 86, B - 28], [l + 90, B + 4]], [5, 5, 4]), ramp('#8f98b0'), { sh: 3, hi: 1 });
    paint(close, limb([[r - 92, T - 2], [r - 88, T + 20], [r - 8, T + 26], [r - 4, T - 2]], [4, 4, 4, 4]), ramp('#8f98b0'), { sh: 3, hi: 1 });
    paint(close, limb([[r - 60, T + 24], [r - 66, T + 48], [r - 52, T + 66], [r - 58, T + 86]], [2.4, 2.4, 2.4, 2.4]), ramp('#e8a13a'), { sh: 1, hi: 1 });
    paint(close, box(r - 64, T + 84, 12, 8), ramp('#c9d0e0'), { sh: 1, hi: 1 });
}
/** A spacesuit in its locker: touch it and the visor lights up and it waves. */
function spacesuit(c) {
    const { fg, pal } = c;
    const t = tintOf(c);
    const x = -134;
    c.touch.push({ id: 'suit', kind: 'poke', x: x - 24, y: 100, w: 48, h: 118 });
    paint(fg, blob([[x - 24, 220], [x - 24, 110], [x - 16, 100], [x + 16, 100], [x + 24, 110], [x + 24, 220]], 4), ramp('#7d86a0'), { sh: 3, hi: 2 });
    fg.rect(x - 19, 108, 39, 108, hex('#2a3048'));
    c.lights.push({ x, y: 150, rx: 56, ry: 70, col: [200, 226, 255], a: c.time === 'day' ? 0.2 : 0.7 });
    c.live.push((p, m) => {
        const s = m.since('suit');
        const hi = s < 3;
        const w = ramp(t(hex('#eef0f6')));
        const col = ramp(t(pal.accent));
        p.rect(x - 17, 108, 35, 2, [214, 236, 255]);
        glowAt(p, x, 112, 34, 40, [190, 224, 255], 0.3);
        for (const e of [-1, 1]) {
            paint(p, limb([[x + e * 5, 178], [x + e * 7, 206]], [6, 5.4]), w, { sh: 2, hi: 1 });
            paint(p, box(x + e * 7 - 6, 206, 12, 7), ramp(t(hex('#8a92aa'))), { sh: 1, hi: 1 });
            paint(p, box(x + e * 6 - 6, 190, 11, 3), col, { sh: 0, hi: 0, line: false });
        }
        const wave = hi ? Math.sin(s * 12) * 3 : 0;
        paint(p, limb([[x - 11, 148], [x - 15, 172]], [4.6, 4]), w, { sh: 1, hi: 1 });
        paint(p, hi ? limb([[x + 11, 148], [x + 16, 138], [x + 13 + wave, 124]], [4.6, 4, 4]) : limb([[x + 11, 148], [x + 15, 172]], [4.6, 4]), w, { sh: 1, hi: 1 });
        paint(p, blob([[x - 13, 182], [x - 14, 146], [x - 7, 140], [x + 7, 140], [x + 14, 146], [x + 13, 182]], 4), w, { sh: 3, hi: 1 });
        paint(p, box(x - 8, 154, 17, 11), ramp(t(hex('#5a6480'))), { sh: 1, hi: 1 });
        for (let k = 0; k < 3; k++)
            p.rect(x - 5 + k * 5, 158, 3, 3, mod(k + Math.floor(m.t), 3) === 0 ? [[120, 255, 170], [255, 214, 90], [255, 110, 100]][k] : t(hex('#343a52')));
        paint(p, ell(x, 129, 14, 13), w, { sh: 3, hi: 2 });
        const visor = ell(x, 129, 10, 8);
        paint(p, visor, ramp(hi ? [255, 214, 120] : t(hex('#c98a3a'))), { sh: 2, hi: 2 });
        if (hi) {
            // (Nobody's in there. It seems pleased, though.)
            for (const e of [-4, 3])
                p.rect(x + e, 126, 2, 3, INK);
            p.line(x - 3, 132, x + 3, 132, INK);
            glowAt(p, x, 129, 34, 30, [255, 220, 140], 0.6);
        }
        else
            p.line(x - 6, 126, x - 2, 123, [255, 250, 226]);
    });
}
/** The station's little helper, sweeping up and down on the right; touch it for a spin and a beep. */
function helper(c) {
    const { pal } = c;
    const t = tintOf(c);
    c.touch.push({ id: 'helper', kind: 'poke', x: 560, y: 234, w: 130, h: 46 });
    c.live.push((p, m) => {
        const s = m.since('helper');
        const u = Math.sin(m.clock * 0.35);
        const x = Math.round(625 + u * 48);
        const y = 272 - (m.on ? Math.round(2 * m.pulse) : 0) - (s < 1.2 ? Math.round(9 * Math.sin((s / 1.2) * Math.PI)) : 0);
        const d = s < 1.2 ? Math.round(Math.cos(s * 16) * 5) : Math.round(Math.cos(m.clock * 0.35) * 4);
        shadow(p, x, 276, 17, 0.32);
        const w = ramp(t(hex('#e8ecf4')));
        for (const e of [-9, 9])
            paint(p, ell(x + e, y, 4), ramp(t(hex('#3a4058'))), { sh: 1, hi: 1 });
        paint(p, blob([[x - 15, y - 2], [x - 14, y - 14], [x - 6, y - 21], [x + 6, y - 21], [x + 14, y - 14], [x + 15, y - 2]], 4), w, { sh: 3, hi: 2 });
        p.rect(x - 14, y - 7, 29, 2, t(pal.accent));
        paint(p, box(x + d - 8, y - 17, 17, 9), ramp(hex('#1c2438')), { sh: 0, hi: 0 });
        const blink = mod(m.clock, 4) < 0.15;
        for (const e of [-4, 3])
            p.rect(x + d + e, y - (blink ? 13 : 15), 3, blink ? 1 : 4, [120, 240, 255]);
        p.line(x, y - 21, x, y - 28, INK);
        const on = m.pulse > 0.3 || s < 1.2;
        p.rect(x - 1, y - 31, 3, 3, on ? [255, 120, 100] : t(hex('#8a4a50')));
        if (on)
            glowAt(p, x, y - 30, 11, 11, [255, 120, 100], 0.6);
        if (s < 1.6)
            p.text(x + 14, Math.round(y - 32 - s * 5), 'BEEP', [190, 250, 255], Math.min(1, 1.6 - s));
    });
}
