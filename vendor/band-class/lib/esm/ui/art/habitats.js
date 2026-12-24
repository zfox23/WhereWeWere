/**
 * Band Class art — worlds that were built, from the inside: a ring that goes
 * up at both ends and meets overhead, a cylinder with country all the way
 * round, and the garden deck of a ship that's been going for generations.
 */
import { hex, mix, rng } from '../pixel';
import { bayer, noise, rough, screen, speck, tone, vivid } from './canvas';
import { deep, twinkle } from './future';
import { bar } from './lights';
import { along, boulder, clouds, dye, leafy, range, sea, soil, tinter, tones, tuft } from './land';
import { birds, daylight, isDark, ripples, sky } from './scenery';
import { INK, blob, box, distance, ell, extra, floor3d, glint, glowAt, growing, limb, mod, paint, poly, ramp, shadow, stands, within } from './stage';
const { abs, atan2, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math;
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v) => clamp(v) ** 2 * (3 - 2 * clamp(v));
// --- the ring ------------------------------------------------------------------------------------
/** The arch: the middle of the ribbon goes round this; it's wide where it comes down near us, and a thread overhead. */
const ARCH = { x: 246, y: 186, rx: 204, ry: 158 };
/** Half its width (as a part of the way out from the middle) at an angle: 0 the right foot, PI the left. */
const halfAt = (a) => {
    const u = a / PI;
    return 0.044 + 0.14 * max(0, 1 - u / 0.42) ** 1.7 + 0.24 * max(0, (u - 0.54) / 0.46) ** 1.7;
};
const ARCS = 720;
/** How far along the ring each angle is, in widths of it, so that its lands aren't stretched. */
const ALONG = (() => {
    const out = new Float32Array(ARCS + 1);
    for (let i = 1; i <= ARCS; i++) {
        const a = (i / ARCS) * PI;
        out[i] = out[i - 1] + ((PI / ARCS) * hypot(ARCH.rx * sin(a), ARCH.ry * cos(a))) / (halfAt(a) * (ARCH.rx * abs(cos(a)) + ARCH.ry * abs(sin(a))));
    }
    return out;
})();
const alongAt = (a) => ALONG[max(0, min(ARCS, round((a / PI) * ARCS)))];
/** How much daylight there is at an angle: the shadow squares lay night along it in bands. `at`: how far they've gone round. */
const dayAt = (a, at) => ease((cos(a * 6.2 + at) + 0.62) * 2.6);
const onArch = (a, v) => {
    const q = 1 + v * halfAt(a);
    return [ARCH.x + cos(a) * ARCH.rx * q, ARCH.y - sin(a) * ARCH.ry * q];
};
export function ringworld(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, {
        dawn: { sky: ['#2c3a78', '#5c5c9e', '#a67cae', '#e8a4a4', '#ffd0a4', '#ffecc4'] },
        day: { sky: ['#1e5cb8', '#3c86d6', '#74b4ec', '#b0daf4', '#e0f2f4'] },
        dusk: { sky: ['#1c2058', '#3e2f78', '#7c4488', '#cc6480', '#f89a70', '#ffd08c'] },
        night: { sky: ['#03061a', '#080e2c', '#101c46', '#1e3260', '#345078'], amb: [104, 120, 162], fig: [188, 196, 230], rim: [200, 220, 255] },
    }[time]);
    const dark = isDark(time);
    const night = time === 'night';
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[150, 286], [340, 288], [64, 290], [410, 290]];
    c.wall = [];
    c.gear = [304, 284];
    const HZ = 178;
    sky(c, L, T, R - L, HZ + 12 - T, { r: 12, hour: h, clouds: 0, stars: 1.7, arc: { x0: 116, x1: 372, hz: HZ, top: 104 } });
    c.heaven.moonless = true;
    const at = (v, far, haze = air) => dye(v, h.amb, haze, far);
    const air = mix(hex(h.sky[h.sky.length - 1]), hex(h.sky[h.sky.length - 2]), 0.4);
    // The squares that make the night, strung across the sky inside the ring: now one's over the sun.
    const SQUARE = { y: 74, every: 58 };
    const square = (x) => SQUARE.y - 12 + ((x - 240) / 190) ** 2 * 30;
    if (night) {
        const lit = mix(hex('#ffe6b0'), [255, 255, 255], 0.3);
        for (let j = -40; j <= 40; j++)
            for (let i = -70; i <= 70; i++) {
                const v = max(0, 1 - hypot(i / 70, j / 40)) ** 2.2;
                if (v > bayer(i + 200, j + 200) * 0.5)
                    bg.set(240 + i, SQUARE.y - 12 + j, mix(hex(h.sky[1]), lit, 0.4), v * 0.55);
            }
        bg.rect(224, SQUARE.y - 23, 33, 23, lit);
        bg.rect(225, SQUARE.y - 22, 31, 21, [4, 5, 16]);
    }
    for (let k = -5; k <= 5; k++) {
        if (night && k === 0)
            continue;
        const x = 240 + k * SQUARE.every;
        const w = 13 - abs(k) * 0.8;
        const y = square(x);
        const lean = k * 0.5;
        for (let j = 0; j < 9; j++)
            for (let i = 0; i < w; i++)
                bg.set(x - w / 2 + i + lean * (j / 9), y + j + i * k * 0.05, j === 0 || (k < 0 ? i > w - 2 : i < 1) ? mix(hex(h.sky[1]), [255, 244, 214], 0.6) : [16, 18, 40], night ? 0.95 : 0.6);
        if (k < 5)
            for (let i = w; i < SQUARE.every; i += 2)
                bg.set(x + i - w / 2, square(x + i) + 4, [220, 226, 255], night ? 0.35 : 0.2);
    }
    clouds(c, { cols: { dawn: ['#8a7aac', '#d49ab4', '#ffdcc0'], day: ['#9cb6d2', '#dfeaf2', '#ffffff'], dusk: ['#5a3a7c', '#b85c84', '#ffb47e'], night: ['#0c1434', '#18244c', '#2c3f6c'] }[time], cover: night ? 0.02 : 0.24, to: 150, low: time === 'dawn' || time === 'dusk', size: 88, seed: 311 });
    // --- the ring itself, up one side of the sky and down the other ---
    const turn = { dawn: 1.5, day: 3.4, dusk: 5.1, night: 0.6 }[time];
    const LAND = tones('#24502e', '#3a7038', '#5e9444', '#8eb85c', '#c4cc84', '#e8dca8');
    const SEA = tones('#123c74', '#1c5896', '#2e7cb8', '#58a6d2');
    const NIGHT = tones('#0a1030', '#101a40', '#182650', '#22345e');
    const behind = hex(h.sky[1]);
    /** 0..1: how wet, how cloudy. */
    const lie = (u, v) => rough(u * 0.62 + 4, v * 0.9 + 7, 321, 5);
    for (let y = 0; y < HZ + 10; y++)
        for (let x = max(L, ARCH.x - 300); x < min(R, ARCH.x + 260); x++) {
            const [dx, dy] = [(x - ARCH.x) / ARCH.rx, (ARCH.y - y) / ARCH.ry];
            if (dy < 0)
                continue;
            const a = atan2(dy, dx);
            const q = hypot(dx, dy);
            const half = halfAt(a);
            const v = (q - 1) / half;
            if (abs(v) > 1.05)
                continue;
            const u = alongAt(a) * 0.9;
            const day = dayAt(a, turn);
            const land = lie(u, v);
            const wet = land < 0.5;
            const relief = (lie(u + 0.05, v) - lie(u - 0.05, v)) * 3;
            const cloud = rough(u * 0.8 + v * 0.7 + 30, v * 1.6 + u * 0.2, 325, 4);
            let col = wet ? tone(SEA, (land - 0.3) * 4.4, x, y) : tone(LAND, 0.12 + (land - 0.5) * 3.4 + relief, x, y);
            if (land > 0.7)
                col = [240, 244, 250];
            if (cloud > 0.55)
                col = mix(col, [255, 255, 255], min(0.92, (cloud - 0.55) * 7));
            col = mix(cloud > 0.57 ? tone(NIGHT, 0.8, x, y) : tone(NIGHT, wet ? 0.1 : 0.45 + relief, x, y), col, floor(day * 5 + bayer(x, y)) / 5);
            // Its rims are walls, a thousand miles high.
            if (abs(v) > 0.86)
                col = mix(col, v > 0 ? [150, 168, 200] : [236, 240, 250], 0.55 + 0.35 * day);
            // What air there is between: none overhead, more and more toward the foot.
            const low = clamp((y - 86) / (HZ - 80));
            const veil = clamp({ dawn: 0.3, day: 0.4, dusk: 0.26, night: 0.04 }[time] * (1 - low) + low ** 1.7 * (night ? 0.85 : 0.96));
            bg.set(x, y, mix(col, mix(behind, air, low ** 0.7), veil), abs(v) > 1 ? 0.5 : 1);
        }
    // Its towns: seen best where it's night there.
    const towns = Array.from({ length: 420 }, (_, k) => {
        const a = 0.12 + speck(k, 1, 331) * (PI - 0.3);
        const v = (speck(floor(k / 5), 2, 331) - 0.5) * 1.5 + (speck(k, 3, 331) - 0.5) * 0.3;
        const near = speck(floor(k / 5), 4, 331) * (PI - 0.3) + 0.12 + (speck(k, 5, 331) - 0.5) * 0.05;
        const [x, y] = onArch(k % 3 ? near : a, v);
        return { a: k % 3 ? near : a, x, y, dim: 1 - dayAt(k % 3 ? near : a, turn), land: lie(alongAt(k % 3 ? near : a) * 0.9, v) > 0.49, k };
    }).filter((w) => w.land && w.y < 164 && abs(w.y - 0) > 0 && w.dim > 0.3);
    c.touch.push({ id: 'arch', kind: 'poke', x: 130, y: 10, w: 230, h: 46, far: true });
    within(c, (p, m) => {
        // From the bass at one foot, over the top, to the highs at the other; and on the beat a light sets off along it.
        const s = m.since('arch');
        for (const w of towns) {
            if (w.x < c.from || w.x > c.to)
                continue;
            const u = 1 - w.a / PI;
            const v = m.on ? bar(m, floor(u * 12), 12) : 0.35 + 0.1 * sin(m.clock + w.k);
            const b = w.dim * (0.3 + 0.7 * v) * (night ? 1 : 0.75);
            const col = mix([255, 206, 120], w.k % 4 === 0 ? [150, 226, 255] : [255, 240, 200], 0.6);
            p.set(w.x, w.y, col, b);
            if (w.k % 4 === 0)
                glowAt(p, w.x, w.y, 5, 5, col, b * v);
        }
        const spark = (u, k) => {
            const [x, y] = onArch((1 - u) * PI * 0.94 + 0.08, -0.96);
            glowAt(p, x, y, 9, 9, [200, 236, 255], k);
            p.set(x, y, [255, 255, 255], k);
        };
        if (s < 5)
            spark(s / 5, 1);
        for (let k = 0; k < 3; k++) {
            const u = mod(m.roll / 32 + k / 3, 1);
            spark(u, sin(u * PI) ** 0.6 * (0.3 + 0.6 * m.energy));
        }
    });
    if (time !== 'day')
        within(c, (p, m) => twinkle(p, m, { from: c.from, to: c.to, y0: T + 4, y1: 110, n: night ? 70 : 24, seed: 335, span: [L, R], at: (x, y) => abs((hypot((x - ARCH.x) / ARCH.rx, (ARCH.y - y) / ARCH.ry) - 1) / halfAt(clamp(atan2(ARCH.y - y, x - ARCH.x) / PI) * PI)) > 1.2 }));
    distance(c, 0.025);
    // --- the country, tipping up at both ends into it ---
    const lift = (x) => 25 * clamp(1 - abs(x - 58) / 150) ** 1.6 + 14 * clamp(1 - abs(x - 440) / 110) ** 1.6;
    const PEAK = tones('#3a4c74', '#566a90', '#7c90ae', '#b0bece');
    range(bg, c, { top: (x) => HZ - 4 - lift(x) - 16 * noise(x / 44, 2, 341) - 5 * noise(x / 13, 3, 341), to: HZ + 14, cols: at(PEAK, 0.62), side: h.side, seed: 342, relief: 1.6, haze: air, mist: 0.9, snow: (x) => HZ - 22 - lift(x) * 0.8, snowCols: at(tones('#a0aed0', '#c8d4e6', '#eef2f8', '#ffffff'), 0.5) });
    distance(c, 0.04);
    const deepSea = night ? hex('#142a54') : mix(hex('#2a6ca4'), hex(h.sky[1]), 0.35);
    const farSea = mix(air, deepSea, 0.22);
    sea(bg, c, { y0: HZ + 2, y1: 206, far: farSea, near: deepSea, seed: 345, rough: 0.7 });
    const cape = (x) => HZ + 5 - 9 * clamp(1 - abs(x - 330) / 90) - 13 * clamp(1 - abs(x + 30) / 120) - 6 * noise(x / 24, 1, 346) + 13 * clamp((abs(x - 150) - 30) / 60) * 0;
    for (const [a, b] of [[-240, 96], [262, 420], [500, 1000]])
        range(bg, c, { top: (x) => cape(x) + 10 * clamp(1 - (x - a) / 30) + 10 * clamp(1 - (b - x) / 30), to: (x) => HZ + 10 + 2 * sin(x / 17), from: max(L, a), till: min(R, b), cols: at(tones('#234a34', '#37683c', '#578a48', '#8cb462'), 0.4), side: h.side, seed: 347, relief: 1.4 });
    // A city by the water: white, and light as shells.
    const pearl = at(tones('#7e8cac', '#aab8cc', '#d6dee6', '#fbfaf2'), 0.26);
    const city = [];
    for (const [x, w, hh] of [[278, 3, 18], [286, 4, 30], [296, 3, 24], [304, 6, 46], [315, 4, 33], [324, 5, 58], [335, 4, 40], [344, 6, 28], [354, 3, 35], [363, 4, 20], [374, 3, 13], [-52, 4, 24], [-40, 5, 38], [-28, 3, 27], [-16, 4, 18], [560, 4, 26], [572, 5, 36], [583, 3, 20]]) {
        const base = round(cape(x) + 5);
        city.push({ x, top: base - hh, base, w });
        for (let j = 0; j < hh; j++) {
            const v = j / hh;
            const half = w * (0.35 + 0.65 * sin(PI * (0.18 + 0.62 * v)));
            for (let i = -round(half); i <= half; i++)
                bg.set(x + i, base - hh + j, (j % 4 === 3 && abs(i) < half) ? mix(pearl[1], dark ? [255, 214, 140] : [140, 180, 214], 0.6) : tone(pearl, 0.5 + (i / max(1, half)) * h.side * 0.4, x + i, j));
        }
        bg.rect(x, base - hh - 5, 1, 5, pearl[3]);
    }
    within(c, (p, m) => {
        ripples(p, L, R - L, HZ + 4, 204, m, mix(farSea, [255, 255, 255], 0.3), glint(c, h.sun));
        // The city's towers hum with the middle of the song, each a bar of it.
        for (const [k, w] of city.entries()) {
            if (w.x < c.from - 8 || w.x > c.to + 8)
                continue;
            const v = m.on ? bar(m, 3 + (k % 5), 11) : 0.3;
            const col = vivid(k % 3 ? hex('#ffc878') : pal.accent, 0.72);
            for (let j = 0; j < (w.base - w.top) * v; j += 2)
                p.set(w.x, w.base - j, col, dark ? 0.95 : 0.55);
            if (dark)
                glowAt(p, w.x, w.base - ((w.base - w.top) * v) / 2, 7, 12, col, 0.25 + 0.4 * v);
            p.set(w.x, w.top - 5, [255, 250, 230], 0.5 + 0.5 * m.pulse);
        }
        for (const [k, y, sp] of [[0, 194, 2.4], [1, 200, -3.2]]) {
            const x = c.L + mod(k * 300 + 200 + m.clock * sp, c.R - c.L);
            p.line(x - 4, y + 1, x + 4, y + 1, t(hex('#7a4a3a')));
            paint(p, poly([[x, y], [x + (sp > 0 ? 5 : -5), y - 1], [x, y - 9]]), ramp(t(k ? pal.primary : hex('#fbf4e8'))), { sh: 1, hi: 0, line: false });
        }
    });
    distance(c, 0.08);
    // --- downs, with a river coming through them ---
    const GRASS = tones('#1e4228', '#30622e', '#4c863a', '#78ac4c', '#aed070');
    const down = (x) => 200 - 10 * clamp(1 - abs(x - 20) / 150) - 13 * clamp(1 - abs(x - 500) / 170) - 4 * noise(x / 34, 4, 351);
    range(bg, c, { top: down, to: 236, cols: at(GRASS, 0.2), side: h.side, seed: 352, relief: 0.9, sx: 26, sy: 16 });
    const wood = at(tones('#143422', '#22502c', '#387038', '#5e964a', '#92bc64'), 0.18);
    for (let k = 0; k < 90; k++) {
        const x = L + speck(k, 1, 353) * (R - L);
        const y = down(x) + 3 + speck(k, 2, 353) * 14;
        if (abs(x - 190) < 60)
            continue;
        leafy(bg, x, y, 9 + speck(k, 3, 353) * 7, wood, h.side, 354 + k, { full: 0.8 });
    }
    // Fields, in strips.
    for (let k = 0; k < 9; k++) {
        const x0 = [30, 60, 92, 402, 430, 462, 520, 556, -70][k];
        const f = at([hex(['#d8c05a', '#9cc05a', '#c88a5a', '#e8d880', '#7cae52', '#caa4d8', '#e0c868', '#90b858', '#d8a8c0'][k])], 0.16)[0];
        for (let j = 0; j < 12; j++)
            for (let i = 0; i < 25; i++)
                bg.set(x0 + i + j * 0.9, down(x0 + i) + 5 + j, mix(f, wood[1], (i + (j >> 1)) % 4 === 0 ? 0.35 : speck(i, j, k) * 0.12));
    }
    const course = along([[196, 0], [204, 0.12], [170, 0.3], [150, 0.48], [186, 0.7], [250, 1], [250, 2]].map(([x, v]) => [v, x]));
    const inRiver = (x, y) => {
        const v = (y - 198) / 40;
        return v > 0 && abs(x - course(v)) < 3 + v * v * 40;
    };
    const river = mix(night ? hex('#3a5c94') : hex(h.sky[2]), air, 0.2);
    for (let y = 198; y < 240; y++)
        for (let x = 60; x < 340; x++)
            if (inRiver(x, y))
                bg.set(x, y, inRiver(x - 2, y) && inRiver(x + 2, y) ? tone([mix(river, deepSea, 0.6), mix(river, deepSea, 0.25), river, mix(river, [255, 255, 255], 0.35)], 0.5 + (noise(x / 9, y / 1.5, 355) - 0.5) * 1.4, x, y) : wood[0]);
    within(c, (p, m) => {
        // Glints on the river: the highs.
        for (let k = 0; k < 26; k++) {
            const v = mod(speck(k, 1, 356) + m.clock * 0.03, 1);
            const x = course(v) + (speck(k, 2, 356) - 0.5) * (3 + v * v * 40);
            const b = m.on ? m.highs * (mod(k + m.near, 3) === 0 ? 1 : 0.35) : 0.3;
            p.rect(x, 198 + v * 40, 2 + v * 4, 1, [255, 255, 255], b);
        }
    });
    birds(c, 104, 5, [60, 66, 96]);
    c.rate = 0.22;
    // --- a meadow, with everything there is round it ---
    const brow = (x) => 230 + 4 * sin(x * 0.013 + 0.6) - 7 * clamp((abs(x - 240) - 130) / 200) + (rough(x / 11, 1, 361, 2) - 0.5) * 4;
    soil(fg, c, { y0: brow, cols: tones('#26482a', '#3c6830', '#588a3a', '#7cac4a', '#a6cc68'), horizon: 168, seed: 362, grit: 0.003 });
    // A path along it, worn pale.
    growing(c, () => {
        for (let x = L; x < R; x++)
            for (let y = 264; y < 292; y++) {
                const mid = 280 + 5 * sin(x * 0.012 + 1);
                const e = 1 - abs(y - mid) / (8 + 2 * noise(x / 14, 1, 363));
                if (e > bayer(x, y) * 0.35)
                    fg.set(x, y, tone(tones('#8a7850', '#aa9668', '#c8b484', '#e2d2a4'), 0.55 + (rough(x / 7, y / 2, 364, 3) - 0.5) * 1.3, x, y));
            }
    });
    const q = rng(c.seed + 91);
    const BLOOMS = [pal.accent, pal.primary, hex('#fff2d8'), hex('#f0b43c'), hex('#e07ab0')];
    const flowers = [];
    growing(c, () => {
        for (let k = 0; k < (R - L) / 3; k++) {
            const x = L + q() * (R - L);
            const y = brow(x) + 1 + q() ** 1.4 * (B - brow(x));
            if ((abs(x - 240) < 60 && y > 246 && y < 292) || (y > 268 && y < 290))
                continue;
            tuft(fg, x, y, 0.38 + (y - 224) / 120, tones('#264a26', '#3c6c30', '#5a9040', '#8abc58', '#bcdc80'), q, 9);
            if (k % 2) {
                const [fx, fy] = [x + (q() - 0.5) * 12, y - 4 - q() * 7];
                const col = BLOOMS[k % 5];
                fg.rect(fx - 1, fy, 3, 1, col);
                fg.rect(fx, fy - 1, 1, 3, col);
                fg.set(fx, fy, [255, 236, 150]);
                if (flowers.length < 90)
                    flowers.push({ x: fx, y: fy, col, k });
            }
        }
    });
    c.live.push((p, m) => {
        for (const f of flowers) {
            if (f.x < c.from || f.x > c.to)
                continue;
            const v = m.on ? m.highs * (mod(f.k + m.near, 4) === 0 ? 0.3 + 0.7 * m.dip : 0.15) : 0;
            if (v > 0.05)
                glowAt(p, f.x, f.y, 6, 6, mix(f.col, [255, 255, 255], 0.35), v * 0.9);
        }
    });
    c.touch.push({ id: 'model', kind: 'flip', x: 412, y: 186, w: 68, h: 76 });
    // An old round house, dug into the bank, on the left.
    const hx = -74;
    shadow(fg, hx, 262, 60, 0.26);
    const mound = blob([[hx - 62, 264], [hx - 54, 232], [hx - 24, 208], [hx + 16, 205], [hx + 48, 226], [hx + 62, 264]], 7);
    for (let j = 0; j < mound.h; j++)
        for (let i = 0; i < mound.w; i++)
            if (mound.bits[j * mound.w + i])
                fg.set(mound.x + i, mound.y + j, tone(tones('#26482a', '#3c6830', '#588a3a', '#7cac4a', '#a6cc68'), 0.7 - (j / mound.h) * 0.5 + ((i / mound.w) - 0.5) * h.side * 0.4 + (rough(i / 5, j / 3, 366, 3) - 0.5) * 0.7, i, j));
    const wall = ell(hx, 248, 36, 34).and((_, y) => y < 264);
    paint(fg, wall, ramp('#e8dcc4'), { sh: 6, hi: 2 });
    paint(fg, ell(hx + 8, 246, 14, 17).and((_, y) => y < 264), ramp(mix(pal.accent, hex('#5a7a4a'), 0.35)), { sh: 3, hi: 2 });
    fg.rect(hx + 8, 231, 1, 32, INK, 0.4);
    paint(fg, ell(hx + 3, 248, 1, 1), ramp('#f0d060'), { sh: 0, hi: 0 });
    paint(fg, ell(hx - 19, 243, 9, 9), ramp('#8a6a4c'), { sh: 1, hi: 1 });
    paint(fg, box(hx - 34, 206, 8, 16), ramp('#a08a7a'), { sh: 2, hi: 1 });
    const homeOn = c.is('hearth', dark);
    c.touch.push({ id: 'hearth', kind: 'flip', x: hx - 40, y: 206, w: 80, h: 58 });
    if (homeOn)
        c.lights.push({ x: hx - 10, y: 268, rx: 70, ry: 34, col: [255, 196, 110], a: 0.7 });
    c.live.push((p, m) => {
        paint(p, ell(hx - 19, 243, 7, 7), ramp(homeOn ? [255, 210, 130] : t(hex('#5a7a98'))), { sh: homeOn ? 0 : 2, hi: 1, line: false });
        p.rect(hx - 19, 236, 1, 15, t(hex('#6a4a34')));
        p.rect(hx - 26, 243, 15, 1, t(hex('#6a4a34')));
        if (homeOn)
            glowAt(p, hx - 19, 243, 24, 22, [255, 190, 110], 0.4 + 0.3 * m.bass);
        if (homeOn)
            for (let k = 0; k < 9; k++) {
                const a = mod(m.clock * 0.16 + k / 9, 1);
                const r = 2 + a * 6;
                for (let j = -r; j <= r; j++)
                    for (let i = -r; i <= r; i++)
                        if (i * i + j * j <= r * r && (1 - a) * 0.6 > bayer(round(hx - 30 + i), round(j + k)))
                            p.set(hx - 30 + a * 22 + sin(a * 6 + k) * 4 + i, 204 - a * 52 + j, t(hex('#ece6ea')), 0.55);
            }
    });
    // The ring in small, on a plinth: which way it's facing, and where you are on it. Touched, it shows the whole of it in light.
    const ox = 446;
    const model = c.is('model', dark);
    shadow(fg, ox, 262, 26, 0.3);
    paint(fg, poly([[ox - 20, 262], [ox - 15, 244], [ox + 15, 244], [ox + 20, 262]]), ramp('#b8b0a4'), { sh: 4, hi: 2 });
    paint(fg, box(ox - 18, 240, 37, 5), ramp('#d4ccc0'), { sh: 1, hi: 1 });
    fg.text(ox - 13, 250, 'YOU ARE', hex('#5a5048'));
    fg.text(ox - 7, 256, 'HERE', hex('#5a5048'));
    const hoop = limb(Array.from({ length: 25 }, (_, k) => [ox + sin((k / 24) * PI * 2) * 25, 213 + cos((k / 24) * PI * 2) * 25]), Array(25).fill(2.4));
    paint(fg, hoop, ramp('#c8964a'), { sh: 1, hi: 1 });
    stands(c, hoop, 262);
    if (model)
        c.lights.push({ x: ox, y: 256, rx: 80, ry: 46, col: [140, 220, 255], a: 0.7 });
    c.live.push((p, m) => {
        if (!model)
            return;
        const n = 48;
        for (let k = 0; k < n; k++) {
            // One bar of the music for each piece of it, from the bottom round both ways.
            const a = (k / n) * PI * 2;
            const v = m.on ? bar(m, min(k, n - k) >> 1, n >> 2) : 0.3;
            const col = mix(vivid(pal.primary, 0.66), [150, 236, 255], 0.5);
            for (let d = 0; d < 3 + v * 9; d++)
                screen(p, ox + sin(a) * (21 - d), 213 + cos(a) * (21 - d), col, 0.75 * (1 - d / 13));
        }
        p.rect(ox - 1, 235, 3, 3, [255, 90, 80], 0.6 + 0.4 * m.pulse);
        glowAt(p, ox, 213, 40, 38, [130, 220, 255], 0.35 + 0.2 * m.mids);
    });
    // Where the train stops that goes along the rim, on the right.
    const sx = 556;
    shadow(fg, sx, 260, 44, 0.28);
    paint(fg, box(sx - 40, 252, 81, 8), ramp('#c8c4bc'), { sh: 2, hi: 1 });
    for (const e of [-34, 32])
        fg.rect(sx + e, 214, 3, 38, hex('#8c98a8'));
    paint(fg, blob([[sx - 46, 215], [sx - 20, 204], [sx + 20, 204], [sx + 46, 215], [sx + 20, 212], [sx - 20, 212]]), ramp('#eef0ee'), { sh: 2, hi: 1 });
    paint(fg, box(sx - 20, 243, 40, 4), ramp('#a87048'), { sh: 1, hi: 1 });
    for (const e of [-16, 14])
        fg.rect(sx + e, 247, 2, 6, hex('#6a4a34'));
    paint(fg, box(sx - 13, 217, 27, 9), ramp(mix(pal.primary, hex('#30506a'), 0.4)), { sh: 1, hi: 1 });
    fg.text(sx - 9, 219, 'RIM 9', hex('#f6f4e8'));
    // Trees to sit under.
    for (const [x, y, s, k] of [[14, 246, 62, 1], [500, 244, 54, 2], [-164, 262, 90, 3], [664, 262, 96, 4], [790, 254, 80, 5], [-206, 250, 70, 6]])
        leafy(fg, x, y, s, k % 2 ? tones('#1c4426', '#2f6632', '#4c8a40', '#7cb254', '#b2d676') : tones('#4a3a5c', '#7a5080', '#b0709c', '#dc9cb8', '#f6cad4'), h.side, 370 + k, { full: 0.7 });
    for (const [x, y, w, hh, k] of [[120, 246, 9, 6, 1], [396, 252, 13, 9, 2], [-14, 262, 12, 7, 3], [380, 250, 7, 5, 4]])
        boulder(fg, x, y, w, hh, tones('#5a5a60', '#80807e', '#a6a498', '#ccc8b4', '#e8e4d0'), h.side, 380 + k);
    // Kites: they swing over by the beat, high in the wind there always is.
    c.touch.push({ id: 'kites', kind: 'poke', x: 60, y: 116, w: 100, h: 140 });
    const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
    // (Apart, for the time each one's shadow takes.)
    for (const [k, x, y, kx, ky, col] of [[0, 92, 252, 66, 132, pal.accent], [1, 142, 250, 150, 112, pal.primary]])
        c.live.push((p, m) => {
            const loop = m.since('kites');
            const over = m.on ? cos((PI * (m.t + k)) / 2) * (5 + 9 * m.mids) : sin(m.clock * 0.7 + k * 2) * 7;
            const s = loop < 2.4 ? loop / 2.4 : 0;
            const X = kx + over + sin(s * PI * 2) * 22;
            const Y = ky + sin(m.clock * 1.1 + k) * 3 + (1 - cos(s * PI * 2)) * 16;
            const g = ramp(t(mix(col, [255, 255, 255], 0.12)));
            for (let i = 0; i <= 40; i++) {
                const u = i / 40;
                p.set(x + 13 + (X - x - 13) * u, y - 34 + (Y - y + 34) * u + sin(u * PI) * 9, [255, 255, 255], 0.35);
            }
            for (let i = 0; i < 26; i++)
                p.rect(X + sin(i * 0.4 - m.clock * 5) * (i / 9) - i * 0.3, Y + 10 + i, 2, 1, i % 6 < 3 ? g[3] : t([255, 250, 236]));
            paint(p, poly([[X, Y - 12], [X + 9, Y - 2], [X, Y + 12], [X - 9, Y - 2]]), g, { sh: 3, hi: 1 });
            p.line(X, Y - 11, X, Y + 11, g[0]);
            p.line(X - 8, Y - 2, X + 8, Y - 2, g[0]);
            extra(p, x, y, { top: k ? '#f0c653' : '#4fa3c7', bottom: '#5a4a5a', skin: k ? '#eec1a0' : '#5e3a26', hair: k ? '#a04a2c' : '#2b2333', hairStyle: k ? 'long' : 'short', arms: 'one', shade }, m.t + k, 0.5 * m.energy, m.pace);
        });
    c.live.push((p, m) => {
        extra(p, sx - 2, 252, { top: '#c8584a', bottom: '#3a4a6a', skin: '#d9a07a', hair: '#a3a3ab', hairStyle: 'bun', arms: 'fold', shade }, m.t, 0.3 * m.energy, m.pace);
        // The train for the rim: it comes in without a sound.
        const u = mod(m.clock, 38);
        if (u < 14) {
            const x = u < 4 ? 760 - 204 * ease(u / 4) : u < 9 ? sx : sx + 260 * ease((u - 9) / 5);
            if (x < c.to + 80) {
                paint(p, blob([[x - 44, 240], [x - 34, 226], [x + 34, 226], [x + 44, 240], [x + 34, 248], [x - 34, 248]]), ramp(t(hex('#e8ecf0'))), { sh: 4, hi: 2 });
                for (let k = -2; k < 3; k++)
                    p.rect(x + k * 13 - 4, 231, 9, 7, dark ? [255, 226, 160] : t(hex('#5a86a8')));
                p.rect(x - 38, 241, 77, 2, t(pal.accent));
                glowAt(p, x, 251, 44, 7, [130, 220, 255], 0.6);
            }
        }
    });
    // Close to: tall grass and poppies.
    const { close, edge } = c;
    for (const e of [-1, 1])
        for (let k = 0; k < 40; k++) {
            const v = q();
            const x = (e < 0 ? edge.l : edge.r) - e * v * v * 96;
            const up = 62 * (0.3 + q() * 0.7) * (1.1 - v * 0.7);
            const bend = (q() - 0.5) * 22;
            paint(close, limb([[x, B + 4], [x + bend * 0.3, B - up * 0.6], [x + bend, B - up]], [1.5, 1.1, 0.5]), ramp(['#4c8a3c', '#6ea44a', '#38702f'][k % 3]), { sh: 1, hi: 1, line: false });
            if (k % 7 === 0)
                paint(close, blob([[x + bend - 5, B - up - 2], [x + bend, B - up - 6], [x + bend + 5, B - up - 2], [x + bend + 2, B - up + 3], [x + bend - 2, B - up + 3]]), ramp(BLOOMS[k % 5]), { sh: 1, hi: 1 });
        }
}
// --- the cylinder ------------------------------------------------------------------------------------
/**
 * We stand on the inside of a drum, looking down its length. Its radius is 1;
 * our eyes are `up` off the ground, straight lines meet at (x, y), and the far
 * end is `long` away.
 */
const DRUM = { x: 240, y: 146, f: 190, up: 0.15, long: 7 };
/** Where a point on the drum is in the picture: `a` round it from the ground under us, `z` along it, `h` in from the wall. */
const drumAt = (a, z, h = 0) => [DRUM.x + (DRUM.f * sin(a) * (1 - h)) / z, DRUM.y + (DRUM.f * (cos(a) * (1 - h) - (1 - DRUM.up))) / z];
/** The windows are three long strips, one of them right overhead; between them it's country. How far into one, 0..1 (0: land). */
const windowAt = (a) => {
    const d = abs(mod(a + PI / 3 + PI / 3, (PI * 2) / 3) - PI / 3);
    return clamp((0.25 - d) / 0.25);
};
export function cylinder(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, {
        dawn: { amb: [230, 200, 188], fig: [250, 226, 214], rim: [255, 206, 150] },
        day: {},
        dusk: { amb: [208, 164, 158], fig: [242, 208, 198], rim: [255, 170, 110] },
        night: { amb: [98, 108, 152], fig: [186, 190, 226], rim: [255, 214, 150] },
    }[time]);
    const dark = isDark(time);
    const night = time === 'night';
    const t = tinter(c);
    c.beyond = 400;
    c.floor = [[148, 286], [342, 288], [70, 290], [408, 290]];
    c.wall = [];
    c.gear = [304, 284];
    const { x: VX, y: VY, f: F, up, long } = DRUM;
    const [capX, capY] = [VX, VY - (F * (1 - up)) / long];
    const capR = F / long;
    c.touch.push({ id: 'sky', kind: 'sky', x: capX - 32, y: capY - 32, w: 64, h: 64, far: true });
    // Each of the mirrors outside tips as the day goes on: they let in gold, then white, then red, and shut.
    const SUN = {
        dawn: [hex('#e88a6a'), hex('#ffc088'), hex('#ffe6b8')], day: [hex('#9cd0f4'), hex('#d8f0fc'), hex('#ffffff')],
        dusk: [hex('#7a3a6a'), hex('#d86a5a'), hex('#ffb870')], night: [hex('#04061a'), hex('#0a1030'), hex('#141c48')],
    };
    const haze = { dawn: hex('#f4c4a4'), day: hex('#cfe6ee'), dusk: hex('#c87c78'), night: hex('#1c2852') }[time];
    const amb = h.amb;
    const ground = {
        grass: dye(tones('#28502c', '#3f7236', '#5f9644', '#8cbc58', '#bedc80'), amb), wood: dye(tones('#133420', '#1f4c2a', '#326a34', '#538c44'), amb),
        water: night ? tones('#0e1c44', '#16285a', '#243c74', '#4a6aa8') : dye(tones('#1c5080', '#2e74a8', '#56a0cc', '#a4d8ec'), amb), rock: dye(tones('#5c5a5e', '#86827e', '#b0aa9e', '#d6d0c0'), amb),
    };
    const CROPS = ['#d8c260', '#a2c45c', '#c08a58', '#e8dc8c', '#7cae50', '#c49ad0', '#d8a050', '#90b868'].map((v) => dye([hex(v)], amb)[0]);
    const frame = dye(tones('#5a6680', '#8a96ac', '#bcc6d4', '#eef2f6'), amb);
    /** What the drum's lined with at `a` round it and `z` along: country, or a window. */
    const lining = (a, z, x, y) => {
        const w = windowAt(a);
        if (w > 0) {
            const bars = mod(z * 5, 1) < 0.08 + 0.02 * z || mod(w * 3.001, 1) < 0.09;
            const cloudy = night ? 0 : rough(a * 5, z * 2, 401, 3) - 0.5;
            if (w < 0.09)
                return frame[3];
            if (bars)
                return frame[night ? 0 : 2];
            if (night)
                return speck(x, y, 402) < 0.035 ? [230, 234, 255] : tone(SUN.night, rough(a * 3, z * 1.4, 403, 3), x, y);
            return tone(SUN[time], 0.5 + 0.4 * w + cloudy, x, y);
        }
        const [u, v] = [a * 1, z];
        const wet = rough(u * 2.1 + 9, v * 1.5 + 3, 405, 4) - 0.035;
        const stream = abs(rough(u * 1.7 + 2, v * 0.9, 406, 3) - 0.5);
        if (wet > 0.6 || stream < 0.013 + 0.004 * z)
            return wet > 0.6 && wet < 0.612 ? mix(ground.rock[3], ground.grass[4], 0.4) : tone(ground.water, 0.55 + (rough(u * 40, v * 12, 407, 3) - 0.5) * 1.5 + (wet - 0.6) * 1.4, x, y);
        const hill = rough(u * 3.2, v * 2.6, 408, 4);
        const lit = (rough(u * 3.2 + 0.09, v * 2.6, 408, 4) - rough(u * 3.2 - 0.09, v * 2.6, 408, 4)) * 1.8;
        if (hill > 0.7)
            return tone(ground.rock, 0.46 + lit * 1.6 + (rough(u * 26, v * 15, 413, 3) - 0.5) * 1.2, x, y);
        if (hill > 0.56)
            return tone(ground.wood, 0.5 + lit + (noise(u * 60, v * 60 / max(0.6, z * 0.6), 409) - 0.5) * 0.8, x, y);
        // Fields, laid out by somebody with a ruler, and roads between.
        const [fu, fv] = [u * 8.5, v * 3.4 + floor(u * 8.5) * 0.37];
        const [gu, gv] = [fu - floor(fu), fv - floor(fv)];
        if (gu < 0.05 + 0.012 * z || gv < 0.05 + 0.02 * z)
            return mix(ground.grass[1], ground.rock[3], gu < 0.05 ? 0.65 : 0.2);
        const id = speck(floor(fu), floor(fv), 410);
        if (id < 0.42)
            return tone(ground.grass, 0.55 + lit + (rough(u * 24, v * 14, 411, 2) - 0.5) * 0.7, x, y);
        const row = z < 3 && mod((id > 0.7 ? gu * 13 : gv * 13), 1) < 0.4 ? -0.12 : 0.06;
        return mix(CROPS[floor(id * 83) % 8], row < 0 ? ground.wood[1] : [255, 255, 240], abs(row) + lit * 0.2);
    };
    const G = 1 - up;
    for (let y = T; y < min(B, 262); y++)
        for (let x = L; x < R; x++) {
            const [dx, dy] = [(x - VX) / F, (y - VY) / F];
            // How far along it is before we meet the drum.
            const m2 = dx * dx + dy * dy;
            const z = (-dy * G + sqrt(max(0, dy * dy * G * G + m2 * (1 - G * G)))) / max(1e-6, m2);
            let col;
            let far;
            if (z >= long) {
                // The far end: a great dish, terraced, with a light at the hub.
                const d = hypot(x - capX, y - capY) / capR;
                const a = atan2(x - capX, y - capY);
                col = d < 0.17 ? [255, 250, 230] : mod(d * 6, 1) < 0.24 ? frame[2] : tone(d > 0.45 ? ground.grass : frame, 0.35 + noise(a * 5, d * 7, 412) * 0.6 - (cos(a) * 0.12), x, y);
                far = 0.62;
            }
            else {
                const a = atan2(dx * z, dy * z + G);
                col = lining(a, z, x, y);
                far = 0.66 * (1 - Math.exp(-z * 0.42)) * (windowAt(a) > 0 && !night ? 0.6 : 1);
            }
            bg.set(x, y, mix(col, haze, floor(far * 12 + bayer(x, y)) / 12));
        }
    // Houses, barns, trees and spires, each standing straight up from its own ground.
    const q = rng(c.seed + 401);
    const homes = [];
    const things = Array.from({ length: 1300 }, (_, k) => {
        const town = k % 3 !== 0;
        const [ta, tz] = [[-1.72, 1.15], [1.86, 1.4], [-2.35, 2.2], [2.5, 2.6], [-0.55, 1.9], [0.5, 2.7], [1.62, 0.78], [-2.0, 0.72], [-1.7, 3.4], [2.1, 4], [0.3, 4.4]][floor(q() * 11)];
        return town ? { a: ta + (q() - 0.5) * 0.36 * (0.4 + q()), z: tz + (q() - 0.5) * 0.5 * tz * 0.6, kind: q() < 0.75 ? 1 : 2, id: q() } : { a: (q() - 0.5) * PI * 2, z: 0.55 + q() ** 1.4 * 4, kind: 0, id: q() };
    }).sort((a, b) => b.z - a.z);
    const wall = dye(tones('#8a8494', '#b8b0b4', '#e2dcd2', '#fbf8ee'), amb);
    const roofs = ['#b8523c', '#c87848', '#5a7a94', '#7a5a7a', '#d8a848'].map((v) => dye([hex(v)], amb)[0]);
    for (const o of things) {
        if (windowAt(o.a) > 0 || windowAt(o.a + 0.06) > 0 || windowAt(o.a - 0.06) > 0)
            continue;
        if (abs(o.a) < 0.5 && o.z < 1.1)
            continue;
        const fog = floor(0.62 * (1 - Math.exp(-o.z * 0.42)) * 12) / 12;
        const tall = o.kind === 0 ? 0.03 + o.id * 0.025 : o.kind === 1 ? 0.02 + o.id * 0.022 : 0.06 + o.id * 0.09;
        const [x0, y0] = drumAt(o.a, o.z);
        if (x0 < L - 8 || x0 > R + 8 || y0 < T - 8 || y0 > 240)
            continue;
        const [x1, y1] = drumAt(o.a, o.z, tall);
        const n = max(1, round(hypot(x1 - x0, y1 - y0)));
        const [ux, uy] = [(x1 - x0) / n, (y1 - y0) / n];
        const w = max(1, ((o.kind === 0 ? 0.02 : o.kind === 1 ? 0.03 : 0.022) * F) / o.z);
        for (let j = 0; j <= n; j++) {
            const v = j / n;
            const half = o.kind === 0 ? w * sin(PI * min(1, 0.16 + v * 0.8)) : o.kind === 1 && v > 0.6 ? w * (1 - v) * 2.6 : w * (o.kind === 2 ? 0.62 : 1);
            for (let i = -half; i <= half; i += 0.8) {
                const e = i / max(1, half);
                const col = o.kind === 0 ? tone(ground.wood, 0.3 + v * 0.6 - e * 0.2 + (speck(round(i), j, floor(o.id * 99)) - 0.5) * 0.4, round(x0 + i), j) : o.kind === 1 && v > 0.6 ? mix(roofs[floor(o.id * 50) % 5], INK, e > 0 ? 0.2 : 0) : tone(wall, 0.62 - e * 0.35, round(i), j);
                bg.set(x0 + ux * j - uy * i, y0 + uy * j + ux * i, mix(col, haze, fog));
            }
        }
        if (o.kind)
            homes.push({ x: x0 + ux * n * 0.35, y: y0 + uy * n * 0.35, a: o.a, s: 1 / o.z });
    }
    c.touch.push({ id: 'towns', kind: 'flip', x: 330, y: 20, w: 130, h: 100, far: true }, { id: 'towns', kind: 'flip', x: 20, y: 20, w: 130, h: 100, far: true });
    const lampsOn = c.is('towns', dark);
    within(c, (p, m) => {
        // Every town has its place in the song: the bass down by our feet on the left, on up and over, to the highs on the right.
        for (const [k, o] of homes.entries()) {
            if (!lampsOn || k % 2 || o.x < c.from || o.x > c.to)
                continue;
            const v = m.on ? bar(m, floor((o.a / (PI * 2) + 0.5) * 11.99), 12) : 0.4 + 0.1 * sin(m.clock + k);
            const col = mix([255, 196, 104], [255, 244, 210], v);
            p.rect(o.x, o.y, o.s > 0.7 ? 2 : 1, o.s > 0.7 ? 2 : 1, col, (dark ? 0.55 : 0.3) + 0.45 * v);
            if (k % 6 === 0 && dark)
                glowAt(p, o.x, o.y, 7, 6, col, 0.15 + 0.7 * v * v);
        }
        // The light at the hub, and the line of it down the middle of everything: that's the voice.
        const v = 0.45 + 0.55 * (m.on ? m.mids : 0.4 + 0.1 * sin(m.clock));
        glowAt(p, capX, capY, 34, 34, night ? [150, 190, 255] : [255, 246, 214], 0.75 * v);
        glowAt(p, capX, capY, 11, 11, [255, 255, 255], 0.9);
    });
    within(c, (p, m) => {
        // Sun on the glass: it glints with the highs.
        for (let k = 0; k < 40; k++) {
            const a = [-PI / 3, PI / 3, PI][k % 3] + (speck(k, 1, 421) - 0.5) * 0.4;
            const [x, y] = drumAt(a, 0.7 + speck(k, 2, 421) * 4);
            if (x < c.from || x > c.to)
                continue;
            const b = m.on ? m.highs * (mod(k + m.near, 4) === 0 ? 0.3 + 0.7 * m.dip : 0.12) : max(0, sin(m.clock + k)) ** 6 * 0.5;
            if (b < 0.05)
                continue;
            p.set(x, y, [255, 255, 255], b);
            for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
                p.set(x + i, y + j, [255, 255, 255], b * 0.5);
            if (k % 4 === 0)
                glowAt(p, x, y, 8, 8, SUN[time][2], b);
        }
    });
    // Clouds, that hang in a ring about the middle, where nothing weighs anything.
    const puff = night ? [mix(haze, [120, 140, 200], 0.4), mix(haze, [150, 170, 220], 0.5)] : [mix(haze, [150, 150, 190], 0.25), mix(haze, [255, 255, 255], 0.75)];
    const wisps = Array.from({ length: 15 }, (_, k) => ({ a: speck(k, 1, 431) * PI * 2, z: 0.75 + speck(k, 2, 431) * 3.2, h: 0.44 + speck(k, 3, 431) * 0.16, s: 0.1 + speck(k, 4, 431) * 0.13 })).sort((a, b) => b.z - a.z).map((w) => {
        const r = (w.s * F) / w.z;
        const pts = [];
        for (let y = -round(r * 0.5); y <= r * 0.5; y++)
            for (let x = -round(r * 1.5); x <= r * 1.5; x++) {
                const e = 1 - (x / (r * 1.5)) ** 2 - (y / (r * 0.5)) ** 2 - (rough(x / (r * 0.35) + w.a * 9, y / (r * 0.2), 432, 3) - 0.42) * 2.4;
                if (e > bayer(x + 900, y + 900) * 0.7)
                    pts.push({ x, y, k: e });
            }
        return { ...w, r, pts };
    });
    within(c, (p, m) => {
        for (const w of wisps) {
            const [x, y] = drumAt(w.a + m.clock * 0.012, w.z, w.h);
            if (x < c.from - w.r * 1.6 || x > c.to + w.r * 1.6 || y > 190)
                continue;
            for (const o of w.pts)
                p.set(x + o.x, y + o.y, puff[o.y < -w.r * 0.1 || o.k < 0.4 ? 1 : 0], 0.72);
        }
    });
    // People pedalling through the air along the middle, and a glider round the drum.
    c.touch.push({ id: 'pedals', kind: 'poke', x: 180, y: 56, w: 120, h: 50, far: true });
    within(c, (p, m) => {
        const hurry = m.since('pedals') < 6 ? 1 - m.since('pedals') / 6 : 0;
        for (let k = 0; k < 6; k++) {
            const u = mod(k / 6 + m.clock * 0.014 + (hurry ? 0.09 * (1 - hurry) ** 0.5 * (1 - hurry) : 0), 1);
            const z = 0.95 + (k % 2 ? u : 1 - u) * 4;
            const a = k * 2.1 + m.clock * 0.05;
            const [x, y] = drumAt(a, z, 0.78);
            const s = 7.5 / z;
            const turn = m.on ? PI * m.t : m.clock * 3;
            const col = ramp(t([pal.accent, hex('#f0c653'), pal.primary, hex('#e87a5a')][k % 4]));
            // Wings, a tail, a person, and the cranks that go with the beat.
            p.line(x - s * 2.6, y - s, x + s * 2.6, y - s, col[3]);
            p.line(x - s * 2.6, y - s + 1, x + s * 2.6, y - s + 1, col[1]);
            p.rect(x - s * 0.4, y - s * 0.7, max(1, s * 0.8), max(1, s), t(hex('#f0e4d4')));
            p.rect(x - s * 0.3, y - s * 1.1, max(1, s * 0.6), max(1, s * 0.5), t(hex('#a86a4a')));
            for (const e of [0, PI])
                p.set(x + cos(turn + e) * s * 0.7, y + s * 0.5 + sin(turn + e) * s * 0.5, [255, 255, 255]);
            if (dark)
                glowAt(p, x, y, 6, 6, [255, 230, 170], 0.7);
        }
    });
    distance(c, 0.05);
    // --- the valley floor, nearer ---
    const roll = (x) => 205 - 26 * clamp((abs(x - 240) - 70) / 260) ** 1.3 - 5 * noise(x / 40, 1, 441);
    range(bg, c, { top: roll, to: 238, cols: ground.grass.map((v) => mix(v, haze, 0.16)), side: h.side, seed: 442, relief: 0.8, sx: 24, sy: 15 });
    const lake = (x, y) => ((x - 262) / 88) ** 2 + ((y - 220) / 8) ** 2 < 1 + (noise(x / 9, y / 3, 443) - 0.5) * 0.4;
    for (let y = 206; y < 236; y++)
        for (let x = 160; x < 370; x++)
            if (lake(x, y))
                bg.set(x, y, !lake(x, y - 1) ? ground.wood[0] : tone(ground.water, 0.62 + (noise(x / 13, y / 1.4, 444) - 0.5) * 1.1, x, y));
    // A village by it.
    for (const [k, x, w, hh] of [[0, 96, 17, 10], [1, 118, 13, 13], [2, 137, 15, 9], [3, 74, 14, 9], [4, 366, 16, 10], [5, 388, 13, 12], [6, 408, 17, 9], [7, 156, 9, 22], [8, -30, 16, 10], [9, -8, 13, 9], [10, 520, 16, 11], [11, 542, 14, 9]]) {
        const y = round(roll(x + w / 2)) + 9 + (k % 3) * 3;
        const rf = ramp(roofs[k % 5]);
        bg.rect(x, y - hh, w, hh, wall[h.side > 0 ? 1 : 2]);
        bg.rect(h.side > 0 ? x + w * 0.55 : x, y - hh, w * 0.45, hh, wall[3]);
        for (let j = 0; j < 6; j++)
            bg.rect(x - 2 + j * (w / 14), y - hh - j, w + 4 - j * (w / 7), 1, rf[j < 1 ? 1 : j > 4 ? 3 : 2]);
        if (k === 7)
            for (let j = 0; j < 9; j++)
                bg.rect(x + j * 0.45, y - hh - 5 - j, w - j * 0.9, 1, rf[2]);
        for (let i = 2; i < w - 2; i += 4)
            for (let j = 3; j < hh - 2; j += 4)
                bg.rect(x + i, y - hh + j, 2, 2, lampsOn && speck(i + k, j, 445) < 0.7 ? [255, 214, 130] : mix(ground.water[1], INK, 0.2));
    }
    for (let k = 0; k < 60; k++) {
        const x = L + speck(k, 1, 446) * (R - L);
        if (x > 150 && x < 376)
            continue;
        leafy(bg, x, roll(x) + 8 + speck(k, 2, 446) * 18, 11 + speck(k, 3, 446) * 11, k % 6 ? ground.wood.map((v) => mix(v, haze, 0.08)) : dye(tones('#8a4a6a', '#c07a94', '#eab0bc', '#fbdcdc'), amb), h.side, 447 + k, { full: 0.7 });
    }
    c.liveBg.push((p, m) => {
        ripples(p, 176, 172, 212, 230, m, mix(ground.water[3], [255, 255, 255], 0.4), null, lake);
        // The whole drum hums with the bass: it shows as rings on the lake. The highs are the light on it.
        if (m.on)
            for (let k = 0; k < 3; k++) {
                const u = mod(m.roll / 4 + k / 3, 1);
                const v = m.bass * (1 - u) * 0.95;
                if (v > 0.05)
                    for (let i = 0; i < 90; i++) {
                        const [x, y] = [262 + cos(i * 0.07) * u * 86, 220 + sin(i * 0.07) * u * 7.6];
                        if (lake(x, y))
                            p.rect(x, y, 2, 1, mix(ground.water[4] ?? ground.water[3], [255, 255, 255], 0.55), v);
                    }
            }
        for (let k = 0; k < 40; k++) {
            const [x, y] = [round(182 + speck(k, 1, 448) * 160), round(213 + speck(k, 2, 448) * 14)];
            const v = m.on ? m.highs * (mod(k + m.near, 3) === 0 ? 0.45 + 0.55 * m.dip : 0.3) : max(0, sin(m.clock * 1.3 + k * 2)) ** 6 * 0.4;
            if (v > 0.06 && lake(x, y))
                p.rect(x - 1, y, 3, 1, [255, 255, 255], v);
        }
        if (lampsOn)
            for (const x of [118, 164, 374, 396, -20, 530])
                glowAt(p, x, roll(x) + 6, 18, 11, [255, 200, 110], (dark ? 0.35 : 0.15) + 0.4 * (m.on ? m.bass : 0.2));
        // The windmill on the left goes by the beat, and a tram runs round the lake.
        const a = (m.roll * PI) / 8;
        const [wx, wy] = [46, round(roll(46)) - 18];
        paint(p, poly([[wx - 5, wy + 26], [wx - 3, wy - 2], [wx + 3, wy - 2], [wx + 5, wy + 26]]), ramp(wall[2]), { sh: 2, hi: 1 });
        for (let k = 0; k < 4; k++) {
            const [ex, ey] = [cos(a + (k * PI) / 2), sin(a + (k * PI) / 2)];
            for (let d = 2; d < 17; d++)
                for (let e = 0; e < (d > 4 ? 3 : 1); e++)
                    p.set(wx + ex * d - ey * e, wy + ey * d + ex * e, e === 0 ? t(hex('#6a4a38')) : t(hex('#fbf4e4')));
        }
        const x = c.L + mod(m.clock * 13, c.R - c.L + 90) - 45;
        for (let k = 0; k < 3; k++) {
            const y = roll(x - k * 15) + 5;
            p.rect(x - k * 15, y - 6, 14, 6, t(k ? hex('#f0ece0') : pal.accent));
            p.rect(x - k * 15 + 2, y - 5, 10, 2, lampsOn ? [255, 224, 150] : t(hex('#5a86a8')));
        }
    });
    c.rate = 0.2;
    // --- our own patch of it ---
    const brow = (x) => 233 - 5 * clamp((abs(x - 240) - 120) / 200) + (rough(x / 12, 1, 451, 2) - 0.5) * 3;
    const EARTH = tones('#4a3226', '#664632', '#855e42', '#a67a56', '#c49a70');
    soil(fg, c, { y0: brow, cols: tones('#2c4c2a', '#437034', '#62923e', '#88b450', '#b2d26c'), horizon: 160, seed: 452, grit: 0.003 });
    // Rows of vegetables, running away toward the lake.
    for (let y = 238; y < 262; y++)
        for (let x = L; x < R; x++) {
            const z = 100 / (y - 160);
            const u = (x - 240) * z;
            if (abs(u) < 104 || abs(u) > 250)
                continue;
            fg.set(x, y, tone(EARTH, 0.5 + 0.32 * sin((mod(u, 18) / 18) * PI * 2) + (rough(x / 4, y / 2, 453, 2) - 0.5) * 0.5, x, y));
        }
    const crops = [];
    for (let y = 241; y < 264; y += 5)
        for (let r = -14; r < 14; r++) {
            const u = r * 18 + 9;
            if (abs(u) < 106 || abs(u) > 248)
                continue;
            const x = 240 + (u * (y - 160)) / 100;
            if (x > L && x < R)
                crops.push({ x, y, s: (y - 160) / 90, k: r });
        }
    const LEAF = [ramp('#5aa048'), ramp('#7cba50'), ramp('#3f8a5a')];
    growing(c, () => {
        for (const o of crops) {
            const g = LEAF[mod(o.k, 3)];
            for (const e of [-1, 0, 1])
                paint(fg, limb([[o.x, o.y], [o.x + e * 4 * o.s, o.y - (6 - abs(e) * 2) * o.s]], [1.4, 1.8 * o.s]), g, { sh: 1, hi: 1, line: false });
            if (mod(o.k, 3) === 0)
                fg.rect(o.x + 1, o.y - 4, 2, 2, hex('#e2503a'));
            if (mod(o.k, 3) === 2)
                fg.rect(o.x - 1, o.y - 2, 3, 2, hex('#f0a03a'));
        }
    });
    const flick = rng(c.seed + 45);
    growing(c, () => {
        for (let k = 0; k < (R - L) / 5; k++) {
            const x = L + flick() * (R - L);
            const y = 262 + flick() * (B - 262);
            if (abs(x - 240) < 90 && y < 296)
                continue;
            tuft(fg, x, y, 0.4 + (y - 230) / 140, tones('#2c5230', '#44763a', '#66984a', '#96c060', '#c4e08a'), flick, 8);
            if (k % 4 === 0)
                fg.rect(x + 3, y - 6, 2, 2, [pal.accent, hex('#fff4d8'), hex('#f0b83c')][k % 3]);
        }
    });
    // A path of planks to stand on.
    for (let x = L; x < R; x++)
        for (let y = 271; y < 287; y++) {
            const u = x + (y - 271) * (x - 240) * 0.004;
            const joint = mod(u, 11) < 1 || y === 286;
            fg.set(x, y, tone(tones('#5c4030', '#7e5c44', '#a07c5c', '#c0a07a', '#dcc4a0'), 0.56 + (speck(floor(u / 11), 2, 455) - 0.5) * 0.4 + (rough(x / 1.6, y / 12, 456, 2) - 0.5) * 0.35 - (joint ? 0.4 : 0) + (y === 271 ? 0.3 : 0), x, y));
        }
    // The farmhouse porch, on the left.
    const px = -92;
    paint(fg, box(px - 60, 178, 104, 82), ramp('#e8dfce'), { sh: 6, hi: 2 });
    for (let y = 184; y < 258; y += 6)
        fg.rect(px - 58, y, 100, 1, ramp('#e8dfce')[1]);
    paint(fg, poly([[px - 72, 184], [px - 52, 152], [px + 34, 152], [px + 58, 184]]), ramp('#b8583e'), { sh: 5, hi: 2 });
    for (let y = 158; y < 184; y += 5)
        for (let x = px - 70; x < px + 56; x += 7)
            if (fg.get(x + fg.ox + ((y / 5) & 1) * 3, y + fg.oy))
                fg.rect(x + ((y / 5) & 1) * 3, y, 1, 4, ramp('#b8583e')[1], abs(x - px + 7) < 50 + (y - 158) * 0.6 ? 1 : 0);
    paint(fg, box(px + 14, 212, 20, 48), ramp(mix(pal.primary, hex('#4a6a7a'), 0.3)), { sh: 2, hi: 1 });
    fg.rect(px + 30, 236, 2, 2, hex('#f0d060'));
    const porch = c.is('porch', dark);
    c.touch.push({ id: 'porch', kind: 'flip', x: px - 50, y: 188, w: 92, h: 70 });
    for (const x of [px + 52])
        paint(fg, box(x, 184, 4, 78), ramp('#d8ccb8'), { sh: 1, hi: 1 });
    if (porch)
        c.lights.push({ x: px + 40, y: 250, rx: 110, ry: 60, col: [255, 200, 120], a: 0.8 });
    c.live.push((p, m) => {
        p.rect(px - 40, 208, 34, 28, porch ? [255, 214, 140] : t(hex('#5c84a0')));
        if (porch)
            for (let i = 0; i < 34; i += 3)
                p.rect(px - 40 + i, 236 - 26 * (m.on ? bar(m, i / 3, 12) : 0.3), 2, 1, [220, 130, 70]);
        p.rect(px - 24, 208, 2, 28, t(hex('#f4eee0')));
        p.rect(px - 40, 221, 34, 2, t(hex('#f4eee0')));
        if (porch)
            glowAt(p, px - 23, 222, 44, 34, [255, 200, 120], 0.35 + 0.2 * m.mids);
        // Washing on a line, out to the apple tree.
        for (let k = 0; k < 58; k++)
            p.set(px + 54 + k, 196 + sin((k / 58) * PI) * 6, t(INK), 0.7);
        for (const [k, dx, col] of [[0, 10, pal.accent], [1, 24, hex('#fbf6ea')], [2, 38, pal.primary]]) {
            const sway = m.on ? cos((PI * (m.t + k)) / 2) * 3 * m.mids : sin(m.clock + k);
            paint(p, poly([[px + 54 + dx, 201], [px + 64 + dx, 201], [px + 64 + dx + sway, 217], [px + 54 + dx + sway, 217]]), ramp(t(col)), { sh: 2, hi: 1 });
        }
    });
    // Two apple trees, and the ladder up one.
    for (const [x, y, s, k] of [[24, 256, 74, 1], [474, 256, 70, 2], [-210, 262, 80, 3], [700, 262, 84, 4]]) {
        leafy(fg, x, y, s, tones('#1c4626', '#2e6a32', '#4a9042', '#78b656', '#b0d878'), h.side, 460 + k, { full: 0.8 });
        for (let i = 0; i < 16; i++)
            paint(fg, ell(round(x + (speck(i, k, 461) - 0.5) * s * 0.7), round(y - s * (0.45 + speck(i, k + 9, 461) * 0.46)), 2, 2), ramp('#e2453a'), { sh: 1, hi: 1, line: false });
    }
    for (const e of [0, 8])
        fg.line(488 + e, 256, 480 + e, 208, hex('#b88a58'));
    for (let k = 0; k < 9; k++)
        fg.rect(481 + k * 0.9, 212 + k * 5, 8, 1, hex('#d8ac78'));
    // The tractor, that does its own steering, on the right.
    const tx = 556;
    shadow(fg, tx, 262, 44, 0.3);
    paint(fg, blob([[tx - 34, 246], [tx - 32, 228], [tx - 4, 226], [tx + 4, 210], [tx + 30, 210], [tx + 36, 246]], 4), ramp(mix(pal.accent, hex('#e07a30'), 0.4)), { sh: 5, hi: 2 });
    fg.rect(tx - 28, 233, 26, 2, hex('#fbf0d8'));
    for (let k = 0; k < 4; k++)
        fg.rect(tx - 28 + k * 5, 238, 3, 5, hex('#5a3a2c'));
    for (const [x, r] of [[tx - 22, 11], [tx + 22, 17]]) {
        paint(fg, ell(x, 262 - r, r, r), ramp('#3a3844'), { sh: 3, hi: 2 });
        paint(fg, ell(x, 262 - r, r * 0.45, r * 0.45), ramp('#f0d8a0'), { sh: 1, hi: 1 });
    }
    c.touch.push({ id: 'tractor', kind: 'poke', x: tx - 36, y: 206, w: 74, h: 56 });
    c.live.push((p, m) => {
        // It has a face, of a sort: two lamps and a wink.
        const s = m.since('tractor');
        paint(p, blob([[tx + 6, 226], [tx + 9, 213], [tx + 27, 213], [tx + 31, 226]], 4), ramp(t(hex('#3a5a74'))), { sh: 1, hi: 1 });
        for (const [k, e] of [13, 22].entries())
            p.rect(tx + e, 218, 3, (s < 1 && k) || mod(m.clock, 4.4) < 0.15 ? 1 : 4, [150, 240, 255]);
        glowAt(p, tx + 18, 219, 16, 12, [120, 220, 255], 0.3 + 0.3 * m.pulse + (s < 1 ? 0.4 : 0));
        p.rect(tx - 35, 232, 2, 5, [255, 244, 200]);
        if (dark)
            glowAt(p, tx - 42, 236, 26, 14, [255, 236, 180], 0.55);
        if (s < 2)
            p.text(tx - 8, round(200 - s * 6), 'TOOT', [255, 255, 255], min(1, 2 - s));
    });
    // Neighbours at work; hens.
    c.touch.push({ id: 'hens', kind: 'poke', x: 90, y: 252, w: 70, h: 22 });
    c.live.push((p, m) => {
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, 122, 252, { top: '#e8b04a', bottom: '#4a6a8a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'mop', shade }, m.t, 0.4 * m.energy, m.pace);
        extra(p, 370, 253, { top: '#7a9ac8', bottom: '#6a5a4a', skin: '#eec1a0', hair: '#e0bd6a', hairStyle: 'cap', arms: m.energy > 0.6 ? 'up' : 'glass', shade }, m.t + 1, 0.5 * m.energy, m.pace);
        if (m.energy <= 0.6) {
            paint(p, box(363, 236, 15, 9), ramp(t(hex('#b8844c'))), { sh: 2, hi: 1 });
            for (let k = 0; k < 4; k++)
                p.rect(364 + k * 3.4, 234, 3, 3, t(hex(k % 2 ? '#e2503a' : '#f0b03a')));
        }
        for (let k = 0; k < 4; k++) {
            const s = m.since('hens');
            const x = round(100 + k * 17 + sin(m.clock * 0.3 + k * 2) * 7);
            const y = 266 + (k % 2) * 3 - (s < 0.6 ? round(8 * sin((s / 0.6) * PI)) : 0);
            const peck = m.on ? mod(m.near + k, 2) === 0 && m.dip > 0.45 : sin(m.clock * 2 + k * 3) > 0.6;
            const g = ramp(t(hex(['#c8704a', '#f4ece0', '#8a5a44', '#e0a860'][k])));
            for (const e of [-1, 2])
                p.rect(x + e, y - 2, 1, 3, t(hex('#e8a040')));
            paint(p, blob([[x - 6, y - 9], [x - 2, y - 6], [x + 3, y - 9], [x + 5, y - 5], [x, y - 1], [x - 5, y - 3]]), g, { sh: 1, hi: 1 });
            const [ex, ey] = [x + (peck ? 7 : 5), y - (peck ? 3 : 11)];
            paint(p, ell(ex, ey, 2, 2), g, { sh: 0, hi: 0 });
            p.rect(ex, ey - 3, 2, 1, t(hex('#e2453a')));
            p.set(ex + 3, ey, t(hex('#f0b040')));
        }
    });
    // Close to: wheat.
    const { close, edge } = c;
    for (const e of [-1, 1])
        for (let k = 0; k < 46; k++) {
            const v = flick();
            const x = (e < 0 ? edge.l : edge.r) - e * v * v * 98;
            const top = 66 * (0.45 + flick() * 0.55) * (1.1 - v * 0.7);
            const bend = -e * flick() * 14;
            const g = ramp(['#d8b050', '#c89a40', '#e8c870'][k % 3]);
            paint(close, limb([[x, B + 4], [x + bend * 0.3, B - top * 0.6], [x + bend, B - top]], [1.2, 1, 0.8]), g, { sh: 0, hi: 0, line: false });
            for (let j = 0; j < 7; j++)
                for (const s of [-1, 1])
                    close.rect(x + bend + s * 1.6 - 0.5, B - top - j * 2.2, 2, 2, g[j % 2 ? 3 : 2]);
        }
}
// --- the garden ship -----------------------------------------------------------------------------------
/** The windows: pointed, as tall as a cathedral's, one to each bay between the ribs. */
const BAY = 124;
const BAYS = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((k) => 240 + (k - 1.5) * BAY + BAY / 2);
const PANE = { half: 47, spring: 86, foot: 196, top: 14 };
/** Whether (x, y) is through the glass of the window whose middle is `m`, `by` px in from its edge. */
const inPane = (x, y, m, by = 0) => {
    const d = abs(x - m) + by;
    if (y > PANE.foot - by || d > PANE.half)
        return false;
    if (y >= PANE.spring)
        return true;
    // Two arcs, meeting in a point.
    const r = ((PANE.spring - PANE.top) ** 2 + PANE.half ** 2) / (2 * PANE.half);
    return hypot(d + r - PANE.half, y - PANE.spring) < r - by * 0.4;
};
export function greenship(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const amb = { dawn: [214, 178, 184], day: [246, 246, 234], dusk: [196, 146, 138], night: [84, 100, 146] };
    c.ambient = amb[time];
    c.figure = { ambient: { dawn: [246, 226, 226], day: [252, 250, 242], dusk: [238, 206, 194], night: [180, 192, 230] }[time], rim: { col: { dawn: [255, 196, 170], day: [255, 246, 214], dusk: [255, 156, 200], night: [130, 240, 220] }[time], a: 0.6, side: time === 'dusk' ? 1 : -1 } };
    c.dark = true;
    c.beyond = 400;
    c.floor = [[150, 286], [340, 288], [72, 290], [404, 290]];
    c.wall = [];
    c.gear = [304, 284];
    const dark = isDark(time);
    const night = time === 'night';
    const t = (v) => v.map((k, i) => (k * min(255, c.ambient[i] + 14)) / 255);
    c.touch.push({ id: 'sky', kind: 'sky', x: 78, y: 44, w: 70, h: 70, far: true });
    // --- what they're passing: another thing each watch ---
    const SPACE = {
        dawn: { base: hex('#120e22'), gas: [hex('#4a2a4e'), hex('#e08a70')], a: 0.75 }, day: { base: hex('#081428'), gas: [hex('#1c4470'), hex('#7cc8e8')], a: 0.7 },
        dusk: { base: hex('#140a24'), gas: [hex('#6a2470'), hex('#ff7ab0')], a: 1.15 }, night: { base: hex('#04050f'), gas: [hex('#1a2050'), hex('#5a78c8')], a: 0.5 },
    }[time];
    deep(c, { ...SPACE, stars: night ? 9 : 5, seed: { dawn: 501, day: 502, dusk: 503, night: 504 }[time], to: 232, band: night ? { y: (x) => 150 - (x - 60) * 0.26, wide: 40 } : undefined });
    if (time === 'dawn') {
        // An old orange star, with the arch of a flare on it.
        const [X, Y, r] = [236, 92, 39];
        for (let j = -90; j <= 90; j++)
            for (let i = -110; i <= 110; i++) {
                const d = hypot(i, j);
                if (d < r) {
                    const n = rough((i + 200) / 11, (j + 90) / 7, 511, 4);
                    bg.set(X + i, Y + j, tone(tones('#c8482c', '#ee7a38', '#ffab54', '#ffd888', '#fff4c8'), 0.55 + (n - 0.5) * 1.6 + sqrt(1 - (d / r) ** 2) * 0.35 - 0.12, X + i, Y + j));
                }
                else
                    screen(bg, X + i, Y + j, [255, 150, 80], 0.7 * max(0, 1 - (d - r) / 54) ** 2);
            }
        for (let k = 0; k <= 60; k++) {
            const a = (k / 60) * PI;
            for (const e of [0, 1, 2])
                bg.set(X + 34 + cos(a) * (13 + e), Y - 24 - sin(a) * (17 + e * 1.5) + cos(a) * 8, [255, 190 - e * 40, 120], 0.8 - e * 0.2);
        }
    }
    else if (time === 'day') {
        // Two young stars, blue and white, that go round each other.
        for (const [X, Y, r, col] of [[104, 78, 17, [190, 226, 255]], [143, 112, 8, [255, 250, 236]]])
            for (let j = -80; j <= 80; j++)
                for (let i = -80; i <= 80; i++) {
                    const d = hypot(i, j);
                    if (d <= r)
                        bg.set(X + i, Y + j, mix(col, [255, 255, 255], min(1, 1.3 - d / r)));
                    else
                        screen(bg, X + i, Y + j, col, 0.9 * max(0, 1 - (d - r) / (r * 3.4)) ** 2.4 + (min(abs(i), abs(j)) < 0.6 ? 0.5 * max(0, 1 - d / (r * 4.6)) : 0));
                }
    }
    else if (time === 'night') {
        // Somebody else's galaxy, tipped toward us.
        for (let j = -44; j <= 44; j++)
            for (let i = -70; i <= 70; i++) {
                const [u, v] = [i * 0.94 + j * 0.34, (j * 0.94 - i * 0.34) / 0.42];
                const d = hypot(u, v) / 62;
                if (d > 1)
                    continue;
                const arm = 0.5 + 0.5 * cos(atan2(v, u) * 2 - d * 8.4);
                const b = (1 - d) ** 1.2 * (0.25 + 0.75 * arm ** 1.5) + max(0, 1 - d * 4.6);
                if (b > bayer(i + 200, j + 200) * 0.45)
                    screen(bg, 364 + i, 92 + j, mix([130, 170, 255], [255, 236, 206], clamp(1.4 - d * 3.4)), min(1, b * 1.1));
                if (speck(i, j, 515) < arm * (1 - d) * 0.09)
                    bg.set(364 + i, 92 + j, [236, 240, 255], 0.9);
            }
    }
    else {
        // Pillars in the nebula, dark against it, with new stars at their tips.
        for (const [X, top, w, k] of [[222, 58, 16, 1], [262, 96, 11, 2], [376, 78, 14, 3], [-12, 70, 18, 4], [484, 60, 16, 5], [102, 104, 13, 6]]) {
            for (let y = top; y < 230; y++) {
                const half = (w * (0.5 + 0.8 * noise(y / 17, k, 521))) * min(1, (y - top + 3) / 12) + (y - top) * 0.05;
                const mid = X + 9 * sin(y * 0.03 + k);
                for (let i = -half; i <= half; i++)
                    bg.set(mid + i, y, tone(tones('#1c0c26', '#341436', '#5c2448', '#a84a5c', '#ffb088'), 0.34 - (i / half) * 0.4 + (rough((X + i) / 6, y / 9, 522, 3) - 0.5) * 0.8 + max(0, 0.4 - (y - top) / 30), round(mid + i), y));
            }
            glowAt(bg, X + 9 * sin(top * 0.03 + k), top - 2, 17, 17, [255, 214, 236], 0.9);
        }
    }
    distance(c, 0.02);
    within(c, (p, m) => {
        // The highs are the stars', and the bass the light of whatever's out there.
        twinkle(p, m, { from: c.from, to: c.to, y0: 10, y1: 190, n: 90, seed: 531, span: [L, R] });
        const col = { dawn: [255, 150, 90], day: [170, 220, 255], dusk: [255, 120, 190], night: [150, 180, 255] }[time];
        const [x, y] = { dawn: [236, 92], day: [104, 78], dusk: [240, 84], night: [364, 92] }[time];
        const v = m.on ? m.bass : 0.3 + 0.1 * sin(m.clock * 0.7);
        glowAt(p, x, y, 74, 62, col, 0.12 + 0.5 * v);
    });
    distance(c, 0.03);
    within(c, (p, m) => {
        // Nearer ones stream by: the ship's under way, and more so when the song is.
        const go = m.clock * 13 + m.ran.energy * 60;
        for (let k = 0; k < 110; k++) {
            const z = 0.25 + speck(k, 1, 541) ** 2 * 1.4;
            const x = R - mod(speck(k, 2, 541) * 1400 + go * z, R - L);
            if (x < c.from || x > c.to)
                continue;
            const y = 8 + speck(k, 3, 541) * 190;
            const len = 1 + z * (3 + 15 * (m.on ? m.energy : 0.15));
            for (let i = 0; i < len; i++)
                p.set(x + i, y, k % 6 ? [226, 234, 255] : [255, 220, 176], (0.35 + 0.5 * z) * (1 - i / len));
        }
    });
    // Another ship of the fleet, a long way off to the side, its own gardens lit.
    c.touch.push({ id: 'fleet', kind: 'poke', x: 268, y: 110, w: 100, h: 40, far: true });
    within(c, (p, m) => {
        const [x, y] = [round(316 + 7 * sin(m.clock * 0.05)), round(134 + 2 * sin(m.clock * 0.23))];
        const s = m.since('fleet');
        const r = ramp(mix(t(hex('#a8b0c4')), [40, 50, 90], 0.25));
        paint(p, blob([[x - 40, y], [x - 28, y - 7], [x + 18, y - 8], [x + 42, y - 1], [x + 18, y + 6], [x - 28, y + 6]]), r, { sh: 4, hi: 1 });
        for (const e of [-20, -4, 12]) {
            paint(p, ell(x + e, y - 7, 7, 6).and((_, yy) => yy < y - 5), ramp(hex('#5ab08a')), { sh: 1, hi: 1, line: false });
            glowAt(p, x + e, y - 9, 11, 9, [150, 255, 190], 0.25 + 0.4 * m.mids + (s < 3 ? 0.4 * (1 - s / 3) : 0));
        }
        for (let k = 0; k < 11; k++)
            p.set(x - 26 + k * 5, y + 1, [255, 226, 160], s < 3 && mod(floor(s * 8), 11) === k ? 1 : 0.65);
        glowAt(p, x - 43, y, 18, 8, [130, 200, 255], 0.6 + 0.2 * m.pulse);
    });
    c.rate = 0.06;
    // --- the hall ---
    const RIB = ramp(mix(hex('#c4bca8'), pal.secondary, 0.08));
    const SKIN = tones('#6a7280', '#8a929c', '#a8aeb2', '#c4c8c4', '#dcdcd0');
    const FLOOR = 226;
    const lit = (x, y) => BAYS.some((m) => inPane(x, y, m));
    for (let y = T; y < FLOOR; y++)
        for (let x = L; x < R; x++) {
            if (lit(x, y))
                continue;
            const near = BAYS.reduce((a, m) => (abs(m - x) < abs(a - x) ? m : a), BAYS[0]);
            const d = BAY / 2 - abs(x - near);
            const edge = BAYS.some((m) => abs(m - x) < BAY && inPane(x, y, m, -4));
            if (edge)
                fg.set(x, y, RIB[(x < near) === (time !== 'dusk') ? 1 : 3]);
            else if (d < 6)
                fg.set(x, y, tone([RIB[1], RIB[2], RIB[3], RIB[4]], 0.5 + (x < near ? 0.3 : -0.3) * (d / 6), x, y));
            else
                fg.set(x, y, tone(SKIN, 0.44 + (rough(x / 16, y / 40, 551, 3) - 0.5) * 0.9 - (mod(y, 34) < 1 ? 0.35 : mod(y, 34) < 2 ? -0.2 : 0) - (y > 196 ? 0.16 : 0), x, y));
        }
    for (const m of BAYS) {
        // Bars, and the tracery at the top.
        for (let y = PANE.top + 6; y < PANE.foot; y++)
            for (const e of [-16, 15])
                if (y > 60 && inPane(m + e, y, m))
                    fg.rect(m + e, y, 2, 1, RIB[e < 0 ? 1 : 2]);
        for (const y of [86, 132, 168])
            for (let x = m - PANE.half; x < m + PANE.half; x++)
                if (inPane(x, y, m))
                    fg.rect(x, y, 1, 2, RIB[2]);
        for (let k = 0; k < 70; k++) {
            const a = (k / 70) * PI * 2;
            fg.rect(m + cos(a) * 15, 60 + sin(a) * 15, 2, 2, RIB[sin(a) < 0 ? 3 : 1]);
        }
        paint(fg, box(m - PANE.half - 5, PANE.foot, PANE.half * 2 + 11, 5), RIB, { sh: 2, hi: 1 });
    }
    // The gallery, with green over its edge.
    const IVY = tones('#16381f', '#23562b', '#37783a', '#5a9c4a', '#90c868');
    const q = rng(c.seed + 551);
    const hang = (x, y, len, k) => {
        for (let j = 0; j < len; j++) {
            const mx = x + sin(j * 0.13 + k) * 2.5;
            fg.set(mx, y + j, IVY[1]);
            if (j % 3 === 0)
                for (const e of [-1, 1]) {
                    const s = 1.4 + speck(j, k, 552) * 1.6;
                    paint(fg, ell(round(mx + e * 2.6), round(y + j + e), s, s * 0.8), ramp(IVY[1 + floor(speck(j, k + e, 553) * 3.4)]), { sh: 1, hi: 0, line: false });
                }
        }
    };
    for (const m of BAYS) {
        const x = m - BAY / 2;
        // A creeper up each rib, and down from the vault.
        for (let j = 0; j < 210; j++) {
            const w = 6 + 7 * noise(j / 17, m, 554) + (j < 60 ? (60 - j) * 0.12 : 0) + max(0, j - 170) * 0.3;
            for (let i = -w; i <= w; i++)
                if (rough((x + i) / 4, j / 4, 555, 3) > 0.5 + abs(i / w) * 0.22)
                    fg.set(x + i, T < 0 ? j + 14 : j + 14, tone(IVY, 0.5 + (rough((x + i) / 3, j / 3, 556, 2) - 0.5) * 1.6 - i * 0.02, round(x + i), j));
        }
        for (let k = 0; k < 7; k++)
            hang(x + (q() - 0.5) * 74, max(T, 0) + abs(k - 3) * 1.5, 18 + q() * 54, k + m);
    }
    const blooms = [];
    for (const m of BAYS)
        for (let k = 0; k < 9; k++) {
            const [x, y] = [m - BAY / 2 + (q() - 0.5) * 22, 26 + q() * 186];
            blooms.push({ x, y, k: blooms.length });
            for (let a = 0; a < 5; a++)
                fg.rect(x + cos(a * 1.257) * 2.4 - 0.5, y + sin(a * 1.257) * 2.4 - 0.5, 2, 2, hex(['#ff9ac0', '#fff0d8', '#ffb060'][k % 3]));
            fg.rect(x, y, 1, 1, hex('#ffe070'));
        }
    // The lamps that are their sun: long ones, down from the vault. Touch one to put them out, or light them.
    const lampsOn = c.is('lamps', true);
    const LAMP = { dawn: hex('#ffb89a'), day: hex('#fff4d4'), dusk: hex('#ffa058'), night: hex('#6a8cff') }[time];
    const power = { dawn: 0.6, day: 0.5, dusk: 0.75, night: 0.6 }[time];
    const hung = BAYS.map((m) => m);
    for (const x of hung) {
        fg.rect(x - 24, T, 1, 0 - T, RIB[0]);
        fg.rect(x + 24, T, 1, 0 - T, RIB[0]);
        paint(fg, box(x - 34, 0, 69, 6), ramp('#8a94a4'), { sh: 1, hi: 1 });
        c.touch.push({ id: 'lamps', kind: 'flip', x: x - 34, y: 0, w: 69, h: 18 });
        if (lampsOn)
            c.lights.push({ x, y: 216, rx: 120, ry: 110, col: LAMP, a: power });
    }
    if (lampsOn)
        c.emit.push((p) => {
            for (const x of hung)
                p.rect(x - 32, 6, 65, 2, mix(LAMP, [255, 255, 255], 0.5));
        });
    // Planters all along under the windows, and what's grown in them.
    floor3d(c, fg, FLOOR, 150, (u, v, x, y) => {
        const [a, b] = [mod(u, 30), mod(v, 12)];
        if (a < 1.2 || b < 0.5)
            return speck(floor(x / 2), y, 561) < 0.6 ? IVY[1] : hex('#6a6a68');
        return tone(tones('#7c7870', '#989286', '#b4ac9c', '#ccc4b0'), 0.5 + (speck(floor(u / 30), floor(v / 12), 562) - 0.5) * 0.5 + (rough(x / 7, y / 2, 563, 3) - 0.5) * 0.7, x, y);
    });
    for (let x = L; x < R; x++)
        for (let y = 206; y < 232; y++)
            fg.set(x, y, y < 209 ? RIB[y === 206 ? 4 : 3] : y > 229 ? RIB[0] : tone([RIB[1], RIB[2], RIB[3]], 0.42 + (mod(x, 62) < 2 ? -0.4 : 0) + (rough(x / 9, y / 5, 564, 2) - 0.5) * 0.4 - (y - 209) * 0.012, x, y));
    const FERN = [tones('#1c4426', '#2f6632', '#4c8a40', '#7cb254', '#b2d676'), tones('#1a4a3a', '#2a6e50', '#46926a', '#7cba88', '#bce0a8'), tones('#3e5020', '#5e7a2c', '#86a43c', '#b4ca58', '#dce888')];
    for (let k = 0; k < (R - L) / 7; k++)
        tuft(fg, L + k * 7 + q() * 5, 208, 0.7 + q() * 0.8, FERN[k % 3], q, 14);
    const beds = [];
    for (let k = 0; k < (R - L) / 13; k++) {
        const [x, y] = [L + k * 13 + q() * 9, 196 + q() * 14];
        const col = [pal.accent, hex('#ffd060'), hex('#f088b8'), hex('#fff2e0'), pal.primary][k % 5];
        fg.line(x, y, x + 1, 210, IVY[2]);
        paint(fg, ell(round(x), round(y), 3, 3), ramp(col), { sh: 1, hi: 1, line: false });
        fg.set(x, y, [255, 236, 140]);
        beds.push({ x, y, col, k });
    }
    // Fruit trees in tubs, that somebody's great-grandmother put there.
    for (const [x, y, s, kind] of [[-28, 250, 98, 0], [96, 246, 72, 1], [392, 246, 78, 2], [508, 250, 100, 0], [-186, 254, 92, 2], [676, 254, 92, 1]]) {
        shadow(fg, x, y + 2, 24, 0.3);
        paint(fg, poly([[x - 17, y - 16], [x + 17, y - 16], [x + 13, y + 2], [x - 13, y + 2]]), ramp('#b8744c'), { sh: 4, hi: 2 });
        paint(fg, box(x - 19, y - 20, 39, 5), ramp('#c88458'), { sh: 1, hi: 1 });
        leafy(fg, x, y - 18, s, kind === 1 ? tones('#7a3a5c', '#b0608a', '#e092b4', '#f8c4d4', '#ffeaf0') : FERN[kind === 0 ? 0 : 2], -1, 570 + x, { full: 0.8, tall: 0.74 });
        if (kind !== 1)
            for (let i = 0; i < 20; i++)
                paint(fg, ell(round(x + (speck(i, x, 571) - 0.5) * s * 0.72), round(y - 18 - s * (0.5 + speck(i, x + 9, 571) * 0.5)), 2, 2), ramp(kind ? '#f6d23c' : '#ff9434'), { sh: 1, hi: 1, line: false });
    }
    // The pond on the left, with a lip to sit on; lilies, and a fish or two.
    const [ox, oy] = [-86, 266];
    const pond = ell(ox, oy, 44, 10);
    paint(fg, ell(ox, oy + 1, 50, 14), ramp('#b4ac9c'), { sh: 3, hi: 2 });
    for (let j = 0; j < pond.h; j++)
        for (let i = 0; i < pond.w; i++)
            if (pond.bits[j * pond.w + i])
                fg.set(pond.x + i, pond.y + j, tone(tones('#123c4a', '#1c5a66', '#2f8088', '#6ab4ac'), 0.4 + (noise(i / 9, j / 1.4, 573) - 0.5) * 1.1 + j * 0.012, i, j));
    c.touch.push({ id: 'pond', kind: 'poke', x: ox - 46, y: oy - 14, w: 92, h: 28 });
    c.live.push((p, m) => {
        for (const [k, col] of [hex('#ff8a3c'), hex('#fff0e0'), hex('#f2c040')].entries()) {
            const a = m.clock * (0.32 + k * 0.05) * (k % 2 ? 1 : -1) + k * 2.2;
            const [x, y] = [ox + cos(a) * 30, oy + sin(a) * 5];
            const d = -sin(a) * (k % 2 ? 1 : -1) >= 0 ? 1 : -1;
            p.rect(x - 3, y, 6, 2, t(col));
            p.rect(x - d * 5, y, 2, 2, t(mix(col, [255, 255, 255], 0.4)));
        }
        for (const [x, y, k] of [[-22, -3, 0], [6, 4, 1], [24, -2, 2]]) {
            paint(p, ell(ox + x, oy + y, 6, 2), ramp(t(hex('#4a9a50'))), { sh: 1, hi: 1, line: false });
            // A lily opens to the middle of the song.
            const v = m.on ? bar(m, 2 + k, 7) : 0.4;
            for (let e = -2; e <= 2; e++)
                p.line(ox + x, oy + y - 1, ox + x + e * (0.6 + 1.6 * v), oy + y - 4 + abs(e) * 0.6, t(k === 1 ? hex('#ffc0dc') : hex('#fff4f0')));
            if (dark)
                glowAt(p, ox + x, oy + y - 3, 11, 8, [255, 200, 236], 0.25 + 0.5 * v);
        }
        const s = m.since('pond');
        if (s < 3)
            for (const e of [0, 0.4])
                if (s > e)
                    for (let g = 0; g < 50; g++) {
                        const [x, y] = [ox + cos(g * 0.126) * (s - e) * 18, oy + sin(g * 0.126) * (s - e) * 4.4];
                        if (pond.has(round(x), round(y)))
                            p.set(x, y, [220, 250, 255], 0.8 * (1 - s / 3));
                    }
    });
    // A bench, and a brass plate: they've all got names on.
    const bench = (x) => {
        shadow(fg, x, 257, 30, 0.28);
        for (const y of [230, 235])
            paint(fg, box(x - 28, y, 57, 4), ramp('#a06a44'), { sh: 1, hi: 1 });
        paint(fg, box(x - 30, 243, 61, 5), ramp('#b87c50'), { sh: 1, hi: 1 });
        for (const e of [-26, 24])
            paint(fg, limb([[x + e, 230], [x + e, 257]], [1.6, 1.6]), ramp('#4a5262'), { sh: 1, hi: 0 });
        fg.rect(x - 7, 231, 15, 3, hex('#e8c860'));
    };
    bench(160);
    bench(576);
    // How far there is to go: a board that's been counting since before anyone here was born.
    c.touch.push({ id: 'log', kind: 'poke', x: 314, y: 206, w: 54, h: 40 });
    shadow(fg, 340, 256, 22, 0.28);
    for (const x of [320, 358])
        paint(fg, box(x, 232, 3, 24), RIB, { sh: 1, hi: 0 });
    paint(fg, box(312, 206, 58, 30), ramp('#5a6474'), { sh: 2, hi: 2 });
    c.live.push((p, m) => {
        const s = m.since('log');
        p.rect(315, 209, 52, 24, [14, 34, 40]);
        const on = s < 5 ? [255, 214, 120] : [130, 246, 200];
        p.text(319, 211, s < 5 ? 'ARRIVING' : 'YEAR 214', on);
        p.text(319, 218, s < 5 ? 'IN 86 YRS' : 'OF 300', on, 0.8);
        for (let k = 0; k < 12; k++) {
            const v = m.on ? bar(m, k, 12) : 0.25;
            p.rect(318 + k * 4, 231 - v * 6, 3, 1 + v * 6, mix(on, vivid(pal.accent, 0.66), k / 12), 0.85);
        }
        glowAt(p, 341, 221, 40, 26, on, 0.24);
    });
    c.live.push((p, m) => {
        // Flowers in the beds open their light to the highs; those on the ribs to the middle.
        for (const o of beds) {
            if (o.x < c.from || o.x > c.to)
                continue;
            const v = m.on ? m.highs * (mod(o.k + m.near, 4) === 0 ? 0.35 + 0.65 * m.dip : 0.2) : dark ? 0.15 : 0;
            if (v > 0.06)
                glowAt(p, o.x, o.y, 9, 8, mix(o.col, [255, 255, 255], 0.3), v);
        }
        for (const o of blooms) {
            if (o.x < c.from || o.x > c.to)
                continue;
            const v = (m.on ? bar(m, 4 + (o.k % 4), 12) : 0.2) * (dark ? 0.75 : 0.35);
            if (v > 0.08)
                glowAt(p, o.x, o.y, 8, 8, [255, 190, 220], v);
        }
        if (lampsOn)
            for (const x of hung)
                if (x > c.from - 60 && x < c.to + 60)
                    glowAt(p, x, 8, 58, 24, LAMP, 0.36 + 0.14 * m.mids);
        // Bees, each on its round.
        for (let k = 0; k < 16; k++) {
            const [x, y] = [L + mod(k * 97 + sin(m.clock * 0.35 + k * 2) * 60, R - L), 196 + sin(m.clock * 1.3 + k * 1.7) * 13 - (k % 3) * 12];
            if (x < c.from || x > c.to || night)
                continue;
            p.rect(x, y, 2, 1, [255, 206, 70]);
            p.set(x + 2, y, INK);
            p.set(x + 1, y - 1 - (mod(floor(m.clock * 16) + k, 2)), [255, 255, 255], 0.7);
        }
        // By night, there are glowing moths instead.
        if (night)
            for (let k = 0; k < 14; k++) {
                const [x, y] = [L + mod(k * 83 + sin(m.clock * 0.25 + k) * 50, R - L), 120 + mod(k * 37, 100) + sin(m.clock * 0.9 + k * 2) * 10];
                const v = m.on ? 0.3 + 0.7 * m.highs : 0.5;
                p.rect(x - 1, y, 3, 1, [190, 255, 236], v);
                glowAt(p, x, y, 8, 8, [120, 240, 220], 0.7 * v);
            }
    });
    // The gardener: small, old, mended many times. It waters whatever's next; touch it and it looks up.
    c.touch.push({ id: 'gardener', kind: 'poke', x: 410, y: 222, w: 74, h: 46 });
    c.live.push((p, m) => {
        const s = m.since('gardener');
        const x = round(446 + 22 * sin(m.clock * 0.18));
        const y = 262 - (m.on ? round(1.6 * m.dip) : 0) - (s < 0.6 ? round(7 * sin((s / 0.6) * PI)) : 0);
        const d = cos(m.clock * 0.18) >= 0 ? 1 : -1;
        shadow(p, x, 263, 15, 0.32);
        const body = ramp(t(mix(hex('#d8b878'), pal.accent, 0.15)));
        for (const e of [-8, 0, 8])
            paint(p, ell(x + e, y - 2, 3, 3), ramp(t(hex('#4a4650'))), { sh: 1, hi: 1 });
        paint(p, box(x - 12, y - 20, 25, 16), body, { sh: 3, hi: 2 });
        p.rect(x - 6, y - 15, 7, 5, body[1]);
        p.rect(x + 4, y - 14, 5, 2, t(hex('#7aa0a8')));
        paint(p, limb([[x, y - 20], [x + d * 2, y - 27]], [1.6, 1.4]), body, { sh: 0, hi: 0 });
        paint(p, box(x + d * 3 - 8, y - 38, 17, 11), body, { sh: 2, hi: 1 });
        p.rect(x + d * 4 - 5, y - 36, 11, 7, [24, 34, 44]);
        const blink = mod(m.clock, 5) < 0.16;
        for (const e of [-3, 2])
            p.rect(x + d * 4 + e, y - (s < 2.5 ? 36 : 35), 2, blink ? 1 : 4, [150, 255, 190]);
        glowAt(p, x + d * 4, y - 33, 13, 10, [130, 255, 190], 0.35);
        // A plant of its own, on its head.
        p.rect(x + d * 3 - 2, y - 41, 5, 3, t(hex('#b8744c')));
        for (const e of [-1, 0, 1])
            p.line(x + d * 3, y - 41, x + d * 3 + e * (3 + (s < 2.5 ? 1 : 0)), y - 47 + abs(e), t(hex('#6ab050')));
        paint(p, limb([[x + d * 11, y - 15], [x + d * 20, y - 20]], [1.6, 1.4]), body, { sh: 0, hi: 0 });
        paint(p, box(x + d * 23 - 4, y - 24, 9, 8), ramp(t(hex('#5a8ab0'))), { sh: 1, hi: 1 });
        for (let k = 0; k < 9; k++) {
            const a = mod(m.clock * 1.6 + k / 9, 1);
            p.set(x + d * (28 + a * 7 + (k % 3)), y - 20 + a * a * 20, [170, 220, 250], 0.9 * (1 - a * 0.5));
        }
        const shade = { ambient: c.figure.ambient, rim: c.figure.rim.col, a: c.figure.rim.a, side: c.figure.rim.side };
        extra(p, 128, 252, { top: '#7a9a6a', bottom: '#5a4a5a', skin: '#8d5636', hair: '#d8d4d8', hairStyle: 'bun', arms: 'glass', shade }, m.t, 0.4 * m.energy, m.pace);
        extra(p, 188, 252, { top: '#e8a04a', bottom: '#4a6a8a', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'short', arms: m.energy > 0.55 ? 'up' : 'one', shade }, m.t + 1, 0.8 * m.energy, m.pace);
        extra(p, 566, 254, { top: '#c8584a', bottom: '#4a4a62', skin: '#eec1a0', hair: '#a04a2c', hairStyle: 'long', arms: 'fold', shade }, m.t, 0.4 * m.energy, m.pace);
        // Petals from the tree in blossom, and a small song in the leaves.
        for (let k = 0; k < 12; k++) {
            const a = mod(m.clock * 0.07 + k / 12, 1);
            p.rect(78 + mod(k * 17, 44) + sin(a * 9 + k) * 7, 190 + a * 76, 2, 1, t(hex('#ffc8dc')), 1 - a * 0.4);
        }
    });
    // Close to: big leaves from the next bed, and a vine hanging down.
    const { close, edge } = c;
    for (const e of [-1, 1]) {
        for (let k = 0; k < 15; k++) {
            const v = q();
            const x = (e < 0 ? edge.l : edge.r) - e * v * v * 86;
            const up2 = 74 * (0.35 + q() * 0.65) * (1.1 - v * 0.7);
            const lean = -e * (6 + q() * 26);
            const g = ramp(['#2c6a34', '#42823c', '#1f5030'][k % 3]);
            paint(close, limb([[x, B + 4], [x + lean * 0.4, B - up2 * 0.7]], [1.6, 1]), g, { sh: 0, hi: 0, line: false });
            paint(close, blob([[x + lean * 0.4, B - up2 * 0.6], [x + lean * 0.6 - 9, B - up2 * 0.9], [x + lean * 1.4, B - up2 - 9], [x + lean * 1.4 + 7, B - up2 * 0.76]]), g, { sh: 3, hi: 1 });
        }
        const x0 = e < 0 ? edge.l + 16 : edge.r - 16;
        for (let j = 0; j < 96; j++) {
            const x = x0 + sin(j * 0.07 + e) * 5;
            close.rect(x, T + j, 1, 1, IVY[1]);
            if (j % 6 === 0)
                for (const s of [-1, 1])
                    paint(close, ell(round(x + s * 5), T + j + s * 2, 4, 3), ramp(IVY[2 + (j % 12 ? 1 : 0)]), { sh: 1, hi: 1, line: false });
        }
    }
}
