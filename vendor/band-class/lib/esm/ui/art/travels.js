/** Band Class art — on the way somewhere: the train and the subway. */
import { Px, hex, mix } from '../pixel';
import { bayer, noise, speck, tone, vivid } from './canvas';
import { dye, range, tones } from './land';
import { INK, blob, boards, box, ell, extra, floor3d, glowAt, mod, paint, passing, poly, ramp, screen, shadow } from './stage';
import { HOURS, indoorLight, isDark, sky, snooze, window_ } from './scenery';
const tintOf = (c) => (v) => v.map((q, i) => (q * Math.min(255, c.figure.ambient[i])) / 255);
export function train(c) {
    const { fg, L, R, T, B, pal, time } = c;
    indoorLight(c, { dawn: [196, 172, 190], day: [244, 240, 234], dusk: [168, 126, 144], night: [138, 128, 156] }, { side: -1 });
    c.floor = [[176, 284], [62, 292], [372, 288], [420, 294]];
    c.wall = [[240, 24]];
    const h = HOURS[time];
    const far = hex(h.far);
    const xs = [];
    for (let x = 28 - Math.ceil((28 - L) / 148) * 148; x < R; x += 148)
        xs.push(x);
    sky(c, L, 40, R - L, 110, { sun: [392, 76], r: 9, clouds: 4, arc: { hz: 106, top: 40 } });
    // Iceland going by. Two long strips, painted once: snowy mountains, slowly; then the plain, quicker.
    const LONG = 1500;
    const strip = (hh) => ({ px: new Px(LONG, hh), ctx: { ...c, L: 0, R: LONG, B: hh } });
    const amb = time === 'night' ? [92, 104, 164] : h.amb;
    const peaks = strip(80);
    range(peaks.px, peaks.ctx, { top: (x) => 44 - 34 * noise(x / 90, 1, 61) - 12 * noise(x / 30, 2, 61), to: 80, cols: dye(tones('#34435c', '#4c5e76', '#6e7f92', '#96a4ae'), amb, far, 0.3), side: h.side, seed: 161, haze: far, mist: 0.8, snow: (x) => 30 - 8 * noise(x / 40, 3, 61), snowCols: dye(tones('#8ea4c8', '#bccce4', '#e6eef6', '#ffffff'), amb, far, 0.1) });
    const plain = strip(60);
    const gold = dye(tones('#4a3c20', '#7a6430', '#aa9048', '#d4ba68', '#f0e09c'), amb, far, 0.06);
    range(plain.px, plain.ctx, { top: (x) => 14 - 9 * noise(x / 120, 4, 62) - 3 * noise(x / 26, 5, 62), to: 60, cols: gold, side: h.side, seed: 162, sx: 26, sy: 7, relief: 1.2 });
    const bank = dye(tones('#1e1c22', '#3a363a', '#5c5654', '#867c70'), amb, far, 0.06);
    const pond = dye(tones('#2c5a7c', '#5a9ab8', '#a8dce8', '#f0fafc'), amb, far, 0.05);
    for (let k = 0; k < 15; k++) {
        const x = 40 + k * 98 + speck(k, 1, 6) * 40;
        const y = 24 + speck(k, 2, 6) * 14;
        const kind = k % 5;
        if (kind === 0) {
            // A scarp with a fall or two over it.
            for (let i = -36; i < 36; i++)
                for (let j = 0; j < 14 - Math.abs(i) * 0.24; j++)
                    plain.px.set(x + i, y - 2 + j, tone(bank, 0.5 + (speck(Math.floor((x + i) / 3), 1, 5) - 0.5) * 0.7 - j * 0.02, i, j));
            for (const e of [-14, -4, 12])
                for (let j = 0; j < 14; j++)
                    plain.px.rect(x + e - 1 - j * 0.1, y - 2 + j, 3 + j * 0.2, 1, pond[j % 3 ? 3 : 2]);
            for (let i = -30; i < 30; i++)
                plain.px.rect(x + i, y + 11 + (i % 3 ? 0 : 1), 1, 3, pond[1]);
        }
        else if (kind === 1) {
            // A farm: white walls, a red roof; a small church by itself.
            plain.px.rect(x, y - 6, 16, 7, dye([hex('#f0ece4')], amb, far, 0.06)[0]);
            for (let j = 0; j < 5; j++)
                plain.px.rect(x - 1 + j, y - 7 - j, 18 - j * 2, 1, dye([hex('#c03a34')], amb, far, 0.06)[0]);
            for (const e of [3, 10])
                plain.px.rect(x + e, y - 4, 3, 3, isDark(time) ? [255, 214, 130] : bank[1]);
            plain.px.rect(x + 34, y - 8, 7, 9, dye([hex('#f4f0ea')], amb, far, 0.06)[0]);
            plain.px.rect(x + 36, y - 15, 3, 8, dye([hex('#2c3a4c')], amb, far, 0.06)[0]);
        }
        else if (kind === 2)
            for (let i = -40; i < 40; i++)
                plain.px.rect(x + i, y + 4 + Math.sin(i * 0.11) * 3, 1, 3 + 2 * Math.cos(i * 0.05), pond[speck(x + i, 3, 4) > 0.7 ? 2 : 1]);
        else if (kind === 3)
            for (let n = 0; n < 5; n++) {
                // Horses.
                const hx = x + n * 11 + speck(n, k, 3) * 5;
                const hy = y + speck(n, k, 4) * 8;
                const coat = dye([hex(['#a8683c', '#4a3a3c', '#e8dcc8', '#8a4a30', '#c8a070'][n])], amb, far, 0.06)[0];
                plain.px.rect(hx, hy - 5, 8, 3, coat);
                for (const e of [0, 6])
                    plain.px.rect(hx + e, hy - 2, 1, 3, coat);
                plain.px.rect(hx + 7, hy - 7, 2, 3, coat);
            }
    }
    const roll = (p, px, y, off) => {
        // (There and back: the strip, then the strip reversed, so there's no join.)
        for (let x = L - mod(off, LONG * 2); x < R; x += LONG * 2) {
            if (x + LONG > L)
                p.blit(px, Math.round(x), y);
            if (x + LONG < R)
                p.blit(px, Math.round(x + LONG), y, true);
        }
    };
    c.liveBg.push((p, m) => {
        const go = m.clock + 0.5 * m.ran.energy;
        if (time === 'night')
            for (let x = L; x < R; x++) {
                const y0 = 92 + 9 * Math.sin(x * 0.014 + m.clock * 0.13) + 4 * Math.sin(x * 0.04 - m.clock * 0.2);
                const pleat = noise(x / 5 + m.clock * 0.3, m.clock * 0.1, 8);
                for (let j = 0; j < 38; j++)
                    if ((1 - j / 38) * (0.35 + pleat * 0.7) * (0.6 + 0.4 * m.mids) > bayer(x, Math.round(y0 - j)))
                        screen(p, x, y0 - j, mix([70, 255, 160], [150, 100, 240], j / 38), 0.5);
            }
        roll(p, peaks.px, 62, go * 7);
        roll(p, plain.px, 104, go * 34);
        // Fence posts and rushes, too close to see properly.
        for (let k = 0; k < 9; k++) {
            const x = R + 30 - mod(go * 88 + k * 93, R - L + 60);
            if (k % 3 === 0) {
                p.rect(x, 84, 2, 66, INK);
                p.rect(x - 8, 90, 18, 1, INK);
                p.rect(x - 8, 88, 1, 3, INK);
                p.rect(x + 9, 88, 1, 3, INK);
            }
            else
                for (let i = 0; i < 14; i++)
                    p.line(x + i, 152, x + i - 3, 142 + speck(i, k, 5) * 7, gold[1 + (i % 3)]);
        }
        for (let x = L; x < R; x++)
            p.rect(x, 150, 1, 3, gold[Math.floor(noise((x + go * 120) / 3, 1, 9) * 3)]);
        // Now and then a big silver engine goes the other way, caked in snow.
        const s = passing(m, 'express', 52, 4.2, 40);
        if (s < 4.2) {
            const dim = (v) => dye([v], amb)[0];
            const x0 = Math.round(R + 20 - (s / 4.2) * (R - L + 1040));
            for (let car = 0; car < 5; car++) {
                const x = x0 + car * 204;
                if (x > R || x + 200 < L)
                    continue;
                const nose = car === 0 ? 26 : 0;
                for (let i = 0; i < 200; i++) {
                    const y0 = i < nose ? 62 + ((nose - i) / nose) ** 1.6 * 34 : 62;
                    for (let y = Math.round(y0); y < 153; y++) {
                        const v = y - 62;
                        let col = v < 5 ? hex('#8a94a4') : v % 6 === 0 && v < 34 ? hex('#a4acb8') : hex('#c8ced8');
                        if (v > 36 && v < 42)
                            col = hex('#d83a30');
                        else if (v > 43 && v < 48)
                            col = hex('#f4f6f8');
                        else if (v > 49 && v < 56)
                            col = hex('#2c5fae');
                        else if (v > 78)
                            col = hex('#2c2a34');
                        if (y < y0 + 3 || (v > 60 && v < 78 && noise((x + i) / 5, v / 5, 12) > 0.58))
                            col = hex('#f6f9ff');
                        p.set(x + i, y, dim(col));
                    }
                }
                if (car === 0) {
                    p.rect(x + 15, 76, 15, 12, INK);
                    p.rect(x + 40, 74, 12, 12, INK);
                    for (const [a, b] of [[4, 104], [10, 104]]) {
                        p.rect(x + a, b, 3, 3, [255, 252, 226]);
                        glowAt(p, x + a, b, 26, 16, [255, 246, 210], 0.8);
                    }
                    p.text(x + 62, 108, '710', dim([44, 95, 174]));
                }
                else
                    for (let w = 14; w < 190; w += 25) {
                        p.rect(x + w, 76, 17, 14, isDark(time) ? [255, 226, 160] : dim(hex('#3a4a60')));
                        if (w % 2)
                            p.rect(x + w + 5, 82, 6, 8, dim(hex('#5a4a4a')));
                    }
            }
            for (let k = 0; k < 60; k++)
                p.set(L + speck(k, Math.floor(m.clock * 20), 3) * (R - L), 64 + speck(k, Math.floor(m.clock * 20), 4) * 86, [250, 252, 255], 0.8);
        }
    });
    c.touch.push({ id: 'express', kind: 'poke', x: L, y: 68, w: R - L, h: 70 });
    // The carriage: panels, luggage racks, a route map, adverts.
    const wall = mix(pal.secondary, hex('#e4e2ea'), 0.66);
    const wr = ramp(wall);
    fg.rect(L, T, R - L, 216 - T, wall);
    fg.rect(L, 160, R - L, 56, wr[1]);
    for (let x = Math.floor(L / 37) * 37; x < R; x += 37)
        fg.rect(x, 162, 1, 52, wr[0], 0.35);
    paint(fg, box(L - 2, 156, R - L + 4, 5), ramp(pal.primary), { sh: 1, hi: 1 });
    fg.rect(L, T, R - L, 12 - T, wr[3]);
    for (const x of xs)
        window_(c, x, 48, 124, 96, hex('#b9bfd0'), { bars: [0, 0] });
    for (const x of xs) {
        fg.rect(x, 48, 124, 1, INK, 0.5);
        for (let u = 0; u < 124; u++)
            fg.set(x + u, 66, hex('#b9bfd0'));
        c.live.push((p) => {
            for (const [a, w] of [[18, 10], [34, 4], [88, 14]])
                for (let y = 50; y < 142; y++)
                    p.rect(x + a + (142 - y) * 0.3, y, w, 1, [255, 255, 255], 0.06);
        });
    }
    // Rack overhead, with bags on it.
    for (let x = Math.floor(L / 8) * 8; x < R; x += 8)
        fg.rect(x, 33, 5, 1, hex('#8a90a4'));
    paint(fg, box(L - 2, 35, R - L + 4, 3), ramp('#c9ced8'), { sh: 1, hi: 1 });
    for (let k = 0; k * 74 + L < R; k++) {
        const x = L + 14 + k * 74 + ((k * 23) % 20);
        const col = ramp([pal.accent, hex('#6a5a4a'), pal.primary, hex('#4f7a8a'), hex('#c9a06a')][k % 5]);
        if (k % 2)
            paint(fg, blob([[x, 33], [x + 1, 22], [x + 10, 18], [x + 26, 19], [x + 30, 33]]), col, { sh: 2, hi: 1 });
        else {
            paint(fg, box(x, 17, 34, 16), col, { sh: 2, hi: 1 });
            fg.rect(x + 13, 14, 8, 2, INK);
            fg.rect(x + 6, 18, 2, 14, col[1]);
            fg.rect(x + 26, 18, 2, 14, col[1]);
        }
    }
    // Seats, backs to the wall, with people in some.
    boards(c, 216, 128, hex('#7d7a90'), 22);
    fg.rect(L, 214, R - L, 3, INK, 0.4);
    const seat = ramp(mix(pal.primary, hex('#5a4a6a'), 0.2));
    const people = [
        { x: 62, look: { top: '#5f8f9a', skin: '#eec1a0', hair: '#4a2f22', hairStyle: 'long', arms: 'glass' } },
        { x: 140, look: { top: '#c8483f', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'cap', arms: 'fold' } },
        { x: 364, look: { top: '#d9a13f', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'glass' } },
        { x: 430, look: { top: '#6a5a8a', skin: '#f0c8a8', hair: '#a3a3ab', hairStyle: 'short', arms: 'fold' } },
    ];
    const riding = time === 'day' ? people : time === 'dusk' ? people.slice(0, 3) : time === 'dawn' ? [people[1], people[2]] : [people[3]];
    for (let x = Math.floor(L / 78) * 78 + 22; x < R; x += 78) {
        if (x > 176 && x < 300)
            continue;
        paint(fg, blob([[x, 210], [x, 172], [x + 6, 164], [x + 62, 164], [x + 68, 172], [x + 68, 210]]), seat, { sh: 5, hi: 2 });
        fg.rect(x + 33, 168, 2, 40, seat[0], 0.6);
        for (const u of [4, 38])
            paint(fg, box(x + u, 165, 26, 9), ramp(mix(seat[2], [255, 255, 255], 0.55)), { sh: 1, hi: 0 });
        for (let y = 178; y < 206; y += 6)
            for (let u = 6; u < 64; u += 6)
                fg.rect(x + u + ((y / 6) & 1) * 3, y, 2, 2, mix(seat[2], pal.accent, 0.6));
    }
    const t = tintOf(c);
    c.live.push((p, m) => {
        const sh = { ambient: c.figure.ambient, rim: h.rim, a: 0.4, side: -1 };
        // The carriage rocks: everyone leans together.
        for (const q of riding)
            extra(p, q.x + Math.round(Math.sin(m.clock * 1.3) * 1), 223, { ...q.look, shade: sh }, m.t, 0.35 * m.energy);
        const cs = ramp(t(seat[2]));
        for (let x = Math.floor(L / 78) * 78 + 22; x < R; x += 78) {
            if (x > 176 && x < 300)
                continue;
            paint(p, blob([[x - 2, 232], [x - 2, 216], [x + 4, 211], [x + 64, 211], [x + 70, 216], [x + 70, 232]]), cs, { sh: 4, hi: 2 });
            p.rect(x + 33, 214, 2, 16, cs[0], 0.5);
            paint(p, box(x + 2, 232, 64, 8), ramp(t(hex('#6a6880'))), { sh: 2 });
        }
        if (time === 'night')
            snooze(p, 438, 176, m.clock);
    });
    // The door in the middle: a map of the line above it, its stops lighting up in turn.
    paint(fg, box(186, 44, 108, 172), ramp('#c3c8d6'), { sh: 3, hi: 1 });
    for (const x of [192, 242]) {
        paint(fg, box(x, 52, 46, 162), ramp('#d3d8e4'), { sh: 3, hi: 1 });
        window_(c, x + 9, 66, 28, 66, hex('#aab0c4'), { bars: [0, 0], sill: false });
    }
    fg.rect(239, 52, 3, 162, INK, 0.6);
    for (const x of [231, 246])
        paint(fg, box(x, 150, 4, 22), ramp(pal.accent), { sh: 1, hi: 1 });
    paint(fg, box(186, 14, 108, 26), ramp('#f4f1ea'), { sh: 1, hi: 0 });
    c.live.push((p, m) => {
        p.rect(194, 27, 92, 2, t(pal.primary));
        for (let k = 0; k < 8; k++) {
            const on = mod(Math.floor(m.t / 2), 8) === k;
            p.rect(194 + k * 12, 25, 5, 5, on ? [255, 214, 90] : t(hex('#7a7488')));
            p.rect(193 + k * 12 + (k % 2), 32, 7, 1, t(hex('#b0a9b8')));
            p.rect(193 + k * 12, 20, 8, 1, t(hex('#b0a9b8')));
        }
    });
    // Straps swing with the beat (give them a push).
    c.touch.push({ id: 'straps', kind: 'poke', x: L, y: 38, w: R - L, h: 26 });
    c.live.push((p, m) => {
        const push = m.since('straps') < 3 ? Math.sin(m.since('straps') * 9) * 7 * (1 - m.since('straps') / 3) : 0;
        const s = (m.on ? 3.5 * Math.cos(Math.PI * m.t) * (0.3 + 0.7 * m.energy) : Math.sin(m.clock * 1.3) * 1.2) + push;
        p.rect(L, 41, R - L, 2, t(hex('#b9bfd0')));
        for (let x = Math.floor(L / 36) * 36 + 9; x < R; x += 36) {
            p.line(x, 43, x + s, 54, t(mix(pal.primary, INK, 0.2)));
            for (const [i, j] of [[-3, 0], [-3, 1], [-3, 2], [3, 0], [3, 1], [3, 2], [-2, 3], [-1, 4], [0, 4], [1, 4], [2, 3], [-2, -1], [2, -1], [0, -1], [-1, -1], [1, -1]])
                p.set(x + s + i, 56 + j, [240, 238, 246]);
        }
    });
    // Ceiling lights; a newspaper left behind.
    c.touch.push({ id: 'carriage-lights', kind: 'flip', x: L, y: 0, w: R - L, h: 12 });
    if (c.is('carriage-lights')) {
        for (const x of xs)
            c.lights.push({ x: x + 62, y: 90, rx: 150, ry: 170, col: [255, 244, 220], a: isDark(time) ? 0.6 : 0.15 });
        c.live.push((p, m) => {
            for (const x of xs) {
                p.rect(x + 16, 5, 92, 3, [255, 252, 238]);
                glowAt(p, x + 62, 8, 88, 22, [255, 248, 226], (isDark(time) ? 0.4 : 0.2) + 0.15 * m.pulse);
            }
        });
    }
    paint(fg, poly([[118, 268], [146, 264], [150, 274], [122, 279]]), ramp('#e6e1d6'), { sh: 1, hi: 0 });
    for (let k = 0; k < 4; k++)
        fg.line(122, 269 + k * 2, 143, 266 + k * 2, hex('#a9a3a4'));
    if (B > 300)
        fg.rect(L, B - 1, R - L, 1, INK);
}
export function subway(c) {
    const { fg, L, R, T, B, pal, time } = c;
    indoorLight(c, { dawn: [170, 160, 176], day: [222, 220, 220], dusk: [196, 176, 186], night: [120, 118, 150] }, { side: 1, rim: { dawn: [220, 240, 255], day: [240, 250, 255], dusk: [255, 220, 190], night: [150, 230, 255] } });
    c.dark = true;
    c.floor = [[172, 268], [70, 268], [378, 268], [416, 268]];
    c.wall = [[60, 92], [420, 92]];
    // Tiled wall with a mosaic name, posters, a mural in their colours.
    const tile = ramp('#ece8e2');
    fg.rect(L, T, R - L, 214 - T, hex('#b9b4b6'));
    for (let y = Math.floor(T / 8) * 8, row = 0; y < 206; y += 8, row++)
        for (let x = Math.floor(L / 16) * 16 - (row % 2) * 8; x < R; x += 16) {
            const k = mod(x * 3 + row * 7, 13);
            fg.rect(x, y, 15, 7, k === 0 ? tile[1] : k < 3 ? tile[4] : tile[2]);
            fg.rect(x, y, 15, 1, tile[4]);
        }
    for (const y of [62, 150]) {
        fg.rect(L, y, R - L, 10, mix(pal.primary, INK, 0.25));
        for (let x = Math.floor(L / 10) * 10; x < R; x += 10)
            paint(fg, poly([[x, y + 5], [x + 5, y + 1], [x + 10, y + 5], [x + 5, y + 9]]), ramp((x / 10) % 2 ? pal.primary : pal.accent), { sh: 0, hi: 1, line: false });
    }
    // The mosaic: red glass, a pale ribbon winding through it, and what the ribbon says.
    const [MX, MW, MY, MH] = [140, 200, 75, 72];
    const ribbon = (x) => MY + 38 + 13 * Math.sin((x - MX) * 0.036 - 2.9);
    const tilt = (x) => 0.47 * Math.cos((x - MX) * 0.036 - 2.9);
    const reds = tones('#5a1018', '#8a1a1e', '#b82a26', '#d84a34', '#ec7a58');
    const pales = tones('#8a9488', '#b4bcac', '#d4d8c8', '#eeeee0');
    const piece = (x, y) => {
        // Rows follow the ribbon; each tessera a little out of true.
        const d = (y - ribbon(x)) / Math.sqrt(1 + tilt(x) ** 2);
        const row = Math.floor(d / 4);
        const along2 = x + tilt(x) * d * 0.9 + speck(row, 1, 6) * 4;
        return { d, row, i: Math.floor(along2 / 4), gap: mod(d, 4) < 0.9 || mod(along2, 4) < 0.9 };
    };
    paint(fg, box(MX - 5, MY - 5, MW + 10, MH + 10), ramp('#3a3440'), { sh: 1, hi: 1 });
    for (let y = MY; y < MY + MH; y++)
        for (let x = MX; x < MX + MW; x++) {
            const q = piece(x, y);
            const pale = Math.abs(q.d + 0.5) < 11.5;
            fg.set(x, y, q.gap ? hex('#2a2026') : tone(pale ? pales : reds, speck(q.i, q.row, 7) * 1.1 - 0.04, x, y));
        }
    const word = new Px(40, 5);
    word.text(0, 0, 'THE NOISE', [1, 1, 1]);
    for (let j = 0; j < 5; j++)
        for (let i = 0; i < 36; i++)
            if (word.data[(j * 40 + i) * 4 + 3])
                for (let b = 0; b < 3; b++)
                    for (let a = 0; a < 4; a++) {
                        const x = MX + 28 + i * 4 + a;
                        fg.set(x, ribbon(x) - 7 + j * 3 + b, a === 3 || b === 2 ? hex('#1c2850') : hex('#2c4488'));
                    }
    c.touch.push({ id: 'mosaic', kind: 'poke', x: MX, y: MY, w: MW, h: MH });
    c.live.push((p, m) => {
        // The noise runs along the ribbon, tile by tile.
        const s = m.since('mosaic');
        for (let y = MY; y < MY + MH; y++)
            for (let x = MX; x < MX + MW; x++) {
                const q = piece(x, y);
                if (q.gap)
                    continue;
                const u = x - MX;
                const hit = s < 2 ? Math.max(0, 1 - Math.abs(Math.hypot(u - 100, y - MY - 36) - s * 80) / 12) : m.on ? Math.max(0, 1 - Math.abs(mod(m.t, 4) * 58 - 14 - u) / 14) * (0.25 + 0.75 * m.energy) * (speck(q.i, q.row, 9) > 0.35 ? 1 : 0.2) : speck(q.i, q.row, Math.floor(m.clock * 1.4)) > 0.993 ? 0.7 : 0;
                if (hit > 0.06)
                    p.set(x, y, [255, 244, 220], 0.62 * hit);
            }
    });
    c.touch.push({ id: 'board', kind: 'poke', x: 188, y: 14, w: 104, h: 28 });
    // Departure board.
    for (const x of [204, 276])
        fg.line(x, T, x, 14, INK);
    paint(fg, box(188, 14, 104, 28), ramp('#2a2636'), { sh: 1, hi: 1 });
    const lines = ['A HOME', 'B THE PAST', 'C NOWHERE', 'D ENCORE'];
    c.live.push((p, m) => {
        const flip = m.since('board') < 1.2 ? Math.floor(m.clock * 14) : 0;
        for (let r = 0; r < 2; r++) {
            const s = lines[mod(Math.floor(m.clock / 7) + r + flip, 4)];
            p.text(194, 20 + r * 10, s, [255, 190, 80]);
            p.text(270, 20 + r * 10, `${r * 3 + 1 + (Math.floor(m.clock / 5) % 2)} M`, [255, 190, 80]);
        }
        glowAt(p, 240, 28, 72, 26, [255, 180, 80], 0.2);
    });
    // Posters, some torn; tags in the corner.
    for (const [x, k] of [[24, 0], [96, 1], [350, 2], [404, 3], [-54, 1], [510, 0], [570, 2], [-110, 3]]) {
        if (x < L - 30 || x > R)
            continue;
        const a = [pal.primary, hex('#2f3a5a'), pal.accent, hex('#e8dcc4')][k];
        paint(fg, box(x, 88, 40, 54), ramp(a), { sh: 0, hi: 0 });
        fg.rect(x + 3, 91, 34, 34, ramp(a)[1]);
        if (k === 0)
            paint(fg, ell(x + 20, 108, 12), ramp(pal.accent), { sh: 4, hi: 2 });
        if (k === 1)
            for (let q = 0; q < 6; q++)
                fg.rect(x + 6 + q * 5, 122 - ((q * 7) % 22) - 4, 3, ((q * 7) % 22) + 4, [255, 214, 100]);
        if (k === 2)
            paint(fg, poly([[x + 6, 122], [x + 20, 96], [x + 34, 122]]), ramp(pal.secondary), { sh: 3, hi: 1 });
        if (k === 3)
            paint(fg, blob([[x + 20, 122], [x + 8, 108], [x + 13, 98], [x + 20, 103], [x + 27, 98], [x + 32, 108]]), ramp('#d8344e'), { sh: 3, hi: 1 });
        fg.rect(x + 6, 129, 28, 2, [250, 244, 232]);
        fg.rect(x + 10, 134, 20, 2, [250, 244, 232], 0.7);
    }
    for (const [x, col] of [[122, pal.accent], [330, vivid(pal.primary)]])
        for (let q = 0; q < 26; q++)
            fg.rect(x + q, 180 + Math.sin(q * 0.8) * 7, 2, 3, col, 0.85);
    // Columns, benches, a busker's hat, a vending machine, people waiting.
    paint(fg, box(438, 118, 40, 94), ramp('#b8343f'), { sh: 4, hi: 2 });
    c.touch.push({ id: 'vending', kind: 'poke', x: 438, y: 118, w: 40, h: 94 });
    c.emit.push((p) => {
        p.rect(442, 124, 22, 56, hex('#f4f1e4'));
        for (let r = 0; r < 5; r++)
            for (let q = 0; q < 4; q++)
                p.rect(444 + q * 5, 127 + r * 11, 3, 7, hex(['#3f86d8', '#e2574c', '#3fae7a', '#f0c653'][(q + r) % 4]));
        p.rect(467, 134, 7, 10, hex('#2a2636'));
        p.rect(442, 188, 22, 9, hex('#2a2636'));
    });
    c.live.push((p, m) => {
        glowAt(p, 453, 152, 40, 50, [255, 250, 226], 0.28 + 0.1 * m.highs);
        const s = m.since('vending');
        if (s < 2)
            p.rect(450, Math.min(190, 140 + s * 90), 5, 7, hex('#3f86d8'));
    });
    for (let x = 10 - Math.ceil((10 - L) / 420) * 420; x < R; x += 420) {
        paint(fg, box(x - 7, T, 16, 216 - T), ramp(mix(pal.primary, hex('#5a6a7a'), 0.4)), { sh: 5, hi: 2 });
        for (let y = 20; y < 210; y += 14)
            for (const u of [-4, 4])
                fg.rect(x + u, y, 2, 2, ramp(mix(pal.primary, hex('#5a6a7a'), 0.4))[4]);
    }
    floor3d(c, fg, 214, 110, (u, v) => {
        const s = (Math.floor(u / 16) * 5 + Math.floor(v / 8) * 3) % 7;
        return mod(u, 16) < 0.9 || mod(v, 8) < 0.5 ? hex('#7f7a86') : s === 0 ? hex('#a29caa') : hex('#aca6b2');
    });
    // The platform's edge, and the tracks below it.
    const edge = 289;
    if (B > edge) {
        fg.rect(L, edge - 12, R - L, 7, hex('#f0c23c'));
        for (let x = Math.floor(L / 6) * 6; x < R; x += 6)
            for (const y of [edge - 11, edge - 8])
                fg.rect(x + (y & 1) * 3, y, 2, 2, hex('#b98f26'));
    }
    const waiting = [
        [58, 226, { top: '#4f7a9a', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'short', arms: 'fold' }],
        [104, 230, { top: '#d9a13f', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'bun', arms: 'glass' }],
        [350, 228, { top: '#7a4f8f', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'long', arms: 'down' }],
        [394, 226, { top: '#3f7a5a', skin: '#8d5636', hair: '#a3a3ab', hairStyle: 'cap', arms: 'fold' }],
        [146, 226, { top: '#c8483f', skin: '#eec1a0', hair: '#e0bd6a', hairStyle: 'short', arms: 'glass' }],
    ];
    const there = { dawn: [0, 3], day: [0, 1, 2, 3], dusk: [0, 1, 2, 3, 4], night: [2] }[time];
    c.live.push((p, m) => {
        const sh = { ambient: c.figure.ambient, rim: c.figure.rim.col, a: 0.4, side: 1 };
        for (const k of there) {
            const [x, y, l] = waiting[k];
            shadow(p, x, y, 9, 0.25);
            extra(p, x, y, { ...l, shade: sh }, m.t + k * 0.5, 0.55 * m.energy);
        }
    });
    // A train comes through, its wind and lights: every so often, or when the timetable's touched.
    c.live.push((p, m) => {
        const at = passing(m, 'board', 34, 8);
        if (at > 8)
            return;
        const len = 620;
        const speed = at < 2.4 ? 1 - (1 - at / 2.4) ** 2 : at < 5.4 ? 1 : 1 + ((at - 5.4) / 2.6) ** 2 * 1.9;
        const x0 = L - len + speed * (len * 0.5 + (R - L) * 0.5 + 60);
        const body = ramp(tintOf(c)(mix(pal.secondary, hex('#cfd4e0'), 0.55)));
        const top = edge + 1;
        if (top + 3 >= B)
            return;
        for (let y = top; y < B; y++)
            p.rect(x0, y, len, 1, y - top < 3 ? body[3] : y - top < 6 ? tintOf(c)(pal.primary) : body[2]);
        for (let x = x0 + 14, k = 0; x < x0 + len - 20; x += 46, k++) {
            p.rect(x, top + 9, 34, Math.max(0, Math.min(18, B - top - 10)), [255, 240, 200]);
            if (k % 3)
                p.rect(x + 10, top + 14, 9, Math.max(0, Math.min(13, B - top - 15)), tintOf(c)(hex('#4a4460')));
        }
        glowAt(p, x0 + len, top + 14, 90, 30, [255, 250, 220], 0.7);
    });
    if (B > edge) {
        fg.rect(L, edge - 5, R - L, 6, hex('#6f6a78'));
        fg.rect(L, edge + 1, R - L, B - edge, hex('#2a2632'));
        for (let x = Math.floor(L / 20) * 20; x < R; x += 20)
            fg.rect(x, edge + 12, 12, B - edge, hex('#3f3540'));
        for (const y of [edge + 10, edge + 22])
            paint(fg, box(L - 2, y, R - L + 4, 3), ramp('#9a96aa'), { sh: 1, hi: 1 });
    }
    // Strip lights, one with a flicker; a mouse down on the tracks at night.
    c.touch.push({ id: 'strip', kind: 'flip', x: L, y: 0, w: R - L, h: 13 });
    const on = c.is('strip');
    for (let x = 60 - Math.ceil((60 - L) / 120) * 120; x < R; x += 120) {
        if (on)
            c.lights.push({ x, y: 60, rx: 130, ry: 190, col: [232, 246, 255], a: isDark(time) ? 0.55 : 0.2 });
        c.live.push((p, m) => {
            const bad = x === 420 && time === 'night' && mod(Math.floor(m.clock * 9), 13) < 3;
            const a = !on || bad ? 0 : 1;
            p.rect(x - 38, 6, 76, 4, a ? [250, 254, 255] : [120, 118, 132]);
            if (a)
                glowAt(p, x, 10, 80, 30, [226, 244, 255], 0.35 + 0.2 * m.pulse);
        });
    }
    if (time === 'night' && B > 288)
        c.live.push((p, m) => {
            const x = L + mod(m.clock * 26, R - L + 200);
            p.rect(x, edge + 18, 6, 3, [90, 84, 100]);
            p.rect(x + 6, edge + 17, 2, 2, [90, 84, 100]);
            p.line(x, edge + 20, x - 5, edge + 19, [130, 110, 120]);
        });
}
