/** Band Class art — by the sea: a cove under brown cliffs, a light at the end of a sandstone spit, a great bridge in fog, and the reef below. */
import { hex, mix, rng } from '../pixel';
import { newHeaven } from './heavens';
import { patch, bayer, noise, rough, speck, tone, vivid } from './canvas';
import { swing } from './dance';
import { distance, moved, laid, within, glint, INK, blob, box, ell, extra, floor3d, glowAt, limb, mod, paint, passing, poly, ramp, screen, shadow } from './stage';
import { birds, daylight, isDark, ripples, sky, steam } from './scenery';
import { bar } from './lights';
import { blades, glitter, grit, known, passingOver, swells } from './wild';
import { along, boulder, campfire, clouds, dye, folk, range, sea, skyline, soil, suspension, tinter, tones } from './land';
const DECK = {
    dawn: ['#8a80aa', '#d09ab0', '#ffd8bc'], day: ['#a8b8cc', '#dfe6ec', '#ffffff'], dusk: ['#7a4478', '#d0607c', '#ffb87a'], night: ['#12153a', '#20244e', '#363a70'],
};
const low = (t) => t === 'dawn' || t === 'dusk';
/** Water throwing itself up at (x, y): `a` 0..1 through the splash. */
function burst(p, x, y, a, size, col, seed) {
    for (let k = 0; k < size * 2.4; k++) {
        const g = (speck(k, seed, 3) - 0.5) * 2.2;
        const v = 0.6 + speck(k, seed, 4) * 0.7;
        p.rect(x + g * size * a, y - v * size * 1.5 * (a - a * a) * 4 * 0.6, speck(k, seed, 5) > 0.6 ? 2 : 1, 1, col, (1 - a) * 0.95);
    }
}
export function beach(c) {
    const { bg, fg, near, L, R, T, B, pal, time } = c;
    const h = daylight(c);
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[158, 282], [366, 286], [36, 290], [548, 288]];
    c.gear = [298, 284];
    c.wall = [];
    const HZ = 136;
    const sun = time === 'day' ? [120, 38] : time === 'night' ? [120, 46] : [150, 118];
    sky(c, L, T, R - L, HZ + 2 - T, { sun, r: 14, hour: h, clouds: 0, arc: { x0: 10, x1: 326 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.05 : 0.45, to: HZ - 4, low: low(time), hole: { x: sun[0], y: sun[1], r: 19 } });
    const deep = mix(hex('#1f5f96'), hex(h.sky[0]), time === 'day' ? 0.05 : 0.5);
    const shallow = mix(hex('#4fd0c4'), hex(h.sky[1]), time === 'day' ? 0 : time === 'night' ? 0.72 : 0.42);
    sea(bg, c, { y0: HZ, y1: 236, far: deep, near: shallow });
    // Swells come in with the bass, and the highs glint on them.
    within(c, (p, m) => {
        swells(p, m, { x0: L, x1: R, y0: HZ + 8, y1: 230, rows: 7, from: c.from, to: c.to, crest: mix(shallow, [255, 255, 255], 0.45), trough: mix(deep, INK, 0.2), seed: 21 });
        glitter(p, m, { x0: L, x1: R, y0: HZ + 2, y1: 226, n: 300, seed: 22, from: c.from, to: c.to, col: time === 'night' ? [206, 218, 255] : [255, 255, 244] });
    });
    distance(c, 0.08);
    c.rate = 0.3;
    // The coast going away: headland behind headland, a road cut along it, a bridge over a creek.
    const brush = tones('#2e3422', '#54502e', '#86693f', '#b38a56', '#d8b680');
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.5);
    range(bg, c, { top: along([[256, 137], [272, 128], [300, 118], [330, 112], [380, 104], [900, 90]]), to: 142, cols: dye(brush, h.amb, hz, 0.55), side: h.side, seed: 5, from: 256 });
    const foot = (x) => 141 + Math.max(0, x - 322) ** 1.06 * 0.36;
    range(bg, c, { top: along([[318, 140], [330, 122], [350, 108], [372, 100], [398, 84], [430, 58], [470, 36], [520, 22], [900, 8]]), to: foot, cols: dye(brush, h.amb, hz, 0.14), side: h.side, seed: 9, sx: 17, sy: 40, relief: 3.2, from: 318 });
    // Rust-red where it has slipped, green in the folds.
    const slips = dye(tones('#7a3a28', '#a85638', '#c87850'), h.amb, hz, 0.1);
    const folds = dye(tones('#26381f', '#3f5a2c', '#5f7f3c'), h.amb, hz, 0.1);
    for (let x = 322; x < R; x++)
        for (let y = 60; y < foot(x) - 2; y++) {
            const n = rough(x / 24, y / 15, 77);
            if (y < along([[318, 140], [350, 112], [398, 90], [430, 64], [470, 42], [900, 14]])(x) + 4)
                continue;
            if (n > 0.6)
                bg.set(x, y, tone(folds, (rough(x / 4, y / 4, 6) - 0.2) * 1.5, x, y));
            else if (n < 0.37)
                bg.set(x, y, tone(slips, rough(x / 5, y / 7, 8), x, y));
        }
    const stone = dye(tones('#8a8078', '#c8bcae', '#ece2d2'), h.amb, hz, 0.08);
    for (let x = 336; x < R; x++) {
        const y = Math.round(132 + Math.max(0, x - 380) * 0.09 + Math.sin(x * 0.05) * 1.4);
        if (y > foot(x) - 4)
            continue;
        bg.rect(x, y, 1, 2, x < 384 ? stone[2] : stone[1]);
        bg.set(x, y + 2, stone[0]);
    }
    for (let i = -15; i <= 15; i++) {
        const y = 134 + (i / 15) ** 2 * 15;
        bg.rect(360 + i, y, 1, 2, stone[1]);
        if (i % 5 === 0)
            bg.rect(360 + i, 133, 1, y - 133, stone[1]);
    }
    // Its beach, and the rocks standing off it.
    for (let x = 330; x < R; x++)
        for (let y = Math.round(foot(x)); y < foot(x) + 5 + (x - 330) * 0.05; y++)
            bg.set(x, y, tone(dye(tones('#a88a62', '#d0b080', '#ecd2a4'), h.amb), rough(x / 5, y / 2, 4), x, y));
    for (const [x, y, w, hh] of [[306, 146, 6, 8], [318, 150, 4, 4], [292, 144, 3, 3], [270, 158, 9, 9], [283, 161, 5, 4]])
        boulder(bg, x, y, w, hh, dye(brush, h.amb, hz, 0.1), h.side, x);
    birds(c, 62, 5);
    if (time !== 'night')
        c.liveBg.push((p, m) => {
            // Somebody round in the cove is flying a kite: the middle of the song is the wind it's in.
            const v = m.on ? m.mids : 0.12;
            const a = m.on ? swing(m.t, 4) : Math.sin(m.clock * 0.5);
            const [x, y] = [308 + a * (8 + 34 * v), 66 - 20 * v + 12 * (1 - a * a) * v + 3 * Math.sin(m.clock * 0.9)];
            const lean = a * 5 * (0.4 + v);
            paint(p, poly([[x + lean, y - 9], [x + 7, y], [x - lean, y + 11], [x - 7, y]]), ramp(t(pal.accent)), { sh: 2, hi: 1 });
            p.line(x - lean, y + 11, x + lean, y - 9, t(hex('#fff4e0')));
            for (let k = 0; k < 26; k++)
                p.rect(x - lean - a * k * 0.5 + Math.sin(k * 0.5 - m.clock * 4) * (1 + 3 * v), y + 12 + k, k % 6 < 2 ? 3 : 1, 1, t(k % 6 < 2 ? pal.secondary : hex('#f4efe4')));
            for (let k = 0; k < 40; k++)
                p.set(x + (348 - x) * (k / 40), y + (136 - y) * (k / 40) + Math.sin((k / 40) * Math.PI) * 9, [250, 250, 250], 0.4);
        });
    else
        c.liveBg.push((p, m) => {
            // Lamps along the coast road, a bar of the song to each.
            for (let k = 0, x = 338; x < R; k++, x += 13) {
                const y = Math.round(132 + Math.max(0, x - 380) * 0.09 + Math.sin(x * 0.05) * 1.4) - 3;
                const v = m.on ? bar(m, 2 + (k % 6), 10) : 0.35;
                p.rect(x, y, 1, 2, [255, 226, 160], 0.5 + 0.5 * v);
                glowAt(p, x, y, 6 + 4 * v, 5 + 3 * v, [255, 200, 120], 0.25 + 0.65 * v);
            }
        });
    c.liveBg.push((p, m) => {
        const foam = mix([255, 255, 255], hex(h.sky[1]), time === 'night' ? 0.4 : 0.08);
        ripples(p, L, R - L, HZ, 228, m, mix(shallow, [255, 255, 255], 0.5), glint(c, h.rim), (x, y) => x < 256 || (x < 326 ? y > 144 : y > foot(x) + 8));
        const swell = m.on ? 0.5 + 0.5 * Math.cos((Math.PI * m.roll) / 2) : 0.5 + 0.5 * Math.sin(m.clock * 0.9);
        // Surf along the cove, and round the rocks.
        for (let row = 0; row < 3; row++)
            for (let x = 328; x < R; x++) {
                const y = foot(x) + 5 + (x - 330) * 0.05 + row * (3 + (x - 330) * 0.03) + swell * 2.4 + 1.6 * Math.sin(x * 0.09 + row * 2 + m.roll * 0.3);
                if (rough(x / 9 + row * 7, m.roll * 0.2 + row, 5, 2) > 0.4 - (row === 0 ? 0.3 : 0))
                    p.rect(x, y, 1, row === 0 ? 2 : 1, foam, 0.95 - row * 0.22);
            }
        for (const [x, y, w] of [[306, 146, 7], [270, 158, 11], [283, 161, 7]])
            for (let i = -w; i <= w; i++)
                if (speck(i + Math.floor(m.roll * 2), x, 2) > 0.3)
                    p.rect(x + i, y + Math.sin(i * 0.8 + m.roll) + swell, 2, 1, foam, 0.85);
        // A white boat at anchor; a surfer picking up speed with the song.
        const by = 152 + Math.round(Math.sin(m.clock * 1.1));
        paint(p, poly([[196, by], [224, by], [220, by + 6], [200, by + 6]]), ramp(t(hex('#f2f0ec'))), { sh: 2, hi: 1 });
        p.rect(206, by - 6, 9, 6, t(hex('#dfe4ea')));
        p.rect(207, by - 5, 7, 2, t(hex('#3f5a78')));
        p.rect(204, by - 9, 12, 1, t(hex('#c8483f')));
        if (dark)
            glowAt(p, 210, by - 4, 14, 10, [255, 224, 160], 0.6);
        if (time !== 'night') {
            // (Whole pixels, so the board, the wave and whoever's on it move as one.)
            const x = Math.round(L + mod(m.clock * 12 + m.ran.energy * 14, R - L + 120) - 60);
            const y = Math.round(200 + Math.sin(m.clock * 1.5) * 3);
            for (let q = 0; q < 54; q++) {
                const hh = 15 * Math.exp(-(((q - 20) / 15) ** 2)) * (0.62 + 0.5 * m.bass);
                for (let j = 0; j < hh; j++)
                    p.set(x - q, y + 6 - j, j > hh - 3 || (j > hh - 6 && speck(q + Math.floor(m.clock * 9), j, 2) > 0.5) ? foam : mix(mix(deep, shallow, 0.6), foam, (j / 16) * 0.5));
            }
            paint(p, poly([[x - 26, y - 5], [x - 6, y - 1], [x - 8, y + 2], [x - 27, y - 2]]), ramp(t(pal.accent)), { sh: 1, hi: 0 });
            extra(p, x - 16, y - 2, { top: '#e2574c', bottom: '#4f86b8', skin: '#b97a52', hair: '#e0bd6a', hairStyle: 'long', arms: 'up', shade: { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side } }, m.t, 0.4, m.pace);
        }
    });
    // --- our sand ---
    const sand = tones('#b08a5c', '#cfa878', '#e2c090', '#efd4a6', '#fbe8c4');
    const shore = (x) => 228 + 4 * Math.sin(x * 0.017 + 1) + 2 * Math.sin(x * 0.05);
    soil(fg, c, { y0: shore, cols: sand, horizon: 176, seed: 88, grit: 0.006 });
    const wet = tones('#8a6a4c', '#a8845e', '#c09a70');
    for (let x = L; x < R; x++)
        for (let y = Math.round(shore(x)); y < shore(x) + 10; y++)
            if (bayer(x, y) < 1.1 - (y - shore(x)) / 10)
                fg.set(x, y, tone(wet, rough(x / 12, y / 2, 5), x, y));
    laid(c, 169, shore);
    c.live.push((p, m) => {
        // (The bass brings it further up the sand.)
        const run = m.on ? 2 + 4 * m.bass + 8 * Math.cos((Math.PI * m.t) / 2) ** 2 * (0.3 + 0.7 * m.bass) : 4 + 3 * Math.sin(m.clock * 0.9);
        const foam = t([250, 252, 255]);
        for (let x = c.from; x < c.to; x++) {
            const y = shore(x) + run * (0.7 + 0.3 * Math.sin(x * 0.06 + m.roll * 0.5)) - 2;
            for (let j = Math.round(shore(x)) - 2; j < y; j++)
                p.set(x, j, mix(shallow, foam, noise(x / 5, j / 1.5 + m.roll * 0.2, 3) * 0.5), 0.72);
            p.rect(x, y, 1, 2, foam);
            if (noise(x / 4, m.roll * 0.3, 8) > 0.42)
                p.set(x, y - 3, foam, 0.8);
            if (noise(x / 6 + 40, m.roll * 0.2, 8) > 0.6)
                p.rect(x, y - 6, 1, 1, foam, 0.55);
        }
    });
    // Footprints, shells, weed left by the tide.
    const q = rng(c.seed + 3);
    for (let i = 0; i < 16; i++) {
        const x = 150 + i * 6;
        fg.rect(x, 254 + i * 1.4 + (i % 2) * 3, 3, 1, sand[0]);
        fg.rect(x, 255 + i * 1.4 + (i % 2) * 3, 3, 1, sand[4], 0.6);
    }
    for (let k = 0; k < 40; k++) {
        const x = L + q() * (R - L);
        const y = 250 + q() * (B - 252);
        if (k % 4 === 0)
            paint(fg, poly([[x - 3, y + 2], [x, y - 3], [x + 3, y + 2]]), ramp(['#f2b0a0', '#f6e6d0', '#c9a0c0'][(k >> 2) % 3]), { sh: 1, hi: 0 });
        else if (k % 7 === 1)
            for (let i = 0; i < 9; i++)
                fg.set(x + i, y + Math.sin(i * 1.1 + k) * 1.4, hex('#5a5a34'));
        else
            fg.rect(x, y, 2, 1, k % 3 ? hex('#fff6e8') : sand[0]);
    }
    // --- the red umbrella, two chairs under it, something cold between, a stroll along to the left ---
    moved(c, -128, () => {
        // (These stand in front of the water's edge.)
        c.touch.push({ id: 'umbrella', kind: 'flip', x: 26, y: 178, w: 112, h: 34 });
        const open = c.is('umbrella');
        paint(near, limb([[82, 268], [83, 186]], [1.8, 1.4]), ramp('#8a5a3c'), { sh: 1 });
        const red = tones('#8a1c24', '#b82a30', '#dc3f42', '#f0605a', '#ff8a7a');
        if (open) {
            for (let i = -56; i <= 54; i++) {
                const u = i / 55;
                const top = 178 + 18 * Math.abs(u) ** 1.35 + (u < 0 ? u * -3 : 0);
                const hem = 206 - 9 * Math.abs(Math.sin((i + 1) * 0.0855)) + Math.abs(u) * 5;
                for (let y = Math.round(top); y < hem; y++) {
                    const rib = Math.abs(mod(i / 18.4, 1) - 0.02) < 0.06;
                    near.set(83 + i, y, tone(red, 0.62 - (y - top) * 0.012 + u * h.side * 0.26 - (rib ? 0.22 : 0) + (y < top + 1.5 ? 0.25 : 0) + (rough((83 + i) / 9, y / 9, 5, 2) - 0.5) * 0.2, 83 + i, y));
                }
            }
            paint(near, ell(83, 177, 2), ramp('#8a1c24'), { sh: 0, hi: 1 });
        }
        else
            paint(near, poly([[83, 176], [87, 184], [86, 222], [80, 222], [79, 184]]), red, { sh: 2, hi: 1 });
        const chair = ramp('#efe8de');
        for (const [x, d, hair] of [[50, 1, '#2b2333'], [118, -1, '#6a4028']]) {
            shadow(near, x, 273, 22, 0.24);
            if (time !== 'dawn') {
                paint(near, ell(x + d * 2, 226, 6, 6), ramp(hair), { sh: 2, hi: 1 });
                paint(near, blob([[x + d * 10, 236], [x + d * 17, 240], [x + d * 16, 252], [x + d * 11, 250]]), ramp('#c98a64'), { sh: 1, hi: 1 });
            }
            paint(near, poly([[x - 15, 262], [x - 13, 232], [x + 13, 232], [x + 15, 262]]), chair, { sh: 3, hi: 1 });
            for (let j = 236; j < 260; j += 4)
                for (let i = -10; i < 11; i += 4)
                    near.rect(x + i + ((j >> 2) & 1) * 2, j, 2, 2, chair[1]);
            paint(near, box(x - 17, 260, 34, 4), chair, { sh: 1, hi: 1 });
            for (const e of [-14, 13])
                paint(near, limb([[x + e, 264], [x + e + (e > 0 ? 3 : -3), 274]], [1.6, 1.4]), chair, { sh: 0 });
        }
        paint(near, box(75, 254, 18, 3), chair, { sh: 1, hi: 1 });
        for (const e of [77, 90])
            near.rect(e, 257, 1, 12, chair[1]);
        paint(near, box(81, 244, 3, 10), ramp('#8a4a24'), { sh: 1, hi: 1 });
        near.rect(82, 241, 1, 3, hex('#8a4a24'));
    });
    moved(c, 92, () => {
        // The sandcastle: touch it, and the tide's had it.
        c.touch.push({ id: 'castle', kind: 'flip', x: 316, y: 240, w: 44, h: 28 });
        if (c.is('castle')) {
            const s = ramp('#dcb77c');
            shadow(near, 338, 266, 23, 0.24);
            paint(near, box(322, 252, 32, 14), s, { sh: 3, hi: 1 });
            for (const [x, up] of [[318, 0], [333, 7], [349, 0]]) {
                paint(near, box(x, 246 - up, 9, 20 + up), s, { sh: 2, hi: 1 });
                for (const u of [0, 3, 7])
                    near.rect(x + u, 243 - up, 2, 3, s[3]);
                near.rect(x + 4, 252 - up, 2, 3, s[0]);
            }
            near.rect(337, 226, 1, 11, INK);
            near.rect(338, 226, 6, 4, pal.accent);
            for (let i = 0; i < 9; i++)
                near.set(322 + i * 4, 260 + (i % 2) * 2, i % 2 ? hex('#fff0e0') : hex('#c98aa0'));
        }
        else
            paint(near, blob([[318, 266], [326, 258], [340, 261], [356, 266]]), ramp('#dcb77c'), { sh: 2, hi: 1 });
    });
    // Ice plant, red at the tips, creeping down onto the sand.
    for (let i = 0; i < Math.round((R - L) / 7); i++) {
        const side = i % 2 ? 1 : -1;
        const x = side < 0 ? L + q() ** 1.5 * 60 : R - q() ** 1.5 * 74;
        const y = 300 - q() * 14 + (B > 300 ? q() * (B - 300) : 0);
        for (let k = 0; k < 9; k++)
            fg.line(x + k - 4, y, x + (k - 4) * 1.8, y - 5 - q() * 6, [hex('#4a6a34'), hex('#7a8a3c'), hex('#c8543c'), hex('#e8806a')][Math.floor(q() * 4)]);
    }
    moved(c, -186, () => {
        c.touch.push({ id: 'ball', kind: 'poke', x: 376, y: 256, w: 30, h: 34 });
        c.live.push((p, m) => {
            const s = m.since('ball');
            const kick = s < 1.6 ? 46 * Math.abs(Math.sin((s / 1.6) * Math.PI * 2)) * (1 - s / 1.6) : 0;
            const y = 277 - Math.round((m.on ? 13 * Math.abs(Math.sin(Math.PI * m.t)) * (0.3 + 0.7 * m.energy) : 0) + kick);
            shadow(p, 390, 286, 8, 0.25);
            const b = ell(390, y, 8);
            paint(p, b, ramp(t(hex('#f8f4ee'))), { sh: 3, hi: 1 });
            for (let j = -7; j < 8; j++)
                for (let i = -7; i < 8; i++)
                    if (b.has(390 + i - 1, y + j - 1) && b.has(390 + i + 1, y + j + 1)) {
                        const a = Math.floor(((Math.atan2(j + 2, i + 2) + m.t * 0.5) / Math.PI) * 3);
                        if (mod(a, 2))
                            p.set(390 + i, y + j, t([pal.accent, pal.primary, pal.secondary][mod(a, 3)]));
                    }
        });
    });
    c.live.push((p, m) => {
        // Dune grass at the back of the beach, and sand hopping on a drumbeat.
        blades(p, m, { on: c, x0: L, x1: R, foot: () => 270, deep: 30, n: 90, tall: 22, cols: ['#9a9048', '#c0b060', '#7a7a3c'].map((v) => t(hex(v))), seed: 23, from: c.from, to: c.to, not: (x) => x > -56 && x < 452 });
        grit(p, m, { on: c, x0: L, x1: R, y0: 250, y1: 300, n: 90, seed: 24, from: c.from, to: c.to, col: t(hex('#fff2d4')) });
        // A crab, sideways.
        const cx = 252 + Math.sin(m.clock * 0.5) * 56;
        const g = ramp(t(hex('#e2574c')));
        for (const e of [-1, 1]) {
            for (let k = 0; k < 3; k++)
                p.line(cx + e * 4, 293, cx + e * (8 + k), 296 - (Math.floor(m.clock * 8 + k) % 2), g[1]);
            paint(p, ell(Math.round(cx + e * 9), 288 - (m.dip > 0.3 ? 2 : 0), 2), g, { sh: 0, hi: 0 });
        }
        paint(p, ell(Math.round(cx), 292, 6, 3), g, { sh: 1, hi: 1 });
        for (const e of [-2, 2])
            p.rect(cx + e, 287, 1, 3, INK);
    });
    moved(c, 190, () => {
        if (dark) {
            // A fire on the sand, with friends round it.
            c.lights.push({ x: 440, y: 268, rx: 150, ry: 60, col: [255, 160, 80], a: 1.2 });
            c.live.push((p, m) => {
                const sh = { ambient: c.figure.ambient, rim: [255, 170, 90], a: 0.7 };
                extra(p, 414, 264, { top: '#7a4f8f', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'long', arms: m.energy > 0.5 ? 'up' : 'glass', shade: { ...sh, side: 1 } }, m.t, m.energy, m.pace);
                campfire(p, 441, 268, m, 1);
                extra(p, 468, 264, { top: '#3f9a8a', skin: '#5e3a26', hair: '#8a5ad6', hairStyle: 'short', arms: m.energy > 0.5 ? 'one' : 'glass', shade: { ...sh, side: -1 } }, m.t + 1, m.energy, m.pace);
            });
        }
    });
    // --- further along: boards stood up in the sand to the right, a rowing boat pulled up to the left ---
    for (const [x, y, tall, lean, col] of [[508, 262, 62, 5, pal.accent], [524, 264, 56, -3, hex('#f4efe4')], [541, 263, 66, 4, pal.primary]]) {
        // (On `near`, like the umbrella, or the sea would run up in front of them.)
        shadow(near, x, y, 7, 0.26);
        paint(near, blob([[x - 6, y], [x - 7 + lean * 0.5, y - tall * 0.5], [x + lean, y - tall], [x + 7 + lean * 0.5, y - tall * 0.5], [x + 6, y]]), ramp(col), { sh: 3, hi: 1 });
        near.line(x, y - 2, x + lean, y - tall + 4, ramp(col)[1]);
    }
    shadow(near, -166, 268, 44, 0.26);
    const hull = ramp('#3f7fa8');
    paint(near, poly([[-216, 244], [-116, 240], [-128, 266], [-200, 268]]), hull, { sh: 5, hi: 2 });
    paint(near, poly([[-216, 244], [-116, 240], [-120, 246], [-210, 250]]), ramp('#8a5a3c'), { sh: 2, hi: 1 });
    for (const y of [254, 260])
        near.line(-211, y, -122, y - 3, hull[1]);
    near.rect(-206, 248, 88, 2, hex('#f4efe4'));
    paint(near, limb([[-190, 246], [-92, 262]], [1.4, 1.4]), ramp('#c99a62'), { sh: 1, hi: 0 });
    paint(near, ell(-90, 262, 7, 3), ramp('#c99a62'), { sh: 1, hi: 1 });
    // Dune grass, close to: we're looking out from among it.
    const g = rng(c.seed + 41);
    for (const [edge, side] of [[c.edge.l, 1], [c.edge.r, -1]])
        for (let k = 0; k < 46; k++) {
            // (Thickest and tallest right at the edge.)
            const v = g();
            const x = edge + side * v * v * 104;
            const up = (20 + g() * 48) * (1.1 - v * 0.7);
            const bend = (g() - 0.5) * 30;
            paint(c.close, limb([[x, B + 4], [x + bend * 0.3, B - up * 0.6], [x + bend, B - up]], [1.6, 1.2, 0.5]), ramp(['#7a7a3c', '#9a9048', '#5c6a34'][k % 3]), { sh: 1, hi: 1, line: false });
        }
}
const STRATA = tones('#5a3420', '#8a5430', '#b67840', '#d89c58', '#f0c480');
export function lighthouse(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#6a8096', '#90a4b4', '#b4c4cc', '#d4dcd8'], amb: [226, 230, 232] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[172, 280], [334, 284], [30, 292], [500, 290]];
    c.gear = [302, 282];
    c.wall = [];
    const HZ = 150;
    const sun = time === 'day' ? [186, 36] : time === 'night' ? [184, 44] : [188, 130];
    sky(c, L, T, R - L, HZ + 2 - T, { sun, r: 13, hour: h, clouds: 0 });
    // Heavy weather, broken by the light.
    clouds(c, { cols: time === 'day' ? ['#62748a', '#9aacba', '#e8eef0'] : DECK[time], cover: time === 'night' ? 0.4 : 0.95, to: HZ - 2, low: low(time), hole: { x: sun[0], y: sun[1], r: time === 'day' ? 12 : 18 }, size: 84 });
    const deep = mix(hex('#24607c'), hex(h.sky[0]), time === 'day' ? 0.15 : 0.5);
    const shallow = mix(hex('#58c4be'), hex(h.sky[1]), time === 'day' ? 0.12 : time === 'night' ? 0.7 : 0.42);
    sea(bg, c, { y0: HZ, y1: 268, far: deep, near: shallow, rough: 1.25 });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.5);
    const jungle = tones('#14281c', '#234328', '#3a6434', '#5f8c44', '#92b862');
    const rock = tones('#3a3c42', '#5a5c60', '#808280', '#a8a89e', '#ccc8b8');
    const cliffTop = along([[-420, 20], [-120, 30], [-30, 44], [16, 62], [46, 84], [70, 110], [90, 136], [106, 156], [112, 164]]);
    const cliffFoot = (x) => 168 + Math.max(0, 100 - x) * 0.2;
    distance(c, 0.05);
    // Far off: the next headland along, and an island standing up out of the sea by itself.
    range(bg, c, { top: along([[-420, 50], [60, 92], [112, 122], [154, 142], [184, 152]]), to: 153, cols: dye(jungle, h.amb, hz, 0.5), side: h.side, seed: 14, till: 184 });
    range(bg, c, { top: along([[440, 152], [448, 143], [458, 127], [467, 120], [476, 126], [486, 139], [500, 146], [512, 152]]), to: 153, cols: dye(jungle, h.amb, hz, 0.56), side: h.side, seed: 19, sx: 5, sy: 12, from: 440, till: 512 });
    distance(c, 0.08);
    // A green cliff dropping straight into it.
    range(bg, c, { top: cliffTop, to: cliffFoot, cols: dye(rock, h.amb, hz, 0.12), side: h.side, seed: 15, sx: 8, sy: 44, relief: 3.4, till: 112 });
    const canopy = dye(jungle, h.amb, hz, 0.12);
    for (let x = L; x < 112; x++)
        for (let y = Math.round(cliffTop(x)) - 1; y < cliffFoot(x) - 5; y++) {
            const n = rough(x / 22, y / 30, 78) + (cliffFoot(x) - y) * 0.0022 - (x > 60 ? (x - 60) * 0.005 : 0);
            if (n > 0.52)
                bg.set(x, y, tone(canopy, 0.5 + (rough(x / 5, y / 4, 79, 3) - 0.5) * 1.9 + (rough((x + 2) / 5, y / 4, 79, 3) - rough((x - 2) / 5, y / 4, 79, 3)) * h.side, x, y));
        }
    // --- the headland and its spit of sandstone ---
    const st = dye(STRATA, h.amb, hz, 0.06);
    const bedded = (x, y, top, seed) => {
        const d = y - top;
        const band = rough(x / 40, y / 2.2, seed, 2);
        const pit = rough(x / 3, y / 3, seed + 4, 2);
        return tone(st, 0.68 - d * 0.014 + (band - 0.5) * 1.1 - (pit < 0.32 ? 0.3 : 0) + (d < 2 ? 0.3 : 0), x, y);
    };
    const ledge = along([[252, 176], [262, 170], [286, 166], [392, 162], [420, 164], [450, 172], [480, 186], [510, 204], [560, 232], [640, 262]]);
    const under = along([[252, 178], [270, 181], [380, 182], [420, 184], [450, 196], [480, 216], [510, 242], [560, 290], [640, 340]]);
    for (let x = 252; x < R; x++) {
        const top = Math.round(ledge(x) + (rough(x / 6, 1, 90, 3) - 0.5) * 5);
        const bottom = under(x) + (rough(x / 5, 2, 91, 3) - 0.5) * 6;
        for (let y = top; y < Math.min(B, bottom); y++)
            bg.set(x, y, bedded(x, y, top, 92));
    }
    const hump = along([[270, 168], [286, 158], [300, 143], [314, 130], [326, 122], [346, 120], [360, 126], [376, 138], [392, 150], [408, 158], [420, 164]]);
    range(bg, c, { top: hump, to: (x) => ledge(x) + 2, cols: canopy, side: h.side, seed: 17, sx: 7, sy: 9, relief: 2.2, from: 270, till: 420 });
    for (let x = 306; x < 330; x++)
        for (let y = Math.round(hump(x)) + 2; y < 152; y++)
            if (rough(x / 9, y / 16, 93) > 0.52)
                bg.set(x, y, bedded(x, y, hump(x), 94));
    // The light itself, small and white at the top of it.
    const [lx, ly] = [337, 122];
    const white = dye(tones('#98a0ac', '#c8ccd2', '#eceae6', '#ffffff'), h.amb);
    for (let j = 0; j < 32; j++) {
        const w = 5 - j * 0.055;
        for (let i = -Math.round(w); i <= w; i++)
            bg.set(lx + i, ly - j, tone(white, 0.6 + (i / w) * h.side * 0.45, lx + i, ly - j));
    }
    for (const y of [ly - 8, ly - 19])
        bg.rect(lx - 1, y, 2, 4, hex(dark ? '#ffd88a' : '#5a6a84'));
    bg.rect(lx - 6, ly - 33, 13, 2, dye([hex('#4a4a5a')], h.amb)[0]);
    bg.rect(lx - 3, ly - 39, 7, 6, dye([hex('#b8d4dc')], h.amb)[0]);
    paint(bg, poly([[lx - 5, ly - 39], [lx, ly - 45], [lx + 6, ly - 39]]), ramp(dye([hex('#c8383c')], h.amb)[0]), { sh: 1, hi: 1 });
    paint(bg, box(lx + 7, ly - 7, 16, 9), ramp(dye([hex('#e8e2d8')], h.amb)[0]), { sh: 2, hi: 1 });
    paint(bg, poly([[lx + 5, ly - 7], [lx + 9, ly - 12], [lx + 21, ly - 12], [lx + 25, ly - 7]]), ramp(dye([pal.primary], h.amb)[0]), { sh: 1, hi: 1 });
    birds(c, 78, 6);
    const foam = mix([255, 255, 255], hex(h.sky[1]), time === 'night' ? 0.45 : 0.1);
    // (Behind the rocks in the shallows: they're nearer.)
    within(c, (p, m) => {
        const sat = (x, y) => (x < 114 ? y > cliffFoot(x) + 3 : x < 250 || y > under(x) + 4 || y < 154);
        swells(p, m, { x0: L, x1: R, y0: HZ + 6, y1: 256, rows: 8, from: c.from, to: c.to, crest: mix(shallow, [255, 255, 255], 0.5), trough: mix(deep, INK, 0.3), seed: 25, a: 1.2, at: sat });
        glitter(p, m, { x0: L, x1: R, y0: HZ + 2, y1: 254, n: 280, seed: 26, from: c.from, to: c.to, col: time === 'night' ? [206, 218, 255] : [250, 255, 252], at: sat });
        ripples(p, L, R - L, HZ, 262, m, mix(shallow, [255, 255, 255], 0.5), glint(c, h.rim), (x, y) => (x < 114 ? y > cliffFoot(x) + 2 : x < 250 || y > under(x) + 3 || y < 154));
        const beat = m.on ? m.roll : m.clock * 0.5;
        // Rollers come in on a slant.
        for (let k = 0; k < 7; k++) {
            const a = mod(beat * 0.12 + k / 7, 1);
            const y0 = 172 + a * a * 84;
            for (let x = Math.max(L, 60); x < Math.min(R, 470); x++) {
                const y = y0 + 5 * Math.sin(x * 0.02 + k) + 2 * Math.sin(x * 0.07 + beat);
                if (y > under(x) - 2 && x > 252)
                    continue;
                if (y < ledge(x) + 18 && x > 252)
                    continue;
                if (noise(x / 13, k * 7 + beat * 0.3, 4) > 0.46)
                    p.rect(x, y, 1, 1 + a * 2, foam, 0.3 + 0.6 * a);
            }
        }
        // White water along the foot of the spit, thrown up on the beat.
        for (let x = 252; x < Math.min(R, 520); x++)
            if (noise(x / 5, beat * 0.8, 6) > 0.36)
                p.rect(x, under(x) - 1 + noise(x / 3, beat, 7) * 3, 1, 2, foam, 0.9);
        for (let x = L; x < 114; x++)
            if (noise(x / 5, beat * 0.8, 6) > 0.36)
                p.rect(x, cliffFoot(x) - 1 + noise(x / 3, beat, 7) * 3, 1, 2, foam, 0.9);
        for (let k = 0; k < 4; k++) {
            const n = Math.floor(beat + k * 0.25 + 40);
            const a = mod(beat + k * 0.25, 1);
            const spot = [276, 318, 402, 446, 96, 60][Math.floor(speck(n, k, 5) * 6)];
            burst(p, spot, spot < 120 ? cliffFoot(spot) : under(spot), a, 6 + 15 * (m.on ? m.bass : 0.2), foam, n * 5 + k);
            // A finer spray over the top of it, for the highs.
            if (m.on && m.highs > 0.1)
                for (let i = 0; i < 26; i++)
                    p.set(spot + (speck(i, n, 27) - 0.5) * 44 * a, (spot < 120 ? cliffFoot(spot) : under(spot)) - (10 + 30 * speck(i, n, 28)) * Math.sin(a * Math.PI), foam, m.highs * (1 - a));
        }
        // A fishing boat, its lamps out for squid.
        const x = Math.round(L + mod(m.clock * 2.6 + 150, R - L + 60) - 30);
        if (x > 128 && x < 238) {
            p.rect(x - 11, 154, 24, 4, mix(hz, INK, 0.6));
            p.rect(x + 2, 148, 7, 6, mix(hz, [255, 255, 255], 0.3));
            p.rect(x - 9, 149, 11, 1, INK);
            if (dark)
                for (let i = 0; i < 5; i++) {
                    p.rect(x - 9 + i * 2.6, 150, 1, 1, [240, 255, 240]);
                    glowAt(p, x - 4, 151, 26, 14, [200, 255, 230], 0.22);
                }
        }
    });
    // Sun finds its way through that sky onto the green, and moves along it: the middle of the song.
    const warm = dye([hex(time === 'night' ? '#8aa8c8' : '#d8f088')], h.amb, hz, 0.08)[0];
    const [steep, shoreAt, back, shelfAt] = [cliffTop, cliffFoot, hump, ledge].map((f) => known(L, R, f));
    c.liveBg.push((p, m) => {
        const v = m.on ? m.mids : 0.12;
        passingOver(p, m, { y0: 34, y1: 166, x0: L, x1: 112, from: c.from, to: c.to, seed: 29, col: warm, v, a: 0.42, size: 0.6, at: (x, y) => y > steep(x) + 3 && y < shoreAt(x) - 6 });
        passingOver(p, m, { y0: 122, y1: 166, x0: 272, x1: 420, from: c.from, to: c.to, seed: 30, col: warm, v, a: 0.42, size: 0.5, at: (x, y) => y > back(x) + 3 && y < shelfAt(x) - 2 && !(Math.abs(x - lx) < 7) && !(x > lx && x < lx + 27 && y < ly + 3) });
    });
    // People out along the ridge.
    c.liveBg.push((p, m) => {
        for (let k = 0; k < 13; k++) {
            const a = mod(m.clock * 0.006 * (k % 2 ? 1 : -1) + k / 13, 1);
            const x = 400 + a * Math.min(140, R - 402);
            folk(p, Math.round(x), Math.round(ledge(x)) + 1, 6 + Math.max(0, x - 410) * 0.07, k, 1 + (Math.floor(m.clock * 3 + k) % 2), t);
        }
    });
    // The beam comes round once every eight beats.
    c.touch.push({ id: 'beam', kind: 'flip', x: lx - 20, y: ly - 48, w: 40, h: 50, far: true });
    c.liveBg.push((p, m) => {
        if (!c.is('beam', time !== 'day'))
            return;
        const y0 = ly - 36;
        p.rect(lx - 2, y0 - 2, 5, 4, [255, 252, 224]);
        glowAt(p, lx, y0, 40, 34, [255, 240, 170], 0.7 + 0.2 * m.pulse);
        const a = (Math.PI * m.roll) / 4;
        const k = dark ? 0.36 + 0.34 * m.mids : 0.16;
        for (const s of [0, Math.PI]) {
            const dx = Math.cos(a + s);
            const len = Math.abs(dx) * 480;
            if (Math.abs(dx) > 0.08)
                for (let i = 0; i < len; i++) {
                    const x = lx + Math.sign(dx) * i;
                    if (x < L || x >= R)
                        break;
                    const hh = 2 + (0.03 + 0.05 * Math.abs(dx)) * i;
                    const f = k * (1 - i / 540) * Math.min(1, Math.abs(dx) * 2);
                    for (let y = Math.round(y0 - hh); y <= y0 + hh; y++)
                        if (f > bayer(x, y) * 0.7)
                            screen(p, x, y, [255, 244, 190], 0.42);
                }
            // Swelling as it comes round to face us.
            const facing = (Math.sin(a + s) - 0.8) / 0.2;
            if (facing > 0)
                glowAt(p, lx, y0, 160, 110, [255, 246, 200], 0.55 * k * facing);
        }
    });
    distance(c, 0.24);
    c.rate = 0.5;
    // Rocks in the shallows between, nearer to us than the cliff or the spit.
    const q = rng(c.seed + 9);
    const reef = [];
    for (let k = 0; k < 64; k++) {
        const x = -190 + q() * 840;
        const y = 194 + q() * 56;
        // (Clear of both, wherever we look from.)
        if (y < cliffFoot(x - 60) + 5 || (x > 190 && y < under(x + 60) + 6))
            continue;
        if (Math.abs(x - 240) < 46 && y > 212)
            continue;
        const w = 2 + (y - 186) * 0.1 * (0.5 + q());
        boulder(bg, x, y, w, w * 0.7, dye(tones('#241c1c', '#3e3230', '#5e4c42', '#80684e'), h.amb), h.side, k + 40);
        reef.push([x, y, w]);
    }
    c.liveBg.push((p, m) => {
        const beat = m.on ? m.roll : m.clock * 0.5;
        for (const [i, [x, y, w]] of reef.entries())
            for (let j = -w - 2; j <= w + 2; j += 1.5)
                if (speck(Math.round(j), i + Math.floor(beat * 2), 2) > 0.35)
                    p.rect(x + j, y + Math.sin(j + beat) * 0.8, 2, 1, foam, 0.85);
    });
    // --- the shelf we're on: honeycombed, with a mushroom rock or two ---
    const shelf = (x) => 256 + 4 * Math.sin(x * 0.021 + 1) + (rough(x / 8, 4, 95, 3) - 0.5) * 7;
    const near = STRATA;
    for (let x = L; x < R; x++) {
        const top = Math.round(shelf(x));
        for (let y = top; y < B; y++) {
            const z = (y - 214) / 50;
            const comb = rough((x - 240) / (5 * z), y / (2.6 * z), 96, 2);
            const vein = Math.abs(rough((x - 240) / (26 * z), y / (9 * z), 97, 3) - 0.5) < 0.022;
            fg.set(x, y, tone(near, 0.6 + (rough((x - 240) / (30 * z), y / (7 * z), 98) - 0.5) * 0.9 - (comb < 0.34 ? 0.34 : comb > 0.7 ? -0.12 : 0) + (vein ? 0.26 : 0) + (y < top + 2 ? 0.2 : 0), x, y));
        }
    }
    laid(c, 190, shelf);
    // Sandstone the sea has cut away under a harder cap: `half` its width and `lean` its middle, going up it (0..1), pitted above `cap`.
    const stack = (x, y, tall, seed, half, lean, cap) => {
        for (let j = 0; j < tall; j++) {
            const v = j / tall;
            const w = half(v);
            const cx = x + lean(v);
            for (let i = -Math.round(w); i <= w; i++) {
                const e = i / Math.max(1, w);
                const pit = rough((cx + i) / 2.8, (y - j) / 2.8, seed, 2);
                const up = v > cap;
                fg.set(cx + i, y - j, tone(near, 0.5 + e * h.side * 0.34 + (up ? 0.06 : -0.08) + (rough((cx + i) / 14, (y - j) / 2.4, seed + 3, 2) - 0.5) * 0.7 - (pit < 0.36 && up ? 0.34 : 0) - (up && v < cap + 0.08 ? 0.3 : 0), Math.round(cx + i), Math.round(y - j)));
            }
        }
    };
    const mushroom = (x, y, s, seed) => {
        shadow(fg, x, y, 15 * s, 0.34);
        stack(x, y, 46 * s, seed, (v) => (v < 0.5 ? 10 - v * 11 : v < 0.66 ? 4.5 + (v - 0.5) * 66 : 15 * Math.sqrt(Math.max(0, 1 - ((v - 0.66) / 0.34) ** 2))) * s, (v) => 3 * s * Math.sin(v * 3 + seed), 0.6);
    };
    mushroom(76, 268, 0.95, 27);
    mushroom(-196, 280, 1.35, 21);
    mushroom(-146, 266, 0.9, 27);
    mushroom(714, 284, 1.15, 33);
    // The queen: a head and piled-up hair on the thinnest of necks.
    shadow(fg, 546, 280, 15, 0.34);
    stack(546, 280, 74, 36, along([[0, 13], [0.12, 9], [0.3, 5.4], [0.48, 3.4], [0.56, 3.8], [0.6, 8], [0.68, 9.5], [0.8, 10], [0.93, 8.5], [1, 3]]), along([[0, 0], [0.5, 2], [0.6, -2], [0.72, 1], [0.86, 6], [1, 11]]), 0.56);
    for (let j = 0; j < 4; j++)
        fg.rect(546 - 13 + j, 280 - 50 + j, 4, 1, near[j ? 2 : 3]);
    // Candle rocks: a wick of harder stone in the middle of each, in a ring of water.
    c.touch.push({ id: 'candles', kind: 'flip', x: -110, y: 246, w: 76, h: 44 });
    const candles = [[-96, 270, 11, 17], [-70, 284, 13, 20], [-46, 268, 9, 13]];
    for (const [n, [x, y, w, tall]] of candles.entries()) {
        shadow(fg, x, y, w + 4, 0.3);
        stack(x, y, tall, 60 + n, (v) => w * (1.25 - v * 0.42), () => 0, 0.7);
        paint(fg, ell(x, y - tall, Math.round(w * 0.86), 3), ramp(mix(hex(h.sky[1]), hex('#3a5a68'), 0.4)), { sh: 1, hi: 1 });
        stack(x, y - tall + 1, 7, 70 + n, (v) => 3.4 - v * 1.6, () => 0, 2);
    }
    if (c.is('candles', false)) {
        c.lights.push({ x: -70, y: 266, rx: 90, ry: 44, col: [255, 190, 110], a: dark ? 1 : 0.3 });
        c.live.push((p, m) => {
            for (const [n, [x, y, , tall]] of candles.entries()) {
                const up = 6 + 2 * m.pulse + Math.sin(m.clock * 9 + n * 2);
                for (let j = 0; j < up; j++)
                    p.rect(x - (j < up * 0.5 ? 1 : 0) + Math.sin(m.clock * 5 + j * 0.6 + n) * (j / up), y - tall - 7 - j, j < up * 0.5 ? 3 : 1, 1, j < 2 ? [255, 250, 220] : j < up * 0.6 ? [255, 214, 110] : [246, 130, 50]);
                glowAt(p, x, y - tall - 10, 20, 18, [255, 190, 100], 0.5 + 0.2 * m.pulse);
            }
        });
    }
    // An egret at the water's edge, picking up its feet; it's off for a moment if it's touched.
    c.touch.push({ id: 'egret', kind: 'poke', x: -26, y: 222, w: 30, h: 40 });
    c.live.push((p, m) => {
        const s = m.since('egret');
        const up = s < 3 ? Math.round(44 * Math.sin((s / 3) * Math.PI)) : 0;
        const [x, y] = [-12, 262 - up];
        const w = ramp(t(hex('#f6f6f4')));
        const legs = t(hex('#3a3a40'));
        const step = up ? 0 : Math.floor(m.on ? m.t / 2 : m.clock * 0.4) % 2;
        p.line(x - 1, y - 14, x - 2 - step * 2, y - 6 - step * 2, legs);
        if (up)
            p.line(x + 1, y - 14, x - 8, y - 8, legs);
        else {
            shadow(p, x, y, 7, 0.24);
            p.line(x - 2 - step * 2, y - 6 - step * 2, x - 1, y, legs);
            p.line(x + 2, y - 14, x + 2, y, legs);
        }
        paint(p, blob([[x - 11, y - 14], [x - 3, y - 21], [x + 5, y - 20], [x + 5, y - 14], [x - 2, y - 12]]), w, { sh: 2, hi: 1 });
        // It strikes at something in the pools now and then.
        const dip = !up && mod(m.on ? m.t : m.clock, 8) < 0.6 ? 12 : 0;
        paint(p, limb([[x + 4, y - 18], [x + 9, y - 24 + dip * 0.4], [x + 5, y - 30 + dip], [x + 8, y - 36 + dip * 1.7]], [2, 1.5, 1.4, 1.6]), w, { sh: 0, hi: 1 });
        p.rect(x + 10, y - 36 + dip * 1.7, 6, 1, t(hex('#e8b83a')));
        p.set(x + 9, y - 37 + dip * 1.7, INK);
        if (up) {
            const f = Math.floor(m.clock * 6) % 2 ? -14 : 8;
            paint(p, poly([[x - 6, y - 18], [x + 4, y - 19], [x - 4, y - 18 + f], [x - 12, y - 18 + f * 0.8]]), w, { sh: 1, hi: 1 });
        }
    });
    // A pool the tide left, with the sky in it.
    moved(c, 52, () => {
        c.touch.push({ id: 'pool', kind: 'poke', x: 330, y: 262, w: 66, h: 20 });
        c.live.push((p, m) => {
            const s = m.since('pool');
            for (let j = -6; j <= 6; j++)
                for (let i = -28; i <= 28; i++) {
                    const d = (i / 28) ** 2 + (j / 6) ** 2 + (rough(i / 7, j / 3, 5, 2) - 0.5) * 0.5;
                    if (d > 1)
                        continue;
                    const ring = s < 2.5 && Math.abs(Math.hypot(i, j * 3.4) - s * 14) < 1.4;
                    p.set(362 + i, 270 + j, ring ? foam : d > 0.86 ? t(near[1]) : mix(hex(h.sky[1]), hex(h.sky[h.sky.length - 1]), noise(i / 9 + m.clock * 0.3, j / 2, 4)));
                }
            for (let k = 0; k < 3; k++)
                p.rect(346 + k * 13, 269 + (k % 2) * 3, 3, 2, t(hex(['#e8703c', '#c83c5c', '#8a5ac0'][k])));
            if (time !== 'night')
                extra(p, 404, 262, { top: '#e8c23a', bottom: '#3a4a6a', skin: '#eec1a0', hair: '#2b2333', hairStyle: 'cap', arms: m.energy > 0.6 ? 'one' : 'glass', shade: { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side } }, m.t, 0.4 * m.energy, m.pace);
        });
    });
    // Someone fishing off the end of the rocks, a bucket beside them, a lantern after dark. Touch them and they've a bite.
    moved(c, 654, () => {
        paint(fg, poly([[14, 254], [25, 254], [23, 266], [16, 266]]), ramp('#3f7fa8'), { sh: 2, hi: 1 });
        fg.rect(15, 254, 10, 1, hex('#dfe8ee'));
        if (dark) {
            paint(fg, box(-22, 260, 6, 8), ramp('#ffe6a8'), { sh: 0, hi: 1 });
            fg.rect(-22, 258, 6, 2, INK);
            c.lights.push({ x: -19, y: 262, rx: 80, ry: 40, col: [255, 200, 120], a: 1 });
        }
        c.touch.push({ id: 'angler', kind: 'poke', x: -50, y: 206, w: 78, h: 62 });
        c.live.push((p, m) => {
            const s = m.since('angler');
            const bite = s < 3.4 ? Math.sin((s / 3.4) * Math.PI) : 0;
            if (dark)
                glowAt(p, -19, 263, 22, 20, [255, 206, 130], 0.6);
            extra(p, 2, 266, { top: '#d8643a', bottom: '#3f4a3a', skin: '#c98a64', hair: '#a3a3ab', hairStyle: 'cap', arms: 'fold', shade: { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side } }, m.t, 0.3 * m.energy, m.pace);
            const nod = m.on ? 2 * m.pulse : Math.sin(m.clock * 1.2);
            const tip = [-40 + bite * 8, 200 + nod + bite * 10];
            const rod = t(hex('#3a2c30'));
            p.line(-2, 250, -24, 218 + nod * 0.4, rod);
            p.line(-1, 250, -23, 218 + nod * 0.4, rod);
            p.line(-24, 218 + nod * 0.4, ...tip, rod);
            const end = [-58 + bite * 14, 238 - bite * 22];
            p.line(...tip, ...end, t([236, 240, 244]), 0.6);
            if (bite > 0.3) {
                const flap = Math.floor(m.clock * 12) % 2;
                paint(p, ell(Math.round(end[0]), Math.round(end[1] + 5), 3, 5), ramp(t(hex('#b8c8d8'))), { sh: 1, hi: 1 });
                p.rect(end[0] - 3 + flap * 2, end[1] + 10, 5, 2, t(hex('#8a9ab0')));
            }
            else {
                p.rect(end[0] - 1, end[1] - 1 + nod * 0.5, 3, 3, t(hex('#e2574c')));
                p.rect(end[0] - 6, end[1] + 3, 13, 1, foam, 0.6);
            }
        });
    });
    // Close to: a shoulder of the same rock to the left, silvergrass to the right.
    for (let x = c.edge.l - 4; x < c.edge.l + 96; x++) {
        const u = (x - c.edge.l) / 96;
        const up = 58 * (1 - Math.max(0, u)) ** 1.5 + (rough(x / 9, 3, 88) - 0.5) * 18 * (1 - u);
        for (let y = Math.round(B - up); y < B; y++)
            c.close.set(x, y, tone(near, 0.44 + (rough(x / 12, y / 5, 89) - 0.5) * 0.9 - (rough(x / 5, y / 4, 90, 2) < 0.34 ? 0.4 : 0) + (y < B - up + 2 ? 0.24 : 0), x, y));
    }
    const g = rng(c.seed + 43);
    for (let k = 0; k < 34; k++) {
        const v = g();
        const x = c.edge.r - v * v * 96;
        const up = (24 + g() * 46) * (1.1 - v * 0.7);
        const bend = -6 - g() * 22;
        const plume = k % 3 === 0;
        paint(c.close, limb([[x, B + 4], [x + bend * 0.3, B - up * 0.6], [x + bend, B - up]], [1.4, 1, 0.5]), ramp(k % 2 ? '#7a8a4c' : '#5c6e3a'), { sh: 1, hi: 1, line: false });
        if (plume)
            paint(c.close, limb([[x + bend, B - up], [x + bend * 1.4, B - up - 9], [x + bend * 2, B - up - 14]], [1.4, 2.4, 0.8]), ramp('#d8c8b4'), { sh: 1, hi: 1, line: false });
    }
}
/** Mist in banks, thinning and closing. `lo`, `hi`: where it lies. */
function fogBank(p, c, lo, hi, col, thick, clock, seed) {
    const fog = patch((x, y) => noise(x / 62 - clock * 0.09, y / 20 + seed, seed) * 0.62 + noise(x / 23 - clock * 0.16, y / 9, seed + 1) * 0.38, c.from, c.to, 6, 3);
    for (let y = Math.max(c.T, lo); y < hi; y++) {
        const v = Math.min(1, 1.9 * (1 - Math.abs((y - (lo + hi) / 2) / ((hi - lo) / 2))));
        const row = fog(y);
        for (let x = c.from; x < c.to; x++) {
            const n = row[x - c.from];
            const a = (n - 0.26) * v * thick * 2.6;
            if (a > bayer(x, y))
                p.set(x, y, col, 0.62);
            else if (a * 2.4 > bayer(x, y))
                p.set(x, y, col, 0.3);
        }
    }
}
export function harbor(c) {
    const { bg, fg, near, L, R, T, B, pal, time } = c;
    const mist = {
        dawn: { sky: ['#a8a4c4', '#ccb4c8', '#ecc4c0', '#f8dcc8'], fog: '#f0d0cc', amb: [220, 198, 206] },
        day: { sky: ['#a8b8c4', '#c0ccd2', '#d4dcde', '#e4e8e6'], fog: '#e6eae8', amb: [226, 230, 234] },
        dusk: { sky: ['#5a5488', '#96709c', '#dc8c8c', '#f8b884'], fog: '#e8a898', amb: [196, 152, 160] },
        night: { sky: ['#0c1434', '#182250', '#283468', '#3c487c'], fog: '#4a5688', amb: [86, 96, 146] },
    };
    const k = mist[time];
    const h = daylight(c, { sky: k.sky, amb: k.amb });
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[176, 262], [330, 286], [26, 290], [466, 288]];
    c.wall = [];
    const fog = hex(k.fog);
    const sun = time === 'day' ? [118, 44] : time === 'night' ? [96, 46] : [96, 118];
    sky(c, L, T, R - L, 180 - T, { sun, r: 13, hour: h, clouds: 0, stars: 0.4 });
    const water = mix(hex('#3f7480'), hex(k.sky[1]), time === 'day' ? 0.35 : 0.5);
    sea(bg, c, { y0: 164, y1: 238, far: mix(water, fog, 0.72), near: water });
    distance(c, 0.05);
    // Hills across the strait, going and gone.
    range(bg, c, { top: along([[-300, 150], [-40, 146], [40, 152], [90, 158], [140, 165]]), to: 166, cols: dye(tones('#2c3a34', '#4a5a48', '#6e7a58', '#949a70'), h.amb, fog, 0.62), side: h.side, seed: 31, till: 140 });
    // The city on the end of them, as much as the fog lets through.
    const look = { wall: dye(tones('#5a6078', '#8a90a4', '#b4b8c4', '#dcdce0'), h.amb, fog, 0.5), on: mix([255, 222, 150], fog, 0.15), off: mix(hex('#4a5470'), fog, 0.5), lit: dark ? 0.5 : 0.04, haze: fog, mist: 1 };
    skyline(bg, c, { base: 160, look, side: h.side, seed: 6, low: 9, high: 30, from: Math.max(L, -74), till: 30, wide: 9 });
    for (let j = 0; j < 46; j++)
        for (let i = -Math.round((46 - j) * 0.11); i <= (46 - j) * 0.11; i++)
            bg.set(-26 + i, 160 - j, mix(look.wall[i * h.side > 0 ? 3 : 1], fog, bayer(-26 + i, j) < 0.7 - j / 50 ? 0.6 : 0));
    distance(c, 0.07);
    // The bridge: from the bluff on the right, away over the water into nothing.
    const orange = dye(tones('#5a1c18', '#8e2e22', '#c0442c', '#e8704a'), dark ? [150, 120, 130] : h.amb);
    const deck = (x) => 158 + Math.max(0, x - 40) * 0.108;
    const END = Math.min(R, 474);
    suspension(bg, {
        x0: 34, x1: END, deck,
        towers: [{ x: 118, top: 96, foot: 176, w: 9 }, { x: 330, top: 22, foot: 214, w: 22 }],
        cols: orange, every: 7,
        fade: { to: fog, at: (x, y) => Math.max(0, 0.86 - (x - 34) / 330) + Math.max(0, (52 - y) / 60) * 0.8 },
    });
    // The pier it stands on, white at the waterline.
    for (let y = 206; y < 220; y++)
        for (let i = -17; i <= 17; i++)
            bg.set(330 + i, y, tone(dye(tones('#5a5a60', '#8a8a8c', '#b4b2ae'), h.amb), 0.5 + (i / 17) * h.side * 0.4 + (speck(i, y, 4) - 0.5) * 0.3, i, y));
    const bluff = along([[402, 209], [418, 200], [440, 188], [470, 178], [520, 170], [900, 158]]);
    range(bg, c, { top: bluff, to: 209, cols: dye(tones('#141c18', '#23302a', '#38483a', '#566650'), h.amb), side: h.side, seed: 33, sx: 6, sy: 7, from: 402 });
    // Houses along the top of it.
    const homes = [[500, 0], [513, 1], [528, 2], [540, 0], [559, 1]];
    for (const [x, n] of homes) {
        const y = Math.round(bluff(x)) + 5;
        const wall = dye([hex(['#ece4d8', '#d8c8a8', '#c8d0d4'][n])], h.amb, fog, 0.12)[0];
        bg.rect(x - 4, y - 7, 9, 8, wall);
        bg.rect(h.side > 0 ? x - 4 : x + 2, y - 7, 3, 8, mix(wall, INK, 0.22));
        for (let j = 0; j < 4; j++)
            bg.rect(x - 5 + j, y - 8 - j, 11 - j * 2, 1, dye([hex(n === 1 ? '#5a4a5c' : '#a8503c')], h.amb, fog, 0.12)[0]);
        if (!dark)
            for (const e of [-2, 2])
                bg.rect(x + e, y - 5, 1, 2, mix(wall, INK, 0.5));
    }
    c.liveBg.push((p, m) => {
        const sat = (x, y) => (x < 398 || y > 211) && !(Math.abs(x - 330) < 20 && y > 204 && y < 221);
        swells(p, m, { x0: L, x1: R, y0: 174, y1: 236, rows: 6, from: c.from, to: c.to, crest: mix(water, [255, 255, 255], 0.45), trough: mix(water, INK, 0.4), seed: 35, a: 1.1, at: sat });
        glitter(p, m, { x0: L, x1: R, y0: 184, y1: 234, n: 240, seed: 36, from: c.from, to: c.to, col: dark ? [214, 224, 255] : [255, 255, 250], at: sat });
        ripples(p, L, R - L, 166, 236, m, mix(water, [255, 255, 255], 0.4), glint(c, h.rim), (x, y) => x < 396 || y > 210);
        for (let i = -20; i <= 20; i++)
            if (speck(i, Math.floor(m.roll * 2), 3) > 0.4)
                p.rect(330 + i, 219 + Math.sin(i + m.roll), 2, 1, [246, 250, 252], 0.8);
        for (let x = Math.max(404, c.from); x < c.to; x++)
            if (noise(x / 5, m.roll * 0.5, 6) > 0.42)
                p.rect(x, 208 + noise(x / 3, m.roll * 0.6, 7) * 2, 1, 1, mix(fog, [255, 255, 255], 0.4), 0.8);
        if (dark) {
            // Lamps down the deck; headlights crossing.
            for (const [x] of homes)
                for (const e of [-2, 2])
                    p.rect(x + e, Math.round(bluff(x)), 1, 2, [255, 222, 150]);
            for (let x = 60; x < Math.min(R, 440); x += 14) {
                const a = Math.min(1, Math.max(0.15, (x - 34) / 260));
                p.rect(x, deck(x) - 5, 1, 1, [255, 226, 150], a);
                glowAt(p, x, deck(x) - 5, 7, 6, [255, 200, 120], (m.on ? 0.2 + 0.75 * bar(m, Math.floor(x / 14) % 9, 9) : 0.4) * a);
            }
            for (const [x, y] of [[330, 22], [118, 96]])
                if (Math.sin(m.clock * 2.4) > 0)
                    glowAt(p, x, y - 2, 10, 10, [255, 70, 60], 0.8);
        }
        for (let q = 0; q < 7; q++) {
            const d = q % 2 ? 1 : -1;
            const x = 60 + mod(d * m.clock * (13 + q) + q * 91, END - 60);
            // (Over the bluff, they're behind it.)
            if (deck(x) > bluff(x))
                continue;
            const a = Math.min(1, Math.max(0.1, (x - 60) / 240));
            p.rect(x, deck(x) - 3, 2 + a * 3, 1 + a * 1.4, dark ? (d > 0 ? [255, 80, 60] : [255, 246, 210]) : t(hex(['#c8483f', '#e8e2ea', '#3f6fae', '#e0b04a'][q % 4])), a);
        }
    });
    c.liveBg.push((p, m) => {
        // The fog, pouring under the roadway and over the top.
        const thick = c.is('fog') ? 1 : 0.18;
        fogBank(p, c, T, 78, fog, 0.72 * thick, m.clock, 3);
        // (It thickens and thins with the middle of the song, as slowly as that does.)
        fogBank(p, c, 122, 208, fog, (0.62 + 0.1 * Math.sin(m.roll * 0.3) + (m.on ? 0.4 * (m.mids - 0.35) : 0)) * thick, m.clock * 1.4, 9);
    });
    c.liveBg.push((p, m) => {
        // Pelicans, in a line, low over the water.
        for (let q = 0; q < 9; q++) {
            const x = L + mod(m.clock * 13 - q * 13 + 300, R - L + 160) - 20;
            const y = 176 + Math.sin(m.clock * 0.8 - q * 0.5) * 3 + q * 0.6;
            const f = Math.sin(m.clock * 5 - q * 0.9);
            p.line(x - 5, y - f * 3, x, y, mix(fog, INK, 0.62));
            p.line(x, y, x + 5, y - f * 3, mix(fog, INK, 0.62));
            p.rect(x + 1, y, 3, 1, mix(fog, INK, 0.62));
        }
    });
    c.touch.push({ id: 'fog', kind: 'flip', x: 200, y: 20, w: 110, h: 130, far: true });
    distance(c, 0.12);
    c.rate = 0.5;
    // --- in the harbour: the fishing boat to the left, sea lions on a raft to the right ---
    moved(c, -100, () => {
        c.touch.push({ id: 'boat', kind: 'poke', x: 34, y: 158, w: 124, h: 62, far: true });
        c.liveBg.push((p, m) => {
            // The fishing boat at its mooring.
            // The heavier the bass, the more it rolls.
            const y = Math.round(m.on ? swing(m.roll, 2) * (0.8 + 3.4 * m.bass) : Math.sin(m.clock * 1.1) * 1.4);
            for (let q = 0; q < 30; q++)
                p.rect(40 + q * 4 + (speck(q, 1) - 0.5) * 4, 222 + (q % 4) * 2, 6, 1, mix(water, t(pal.primary), 0.6), 0.6);
            paint(p, poly([[34, 196 + y], [158, 190 + y], [146, 220 + y], [50, 220 + y]]), ramp(t(pal.primary)), { sh: 5, hi: 2 });
            p.line(38, 200 + y, 154, 195 + y, t([246, 240, 230]));
            for (let q = 0; q < 26; q++)
                p.rect(52 + q * 3.7, 214 + y + (speck(q, 4) > 0.5 ? 1 : 0), 2, 4, t(hex(q % 3 ? '#7a3a2c' : '#8a5a3c')), 0.6);
            for (let q = 0; q < 6; q++)
                paint(p, ell(56 + q * 17, 203 + y - Math.round(q * 0.7), 3, 4), ramp(t(hex('#3a3644'))), { sh: 1, hi: 1 });
            paint(p, box(58, 164 + y, 42, 30), ramp(t(hex('#f0ebe2'))), { sh: 4, hi: 2 });
            for (let j = 172; j < 192; j += 4)
                p.rect(60, j + y, 38, 1, t(hex('#c8c0b4')), 0.6);
            paint(p, box(54, 159 + y, 50, 6), ramp(t(pal.accent)), { sh: 2, hi: 1 });
            for (const x of [63, 77]) {
                p.rect(x, 169 + y, 10, 9, dark ? [255, 220, 140] : t(hex('#a9d3e4')));
                p.rect(x + 4, 169 + y, 1, 9, t(hex('#8a5a40')));
            }
            if (dark)
                glowAt(p, 76, 174 + y, 34, 20, [255, 210, 130], 0.4);
            paint(p, box(92, 170 + y, 6, 24), ramp(t(hex('#8a5a40'))), { sh: 1 });
            p.rect(124, 128 + y, 2, 66, t(hex('#7a5a48')));
            p.rect(114, 142 + y, 22, 1, t(hex('#7a5a48')));
            p.line(125, 130 + y, 102, 160 + y, t(INK));
            p.line(125, 130 + y, 152, 192 + y, t(INK));
            for (let q = 0; q < 6; q++)
                p.rect(128 + q * 4 + Math.round(m.on ? swing(m.t + q) * 2.4 * m.mids : 0), 137 + q * 9 + y, 4, 4, t([pal.accent, pal.secondary, hex('#f0c653')][q % 3]));
            for (let q = 0; q < 4; q++)
                paint(p, box(106 + q * 10, 184 - (q % 2) * 3 + y, 9, 9), ramp(t(hex('#c98a4a'))), { sh: 2 });
            // Its horn, on a touch.
            if (m.since('boat') < 1.4)
                for (let q = 0; q < 3; q++) {
                    const a = m.since('boat') * 26 + q * 8;
                    for (let i = -6; i <= 6; i++)
                        p.set(56 - Math.cos(i * 0.12) * a, 160 + y + Math.sin(i * 0.12) * a, [255, 255, 255], 0.8);
                }
        });
    });
    moved(c, 548, () => {
        c.touch.push({ id: 'sealions', kind: 'poke', x: -48, y: 186, w: 98, h: 34, far: true });
        c.liveBg.push((p, m) => {
            const s = m.since('sealions');
            const y = 214 + Math.round(Math.sin(m.clock * 0.9 + 1));
            const planks = ramp(t(hex('#8a7868')));
            for (let q = 0; q < 22; q++)
                p.rect(-46 + q * 4.3 + (speck(q, 2) - 0.5) * 4, 221 + (q % 3), 5, 1, mix(water, INK, 0.4), 0.6);
            paint(p, box(-48, y, 98, 5), planks, { sh: 2, hi: 1 });
            for (let q = -40; q < 50; q += 8)
                p.rect(q, y, 1, 3, planks[0]);
            for (const e of [-49, 48])
                paint(p, box(e, y - 13, 4, 19), ramp(t(hex('#5a4a48'))), { sh: 1, hi: 1 });
            // Each lies about, till it's its turn to bark; touched, they all do.
            for (const [q, [x, d, big, col]] of [[-30, 1, 1, '#a07850'], [-6, -1, 0.8, '#c09468'], [10, 1, 1.15, '#7a5844'], [38, -1, 0.9, '#ac8460']].entries()) {
                const bark = s < 2.4 ? Math.max(0, Math.sin(s * 9 + q * 1.6)) : m.on && mod(Math.floor(m.t), 8) === q * 2 ? m.pulse : 0;
                const up = (q === 2 ? 9 : 3) + bark * 7;
                const r = ramp(t(hex(col)));
                const at = (i, j) => [x + d * i * big, y - j * big];
                paint(p, blob([at(-14, 0), at(-10, 5), at(-2, 8), at(6, 8), at(9, 3), at(7, 0)]), r, { sh: 2, hi: 1 });
                paint(p, limb([at(4, 4), at(8, 6 + up * 0.5), at(9, 7 + up)], [4.4 * big, 3.4 * big, 2.8 * big]), r, { sh: 1, hi: 1 });
                paint(p, limb([at(9, 8 + up), at(13, 8 + up + bark * 2)], [2.6 * big, 1.6 * big]), r, { sh: 0, hi: 1 });
                p.set(...at(10, 9 + up), INK);
                paint(p, poly([at(-13, 1), at(-19, 5), at(-20, 1)]), r, { sh: 0, hi: 0 });
                paint(p, poly([at(5, 2), at(9, 0), at(2, 0)]), r, { sh: 1, hi: 0 });
                if (bark > 0.3)
                    for (let i = 0; i < 3; i++)
                        p.line(...at(17, 7 + up + i * 3), ...at(20, 6 + up + i * 4), [255, 255, 255], 0.7);
            }
        });
    });
    // --- the quay: worn stone, rope, bollards, crates, pots, a lamp ---
    floor3d(c, fg, 230, 160, (u, v, x, y) => {
        const s = Math.floor(v / 11);
        const g = mod(u + s * 13, 28);
        const slab = Math.floor((u + s * 13) / 28);
        if (g < 1.3 || mod(v, 11) < 0.8)
            return hex('#625c64');
        return tone(tones('#847c80', '#9a9294', '#aea6a4', '#c4bab4'), 0.5 + (speck(slab, s, 3) - 0.5) * 0.7 + (rough(x / 7, y / 4, 6, 3) - 0.5) * 0.9, x, y);
    });
    paint(fg, box(L - 2, 224, R - L + 4, 10), ramp('#c3b9b4'), { sh: 4, hi: 2 });
    for (let x = Math.floor(L / 44) * 44; x < R; x += 44)
        fg.rect(x, 226, 1, 7, hex('#7a737a'));
    for (let x = L; x < R; x += 3)
        if (speck(x, 5, 5) > 0.6)
            fg.rect(x, 231, 3, 3, hex('#5a6a4a'), 0.6);
    for (const x of [92, 536]) {
        paint(fg, blob([[x - 7, 240], [x - 5, 224], [x - 8, 219], [x + 8, 219], [x + 5, 224], [x + 7, 240]]), ramp('#4f4a5c'), { sh: 3, hi: 2 });
        for (let q = 0; q < 3; q++)
            fg.line(x - 7, 226 + q * 2, x + 7, 227 + q * 2, hex('#d9b98a'));
    }
    moved(c, 158, () => {
        for (const [x, y, w] of [[416, 250, 34], [428, 228, 28]]) {
            shadow(fg, x + w / 2, y + 20, w / 2 + 3, 0.26);
            paint(fg, box(x, y - 4, w, 24), ramp('#b9854f'), { sh: 4, hi: 1 });
            for (let q = 5; q < 22; q += 7)
                fg.rect(x + 1, y - 4 + q, w - 2, 1, ramp('#b9854f')[0]);
            for (const e of [2, w - 4])
                fg.rect(x + e, y - 3, 2, 22, ramp('#b9854f')[1]);
        }
    });
    moved(c, -98, () => {
        for (const [x, y] of [[36, 258], [58, 262], [46, 244]]) {
            paint(fg, blob([[x - 13, y], [x - 12, y - 11], [x, y - 17], [x + 12, y - 11], [x + 13, y]]), ramp(mix(pal.accent, hex('#c98a4a'), 0.5)), { sh: 3, hi: 1 });
            for (let q = -10; q < 11; q += 4)
                fg.line(x + q, y - 2, x + q * 0.6, y - 13, INK);
            for (const q of [4, 9])
                fg.line(x - 11, y - q, x + 11, y - q, INK);
        }
        for (let q = 0; q < 26; q++)
            fg.rect(2 + q * 2.4, 270 + Math.sin(q * 0.5) * 3, 3, 1, hex('#4f8a7a'));
    });
    moved(c, -14, () => {
        for (let q = 0; q < 60; q++)
            fg.rect(142 + Math.cos(q * 0.45) * (14 - q * 0.14), 252 + Math.sin(q * 0.45) * (5 - q * 0.05), 2, 1, q % 2 ? hex('#d9b98a') : hex('#a88a60'));
    });
    // A crab stand, its pot on the boil: touch it and see who's in there.
    moved(c, -166, () => {
        shadow(fg, 0, 264, 36, 0.3);
        for (const e of [-31, 30])
            near.rect(e, 206, 2, 56, hex('#6a5a5c'));
        const stand = ramp('#dfe6e8');
        paint(near, box(-34, 240, 68, 23), stand, { sh: 3, hi: 1 });
        near.rect(-33, 247, 66, 3, hex('#4f86b8'));
        // Ice along the front of it, and what was landed this morning.
        paint(near, box(-31, 236, 38, 5), ramp('#c8e0ec'), { sh: 1, hi: 1 });
        for (const [x, col] of [[-25, '#e2643c'], [-13, '#d8503a'], [-1, '#e87848']]) {
            paint(near, ell(x, 236, 4, 2), ramp(col), { sh: 1, hi: 1 });
            for (const e of [-5, 5])
                near.rect(x + e - 1, 234, 2, 2, hex(col));
        }
        paint(near, box(13, 226, 16, 14), ramp('#8a92a0'), { sh: 3, hi: 1 });
        near.rect(12, 226, 18, 1, hex('#d8dee6'));
        // The awning, striped, scalloped along its hem.
        for (let x = -38; x <= 38; x++) {
            const stripe = mod(Math.floor((x + 38) / 7), 2);
            const hem = 211 + 3 * Math.abs(Math.sin(((x + 38) / 7) * Math.PI));
            for (let y = 196; y < hem; y++)
                near.set(x, y, mix(stripe ? hex('#f6efe4') : hex('#d8443c'), INK, y < 197 ? 0.3 : y > 209 ? 0.22 : (x / 38) * -h.side * 0.12 + 0.06));
        }
        // A crab for a sign.
        paint(near, ell(0, 188, 9, 5), ramp('#e2643c'), { sh: 2, hi: 1 });
        for (const e of [-1, 1]) {
            paint(near, limb([[e * 8, 186], [e * 13, 183], [e * 11, 178]], [1.5, 1.3, 2.4]), ramp('#e2643c'), { sh: 0, hi: 1 });
            for (let q = 0; q < 3; q++)
                near.line(e * 6, 190 + q, e * (12 + q), 191 + q * 2, hex('#a83c28'));
            near.rect(e * 3, 181, 1, 3, INK);
        }
        c.touch.push({ id: 'crabs', kind: 'poke', x: -38, y: 180, w: 76, h: 84 });
        const lit = time !== 'day';
        if (lit)
            c.lights.push({ x: 0, y: 232, rx: 96, ry: 60, col: [255, 206, 140], a: dark ? 1.2 : 0.35 });
        if (lit)
            c.emitNear.push((p) => {
                for (let x = -35; x <= 35; x += 7)
                    p.rect(x, 214, 2, 2, [255, 236, 180]);
            });
        c.live.push((p, m) => {
            extra(p, -9, 253, { top: '#4f7a9a', skin: '#c98a64', hair: '#e8e2ea', hairStyle: 'short', arms: m.energy > 0.6 ? 'one' : 'glass', shade: { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side } }, m.t, 0.4 * m.energy, m.pace);
            if (dark)
                glowAt(p, 0, 218, 60, 30, [255, 206, 130], 0.3 + 0.12 * m.pulse);
        });
        c.front.push((p, m) => {
            const s = m.since('crabs');
            steam(p, 21, 225, m, s < 3 ? 1 : 0.6);
            if (s >= 3)
                return;
            // Up it comes, for a look round.
            const y = 226 - Math.round(9 * Math.sin((s / 3) * Math.PI));
            const r = ramp(t(hex('#e2643c')));
            for (let j = y - 3; j < 226; j++)
                for (let i = -5; i <= 5; i++)
                    if ((i / 5.4) ** 2 + ((j - y) / 3.4) ** 2 < 1)
                        p.set(21 + i, j, r[j < y ? 3 : 2]);
            for (const e of [-1, 1]) {
                p.rect(21 + e * 2, y - 5, 1, 2, INK);
                if (y < 222)
                    p.rect(21 + e * 7 - 1, y - 4 - (Math.floor(m.clock * 6) % 2) * 2, 3, 3, r[3]);
            }
        });
    });
    // An anchor off something bigger, let go to rust.
    moved(c, 654, () => {
        shadow(fg, 2, 268, 32, 0.28);
        const rust = ramp('#8a5240');
        paint(fg, limb([[-20, 262], [22, 226]], [2.8, 2.4]), rust, { sh: 1, hi: 1 });
        paint(fg, limb([[10, 224], [28, 244]], [2.2, 2.2]), ramp('#6a5a5c'), { sh: 1, hi: 1 });
        paint(fg, limb([[-34, 240], [-32, 256], [-20, 264], [-2, 268], [12, 264]], [1.6, 3, 3.6, 3, 1.6]), rust, { sh: 2, hi: 1 });
        paint(fg, poly([[-39, 246], [-33, 234], [-28, 247]]), rust, { sh: 1, hi: 1 });
        paint(fg, poly([[6, 270], [19, 264], [8, 257]]), rust, { sh: 1, hi: 1 });
        for (let a = 0; a < 26; a++)
            fg.rect(26 + Math.cos(a * 0.24) * 5, 221 + Math.sin(a * 0.24) * 5, 2, 2, rust[a % 13 < 6 ? 3 : 1]);
        // Its chain, link by link.
        for (let q = 0; q < 24; q++)
            fg.rect(q < 11 ? 31 + q * 0.4 : 35 + (q - 11) * 4, q < 11 ? 226 + q * 4 : 270 + Math.sin(q * 0.7) * 2, q % 2 ? 2 : 3, q % 2 ? 4 : 3, rust[q % 2 ? 1 : 2]);
    });
    const on = c.is('quay-lamp', time !== 'day');
    moved(c, 74, () => {
        c.touch.push({ id: 'quay-lamp', kind: 'flip', x: 288, y: 128, w: 24, h: 104 });
        paint(fg, limb([[300, 236], [300, 150]], [2.2, 1.6]), ramp('#4c4a60'), { sh: 1, hi: 1 });
        paint(fg, box(294, 232, 13, 5), ramp('#4c4a60'), { sh: 1 });
        paint(fg, poly([[292, 150], [308, 150], [305, 134], [295, 134]]), ramp(on ? '#ffe6a8' : '#a9b8c4'), { sh: 1, hi: 1 });
        paint(fg, poly([[291, 134], [309, 134], [300, 127]]), ramp('#4c4a60'), { sh: 1 });
        if (on) {
            c.lights.push({ x: 300, y: 200, rx: 150, ry: 110, col: [255, 204, 130], a: dark ? 1.1 : 0.3 });
            // It makes a ball of light in the fog.
            c.live.push((p, m) => {
                for (const [r, a] of [[24, 0.5], [54, 0.34], [86, 0.18]])
                    glowAt(p, 300, 143, r, r, [255, 214, 140], a + 0.08 * m.pulse);
            });
        }
    });
    c.live.push((p, m) => {
        const sh = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        if (time !== 'night')
            extra(p, 514, 246, { top: '#f0c653', bottom: '#4a5a7a', skin: '#d9a07a', hair: '#a3a3ab', hairStyle: 'cap', arms: 'glass', shade: sh }, m.t, 0.35 * m.energy, m.pace);
        if (dark) {
            extra(p, 414, 244, { top: '#a05a7a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'long', arms: 'down', shade: sh }, m.t, 0.4 * m.energy, m.pace);
            extra(p, 430, 244, { top: '#4f7a9a', skin: '#eec1a0', hair: '#7a4b2c', hairStyle: 'short', arms: 'down', shade: sh }, m.t, 0.4 * m.energy, m.pace);
        }
        if (time !== 'night') {
            // A gull on the bollard, unimpressed (until touched).
            const s = m.since('gull');
            // Up and away to the right, then back down to it from the left.
            const away = s < 3 ? s / 3 : s < 5 ? 1 : s < 8 ? ((8 - s) / 3) ** 2 : 0;
            const up = Math.round(away * (240 - T));
            const g = ramp(t(hex('#f4f2f0')));
            const x = Math.round(92 + away * (s < 4 ? 160 : -160));
            const y = 218 - up;
            paint(p, blob([[x - 9, y - 4], [x - 2, y - 9], [x + 6, y - 8], [x + 7, y - 3], [x, y]]), g, { sh: 2, hi: 1 });
            p.rect(x - 9, y - 5, 6, 2, t(hex('#8a90a8')));
            if (up)
                p.line(x - 2, y - 8, x - 9, y - 16 + (Math.floor(m.clock * 10) % 2) * 12, t(hex('#8a90a8')));
            paint(p, ell(Math.round(x + 7), Math.round(y - 11 + 2 * m.dip), 3), g, { sh: 1, hi: 0 });
            p.rect(x + 10, y - 11, 4, 1, hex('#e8a13a'));
            p.set(x + 8, y - 12, INK);
            if (!up)
                p.rect(x, y, 1, 2, hex('#e8a13a'));
        }
    });
    c.touch.push({ id: 'gull', kind: 'poke', x: 80, y: 200, w: 26, h: 22 });
    // Close to: mooring posts, a wet rope from one to the next.
    for (const [edge, d] of [[c.edge.l, 1], [c.edge.r, -1]]) {
        const tops = [[14, 92], [58, 58]].map(([u, up]) => [edge + d * u, B - up]);
        for (const [n, [x, y]] of tops.entries()) {
            paint(c.close, box(Math.round(x) - 12 + n * 2, y, 25 - n * 4, B - y + 4), ramp('#6a5650'), { sh: 5, hi: 2 });
            paint(c.close, ell(Math.round(x), y, 12 - n * 2, 4), ramp('#8a7468'), { sh: 1, hi: 1 });
            for (let q = 0; q < 14; q++)
                c.close.rect(x - 9 + ((q * 7) % 18), y + 8 + ((q * 23) % 60), 1, 9, hex('#3a2c30'), 0.6);
        }
        const [[ax, ay], [bx, by]] = tops;
        for (let q = 0; q <= 60; q++) {
            const u = q / 60;
            c.close.rect(ax + (bx - ax) * u, ay + 14 + (by - ay) * u + 60 * u * (1 - u), 2, 4, q % 4 < 2 ? hex('#c8a878') : hex('#8a6c4c'));
        }
    }
}
export function reef(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const LOOKS = {
        dawn: { top: '#7ac8d0', mid: '#3a94b4', deep: '#1c5a8c', amb: [150, 196, 214], fig: [206, 226, 234], rim: [255, 216, 200], ray: [255, 226, 210], rays: 0.7 },
        day: { top: '#8ae8f0', mid: '#2fa8d4', deep: '#1468a8', amb: [186, 232, 244], fig: [226, 246, 252], rim: [220, 255, 255], ray: [230, 255, 255], rays: 1 },
        dusk: { top: '#b888b4', mid: '#5a60a8', deep: '#262f74', amb: [140, 136, 196], fig: [206, 196, 226], rim: [255, 186, 170], ray: [255, 190, 170], rays: 0.55 },
        night: { top: '#1c3a74', mid: '#101f50', deep: '#070d2a', amb: [66, 86, 146], fig: [166, 180, 224], rim: [110, 240, 230], ray: [150, 190, 255], rays: 0.22 },
    };
    const k = LOOKS[time];
    const dark = isDark(time);
    c.ambient = k.amb;
    c.figure = { ambient: k.fig, rim: { col: k.rim, a: 0.6, side: 1 } };
    // No weather down here; but it is out of doors, seen a long way through the water, and what light gets down
    // comes from a sun that's crossing somewhere overhead.
    c.dark = true;
    c.outdoors = true;
    c.heaven = newHeaven(bg, { x0: 56, x1: 424, hz: 190, top: 200 }, 12);
    c.floor = [[168, 280], [332, 284], [2, 292], [510, 292]];
    c.wall = [];
    c.gear = [300, 284];
    const t = tinter(c);
    const [top, mid, deep] = [k.top, k.mid, k.deep].map(hex);
    for (let y = T; y < 246; y++)
        for (let x = L; x < R; x++) {
            const v = Math.max(0, (y - T) / (240 - T));
            const n = (rough(x / 60, y / 26, 3, 3) - 0.5) * 0.24;
            const w = v + n + Math.abs(x - 240) / 1400;
            const s = Math.floor(Math.max(0, Math.min(0.999, w)) * 14 + bayer(x, y) * 0.99) / 14;
            bg.set(x, y, s < 0.4 ? mix(top, mid, s / 0.4) : mix(mid, deep, (s - 0.4) / 0.6));
        }
    // The surface from below, all broken light.
    for (let y = T; y < T + 22; y++)
        for (let x = L; x < R; x++)
            if (Math.abs(rough(x / 19, (y - T) / 4, 6, 3) - 0.5) < 0.05 * (1 - (y - T) / 24))
                bg.set(x, y, k.ray, 0.75);
    // Reef going away into the blue, ridge behind ridge.
    const blue = mix(mid, deep, 0.4);
    const ridge = (y, far, s) => range(bg, c, { top: (x) => y - 20 * noise(x / 44, s, 7) - 12 * noise(x / 15, s, 8) + 10 * Math.max(0, 1 - Math.abs(x - 240) / 90), to: 250, cols: dye(tones('#22384a', '#3c5a64', '#5c8078', '#8aa88c'), k.amb, blue, far), side: 1, seed: 60 + s, sx: 6, sy: 6 });
    ridge(212, 0.76, 1);
    const school = Array.from({ length: 46 }, (_, i) => [speck(i, 1, 5), speck(i, 2, 5), speck(i, 3, 5)]);
    c.liveBg.push((p, m) => {
        // Shafts of sun, swaying with the swell.
        const n = Math.round((R - L) / 70);
        for (let i = 0; i < n; i++) {
            const x0 = L + ((i + 0.5) / n) * (R - L) + 16 * Math.sin(m.clock * 0.21 + i * 1.7);
            if (x0 < c.from - 90 || x0 > c.to + 30)
                continue;
            const w = 9 + 8 * speck(i, 4, 4);
            const a = k.rays * (0.12 + 0.12 * Math.sin(m.clock * 0.5 + i * 2.1) + 0.12 * m.mids);
            if (a <= 0.02)
                continue;
            for (let y = T; y < 236; y++) {
                const v = (y - T) / (236 - T);
                const cx = x0 + (y - T) * 0.24;
                const half = w * (0.5 + v);
                for (let x = Math.round(cx - half); x < cx + half; x++)
                    if (a * (1 - v * 0.75) * 2.4 > bayer(x, y))
                        screen(p, x, y, k.ray, 0.16);
            }
        }
    });
    distance(c, 0.1);
    // An old ship on the bottom, broken-backed, with weed on its rigging: something's still alight in there after dark.
    const old = (v, far = 0.34) => ramp(dye([hex(v)], k.amb, blue, far)[0]);
    moved(c, 498, () => {
        paint(bg, limb([[14, 206], [2, 116]], [3, 1.6]), old('#6a5038'), { sh: 1, hi: 1, line: false });
        paint(bg, limb([[-18, 146], [30, 132]], [1.6, 1.4]), old('#6a5038'), { sh: 1, hi: 0, line: false });
        for (const [a, b, d, e] of [[2, 116, -52, 200], [2, 116, 60, 196], [-18, 146, -6, 206], [30, 132, 26, 204]])
            bg.line(a, b, d, e, old('#4a4a40')[1]);
        for (let q = 0; q < 9; q++)
            bg.line(-16 + q * 5.4, 146 - q * 1.6, -15 + q * 5.4 + (q % 2), 152 - q * 1.6 + speck(q, 3) * 9, old('#4a7a50')[q % 2 ? 2 : 1]);
        const hull = poly([[-62, 190], [-54, 196], [-16, 204], [40, 200], [62, 184], [70, 186], [62, 244], [-44, 244]]);
        paint(bg, hull, old('#5a4634'), { sh: 4, hi: 1, line: false });
        // Strakes; and where they've gone, its ribs.
        for (let y = 200; y < 244; y += 5)
            for (let x = -62; x < 70; x++)
                if (hull.has(x, y) && speck(Math.floor(x / 9), y, 5) > 0.12)
                    bg.set(x, y + Math.round((x / 60) ** 2 * -3), old('#3a2c24')[1]);
        const hole = blob([[-30, 212], [-8, 208], [12, 216], [6, 232], [-20, 236], [-36, 226]]);
        paint(bg, hole, old('#141c30', 0.3), { sh: 0, hi: 0, line: false });
        for (let q = -30; q < 10; q += 8)
            for (let y = 206; y < 238; y++)
                if (hole.has(q, y))
                    bg.rect(q + Math.round(((y - 206) / 14) ** 2), y, 2, 1, old('#6a5038')[2]);
        for (const x of [26, 40, 54])
            paint(bg, ell(x, 212 - Math.round((x - 26) * 0.14), 3), old('#1c2438', 0.3), { sh: 0, hi: 0, line: false });
        if (dark)
            c.liveBg.push((p, m) => {
                for (const x of [26, 40, 54])
                    p.rect(x - 1, 211 - Math.round((x - 26) * 0.14), 3, 3, [150, 250, 220], 0.7);
                glowAt(p, -10, 222, 34, 20, [110, 240, 210], 0.4 + 0.25 * m.pulse);
                glowAt(p, 40, 210, 26, 12, [110, 240, 210], 0.3);
            });
        // Whoever lives there, in at the hole and out over the rail.
        c.liveBg.push((p, m) => {
            for (let q = 0; q < 14; q++) {
                const a = mod(m.clock * 0.05 + q * 0.022, 1) * Math.PI * 2;
                const [x, y] = [8 + Math.cos(a) * 52, 190 + Math.sin(a) * 28 + (q % 3) * 3 - (m.on && mod(q + m.near, 3) === 0 ? 2 * m.dip : 0)];
                p.rect(x, y, 3, 2, mix(t(hex('#f0a0a8')), blue, 0.3));
                p.set(x + (Math.sin(a) > 0 ? 3 : -1), y, mix(t(hex('#f0a0a8')), blue, 0.45));
            }
        });
    });
    ridge(226, 0.52, 2);
    c.touch.push({ id: 'jelly', kind: 'poke', x: 60, y: 30, w: 150, h: 110, far: true }, { id: 'turtle', kind: 'poke', x: 220, y: 60, w: 160, h: 70, far: true });
    c.liveBg.push((p, m) => {
        // The broken light of the surface, with the highs.
        glitter(p, m, { x0: L, x1: R, y0: T + 2, y1: T + 24, n: 150, seed: 37, from: c.from, to: c.to, col: k.ray });
        // A school that turns as one, and flashes its sides.
        const a = m.clock * 0.16;
        const [sx, sy] = [240 + Math.cos(a) * Math.min(250, (R - L) / 2), 116 + Math.sin(a * 2.3) * 34];
        const d = -Math.sin(a) > 0 ? 1 : -1;
        for (const [i, [u, v, w]] of school.entries()) {
            const x = sx + (u - 0.5) * 120 + Math.sin(m.clock * 1.4 + i) * 4;
            const y = sy + (v - 0.5) * 48 + Math.sin(m.clock * 1.1 + i * 2) * 3 - (m.on && mod(i + m.near, 4) === 0 ? 3 * m.dip : 0);
            const s = w > 0.6 ? 2 : 1;
            const col = mix(t(i % 5 ? hex('#ffd24a') : hex('#8ae0f0')), mid, 0.2);
            p.rect(x - 2 * s, y - s, 4 * s, 2 * s, col);
            p.rect(x + d * 2 * s, y - s + 1, s, Math.max(1, s), col);
            p.rect(x - d * (2 * s + 1), y - s, 1, 2 * s, mix(col, INK, 0.2));
            p.rect(x - 2 * s, y, 4 * s, 1, mix(col, [255, 255, 255], m.on ? Math.min(1, 0.2 + 0.9 * m.highs * (0.4 + 0.6 * Math.max(0, Math.sin(m.clock * 2 + i)))) : 0.5));
            p.set(x + d * 2 * s, y - s + 1, INK);
        }
        // Jellyfish, opening and closing in time.
        for (let i = 0; i < 4; i++) {
            const s0 = m.since('jelly');
            const away = s0 < 4 ? 16 * Math.sin((s0 / 4) * Math.PI) : 0;
            const beat = m.on ? 0.5 + 0.5 * swing(m.t + i) : 0.5 + 0.5 * Math.sin(m.clock * 1.3 + i * 1.2);
            const x = L + mod([96, 180, 372, 440][i] - L + m.clock * (1.6 + i * 0.5), R - L + 60) - 30;
            const y = [84, 48, 70, 128][i] + 9 * Math.sin(m.clock * 0.35 + i * 2) - away;
            const s = [15, 9, 11, 7][i];
            const rx = s * (0.86 + 0.24 * beat);
            const ry = s * (0.86 - 0.2 * beat);
            const glow = dark ? vivid([pal.accent, pal.primary, pal.secondary, pal.accent][i], 0.72) : mix([246, 250, 255], vivid(pal.accent, 0.8), 0.24);
            for (let q = -4; q <= 4; q++)
                for (let j = 0; j < s * 3.4; j++)
                    p.set(x + (q / 4) * rx * 0.8 * (1 - j / (s * 7)) + Math.sin(j * 0.22 - m.clock * 2 + q) * (1 + j * 0.09), y + j, glow, (q % 2 ? 0.3 : 0.5) * (1 - j / (s * 3.5)));
            for (let j = -Math.round(ry); j <= ry * 0.35; j++)
                for (let q = -Math.round(rx); q <= rx; q++) {
                    const e = (q / rx) ** 2 + (j / ry) ** 2;
                    if (e > 1 || (j > 0 && Math.abs(Math.sin(q * 0.9)) < j / 5))
                        continue;
                    p.set(x + q, y + j, glow, e > 0.72 ? 0.8 : Math.abs(Math.sin((q / rx) * 6)) < 0.25 ? 0.62 : 0.34);
                }
            for (const e of [-0.34, 0.34])
                p.rect(x + e * rx - 1, y - ry * 0.4, 3, 3, mix(glow, [255, 255, 255], 0.4), 0.8);
            if (dark)
                glowAt(p, x, y, s * 3, s * 3, glow, 0.35 + 0.3 * m.pulse);
        }
        // A turtle rows past.
        const s = passing(m, 'turtle', 54, 20, 34);
        if (s < 20) {
            const x = Math.round(R + 30 - (s / 20) * (R - L + 70));
            const y = Math.round(92 + 12 * Math.sin(s * 0.5));
            const row = Math.sin(s * 2.4);
            const skin = ramp(t(hex('#7a9a5a')));
            paint(p, limb([[x - 8, y + 2], [x - 13, y + 9 + row * 7], [x - 6, y + 15 + row * 10]], [3.4, 2.8, 1.4]), skin, { sh: 1, hi: 1 });
            paint(p, limb([[x + 10, y + 3], [x + 16, y + 7 + row * 3]], [2.4, 1.4]), skin, { sh: 1, hi: 0 });
            paint(p, ell(x - 17, y - 1, 5, 4), skin, { sh: 1, hi: 1 });
            p.rect(x - 19, y - 2, 1, 2, INK);
            const shell = blob([[x - 13, y + 3], [x - 9, y - 6], [x + 2, y - 9], [x + 11, y - 4], [x + 15, y + 4], [x, y + 6]]);
            paint(p, shell, ramp(t(hex('#8a6a34'))), { sh: 3, hi: 1 });
            for (let j = -8; j < 6; j++)
                for (let i = -12; i < 14; i++)
                    if (shell.has(x + i, y + j) && shell.has(x + i, y + j + 2) && (mod(i + (Math.floor((j + 8) / 5) % 2) * 4, 8) === 0 || mod(j + 8, 5) === 0))
                        p.set(x + i, y + j, t(hex('#c8a85a')), 0.8);
        }
    });
    distance(c, 0.25);
    c.rate = 0.5;
    // Pinnacles, nearer: one to either side, with whips and sponges growing off them.
    const w2 = rng(c.seed + 29);
    for (const [n, [x, w, tall]] of [[-62, 30, 96], [-112, 36, 60], [656, 40, 108], [706, 36, 72]].entries()) {
        const stone = dye(tones('#1c3040', '#345058', '#54746c', '#86a084', '#b0c49c'), k.amb, blue, 0.26);
        for (let q = 0; q < 9; q++) {
            const a = (w2() - 0.5) * 1.5;
            const y = 250 - tall * Math.sqrt(Math.max(0, 1 - a * a)) * 0.92;
            const up = 10 + w2() * 16;
            paint(bg, limb([[x + a * w, y + 8], [x + a * w * 1.15, y - up * 0.5], [x + a * w * 1.3 + 3, y - up]], [1.6, 1.3, 1]), ramp(dye([hex(['#c85a78', '#d8a048', '#8a6ac0'][(q + n) % 3])], k.amb, blue, 0.34)[0]), { sh: 1, hi: 1, line: false });
        }
        boulder(bg, x, 252, w, tall, stone, 1, 80 + n);
    }
    // --- the sand, rippled, with light playing over it ---
    const sand = tones('#9a9478', '#b8b08e', '#d0c8a4', '#e6dcba', '#f8f0d4');
    const bed = (x) => 238 + 4 * Math.sin(x * 0.02 + 2) + 2 * Math.sin(x * 0.06);
    for (let x = L; x < R; x++)
        for (let y = Math.round(bed(x)); y < B; y++) {
            const z = (y - 196) / 44;
            const rip = Math.sin((y / z) * 1.5 + 2.4 * Math.sin((x - 240) / (26 * z)) + rough(x / 16, y / 9, 5, 2) * 5);
            fg.set(x, y, tone(sand, 0.52 + rip * 0.2 + (rough(x / 24, y / 8, 9, 3) - 0.5) * 0.7, x, y));
        }
    laid(c, 190, bed);
    c.live.push((p, m) => {
        // (Below the picture, there's no need.)
        const end = Math.min(B, p.h - p.oy);
        // (Wider the nearer it is, so it can be worked out more roughly there.)
        for (const [y0, y1, sx, sy] of [[240, 320, 3, 2], [320, 460, 6, 4], [460, end, 12, 8]]) {
            const web = patch((x, y) => {
                const z = (y - 196) / 44;
                return noise((x - 240) / (15 * z) + m.clock * 0.22, y / (7 * z) - m.clock * 0.13, 12) + noise((x - 240) / (11 * z) - m.clock * 0.18, y / (6 * z), 13) - 1;
            }, c.from, c.to, sx, sy);
            for (let y = y0; y < Math.min(y1, end); y++) {
                const row = web(y);
                for (let x = c.from; x < c.to; x++) {
                    const n = Math.abs(row[x - c.from]);
                    if (n < 0.05 + 0.03 * m.highs)
                        screen(p, x, y, k.ray, 0.42 * k.rays * (1 - n * 8));
                }
            }
        }
    });
    // --- the reef either side ---
    const CORAL = [['#6a2440', '#a03a5a', '#d86080', '#f498a8', '#ffd0d0'], ['#7a3a14', '#b8601c', '#ec8e34', '#ffbc64', '#ffe4a8'], ['#4a2a74', '#6e44a4', '#9a6cd0', '#c49cf0', '#e8d0ff'], ['#1c5a50', '#2c8a74', '#4cba94', '#8ce0b8', '#d0f8dc'], ['#7a6418', '#b09428', '#dcc444', '#f6e47c', '#fff8c0']];
    const col = (i) => CORAL[mod(i, 5)].map(hex);
    const brain = (x, y, w, hh, i) => {
        const cc = col(i);
        for (let a = -w; a <= w; a++)
            for (let b = 0; b < hh * Math.sqrt(Math.max(0, 1 - (a / w) ** 2)) ** 0.8; b++) {
                const maze = Math.sin(rough((x + a) / 7, (y - b) / 7, i + 20, 2) * 34);
                fg.set(x + a, y - b, tone(cc, 0.44 + (b / hh - 0.5) * 0.6 + (a / w) * 0.2 + maze * 0.2, x + a, y - b));
            }
    };
    const stag = (x, y, s, i, q) => {
        const cc = col(i);
        const grow = (x0, y0, a, len, w) => {
            const [x1, y1] = [x0 + Math.cos(a) * len, y0 + Math.sin(a) * len];
            paint(fg, limb([[x0, y0], [x1, y1]], [w, w * 0.75]), [cc[0], cc[1], cc[2], cc[3], cc[4]], { sh: 1, hi: 1 });
            if (len < s * 0.16) {
                fg.rect(x1 - 1, y1 - 1, 2, 2, cc[4]);
                return;
            }
            for (let n = 0; n < 2 + (q() > 0.6 ? 1 : 0); n++)
                grow(x1, y1, a + (q() - 0.5) * 1.5, len * (0.6 + q() * 0.22), w * 0.76);
        };
        for (let n = 0; n < 4; n++)
            grow(x + (n - 1.5) * s * 0.1, y, -Math.PI / 2 + (n - 1.5) * 0.42, s * 0.34, s * 0.055 + 0.6);
    };
    const tubes = (x, y, s, i, q) => {
        const cc = col(i);
        for (let n = 0; n < 6; n++) {
            const tx = Math.round(x + (n - 2.5) * s * 0.2);
            const up = s * (0.5 + q() * 0.6);
            paint(fg, limb([[tx, y], [tx + (n - 2.5) * s * 0.05, y - up]], [s * 0.09, s * 0.12]), cc, { sh: 2, hi: 1 });
            paint(fg, ell(Math.round(tx + (n - 2.5) * s * 0.05), Math.round(y - up), Math.max(1, Math.round(s * 0.1)), Math.max(1, Math.round(s * 0.05))), ramp(cc[0]), { sh: 0, hi: 0 });
        }
    };
    const q = rng(c.seed + 15);
    const rock = tones('#2c3440', '#465058', '#66706c', '#8c9484', '#b4b8a0');
    // (Sand between them, for what lives there.)
    const mounds = [[26, 262, 46, 38], [472, 266, 48, 46], [-150, 264, 36, 30], [-206, 270, 54, 58], [540, 262, 30, 24], [690, 270, 54, 62]];
    for (let x = -300; x > L - 40; x -= 100)
        mounds.push([x, 268, 56, 44 + q() * 26]);
    for (let x = 790; x < R + 40; x += 100)
        mounds.push([x, 268, 56, 44 + q() * 26]);
    for (const [n, [x, y, w, hh]] of mounds.entries()) {
        shadow(fg, x, y + 2, w, 0.3);
        boulder(fg, x, y, w, hh, rock, 1, 50 + n);
        // Everything that grows on it.
        for (let g = 0; g < 9; g++) {
            const a = (q() - 0.5) * 1.7;
            const gx = Math.round(x + a * w);
            const gy = Math.round(y - hh * Math.sqrt(Math.max(0, 1 - a * a)) * (0.4 + q() * 0.5));
            const pick = Math.floor(q() * 4);
            const i = Math.floor(q() * 5);
            if (pick === 0)
                brain(gx, gy + 6, Math.round(7 + q() * 8), Math.round(7 + q() * 6), i);
            else if (pick === 1)
                stag(gx, gy + 3, 24 + q() * 14, i, q);
            else if (pick === 2)
                tubes(gx, gy + 3, 15 + q() * 9, i, q);
            else {
                // A shelf of plate coral.
                const cc = col(i);
                for (let z = 0; z < 3; z++)
                    paint(fg, ell(gx + z * 3, gy - z * 5, Math.round(12 - z * 2.4), 2), cc, { sh: 1, hi: 1 });
            }
        }
    }
    // Fans, that bend with the swell; anemones with a fish at home in each.
    c.live.push((p, m) => {
        // The bass is the swell going over.
        const bend = m.on ? swing(m.roll, 2) * (0.8 + 5 * m.bass) : Math.sin(m.clock * 0.8) * 2.4;
        for (const [x, y, s, i] of [[30, 240, 34, 2], [476, 236, 42, 0], [-196, 232, 38, 4], [682, 226, 36, 2]]) {
            const cc = col(i).map(t);
            for (let r = -8; r <= 8; r++)
                for (let j = 0; j < s * (1 - (r / 11) ** 2); j++) {
                    const a = r * 0.13 * (0.4 + (j / s) * 0.7);
                    const px = x + Math.sin(a) * j + bend * (j / s) ** 1.6;
                    const py = y - Math.cos(a) * j;
                    p.set(px, py, cc[r % 3 === 0 ? 3 : 2]);
                    if (j % 4 === Math.abs(r) % 4)
                        p.set(px + 1, py, cc[1]);
                }
        }
        for (const [x, y, i] of [[92, 270, 0], [420, 276, 3]]) {
            const cc = col(i).map(t);
            paint(p, blob([[x - 11, y + 4], [x - 9, y - 2], [x + 9, y - 2], [x + 11, y + 4]]), ramp(cc[1]), { sh: 1, hi: 1 });
            for (let n = 0; n < 17; n++) {
                const a = -Math.PI * (0.06 + 0.88 * (n / 16));
                const len = 11 + (n % 3) * 3;
                for (let j = 0; j < len; j++)
                    p.rect(x + Math.cos(a) * j * 1.15 + bend * 0.7 * (j / len) ** 1.4 + Math.sin(m.clock * 2 + n) * (j / len), y - 1 + Math.sin(a) * j, j > len - 3 ? 2 : 1, 1, j > len - 3 ? cc[4] : cc[2 + (n % 2)]);
            }
            const fx = Math.round(x + 9 * Math.sin(m.clock * 0.9 + i));
            const fy = Math.round(y - 12 - 2.4 * m.dip + Math.sin(m.clock * 1.7) * 2);
            const d = Math.cos(m.clock * 0.9 + i) > 0 ? 1 : -1;
            paint(p, ell(fx, fy, 6, 4), ramp(t(hex('#f2762a'))), { sh: 1, hi: 1 });
            for (const e of [-1, 3])
                p.rect(fx + e * d, fy - 3, 2, 7, t([250, 250, 250]));
            paint(p, poly([[fx - d * 6, fy], [fx - d * 10, fy - 4], [fx - d * 10, fy + 4]]), ramp(t(hex('#f2762a'))), { sh: 0, hi: 0 });
            p.rect(fx + d * 5, fy - 1, 1, 2, INK);
        }
    });
    // Garden eels, up out of the sand to see what's drifting by, and straight back down if they're touched.
    c.touch.push({ id: 'eels', kind: 'poke', x: -116, y: 232, w: 82, h: 52 });
    c.live.push((p, m) => {
        const s = m.since('eels');
        for (let n = 0; n < 11; n++) {
            const x = -108 + n * 6.6;
            const y = 256 + mod(n * 11, 26);
            const back = Math.min(1, Math.max(0, (s - 2.4 - (n % 4) * 0.5) / 1.6));
            const tall = Math.round((17 + mod(n * 7, 9) + (m.on && mod(n + m.near, 3) === 0 ? 4 * m.dip : 0)) * (s < 0.25 ? 1 - s * 4 : back));
            p.rect(x - 2, y, 6, 1, t(sand[0]), 0.7);
            for (let j = 0; j < tall; j++) {
                const u = j / 24;
                const px = x + Math.sin(m.clock * 1.1 + n * 0.8 + u * 2.4) * 3 * u;
                // Heads bent over, all facing the way the water comes from.
                const head = j > tall - 4;
                p.rect(px, y - j, head ? 4 : 3, 1, t(hex(j % 6 < 2 && !head ? '#c8803c' : '#fbf4e0')));
                p.set(px, y - j, t(hex('#6a5a58')));
                if (j === tall - 2)
                    p.set(px + 2, y - j, INK);
            }
        }
    });
    // An octopus that's taken a jar for its own. Touch it, and there's only ink.
    shadow(fg, 610, 280, 20, 0.3);
    const jar = ramp('#b8683c');
    paint(fg, blob([[598, 262], [604, 256], [622, 256], [632, 264], [632, 276], [624, 281], [604, 281], [597, 274]]), jar, { sh: 4, hi: 2 });
    paint(fg, blob([[592, 262], [597, 260], [599, 270], [597, 280], [592, 278], [590, 270]]), jar, { sh: 1, hi: 1 });
    paint(fg, ell(593, 270, 2, 7), ramp('#3a1c24'), { sh: 0, hi: 0 });
    for (const x of [612, 620])
        for (let y = 257; y < 280; y++)
            fg.set(x + Math.round(((y - 268) / 9) ** 2 * -1), y, jar[1]);
    c.touch.push({ id: 'octopus', kind: 'poke', x: 562, y: 246, w: 72, h: 38 });
    c.live.push((p, m) => {
        const s = m.since('octopus');
        if (s < 4)
            for (let q = 0; q < 26; q++) {
                const a = Math.min(1, s / 3 + (q % 5) * 0.05);
                paint(p, ell(Math.round(584 - a * (14 + (q * 7) % 34)), Math.round(268 - a * ((q * 13) % 44) + Math.sin(s * 2 + q) * 2), 1 + Math.round(a * 4), 1 + Math.round(a * 3)), ramp(mix([30, 22, 52], mid, a * 0.7)), { sh: 0, hi: 0, line: false });
            }
        const out = s < 0.3 ? 1 - s / 0.3 : Math.min(1, Math.max(0, (s - 3.6) / 1.4));
        if (out <= 0.05)
            return;
        // It goes from one colour to another as the song does.
        const skin = ramp(t(mix(hex('#c8504a'), vivid(pal.accent), 0.5 + 0.5 * Math.sin(m.roll * 0.5))));
        const x = 594 - Math.round(16 * out);
        for (let n = 0; n < 5; n++) {
            const w = Math.sin(m.clock * 1.3 + n * 1.3) * 3 + 2 * m.dip;
            paint(p, limb([[x + 2, 270], [x - 6 - n * 3 * out, 276 + (n % 2) * 4], [x - 12 * out - n * 4 * out, 280 - (n % 3) * 4 - w], [x - 9 * out - n * 4 * out, 275 - (n % 3) * 4 - w]], [2.6, 2.2, 1.5, 0.9]), skin, { sh: 1, hi: 1 });
        }
        paint(p, blob([[x - 7, 270], [x - 8, 260], [x, 252], [x + 9, 256], [x + 10, 266], [x + 5, 273]]), skin, { sh: 3, hi: 1 });
        for (const e of [-4, 3]) {
            p.rect(x + e - 1, 263, 4, 3, t(hex('#f6e8c0')));
            p.rect(x + e, 264, 2, 1, INK);
        }
    });
    // A clam; a torch; two divers saying hello.
    moved(c, -52, () => {
        c.touch.push({ id: 'clam', kind: 'flip', x: 96, y: 268, w: 32, h: 26 });
        const gape = c.is('clam', false);
        c.live.push((p) => {
            const s = ramp(t(hex('#c8a8c8')));
            if (gape) {
                paint(p, blob([[98, 280], [101, 266], [112, 261], [123, 266], [126, 280]]), s, { sh: 3, hi: 1 });
                paint(p, blob([[101, 281], [104, 270], [112, 267], [120, 270], [123, 281]]), ramp(t(hex('#7a3a7a'))), { sh: 1, hi: 0 });
                paint(p, ell(112, 278, 4), ramp([255, 246, 238]), { sh: 2, hi: 2 });
                glowAt(p, 112, 278, 16, 14, [255, 240, 220], 0.7);
            }
            const y = gape ? 291 : 288;
            paint(p, blob([[97, y - 8], [104, y - (gape ? 10 : 17)], [112, y - (gape ? 8 : 20)], [120, y - (gape ? 10 : 17)], [127, y - 8], [120, y], [104, y]]), s, { sh: 3, hi: 1 });
            for (let i = -10; i <= 10; i += 5)
                p.line(112 + i, y - 9, 112 + i * 0.7, y - 1, s[1]);
        });
    });
    c.touch.push({ id: 'divers', kind: 'poke', x: 364, y: 122, w: 110, h: 84 });
    const torch = c.is('torch', dark);
    c.touch.push({ id: 'torch', kind: 'flip', x: 370, y: 162, w: 24, h: 22 });
    c.live.push((p, m) => {
        for (const [i, [x0, y0, suit]] of [[394, 160, '#26283a'], [448, 146, '#2c2438']].entries()) {
            const x = Math.round(x0 + 4 * Math.sin(m.clock * 0.5 + i * 2));
            const y = Math.round(y0 + 5 * Math.sin(m.clock * 0.7 + i) - (m.since('divers') < 1.4 ? 7 * Math.sin((m.since('divers') / 1.4) * Math.PI) : 0));
            const wet = ramp(t(hex(suit)));
            const skin = ramp(t(hex(i ? '#c98a64' : '#eec1a0')));
            const kick = m.on ? swing(m.t + i) * 4 : Math.sin(m.clock * 1.4 + i) * 3;
            for (const e of [-1, 1]) {
                paint(p, limb([[x + e * 3, y + 10], [x + e * 6, y + 21 + e * kick * 0.4], [x + e * 5, y + 31 + e * kick]], [3.4, 2.8, 2.2]), skin, { sh: 1, hi: 1 });
                paint(p, poly([[x + e * 5 - 3, y + 30 + e * kick], [x + e * 5 + 3, y + 30 + e * kick], [x + e * 7 + 5, y + 44 + e * kick], [x + e * 7 - 4, y + 44 + e * kick]]), ramp(t(i ? pal.accent : pal.secondary)), { sh: 1, hi: 1 });
            }
            paint(p, box(x - 9, y - 9, 6, 18), ramp(t(hex('#e8c23a'))), { sh: 2, hi: 1 });
            paint(p, blob([[x - 7, y - 9], [x + 7, y - 9], [x + 7, y + 8], [x + 4, y + 13], [x - 4, y + 13], [x - 7, y + 8]]), wet, { sh: 3, hi: 1 });
            p.rect(x - 1, y - 8, 2, 18, t(hex('#4a5068')));
            // One hand waving, thumb and little finger out.
            const w = m.since('divers') < 2 || m.energy > 0.5 ? swing(m.t, 0.5) * 2 : 0;
            paint(p, limb([[x - 6, y - 6], [x - 14, y], [x - 17 + w, y - 9]], [2.6, 2.3, 2]), skin, { sh: 1, hi: 0 });
            p.rect(x - 20 + w, y - 13, 5, 3, skin[2]);
            p.set(x - 21 + w, y - 14, skin[2]);
            p.set(x - 15 + w, y - 15, skin[2]);
            paint(p, limb([[x + 6, y - 6], [x + 13, y + 1], [x + 12, y + 8]], [2.6, 2.3, 2]), skin, { sh: 1, hi: 0 });
            for (let a = 0; a < 12; a++)
                p.set(x + 6 + Math.sin(a * 0.26) * 6, y - 14 + a * 1.4, t(hex('#3a3a48')));
            for (let a = 0; a < 18; a++)
                p.rect(x - 5 + a * 0.6, y - 24 - Math.sin(a * 0.2) * (i ? 2 : 6), 2, 5, t(hex(i ? '#2b2333' : '#d8a850')), 0.95);
            paint(p, ell(x, y - 17, 7, 8), skin, { sh: 2, hi: 1 });
            paint(p, blob([[x - 7, y - 18], [x - 6, y - 25], [x, y - 27], [x + 6, y - 25], [x + 7, y - 18], [x + 3, y - 21], [x - 4, y - 21]]), ramp(t(hex(i ? '#2b2333' : '#d8a850'))), { sh: 1, hi: 1 });
            p.rect(x - 6, y - 20, 12, 6, t(hex(i ? '#e8b83a' : '#e2574c')));
            p.rect(x - 5, y - 19, 10, 4, mix(t(hex('#a8e0f0')), [255, 255, 255], 0.2));
            for (const e of [-3, 2])
                p.rect(x + e, y - 18, 1, 2, INK);
            p.rect(x - 2, y - 13, 5, 4, t(hex('#3a3a48')));
            if (i === 0 && torch) {
                for (let d = 0; d < 110; d++)
                    for (let e = -d * 0.24; e <= d * 0.24; e++)
                        if ((1 - d / 110) * 0.7 > bayer(Math.round(x - 20 - d), Math.round(y + d * 0.5 + e)))
                            screen(p, x - 20 - d, y - 4 + d * 0.5 + e, [255, 246, 200], 0.3);
                glowAt(p, x - 20, y - 5, 12, 12, [255, 250, 220], 0.9);
            }
            // Their breath goes up in time with the bars.
            for (let b = 0; b < 13; b++) {
                const a = mod(m.roll * 0.13 + b * 0.077 + i * 0.4, 1);
                if (mod(b + Math.floor(m.roll * 0.13 + b * 0.077), 4) > 2)
                    continue;
                const by = y - 22 - a * (y - T);
                const bx = x + 4 + Math.sin(a * 16 + b) * 4 + b * 0.5;
                const r = 1 + Math.floor(a * 3 + (b % 2));
                for (let g = 0; g < 12; g++)
                    p.set(bx + Math.cos(g * 0.52) * r, by + Math.sin(g * 0.52) * r, [236, 252, 255], 0.75);
                p.set(bx - 1, by - 1, [255, 255, 255]);
            }
        }
        // Specks adrift, alight after dark.
        for (let i = 0; i < 50; i++) {
            const x = L + mod(i * 61.7 + m.clock * (1 + (i % 3)), R - L);
            const y = T + mod(i * 37.3 - m.clock * (1.4 + (i % 4) * 0.4), 250 - T) + Math.sin(m.clock * 0.6 + i) * 3;
            const on = 0.5 + 0.5 * Math.sin(m.clock * 1.3 + i * 2.1);
            if (dark) {
                if (on > 0.4)
                    glowAt(p, x, y, 5, 5, [110, 255, 230], (m.on ? 0.3 + 0.7 * m.highs : 0.6) * on);
            }
            else
                p.set(x, y, [240, 252, 255], 0.5 * on);
        }
    });
    c.front.push((p, m) => {
        // And yours.
        for (let b = 0; b < 9; b++) {
            const a = mod(m.roll * 0.17 + b * 0.11, 1);
            if (b % 3 === 2 && a > 0.5)
                continue;
            const by = 204 - a * (204 - T);
            const bx = 250 + Math.sin(a * 14 + b) * 5 + b;
            const r = 1 + Math.floor(a * 3.4);
            for (let g = 0; g < 14; g++)
                p.set(bx + Math.cos(g * 0.45) * r, by + Math.sin(g * 0.45) * r, [236, 252, 255], 0.8);
        }
    });
    // Close to: kelp, blade over blade.
    const g = rng(c.seed + 47);
    for (const [edge, side] of [[c.edge.l, 1], [c.edge.r, -1]])
        for (let n = 0; n < 9; n++) {
            const v = g();
            const x = edge + side * v * 84;
            const up = (60 + g() * 60) * (1.15 - v * 0.8);
            const bend = side * (8 + g() * 16);
            const leaf = ramp(['#4a7a3c', '#6a8a3c', '#3a6a4c'][n % 3]);
            const stem = (u) => [x + bend * u * u + Math.sin(u * 5 + n) * 3, B + 4 - up * u];
            paint(c.close, limb([stem(0), stem(0.35), stem(0.7), stem(1)], [1.6, 1.4, 1.2, 0.8]), leaf, { sh: 1, hi: 0, line: false });
            for (let u = 0.1; u < 1; u += 11 / up) {
                const [a, b] = stem(u);
                const d = Math.round(u * up) % 2 ? 1 : -1;
                paint(c.close, limb([[a, b], [a + d * 6, b - 5], [a + d * 12 * (1.2 - u * 0.6), b - 13]], [1, 2.6, 0.6]), leaf, { sh: 1, hi: 1, line: false });
            }
        }
}
