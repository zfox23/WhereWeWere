/** Band Class art — the back room of a bar: a stage not much bigger than the band, inside an arch of bulbs. */
import { hex, mix } from '../pixel';
import { beam, rough, speck, tone, vivid } from './canvas';
import { dip, swing } from './dance';
import { INK, blob, boards, box, ell, extra, flat, glowAt, limb, mod, motes, moved, paint, poly, ramp, shadow } from './stage';
import { drink, glints } from './homes';
import { bar } from './lights';
import { bigText, lamp } from './scenery';
import { tones } from './land';
import { hang } from './prints';
export function backroom(c) {
    const { fg, near, L, R, T, B, pal, time } = c;
    const amb = { dawn: [150, 112, 108], day: [196, 164, 142], dusk: [126, 82, 74], night: [96, 60, 60] };
    c.ambient = amb[time];
    c.dark = true;
    const lit = c.is('arch');
    c.figure = { ambient: lit ? [250, 218, 188] : [206, 184, 180], rim: { col: lit ? [255, 196, 110] : [200, 190, 220], a: 0.75, side: 1 } };
    c.floor = [[148, 284], [348, 286], [-28, 288], [511, 288]];
    c.wall = [[62, 84], [424, 84]];
    c.gear = [300, 282];
    // --- the room round it: panelling below, plaster above, hung with pictures ---
    const plaster = tones('#2c2226', '#443436', '#5e4846', '#785e58', '#947670');
    const wood = tones('#24140f', '#40241a', '#623a28', '#885438', '#b07850');
    for (let y = T; y < 226; y++)
        for (let x = L; x < R; x++) {
            if (y < 150)
                fg.set(x, y, tone(plaster, 0.46 + (rough(x / 26, y / 20, 3) - 0.5) * 0.9, x, y));
            else {
                const u = mod(x, 34);
                const v = y - 150;
                const edge = u < 1 || (u > 4 && u < 6) || u > 32 || v < 2 || (v > 8 && v < 10);
                fg.set(x, y, tone(wood, 0.5 + (rough(x / 2.6, y / 26, 4, 3) - 0.5) * 1 + (edge ? (u < 1 || v > 8 ? -0.3 : 0.24) : 0), x, y));
            }
        }
    paint(fg, box(L - 2, 146, R - L + 4, 5), ramp('#8a5438'), { sh: 1, hi: 1 });
    // Photographs of nights and places.
    hang(fg, -10, 44, 'bridge', hex('#3a2620'));
    hang(fg, -12, 108, 'eclipse', hex('#c89a4a'));
    hang(fg, 64, 58, 'lanterns', hex('#5a3a2c'));
    hang(fg, 470, 44, 'gate', hex('#c89a4a'));
    hang(fg, 694, 104, 'umbrella', hex('#3a2620'));
    hang(fg, 388, 54, 'balloon', hex('#5a3a2c'));
    for (let x = -290, k = 0; x > L; x -= 74, k++)
        hang(fg, x, 60 + (k % 2) * 34, ['kirkjufell', 'stars', 'castle'][k % 3], hex(k % 2 ? '#c89a4a' : '#3a2620'));
    for (let x = 762, k = 0; x < R; x += 74, k++)
        hang(fg, x, 60 + (k % 2) * 34, ['fuji', 'cove', 'jelly', 'canopy'][k % 4], hex(k % 2 ? '#3a2620' : '#c89a4a'));
    // --- the alcove: red paper, a brass lattice, a pressed-tin ceiling ---
    const [AX, AY, RX, RY] = [240, 168, 128, 132];
    const arch = (x, y, k = 1) => (y > AY ? Math.abs(x - AX) < RX * k : ((x - AX) / (RX * k)) ** 2 + ((y - AY) / (RY * k)) ** 2 < 1);
    const paper = tones('#3a0c12', '#5c141a', '#801e22', '#a42e2c', '#c84a3c');
    const brass = tones('#3a2810', '#6a4a1c', '#a0742c', '#d4a848', '#f8dc88');
    for (let y = AY - RY; y < 226; y++)
        for (let x = AX - RX; x <= AX + RX; x++) {
            if (!arch(x, y, 0.93))
                continue;
            // Damask: a leaf and its mirror, over and over.
            const u = Math.abs(mod(x, 22) - 11);
            const v = mod(y + (Math.floor(x / 22) % 2 ? 15 : 0), 30);
            const leaf = Math.hypot(u - 3 - 2 * Math.sin(v * 0.4), (v - 15) * 0.42) < 3.4 || (u < 1.4 && v > 5 && v < 25) || Math.abs(u - (v - 4) * 0.4) < 0.8;
            let col = tone(paper, 0.4 + (leaf ? 0.26 : 0) + (rough(x / 30, y / 30, 6) - 0.5) * 0.4 - Math.abs(x - AX) / 900, x, y);
            if (y > 128 && y < 186) {
                const g = mod(x + y, 8) < 1.4 || mod(x - y, 8) < 1.4;
                col = g ? tone(brass, 0.55 + (y < 134 ? 0.3 : 0) - (y - 128) * 0.004, x, y) : mix(col, INK, 0.5);
                if (y < 131 || y > 183)
                    col = tone(brass, y < 131 ? 0.85 : 0.4, x, y);
            }
            fg.set(x, y, col);
        }
    for (let y = AY - RY; y < 70; y++)
        for (let x = AX - RX; x <= AX + RX; x++)
            if (arch(x, y, 0.93) && y < 52 + (x - AX) ** 2 * 0.0012) {
                const u = mod((x - AX) * (1 + (70 - y) * 0.012), 13);
                const v = mod(y, 9);
                fg.set(x, y, tone(brass, 0.36 + (u < 1.5 || v < 1.5 ? 0.3 : 0) + (Math.hypot(u - 7, v - 5) < 2.4 ? 0.22 : 0), x, y));
            }
    // The arch itself, a deep moulding with a groove for the bulbs.
    const frame = tones('#2c1410', '#54281c', '#84442c', '#b46c40', '#e0a468');
    for (let y = AY - RY - 8; y < 216; y++)
        for (let x = AX - RX - 12; x <= AX + RX + 12; x++) {
            if (!arch(x, y, 1.07) || arch(x, y, 0.93))
                continue;
            const e = y > AY ? Math.abs(x - AX) / RX : Math.sqrt(((x - AX) / RX) ** 2 + ((y - AY) / RY) ** 2);
            fg.set(x, y, tone(frame, 0.5 + (Math.abs(e - 1) < 0.025 ? -0.36 : 0) + (e > 1.05 || (e > 0.965 && e < 0.975) ? 0.3 : 0) + (e < 0.94 ? -0.2 : 0) + (rough(x / 8, y / 8, 7, 2) - 0.5) * 0.3, x, y));
        }
    const bulbs = [];
    for (let y = 208; y > AY; y -= 9)
        bulbs.push([AX - RX, y]);
    for (let k = 0; k <= 38; k++)
        bulbs.push([AX - Math.cos((k / 38) * Math.PI) * RX, AY - Math.sin((k / 38) * Math.PI) * RY]);
    for (let y = AY + 9; y < 212; y += 9)
        bulbs.push([AX + RX, y]);
    c.touch.push({ id: 'arch', kind: 'flip', x: 104, y: 60, w: 30, h: 150 }, { id: 'arch', kind: 'flip', x: 346, y: 60, w: 30, h: 150 });
    if (lit)
        c.lights.push({ x: 240, y: 110, rx: 170, ry: 150, col: [255, 170, 80], a: 1.25 }, { x: 240, y: 260, rx: 210, ry: 70, col: [255, 180, 96], a: 1 });
    c.live.push((p, m) => {
        bulbs.forEach(([x, y], k) => {
            // Up from either foot to the crown, they have the lows, the middle and the highs; and one in four runs ahead with the beat.
            const u = 1 - Math.abs(k / (bulbs.length - 1) - 0.5) * 2;
            const run = mod(k - Math.floor(m.t * 4), 4) === 0 ? 1 : 0;
            const chase = m.on ? Math.min(1, 0.42 + 0.5 * bar(m, Math.floor(u * 8.99), 9) + 0.22 * run) : 0.86;
            p.rect(x - 1, y - 1, 3, 3, lit ? mix([224, 130, 50], [255, 252, 230], chase) : [116, 96, 90]);
            if (lit)
                glowAt(p, x, y, 11, 11, [255, 186, 90], 0.62 * chase);
        });
    });
    // LIVE TONIGHT, in tubes over the top.
    c.touch.push({ id: 'sign', kind: 'flip', x: 170, y: 6, w: 140, h: 26 });
    const sign = c.is('sign', time !== 'day');
    c.live.push((p, m) => {
        const col = vivid(pal.accent, 0.66);
        const a = !sign ? 0.12 : m.on ? 0.62 + 0.1 * m.pulse + 0.28 * m.mids : mod(m.clock, 7) < 0.12 ? 0.3 : 0.92;
        bigText(p, 172, 10, 'LIVE', mix(hex('#5a4448'), col, a), 3);
        bigText(p, 226, 10, 'TONIGHT', mix(hex('#5a4448'), vivid(pal.primary, 0.66), a), 3);
        if (sign)
            glowAt(p, 240, 17, 92, 26, col, 0.14 * a + (m.on ? 0.3 * m.mids : 0.16));
    });
    // --- the stage: boards, a rug, monitors at the lip ---
    boards(c, 214, 150, hex('#8a5438'), 13);
    for (let x = L; x < AX - RX - 8; x++)
        for (let y = 214; y < B; y++)
            fg.set(x, y, tone(tones('#1c1214', '#2e1e1e', '#44302c', '#5c443c'), 0.46 + (rough(x / 12, y / 3, 8) - 0.5) * 1.1, x, y));
    for (let x = AX + RX + 9; x < R; x++)
        for (let y = 214; y < B; y++)
            fg.set(x, y, tone(tones('#1c1214', '#2e1e1e', '#44302c', '#5c443c'), 0.46 + (rough(x / 12, y / 3, 8) - 0.5) * 1.1, x, y));
    // The stage's edge, a step down to the room.
    for (const e of [-1, 1])
        for (let y = 214; y < B; y++) {
            const x = 240 + e * (RX + 9);
            fg.rect(x - 2, y, 5, 1, y < 217 ? hex('#c07a4a') : hex('#3a2018'));
            fg.rect(x - e, y, 1, 1, hex('#a4643c'));
        }
    for (let y = 254; y < Math.min(B, 292); y++) {
        const half = 62 + (y - 254) * 0.5;
        for (let i = -Math.round(half); i <= half; i++) {
            const [u, v] = [Math.abs(i) / half, (y - 254) / 38];
            const e = Math.max(u, Math.abs(v - 0.5) * 2);
            const col = e > 0.92 ? hex('#5a1c24') : e > 0.8 ? (mod(Math.floor(i / 4) + Math.floor(y / 3), 2) ? pal.accent : hex('#e8d0a0')) : e > 0.74 ? hex('#2c2440') : mod(Math.floor(i / 7) + Math.floor(y / 5), 2) ? mix(pal.primary, hex('#5a1c2c'), 0.6) : hex('#6a2430');
            fg.set(240 + i, y, mix(col, hex('#8a6a58'), rough(i / 9, y / 4, 9, 3) > 0.56 ? 0.3 : 0.08));
        }
    }
    // --- the band, packed in ---
    const shade = (side) => ({ ambient: lit ? [226, 176, 146] : c.figure.ambient, rim: lit ? [255, 200, 110] : [190, 180, 214], a: 0.8, side });
    const t = (v) => v.map((q, i) => (q * (lit ? [240, 196, 160][i] : c.figure.ambient[i])) / 255);
    c.live.push((p, m) => {
        const amp = 0.25 + 0.75 * m.energy;
        // Drums at the back.
        extra(p, 240, 202, { top: '#2c3040', skin: '#d9a07a', hair: '#5a3a2a', hairStyle: 'cap', arms: m.on && dip(m.t) < 0.5 ? 'up' : 'glass', shade: shade(1) }, m.t, amp, m.pace);
        const drum = ramp(t(vivid(pal.secondary, 0.5)));
        for (const [x, y, r] of [[214, 194, 9], [266, 194, 9]])
            paint(p, box(x - r, y - 7, r * 2, 14), drum, { sh: 2, hi: 1 });
        paint(p, ell(240, 204, 15, 14), drum, { sh: 3, hi: 1 });
        paint(p, ell(240, 204, 12, 11), ramp(t(hex('#f0e6d6'))), { sh: 1, hi: 0 });
        if (m.bass > 0.1)
            flat(p, ell(240, 204, 5 + 5 * m.bass, 4 + 5 * m.bass), t([255, 250, 240]), Math.min(1, 0.3 + 0.7 * m.bass * (0.5 + 0.5 * m.pulse)));
        glowAt(p, 240, 206, 40, 28, [255, 196, 130], 0.4 * m.bass);
        for (const [x, k] of [[200, 1], [282, -1]]) {
            p.line(x, 168, x, 210, t(hex('#b9bfd0')));
            paint(p, poly([[x - 12, 168 - k * 3 * m.pulse], [x, 165], [x + 12, 168 + k * 3 * m.pulse], [x, 170]]), ramp(t(hex('#e3ab3a'))), { sh: 0, hi: 1 });
        }
        // Two saxophones on one side, a bass on the other, keys squeezed in the corner.
        for (const [x, y, top, skin, hair, style, k] of [[142, 218, '#e8d8c0', '#eec1a0', '#e0bd6a', 'long', 0], [170, 214, '#2c4a5a', '#8d5636', '#2b2333', 'short', 1]]) {
            extra(p, x, y, { top, skin, hair, hairStyle: style, arms: 'glass', shade: shade(1) }, m.t + k, amp, m.pace);
            const s = m.on && swing(m.t + k) > 0 ? 1 : 0;
            const gold = ramp(t(hex('#e8b03a')));
            paint(p, limb([[x + 4 + s, y - 25], [x + 9 + s, y - 22], [x + 8 + s, y - 8], [x + 13 + s, y - 5], [x + 17 + s, y - 13]], [1, 1.4, 1.9, 2.4, 3.2]), gold, { sh: 1, hi: 1 });
            if (m.on && mod(Math.floor(m.t) + k, 2))
                glowAt(p, x + 17 + s, y - 14, 9, 9, [255, 230, 150], 0.6 * m.pulse);
        }
        extra(p, 326, 216, { top: '#f0e4d4', skin: '#d9a07a', hair: '#4a2a1c', hairStyle: 'long', arms: 'glass', shade: shade(-1) }, m.t + 1, amp, m.pace);
        paint(p, limb([[318, 204], [344, 186]], [1.6, 1.2]), ramp(t(hex('#8a5a3c'))), { sh: 0 });
        paint(p, blob([[308, 210], [310, 200], [320, 199], [325, 206], [318, 213]]), ramp(t(hex('#a8442c'))), { sh: 2, hi: 1 });
        paint(p, box(342, 170, 8, 5), ramp(t(hex('#8a5a3c'))), { sh: 1 });
        p.rect(350, 206, 1, 12, INK);
    });
    // A piano against the alcove wall; a mic; monitors.
    paint(fg, box(116, 184, 7, 32), ramp('#3a2620'), { sh: 1, hi: 1 });
    for (const x of [148, 334]) {
        paint(fg, poly([[x - 17, 252], [x - 12, 236], [x + 14, 236], [x + 18, 252]]), ramp('#2c2834'), { sh: 3, hi: 1 });
        fg.rect(x - 9, 240, 20, 9, hex('#17141c'));
        for (let i = 0; i < 6; i++)
            fg.rect(x - 8 + i * 3, 241 + (i % 2), 1, 7, hex('#3a3644'));
    }
    // --- the desk on the wall, its meters going ---
    moved(c, 18, () => {
        paint(fg, box(394, 158, 66, 54), ramp('#6a4028'), { sh: 3, hi: 1 });
        fg.rect(399, 163, 56, 44, hex('#1c1a22'));
        for (let i = 0; i < 9; i++)
            for (let j = 0; j < 4; j++) {
                fg.rect(402 + i * 5, 166 + j * 5, 2, 2, hex(['#c8c4d0', '#d8504a', '#5a9ad8', '#e8c84a'][j]));
                fg.set(402 + i * 5, 165 + j * 5, hex('#ffffff'));
            }
        for (let k = 0; k < 4; k++)
            for (let i = 0; i < 26; i++)
                fg.set(404 + k * 12 + i * 0.3 + Math.sin(i * 0.3 + k) * 3, 206 + i * 0.7, hex(['#c8303a', '#2c2834', '#e8b83a', '#3f6fae'][k]));
        c.touch.push({ id: 'desk', kind: 'poke', x: 394, y: 158, w: 66, h: 54 });
        c.live.push((p, m) => {
            for (let i = 0; i < 9; i++) {
                const s = m.since('desk') < 1.2 ? 1 - m.since('desk') / 1.2 : 0;
                const v = Math.max(s, [m.bass, m.mids, m.highs][i % 3] * (0.55 + 0.45 * Math.sin(i * 2.3 + m.t * 2)));
                for (let q = 0; q < 6; q++)
                    p.rect(402 + i * 5, 202 - q * 2, 3, 1, q / 6 < v ? (q > 4 ? [255, 80, 60] : q > 3 ? [255, 210, 90] : [110, 255, 140]) : [44, 42, 54]);
                p.rect(448, 170 + i, 5, 1, i % 2 ? [60, 58, 72] : [40, 38, 50]);
            }
            glowAt(p, 426, 184, 40, 30, [255, 190, 120], 0.14 + 0.1 * m.mids);
        });
    });
    // A chandelier either side, all drops.
    for (const x of [40, 440]) {
        fg.line(x, T, x, 10, INK);
        c.lights.push({ x, y: 60, rx: 90, ry: 90, col: [255, 214, 150], a: time === 'day' ? 0.3 : 0.6 });
        c.live.push((p, m) => {
            const s = m.on ? swing(m.t, 2) * m.energy * 1.4 : Math.sin(m.clock * 0.7) * 0.6;
            for (let r = 0; r < 3; r++) {
                // (Each drop turns in its own time; the highs light more of them.)
                const half = [15, 10, 5][r];
                const y = 12 + r * 6;
                p.rect(x - half + s, y, half * 2 + 1, 1, t(hex('#d8b060')));
                for (let i = -half; i <= half; i += 3)
                    for (let j = 1; j < 5; j++)
                        p.set(x + i + s * (1 + j * 0.2), y + j, mix(mix(t(hex('#c8d4e0')), INK, 0.15), [255, 255, 250], Math.min(1, Math.max(0, Math.sin(m.clock * (1 + speck(i, r, 6)) + speck(i + r * 40, j, 5) * 9)) * (0.4 + 1.3 * m.highs))), 0.9);
            }
            for (let i = -12; i <= 12; i += 6) {
                p.rect(x + i + s, 8, 2, 4, [255, 240, 200]);
                glowAt(p, x + i + s, 9, 9, 9, [255, 214, 140], 0.6);
            }
            glowAt(p, x + s, 18, 30, 22, [226, 236, 255], 0.5 * m.highs);
            glints(p, m, [[x - 14 + s, 17], [x - 7 + s, 22], [x + 1 + s, 28], [x + 8 + s, 21], [x + 14 + s, 16]], [232, 240, 255]);
        });
    }
    // --- the room: small red tables, a candle on each, and whoever came ---
    const seats = [[28, 294, 0], [456, 294, 3]];
    for (let x = -82, k = 4; x > L - 20; x -= 112, k++)
        seats.push([x, 292 + (k % 2) * 4, k]);
    for (let x = 566, k = 7; x < R + 20; x += 112, k++)
        seats.push([x, 292 + (k % 2) * 4, k]);
    for (const [x, y] of seats)
        c.lights.push({ x, y: y - 14, rx: 50, ry: 30, col: [255, 176, 90], a: 0.8 });
    c.front.push((p, m) => {
        for (const [x, y, k] of seats) {
            if (y > B + 20)
                continue;
            shadow(p, x, y + 2, 24, 0.3);
            for (const e of [-1, 1])
                if (!(time === 'day' && (k + (e > 0 ? 1 : 0)) % 2)) {
                    // From behind: hair, shoulders, a hand up when it's good.
                    const px = x + e * 19;
                    const bob = m.on ? Math.round(dip(m.t) * 2.4 * (0.3 + 0.7 * m.energy)) : 0;
                    const coat = ramp(t(hex(['#8a4a3c', '#3a5a7a', '#6a4a7a', '#4a6a4a', '#c8a060'][mod(k * 2 + e, 5)])));
                    paint(p, blob([[px - 13, y + 14], [px - 11, y - 8 + bob], [px - 4, y - 12 + bob], [px + 4, y - 12 + bob], [px + 11, y - 8 + bob], [px + 13, y + 14]]), coat, { sh: 3, hi: 1 });
                    paint(p, ell(px, y - 21 + bob, 8, 9), ramp(t(hex(['#2b2333', '#6a3a24', '#d8b060', '#4a2f22', '#a04a2c'][mod(k + e * 2, 5)]))), { sh: 2, hi: 1 });
                    if (m.energy > 0.62 && (k + e) % 3 === 0)
                        paint(p, limb([[px + 10, y - 4 + bob], [px + 14, y - 20 + bob], [px + 11 + swing(m.t) * 3, y - 34 + bob]], [3.2, 2.6, 2.4]), ramp(t(hex('#c98f68'))), { sh: 1, hi: 1 });
                }
            paint(p, ell(x, y - 6, 15, 4), ramp(t(hex('#a82c2c'))), { sh: 1, hi: 1 });
            p.rect(x - 1, y - 3, 3, 18, t(hex('#3a2a28')));
            p.rect(x - 9, y - 14, 5, 7, t(hex('#e8c078')));
            p.rect(x - 9, y - 15, 5, 2, t([255, 250, 240]));
            p.rect(x + 1, y - 11, 5, 4, t(hex('#c8402c')));
            drink(p, m, x - 9, y - 12, 5, t(hex('#f0a838')));
            const w = Math.sin(m.clock * 9 + k) * 0.7;
            p.rect(x + 3 + w, y - 15 - (m.pulse > 0.5 ? 1 : 0), 1, 4, [255, 232, 150]);
            glowAt(p, x + 3, y - 13, 26, 20, [255, 180, 90], 0.44 + 0.34 * m.bass);
        }
    });
    c.live.push((p, m) => {
        if (lit)
            for (const [x, col] of [[190, vivid(pal.accent, 0.7)], [290, vivid(pal.primary, 0.7)]])
                beam(p, [[x - 2, 58], [x + 2, 58], [240 + (x - 240) * 0.2 + 34, 288], [240 + (x - 240) * 0.2 - 34, 288]], col, 0.07 + 0.05 * m.energy + 0.12 * (x < 240 ? m.bass : m.mids), 0.5);
        motes(p, 130, 70, 220, 170, 30, m.clock, [255, 220, 160], 0.6, 2 + 3 * m.energy);
    });
    // --- to the left: the way out, and a table of things to take home ---
    moved(c, -204, () => {
        paint(fg, box(-25, 86, 50, 130), ramp('#2c1a16'), { sh: 1, hi: 1 });
        paint(fg, box(-21, 90, 42, 126), ramp('#5a2a28'), { sh: 3, hi: 1 });
        for (const y of [150, 184])
            paint(fg, box(-15, y, 30, 26), ramp('#4a2220'), { sh: 1, hi: 1 });
        paint(fg, box(-14, 98, 28, 40), ramp('#c89a4a'), { sh: 1, hi: 1 });
        paint(fg, box(-20, 143, 40, 4), ramp('#c89a4a'), { sh: 1, hi: 1 });
        // The street through its glass, and what light gets in.
        const street = tones(...{ dawn: ['#e0a0a0', '#ffd8b0'], day: ['#cfe6f4', '#fffbe8'], dusk: ['#a04a78', '#ffa868'], night: ['#1a2050', '#3a4a8c'] }[time]);
        c.emit.push((p) => {
            for (let y = 101; y < 135; y++)
                for (let x = -11; x < 11; x++)
                    p.set(x, y, tone(street, 1 - (y - 101) / 40 + (rough(x / 5, y / 5, 7, 2) - 0.5) * 0.4, x, y));
            p.rect(-1, 101, 2, 34, hex('#7a5a2c'));
        });
        if (time === 'day') {
            c.lights.push({ x: 50, y: 230, rx: 130, ry: 90, col: [255, 244, 220], a: 0.7 });
            c.live.push((p) => beam(p, [[-11, 101], [11, 101], [150, 300], [40, 300]], [255, 244, 220], 0.16, 0.5));
        }
        paint(fg, box(-20, 64, 40, 16), ramp('#1c1a22'), { sh: 1, hi: 1 });
        c.live.push((p, m) => {
            bigText(p, -15, 67, 'EXIT', [120, 255, 170], 2, 0.8 + 0.2 * m.pulse);
            glowAt(p, 0, 72, 38, 24, [90, 255, 150], 0.3);
        });
    });
    moved(c, -98, () => {
        // T-shirts pinned up, one for each colour of theirs.
        for (const [x, y, col, k] of [[-30, 88, pal.primary, 0], [2, 84, hex('#2a2634'), 1], [34, 89, pal.accent, 2]]) {
            paint(fg, poly([[x - 6, y], [x + 6, y], [x + 15, y + 7], [x + 11, y + 14], [x + 8, y + 12], [x + 8, y + 32], [x - 8, y + 32], [x - 8, y + 12], [x - 11, y + 14], [x - 15, y + 7]]), ramp(col), { sh: 3, hi: 1 });
            const ink = k === 1 ? vivid(pal.secondary, 0.7) : hex('#fff6e4');
            if (k === 0)
                flat(fg, ell(x, y + 17, 5), ink);
            else if (k === 1)
                for (let q = 0; q < 5; q++)
                    fg.rect(x - 6 + q * 3, y + 22 - [4, 9, 6, 11, 5][q], 2, [4, 9, 6, 11, 5][q], ink);
            else
                paint(fg, poly([[x + 2, y + 10], [x - 5, y + 19], [x, y + 19], [x - 2, y + 26], [x + 5, y + 16], [x, y + 16]]), ramp(ink), { sh: 0, hi: 0, line: false });
        }
        lamp(c, 'merch-lamp', 0, 58, 'hang', hex('#c8503a'), { on: true, a: 0.9, rx: 100, ry: 130 });
        c.lights.push({ x: 0, y: 226, rx: 84, ry: 46, col: [255, 190, 116], a: 0.8 });
        c.touch.push({ id: 'merch', kind: 'poke', x: -52, y: 188, w: 104, h: 66 });
        c.live.push((p, m) => {
            const s = m.since('merch');
            extra(p, -8, 235, { top: '#3a5a6a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: s < 2.5 ? 'one' : 'fold', shade: { ambient: c.figure.ambient, rim: [255, 200, 130], a: 0.6, side: 1 } }, m.t, 0.2 + 0.6 * m.energy, m.pace);
        });
        // The table goes over them: a cloth, records, badges on a card, a jar for tips.
        shadow(near, 0, 254, 52, 0.3);
        paint(near, box(-50, 226, 100, 27), ramp(mix(pal.secondary, hex('#4a2430'), 0.55)), { sh: 3, hi: 1 });
        for (let x = -44; x < 48; x += 11)
            near.rect(x, 230, 2, 22, ramp(mix(pal.secondary, hex('#4a2430'), 0.55))[1]);
        paint(near, box(-53, 222, 106, 5), ramp('#8a5438'), { sh: 1, hi: 1 });
        for (let k = 0; k < 6; k++)
            paint(near, box(-46 + k * 4, 207 - (k % 3), 5, 16), ramp([pal.accent, hex('#e8dcc4'), pal.primary, hex('#34303f'), pal.secondary, hex('#c8503a')][k]), { sh: 1, hi: 0 });
        paint(near, box(-48, 212, 30, 11), ramp('#a9744a'), { sh: 2, hi: 1 });
        paint(near, box(6, 212, 16, 11), ramp('#f4ecd8'), { sh: 1, hi: 0 });
        for (let k = 0; k < 6; k++)
            near.rect(9 + (k % 3) * 4, 214 + (k > 2 ? 4 : 0), 3, 3, [pal.accent, pal.primary, hex('#3f86d8'), hex('#3fae7a'), hex('#e2574c'), hex('#8a5ad6')][k]);
        c.front.push((p, m) => {
            const s = m.since('merch');
            paint(p, box(32, 210, 12, 13), ramp(t(hex('#b8d0d8'))), { sh: 1, hi: 1 });
            p.rect(34, 216, 8, 5, t(hex('#e8b83a')));
            if (s < 0.7)
                p.rect(37, 184 + (s / 0.7) ** 2 * 30, 3, 3, [255, 224, 120]);
            else if (s < 1.1)
                glowAt(p, 38, 212, 16, 16, [255, 230, 140], 1 - (s - 0.7) / 0.4);
        });
    });
    // --- to the right: who's on next, a jukebox for between the sets, and the dartboard ---
    paint(fg, box(496, 92, 38, 48), ramp('#8a5438'), { sh: 1, hi: 1 });
    fg.rect(499, 95, 32, 42, hex('#22302c'));
    fg.text(505, 98, 'OPEN', [240, 244, 236]);
    fg.text(507, 105, 'MIC', [255, 220, 130]);
    for (let k = 0; k < 4; k++) {
        fg.rect(502, 115 + k * 5, 2, 1, [240, 244, 236], 0.9);
        fg.rect(506, 115 + k * 5, 10 + ((k * 7) % 11), 1, [220, 228, 220], 0.7);
    }
    fg.line(505, 120, 520, 120, [255, 140, 120]);
    moved(c, 584, () => {
        const body = ramp('#7a3a24');
        shadow(fg, 0, 224, 32, 0.34);
        const shell = blob([[-25, 222], [-26, 160], [-22, 140], [-10, 129], [0, 127], [10, 129], [22, 140], [26, 160], [25, 222]]);
        paint(fg, shell, body, { sh: 5, hi: 2 });
        paint(fg, box(-12, 150, 24, 18), ramp('#e3ab3a'), { sh: 1, hi: 1 });
        paint(fg, box(-15, 176, 30, 9), ramp('#f4ecd8'), { sh: 1, hi: 0 });
        for (let k = 0; k < 9; k++)
            fg.rect(-13 + k * 3, 178 + (k % 2) * 3, 2, 1, hex(k % 3 ? '#8a4a3c' : '#3a3a5a'));
        paint(fg, box(-15, 190, 30, 26), ramp('#4a2418'), { sh: 1, hi: 1 });
        for (let k = 0; k < 6; k++)
            fg.rect(-12 + k * 5, 193, 1, 20, hex('#c89a4a'));
        c.lights.push({ x: 0, y: 190, rx: 90, ry: 80, col: [255, 150, 110], a: 0.9 });
        c.touch.push({ id: 'jukebox', kind: 'poke', x: -26, y: 126, w: 52, h: 98 });
        c.live.push((p, m) => {
            const s = m.since('jukebox');
            const glow = [vivid(pal.accent, 0.62), hex('#ffb84a'), vivid(pal.primary, 0.62)];
            // Tubes round its shoulders, the colours running up them; bubbles in those.
            const run = m.roll * 2 + (s < 2 ? (2 - s) ** 2 * -4 : 0);
            for (let k = 0; k < 40; k++) {
                const v = k / 39;
                const [x, y] = v < 0.3 ? [-20, 216 - (v / 0.3) * 58] : v > 0.7 ? [20, 158 + ((v - 0.7) / 0.3) * 58] : [-Math.cos(((v - 0.3) / 0.4) * Math.PI) * 20, 158 - Math.sin(((v - 0.3) / 0.4) * Math.PI) * 24];
                const col = glow[mod(Math.floor(Math.min(v, 1 - v) * 12 - run), 3)];
                p.rect(x - 1.5, y - 1.5, 4, 4, mix(col, [255, 255, 240], 0.15 + 0.2 * m.pulse + 0.5 * m.highs * Math.max(0, Math.sin(m.clock * 2 + k * 2.4))));
            }
            // The record, going round behind the glass.
            paint(p, ell(0, 159, 10, 7), ramp([44, 38, 56]), { sh: 0, hi: 1 });
            p.rect(-2, 158, 5, 2, pal.accent);
            p.set(Math.cos(m.roll * Math.PI) * 7, 159 + Math.sin(m.roll * Math.PI) * 5, [230, 226, 244]);
            glowAt(p, 0, 166, 52, 62, [255, 170, 110], 0.2 + 0.3 * m.mids + (s < 2 ? 0.2 * (1 - s / 2) : 0));
        });
    });
    moved(c, 662, () => {
        paint(fg, box(-22, 84, 44, 44), ramp('#3a2620'), { sh: 2, hi: 1 });
        paint(fg, ell(0, 106, 18), ramp('#1c1a22'), { sh: 0, hi: 0 });
        for (let y = -15; y <= 15; y++)
            for (let x = -15; x <= 15; x++) {
                const d = Math.hypot(x, y);
                if (d > 15)
                    continue;
                const wedge = mod(Math.floor((Math.atan2(y, x) / Math.PI) * 8 + 0.5), 2);
                const ring = d > 13 || (d > 7 && d < 9);
                fg.set(x, 106 + y, d < 2 ? hex('#d8402c') : d < 3.4 ? hex('#3a8a4c') : ring ? hex(wedge ? '#d8402c' : '#3a8a4c') : hex(wedge ? '#f0e4c4' : '#2a2630'));
            }
        lamp(c, 'dart-lamp', 0, 58, 'hang', hex('#3f7a56'), { on: true, a: 0.8, rx: 80, ry: 110 });
        c.touch.push({ id: 'darts', kind: 'poke', x: -24, y: 82, w: 48, h: 48 });
        c.live.push((p, m) => {
            const s = m.since('darts');
            const dart = (x, y, col) => {
                p.line(x, y, x + 5, y + 2, t(hex('#d8d4e0')));
                p.rect(x + 5, y + 1, 3, 3, col);
            };
            dart(-8, 98, t(hex('#e8b83a')));
            dart(6, 111, t(hex('#e8b83a')));
            // Touched, one more: it's always the middle.
            if (s < 0.3)
                dart(70 * (1 - s / 0.3), 106 + 50 * (1 - s / 0.3) - 26 * Math.sin((s / 0.3) * Math.PI), vivid(pal.accent));
            else if (s < 6)
                dart(0, 106, vivid(pal.accent));
            if (s > 0.3 && s < 0.9)
                glowAt(p, 0, 106, 30, 30, [255, 240, 180], 1 - (s - 0.3) / 0.6);
        });
    });
    // Close to: the back of a chair to the left, bottles on somebody's table to the right.
    const [cl, cr, wood2] = [c.edge.l, c.edge.r, ramp('#6a3a28')];
    paint(c.close, blob([[cl + 4, B + 6], [cl + 6, B - 44], [cl + 18, B - 58], [cl + 46, B - 58], [cl + 58, B - 44], [cl + 60, B + 6]]), wood2, { sh: 5, hi: 1 });
    paint(c.close, blob([[cl + 12, B + 6], [cl + 14, B - 40], [cl + 22, B - 50], [cl + 42, B - 50], [cl + 50, B - 40], [cl + 52, B + 6]]), ramp('#9a2c30'), { sh: 4, hi: 1 });
    for (const [x, y] of [[24, 36], [40, 36], [32, 24], [24, 12], [40, 12]])
        c.close.rect(cl + x, B - y, 2, 2, hex('#5a1820'));
    paint(c.close, ell(cr - 16, B - 6, 62, 11), ramp('#a82c2c'), { sh: 2, hi: 1 });
    for (const [x, col, tall] of [[-34, '#4a7a4a', 46], [-18, '#8a5a2c', 40]])
        paint(c.close, blob([[cr + x - 6, B - 8], [cr + x - 6, B - tall * 0.62], [cr + x - 2, B - tall * 0.78], [cr + x - 2, B - tall - 8], [cr + x + 2, B - tall - 8], [cr + x + 2, B - tall * 0.78], [cr + x + 6, B - tall * 0.62], [cr + x + 6, B - 8]]), ramp(col), { sh: 3, hi: 1 });
    paint(c.close, poly([[cr - 58, B - 24], [cr - 46, B - 24], [cr - 47, B - 8], [cr - 57, B - 8]]), ramp('#d8b878'), { sh: 2, hi: 1 });
}
