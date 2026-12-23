/** Band Class art — cities: a roof in Queens, the rink in the park, Times Square, a street of red lanterns, a castle in its moat. */
import { Px, hex, mix, rng } from '../pixel';
import { beam, noise, rough, speck, tone, vivid } from './canvas';
import { sway, swing } from './dance';
import { facade } from './lights';
import { distance, moved, laid, glint, INK, blob, boards, box, bricks, ell, extra, flat, glowAt, limb, mod, paint, passing, plant, poly, ramp, shadow, wire, within } from './stage';
import { bigText, cat, daylight, isDark, ripples, sky, steam } from './scenery';
import { COATS, block, boulder, clouds, dye, empire, fir, folk, inside, leafy, mirror, skyline, soil, suspension, tinter, tones } from './land';
export const CITY = {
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
export const DECK = {
    dawn: ['#8a80aa', '#d09ab0', '#ffd8bc'], day: ['#a8b8cc', '#dfe6ec', '#ffffff'], dusk: ['#7a4478', '#d0607c', '#ffb87a'], night: ['#12153a', '#20244e', '#363a70'],
};
export const low = (t) => t === 'dawn' || t === 'dusk';
/** What the towers that play are lit in: the student's colours, or an old meter's. */
export const showLights = (pal) => [
    [hex('#28d890'), hex('#f4dc4a'), hex('#ff4a5e')],
    [vivid(pal.primary, 0.55), vivid(pal.accent, 0.62), [255, 244, 214]],
    [hex('#3a7aff'), hex('#b65cff'), hex('#ff8ae0')],
];
/** The pixels of a layer as they are now. */
const painted = (p) => new Uint32Array(p.data.buffer).slice();
/**
 * What's been painted on the background since it was `was`, upside down in the
 * water below `y0`: like `mirror`, but only that, so a reflection goes by with
 * what it's of and not with what's further away.
 */
function reflect(c, was, o) {
    const p = c.bg;
    const now = painted(p);
    for (let y = o.y0; y < o.y1; y++) {
        const d = y - o.y0;
        const sy = Math.round(o.y0 - 1 - d * o.squash + p.oy);
        if (sy < 0)
            break;
        for (let x = c.L; x < c.R; x++) {
            const sx = Math.round(x + (noise(x / 14, y / 1.6, c.seed + 5) - 0.5) * o.wob * (0.5 + d / 40) + p.ox);
            const v = now[sy * p.w + sx];
            if (sx < 0 || sx >= p.w || v === was[sy * p.w + sx])
                continue;
            const streak = rough(x / 30, y / 1.4, c.seed + 6, 2);
            p.set(x, y, mix([v & 255, (v >> 8) & 255, (v >> 16) & 255], o.tint, Math.min(1, o.a + d * 0.003 + (streak > 0.6 ? 0.16 : 0))));
        }
    }
}
export function rooftop(c) {
    const { bg, fg, near, L, R, T, B, pal, time } = c;
    const h = daylight(c, ROSE[time]);
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[172, 264], [330, 264], [36, 290], [540, 290]];
    c.wall = [];
    const look = CITY[time];
    const sun = time === 'day' ? [146, 38] : time === 'night' ? [128, 50] : [276, 128];
    sky(c, L, T, R - L, 180 - T, { sun, r: 14, hour: h, clouds: 0, arc: { x0: 70, x1: 350, hz: 160, top: 124 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.1 : 0.45, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 18 } });
    // The moon over it is in eclipse, copper, one edge still bright.
    c.heaven.copper = true;
    // Midtown across the river, row behind row.
    const RIVER = 180;
    skyline(bg, c, { base: RIVER, look: { ...look, wall: look.wall.map((v) => mix(v, look.haze, 0.42)), lit: look.lit * 0.6 }, side: h.side, seed: 3, low: 24, high: 74, wide: 12 });
    const water = mix(mix(hex('#3a6a86'), hex(h.sky[h.sky.length - 2]), time === 'day' ? 0.2 : 0.6), look.wall[0], time === 'night' ? 0.6 : 0.12);
    const river = { y0: RIVER, y1: 214, tint: water, a: time === 'night' ? 0.55 : 0.66, squash: 1.5, wob: 5 };
    mirror(bg, c, river);
    distance(c, 0.26);
    const was = painted(bg);
    const windows = skyline(bg, c, { base: RIVER, look, side: h.side, seed: 8, low: 10, high: 34, wide: 11 });
    const one = (x, w, hh, top, s) => windows.push(...block(bg, RIVER, x, w, hh, top, look, h.side, s));
    one(306, 7, 116, 'flat', 90);
    one(284, 10, 104, 'step', 91);
    one(330, 21, 74, 'slant', 92);
    one(252, 16, 66, 'step', 93);
    one(158, 17, 60, 'flat', 94);
    one(26, 17, 88, 'spire', 95);
    one(392, 15, 52, 'step', 96);
    for (let x = -60, k = 0; x > L - 20; x -= 58, k++)
        one(x, 16, 54 + ((k * 31) % 40), k % 2 ? 'step' : 'flat', 100 + k);
    for (let x = 462, k = 0; x < R; x += 58, k++)
        one(x, 16, 54 + ((k * 23) % 40), k % 2 ? 'spire' : 'flat', 120 + k);
    empire(bg, 214, RIVER, 112, look, h.side);
    reflect(c, was, river);
    // A few of the towers play the song on their fronts.
    if (dark)
        for (const [k, [x, w, hh]] of [[158, 17, 60], [306, 7, 116], [392, 15, 34], [26, 17, 88], [252, 16, 43]].entries())
            within(c, (p, m) => facade(p, m, { x, w, base: RIVER, top: RIVER - hh, cols: showLights(pal)[k % 3], seed: k }));
    c.liveBg.push((p, m) => {
        // The crown of the Empire State keeps the beat, in the student's colours.
        if (!dark)
            return;
        const col = vivid(mod(Math.floor(m.t / 4), 2) ? pal.accent : pal.primary, 0.66);
        p.rect(210, RIVER - 86, 9, 7, col, 0.5 + 0.5 * m.pulse);
        p.rect(212, RIVER - 96, 5, 9, col, 0.4 + 0.6 * m.pulse);
        glowAt(p, 214, RIVER - 88, 22, 20, col, 0.35 + 0.45 * m.pulse);
        for (const [i, [x, y]] of windows.entries())
            if (m.on && y < 156 && speck(i, Math.floor(m.t), 3) < 0.03 + m.highs * 0.05)
                p.rect(x, y, 2, 2, look.on);
    });
    distance(c, 0.42);
    c.rate = 0.6;
    // The big green bridge comes down onto the island in the river: woods, and an old stone light at its tip.
    const shore = (x) => 190 - 5 * Math.sqrt(Math.max(0, 1 - ((x - 236) / 84) ** 2));
    const inIsland = (x, y) => x > 148 && x < 324 && y < 196;
    const deck = (x) => 160 + Math.max(0, x - 84) * 0.17;
    suspension(bg, { x0: L, x1: 190, deck, towers: L < -150 ? [{ x: -160, top: 98, foot: 192, w: 11 }, { x: 84, top: 88, foot: 198, w: 14 }] : [{ x: 84, top: 88, foot: 198, w: 14 }], cols: dye(tones('#3f6266', '#5f8a8c', '#86b0ae', '#b8d6ce'), h.amb, look.haze, dark ? 0.16 : 0.1), every: 6 });
    const woods = dye(tones('#1c3626', '#2f5432', '#4c7a40', '#7ba654'), h.amb, look.haze, 0.14);
    const rocks = dye(tones('#3c3a40', '#5e5a5c', '#8a847e'), h.amb, look.haze, 0.1);
    for (let x = 152; x <= 320; x++)
        for (let y = Math.round(shore(x)); y < 193; y++)
            bg.set(x, y, y > 189 ? tone(rocks, rough(x / 3, y / 2, 21), x, y) : tone(woods, 0.5 + (rough(x / 5, y / 3, 22) - 0.5), x, y));
    for (let k = 0; k < 15; k++)
        leafy(bg, 172 + k * 8.4 + (speck(k, 2, 4) - 0.5) * 5, 189, 10 + speck(k, 3, 4) * 8, woods, h.side, 60 + k, { full: 0.7 });
    // (What it does to the water under it.)
    for (let y = 193; y < 199; y++)
        for (let x = 154; x < 318; x++)
            if (rough(x / 9, y, 23, 2) > 0.32 + (y - 193) * 0.05)
                bg.set(x, y, mix(water, woods[0], 0.75 - (y - 193) * 0.08));
    for (let j = 0; j < 17; j++)
        for (let i = -2; i <= 2; i++)
            bg.set(308 + i, 188 - j, i === 2 * -h.side ? rocks[0] : i === 2 * h.side ? rocks[2] : j % 4 === 3 ? rocks[0] : rocks[1]);
    bg.rect(305, 170, 7, 1, rocks[2]);
    bg.rect(307, 166, 3, 4, dark ? [255, 236, 170] : rocks[0]);
    bg.rect(306, 164, 5, 2, rocks[0]);
    c.liveBg.push((p, m) => {
        ripples(p, L, R - L, RIVER, 214, m, mix(hex(h.sky[h.sky.length - 1]), [255, 255, 255], 0.3), glint(c, h.sun), (x, y) => !inIsland(x, y));
        if (dark) {
            // Lamps along the cables, a chase of them.
            for (let x = Math.ceil(Math.max(L, c.from) / 7) * 7; x < Math.min(186, c.to); x += 7)
                p.set(x, deck(x) - 2, mod(x / 7 - Math.floor(m.t * 2), 5) === 0 ? [255, 255, 240] : [255, 220, 150], 0.9);
            glowAt(p, 308, 168, 16, 13, [255, 226, 150], 0.4 + 0.4 * m.pulse);
        }
        // A speedboat throws up its wake.
        const s = passing(m, 'boat', 38, 12);
        if (s < 12) {
            const x = Math.round(R + 20 - (s / 12) * (R - L + 60));
            for (let i = 0; i < 46; i++) {
                const up = 9 * Math.exp(-(((i - 9) / 7) ** 2)) + 2;
                for (let j = 0; j < up; j++)
                    if (speck(i + Math.floor(m.clock * 14), j, 4) > 0.35 + i / 90)
                        p.set(x + 5 + i, 200 - j, mix(hex(h.sky[h.sky.length - 1]), [255, 255, 255], 0.7), 1 - i / 60);
            }
            p.rect(x - 6, 198, 13, 3, t(hex('#2c2a3c')));
            p.rect(x - 9, 198, 4, 1, t(hex('#e8e4e8')));
            p.rect(x, 193, 3, 5, t(hex('#c8483f')));
            p.rect(x, 191, 3, 2, t(hex('#d9a07a')));
        }
    });
    c.touch.push({ id: 'boat', kind: 'poke', x: 110, y: RIVER, w: 200, h: 24, far: true });
    // --- our street: a white front with red hoods and a fire escape, a brick one beside it, then a gap where the trains go by ---
    const white = tones('#8e7f8c', '#b4a6ac', '#d8ccca', '#efe6de');
    const lights = c.is('neighbours', dark);
    const iron = ramp('#3a3440');
    const pane = (x, y, i, hood = false) => {
        paint(fg, box(x - 1, y - 1, 15, 23), ramp('#6a5458'), { sh: 1, hi: 0 });
        if (hood) {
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
                const s = m.on ? Math.round(sway(m.t + i, m.pace) * 2) : 0;
                p.rect(x + 4 + s, y + 12, 5, 8, [150, 84, 60]);
                p.rect(x + 5 + s, y + 8 + (m.dip > 0.4 ? 1 : 0), 3, 4, [120, 66, 50]);
            });
    };
    // The line out to the end of the borough, up on its iron legs.
    const GAP = 610;
    const NEXT = 872;
    const green = ramp('#4c6a62');
    for (let x = Math.ceil(GAP / 46) * 46; x < R; x += 46) {
        fg.rect(x, 182, 4, 24, green[1]);
        fg.rect(x + 3, 182, 1, 24, green[3]);
        for (let j = 0; j < 6; j++)
            for (const e of [-1, 1])
                fg.rect(x + 1 + e * (8 - j), 182 + j, 2, 1, green[1]);
    }
    fg.rect(GAP, 174, R - GAP, 8, green[2]);
    fg.rect(GAP, 174, R - GAP, 1, green[4]);
    fg.rect(GAP, 181, R - GAP, 1, green[0]);
    for (let x = GAP; x < R; x++)
        if (mod(x, 8) === 0)
            fg.rect(x, 175, 1, 6, green[1]);
    fg.rect(GAP, 172, R - GAP, 1, hex('#8a8490'));
    c.touch.push({ id: 'neighbours', kind: 'flip', x: 446, y: 110, w: 160, h: 90 }, { id: 'el', kind: 'poke', x: GAP, y: 146, w: 180, h: 38 });
    c.live.push((p, m) => {
        // A train, seen only in the gaps between the houses.
        const s = passing(m, 'el', 44, 13, 20);
        if (s >= 13)
            return;
        const head = GAP - 40 + (s / 13) * (R - GAP + 560);
        for (let x = Math.max(GAP, Math.round(c.from)); x < Math.min(R, c.to); x++) {
            if (x >= NEXT && x < NEXT + 84)
                continue;
            const u = Math.floor(head - x);
            if (u < 0 || u > 470 || u % 94 > 91)
                continue;
            const v = u % 94;
            const win = v % 13 > 3 && v > 4 && v < 88;
            const door = v % 31 > 26;
            p.rect(x, 153, 1, 18, t(hex(door ? '#a8aebc' : '#c4cad6')));
            p.rect(x, 152, 1, 1, t(hex('#eef2f6')));
            p.rect(x, 165, 1, 2, t(hex('#8a3aa8')));
            p.rect(x, 171, 1, 1, INK);
            if (win || (door && v % 31 !== 28))
                p.rect(x, 156, 1, 7, dark ? [255, 232, 176] : t(hex('#3a4a62')));
            if (win && speck(Math.floor(u / 13), 3, 5) > 0.4 && v % 13 > 6 && v % 13 < 10)
                p.rect(x, 158, 1, 5, hex('#5a4050'));
        }
        if (dark && speck(Math.floor(m.clock * 9), 1, 8) > 0.6)
            glowAt(p, Math.min(R, head - 60 - 94 * Math.floor(speck(Math.floor(m.clock * 9), 2, 8) * 4)), 172, 12, 9, [170, 210, 255], 0.9);
    });
    moved(c, 70, () => {
        for (let y = 122; y < 226; y++)
            for (let x = 376; x < 456; x++)
                fg.set(x, y, tone(white, 0.62 + (rough(x / 13, y / 17, 4) - 0.5) * 0.9 - (y > 190 ? 0.08 : 0), x, y));
        paint(fg, box(372, 116, 88, 8), ramp('#d8ccca'), { sh: 2, hi: 1 });
        for (let x = 376; x < 456; x += 6)
            fg.rect(x, 124, 3, 3, hex('#8e7f8c'));
        for (const [i, [x, y]] of [[384, 138], [408, 138], [432, 138], [384, 176], [408, 176], [432, 176]].entries())
            pane(x, y, i, y < 150);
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
        // The brick one has an old advertisement on it, mostly gone, and a water tank on top.
        bricks(fg, 456, 98, 84, 128, hex('#8f4236'), 8, 3);
        paint(fg, box(453, 92, 90, 7), ramp('#6a4a48'), { sh: 2, hi: 1 });
        const faded = (x, y, col) => {
            if (rough(x / 6, y / 5, 71, 3) > 0.32)
                fg.set(x, y, col, y % 4 === 1 ? 0.55 : 0.8);
        };
        for (let y = 106; y < 146; y++)
            for (let x = 462; x < 534; x++)
                faded(x, y, hex(y < 109 || y > 142 || x < 465 || x > 530 ? '#e8d8b0' : '#2f5a72'));
        const sign = new Px(72, 40);
        bigText(sign, 8, 6, 'HI-FI', [255, 255, 255], 3);
        bigText(sign, 8, 26, 'RECORDS', [255, 255, 255], 2);
        for (let y = 0; y < 40; y++)
            for (let x = 0; x < 72; x++)
                if (sign.get(x, y))
                    faded(462 + x, 106 + y, hex(y < 23 ? '#f4e4bc' : '#e8a060'));
        for (const [i, x] of [464, 491, 518].entries())
            pane(x, 164, i + 6);
        for (const x of [470, 482, 492])
            fg.rect(x, 74, 2, 19, iron[1]);
        paint(fg, box(466, 48, 31, 27), ramp('#8f5a3c'), { sh: 5, hi: 2 });
        for (let x = 469; x < 496; x += 4)
            fg.rect(x, 49, 1, 25, hex('#5a3628'));
        for (const y of [54, 66])
            fg.rect(466, y, 31, 1, hex('#3a2c30'));
        paint(fg, poly([[463, 49], [481, 36], [500, 49]]), ramp('#5a4a58'), { sh: 3, hi: 1 });
    });
    // One more, across the tracks.
    bricks(fg, NEXT, 128, 84, 98, hex('#a8805a'), 8, 3);
    paint(fg, box(NEXT - 3, 122, 90, 7), ramp('#7a6458'), { sh: 2, hi: 1 });
    for (let k = 0; k < 6; k++)
        pane(NEXT + 9 + (k % 3) * 26, k < 3 ? 138 : 176, k + 3);
    // --- our roof ---
    boards(c, 224, 150, hex('#94705a'), 13);
    for (const [a, b] of [[L, 446], [GAP, NEXT], [NEXT + 84, R]]) {
        if (b <= a)
            continue;
        bricks(fg, a, 209, b - a, 17, hex('#9c4e40'), 9, 3);
        paint(fg, box(a - 2, 203, b - a + 4, 6), ramp('#b9aeb4'), { sh: 2, hi: 1 });
        for (let x = Math.ceil(a / 34) * 34; x < b; x += 34)
            fg.rect(x, 203, 1, 6, hex('#7e747c'));
    }
    fg.rect(L, 226, R - L, 2, INK, 0.5);
    // An AC unit with a fan (give it a spin), herbs in boxes.
    moved(c, 28, () => {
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
            steam(p, 44, 186, m, 0.25);
        });
    });
    for (const [x, w] of [[-128, 48], [362, 44]]) {
        paint(fg, box(x, 215, w, 13), ramp('#8f5a3c'), { sh: 2, hi: 1 });
        for (let i = 2; i < w - 2; i++)
            for (let k = 0; k < 2; k++) {
                const up = 5 + speck(i, k, 7) * 10;
                fg.line(x + i, 215, x + i + (speck(i, k, 8) - 0.5) * 7, 215 - up, hex(['#4a8a4a', '#6aa850', '#8fc060', '#3f7a4c'][(i + k) % 4]));
                if (speck(i, k, 9) > 0.86)
                    fg.rect(x + i, 215 - up, 2, 2, [pal.accent, hex('#f0c653'), hex('#f4e8f0')][i % 3]);
            }
    }
    plant(fg, 426, 229, 26, hex('#d9c7a6'), hex('#3f8a66'), 8);
    // Two chairs and a crate with something cold on it.
    const ch = ramp(pal.primary);
    moved(c, -124, () => {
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
    });
    // The way up: a brick hut over the stairs, its door left open, a lamp to touch.
    const upOn = c.is('stairs', dark);
    c.touch.push({ id: 'stairs', kind: 'flip', x: -212, y: 172, w: 62, h: 84 });
    paint(near, box(-212, 182, 60, 72), ramp('#8f4236'), { sh: 0, hi: 0 });
    bricks(near, -211, 183, 58, 70, hex('#a45a44'), 8, 3);
    for (let y = 183; y < 253; y++)
        near.rect(-160, y, 7, 1, INK, 0.22);
    paint(near, poly([[-217, 184], [-212, 172], [-152, 178], [-147, 186]]), ramp('#5a5464'), { sh: 2, hi: 1 });
    paint(near, box(-203, 199, 28, 55), ramp('#4a4658'), { sh: 0, hi: 0 });
    c.emitNear.push((p) => {
        const deep = upOn ? hex('#c8803c') : dye([hex('#241e2c')], h.amb)[0];
        p.rect(-201, 201, 24, 52, deep);
        if (upOn)
            for (let k = 0; k < 6; k++)
                p.rect(-201 + k * 2, 229 + k * 4, 24 - k * 2, 4, mix(hex('#ffcf86'), deep, k * 0.12));
        p.rect(-191, 190, 5, 4, upOn ? [255, 244, 206] : dye([hex('#b8b0a8')], h.amb)[0]);
    });
    near.rect(-193, 188, 9, 2, INK);
    paint(near, poly([[-175, 199], [-165, 203], [-165, 260], [-175, 254]]), ramp('#4f7a78'), { sh: 2, hi: 1 });
    near.rect(-169, 229, 2, 3, hex('#e0c060'));
    if (upOn) {
        c.lights.push({ x: -188, y: 234, rx: 88, ry: 56, col: [255, 196, 120], a: dark ? 1 : 0.15 });
        c.front.push((p, m) => glowAt(p, -188, 193, 30, 24, [255, 214, 140], (dark ? 0.6 : 0.25) + 0.15 * m.pulse));
    }
    // Somebody's pigeons: a loft on legs, and the flock out over the roofs.
    const loft = ramp('#7f9a8a');
    const beam_ = ramp('#8a6248');
    for (const x of [646, 706])
        paint(near, box(x, 246, 4, 18), beam_, { sh: 1, hi: 1 });
    shadow(near, 678, 264, 32, 0.22);
    paint(near, box(642, 206, 72, 41), loft, { sh: 3, hi: 1 });
    for (const x of [647, 670, 693]) {
        paint(near, box(x, 213, 17, 26), ramp('#3a3440'), { sh: 0, hi: 0 });
        for (let j = 214; j < 238; j += 3)
            near.rect(x + 1, j, 15, 1, hex('#8a8494'), 0.55);
        for (let i = 2; i < 16; i += 3)
            near.rect(x + i, 214, 1, 24, hex('#8a8494'), 0.55);
        near.rect(x + 1, 236, 15, 2, hex('#c8a468'));
    }
    paint(near, poly([[636, 208], [642, 197], [716, 197], [721, 208]]), ramp('#b05a44'), { sh: 2, hi: 1 });
    paint(near, box(638, 243, 80, 3), beam_, { sh: 0, hi: 1 });
    c.touch.push({ id: 'pigeons', kind: 'poke', x: 636, y: 188, w: 86, h: 72 });
    const bird = [hex('#8f94a8'), hex('#c8ccd8'), hex('#6a6478'), hex('#e8e4e2')];
    c.front.push((p, m) => {
        // Home on the roof ridge, nodding; asleep behind the wire at night.
        for (let k = 0; k < 4; k++) {
            const x = 650 + k * 17 + (k % 2) * 3;
            const nod = m.on && mod(m.near + k, 2) ? 1 : 0;
            const col = t(bird[k % 4]);
            const y = dark ? 234 : 196;
            const at = dark ? 653 + k * 23 : x;
            if (dark && k > 2)
                continue;
            p.rect(at - 4, y - 5, 8, 5, col);
            p.rect(at - 3, y, 5, 1, mix(col, INK, 0.4));
            p.rect(at - 7, y - 4, 3, 2, mix(col, INK, 0.4));
            p.rect(at - 2, y - 4, 4, 2, mix(col, INK, 0.18));
            p.rect(at + 2, y - 8 + nod, 4, 4, mix(col, hex('#3f7a68'), 0.45));
            p.set(at + 6, y - 6 + nod, t(hex('#e0a050')));
            p.set(at + 4, y - 7 + nod, INK);
        }
    });
    c.live.push((p, m) => {
        const s = m.since('pigeons');
        if (dark && s > 9)
            return;
        const wild = s < 9 ? Math.min(1, s, (9 - s) / 2) : 0;
        const a = m.clock * 0.55 + m.ran.energy * 0.5;
        for (let k = 0; k < 11; k++) {
            const g = a + k * 0.13 + speck(k, 1, 3) * 0.3;
            const x = 694 + Math.cos(g) * (64 + wild * 50 + speck(k, 2, 3) * 16);
            const y = 88 + Math.sin(g) * (22 + wild * 16) + speck(k, 4, 3) * 13 + 5 * Math.sin(m.clock + k);
            const col = mix(t(bird[k % 4]), hex(h.sky[1]), 0.15);
            const up = Math.floor(m.clock * 9 + k * 1.7) % 3;
            p.rect(x - 2, y, 4, 1, col);
            p.line(x - 4, y - (up === 0 ? 3 : up === 1 ? 0 : -2), x, y, col);
            p.line(x, y, x + 4, y - (up === 0 ? 3 : up === 1 ? 0 : -2), mix(col, INK, 0.25));
        }
    });
    // String lights from pole to pole to the white building.
    for (const x of [-66, 186])
        paint(fg, limb([[x, 226], [x, x < 0 ? 128 : 122]], [1.6, 1.3]), ramp('#5b5064'), { sh: 1 });
    const bulbs = [...wire(fg, [-150, 180], [-66, 130], 9, 14), ...wire(fg, [-66, 130], [186, 122], 28, 14), ...wire(fg, [186, 122], [446, 118], 28, 14)];
    const strung = c.is('bulbs', time !== 'day');
    c.touch.push({ id: 'bulbs', kind: 'flip', x: 180, y: 118, w: 12, h: 84 });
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
            extra(p, 470, 248, { top: '#c8604a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: m.energy > 0.6 ? 'one' : 'glass', shade: sh }, m.t, 0.5 * m.energy, m.pace);
            if (time !== 'day')
                extra(p, 496, 250, { top: '#4f7a9a', skin: '#eec1a0', hair: '#c8662c', hairStyle: 'cap', arms: 'glass', shade: sh }, m.t + 1, 0.5 * m.energy, m.pace);
        }
    });
    cat(c, 'roof-cat', 262, 204, hex('#2a2440'), 1);
    // Close by: a chimney with its cowl, and the tomatoes doing well.
    const { l, r } = c.edge;
    bricks(c.close, l - 20, 236, 58, B - 236, hex('#a4584a'), 12, 5);
    paint(c.close, box(l - 22, 228, 64, 9), ramp('#b9aeb4'), { sh: 2, hi: 1 });
    paint(c.close, poly([[l + 4, 228], [l + 7, 204], [l + 23, 204], [l + 26, 228]]), ramp('#b8704c'), { sh: 4, hi: 1 });
    const q = rng(c.seed + 5);
    for (let k = 0; k < 4; k++) {
        const x = r - 6 - k * 19;
        const up = 84 - k * 15 + q() * 10;
        paint(c.close, limb([[x, B + 2], [x + 3, B - up * 0.5], [x - 4, B - up]], [1.4, 1.2, 0.8]), ramp('#5a7a44'), { sh: 0, hi: 1, line: false });
        for (let j = 6 + k * 3; j < up; j += 8 + q() * 6) {
            const e = q() > 0.5 ? 1 : -1;
            const w = 9 + q() * 6;
            paint(c.close, blob([[x, B - j], [x + e * w * 0.5, B - j - 6], [x + e * w, B - j + 1], [x + e * w * 0.5, B - j + 3]]), ramp(q() > 0.5 ? '#4a7a44' : '#6a9a50'), { sh: 1, hi: 1, line: false });
        }
        if (k % 2 === 0)
            paint(c.close, ell(Math.round(x - 6), Math.round(B - up * 0.5), 4), ramp('#d8483a'), { sh: 1, hi: 1 });
    }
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
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, { ...ROSE[time], ...(time === 'dusk' ? { sky: ['#3a3880', '#6c58a6', '#a87cba', '#e4a4a8', '#ffd2a4'] } : {}) });
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[152, 288], [342, 288], [34, 290], [530, 290]];
    c.wall = [];
    c.gear = [306, 284];
    const look = CITY[time];
    const sun = time === 'day' ? [70, 34] : time === 'night' ? [404, 40] : [210, 118];
    sky(c, L, T, R - L, 170 - T, { sun, r: 12, hour: h, clouds: 0, arc: { hz: 144, top: 108 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.05 : 0.25, to: 140, low: low(time), hole: { x: sun[0], y: sun[1], r: 16 } });
    // Midtown in the haze, then the towers along the south side of the park.
    const base = 168;
    skyline(bg, c, { base, look: { ...look, wall: look.wall.map((v) => mix(v, look.haze, 0.38)), lit: look.lit * 0.6 }, side: h.side, seed: 21, low: 20, high: 58, wide: 15 });
    distance(c, 0.24);
    const windows = [];
    for (const [x, w, hh, top, s] of [[70, 17, 92, 'step', 1], [104, 24, 84, 'point', 2], [186, 22, 136, 'flat', 3], [170, 24, 88, 'flat', 4], [286, 15, 70, 'step', 6], [330, 52, 108, 'flat', 7], [384, 24, 96, 'flat', 8], [6, 24, 70, 'tank', 9]])
        windows.push(...block(bg, base, x, w, hh, top, look, h.side, 200 + s));
    for (let x = 468, k = 0; x < R; x += 64, k++)
        windows.push(...block(bg, base, x, 26, 70 + ((k * 37) % 50), k % 2 ? 'flat' : 'step', look, h.side, 230 + k));
    for (let x = -62, k = 0; x > L - 30; x -= 64, k++)
        windows.push(...block(bg, base, x, 26, 70 + ((k * 41) % 50), k % 2 ? 'step' : 'tank', look, h.side, 250 + k));
    // Three or four of them play the song on their fronts, over the trees.
    if (dark)
        for (const [k, [x, w, hh]] of [[330, 52, 108], [170, 24, 88], [6, 24, 70], [596, 26, 94]].entries())
            within(c, (p, m) => facade(p, m, { x, w, base, top: base - hh, cols: showLights(pal)[k % 3], seed: k * 2 }));
    c.liveBg.push((p, m) => {
        if (dark && m.on)
            for (const [i, [x, y]] of windows.entries())
                if (y < 138 && speck(i, Math.floor(m.t), 3) < 0.02 + m.highs * 0.05)
                    p.rect(x, y, 2, 2, look.on);
    });
    distance(c, 0.38);
    // The trees between, turning.
    const leaves = [tones('#5a2c20', '#8a4426', '#b8642c', '#dc9040', '#f0c060'), tones('#4c2a28', '#743630', '#a04838', '#c86c48', '#e09a68'), tones('#3a3a22', '#5c5a2c', '#84803a', '#b0a850', '#d8d078')];
    const green = tones('#16281f', '#22402c', '#31583a', '#467548');
    const q = rng(c.seed + 7);
    for (let r = 0; r < 3; r++) {
        // (Bushes under them, so there's no seeing under one row to nothing.)
        const under = dye(leaves[2 - r], h.amb.map((v) => v * 0.55), look.haze, 0.26 - r * 0.1);
        for (let x = L; x < R; x++)
            for (let y = Math.round(162 + r * 7 + (rough(x / 9, r, 41, 3) - 0.5) * 12); y < 194; y++)
                bg.set(x, y, tone(under, rough(x / 4, y / 3, 42 + r) - 0.1, x, y));
        for (let x = L - 10 + r * 9; x < R + 10; x += 15 + r * 5) {
            const s = 20 + r * 9 + q() * 14;
            const kind = Math.floor(q() * 5);
            // (Only bushes by the bridge.)
            if (r === 2 && x > 446 && x < 574)
                continue;
            if (kind > 3)
                fir(bg, Math.round(x), 176 + r * 6, s * 1.25, dye(green, h.amb, look.haze, 0.24 - r * 0.1), h.side, r * 100 + Math.round(x));
            else
                leafy(bg, Math.round(x), 176 + r * 6, s, dye(leaves[kind % 3], h.amb, look.haze, 0.3 - r * 0.12), h.side, r * 70 + Math.round(x));
        }
        if (r === 0)
            distance(c, 0.5);
    }
    c.rate = 0.64;
    // The old stone bridge over the pond, ivy down one side of it.
    const BX = 510;
    const stone = dye(tones('#3e3a3c', '#5e5854', '#847a70', '#aa9e8e', '#ccc0aa'), h.amb, look.haze, 0.06);
    const pond = dye([hex('#33505c'), hex('#5c8494')], h.amb);
    const crest = (x) => 152 + ((x - BX) / 60) ** 2 * 18;
    for (let x = BX - 64; x <= BX + 64; x++)
        for (let y = Math.round(crest(x)); y < 194; y++) {
            const arch = Math.hypot(x - BX, (y - 188) * 1.12);
            if (arch < 25) {
                // Under it: water, and the bank beyond.
                bg.set(x, y, y > 178 ? mix(pond[1], pond[0], rough(x / 6, y, 45, 2)) : tone(dye(leaves[0], h.amb, look.haze, 0.3), rough(x / 4, y / 4, 46), x, y));
                continue;
            }
            const ring = arch < 30;
            const row = Math.floor(y / 4);
            const joint = ring ? mod(Math.atan2(y - 188, x - BX) * 9, 1) < 0.16 : y % 4 === 0 || mod(x + row * 5 + Math.floor(speck(row, Math.floor(x / 8), 47) * 3), 8) === 0;
            const top = y - crest(x);
            bg.set(x, y, tone(stone, 0.5 + (speck(Math.floor((x + row * 5) / 8), row, 48) - 0.5) * 0.5 + ((x - BX) / 64) * h.side * 0.16 - (joint ? 0.3 : 0) + (top < 2 ? 0.34 : top < 4 ? -0.24 : 0) + (ring ? 0.12 : 0), x, y));
        }
    for (let x = BX - 62; x < BX - 26; x++)
        for (let y = Math.round(crest(x)) - 2; y < crest(x) + 8 + 22 * rough(x / 4, 2, 49, 2); y++)
            if (speck(x, y, 50) > 0.22)
                bg.set(x, y, tone(dye(leaves[1], h.amb, look.haze, 0.05), rough(x / 3, y / 3, 51) + 0.1, x, y));
    c.liveBg.push((p, m) => {
        // People crossing it, and stopping to look.
        for (let k = 0; k < 5; k++) {
            const a = mod(m.clock * (0.018 + k * 0.003) * (k % 2 ? 1 : -1) + k * 0.23, 1);
            const x = Math.round(BX - 56 + a * 112);
            folk(p, x, Math.round(crest(x)) + 2, 13 + (k % 2), k + 2, 1 + (Math.floor(m.clock * 3 + k) % 2), t);
            for (let i = -4; i <= 4; i++)
                p.rect(x + i, Math.round(crest(x + i)), 1, 3, stone[i % 3 === 0 ? 2 : 4]);
        }
        // A duck on the pond, and the ring it leaves.
        const x = BX + Math.sin(m.clock * 0.3) * 14;
        p.rect(x - 6, 184, 13, 1, mix(pond[1], [255, 255, 255], 0.4), 0.6);
        p.rect(x - 3, 181, 6, 3, t(hex('#c8bca8')));
        p.rect(x + (Math.cos(m.clock * 0.3) > 0 ? 2 : -4), 178, 3, 3, t(hex('#2f6a4a')));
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
            for (const [a, b, r] of [[0, 60, 62], [-60, 90, 90], [80, 40, 70], [20, 130, 120], [-330, 80, 84], [340, 70, 66], [390, 110, 100]])
                if (Math.abs(Math.hypot(u - a, (w - b) * 1.6) - r - 5 * noise(u / 20, w / 20, a + 90)) < 0.45)
                    v -= 0.3;
            fg.set(x, y, tone(ice, v, x, y));
        }
    laid(c, 172, 194);
    // The hut on the far side: skates to hire, something hot, a queue.
    const hutOn = c.is('hut', time !== 'day');
    paint(fg, box(-196, 140, 98, 50), ramp('#8a4a3a'), { sh: 0, hi: 0 });
    for (let x = -195; x < -99; x += 6)
        fg.rect(x, 141, 1, 48, hex('#64322c'));
    paint(fg, poly([[-206, 142], [-190, 121], [-104, 121], [-88, 142]]), ramp('#4a5a6a'), { sh: 3, hi: 2 });
    for (let j = 126; j < 141; j += 5)
        fg.rect(-190 - (j - 121) * 0.76, j, 86 + (j - 121) * 1.52, 1, hex('#35424f'));
    paint(fg, box(-122, 108, 8, 17), ramp('#7a6a64'), { sh: 2, hi: 1 });
    paint(fg, box(-176, 126, 58, 11), ramp('#f0e4cc'), { sh: 1, hi: 1 });
    bigText(fg, -174, 127, 'SKATES', hex('#b03a3a'), 1);
    bigText(fg, -147, 127, 'COCOA', hex('#5a3a2c'), 1);
    c.emit.push((p) => {
        const glow = hutOn ? hex('#ffd48a') : dye([hex('#6a5a58')], h.amb)[0];
        for (const [x, w] of [[-188, 38], [-143, 38]]) {
            p.rect(x, 150, w, 22, glow);
            p.rect(x, 150, w, 1, INK);
        }
        // Pairs on a rail; cups and a big steel urn.
        for (let i = 0; i < 6; i++)
            for (let j = 0; j < 2; j++) {
                const col = mix(glow, hex(['#ffffff', '#3a3440'][(i + j) % 2]), 0.75);
                p.rect(-186 + i * 6, 153 + j * 9, 3, 5, col);
                p.rect(-186 + i * 6, 157 + j * 9, 5, 1, mix(glow, INK, 0.5));
            }
        p.rect(-139, 157, 8, 12, mix(glow, hex('#b8bcc8'), 0.8));
        p.rect(-137, 155, 4, 2, mix(glow, hex('#5a5a6a'), 0.8));
        for (let i = 0; i < 4; i++)
            p.rect(-127 + i * 5, 165, 3, 4, mix(glow, hex(['#c8303a', '#ffffff'][i % 2]), 0.8));
        p.rect(-116, 158, 5, 11, mix(glow, hex('#4a7a5a'), 0.8));
        p.rect(-116, 154, 5, 5, mix(glow, hex('#8d5636'), 0.85));
    });
    for (let i = 0; i < 9; i++)
        paint(fg, poly([[-194 + i * 11, 142], [-183 + i * 11, 142], [-183 + i * 11, 151], [-194 + i * 11, 151]]), ramp(i % 2 ? '#f0e8dc' : hexOf(pal.primary)), { sh: 1, hi: 1, line: false });
    paint(fg, box(-197, 172, 100, 4), ramp('#c89a6a'), { sh: 1, hi: 1 });
    if (hutOn)
        c.lights.push({ x: -148, y: 178, rx: 96, ry: 44, col: [255, 200, 120], a: dark ? 0.9 : 0.2 });
    for (const [x, k] of [[-92, 4], [-78, 6], [-64, 3]])
        folk(fg, x, 192, 27 - (k % 3), k, 0, (v) => v);
    c.live.push((p, m) => {
        steam(p, -118, 106, m, 0.35);
        if (hutOn)
            steam(p, -135, 153, m, 0.3);
        if (hutOn && dark)
            for (const x of [-169, -124])
                glowAt(p, x, 160, 36, 24, [255, 206, 130], 0.4 + 0.15 * m.pulse);
    });
    // Boards round the far side, lamps on tall poles.
    paint(fg, box(L - 2, 184, R - L + 4, 9), ramp('#dfe4ee'), { sh: 2, hi: 1 });
    for (let x = Math.floor(L / 30) * 30; x < R; x += 30)
        fg.rect(x, 185, 1, 7, hex('#8f98b0'));
    fg.rect(L, 190, R - L, 2, c.pal.primary);
    const flood = c.is('floods', time !== 'day');
    const poles = [8, 456];
    for (let x = -232; x > L; x -= 240)
        poles.push(x);
    for (let x = 696; x < R; x += 240)
        poles.push(x);
    for (const x of poles) {
        c.touch.push({ id: 'floods', kind: 'flip', x: x - 12, y: 114, w: 24, h: 70 });
        fg.rect(x, 122, 2, 64, hex('#3f4256'));
        paint(fg, box(x - 7, 118, 16, 5), ramp('#5a5e74'), { sh: 1, hi: 1 });
        if (flood)
            c.lights.push({ x, y: 226, rx: 270, ry: 92, col: [255, 236, 200], a: dark ? 0.42 : 0.12 });
        c.live.push((p, m) => {
            if (!flood)
                return;
            for (const e of [-5, 0, 5])
                p.rect(x + e - 1, 120, 4, 3, [255, 250, 226]);
            glowAt(p, x + 1, 122, 40, 34, [255, 226, 160], 0.65 + 0.2 * m.pulse);
            if (dark)
                beam(p, [[x - 6, 123], [x + 8, 123], [x + 70, 250], [x - 68, 250]], [255, 236, 196], 0.12, 0.85);
        });
    }
    c.touch.push({ id: 'hut', kind: 'flip', x: -200, y: 122, w: 106, h: 62 });
    c.touch.push({ id: 'zamboni', kind: 'poke', x: 180, y: 186, w: 120, h: 20 }, { id: 'solo', kind: 'poke', x: 566, y: 208, w: 52, h: 60 });
    // Room for everybody: the wider the ice, the more of them.
    const span = Math.min(430, (R - L) / 2 - 10);
    const many = Math.round(Math.min(32, Math.max(15, span / 13)));
    c.live.push((p, m) => {
        // Round and round, faster for a loud song: whoever's furthest first.
        const all = Array.from({ length: many }, (_, k) => {
            const fast = ((0.1 + speck(k, 1, 6) * 0.13) * 240) / span;
            const a = m.clock * fast + m.ran.energy * fast * 1.2 + k * 2.4;
            const ring = 0.5 + speck(k, 2, 6) * 0.5;
            const x = 240 + Math.cos(a) * ring * span;
            const y = 225 + Math.sin(a) * ring * 27;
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
        // First time out, holding on to a penguin.
        const kx = Math.round(-96 + Math.sin(m.clock * 0.23) * 46);
        const d = Math.cos(m.clock * 0.23) > 0 ? 1 : -1;
        skater(p, kx, 266, 31, 6, d, Math.sin(m.clock * 2.4) * 0.5, t);
        shadow(p, kx + d * 15, 267, 8, 0.2);
        paint(p, blob([[kx + d * 15 - 6, 266], [kx + d * 15 - 7, 254], [kx + d * 15, 243], [kx + d * 15 + 7, 254], [kx + d * 15 + 6, 266]]), ramp(t(hex('#34384e'))), { sh: 2, hi: 1 });
        paint(p, ell(kx + d * 16, 258, 4, 6), ramp(t(hex('#f4f2ee'))), { sh: 1, hi: 0, line: false });
        p.rect(kx + d * 17, 247, 2, 2, [250, 250, 250]);
        p.rect(kx + d * 19 - 1, 250, 4, 2, t(hex('#f09a3a')));
        p.rect(kx + d * 15 - 6, 266, 13, 2, t(hex('#f09a3a')));
    });
    // Somebody very good, off by herself, turning on the beat.
    c.live.push((p, m) => {
        const [x, y] = [592, 262];
        const s = m.since('solo');
        const g = Math.PI * m.roll + (s < 3 ? Math.PI * 10 * (1 - (1 - s / 3) ** 2) : 0);
        const arms = s < 3 || m.energy > 0.55;
        const up = s < 0.7 ? Math.round(14 * Math.sin((s / 0.7) * Math.PI)) : 0;
        for (let k = 0; k < 40; k++)
            p.set(x + Math.cos(k * 0.157) * 21, y + 1 + Math.sin(k * 0.157) * 6, t(hex('#9ab0cc')), 0.6);
        if (flood)
            glowAt(p, x, y - 4, 44, 22, [255, 240, 214], dark ? 0.5 : 0.2);
        shadow(p, x, y + 1, 9, 0.24);
        const [cx, w] = [Math.cos(g), Math.abs(Math.cos(g))];
        const yy = y - up;
        const dress = ramp(t(pal.accent));
        const skin = ramp(t(hex('#8d5636')));
        const hair = ramp(t(hex('#2b2333')));
        const sides = [[-1, arms ? -12 : -1], [1, arms ? -12 : -1]];
        const arm = (e, rise) => paint(p, limb([[x + e * 4 * w, yy - 25], [x + e * (arms ? 6 : 10) * cx, yy - 25 + rise * 0.7], [x + e * (arms ? 2 : 15) * cx, yy - 25 + rise * 1.7]], [1.7, 1.5, 1.2]), skin, { sh: 0, hi: 0 });
        paint(p, limb([[x, yy - 14], [x + 7 * cx, yy - 10], [x + 1, yy - 6]], [2.2, 2, 1.6]), skin, { sh: 0, hi: 0 });
        paint(p, limb([[x, yy - 14], [x, yy - 3]], [2.2, 1.8]), skin, { sh: 1, hi: 0 });
        p.rect(x - 2, yy - 4, 5, 3, t([244, 244, 250]));
        p.rect(x - 3, yy, 7, 1, t(hex('#6a7088')));
        if (cx > 0)
            arm(...sides[0]);
        paint(p, poly([[x - 4, yy - 28], [x + 4, yy - 28], [x + 4, yy - 19], [x + 11 + 2 * w, yy - 13], [x - 11 - 2 * w, yy - 13], [x - 4, yy - 19]]), dress, { sh: 2, hi: 1 });
        arm(...sides[1]);
        if (cx <= 0)
            arm(...sides[0]);
        paint(p, ell(x - Math.round(6 * cx), yy - 42, 3), hair, { sh: 1, hi: 1 });
        paint(p, ell(x, yy - 35, 8, 8), Math.sin(g) > 0 ? hair : skin, { sh: 2, hi: 0 });
        if (Math.sin(g) <= 0) {
            paint(p, blob([[x - 8, yy - 34], [x - 7, yy - 42], [x, yy - 44], [x + 7, yy - 42], [x + 8, yy - 34], [x + 5, yy - 39], [x - 4, yy - 39]]), hair, { sh: 1, hi: 1 });
            for (const e of [-3, 3])
                p.rect(x + e + Math.round(cx * 3), yy - 35, 1, 2, INK);
        }
    });
    // Close by: two people leaning on the rail to watch, and a branch overhead on its last leaves.
    const { l, r } = c.edge;
    for (const [x, up, coat, hat] of [[l + 20, 0, '#3f6a8a', '#d84a3f'], [l + 62, 9, '#b8783a', '#4a7a5a']]) {
        paint(c.close, blob([[x - 22, B + 6], [x - 18, B - 30 + up], [x, B - 40 + up], [x + 18, B - 30 + up], [x + 22, B + 6]]), ramp(coat), { sh: 5, hi: 2 });
        paint(c.close, box(x - 11, B - 44 + up, 23, 7), ramp(hat), { sh: 2, hi: 1 });
        paint(c.close, ell(x, B - 51 + up, 12, 12), ramp(hat), { sh: 4, hi: 2 });
        for (let i = -10; i < 11; i += 4)
            c.close.rect(x + i, B - 48 + up, 2, 5, ramp(hat)[3]);
        paint(c.close, ell(x, B - 65 + up, 4), ramp('#f0ece4'), { sh: 1, hi: 1 });
    }
    const limbs = [[[r + 20, T + 8], [r - 40, T + 26], [r - 96, T + 20]], [[r - 28, T + 22], [r - 56, T + 44], [r - 66, T + 58]]];
    for (const pts of limbs)
        paint(c.close, limb(pts, [3.4, 2.2, 0.8]), ramp('#5a4036'), { sh: 1, hi: 1, line: false });
    for (let k = 0; k < 74; k++) {
        const pts = limbs[k % 3 ? 0 : 1];
        const [a, b] = q() > 0.5 ? [pts[0], pts[1]] : [pts[1], pts[2]];
        const u = q();
        const x = a[0] + (b[0] - a[0]) * u + (q() - 0.5) * 20;
        const y = a[1] + (b[1] - a[1]) * u + (q() - 0.35) * 20;
        paint(c.close, poly([[x - 3, y - 1], [x, y - 4], [x + 3, y - 1], [x + 1, y + 4], [x - 1, y + 4]]), ramp(['#c8642c', '#e09a40', '#a8402c'][k % 3]), { sh: 1, hi: 1, line: false });
    }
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
    const { bg, fg, near, L, R, T, B, pal, time } = c;
    const h = daylight(c, { ...ROSE[time], ...(time === 'day' ? { sky: ['#8fa4b8', '#b0c0cc', '#d0d8dc', '#e8e8e4'], amb: [222, 226, 232] } : {}) });
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[158, 288], [338, 288], [26, 290], [508, 290]];
    c.wall = [];
    c.gear = [302, 284];
    const look = { ...CITY[time], lit: Math.max(0.2, CITY[time].lit) };
    const sun = [240, time === 'day' ? 26 : 96];
    sky(c, L, T, R - L, 200 - T, { sun, r: 9, hour: h, clouds: 0, arc: { x0: 130, x1: 350, hz: 120, top: 90 } });
    clouds(c, { cols: DECK[time], cover: 0.6, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 10 } });
    // The avenue narrows to a point; its buildings stand nearer and taller to either side.
    const away = (far) => ({ ...look, wall: look.wall.map((v) => mix(v, look.haze, far)), lit: look.lit * (1 - far) });
    const row = (x0, wide, base, lows, more, l, seed, plays = []) => {
        // (Clear of the middle, as far as this row comes in.)
        for (const e of [-1, 1])
            for (let x = e < 0 ? 240 - x0 - wide : 240 + x0, k = 0; e < 0 ? x > L - wide : x < R; x += e * (wide + 1), k++) {
                const hh = lows + speck(k, e + 2, seed) * more;
                const top = ['flat', 'step', 'flat', 'slant', 'tank', 'spire'][Math.floor(speck(k, e + 5, seed) * 6)];
                block(bg, base, Math.round(x), wide, hh, top, l, h.side, seed * 50 + k * 2 + (e > 0 ? 1 : 0));
                const n = k * 2 + (e > 0 ? 1 : 0);
                if (dark && plays.includes(n))
                    within(c, (p, m) => facade(p, m, { x: Math.round(x), w: wide, base, top: Math.round(base - (top === 'step' ? hh * 0.68 : top === 'slant' ? hh - wide * 0.6 : hh)), cols: showLights(pal)[n % 3], seed: n }));
            }
    };
    row(10, 14, 206, 56, 44, away(0.42), 6);
    distance(c, 0.26);
    row(40, 21, 206, 86, 40, away(0.18), 7, [0, 3]);
    distance(c, 0.42);
    // The tower down the middle, a stack of screens, on its island in the traffic.
    c.rate = 0.6;
    row(104, 34, 206, 118, 46, { ...look, mist: 0.24 }, 8, [0, 1]);
    // (The road between the buildings, going away.)
    const road = dye(tones('#2c2a36', '#3e3c48', '#525060'), h.amb, look.haze, 0.16);
    const kerb = dye([hex('#8a8490')], h.amb, look.haze, 0.2)[0];
    for (let x = L; x < R; x++)
        for (let y = 205; y < 215; y++)
            bg.set(x, y, y === 205 ? kerb : tone(road, rough(x / 8, y / 2, 81), x, y));
    block(bg, 206, 226, 28, 150, 'spire', { ...look, mist: 0.2 }, h.side, 310);
    paint(bg, box(221, 203, 38, 7), ramp(dye([hex('#8a8490')], h.amb)[0]), { sh: 1, hi: 1 });
    const on = c.is('screens');
    const neon = [vivid(pal.accent), hex('#2f7fe8'), vivid(pal.primary, 0.58), hex('#f0c22c'), hex('#e8303c'), hex('#22b8a0'), vivid(pal.secondary)];
    c.liveBg.push((p, m) => {
        [[60, 20], [84, 26], [114, 18], [136, 22], [162, 18]].forEach(([y, hh], k) => billboard(p, 229, y, 23, hh, k + 1, m, neon, on ? 1 : 0.2));
        if (on)
            for (let a = 0; a < 3; a++)
                glowAt(p, 240, 46, 12 + a * 6, 12 + a * 6, [255, 250, 230], 0.3 + 0.3 * m.pulse);
        paint(p, ell(240, 47, 4), ramp(on ? [250, 246, 255] : [120, 120, 140]), { sh: 1, hi: 1 });
        // Traffic coming down either side of it, all headlamps; tail lamps going.
        for (let k = 0; k < 8; k++) {
            const e = k % 2 ? 1 : -1;
            const a = mod((e > 0 ? 1 : -1) * m.clock * 0.05 + k * 0.137, 1);
            const x = Math.round(240 + e * (22 + a * a * 86));
            const y = Math.round(207 + a * a * 6);
            const w = Math.round(3 + a * 7);
            p.rect(x - w / 2, y - w * 0.7, w, w * 0.7, t(hex(['#f0b41e', '#e8e4ea', '#3a4a6a', '#a83a3a'][k % 4])));
            p.rect(x - w / 2, y - w * 0.7, w, Math.max(1, w * 0.25), t(hex('#4a5a70')));
            for (const s of [-1, 1])
                p.rect(x + s * (w / 2 - 1), y - 2, 1, 1, e < 0 ? [255, 250, 220] : [255, 70, 60]);
            if (dark)
                glowAt(p, x, y - 1, 7 + a * 7, 5 + a * 4, e < 0 ? [255, 244, 200] : [255, 70, 60], 0.5);
        }
    });
    // --- the square itself, opened out: buildings in from either side, their screens at different heights ---
    const [LEFT, RIGHT] = [92, 388];
    const walls = { ...look, mist: 0 };
    for (let x = LEFT, k = 0; x > L - 60; x -= 62, k++)
        block(fg, 214, x - 62, 62, 150 + ((k * 47 + 20) % 66), 'flat', walls, h.side, 320 + k);
    for (let x = RIGHT, k = 0; x < R; x += 62, k++)
        block(fg, 214, x, 62, 156 + ((k * 41 + 8) % 62), 'flat', walls, h.side, 340 + k);
    // Screens, and more screens: big ones with some wall round them.
    const boardsAt = [
        [40, 66, 46, 62], [36, 136, 52, 26], [-24, 40, 44, 52], [-26, 104, 48, 50], [-88, 62, 52, 38], [-84, 112, 44, 44],
        [394, 52, 50, 42], [396, 104, 46, 56], [456, 34, 48, 70], [458, 118, 44, 34],
    ];
    for (let x = -150, k = 0; x > L - 50; x -= 62, k++) {
        if (k % 3 === 1)
            boardsAt.push([x + 4, 54, 44, 94]);
        else
            boardsAt.push([x, 44 + ((k * 29) % 34), 50, 44], [x + 4, 118, 42, 36]);
    }
    for (let x = 518, k = 0; x < R; x += 62, k++) {
        if (k % 3 === 0)
            boardsAt.push([x + 2, 50, 46, 60]);
        else
            boardsAt.push([x, 40 + ((k * 23) % 34), 50, 44]);
        // (The theatre's in the way of some.)
        if (k % 3 && (x < 560 || x > 710))
            boardsAt.push([x + 4, 112, 42, 34]);
    }
    for (const [x, y, w, hh] of boardsAt)
        paint(fg, box(x - 2, y - 2, w + 4, hh + 4), ramp('#2a2636'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'screens', kind: 'flip', x: L, y: 28, w: LEFT + 2 - L, h: 134 }, { id: 'screens', kind: 'flip', x: RIGHT + 2, y: 28, w: R - RIGHT - 2, h: 104 });
    if (on)
        for (const [x, k] of [[-150, 3], [40, 0], [440, 1], [640, 5]])
            c.lights.push({ x, y: 214, rx: 170, ry: 96, col: neon[k], a: dark ? 0.9 : 0.18 });
    if (on)
        c.lights.push({ x: 240, y: 262, rx: 220, ry: 64, col: [255, 220, 240], a: dark ? 0.75 : 0 });
    c.live.push((p, m) => {
        for (const [i, [x, y, w, hh]] of boardsAt.entries()) {
            if (x + w < c.from || x > c.to)
                continue;
            billboard(p, x, y, w, hh, i * 5 + 1, m, neon, on ? (dark ? 1 : 0.92) : 0.16);
            if (on && dark && i % 2 === 0)
                glowAt(p, x + w / 2, y + hh / 2, w, hh, neon[(i * 5 + 1) % 7], 0.2 + 0.14 * m.pulse);
        }
    });
    // Shopfronts along the bottom, lit all night.
    for (const [a, b] of [[L, LEFT], [RIGHT, R]])
        for (let x = a; x < b; x += 31) {
            const w = Math.min(30, b - x);
            const k = Math.floor((x - a) / 31);
            // (Where the theatre goes.)
            if (x > 600 && x < 690)
                continue;
            fg.rect(x, 170, w, 44, hex('#2c2838'));
            c.emit.push((p) => {
                p.rect(x + 2, 180, w - 4, 30, mix(hex('#ffdc9a'), hex('#8a6a70'), dark ? 0 : 0.45));
                if (k % 3 === 1) {
                    // Frocks in this one.
                    for (let i = 6; i < w - 7; i += 8) {
                        const col = hex(['#8a4a5c', '#4a5a8a', '#5a7a5a'][(i + k) % 3]);
                        p.rect(x + i + 1, 186, 3, 4, hex('#c8a088'));
                        p.rect(x + i, 190, 5, 7, col);
                        p.rect(x + i - 1, 197, 7, 8, col);
                    }
                }
                else
                    for (let i = 3; i < w - 4; i += 4)
                        p.rect(x + i, 192 + ((i * 7) % 9), 3, 210 - 192 - ((i * 7) % 9), hex(['#8a4a5c', '#4a5a8a', '#5a7a5a'][(i + Math.abs(x)) % 3]));
                if (k % 3 === 2)
                    p.rect(x + w / 2 - 5, 184, 10, 26, hex('#6a5058'));
            });
            paint(fg, box(x, 171, w, 8), ramp([pal.accent, hex('#2f5fa8'), hex('#c8303c'), hex('#3a7a5a')][mod(k, 4)]), { sh: 1, hi: 1 });
        }
    // A theatre among them: its canopy out over the pavement, bulbs running round it.
    const show = c.is('marquee');
    const MX = 601;
    c.touch.push({ id: 'marquee', kind: 'flip', x: MX, y: 134, w: 96, h: 80 });
    fg.rect(MX + 4, 164, 92, 50, hex('#4a1c28'));
    for (const x of [MX + 11, MX + 38, MX + 65]) {
        paint(fg, box(x, 180, 22, 34), ramp('#c89a48'), { sh: 1, hi: 1 });
        c.emit.push((p) => {
            p.rect(x + 2, 183, 8, 26, show ? hex('#ffe0a0') : dye([hex('#6a4a48')], h.amb)[0]);
            p.rect(x + 12, 183, 8, 26, show ? hex('#ffe0a0') : dye([hex('#6a4a48')], h.amb)[0]);
        });
    }
    paint(fg, poly([[MX - 4, 142], [MX + 96, 142], [MX + 92, 170], [MX, 170]]), ramp('#a82436'), { sh: 2, hi: 2 });
    if (show)
        c.lights.push({ x: MX + 46, y: 210, rx: 100, ry: 50, col: [255, 214, 130], a: dark ? 1.1 : 0.2 });
    c.live.push((p, m) => {
        p.rect(MX + 6, 148, 80, 16, show ? [255, 246, 222] : t(hex('#a89c94')));
        bigText(p, MX + 13, 151, 'TONITE', INK, 2, 0.9);
        p.text(MX + 66, 150, 'TWO', hex('#b02438'));
        p.text(MX + 63, 157, 'SHOWS', hex('#b02438'));
        for (let i = 0; i < 48; i++) {
            const u = (i / 48) * 236;
            const [x, y] = u < 92 ? [MX + u, 144] : u < 118 ? [MX + 91, 144 + (u - 92)] : u < 210 ? [MX + 210 - u, 168] : [MX + 1, 168 - (u - 210) * 0.92];
            const lit = show && mod(i - Math.floor(m.t * 2), 4) < 2;
            p.rect(x, y, 2, 2, lit ? [255, 246, 196] : t(hex('#b08a50')));
            if (lit && i % 4 === 0)
                glowAt(p, x, y, 8, 8, [255, 220, 130], 0.5);
        }
    });
    // The street: wet-looking tar, lanes, a crossing under the student's feet.
    soil(fg, c, { y0: () => 212, cols: tones('#2c2a36', '#3a3844', '#484652', '#5a5862', '#74727c'), horizon: 172, seed: 80, grit: 0.004 });
    paint(fg, box(L - 2, 211, LEFT + 8 - L, 4), ramp('#9a96a4'), { sh: 1, hi: 1 });
    paint(fg, box(RIGHT - 6, 211, R - RIGHT + 8, 4), ramp('#9a96a4'), { sh: 1, hi: 1 });
    for (let y = 256; y < Math.min(B, 292); y++) {
        const z = (y - 172) / 100;
        for (let x = L; x < R; x++) {
            const u = (x - 240) / z;
            // (Across the avenue, not round the whole square.)
            if (Math.abs(u) < 246 && mod(u, 34) < 18 && rough(x / 5, y / 3, 12, 3) > 0.36)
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
            for (let i = 0; i < 80; i++) {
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
        // Steam out of the road.
        steam(p, 74, 250, m, 0.5);
        steam(p, 78, 246, m, 0.4);
        p.rect(66, 250, 17, 2, t(hex('#22202a')));
    });
    // Red steps to sit on, to the right.
    moved(c, 122, () => {
        for (let k = 0; k < 7; k++)
            paint(near, box(338 + k * 5, 230 - k * 5, 112 - k * 8, 6), ramp('#c8303c'), { sh: 1, hi: 2 });
        shadow(near, 394, 236, 58, 0.2);
        c.emitNear.push((p) => {
            if (on)
                for (let k = 0; k < 7; k++)
                    p.rect(340 + k * 5, 230 - k * 5, 108 - k * 8, 1, hex('#ff8a80'));
        });
        c.front.push((p, m) => {
            for (let k = 0; k < 10; k++) {
                const up = Math.floor(k / 4);
                folk(p, 362 + (k % 4) * 17 + up * 6 + Math.floor(speck(k, 2, 6) * 5), 231 - up * 10 + (m.on && mod(k + m.near, 2) ? m.dip : 0), 17, k + 3, 0, t);
            }
        });
    });
    // The way down to the trains, to the left: railings, green globes, a breath of warm air.
    const globes = c.is('globes', dark);
    c.touch.push({ id: 'globes', kind: 'flip', x: -206, y: 176, w: 76, h: 74 });
    shadow(near, -168, 248, 40, 0.24);
    const rail = ramp('#2f5a4a');
    paint(near, box(-198, 222, 62, 27), ramp('#1c1a24'), { sh: 0, hi: 0 });
    for (let k = 0; k < 5; k++)
        near.rect(-196 + k * 5, 224 + k * 5, 58 - k * 5, 2, hex(['#8a8894', '#6e6c7a', '#545262', '#3c3a4a', '#2a2836'][k]));
    for (let x = -200; x <= -134; x += 6)
        near.rect(x, 210, 1, 14, rail[2]);
    for (const y of [209, 222])
        near.rect(-201, y, 68, 2, rail[y > 210 ? 1 : 3]);
    for (const x of [-202, -134]) {
        paint(near, box(x - 1, 190, 4, 60), rail, { sh: 1, hi: 1 });
        paint(near, box(x - 3, 246, 8, 4), rail, { sh: 1, hi: 1 });
    }
    paint(near, box(-192, 197, 50, 12), ramp('#20242c'), { sh: 0, hi: 1 });
    bigText(near, -188, 200, 'SUBWAY', [244, 244, 240], 1);
    for (const [k, col] of ['#c8303a', '#2f6fc0', '#e8b83a'].entries())
        flat(near, ell(-159 + k * 6, 202, 2), hex(col));
    c.emitNear.push((p) => {
        for (const x of [-202, -134]) {
            const s = ell(x + 1, 185, 6);
            paint(p, s, ramp(globes ? hex('#7ae0a0') : dye([hex('#4f8a6c')], h.amb)[0]), { sh: 2, hi: 2 });
        }
    });
    if (globes)
        c.lights.push({ x: -168, y: 236, rx: 90, ry: 40, col: [140, 240, 180], a: dark ? 0.8 : 0.1 });
    c.front.push((p, m) => {
        if (globes)
            for (const x of [-201, -133])
                glowAt(p, x, 185, 24, 22, [120, 240, 170], 0.45 + 0.25 * m.pulse);
        steam(p, -164, 236, m, 0.3);
    });
    // Pretzels and hot dogs, under a striped umbrella.
    moved(c, -64, () => {
        c.touch.push({ id: 'cart', kind: 'poke', x: -14, y: 186, w: 62, h: 66 });
        if (dark)
            c.lights.push({ x: 16, y: 244, rx: 60, ry: 36, col: [255, 214, 140], a: 0.8 });
        c.live.push((p) => extra(p, 38, 246, { top: '#e8e4ea', skin: '#b97a52', hair: '#2b2333', hairStyle: 'cap', arms: 'glass', shade: { ambient: h.fig, rim: [255, 210, 140], a: 0.4, side: -1 } }, 0, 0));
        shadow(near, 14, 251, 28, 0.24);
        near.rect(13, 190, 2, 34, hex('#c8c4cc'));
        for (let i = -32; i <= 32; i++) {
            const top = 186 + (i / 32) ** 2 * 11;
            for (let y = Math.round(top); y < 200 - Math.abs(Math.sin((i / 32) * Math.PI * 2.5)) * 2; y++)
                near.set(14 + i, y, tone(mod(Math.floor((i + 32) / 13), 2) ? tones('#a8842c', '#d8ac3c', '#f0cc5c') : tones('#2a5a9a', '#3a78c0', '#5c9ae0'), 0.7 - (y - top) * 0.05 - (i * h.side < 0 ? 0.2 : 0), 14 + i, y));
        }
        paint(near, box(-10, 222, 48, 22), ramp('#b8bcc8'), { sh: 3, hi: 2 });
        paint(near, box(-12, 219, 52, 4), ramp('#d8dce4'), { sh: 1, hi: 1 });
        near.rect(-8, 227, 44, 11, hex('#c8303a'));
        bigText(near, -4, 230, 'HOT DOGS', [255, 240, 200], 1);
        for (const x of [-2, 28])
            paint(near, ell(x, 246, 5), ramp('#2c2a38'), { sh: 1, hi: 1 });
        // Pretzels on their pegs.
        for (let k = 0; k < 4; k++)
            for (const [a, b] of [[-2, 0], [2, 0], [0, 2]])
                near.rect(-6 + k * 7 + a, 212 + b, 2, 3, hex('#a8622c'));
        near.rect(-10, 210, 30, 1, hex('#8a8490'));
        c.front.push((p, m) => {
            const hot = m.since('cart') < 3 ? 0.9 : 0.35;
            steam(p, 26, 217, m, hot);
            if (hot > 0.5)
                steam(p, 4, 217, m, hot);
        });
    });
    // Someone on buckets, with a crowd's worth of noise.
    moved(c, 636, () => {
        c.touch.push({ id: 'buckets', kind: 'poke', x: -22, y: 214, w: 52, h: 50 });
        c.live.push((p, m) => {
            const s = m.since('buckets');
            const quick = s < 3 ? 4 : 2;
            const hit = m.on || s < 3 ? mod(Math.floor((s < 3 ? m.clock * 3 : m.t) * quick), 2) : 0;
            const sh = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
            extra(p, 4, 256, { top: '#3f7a8a', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'cap', arms: 'glass', shade: sh }, m.t, 0.5 * m.energy, m.pace);
            for (const [k, x, col] of [[0, -12, '#e8e4ea'], [1, 4, '#f0b41e'], [2, 20, '#e8e4ea']]) {
                const down = m.pulse > 0.5 && k === mod(Math.floor(m.t), 3) ? 1 : 0;
                shadow(p, x, 262, 9, 0.24);
                paint(p, poly([[x - 6, 248 + down], [x + 6, 248 + down], [x + 8, 262], [x - 8, 262]]), ramp(t(hex(col))), { sh: 2, hi: 1 });
                p.rect(x - 6, 248 + down, 13, 1, t(hex('#8a8490')));
            }
            for (const e of [-1, 1]) {
                const up = (e > 0 ? hit : 1 - hit) * 9;
                p.line(4 + e * 5, 239, 4 + e * 13, 247 - up, t(hex('#e8c890')));
                if (!up && (m.on || s < 3))
                    for (const q of [-2, 0, 2])
                        p.set(4 + e * 13 + q * 2, 243 - Math.abs(q), [255, 250, 220], 0.8);
            }
        });
    });
    // Close by: a traffic light and a bin on the corner; one of the striped chimneys they stand over a leaking steam pipe.
    const { l, r } = c.edge;
    paint(c.close, box(l + 16, 214, 5, B - 214), ramp('#4a5a54'), { sh: 1, hi: 1 });
    paint(c.close, box(l + 8, 176, 21, 46), ramp('#c89a2c'), { sh: 3, hi: 2 });
    for (const [k, col] of ['#e84038', '#7a6a3c', '#3c6a4a'].entries())
        paint(c.close, ell(l + 18, 184 + k * 14, 4), ramp(col), { sh: 1, hi: 1 });
    paint(c.close, poly([[l + 38, B - 44], [l + 74, B - 44], [l + 70, B + 4], [l + 42, B + 4]]), ramp('#4f6a5c'), { sh: 4, hi: 2 });
    for (let x = l + 43; x < l + 70; x += 5)
        c.close.rect(x, B - 38, 1, 40, hex('#2c4238'));
    paint(c.close, box(l + 35, B - 48, 42, 6), ramp('#5c7a6a'), { sh: 1, hi: 1 });
    for (let j = 0; j < 104; j++) {
        const half = 13 + (j > 84 ? (j - 84) * 0.5 : 0);
        const y = B - 104 + j;
        for (let i = -Math.round(half); i <= half; i++)
            c.close.set(r - 26 + i, y, tone(mod(Math.floor(j / 17), 2) ? tones('#a8a09c', '#dcd6d0', '#f6f2ec') : tones('#a83c1c', '#e0602c', '#f88a4c'), 0.6 + (i / half) * h.side * 0.4, Math.round(r - 26 + i), Math.round(y)));
    }
    paint(c.close, ell(r - 26, B - 104, 13, 3), ramp('#4a3a3c'), { sh: 1, hi: 1 });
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
    const { bg, fg, near, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'night' ? { sky: ['#0a0716', '#160c24', '#241230', '#38182e'], amb: [112, 84, 104], fig: [226, 186, 180], rim: [255, 110, 70], rimA: 0.75 } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[156, 286], [334, 288], [28, 290], [524, 290]];
    c.wall = [];
    c.gear = [300, 284];
    sky(c, L, T, R - L, 200 - T, { sun: time === 'day' ? [244, 32] : [240, 74], r: 9, hour: h, clouds: 0, stars: 0.3, arc: { x0: 168, x1: 312, hz: 150, top: 112 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.1 : 0.55, to: 130, low: low(time), hole: { x: time === 'day' ? 244 : 240, y: time === 'day' ? 32 : 74, r: 11 } });
    const look = CITY[time];
    skyline(bg, c, { base: 208, look: { ...look, wall: look.wall.map((v) => mix(v, look.haze, 0.2)), mist: 0.7 }, side: h.side, seed: 40, low: 40, high: 92, wide: 14 });
    for (let k = 0; k < 9; k++)
        block(bg, 208, 184 + k * 13, 14, 46 + ((k * 29) % 46), k % 3 ? 'flat' : 'tank', { ...look, mist: 0.7 }, h.side, 400 + k);
    if (dark)
        for (const k of [1, 4, 7])
            within(c, (p, m) => facade(p, m, { x: 184 + k * 13, w: 13, base: 208, top: 208 - 46 - ((k * 29) % 46), cols: showLights(pal)[k % 3], seed: k }));
    distance(c, 0.26);
    // Shophouses either side, stepping down to where the street ends.
    const wall = [tones('#5a4a4c', '#7c6864', '#a08a80', '#c4b0a2'), tones('#4a4650', '#66626c', '#868290', '#aaa6b0'), tones('#5c3a34', '#80524a', '#a87064', '#cc9684')];
    const hues = [['#d8303a', '#fff2c8'], ['#1f8a6a', '#ffffff'], ['#f0c22c', '#a81c28'], ['#2f5fc0', '#ffffff'], ['#f4efe6', '#c8283a'], ['#8a3aa8', '#ffe88a'], ['#e8702c', '#ffffff']];
    const WRIT = ['中山', '日月山', '大王', '小田木', '山中', '大木', '日田月'];
    const front = (p, x0, w, y0, to, dir, k, cols, fl, on = 0) => {
        for (let y = Math.max(T, y0); y < to; y++)
            for (let i = 0; i < w; i++) {
                const px = x0 + i;
                const f = mod(y - y0, fl);
                const bay = mod(i, 14);
                const winny = f > fl * 0.27 && f < fl * 0.77 && bay > 2 && bay < 12;
                let v = 0.5 + (rough(px / 11, y / 14, k + 60) - 0.5) * 0.8 + (dir * h.side < 0 ? 0.1 : -0.1) - (f < 2 ? 0.3 : 0);
                const id = speck(Math.floor(i / 14), Math.floor((y - y0) / fl), k);
                if (winny)
                    v = bay === 7 || f === Math.round(fl / 2) ? 0.15 : -0.1 + id * 0.3;
                p.set(px, y, winny && id < on && bay !== 7 ? look.on : tone(cols, v, px, y));
            }
    };
    /** A row of them out along the street, `far` into the haze. */
    const beyond = (x0, wide, top, far, seed) => {
        for (const e of [-1, 1])
            for (let x = 240 + e * x0, k = 0; e < 0 ? x > L : x < R; k++) {
                const w = Math.round(wide * (0.8 + speck(k, e + 2, seed) * 0.5));
                const a = e < 0 ? x - w : x;
                const hue = hues[mod(k * 3 + e, 7)];
                front(bg, a, w, Math.round(top - speck(k, e + 4, seed) * 30), 214, e, seed + k + (e > 0 ? 20 : 0), dye(wall[mod(k + seed, 3)], h.amb, look.haze, far), 18, dark ? 0.35 : 0);
                bg.rect(a, 190, w, 4, dye([hex(hue[0])], h.amb, look.haze, far)[0]);
                bg.rect(a + 1, 194, w - 2, 20, dark ? mix(hex('#ffcf80'), look.haze, far * 0.5) : dye([hex('#a08068')], h.amb, look.haze, far)[0]);
                for (let i = 3; i < w - 3; i += 4)
                    bg.rect(a + i, 200 + ((i * 5) % 7), 3, 14 - ((i * 5) % 7), dye([hex(['#8a4a4a', '#4a5a7a', '#5a6a4a'][mod(i + k, 3)])], h.amb, look.haze, far)[0]);
                // Signs, too far to read.
                for (let j = 0; j < 2; j++)
                    bg.rect(e < 0 ? x - 3 - j * w * 0.5 : x - 2 + j * w * 0.5, 130 + j * 17 + ((k * 13) % 19), 5, 17, dark ? mix(hex(hues[mod(k * 2 + j * 3, 7)][0]), look.haze, far) : dye([hex(hues[mod(k * 2 + j * 3, 7)][0])], h.amb, look.haze, far)[0]);
                x += e * w;
            }
    };
    /** The lanterns: a row at `y`, `z` times life size. */
    const hung = c.is('lanterns');
    const strung = (y, z, r, wide) => (p, m) => {
        const each = 58 * z;
        const half = Math.min(wide, (R - L) / 2 + 300);
        for (let x = Math.max(Math.round(240 - half), c.from); x < Math.min(240 + half, c.to); x++)
            p.set(x, y + 5 * z * Math.abs(Math.sin(((x - 240) / (each * 2)) * Math.PI)), t(INK), 0.7);
        for (let k = -Math.ceil(half / each); k <= half / each; k++) {
            const x = 240 + k * each + (r % 2 ? each / 2 : 0);
            if (Math.abs(x - 240) > half || x < c.from - 20 || x > c.to + 20)
                continue;
            const sway = Math.round((m.on ? swing(m.t + k + r, 2) * (0.6 + 1.4 * m.energy) : Math.sin(m.clock + k + r)) * z);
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
    };
    beyond(34, 26, 140, 0.4, 5);
    c.liveBg.push(strung(112, 0.32, 0, 66), strung(103, 0.42, 1, 84));
    distance(c, 0.42);
    c.rate = 0.62;
    beyond(64, 38, 116, 0.14, 8);
    c.liveBg.push(strung(90, 0.54, 2, 110));
    const signs = [];
    const house = (dir, k, x0, w, y0) => {
        front(fg, x0, w, y0, 214, dir, k + (dir > 0 ? 1 : 0), wall[k % 3], 26);
        for (let y = Math.max(T, y0) + 22; y < 160; y += 26) {
            // Balcony cages, air conditioners, washing.
            for (let i = 2; i < w - 2; i += 2)
                fg.rect(x0 + i, y - 5, 1, 6, hex('#3a3440'));
            fg.rect(x0 + 1, y - 6, w - 2, 1, hex('#8a8490'));
            if (speck(k, y, 5) > 0.3)
                paint(fg, box(x0 + 4 + Math.floor(speck(k, y, 6) * (w - 14)), y - 5, 8, 6), ramp('#cfcad0'), { sh: 1, hi: 1 });
        }
        paint(fg, box(x0 - 1, y0 - 3, w + 2, 4), ramp(wall[k % 3][2]), { sh: 1, hi: 1 });
        // The arcade under it: a lit shop, a shutter half down.
        fg.rect(x0, 166, w, 48, hex('#2a2028'));
        paint(fg, box(x0, 160, w, 7), ramp(hues[(k * 3 + (dir > 0 ? 1 : 0)) % 7][0]), { sh: 1, hi: 1 });
        c.emit.push((p) => {
            const glow = dark ? hex('#ffd890') : hex('#d8b890');
            p.rect(x0 + 3, 170, w - 6, 40, mix(glow, hex('#a06a4a'), 0.2));
            const goods = ['#c8483f', '#e0b04a', '#4f86b8', '#5f9a6a', '#f4efe6', '#8a4a6a'].map(hex);
            const trade = (k * 2 + (k >> 1) + (dir > 0 ? 1 : 0)) % 4;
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
            c.lights.push({ x: x0 + w / 2, y: 214, rx: 62, ry: 42, col: [255, 190, 110], a: 0.75 });
        for (let j = 0; j < (k < 2 ? 2 : 1); j++) {
            const [a, b] = hues[(k * 2 + j * 3 + (dir > 0 ? 3 : 0)) % 7];
            signs.push({ x: Math.round(dir < 0 ? x0 + w - 4 - j * (w * 0.5) : x0 - 7 + j * (w * 0.5)), y: 104 - ((k * 23) % 34) + j * 16, w: 11, col: hex(a), ink: hex(b), s: WRIT[(k * 3 + j + (dir > 0 ? 2 : 0)) % 7] });
        }
    };
    // Rooflines up and down, an alley let through on each side, and to the right a temple older than all of it.
    const TOPS = [62, 34, 72, 16, 48, 4, 58, 26];
    const ALLEYS = [[-46, 2], [478, 520]];
    const [TX, TW] = [520, 96];
    for (const dir of [-1, 1])
        for (let k = 0, x = dir < 0 ? 144 : 336; dir < 0 ? x > L - 70 : x < R + 70; k++) {
            if (dir < 0 && x <= 2 && x > -46)
                x = -46;
            if (dir > 0 && x >= 478 && x < TX + TW)
                x = TX + TW;
            const left = dir < 0 ? (x > 2 ? x - 2 : 999) : x < 478 ? 478 - x : 999;
            const w = Math.min(left, 44 + ((k * 17) % 26));
            house(dir, k, dir < 0 ? x - w : x, left - w < 24 && left < 999 ? left : w, TOPS[(k + (dir > 0 ? 3 : 0)) % 8]);
            if (left - w < 24 && left < 999)
                x += dir * left;
            else
                x += dir * w;
        }
    const lit = c.is('signs');
    c.touch.push({ id: 'signs', kind: 'flip', x: 74, y: 78, w: 72, h: 80 }, { id: 'signs', kind: 'flip', x: 328, y: 78, w: 72, h: 80 });
    c.live.push((p, m) => {
        signs.forEach((s, i) => {
            if (s.x < c.from - 20 || s.x > c.to + 20)
                return;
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
        // Washing across the alleys.
        for (const [a, b] of ALLEYS)
            for (const [j, y] of [[0, 96], [1, 132]]) {
                for (let x = a; x < b; x++)
                    p.set(x, y + 3 * Math.sin(((x - a) / (b - a)) * Math.PI), t(INK));
                for (let k = 0; k < 4; k++) {
                    const x = a + 5 + k * 10;
                    const col = t(hex(['#e8e4ea', '#c8483f', '#4f86b8', '#e0b04a', '#f0c0c8', '#5f9a6a'][(k + j * 3 + (a > 0 ? 1 : 0)) % 6]));
                    const sway = Math.sin(m.clock * 1.3 + k + j) * 1.4;
                    const long = k % 2 ? 13 : 9;
                    for (let q = 0; q < long; q++)
                        p.rect(x + sway * (q / long), y + 2 + q, k % 2 || q > 3 ? 6 : 8, 1, q === long - 1 ? mix(col, INK, 0.25) : col);
                }
            }
    });
    // The temple: red walls, a green roof that turns up at its corners, coils of incense burning.
    const jade = tones('#143c34', '#1f5a4a', '#2f7c62', '#58a884');
    for (let x = TX; x < TX + TW; x++)
        for (let y = 158; y < 214; y++)
            fg.set(x, y, tone(tones('#5a1a20', '#84262a', '#a83632', '#c44c40'), 0.5 + (rough(x / 8, y / 9, 71) - 0.5) * 0.7 - (y < 164 ? 0.3 : 0), x, y));
    for (let j = 0; j < 36; j++) {
        const half = 40 + j * 0.42 + (j > 26 ? (j - 26) * 0.7 : 0);
        for (let i = -Math.round(half); i <= half; i++) {
            const up = Math.max(0, Math.abs(i) - 34) ** 1.5 * 0.09;
            fg.set(TX + TW / 2 + i, 128 + j - up, j > 33 ? hex('#d8a83c') : tone(jade, 0.62 - j * 0.01 - (mod(i, 5) === 0 ? 0.34 : 0) + (i * h.side > 0 ? 0.1 : -0.06), i + 200, j));
        }
    }
    paint(fg, box(TX + 9, 122, TW - 18, 7), ramp('#d8a83c'), { sh: 2, hi: 1 });
    for (const e of [-1, 1])
        paint(fg, limb([[TX + TW / 2 + e * 40, 124], [TX + TW / 2 + e * 30, 114], [TX + TW / 2 + e * 20, 119], [TX + TW / 2 + e * 10, 113]], [2, 2.6, 2.2, 2.4]), ramp('#2f7c62'), { sh: 1, hi: 1 });
    paint(fg, ell(TX + TW / 2, 114, 5), ramp('#e8543a'), { sh: 2, hi: 1 });
    for (const x of [TX + 6, TX + 28, TX + TW - 33, TX + TW - 11])
        paint(fg, box(x, 164, 6, 50), ramp('#c8303a'), { sh: 2, hi: 1 });
    fg.rect(TX + 36, 174, 24, 40, hex('#2a1418'));
    paint(fg, box(TX + 32, 165, 32, 9), ramp('#22407a'), { sh: 1, hi: 1 });
    for (const [i, ch] of ['大', '日', '山'].entries())
        han(fg, TX + 34 + i * 10, 166, ch, hex('#f0cc60'));
    c.emit.push((p) => {
        p.rect(TX + 38, 176, 20, 34, dark ? hex('#e8803c') : hex('#7a3a2c'));
        // Whoever it's for, in gold, candles before them.
        p.rect(TX + 45, 184, 6, 6, hex('#f4d070'));
        p.rect(TX + 43, 190, 10, 12, hex('#d8a038'));
        p.rect(TX + 40, 202, 16, 8, hex('#a82430'));
        for (const x of [41, 46, 50, 55])
            p.rect(TX + x, 199, 1, 3, hex('#fff0b0'));
    });
    for (let k = 0; k < 3; k++)
        paint(fg, box(TX + 26 - k * 4, 207 + k * 3, 44 + k * 8, 4), ramp('#a89c98'), { sh: 1, hi: 1 });
    if (dark)
        c.lights.push({ x: TX + 48, y: 214, rx: 84, ry: 46, col: [255, 150, 80], a: 1 });
    c.live.push((p, m) => {
        for (const x of [TX + 20, TX + TW - 20]) {
            for (let q = 0; q < 46; q++)
                p.set(x + Math.cos(q * 0.7) * (1 + q * 0.13), 170 + q * 0.26 + Math.sin(q * 0.7), t(hex('#c86a3a')));
            p.rect(x + 6, 182, 1, 1, [255, 160, 60]);
            steam(p, x + 4, 182, m, 0.3);
        }
        if (dark)
            glowAt(p, TX + 48, 194, 30, 26, [255, 160, 80], 0.45 + 0.2 * m.pulse);
    });
    // A bowl of noodles in neon over the best place, the chopsticks going.
    c.live.push((p, m) => {
        const [x, y] = [-124, 126];
        const [bowl, dough, cane] = lit ? [vivid(pal.accent, 0.66), hex('#ffd860'), hex('#ff6a50')] : [t(hex('#6a5a6a')), t(hex('#7a7060')), t(hex('#6a4a48'))];
        paint(p, box(x - 21, y - 22, 43, 42), ramp(t(hex('#2a2030'))), { sh: 1, hi: 1 });
        for (let j = 0; j < 12; j++) {
            const w = Math.round(15 * Math.sqrt(1 - (j / 13) ** 2));
            for (const e of [-w, w])
                p.rect(x + e, y + 2 + j, 2, 1, bowl);
        }
        p.rect(x - 16, y + 1, 34, 2, bowl);
        p.rect(x - 7, y + 14, 16, 2, bowl);
        const up = m.on && m.pulse > 0.25 ? 4 : 0;
        for (const e of [0, 5])
            p.line(x - 2 + e, y - 4 - up, x + 14 + e * 0.4, y - 17 - up, cane);
        for (let k = 0; k < 4; k++)
            for (let j = 0; j < 7 + up; j++)
                p.set(x - 8 + k * 3 + Math.sin(j * 0.9 + k), y - 6 - up + j, dough);
        for (let i = -13; i < 14; i++)
            p.set(x + i, y - 1 + Math.sin(i * 0.8), dough);
        if (lit)
            glowAt(p, x, y, 38, 32, vivid(pal.accent, 0.66), (dark ? 0.35 : 0.12) + 0.2 * m.pulse);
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
    c.touch.push({ id: 'lanterns', kind: 'flip', x: 170, y: 8, w: 140, h: 104 });
    if (hung)
        c.lights.push({ x: 240, y: 226, rx: 280, ry: 110, col: [255, 90, 60], a: dark ? 0.9 : 0.15 });
    c.live.push(strung(68, 0.72, 3, 190), strung(44, 0.98, 4, 900), strung(12, 1.4, 5, 900));
    // --- life in the street ---
    c.touch.push({ id: 'scooter', kind: 'poke', x: 190, y: 196, w: 100, h: 24 });
    c.live.push((p, m) => {
        for (let k = 0; k < 11; k++) {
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
    moved(c, -112, () => {
        c.touch.push({ id: 'stall', kind: 'poke', x: 24, y: 206, w: 88, h: 56 });
        if (dark)
            c.lights.push({ x: 68, y: 244, rx: 80, ry: 46, col: [255, 214, 140], a: 1 });
        c.live.push((p, m) => {
            const sh = { ambient: dark ? [255, 226, 196] : h.fig, rim: [255, 200, 120], a: 0.5, side: 1 };
            extra(p, 58, 250, { top: '#c8483f', skin: '#eec1a0', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: sh }, m.t, 0.4 * m.energy, m.pace);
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
        });
    });
    // Folding tables out on the road, and supper.
    c.live.push((p, m) => {
        const sh = { ambient: dark ? [250, 210, 184] : h.fig, rim: [255, 180, 110], a: 0.45 };
        extra(p, -184, 256, { top: '#5f9a6a', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'short', arms: 'glass', shade: { ...sh, side: 1 } }, m.t + 1, 0.3 * m.energy, m.pace);
        extra(p, -146, 256, { top: '#8a5ab0', skin: '#eec1a0', hair: '#4a2f22', hairStyle: 'long', arms: 'glass', shade: { ...sh, side: -1 } }, m.t, 0.3 * m.energy, m.pace);
    });
    shadow(near, -165, 266, 34, 0.22);
    for (const e of [-1, 1])
        near.line(-165 + e * 16, 249, -165 - e * 14, 266, hex('#a8a4b0'));
    paint(near, box(-195, 245, 60, 4), ramp('#d8483f'), { sh: 1, hi: 1 });
    for (const [x, col] of [[-182, '#f4efe6'], [-152, '#7ab0d0']]) {
        paint(near, poly([[x - 6, 239], [x + 6, 239], [x + 3, 245], [x - 3, 245]]), ramp(col), { sh: 1, hi: 1 });
        near.rect(x - 4, 238, 9, 1, hex('#e8c060'));
    }
    paint(near, box(-168, 234, 4, 11), ramp('#3f7a4a'), { sh: 1, hi: 1 });
    near.rect(-167, 231, 2, 3, hex('#3f7a4a'));
    for (const x of [-206, -122]) {
        shadow(near, x, 267, 8, 0.2);
        paint(near, poly([[x - 7, 256], [x + 7, 256], [x + 8, 267], [x - 8, 267]]), ramp('#3f86b8'), { sh: 2, hi: 1 });
        near.rect(x - 3, 259, 7, 8, hex('#2c5f86'));
    }
    c.front.push((p, m) => {
        for (const x of [-184, -154])
            steam(p, x, 237, m, 0.35);
    });
    if (time !== 'dawn')
        c.live.push((p, m) => {
            extra(p, 446, 252, { top: '#4f7a9a', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'short', arms: 'glass', shade: { ambient: h.fig, rim: [255, 120, 80], a: 0.5, side: -1 } }, m.t, 0.4 * m.energy, m.pace);
            extra(p, 468, 254, { top: '#e0b04a', skin: '#eec1a0', hair: '#4a2f22', hairStyle: 'long', arms: 'one', shade: { ambient: h.fig, rim: [255, 120, 80], a: 0.5, side: -1 } }, m.t + 1, 0.4 * m.energy, m.pace);
            p.rect(476, 218, 1, 12, t(hex('#c8a070')));
            paint(p, ell(476, 216, 4), ramp(dark ? [255, 90, 50] : t(hex('#d8281e'))), { sh: 1, hi: 1 });
            if (dark)
                glowAt(p, 476, 216, 12, 12, [255, 90, 50], 0.6);
        });
    // The lion's out, two inside it, and a drum for it to dance to.
    c.touch.push({ id: 'lion', kind: 'poke', x: 562, y: 218, w: 84, h: 50 });
    c.live.push((p, m) => {
        const s = m.since('lion');
        const jump = s < 0.8 ? Math.round(18 * Math.sin((s / 0.8) * Math.PI)) : 0;
        const go = m.on ? 0.35 + 0.65 * m.energy : 0.15;
        const x = Math.round(598 + Math.sin((Math.PI * m.roll) / 8) * 12 * go);
        const y = 266;
        const step = Math.floor(m.on ? m.t * 2 : m.clock) % 2;
        const nod = Math.round((m.on ? Math.abs(Math.sin(Math.PI * m.t)) * 7 : 1.5 + Math.sin(m.clock * 1.4)) * go) + jump;
        const shake = Math.round(Math.sin(Math.PI * m.t * 2) * 2 * go);
        const coat = ramp(t(hex('#e8442e')));
        const gold = ramp(t(hex('#f4c030')));
        const fur = t(hex('#fff4e0'));
        shadow(p, x + 8, y + 1, 38, 0.26);
        // Four legs, in fringed trousers.
        for (const [k, a] of [[0, -14], [1, -5], [0, 28], [1, 37]]) {
            const lift = k === step ? Math.round(3 * go) : 0;
            const hop = a < 0 ? jump : 0;
            paint(p, limb([[x + a, y - 14 - hop], [x + a, y - 3 - lift - hop]], [3.6, 3]), gold, { sh: 1, hi: 1 });
            for (const j of [11, 7])
                p.rect(x + a - 4, y - j - lift - hop, 8, 1, fur);
            p.rect(x + a - 4, y - 2 - lift - hop, 8, 3, t(hex('#c8303a')));
        }
        // The cloth down its back, and a tail.
        const back = blob([[x - 12, y - 32 - nod], [x + 8, y - 37 - jump * 0.6], [x + 30, y - 33], [x + 44, y - 24], [x + 43, y - 10], [x + 14, y - 11 - jump * 0.4], [x - 14, y - 12 - jump]]);
        paint(p, back, coat, { sh: 4, hi: 2 });
        for (const [i, j] of inside(back)) {
            const u = (i - x + 14) * 0.45 + (j - y) * 0.16;
            if (mod(u, 5) < 0.9)
                p.set(i, j, gold[mod(Math.floor(u / 5), 2) ? 2 : 3]);
            if (!back.has(i, j + 3))
                p.set(i, j, (i & 1) ? fur : gold[1]);
        }
        paint(p, limb([[x + 43, y - 24], [x + 52, y - 31 - Math.round(4 * m.pulse)], [x + 55, y - 27]], [3, 2.4, 3]), gold, { sh: 1, hi: 1 });
        // The head: horn, brows, great eyes, a jaw that claps on the beat.
        const [hx, hy] = [x - 19 + shake, y - 31 - nod];
        const gape = (m.on ? 2 + Math.round(6 * m.pulse) : 2) + (s < 0.8 ? 4 : 0);
        paint(p, blob([[hx - 15, hy + 7 + gape], [hx + 6, hy + 7 + gape], [hx + 3, hy + 14 + gape], [hx - 12, hy + 14 + gape]]), gold, { sh: 1, hi: 1 });
        p.rect(hx - 13, hy + 6, 18, gape + 2, t(hex('#5a1420')));
        p.rect(hx - 11, hy + 5 + gape, 14, 2, t(hex('#f08a8a')));
        paint(p, blob([[hx - 17, hy + 3], [hx - 14, hy - 10], [hx, hy - 16], [hx + 14, hy - 9], [hx + 15, hy + 5], [hx, hy + 9]]), coat, { sh: 3, hi: 2 });
        for (let i = -16; i <= 15; i += 2)
            p.rect(hx + i, hy + 6 - Math.abs(i) * 0.12, 1, 4, fur);
        paint(p, limb([[hx, hy - 13], [hx + 2, hy - 22]], [3, 1.4]), gold, { sh: 1, hi: 1 });
        for (const e of [-9, 5]) {
            paint(p, ell(hx + e, hy - 3, 4), ramp(t([250, 250, 246])), { sh: 1, hi: 0 });
            const wink = mod(m.clock, 4) < 0.18;
            p.rect(hx + e - 1, hy - (wink ? 2 : 4), 3, wink ? 1 : 3, INK);
            p.rect(hx + e - 5, hy - 11 - (m.pulse > 0.5 ? 1 : 0), 10, 2, fur);
        }
        paint(p, ell(hx - 3, hy + 3, 4, 3), gold, { sh: 1, hi: 1 });
        for (const e of [12, 15])
            paint(p, poly([[hx + e - 4, hy - 9], [hx + e + 3, hy - 15 + (e - 12)], [hx + e + 3, hy - 5]]), gold, { sh: 1, hi: 1 });
        p.rect(hx - 1, hy - 25, 5, 4, fur);
    });
    c.live.push((p, m) => {
        extra(p, 676, 254, { top: '#c8303a', bottom: '#2a2838', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'short', arms: m.dip > 0.4 ? 'up' : 'glass', shade: { ambient: h.fig, rim: [255, 140, 90], a: 0.45, side: -1 } }, m.t, 0.7 * m.energy, m.pace);
        shadow(p, 672, 266, 17, 0.24);
        paint(p, blob([[660, 246], [684, 246], [688, 256], [683, 265], [661, 265], [656, 256]]), ramp(t(hex('#b8262e'))), { sh: 4, hi: 2 });
        paint(p, ell(672, 246 + (m.pulse > 0.6 ? 1 : 0), 13, 3), ramp(t(hex('#f0e2c4'))), { sh: 1, hi: 1 });
        for (let k = 0; k < 6; k++)
            p.rect(659 + k * 5, 250, 2, 2, t(hex('#f0c040')));
    });
    // Close by: steamers stacked up on somebody's counter, and one more lantern, right overhead.
    const { l, r } = c.edge;
    paint(c.close, box(l - 6, B - 26, 88, 32), ramp('#8a4434'), { sh: 0, hi: 2 });
    for (let k = 0; k < 3; k++) {
        paint(c.close, box(l + 8 + k, B - 41 - k * 15, 46 - k * 2, 15), ramp('#d8b070'), { sh: 5, hi: 2 });
        for (let i = 12; i < 52; i += 4)
            c.close.rect(l + i, B - 38 - k * 15, 1, 9, hex('#a87c48'));
    }
    paint(c.close, poly([[l + 12, B - 71], [l + 24, B - 78], [l + 38, B - 78], [l + 50, B - 71]]), ramp('#c89c5c'), { sh: 2, hi: 1 });
    paint(c.close, ell(l + 31, B - 79, 4, 2), ramp('#a87c48'), { sh: 1, hi: 1 });
    const [cx, cy] = [r - 34, T + 40];
    c.close.rect(cx, T, 1, 18, INK);
    const big = ell(cx, cy, 25, 21);
    paint(c.close, big, ramp('#e83a28'), { sh: 10, hi: 3 });
    for (const e of [-0.72, -0.38, 0, 0.38, 0.72])
        for (let j = -19; j < 20; j++)
            c.close.set(cx + e * 25 * Math.sqrt(1 - (j / 21) ** 2), cy + j, hex('#a82420'));
    for (const j of [-23, 18])
        paint(c.close, box(cx - 11, cy + j, 23, 5), ramp('#e8b83a'), { sh: 1, hi: 1 });
    for (let i = -6; i < 7; i += 2)
        c.close.rect(cx + i, cy + 23, 1, 15 + (i % 4 ? 3 : 0), hex('#e8b83a'));
}
export function castle(c) {
    const { bg, fg, near, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'night' ? { sky: ['#0a1236', '#12205a', '#1f357c', '#3a529c'] } : ROSE[time]);
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[160, 286], [330, 286], [34, 290], [534, 290]];
    c.wall = [];
    const sun = time === 'day' ? [392, 40] : time === 'night' ? [60, 44] : [330, 128];
    sky(c, L, T, R - L, 188 - T, { sun, r: 12, hour: h, clouds: 0, arc: { x1: 380, hz: 176, top: 138 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0 : 0.35, to: 160, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 } });
    const WATER = 190;
    const look = CITY[time];
    skyline(bg, c, { base: 188, look: { ...look, wall: look.wall.map((v) => mix(v, look.haze, 0.3)) }, side: h.side, seed: 44, low: 10, high: 32, wide: 12 });
    block(bg, 188, 294, 22, 64, 'flat', look, h.side, 501);
    block(bg, 188, 326, 14, 40, 'spire', look, h.side, 502);
    block(bg, 188, -14, 17, 50, 'step', look, h.side, 503);
    if (dark)
        for (const [k, [x, w, hh]] of [[294, 22, 64], [-14, 17, 33]].entries())
            within(c, (p, m) => facade(p, m, { x, w, base: 188, top: 188 - hh, cols: showLights(pal)[k], seed: k }));
    const tint = dark ? hex('#081028') : mix(hex('#4a7a78'), hex(h.sky[1]), 0.3);
    const still = { y0: WATER, y1: 268, tint, a: dark ? 0.3 : 0.4, squash: 1.9, wob: 3 };
    mirror(bg, c, still);
    distance(c, 0.24);
    const far = painted(bg);
    // The keep, up on its stone foot.
    const flood = c.is('castle', time !== 'day');
    c.touch.push({ id: 'castle', kind: 'flip', x: 110, y: 40, w: 112, h: 130, far: true });
    const own = dark && flood ? [255, 246, 226] : h.amb;
    const white = dye(tones('#a8a4a8', '#cfcac8', '#ebe6e0', '#fffaf0'), own);
    const tile = dye(tones('#2c3a40', '#43555a', '#617478', '#8a9c9c'), dark && flood ? [210, 220, 220] : h.amb);
    const stone = dye(tones('#4c4a4c', '#6c6866', '#8c8680', '#b0a89e'), own);
    const cx = 166;
    /** Its stone foot, from `top` down to the water, `half` wide each way at the top. */
    const foot = (x0, top, half0, flare) => {
        for (let y = top; y < WATER; y++) {
            const half = half0 + (y - top) ** 1.35 * flare;
            for (let i = -Math.round(half); i <= half; i++) {
                const row = Math.floor(y / 5);
                const edge = y % 5 === 0 || mod(i + row * 7 + Math.floor(speck(row, Math.floor((i + 90) / 9), 2) * 4), 9) === 0;
                bg.set(x0 + i, y, tone(stone, 0.55 + (i / half) * h.side * 0.3 + (speck(Math.floor((i + row * 7) / 9), row, 6) - 0.5) * 0.5 - (edge ? 0.35 : 0), x0 + i, y));
            }
        }
    };
    /** Storey on storey from `y` up, each with its roof; returns where the last one ends. */
    const storeys = (x0, y, all) => {
        for (const [half, wall, roof] of all) {
            for (let j = 0; j < wall; j++)
                for (let i = -half; i <= half; i++) {
                    const win = j > wall * 0.35 && j < wall * 0.8 && mod(i, 8) < 4 && Math.abs(i) < half - 2;
                    bg.set(x0 + i, y - j, win ? (mod(i, 2) ? tile[0] : white[1]) : j === 1 || j === wall - 1 ? white[0] : tone(white, 0.62 + (i / half) * h.side * 0.36 + (speck(i, j, half) - 0.5) * 0.16, x0 + i, y - j));
                }
            y -= wall;
            // Eaves that sweep out and turn up at the corners.
            for (let j = 0; j < roof; j++) {
                const w = half + 7 - (j / roof) * 12 + (j < 1 ? 1 : 0);
                for (let i = -Math.round(w); i <= w; i++) {
                    const up = Math.max(0, Math.abs(i) - half - 1) * 0.55;
                    bg.set(x0 + i, y - j - up, tone(tile, (mod(i, 3) === 0 ? 0.7 : 0.42) + (i / w) * h.side * 0.26 - (j === 0 ? 0.35 : 0), x0 + i, y - j));
                }
            }
            // A gable in every other roof.
            if (roof !== 8)
                for (let j = 0; j < 9; j++)
                    for (let i = -9 + j; i <= 9 - j; i++)
                        bg.set(x0 + i, y - j - 2, Math.abs(i) > 7 - j ? tile[1] : white[2]);
            y -= roof - 2;
        }
        return y;
    };
    foot(cx, 138, 40, 0.22);
    const top = storeys(cx, 140, [[36, 15, 9], [30, 12, 9], [24, 11, 8], [18, 10, 8], [12, 10, 11]]);
    for (const e of [-1, 1])
        bg.rect(cx + e * 7, top - 3, 1, 4, hex('#d8b04a'));
    // A turret at the corner of the wall, further round.
    foot(394, 168, 25, 0.24);
    storeys(394, 169, [[22, 12, 8], [14, 10, 8]]);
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
    for (let x = 436; x < R + 20; x += 19)
        leafy(bg, x, 185, 22 + q() * 14, dye(green, h.amb, look.haze, 0.3), h.side, 700 + x, { full: 0.6 });
    for (let j = 184; j < WATER; j++)
        for (let x = L; x < R; x++)
            bg.set(x, j, tone(stone, 0.5 + (speck(Math.floor(x / 6 + (j % 2) * 0.5), Math.floor(j / 3), 3) - 0.5) * 0.7 - (j % 3 === 0 ? 0.2 : 0), x, j));
    if (dark && flood)
        for (const x of [96, 166, 236, 394])
            glowAt(bg, x, 172, 54, 38, [190, 255, 130], 0.3);
    reflect(c, far, still);
    c.liveBg.push((p, m) => {
        if (dark && flood && m.on)
            glowAt(p, cx, 96, 74, 74, [255, 236, 190], 0.16 * m.pulse);
    });
    distance(c, 0.42);
    c.rate = 0.7;
    // Nearer, to the right: a red bridge from a rock with a pine on it over to the gardens.
    const EDGE = 225;
    const was = painted(bg);
    const [BX, HALF] = [500, 66];
    const pine = dye(tones('#12281c', '#1f4028', '#335c34', '#54803f'), h.amb);
    const rocks = dye(tones('#38363a', '#5a5654', '#807a72', '#a8a094'), h.amb);
    const lawn = dye(tones('#2c4a22', '#46702c', '#6a9a3e', '#94bc58'), h.amb);
    const blossom = dye(tones('#a85a7c', '#d0809c', '#eca6ba', '#fbcad6', '#fff0f2'), h.amb);
    const side = (x) => 211 - Math.min(7, Math.max(0, x - 566) * 0.12) + Math.max(0, 566 - x) ** 2 * 0.07 + (rough(x / 9, 3, 91, 2) - 0.5) * 3;
    for (let x = 552; x < R; x++)
        for (let y = Math.round(side(x)); y < EDGE; y++)
            bg.set(x, y, y > 217 ? tone(rocks, rough(x / 5, y / 3, 92) + (y > 222 ? -0.2 : 0.08), x, y) : tone(lawn, rough(x / 7, y / 3, 93) + 0.1, x, y));
    for (let x = 598, k = 0; x < R + 30; x += 34, k++) {
        if (k % 3 === 1)
            leafy(bg, x, 209, 46 + q() * 8, blossom, h.side, 740 + k, { trunk: dye([hex('#5a3f3c')], h.amb)[0] });
        else
            fir(bg, x, 210, 58 + q() * 26, pine, h.side, 760 + k);
    }
    for (const [x, w, hh] of [[426, 17, 13], [442, 9, 7], [412, 8, 6]])
        boulder(bg, x, EDGE - 1, w, hh, rocks, h.side, x);
    const bark = ramp(dye([hex('#6a4a3a')], h.amb)[0]);
    paint(bg, limb([[422, 214], [418, 198], [426, 186], [419, 174]], [3, 2.6, 2.2, 1.4]), bark, { sh: 1, hi: 1, line: false });
    paint(bg, limb([[419, 196], [406, 190]], [1.6, 1]), bark, { sh: 0, hi: 0, line: false });
    for (const [x, y, w] of [[419, 170, 17], [434, 184, 13], [404, 188, 14]])
        for (let j = -6; j <= 3; j++)
            for (let i = -w; i <= w; i++)
                if ((i / w) ** 2 + (j / 6) ** 2 + (rough((x + i) / 3, (y + j) / 2, 94, 2) - 0.5) < 0.95)
                    bg.set(x + i, y + j, tone(pine, 0.62 - j * 0.09 + (i / w) * h.side * 0.14 + (speck(x + i, y + j, 95) - 0.5) * 0.4, x + i, y + j));
    const deck = (x) => 211 - 23 * (1 - ((x - BX) / HALF) ** 2);
    const red = dye(tones('#6a1a1c', '#a42a26', '#d8442e', '#f47a4c'), h.amb);
    const gold = dye([hex('#e8bc4c')], h.amb)[0];
    for (const x of [BX - 38, BX - 13, BX + 13, BX + 38])
        for (let y = Math.round(deck(x)); y < EDGE + 1; y++)
            for (let i = -1; i <= 1; i++)
                bg.set(x + i, y, red[i * h.side > 0 ? 2 : i ? 0 : 1]);
    bg.rect(BX - 40, 216, 80, 2, red[0]);
    for (let x = BX - HALF; x <= BX + HALF; x++) {
        const y = Math.round(deck(x));
        for (const [j, v] of [[0, 3], [1, 2], [2, 1], [3, 1], [4, 0], [-4, 1], [-9, 3], [-8, 1]])
            bg.set(x, y + j, red[v]);
        if (mod(x - BX, 11) < 2)
            for (let j = -12; j < 0; j++)
                bg.set(x, y + j, j < -10 ? gold : red[mod(x - BX, 11) ? 1 : 2]);
    }
    // (All of that, upside down in the water.)
    reflect(c, was, { y0: EDGE, y1: 266, tint, a: 0.42, squash: 1.4, wob: 3 });
    // To the left: lotus, thick near our side.
    const pads = dye(tones('#1f4a34', '#2f6a42', '#4c8c50', '#7ab068'), h.amb);
    const lotus = [];
    for (let k = 0; k < 46; k++) {
        const x = -150 + q() * 210;
        const y = 238 + q() * 24;
        const w = 4 + (y - 232) * 0.2 + q() * 2;
        if (Math.abs(x + 96) < 13 && y > 246)
            continue;
        for (let j = -2; j <= 2; j++)
            for (let i = -Math.round(w); i <= w; i++)
                if ((i / w) ** 2 + (j / 2.4) ** 2 <= 1 && !(j < 0 && Math.abs(i - 1) < 1))
                    bg.set(x + i, y + j, tone(pads, 0.6 - j * 0.12 + (speck(Math.round(x + i), Math.round(y + j), 97) - 0.5) * 0.3, Math.round(x + i), Math.round(y + j)));
        for (let i = -Math.round(w) + 1; i < w; i++)
            bg.set(x + i, y + 3, mix(tint, INK, 0.3), 0.6);
        if (k % 5 === 0)
            lotus.push([Math.round(x), Math.round(y)]);
    }
    for (const [x, y] of lotus) {
        for (const [i, j, v] of [[-3, -3, 2], [3, -3, 2], [-2, -5, 3], [2, -5, 3], [0, -6, 4], [0, -4, 3], [-1, -3, 1], [1, -3, 1]])
            bg.rect(x + i - 1, y + j, 2, 3, blossom[v]);
        bg.rect(x - 1, y - 3, 2, 1, gold);
    }
    const shut = (x, y) => x > 392 && y < EDGE + 2;
    c.liveBg.push((p, m) => {
        ripples(p, L, R - L, WATER, 268, m, mix(hex(h.sky[h.sky.length - 1]), [255, 255, 255], 0.35), null, (x, y) => !shut(x, y) && !(x < 70 && y > 234));
        // Rings spread on the beat, here and there.
        for (let k = 0; k < 4; k++) {
            const n = Math.floor(m.roll / 2 + k * 0.25);
            const a = mod(m.roll / 2 + k * 0.25, 1);
            const x = Math.max(L, -120) + speck(n, k, 5) * Math.min(R - L, 740);
            const yy = 204 + speck(n, k, 6) * 44;
            if (shut(x - 24, yy - 8) || shut(x + 24, yy - 8))
                continue;
            for (let g = 0; g < 40; g++)
                p.set(x + Math.cos(g * 0.157) * a * 24, yy + Math.sin(g * 0.157) * a * 7, [230, 240, 255], 0.55 * (1 - a) * (0.4 + 0.6 * m.energy + (m.on ? 0 : 0.3)));
        }
        // Over the bridge, under paper umbrellas.
        for (let k = 0; k < 4; k++) {
            const a = mod(m.clock * (0.014 + k * 0.003) * (k % 2 ? 1 : -1) + k * 0.29, 1);
            const x = Math.round(BX - HALF + 6 + a * (HALF * 2 - 12));
            const y = Math.round(deck(x));
            folk(p, x, y, 16, k + 4, 1 + (Math.floor(m.clock * 2.6 + k) % 2), t);
            if (k % 2)
                for (let i = -7; i <= 7; i++)
                    p.rect(x + i, y - 21 + Math.abs(i) * 0.5, 1, 2, t(i % 3 ? [pal.accent, hex('#e8bc4c')][k >> 1] : [250, 240, 226]));
            for (let i = -7; i <= 7; i++) {
                const j = Math.round(deck(x + i));
                p.set(x + i, j - 9, red[3]);
                p.set(x + i, j - 8, red[1]);
                p.set(x + i, j - 4, red[1]);
            }
        }
        // Paper boats with a candle each, drifting by; koi when you touch the water.
        if (dark)
            for (let k = 0; k < 9; k++) {
                const x = L + mod(k * 97 + m.clock * (2.4 + (k % 3)), R - L + 30) - 15;
                const yy = 232 + ((k * 29) % 24) + Math.sin(m.clock + k) * 0.8;
                p.rect(x - 3, yy, 7, 2, [200, 120, 70]);
                p.rect(x - 2, yy - 5, 5, 5, [255, 214, 140]);
                glowAt(p, x, yy - 2, 14, 10, [255, 180, 90], 0.5 + 0.2 * m.pulse);
                p.rect(x - 1, yy + 3, 3, 5, [255, 190, 100], 0.35);
            }
        const s = m.since('koi');
        for (let k = 0; k < 5; k++) {
            const a = m.clock * (0.3 + k * 0.05) + k * 1.3;
            const close = s < 5 ? Math.min(1, s, 5 - s) : 0;
            const x = 330 + Math.cos(a) * (60 - close * 34);
            const yy = 242 + Math.sin(a) * (12 - close * 5);
            const d = Math.sin(a) > 0 ? -1 : 1;
            for (let i = 0; i < 15; i++)
                p.rect(x - d * i, yy + Math.sin(i * 0.5 + m.clock * 6) * 0.9 - (i > 1 && i < 8 ? 1 : 0), 1, i > 1 && i < 8 ? 4 : i < 11 ? 2 : 3, i % 6 < 3 ? t(hex('#f0703a')) : t([250, 244, 236]), 0.85);
        }
        // An egret among the lotus, very still; disturbed, it stabs at something.
        const e = m.since('egret');
        const dip = e < 0.5 ? Math.sin((e / 0.5) * Math.PI) : mod(m.clock, 19) < 0.5 ? Math.sin(mod(m.clock, 19) * 2 * Math.PI) : 0;
        const plume = ramp(t(hex('#f6f4ee')));
        const [ex, ey] = [-96, 256];
        for (const i of [-2, 2])
            p.rect(ex + i, ey - 13, 1, 13, t(hex('#3a3634')));
        p.rect(ex - 5, ey, 11, 1, [236, 244, 250], 0.6);
        paint(p, blob([[ex - 12, ey - 13], [ex - 4, ey - 21], [ex + 6, ey - 21], [ex + 7, ey - 14], [ex, ey - 11]]), plume, { sh: 2, hi: 1 });
        const [hx, hy] = [ex + 8 + dip * 9, ey - 35 + dip * 28 + (m.pulse > 0.6 ? 1 : 0)];
        paint(p, limb([[ex + 5, ey - 18], [ex + 11 + dip * 2, ey - 25 + dip * 10], [hx - 2, hy + 3], [hx, hy]], [2.2, 1.6, 1.4, 2]), plume, { sh: 1, hi: 0 });
        p.rect(hx + 2, hy, 7, 1, t(hex('#e0a83a')));
        p.set(hx + 1, hy - 1, INK);
    });
    c.touch.push({ id: 'koi', kind: 'poke', x: 270, y: 226, w: 120, h: 36, far: true }, { id: 'egret', kind: 'poke', x: -112, y: 216, w: 36, h: 42, far: true });
    // Our bank: a gravel walk behind a kerb of stones.
    const bank = (x) => 262 + 2 * Math.sin(x * 0.03);
    soil(fg, c, { y0: bank, cols: tones('#6a5f58', '#847870', '#9e9288', '#b8aca0', '#d2c8bc'), horizon: 200, seed: 84, grit: 0.02 });
    for (let x = L; x < R; x += 11)
        boulder(fg, x + (speck(x, 1) - 0.5) * 4, bank(x) + 4, 6 + speck(x, 2) * 2, 6 + speck(x, 3) * 3, tones('#4a4648', '#6a6464', '#8c8480', '#b0a8a0', '#d0c8be'), h.side, Math.round(x) + 900);
    laid(c, 193, bank);
    // A stone lamp, somebody stopping by it.
    moved(c, 6, () => {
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
        c.live.push((p, m) => {
            if (time === 'night')
                return;
            extra(p, 440, 282, { top: hexOf(pal.accent), bottom: '#5a4a6a', skin: '#eec1a0', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side } }, m.t, 0.3 * m.energy, m.pace);
        });
    });
    // The cherry, over to the left, and a party under it.
    const bloom = tones('#a85a7c', '#d0809c', '#eca6ba', '#fbcad6', '#fff0f2');
    moved(c, -168, () => {
        const wood = ramp('#5a3f3c');
        paint(fg, limb([[14, 296], [22, 250], [44, 196], [74, 160]], [11, 8, 5, 2.5]), wood, { sh: 4, hi: 1 });
        paint(fg, limb([[30, 226], [6, 176], [-10, 150]], [5, 3.4, 2]), wood, { sh: 2, hi: 1 });
        paint(fg, limb([[42, 200], [82, 184], [116, 180]], [3.4, 2.2, 1]), wood, { sh: 1, hi: 1 });
        for (const [x, yy, s] of [[-12, 168, 70], [36, 150, 66], [80, 172, 48], [112, 188, 30], [60, 190, 34]])
            leafy(fg, x, yy + s * 0.5, s, bloom, h.side, 800 + x, { trunk: hex('#5a3f3c'), tall: 0.5 });
    });
    const party = c.is('party', dark);
    const hangs = [[-126, 206], [-96, 204], [-62, 204]];
    c.touch.push({ id: 'party', kind: 'flip', x: -136, y: 188, w: 84, h: 36 });
    if (party)
        c.lights.push({ x: -84, y: 262, rx: 110, ry: 56, col: [255, 160, 130], a: dark ? 1 : 0.12 });
    c.live.push((p, m) => {
        for (const [k, [x, y]] of hangs.entries()) {
            const sway = Math.round(m.on ? swing(m.t + k, 2) * 1.6 : Math.sin(m.clock + k));
            p.line(x, y - 16, x + sway, y - 6, t(INK));
            const s = ell(x + sway, y + 1, 5, 7);
            paint(p, s, ramp(party ? (k === 1 ? [255, 236, 200] : [255, 150, 160]) : t(hex(k === 1 ? '#f0e8dc' : '#e08a9c'))), { sh: 2, hi: 1 });
            for (const j of [-3, 1, 5])
                p.rect(x + sway - 4, y + j, 9, 1, party ? [240, 120, 120] : t(hex('#b8687c')), 0.5);
            if (party)
                glowAt(p, x + sway, y, 24, 22, [255, 170, 140], (dark ? 0.5 : 0.2) + 0.2 * m.pulse);
        }
    });
    flat(fg, poly([[-124, 272], [-34, 272], [-24, 292], [-136, 292]]), hex('#3f78b8'));
    for (let y = 273; y < 292; y += 6)
        fg.rect(-126 - (y - 272) * 0.6, y, 94 + (y - 272) * 1.1, 1, hex('#5c94d0'));
    c.live.push((p, m) => {
        const sh = { ambient: party && dark ? [246, 206, 200] : h.fig, rim: party && dark ? [255, 190, 160] : h.rim, a: 0.45 };
        extra(p, -102, 284, { top: '#e8a040', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'short', arms: m.energy > 0.55 ? 'one' : 'glass', shade: { ...sh, side: 1 } }, m.t, 0.4 * m.energy, m.pace);
        extra(p, -56, 284, { top: '#5a8ab8', skin: '#eec1a0', hair: '#4a2f22', hairStyle: 'long', arms: 'glass', shade: { ...sh, side: -1 } }, m.t + 1, 0.4 * m.energy, m.pace);
    });
    paint(near, box(-108, 273, 58, 5), ramp('#8a4a34'), { sh: 1, hi: 1 });
    for (const x of [-105, -56])
        paint(near, box(x, 278, 4, 9), ramp('#6a3628'), { sh: 1, hi: 0 });
    // Rice balls, three-coloured dumplings, a bottle.
    paint(near, box(-100, 268, 18, 6), ramp('#2a2030'), { sh: 1, hi: 1 });
    for (let k = 0; k < 3; k++)
        paint(near, poly([[-98 + k * 5, 270], [-96 + k * 5, 265], [-94 + k * 5, 270]]), ramp('#f6f2ea'), { sh: 1, hi: 0, line: false });
    for (let k = 0; k < 3; k++)
        for (const [j, col] of ['#f0a0b4', '#f6f2ea', '#8ab86a'].entries())
            near.rect(-75 + k * 4, 263 + j * 3, 3, 3, hex(col));
    paint(near, box(-60, 262, 5, 11), ramp('#e8e4dc'), { sh: 1, hi: 1 });
    near.rect(-59, 259, 3, 3, hex('#c8303a'));
    // Tea, to the right: a bench in red cloth under a great paper umbrella.
    moved(c, 46, () => {
        const open = c.is('umbrella');
        const [UX, UY] = [612, 194];
        c.touch.push({ id: 'umbrella', kind: 'flip', x: UX - 50, y: UY - 8, w: 100, h: 34 });
        c.live.push((p, m) => {
            extra(p, 632, 278, { top: '#6a5aa8', bottom: '#6a5aa8', skin: '#eec1a0', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side } }, m.t, 0.25 * m.energy, m.pace);
        });
        paint(near, limb([[UX, 280], [UX, UY]], [1.8, 1.4]), ramp('#4a3230'), { sh: 1 });
        const paper = tones('#8a1c28', '#b82c34', '#dc4844', '#f07060', '#ffa08a');
        if (open)
            for (let i = -48; i <= 48; i++) {
                const u = i / 48;
                const y0 = UY - 2 + 19 * Math.abs(u) ** 1.25;
                const y1 = UY + 21 + Math.abs(u) * 2 - 3 * Math.abs(Math.sin(u * Math.PI * 4));
                for (let y = Math.round(y0); y < y1; y++) {
                    const v = (y - UY) / 22;
                    const rib = Math.abs(mod(u / Math.max(0.2, v + 0.12) * 4, 1) - 0.5) < 0.09;
                    near.set(UX + i, y, v > 0.62 && v < 0.76 ? hex('#f6ead8') : tone(paper, 0.66 + u * h.side * 0.3 - (rib ? 0.24 : 0) + (y < y0 + 1.5 ? 0.24 : 0) - v * 0.1, UX + i, y));
                }
            }
        else
            paint(near, poly([[UX, UY - 6], [UX + 5, UY + 6], [UX + 4, UY + 46], [UX - 4, UY + 46], [UX - 5, UY + 6]]), paper, { sh: 2, hi: 1 });
        paint(near, ell(UX, UY - 4, 3, 2), ramp('#3a2a2c'), { sh: 1, hi: 1 });
        shadow(near, 622, 284, 40, 0.2);
        for (const x of [588, 652])
            paint(near, box(x, 274, 4, 11), ramp('#5a3a30'), { sh: 1, hi: 0 });
        paint(near, box(582, 266, 80, 6), ramp('#d83a3a'), { sh: 1, hi: 2 });
        for (let x = 583; x < 661; x++)
            for (let j = 0; j < 5 + (x % 9 < 4 ? 1 : 0); j++)
                near.set(x, 272 + j, ramp('#d83a3a')[j > 3 ? 0 : 1]);
        // The kettle, a cup, sweets on a plate.
        paint(near, blob([[586, 265], [588, 256], [598, 256], [600, 265]]), ramp('#3a3a46'), { sh: 2, hi: 1 });
        near.line(588, 255, 592, 250, INK);
        near.line(592, 250, 597, 255, INK);
        near.line(600, 260, 604, 257, INK);
        paint(near, box(606, 260, 6, 6), ramp('#7aa080'), { sh: 1, hi: 1 });
        near.rect(644, 264, 12, 2, hex('#e8e2d8'));
        for (const [k, col] of ['#f0a0b4', '#8ab86a', '#f6f2ea'].entries())
            paint(near, ell(647 + k * 3, 262, 2), ramp(col), { sh: 1, hi: 0, line: false });
        c.front.push((p, m) => steam(p, 604, 256, m, 0.35));
    });
    c.front.push((p, m) => {
        for (let k = 0; k < 34; k++) {
            const yy = 130 + mod(k * 31.7 + m.clock * (9 + (k % 4) * 3) + m.ran.energy * 5, B - 130);
            const x = L + mod(k * 57.3 + m.clock * 7, R - L) + Math.sin(m.clock * 1.4 + k) * 7;
            p.rect(x, yy, Math.floor(m.clock * 4 + k) % 2 ? 2 : 1, 1, t(k % 3 ? hex('#f8c4d2') : hex('#fff0f2')));
        }
    });
    // Close by: azaleas, and another cherry reaching in over our heads.
    const { l, r } = c.edge;
    for (const [x, s] of [[l + 62, 40], [l + 18, 62]])
        leafy(c.close, x, B + s * 0.35, s * 1.2, tones('#1c3a24', '#2e5a34', '#4a7c44', '#74a05a'), h.side, 870 + s, { full: 0.8 });
    for (let k = 0; k < 13; k++) {
        const x = l + 2 + q() * 66;
        const y = B - 4 - q() * (46 - Math.max(0, x - l - 30) * 0.7);
        paint(c.close, ell(Math.round(x), Math.round(y), 3, 2), ramp('#e85a94'), { sh: 1, hi: 1, line: false });
        c.close.rect(x, y, 1, 1, hex('#fff0b0'));
    }
    const boughs = [[[r + 20, T + 2], [r - 34, T + 22], [r - 98, T + 18]], [[r - 24, T + 18], [r - 50, T + 42], [r - 72, T + 50]]];
    for (const pts of boughs)
        paint(c.close, limb(pts, [4, 2.4, 0.8]), ramp('#5a3f3c'), { sh: 1, hi: 1, line: false });
    for (let k = 0; k < 90; k++) {
        const pts = boughs[k % 5 < 3 ? 0 : 1];
        const [a, b] = q() > 0.5 ? [pts[0], pts[1]] : [pts[1], pts[2]];
        const u = q();
        const x = Math.round(a[0] + (b[0] - a[0]) * u + (q() - 0.5) * 18);
        const y = Math.round(a[1] + (b[1] - a[1]) * u + (q() - 0.45) * 18);
        for (const [i, j] of [[-2, 0], [2, 0], [0, -2], [-1, 2], [1, 2]])
            c.close.rect(x + i - 1, y + j - 1, 2, 2, bloom[1 + (k % 4)]);
        c.close.rect(x, y, 1, 1, hex('#c8506a'));
    }
}
const hexOf = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
