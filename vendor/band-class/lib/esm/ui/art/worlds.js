/**
 * Band Class art — other worlds, from the ground: a city in the wall of a
 * canyon on Mars, and a forest where everything makes its own light. (Titan is
 * in titan.ts.)
 */
import { hex, mix, rng } from '../pixel';
import { bayer, noise, patch, rough, screen, speck, tone, vivid } from './canvas';
import { globe, twinkle } from './future';
import { bar } from './lights';
import { boulder, dye, folk, leafy, milkyWay, soil, tinter, tones, tuft } from './land';
import { daylight, isDark, sky } from './scenery';
import { INK, blob, box, distance, ell, extra, glowAt, growing, laid, limb, mod, paint, passing, poly, ramp, shadow, stands, within } from './stage';
const { abs, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math;
/** Heaps of cloud seen from above, heap in front of heap, bigger as they come. */
export function billows(p, c, o) {
    for (let y = o.y0, r = 0; y < o.y1; r++) {
        const v = (y - o.y0) / max(1, o.y1 - o.y0);
        const s = o.size[0] + (o.size[1] - o.size[0]) * v;
        for (let x = c.L - s + speck(r, 1, o.seed) * s, k = 0; x < c.R + s; x += s * 0.95, k++) {
            const g = s * (0.6 + speck(k, r, o.seed) * 0.75);
            const cy = y + (o.top?.(x) ?? 0) - speck(k, r + 40, o.seed) * s * 0.5;
            const lit = (speck(k, r + 80, o.seed) - 0.5) * 0.16;
            for (let j = -round(g * 0.8); j <= g; j++)
                for (let i = -round(g * 1.25); i <= g * 1.25; i++) {
                    const n = noise((x + i) / (s * 0.3), (cy + j) / (s * 0.22), o.seed + 3);
                    const d = (i / (g * 1.2)) ** 2 + (j / (g * 0.78)) ** 2 + (n - 0.5) * 0.6;
                    if (d > 1)
                        continue;
                    const [px, py] = [round(x + i), round(cy + j)];
                    const t = 0.5 - (j / g) * 0.5 + (i / g) * o.side * 0.22 + (n - 0.5) * 0.32 + lit;
                    p.set(px, py, mix(tone(o.cols, t, px, py), o.haze, o.mist * (1 - v * 0.8)));
                }
        }
        y += max(2, s * 0.42);
    }
}
// --- Mars -----------------------------------------------------------------------------------------
/** A canyon wall: buttresses and gullies cut in level beds, cliff over scree over cliff. `out(x)`: how far a buttress stands toward us. */
function strata(p, o) {
    const out = (x, y) => noise(x / o.wide + sin(y / 60) * 0.2, 1, o.seed) + 0.45 * noise(x / (o.wide * 0.37), y / 90, o.seed + 1) + 0.2 * noise(x / (o.wide * 0.13), y / 50, o.seed + 2);
    for (let x = o.from; x < o.till; x++) {
        const top = round(o.top(x) + (rough(x / 5, 2, o.seed + 3, 2) - 0.5) * 4);
        const to = typeof o.to === 'number' ? o.to : o.to(x);
        for (let y = top; y < to; y++) {
            const step = (y + 7 * noise(x / 60, 5, o.seed + 4) + out(x, y) * o.bed * 0.9) / o.bed;
            const f = step - floor(step);
            const hard = speck(floor(step), 1, o.seed + 5);
            // In each bed the cliff comes first, bright at its lip, and then what's fallen off it.
            const cliff = f < 0.35 + hard * 0.4;
            const face = (out(x - 1.6 * o.side, y) - out(x + 1.6 * o.side, y)) * -(o.wide / 9) * (cliff ? 1 : 0.5);
            let v = 0.44 + face * (o.k ?? 1) + (hard - 0.5) * 0.24 + (rough(x / 3, y / (cliff ? 6 : 2.4), o.seed + 6, 3) - 0.5) * 0.6;
            if (f < 0.09 || y < top + 2)
                v += 0.26;
            else if (cliff)
                v -= 0.05;
            else
                v += 0.1 - (f > 0.92 ? 0.2 : 0);
            const fade = o.mist * (0.55 + 0.6 * ((y - top) / max(1, to - top)));
            p.set(x, y, mix(tone(o.cols, v, x, y), o.haze, min(0.96, floor(fade * 12 + bayer(x, y)) / 12)));
        }
    }
}
/** Homes cut into the rock, tier over tier: arched windows with a sill, a ledge and a rail, gardens. Returns the windows. */
function cliffTown(p, o) {
    const out = [];
    for (const [r, y0] of o.rows.entries()) {
        for (let x = o.from; x < o.till; x++)
            if (!o.skip(x, y0)) {
                p.rect(x, y0 + 1, 1, 1, o.rock[o.rock.length - 1]);
                p.rect(x, y0 + 2, 1, 1, o.rock[1]);
                p.rect(x, y0 + 3, 1, 1, o.rock[0], 0.6);
                if (speck(floor(x / 6), r, o.seed) < 0.42)
                    for (let j = 0; j < 1 + speck(x, r, o.seed + 1) * o.size * 0.7; j++)
                        p.set(x, y0 + 1 - j + (speck(x, 3, o.seed) < 0.3 ? 3 : 0), o.green[floor(speck(x, j, o.seed + 2) * o.green.length)]);
            }
        for (let x = o.from + speck(r, 4, o.seed) * o.every, k = 0; x < o.till; x += o.every * (0.75 + speck(k, r + 9, o.seed) * 0.6), k++) {
            const big = speck(k, r, o.seed + 6) > 0.75;
            const [w, h] = [round(o.size * (big ? 1.5 : 0.85)), round(o.size * (big ? 1.7 : 1.35))];
            if (o.skip(x - w, y0) || o.skip(x + w * 2, y0))
                continue;
            const [wx, wy] = [round(x), y0 - h + (big ? 1 : 0)];
            for (let j = -1; j < h; j++)
                for (let i = -1; i <= w; i++) {
                    const arch = hypot(i - (w - 1) / 2, max(0, w / 2 - j)) <= w / 2 + 0.6;
                    const inner = arch && i >= 0 && i < w && j >= 0 && hypot(i - (w - 1) / 2, max(0, w / 2 - j)) <= w / 2 - 0.1;
                    if (inner)
                        p.set(wx + i, wy + j, mix(o.glass, [255, 255, 255], (i + j) % 7 === 0 ? 0.25 : 0));
                    else if (arch || j > w / 2)
                        p.set(wx + i, wy + j, o.rock[i < w / 2 ? 0 : o.rock.length - 2]);
                }
            out.push({ x: wx, y: wy, w, h, k: out.length });
        }
    }
    return out;
}
export function marscity(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const hours = {
        dawn: { sky: ['#8a6468', '#b48a84', '#d4b0a4', '#e8ccc4', '#d8dcea', '#c4dcfa'], amb: [222, 194, 196], fig: [246, 228, 226], rim: [190, 214, 255], sun: [170, 204, 255] },
        day: { sky: ['#a06c4c', '#c08a60', '#d8a878', '#eac498', '#f6dcb8'], amb: [255, 242, 226], fig: [255, 248, 236], rim: [255, 240, 214], rimA: 0.35, sun: [226, 236, 255] },
        dusk: { sky: ['#1e1628', '#402838', '#70464c', '#8c6a70', '#7a92c4', '#5c9cf6'], amb: [172, 138, 156], fig: [228, 204, 210], rim: [150, 194, 255], rimA: 0.7, sun: [140, 190, 255] },
        night: { sky: ['#05040c', '#0c0914', '#18121e', '#281c28', '#3e2a30'], amb: [104, 92, 122], fig: [190, 178, 198], rim: [255, 200, 140], sun: [170, 180, 220] },
    };
    const h = daylight(c, hours[time]);
    const dark = isDark(time);
    const night = time === 'night';
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[150, 286], [338, 288], [84, 290], [404, 290]];
    c.wall = [];
    c.gear = [304, 284];
    sky(c, L, T, R - L, 176 - T, { r: 6, hour: h, clouds: 0, stars: 1.8, arc: { x0: 96, x1: 322, hz: 150, top: 116 } });
    c.heaven.own = { glow: [136, 184, 255], face: [244, 250, 255] };
    if (night)
        milkyWay(c, 250, 120, 150, 36);
    // High thin cloud, of ice: it's blue where the sun is near.
    if (!night)
        for (let y = T; y < 120; y++)
            for (let x = L; x < R; x++) {
                const n = rough(x / 90 + y / 40, y / 7, 601, 4);
                if ((n - 0.56) * 5 > bayer(x, y))
                    bg.set(x, y, dark || time === 'dawn' ? [186, 204, 240] : [255, 244, 226], 0.4);
            }
    // Phobos, that's lumpy; and a blue star with a small grey one by it, which is everybody else.
    for (const [i, j] of [[-3, 0], [-2, -1], [-2, 0], [-2, 1], [-1, -2], [-1, -1], [-1, 0], [-1, 1], [0, -2], [0, -1], [0, 0], [0, 1], [0, 2], [1, -1], [1, 0], [1, 1], [2, 0], [2, 1], [3, 0]])
        bg.set(372 + i, 38 + j, mix(night ? [214, 200, 190] : [236, 222, 206], INK, i > 0 ? 0.3 : 0), night ? 1 : 0.7);
    c.touch.push({ id: 'earth', kind: 'poke', x: 62, y: 26, w: 32, h: 32, far: true });
    within(c, (p, m) => {
        // The highs are the stars', and Earth's.
        if (time !== 'day')
            twinkle(p, m, { from: c.from, to: c.to, y0: T + 4, y1: 104, n: night ? 70 : 22, seed: 603, span: [L, R] });
        const s = m.since('earth');
        const v = (time === 'day' ? 0.3 : 0.8) * (0.7 + 0.3 * (m.on ? m.highs : sin(m.clock) * 0.5 + 0.5)) + (s < 4 ? 0.4 : 0);
        glowAt(p, 78, 42, 15, 15, [110, 176, 255], min(1, v));
        p.rect(77, 41, 2, 2, [214, 236, 255], min(1, v + 0.2));
        p.set(82, 40, [226, 220, 214], v);
        if (s < 4)
            p.text(64, 50, 'HELLO', [190, 220, 255], min(1, 4 - s));
    });
    distance(c, 0.02);
    // --- the other side: four miles down and a hundred across ---
    const air = mix(hex(h.sky[h.sky.length - 1]), hex(h.sky[h.sky.length - 2]), 0.4);
    const ROCK = tones('#4a1e1c', '#76302a', '#a04a36', '#c46c4a', '#dc9468', '#f0bc90');
    const rock = dye(ROCK, h.amb);
    strata(bg, { from: L, till: R, top: (x) => 122 + 16 * noise(x / 80, 2, 611) - 8 * (noise(x / 30, 3, 611) > 0.6 ? 1 : 0), to: 190, cols: rock, side: h.side, seed: 612, wide: 26, bed: 9, haze: air, mist: night ? 0.62 : 0.74 });
    distance(c, 0.03);
    strata(bg, { from: L, till: R, top: (x) => 158 - 34 * max(0, 1 - abs(x - 150) / 74) ** 0.5 - 26 * max(0, 1 - abs(x - 268) / 36) ** 0.4 - 22 * max(0, 1 - abs(x + 90) / 70) ** 0.5 + 8 * noise(x / 24, 2, 613), to: 200, cols: rock, side: h.side, seed: 614, wide: 20, bed: 11, haze: air, mist: night ? 0.42 : 0.52 });
    const MIST = mix(air, [255, 255, 255], night ? 0 : 0.12);
    within(c, (p, m) => {
        // Morning fog in the canyon; the dust that's left of it by day.
        const [x0, x1] = [c.from, c.to];
        const at = patch((x, y) => noise((x - m.clock * 2) / 46, y / 9, 615) * 0.65 + noise((x - m.clock * 3.2) / 17, y / 5, 616) * 0.35, x0, x1, 4, 3);
        for (let y = 164; y < 200; y++) {
            const row = at(y);
            const e = min(1, (y - 164) / 14);
            for (let i = 0; i < row.length; i++) {
                // (The bass stirs it up off the floor.)
                const v = row[i] - 0.98 + e * ((time === 'dawn' ? 0.72 : 0.52) + 0.14 * m.bass);
                if (v > 0.03)
                    p.set(x0 + i, y, MIST, min(0.7, v * 2.4));
            }
        }
    });
    distance(c, 0.05);
    // --- the city, in the spurs to either side ---
    const lampsOn = c.is('city', time !== 'day');
    const green = dye(tones('#1e4a2a', '#387038', '#5e9a48', '#9cc868'), h.amb);
    const glass = dye([hex('#6a90a8')], h.amb)[0];
    const spurR = (x) => 176 - 98 * min(1, max(0, (x - 296) / 96)) ** 0.6 + 6 * noise(x / 18, 2, 621) + (x > 480 ? -6 : 0);
    const spurL = (x) => 178 - 84 * min(1, max(0, (96 - x) / 90)) ** 0.62 + 6 * noise(x / 18, 5, 621);
    strata(bg, { from: 290, till: R, top: spurR, to: 232, cols: rock, side: h.side, seed: 622, wide: 34, bed: 17, haze: air, mist: 0.16, k: 0.9 });
    strata(bg, { from: L, till: 104, top: spurL, to: 232, cols: rock, side: h.side, seed: 623, wide: 34, bed: 17, haze: air, mist: 0.16, k: 0.9 });
    const holes = [
        ...cliffTown(bg, { from: 300, till: min(R, 1000), rows: [98, 115, 132, 149, 166, 183, 200], every: 15, size: 6, skip: (x, y) => y - 13 < spurR(x) || noise(x / 34, y / 30, 624) > 0.66, rock, green, glass, seed: 625 }),
        ...cliffTown(bg, { from: L, till: 98, rows: [112, 129, 146, 163, 180, 197], every: 15, size: 6, skip: (x, y) => y - 13 < spurL(x) || noise(x / 34, y / 30, 626) > 0.66, rock, green, glass, seed: 627 }),
    ];
    // Halls with glass fronts, for everybody; a lift up the outside of the rock.
    const halls = [[404, 150, 44, 32], [18, 160, 38, 28]];
    for (const [x, y, w, hh] of halls) {
        paint(bg, box(x - 3, y - 3, w + 6, hh + 6), ramp(rock[4]), { sh: 2, hi: 1 });
        for (let j = 0; j < hh; j++)
            for (let i = 0; i < w; i++)
                bg.set(x + i, y + j, i % 7 === 0 || j % 9 === 0 ? rock[1] : mix(glass, [255, 255, 255], (i + j) % 13 < 2 ? 0.3 : 0));
    }
    for (const [x, top] of [[380, 92], [84, 146]]) {
        bg.rect(x, top, 1, 222 - top, dye([hex('#d8ccc0')], h.amb)[0]);
        bg.rect(x + 4, top, 1, 222 - top, dye([hex('#8a7a74')], h.amb)[0]);
    }
    c.touch.push({ id: 'city', kind: 'flip', x: 320, y: 90, w: 150, h: 110, far: true }, { id: 'city', kind: 'flip', x: -60, y: 110, w: 140, h: 90, far: true });
    within(c, (p, m) => {
        if (lampsOn)
            for (const o of holes) {
                if (o.x < c.from - 8 || o.x > c.to + 8)
                    continue;
                // The lower they live, the deeper they hear: the bottom tiers are the bass, the top the highs.
                const u = clamp01((206 - o.y) / 116);
                const v = m.on ? bar(m, floor(u * 9.99), 10) : 0.35 + 0.06 * sin(m.clock + o.k);
                const own = speck(o.k, 1, 631);
                if (own > 0.86)
                    continue;
                const col = mix([255, 176, 88], [255, 238, 190], v * 0.8 + own * 0.2);
                for (let j = 1; j < o.h; j++)
                    p.rect(o.x + (j < 2 ? 1 : 0), o.y + j, o.w - (j < 2 ? 2 : 0), 1, col, (dark ? 0.55 : 0.35) + 0.45 * v);
                if (o.k % 2 === 0)
                    glowAt(p, o.x + o.w / 2, o.y + o.h / 2, 11, 11, col, (dark ? 0.2 : 0.08) + 0.55 * v * v);
            }
        // The halls play the middle of it, a column of light for each part.
        if (lampsOn)
            for (const [n, [x, y, w, hh]] of halls.entries()) {
                for (let k = 0; k < w / 7 - 1; k++) {
                    const v = m.on ? bar(m, 3 + k + n, 12) : 0.4;
                    for (let j = 0; j < hh * v; j++)
                        p.rect(x + 1 + k * 7, y + hh - 1 - j, 6, 1, mix(vivid(pal.accent, 0.62), [255, 224, 150], j / hh), 0.62);
                }
                glowAt(p, x + w / 2, y + hh * 0.6, w, hh, [255, 190, 120], 0.2 + 0.3 * m.mids);
            }
        for (const [k, [x, top]] of [[380, 92], [84, 146]].entries()) {
            const y = top + 4 + (0.5 + 0.5 * sin(m.clock * (0.22 + k * 0.05) + k * 2)) * (206 - top);
            p.rect(x, y, 5, 7, [255, 240, 206]);
            glowAt(p, x + 2, y + 3, 10, 10, [255, 224, 160], 0.6);
        }
    });
    // The cable car, from one side to the other.
    const cable = (x) => 122 + ((x - 40) / 330) * -28 + sin(((x - 40) / 330) * PI) * 26;
    c.touch.push({ id: 'cable', kind: 'poke', x: 150, y: 106, w: 130, h: 40, far: true });
    within(c, (p, m) => {
        for (let x = max(40, c.from); x < min(370, c.to); x++)
            p.set(x, cable(x), t(INK), 0.75);
        const ring = m.since('cable');
        for (const e of [0, 1]) {
            const u = 0.5 + 0.47 * sin(m.clock * 0.09 + e * PI);
            const x = round(40 + u * 330);
            const y = round(cable(x));
            const g = ramp(t(e ? pal.primary : pal.accent));
            p.line(x, y, x, y + 5, t(INK));
            paint(p, box(x - 8, y + 5, 17, 10), g, { sh: 2, hi: 1 });
            for (let k = 0; k < 4; k++)
                p.rect(x - 7 + k * 4, y + 7, 3, 4, dark ? [255, 232, 170] : t(hex('#a8c8d8')));
            if (dark)
                glowAt(p, x, y + 10, 16, 12, [255, 220, 150], 0.55);
            if (ring < 2)
                p.text(x - 7, round(y - 8 - ring * 3), 'DING', [255, 250, 230], min(1, 2 - ring));
        }
    });
    distance(c, 0.1);
    // --- the canyon floor: domes with whole woods in them, a road ---
    const floorY = (x) => 190 + 4 * sin(x * 0.02) + 3 * noise(x / 26, 1, 641);
    const SAND = dye(tones('#6a2e24', '#924632', '#b86848', '#d48e64', '#eab88a'), h.amb, air, 0.1);
    for (let x = L; x < R; x++)
        for (let y = round(floorY(x)); y < 250; y++)
            bg.set(x, y, tone(SAND, 0.5 + (rough(x / 22, y / 3.4, 642, 4) - 0.5) * 1.3 + (y < floorY(x) + 2 ? 0.2 : 0), x, y));
    const DOMES = [[206, 199, 25, 18, 1], [342, 200, 23, 17, 3], [56, 200, 22, 15, 4], [128, 212, 38, 29, 0], [272, 214, 45, 32, 2], [-40, 214, 40, 28, 5], [436, 214, 36, 24, 6], [530, 213, 42, 29, 7]];
    const shell = dye([hex('#dce8ee')], h.amb)[0];
    for (const [x, y, rx, ry, k] of DOMES) {
        const s = ell(x, y, rx, ry).and((_, yy) => yy <= y);
        for (let j = 0; j < s.h; j++)
            for (let i = 0; i < s.w; i++)
                if (s.bits[j * s.w + i])
                    bg.set(s.x + i, s.y + j, mix(glass, SAND[3], 0.3), 0.55);
        for (let q = 0; q < rx / 3.4; q++) {
            const at = x + (speck(q, k, 643) - 0.5) * rx * 1.5;
            const tall = ry * (0.5 + 0.45 * (1 - ((at - x) / rx) ** 2)) * (0.75 + speck(q, k + 9, 643) * 0.3);
            leafy(bg, at, y, tall, q % 5 === 3 ? dye(tones('#9a4a6a', '#cc8098', '#f0b8c0', '#ffe4e0'), h.amb) : green, h.side, 644 + q + k * 20, { full: 0.9 });
        }
        for (let a = 0; a <= 60; a++) {
            const w = (a / 60) * PI;
            for (const f of [1, 0.62, 0.22])
                bg.set(x - cos(w) * rx * f, y - sin(w) * ry, shell, f === 1 ? 1 : 0.6);
        }
        for (const f of [0.38, 0.72])
            for (let i = -rx * sqrt(1 - f * f); i < rx * sqrt(1 - f * f); i++)
                bg.set(x + i, y - ry * f, shell, 0.55);
        bg.rect(x - rx - 2, y, rx * 2 + 5, 3, SAND[4]);
        bg.rect(x - rx - 2, y + 2, rx * 2 + 5, 1, SAND[0]);
    }
    within(c, (p, m) => {
        // Each dome warms with the voices, in its turn; and a rover or two along the road.
        for (const [x, y, rx, ry, k] of DOMES) {
            const v = m.on ? bar(m, 2 + (k % 5), 9) : 0.35;
            glowAt(p, x, y - ry * 0.3, rx * 1.15, ry * 1.3, k % 3 ? [255, 210, 130] : [150, 255, 200], (dark ? 0.3 : 0.05) + (dark ? 0.45 : 0.2) * v);
        }
        for (let k = 0; k < 4; k++) {
            const d = k % 2 ? -1 : 1;
            const x = L + mod(k * 210 + d * m.clock * (7 + k), R - L);
            const y = 218 + (k % 2) * 4;
            if (x < c.from - 20 || x > c.to + 20)
                continue;
            p.rect(x - 5, y - 5, 10, 3, t(k % 2 ? hex('#f0ece4') : pal.accent));
            p.rect(x - 2 + d, y - 8, 5, 3, t(hex('#6a90a8')));
            for (const e of [-4, 0, 4])
                p.rect(x + e - 1, y - 2, 2, 2, t(INK));
            if (dark)
                glowAt(p, x + d * 11, y - 3, 12, 5, [255, 240, 200], 0.6);
            for (let q = 0; q < 6; q++)
                p.set(x - d * (7 + q * 3), y - 1 - speck(q, floor(m.clock * 6), 3) * 3, SAND[4], 0.6 - q * 0.09);
        }
    });
    c.touch.push({ id: 'devil', kind: 'poke', x: 180, y: 176, w: 60, h: 50, far: true });
    within(c, (p, m) => {
        // A dust devil wanders by, and leans with the bass.
        const s = passing(m, 'devil', 37, 18, 22);
        if (s >= 18 || night)
            return;
        const x = 110 + s * 13;
        const a = min(1, s, 18 - s);
        for (let j = 0; j < 58; j++) {
            const w = 2 + (j / 58) ** 1.6 * 11;
            const mid = x + sin(j * 0.09 - m.clock * 2) * 3 + (j / 58) ** 2 * (6 + 9 * m.bass);
            for (let i = -w; i <= w; i++)
                if (0.3 + 0.7 * sin(i * 0.8 + j * 0.5 - m.clock * 13) > bayer(round(mid + i), j) * 1.2)
                    p.set(mid + i, 204 - j, SAND[4], a * 0.6 * (1 - j / 74));
        }
    });
    c.rate = 0.18;
    // --- our terrace, under glass ---
    const EDGE = 238;
    const PAVE = tones('#6e3628', '#944e38', '#b46a4c', '#d08c68', '#e6b08c');
    for (let y = EDGE; y < B; y++)
        for (let x = L; x < R; x++) {
            const z = 100 / (y - 160);
            const [u, v] = [(x - 240) * z, 60 * z];
            const row = floor(v / 7);
            const cu = u / 22 + (row % 2) * 0.5;
            const joint = mod(cu, 1) < z * 0.05 || mod(v / 7, 1) < 0.05 * z;
            // Every so often, a tile with a star on it.
            const star = speck(floor(cu), row, 651) > 0.86 && abs(mod(cu, 1) - 0.5) + abs(mod(v / 7, 1) - 0.5) < 0.34;
            fg.set(x, y, joint ? PAVE[0] : star ? mix(hex('#5a8a9a'), PAVE[2], noise(x / 4, y / 2, 652) * 0.6) : tone(PAVE, 0.5 + (speck(floor(cu), row, 653) - 0.5) * 0.4 + (rough(x / 6, y / 2, 654, 3) - 0.5) * 0.7, x, y));
        }
    laidAt(c, 160, EDGE);
    // The parapet, of the same rock, with a trough of something green all along it.
    for (let x = L; x < R; x++)
        for (let y = 227; y < 243; y++) {
            const block = floor((x + (y < 235 ? 0 : 13)) / 26);
            fg.set(x, y, y < 230 ? PAVE[y === 227 ? 4 : 3] : mod(x + (y < 235 ? 0 : 13), 26) < 1 || y === 235 ? PAVE[0] : tone(PAVE, 0.34 + (speck(block, y < 235 ? 1 : 2, 655) - 0.5) * 0.3 + (rough(x / 4, y / 3, 656, 2) - 0.5) * 0.6 - (y - 230) * 0.008, x, y));
        }
    const q = rng(c.seed + 65);
    const LEAF = [tones('#1e4a2a', '#35703a', '#56984a', '#8cc464', '#c4e490'), tones('#2a4a44', '#42706a', '#68988c', '#9cc4b0', '#d0e8d4')];
    for (let k = 0; k < (R - L) / 9; k++) {
        const x = L + k * 9 + q() * 6;
        if (mod(x, 160) > 118)
            continue;
        tuft(fg, x, 227, 0.4 + q() * 0.45, LEAF[k % 2], q, 10);
        if (k % 3 === 0)
            paint(fg, ell(round(x), round(219 - q() * 4), 2, 2), ramp([pal.accent, hex('#ffd878'), hex('#ff9a8a')][k % 9 % 3]), { sh: 1, hi: 1, line: false });
    }
    // The ribs of the glass that keeps the air in: all but not there, but for the light along them.
    const ribs = [-150, 40, 440, 630].map((x) => Array.from({ length: 420 }, (_, k) => {
        const u = k / 419;
        return [x + (240 - x) * (u * u * 0.62), 227 - (227 - T + 12) * sin((u * PI) / 2) ** 0.9];
    }));
    for (const [n, r] of ribs.entries())
        for (const [x, y] of r) {
            fg.rect(x, y, 2, 2, n % 3 ? hex('#cfd4d8') : hex('#a8aeb6'));
            fg.set(x + (n < 2 ? 2 : -1), y, hex('#6a5a5a'));
        }
    c.live.push((p, m) => {
        for (const [n, r] of ribs.entries())
            for (let k = n % 2; k < 5; k++) {
                const u = mod(k / 5 + m.clock * 0.02, 1);
                const [x, y] = r[floor(u * 419)];
                const v = m.on ? m.highs * (mod(k + n + m.near, 3) === 0 ? 0.4 + 0.6 * m.dip : 0.25) : 0.25;
                glowAt(p, x + 1, y + 1, 9, 9, dark ? [255, 220, 170] : [255, 255, 255], v);
            }
    });
    // On the left, the way home: a door in the rock.
    const wall = (y) => -46 + 9 * noise(y / 24, 2, 661) + (y > 230 ? (y - 230) * 0.5 : 0) + max(0, 60 - y) * 0.35;
    if (L < -40) {
        strata(fg, { from: L, till: -20, top: () => T, to: (x) => 262, cols: ROCK, side: 1, seed: 662, wide: 30, bed: 34, haze: [0, 0, 0], mist: 0 });
        // (Back to the open air, past where the rock stops.)
        for (let y = T; y < 262; y++)
            for (let x = floor(wall(y)); x < -19; x++) {
                if (y >= 227) {
                    fg.set(x, y, y >= 243 ? tone(PAVE, 0.4 + (rough(x / 6, y / 2, 654, 3) - 0.5) * 0.7, x, y) : PAVE[y < 230 ? 3 : 1]);
                    continue;
                }
                fg.data[(round(y + fg.oy) * fg.w + round(x + fg.ox)) * 4 + 3] = 0;
            }
    }
    const dx = -96;
    const homeOn = c.is('home', dark);
    c.touch.push({ id: 'home', kind: 'flip', x: dx - 34, y: 150, w: 74, h: 110 });
    paint(fg, blob([[dx - 20, 262], [dx - 20, 206], [dx - 12, 192], [dx + 12, 192], [dx + 20, 206], [dx + 20, 262]], 4), ramp('#e0b08a'), { sh: 3, hi: 2 });
    paint(fg, blob([[dx - 14, 262], [dx - 14, 209], [dx - 8, 199], [dx + 8, 199], [dx + 14, 209], [dx + 14, 262]], 4), ramp(mix(pal.primary, hex('#3a6a78'), 0.4)), { sh: 3, hi: 1 });
    paint(fg, ell(dx, 220, 5, 5), ramp('#f0dcb0'), { sh: 1, hi: 1 });
    fg.text(dx - 5, 241, '114', hex('#f6ead0'));
    for (const [x, y] of [[dx - 40, 168], [dx + 26, 168], [dx - 8, 158]])
        paint(fg, blob([[x - 2, y + 22], [x - 2, y + 6], [x + 7, y - 3], [x + 16, y + 6], [x + 16, y + 22]], 4), ramp('#e0b08a'), { sh: 2, hi: 1 });
    if (homeOn)
        c.lights.push({ x: dx + 10, y: 256, rx: 90, ry: 50, col: [255, 190, 120], a: 0.8 });
    c.live.push((p, m) => {
        for (const [k, [x, y]] of [[dx - 40, 168], [dx + 26, 168], [dx - 8, 158]].entries()) {
            paint(p, blob([[x, y + 20], [x, y + 7], [x + 7, y], [x + 14, y + 7], [x + 14, y + 20]], 4), ramp(homeOn ? [255, 206, 126] : t(hex('#54788c'))), { sh: homeOn ? 0 : 2, hi: 1, line: false });
            p.rect(x + 7, y + 2, 1, 18, t(hex('#a86a4a')));
            if (homeOn)
                glowAt(p, x + 7, y + 11, 24, 24, [255, 186, 104], 0.25 + 0.4 * bar(m, k * 3, 9));
        }
        paint(p, ell(dx, 220, 3, 3), ramp(homeOn ? [255, 214, 140] : t(hex('#54788c'))), { sh: 0, hi: 0, line: false });
    });
    // Lanterns on the wall. The rover, plugged in. The water, that came up as ice.
    for (const x of [58, 206, 330, 478]) {
        paint(fg, box(x - 4, 219, 9, 8), ramp('#a86a4a'), { sh: 1, hi: 1 });
        paint(fg, blob([[x - 4, 218], [x - 5, 211], [x, 205], [x + 5, 211], [x + 4, 218]]), ramp(lampsOn ? '#ffe0a0' : '#c8c4bc'), { sh: 1, hi: 1 });
        if (!lampsOn)
            continue;
        c.lights.push({ x, y: 246, rx: 66, ry: 34, col: [255, 196, 120], a: 0.6 });
        c.live.push((p, m) => {
            paint(p, blob([[x - 3, 217], [x - 4, 211], [x, 207], [x + 4, 211], [x + 3, 217]]), ramp([255, 226, 160]), { sh: 0, hi: 1, line: false });
            glowAt(p, x, 212, 22, 20, [255, 196, 110], (dark ? 0.45 : 0.2) + 0.35 * m.bass);
        });
    }
    const rx = 552;
    shadow(fg, rx, 264, 46, 0.32);
    for (const e of [-28, 0, 28]) {
        paint(fg, ell(rx + e, 255, 9, 9), ramp('#4a4450'), { sh: 3, hi: 2 });
        paint(fg, ell(rx + e, 255, 4, 4), ramp('#c8c0b8'), { sh: 1, hi: 1 });
    }
    paint(fg, blob([[rx - 40, 248], [rx - 38, 236], [rx - 10, 232], [rx + 2, 214], [rx + 30, 214], [rx + 40, 234], [rx + 40, 248]], 4), ramp(mix(hex('#ece6dc'), pal.secondary, 0.12)), { sh: 5, hi: 2 });
    paint(fg, blob([[rx + 1, 232], [rx + 7, 218], [rx + 27, 218], [rx + 35, 232]], 4), ramp('#5a88a0'), { sh: 2, hi: 2 });
    fg.rect(rx - 36, 241, 72, 2, pal.accent);
    fg.text(rx - 33, 235, 'DUSTY', hex('#7a4a3a'));
    fg.rect(rx - 24, 204, 2, 28, hex('#8a8088'));
    paint(fg, ell(rx - 23, 202, 9, 4), ramp('#e8e4dc'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'rover', kind: 'poke', x: rx - 42, y: 198, w: 84, h: 66 });
    c.live.push((p, m) => {
        const s = m.since('rover');
        const v = dark || s < 4 ? 1 : 0;
        if (v)
            glowAt(p, rx - 46, 240, 30, 14, [255, 242, 206], 0.6);
        p.rect(rx - 41, 238, 2, 5, v ? [255, 250, 226] : t(hex('#d8d0c0')));
        if (s < 1.8)
            p.text(rx - 12, round(204 - s * 5), 'BEEP BEEP', [255, 250, 230], min(1, 1.8 - s));
        for (let k = 0; k < 5; k++)
            p.rect(rx + 18 + k * 4, 244, 3, 2, k / 5 < 0.2 + 0.8 * (m.on ? m.energy : 0.5) ? [130, 255, 170] : t(hex('#5a5058')));
    });
    // A tree of their own, in a tub, and a telescope somebody's left pointed at home.
    for (const [x, y, s, k] of [[14, 258, 66, 1], [470, 260, 58, 2], [668, 262, 80, 3]]) {
        shadow(fg, x, y + 1, 17, 0.3);
        paint(fg, poly([[x - 13, y - 13], [x + 13, y - 13], [x + 10, y + 1], [x - 10, y + 1]]), ramp('#5a8a98'), { sh: 3, hi: 1 });
        leafy(fg, x, y - 12, s, k === 2 ? tones('#7a4a24', '#ac7630', '#d8a440', '#f4cc64', '#ffeca0') : LEAF[0], h.side, 670 + k, { full: 0.8, tall: 0.74 });
    }
    c.live.push((p, m) => {
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, 124, 254, { top: '#e8e0d4', bottom: '#5a6a8a', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'bun', arms: m.energy > 0.55 ? 'up' : 'one', shade }, m.t, 0.7 * m.energy, m.pace);
        extra(p, 368, 254, { top: '#c8703c', bottom: '#4a4458', skin: '#eec1a0', hair: '#a04a2c', hairStyle: 'short', arms: 'glass', shade }, m.t + 1, 0.5 * m.energy, m.pace);
        extra(p, 392, 256, { top: '#4f9a8a', bottom: '#6a4a4a', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'long', arms: 'fold', shade }, m.t, 0.5 * m.energy, m.pace);
        // A child with a red balloon, which stands straight up: no wind in here.
        folk(p, 440, 262, 25, 3, mod(m.near, 2) && m.on ? 1 : 0, t);
        const by = 206 - (m.on ? 2 * m.dip : sin(m.clock));
        p.line(446, 250, 447, by + 9, t([240, 236, 230]), 0.7);
        paint(p, ell(447, round(by), 7, 9), ramp(t(hex('#e2453a'))), { sh: 2, hi: 2 });
    });
    // Close to: rock on the one hand, leaves on the other.
    const { close, edge } = c;
    boulder(close, edge.l + 6, B + 4, 58, 52, ROCK, 1, 681);
    boulder(close, edge.l + 58, B + 6, 34, 24, ROCK, 1, 682);
    for (let k = 0; k < 18; k++) {
        const v = q();
        const x = edge.r - v * v * 86;
        const up = 72 * (0.35 + q() * 0.65) * (1.1 - v * 0.8);
        const g = ramp(['#3c7a40', '#5a9448', '#2c5c38'][k % 3]);
        paint(close, limb([[x, B + 4], [x - 8, B - up * 0.6]], [1.5, 1]), g, { sh: 0, hi: 0, line: false });
        paint(close, blob([[x - 8, B - up * 0.55], [x - 17, B - up * 0.9], [x - 20 - q() * 10, B - up - 6], [x - 5, B - up * 0.8]]), g, { sh: 2, hi: 1 });
    }
}
const clamp01 = (v) => max(0, min(1, v));
/** The floor's down, and what's painted after it stands on it. */
const laidAt = (c, hz, y0) => laid(c, hz, y0);
/** A mushroom as tall as a house: a stem that swells at its foot, a cap with pale spots, gills under it. Gives where its gills are. */
function toadstool(p, x, y, tall, w, o) {
    const bend = o.bend ?? 0;
    const top = y - tall;
    const put = (a, b, col) => p.set(a, b, mix(col, o.haze, o.far));
    for (let j = 0; j < tall; j++) {
        const v = j / tall;
        const mid = x + bend * v * v;
        const half = w * (0.1 + 0.05 * (1 - v) + 0.16 * max(0, 0.16 - v) / 0.16 + 0.07 * max(0, v - 0.86) / 0.14);
        for (let i = -half; i <= half; i++)
            put(mid + i, y - j, tone(o.stem, 0.5 + (i / half) * o.side * 0.34 + (noise((x + i) / 2, j / 15, o.seed) - 0.5) * 0.5 - (mod(j, tall * 0.42) < 2 && j > 9 ? 0.25 : 0), round(mid + i), y - j));
    }
    const cx = x + bend;
    const hh = w * (0.5 + 0.34 * speck(o.seed, 7, 3));
    // Gills first, seen from under, then the cap over them.
    for (let i = -w * 0.94; i <= w * 0.94; i++) {
        const dip = w * 0.15 * sqrt(max(0, 1 - (i / (w * 0.94)) ** 2));
        for (let j = 0; j < dip; j++)
            put(cx + i, top + j, mod(round(i), 3) === 0 ? o.stem[0] : mix(o.stem[2], o.cap[1], 0.5));
    }
    for (let j = 0; j <= hh; j++)
        for (let i = -w; i <= w; i++) {
            const e = i / w;
            const lip = 2 * (1 - abs(e)) + (noise((cx + i) / 5, 3, o.seed) - 0.5) * 2;
            if (j / hh > sqrt(max(0, 1 - abs(e) ** 2.1)) + 0.02)
                continue;
            const spot = noise((i + o.seed * 7) / (w * 0.19), j / (w * 0.13), o.seed + 4) > 0.72;
            put(cx + i, top - j + (j < 2 ? lip * 0.4 : 0), spot ? tone([o.cap[3], [255, 250, 236]], 0.4 + (j / hh) * 0.6, round(cx + i), top - j) : tone(o.cap, 0.3 + (j / hh) * 0.55 + e * o.side * 0.26 + (rough((cx + i) / 9, j / 6, o.seed + 2, 2) - 0.5) * 0.34, round(cx + i), top - j));
        }
    return [cx, top];
}
export function glowjungle(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const hours = {
        dawn: { sky: ['#3a3a7a', '#6e5a9e', '#b482b8', '#eaaebc', '#ffdcc4'], amb: [196, 176, 208], fig: [236, 222, 238], rim: [255, 206, 190] },
        day: { sky: ['#1e6e86', '#3a96a0', '#6cbcb0', '#a8dcc0', '#dcf2d2'], amb: [214, 240, 224], fig: [244, 252, 242], rim: [220, 255, 220], sun: [250, 255, 214] },
        dusk: { sky: ['#1c1450', '#4a2274', '#8c3488', '#d0588c', '#ff9a90'], amb: [150, 118, 170], fig: [222, 196, 226], rim: [255, 150, 200], sun: [255, 170, 150] },
        night: { sky: ['#03041a', '#0a0c34', '#171652', '#2a2470', '#403a8c'], amb: [78, 92, 146], fig: [178, 190, 234], rim: [120, 255, 220], rimA: 0.65 },
    };
    const h = daylight(c, hours[time]);
    const night = time === 'night';
    // By day it's only just alight; at night it's the only light there is.
    const power = { dawn: 0.55, day: 0.28, dusk: 0.8, night: 1 }[time];
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[150, 286], [340, 288], [84, 290], [406, 290]];
    c.wall = [];
    c.gear = [304, 284];
    sky(c, L, T, R - L, 186 - T, { r: 11, hour: h, clouds: 0, stars: 1.9, arc: { x0: 200, x1: 420, hz: 168, top: 128 } });
    if (night)
        milkyWay(c, 400, 240, 160, 40);
    // The other moon, the big one: it stays, as wide as a hand, cratered and banded.
    const phase = { dawn: [-0.7, -0.2, 0.5], day: [0.5, -0.7, 0.2], dusk: [0.8, 0, 0.4], night: [0.35, -0.25, 0.9] }[time];
    const MOON = time === 'day' ? tones('#7cb8b4', '#94c8c0', '#acd8cc', '#c8e8d8') : tones('#7a5a9c', '#a07cb8', '#c8a4d0', '#ecd0e4', '#fff0f4');
    globe(bg, c, {
        x: 116, y: 66, r: 37.2, sun: phase, dark: hex(h.sky[1]), air: time === 'day' ? [214, 250, 232] : [226, 190, 255], halo: 9,
        face: (u, v, x, y) => {
            let k = 0.5 + (rough(u * 3 + 4, v * 3 + 2, 701, 4) - 0.5) * 1.5;
            for (const [a, b, r] of [[-0.35, -0.2, 0.17], [0.2, 0.3, 0.13], [0.3, -0.36, 0.1], [-0.1, 0.5, 0.09], [-0.55, 0.24, 0.08]]) {
                const d = hypot(u - a, v - b) / r;
                if (d < 1)
                    k -= d > 0.8 ? -0.3 : 0.24;
            }
            return tone(MOON, k, x, y);
        },
    });
    if (time !== 'day')
        within(c, (p, m) => twinkle(p, m, { from: c.from, to: c.to, y0: T + 4, y1: 110, n: night ? 70 : 26, seed: 703, span: [L, R], at: (x, y) => hypot(x - 116, y - 66) > 44 }));
    distance(c, 0.02);
    const haze = mix(hex(h.sky[h.sky.length - 1]), hex(h.sky[h.sky.length - 2]), 0.5);
    // --- the forest, a long way in ---
    const HUES = [hex('#38f0d0'), hex('#b46cff'), hex('#ff68c0'), hex('#5aa8ff'), vivid(pal.accent, 0.64), hex('#a8ff70')];
    const capsOn = c.is('caps', true);
    /** Lit from within, more the darker it is. */
    const inner = mix(h.amb, [255, 255, 255], capsOn ? 0.75 * power : 0);
    const capOf = (k, amb = inner) => dye([tones('#0c4a58', '#127a80', '#24aea4', '#7ae4cc', '#c8fff0'), tones('#34186a', '#5a30a0', '#8c58d4', '#c09af4', '#ecdcff'), tones('#6a1450', '#a82a78', '#e0589c', '#ff9cc4', '#ffdcec'), tones('#142c74', '#2456ac', '#4888dc', '#90c0fa', '#d8ecff'), tones('#6a2c1c', '#a8502c', '#e08444', '#ffbc74', '#ffe8c0'), tones('#2a5418', '#4a8428', '#7cb83c', '#b8e468', '#ecffb8')][mod(k, 6)], amb);
    const stem = dye(tones('#5a5674', '#8480a0', '#b2aec8', '#dcd8e8', '#f8f4fa'), h.amb);
    const caps = [];
    const forest = (o) => {
        const from = caps.length;
        for (let k = 0; k < o.n; k++) {
            const x = round(L - 20 + ((k + speck(k, 1, o.seed)) / o.n) * (R - L + 40));
            if (o.not?.(x))
                continue;
            const tall = o.tall[0] + (o.tall[1] - o.tall[0]) * speck(k, 2, o.seed);
            const w = o.wide * (0.6 + speck(k, 3, o.seed) * 0.7);
            const hue = floor(speck(k, 4, o.seed) * 6);
            const [cx, cy] = toadstool(bg, x, o.base, round(tall), w, { cap: capOf(hue), stem, side: h.side, seed: o.seed + k, haze, far: o.far, bend: (speck(k, 5, o.seed) - 0.5) * tall * 0.24 });
            caps.push({ x: cx, y: cy, w, h: w * 0.44, col: HUES[hue], k: caps.length });
        }
        return caps.slice(from);
    };
    /** Moss and undergrowth from `y` down. */
    const moss = (y, to, far, seed) => {
        const cols = dye(tones('#0c2a34', '#154a4a', '#23705c', '#46a07a', '#8ad8a0'), h.amb, haze, far);
        for (let x = L; x < R; x++)
            for (let j = round(y(x) + (rough(x / 4, 1, seed, 2) - 0.5) * 9); j < to; j++)
                bg.set(x, j, tone(cols, 0.56 + (rough(x / 6, j / 4, seed + 1, 3) - 0.5) * 1.3 - (j - y(x)) * 0.008, x, j));
    };
    /** The caps light from under, each a bar of the song: how it falls down the stem is how loud its part is. */
    const alight = (own, a) => within(c, (p, m) => {
        if (!capsOn)
            return;
        for (const o of own) {
            if (o.x < c.from - o.w || o.x > c.to + o.w)
                continue;
            // The big ones have the bass, the small ones the highs.
            const u = clamp01(1 - (o.w - 9) / 34);
            const v = m.on ? bar(m, round(u * 9), 10) : 0.4 + 0.12 * sin(m.clock * 0.8 + o.k);
            const b = a * power * (0.3 + 0.7 * v);
            for (let i = -o.w * 0.86; i <= o.w * 0.86; i += 3) {
                const long = o.w * (0.1 + 0.34 * v) * sqrt(max(0, 1 - (i / (o.w * 0.9)) ** 2));
                for (let j = 1; j < long; j++)
                    p.set(o.x + i, o.y + j, mix(o.col, [255, 255, 255], 0.5 * (1 - j / long)), b * (1 - j / long));
            }
            glowAt(p, o.x, o.y + o.w * 0.12, o.w * 1.25, o.w * 0.75, o.col, 0.62 * b);
        }
    });
    const f1 = forest({ n: 26, base: 184, tall: [24, 62], wide: 13, far: 0.62, seed: 710 });
    moss((x) => 172 - 9 * noise(x / 44, 1, 711), 200, 0.5, 712);
    alight(f1, 0.6);
    distance(c, 0.05);
    const f2 = forest({ n: 13, base: 200, tall: [58, 112], wide: 25, far: 0.34, seed: 743, not: (x) => abs(x - 250) < 58 });
    // Vines from one to another, with lights strung on them that nobody hung.
    const posts = [...f2].sort((u, v) => u.x - v.x);
    const vines = posts.slice(1).flatMap((v, k) => {
        const u = posts[k];
        const w = v.x - u.x;
        return w < 24 || w > 190 ? [] : [{ x0: u.x, y0: u.y + 3, w, drop: v.y - u.y, sag: 8 + w * 0.14 * (0.6 + speck(k, 4, 731)), k }];
    });
    const vineCol = dye([hex('#1c4a48')], h.amb, haze, 0.25)[0];
    const onVine = (v, u) => [v.x0 + v.w * u, v.y0 + 4 * v.sag * u * (1 - u) + v.drop * u];
    for (const v of vines)
        for (let i = 0; i <= 200; i++)
            bg.set(...onVine(v, i / 200), vineCol);
    moss((x) => 188 - 8 * noise(x / 36, 4, 721), 214, 0.3, 722);
    alight(f2, 0.85);
    within(c, (p, m) => {
        // The middle of the song runs along the vines.
        for (const v of vines)
            for (let i = 1; i < 10; i++) {
                const [x, y] = onVine(v, i / 10);
                if (x < c.from || x > c.to)
                    continue;
                const wave = m.on ? max(0, 1 - mod(m.t / 2 - i / 10 - v.k * 0.3, 1) * 2.2) * m.mids : 0.25;
                const col = HUES[(v.k + (i >> 2)) % 6];
                p.rect(x, y + 1, 1, 2, mix(col, [255, 255, 255], 0.4), power * (0.4 + 0.6 * wave));
                if (wave > 0.1)
                    glowAt(p, x, y + 2, 7, 7, col, power * wave);
            }
    });
    distance(c, 0.1);
    // --- a stream, that comes down in the middle, shining ---
    moss((x) => 206 - 10 * min(1, max(0, (abs(x - 250) - 40) / 130)) - 5 * noise(x / 30, 6, 741), 250, 0.14, 742);
    const FALL = { x: 254, y0: 142, y1: 204, w: 19 };
    const crag = dye(tones('#1a2a44', '#2a4462', '#446888', '#74a0b4', '#b4dcd8'), h.amb, haze, 0.16);
    for (const [x, y, w, hh, k] of [[228, 208, 28, 74, 1], [284, 208, 30, 66, 2], [256, 160, 30, 26, 3], [200, 210, 22, 34, 4], [314, 210, 22, 30, 5]])
        boulder(bg, x, y, w, hh, crag, h.side, 750 + k);
    for (let j = 0; j < 66; j++)
        bg.rect(FALL.x - 5 - j / 11, FALL.y0 + j, 11 + j / 5.5, 1, crag[0]);
    const bank = (y) => {
        const v = (y - 202) / 40;
        return [250 - 34 * v + 12 * sin(v * 5), 9 + v * 30];
    };
    const inStream = (x, y) => y >= 202 && y < 246 && abs(x - bank(y)[0]) < bank(y)[1] + (noise(x / 5, y / 3, 751) - 0.5) * 5;
    const WET = dye(tones('#0a3a5a', '#125a7c', '#1f86a0', '#54c4c8', '#b8fff0'), h.amb);
    for (let y = 202; y < 246; y++)
        for (let x = 150; x < 330; x++)
            if (inStream(x, y))
                bg.set(x, y, tone(WET, 0.45 + (noise(x / 9, y / 1.6, 752) - 0.5) * 1.2, x, y));
    for (let k = 0; k < 46; k++) {
        const [x, y] = [L + speck(k, 1, 753) * (R - L), 206 + speck(k, 2, 753) * 26];
        if (inStream(x, y) || abs(x - 254) < 34)
            continue;
        fern(bg, x, y, 13 + speck(k, 3, 753) * 13, dye(tones('#0e3a3c', '#1a5e50', '#2f8a66', '#62c088', '#b0f0b4'), h.amb, haze, 0.1), k, 0.2);
    }
    const f3 = [[-64, 214, 96, 39, 1], [66, 210, 78, 29, 0], [372, 212, 98, 38, 2], [462, 208, 66, 24, 3], [578, 214, 108, 41, 5], [-168, 212, 84, 34, 3], [700, 212, 90, 36, 1]].map(([x, y, tall, w, hue], k) => {
        const [cx, cy] = toadstool(bg, x, y, tall, w, { cap: capOf(hue), stem, side: h.side, seed: 760 + k, haze, far: 0.06, bend: (k % 2 ? 1 : -1) * 9 });
        return { x: cx, y: cy, w, h: w * 0.44, col: HUES[hue], k };
    });
    c.touch.push({ id: 'caps', kind: 'flip', x: 330, y: 92, w: 92, h: 60, far: true }, { id: 'caps', kind: 'flip', x: 30, y: 112, w: 70, h: 50, far: true }, { id: 'stream', kind: 'poke', x: 200, y: 140, w: 100, h: 90, far: true });
    alight(f3, 1);
    within(c, (p, m) => {
        // The water carries light down with it: the more bass, the more light.
        const s = m.since('stream');
        const v = (m.on ? 0.35 + 0.65 * m.bass : 0.45) + (s < 3 ? 0.5 * (1 - s / 3) : 0);
        for (let j = 0; j < FALL.y1 - FALL.y0; j++) {
            const half = 4 + (j / 62) * 6;
            for (let i = -half; i <= half; i++) {
                const n = noise((FALL.x + i) / 1.6, (j - m.clock * 44) / 8, 755);
                p.set(FALL.x + i, FALL.y0 + j, t(n > 0.6 ? [236, 255, 250] : n > 0.38 ? [130, 226, 224] : [50, 140, 170]));
                if (n > 0.55)
                    screen(p, FALL.x + i, FALL.y0 + j, [110, 255, 226], power * v * 0.6);
            }
        }
        glowAt(p, FALL.x, 176, 26, 46, [80, 255, 220], power * v * 0.5);
        glowAt(p, FALL.x, 204, 32, 11, [200, 255, 244], 0.3 + 0.4 * power * v);
        for (let k = 0; k < 46; k++) {
            const u = mod(speck(k, 1, 756) + m.roll * 0.03, 1);
            const y = 203 + u * 42;
            const [mid, half] = bank(y);
            const x = mid + (speck(k, 2, 756) - 0.5) * half * 1.7;
            const b = power * v * (0.5 + 0.5 * sin(k * 3 + m.clock * 2));
            p.rect(x, y, 2 + u * 4, 1, [170, 255, 236], 0.3 + 0.6 * max(0, b));
            if (k % 4 === 0)
                glowAt(p, x, y, 9, 4, [70, 240, 220], max(0, b) * 0.8);
        }
    });
    // Lanterns that are alive: they squeeze to go up, on the beat, and drift between.
    const jellies = Array.from({ length: 9 }, (_, k) => ({ x: speck(k, 1, 771) * 1000, y: 84 + speck(k, 2, 771) * 92, s: 5 + speck(k, 3, 771) * 8, col: HUES[k % 6], k }));
    c.touch.push({ id: 'lanterns', kind: 'poke', x: 150, y: 80, w: 190, h: 60, far: true });
    c.liveBg.push((p, m) => {
        const away = m.since('lanterns');
        for (const o of jellies) {
            const x = L - 20 + mod(o.x + m.clock * (2.4 + (o.k % 3)), R - L + 40);
            if (x < c.from - 16 || x > c.to + 16)
                continue;
            const own = m.on ? (mod(m.near + o.k, 2) === 0 ? m.dip : 0.1) : max(0, sin(m.clock * 1.4 + o.k * 2)) ** 2 * 0.7;
            const y = o.y + 7 * sin(m.clock * 0.4 + o.k) - 5 * own * (m.on ? m.bass : 1) - (away < 5 ? 26 * sin((away / 5) * PI) : 0);
            const [w, hh] = [o.s * (1 - 0.2 * own), o.s * (0.8 + 0.28 * own)];
            const a = 0.45 + 0.55 * power;
            glowAt(p, x, y, o.s * 2.6, o.s * 2.4, o.col, (0.3 + 0.55 * own) * (0.35 + 0.65 * power));
            for (let j = -hh; j <= 1; j++) {
                const half = w * sqrt(max(0, 1 - (j / hh) ** 2));
                for (let i = -half; i <= half; i++)
                    p.set(x + i, y + j, mix(o.col, [255, 255, 255], abs(i) > half - 1.2 || j < -hh + 1.2 ? 0.55 : (mod(round(i), 4) === 0 ? 0.35 : 0.08)), a * 0.7);
            }
            p.rect(x - 1, y - hh * 0.5, 3, 3, [255, 255, 240], 0.9);
            for (let e = -2; e <= 2; e++)
                for (let j = 1; j < o.s * (1.5 - abs(e) * 0.2); j++)
                    p.set(x + e * w * 0.38 + sin(j * 0.4 - m.clock * 2.6 + e) * (1 + j * 0.09), y + j, mix(o.col, [255, 255, 255], 0.3), a * 0.8 * (1 - j / (o.s * 1.7)));
        }
    });
    // Something overhead that we never see the top of trails its hair down at either side, with a light at each end.
    const hair = [];
    const STRAND = dye(tones('#123c44', '#1e5e5a', '#348a74', '#6cc49c'), inner);
    for (let k = 0; k < 74; k++) {
        const e = k % 2 ? 1 : -1;
        const x = 240 + e * (176 + speck(k, 1, 775) ** 0.8 * 330);
        if (x < L || x > R)
            continue;
        const long = (24 + speck(k, 2, 775) * 74) * (0.45 + 0.55 * min(1, abs(x - 240) / 300)) - min(0, T) * 0.5;
        for (let j = 0; j < long; j++) {
            const mx = x + sin(j * 0.06 + k) * 1.6;
            bg.set(mx, T + j, STRAND[k % 3]);
            if (j % 5 === k % 5)
                for (const s of [-1, 1])
                    bg.rect(mx + s * 1.5 - 0.5, T + j, 2, 1, STRAND[1 + (k + j) % 3]);
        }
        hair.push({ x: x + sin(long * 0.06 + k) * 1.6, y: T + long, k });
    }
    c.liveBg.push((p, m) => {
        for (const o of hair) {
            if (o.x < c.from || o.x > c.to)
                continue;
            const v = m.on ? bar(m, 5 + (o.k % 5), 10) : 0.35 + 0.15 * sin(m.clock + o.k);
            const col = HUES[(o.k >> 1) % 6];
            p.rect(o.x - 1, o.y, 2, 3, mix(col, [255, 255, 255], 0.45), 0.35 + 0.65 * power);
            glowAt(p, o.x, o.y + 1, 9, 9, col, power * (0.15 + 0.75 * v));
        }
    });
    c.rate = 0.24;
    // --- the bank we've stopped on ---
    const brow = (x) => 235 - 9 * min(1, max(0, (abs(x - 240) - 130) / 190)) + 4 * noise(x / 26, 1, 781) + (rough(x / 6, 2, 781, 2) - 0.5) * 4;
    soil(fg, c, { y0: brow, cols: tones('#103038', '#1c5050', '#2f7862', '#58a47c', '#98d8a0'), horizon: 162, seed: 782, grit: 0.004 });
    const q = rng(c.seed + 78);
    const paths = [];
    growing(c, () => {
        // Trodden earth across it, with roots that light where they surface.
        for (let x = L; x < R; x++)
            for (let y = 262; y < 294; y++) {
                const e = 1 - abs(y - 278 - 4 * sin(x * 0.014)) / (11 + 3 * noise(x / 16, 1, 783));
                if (e > bayer(x, y) * 0.45)
                    fg.set(x, y, tone(tones('#2c2444', '#443a60', '#62567e', '#8a7ca0', '#b8aac4'), 0.5 + (rough(x / 7, y / 2.2, 784, 3) - 0.5) * 1.3, x, y));
            }
        for (let k = 0; k < 9; k++) {
            let [x, y] = [L + (k / 9) * (R - L) + q() * 40, 264 + q() * 26];
            const d = k % 2 ? -1 : 1;
            for (let i = 0; i < 90; i++) {
                x += d * 0.9;
                y += sin(i * 0.11 + k * 2) * 0.32;
                fg.rect(x, y, 1, 2, hex('#7a6c9a'));
                fg.set(x, y + 2, hex('#241c38'));
                if (i % 3 === 0)
                    paths.push({ x, y, k, u: i / 90 });
            }
        }
        for (let k = 0; k < (R - L) / 4; k++) {
            const x = L + q() * (R - L);
            const y = brow(x) + 2 + q() * (B - brow(x));
            if (y > 260 && y < 296)
                continue;
            tuft(fg, x, y, 0.4 + (y - 226) / 130, [tones('#0e3a3c', '#1c6456', '#34946c', '#6ccc90', '#c0f8bc'), tones('#2a2458', '#4a3c88', '#7660b8', '#a890e0', '#dccaff')][k % 5 === 0 ? 1 : 0], q, 9);
        }
    });
    c.live.push((p, m) => {
        // Along the roots goes the bass, away from us, like something thinking.
        for (const o of paths) {
            if (o.x < c.from || o.x > c.to)
                continue;
            const v = m.on ? max(0, 1 - mod(m.t / 4 - o.u - o.k * 0.23, 1) * 3) * m.bass : 0.2 + 0.15 * sin(m.clock + o.u * 9);
            if (v < 0.08)
                continue;
            p.set(o.x, o.y, mix(HUES[o.k % 4], [255, 255, 255], 0.4), power * min(1, 0.3 + v));
            if (v > 0.3 && round(o.u * 90) % 9 === 0)
                glowAt(p, o.x, o.y, 11, 6, HUES[o.k % 4], power * v);
        }
    });
    // Mushrooms our own size, in rings and rows; touch any to put the whole wood's lights out, or on.
    const small = [];
    for (const [x, y, tall, w, hue] of [[-104, 256, 74, 40, 2], [-52, 262, 38, 20, 0], [28, 250, 40, 19, 3], [48, 258, 22, 12, 4], [434, 254, 52, 26, 1], [462, 262, 27, 15, 5], [402, 246, 20, 10, 0], [566, 258, 78, 38, 0], [612, 264, 34, 18, 2], [520, 250, 24, 12, 3], [-170, 262, 60, 30, 5], [690, 262, 60, 30, 4]]) {
        shadow(fg, x, y, w * 0.5, 0.3);
        const [cx, cy] = toadstool(fg, x, y, tall, w, { cap: capOf(hue, [255, 255, 255]), stem: tones('#5a5674', '#8480a0', '#b2aec8', '#dcd8e8', '#f8f4fa'), side: h.side, seed: 790 + x, haze: [0, 0, 0], far: 0, bend: (speck(x, 1, 791) - 0.5) * tall * 0.2 });
        small.push({ x: cx, y: cy, w, h: w * 0.44, col: HUES[hue], k: small.length });
        if (capsOn)
            c.lights.push({ x, y: y - tall * 0.3, rx: w * 3.2, ry: w * 1.8 + 14, col: HUES[hue], a: 0.85 * power });
    }
    c.touch.push({ id: 'caps', kind: 'flip', x: -144, y: 164, w: 82, h: 92 }, { id: 'caps', kind: 'flip', x: 408, y: 188, w: 66, h: 74 }, { id: 'caps', kind: 'flip', x: 528, y: 162, w: 78, h: 96 });
    c.live.push((p, m) => {
        if (!capsOn)
            return;
        for (const o of small) {
            if (o.x < c.from - o.w || o.x > c.to + o.w)
                continue;
            const u = clamp01(1 - (o.w - 10) / 28);
            const v = m.on ? bar(m, round(u * 9), 10) : 0.4 + 0.12 * sin(m.clock * 0.8 + o.k);
            const b = (0.25 + 0.75 * power) * (0.35 + 0.65 * v);
            for (let i = -o.w * 0.86; i <= o.w * 0.86; i += 3) {
                const long = o.w * (0.14 + 0.36 * v) * sqrt(max(0, 1 - (i / (o.w * 0.9)) ** 2));
                for (let j = 1; j < long; j++)
                    p.set(o.x + i, o.y + j, mix(o.col, [255, 255, 255], 0.55 * (1 - j / long)), b * (1 - j / long));
            }
            // Its spots, too.
            for (let k = 0; k < 6; k++)
                glowAt(p, o.x + (speck(k, o.k, 792) - 0.5) * o.w * 1.4, o.y - speck(k, o.k, 793) * o.h * 0.6 - 2, 6, 5, o.col, b * 0.6);
            glowAt(p, o.x, o.y + o.w * 0.14, o.w * 1.4, o.w * 0.9, o.col, 0.6 * b);
        }
    });
    // Ferns that uncurl for the middle of the song, and curl up again when it stops; touched, they shut.
    const FERNS = [[-14, 262, 48, 0], [84, 254, 34, 1], [376, 256, 36, 3], [496, 262, 52, 1], [646, 264, 46, 0], [-140, 270, 44, 3]];
    for (const [x, y] of FERNS)
        stands(c, box(x - 2, y - 18, 5, 18), y);
    c.touch.push({ id: 'fern', kind: 'poke', x: 64, y: 216, w: 42, h: 42 }, { id: 'fern', kind: 'poke', x: 352, y: 216, w: 46, h: 42 }, { id: 'fern', kind: 'poke', x: 468, y: 206, w: 56, h: 58 }, { id: 'fern', kind: 'poke', x: -40, y: 210, w: 52, h: 54 });
    const FROND = tones('#0e4440', '#1a7060', '#34a478', '#78dc9c', '#d0ffd0').map(t);
    c.live.push((p, m) => {
        const s = m.since('fern');
        const shut = s < 4 ? sin(min(1, s / 0.6) * (PI / 2)) * min(1, 4 - s) : 0;
        for (const [n, [x, y, size, hue]] of FERNS.entries()) {
            if (x < c.from - size || x > c.to + size)
                continue;
            const open = max(0, (m.on ? 0.34 + 0.66 * bar(m, 3 + (n % 4), 10) : 0.55 + 0.08 * sin(m.clock * 0.5 + n)) - shut * 0.8);
            const tips = fern(p, x, y, size, FROND, n, 1 - open);
            for (const [i, j] of tips)
                glowAt(p, i, j, 8, 8, HUES[hue], power * (0.25 + 0.6 * open));
        }
    });
    // Somebody who lives here: six feet, one lamp on its nose, and in no hurry.
    c.touch.push({ id: 'native', kind: 'poke', x: 60, y: 246, w: 100, h: 30 });
    c.live.push((p, m) => {
        const s = m.since('native');
        const at = m.clock * 0.13;
        const x = round(108 + 40 * sin(at));
        const d = cos(at) >= 0 ? 1 : -1;
        const y = 266 - (s < 0.7 ? round(10 * sin((s / 0.7) * PI)) : 0);
        const nod = m.on ? round(2 * m.dip) : 0;
        shadow(p, x, 267, 15, 0.3);
        const g = ramp(t(hex('#8a78d0')));
        for (let k = 0; k < 6; k++)
            p.rect(x - 11 + k * 4, y - 3 - (mod(floor(m.clock * 5) + k, 3) === 0 ? 1 : 0), 2, 4, g[k % 2 ? 1 : 0]);
        paint(p, blob([[x - 15, y - 4], [x - 12, y - 13], [x, y - 16], [x + 12, y - 12], [x + 14, y - 4], [x, y - 1]]), g, { sh: 3, hi: 2 });
        for (let k = 0; k < 4; k++) {
            const v = m.on ? bar(m, k * 2 + 1, 9) : 0.4;
            p.rect(x - 8 + k * 5, y - 12 + abs(k - 1.5), 2, 2, mix(HUES[k], [255, 255, 255], v * 0.6));
            glowAt(p, x - 7 + k * 5, y - 11, 6, 6, HUES[k], v * (0.3 + 0.7 * power));
        }
        const hx = x + d * 15;
        paint(p, ell(hx, y - 9 + nod, 6, 5), g, { sh: 1, hi: 1 });
        p.rect(hx + d * 2 - 1, y - 11 + nod, 2, mod(m.clock, 4.6) < 0.15 ? 1 : 3, INK);
        p.set(hx + d * 2, y - 11 + nod, [255, 255, 255]);
        p.line(hx, y - 13 + nod, hx + d * 7, y - 20 + nod, g[1]);
        p.rect(hx + d * 7 - 1, y - 22 + nod, 3, 3, [255, 246, 190]);
        glowAt(p, hx + d * 7, y - 21 + nod, 16, 15, [255, 226, 130], (0.35 + 0.65 * power) * (0.6 + 0.4 * m.pulse) + (s < 2 ? 0.3 : 0));
    });
    // Two who came to write it all down, and have stopped writing.
    c.live.push((p, m) => {
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, 176, 253, { top: '#f0a040', bottom: '#4a4e70', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: m.energy > 0.5 ? 'up' : 'glass', shade }, m.t, 0.7 * m.energy, m.pace);
        extra(p, 344, 252, { top: '#e8e4ee', bottom: '#5a4a6a', skin: '#eec1a0', hair: '#c8662c', hairStyle: 'cap', arms: 'one', shade }, m.t + 1, 0.6 * m.energy, m.pace);
        // Spores: the highs.
        for (let k = 0; k < 80; k++) {
            const x = L + mod(speck(k, 1, 795) * 900 + m.clock * 3 + sin(m.clock * 0.5 + k) * 9, R - L);
            if (x < c.from || x > c.to)
                continue;
            const y = 70 + mod(speck(k, 2, 795) * 210 - m.clock * (4 + (k % 4)), 210);
            const v = m.on ? 0.25 + 0.75 * m.highs * (mod(k + m.near, 3) === 0 ? 0.4 + 0.6 * m.dip : 0.5) : 0.35 + 0.2 * sin(m.clock * 1.5 + k);
            p.set(x, y, mix(HUES[k % 6], [255, 255, 255], 0.5), (0.4 + 0.6 * power) * v);
            if (k % 5 === 0)
                glowAt(p, x, y, 6, 6, HUES[k % 6], power * v * 0.8);
        }
    });
    // Close to: fronds, and one more cap than you'd noticed.
    const { close, edge } = c;
    const pale = tones('#2a7a70', '#48a88c', '#7cd4a8', '#c0f8cc', '#eefff0');
    for (const e of [-1, 1]) {
        const x0 = e < 0 ? edge.l : edge.r;
        for (let k = 0; k < 6; k++)
            fern(close, x0 - e * (4 + k * 14), B + 6, 86 - k * 11, pale, k + (e > 0 ? 9 : 0), 0.15);
        toadstool(close, x0 - e * 34, B + 6, 54, 24, { cap: capOf(e < 0 ? 1 : 2, [255, 255, 255]), stem, side: h.side, seed: 797 + e, haze: [0, 0, 0], far: 0 });
    }
    if (capsOn)
        c.front.push((p, m) => {
            for (const e of [-1, 1]) {
                const x = (e < 0 ? edge.l : edge.r) - e * 34;
                glowAt(p, x - c.past, B - 44, 40, 26, HUES[e < 0 ? 1 : 2], power * (0.15 + 0.35 * m.bass));
            }
        });
}
/** A fern: fronds out from (x, y), `curl` 0 (open) to 1 (rolled up tight). Gives the tips. */
function fern(p, x, y, size, cols, seed, curl) {
    const tips = [];
    for (let f = 0; f < 5; f++) {
        const lean = (f - 2) * 0.42 + (speck(f, 1, seed) - 0.5) * 0.2;
        const long = size * (0.8 + speck(f, 2, seed) * 0.3) * (1 - abs(f - 2) * 0.07);
        let [a, b] = [x, y];
        let dir = lean * 0.45;
        const n = round(long);
        for (let i = 0; i < n; i++) {
            const u = i / n;
            // Straight up first, then over; rolled up, the end of it goes round and round.
            dir += (lean * 0.9 / n) + (u > 1 - curl * 0.75 ? ((f < 2 ? -1 : 1) * curl * 13) / n : (f < 2 ? -0.5 : 0.5) * u * 1.6 / n);
            a += sin(dir);
            b -= cos(dir);
            p.set(a, b, cols[1]);
            if (i % 2 === 0 && i > 3) {
                const w = (1 - u) * size * 0.17 * (1 - curl * 0.55) + 0.8;
                for (const e of [-1, 1])
                    for (let j = 1; j <= w; j++)
                        p.set(a + e * j * cos(dir), b + e * j * sin(dir) + j * 0.35, cols[min(4, 2 + (j > w * 0.5 ? 1 : 0) + (e > 0 ? 0 : (i % 4 ? 0 : 1)))]);
            }
        }
        tips.push([a, b]);
    }
    return tips;
}
