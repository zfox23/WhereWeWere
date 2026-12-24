/**
 * Band Class art — the path of a thousand gates up a mountain in Japan, off
 * the user's photograph: orange posts with black feet, so close together that
 * they make a tunnel, the light coming in between them.
 */
import { hex, mix, rng } from '../pixel';
import { noise, rough, speck, tone } from './canvas';
import { DECK, low } from './city';
import { bar, fireflies } from './lights';
import { clouds, dye, soil, tinter, tones, tuft } from './land';
import { daylight, isDark, sky } from './scenery';
import { shadeOf } from './abroad';
import { blades, chaff, grit } from './wild';
import { INK, blob, box, distance, ell, extra, glowAt, growing, laid, limb, mod, paint, poly, ramp, shadow, within } from './stage';
const { abs, ceil, floor, max, min, round, sin } = Math;
const VERMILION = tones('#6a1c10', '#a8300f', '#e2541a', '#fb7f2c', '#ffb45c');
/** One gate, its feet at `y`, `s` px to its unit: 100 between the posts, 128 high. */
function gate(p, x, y, s, cols, side, seed, haze, far) {
    const [half, tall, r] = [50 * s, 128 * s, max(0.8, 6 * s)];
    const put = (i, j, v, own = cols) => p.set(x + i, j, mix(tone(own, v, round(x + i), round(j)), haze, far));
    const black = tones('#14101a', '#241e28', '#3c343e');
    for (const e of [-1, 1])
        for (let j = 0; j < tall; j++)
            for (let i = -ceil(r); i <= r; i++) {
                if (abs(i) > r)
                    continue;
                const v = 0.52 + (i / r) * side * 0.34 + (rough(i / 2 + seed, j / 26, seed, 2) - 0.5) * 0.3;
                put(e * half + i, y - j, v, j < tall * 0.2 ? black : cols);
            }
    // A tie beam, a lintel over it that turns up a little at its ends, and a dark cap.
    const beam = (top, thick, over, lift, own = cols) => {
        const w = half + over * s;
        for (let i = -round(w); i <= w; i++)
            for (let j = 0; j < max(1, thick * s); j++)
                put(i, y - tall + top * s + j - lift * s * (i / w) ** 4, 0.72 - (j / max(1, thick * s)) * 0.5, own);
    };
    beam(20, 7, 8, 0);
    beam(-2, 9, 18, 5);
    beam(-6, 4, 21, 6, black);
    if (s > 0.55)
        for (let j = 0; j < 11 * s; j++)
            for (let i = -5 * s; i <= 5 * s; i++)
                put(i, y - tall + 7 * s + j, abs(i) > 4 * s ? 0.1 : 0.12, black);
}
/** A stone fox on its plinth, a red bib round its neck, facing `d`. */
function fox(p, x, y, d, s) {
    const st = ramp('#b4aea4');
    const at = (a, b) => [x + a * d * s, y - b * s];
    shadow(p, x, y, round(18 * s), 0.34);
    paint(p, box(x - 15 * s, y - 24 * s, 30 * s, 24 * s), ramp('#8e8880'), { sh: 3, hi: 1 });
    paint(p, box(x - 18 * s, y - 28 * s, 36 * s, 5 * s), ramp('#a49e94'), { sh: 1, hi: 1 });
    paint(p, limb([at(-9, 31), at(-17, 46), at(-12, 62), at(-15, 70)], [3 * s, 5 * s, 4 * s, 1.2 * s]), st, { sh: 2, hi: 1 });
    paint(p, blob([at(-10, 28), at(-11, 40), at(-2, 52), at(5, 54), at(9, 44), at(9, 28)]), st, { sh: 3, hi: 1 });
    paint(p, limb([at(7, 46), at(9, 29)], [2.8 * s, 2.2 * s]), st, { sh: 1, hi: 1 });
    paint(p, blob([at(-1, 54), at(0, 66), at(7, 68), at(13, 62), at(19, 58), at(13, 55), at(6, 52)]), st, { sh: 2, hi: 1 });
    for (const e of [1, 5])
        paint(p, poly([at(e - 1, 65), at(e, 76), at(e + 4, 66)]), st, { sh: 1, hi: 0 });
    paint(p, blob([at(-2, 54), at(8, 53), at(11, 47), at(5, 41), at(-1, 47)]), ramp('#c8281e'), { sh: 1, hi: 1 });
    p.rect(at(10, 62)[0], at(10, 62)[1], 2, 1, INK);
}
/** A stone lantern, `s` times 60 px tall. */
function lantern(p, x, y, s) {
    const st = ramp('#9a968c');
    shadow(p, x, y, round(13 * s), 0.3);
    paint(p, box(x - 9 * s, y - 6 * s, 19 * s, 6 * s), st, { sh: 1, hi: 1 });
    paint(p, box(x - 4 * s, y - 32 * s, 9 * s, 27 * s), st, { sh: 2, hi: 1 });
    paint(p, box(x - 9 * s, y - 36 * s, 19 * s, 5 * s), st, { sh: 1, hi: 1 });
    paint(p, box(x - 7 * s, y - 49 * s, 15 * s, 13 * s), st, { sh: 1, hi: 1 });
    p.rect(x - 4 * s, y - 47 * s, 9 * s, 9 * s, INK);
    paint(p, poly([[x - 14 * s, y - 48 * s], [x - 5 * s, y - 57 * s], [x + 6 * s, y - 57 * s], [x + 15 * s, y - 48 * s]]), st, { sh: 2, hi: 1 });
    paint(p, ell(round(x), round(y - 59 * s), 2.4 * s, 3 * s), st, { sh: 1, hi: 1 });
    for (let k = 0; k < 14 * s; k++)
        p.set(x - 12 * s + speck(k, 1, 5) * 24 * s, y - 50 * s - speck(k, 2, 5) * 4 * s, hex('#6a8a3c'));
}
export function torii(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'night' ? { amb: [92, 96, 150] } : time === 'day' ? { amb: [250, 246, 234] } : {});
    const dark = isDark(time);
    const night = time === 'night';
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[158, 288], [324, 288], [48, 288], [440, 290]];
    c.wall = [];
    c.gear = [300, 284];
    sky(c, L, T, R - L, 190 - T, { sun: [330, 34], r: 11, hour: h, clouds: 0, arc: { x0: 60, x1: 420, hz: 120, top: 92 } });
    clouds(c, { cols: DECK[time], cover: 0.25, to: 120, low: low(time) });
    const haze = night ? hex('#1c2850') : dark ? hex('#8a5a78') : time === 'dawn' ? hex('#e8b8b0') : hex('#cfe0b4');
    const at = (v, far) => dye(v, h.amb, haze, far);
    const CEDAR = tones('#12241a', '#1e3a24', '#305632', '#4c7a40', '#7ca454');
    const BARK = tones('#2c1e1c', '#4a332a', '#6e4e3a', '#947052');
    /** A stand of tall cedars, their tops out of sight; undergrowth at their feet. */
    const stand = (n, foot, far, thick, seed) => {
        const wood = at(BARK, far);
        const green = at(CEDAR, far);
        for (let k = 0; k < n; k++) {
            const x = L + ((k + speck(k, 1, seed) * 0.8) / n) * (R - L);
            const w = thick * (0.7 + speck(k, 2, seed) * 0.7);
            for (let y = T; y < foot; y++)
                for (let i = -ceil(w); i <= w; i++)
                    if (abs(i) <= w * (0.86 + (y / foot) * 0.2))
                        bg.set(x + i, y, tone(wood, 0.5 + (i / w) * h.side * 0.36 + (rough((x + i) / 1.6, y / 22, seed, 2) - 0.5) * 0.8, round(x + i), y));
        }
        for (let k = 0; k < n * 2.4; k++) {
            const x = L + speck(k, 3, seed) * (R - L);
            const y = T + 6 + speck(k, 4, seed) * 74;
            const w = 22 + speck(k, 5, seed) * 26;
            for (let j = -7; j < 8; j++)
                for (let i = -w; i <= w; i++)
                    if ((i / w) ** 2 + (j / 8) ** 2 + (rough((x + i) / 5, (y + j) / 3, seed + 1, 3) - 0.5) * 2 < 0.7)
                        bg.set(x + i, y + j + abs(i) * 0.16, tone(green, 0.62 - j * 0.05 + (speck(round(x + i), round(y + j), 4) - 0.5) * 0.4, round(x + i), round(y + j)));
        }
        for (let x = L; x < R; x++) {
            const top = foot - 10 - 14 * rough(x / 13, 1, seed + 2);
            for (let y = round(top); y < foot + 40; y++)
                bg.set(x, y, tone(green, 0.6 - (y - top) * 0.012 + (rough(x / 4, y / 3, seed + 3, 3) - 0.5) * 1.1, x, y));
        }
    };
    stand(46, 172, 0.52, 2.6, 601);
    // Light comes down between them, or mist.
    distance(c, 0.08);
    stand(26, 188, 0.28, 4.2, 611);
    distance(c, 0.2);
    stand(13, 204, 0.1, 6.5, 621);
    // Sprays of needles in the sun: the middle of the song sways them, and they catch it.
    const sprays = [];
    for (let k = 0; k < 5200 && sprays.length < 620; k++) {
        const [x, y] = [round(L + speck(k, 1, 654) * (R - L)), round(max(T, 0) + speck(k, 2, 654) * 150)];
        const v = bg.get(x + bg.ox, y + bg.oy);
        if (v && v[1] > v[0] + 8 && v[1] > v[2] + 4)
            sprays.push([x, y]);
    }
    const sunlit = dye([hex(night ? '#9ab8d8' : '#d8f08c')], h.amb)[0];
    within(c, (p, m) => {
        const v = m.on ? m.mids : 0.12;
        for (const [k, [x, y]] of sprays.entries()) {
            if (x < c.from || x > c.to)
                continue;
            const g = sin(m.clock * 1.1 + x * 0.035 + (k % 7) * 0.3);
            if (g > 0)
                p.rect(x + round(g * 2 * v), y, 3, 1, sunlit, min(0.8, v * g * 0.95));
        }
    });
    // --- the tunnel: the far end of it curving off to the right ---
    const X0 = 240;
    /** Where the path is, and how big things are on it, `z` gates off. */
    const path = (z) => {
        const s = 1.5 / (1 + z * 0.17);
        return { s, y: 178 + 62 * (s / 1.5) ** 0.9, x: X0 + max(0, z - 7) ** 1.7 * 0.62 * (s / 1.5 + 0.35) };
    };
    const orange = (far) => dye(VERMILION, night ? [130, 110, 140] : dark ? [236, 184, 160] : h.amb, [0, 0, 0], far);
    const glow = night ? hex('#3a2a4c') : dark ? hex('#f09a4c') : hex('#ffd68a');
    const stone = tones('#6a645e', '#8c867c', '#aca498', '#ccc4b4');
    /** Its floor on the background, from the furthest gate down to `to`. */
    const slabs = (from, till) => {
        for (let z = from; z > till; z -= 0.05) {
            const { x, y, s } = path(z);
            for (let i = -44 * s; i <= 44 * s; i++)
                bg.set(x + i, y, abs(i) > 26 * s ? tone(at(tones('#5a564e', '#807a70', '#a8a094'), 0.1), speck(round(x + i), round(y), 630), round(x + i), round(y)) : mix(tone(at(stone, 0.06), 0.62 + (mod(z * 1.7, 1) < 0.12 ? -0.4 : 0), round(x + i), round(y)), glow, night ? 0 : 0.12));
        }
    };
    // What's at the end of it is only light.
    const end = path(40);
    slabs(40, 15);
    glowAt(bg, end.x, end.y - 20, 60, 44, night ? [70, 80, 150] : [255, 236, 170], night ? 0.4 : 0.8);
    for (let z = 40; z > 15; z -= 1) {
        const { x, y, s } = path(z);
        gate(bg, x, y, s, orange(0), h.side, z, glow, min(0.55, 0.12 + z * 0.012));
    }
    /** Lamps under the lintels: how far in each hangs. */
    const lamps = [];
    const lit = c.is('lamps', dark);
    const hang = (p, z) => {
        const { x, y, s } = path(z);
        const top = y - 100 * s;
        p.rect(x, top - 6 * s, 1, 6 * s, INK);
        p.rect(x - 6 * s, top, 12 * s, 2, INK);
        p.rect(x - 4.5 * s, top + 2, 9 * s, 10 * s, lit ? [255, 232, 160] : t(hex('#c8b890')));
        p.rect(x - 5 * s, top + 2 + 10 * s, 10 * s, 1, INK);
        lamps.push({ z, inside: true });
    };
    hang(bg, 18);
    const glows = (zs, live) => live((p, m) => {
        if (!lit)
            return;
        for (const [k, z] of zs.entries()) {
            const { x, y, s } = path(z);
            const v = m.on ? 0.35 + 0.65 * bar(m, floor(z) % 7, 7) : 0.5 + 0.1 * sin(m.clock * 1.6 + k);
            glowAt(p, x, y - 94 * s, 52 * s, 50 * s, [255, 176, 84], v * (dark ? 0.9 : 0.35));
            glowAt(p, x, y - 94 * s, 14 * s, 13 * s, [255, 240, 190], v);
        }
    });
    glows([18], (d) => within(c, d));
    distance(c, 0.42);
    const mid = [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5.1, 4.2, 3.4, 2.7];
    slabs(15, 1.4);
    for (const z of mid) {
        const { x, y, s } = path(z);
        if (z === 11)
            hang(bg, z);
        gate(bg, x, y, s, orange(0), h.side, z, glow, 0.02 + z * 0.012);
    }
    glows([11], (d) => c.liveBg.push(d));
    // Someone in white and red, sweeping, far along; and visitors coming and going.
    c.liveBg.push((p, m) => {
        const u = mod(m.clock * 0.02, 1);
        const z = 8 + 6 * abs(u * 2 - 1);
        const { x, y, s } = path(z);
        const w = 19 * s;
        p.rect(x - 14 * s - w / 2, y - 48 * s, w, 24 * s, t([250, 248, 244]));
        p.rect(x - 14 * s - w / 2, y - 25 * s, w, 24 * s, t(hex('#c8281e')));
        p.rect(x - 14 * s - w / 2 + 1, y - 63 * s, w - 2, 15 * s, t(hex('#f0c8a8')));
        p.rect(x - 14 * s - w / 2 + 1, y - 66 * s, w - 2, 7 * s, INK);
        p.line(x - 14 * s + w / 2, y - 50 * s, x - 2 * s + 5 * s * sin(m.clock * 2), y, t(hex('#c8a060')));
    });
    // Light comes down between the trees, or mist: specks in it, that the highs catch.
    c.liveBg.push((p, m) => chaff(p, m, { x0: L, x1: R, y0: 40, y1: 200, n: 150, seed: 651, from: c.from, to: c.to, col: night ? [150, 180, 255] : [255, 246, 200] }));
    c.rate = 0.7;
    // --- here ---
    const brow = (x) => 238 - min(10, max(0, abs(x - 240) - 110) * 0.06) + (rough(x / 11, 2, 640, 2) - 0.5) * 4;
    soil(fg, c, { y0: brow, cols: tones('#2c2a1c', '#443e26', '#5e5430', '#7c6c3e', '#9c8a52'), horizon: 180, seed: 641, grit: 0.012 });
    for (let y = 234; y < B; y++) {
        // Stone slabs, coming toward us.
        const s = (y - 178) / 62;
        const half = 60 * s ** 1.15;
        const v = 1900 / (y - 168);
        for (let i = -round(half * 1.5); i <= half * 1.5; i++) {
            if (abs(i) > half) {
                if (speck(240 + i, y, 642) < 1.5 - (abs(i) - half) / (half * 0.42))
                    fg.set(240 + i, y, tone(tones('#4c4842', '#6e685e', '#948c80', '#b8b0a2'), speck(floor((240 + i) / 2), floor(y / 2), 643), 240 + i, y));
                continue;
            }
            const gap = mod(v, 5) < 0.5 || abs(i) < 0.7;
            fg.set(240 + i, y, tone(stone, gap ? 0.05 : 0.62 + (speck(floor(v / 5), i < 0 ? 1 : 2, 644) - 0.5) * 0.3 + (rough((240 + i) / 9, y / 4, 645, 3) - 0.5) * 0.6, 240 + i, y));
        }
    }
    laid(c, 168, brow);
    growing(c, () => {
        const q = rng(c.seed + 91);
        const FERN = [tones('#1e3a1c', '#2e5a28', '#4a8038', '#7cac50', '#a8cc68'), tones('#2a3a1c', '#465a28', '#6e8038', '#9caa50')];
        for (let k = 0; k < (R - L) / 5; k++) {
            const x = L + q() * (R - L);
            const y = brow(x) + 2 + q() * (B - brow(x));
            if (abs(x - 240) < 96 + (y - 238) * 1.3)
                continue;
            tuft(fg, x, y, 0.45 + (y - 232) / 90, FERN[k % 2], q, 11);
        }
    });
    c.live.push((p, m) => {
        const off = (x, y) => abs(x - 240) < 100 + (y - 238) * 1.3;
        blades(p, m, { on: c, x0: L, x1: R, foot: (x) => brow(x) + 3, deep: 58, n: 150, tall: 18, cols: ['#4a8038', '#7cac50', '#9caa50'].map((v) => t(hex(v))), seed: 652, from: c.from, to: c.to, not: off });
        // The gravel at the sides of the path feels the bass.
        for (const e of [-1, 1])
            grit(p, m, { on: c, x0: 240 + e * 72, x1: 240 + e * 128, y0: 246, y1: 300, n: 70, seed: 653 + e, from: c.from, to: c.to, col: t(hex('#d8d0c0')) });
    });
    // Two foxes, one either side; moss on everything.
    fox(fg, 72, 262, 1, 1);
    fox(fg, 412, 262, -1, 1);
    // The nearest gate stands over the path, behind whoever plays.
    gate(fg, 240, 246, 1.62, VERMILION, h.side, 3, INK, 0);
    c.touch.push({ id: 'lamps', kind: 'flip', x: 216, y: 78, w: 48, h: 44 });
    hang(fg, 0.6);
    c.emit.push((p) => {
        const { x, y, s } = path(0.6);
        if (lit)
            p.rect(x - 4.5 * s, y - 100 * s + 2, 9 * s, 10 * s, [255, 236, 170]);
    });
    glows([0.6], (d) => c.live.push(d));
    if (lit)
        c.lights.push({ x: 240, y: 150, rx: 180, ry: 150, col: [255, 176, 90], a: dark ? 1 : 0.15 });
    // Stone lanterns up the bank, one of them for lighting.
    const on = c.is('stone', dark);
    c.touch.push({ id: 'stone', kind: 'flip', x: -34, y: 200, w: 34, h: 64 });
    for (const [x, y, s] of [[-18, 262, 1], [506, 260, 1], [-132, 256, 0.9], [640, 258, 0.9], [800, 258, 0.9]]) {
        lantern(fg, x, y, s);
        if (!on)
            continue;
        c.lights.push({ x, y: y - 40 * s, rx: 80, ry: 60, col: [255, 186, 100], a: dark ? 0.8 : 0.2 });
        c.live.push((p, m) => {
            p.rect(x - 3 * s, y - 46 * s, 7 * s, 7 * s, [255, 222, 140]);
            glowAt(p, x, y - 42 * s, 22, 20, [255, 180, 90], 0.45 + 0.35 * (m.on ? m.dip : 0.3 + 0.2 * noise(m.clock * 3, x)));
        });
    }
    // To the left: a small shrine, with little gates people have left, and a bell to ring.
    const SX = -92;
    const wood = ramp('#7a4a34');
    shadow(fg, SX, 256, 42, 0.36);
    paint(fg, box(SX - 34, 236, 68, 20), ramp('#8e8880'), { sh: 3, hi: 1 });
    paint(fg, box(SX - 26, 176, 52, 60), wood, { sh: 3, hi: 1 });
    fg.rect(SX - 18, 184, 36, 48, hex('#2c1a18'));
    for (let x = SX - 18; x < SX + 18; x += 6)
        fg.rect(x, 206, 1, 28, wood[2]);
    paint(fg, box(SX - 28, 204, 56, 3), ramp('#e2541a'), { sh: 1, hi: 1 });
    for (let j = 0; j < 30; j++) {
        const w = 26 + (30 - j) * 0.95;
        for (let i = -round(w); i <= w; i++)
            fg.set(SX + i, 176 - j - max(0, abs(i) - 40) * 0.4, tone(tones('#2c3a30', '#44584a', '#648068', '#8ca88c'), 0.5 + (mod(i, 4) === 0 ? -0.2 : 0.05) - (j < 2 ? 0.3 : 0) + (rough((SX + i) / 6, j / 4, 646, 2) - 0.5) * 0.8, SX + i, 176 - j));
    }
    paint(fg, box(SX - 30, 143, 60, 5), wood, { sh: 1, hi: 1 });
    c.touch.push({ id: 'bell', kind: 'poke', x: SX - 16, y: 176, w: 32, h: 60 });
    c.live.push((p, m) => {
        // Red and white cord, a brass bell: it swings with the song.
        const s = m.since('bell');
        const k = s < 3 ? sin(s * 9) * 5 * (1 - s / 3) : m.on ? sin((m.t + 0.5) * Math.PI) * 4.5 * m.bass : 0;
        for (let y = 184; y < 226; y++)
            p.rect(SX - 1 + (k * (y - 184)) / 42, y, 3, 1, t(mod(floor((y + k) / 3), 2) ? hex('#c8281e') : [246, 242, 234]));
        paint(p, ell(round(SX + k * 0.3), 188, 6, 5), ramp(t(hex('#d8a83c'))), { sh: 2, hi: 1 });
        if (s < 1.5)
            glowAt(p, SX, 188, 34, 30, [255, 224, 130], 0.7 * (1 - s / 1.5));
    });
    for (const [x, y, s] of [[SX - 48, 262, 0.24], [SX + 44, 264, 0.26], [SX + 58, 270, 0.2]])
        gate(fg, x, y, s, VERMILION, h.side, 9, INK, 0);
    // To the right: a stall with charms on it, and somebody choosing.
    const KX = 560;
    shadow(fg, KX, 260, 50, 0.3);
    paint(fg, box(KX - 42, 224, 84, 35), wood, { sh: 3, hi: 1 });
    paint(fg, box(KX - 46, 219, 92, 6), ramp('#a06a44'), { sh: 1, hi: 1 });
    for (const x of [KX - 40, KX + 37])
        paint(fg, box(x, 152, 4, 70), wood, { sh: 1, hi: 1 });
    for (let k = 0; k < 8; k++)
        paint(fg, poly([[KX - 48 + k * 12, 146], [KX - 36 + k * 12, 146], [KX - 36 + k * 12, 164], [KX - 42 + k * 12, 167], [KX - 48 + k * 12, 164]]), ramp(k % 2 ? '#f4ecdc' : '#c8281e'), { sh: 2, hi: 1, line: false });
    fg.rect(KX - 38, 178, 76, 2, wood[1]);
    c.touch.push({ id: 'charms', kind: 'poke', x: KX - 42, y: 170, w: 84, h: 50 });
    c.live.push((p, m) => {
        extra(p, KX + 14, 228, { top: '#f6f2ea', bottom: '#c8281e', skin: '#f0c8a8', hair: '#2b2333', hairStyle: 'long', arms: 'fold', shade: shadeOf(c) }, m.t, 0.4 * m.energy, m.pace);
        paint(p, box(KX - 46, 219, 92, 6), ramp(t(hex('#a06a44'))), { sh: 1, hi: 1 });
        p.rect(KX - 42, 225, 84, 5, t(hex('#7a4a34')));
        const near = m.since('charms') < 2.5 ? 1 - m.since('charms') / 2.5 : 0;
        for (let k = 0; k < 9; k++) {
            const x = KX - 34 + k * 8 + sin(m.clock * (near ? 9 : 1.4) + k) * (0.5 + 2 * near) + (m.on ? sin((m.t + k + 0.5) * Math.PI) * 3 * m.highs : 0);
            p.line(KX - 34 + k * 8, 180, x, 187, t(INK));
            p.rect(x - 2, 187, 5, 8, t([pal.primary, hex('#e8c050'), pal.accent, hex('#5a9a6a')][k % 4]));
            p.rect(x - 1, 189, 3, 2, t([250, 244, 230]));
        }
        for (let k = 0; k < 6; k++) {
            p.rect(KX - 38 + k * 12, 214, 8, 5, t([hex('#e8dcc0'), pal.accent, hex('#f0c060')][k % 3]));
            p.rect(KX - 36 + k * 12, 215, 4, 1, t(hex('#c8281e')));
        }
    });
    c.live.push((p, m) => extra(p, 494, 272, { top: '#4f86b8', bottom: '#3a3f5c', skin: '#b97a52', hair: '#4a2f22', arms: 'fold', shade: shadeOf(c) }, m.t + 1, 0.5 * m.energy, m.pace));
    if (dark)
        c.front.push((p, m) => fireflies(p, m, { x0: L, x1: R, y0: 168, y1: 258, n: 24, seed: 650, from: c.from, to: c.to }));
    // The posts of the next gate, close by, and bamboo.
    for (const e of [-1, 1]) {
        const x = (e < 0 ? c.edge.l : c.edge.r) - e * 48;
        paint(c.close, box(round(x - 17), T, 34, B - T), ramp('#e2541a'), { sh: 12, hi: 4 });
        paint(c.close, box(round(x - 18), B - 74, 36, 74), ramp('#2c2630'), { sh: 10, hi: 3 });
    }
}
