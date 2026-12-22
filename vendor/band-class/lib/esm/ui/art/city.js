/** Band Class art — cities: a roof in Queens, the rink in the park, Times Square, a street of red lanterns, a castle in its moat. */
import { hex, mix, rng } from '../pixel';
import { beam, noise, rough, speck, tone, vivid } from './canvas';
import { INK, blob, boards, box, bricks, ell, extra, flat, glowAt, limb, mod, paint, passing, plant, poly, ramp, shadow, wire } from './stage';
import { bigText, cat, daylight, isDark, ripples, sky, steam } from './scenery';
import { COATS, block, boulder, clouds, dye, empire, fir, folk, inside, leafy, mirror, skyline, soil, suspension, tinter, tones } from './land';
const CITY = {
    dawn: { wall: tones('#5f5482', '#84709a', '#aa8ea8', '#dcb4b0'), on: hex('#ffe0a8'), off: hex('#54487a'), lit: 0.12, haze: hex('#f0b8a8'), mist: 0.6 },
    day: { wall: tones('#56678a', '#7a8ca8', '#a2b2c6', '#d0dae2'), on: hex('#d4e8f2'), off: hex('#3e5070'), lit: 0.16, haze: hex('#bcd4e4'), mist: 0.5 },
    dusk: { wall: tones('#382450', '#563464', '#7e4c74', '#c07c80'), on: hex('#ffd27e'), off: hex('#2a1c42'), lit: 0.36, haze: hex('#e8937c'), mist: 0.5 },
    night: { wall: tones('#0e1130', '#181c44', '#252b5c', '#3a4280'), on: hex('#ffd27a'), off: hex('#0b0d26'), lit: 0.5, haze: hex('#34387a'), mist: 0.4 },
};
/** Sunset over the river: rose, then peach. */
const ROSE = {
    dawn: { sky: ['#6a78b4', '#a894c0', '#e4a8b4', '#ffc8a4', '#ffe4bc'] },
    dusk: { sky: ['#4a4088', '#94589c', '#dc7090', '#ff9a68', '#ffcc84'], cloud: '#b8588c' },
};
const DECK = {
    dawn: ['#8a80aa', '#d09ab0', '#ffd8bc'], day: ['#a8b8cc', '#dfe6ec', '#ffffff'], dusk: ['#7a4478', '#d0607c', '#ffb87a'], night: ['#12153a', '#20244e', '#363a70'],
};
const low = (t) => t === 'dawn' || t === 'dusk';
export function rooftop(c) {
    const { bg, fg, L, R, T, pal, time } = c;
    const h = daylight(c, ROSE[time]);
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[178, 262], [326, 262], [150, 292], [356, 294]];
    c.wall = [];
    const look = CITY[time];
    const sun = time === 'day' ? [146, 38] : time === 'night' ? [128, 50] : [276, 128];
    sky(c, L, T, R - L, 180 - T, { sun, r: time === 'night' ? 15 : 13, hour: h, clouds: 0 });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.1 : 0.45, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 18 } });
    if (time === 'night') {
        // The moon in eclipse, copper, one edge still bright.
        glowAt(bg, sun[0], sun[1], 46, 46, [200, 90, 60], 0.4);
        for (const [x, y] of inside(ell(sun[0], sun[1], 15))) {
            const lit = Math.max(0, (x - sun[0] + (sun[1] - y)) / 21 - 0.35);
            bg.set(x, y, mix(mix(hex('#a8482c'), hex('#e08a54'), rough(x / 7, y / 7, 5, 3)), [255, 236, 214], Math.min(0.9, lit * 1.3)));
        }
    }
    // Midtown across the river, row behind row.
    const RIVER = 180;
    skyline(bg, c, { base: RIVER, look: { ...look, wall: look.wall.map((v) => mix(v, look.haze, 0.42)), lit: look.lit * 0.6 }, side: h.side, seed: 3, low: 24, high: 74, wide: 12 });
    const windows = skyline(bg, c, { base: RIVER, look, side: h.side, seed: 8, low: 12, high: 46, wide: 11 });
    const one = (x, w, hh, top, s) => windows.push(...block(bg, RIVER, x, w, hh, top, look, h.side, s));
    one(306, 7, 116, 'flat', 90);
    one(284, 10, 104, 'step', 91);
    one(330, 21, 74, 'slant', 92);
    one(252, 16, 66, 'step', 93);
    one(158, 17, 60, 'flat', 94);
    one(26, 17, 88, 'spire', 95);
    for (let x = -60, k = 0; x > L - 20; x -= 44, k++)
        one(x, 16, 54 + ((k * 31) % 40), k % 2 ? 'step' : 'flat', 100 + k);
    for (let x = 560, k = 0; x < R; x += 44, k++)
        one(x, 16, 54 + ((k * 23) % 40), k % 2 ? 'spire' : 'flat', 120 + k);
    empire(bg, 214, RIVER, 112, look, h.side);
    mirror(bg, c, { y0: RIVER, y1: 214, tint: mix(mix(hex('#3a6a86'), hex(h.sky[h.sky.length - 2]), time === 'day' ? 0.2 : 0.6), look.wall[0], time === 'night' ? 0.6 : 0.12), a: time === 'night' ? 0.55 : 0.66, squash: 1.5, wob: 5 });
    // The big green bridge comes over from the island.
    const deck = (x) => 160 + Math.max(0, x - 84) * 0.1;
    suspension(bg, { x0: L, x1: 196, deck, towers: L < -150 ? [{ x: -160, top: 98, foot: 192, w: 11 }, { x: 84, top: 88, foot: 198, w: 14 }] : [{ x: 84, top: 88, foot: 198, w: 14 }], cols: dye(tones('#3f6266', '#5f8a8c', '#86b0ae', '#b8d6ce'), h.amb, look.haze, dark ? 0.16 : 0.1), every: 6 });
    c.liveBg.push((p, m) => {
        ripples(p, L, R - L, RIVER, 214, m, mix(hex(h.sky[h.sky.length - 1]), [255, 255, 255], 0.3), low(time) ? { x: sun[0], col: h.sun } : null);
        // The crown of the Empire State keeps the beat, in the student's colours.
        if (dark) {
            const col = vivid(mod(Math.floor(m.t / 4), 2) ? pal.accent : pal.primary, 0.66);
            p.rect(210, RIVER - 86, 9, 7, col, 0.5 + 0.5 * m.pulse);
            p.rect(212, RIVER - 96, 5, 9, col, 0.4 + 0.6 * m.pulse);
            glowAt(p, 214, RIVER - 88, 22, 20, col, 0.35 + 0.45 * m.pulse);
            for (const [i, [x, y]] of windows.entries())
                if (m.on && speck(i, Math.floor(m.t), 3) < 0.03 + m.highs * 0.05)
                    p.rect(x, y, 2, 2, look.on);
            // Lamps along the cables, a chase of them.
            for (let x = Math.ceil(L / 7) * 7; x < 190; x += 7)
                p.set(x, deck(x) - 2, mod(x / 7 - Math.floor(m.t * 2), 5) === 0 ? [255, 255, 240] : [255, 220, 150], 0.9);
        }
        // A speedboat throws up its wake.
        const s = passing(m, 'boat', 38, 12);
        if (s < 12) {
            const x = Math.round(R + 20 - (s / 12) * (R - L + 60));
            for (let i = 0; i < 46; i++) {
                const up = 9 * Math.exp(-(((i - 9) / 7) ** 2)) + 2;
                for (let j = 0; j < up; j++)
                    if (speck(i + Math.floor(m.clock * 14), j, 4) > 0.35 + i / 90)
                        p.set(x + 5 + i, 199 - j, mix(hex(h.sky[h.sky.length - 1]), [255, 255, 255], 0.7), 1 - i / 60);
            }
            p.rect(x - 6, 197, 13, 3, t(hex('#2c2a3c')));
            p.rect(x - 9, 197, 4, 1, t(hex('#e8e4e8')));
            p.rect(x, 192, 3, 5, t(hex('#c8483f')));
            p.rect(x, 190, 3, 2, t(hex('#d9a07a')));
        }
    });
    c.touch.push({ id: 'boat', kind: 'poke', x: 150, y: RIVER, w: 200, h: 24 });
    // --- our street: a white front with red hoods and a fire escape, a brick one beside it ---
    const white = tones('#8e7f8c', '#b4a6ac', '#d8ccca', '#efe6de');
    const lights = c.is('neighbours', dark);
    c.touch.push({ id: 'neighbours', kind: 'flip', x: 378, y: 122, w: 90, h: 80 });
    for (let y = 122; y < 226; y++)
        for (let x = 376; x < 456; x++)
            fg.set(x, y, tone(white, 0.62 + (rough(x / 13, y / 17, 4) - 0.5) * 0.9 - (y > 190 ? 0.08 : 0), x, y));
    paint(fg, box(372, 116, 88, 8), ramp('#d8ccca'), { sh: 2, hi: 1 });
    for (let x = 376; x < 456; x += 6)
        fg.rect(x, 124, 3, 3, hex('#8e7f8c'));
    bricks(fg, 456, 98, R - 456, 128, hex('#8f4236'), 8, 3);
    paint(fg, box(453, 92, R - 450, 7), ramp('#6a4a48'), { sh: 2, hi: 1 });
    const wins = [[384, 138], [408, 138], [432, 138], [384, 176], [408, 176], [432, 176], [468, 118], [468, 160]];
    for (let x = 500; x < R; x += 32)
        wins.push([x, 118], [x, 160]);
    for (const [i, [x, y]] of wins.entries()) {
        paint(fg, box(x - 1, y - 1, 15, 23), ramp('#6a5458'), { sh: 1, hi: 0 });
        if (y < 150 && x < 450) {
            paint(fg, poly([[x - 3, y + 1], [x - 1, y - 7], [x + 6, y - 12], [x + 13, y - 7], [x + 15, y + 1]]), ramp('#b8443a'), { sh: 1, hi: 1 });
            fg.rect(x + 2, y - 4, 9, 4, hex('#7e2c2a'));
        }
        else
            fg.rect(x - 2, y - 3, 17, 2, hex('#c8b8b4'));
        const on = lights && i % 3 !== 1;
        c.emit.push((p) => {
            p.rect(x + 1, y + 1, 11, 19, on ? hex('#ffd48a') : dye([hex('#8fb0c4')], h.amb)[0]);
            if (!on)
                p.line(x + 2, y + 17, x + 10, y + 3, dye([hex('#d8ecf4')], h.amb)[0]);
            p.rect(x + 1, y + 10, 11, 1, hex('#5a4448'));
        });
        if (on)
            c.lights.push({ x: x + 6, y: y + 12, rx: 26, ry: 24, col: [255, 200, 120], a: 0.5 });
        if (on && i % 2 === 0)
            c.live.push((p, m) => {
                // Someone in there's dancing too.
                const s = m.on ? Math.round(Math.sin(Math.PI * m.t + i) * 2) : 0;
                p.rect(x + 4 + s, y + 12, 5, 8, [150, 84, 60]);
                p.rect(x + 5 + s, y + 8 + (m.pulse > 0.4 ? 1 : 0), 3, 4, [120, 66, 50]);
            });
    }
    const iron = ramp('#3a3440');
    for (const y of [164, 202]) {
        fg.rect(380, y, 72, 2, iron[1]);
        fg.rect(380, y, 72, 1, iron[3]);
        fg.rect(380, y - 11, 72, 1, iron[2]);
        for (let x = 380; x <= 452; x += 4)
            fg.rect(x, y - 11, 1, 11, iron[1]);
        for (let x = 380; x < 452; x += 3)
            fg.set(x, y + 2, iron[0]);
    }
    for (let j = 0; j < 38; j++)
        for (const u of [0, 5])
            fg.rect(438 - j * 0.7 + u, 164 + j, 1, 1, iron[2]);
    for (let j = 2; j < 38; j += 4)
        fg.rect(438 - j * 0.7, 164 + j, 6, 1, iron[3]);
    // A water tank on the brick one.
    for (const x of [470, 482, 492])
        fg.rect(x, 74, 2, 19, iron[1]);
    paint(fg, box(466, 48, 31, 27), ramp('#8f5a3c'), { sh: 5, hi: 2 });
    for (let x = 469; x < 496; x += 4)
        fg.rect(x, 49, 1, 25, hex('#5a3628'));
    for (const y of [54, 66])
        fg.rect(466, y, 31, 1, hex('#3a2c30'));
    paint(fg, poly([[463, 49], [481, 36], [500, 49]]), ramp('#5a4a58'), { sh: 3, hi: 1 });
    // --- our roof ---
    boards(c, 224, 150, hex('#94705a'), 13);
    bricks(fg, L, 209, 376 - L, 17, hex('#9c4e40'), 9, 3);
    paint(fg, box(L - 2, 203, 380 - L, 6), ramp('#b9aeb4'), { sh: 2, hi: 1 });
    for (let x = L; x < 376; x += 34)
        fg.rect(x, 203, 1, 6, hex('#7e747c'));
    fg.rect(L, 226, R - L, 2, INK, 0.5);
    // An AC unit with a fan (give it a spin), a dish, herbs in boxes.
    paint(fg, box(20, 188, 50, 38), ramp('#a8a6b8'), { sh: 4, hi: 1 });
    flat(fg, ell(39, 206, 13), hex('#3a3548'));
    for (let y = 192; y < 222; y += 3)
        fg.rect(57, y, 10, 1, hex('#5d5870'));
    c.touch.push({ id: 'fan', kind: 'poke', x: 20, y: 188, w: 50, h: 38 });
    c.live.push((p, m) => {
        const a = m.clock * 2 + m.ran.energy * 9 + (m.since('fan') < 2 ? Math.PI * 6 * (1 - (1 - m.since('fan') / 2) ** 2) : 0);
        for (let q = 0; q < 3; q++)
            for (let d = 2; d < 12; d++)
                for (let w = 0; w < 5; w++) {
                    const g = a + (q * Math.PI * 2) / 3 + d * 0.06 + w * 0.11;
                    p.set(39 + Math.cos(g) * d, 206 + Math.sin(g) * d, t(w > 2 ? hex('#a8a4ba') : hex('#787490')));
                }
        p.rect(38, 205, 3, 3, INK);
    });
    for (const [x, w] of [[96, 48], [300, 44]]) {
        paint(fg, box(x, 215, w, 13), ramp('#8f5a3c'), { sh: 2, hi: 1 });
        for (let i = 2; i < w - 2; i++)
            for (let k = 0; k < 2; k++) {
                const up = 5 + speck(i, k, 7) * 10;
                fg.line(x + i, 215, x + i + (speck(i, k, 8) - 0.5) * 7, 215 - up, hex(['#4a8a4a', '#6aa850', '#8fc060', '#3f7a4c'][(i + k) % 4]));
                if (speck(i, k, 9) > 0.86)
                    fg.rect(x + i, 215 - up, 2, 2, [pal.accent, hex('#f0c653'), hex('#f4e8f0')][i % 3]);
            }
    }
    plant(fg, 352, 228, 26, hex('#d9c7a6'), hex('#3f8a66'), 8);
    // Two chairs and a crate with something cold on it.
    const ch = ramp(pal.primary);
    for (const [x, d] of [[60, 1], [112, -1]]) {
        paint(fg, poly([[x - 13 * d, 232], [x - 8 * d, 230], [x - 2 * d, 256], [x - 8 * d, 258]]), ch, { sh: 2, hi: 1 });
        paint(fg, poly([[x - 8 * d, 253], [x + 11 * d, 250], [x + 12 * d, 255], [x - 6 * d, 259]]), ch, { sh: 1, hi: 1 });
        for (const [a, b] of [[-12, -4], [10, 4]])
            fg.line(x + a * d, 252, x + b * d, 272, hex('#d9b48a'));
        for (const [a, b] of [[-4, -13], [4, 13]])
            fg.line(x + a * d, 252, x + b * d, 272, hex('#a9845a'));
    }
    paint(fg, box(78, 254, 18, 15), ramp('#b98a56'), { sh: 2, hi: 1 });
    for (const [x, col] of [[81, '#5f9a5c'], [88, '#b8743a']])
        paint(fg, box(x, 245, 4, 9), ramp(col), { sh: 1, hi: 1 });
    // String lights from a pole to the white building.
    paint(fg, limb([[6, 226], [6, 128]], [1.6, 1.4]), ramp('#5b5064'), { sh: 1 });
    const bulbs = [...wire(fg, [6, 130], [190, 122], 26, 13), ...wire(fg, [190, 122], [378, 118], 26, 13)];
    paint(fg, limb([[190, 208], [190, 122]], [1.4, 1.2]), ramp('#5b5064'), { sh: 1 });
    const strung = c.is('bulbs', time !== 'day');
    c.touch.push({ id: 'bulbs', kind: 'flip', x: 184, y: 118, w: 12, h: 90 });
    if (dark && strung)
        for (const [x, y] of bulbs.filter((_, q) => q % 3 === 1))
            c.lights.push({ x, y: y + 50, rx: 60, ry: 100, col: [255, 200, 130], a: 0.45 });
    const cols = [hex('#ffd884'), mix(pal.accent, [255, 255, 255], 0.35), hex('#ffd884'), mix(pal.primary, [255, 255, 255], 0.4)];
    c.live.push((p, m) => {
        bulbs.forEach(([x, y], q) => {
            const on = !strung ? 0 : !m.on ? 0.75 : mod(q + Math.floor(m.t), 2) ? 0.55 + 0.45 * m.highs : 0.55 + 0.45 * m.pulse;
            p.rect(x - 1, y, 3, 3, mix(hex('#8c8494'), cols[q % 4], on));
            if (on > 0)
                glowAt(p, x, y + 1, 12, 12, cols[q % 4], 0.55 * on);
        });
        if (time !== 'dawn') {
            const sh = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
            extra(p, 322, 244, { top: '#c8604a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: m.energy > 0.6 ? 'one' : 'glass', shade: sh }, m.t, 0.5 * m.energy);
            if (time !== 'day')
                extra(p, 344, 247, { top: '#4f7a9a', skin: '#eec1a0', hair: '#c8662c', hairStyle: 'cap', arms: 'glass', shade: sh }, m.t + 1, 0.5 * m.energy);
        }
        steam(p, 44, 186, m, 0.25);
    });
    cat(c, 'roof-cat', 268, 204, hex('#2a2440'), 1);
}
/** Someone on skates, `s` tall, leaning the way they go. */
function skater(p, x, y, s, k, d, stride, t) {
    const coat = t(COATS[mod(k * 5, 8)]);
    const legs = t(k % 3 ? hex('#2c3048') : hex('#4a4a6a'));
    const w = Math.max(2, Math.round(s * 0.2));
    const lean = d * s * 0.1;
    shadow(p, x, y + 1, Math.max(3, Math.round(s * 0.3)), 0.16);
    p.line(x, y - s * 0.4, x - d * stride * s * 0.22, y, legs);
    p.line(x + 1, y - s * 0.4, x + d * stride * s * 0.12 + 1, y, legs);
    for (let j = 0; j < s * 0.36; j++)
        p.rect(x + lean * (j / (s * 0.36)) - w / 2, y - s * 0.38 - j, w + 1, 1, coat);
    p.line(x + lean, y - s * 0.66, x - d * stride * s * 0.3, y - s * 0.46, coat);
    p.rect(x + lean * 1.3 - w / 2, y - s, w, s * 0.26, t(hex(['#f0c8a8', '#8d5636', '#d9a07a', '#5e3a26'][k % 4])));
    p.rect(x + lean * 1.3 - w / 2, y - s, w, Math.max(1, s * 0.12), t(k % 2 ? COATS[mod(k * 3 + 1, 8)] : hex('#3a2630')));
}
export function rink(c) {
    const { bg, fg, L, R, T, B, time } = c;
    const h = daylight(c, { ...ROSE[time], ...(time === 'dusk' ? { sky: ['#3a3880', '#6c58a6', '#a87cba', '#e4a4a8', '#ffd2a4'] } : {}) });
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[156, 288], [340, 288], [112, 292], [392, 292]];
    c.wall = [];
    c.gear = [306, 284];
    const look = CITY[time];
    const sun = time === 'day' ? [70, 34] : time === 'night' ? [404, 40] : [210, 118];
    sky(c, L, T, R - L, 170 - T, { sun, r: 12, hour: h, clouds: 0 });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.05 : 0.25, to: 140, low: low(time), hole: { x: sun[0], y: sun[1], r: 16 } });
    // Towers along the south side of the park.
    const base = 168;
    const windows = skyline(bg, c, { base, look, side: h.side, seed: 21, low: 26, high: 62, wide: 18 });
    for (const [x, w, hh, top, s] of [[70, 17, 92, 'step', 1], [104, 24, 84, 'point', 2], [186, 22, 136, 'flat', 3], [170, 24, 88, 'flat', 4], [236, 18, 74, 'slant', 5], [286, 15, 70, 'step', 6], [330, 52, 108, 'flat', 7], [384, 24, 96, 'flat', 8], [22, 24, 70, 'tank', 9]])
        windows.push(...block(bg, base, x, w, hh, top, look, h.side, 200 + s));
    for (let x = 500, k = 0; x < R; x += 52, k++)
        windows.push(...block(bg, base, x, 26, 70 + ((k * 37) % 50), k % 2 ? 'flat' : 'step', look, h.side, 230 + k));
    for (let x = -40, k = 0; x > L - 30; x -= 52, k++)
        windows.push(...block(bg, base, x, 26, 70 + ((k * 41) % 50), k % 2 ? 'step' : 'tank', look, h.side, 250 + k));
    // The trees between, turning.
    const leaves = [tones('#5a2c20', '#8a4426', '#b8642c', '#dc9040', '#f0c060'), tones('#4c2a28', '#743630', '#a04838', '#c86c48', '#e09a68'), tones('#3a3a22', '#5c5a2c', '#84803a', '#b0a850', '#d8d078')];
    const green = tones('#16281f', '#22402c', '#31583a', '#467548');
    const q = rng(c.seed + 7);
    for (let r = 0; r < 3; r++)
        for (let x = L - 10 + r * 9; x < R + 10; x += 15 + r * 5) {
            const s = 20 + r * 9 + q() * 14;
            const kind = Math.floor(q() * 5);
            const amb = h.amb;
            if (kind > 3)
                fir(bg, Math.round(x), 176 + r * 6, s * 1.25, dye(green, amb, look.haze, 0.24 - r * 0.1), h.side, r * 100 + Math.round(x));
            else
                leafy(bg, Math.round(x), 176 + r * 6, s, dye(leaves[kind % 3], amb, look.haze, 0.3 - r * 0.12), h.side, r * 70 + Math.round(x));
        }
    c.liveBg.push((p, m) => {
        if (dark && m.on)
            for (const [i, [x, y]] of windows.entries())
                if (speck(i, Math.floor(m.t), 3) < 0.02 + m.highs * 0.05)
                    p.rect(x, y, 2, 2, look.on);
    });
    // --- the ice ---
    const ice = dark ? tones('#a8b4d8', '#c0cae6', '#d6def0', '#e8eef8', '#f8fbff') : tones('#b0c4d8', '#c8d8e6', '#dce8f0', '#ecf4f8', '#ffffff');
    for (let y = 192; y < B; y++)
        for (let x = L; x < R; x++) {
            const z = y - 184;
            const n = rough(((x - 240) * 4) / z, 300 / z, 61);
            let v = 0.56 + (n - 0.5) * 0.8;
            // Cut all over by blades, in long curves.
            const u = ((x - 240) * 60) / z;
            const w = 2400 / z;
            for (const [a, b, r] of [[0, 60, 62], [-60, 90, 90], [80, 40, 70], [20, 130, 120]])
                if (Math.abs(Math.hypot(u - a, (w - b) * 1.6) - r - 5 * noise(u / 20, w / 20, a + 90)) < 0.45)
                    v -= 0.3;
            fg.set(x, y, tone(ice, v, x, y));
        }
    // Boards round the far side, benches behind them, lamps on tall poles.
    paint(fg, box(L - 2, 184, R - L + 4, 9), ramp('#dfe4ee'), { sh: 2, hi: 1 });
    for (let x = Math.floor(L / 30) * 30; x < R; x += 30)
        fg.rect(x, 185, 1, 7, hex('#8f98b0'));
    fg.rect(L, 190, R - L, 2, c.pal.primary);
    const flood = c.is('floods', time !== 'day');
    c.touch.push({ id: 'floods', kind: 'flip', x: 30, y: 116, w: 24, h: 70 }, { id: 'floods', kind: 'flip', x: 426, y: 116, w: 24, h: 70 });
    const poles = [42, 438];
    for (let x = -90; x > L; x -= 130)
        poles.push(x);
    for (let x = 570; x < R; x += 130)
        poles.push(x);
    for (const x of poles) {
        fg.rect(x, 124, 2, 62, hex('#3f4256'));
        paint(fg, box(x - 7, 120, 16, 5), ramp('#5a5e74'), { sh: 1, hi: 1 });
        if (flood)
            c.lights.push({ x, y: 226, rx: 200, ry: 90, col: [255, 236, 200], a: dark ? 0.32 : 0.1 });
        c.live.push((p, m) => {
            if (!flood)
                return;
            for (const e of [-5, 0, 5])
                p.rect(x + e - 1, 122, 4, 3, [255, 250, 226]);
            glowAt(p, x + 1, 124, 40, 34, [255, 226, 160], 0.65 + 0.2 * m.pulse);
            if (dark)
                beam(p, [[x - 6, 125], [x + 8, 125], [x + 64, 250], [x - 62, 250]], [255, 236, 196], 0.12, 0.85);
        });
    }
    c.touch.push({ id: 'zamboni', kind: 'poke', x: 180, y: 178, w: 120, h: 20 });
    c.live.push((p, m) => {
        // Round and round, faster for a loud song: whoever's furthest first.
        const all = Array.from({ length: 30 }, (_, k) => {
            const fast = 0.1 + speck(k, 1, 6) * 0.13;
            const a = m.clock * fast + m.ran.energy * fast * 1.2 + k * 2.4;
            const ring = 0.5 + speck(k, 2, 6) * 0.5;
            const x = 240 + Math.cos(a) * ring * Math.min(260, (R - L) / 2 - 10);
            const y = 226 + Math.sin(a) * ring * 27;
            return { k, x, y, d: Math.sin(a) > 0 ? -1 : 1, a };
        });
        const s = passing(m, 'zamboni', 64, 20, 30);
        const z = Math.round(L - 30 + (s / 20) * (R - L + 60));
        let smoothed = s >= 20;
        for (const b of all.sort((e, f) => e.y - f.y)) {
            if (!smoothed && b.y > 208) {
                smoothed = true;
                p.rect(L, 205, Math.max(0, z - 14 - L), 5, [255, 255, 255], 0.35);
                shadow(p, z, 210, 18, 0.24);
                paint(p, box(z - 16, 193, 26, 13), ramp(t(hex('#3f7fc0'))), { sh: 2, hi: 1 });
                paint(p, box(z + 4, 199, 14, 8), ramp(t(hex('#e8ecf2'))), { sh: 1, hi: 1 });
                p.rect(z - 14, 197, 16, 3, t(hex('#f0c653')));
                for (const e of [-10, 8])
                    paint(p, ell(z + e, 207, 3), ramp(t(hex('#2c2a38'))), { sh: 0, hi: 1 });
                folk(p, z - 4, 194, 12, 4, 0, t);
                if (dark)
                    glowAt(p, z + 18, 203, 16, 8, [255, 246, 210], 0.7);
            }
            const size = 13 + (b.y - 198) * 0.34;
            skater(p, Math.round(b.x), Math.round(b.y), size, b.k, b.d, Math.sin(m.clock * 3.4 + b.k * 2), t);
        }
    });
    // The near rail, with a sign and a few watching over it.
    c.front.push((p) => {
        if (B < 304)
            return;
        const y = B - 14;
        p.rect(L, y, R - L, 14, t(hex('#4a4456')));
        p.rect(L, y, R - L, 2, t(hex('#8a8498')));
        for (let x = Math.floor(L / 9) * 9; x < R; x += 9)
            p.rect(x, y + 2, 1, 12, t(hex('#6a6478')));
    });
}
const WORDS = ['ENCORE', 'LOUD', 'ON AIR', 'HITS', 'PLAY', 'LIVE'];
/** A billboard that never stops: `k` picks what it's showing. */
function billboard(p, x, y, w, h, k, m, cols, dim) {
    const kind = mod(k + Math.floor(m.t / 16), 6);
    const [a, b, d] = [cols[mod(k, cols.length)], cols[mod(k + 1, cols.length)], cols[mod(k + 2, cols.length)]];
    const put = (i, j, c) => p.set(x + i, y + j, mix([18, 16, 34], c, dim));
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            const [u, v] = [i / w, j / h];
            let c;
            if (kind === 0)
                c = mix(a, b, 0.5 + 0.5 * Math.sin((u + v) * 5 - m.roll * 0.8));
            else if (kind === 1) {
                const n = Math.floor(u * 9);
                const band = n < 3 ? m.bass : n < 6 ? m.mids : m.highs;
                c = 1 - v < 0.12 + band * (0.5 + 0.4 * Math.sin(n * 2.3 + m.t * 2)) && (i % Math.max(3, Math.ceil(w / 9))) > 0 ? mix(a, [255, 255, 255], (1 - v) * 0.6) : mix(d, INK, 0.75);
            }
            else if (kind === 2) {
                const r = Math.hypot((u - 0.5) * w, (v - 0.5) * h);
                c = Math.cos(r * 0.55 - mod(m.t, 1) * 6.28) > 0.2 ? a : mix(b, INK, 0.35);
            }
            else if (kind === 3)
                c = mod(Math.floor(u * 6) + Math.floor(v * 5) + Math.floor(m.t), 3) === 0 ? a : mod(Math.floor(u * 6) + Math.floor(v * 5), 2) ? b : mix(b, [255, 255, 255], 0.3);
            else if (kind === 4) {
                // Someone singing, very large.
                const r = Math.hypot((u - 0.5) * 2.2, (v - 0.42) * 2.6);
                const mouth = Math.hypot((u - 0.5) * 6, (v - 0.56 - 0.03 * m.pulse) * (14 - 6 * m.pulse)) < 0.7;
                c = mouth ? hex('#7a1c30') : r < 0.62 ? (Math.abs(v - 0.36) < 0.05 && Math.abs(Math.abs(u - 0.5) - 0.12) < 0.06 ? INK : hex('#d98a68')) : r < 0.86 && v < 0.6 ? hex('#2b2333') : v > 0.76 && Math.abs(u - 0.5) < 0.42 ? a : mix(b, [255, 255, 255], 0.15 * v);
            }
            else
                c = mix(a, INK, 0.1 + 0.25 * Math.abs(Math.sin(v * 9 + m.roll * 0.5)));
            put(i, j, m.pulse > 0.7 && kind !== 4 ? mix(c, [255, 255, 255], 0.16) : c);
        }
    if (kind === 5 || kind === 0) {
        const s = WORDS[mod(k, WORDS.length)];
        const z = Math.max(1, Math.floor((w - 4) / (s.length * 4)));
        if (s.length * 4 * z <= w && h > z * 6)
            bigText(p, Math.round(x + (w - (s.length * 4 - 1) * z) / 2), Math.round(y + (h - 5 * z) / 2), s, [255, 255, 255], z, dim);
    }
}
export function square(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, { ...ROSE[time], ...(time === 'day' ? { sky: ['#8fa4b8', '#b0c0cc', '#d0d8dc', '#e8e8e4'], amb: [222, 226, 232] } : {}) });
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[168, 288], [330, 286], [120, 292], [384, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const look = { ...CITY[time], lit: Math.max(0.2, CITY[time].lit) };
    const sun = [240, time === 'day' ? 26 : 96];
    sky(c, L, T, R - L, 200 - T, { sun, r: 9, hour: h, clouds: 0 });
    clouds(c, { cols: DECK[time], cover: 0.6, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 10 } });
    // The avenue narrows to a point; its buildings stand nearer and taller to either side.
    for (const [x, w, hh, top, s] of [[196, 14, 70, 'step', 1], [272, 13, 84, 'flat', 2], [180, 18, 92, 'flat', 3], [284, 18, 104, 'slant', 4], [156, 26, 128, 'step', 5], [302, 26, 134, 'flat', 6]])
        block(bg, 200, x, w, hh, top, look, h.side, 300 + s);
    block(bg, 200, 226, 28, 144, 'spire', look, h.side, 310);
    for (let x = 126, k = 0; x > L - 60; x -= 56, k++)
        block(fg, 214, x - 26, 56, 178 + ((k * 23) % 40), 'flat', { ...look, mist: 0 }, h.side, 320 + k);
    for (let x = 328, k = 0; x < R; x += 56, k++)
        block(fg, 214, x, 56, 170 + ((k * 31) % 46), 'flat', { ...look, mist: 0 }, h.side, 340 + k);
    // Screens, and more screens.
    const boardsAt = [
        [102, 44, 48, 38, 0], [106, 88, 42, 26, 1], [110, 120, 38, 40, 2], [52, 30, 44, 60, 4], [48, 98, 50, 34, 3], [54, 138, 42, 28, 5], [2, 52, 44, 44, 1], [-2, 104, 44, 60, 2],
        [334, 40, 46, 42, 3], [336, 88, 40, 30, 0], [334, 124, 38, 36, 5], [386, 28, 50, 56, 2], [388, 92, 46, 40, 4], [386, 138, 42, 28, 1], [440, 48, 42, 60, 0], [438, 114, 44, 46, 3],
    ];
    for (let x = -58, k = 0; x > L - 50; x -= 56, k++)
        boardsAt.push([x, 40 + ((k * 29) % 40), 48, 52, k], [x + 2, 112, 44, 48, k + 3]);
    for (let x = 498, k = 0; x < R; x += 56, k++)
        boardsAt.push([x, 36 + ((k * 23) % 40), 48, 52, k + 2], [x + 2, 112, 44, 48, k + 5]);
    for (const [x, y, w, hh] of boardsAt)
        paint(fg, box(x - 2, y - 2, w + 4, hh + 4), ramp('#2a2636'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'screens', kind: 'flip', x: L, y: 28, w: 154 - L, h: 134 }, { id: 'screens', kind: 'flip', x: 330, y: 28, w: R - 330, h: 134 });
    const on = c.is('screens');
    const neon = [vivid(pal.accent), hex('#2f7fe8'), vivid(pal.primary, 0.58), hex('#f0c22c'), hex('#e8303c'), hex('#22b8a0'), vivid(pal.secondary)];
    if (on)
        c.lights.push({ x: 90, y: 214, rx: 190, ry: 100, col: neon[0], a: dark ? 1 : 0.2 }, { x: 390, y: 214, rx: 190, ry: 100, col: neon[1], a: dark ? 1 : 0.2 }, { x: 240, y: 262, rx: 200, ry: 60, col: [255, 220, 240], a: dark ? 0.6 : 0 });
    c.liveBg.push((p, m) => {
        // The tower down the middle: a stack of them, and a ball at the top.
        [[60, 20], [84, 26], [114, 18], [136, 22], [162, 18]].forEach(([y, hh], k) => billboard(p, 229, y, 23, hh, k + 1, m, neon, on ? 1 : 0.2));
        if (on)
            for (let a = 0; a < 3; a++)
                glowAt(p, 240, 46, 12 + a * 6, 12 + a * 6, [255, 250, 230], 0.3 + 0.3 * m.pulse);
        paint(p, ell(240, 47, 4), ramp(on ? [250, 246, 255] : [120, 120, 140]), { sh: 1, hi: 1 });
    });
    c.live.push((p, m) => {
        for (const [i, [x, y, w, hh, k]] of boardsAt.entries()) {
            billboard(p, x, y, w, hh, k + i, m, neon, on ? (dark ? 1 : 0.92) : 0.16);
            if (on && dark && i % 2 === 0)
                glowAt(p, x + w / 2, y + hh / 2, w, hh, neon[(k + i) % 7], 0.2 + 0.14 * m.pulse);
        }
    });
    // Shopfronts along the bottom, lit all night.
    for (const [a, b] of [[L, 152], [328, R]])
        for (let x = a; x < b; x += 26) {
            const w = Math.min(25, b - x);
            fg.rect(x, 170, w, 44, hex('#2c2838'));
            c.emit.push((p) => {
                p.rect(x + 2, 180, w - 4, 30, mix(hex('#ffdc9a'), hex('#8a6a70'), dark ? 0 : 0.45));
                for (let i = 3; i < w - 4; i += 4)
                    p.rect(x + i, 192 + ((i * 7) % 9), 3, 210 - 192 - ((i * 7) % 9), hex(['#8a4a5c', '#4a5a8a', '#5a7a5a'][(i + x) % 3 < 0 ? 0 : (i + Math.abs(x)) % 3]));
            });
            paint(fg, box(x, 171, w, 8), ramp([pal.accent, hex('#2f5fa8'), hex('#c8303c'), hex('#3a7a5a')][mod(Math.floor(x / 26), 4)]), { sh: 1, hi: 1 });
        }
    // Red steps to sit on.
    for (let k = 0; k < 7; k++)
        paint(fg, box(344 + k * 5, 212 - k * 5, 96 - k * 5, 6), ramp('#c8303c'), { sh: 1, hi: 2 });
    // The street: wet-looking tar, lanes, a crossing under the student's feet.
    soil(fg, c, { y0: () => 212, cols: tones('#2c2a36', '#3a3844', '#484652', '#5a5862', '#74727c'), horizon: 172, seed: 80, grit: 0.004 });
    paint(fg, box(L - 2, 211, 160 - L, 4), ramp('#9a96a4'), { sh: 1, hi: 1 });
    paint(fg, box(326, 211, R - 324, 4), ramp('#9a96a4'), { sh: 1, hi: 1 });
    for (let y = 256; y < Math.min(B, 292); y++) {
        const z = (y - 172) / 100;
        for (let x = L; x < R; x++) {
            const u = (x - 240) / z;
            if (mod(u, 34) < 18 && rough(x / 5, y / 3, 12, 3) > 0.36)
                fg.set(x, y, tone(tones('#a8a4a8', '#ccc8c8', '#e8e4e0'), rough(x / 9, y / 4, 6), x, y));
        }
    }
    for (const e of [-1, 1])
        for (let y = 214; y < 254; y++)
            if (mod(y, 9) < 5)
                fg.rect(240 + e * (y - 172) * 0.34, y, 1 + (y - 200) / 30, 1, hex('#d8d4d0'));
    c.live.push((p, m) => {
        // What the screens throw on the road.
        if (on && dark)
            for (let i = 0; i < 60; i++) {
                const x = L + ((i * 97) % (R - L));
                const y = 216 + ((i * 37) % 70);
                p.rect(x + Math.sin(m.clock + i) * 2, y, 5 + (i % 9), 1, neon[mod(i + Math.floor(m.t), 7)], 0.2 + 0.16 * m.pulse);
            }
        // Cabs across the junction, and everybody else walking.
        for (let k = 0; k < 14; k++) {
            const d = k % 2 ? 1 : -1;
            const x = L + mod(d * m.clock * (7 + (k % 4) * 2) + k * 71, R - L + 40) - 20;
            folk(p, Math.round(x), 220 + (k % 4) * 2, 22 + (k % 3), k, 1 + (Math.floor(m.clock * 4 + k) % 2), t);
        }
        for (const [k, y] of [[0, 236], [1, 246]]) {
            const d = k ? 1 : -1;
            const x = Math.round(L + mod(d * (m.clock * 30 + m.ran.energy * 14) + k * 230, R - L + 160) - 80);
            const car = ramp(t(k === 0 ? hex('#f0b41e') : mod(Math.floor((m.clock * 30 + m.ran.energy * 14 + 230) / (R - L + 160)), 3) ? hex('#f0b41e') : hex('#3f9ad8')));
            shadow(p, x, y + 1, 30, 0.34);
            paint(p, blob([[x - 30, y - 2], [x - 30, y - 10], [x - 18, y - 12], [x - 11, y - 21], [x + 9, y - 21], [x + 17, y - 12], [x + 30, y - 9], [x + 30, y - 2]]), car, { sh: 4, hi: 2 });
            paint(p, poly([[x - 14, y - 12], [x - 9, y - 19], [x - 2, y - 19], [x - 2, y - 12]]), ramp(t(hex('#8fb0c4'))), { sh: 1, hi: 1 });
            paint(p, poly([[x + 1, y - 12], [x + 1, y - 19], [x + 7, y - 19], [x + 13, y - 12]]), ramp(t(hex('#8fb0c4'))), { sh: 1, hi: 1 });
            p.rect(x - 4, y - 24, 9, 3, [255, 246, 200]);
            for (let i = -22; i < 22; i += 4)
                p.rect(x + i, y - 8, 2, 2, INK);
            for (const e of [-18, 18]) {
                paint(p, ell(x + e, y - 2, 5), ramp(t(hex('#26242e'))), { sh: 1, hi: 0 });
                p.rect(x + e - 1, y - 3, 3, 3, t(hex('#a8a8b8')));
            }
            if (dark) {
                glowAt(p, x + d * 32, y - 6, 24, 9, [255, 246, 210], 0.8);
                p.rect(x - d * 30, y - 8, 2, 3, [255, 60, 50]);
            }
        }
        // Sitting on the steps.
        for (let k = 0; k < 13; k++)
            folk(p, 366 + (k % 7) * 10 + (k > 6 ? 5 : 0), 206 - (k > 6 ? 14 : 0) + (m.on && mod(k + Math.floor(m.t), 2) ? -m.pulse : 0), 15, k + 3, 0, t);
        // Steam out of the road.
        steam(p, 96, 250, m, 0.5);
        steam(p, 100, 246, m, 0.4);
        p.rect(88, 250, 17, 2, t(hex('#22202a')));
    });
}
// Written signs, a few strokes each.
const HAN = {
    中: ['...#...', '#######', '#..#..#', '#..#..#', '#######', '...#...', '...#...'],
    山: ['...#...', '...#...', '#..#..#', '#..#..#', '#..#..#', '#######', '.......'],
    日: ['#####', '#...#', '#...#', '#####', '#...#', '#...#', '#####'],
    月: ['.####', '.#..#', '.####', '.#..#', '.####', '.#..#', '#..##'],
    大: ['...#...', '...#...', '#######', '...#...', '..#.#..', '.#...#.', '#.....#'],
    木: ['...#...', '#######', '..###..', '.#.#.#.', '#..#..#', '...#...', '...#...'],
    田: ['#######', '#..#..#', '#..#..#', '#######', '#..#..#', '#..#..#', '#######'],
    王: ['#######', '...#...', '...#...', '.#####.', '...#...', '...#...', '#######'],
    小: ['...#...', '...#...', '.#.#.#.', '.#.#.#.', '#..#..#', '...#...', '..##...'],
};
function han(p, x, y, ch, c, a = 1) {
    HAN[ch]?.forEach((row, j) => [...row].forEach((q, i) => q === '#' && p.set(x + i + (row.length < 7 ? 1 : 0), y + j, c, a)));
}
export function lanterns(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'night' ? { sky: ['#0a0716', '#160c24', '#241230', '#38182e'], amb: [112, 84, 104], fig: [226, 186, 180], rim: [255, 110, 70], rimA: 0.75 } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[166, 286], [326, 288], [122, 292], [372, 294]];
    c.wall = [];
    c.gear = [300, 284];
    sky(c, L, T, R - L, 200 - T, { sun: time === 'day' ? [244, 32] : [240, 74], r: 9, hour: h, clouds: 0, stars: 0.3 });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.1 : 0.55, to: 130, low: low(time), hole: { x: time === 'day' ? 244 : 240, y: time === 'day' ? 32 : 74, r: 11 } });
    const look = CITY[time];
    for (let k = 0; k < 9; k++)
        block(bg, 200, 184 + k * 13, 14, 38 + ((k * 29) % 46), k % 3 ? 'flat' : 'tank', { ...look, mist: 0.7 }, h.side, 400 + k);
    // Shophouses either side, stepping down to where the street ends.
    const wall = [tones('#5a4a4c', '#7c6864', '#a08a80', '#c4b0a2'), tones('#4a4650', '#66626c', '#868290', '#aaa6b0'), tones('#5c3a34', '#80524a', '#a87064', '#cc9684')];
    const signs = [];
    const hues = [['#d8303a', '#fff2c8'], ['#1f8a6a', '#ffffff'], ['#f0c22c', '#a81c28'], ['#2f5fc0', '#ffffff'], ['#f4efe6', '#c8283a'], ['#8a3aa8', '#ffe88a'], ['#e8702c', '#ffffff']];
    const WRIT = ['中山', '日月山', '大王', '小田木', '山中', '大木', '日田月'];
    const houses = (dir) => {
        for (let k = 0, x = dir < 0 ? 176 : 304; dir < 0 ? x > L - 60 : x < R + 60; k++) {
            const w = 22 + k * 11;
            const x0 = dir < 0 ? x - w : x;
            const y0 = 84 - k * 17;
            const cols = wall[k % 3];
            for (let y = Math.max(T, y0); y < 214; y++)
                for (let i = 0; i < w; i++) {
                    const px = x0 + i;
                    const fl = mod(y - y0, 26);
                    const bay = mod(i, 14);
                    const winny = fl > 7 && fl < 20 && bay > 2 && bay < 12;
                    let v = 0.5 + (rough(px / 11, y / 14, k + 60) - 0.5) * 0.8 + (dir * h.side < 0 ? 0.1 : -0.1) - (fl < 2 ? 0.3 : 0);
                    if (winny)
                        v = bay === 7 || fl === 13 ? 0.15 : -0.1 + speck(Math.floor(i / 14), Math.floor((y - y0) / 26), k) * 0.3;
                    fg.set(px, y, tone(cols, v, px, y));
                }
            for (let y = Math.max(T, y0) + 22; y < 160; y += 26) {
                // Balcony cages, air conditioners, washing.
                for (let i = 2; i < w - 2; i += 2)
                    fg.rect(x0 + i, y - 5, 1, 6, hex('#3a3440'));
                fg.rect(x0 + 1, y - 6, w - 2, 1, hex('#8a8490'));
                if (speck(k, y, 5) > 0.3)
                    paint(fg, box(x0 + 4 + Math.floor(speck(k, y, 6) * (w - 14)), y - 5, 8, 6), ramp('#cfcad0'), { sh: 1, hi: 1 });
            }
            // The arcade under it: a lit shop, a shutter half down.
            fg.rect(x0, 166, w, 48, hex('#2a2028'));
            paint(fg, box(x0, 160, w, 7), ramp(hues[(k * 3 + (dir > 0 ? 1 : 0)) % 7][0]), { sh: 1, hi: 1 });
            c.emit.push((p) => {
                const glow = dark ? hex('#ffd890') : hex('#d8b890');
                p.rect(x0 + 3, 170, w - 6, 40, mix(glow, hex('#a06a4a'), 0.2));
                const goods = ['#c8483f', '#e0b04a', '#4f86b8', '#5f9a6a', '#f4efe6', '#8a4a6a'].map(hex);
                const trade = (k * 2 + (dir > 0 ? 1 : 0)) % 4;
                if (trade === 0) {
                    // Jars and tins to the ceiling.
                    for (let j = 176; j < 208; j += 8)
                        for (let i = 4; i < w - 5; i += 3)
                            p.rect(x0 + i, j + (speck(i, j, k) > 0.5 ? 1 : 0), 2, 6, goods[Math.floor(speck(i, j, k + 9) * 6)]);
                    for (let j = 175; j < 210; j += 8)
                        p.rect(x0 + 3, j + 7, w - 6, 1, hex('#6a4434'));
                }
                else if (trade === 1) {
                    // Shirts on a rail over baskets.
                    p.rect(x0 + 3, 173, w - 6, 1, hex('#6a5a5c'));
                    for (let i = 5; i < w - 9; i += 8) {
                        const col = goods[Math.floor(speck(i, 2, k) * 6)];
                        p.rect(x0 + i, 175, 7, 3, col);
                        p.rect(x0 + i + 1, 177, 5, 9, mix(col, INK, 0.12));
                    }
                    for (let i = 4; i < w - 8; i += 9)
                        for (let j = 0; j < 9; j++)
                            p.rect(x0 + i + (j < 3 ? 1 : 0), 199 + j, 8 - (j < 3 ? 2 : 0), 1, j < 3 ? goods[Math.floor(speck(i, j, k) * 6)] : hex('#a8784a'));
                }
                else if (trade === 2) {
                    // Tables, and people at them.
                    for (let i = 6; i < w - 12; i += 15) {
                        p.rect(x0 + i, 199, 11, 2, hex('#8a4a34'));
                        p.rect(x0 + i + 5, 201, 1, 9, hex('#6a3a2c'));
                        for (const e of [0, 8]) {
                            p.rect(x0 + i + e, 190, 3, 9, goods[Math.floor(speck(i, e, k) * 6)]);
                            p.rect(x0 + i + e, 187, 3, 3, hex('#b97a52'));
                        }
                    }
                    for (let i = 6; i < w - 4; i += 12)
                        p.rect(x0 + i, 170, 3, 5, hex('#c8303a'));
                }
                else {
                    // Half shuttered.
                    for (let j = 170; j < 192; j += 2)
                        p.rect(x0 + 3, j, w - 6, 1, hex('#8a8490'));
                    for (let j = 171; j < 192; j += 2)
                        p.rect(x0 + 3, j, w - 6, 1, hex('#6a6472'));
                    p.rect(x0 + 6, 200, 9, 10, hex('#7a5a44'));
                }
            });
            if (dark)
                c.lights.push({ x: x0 + w / 2, y: 214, rx: 50 + k * 8, ry: 40, col: [255, 190, 110], a: 0.7 });
            for (let j = 0; j < 2; j++) {
                const [a, b] = hues[(k * 2 + j * 3 + (dir > 0 ? 3 : 0)) % 7];
                signs.push({ x: dir < 0 ? x - 4 - j * (w * 0.5) : x - 7 + j * (w * 0.5), y: 100 - k * 9 + j * 14, w: 11, col: hex(a), ink: hex(b), s: WRIT[(k * 3 + j + (dir > 0 ? 2 : 0)) % 7] });
            }
            x += dir * w;
        }
    };
    houses(-1);
    houses(1);
    const lit = c.is('signs');
    c.touch.push({ id: 'signs', kind: 'flip', x: 100, y: 84, w: 70, h: 76 }, { id: 'signs', kind: 'flip', x: 312, y: 84, w: 70, h: 76 });
    c.live.push((p, m) => {
        signs.forEach((s, i) => {
            const tall = [...s.s].length * 9 + 4;
            const beat = m.on && mod(i + Math.floor(m.t), 3) === 0 ? m.pulse : 0;
            const col = lit ? mix(dark ? s.col : t(s.col), [255, 255, 255], 0.3 * beat) : mix(t(s.col), INK, 0.45);
            p.rect(s.x - 1, s.y - 1, s.w + 2, tall + 2, t(hex('#3a3440')));
            p.rect(s.x, s.y, s.w, tall, col);
            p.rect(s.x, s.y, s.w, 1, mix(col, [255, 255, 255], 0.4));
            [...s.s].forEach((ch, j) => han(p, s.x + 2, s.y + 3 + j * 9, ch, lit ? s.ink : mix(s.ink, INK, 0.3)));
            if (lit && dark)
                glowAt(p, s.x + s.w / 2, s.y + tall / 2, 18, tall * 0.7, s.col, 0.3 + 0.3 * beat);
        });
    });
    // The road, shining a little.
    soil(fg, c, { y0: () => 212, cols: tones('#2a2530', '#38323c', '#48414a', '#5c545c', '#7c747a'), horizon: 176, seed: 82, grit: 0.004 });
    for (const e of [-1, 1])
        for (let y = 213; y < B; y++)
            fg.rect(240 + e * (y - 176) * 1.7, y, 1 + (y - 200) / 26, 1, hex('#c8bcae'), 0.8);
    for (let y = 214; y < B; y++)
        if (mod(1500 / (y - 176), 12) < 6)
            fg.rect(239 - (y - 200) / 60, y, 1 + (y - 200) / 34, 1, hex('#e8c040'), 0.9);
    // --- the lanterns, strung right across, row behind row ---
    const rows = [{ y: 104, z: 0.3 }, { y: 94, z: 0.4 }, { y: 82, z: 0.52 }, { y: 66, z: 0.7 }, { y: 44, z: 0.95 }, { y: 14, z: 1.35 }];
    const hung = c.is('lanterns');
    c.touch.push({ id: 'lanterns', kind: 'flip', x: 170, y: 8, w: 140, h: 104 });
    if (hung)
        c.lights.push({ x: 240, y: 226, rx: 260, ry: 110, col: [255, 90, 60], a: dark ? 0.9 : 0.15 });
    c.live.push((p, m) => {
        rows.forEach(({ y, z }, r) => {
            const n = Math.ceil((R - L) / (46 * z) / 2) + 1;
            for (let x = Math.max(L, Math.round(240 - n * 46 * z)); x < Math.min(R, 240 + n * 46 * z); x++)
                p.set(x, y + 5 * z * Math.abs(Math.sin(((x - 240) / (92 * z)) * Math.PI)), t(INK), 0.7);
            for (let k = -n; k <= n; k++) {
                const x = 240 + k * 46 * z + (r % 2 ? 23 * z : 0);
                if (z < 0.6 && Math.abs(x - 240) > 66 + z * 40)
                    continue;
                if (x < L - 16 || x > R + 16)
                    continue;
                const sway = Math.round((m.on ? Math.sin((Math.PI * m.t) / 2 + k + r) * (0.6 + 1.4 * m.energy) : Math.sin(m.clock + k + r)) * z);
                const [cx, cy, rr] = [Math.round(x + sway), Math.round(y + 6 * z + 9 * z), Math.max(2, Math.round(8.5 * z))];
                const wave = m.on ? Math.max(0, 1 - mod(m.t * 2 - r - Math.abs(k) * 0.5, 6)) : 0;
                const red = ramp(hung && dark ? mix([232, 44, 30], [255, 170, 90], 0.24 + 0.4 * wave) : t(hex('#d8281e')));
                const s = ell(cx, cy, rr, Math.max(2, Math.round(rr * 0.82)));
                paint(p, s, red, { sh: Math.round(rr * 0.4), hi: rr > 4 ? 2 : 1, line: rr > 5 });
                if (rr > 4)
                    for (const e of [-0.55, 0, 0.55])
                        for (let j = -rr + 2; j < rr - 1; j++)
                            if (s.has(Math.round(cx + e * rr * Math.sqrt(Math.max(0, 1 - (j / rr) ** 2))), cy + j))
                                p.set(cx + e * rr * Math.sqrt(Math.max(0, 1 - (j / rr) ** 2)), cy + j, red[1]);
                p.rect(cx - rr * 0.4, cy - rr * 0.95, rr * 0.8, Math.max(1, z * 2), t(hex('#e8b83a')));
                p.rect(cx - rr * 0.4, cy + rr * 0.75, rr * 0.8, Math.max(1, z * 2), t(hex('#e8b83a')));
                p.rect(cx, cy + rr, Math.max(1, Math.round(z)), Math.round(6 * z), t(hex('#e8b83a')));
                if (hung && dark)
                    glowAt(p, cx, cy, rr * 2.4, rr * 2.2, [255, 80, 40], 0.4 + 0.4 * wave);
            }
        });
    });
    // --- life in the street ---
    c.touch.push({ id: 'scooter', kind: 'poke', x: 190, y: 196, w: 100, h: 24 });
    c.live.push((p, m) => {
        for (let k = 0; k < 10; k++) {
            const d = k % 2 ? 1 : -1;
            const x = L + mod(d * m.clock * (5 + (k % 3) * 2) + k * 93, R - L + 40) - 20;
            if (Math.abs(x - 240) < 60)
                continue;
            folk(p, Math.round(x), 219 + (k % 3) * 3, 24 + (k % 3), k + 1, 1 + (Math.floor(m.clock * 3.4 + k) % 2), t);
        }
        // A scooter comes up the street: far off, then by.
        const s = passing(m, 'scooter', 17, 6, 4);
        if (s < 6) {
            const z = (s / 6) ** 2.4;
            const x = Math.round(246 + z * 190);
            const y = Math.round(212 + z * 78);
            const k = 0.35 + z * 1.5;
            shadow(p, x, y, Math.round(8 * k), 0.3);
            p.rect(x - 2 * k, y - 9 * k, 4 * k, 9 * k, t(hex('#2a2832')));
            paint(p, blob([[x - 5 * k, y - 8 * k], [x - 4 * k, y - 16 * k], [x + 4 * k, y - 16 * k], [x + 5 * k, y - 8 * k]]), ramp(t(pal.accent)), { sh: 1, hi: 1, line: k > 0.8 });
            paint(p, blob([[x - 5 * k, y - 15 * k], [x - 5 * k, y - 25 * k], [x + 5 * k, y - 25 * k], [x + 5 * k, y - 15 * k]]), ramp(t(hex('#4a5a7a'))), { sh: 1, hi: 1, line: k > 0.8 });
            paint(p, ell(x, Math.round(y - 29 * k), Math.max(1, Math.round(4.6 * k))), ramp(t(hex('#e8e4ea'))), { sh: 1, hi: 1, line: k > 0.8 });
            p.rect(x - 3 * k, y - 29 * k, 6 * k, 2 * k, INK);
            p.rect(x - k, y - 14 * k, 2 * k, 2 * k, [255, 250, 220]);
            glowAt(p, x, y - 13 * k, 14 * k + 5, 9 * k + 4, [255, 246, 210], dark ? 0.8 : 0.3);
        }
    });
    // A stall: skewers, dumplings, a bulb over them, steam.
    c.touch.push({ id: 'stall', kind: 'poke', x: 24, y: 206, w: 88, h: 56 });
    if (dark)
        c.lights.push({ x: 68, y: 244, rx: 80, ry: 46, col: [255, 214, 140], a: 1 });
    c.live.push((p, m) => {
        const sh = { ambient: dark ? [255, 226, 196] : h.fig, rim: [255, 200, 120], a: 0.5, side: 1 };
        extra(p, 58, 250, { top: '#c8483f', skin: '#eec1a0', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: sh }, m.t, 0.4 * m.energy);
        for (const x of [26, 108])
            p.rect(x, 200, 2, 62, t(hex('#8a8490')));
        for (let i = 0; i < 10; i++)
            paint(p, poly([[22 + i * 9, 198], [31 + i * 9, 198], [32 + i * 9.4, 209], [23 + i * 9.4, 209]]), ramp(t(i % 2 ? hex('#f4efe6') : hex('#d8303a'))), { sh: 1, hi: 1, line: false });
        paint(p, box(22, 236, 92, 26), ramp(t(hex('#c8323a'))), { sh: 3, hi: 1 });
        ['大', '王', '山', '中'].forEach((ch, i) => han(p, 34 + i * 18, 245, ch, t(hex('#ffe9a8'))));
        paint(p, box(20, 231, 96, 5), ramp(t(hex('#c9ced8'))), { sh: 1, hi: 1 });
        for (let i = 0; i < 4; i++) {
            paint(p, ell(32 + i * 14, 228, 6, 3), ramp(t(hex('#d8b27a'))), { sh: 1, hi: 1 });
            for (let k = 0; k < 4; k++)
                p.rect(28 + i * 14 + k * 2, 225 + (k % 2), 2, 2, t(hex(i % 2 ? '#f6f0e4' : '#c8743a')));
        }
        for (let i = 0; i < 7; i++) {
            p.line(88 + i * 3, 231, 89 + i * 3, 220, t(hex('#d8c08a')));
            for (let k = 0; k < 3; k++)
                p.rect(88 + i * 3, 220 + k * 3, 2, 2, t(hex(['#c8303a', '#a8542c', '#e0903a'][(i + k) % 3])));
        }
        for (const x of [44, 92]) {
            p.rect(x, 210, 1, 4, INK);
            p.rect(x - 1, 214, 4, 3, [255, 250, 220]);
            if (dark)
                glowAt(p, x, 216, 20, 18, [255, 224, 150], 0.7);
        }
        const hot = m.since('stall') < 3 ? 0.9 : 0.45;
        for (const x of [34, 48, 62])
            steam(p, x, 222, m, hot);
        if (time !== 'dawn') {
            extra(p, 404, 252, { top: '#4f7a9a', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'short', arms: 'glass', shade: { ambient: h.fig, rim: [255, 120, 80], a: 0.5, side: -1 } }, m.t, 0.4 * m.energy);
            extra(p, 426, 254, { top: '#e0b04a', skin: '#eec1a0', hair: '#4a2f22', hairStyle: 'long', arms: 'one', shade: { ambient: h.fig, rim: [255, 120, 80], a: 0.5, side: -1 } }, m.t + 1, 0.4 * m.energy);
            p.rect(434, 218, 1, 12, t(hex('#c8a070')));
            paint(p, ell(434, 216, 4), ramp(dark ? [255, 90, 50] : t(hex('#d8281e'))), { sh: 1, hi: 1 });
            if (dark)
                glowAt(p, 434, 216, 12, 12, [255, 90, 50], 0.6);
        }
    });
}
export function castle(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'night' ? { sky: ['#0a1236', '#12205a', '#1f357c', '#3a529c'] } : ROSE[time]);
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[168, 286], [330, 286], [116, 292], [392, 292]];
    c.wall = [];
    const sun = time === 'day' ? [392, 40] : time === 'night' ? [60, 44] : [330, 128];
    sky(c, L, T, R - L, 188 - T, { sun, r: 12, hour: h, clouds: 0 });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0 : 0.35, to: 160, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 } });
    const WATER = 190;
    const look = CITY[time];
    skyline(bg, c, { base: 182, look: { ...look, wall: look.wall.map((v) => mix(v, look.haze, 0.3)) }, side: h.side, seed: 44, low: 6, high: 26, wide: 12 });
    block(bg, 182, 356, 22, 58, 'flat', look, h.side, 501);
    block(bg, 182, 392, 14, 34, 'spire', look, h.side, 502);
    // The keep, up on its stone foot.
    const flood = c.is('castle', time !== 'day');
    c.touch.push({ id: 'castle', kind: 'flip', x: 110, y: 40, w: 112, h: 130 });
    const own = dark && flood ? [255, 246, 226] : h.amb;
    const white = dye(tones('#a8a4a8', '#cfcac8', '#ebe6e0', '#fffaf0'), own);
    const tile = dye(tones('#2c3a40', '#43555a', '#617478', '#8a9c9c'), dark && flood ? [210, 220, 220] : h.amb);
    const stone = dye(tones('#4c4a4c', '#6c6866', '#8c8680', '#b0a89e'), own);
    const cx = 166;
    for (let y = 138; y < WATER; y++) {
        const half = 40 + (y - 138) ** 1.35 * 0.22;
        for (let i = -Math.round(half); i <= half; i++) {
            const row = Math.floor(y / 5);
            const edge = y % 5 === 0 || mod(i + row * 7 + Math.floor(speck(row, Math.floor((i + 90) / 9), 2) * 4), 9) === 0;
            bg.set(cx + i, y, tone(stone, 0.55 + (i / half) * h.side * 0.3 + (speck(Math.floor((i + row * 7) / 9), row, 6) - 0.5) * 0.5 - (edge ? 0.35 : 0), cx + i, y));
        }
    }
    let y = 140;
    for (const [half, wall, roof] of [[36, 15, 9], [30, 12, 9], [24, 11, 8], [18, 10, 8], [12, 10, 11]]) {
        for (let j = 0; j < wall; j++)
            for (let i = -half; i <= half; i++) {
                const win = j > wall * 0.35 && j < wall * 0.8 && mod(i, 8) < 4 && Math.abs(i) < half - 2;
                bg.set(cx + i, y - j, win ? (mod(i, 2) ? tile[0] : white[1]) : j === 1 || j === wall - 1 ? white[0] : tone(white, 0.62 + (i / half) * h.side * 0.36 + (speck(i, j, half) - 0.5) * 0.16, cx + i, y - j));
            }
        y -= wall;
        // Eaves that sweep out and turn up at the corners.
        for (let j = 0; j < roof; j++) {
            const w = half + 7 - (j / roof) * 12 + (j < 1 ? 1 : 0);
            for (let i = -Math.round(w); i <= w; i++) {
                const up = Math.max(0, Math.abs(i) - half - 1) * 0.55;
                bg.set(cx + i, y - j - up, tone(tile, (mod(i, 3) === 0 ? 0.7 : 0.42) + (i / w) * h.side * 0.26 - (j === 0 ? 0.35 : 0), cx + i, y - j));
            }
        }
        // A gable in every other roof.
        if (roof !== 8)
            for (let j = 0; j < 9; j++)
                for (let i = -9 + j; i <= 9 - j; i++)
                    bg.set(cx + i, y - j - 2, Math.abs(i) > 7 - j ? tile[1] : white[2]);
        y -= roof - 2;
    }
    for (const e of [-1, 1])
        bg.rect(cx + e * 7, y - 3, 1, 4, hex('#d8b04a'));
    // Trees crowd its foot, lit green after dark; a low stone bank along the water.
    const green = tones('#163018', '#24501f', '#3a742a', '#62a23c', '#a0cc58');
    const q = rng(c.seed + 9);
    for (let r = 0; r < 2; r++)
        for (let x = Math.min(L, 0) - 10; x < 268; x += 17 + r * 4) {
            if (r === 0 && Math.abs(x - cx) < 34)
                continue;
            const s = 30 + q() * 20 - (Math.abs(x - cx) < 46 ? 12 : 0);
            leafy(bg, Math.round(x + q() * 6), 184 + r * 3, s, dye(green, dark && flood ? [225, 255, 190] : h.amb, look.haze, 0.06), h.side, 600 + r * 90 + Math.round(x), { full: 0.6 });
        }
    for (let x = 420; x < R + 20; x += 20)
        leafy(bg, x, 185, 22 + q() * 12, dye(green, h.amb, look.haze, 0.3), h.side, 700 + x, { full: 0.6 });
    for (let j = 184; j < WATER; j++)
        for (let x = L; x < R; x++)
            bg.set(x, j, tone(stone, 0.5 + (speck(Math.floor(x / 6 + (j % 2) * 0.5), Math.floor(j / 3), 3) - 0.5) * 0.7 - (j % 3 === 0 ? 0.2 : 0), x, j));
    if (dark && flood)
        for (const x of [96, 166, 236])
            glowAt(bg, x, 172, 54, 38, [190, 255, 130], 0.3);
    mirror(bg, c, { y0: WATER, y1: 268, tint: dark ? hex('#081028') : mix(hex('#4a7a78'), hex(h.sky[1]), 0.3), a: dark ? 0.3 : 0.4, squash: 1.9, wob: 3 });
    c.liveBg.push((p, m) => {
        ripples(p, L, R - L, WATER, 268, m, mix(hex(h.sky[h.sky.length - 1]), [255, 255, 255], 0.35), null);
        // Rings spread on the beat, here and there.
        for (let k = 0; k < 4; k++) {
            const n = Math.floor(m.roll / 2 + k * 0.25);
            const a = mod(m.roll / 2 + k * 0.25, 1);
            const x = L + speck(n, k, 5) * (R - L);
            const yy = 204 + speck(n, k, 6) * 44;
            for (let g = 0; g < 40; g++)
                p.set(x + Math.cos(g * 0.157) * a * 24, yy + Math.sin(g * 0.157) * a * 7, [230, 240, 255], 0.55 * (1 - a) * (0.4 + 0.6 * m.energy + (m.on ? 0 : 0.3)));
        }
        if (dark && flood && m.on)
            glowAt(p, cx, 96, 74, 74, [255, 236, 190], 0.16 * m.pulse);
        // Paper boats with a candle each, drifting by; koi when you touch the water.
        if (dark)
            for (let k = 0; k < 7; k++) {
                const x = L + mod(k * 83 + m.clock * (2.4 + (k % 3)), R - L + 30) - 15;
                const yy = 208 + ((k * 29) % 44) + Math.sin(m.clock + k) * 0.8;
                p.rect(x - 3, yy, 7, 2, [200, 120, 70]);
                p.rect(x - 2, yy - 5, 5, 5, [255, 214, 140]);
                glowAt(p, x, yy - 2, 14, 10, [255, 180, 90], 0.5 + 0.2 * m.pulse);
                p.rect(x - 1, yy + 3, 3, 5, [255, 190, 100], 0.35);
            }
        const s = m.since('koi');
        for (let k = 0; k < 5; k++) {
            const a = m.clock * (0.3 + k * 0.05) + k * 1.3;
            const near = s < 5 ? Math.min(1, s, 5 - s) : 0;
            const x = 330 + Math.cos(a) * (60 - near * 34);
            const yy = 242 + Math.sin(a) * (12 - near * 5);
            const d = Math.sin(a) > 0 ? -1 : 1;
            for (let i = 0; i < 15; i++)
                p.rect(x - d * i, yy + Math.sin(i * 0.5 + m.clock * 6) * 0.9 - (i > 1 && i < 8 ? 1 : 0), 1, i > 1 && i < 8 ? 4 : i < 11 ? 2 : 3, i % 6 < 3 ? t(hex('#f0703a')) : t([250, 244, 236]), 0.85);
        }
    });
    c.touch.push({ id: 'koi', kind: 'poke', x: 270, y: 226, w: 120, h: 36 });
    // Our bank: a gravel walk behind a kerb of stones, a lamp, a cherry over it all.
    const bank = (x) => 262 + 2 * Math.sin(x * 0.03);
    soil(fg, c, { y0: bank, cols: tones('#6a5f58', '#847870', '#9e9288', '#b8aca0', '#d2c8bc'), horizon: 200, seed: 84, grit: 0.02 });
    for (let x = L; x < R; x += 11)
        boulder(fg, x + (speck(x, 1) - 0.5) * 4, bank(x) + 4, 6 + speck(x, 2) * 2, 6 + speck(x, 3) * 3, tones('#4a4648', '#6a6464', '#8c8480', '#b0a8a0', '#d0c8be'), h.side, Math.round(x) + 900);
    const lampOn = c.is('stone-lamp', dark);
    c.touch.push({ id: 'stone-lamp', kind: 'flip', x: 374, y: 214, w: 30, h: 52 });
    const st = ramp('#9a948e');
    for (const s of [box(382, 246, 14, 18), box(377, 262, 24, 5), box(379, 240, 20, 6), box(381, 226, 16, 14)])
        paint(fg, s, st, { sh: 2, hi: 1 });
    paint(fg, poly([[373, 227], [380, 217], [398, 217], [405, 227]]), st, { sh: 2, hi: 1 });
    paint(fg, ell(389, 214, 3), st, { sh: 1, hi: 1 });
    c.emit.push((p) => p.rect(385, 230, 8, 7, lampOn ? [255, 220, 140] : hex('#3a3438')));
    if (lampOn) {
        c.lights.push({ x: 389, y: 262, rx: 100, ry: 40, col: [255, 196, 110], a: dark ? 1.1 : 0.2 });
        c.live.push((p, m) => glowAt(p, 389, 233, 34, 30, [255, 200, 120], 0.5 + 0.2 * m.pulse));
    }
    const bark = ramp('#5a3f3c');
    paint(fg, limb([[14, 296], [22, 250], [44, 196], [74, 160]], [11, 8, 5, 2.5]), bark, { sh: 4, hi: 1 });
    paint(fg, limb([[30, 226], [6, 176], [-10, 150]], [5, 3.4, 2]), bark, { sh: 2, hi: 1 });
    paint(fg, limb([[42, 200], [82, 184], [116, 180]], [3.4, 2.2, 1]), bark, { sh: 1, hi: 1 });
    const bloom = tones('#a85a7c', '#d0809c', '#eca6ba', '#fbcad6', '#fff0f2');
    for (const [x, yy, s] of [[-12, 168, 70], [36, 150, 66], [80, 172, 48], [112, 188, 30], [60, 190, 34]])
        leafy(fg, x, yy + s * 0.5, s, bloom, h.side, 800 + x, { trunk: hex('#5a3f3c'), tall: 0.5 });
    c.front.push((p, m) => {
        for (let k = 0; k < 30; k++) {
            const yy = 130 + mod(k * 31.7 + m.clock * (9 + (k % 4) * 3) + m.ran.energy * 5, B - 130);
            const x = L + mod(k * 57.3 + m.clock * 7, R - L) + Math.sin(m.clock * 1.4 + k) * 7;
            p.rect(x, yy, Math.floor(m.clock * 4 + k) % 2 ? 2 : 1, 1, t(k % 3 ? hex('#f8c4d2') : hex('#fff0f2')));
        }
    });
    c.live.push((p, m) => {
        if (time === 'night')
            return;
        extra(p, 424, 282, { top: hexOf(pal.accent), bottom: '#5a4a6a', skin: '#eec1a0', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side } }, m.t, 0.3 * m.energy);
    });
}
const hexOf = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
