/** Band Class art — on the way somewhere: the train and the subway. */
import { Px, hex, mix } from '../pixel';
import { bayer, beam, noise, speck, tone, vivid } from './canvas';
import { dye, folk, range, tones } from './land';
import { dip, swing } from './dance';
import { drink, glints } from './homes';
import { bar } from './lights';
import { INK, blob, boards, box, ell, extra, floor3d, glowAt, limb, mod, moved, paint, passing, poly, ramp, screen, shadow } from './stage';
import { HOURS, bigText, indoorLight, isDark, lamp, sky, snooze, steam, window_ } from './scenery';
const tintOf = (c) => (v) => v.map((q, i) => (q * Math.min(255, c.figure.ambient[i])) / 255);
export function train(c) {
    const { fg, near, L, R, T, B, pal, time } = c;
    indoorLight(c, { dawn: [196, 172, 190], day: [244, 240, 234], dusk: [168, 126, 144], night: [138, 128, 156] }, { side: -1 });
    c.floor = [[140, 284], [356, 288], [-28, 292], [540, 294]];
    // (It's painted all the way along, so there's no end to it.)
    c.beyond = 400;
    c.rate = 0.1;
    c.wall = [[240, 24], [266, 138]];
    const h = HOURS[time];
    const far = hex(h.far);
    const xs = [];
    for (let x = 28 - Math.ceil((28 - L) / 148) * 148; x < R; x += 148)
        if (x !== -268)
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
            for (let x = c.from; x < c.to; x++) {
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
        for (let x = c.from; x < c.to; x++)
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
            // (The sky, back again off the glass.)
            for (const [a, w] of [[18, 10], [34, 4], [88, 14]])
                for (let y = 50; y < 142; y++)
                    p.rect(x + a + (142 - y) * 0.3, y, w, 1, [255, 255, 255], 0.06);
        });
    }
    // Rack overhead, with bags on it.
    for (let x = Math.floor(L / 8) * 8; x < R; x += 8)
        fg.rect(x, 33, 5, 1, hex('#8a90a4'));
    paint(fg, box(L - 2, 35, R - L + 4, 3), ramp('#c9ced8'), { sh: 1, hi: 1 });
    for (let k = Math.floor(L / 118); k * 118 < R; k++) {
        const x = 26 + k * 118 + mod(k * 23, 40);
        const col = ramp([pal.accent, hex('#6a5a4a'), pal.primary, hex('#4f7a8a'), hex('#c9a06a')][mod(k, 5)]);
        if (mod(k, 2))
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
        { x: -22, look: { top: '#c8483f', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'cap', arms: 'fold' } },
        { x: 512, look: { top: '#d9a13f', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'glass' } },
        { x: 446, look: { top: '#6a5a8a', skin: '#f0c8a8', hair: '#a3a3ab', hairStyle: 'short', arms: 'fold' } },
    ];
    const riding = time === 'day' ? people : time === 'dusk' ? people.slice(0, 3) : time === 'dawn' ? [people[1], people[2]] : [people[3]];
    // (None by the doors, nor where the luggage goes.)
    const seats = [];
    for (let x = Math.floor(L / 78) * 78 + 22; x < R; x += 78)
        if (!(x > 176 && x < 300) && !(x > -230 && x < -80))
            seats.push(x);
    for (const x of seats) {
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
            extra(p, q.x + Math.round(Math.sin(m.clock * 1.3) * 1), 223, { ...q.look, shade: sh }, m.t, 0.35 * m.energy, m.pace);
        const cs = ramp(t(seat[2]));
        for (const x of seats) {
            paint(p, blob([[x - 2, 232], [x - 2, 216], [x + 4, 211], [x + 64, 211], [x + 70, 216], [x + 70, 232]]), cs, { sh: 4, hi: 2 });
            p.rect(x + 33, 214, 2, 16, cs[0], 0.5);
            paint(p, box(x + 2, 232, 64, 8), ramp(t(hex('#6a6880'))), { sh: 2 });
        }
        if (time === 'night')
            snooze(p, 454, 176, m.clock);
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
            // The map keeps its own time: each stop has a part of the song, the first the bass, the last the highs.
            const v = m.on ? bar(m, k, 8) : 0;
            if (v > 0.08) {
                p.rect(195 + k * 12, 24 - Math.round(7 * v), 3, Math.round(7 * v), mix(pal.primary, pal.accent, k / 7), 0.9);
                glowAt(p, 196 + k * 12, 27, 9, 9, [255, 220, 130], 0.55 * v);
            }
        }
    });
    // Straps swing with the beat (give them a push).
    c.touch.push({ id: 'straps', kind: 'poke', x: L, y: 38, w: R - L, h: 26 });
    c.live.push((p, m) => {
        const push = m.since('straps') < 3 ? Math.sin(m.since('straps') * 9) * 7 * (1 - m.since('straps') / 3) : 0;
        const s = (m.on ? swing(m.t) * (0.8 + 4.4 * m.bass) : Math.sin(m.clock * 1.3) * 1.2) + push;
        p.rect(L, 41, R - L, 2, t(hex('#b9bfd0')));
        for (let x = Math.floor(L / 54) * 54 + 15; x < R; x += 54) {
            p.line(x, 43, x + s, 54, t(mix(pal.primary, INK, 0.2)));
            for (const [i, j] of [[-3, 0], [-3, 1], [-3, 2], [3, 0], [3, 1], [3, 2], [-2, 3], [-1, 4], [0, 4], [1, 4], [2, 3], [-2, -1], [2, -1], [0, -1], [-1, -1], [1, -1]])
                p.set(x + s + i, 56 + j, [240, 238, 246]);
        }
    });
    // The heaters under the seats hum with the bass, and the chrome catches the highs.
    const chrome = [];
    for (const x of xs)
        chrome.push([x - 3, 47], [x + 30, 146], [x + 96, 146], [x + 126, 60], [x + 62, 36]);
    chrome.push([232, 152], [247, 160], [188, 46], [291, 90], [239, 60], [202, 134], [270, 134]);
    for (const x of seats)
        chrome.push([x + 10, 166], [x + 58, 167]);
    c.live.push((p, m) => {
        glints(p, m, chrome);
        if (m.bass > 0.05)
            for (const x of seats)
                glowAt(p, x + 33, 243, 46, 12, [255, 186, 120], 0.5 * m.bass);
    });
    // Ceiling lights; a newspaper left behind.
    c.touch.push({ id: 'carriage-lights', kind: 'flip', x: L, y: 0, w: R - L, h: 12 });
    if (c.is('carriage-lights')) {
        for (const x of xs)
            c.lights.push({ x: x + 62, y: 90, rx: 150, ry: 170, col: [255, 244, 220], a: isDark(time) ? 0.6 : 0.15 });
        c.live.push((p, m) => {
            for (const x of xs) {
                p.rect(x + 16, 5, 92, 3, [255, 252, 238]);
                glowAt(p, x + 62, 8, 88, 22, [255, 248, 226], (isDark(time) ? 0.36 : 0.18) + 0.28 * m.mids);
            }
        });
    }
    moved(c, -72, () => {
        paint(fg, poly([[118, 268], [146, 264], [150, 274], [122, 279]]), ramp('#e6e1d6'), { sh: 1, hi: 0 });
        for (let k = 0; k < 4; k++)
            fg.line(122, 269 + k * 2, 143, 266 + k * 2, hex('#a9a3a4'));
    });
    // --- to the left: a bay for luggage, with somebody's cat in it, and a bicycle strapped up ---
    moved(c, -172, () => {
        const steel = ramp('#8a90a4');
        paint(fg, box(-50, 46, 100, 170), steel, { sh: 2, hi: 1 });
        fg.rect(-46, 50, 92, 162, hex('#3c3a4c'));
        for (let y = 50; y < 212; y += 6)
            for (let x = -46 + (y % 4); x < 46; x += 8)
                fg.rect(x, y, 1, 1, hex('#4c4a5e'));
        for (const y of [104, 156])
            paint(fg, box(-48, y, 96, 5), steel, { sh: 1, hi: 1 });
        const bag = (x, y, w, h, col) => {
            paint(fg, box(x + (w >> 1) - 6, y - h - 4, 12, 5), ramp('#3a3440'), { sh: 0, hi: 1 });
            paint(fg, box(x, y - h, w, h), ramp(col), { sh: 3, hi: 1 });
            for (const u of [5, w - 8])
                fg.rect(x + u, y - h + 1, 3, h - 2, ramp(col)[1]);
            paint(fg, box(x + (w >> 1) - 3, y - h + 4, 6, 4), ramp('#e3c27a'), { sh: 0, hi: 0 });
        };
        // Top: a case with places stuck on it, and a hat box.
        bag(-42, 104, 44, 27, hex('#a8683c'));
        for (const [x, y, col] of [[-34, 90, pal.accent], [-14, 84, hex('#4f86b8')], [-20, 96, hex('#f0d35c')]])
            paint(fg, ell(x, y, 4, 3), ramp(col), { sh: 0, hi: 1 });
        paint(fg, box(12, 82, 28, 22), ramp(mix(pal.primary, hex('#f4e4e0'), 0.45)), { sh: 3, hi: 1 });
        paint(fg, box(10, 79, 32, 6), ramp(mix(pal.primary, hex('#f4e4e0'), 0.25)), { sh: 1, hi: 1 });
        for (let y = 86; y < 104; y++)
            fg.set(26, y, hex('#fff4e4'));
        // Bottom: a rucksack, a case on its end, two pairs of skis.
        paint(fg, blob([[-42, 212], [-43, 186], [-36, 174], [-20, 174], [-13, 186], [-14, 212]]), ramp('#4f7a5a'), { sh: 4, hi: 1 });
        paint(fg, box(-37, 192, 19, 15), ramp('#3f6a4a'), { sh: 1, hi: 1 });
        paint(fg, box(-38, 168, 20, 7), ramp('#c8a060'), { sh: 2, hi: 1 });
        bag(-8, 212, 26, 38, hex('#3f5a78'));
        for (const [x, col] of [[25, '#d8484a'], [30, '#d8484a'], [36, '#e8e4ec'], [41, '#e8e4ec']])
            paint(fg, limb([[x, 210], [x, 166], [x + 2, 162]], [1.8, 1.8, 1]), ramp(col), { sh: 1, hi: 1 });
        // The middle: a basket, looking out.
        paint(fg, box(12, 137, 30, 19), ramp('#6a7a94'), { sh: 3, hi: 1 });
        c.touch.push({ id: 'carrier', kind: 'poke', x: -36, y: 114, w: 48, h: 44 });
        paint(fg, blob([[-36, 156], [-37, 130], [-30, 120], [2, 120], [9, 130], [8, 156]]), ramp('#d8b078'), { sh: 4, hi: 1 });
        paint(fg, box(-20, 115, 12, 5), ramp('#8a5a3c'), { sh: 1, hi: 1 });
        const mouth = ell(-14, 141, 15, 12);
        paint(fg, mouth, ramp('#2a2230'), { sh: 0, hi: 0 });
        c.live.push((p, m) => {
            const s = m.since('carrier');
            const out = s < 4 ? Math.min(1, s * 4, (4 - s) * 2) : m.energy > 0.6 ? 0.6 : 0.2;
            const y = 147 - Math.round(out * 5);
            const fur = ramp(tintOf(c)(hex('#7a7488')));
            const inside = (q, f) => paint(p, q.and((x, yy) => mouth.has(x, yy)), f, { sh: 1, hi: 1 });
            for (const e of [-1, 1])
                inside(poly([[-14 + e * 3, y - 6], [-14 + e * 10, y - 4], [-14 + e * 9, y - 13]]), fur);
            inside(ell(-14, y + 1, 11, 9), fur);
            const look = Math.round(2 * Math.sin(m.clock * 0.6));
            const shut = mod(m.clock, 4.3) < 0.2;
            for (const e of [-5, 4]) {
                p.rect(-15 + e, y - 1, 4, shut ? 1 : 4, shut ? INK : [190, 240, 120]);
                if (!shut)
                    p.rect(-14 + e + Math.sign(look), y - 1, 1, 4, INK);
            }
            p.rect(-15, y + 4, 2, 1, hex('#e2788e'));
            // Wicker, over it.
            for (let x = -27; x < 2; x += 6)
                for (let yy = 129; yy < 154; yy++)
                    if (mouth.has(x, yy))
                        p.set(x, yy, tintOf(c)(hex('#b98a50')));
        });
    });
    moved(c, -89, () => {
        const frame = ramp(mix(pal.accent, hex('#3f8a8a'), 0.35));
        fg.rect(-32, 239, 62, 2, INK, 0.3);
        for (const x of [-18, 18]) {
            for (let k = 0; k < 60; k++)
                for (const [r2, col] of [[13, '#2a2634'], [12, '#2a2634'], [10.6, '#c8ccd8']])
                    fg.set(x + Math.cos(k * 0.105) * r2, 226 + Math.sin(k * 0.105) * r2, hex(col));
            for (let k = 0; k < 6; k++)
                fg.line(x, 226, x + Math.cos(k * 1.05 + 0.3) * 10, 226 + Math.sin(k * 1.05 + 0.3) * 10, hex('#a8acb8'));
        }
        for (const [a, b] of [[[-18, 226], [-7, 208]], [[-7, 208], [12, 206]], [[-7, 208], [-2, 226]], [[-2, 226], [12, 206]], [[-18, 226], [-2, 226]], [[18, 226], [11, 200]]])
            paint(fg, limb([a, b], [1.3, 1.3]), frame, { sh: 1, hi: 1 });
        paint(fg, limb([[-13, 203], [-3, 204]], [2.2, 1.6]), ramp('#4a3440'), { sh: 1, hi: 1 });
        fg.line(-8, 204, -7, 208, INK);
        paint(fg, limb([[11, 199], [18, 197], [19, 202]], [1.3, 1.3, 1.3]), ramp('#3a3440'), { sh: 0, hi: 1 });
        paint(fg, box(16, 203, 14, 10), ramp('#b98552'), { sh: 2, hi: 1 });
        fg.line(-30, 214, 30, 214, hex('#d8484a'));
    });
    // --- to the right: a table with a lamp on it, and a game that's been going on since the last border ---
    moved(c, 682, () => {
        c.live.push((p, m) => {
            const sh = { ambient: c.figure.ambient, rim: [255, 200, 130], a: 0.5, side: 1 };
            const s = m.since('chess');
            extra(p, -24, 236, { top: '#4f6a4a', skin: '#8d5636', hair: '#a3a3ab', hairStyle: 'cap', arms: s < 1.5 ? 'one' : 'glass', shade: sh }, m.t, 0.3 * m.energy, m.pace);
            if (time !== 'dawn')
                extra(p, 18, 236, { top: '#c86a4a', skin: '#eec1a0', hair: '#c8662c', hairStyle: 'long', arms: 'fold', shade: { ...sh, side: -1 } }, m.t + 1, 0.3 * m.energy, m.pace);
        });
        shadow(near, 0, 262, 40, 0.24);
        paint(near, box(-3, 232, 6, 30), ramp('#8a90a4'), { sh: 2, hi: 1 });
        paint(near, box(-14, 259, 28, 4), ramp('#8a90a4'), { sh: 1, hi: 1 });
        paint(near, poly([[-44, 220], [44, 220], [50, 232], [-50, 232]]), ramp('#b98552'), { sh: 0, hi: 1 });
        paint(near, box(-51, 231, 102, 4), ramp('#8a5a3c'), { sh: 1, hi: 1 });
        // The board, seen low.
        for (let j = 0; j < 4; j++)
            for (let i = 0; i < 8; i++)
                near.rect(-20 + i * 5 - j * 0.6, 221 + j * 2.5, 5, 3, hex((i + j) % 2 ? '#4a3430' : '#f0e2c4'));
        lamp(c, 'table-lamp', 41, 226, 'table', mix(pal.primary, hex('#d8484a'), 0.5), { on: time !== 'day', near: true, a: 0.9, rx: 90, ry: 80 });
        paint(near, box(-46, 219, 8, 7), ramp('#f4ecec'), { sh: 1, hi: 1 });
        c.touch.push({ id: 'chess', kind: 'poke', x: -26, y: 206, w: 50, h: 28 });
        c.front.push((p, m) => {
            const t = tintOf(c);
            steam(p, -44, 217, m, 0.22);
            drink(p, m, -45, 220, 6, [110, 66, 44]);
            // One of them moves every eight beats (or when you lean on the table), there and back for ever.
            const s = m.since('chess');
            const n = m.roll / 8;
            const step = (Math.floor(n) + Math.min(1, mod(n, 1) * 6)) % 4;
            const at = step < 2 ? step : 4 - step;
            const jog = s < 0.6 ? Math.round(2 * Math.sin(s * 40) * (1 - s / 0.6)) : 0;
            for (const [x, y, k] of [[-15, 226, 0], [-10 + at * 5, 224, 0], [-4, 229, 0], [9, 226, 1], [14, 224, 1], [17, 229, 1]]) {
                const col = ramp(t(hex(k ? '#3a2a34' : '#fbf4e2')));
                p.rect(x + jog - 1, y - 1, 3, 2, col[1]);
                p.rect(x + jog, y - 6, 1, 5, col[2]);
                p.rect(x + jog - 1, y - 7, 3, 2, col[3]);
            }
        });
    });
    // Close to: a pole to hold to the left, the top of a seat to the right.
    paint(c.close, box(c.edge.l + 34, T - 2, 6, B - T + 8), ramp('#c9ced8'), { sh: 2, hi: 1 });
    paint(c.close, box(c.edge.l + 31, 128, 12, 5), ramp(pal.accent), { sh: 1, hi: 1 });
    const cr = c.edge.r;
    paint(c.close, blob([[cr - 50, B + 8], [cr - 48, B - 30], [cr - 38, B - 43], [cr + 20, B - 45], [cr + 24, B + 8]]), seat, { sh: 5, hi: 2 });
    paint(c.close, box(cr - 36, B - 43, 60, 16), ramp(mix(seat[2], [255, 255, 255], 0.55)), { sh: 2, hi: 1 });
    if (B > 300)
        fg.rect(L, B - 1, R - L, 1, INK);
}
export function subway(c) {
    const { fg, L, R, T, B, pal, time } = c;
    indoorLight(c, { dawn: [170, 160, 176], day: [222, 220, 220], dusk: [196, 176, 186], night: [120, 118, 150] }, { side: 1, rim: { dawn: [220, 240, 255], day: [240, 250, 255], dusk: [255, 220, 190], night: [150, 230, 255] } });
    c.dark = true;
    c.floor = [[140, 268], [352, 268], [-122, 268], [566, 268]];
    c.wall = [[98, 92], [378, 92]];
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
    // Its tiles, by where they are: under the ribbon, on it, or over it.
    const tiles = [];
    for (let y = MY; y < MY + MH; y++)
        for (let x = MX; x < MX + MW; x++) {
            const q = piece(x, y);
            if (!q.gap)
                tiles.push({ x, y, u: x - MX, band: q.d > 11 ? 0 : q.d < -12 ? 2 : 1, some: speck(q.i, q.row, 9), own: speck(q.i, q.row, 10), i: q.i, row: q.row });
        }
    c.live.push((p, m) => {
        // The noise runs along it, tile by tile; and it lights where the song is: the bass below the ribbon, the middle along it, the highs above.
        const s = m.since('mosaic');
        const level = [m.bass, m.mids, m.highs];
        const wash = [[255, 150, 70], [190, 226, 255], [255, 224, 150]];
        const step = Math.floor(m.clock * 1.4);
        for (const q of tiles) {
            const hit = s < 2 ? Math.max(0, 1 - Math.abs(Math.hypot(q.u - 100, q.y - MY - 36) - s * 80) / 12) : m.on ? Math.max(0, 1 - Math.abs(mod(m.t, 4) * 58 - 14 - q.u) / 14) * (0.25 + 0.5 * m.energy) * (q.some > 0.35 ? 1 : 0.2) : speck(q.i, q.row, step) > 0.993 ? 0.7 : 0;
            if (hit > 0.06)
                p.set(q.x, q.y, [255, 244, 220], 0.62 * hit);
            const v = q.own < 0.62 && m.on ? level[q.band] * (0.35 + 0.65 * Math.max(0, Math.sin(m.clock * 0.9 + q.own * 40))) : 0;
            if (v > 0.08)
                p.set(q.x, q.y, wash[q.band], 0.55 * v);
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
        glowAt(p, 240, 28, 72, 26, [255, 180, 80], 0.16 + 0.24 * m.mids);
    });
    // Posters, some torn; tags in the corner.
    for (const [x, k] of [[16, 0], [410, 3], [-90, 1], [-296, 2], [780, 2], [842, 0], [-388, 3]]) {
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
    for (const [x, col] of [[104, pal.accent], [358, vivid(pal.primary)]])
        for (let q = 0; q < 26; q++)
            fg.rect(x + q, 180 + Math.sin(q * 0.8) * 7, 2, 3, col, 0.85);
    // Columns, a vending machine, people waiting.
    moved(c, 54, () => {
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
            glowAt(p, 453, 152, 40, 50, [255, 250, 226], 0.24 + 0.24 * m.highs);
            glints(p, m, [[445, 128], [455, 139], [461, 150], [447, 161], [458, 172], [470, 137], [451, 191]]);
            const s = m.since('vending');
            if (s < 2)
                p.rect(450, Math.min(190, 140 + s * 90), 5, 7, hex('#3f86d8'));
        });
    });
    for (const x of [-332, -20, 462, 742, 1040]) {
        paint(fg, box(x - 7, T, 16, 216 - T), ramp(mix(pal.primary, hex('#5a6a7a'), 0.4)), { sh: 5, hi: 2 });
        for (let y = 20; y < 210; y += 14)
            for (const u of [-4, 4])
                fg.rect(x + u, y, 2, 2, ramp(mix(pal.primary, hex('#5a6a7a'), 0.4))[4]);
    }
    // --- to the right: through two arches, the other platform, and its trains ---
    c.beyond = 50;
    const [AX, AW, AY] = [[590, 668], 31, 122];
    const [ox0, ox1] = [AX[0] - AW - 56, AX[1] + AW + 56];
    const dim = (v) => mix(tintOf(c)(hex(v)), hex('#1c2036'), 0.34);
    const their = ramp(dim('#a8c0c0'));
    for (let y = 60; y < 216; y++)
        for (let x = ox0; x < ox1; x++) {
            const seam = mod(y, 6) === 0 || mod(x + (mod(Math.floor(y / 6), 2) ? 6 : 0), 12) === 0;
            c.bg.set(x, y, y < 176 ? (y > 126 && y < 134 ? dim('#3a7a6a') : their[seam ? 1 : 2]) : y < 187 ? dim('#a8a2ac') : y < 190 ? dim('#f0c23c') : hex(y > 202 && y < 205 ? '#6a6678' : '#1c1a26'));
        }
    c.bg.text(AX[0] - 14, 114, 'UPTOWN', dim('#f4f0e4'));
    c.bg.text(AX[1] - 14, 114, 'UPTOWN', dim('#f4f0e4'));
    c.bg.rect(ox0, 98, ox1 - ox0, 2, [240, 250, 255]);
    c.touch.push({ id: 'uptown', kind: 'poke', x: AX[0] - AW, y: 92, w: AX[1] - AX[0] + AW * 2, h: 122 });
    c.liveBg.push((p, m) => {
        for (const [x, k] of [[566, 1], [584, 4], [642, 2], [690, 6]])
            if (time !== 'night' || k === 4)
                folk(p, x, 185 - (m.on && mod(m.near + k, 2) ? 1 : 0), 27, k, 0, (v) => mix(tintOf(c)(v), hex('#1c2036'), 0.25));
        glowAt(p, (ox0 + ox1) / 2, 100, 120, 26, [220, 240, 255], 0.3 + 0.1 * m.pulse);
        const s = passing(m, 'uptown', 23, 7, 9);
        if (s > 7)
            return;
        const x0 = Math.round(ox1 + 12 - s * 112);
        const [side, stripe] = [ramp(dim('#c4cad6')), dim('#e2574c')];
        for (let car = 0; car < 3; car++) {
            const x = x0 + car * 172;
            paint(p, box(x, 116, 168, 82), side, { sh: 3, hi: 1 });
            p.rect(x + 1, 164, 166, 5, stripe);
            p.rect(x + 4, 197, 160, 6, INK);
            for (let w = 8, k = 0; w < 160; w += 26, k++) {
                const door = k % 3 === 1;
                p.rect(x + w, 128, 20, door ? 62 : 26, door ? side[1] : [255, 240, 200]);
                p.rect(x + w + 2, 130, 16, 24, [255, 240, 200]);
                if ((k + car) % 2)
                    p.rect(x + w + 6, 138, 8, 16, dim(['#5a4a7a', '#8a4a3a', '#3a5a6a'][k % 3]));
            }
        }
        glowAt(p, x0, 176, 60, 24, [255, 250, 220], 0.8);
    });
    for (const ax of AX) {
        const open = (x, y, k = 0) => (y > AY ? Math.abs(x - ax) <= AW + k : Math.hypot(x - ax, (y - AY) * 1.08) <= AW + k);
        for (let y = 78; y < 214; y++)
            for (let x = ax - AW - 9; x <= ax + AW + 9; x++) {
                if (open(x, y)) {
                    const [i, j] = [x + fg.ox, y + fg.oy];
                    if (i >= 0 && j >= 0 && i < fg.w && j < fg.h)
                        fg.data[(j * fg.w + i) * 4 + 3] = 0;
                }
                else if (open(x, y, 7)) {
                    // Its edge: long bricks, set on end round the top.
                    const a = y > AY ? y / 9 : (Math.atan2(y - AY, x - ax) * AW) / 9;
                    const rim = ramp(mix(pal.primary, INK, 0.2));
                    fg.set(x, y, !open(x, y, 6) || open(x, y, 1) ? rim[0] : mod(a, 1) < 0.14 ? rim[1] : rim[open(x, y, 3) ? 2 : 3]);
                }
            }
    }
    // --- to the left: the stairs up to the street, and whatever light there is up there ---
    moved(c, -186, () => {
        const up = tones(...{ dawn: ['#e58a98', '#ffd8b0'], day: ['#8fc8f0', '#f4fbff'], dusk: ['#c4507f', '#ffc078'], night: ['#0c1238', '#2c3a78'] }[time]);
        const day = { dawn: [255, 208, 170], day: [250, 252, 255], dusk: [255, 170, 110], night: [120, 140, 230] }[time];
        paint(fg, box(-54, 82, 108, 134), ramp(mix(pal.primary, INK, 0.2)), { sh: 1, hi: 1 });
        fg.rect(-48, 88, 96, 128, hex('#8a8690'));
        const wide = (y) => 30 + ((y - 118) / 96) * 18;
        for (let y = 88; y < 216; y++)
            for (let x = -48; x < 48; x++) {
                const v = (y - 118) / 96;
                if (y < 118 || Math.abs(x) >= wide(y)) {
                    const lines = mod(y + Math.abs(x) * 0.5, 9) < 1 || mod(Math.abs(x), 9) === 0;
                    fg.set(x, y, hex(lines ? '#7a7682' : '#b8b2ba'));
                }
                else {
                    // Thirteen steps: each a lit tread and a dark riser, taller as they come to us.
                    const q = v ** 0.8 * 13;
                    const f = mod(q, 1);
                    fg.set(x, y, hex(f < 0.34 ? '#d8d4da' : f < 0.46 ? '#5a5664' : '#8a8694'));
                }
            }
        // The street at the top, never quite the same colour twice.
        c.emit.push((p) => {
            for (let y = 88; y < 119; y++)
                for (let x = -30; x < 30; x++)
                    p.set(x, y, tone(up, (y - 86) / 34, x, y));
            for (const [x, w, h] of [[-30, 11, 20], [-19, 9, 13], [9, 8, 16], [17, 13, 24]]) {
                p.rect(x, 119 - h, w, h, mix(up[0], INK, 0.5));
                for (let y = 121 - h; y < 117; y += 4)
                    for (let q = 2; q < w - 2; q += 3)
                        if (isDark(time) && speck(x + q, y, 3) > 0.4)
                            p.rect(x + q, y, 1, 2, [255, 214, 130]);
            }
        });
        for (const e of [-1, 1]) {
            paint(fg, limb([[e * 29, 106], [e * 45, 190]], [1.6, 2.2]), ramp('#9a96aa'), { sh: 1, hi: 1 });
            fg.line(e * 45, 190, e * 45, 214, hex('#5a5664'));
        }
        paint(fg, limb([[0, 104], [0, 184]], [1.4, 2]), ramp('#9a96aa'), { sh: 1, hi: 1 });
        c.lights.push({ x: 0, y: 190, rx: 90, ry: 90, col: day, a: time === 'night' ? 0.5 : 0.7 });
        c.live.push((p) => beam(p, [[-26, 90], [26, 90], [66, 262], [-50, 262]], day, time === 'night' ? 0.12 : 0.26, 0.8));
        paint(fg, box(-44, 60, 88, 18), ramp('#1f4a3c'), { sh: 1, hi: 1 });
        bigText(fg, -38, 64, 'WAY OUT', [244, 250, 240], 2);
        for (let k = 0; k < 5; k++)
            fg.rect(32 - k, 64 + k, 1 + k * 2, 1, [244, 250, 240]);
        fg.rect(31, 69, 3, 5, [244, 250, 240]);
        // Two pigeons who came down for the crumbs. They're off if you come near, and back.
        c.touch.push({ id: 'pigeons', kind: 'poke', x: -40, y: 226, w: 62, h: 28 });
        c.live.push((p, m) => {
            const s = m.since('pigeons');
            for (const [k, [x0, d]] of [[-28, 1], [16, -1]].entries()) {
                const u = s < 5 ? Math.min(1, (s - k * 0.15) / 1.2, (5 - s) / 1.4) : 0;
                const fly = Math.max(0, u) ** 0.8;
                const walk = Math.round(Math.sin(m.clock * 0.35 + k * 2) * 7);
                const [x, y] = [Math.round(x0 + walk * (1 - fly) - x0 * fly * 0.6), Math.round(248 - fly * 146 + k * 3)];
                const peck = fly > 0 ? 0 : m.on ? (mod(m.near + k, 2) === 0 && dip(m.t) > 0.4 ? 3 : 0) : mod(m.clock + k * 1.7, 4) < 0.3 ? 4 : 0;
                const grey = ramp(tintOf(c)(hex(k ? '#8a90a8' : '#a09aa8')));
                if (!fly)
                    shadow(p, x, y + 1, 7, 0.2);
                paint(p, blob([[x - d * 10, y - 4], [x - d * 3, y - 8], [x + d * 5, y - 8], [x + d * 6, y - 3], [x, y]]), grey, { sh: 1, hi: 1 });
                if (fly) {
                    const flap = Math.sin(m.clock * 26 + k) * 8;
                    paint(p, poly([[x - 4, y - 6], [x + 4, y - 6], [x - d * 4, y - 8 - flap]]), grey, { sh: 1, hi: 1 });
                }
                else
                    for (const e of [-1, 2])
                        p.rect(x + e, y, 1, 2, tintOf(c)(hex('#d8705a')));
                paint(p, ell(x + d * (7 + (peck ? 2 : 0)), y - 10 + peck * 2, 3), ramp(tintOf(c)(hex(k ? '#4a7a74' : '#6a5a8a'))), { sh: 1, hi: 1 });
                p.rect(x + d * (10 + (peck ? 2 : 0)) - (d < 0 ? 1 : 0), y - 10 + peck * 2, 2, 1, tintOf(c)(hex('#e8c878')));
            }
        });
    });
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
        [40, 226, { top: '#4f7a9a', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'short', arms: 'fold' }],
        [546, 230, { top: '#d9a13f', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'bun', arms: 'glass' }],
        [428, 228, { top: '#7a4f8f', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'long', arms: 'down' }],
        [630, 226, { top: '#3f7a5a', skin: '#8d5636', hair: '#a3a3ab', hairStyle: 'cap', arms: 'fold' }],
        [86, 230, { top: '#c8483f', skin: '#eec1a0', hair: '#e0bd6a', hairStyle: 'short', arms: 'glass' }],
    ];
    const there = { dawn: [0, 3], day: [0, 1, 2, 3], dusk: [0, 1, 2, 3, 4], night: [2] }[time];
    c.live.push((p, m) => {
        const sh = { ambient: c.figure.ambient, rim: c.figure.rim.col, a: 0.4, side: 1 };
        for (const k of there) {
            const [x, y, l] = waiting[k];
            shadow(p, x, y, 9, 0.25);
            extra(p, x, y, { ...l, shade: sh }, m.t + k * 0.5, 0.55 * m.energy, m.pace);
        }
    });
    // Whoever drums on buckets here, and the hat.
    moved(c, -66, () => {
        c.touch.push({ id: 'drummer', kind: 'poke', x: -26, y: 192, w: 54, h: 60 });
        c.live.push((p, m) => {
            const t = tintOf(c);
            const s = m.since('drummer');
            const going = m.on || s < 3;
            const q = s < 3 ? m.clock * 5 : m.t * 2;
            const hit = going ? Math.max(0, 1 - mod(q, 1) * 2.4) : 0;
            const which = mod(Math.floor(q), 2);
            shadow(p, 0, 246, 26, 0.28);
            extra(p, 0, 240, { top: '#e0b04a', bottom: '#3a3f5c', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'cap', arms: 'fold', shade: { ambient: c.figure.ambient, rim: c.figure.rim.col, a: 0.4, side: 1 } }, m.t, 0.2 + 0.5 * m.energy, m.pace);
            // (The red one's his bass drum: the floor round it knows.)
            glowAt(p, -12, 248, 44, 12, [255, 190, 130], 0.5 * m.bass);
            for (const [k, x] of [-12, 12].entries()) {
                const on = which === k ? hit : 0;
                const tub = ramp(t(k ? [226, 224, 230] : hex('#e2574c')));
                paint(p, poly([[x - 8, 232 + on], [x + 8, 232 + on], [x + 11, 248], [x - 11, 248]]), tub, { sh: 3, hi: 1 });
                paint(p, ell(x, 232 + Math.round(on), 8, 2), tub, { sh: 0, hi: 1 });
                // A stick to each, up and down in turn.
                const up = which === k ? 9 * (1 - hit) : 3;
                p.line(x * 0.8, 222, x, 230 - up, t(hex('#f0d8a8')));
                p.rect(x - 1, 229 - up, 2, 2, t(hex('#f0d8a8')));
                if (on > 0.5)
                    for (const e of [-1, 1])
                        p.line(x + e * 9, 229, x + e * 12, 226, [255, 250, 230]);
            }
            paint(p, ell(34, 252, 11, 3), ramp(t(hex('#4a3a44'))), { sh: 1, hi: 1 });
            paint(p, blob([[28, 252], [28, 246], [34, 244], [40, 246], [40, 252]]), ramp(t(hex('#4a3a44'))), { sh: 1, hi: 1 });
            for (const [x, y] of [[31, 246], [34, 245], [37, 247]])
                p.rect(x, y, 2, 1, [255, 220, 120]);
            if (s < 0.6)
                p.rect(34, 206 + (s / 0.6) ** 2 * 38, 2, 2, [255, 230, 140]);
        });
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
                glowAt(p, x, 10, 80, 30, [226, 244, 255], 0.3 + 0.1 * m.pulse + 0.2 * m.mids);
        });
    }
    if (time === 'night' && B > 288)
        c.live.push((p, m) => {
            const x = L + mod(m.clock * 26, R - L + 200);
            p.rect(x, edge + 18, 6, 3, [90, 84, 100]);
            p.rect(x + 6, edge + 17, 2, 2, [90, 84, 100]);
            p.line(x, edge + 20, x - 5, edge + 19, [130, 110, 120]);
        });
    // Close to: a column to the left, a bin to the right.
    const post = ramp(mix(pal.primary, hex('#5a6a7a'), 0.4));
    paint(c.close, box(c.edge.l + 4, T - 2, 30, B - T + 8), post, { sh: 9, hi: 2 });
    for (let y = 12; y < B; y += 20)
        for (const u of [9, 28])
            c.close.rect(c.edge.l + u, y, 3, 3, post[4]);
    const bin = c.edge.r - 30;
    paint(c.close, poly([[bin - 20, B - 52], [bin + 20, B - 52], [bin + 17, B + 6], [bin - 17, B + 6]]), ramp('#4a5a58'), { sh: 5, hi: 1 });
    for (let k = -3; k <= 3; k++)
        c.close.line(bin + k * 5.4, B - 46, bin + k * 4.6, B + 4, hex('#2e3a3c'));
    paint(c.close, box(bin - 22, B - 55, 44, 6), ramp('#6a7a78'), { sh: 1, hi: 1 });
}
