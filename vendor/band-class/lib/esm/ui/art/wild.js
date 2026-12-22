/** Band Class art — out of town: a river in autumn, a ridge under the Milky Way, pink fields below Fuji, falls in Iceland, olive hills, old stones in the clouds, a cave of blue ice. */
import { Px, hex, mix, rng } from '../pixel';
import { bayer, noise, rough, speck, tone, vivid } from './canvas';
import { INK, blob, box, ell, extra, glowAt, limb, mod, motes, paint, passing, poly, ramp, screen, shadow } from './stage';
import { birds, daylight, isDark, ripples, sky, steam } from './scenery';
import { along, balloon, boulder, campfire, clouds, dye, falls, fir, folk, leafy, milkyWay, mirror, onlooker, range, sea, soil, tinter, tones, tuft } from './land';
const DECK = {
    dawn: ['#8a80aa', '#d09ab0', '#ffd8bc'], day: ['#a8b8cc', '#dfe6ec', '#ffffff'], dusk: ['#7a4478', '#d0607c', '#ffb87a'], night: ['#12153a', '#20244e', '#363a70'],
};
const low = (t) => t === 'dawn' || t === 'dusk';
const PINE = tones('#10241c', '#1c3a28', '#2c5438', '#43724a', '#64965c');
const STONE = tones('#5a5450', '#857c74', '#aea498', '#d2c8ba', '#f0e8da');
const lit = (c) => ({ ambient: c.figure.ambient, rim: c.figure.rim.col, a: c.figure.rim.a, side: c.figure.rim.side });
export function forest(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'night' ? { amb: [78, 90, 142] } : time === 'day' ? { amb: [244, 242, 230] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[170, 282], [340, 290], [112, 292], [396, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [304, 34] : time === 'night' ? [300, 44] : [216, 104];
    sky(c, L, T, R - L, 190 - T, { sun, r: 13, hour: h, clouds: 0 });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.1 : 0.55, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 18 } });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.55);
    range(bg, c, { top: along([[-300, 120], [60, 124], [130, 112], [186, 92], [226, 84], [262, 92], [320, 112], [420, 124], [900, 120]]), to: 192, cols: dye(tones('#26405a', '#3a5c74', '#54788a', '#7c9aa0'), h.amb, hz, 0.34), side: h.side, seed: 4, haze: hz, mist: 0.7 });
    // Its cap of cloud.
    for (let y = 74; y < 100; y++)
        for (let x = 170; x < 290; x++)
            if (rough(x / 20, y / 6, 5, 4) - Math.hypot((x - 226) / 90, (y - 84) / 20) * 0.4 > bayer(x, y) * 0.34 + 0.16)
                bg.set(x, y, mix(hex(DECK[time][2]), hz, 0.25), 0.85);
    // Rank behind rank of trees, turning: green firs, gold birch, red maple.
    const FALL = [tones('#6a2414', '#a83c1c', '#dc6428', '#f6943c', '#ffc868'), tones('#7a4a10', '#b87a18', '#e8ac2c', '#fcd454', '#fff2a0'), tones('#5a1a1c', '#8e2828', '#c43c34', '#e8644c', '#ff9c78'), tones('#3a4a1c', '#5c742a', '#8aa03a', '#bccc58', '#e4ec90')];
    const q = rng(c.seed + 11);
    for (const [y, s, step, far] of [[176, 30, 9, 0.5], [184, 44, 13, 0.3], [194, 62, 19, 0.12]])
        for (let x = L - 16; x < R + 20; x += step * (0.7 + q() * 0.6)) {
            const gap = Math.abs(x - 226) < 26 + (194 - y) * 0.6;
            const z = s * (0.75 + q() * 0.5) * (gap ? 0.55 : 1);
            if (q() < 0.38)
                fir(bg, Math.round(x), y + Math.round(q() * 4), z * 1.35, dye(PINE, h.amb, hz, far), h.side, Math.round(x * 3 + y));
            else
                leafy(bg, Math.round(x), y + Math.round(q() * 4), z, dye(FALL[Math.floor(q() * 4)], h.amb, hz, far), h.side, Math.round(x * 5 + y), { trunk: dye([hex('#8a7a70')], h.amb, hz, far)[0] });
        }
    // --- the river: wide, shallow, white between the stones ---
    const wet = mix(mix(hex('#6f98a4'), hex(h.sky[1]), 0.35), [255, 255, 255], time === 'day' ? 0.16 : 0);
    const near = (x) => 262 + 5 * Math.sin(x * 0.016 + 1) + (rough(x / 9, 1, 12, 3) - 0.5) * 7;
    sea(bg, c, { y0: 194, y1: 276, far: mix(wet, hz, 0.35), near: dye([hex('#4c7c86')], h.amb)[0], rough: 0.9 });
    const stones = [];
    const pale = dye(STONE, h.amb);
    for (let k = 0; k < Math.round((R - L) / 3.6); k++) {
        const v = q() ** 1.25;
        const y = 197 + v * 62;
        const x = L + q() * (R - L);
        const w = (2 + v * 13) * (0.4 + q() * 0.8);
        stones.push([x, y, w]);
    }
    stones.push([334, 246, 33], [154, 236, 26], [70, 250, 30], [420, 252, 24]);
    stones.sort((a, b) => a[1] - b[1]);
    for (const [i, [x, y, w]] of stones.entries())
        boulder(bg, x, y, w, w * (0.5 + speck(i, 2) * 0.3), i % 5 === 0 ? dye(tones('#6a4a38', '#946a4c', '#bc9068', '#dab890', '#f2dcbc'), h.amb) : pale, h.side, i + 20);
    c.liveBg.push((p, m) => {
        const white = mix([255, 255, 255], hex(h.sky[1]), dark ? 0.35 : 0.06);
        // Quick water, always on its way down to us.
        for (let k = 0; k < Math.round((R - L) * 0.62); k++) {
            const a = mod(k * 0.6180339 + (m.roll * 0.05 + m.clock * 0.03) * (0.7 + speck(k, 3) * 0.6), 1);
            const y = 196 + a * a * 66;
            const x = 240 + (speck(k, 1) - 0.5) * (R - L) * (0.62 + a * 0.5) + 6 * Math.sin(y * 0.2 + k);
            if (y > near(x))
                continue;
            p.rect(x, y, 2 + a * 7, 1, white, 0.3 + 0.4 * speck(k, 2) + 0.2 * m.highs);
        }
        // Foam below every stone; then the stones again, over it.
        for (const [i, [x, y, w]] of stones.entries()) {
            for (let j = -w - 2; j <= w + 2; j += 1.4)
                if (noise(j / 2.4 + i * 9, m.roll * 0.9 + m.clock * 0.6, 4) > 0.4)
                    p.rect(x + j, y + Math.abs(Math.sin(j * 0.6 + i)) * 1.6, 2, w > 8 ? 2 : 1, white, 0.9);
        }
    });
    // Someone with a pack sits out on the big one.
    c.touch.push({ id: 'hiker', kind: 'poke', x: 318, y: 196, w: 32, h: 34 });
    c.liveBg.push((p, m) => {
        const y = 226 - (m.since('hiker') < 0.6 ? Math.round(5 * Math.sin((m.since('hiker') / 0.6) * Math.PI)) : 0);
        const nod = m.on && mod(m.t, 1) < 0.4 ? 1 : 0;
        paint(p, limb([[330, y], [340, y + 1], [343, y + 9]], [3, 2.8, 2.2]), ramp(t(hex('#3a4458'))), { sh: 1, hi: 1 });
        paint(p, blob([[325, y + 2], [326, y - 12], [334, y - 13], [336, y + 1]]), ramp(t(hex('#2c3040'))), { sh: 2, hi: 1 });
        paint(p, blob([[319, y + 1], [319, y - 9], [325, y - 12], [328, y - 4], [327, y + 2]]), ramp(t(hex('#4a6a3c'))), { sh: 2, hi: 1 });
        p.rect(320, y - 5, 5, 2, t(hex('#e0a030')));
        paint(p, ell(331, y - 18 + nod, 5), ramp(t(hex('#5a3a2a'))), { sh: 2, hi: 1 });
        p.rect(326, y - 21 + nod, 10, 3, t(pal.accent));
    });
    // --- our bank: shingle and leaves ---
    soil(fg, c, { y0: near, cols: tones('#4c443e', '#6e6258', '#908272', '#b0a08c', '#d0c2ac'), horizon: 196, seed: 90, grit: 0.03 });
    for (let k = 0; k < Math.round((R - L) / 6); k++) {
        const x = L + q() * (R - L);
        const y = near(x) + 3 + q() * (B - near(x) - 4);
        if (Math.abs(x - 240) < 34 && y > 268)
            continue;
        boulder(fg, x, y, 2 + q() * 6, 2 + q() * 4, STONE, h.side, k + 300);
    }
    for (const [x, y, w, hh] of [[24, 292, 38, 26], [86, 280, 20, 14], [456, 290, 40, 28], [404, 276, 17, 11]]) {
        shadow(fg, x, y + 1, w, 0.3);
        boulder(fg, x, y, w, hh, STONE, h.side, x + 400);
        for (let i = -w; i < w; i++)
            for (let j = 0; j < 5; j++) {
                const top = hh * Math.sqrt(Math.max(0, 1 - (i / w) ** 2)) ** 0.75;
                if (rough((x + i) / 6, j / 4, 9, 2) > 0.5)
                    fg.set(x + i, y - top + 1 + j, [hex('#4a6a34'), hex('#6a8a3c'), hex('#8aac50')][Math.floor(speck(i, j) * 3)]);
            }
    }
    const leaf = [hex('#d85428'), hex('#f0a030'), hex('#b83430'), hex('#e8c848'), hex('#8a4420')];
    for (let k = 0; k < (R - L) * 1.1; k++) {
        const x = L + q() * (R - L);
        const y = near(x) + 2 + q() * (B - near(x));
        fg.rect(x, y, 2, 1, leaf[Math.floor(q() * 5)]);
        if (q() > 0.6)
            fg.set(x + (q() > 0.5 ? 1 : 0), y - 1, leaf[Math.floor(q() * 5)]);
    }
    // Two big trunks frame it, a mossy one down across the bank.
    const bark = tones('#2c211e', '#4a3830', '#6c5446', '#8e735e', '#b09880');
    const trunk = (x, w, lean) => {
        for (let y = T; y < 288; y++) {
            const v = (288 - y) / 288;
            const half = w * (0.62 + 0.38 * (1 - v) ** 3 + (y > 270 ? ((y - 270) / 18) ** 2 * 0.5 : 0));
            const cx = x + lean * v;
            for (let i = -Math.round(half); i <= half; i++) {
                const ridge = rough((cx + i) / 2.2, y / 22, x + 7, 3);
                fg.set(cx + i, y, tone(bark, 0.48 + (i / half) * h.side * 0.32 + (ridge - 0.5) * 1.5, Math.round(cx + i), y));
                if (y > 200 && rough((cx + i) / 5, y / 8, 31) > 0.58 - (y - 200) * 0.0012)
                    fg.set(cx + i, y, [hex('#3f5a2c'), hex('#5c7c38'), hex('#7ea048')][Math.floor(speck(Math.round(cx + i), y) * 3)]);
            }
        }
    };
    trunk(8, 17, 10);
    trunk(466, 13, -12);
    if (R > 560)
        trunk(R - 30, 16, -10);
    if (L < -70)
        trunk(L + 34, 14, 8);
    // Boughs hang in at the top.
    for (const [x, y, s, i] of [[-6, 74, 84, 1], [52, 40, 60, 0], [486, 66, 86, 0], [430, 32, 58, 3], [R - 16, 60, 80, 2], [L + 14, 52, 70, 1]])
        leafy(fg, x, y + s * 0.5, s, FALL[i], h.side, 700 + Math.round(x), { tall: 0.5, trunk: hex('#4a3830') });
    // A small fire in a ring of stones.
    const fire = c.is('campfire', time !== 'day');
    c.touch.push({ id: 'campfire', kind: 'flip', x: 120, y: 240, w: 44, h: 38 });
    for (let k = 0; k < 9; k++)
        boulder(fg, 142 + Math.cos(k * 0.7) * 18, 274 + Math.sin(k * 0.7) * 5, 4, 5, STONE, h.side, 500 + k);
    if (fire)
        c.lights.push({ x: 142, y: 270, rx: 190, ry: 70, col: [255, 160, 80], a: time === 'night' ? 1.3 : 0.6 });
    c.live.push((p, m) => {
        if (fire)
            campfire(p, 142, 273, m, 1.05);
        else {
            paint(p, limb([[132, 273], [152, 269]], [2.4, 2.4]), ramp(t(hex('#6a4030'))), { sh: 1 });
            paint(p, limb([[152, 273], [132, 269]], [2.4, 2.4]), ramp(t(hex('#4a3028'))), { sh: 1 });
        }
    });
    // A titmouse. It comes to a hand held out (touch the student's side of the log, or wait).
    c.touch.push({ id: 'bird', kind: 'poke', x: 268, y: 206, w: 32, h: 40 });
    c.front.push((p, m) => {
        if (time === 'night')
            return;
        const s = passing(m, 'bird', 31, 9, 20);
        const at = [398, 257];
        const to = [266, 206];
        const go = s < 1.4 ? s / 1.4 : s < 6.4 ? 1 : s < 7.8 ? 1 - (s - 6.4) / 1.4 : 0;
        const e = go * go * (3 - 2 * go);
        const fly = go > 0 && go < 1;
        const x = Math.round(at[0] + (to[0] - at[0]) * e);
        const y = Math.round(at[1] + (to[1] - at[1]) * e - Math.sin(e * Math.PI) * 22 - (m.on && !fly ? 1.4 * m.pulse : 0));
        const d = s < 6.4 ? -1 : 1;
        const gray = ramp(t(hex('#98a0ac')));
        if (fly) {
            const f = Math.floor(m.clock * 16) % 2;
            for (const w of [-1, 1])
                paint(p, poly([[x - 2, y - 2], [x + 3, y - 2], [x + w * 8 + 1, y - (f ? 11 : -4)], [x + w * 3 - 2, y - (f ? 8 : -3)]]), gray, { sh: 1, hi: 1 });
        }
        paint(p, blob([[x - 5 * d, y - 1], [x, y - 5], [x + 5 * d, y - 4], [x + 5 * d, y], [x, y + 2]]), gray, { sh: 1, hi: 1 });
        p.rect(x - 1, y, 4, 2, t(hex('#f0e6dc')));
        p.line(x - 5 * d, y - 1, x - 10 * d, y + (fly ? -1 : 1), gray[1]);
        paint(p, ell(x + 5 * d, y - 6, 3), gray, { sh: 0, hi: 1 });
        p.line(x + 4 * d, y - 9, x + 3 * d, y - 12, gray[2]);
        p.rect(x + 6 * d, y - 7, 1, 2, INK);
        p.rect(x + (d > 0 ? 8 : -9), y - 6, 2, 1, INK);
    });
    // Leaves, coming down.
    c.front.push((p, m) => {
        for (let k = 0; k < 34; k++) {
            const y = T + mod(k * 43.7 + m.clock * (11 + (k % 5) * 3) + m.ran.energy * 7, B - T);
            const x = L + mod(k * 71.3 + m.clock * 5, R - L) + Math.sin(m.clock * 1.5 + k) * 10;
            const turn = Math.floor(m.clock * 4 + k) % 3;
            p.rect(x, y, turn === 0 ? 3 : 2, turn === 1 ? 3 : 1 + (turn === 2 ? 1 : 0), t(leaf[k % 5]));
        }
        if (time === 'night')
            for (let k = 0; k < 16; k++) {
                const a = Math.sin(m.clock * 1.4 + k * 2);
                if (a > 0)
                    glowAt(p, L + ((k * 67) % (R - L)) + Math.sin(m.clock * 0.5 + k) * 16, 210 + ((k * 29) % 70), 6, 6, [220, 255, 120], a);
            }
    });
}
export function observatory(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const skies = { dawn: ['#1c2452', '#4a4a88', '#a8709c', '#f0a088', '#ffd49c'], day: ['#2a7aa8', '#5aa4c0', '#a4ccc8', '#f4dcae', '#ffd08a'], dusk: ['#0e1038', '#2a2360', '#6a3a8a', '#d0587f', '#ffa868'], night: ['#03050f', '#070c20', '#0c1a30', '#1c3438'] }[time];
    const h = daylight(c, { sky: skies, ...(time === 'day' ? { amb: [255, 232, 196], side: 1, sun: [255, 220, 150] } : {}) });
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[170, 284], [336, 286], [116, 292], [376, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const HZ = 176;
    const sun = time === 'night' ? [58, 146] : time === 'day' ? [296, 150] : [150, 158];
    sky(c, L, T, R - L, HZ + 6 - T, { sun, r: time === 'night' ? 3 : 10, hour: h, stars: 1.8, clouds: 0 });
    if (time !== 'day')
        milkyWay(c, 120, 372, HZ + 6, time === 'night' ? 48 : 34);
    if (time === 'day')
        for (let k = 0; k < 14; k++)
            for (let d = 14; d < 52; d++)
                if (bayer(Math.round(sun[0] + Math.cos(k * 0.449) * d), Math.round(sun[1] + Math.sin(k * 0.449) * d)) < 1 - d / 52)
                    bg.set(sun[0] + Math.cos(k * 0.449) * d, sun[1] + Math.sin(k * 0.449) * d, [255, 250, 224], 0.7);
    clouds(c, { cols: DECK[time], cover: time === 'day' ? 0.05 : 0, to: 120, low: low(time), hole: { x: sun[0], y: sun[1], r: 20 } });
    const hz = mix(hex(skies[skies.length - 1]), hex(h.far), 0.4);
    range(bg, c, { top: (x) => 164 - 7 * noise(x / 60, 2, 5) - 4 * noise(x / 19, 3, 5), to: 192, cols: dye(tones('#2a3450', '#3f4c68', '#5c6a82', '#8a94a0'), h.amb, hz, 0.45), side: h.side, seed: 41 });
    // Down in the valley: a sea of cloud, slowly turning over.
    const [ca, cb, cc] = (time === 'night' ? ['#16243c', '#26384e', '#3e5264'] : time === 'day' ? ['#c89a84', '#f2ccaa', '#fff4dc'] : DECK[time]).map(hex);
    c.liveBg.push((p, m) => {
        for (let y = 172; y < 258; y++) {
            const z = (y - 164) / 26;
            for (let x = L; x < R; x++) {
                const n = noise((x - 240) / (32 * z) + m.clock * 0.022, y / (5 * z), 6) * 0.62 + noise((x - 240) / (12 * z) - m.clock * 0.03, y / (2.6 * z), 7) * 0.38;
                if (y < 177 && n < 0.5 + (177 - y) * 0.05)
                    continue;
                p.set(x, y, tone([ca, mix(ca, cb, 0.5), cb, mix(cb, cc, 0.5), cc], n * 1.5 - 0.24 + (y < 184 ? 0.12 : 0), x, y));
            }
        }
        // Stars and what else is up there.
        if (time !== 'day') {
            for (let k = 0; k < 46; k++)
                if (Math.sin(m.clock * 2.4 + k * 1.9) > 0.9 - 0.6 * m.highs)
                    p.set(L + ((k * 97) % (R - L)), T + ((k * 53) % Math.max(1, 150 - T)), [255, 255, 255], 0.95);
            for (let k = 0; k < 7; k++) {
                const big = m.on && mod(Math.floor(m.t) + k, 4) === 0 ? m.pulse : 0;
                const [x, y] = [[96, 40], [180, 74], [262, 30], [330, 58], [404, 96], [436, 34], [40, 84]][k];
                p.rect(x, y, 2, 2, [255, 255, 246]);
                if (big > 0.05)
                    glowAt(p, x, y, 13, 13, [210, 224, 255], big);
            }
            const a = mod(m.clock * 0.11, 1);
            const s = m.since('sky-star') < 0.9 ? m.since('sky-star') / 0.9 : a < 0.06 ? a / 0.06 : 2;
            if (s < 1)
                for (let j = 0; j < 34; j++)
                    p.set(104 + s * 200 - j, 24 + s * 66 - j * 0.35, [255, 252, 230], (1 - j / 34) * (1 - s * 0.5));
        }
    });
    c.touch.push({ id: 'sky-star', kind: 'poke', x: 90, y: T, w: 300, h: 110 });
    // Ridges either side, coming up out of it.
    c.liveBg.push((p) => {
        p.blit(sides, L, T);
    });
    const sides = pxLike(bg);
    const slope = dye(time === 'day' ? tones('#3a2a1c', '#6a4a28', '#a07034', '#d09a48', '#f4cc7a') : tones('#1c2620', '#30402e', '#4c5e3c', '#74844e', '#a0a868'), h.amb, hz, 0.08);
    const shifted = { ...c, bg: sides };
    range(sides, shifted, { top: along([[-400, 150], [-60, 170], [20, 178], [90, 194], [160, 214], [190, 226]]), to: 250, cols: slope, side: h.side, seed: 43, sx: 14, sy: 22, relief: 1.7, till: 200 });
    range(sides, shifted, { top: along([[300, 226], [340, 206], [396, 182], [450, 160], [520, 140], [900, 110]]), to: 250, cols: slope, side: h.side, seed: 44, sx: 14, sy: 22, relief: 1.7, from: 296 });
    const q = rng(c.seed + 5);
    for (let k = 0; k < Math.round((R - L) / 5); k++) {
        const x = L + q() * (R - L);
        if (x > 150 && x < 330)
            continue;
        const y0 = x < 240 ? along([[-400, 154], [20, 184], [90, 200], [160, 220]])(x) : along([[300, 232], [396, 190], [450, 168], [900, 118]])(x);
        fir(sides, Math.round(x), Math.round(y0 + q() ** 0.7 * 46), 16 + q() * 22, dye(time === 'day' ? tones('#4a3014', '#7c541c', '#b88428', '#e8b444', '#ffe08a') : PINE, h.amb, hz, 0.05), h.side, k + 90);
    }
    sides.ox = 0;
    sides.oy = 0;
    // --- lanterns, let go from the valley ---
    const letting = c.is('lanterns', dark);
    c.touch.push({ id: 'lanterns', kind: 'flip', x: 196, y: 180, w: 100, h: 36 });
    c.liveBg.push((p, m) => {
        if (!letting)
            return;
        for (let k = 0; k < 44; k++) {
            const a = mod((m.clock * (0.013 + (k % 5) * 0.002) + m.ran.energy * 0.006) + k * 0.381966, 1);
            const far = speck(k, 1, 7);
            const s = 1 + (1 - far) * 3.4;
            const x = 240 + (speck(k, 2, 7) - 0.5) * (R - L) * (0.25 + a * 0.9) + Math.sin(m.clock * 0.4 + k) * 5;
            const y = 214 - a * (214 - T + 20) * (0.55 + 0.5 * (1 - far));
            const v = Math.min(1, a * 9) * Math.min(1, (1 - a) * 5);
            const beat = m.on && mod(k + Math.floor(m.t), 3) === 0 ? 0.35 * m.pulse : 0;
            for (let j = 0; j < s * 2.6; j++) {
                const w = s * (0.72 + 0.4 * Math.sin((1 - j / (s * 2.6)) * 2.2));
                p.rect(x - w, y - s * 1.3 + j, w * 2, 1, mix([214, 84, 24], [255, 232, 150], Math.min(1, j / (s * 2.6) + beat)), v);
            }
            glowAt(p, x, y, s * 3.6, s * 3.6, [255, 150, 60], (0.42 + beat) * v);
        }
    });
    // --- the ridge we're on ---
    const top = along([[-400, 236], [-20, 234], [14, 224], [30, 206], [44, 196], [66, 195], [78, 206], [96, 226], [130, 240], [200, 250], [290, 250], [360, 244], [420, 236], [470, 228], [900, 220]]);
    const rock = tones('#2c2a2e', '#4c484a', '#726a66', '#9a9086', '#c4b8a4');
    for (let x = L; x < R; x++) {
        const y0 = Math.round(top(x) + (rough(x / 8, 1, 45, 4) - 0.5) * 10);
        for (let y = y0; y < B; y++) {
            const z = Math.max(0.5, (y - 190) / 60);
            const crack = Math.abs(rough(x / (22 * z), y / (12 * z), 46, 3) - 0.5) < 0.014;
            const rel = (rough((x + 1.6) / (11 * z), y / (9 * z), 47) - rough((x - 1.6) / (11 * z), y / (9 * z), 47)) * h.side;
            fg.set(x, y, tone(rock, 0.5 + rel * 1.5 + (rough(x / (16 * z), y / (7 * z), 51) - 0.5) * 0.7 + (rough(x / 4, y / 4, 48, 2) - 0.5) * 0.4 - (crack ? 0.4 : 0) + (y < y0 + 2 ? 0.22 : 0), x, y));
            if (y > 252 && rough(x / 18, y / 7, 49) > 0.55)
                fg.set(x, y, tone(tones('#2e3a24', '#4a5a32', '#6c7c42', '#98a05a'), rough(x / 3, y / 3, 50, 2), x, y));
        }
    }
    const blades = time === 'day' ? tones('#5a4420', '#8a6a30', '#c09a48', '#e8c878', '#fff0b0') : tones('#3a4028', '#5c6438', '#848c50', '#aeb070');
    for (let k = 0; k < Math.round((R - L) / 13); k++) {
        const x = L + q() * (R - L);
        if (Math.abs(x - 240) < 36)
            continue;
        tuft(fg, x, Math.min(B, 300) - 2 - q() * 32 + (B > 300 ? q() * (B - 300) : 0), 0.5 + q() * 0.4, blades, q, 14);
    }
    // Someone up on the knob, looking; a cairn.
    c.live.push((p, m) => {
        const ink = dark ? mix(t(hex('#2c2a3c')), INK, 0.4) : t(hex('#4a3f58'));
        const y = 197;
        const nod = m.on && mod(m.t, 2) < 1 ? 1 : 0;
        paint(p, blob([[50, y], [50, y - 11], [57, y - 13], [60, y - 2], [68, y - 7], [71, y]]), ramp(ink), { sh: 1, hi: 1, line: false });
        paint(p, ell(56, y - 17 + nod, 4), ramp(t(hex('#6a4a34'))), { sh: 1, hi: 1, line: false });
    });
    for (const [i, w] of [8, 6, 5, 3].entries())
        boulder(fg, 408 + (i % 2), 240 - i * 5, w, 5, tones('#4a464a', '#726c6a', '#9c948a', '#c8beac'), h.side, 60 + i);
    // The telescope, and a tent with a lamp in it.
    const wood = ramp('#b98552');
    for (const s of [-1, 0, 1])
        paint(fg, limb([[150, 236], [150 + s * 14, 272 - (s ? 0 : 4)]], [1.6, 1.3]), wood, { sh: 1 });
    c.touch.push({ id: 'scope', kind: 'poke', x: 124, y: 200, w: 56, h: 74 });
    c.live.push((p, m) => {
        const s = m.since('scope');
        const a = -0.85 + (s < 4 ? Math.sin(s * 1.6) * 0.3 * (1 - s / 4) : 0) + Math.sin(m.clock * 0.2) * 0.05;
        const e = [150 + Math.cos(a) * 30, 234 + Math.sin(a) * 30];
        const b = [150 - Math.cos(a) * 19, 234 - Math.sin(a) * 19];
        paint(p, limb([b, e], [3, 5.4]), ramp(t(hex('#e8ebf2'))), { sh: 3, hi: 1 });
        paint(p, limb([[e[0] - Math.cos(a) * 4, e[1] - Math.sin(a) * 4], e], [6.4, 6.4]), ramp(t(pal.accent)), { sh: 1, hi: 1 });
        paint(p, limb([b, [b[0] - 2, b[1] - 5]], [2.2, 2.2]), ramp(t(hex('#4a4460'))), { sh: 0 });
    });
    const glow = c.is('tent', dark);
    c.touch.push({ id: 'tent', kind: 'flip', x: 392, y: 226, w: 88, h: 52 });
    shadow(fg, 436, 276, 44, 0.3);
    paint(fg, blob([[394, 276], [404, 246], [426, 230], [452, 232], [472, 250], [480, 276]]), ramp(glow ? mix(pal.primary, [255, 214, 140], 0.5) : pal.primary), { sh: glow ? 1 : 6, hi: 2 });
    paint(fg, blob([[416, 276], [420, 252], [432, 243], [444, 252], [448, 276]]), ramp(glow ? '#ffe2a0' : '#3a3448'), { sh: glow ? 0 : 3, hi: 0 });
    fg.line(426, 230, 418, 276, INK);
    fg.line(452, 232, 462, 276, INK);
    if (glow) {
        c.lights.push({ x: 432, y: 270, rx: 120, ry: 50, col: [255, 200, 120], a: dark ? 1 : 0.2 });
        c.live.push((p, m) => {
            glowAt(p, 434, 256, 60, 40, [255, 206, 130], 0.42 + 0.16 * m.pulse);
            p.rect(426 + Math.round(Math.sin(m.t * Math.PI) * 2), 258, 7, 18, [150, 92, 60], 0.7);
            p.circle(429 + Math.round(Math.sin(m.t * Math.PI) * 2), 255, 3, [150, 92, 60], 0.7);
        });
    }
}
const pxLike = (p) => {
    const q = new Px(p.w, p.h);
    q.ox = p.ox;
    q.oy = p.oy;
    return q;
};
export function garden(c) {
    const { bg, fg, L, R, T, B, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#6aa8d8', '#96c4e4', '#c4dfee', '#e8f2f4'] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[172, 284], [330, 286], [120, 292], [374, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [404, 38] : time === 'night' ? [404, 44] : [384, 134];
    sky(c, L, T, R - L, 184 - T, { sun, r: 12, hour: h, clouds: 0 });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.05 : 0.14, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 } });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.4);
    // Fuji, with snow in its gullies and a cloud for a hat.
    const fuji = (x) => 52 + Math.max(0, Math.abs(x - 168) - 13) ** 0.93 * 1.02 + (Math.abs(x - 168) < 13 ? 1.5 * Math.sin(x * 1.1) : 0);
    range(bg, c, { top: (x) => 158 - 8 * noise(x / 50, 1, 6), to: 186, cols: dye(tones('#3a5a6a', '#54788a', '#7a9aa4', '#a4bcba'), h.amb, hz, 0.45), side: h.side, seed: 71 });
    range(bg, c, { top: fuji, to: 186, cols: dye(tones('#34506c', '#4c6c88', '#6c8ca4', '#94acba'), h.amb, hz, 0.26), side: h.side, seed: 72, sx: 9, sy: 60, relief: 2.4, haze: hz, mist: 0.8, snow: () => 74, snowCols: dye(tones('#8ea6c8', '#bccce2', '#e2ebf5', '#ffffff'), h.amb, hz, 0.06) });
    for (let x = 118; x < 224; x++)
        for (let y = Math.round(fuji(x)) + 4; y < 128; y++) {
            const k = Math.round((x - 168) / (0.35 + (y - 50) / 60) / 2.6);
            if (speck(k, 3, 8) > 0.52 && y < 84 + speck(k, 4, 8) * 46 && noise(x / 1.6, y / 9, 9) > 0.34)
                bg.set(x, y, dye([[250, 252, 255]], h.amb, hz, 0.08)[0], 0.9);
        }
    for (let y = 36; y < 58; y++)
        for (let x = 130; x < 208; x++)
            if (1 - Math.hypot((x - 168) / 36, (y - 48) / 9) + (rough(x / 10, y / 4, 6, 4) - 0.5) * 1.3 > bayer(x, y) * 0.4)
                bg.set(x, y, tone(DECK[time].map(hex), 0.9 - (y - 38) * 0.035, x, y));
    // Woods along the lake, new green against dark.
    const FRESH = tones('#2c5a24', '#478430', '#6cae40', '#9cd45c', '#d0f090');
    const q = rng(c.seed + 13);
    for (const [y, s, step, far] of [[180, 26, 8, 0.3], [187, 36, 12, 0.1]])
        for (let x = L - 10; x < R + 12; x += step * (0.6 + q() * 0.7)) {
            const z = s * (0.7 + q() * 0.6);
            if (q() < 0.55)
                fir(bg, Math.round(x), y, z * 1.2, dye(PINE, h.amb, hz, far), h.side, Math.round(x * 3 + y));
            else
                leafy(bg, Math.round(x), y, z, dye(FRESH, h.amb, hz, far), h.side, Math.round(x * 5 + y), { full: 0.4 });
        }
    mirror(bg, c, { y0: 188, y1: 206, tint: mix(hex('#5a8a8a'), hex(h.sky[1]), dark ? 0.7 : 0.4), a: 0.42, squash: 1.6, wob: 2 });
    for (let k = 0; k < 24; k++)
        folk(bg, Math.round(L + q() * (R - L)), 190, 5, k, k % 2, (v) => dye([v], h.amb, hz, 0.1)[0]);
    c.liveBg.push((p, m) => ripples(p, L, R - L, 188, 206, m, mix(hex(h.sky[h.sky.length - 1]), [255, 255, 255], 0.5)));
    // --- the pink: moss phlox to the water's edge ---
    const PINK = tones('#7a1c5c', '#a82c80', '#d444a4', '#f070c4', '#ffb4e4', '#ffe8f6');
    const WHITE = tones('#a86a9c', '#d4a4c8', '#f0d0e8', '#ffffff', '#ffffff');
    const edge = (x) => 204 + 2.4 * Math.sin(x * 0.02);
    for (let y = 200; y < B; y++)
        for (let x = L; x < R; x++) {
            if (y < edge(x))
                continue;
            const z = (y - 190) / 44;
            const bed = rough((x - 240) / (44 * z), 6 / z, 81, 3);
            const mound = Math.sin((x - 240) / (5.4 * z) + 5 * noise((x - 240) / (20 * z), 9 / z, 82)) * Math.sin(38 / z);
            const n = rough((x - 240) / (3.4 * z), y / (2 * z), 83, 2);
            const cols = bed > 0.66 ? WHITE : PINK;
            let col = tone(cols, 0.52 + mound * 0.17 + (n - 0.5) * 0.85 + (bed - 0.5) * 0.7, x, y);
            if (n < 0.27 && speck(x, y, 3) > 0.6)
                col = tone(tones('#2c4a24', '#4a7034', '#74984c'), speck(x, y, 4), x, y);
            fg.set(x, y, col);
        }
    // Flowers you can see one by one, close to; they nod in turn.
    const near = Array.from({ length: Math.round((R - L) * 0.6) }, (_, i) => [Math.round(L + q() * (R - L)), Math.round(248 + q() ** 0.8 * (B - 250)), i]).filter(([x, y]) => Math.abs(x - 240) > 64 - (y - 256) * 0.1 || y < 254);
    for (const [x, y, i] of near) {
        const col = i % 6 === 0 ? hex('#ffffff') : i % 3 ? hex('#f884cc') : hex('#ffb8e4');
        for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
            fg.rect(x + a, y + b, 1, 1, col);
        fg.set(x, y, hex('#b82c70'));
    }
    c.live.push((p, m) => {
        for (const [x, y, i] of near) {
            const wave = m.on ? Math.max(0, 1 - Math.abs(mod(m.t * 40 - (x - L) - i, 160) - 14) / 14) * (0.3 + 0.7 * m.energy) : Math.max(0, Math.sin(m.clock * 0.8 + x * 0.02)) * 0.2;
            if (wave < 0.12)
                continue;
            const col = t(i % 6 === 0 ? [255, 255, 255] : mix(hex('#ff9cd8'), [255, 255, 255], 0.5 * wave));
            const up = Math.round(2 * wave);
            p.rect(x - 1, y - up, 3, 1, col);
            p.rect(x, y - 1 - up, 1, 3, col);
            p.set(x, y - up, t(hex('#e84c98')));
        }
    });
    // A path of planks to stand on, a low fence either side.
    for (let y = 252; y < B; y++) {
        const half = 38 + (y - 252) * 0.72;
        for (let i = -Math.round(half); i <= half; i++) {
            const row = Math.floor((y - 252) ** 1.08 / 7.4);
            const gap = Math.floor((y - 253) ** 1.08 / 7.4) !== row || y === 252;
            fg.set(240 + i, y, tone(tones('#5a4434', '#8a6a4c', '#b08c64', '#d0ae80'), 0.55 + (speck(row, 1, 7) - 0.5) * 0.4 + (rough((240 + i) / 14, y / 1.6, 8, 2) - 0.5) * 0.7 - (gap ? 0.5 : 0) - (Math.abs(i) > half - 2 ? 0.3 : 0), 240 + i, y));
        }
    }
    // --- a cherry in bloom, and a street lamp in among it ---
    const bark = ramp('#4a3634');
    paint(fg, limb([[2, 298], [10, 244], [24, 190], [18, 140]], [10, 7, 5, 3]), bark, { sh: 4, hi: 1 });
    paint(fg, limb([[20, 204], [52, 172], [92, 156]], [4, 2.6, 1.2]), bark, { sh: 1, hi: 1 });
    // (A cast-iron one, its glass frosted.)
    const lampOn = c.is('garden-lamp', time !== 'day');
    c.touch.push({ id: 'garden-lamp', kind: 'flip', x: 92, y: 168, w: 26, h: 106 });
    const iron = ramp('#34323e');
    paint(fg, limb([[105, 272], [105, 200]], [2, 1.5]), iron, { sh: 1, hi: 1 });
    for (const [y, w] of [[272, 6], [264, 4], [236, 3], [204, 4]])
        paint(fg, box(105 - w, y, w * 2 + 1, 3), iron, { sh: 1, hi: 1 });
    paint(fg, poly([[98, 184], [112, 184], [109, 201], [101, 201]]), ramp(lampOn ? '#ffe9b0' : '#c8d0cc'), { sh: 2, hi: 1 });
    paint(fg, blob([[96, 184], [98, 177], [105, 172], [112, 177], [114, 184]]), iron, { sh: 2, hi: 1 });
    fg.rect(105, 168, 1, 5, iron[1]);
    if (lampOn) {
        c.lights.push({ x: 105, y: 226, rx: 130, ry: 80, col: [255, 206, 140], a: dark ? 1 : 0.3 });
        c.emit.push((p) => p.rect(101, 187, 9, 12, [255, 246, 214]));
        c.live.push((p, m) => glowAt(p, 105, 192, 44, 42, [255, 214, 150], 0.5 + 0.16 * m.pulse));
    }
    const BLOOM = tones('#a85a80', '#d484a4', '#f0aac2', '#fdd0dc', '#fff4f6');
    for (const [x, y, s] of [[-14, 144, 84], [28, 112, 74], [70, 146, 52], [102, 156, 30], [40, 168, 40]])
        leafy(fg, x, y + s * 0.5, s, BLOOM, h.side, 840 + x, { tall: 0.5, trunk: hex('#4a3634') });
    // --- the peacock ---
    c.touch.push({ id: 'peacock', kind: 'flip', x: 372, y: 206, w: 84, h: 78 });
    const fanned = c.is('peacock', false);
    c.live.push((p, m) => {
        const [x, y] = [410, 278];
        shadow(p, x, y, 20, 0.3);
        const s = Math.min(1, m.since('peacock') / 0.9);
        const show = fanned ? s : 1 - s;
        const teal = ramp(t(hex('#1c8a78')));
        const blue = ramp(t(hex('#1c50d0')));
        if (show > 0.05) {
            const quiver = m.on ? Math.sin(m.clock * 26) * 0.012 * m.energy : 0;
            for (let r = 3; r >= 1; r--)
                for (let k = -9; k <= 9; k++) {
                    const a = -Math.PI / 2 + k * 0.158 * show + quiver * k;
                    const len = (26 + r * 9) * (0.4 + 0.6 * show);
                    const [ex, ey] = [x + Math.cos(a) * len, y - 16 + Math.sin(a) * len];
                    p.line(x, y - 16, ex, ey, mix(teal[2], t(hex('#8ab84a')), r / 4));
                    const beat = m.on && mod(k + r + Math.floor(m.t * 2), 4) === 0 ? 0.6 * m.pulse : 0;
                    paint(p, ell(Math.round(ex), Math.round(ey), 3), ramp(mix(t(hex('#a8c04a')), [255, 255, 220], beat)), { sh: 0, hi: 0, line: false });
                    p.rect(ex - 1, ey - 1, 3, 3, mix(t(hex('#2ac8b8')), [255, 255, 255], beat));
                    p.rect(ex, ey, 1, 1, t(hex('#1c2c9c')));
                }
        }
        else {
            // Folded, it trails behind.
            for (let k = 0; k < 9; k++) {
                p.line(x + 5, y - 17 + k * 0.6, x + 46, y - 5 + k, k % 2 ? teal[2] : teal[1]);
                if (k % 2 === 0)
                    for (const u of [22, 32, 42]) {
                        p.rect(x + u - k, y - 13 + (u - 5) * 0.3 + k * 0.7, 3, 2, t(hex('#c8b84a')));
                        p.set(x + u - k + 1, y - 13 + (u - 5) * 0.3 + k * 0.7, t(hex('#1c2c9c')));
                    }
            }
        }
        for (const e of [-2, 4])
            p.line(x + e, y - 9, x + e - 1, y, t(hex('#6a5a50')));
        paint(p, blob([[x - 9, y - 18], [x - 3, y - 25], [x + 8, y - 20], [x + 10, y - 13], [x + 1, y - 8], [x - 7, y - 11]]), blue, { sh: 3, hi: 1 });
        const step = m.on && mod(m.t, 1) < 0.35 ? -2 : 0;
        paint(p, limb([[x - 6, y - 20], [x - 10, y - 31], [x - 9 + step, y - 41]], [5, 3.4, 2.8]), blue, { sh: 2, hi: 1 });
        paint(p, ell(x - 10 + step, y - 43, 4), blue, { sh: 1, hi: 1 });
        p.rect(x - 13 + step, y - 45, 4, 1, t([250, 250, 250]));
        p.rect(x - 13 + step, y - 42, 4, 1, t([250, 250, 250]));
        p.rect(x - 12 + step, y - 44, 1, 2, INK);
        p.rect(x - 17 + step, y - 43, 3, 2, t(hex('#8a8478')));
        for (let k = 0; k < 4; k++) {
            p.line(x - 9 + step, y - 47, x - 12 + k * 3 + step, y - 54, t(hex('#2a7a8a')));
            p.rect(x - 12 + k * 3 + step, y - 55, 2, 2, blue[3]);
        }
    });
    // --- hummingbird, petals, and by night a firefly or two ---
    c.touch.push({ id: 'hummer', kind: 'poke', x: 300, y: 200, w: 60, h: 40 });
    c.front.push((p, m) => {
        if (time !== 'night') {
            const n = m.clock * 0.35 + (m.since('hummer') < 3 ? m.since('hummer') : 0);
            const [k, f] = [Math.floor(n), n % 1];
            const spot = (i) => [296 + speck(i, 1, 9) * 70, 206 + speck(i, 2, 9) * 34];
            const e = Math.min(1, f * 4) ** 2 * (3 - 2 * Math.min(1, f * 4));
            const [a, b] = [spot(k), spot(k + 1)];
            const x = Math.round(a[0] + (b[0] - a[0]) * e);
            const y = Math.round(a[1] + (b[1] - a[1]) * e + Math.sin(m.clock * 5));
            const d = b[0] > a[0] ? 1 : -1;
            const g = ramp(t(hex('#3ca84a')));
            paint(p, blob([[x - 4 * d, y + 5], [x - 2 * d, y - 2], [x + 2 * d, y - 4], [x + 3 * d, y]]), g, { sh: 1, hi: 1 });
            paint(p, ell(x + 3 * d, y - 5, 2), g, { sh: 0, hi: 1 });
            p.line(x + 5 * d, y - 5, x + 10 * d, y - 7, INK);
            p.rect(x + 1, y - 3, 2, 2, t(hex('#e83c5c')));
            const w = Math.floor(m.clock * 24) % 2;
            for (let i = 0; i < 9; i++)
                p.rect(x - d * i, y - 3 - (w ? i * 0.8 : -i * 0.3), 1, 3, t([224, 236, 232]), 0.6 - i * 0.05);
        }
        else
            for (let k = 0; k < 20; k++) {
                const a = Math.sin(m.clock * 1.5 + k * 2);
                if (a > 0)
                    glowAt(p, L + ((k * 67) % (R - L)) + Math.sin(m.clock * 0.5 + k) * 18, 204 + ((k * 29) % 80), 7, 7, [230, 255, 130], a);
            }
        for (let k = 0; k < 24; k++) {
            const y = 90 + mod(k * 41.7 + m.clock * (8 + (k % 4) * 3) + m.ran.energy * 5, B - 90);
            const x = L + mod(k * 57.3 + m.clock * 8, R - L) + Math.sin(m.clock * 1.4 + k) * 8;
            p.rect(x, y, Math.floor(m.clock * 4 + k) % 2 ? 2 : 1, 1, t(k % 3 ? hex('#fbd0de') : [255, 246, 248]));
        }
    });
}
export function icefalls(c) {
    const { bg, fg, L, R, T, B, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#5a82a4', '#86a8c0', '#b4c8d4', '#dce4e2'], amb: [240, 238, 230] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[172, 284], [332, 286], [122, 292], [392, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [70, 40] : time === 'night' ? [60, 40] : [92, 122];
    sky(c, L, T, R - L, 176 - T, { sun, r: 12, hour: h, stars: 1.3, clouds: 0 });
    clouds(c, { cols: time === 'day' ? ['#6c7f98', '#a8b8c8', '#f0f4f6'] : DECK[time], cover: time === 'night' ? 0 : 0.85, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 }, size: 78 });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.5);
    if (time === 'night' || time === 'dusk') {
        // The aurora, hung in curtains across the north.
        const green = c.is('aurora', time === 'night');
        c.touch.push({ id: 'aurora', kind: 'flip', x: 110, y: T, w: 330, h: 76 - T });
        c.liveBg.push((p, m) => {
            if (!green)
                return;
            const k = 0.55 + 0.45 * (m.on ? m.energy : 0.3);
            for (let b = 0; b < 3; b++)
                for (let x = L; x < R; x++) {
                    const y0 = 96 - b * 22 + 17 * Math.sin(x * 0.011 + m.clock * 0.13 + b * 2) + 7 * Math.sin(x * 0.033 - m.clock * 0.21 + b);
                    const tall = 38 + 26 * noise(x / 22 + m.clock * 0.12, b, 7) + 14 * m.mids;
                    const pleat = 0.45 + 0.75 * noise(x / 3.6 + b * 40 + m.clock * 0.3, m.clock * 0.1, 8);
                    for (let j = 0; j < tall; j++) {
                        const v = j / tall;
                        const a = k * pleat * (1 - v) ** 1.1 * Math.min(1, j / 4 + 0.35) * (1 - b * 0.2);
                        if (a > bayer(x, Math.round(y0 - j)) * 0.85)
                            screen(p, x, y0 - j, v < 0.55 ? mix([60, 255, 150], [90, 240, 200], v) : mix([90, 240, 200], [190, 90, 240], (v - 0.55) * 2), 0.55);
                    }
                }
        });
    }
    // --- the mountain like a witch's hat, bedded in thin dark lines ---
    const GOLD = tones('#4a3a20', '#7a6030', '#aa8a44', '#d2b460', '#f0dc94');
    const CRAG = tones('#2c2a30', '#48444a', '#6c6664', '#948c80', '#bcb29c');
    range(bg, c, { top: (x) => 150 - 16 * noise(x / 60, 2, 9) - 6 * noise(x / 17, 3, 9), to: 178, cols: dye(tones('#3a4a64', '#54667e', '#7a8a9a', '#a4b0b4'), h.amb, hz, 0.4), side: h.side, seed: 81, snow: (x) => 142 - 10 * noise(x / 30, 4, 9), snowCols: dye(tones('#8ea2c0', '#bccbe0', '#e4ecf4', '#ffffff'), h.amb, hz, 0.2) });
    const hat = along([[240, 178], [276, 164], [302, 148], [322, 126], [336, 104], [344, 88], [350, 76], [356, 70], [366, 69], [373, 75], [380, 90], [390, 110], [404, 130], [426, 150], [456, 164], [500, 176]]);
    for (let x = 240; x < Math.min(R, 500); x++) {
        const top = Math.round(hat(x) + (rough(x / 5, 1, 82, 3) - 0.5) * 4);
        for (let y = top; y < 180; y++) {
            const v = (y - 68) / 110;
            const rel = (rough((x + 1.6) / 8, y / 30, 83) - rough((x - 1.6) / 8, y / 30, 83)) * h.side;
            const bed = noise(3, y / 1.7, 84) - 0.5;
            const grass = rough(x / 14, y / 9, 85) < v * 1.25 - 0.32;
            bg.set(x, y, tone(dye(grass ? GOLD : CRAG, h.amb, hz, 0.12), 0.5 + rel * 2.6 + (grass ? 0 : bed * 0.7) + (x - 362) * h.side * 0.0024 + (y < top + 2 ? 0.16 : 0), x, y));
        }
    }
    birds(c, 66, 4);
    // --- the shelf the river falls from: columns of basalt under turf ---
    const shelf = along([[-400, 158], [0, 164], [80, 170], [128, 172], [190, 176], [252, 180], [300, 184], [380, 186], [900, 178]]);
    const lip = (x) => shelf(x) + 34 + Math.max(0, 210 - x) * 0.05 - Math.max(0, x - 210) * 0.17;
    const amb = (v) => dye(v, h.amb);
    const turf = amb(GOLD);
    const basalt = amb(tones('#17161c', '#2a282e', '#444046', '#625c5c', '#867e74'));
    for (let x = L; x < R; x++) {
        const top = Math.round(shelf(x) - 4 * noise(x / 14, 1, 86));
        for (let y = top; y < 232; y++) {
            if (y < top + 9 + 6 * noise(x / 6, 2, 87))
                bg.set(x, y, tone(turf, 0.55 + (rough(x / 3, y / 4, 88, 2) - 0.5) * 1.3 - (y - top) * 0.02, x, y));
            else if (y < lip(x)) {
                const col = Math.floor((x + 2 * noise(1, y / 12, 89)) / 4.4);
                bg.set(x, y, tone(basalt, 0.42 + (speck(col, 1, 9) - 0.5) * 0.5 + (mod(x, 4.4) < 1 ? -0.3 : mod(x, 4.4) > 3.2 ? 0.2 : 0) + (rough(x / 5, y / 5, 90, 2) - 0.5) * 0.5, x, y));
            }
            else
                bg.set(x, y, tone(turf, 0.45 + (rough(x / 4, y / 3, 91, 2) - 0.5) * 1.2, x, y));
        }
    }
    // The pool, milky blue, and the river away from it.
    const milk = amb(tones('#2c5a7c', '#4482a4', '#6cacc6', '#a4d4e0', '#e0f4f6'));
    const pool = (x, y) => {
        const v = (y - 206) / 56;
        if (v < 0)
            return false;
        return x > 40 - v * 90 + 8 * Math.sin(y * 0.2) && x < 236 + v * 300 + 9 * Math.sin(y * 0.17 + 2) && y > lip(x) - 1;
    };
    for (let y = 200; y < 268; y++)
        for (let x = L; x < R; x++)
            if (pool(x, y))
                bg.set(x, y, tone(milk, 0.42 + (rough(x / 17, y / 3.4, 92) - 0.5) * 1.5, x, y));
    const FALLS = [[96, 26], [134, 17], [164, 10], [210, 13]];
    c.liveBg.push((p, m) => {
        const wet = (v) => v.map((q, i) => (q * Math.min(255, h.amb[i] + (dark ? 30 : 0))) / 255);
        for (const [x, w] of FALLS)
            falls(p, x, Math.round(shelf(x)) + 2, Math.round(lip(x)) + 5, w, m.clock + m.ran.energy * 0.5, wet, 0.5);
        // Foam running away down the river.
        for (let k = 0; k < 150; k++) {
            const a = mod(k * 0.618 + m.roll * 0.035 + m.clock * 0.02, 1);
            const y = 212 + a * a * 54;
            const x = 60 + speck(k, 1) * 150 + a * a * (speck(k, 2) - 0.2) * 420;
            if (pool(x, y) && pool(x + 5, y))
                p.rect(x, y, 3 + a * 6, 1, wet([246, 252, 255]), 0.35 + 0.4 * speck(k, 3) + 0.2 * m.highs);
        }
        // Mist off the falls: with sun in it, a bow.
        for (let k = 0; k < 60; k++) {
            const a = mod(m.clock * (0.12 + (k % 5) * 0.02) + k * 0.37, 1);
            p.rect(70 + ((k * 37) % 160) + Math.sin(a * 5 + k) * 5 + a * 12, 212 - a * 30, 2, 1, wet([240, 248, 255]), 0.42 * (1 - a));
        }
        if (time === 'day' || time === 'dawn')
            for (let g = 0; g < 160; g++) {
                const a = Math.PI + (g / 160) * Math.PI * 0.92;
                ['#e8483c', '#f0a030', '#f0e050', '#50c060', '#4080e0', '#8050c0'].forEach((col, i) => {
                    const [x, y] = [176 + Math.cos(a) * (52 - i), 224 + Math.sin(a) * (44 - i)];
                    if (y < 214)
                        screen(p, x, y, hex(col), 0.26 + 0.14 * m.pulse);
                });
            }
    });
    // --- our bank ---
    const bank = (x) => 254 + 5 * Math.sin(x * 0.018 + 2) + (rough(x / 10, 1, 93, 3) - 0.5) * 8;
    soil(fg, c, { y0: bank, cols: GOLD, horizon: 188, seed: 94, grit: 0.004 });
    const q = rng(c.seed + 17);
    for (let k = 0; k < Math.round((R - L) / 11); k++) {
        const x = L + q() * (R - L);
        const y = bank(x) + 2 + q() * 12;
        boulder(fg, x, y, 4 + q() * 9, 3 + q() * 6, tones('#26242a', '#444046', '#6a6464', '#928a82', '#b8b0a0'), h.side, k + 900);
    }
    for (let k = 0; k < Math.round((R - L) / 5.5); k++) {
        const x = L + q() * (R - L);
        const y = bank(x) + 8 + q() * (B - bank(x) - 8);
        if (Math.abs(x - 240) < 40 && y > 262)
            continue;
        tuft(fg, x, y, 0.5 + (y - 250) / 110, GOLD, q, 14);
    }
    for (let k = 0; k < 30; k++) {
        const x = L + q() * (R - L);
        const y = bank(x) + 10 + q() * 36;
        if (Math.abs(x - 240) > 44)
            for (let i = 0; i < 7; i++)
                fg.rect(x + (q() - 0.5) * 12, y + (q() - 0.5) * 4, 2, 1, dark ? hex('#d0dcf0') : hex('#f4f8fc'));
    }
    // An Icelandic horse or two, with all that mane.
    c.touch.push({ id: 'horse', kind: 'poke', x: 376, y: 214, w: 74, h: 48 });
    c.live.push((p, m) => {
        for (const [i, [x0, y0, d, coat, mane]] of [[406, 260, -1, '#a8683c', '#f0dcb0'], [448, 268, 1, '#4a3a3c', '#2a2226']].entries()) {
            const s = m.since('horse');
            const hop = s < 0.5 ? Math.round(6 * Math.sin((s / 0.5) * Math.PI)) : 0;
            const [x, y] = [x0, y0 - hop];
            const col = ramp(t(hex(coat)));
            const hair = ramp(t(hex(mane)));
            const graze = !(m.energy > 0.55 || s < 4) && Math.sin(m.clock * 0.35 + i * 2) > -0.2;
            shadow(p, x0, y0, 20, 0.3);
            for (const u of [-12, -8, 8, 12]) {
                paint(p, limb([[x + u, y - 14], [x + u, y - 1]], [2.4, 1.6]), col, { sh: 1, hi: 0 });
                p.rect(x + u - 2, y - 2, 4, 2, INK);
            }
            paint(p, blob([[x - 16, y - 13], [x - 15, y - 25], [x, y - 24], [x + 15, y - 26], [x + 17, y - 14], [x, y - 10]]), col, { sh: 4, hi: 1 });
            paint(p, limb([[x - 15 * d, y - 23], [x - 21 * d, y - 15 + Math.sin(m.clock * 1.6 + i) * 2], [x - 19 * d, y - 3]], [2.6, 3.4, 2]), hair, { sh: 2, hi: 1 });
            const hd = graze ? [x + 26 * d, y - 4] : [x + 23 * d, y - 37 + (m.on ? Math.round(1.6 * m.pulse) : 0)];
            paint(p, limb([[x + 13 * d, y - 21], [x + 20 * d, y - (graze ? 15 : 30)], hd], [6, 4.6, 3.4]), col, { sh: 2, hi: 1 });
            paint(p, limb([hd, [hd[0] + 7 * d, hd[1] + (graze ? 1 : 5)]], [3.8, 2.4]), col, { sh: 1, hi: 1 });
            const wind = Math.sin(m.clock * 2.2 + i) * 2;
            for (let k = 0; k < 9; k++) {
                const u = k / 8;
                const mx = x + 12 * d + (hd[0] - x - 12 * d) * u;
                const my = y - 25 + (hd[1] - 4 - y + 25) * u;
                paint(p, limb([[mx, my], [mx - 4 * d + wind * 0.5, my + 8]], [1.9, 1]), hair, { sh: 1, hi: 0, line: false });
            }
            p.rect(hd[0] + 2 * d, hd[1] - 1, 1, 2, INK);
        }
        // A traveller in red.
        if (time !== 'night')
            onlooker(p, 344, 262, 34, { coat: t(hex('#c8303a')), legs: t(hex('#2c3040')), hair: t(hex('#e0bd6a')), hat: undefined, pack: t(hex('#3a5a7a')) }, m.on && mod(m.t, 2) < 1 ? 1 : 0, h.rim);
    });
}
export function hills(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'dawn' ? { sky: ['#5a7088', '#9a94a0', '#e4b08c', '#ffd49a', '#ffe8bc'], amb: [226, 204, 184] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[172, 284], [326, 284], [120, 292], [372, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [84, 36] : time === 'night' ? [86, 44] : [116, 112];
    sky(c, L, T, R - L, 176 - T, { sun, r: 13, hour: h, clouds: 0 });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.05 : 0.5, to: 128, low: low(time), hole: { x: sun[0], y: sun[1], r: 19 } });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.45);
    // Ridge after ridge going blue.
    const LAND = tones('#2c4022', '#456030', '#6a8640', '#98ac58', '#c8d080');
    const tops = [];
    for (const [i, [y, amp, far]] of [[118, 13, 0.74], [132, 14, 0.56], [146, 13, 0.38], [162, 12, 0.2]].entries()) {
        const top = (x) => y - amp * (noise(x / 74, i, 21) * 1.3 + noise(x / 26, i, 22) * 0.4);
        tops.push(top);
        range(bg, c, { top, to: 200, cols: dye(LAND, h.amb, hz, far), side: h.side, seed: 100 + i, sx: 16, sy: 14, relief: 1.5, haze: hz, mist: 0.75 });
        // Hedges, vines in rows, cypresses along the skyline.
        const q = rng(200 + i);
        for (let k = 0; k < (R - L) / (8 + i * 2); k++) {
            const x = Math.round(L + q() * (R - L));
            const yy = Math.round(top(x) + q() * 13);
            const s = 3 + i * 2.4;
            if (q() < 0.34) {
                const cy = dye(tones('#12241a', '#1e3a26', '#325232'), h.amb, hz, far);
                for (let j = 0; j < s * 2.6; j++)
                    for (let e = -1; e <= 1; e++)
                        if (Math.abs(e) < Math.sin((j / (s * 2.6)) * 2.9 + 0.2) * (1 + i * 0.35))
                            bg.set(x + e, yy - j, tone(cy, 0.5 + e * h.side * 0.3, x + e, j));
            }
            else
                leafy(bg, x, yy + 2, s * 2.2, dye(LAND, h.amb, hz, far + 0.05), h.side, k + i * 90, { full: 0.8, trunk: dye([hex('#5a4a3a')], h.amb, hz, far + 0.05)[0] });
        }
        if (i > 1)
            for (const x0 of [40, 330, 520])
                for (let r = 0; r < 9; r++)
                    for (let d = 0; d < 34; d++) {
                        const x = x0 + r * 5 + d * 0.5;
                        bg.set(x, top(x) + 8 + d * 0.5, dye([hex(r % 2 ? '#7a8a38' : '#5a7030')], h.amb, hz, far)[0]);
                    }
    }
    // The town on its hill: walls, roofs, one tower.
    const roofs = dye(tones('#7a3a24', '#a85a38', '#cc8054'), h.amb, hz, 0.2);
    const walls = dye(tones('#9a7e60', '#c4a47c', '#e4c8a0', '#f8e4c0'), h.amb, hz, 0.18);
    const knoll = along([[296, 150], [320, 136], [346, 124], [376, 119], [404, 124], [430, 138], [452, 150]]);
    range(bg, c, { top: knoll, to: 176, cols: dye(LAND, h.amb, hz, 0.28), side: h.side, seed: 111, from: 296, till: 452, haze: hz, mist: 0.6 });
    const bright = [];
    for (let r = 0; r < 4; r++)
        for (let k = 0; k < 17 - r * 2; k++) {
            const x = Math.round(318 + r * 5 + k * 7.4 + (speck(k, r, 3) - 0.5) * 4);
            const y = Math.round(knoll(x) + 13 - r * 4.6);
            const [w, hh] = [5 + Math.floor(speck(k, r, 4) * 4), 5 + Math.floor(speck(k, r, 5) * 4)];
            for (let j = 0; j < hh; j++)
                for (let i = 0; i < w; i++)
                    bg.set(x + i, y - j, tone(walls, 0.5 + (h.side > 0 === i > w / 2 ? 0.26 : -0.14) + (speck(k, r, 6) - 0.5) * 0.3, x + i, y - j));
            for (let i = -1; i <= w; i++)
                for (let j = 0; j < 2; j++)
                    bg.set(x + i, y - hh - j, roofs[Math.min(2, j + (i > w / 2 === h.side > 0 ? 1 : 0))]);
            bg.rect(x + 2, y - hh + 2, 1, 2, mix(walls[0], INK, 0.4));
            bright.push([x + 2, y - hh + 2]);
        }
    for (let j = 0; j < 25; j++)
        for (let i = 0; i < 5; i++)
            bg.set(374 + i, 112 - j, tone(walls, 0.5 + (i / 4 - 0.5) * h.side * 0.8 - (j === 20 ? 0.3 : 0), i, j));
    bg.rect(375, 92, 3, 3, mix(walls[0], INK, 0.5));
    paint(bg, poly([[373, 88], [376, 81], [380, 88]]), ramp(roofs[1]), { sh: 0, hi: 1, line: false });
    // Mist in the hollows, and shafts of light down through the cloud.
    c.liveBg.push((p, m) => {
        if (time !== 'night')
            for (let k = 0; k < 6; k++) {
                const x0 = 150 + k * 44 + 6 * Math.sin(m.clock * 0.1 + k);
                for (let y = Math.max(T, 20); y < 172; y++) {
                    const half = 5 + (y - 20) * 0.09;
                    const cx = x0 + (y - 20) * (0.2 + k * 0.07) * -h.side;
                    for (let x = Math.round(cx - half); x < cx + half; x++)
                        if ((low(time) ? 0.3 : 0.16) * (1 - y / 210) * (0.7 + 0.5 * m.mids) > bayer(x, y))
                            screen(p, x, y, h.sun, 0.3);
                }
            }
        for (let y = 138; y < 182; y++)
            for (let x = L; x < R; x++) {
                const n = noise(x / 50 + m.clock * 0.05, y / 9, 31) * 0.7 + noise(x / 18 - m.clock * 0.08, y / 5, 32) * 0.3;
                if ((n - 0.5) * (1 - Math.abs(y - 160) / 24) * 2.2 > bayer(x, y))
                    p.set(x, y, mix(hz, [255, 255, 255], dark ? 0 : 0.2), 0.42);
            }
        if (dark)
            bright.forEach(([x, y], i) => {
                if (speck(i, 7) < 0.35)
                    return;
                p.rect(x, y, 1, 2, [255, 214, 130], m.on && mod(i + Math.floor(m.t), 5) === 0 ? 0.7 + 0.3 * m.pulse : 0.8);
                if (i % 4 === 0)
                    glowAt(p, x, y, 5, 5, [255, 190, 100], 0.5);
            });
    });
    // --- balloons ---
    const SETS = [[hex('#1f6fa8'), hex('#2f8fc4'), hex('#1a5a8c'), hex('#f0b42c'), hex('#d8402c'), hex('#f0b42c')], [vivid(pal.accent, 0.56), hex('#f4e8d0'), vivid(pal.primary, 0.5)], [hex('#e8702c'), hex('#f4c43c'), hex('#a83c5c')], [vivid(pal.secondary, 0.5), hex('#f4efe4')]];
    c.touch.push({ id: 'balloon', kind: 'poke', x: 150, y: 30, w: 80, h: 100 });
    c.liveBg.push((p, m) => {
        const fire = (k) => {
            const own = m.on ? Math.max(0, 1 - mod(m.t - k * 2, 8) / 1.6) : Math.max(0, Math.sin(m.clock * 0.7 + k * 2) - 0.7) * 3;
            return Math.max(own * (dark ? 1 : 0.65), dark ? 0.32 : 0, m.since('balloon') < 2 ? 1 - m.since('balloon') / 2 : 0);
        };
        const up = m.since('balloon') < 6 ? 12 * Math.sin((m.since('balloon') / 6) * Math.PI) : 0;
        const drift = (x, v) => Math.round(L - 50 + mod(x - L + 50 + m.clock * v, R - L + 100));
        for (const [k, x, y, r, v] of [[3, 290, 98, 7, 0.5], [2, 60, 92, 10, 0.7]])
            balloon(p, drift(x, v), Math.round(y + 2 * Math.sin(m.clock * 0.3 + k)), r, SETS[k], fire(k), (q) => mix(t(q), hz, 0.3), h.side, k !== 3);
        balloon(p, drift(424, 0.9), Math.round(62 + 3 * Math.sin(m.clock * 0.23)), 15, SETS[1], fire(1), (q) => mix(t(q), hz, 0.12), h.side);
        balloon(p, drift(186, 1.2), Math.round(74 - up + 4 * Math.sin(m.clock * 0.26 + 1)), 29, SETS[0], fire(0), t, h.side, false);
    });
    // --- our field: long grass, poppies, a white road, olives with a net spread under them ---
    const field = (x) => 192 + 7 * Math.sin(x * 0.012 + 1) + 2 * Math.sin(x * 0.05);
    const GRASS = tones('#2c4a1c', '#46702a', '#6a9a38', '#96c44c', '#c8ec7c');
    soil(fg, c, { y0: field, cols: GRASS, horizon: 160, seed: 120, grit: 0.003 });
    const road = (y) => {
        const v = (y - 194) / 106;
        return { x: 306 - 66 * v + 34 * Math.sin(v * 2.6 + 0.4), w: 3 + 46 * v ** 1.3 };
    };
    for (let y = 195; y < B; y++) {
        const { x, w } = road(y);
        for (let i = -Math.round(w); i <= w; i++) {
            const e = i / w;
            const mid = Math.abs(e) < 0.2 + rough(i / 6, y / 4, 121) * 0.2;
            if (Math.abs(e) > 0.9 + (speck(Math.round(x + i), y, 3) - 0.5) * 0.3)
                continue;
            fg.set(x + i, y, mid && y > 210 ? tone(GRASS, 0.4 + (speck(i, y, 5) - 0.5) * 0.7, i, y) : tone(tones('#8a6c54', '#b49474', '#d6b896', '#f0d8b8', '#fff0d8'), 0.55 + (rough((x + i) / 7, y / 3, 122) - 0.5) * 1.3 - (Math.abs(Math.abs(e) - 0.56) < 0.14 ? 0.12 : 0), Math.round(x + i), y));
        }
    }
    const q = rng(c.seed + 23);
    const silver = tones('#2e3c30', '#4c5e4a', '#76886c', '#a8b494', '#d8dec4');
    const olive = (x, y, s) => {
        shadow(fg, x, y, s * 0.42, 0.3);
        paint(fg, limb([[x - s * 0.05, y], [x + s * 0.05, y - s * 0.2], [x - s * 0.08, y - s * 0.44]], [s * 0.08, s * 0.06, s * 0.03]), ramp('#6a5a4c'), { sh: 2, hi: 1 });
        paint(fg, limb([[x + s * 0.04, y - s * 0.18], [x + s * 0.2, y - s * 0.44]], [s * 0.045, s * 0.02]), ramp('#6a5a4c'), { sh: 1, hi: 1 });
        leafy(fg, x, y, s, silver, h.side, Math.round(x * 3 + s), { trunk: hex('#6a5a4c'), tall: 0.64 });
    };
    for (const [x, y, s] of [[180, 204, 30], [206, 200, 24], [140, 208, 36], [380, 202, 30], [414, 206, 36], [346, 198, 22], [452, 210, 44], [90, 216, 50]])
        olive(x, y, s);
    for (let x = -20; x > L - 20; x -= 46)
        olive(x, 214 + (x % 9), 50);
    for (let x = 508; x < R + 20; x += 46)
        olive(x, 212 + (x % 7), 48);
    olive(28, 252, 104);
    olive(462, 256, 92);
    // The net.
    for (let y = 246; y < 270; y++)
        for (let x = 0; x < 92; x++) {
            const n = rough(x / 12, y / 5, 123);
            if (Math.hypot((x - 40) / 48, (y - 258) / 12) + (n - 0.5) * 0.6 > 1)
                continue;
            fg.set(x, y, tone(tones('#0e4a42', '#187060', '#2a9a80', '#5cc8a4'), n * 1.3 - 0.1 + ((x + y) % 3 === 0 ? -0.14 : 0), x, y));
            if (speck(x, y, 9) > 0.965)
                fg.rect(x, y, 2, 1, hex(speck(x, y, 8) > 0.5 ? '#3a2a4a' : '#7a8a34'));
        }
    const heads = [];
    for (let k = 0; k < (R - L) * 0.42; k++) {
        const x = L + q() * (R - L);
        const y = field(x) + 14 + q() ** 0.7 * (B - field(x) - 14);
        const w = road(y);
        if (Math.abs(x - w.x) < w.w + 3)
            continue;
        if (k % 3)
            tuft(fg, x, y, 0.25 + (y - 190) / 170, GRASS, q, 9);
        else
            heads.push([x, y, 1 + (y - 190) / 50]);
    }
    c.live.push((p, m) => {
        for (const [i, [x, y, s]] of heads.entries()) {
            const bend = Math.sin(m.clock * 1.3 + x * 0.03) * s * 0.7 + (m.on ? Math.sin(Math.PI * m.t + x * 0.02) * s * 0.8 * m.energy : 0);
            const up = 3 + s * 3.4;
            p.line(x, y, x + bend, y - up, t(hex('#5a8a34')));
            const col = t(i % 5 === 0 ? [250, 248, 236] : i % 7 === 0 ? hex('#7a6ad8') : hex('#e83a2c'));
            const r = Math.max(1, Math.round(s * 0.7));
            p.rect(x + bend - r, y - up - r, r * 2 + 1, r + 1, mix(col, [255, 255, 255], m.on && mod(i + Math.floor(m.t), 4) === 0 ? 0.35 * m.pulse : 0));
            p.rect(x + bend - r + 1, y - up - r + 1, Math.max(1, r * 2 - 1), r, mix(col, INK, 0.16));
            if (s > 1.6)
                p.set(x + bend, y - up, INK);
        }
    });
    // A table laid in the grass: wine, bread, a lantern for later.
    c.touch.push({ id: 'supper', kind: 'flip', x: 336, y: 232, w: 74, h: 44 });
    const late = c.is('supper', dark);
    if (late)
        c.lights.push({ x: 372, y: 264, rx: 130, ry: 50, col: [255, 200, 120], a: dark ? 1.1 : 0.2 });
    c.live.push((p, m) => {
        const sh = { ...lit(c), ...(late && dark ? { rim: [255, 200, 120], a: 0.7 } : {}) };
        extra(p, 350, 262, { top: '#e8e2d4', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'long', arms: m.energy > 0.6 ? 'one' : 'glass', shade: { ...sh, side: 1 } }, m.t, 0.4 * m.energy);
        extra(p, 398, 262, { top: '#4f6a9a', skin: '#c98f68', hair: '#4a2f22', hairStyle: 'short', arms: 'glass', shade: { ...sh, side: -1 } }, m.t + 1, 0.4 * m.energy);
        for (const e of [346, 400])
            p.rect(e, 252, 3, 24, t(hex('#8a6a4c')));
        for (let i = 0; i < 64; i++)
            p.rect(342 + i, 248, 1, 7 + Math.round(1.6 * Math.sin(i * 0.5)), t(i % 8 < 4 ? hex('#f4ecdc') : hex('#d8483c')));
        p.rect(341, 246, 66, 3, t(hex('#fff8ea')));
        paint(p, box(362, 232, 5, 14), ramp(t(hex('#2c5a34'))), { sh: 1, hi: 1 });
        p.rect(363, 228, 3, 4, t(hex('#2c5a34')));
        p.rect(362, 237, 5, 5, t(hex('#f0e6cc')));
        for (const e of [354, 390]) {
            p.rect(e, 239, 4, 4, t(hex('#a82440')));
            p.rect(e + 1, 243, 1, 3, t([230, 236, 240]));
        }
        paint(p, blob([[371, 246], [372, 241], [380, 240], [384, 246]]), ramp(t(hex('#c88a48'))), { sh: 1, hi: 1 });
        p.rect(393, 233, 7, 12, t(hex('#3a3440')));
        p.rect(394, 235, 5, 8, late ? [255, 226, 150] : t(hex('#9ab0b8')));
        if (late)
            glowAt(p, 396, 238, 40, 32, [255, 206, 130], 0.5 + 0.2 * m.pulse);
    });
}
export function ruins(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#3f86cc', '#74aee0', '#b0d2ea', '#e4eef0'] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[172, 284], [330, 286], [120, 292], [384, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [70, 34] : time === 'night' ? [84, 42] : [92, 92];
    sky(c, L, T, R - L, 190 - T, { sun, r: 12, hour: h, clouds: 0 });
    if (time === 'night')
        milkyWay(c, 150, 420, 150, 36);
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0 : 0.2, to: 120, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 } });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.5);
    const ANDES = tones('#142a26', '#24443a', '#3c644a', '#5f8a56', '#92b46c');
    const GRANITE = tones('#2e3034', '#4e5052', '#74746e', '#9c988a', '#c4beaa');
    range(bg, c, { top: (x) => 104 - 34 * noise(x / 66, 1, 31) - 12 * noise(x / 22, 2, 31), to: 200, cols: dye(tones('#3a5478', '#547094', '#7c96b0', '#a8bccc'), h.amb, hz, 0.52), side: h.side, seed: 131, haze: hz, mist: 0.9, snow: (x) => 88 - 12 * noise(x / 40, 3, 31), snowCols: dye(tones('#a0b4d0', '#ccd8e8', '#eef3f8', '#ffffff'), h.amb, hz, 0.4) });
    range(bg, c, { top: along([[-400, 70], [-60, 80], [20, 92], [70, 110], [120, 132], [170, 156], [216, 178]]), to: 230, cols: dye(ANDES, h.amb, hz, 0.24), side: h.side, seed: 132, sx: 15, sy: 34, haze: hz, mist: 0.6, till: 226 });
    range(bg, c, { top: along([[330, 176], [380, 150], [420, 124], [470, 104], [560, 84], [900, 70]]), to: 230, cols: dye(ANDES, h.amb, hz, 0.3), side: h.side, seed: 133, sx: 15, sy: 34, haze: hz, mist: 0.6, from: 330 });
    // The peak that stands over the city, sheer, green where anything can hold.
    const peak = along([[196, 190], [214, 172], [226, 150], [236, 124], [244, 98], [252, 74], [258, 58], [266, 48], [276, 46], [284, 54], [292, 72], [302, 90], [312, 114], [324, 134], [340, 154], [362, 172], [386, 188]]);
    for (let x = 196; x < 386; x++) {
        const top = Math.round(peak(x) + (rough(x / 5, 1, 134, 3) - 0.5) * 6);
        for (let y = top; y < 214; y++) {
            const rel = (rough((x + 1.6) / 9, y / 38, 135) - rough((x - 1.6) / 9, y / 38, 135)) * h.side;
            const green = rough(x / 11, y / 13, 136) > 0.5 - (y - 60) * 0.0016 + rel * 0.3;
            bg.set(x, y, tone(dye(green ? ANDES : GRANITE, h.amb, hz, 0.1 + Math.max(0, y - 150) * 0.004), 0.5 + rel * 3 + (rough(x / 4, y / 4, 137, 2) - 0.5) * 0.5 + (y < top + 2 ? 0.16 : 0), x, y));
        }
    }
    // Cloud pours over the saddle and burns away again.
    const mist = mix(hex(DECK[time][2]), [255, 255, 255], dark ? 0 : 0.4);
    c.liveBg.push((p, m) => {
        for (let y = 84; y < 206; y++) {
            const band = Math.exp(-(((y - 172) / 26) ** 2)) + 0.62 * Math.exp(-(((y - 112 - 8 * Math.sin(m.clock * 0.05)) / 13) ** 2));
            for (let x = L; x < R; x++) {
                const n = noise(x / 46 - m.clock * 0.1, y / 14 + m.clock * 0.02, 33) * 0.62 + noise(x / 17 - m.clock * 0.17, y / 7, 34) * 0.38;
                const a = (n - 0.44) * band * 3.2;
                if (a > bayer(x, y))
                    p.set(x, y, tone([mix(mist, hz, 0.6), mix(mist, hz, 0.3), mist], n * 1.3 - 0.1, x, y), 0.85);
                else if (a > bayer(x, y) - 0.4)
                    p.set(x, y, mist, 0.3);
            }
        }
        // A condor, round and round on nothing.
        const a = m.clock * 0.22;
        const [x, y] = [150 + Math.cos(a) * 80, 66 + Math.sin(a) * 18];
        const s = 5 + 2.4 * Math.sin(a);
        const f = Math.sin(m.clock * 0.9) > 0.86 ? Math.sin(m.clock * 9) * 3 : 0;
        p.line(x - s * 1.6, y - 2 + f, x, y, t(hex('#2a2430')));
        p.line(x, y, x + s * 1.6, y - 2 + f, t(hex('#2a2430')));
        p.line(x - s * 1.4, y - 1 + f, x + s * 1.4, y - 1 + f, t(hex('#e8e4e0')), 0.5);
    });
    c.touch.push({ id: 'condor', kind: 'poke', x: 70, y: 44, w: 160, h: 44 });
    // --- the city: terraces, gables without roofs, stairs ---
    const crest = along([[-400, 210], [-40, 204], [30, 196], [90, 188], [150, 184], [220, 186], [290, 192], [340, 200], [400, 214], [470, 232], [900, 250]]);
    const TURF = tones('#2c5220', '#46782c', '#6aa038', '#98c84a', '#ccea78');
    const WALL = tones('#5a5048', '#80746a', '#a89a8a', '#ccbea8', '#ece0c8');
    for (let x = L; x < R; x++) {
        const top = crest(x);
        for (let y = Math.round(top); y < 262; y++) {
            const d = y - top;
            // Step below step: a strip of grass, then the wall that holds it.
            const f = mod(d + 2 * noise(x / 40, 1, 36), 9.5);
            const wall = f > 5;
            const course = Math.floor(f);
            const joint = mod(x + course * 3 + Math.floor(speck(Math.floor(d / 9.5), course, 3) * 5), 5) === 0;
            fg.set(x, y, wall ? tone(WALL, 0.5 + (speck(Math.floor((x + course * 3) / 5), Math.floor(d), 4) - 0.5) * 0.6 - (joint ? 0.3 : 0) - (f > 8.6 ? 0.26 : 0) + (f < 6 ? 0.2 : 0), x, y) : tone(TURF, 0.6 + (rough(x / 5, y / 3, 138, 2) - 0.5) * 1.1, x, y));
        }
    }
    const house = (x, y, w, hh, d) => {
        // A gable end and the long wall running back from it; no roof these five hundred years.
        const deep = Math.round(w * 1.3);
        for (let i = 0; i < deep; i++)
            for (let j = 0; j < hh * 0.62; j++)
                fg.set(x + d * (w / 2 + i), y - j - i * 0.12, tone(WALL, 0.3 + (speck(Math.floor((i + (Math.floor(j / 3) % 2) * 2) / 4), Math.floor(j / 3), x) - 0.5) * 0.5 - (j % 3 === 0 ? 0.12 : 0) + (j > hh * 0.62 - 2 ? 0.24 : 0), i, j));
        for (let i = -Math.round(w / 2); i <= w / 2; i++) {
            const up = hh * 0.62 + (1 - Math.abs(i) / (w / 2)) * hh * 0.42;
            for (let j = 0; j < up; j++) {
                const row = Math.floor(j / 3);
                fg.set(x + i, y - j, tone(WALL, 0.62 + (speck(Math.floor((i + 40 + (row % 2) * 2) / 4), row, x + 1) - 0.5) * 0.5 - (j % 3 === 0 || mod(i + (row % 2) * 2, 4) === 0 ? 0.2 : 0) + (j > up - 1.5 ? 0.24 : 0), x + i, y - j));
            }
        }
        // Windows wider at the sill than the head.
        for (const e of w > 15 ? [-w * 0.24, w * 0.24] : [0])
            for (let j = 0; j < 5; j++)
                fg.rect(x + e - 1 - (j < 3 ? 0.6 : 0), y - hh * 0.36 - j, 3 + (j < 2 ? 1 : 0), 1, hex('#2c2830'));
    };
    for (const [x, w, hh, d] of [[62, 14, 14, 1], [92, 14, 14, 1], [122, 15, 15, 1], [40, 13, 13, 1], [150, 15, 16, 1], [318, 14, 14, -1], [346, 14, 14, -1], [300, 13, 13, -1]])
        house(x, Math.round(crest(x)) + 5, w, hh, d);
    for (const [x, y, w, hh, d] of [[76, 214, 20, 20, 1], [120, 212, 20, 21, 1], [34, 218, 20, 19, 1], [356, 222, 20, 19, -1], [322, 216, 18, 18, -1], [28, 246, 27, 27, 1], [94, 242, 26, 27, 1], [402, 248, 26, 26, -1]])
        house(x, y, w, hh, d);
    for (let x = -30, k = 0; x > L - 20; x -= 44, k++)
        house(x, 220 + (k % 2) * 22, 22, 22, 1);
    for (let x = 520, k = 0; x < R; x += 50, k++)
        house(x, 262, 22, 20, -1);
    for (let k = 0; k < 15; k++)
        fg.rect(196 + k * 0.7, 196 + k * 4.4, 11 + k * 0.5, 3, k % 2 ? WALL[3] : WALL[2]);
    // --- our terrace ---
    const edge = (x) => 256 + 3 * Math.sin(x * 0.02);
    soil(fg, c, { y0: edge, cols: TURF, horizon: 190, seed: 139, grit: 0.006 });
    for (let x = L; x < R; x += 9)
        boulder(fg, x + 4, edge(x) + 4, 5.4, 7, WALL, h.side, Math.round(x) + 1200);
    const q = rng(c.seed + 29);
    for (let k = 0; k < (R - L) / 7; k++) {
        const x = L + q() * (R - L);
        const y = 270 + q() * (B - 270);
        if (Math.abs(x - 240) < 40)
            continue;
        tuft(fg, x, y, 0.3 + q() * 0.3, TURF, q, 9);
        if (k % 4 === 0)
            fg.rect(x + 3, y - 5, 2, 2, [hex('#f0c63c'), hex('#e85a8a'), hex('#c89cf0')][(k >> 2) % 3]);
    }
    // Llamas have the run of the place.
    c.touch.push({ id: 'llama', kind: 'poke', x: 356, y: 208, w: 88, h: 74 });
    c.live.push((p, m) => {
        for (const [i, [x0, y0, d, wool, z]] of [[420, 252, -1, '#b0784c', 0.8], [382, 278, -1, '#f2e8da', 1.12]].entries()) {
            const s = m.since('llama');
            const hop = s < 0.5 && i === 1 ? Math.round(8 * Math.sin((s / 0.5) * Math.PI)) : 0;
            const [x, y] = [x0, y0 - hop];
            const w = ramp(t(hex(wool)));
            const at = (a, b) => [x + a * d * z, y + b * z];
            shadow(p, x0, y0, Math.round(17 * z), 0.3);
            for (const u of [-10, -6, 7, 11]) {
                paint(p, limb([at(u, -16), at(u, -1)], [2.5 * z, 1.5 * z]), w, { sh: 1, hi: 0 });
                p.rect(x + u * d * z - 1, y - 2, 3, 2, INK);
            }
            paint(p, blob([at(-15, -14), at(-15, -25), at(-6, -29), at(8, -28), at(15, -22), at(13, -12), at(0, -11)]), w, { sh: 4, hi: 2 });
            for (let k = 0; k < 24; k++)
                p.set(x + (-12 + ((k * 7) % 24)) * d * z, y - (14 + ((k * 5) % 13)) * z, k % 2 ? w[4] : w[1]);
            paint(p, blob([at(-8, -29), at(7, -29), at(8, -18), at(-9, -18)]), ramp(t(i ? pal.accent : pal.primary)), { sh: 1, hi: 1 });
            for (let k = -7; k < 7; k += 2)
                p.rect(x + k * d * z, y - (k % 4 ? 25 : 22) * z, 2, 2, t(k % 4 ? hex('#f0c63c') : pal.secondary));
            // Chewing in time.
            const nod = m.on ? Math.round(1.8 * m.pulse) : 0;
            paint(p, limb([at(12, -22), at(17, -36), at(17, -48 + nod)], [5.4 * z, 4.2 * z, 4 * z]), w, { sh: 2, hi: 1 });
            paint(p, blob([at(13, -52 + nod), at(17, -56 + nod), at(23, -51 + nod), at(27, -48 + nod), at(26, -45 + nod), at(16, -45 + nod)]), w, { sh: 1, hi: 1 });
            for (const e of [13, 18])
                paint(p, poly([at(e, -54 + nod), at(e + 1, -62 + nod), at(e + 3.5, -55 + nod)]), w, { sh: 0, hi: 1 });
            p.rect(x + 19 * d * z, y - (51 - nod) * z, 1, 2, INK);
            const chew = m.on ? (mod(m.t * 2, 1) < 0.5 ? 1 : 0) : Math.floor(m.clock * 2) % 2;
            p.rect(x + (d > 0 ? 24 : -26) * z, y - (45 - nod) * z + chew, 3, 1, INK);
            for (let k = 0; k < 4; k++)
                p.rect(x + (14 + k * 2) * d * z, y - (31 - (k % 2)) * z, 2, 2, t([hex('#e8503c'), hex('#f0c63c'), hex('#3f8ac8'), hex('#5fb05a')][k]));
        }
        // Early walkers down among the houses.
        if (time !== 'night')
            for (let k = 0; k < 9; k++) {
                const x = 40 + mod(k * 47 + m.clock * (k % 2 ? 1.6 : -1.3), 260);
                if (x > 196 && x < 286)
                    continue;
                folk(p, Math.round(x), 228 + (k % 3) * 9, 10 + (k % 3), k + 2, 1 + (Math.floor(m.clock * 3 + k) % 2), t);
            }
    });
    // A brazier on the terrace; lamps in the old windows at night.
    const burn = c.is('brazier', time !== 'day');
    c.touch.push({ id: 'brazier', kind: 'flip', x: 130, y: 242, w: 34, h: 40 });
    for (const s of [box(140, 268, 14, 12), box(136, 262, 22, 6)])
        paint(fg, s, WALL, { sh: 2, hi: 1 });
    if (burn) {
        c.lights.push({ x: 147, y: 266, rx: 150, ry: 60, col: [255, 160, 80], a: dark ? 1.2 : 0.4 });
        c.live.push((p, m) => campfire(p, 147, 264, m, 0.8));
    }
    if (dark)
        c.live.push((p, m) => {
            for (const [i, [x, y]] of [[72, 206], [81, 206], [115, 204], [125, 204], [28, 235], [94, 231], [351, 214], [402, 238]].entries()) {
                p.rect(x - 1, y - 2, 3, 4, [255, 206, 120]);
                glowAt(p, x, y, 13, 11, [255, 180, 90], 0.45 + (m.on && mod(i + Math.floor(m.t), 3) === 0 ? 0.4 * m.pulse : 0));
            }
        });
}
export function icecave(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const LOOKS = {
        dawn: { out: ['#e8a8b4', '#ffd4b8', '#fff0d8'], amb: [176, 190, 220], fig: [220, 220, 236], rim: [255, 206, 190], ice: ['#0c2c50', '#1c5484', '#3c8cb4', '#7cc4d8', '#c4ecf0', '#ffffff'] },
        day: { out: ['#8cc8ec', '#c8e8f8', '#ffffff'], amb: [186, 224, 240], fig: [226, 242, 250], rim: [220, 250, 255], ice: ['#083058', '#106090', '#1c98c0', '#58ccdc', '#a8f0f0', '#ffffff'] },
        dusk: { out: ['#6a3a8a', '#e0688c', '#ffb878'], amb: [140, 138, 200], fig: [212, 200, 232], rim: [255, 170, 130], ice: ['#120c3c', '#282468', '#4a4c9c', '#7c84c8', '#bcb8e8', '#ffe8e4'] },
        night: { out: ['#070c24', '#0c2a3c', '#1c6a5c'], amb: [80, 100, 160], fig: [184, 196, 236], rim: [110, 240, 230], ice: ['#040c24', '#0a1e48', '#143c74', '#2468a0', '#58a8cc', '#b8ecf4'] },
    };
    const k = LOOKS[time];
    const dark = isDark(time);
    c.ambient = k.amb;
    c.figure = { ambient: k.fig, rim: { col: k.rim, a: 0.7, side: -1 } };
    c.dark = true;
    c.floor = [[174, 284], [330, 286], [120, 292], [384, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const t = tinter(c);
    const ICE = k.ice.map(hex);
    // The way out, low at the back: snow light, and a river running to it.
    const [ox, oy] = [172, 196];
    for (let y = 150; y < 226; y++)
        for (let x = 90; x < 262; x++) {
            const v = (y - 156) / 50;
            bg.set(x, y, v < 0.5 ? mix(hex(k.out[0]), hex(k.out[1]), v * 2) : mix(hex(k.out[1]), hex(k.out[2]), Math.min(1, v * 2 - 1)));
        }
    range(bg, c, { top: (x) => 186 - 14 * noise(x / 24, 2, 41), to: 228, cols: dye(tones('#6c84ac', '#a4b8d4', '#dce6f0', '#ffffff'), dark ? [120, 140, 200] : [255, 255, 255]), side: 1, seed: 151, from: 90, till: 262 });
    // --- the vault: ice in scallops, each with a bright edge, lit from the mouth ---
    const hole = (x, y) => {
        const e = Math.hypot((x - ox) / 56, (y - oy) / 30) + (rough(x / 11, y / 8, 152, 3) - 0.5) * 0.5;
        return y < 214 ? e : 9;
    };
    const cell = (x, y) => {
        // Distance to the nearest edge between hollows; the hollow's own number.
        const z = 0.34 + Math.min(1.5, Math.hypot((x - ox) / 1.5, y - oy) / 140);
        const u = (x - ox) / (30 * z);
        const v = (y - oy) / (15 * z) + 0.35 * Math.sin(u * 1.3);
        let [a, b, id] = [9, 9, 0];
        for (let j = -1; j <= 1; j++)
            for (let i = -1; i <= 1; i++) {
                const [ci, cj] = [Math.floor(u) + i, Math.floor(v) + j];
                const d = Math.hypot(u - ci - speck(ci, cj, 5), v - cj - speck(ci, cj, 6));
                if (d < a)
                    [b, a, id] = [a, d, speck(ci, cj, 7)];
                else if (d < b)
                    b = d;
            }
        return { rim: b - a, mid: a, id };
    };
    const ledge = (x) => 214 + Math.abs(x - 190) * 0.07 + (rough(x / 9, 1, 153, 3) - 0.5) * 8;
    const seams = [];
    for (let y = T; y < 246; y++)
        for (let x = L; x < R; x++) {
            const e = hole(x, y);
            if (e < 1)
                continue;
            if (y > ledge(x))
                continue;
            const c1 = cell(x, y);
            const near = Math.max(0, 1 - Math.hypot((x - ox) / 330, (y - oy) / 210));
            const v = near * 0.62 + (c1.id - 0.5) * 0.24 + (0.46 - c1.mid) * 0.22 + (c1.rim < 0.07 ? 0.24 : c1.rim < 0.16 ? 0.08 : 0) + (rough(x / 4, y / 7, 154, 2) - 0.5) * 0.24 + (e < 1.12 ? 0.42 : 0) - (rough(x / 60, y / 40, 155) > 0.6 ? 0.1 : 0);
            fg.set(x, y, tone(ICE, v, x, y));
            if (c1.rim < 0.05 && near > 0.1)
                seams.push([x, y]);
            // Bubbles and grit frozen in.
            if (speck(x, y, 11) > 0.997)
                fg.set(x, y, ICE[5]);
            if (rough(x / 44, y / 5, 156, 3) > 0.76)
                fg.set(x, y, ICE[0], 0.4);
        }
    c.emit.push((p) => {
        // (Ice makes its own light of what comes in: keep it as painted.)
        for (let y = T; y < 246; y++)
            for (let x = L; x < R; x++) {
                if (hole(x, y) < 1 || y > ledge(x))
                    continue;
                const v = p.get(x + p.ox, y + p.oy);
                if (v)
                    p.set(x, y, v.map((q, i) => Math.min(255, (q * 245) / Math.max(60, k.amb[i]))));
            }
    });
    const bright = vivid(pal.accent, 0.72);
    const lamps = c.is('glow', dark);
    c.touch.push({ id: 'glow', kind: 'flip', x: 300, y: 60, w: 170, h: 120 });
    c.live.push((p, m) => {
        // Light runs along the edges of the hollows, out from the mouth, on the beat.
        for (let i = 0; i < seams.length; i++) {
            const [x, y] = seams[i];
            const d = Math.hypot(x - ox, (y - oy) * 1.4);
            const w = m.on ? Math.max(0, 1 - Math.abs(mod(m.t, 2) * 190 - d) / 26) * (0.35 + 0.65 * m.energy) : 0.22 + 0.2 * Math.sin(m.clock * 0.7 + d * 0.03);
            if (w > 0.06)
                p.set(x, y, mix(ICE[5], bright, lamps ? 0.5 : 0.12), Math.min(0.9, w));
        }
        glowAt(p, ox, oy - 6, 120, 74, hex(k.out[1]), 0.42 + 0.14 * m.pulse);
        if (lamps)
            for (const [i, [x, y]] of [[340, 214], [440, 222], [64, 220]].entries()) {
                const col = vivid([pal.accent, pal.primary, pal.secondary][i], 0.62);
                for (let j = 0; j < 130; j++)
                    for (let e = -j * 0.36; e <= j * 0.36; e += 1)
                        if ((1 - j / 130) * (0.6 + 0.4 * m.mids) * (1 - Math.abs(e) / (j * 0.4 + 1)) > bayer(Math.round(x + e), y - j))
                            screen(p, x + e, y - j, col, 0.3);
            }
    });
    // --- black gravel, a stream of melt down the middle of it ---
    const GRIT = tones('#0c1018', '#1a2028', '#2c343c', '#444e54', '#66727a');
    soil(fg, c, { y0: ledge, cols: GRIT, horizon: 196, seed: 157, grit: 0.03 });
    const run = (y) => {
        const v = Math.max(0, (y - 208) / 92);
        return { x: 172 - 70 * v + 16 * Math.sin(v * 5), w: 7 + 40 * v ** 1.2 };
    };
    const melt = [ICE[1], ICE[2], ICE[3], ICE[4]];
    for (let y = 210; y < B; y++) {
        const { x, w } = run(y);
        for (let i = -Math.round(w); i <= w; i++)
            if (y > ledge(x + i) - 1)
                fg.set(x + i, y, tone(melt, 0.46 + (rough((x + i) / 14, y / 2.6, 158) - 0.5) * 1.6 - (Math.abs(i) > w - 2 ? 0.3 : 0), Math.round(x + i), y));
    }
    c.live.push((p, m) => {
        for (let q = 0; q < 70; q++) {
            const a = mod(q * 0.618 + m.roll * 0.04 + m.clock * 0.03, 1);
            const y = 211 + a * a * (B - 211);
            const { x, w } = run(y);
            p.rect(x + (speck(q, 1) - 0.5) * 1.7 * w, y, 2 + a * 7, 1, ICE[5], 0.35 + 0.4 * speck(q, 2));
        }
    });
    const q = rng(c.seed + 31);
    for (let n = 0; n < Math.round((R - L) / 8); n++) {
        const x = L + q() * (R - L);
        const y = 226 + q() * (B - 228);
        const r = run(y);
        if (Math.abs(x - 240) < 38 && y > 262)
            continue;
        if (Math.abs(x - r.x) < r.w * 0.8 && n % 5)
            continue;
        boulder(fg, x, y, 2 + q() * (y - 214) * 0.13, 2 + q() * (y - 214) * 0.09, n % 4 === 0 ? [ICE[1], ICE[2], ICE[3], ICE[4], ICE[5]] : GRIT, -1, n + 1500);
    }
    // Icicles, dripping in time.
    const teeth = Array.from({ length: Math.round((R - L) / 15) }, (_, i) => [Math.round(L + ((i + q()) / Math.round((R - L) / 15)) * (R - L)), 8 + q() ** 2 * 40]);
    c.touch.push({ id: 'ice', kind: 'poke', x: L, y: T, w: R - L, h: 34 - T });
    c.live.push((p, m) => {
        for (const [i, [x, len]] of teeth.entries()) {
            const y0 = T;
            for (let j = 0; j < len - T * 0.2; j++) {
                const w = 3.4 * (1 - j / (len - T * 0.2)) ** 0.8;
                for (let e = -Math.round(w); e <= w; e++)
                    p.set(x + e, y0 + j, e < 0 ? ICE[4] : e === 0 ? ICE[5] : ICE[2], 0.9);
            }
            const chime = m.since('ice') < 1.4 ? Math.max(0, 1 - Math.abs(m.since('ice') * 14 - i * 0.5)) : 0;
            if (chime > 0 || (m.on && mod(i + Math.floor(m.t), 5) === 0))
                glowAt(p, x, y0 + len, 10, 10, ICE[5], Math.max(chime, 0.6 * m.pulse));
            if (i % 3 === 0) {
                const a = mod(m.roll * 0.5 + i * 0.37, 1);
                const y = y0 + len + a * a * (236 - y0 - len);
                p.rect(x, y, 1, 3, ICE[5], 0.9);
                if (a > 0.94)
                    for (const e of [-3, 3])
                        p.set(x + e, 236, ICE[5]);
            }
        }
        // Two in helmets, taking it in.
        onlooker(p, 330, 256, 32, { coat: t(hex('#c8303a')), legs: t(hex('#2c3040')), hair: t(hex('#f0c63c')), pack: t(hex('#3a4a6a')) }, m.on && mod(m.t, 2) < 1 ? 1 : 0, k.rim);
        onlooker(p, 350, 259, 34, { coat: t(hex('#2f6fae')), legs: t(hex('#2a2834')), hair: t(hex('#e8e4ea')), pack: t(pal.accent) }, m.on && mod(m.t, 2) < 1 ? 0 : 1, k.rim);
        for (const [x, y] of [[330, 227], [350, 228]]) {
            p.rect(x - 1, y - 2, 3, 2, [255, 252, 226]);
            glowAt(p, x, y - 1, 14, 12, [255, 250, 220], 0.6);
        }
        motes(p, L, 60, R - L, 160, 30, m.clock, ICE[5], 0.6, 1.5);
        // Breath.
        steam(p, 252, 214, m, 0.2);
    });
}
