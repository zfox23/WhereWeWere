/**
 * Band Class art — places from journeys, each from the user's own photographs
 * of it: Lisbon at sunset from the Miradouro da Graça, a corner of London with
 * St Paul's at the end of the street, Montreal's Old Port.
 */
import { hex, mix, rng } from '../pixel';
import { bayer, noise, rough, speck, tone, vivid } from './canvas';
import { CITY, DECK, cloth, glints, glitter, hears, low, note, showLights } from './city';
import { swing } from './dance';
import { bar, facade } from './lights';
import { along, bridgeLights, block, clouds, dye, folk, leafy, range, sea, skyline, suspension, tinter, tones } from './land';
import { rippleOut, sprawl } from './places';
import { bigText, birds, cat, daylight, isDark, ripples, sky, steam, table } from './scenery';
import { INK, blob, box, boards, distance, ell, extra, flat, floor3d, glint, glowAt, growing, limb, mod, paint, passing, plant, poly, ramp, shadow, wire, within } from './stage';
const { abs, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math;
export const shadeOf = (c) => ({ ambient: c.figure.ambient, rim: c.figure.rim.col, a: c.figure.rim.a, side: c.figure.rim.side });
/** Leaves, close to us, hanging in at a top corner of the picture. */
export function overhang(c, side, cols, o = {}) {
    const q = rng(c.seed + (o.seed ?? 77) + side);
    const edge = side < 0 ? c.edge.l : c.edge.r;
    const bark = ramp('#4a3a30');
    for (let b = 0; b < 3; b++)
        paint(c.close, limb([[edge + side * 20, c.T + b * 9], [edge - side * 40, c.T + 12 + b * 12], [edge - side * (o.wide ?? 90) * (1 - b * 0.2), c.T + 10 + b * 16]], [2.4, 1.6, 0.6]), bark, { sh: 1, hi: 0, line: false });
    for (let k = 0; k < (o.n ?? 260); k++) {
        const u = q() ** 1.5;
        const x = edge + side * 16 - side * u * (o.wide ?? 90) * 1.1;
        const y = c.T + q() * (o.tall ?? 60) * (1.1 - u * 0.75);
        c.close.rect(x, y, 2 + floor(q() * 2), 2, cols[floor(q() * cols.length)]);
        if (k % 3 === 0)
            c.close.set(x + 1, y + 2, cols[0]);
    }
}
// --- Lisbon ------------------------------------------------------------------------------------
const GOLD = {
    dawn: { sky: ['#5a7ab8', '#a4a4cc', '#f0b8ac', '#ffd8a0', '#ffecc0'], amb: [226, 196, 194] },
    day: { sky: ['#3a84cc', '#74b2e2', '#b2dcf0', '#f6eccc'] },
    dusk: { sky: ['#4a6aa4', '#a08cb0', '#f0a866', '#ffc64a', '#ffe88c'], cloud: '#e09a5c', far: '#b0826c', amb: [226, 172, 134], sun: [255, 206, 96] },
};
const PASTEL = [tones('#a89c90', '#cfc6b8', '#efe8da', '#fffaf0'), tones('#a8703c', '#d49a4c', '#f0c064', '#fbdc94'), tones('#9c5a58', '#c47e78', '#e4a89c', '#f6ccc0'), tones('#5c7c94', '#7ea2b8', '#a8c8d6', '#d0e4ea'), tones('#8a4434', '#b4604a', '#d4846a', '#ecac90')];
const CLAY = tones('#6a2c20', '#96432c', '#c0603c', '#dc8254', '#f0aa78');
/** A house on a hillside below us: a face with its windows, and a good deal of its tiled roof. */
function casa(p, c, o) {
    const { x, base, w, h, roof, wall, clay, seed, side } = o;
    const on = [];
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            let v = 0.6 + (i / w - 0.5) * side * 0.3 + (rough((x + i) / 9, (base - j) / 14, seed, 2) - 0.5) * 0.36 - (j > h - 3 ? 0.24 : 0);
            // Some are tiled all over, in blue and white.
            if (o.tiled && j < h - 3)
                v += mod(i, 4) === mod(j, 4) || mod(i + j, 4) === 0 ? -0.3 : 0.1;
            p.set(x + i, base - j, tone(wall, v, x + i, base - j));
        }
    const each = 9 + (seed % 3);
    for (let r = 0; r * 13 + 12 < h; r++)
        for (let i = 4; i + 5 < w; i += each) {
            const y = base - h + 6 + r * 13;
            const k = speck(i, r, seed);
            const glass = k < o.lit;
            p.rect(x + i - 1, y - 1, 6, 9, wall[3]);
            p.rect(x + i, y, 4, 7, glass ? mix([255, 214, 130], [255, 170, 90], speck(i, r, seed + 1) * 0.5) : mix(wall[0], [30, 40, 66], 0.6));
            if (glass)
                on.push([x + i + 1, y + 3]);
            p.rect(x + i + (k > 0.5 ? 0 : 2), y, 1, 7, wall[1]);
            if (k > 0.62) {
                // A little iron balcony, with something growing on it.
                p.rect(x + i - 2, y + 5, 8, 1, INK, 0.8);
                for (let q = -2; q < 6; q += 2)
                    p.rect(x + i + q, y + 5, 1, 4, INK, 0.7);
                if (k > 0.8)
                    for (let q = -1; q < 5; q++)
                        p.set(x + i + q, y + 4 - (q % 2 ? 1 : 0), q % 3 ? dye(tones('#4c8a3c'), c.figure.ambient)[0] : dye(tones('#e0506a'), c.figure.ambient)[0]);
            }
        }
    // Pantiles, row on row, up to the ridge.
    for (let j = 0; j < roof; j++) {
        const cut = (j / roof) * min(9, w * 0.2);
        for (let i = round(cut) - 2; i < w + 2 - cut; i++) {
            const v = 0.55 + (mod(i, 3) === 0 ? -0.22 : 0.08) + (mod(j, 3) === 0 ? -0.12 : 0) + (rough((x + i) / 7, (base - j) / 5, seed + 3, 2) - 0.5) * 0.7 + (j > roof - 2 ? 0.3 : 0) - (j === 0 ? 0.4 : 0) + (i / w - 0.5) * side * 0.2;
            p.set(x + i, base - h - j, tone(clay, v, x + i, base - j));
        }
    }
    const s = speck(seed, 9, 2);
    if (s > 0.4) {
        const u = x + round(w * (0.2 + s * 0.5));
        p.rect(u, base - h - roof - 4, 4, 8, wall[2]);
        p.rect(u + 3, base - h - roof - 4, 1, 8, wall[1]);
        p.rect(u - 1, base - h - roof - 5, 6, 1, clay[2]);
    }
    return on;
}
export function lisbon(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, GOLD[time]);
    const dark = isDark(time);
    const night = time === 'night';
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[146, 288], [334, 288], [40, 292], [470, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const HZ = 146;
    const sun = time === 'day' ? [300, 34] : night ? [320, 40] : [200, 118];
    sky(c, L, T, R - L, 166 - T, { sun, r: 13, hour: h, clouds: 0, arc: { x0: 80, x1: 250, hz: 142, top: 108 } });
    clouds(c, { cols: time === 'dusk' ? ['#a87c7c', '#f0a860', '#fff0a8'] : DECK[time], cover: night ? 0.02 : 0.3, to: 138, low: low(time), hole: { x: sun[0], y: sun[1], r: 20 } });
    const look = { ...CITY[time], ...(time === 'dusk' ? { haze: hex('#f0b078') } : {}), mist: 0.5 };
    const hz = mix(look.haze, hex(h.sky[h.sky.length - 1]), 0.4);
    const at = (v, far = 0) => dye(v, h.amb, hz, far);
    // Over the river, the south bank; and the Christ with his arms out.
    range(bg, c, { top: along([[-260, 140], [-80, 136], [40, 132], [130, 137], [240, 141], [420, 136], [700, 132], [1000, 136]]), to: 152, cols: at(tones('#46587a', '#64789a', '#8a9cb4'), 0.42), side: h.side, seed: 401, relief: 1.2 });
    const cristo = at(tones('#c8c0b8'), 0.3)[0];
    bg.rect(96, 118, 4, 16, cristo);
    bg.rect(97, 111, 2, 8, cristo);
    bg.rect(93, 113, 10, 1, cristo);
    sea(bg, c, { y0: HZ, y1: 166, far: mix(hex('#8ab4c8'), hz, 0.6), near: night ? hex('#24386a') : mix(hex('#5a90b0'), hz, 0.35) });
    within(c, (p, m) => {
        ripples(p, L, 330 - L, HZ, 160, m, mix(hz, [255, 255, 255], 0.4), glint(c, h.sun));
        glitter(p, m, c, { y0: HZ + 1, y1: 162, x1: 340, n: 180, col: dark ? [255, 236, 190] : [255, 255, 255], seed: 402, a: night ? 0.5 : 0.9 });
    });
    const abril = { x0: -190, x1: 96, deck: () => 138, towers: [{ x: -108, top: 108, foot: 150, w: 5 }, { x: 14, top: 108, foot: 150, w: 5 }], cols: at(tones('#6a201c', '#a83428', '#d84e38', '#f07c58'), 0.2), every: 4 };
    suspension(bg, abril);
    if (dark)
        within(c, (p, m) => bridgeLights(p, m, abril, [vivid(pal.accent, 0.64), [255, 224, 150], vivid(pal.primary, 0.64)], 3));
    distance(c, 0.04);
    // --- the city, up and down its hills ---
    const crest = along([[-260, 158], [60, 156], [250, 158], [330, 146], [372, 134], [470, 132], [520, 142], [580, 154], [1000, 158]]);
    range(bg, c, { top: crest, to: 178, cols: at(tones('#26341e', '#3c5028', '#5c7238', '#8a9850'), 0.16), side: h.side, seed: 404, relief: 1.6 });
    const walls = PASTEL.map((v) => at(v, 0.12));
    const lit = sprawl(bg, {
        y0: 154, y1: 200, x0: L, x1: min(R, 1000), walls, side: h.side, seed: 410, look: { ...look, lit: night ? 0.5 : dark ? 0.28 : 0.03 }, not: (x, y) => y < crest(x) + 12 + (abs(x - 420) < 90 ? 16 : 0),
        roofs: at([hex('#c0603c'), hex('#d47a50'), hex('#a84c34'), hex('#cc6c44')], 0.1), trees: at(tones('#22341e', '#3a5428', '#587838', '#86984c'), 0.08), green: (x, y) => 0.08 + 0.2 * max(0, noise(x / 50, y / 12, 411) - 0.4) * 2, high: () => 1.15,
    });
    // The castle on its hill, among pines.
    const keep = at(tones('#5e5044', '#8a7660', '#b49c7c', '#dcc69e'), 0.1);
    const floodlit = c.is('castelo', dark);
    c.touch.push({ id: 'castelo', kind: 'flip', x: 360, y: 104, w: 124, h: 36, far: true });
    const own = dark && floodlit ? dye(tones('#8a5a34', '#c88c4a', '#f0bc68', '#ffe29c'), [255, 240, 220]) : keep;
    const rampart = (x, w, top) => {
        for (let i = 0; i < w; i++)
            for (let y = top - (mod(i, 4) < 2 ? 2 : 0); y < 144; y++)
                bg.set(x + i, y, tone(own, 0.55 + (i / w - 0.5) * h.side * 0.4 + (speck(floor((x + i + floor(y / 3) * 2) / 4), floor(y / 3), 412) - 0.5) * 0.5, x + i, y));
    };
    rampart(364, 116, 126);
    for (const [x, w, y] of [[368, 11, 116], [392, 9, 119], [414, 14, 110], [440, 10, 117], [466, 12, 114]])
        rampart(x, w, y);
    within(c, (p, m) => {
        // The flag on the keep: the bass flies it.
        p.rect(421, 92, 1, 18, t(INK));
        cloth(p, m, { x: 422, y: 92, len: 17, hh: 8, v: hears(m, 'bass', 0.3), light: t, col: (u, v) => (hypot((u - 0.4) * 2, v - 0.5) < 0.22 ? hex('#f0c83c') : u < 0.4 ? hex('#2c7a44') : hex('#d0342c')) });
        if (dark && floodlit)
            glowAt(p, 422, 128, 80, 34, [255, 200, 110], 0.3 + 0.25 * m.pulse);
        if (dark)
            rippleOut(p, m, lit, 200, 190, [look.on, [255, 236, 190], vivid(pal.accent, 0.66), vivid(pal.primary, 0.64)]);
    });
    for (let k = 0; k < 13; k++)
        leafy(bg, 352 + k * 11 + (k % 3) * 3, 148 + (k % 2) * 3, 14 + (k % 4) * 3, at(tones('#1c2c1a', '#30481f', '#4c6a2c', '#7a9040'), 0.08), h.side, 420 + k, { full: 0.7, tall: 0.75 });
    distance(c, 0.09);
    // --- the roofs just below ---
    const near = PASTEL.map((v) => at(v, 0.02));
    const clay = at(CLAY, 0.02);
    const homes = [];
    const q = rng(c.seed + 21);
    for (const [r, base] of [[0, 206], [1, 222], [2, 240]])
        for (let x = L - 20 + r * 13, k = 0; x < R + 10; k++) {
            const w = 26 + floor(q() * 22) + r * 6;
            const tall = 20 + floor(q() * 14) + r * 3;
            // (A gap here and there, with a tree in it.)
            if (q() < 0.13) {
                leafy(bg, x + 9, base, 26 + q() * 10, at(tones('#20341c', '#365424', '#567a34', '#8ca04c'), 0.03), h.side, 430 + k + r * 60, { full: 0.5 });
                x += 17;
                continue;
            }
            homes.push(...casa(bg, c, { x, base: base + floor(q() * 5), w, h: tall, roof: 8 + floor(q() * 6), wall: near[floor(q() * near.length)], clay, seed: 440 + r * 80 + k, side: h.side, lit: night ? 0.55 : dark ? 0.36 : 0, tiled: q() < 0.16 }));
            x += w + (q() < 0.3 ? 3 : 0);
        }
    // Washing out to dry between two of them.
    const lines = [[[26, 192], [92, 190]], [[392, 194], [452, 191]]];
    c.liveBg.push((p, m) => {
        for (const [a, b] of lines)
            for (let k = 0; k < 7; k++) {
                const u = (k + 0.5) / 7;
                const [x, y] = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + 5 * 4 * u * (1 - u) * 0.6];
                // (Sheets want the bass; the small things, the middle.)
                const v = m.on ? (k % 4 === 0 ? m.bass : m.mids) : 0;
                const s = round(sin(m.clock * 1.3 + k) + swing(m.t + k, 2) * 3.4 * v);
                const long = k % 4 === 0 ? 5 : 3;
                if (k === 0)
                    p.line(a[0], a[1], b[0], b[1] + 2, INK, 0.5);
                p.rect(x - 2, y, 6, 4, t([hex('#f4f0e6'), pal.accent, hex('#e8c860'), pal.primary][k % 4]));
                p.rect(x - 2 + s * 0.5, y + 4, 6, 2, t([hex('#e0dcd0'), pal.accent, hex('#d8b850'), pal.primary][k % 4]));
                p.rect(x - 2 + s, y + 6 - abs(s) * 0.4, 6, long, t([hex('#e0dcd0'), pal.accent, hex('#d8b850'), pal.primary][k % 4]));
            }
        if (dark)
            homes.forEach(([x, y], k) => {
                if (k % 3 === 0)
                    glowAt(p, x, y, 6, 6, [255, 190, 100], m.on ? 0.25 + 0.5 * bar(m, k % 7, 7) : 0.4);
            });
    });
    // The 28, on the street below the wall. (Across the room, not the picture: what's drawn is wider than what's shown.)
    const [A, Z] = [max(L, -220), min(R, 760)];
    c.touch.push({ id: 'tram', kind: 'poke', x: 100, y: 196, w: 270, h: 24, far: true });
    c.liveBg.push((p, m) => {
        const s = passing(m, 'tram', 34, 15, 28);
        if (s > 15)
            return;
        const x = round(A - 90 + (s / 15) * (Z - A + 100));
        const y = 194 + (mod(floor(m.clock * 9), 7) === 0 ? 1 : 0);
        const yellow = ramp(t(hex('#f2b824')));
        p.rect(x + 34, y - 14, 1, 10, INK);
        paint(p, box(x + 4, y - 4, 70, 5), ramp(t(hex('#f0ead8'))), { sh: 1, hi: 1 });
        paint(p, box(x, y, 78, 32), yellow, { sh: 2, hi: 1 });
        p.rect(x + 1, y + 15, 76, 2, t(hex('#f6f0dc')));
        for (let k = 0; k < 6; k++) {
            p.rect(x + 5 + k * 12, y + 3, 9, 10, dark ? [255, 232, 170] : t(hex('#8ab0bc')));
            if (k % 2 === 0)
                p.rect(x + 7 + k * 12, y + 6, 5, 7, t([hex('#6a4a3a'), pal.primary, hex('#3a4a5a')][k >> 1]));
        }
        p.text(x + 34, y + 19, '28', t(INK));
        if (dark)
            glowAt(p, x + 40, y + 8, 60, 22, [255, 220, 140], 0.5);
    });
    birds(c, 74, 5);
    c.rate = 0.24;
    // --- the terrace ---
    floor3d(c, fg, 236, 150, (u, v, x, y) => {
        // Little stones, black and white, laid in waves.
        const wave = mod(v + 5.5 * sin(u * 0.11), 22) < 10;
        const s = speck(floor(u / 2.4), floor(v / 1.1), 450);
        const base = wave ? hex('#3c3e4a') : hex('#e6ded0');
        return mix(base, wave ? hex('#5c5e6a') : hex('#b8aea0'), s * 0.7 + (bayer(x, y) - 0.5) * 0.1);
    });
    // A stone parapet, tiled along its face.
    const stone = ramp('#d2c6b0');
    shadow(fg, 240, 239, 700, 0.22);
    for (let y = 219; y < 238; y++)
        for (let x = L; x < R; x++) {
            const [i, j] = [mod(x, 12), y - 221];
            const blue = tones('#24489a', '#4a78c4', '#a8c4e4', '#f2f4f4');
            const d = hypot(i - 5.5, mod(j, 12) - 5.5);
            fg.set(x, y, y < 221 || y > 236 ? stone[y > 236 ? 1 : 2] : i === 0 || mod(j, 12) === 0 ? hex('#c8ccd0') : tone(blue, d < 1.6 ? 0.1 : d < 3 ? 0.9 : d < 4.4 ? 0.35 : abs(i - 5.5) === abs(mod(j, 12) - 5.5) ? 0.2 : 0.95, x, y));
        }
    for (let x = floor(L / 124) * 124 + 56; x < R; x += 124)
        paint(fg, box(x, 212, 15, 28), stone, { sh: 3, hi: 1 });
    paint(fg, box(L, 213, R - L, 6), stone, { sh: 2, hi: 2 });
    cat(c, 'gato', 408, 213, hex('#d88a44'), -1);
    // To the left: a great stone pine, and somebody playing under it.
    paint(fg, limb([[-88, 252], [-84, 180], [-94, 110], [-86, 52]], [9, 7, 6, 4]), ramp('#8a5a40'), { sh: 4, hi: 2 });
    for (const [x, y] of [[-128, 44], [-50, 40], [-70, 66]])
        paint(fg, limb([[-90, 96], [(x - 90) / 2, y + 24], [x, y]], [4, 3, 2]), ramp('#8a5a40'), { sh: 2, hi: 1 });
    const needle = tones('#16281a', '#27431f', '#41672c', '#6a8c3c', '#9cb458');
    for (const [cx, cy, rx, ry] of [[-128, 34, 46, 19], [-50, 28, 52, 21], [-92, 12, 58, 20], [-20, 44, 30, 12]])
        for (let j = -ry; j <= ry * 0.6; j++)
            for (let i = -rx; i <= rx; i++) {
                const n = rough((cx + i) / 6, (cy + j) / 4, 460, 3);
                if ((i / rx) ** 2 + (j / (j < 0 ? ry : ry * 0.6)) ** 2 + (n - 0.5) * 1.5 < 0.98)
                    fg.set(cx + i, cy + j, tone(needle, 0.5 - (j / ry) * 0.4 + (i / rx) * h.side * 0.14 + (0.5 - n) * 0.9, cx + i, cy + j));
            }
    c.touch.push({ id: 'fado', kind: 'poke', x: -56, y: 206, w: 60, h: 62 });
    paint(fg, box(-48, 252, 34, 5), ramp('#7a4c34'), { sh: 1, hi: 1 });
    for (const x of [-46, -20])
        fg.rect(x, 257, 3, 10, hex('#4a2c20'));
    const pear = ramp(t(hex('#d8914a')));
    c.live.push((p, m) => {
        const s = m.since('fado') < 4 ? 1 : 0.6 * m.energy;
        extra(p, -30, 264, { top: '#2a2436', bottom: '#2a2436', skin: '#d9a07a', hair: '#4a2f22', hairStyle: 'cap', arms: 'fold', shade: shadeOf(c) }, m.t, s, m.pace);
        const d = m.dip * 1.4;
        paint(p, blob([[-40, 246 + d], [-32, 240 + d], [-23, 244 + d], [-22, 251 + d], [-32, 255 + d], [-40, 252 + d]]), pear, { sh: 2, hi: 1 });
        p.circle(-31, 248 + d, 2, t(INK));
        p.line(-24, 244 + d, -8, 236 + d, t(hex('#5a3626')));
        p.rect(-9, 233 + d, 5, 4, t(hex('#e8c878')));
        if (m.on || s === 1)
            for (let k = 0; k < 3; k++) {
                const a = mod(m.roll * 0.25 + k / 3, 1);
                note(p, -14 + k * 7 + sin(a * 6 + k) * 4, 226 - a * 34, k, vivid(k % 2 ? pal.accent : pal.primary, 0.66), (1 - a) * (s === 1 ? 0.95 : 0.15 + 0.8 * m.mids));
            }
    });
    // The tiles along the wall take the light, one here, one there, with the highs.
    const tiles = Array.from({ length: 120 }, (_, k) => [floor(L / 12) * 12 + 5 + floor(speck(k, 1, 453) * ((R - L) / 12)) * 12, speck(k, 2, 453) < 0.5 ? 226 : 230]);
    c.live.push((p, m) => {
        glints(p, m, c, tiles, dark ? 0.6 : 1);
        if (dark)
            return;
        // Paper flags on the wires, left from a saint's day.
        const v = hears(m, 'mids', 0.2);
        for (const [a, b, sag] of [[[142, 126], [330, 118], 16], [[330, 118], [KX - 40, 152], 14]])
            for (let x = a[0] + 9; x < b[0] - 4; x += 13) {
                if (x < c.from - 6 || x > c.to + 6)
                    continue;
                const u = (x - a[0]) / (b[0] - a[0]);
                const y = a[1] + (b[1] - a[1]) * u + sag * 4 * u * (1 - u);
                const s = (0.4 + 4 * v) * sin(m.clock * 3.2 + x * 0.21);
                const col = t([pal.accent, hex('#f4ecd8'), hex('#3a8a5a'), hex('#f0c040'), hex('#d04a3c')][mod(round(x / 13), 5)]);
                for (let j = 0; j < 7; j++)
                    p.rect(x - 3 + j * 0.45 + (s * j) / 7, y + 1 + j, 7 - j * 0.9, 1, j === 6 ? mix(col, INK, 0.2) : col);
            }
    });
    // To the right: a green kiosk with a dome, two at a table.
    const KX = 508;
    const green = ramp('#2f6a4c');
    const open = c.is('kiosk');
    c.touch.push({ id: 'kiosk', kind: 'flip', x: KX - 40, y: 128, w: 80, h: 118 });
    shadow(fg, KX, 252, 46, 0.3);
    paint(fg, box(KX - 34, 208, 68, 43), green, { sh: 4, hi: 2 });
    for (let k = 0; k < 4; k++)
        paint(fg, box(KX - 31 + k * 16, 216, 13, 29), green, { sh: 1, hi: 1 });
    paint(fg, box(KX - 38, 203, 76, 6), ramp('#e8dcc4'), { sh: 2, hi: 1 });
    if (open) {
        fg.rect(KX - 30, 164, 60, 39, hex('#4a3028'));
        for (let r = 0; r < 2; r++)
            for (let k = 0; k < 9; k++)
                fg.rect(KX - 27 + k * 6, 170 + r * 14, 3, 8, hex(['#3f7a4c', '#c8923a', '#a83c34', '#e8e0d0'][(k + r) % 4]));
        for (const r of [0, 1])
            fg.rect(KX - 30, 178 + r * 14, 60, 2, hex('#8a5a3c'));
    }
    else {
        paint(fg, box(KX - 30, 164, 60, 39), green, { sh: 2, hi: 1 });
        for (let y = 168; y < 202; y += 4)
            fg.rect(KX - 29, y, 58, 1, green[1]);
    }
    for (const e of [-1, 1])
        paint(fg, box(KX + e * 32 - 2, 156, 5, 50), green, { sh: 1, hi: 1 });
    for (let j = 0; j < 9; j++)
        for (let i = -42 - j * 0.4; i <= 42 + j * 0.4; i++)
            fg.set(KX + i, 152 + j, mod(floor((i + 60) / 7), 2) ? hex('#f0e8d4') : green[j < 2 ? 3 : 2]);
    paint(fg, blob([[KX - 38, 153], [KX - 30, 141], [KX - 12, 134], [KX, 132], [KX + 12, 134], [KX + 30, 141], [KX + 38, 153]]), green, { sh: 5, hi: 2 });
    for (const i of [-20, -8, 8, 20])
        fg.line(KX + i * 0.4, 134, KX + i * 1.5, 152, green[1]);
    paint(fg, box(KX - 2, 124, 5, 9), ramp('#d8b04a'), { sh: 1, hi: 1 });
    fg.text(KX - 13, 211, 'CAFÉ E', hex('#f0e0b0'));
    if (open) {
        c.lights.push({ x: KX, y: 186, rx: 90, ry: 80, col: [255, 204, 130], a: dark ? 1 : 0.3 });
        c.live.push((p, m) => {
            extra(p, KX - 4, 214, { top: '#f0ece0', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'fold', shade: shadeOf(c) }, m.t, 0.5 * m.energy, m.pace);
            paint(p, box(KX - 38, 203, 76, 6), ramp(t(hex('#e8dcc4'))), { sh: 2, hi: 1 });
            p.rect(KX - 34, 209, 68, 8, t(green[2]));
            for (const x of [KX - 20, KX + 18]) {
                p.rect(x, 199, 5, 4, t([250, 246, 236]));
                steam(p, x + 2, 198, m, 0.3);
            }
            if (dark)
                glowAt(p, KX, 176, 56, 40, [255, 204, 130], 0.5 + 0.2 * m.pulse);
        });
    }
    const strung = wire(fg, [KX - 40, 152], [330, 118], 14, 13);
    for (const [k, [x, y]] of wire(fg, [330, 118], [142, 126], 16, 13).concat(strung).entries()) {
        fg.rect(x - 1, y, 2, 3, hex('#f4d890'));
        c.live.push((p, m) => {
            if (!open)
                return;
            const v = m.on ? (mod(k - floor(m.t), 3) === 0 ? 0.5 + 0.5 * m.pulse : 0.3) : 0.45;
            p.rect(x - 1, y, 2, 3, mix([255, 210, 120], [255, 252, 230], v));
            if (dark || v > 0.6)
                glowAt(p, x, y + 1, 13, 12, [255, 200, 110], v * (dark ? 1 : 0.5));
        });
    }
    for (const x of [330, 142]) {
        paint(fg, limb([[x, 241], [x, 117]], [2, 1.4]), ramp('#3a4a44'), { sh: 1, hi: 1 });
        paint(fg, box(x - 5, 238, 11, 5), ramp('#3a4a44'), { sh: 1, hi: 1 });
    }
    table(fg, 430, 268, 34, 20, hex('#c8c0b4'));
    for (const x of [438, 452])
        fg.rect(x, 245, 3, 4, hex('#a84c34'));
    c.live.push((p, m) => {
        extra(p, 422, 264, { top: '#d86a5a', bottom: '#4a5a7a', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'long', arms: 'glass', shade: shadeOf(c) }, m.t, 0.5 * m.energy, m.pace);
        extra(p, 476, 265, { top: '#5a8aa8', bottom: '#3a3f5c', skin: '#b97a52', hair: '#2b2333', arms: 'glass', shade: shadeOf(c) }, m.t + 1, 0.5 * m.energy, m.pace);
    });
    overhang(c, 1, tones('#5a2a6a', '#8a3a8c', '#c054a8', '#e88cc4', '#3a5a2c'), { n: 240, wide: 96, tall: 64 });
}
// --- London -------------------------------------------------------------------------------------
/** A London bus, `d` the way it's going; its foot at y. */
function bus(p, x, y, d, light, dark, no) {
    const red = ramp(light(hex('#c8202a')));
    const glass = dark ? [255, 236, 186] : light(hex('#5a6e84'));
    paint(p, blob([[x, y - 4], [x, y - 60], [x + 3, y - 64], [x + 109, y - 64], [x + 112, y - 60], [x + 112, y - 4]]), red, { sh: 3, hi: 2 });
    for (const [yy, hh] of [[y - 58, 17], [y - 31, 17]]) {
        p.rect(x + 3, yy, 106, hh, INK);
        for (let k = 0; k < 7; k++) {
            p.rect(x + 5 + k * 15, yy + 1, 13, hh - 2, glass);
            if ((k * 5 + yy) % 3 === 0) {
                p.rect(x + 8 + k * 15, yy + 6, 6, 5, light(hex(['#8d5636', '#f0c8a8', '#d9a07a'][k % 3])));
                p.rect(x + 7 + k * 15, yy + 11, 8, hh - 12, light(hex(['#3a4a6a', '#7a4f8f', '#5f7a4a'][k % 3])));
            }
        }
    }
    p.rect(x + 1, y - 38, 110, 5, light(hex('#f4ecd8')));
    p.text(x + 30, y - 38, 'BAND CLASS LIVE', light(hex('#2a2436')));
    const nose = d > 0 ? x + 99 : x + 2;
    p.rect(nose, y - 40, 12, 7, INK);
    p.text(nose + 1, y - 39, no, [255, 210, 90]);
    for (const u of [18, 86]) {
        paint(p, ell(x + u + 4, y - 4, 8), ramp(light(hex('#2a2a34'))), { sh: 2, hi: 1 });
        paint(p, ell(x + u + 4, y - 4, 3), ramp(light(hex('#9a9aa8'))), { sh: 1, hi: 1 });
    }
    if (dark) {
        glowAt(p, x + 56, y - 34, 70, 36, [255, 220, 150], 0.35);
        glowAt(p, d > 0 ? x + 113 : x - 1, y - 9, 24, 12, [255, 244, 210], 0.8);
    }
}
/** A black cab. */
function cab(p, x, y, d, light, dark) {
    const black = ramp(light(hex('#2e3040')));
    const at = (u) => (d > 0 ? x + u : x + 58 - u);
    paint(p, blob([[at(0), y - 4], [at(0), y - 16], [at(8), y - 28], [at(32), y - 29], [at(42), y - 18], [at(57), y - 15], [at(58), y - 4]]), black, { sh: 2, hi: 1 });
    p.rect(min(at(9), at(21)), y - 25, 12, 9, dark ? [250, 226, 170] : light(hex('#7a92a4')));
    p.rect(min(at(23), at(35)), y - 25, 12, 9, dark ? [220, 196, 150] : light(hex('#7a92a4')));
    p.rect(min(at(20), at(30)), y - 32, 10, 4, [255, 176, 60]);
    p.text(min(at(20), at(30)), y - 32, 'TAXI'.slice(0, 2), INK, 0.6);
    for (const u of [12, 46]) {
        paint(p, ell(at(u), y - 3, 5), ramp(light(hex('#24242c'))), { sh: 1, hi: 1 });
        p.circle(at(u), y - 3, 1, light(hex('#a8a8b4')));
    }
    if (dark)
        glowAt(p, at(60), y - 11, 20, 10, [255, 244, 210], 0.8);
}
export function london(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'dusk' ? { sky: ['#14245c', '#26428c', '#4a68ac', '#a08cb0', '#e8a880'], cloud: '#5a5c94', amb: [168, 146, 180] } : time === 'day' ? { sky: ['#3a78c0', '#6ca4d8', '#a4cae6', '#dce8ec'] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[150, 288], [332, 288], [40, 294], [500, 294]];
    c.wall = [];
    c.gear = [304, 284];
    const sun = time === 'day' ? [300, 36] : time === 'night' ? [180, 40] : [290, 96];
    sky(c, L, T, R - L, 196 - T, { sun, r: 12, hour: h, clouds: 0, arc: { x0: 150, x1: 340, hz: 176, top: 130 } });
    clouds(c, { cols: time === 'dusk' ? ['#24305e', '#4a5a94', '#d0947c'] : DECK[time], cover: time === 'night' ? 0.12 : 0.62, to: 168, low: low(time), hole: { x: sun[0], y: sun[1], r: 16 } });
    const look = { ...CITY[time], mist: 0.3 };
    const hz = mix(look.haze, hex(h.sky[h.sky.length - 1]), 0.3);
    const at = (v, far = 0, own = h.amb) => dye(v, own, hz, far);
    const up = c.is('flood', dark);
    const flood = dark && up ? [255, 226, 180] : h.amb;
    skyline(bg, c, { base: 200, look, side: h.side, seed: 470, low: 50, high: 74, wide: 14 });
    distance(c, 0.06);
    // --- St Paul's, at the end of the street; and a steeple with a clock over the roofs ---
    const pale = at(tones('#7e7a78', '#aaa49c', '#d2cabc', '#f4eedf'), 0.08, flood);
    const lead = at(tones('#4e5864', '#70808c', '#98a8b0', '#c4d0d2'), 0.08, flood);
    const CX = 252;
    c.touch.push({ id: 'flood', kind: 'flip', x: CX - 40, y: 44, w: 80, h: 130, far: true });
    const drum = (half, y0, y1, each, gap) => {
        for (let y = y0; y < y1; y++)
            for (let i = -half; i <= half; i++) {
                // Columns, round it.
                const a = Math.asin(max(-1, min(1, i / (half + 0.5))));
                const col = mod(a * each, 1) < gap;
                bg.set(CX + i, y, y < y0 + 2 || y > y1 - 3 ? tone(pale, 0.8 + (i / half) * h.side * 0.2, CX + i, y) : tone(pale, (col ? 0.24 : 0.68) + (i / half) * h.side * 0.26, CX + i, y));
            }
    };
    bg.rect(CX - 34, 142, 69, 60, pale[2]);
    drum(33, 142, 202, 7, 0.3);
    for (let j = 0; j < 15; j++)
        for (let i = -23 + j * 1.55; i <= 23 - j * 1.55; i++)
            bg.set(CX + i, 146 - j, abs(i) > 20.5 - j * 1.55 ? pale[3] : pale[1]);
    for (const e of [-1, 1]) {
        // Two bell towers.
        bg.rect(CX + e * 34 - 6, 112, 12, 92, pale[2]);
        bg.rect(CX + e * 34 + (h.side > 0 ? 2 : -6), 112, 4, 92, pale[3]);
        bg.rect(CX + e * 34 - 3, 118, 6, 14, pale[0]);
        for (let j = 0; j < 13; j++)
            bg.rect(CX + e * 34 - 5 + j * 0.42, 111 - j, 11 - j * 0.84, 1, pale[j % 4 === 0 ? 1 : 2]);
    }
    drum(25, 108, 134, 9, 0.42);
    drum(21, 98, 109, 7, 0.3);
    for (let j = 0; j < 26; j++) {
        const half = 21 * sqrt(1 - (j / 27) ** 2);
        for (let i = -round(half); i <= half; i++)
            bg.set(CX + i, 98 - j, tone(lead, 0.5 + (i / max(1, half)) * h.side * 0.36 + (mod(Math.asin(max(-1, min(1, i / (half + 0.5)))) * 5, 1) < 0.16 ? -0.24 : 0) + j * 0.006, CX + i, 98 - j));
    }
    bg.rect(CX - 4, 60, 9, 13, pale[2]);
    bg.rect(CX - 1, 62, 3, 9, pale[0]);
    for (let j = 0; j < 6; j++)
        bg.rect(CX - 3 + j * 0.5, 59 - j, 7 - j, 1, lead[2]);
    const gold = at(tones('#f4c850'), 0, flood)[0];
    bg.rect(CX, 46, 1, 9, gold);
    bg.rect(CX - 2, 49, 5, 1, gold);
    bg.rect(CX - 1, 53, 3, 3, gold);
    const SX = 432;
    for (let y = 6; y < 200; y++) {
        const half = y < 58 ? 0.6 + (y - 6) * 0.13 : y < 62 ? 10 : y < 88 ? 8 : y < 92 ? 13 : y < 116 ? 11 : y < 120 ? 16 : 14;
        for (let i = -round(half); i <= half; i++) {
            let v = 0.55 + (i / half) * h.side * 0.3 + (y < 58 && mod(y, 8) < 1 ? -0.3 : 0);
            if (y > 64 && y < 86 && abs(i) < 3)
                v = 0.05;
            if (y > 128 && y < 156 && abs(i) < 5)
                v = 0.05;
            bg.set(SX + i, y, tone(pale, v, SX + i, y));
        }
    }
    paint(bg, ell(SX, 104, 8), ramp(dark ? '#f8e8b8' : pale[3]), { sh: 1, hi: 1 });
    within(c, (p, m) => {
        // Its hands go round with the song: a beat to the minute.
        const a = m.roll * (PI / 30);
        for (const [len, turn] of [[6, a], [4, a / 12 + 2]])
            p.line(SX, 104, SX + sin(turn) * len, 104 - cos(turn) * len, INK);
        if (!dark)
            return;
        glowAt(p, SX, 104, 18, 18, [255, 230, 160], 0.6);
        if (!up)
            return;
        // The drum under the dome plays, column by column.
        for (let k = 0; k < 13; k++) {
            const a1 = ((k + 0.5) / 13 - 0.5) * PI * 0.9;
            const v = bar(m, k, 13);
            p.rect(CX + sin(a1) * 25 - 1, 132 - v * 22, 2, v * 22, mix([255, 180, 90], vivid(pal.accent, 0.7), k / 13), 0.75);
        }
        glowAt(p, CX, 112, 46, 60, [255, 214, 150], 0.25 + 0.35 * m.pulse);
    });
    for (let y = 194; y < 214; y++)
        for (let x = L; x < R; x++)
            bg.set(x, y, tone(at(tones('#5a5a66', '#6a6a76', '#7c7c88'), 0.12), rough(x / 8, y / 2, 469), x, y));
    distance(c, 0.1);
    // --- across the street ---
    const KERB = 210;
    const white = at(tones('#8a8078', '#b8ab9c', '#ddd0bc', '#f8eeda'), 0.02, flood);
    const brick = at(tones('#5c2a22', '#863c2c', '#ae543a', '#cc7450'), 0.02);
    const pane = dark ? [255, 214, 136] : at(tones('#5e7488'))[0];
    // The street going away between them, its houses smaller and smaller.
    for (let x = 200; x < 320; x++) {
        const d = (x < 252 ? 252 - x : x - 252) / 60;
        if (d < 0.36)
            continue;
        const u = 1 / d;
        const top = 190 - 96 * d * (x < 252 ? 1.05 : 0.92 + 0.12 * speck(floor(u * 3), 2, 471));
        for (let y = round(top); y < 190 + 22 * d; y++) {
            const f = (y - top) / (22 * d + 190 - top);
            const win = mod(u * 7, 1) > 0.45 && mod(f * 5, 1) > 0.4 && f < 0.82;
            bg.set(x, y, win ? (dark && speck(floor(u * 7), floor(f * 5), 472) < 0.6 ? pane : at(tones('#3e4c60'), 0.1)[0]) : tone(x < 252 ? white : brick, 0.4 + (x < 252 ? 0 : 0.2) - (f < 0.05 ? -0.3 : 0), x, y));
        }
    }
    for (let y = 186; y < KERB; y++)
        for (let x = 206; x < 312; x++)
            if (abs(x - 252) < 10 + (y - 186) * 2)
                bg.set(x, y, tone(at(tones('#4a4a56', '#5e5e6a', '#74747e'), 0.05), rough(x / 6, y / 2, 471), x, y));
    // To the left, a grand corner, curved, with giant columns.
    const edge = 206;
    for (let x = max(L, -300); x < edge; x++) {
        const turn = max(0, (x - 130) / (edge - 130));
        const top = 40 + turn ** 2 * 44;
        const u = x < 130 ? x : 130 + sin(turn * 1.35) * 86;
        const [bay, k] = [mod(u, 27), floor(u / 27)];
        for (let y = round(top); y < KERB; y++) {
            const v = (y - top) / (KERB - top);
            const light = 0.62 - turn * 0.3 * h.side + (rough(x / 8, y / 9, 472, 2) - 0.5) * 0.2;
            let col = tone(white, light, x, y);
            if (v < 0.1)
                col = tone(at(tones('#3a3a44', '#565864', '#787a84'), 0.02, flood), 0.5 + (mod(u, 4) < 1 ? -0.3 : 0.1), x, y);
            else if (v < 0.125 || (v > 0.655 && v < 0.69) || (v > 0.21 && v < 0.225))
                col = white[v < 0.125 ? 3 : 1];
            else if (v < 0.655) {
                // Windows between pillars that go up three floors.
                if (bay < 5)
                    col = tone(white, 0.95 - abs(bay - 2) * 0.24, x, y);
                else {
                    const f = mod((v - 0.225) * 7, 1);
                    const wide = bay > 8 && bay < 24;
                    if (wide && f > 0.14 && f < 0.86)
                        col = mod(bay - 8, 5) < 1 || (f > 0.48 && f < 0.54) ? white[2] : speck(k, floor((v - 0.225) * 7), 473) < (dark ? 0.8 : 0) ? mix(pane, [255, 170, 90], speck(k, floor(v * 7), 474) * 0.4) : at(tones('#3e4c60'))[0];
                    else if (v < 0.225)
                        col = wide && v > 0.14 && v < 0.2 ? at(tones('#3e4c60'))[0] : white[2];
                }
            }
            else if (bay < 4)
                col = white[1];
            else
                col = v < 0.75 ? mix(pal.primary, INK, 0.35) : v > 0.96 ? white[0] : mix(dark ? [255, 236, 190] : at(tones('#8a9cac'))[0], [120, 60, 70], mod(bay, 9) < 3 && v > 0.84 ? 0.6 : 0.05);
            bg.set(x, y, col);
        }
    }
    // To the right, a brick terrace with white windows; a pub at its corner.
    const pub = 312;
    for (let x = pub; x < R; x++) {
        const n = floor((x - pub) / 62);
        const u = mod(x - pub, 62);
        const top = 78 + speck(n, 1, 475) * 16;
        const gable = max(0, 12 - abs(u - 31) * 0.7);
        for (let y = round(top - gable); y < KERB; y++) {
            const mortar = mod(y, 4) === 0 || mod(x + (mod(floor(y / 4), 2) ? 4 : 0), 8) === 0;
            let col = tone(brick, 0.6 + (speck(floor((x + (mod(floor(y / 4), 2) ? 4 : 0)) / 8), floor(y / 4), 476) - 0.5) * 0.5 - (mortar ? 0.25 : 0) + (n % 2 ? 0.1 : -0.06), x, y);
            if (y < top + 3 && y > top - 1)
                col = white[2];
            const [w, f] = [mod(u - 5, 19), mod(y - top - 9, 26)];
            if (y > top + 8 && y < 160 && u > 4 && u < 60) {
                if (w < 13 && f < 19)
                    col = w < 2 || w > 10 || f < 2 || f > 16 ? white[2] : w === 6 || f === 9 ? white[1] : speck(floor((x - pub - 5) / 19), floor((y - top) / 26), 477) < (dark ? 0.55 : 0) ? pane : at(tones('#3a485c'))[0];
            }
            if (y >= 160) {
                const shop = [hex('#1f4a34'), pal.accent, hex('#24406a'), hex('#7a2430')][mod(n, 4)];
                const sh = at([mix(shop, INK, 0.25), shop, mix(shop, [255, 255, 255], 0.2)]);
                col = y < 172 ? sh[1] : u < 4 || u > 58 || mod(u, 18) < 2 || y > 202 ? sh[0] : mix(dark ? [255, 206, 122] : at(tones('#7e8e96'))[0], [70, 40, 30], y > 190 && speck(floor(x / 3), floor(y / 5), 478) > 0.5 ? 0.5 : 0.04);
            }
            bg.set(x, y, col);
        }
    }
    const signs = ['THE ENCORE', 'BOOKS', 'TEA ROOMS', 'RECORDS', 'CHEMIST', 'PIES'];
    for (let n = 0; pub + n * 62 < R; n++)
        bg.text(pub + n * 62 + round((62 - signs[n % 6].length * 4) / 2), 164, signs[n % 6], at(tones('#f4e2b0'), 0, [255, 240, 220])[0]);
    bg.text(40, 180, 'HABERDASHER', at(tones('#f4e2b0'), 0, [255, 240, 220])[0]);
    // Baskets along the pub, and its sign.
    for (let x = pub + 9; x < pub + 60; x += 12)
        for (let k = 0; k < 26; k++)
            bg.set(x + (speck(k, x, 1) - 0.5) * 11, 172 + speck(k, x, 2) * 7, at(tones('#3a6a2c', '#e0408a', '#f490b8', '#5a8c3c'))[k % 4]);
    if (dark) {
        for (const [k, x] of [60, 87, 114].entries())
            within(c, (p, m) => facade(p, m, { x: x + 6, w: 19, base: 176, top: 82, cols: showLights(pal)[1], seed: k * 2 }));
    }
    // Three flags out over the grand shop's roof: the first hears the bass, the next the middle, the last the highs.
    const POLES = [16, 60, 104];
    for (const x of POLES)
        bg.rect(x, 12, 1, 29, at(tones('#c8c4bc'))[0]);
    within(c, (p, m) => {
        for (const [k, x] of POLES.entries())
            cloth(p, m, { x: x + 1, y: 12, len: 25 - k * 3, hh: 13 - k * 2, k, v: hears(m, ['bass', 'mids', 'highs'][k], 0.3), light: t, col: (u, v) => {
                    if (k === 1)
                        return abs(v - 0.5) < 0.18 ? hex('#f4c040') : pal.primary;
                    if (k === 2)
                        return abs(v - 0.5) < 0.16 || abs(u - 0.36) < 0.09 ? hex('#cc2c34') : hex('#f4f2ec');
                    const [a, b] = [abs(u - 0.5), abs(v - 0.5)];
                    return b < 0.11 || a < 0.06 ? hex('#cc2c34') : b < 0.2 || a < 0.1 || abs(a - b) < 0.09 ? hex('#f4f2ec') : hex('#24408c');
                } });
    });
    const panes = Array.from({ length: 150 }, (_, k) => (k % 2
        ? [pub + 5 + floor(speck(k, 1, 486) * ((R - pub) / 19)) * 19 + 4 + (k % 4), 100 + floor(speck(k, 2, 486) * 56)]
        : [floor((L + speck(k, 3, 486) * (128 - L)) / 27) * 27 + 10 + (k % 11), 60 + floor(speck(k, 4, 486) * 104)]));
    if (!dark)
        within(c, (p, m) => glints(p, m, c, panes, 1, h.sun));
    // The road, and what's on it, from one end of the room to the other.
    const [A, Z] = [max(L, -260), min(R, 860)];
    const tar = at(tones('#3e3e4a', '#50505c', '#62626e', '#767680'));
    for (let y = KERB; y < 246; y++)
        for (let x = L; x < R; x++)
            bg.set(x, y, y < KERB + 3 ? at(tones('#a8a29c'))[0] : tone(tar, rough(x / 12, y / 2, 479) + (dark && noise(x / 14, y / 2, 480) > 0.62 ? 0.3 : 0), x, y));
    for (let x = floor(L / 34) * 34; x < R; x += 34)
        bg.rect(x, 226, 17, 2, at(tones('#d8d4c8'))[0]);
    c.liveBg.push((p, m) => {
        // People along the far pavement.
        for (let k = 0; k < 12; k++) {
            const d = k % 2 ? 1 : -1;
            const x = A - 20 + mod(k * 71 + d * m.clock * (7 + (k % 4) * 1.5), Z - A + 40);
            folk(p, x, KERB + 1, 25, k, 1 + (floor(m.clock * 3 + k) % 2), t);
        }
    });
    c.touch.push({ id: 'bus', kind: 'poke', x: 130, y: 180, w: 240, h: 44, far: true });
    c.liveBg.push((p, m) => {
        const s = passing(m, 'bus', 27, 13, 24);
        const wide = Z - A;
        if (s < 13)
            bus(p, round(A - 120 + (s / 13) * (wide + 130)), 231, 1, t, dark, '24');
        const e = passing(m, 'cab', 21, 8, 6);
        if (e < 8)
            cab(p, round(Z + 10 - (e / 8) * (wide + 80)), 239, -1, t, dark);
        const f = passing(m, 'late', 41, 14, 12);
        if (f < 14)
            bus(p, round(Z + 10 - (f / 14) * (wide + 130)), 238, -1, t, dark, '73');
    });
    birds(c, 60, 3);
    c.rate = 0.46;
    // --- our pavement ---
    floor3d(c, fg, 240, 168, (u, v) => {
        const row = floor(v / 15);
        const off = mod(row * 11, 24);
        const gap = mod(v, 15) < 0.9 || mod(u + off, 27) < 0.9;
        const n = speck(floor((u + off) / 27), row, 481);
        return gap ? hex('#6e6a70') : mix(hex('#a49e9c'), hex('#c4bcb4'), n * 0.8 + (rough(u / 5, v / 5, 482, 2) - 0.5) * 0.6);
    });
    fg.rect(L, 240, R - L, 3, hex('#d0cac0'));
    fg.rect(L, 243, R - L, 1, hex('#5e5a62'));
    // To the left: fish and chips, with a bench outside.
    const SHOP = -46;
    const front = ramp('#23232e');
    paint(fg, box(L, T, SHOP - L, 246 - T), front, { sh: 3, hi: 1 });
    for (let y = T; y < 62; y += 5)
        for (let x = L; x < SHOP - 2; x++)
            for (let j = 0; j < 4; j++)
                fg.set(x, y + j, tone(tones('#7a5a3c', '#a07a50', '#bc946a'), 0.5 + (speck(floor((x + (mod(floor(y / 5), 2) ? 5 : 0)) / 10), floor(y / 5), 483) - 0.5) * 0.8 - (mod(x + (mod(floor(y / 5), 2) ? 5 : 0), 10) === 0 ? 0.4 : 0), x, y));
    paint(fg, box(L, 62, SHOP - L + 5, 24), ramp('#3a1c1c'), { sh: 2, hi: 1 });
    const chips = c.is('chips');
    c.emit.push((p) => bigText(p, -146, 69, 'FISH & CHIPS', chips ? hex('#ffd070') : hex('#8a6a40'), 2));
    c.touch.push({ id: 'chips', kind: 'flip', x: -160, y: 62, w: 114, h: 130 });
    // (Its awning's edge lifts with the bass.)
    c.live.push((p, m) => {
        const v = hears(m, 'bass', 0.2);
        for (let x = max(L, c.from - 1); x < SHOP + 4; x++) {
            const dy = 3 + (0.6 + 4 * v) * sin(x * 0.16 - m.clock * 2.6);
            const col = t(floor((x - L) / 16) % 2 ? hex('#e4dccc') : hex('#b8322c'));
            p.rect(x, 100, 1, max(1, 2 + dy), mod(x - L, 16) === 0 ? mix(col, INK, 0.25) : col);
        }
    });
    for (let x = L, k = 0; x < SHOP + 4; x += 16, k++)
        paint(fg, box(x, 88, min(16, SHOP + 4 - x), 12), ramp(k % 2 ? '#f0e8d8' : '#c83a34'), { sh: 1, hi: 1, line: false });
    for (const [x, w] of [[-146, 88], [-250, 90]]) {
        paint(fg, box(x - 3, 107, w + 6, 88), ramp('#e8e4da'), { sh: 1, hi: 1 });
        fg.rect(x, 110, w, 82, chips ? hex('#fff2cc') : hex('#3a4050'));
        c.emit.push((p) => {
            if (!chips)
                return;
            for (let y = 110; y < 192; y++)
                for (let i = 0; i < w; i++)
                    p.set(x + i, y, mix([255, 244, 214], [255, 206, 130], (y - 110) / 110));
            // Tiles, a menu over the counter, the fryer.
            for (let i = 0; i < w; i += 9)
                p.rect(x + i, 110, 1, 40, [226, 206, 166]);
            p.rect(x + 8, 114, w - 16, 15, [40, 42, 58]);
            p.text(x + 12, 116, 'COD  HADDOCK', [255, 240, 200]);
            p.text(x + 12, 123, 'PEAS  PICKLES', [255, 200, 110]);
            p.rect(x, 168, w, 24, [170, 176, 190]);
            p.rect(x, 168, w, 2, [240, 244, 250]);
        });
    }
    paint(fg, box(-52, 86, 6, 158), ramp('#23232e'), { sh: 1, hi: 1 });
    c.live.push((p, m) => {
        if (!chips)
            return;
        extra(p, -112, 196, { top: '#f4f4f0', skin: '#f0c8a8', hair: '#a8a8b0', hairStyle: 'cap', arms: 'fold', shade: { ambient: [255, 240, 220], rim: [255, 240, 200], a: 0.3, side: 1 } }, m.t, 0.4 * m.energy, m.pace);
        p.rect(-146, 172, 88, 20, [170, 176, 190]);
        p.rect(-146, 171, 88, 2, [240, 244, 250]);
        steam(p, -88, 168, m, 0.5);
        p.rect(-58, 110, 3, 82, [232, 228, 218]);
        glowAt(p, -102, 156, 74, 66, [255, 220, 150], dark ? 0.4 + 0.24 * hears(m, 'mids') : 0.14);
    });
    if (chips)
        c.lights.push({ x: -96, y: 220, rx: 150, ry: 80, col: [255, 214, 140], a: dark ? 1.1 : 0.2 });
    table(fg, -112, 268, 58, 20, hex('#6a4630'));
    c.live.push((p, m) => {
        extra(p, -96, 262, { top: '#4f86b8', bottom: '#3a3f5c', skin: '#8d5636', hair: '#2b2333', hairStyle: 'short', arms: 'glass', shade: shadeOf(c) }, m.t, 0.5 * m.energy, m.pace);
        paint(p, box(-112, 248, 58, 5), ramp(t(hex('#6a4630'))), { sh: 1, hi: 1 });
        paint(p, poly([[-88, 248], [-72, 248], [-74, 243], [-86, 243]]), ramp(t([250, 246, 236])), { sh: 1, hi: 1 });
        for (let k = 0; k < 6; k++)
            p.line(-85 + k * 2, 243, -86 + k * 2.6, 238 + (k % 2), t(hex('#f0c050')));
    });
    // A telephone box, lit from inside.
    const TX = 28;
    const post = ramp('#c4202c');
    shadow(fg, TX + 18, 258, 24, 0.34);
    paint(fg, box(TX, 160, 37, 97), post, { sh: 4, hi: 2 });
    paint(fg, blob([[TX - 1, 162], [TX + 3, 153], [TX + 18, 150], [TX + 33, 153], [TX + 38, 162]]), post, { sh: 2, hi: 1 });
    paint(fg, box(TX + 4, 161, 29, 7), ramp('#f4ecd8'), { sh: 1, hi: 0 });
    fg.text(TX + 5, 162, 'ENCORE', INK);
    const lamp = c.is('box', dark);
    c.touch.push({ id: 'box', kind: 'flip', x: TX, y: 150, w: 37, h: 108 });
    for (let r = 0; r < 8; r++)
        for (let k = 0; k < 3; k++)
            fg.rect(TX + 5 + k * 10, 172 + r * 9, k === 1 ? 8 : 8, 7, hex('#8aa0ac'));
    if (lamp) {
        c.emit.push((p) => {
            for (let r = 0; r < 8; r++)
                for (let k = 0; k < 3; k++)
                    p.rect(TX + 5 + k * 10, 172 + r * 9, 8, 7, mix([255, 240, 196], [255, 206, 130], r / 8));
            p.rect(TX + 13, 196, 11, 18, [50, 50, 64]);
        });
        c.lights.push({ x: TX + 18, y: 230, rx: 80, ry: 60, col: [255, 214, 140], a: 0.6 });
        c.live.push((p, m) => glowAt(p, TX + 18, 206, 40, 52, [255, 214, 140], 0.25 + 0.25 * m.pulse));
    }
    // To the right: a pedicab wreathed in flowers and purple lights, waiting for a fare.
    const PX = 402;
    c.touch.push({ id: 'pedicab', kind: 'poke', x: PX - 34, y: 190, w: 100, h: 76 });
    const yel = ramp('#f0b01e');
    shadow(fg, PX + 14, 266, 50, 0.32);
    for (const [x, r] of [[PX - 18, 11], [PX + 58, 10]]) {
        for (let a = 0; a < 44; a++)
            fg.rect(x + cos(a / 7) * r, 255 + sin(a / 7) * r, 2, 2, hex('#2a2a32'));
        for (let a = 0; a < 6; a++)
            fg.line(x, 255, x + cos(a) * r, 255 + sin(a) * r, hex('#a8a8b4'));
    }
    paint(fg, box(PX - 32, 224, 34, 27), yel, { sh: 3, hi: 1 });
    fg.text(PX - 29, 231, 'TAXI', hex('#a82a20'));
    paint(fg, box(PX - 4, 238, 24, 12), ramp('#c8503a'), { sh: 2, hi: 1 });
    for (const [a, b] of [[[PX - 30, 226], [PX - 32, 196]], [[PX + 18, 246], [PX + 20, 196]], [[PX + 16, 250], [PX + 44, 250]], [[PX + 44, 250], [PX + 54, 226]], [[PX + 54, 226], [PX + 58, 254]], [[PX + 44, 250], [PX + 40, 232]]])
        paint(fg, limb([a, b], [1.6, 1.6]), yel, { sh: 1, hi: 1 });
    fg.line(PX + 48, 224, PX + 60, 222, INK);
    paint(fg, box(PX - 38, 192, 62, 5), yel, { sh: 1, hi: 1 });
    const bloom = Array.from({ length: 46 }, (_, k) => [PX - 37 + ((k * 29) % 60), 197 + ((k * 13) % 12) * (k % 4 ? 0.6 : 1.3)]);
    for (const [k, [x, y]] of bloom.entries())
        fg.rect(x, y, 3, 3, hex(['#e06ac8', '#c43a9c', '#f4a0dc', '#7a4ad0', '#5a8c3c'][k % 5]));
    c.live.push((p, m) => {
        extra(p, PX + 6, 250, { top: '#5a4a8a', bottom: '#c8a0b8', skin: '#b97a52', hair: '#6a5ac0', hairStyle: 'cap', arms: m.since('pedicab') < 2 ? 'one' : 'fold', shade: shadeOf(c) }, m.t, 0.7 * m.energy, m.pace);
        const s = m.since('pedicab');
        for (const [k, [x, y]] of bloom.entries()) {
            if (k % 3)
                continue;
            const v = s < 2 ? 1 - s / 2 : m.on ? (mod(k / 3 + m.near, 4) === 0 ? 0.2 + 0.8 * m.dip * (0.3 + 0.7 * m.highs) : 0.12 + 0.3 * m.highs) : 0.3 + 0.2 * sin(m.clock * 2 + k);
            const col = k % 2 ? [220, 120, 255] : [255, 130, 220];
            p.rect(x, y, 2, 2, mix(col, [255, 255, 255], 0.5 * v));
            if (dark || v > 0.5)
                glowAt(p, x, y, 11, 10, col, v * (dark ? 0.9 : 0.5));
        }
    });
    // Railings under a heap of petunias.
    const rail = ramp('#262630');
    const [r0, r1] = [494, R];
    for (let x = r0; x < r1; x += 7) {
        fg.rect(x, 216, 2, 40, rail[1]);
        fg.rect(x, 216, 1, 40, rail[3]);
        fg.rect(x - 1, 213, 4, 3, rail[2]);
    }
    for (const y of [221, 249])
        fg.rect(r0 - 2, y, r1 - r0, 3, rail[1]);
    shadow(fg, r0 + 60, 258, 80, 0.26);
    const q = rng(c.seed + 63);
    growing(c, () => {
        for (let k = 0; k < (r1 - r0) * 3.4; k++) {
            const x = r0 + q() * (r1 - r0);
            const hang = 12 + 16 * noise(x / 17, 1, 484);
            fg.rect(x, 211 + q() * hang * 1.2, 3, 2, hex(['#24481f', '#3a6a2c', '#5a8c3c', '#7aa84c'][floor(q() * 4)]));
        }
        for (let k = 0; k < (r1 - r0) * 0.95; k++) {
            const x = r0 + q() * (r1 - r0);
            const y = 207 + q() * (10 + 14 * noise(x / 17, 1, 484));
            const col = ramp(['#e8309a', '#f470b4', '#c8208a', '#fbe4ee'][floor(q() * 4)]);
            fg.rect(x - 2, y - 1, 5, 3, col[2]);
            fg.rect(x - 1, y - 2, 3, 5, col[k % 3 ? 3 : 2]);
            fg.set(x, y, col[4]);
        }
    });
    // The top ones nod, each a little after the last, with the middle of the song; and bees.
    const nod = Array.from({ length: floor((r1 - r0) / 7) }, (_, k) => [r0 + 3 + k * 7 + speck(k, 1, 487) * 4, 206 + speck(k, 2, 487) * 4, hex(['#e8309a', '#f470b4', '#fbe4ee', '#c8208a'][k % 4])]);
    c.live.push((p, m) => {
        const v = hears(m, 'mids', 0.15);
        for (const [k, [x0, y, col]] of nod.entries()) {
            if (x0 < c.from - 8 || x0 > c.to + 8)
                continue;
            const s = sin(m.clock * 2.1 - k * 0.5) * (0.6 + 4 * v);
            const x = x0 + s;
            const top = y - 6 + abs(s) * 0.4;
            p.line(x0, y + 5, x, top, t(hex('#3a6a2c')));
            const [a, b] = [t(col), t(mix(col, [255, 255, 255], 0.35))];
            p.rect(x - 2, top - 1, 5, 3, a);
            p.rect(x - 1, top - 2, 3, 5, a);
            p.rect(x - 1, top - 1, 2, 1, b);
            p.set(x, top, t([255, 240, 170]));
        }
        if (dark)
            return;
        const buzz = hears(m, 'highs', 0.25);
        for (let k = 0; k < 7; k++) {
            const x = r0 + 14 + k * 16 + 11 * sin(m.clock * (0.8 + k * 0.1) + k) + 5 * buzz * sin(m.clock * 9 + k * 3);
            const y = 192 + (k % 3) * 4 + 5 * sin(m.clock * 1.3 + k * 2) + 4 * buzz * Math.cos(m.clock * 8 + k);
            p.rect(x, y, 3, 2, t(hex('#e8b02c')));
            p.rect(x + 1, y, 1, 2, t(INK));
            p.set(x + 1, y - 1, [255, 255, 255], 0.7);
        }
    });
    // A lamp post.
    const LX = 176;
    paint(fg, limb([[LX, 252], [LX, 128]], [2.4, 1.7]), rail, { sh: 1, hi: 1 });
    paint(fg, box(LX - 5, 244, 11, 9), rail, { sh: 1, hi: 1 });
    paint(fg, poly([[LX - 8, 110], [LX + 8, 110], [LX + 5, 129], [LX - 5, 129]]), ramp(dark ? '#ffe6a8' : '#dfe8ea'), { sh: 1, hi: 1 });
    paint(fg, poly([[LX - 10, 110], [LX, 101], [LX + 10, 110]]), rail, { sh: 1, hi: 1 });
    if (dark) {
        c.lights.push({ x: LX, y: 200, rx: 120, ry: 110, col: [255, 208, 130], a: 0.8 });
        c.emit.push((p) => flat(p, poly([[LX - 6, 112], [LX + 6, 112], [LX + 4, 127], [LX - 4, 127]]), [255, 240, 190]));
        c.live.push((p, m) => glowAt(p, LX, 119, 36, 34, [255, 208, 130], 0.55 + 0.25 * m.pulse));
    }
    overhang(c, 1, dye(tones('#1c3420', '#2c5030', '#467040', '#6a9450'), [255, 255, 255]), { n: 300, wide: 110, tall: 70 });
}
// --- Montreal -----------------------------------------------------------------------------------------
export function montreal(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#4a90cc', '#80b8e0', '#b4d8ec', '#e6eef0'] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[152, 288], [330, 288], [40, 292], [470, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const HZ = 178;
    const sun = time === 'day' ? [300, 38] : time === 'night' ? [286, 44] : [300, 120];
    sky(c, L, T, R - L, HZ + 8 - T, { sun, r: 12, hour: h, clouds: 0, arc: { x0: 190, x1: 356, hz: 160, top: 122 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.05 : 0.6, to: 158, low: low(time), hole: { x: sun[0], y: sun[1], r: 16 } });
    const look = { ...CITY[time], mist: 0.34, ...(time === 'day' ? { lit: 0.06 } : {}) };
    const hz = mix(look.haze, hex(h.sky[h.sky.length - 1]), 0.35);
    const at = (v, far = 0, own = h.amb) => dye(v, own, hz, far);
    const LEAF = tones('#1c3820', '#2c562c', '#46783a', '#74a04c', '#a8c468');
    // The mountain the city's named for, with its cross.
    range(bg, c, { top: along([[-300, 168], [-150, 150], [-60, 132], [30, 124], [110, 128], [190, 146], [270, 160], [400, 168], [1000, 170]]), to: HZ + 4, cols: at(LEAF, 0.4), side: h.side, seed: 501, relief: 1.6 });
    const cross = dark ? [255, 246, 220] : at(tones('#c8ccd4'), 0.2)[0];
    bg.rect(34, 110, 2, 15, cross);
    bg.rect(30, 114, 10, 2, cross);
    // Far down the river, the green bridge.
    const pont = { x0: 470, x1: 1010, deck: (x) => 156 - max(0, 1 - ((x - 700) / 200) ** 2) * 6, towers: [{ x: 640, top: 116, foot: 176, w: 8 }, { x: 770, top: 116, foot: 176, w: 8 }], cols: at(tones('#2e4a4a', '#4c6e6a', '#74968c', '#a4c0b4'), 0.3), every: 7 };
    suspension(bg, pont);
    if (dark)
        within(c, (p, m) => {
            glowAt(p, 35, 117, 14, 14, [255, 240, 210], 0.6 + 0.3 * m.pulse);
            bridgeLights(p, m, pont, [vivid(pal.primary, 0.62), vivid(pal.accent, 0.64), [160, 220, 255]], 4);
        });
    distance(c, 0.035);
    // --- the towers downtown; and Buckminster Fuller's dome in the trees on its island ---
    const lit = skyline(bg, c, { base: HZ, look, side: h.side, seed: 505, low: 12, high: 40, wide: 13, till: 268 });
    const TOWERS = [[-96, 20, 70, 'flat'], [-60, 17, 88, 'slant'], [-30, 26, 58, 'flat'], [6, 15, 84, 'spire'], [66, 22, 78, 'flat'], [96, 16, 96, 'point'], [140, 24, 62, 'flat'], [176, 16, 72, 'step'], [214, 18, 48, 'flat']];
    for (const [k, [x, w, hh, top]] of TOWERS.entries())
        lit.push(...block(bg, HZ, x, w, hh, top, { ...look, wall: k % 3 === 0 ? at(tones('#2e2e3a', '#44444f', '#5e5e68', '#86868e'), 0.08) : k % 3 === 1 ? at(tones('#2c5668', '#3f7a8c', '#64a0ae', '#a4d0d4'), 0.08) : at(tones('#7c6a5c', '#a48e7a', '#c8b29a', '#e8d8c0'), 0.08) }, h.side, 510 + k).slice(0, 8));
    if (dark)
        for (const k of [1, 4, 6, 7]) {
            const [x, w, hh, top] = TOWERS[k];
            const cut = top === 'slant' ? 12 : top === 'step' ? 24 : 0;
            within(c, (p, m) => facade(p, m, { x, w, base: HZ, top: HZ - hh + cut, cols: showLights(pal)[k % 3], seed: k }));
        }
    if (!dark) {
        const panes = [...lit, ...Array.from({ length: 110 }, (_, k) => {
                const [x, w, hh] = TOWERS[k % TOWERS.length];
                return [x + 1 + floor(speck(k, 1, 519) * (w - 2)), HZ - 12 - floor(speck(k, 2, 519) * (hh - 26))];
            })];
        within(c, (p, m) => glints(p, m, c, panes, 0.95, h.sun));
    }
    const GX = 450;
    const dome = c.is('dome', dark);
    c.touch.push({ id: 'dome', kind: 'flip', x: GX - 40, y: 118, w: 80, h: 48, far: true });
    const steel = at(tones('#6a7480', '#98a4ae', '#ccd4d8', '#f2f6f6'), 0.12);
    // Triangles on a ball.
    const knots = [];
    for (let r = 0; r <= 8; r++) {
        const a = (r / 8.6) * (PI / 2);
        const n = 12;
        for (let k = 0; k < n; k++) {
            const th = ((k + (r % 2) * 0.5) / n) * PI - PI / 2;
            knots.push([GX + sin(th) * cos(a) * 38, 162 - sin(a) * 42]);
        }
    }
    for (let j = -42; j <= 6; j++)
        for (let i = -38; i <= 38; i++)
            if ((i / 38.5) ** 2 + (j / 42.5) ** 2 <= 1)
                bg.set(GX + i, 162 + j, mix(hex(h.sky[2]), steel[2], 0.16 + 0.2 * bayer(GX + i, j)), 0.6);
    for (let r = 0; r <= 8; r++)
        for (let k = 0; k < 12; k++) {
            const a = knots[r * 12 + k];
            if (k < 11)
                bg.line(a[0], a[1], knots[r * 12 + k + 1][0], knots[r * 12 + k + 1][1], steel[2]);
            if (r < 8)
                for (const e of r % 2 ? [0, 1] : [-1, 0]) {
                    const b = knots[(r + 1) * 12 + k + e];
                    if (k + e >= 0 && k + e < 12)
                        bg.line(a[0], a[1], b[0], b[1], steel[(k + r) % 2 ? 1 : 2]);
                }
        }
    if (dome)
        within(c, (p, m) => knots.forEach(([x, y], k) => {
            // A light at every joint: rings of them climb it with the song.
            const r = floor(k / 12);
            const v = m.on ? max(0, min(1, bar(m, k % 12, 12) * 9 - r + 0.4)) : 0.35 + 0.25 * sin(m.clock * 1.2 - r * 0.8);
            p.rect(x, y, 1, 1, mix(vivid(pal.primary, 0.66), vivid(pal.accent, 0.7), r / 8), 0.3 + 0.7 * v);
            if (v > 0.4 && k % 2)
                glowAt(p, x, y, 6, 6, mix(vivid(pal.primary, 0.62), vivid(pal.accent, 0.66), r / 8), v * (dark ? 0.8 : 0.4));
        }));
    sea(bg, c, { y0: HZ + 1, y1: 256, far: mix(hex('#7a9cac'), hz, 0.55), near: mix(dark ? hex('#16284c') : hex('#3c6478'), hz, 0.2) });
    for (let r = 0; r < 2; r++)
        for (let x = 348 - r * 6, k = 0; x < min(R + 20, 1010); x += 12, k++)
            leafy(bg, x, HZ + 2 + r, 24 + speck(k, r, 520) * 14 - (abs(x - GX) < 34 ? 6 : 0), at(LEAF, 0.16 - r * 0.06), h.side, 530 + k + r * 90, { full: 0.7 });
    distance(c, 0.07);
    // --- the old town along the quay: a market with a silver dome, and the big wheel ---
    const QUAY = 196;
    const grey = at(tones('#5e5a58', '#8a847e', '#b4aca2', '#dcd4c6'), 0.03);
    const slate = at(tones('#5a6670', '#8494a0', '#b0c0c8', '#e0e8ea'), 0.03);
    for (let x = L; x < 330; x++)
        for (let y = 182; y < QUAY + 2; y++)
            bg.set(x, y, tone(grey, 0.45 + (speck(floor(x / 7), floor(y / 4), 540) - 0.5) * 0.4 - (y > QUAY - 2 ? 0.2 : 0), x, y));
    const market = (x0, w, hh) => {
        for (let i = 0; i < w; i++)
            for (let j = 0; j < hh; j++) {
                const win = mod(i, 8) > 2 && mod(i, 8) < 6 && mod(j, 11) > 2 && mod(j, 11) < 8;
                bg.set(x0 + i, 183 - j, win ? (dark && speck(floor(i / 8), floor(j / 11), x0) < 0.7 ? look.on : grey[0]) : tone(grey, j > hh - 3 ? 0.9 : 0.62 + (i / w - 0.5) * h.side * 0.2, x0 + i, 183 - j));
            }
    };
    market(-62, 132, 25);
    market(-18, 44, 32);
    for (let y = 134; y < 153; y++)
        for (let i = -13; i <= 13; i++)
            bg.set(4 + i, y, y > 141 ? tone(grey, mod(i, 5) < 2 ? 0.25 : 0.75, 4 + i, y) : (i / 14) ** 2 + ((141 - y) / 8) ** 2 < 1 ? slate[1] : bg.get(4 + i + bg.ox, y + bg.oy) ?? slate[1]);
    for (let j = 0; j < 17; j++)
        for (let i = -round(13 * sqrt(1 - (j / 17) ** 2)); i <= 13 * sqrt(1 - (j / 17) ** 2); i++)
            bg.set(4 + i, 142 - j, tone(slate, 0.55 + (i / 13) * h.side * 0.35 - (mod(i, 5) === 0 ? 0.2 : 0), 4 + i, 142 - j));
    bg.rect(2, 118, 5, 8, slate[2]);
    bg.rect(4, 110, 1, 9, slate[1]);
    market(-200, 60, 30);
    for (const x of [-190, -150])
        for (let j = 0; j < 40; j++)
            bg.rect(x - 5 + j * 0.13, 152 - j, 11 - j * 0.26, 1, at(tones('#3e6a5c', '#5c8c7a'), 0.04)[j % 3 ? 1 : 0]);
    for (let x = -140, k = 0; x < 330; x += 15, k++)
        if (abs(x - 4) > 30 || k % 2)
            leafy(bg, x, 190, 18 + speck(k, 1, 541) * 9, at(LEAF, 0.04), h.side, 545 + k, { full: 0.6 });
    const [WX, WY, WR] = [144, 118, 62];
    const rim = dark ? at(tones('#8a929c', '#c0c8ce', '#f0f4f4')) : at(tones('#56606c', '#707c88', '#fafcfc'));
    for (const e of [-1, 1])
        paint(bg, limb([[WX, WY], [WX + e * 30, 190]], [2, 3]), [rim[0], rim[0], rim[1], rim[2], rim[2]], { sh: 1, hi: 1, line: false });
    const on = c.is('wheel', dark);
    c.touch.push({ id: 'wheel', kind: 'flip', x: WX - 50, y: 60, w: 100, h: 110, far: true });
    c.liveBg.push((p, m) => {
        const a0 = m.clock * 0.05 + m.ran.energy * 0.05;
        for (let k = 0; k < 14; k++) {
            const a = a0 + (k * PI) / 14;
            p.line(WX - cos(a) * WR, WY - sin(a) * WR, WX + cos(a) * WR, WY + sin(a) * WR, rim[1], 0.7);
        }
        for (const r of [WR, WR - 5])
            for (let k = 0; k < 200; k++)
                p.rect(WX + cos(k * 0.0314) * r, WY + sin(k * 0.0314) * r, r === WR ? 2 : 1, r === WR ? 2 : 1, rim[r === WR ? 2 : 1]);
        for (let k = 0; k < 28; k++) {
            const a = a0 + (k * PI) / 14;
            const [x, y] = [round(WX + cos(a) * (WR + 1)), round(WY + sin(a) * (WR + 1))];
            p.rect(x - 2, y, 5, 5, rim[2]);
            p.rect(x - 1, y + 1, 3, 2, dark ? [255, 226, 160] : t(hex('#3a4658')));
            if (!on)
                continue;
            const v = m.on ? bar(m, k % 14, 14) : 0.4 + 0.2 * sin(m.clock + k * 0.45);
            const col = mix(vivid(pal.accent, 0.66), vivid(pal.primary, 0.64), abs(1 - (k % 14) / 7));
            // Its spokes light outward from the hub.
            for (let d = 8; d < 8 + v * (WR - 10); d += 4)
                p.rect(WX + cos(a) * d, WY + sin(a) * d, 1, 1, col, 0.95);
            if (k % 2 === 0)
                glowAt(p, WX + cos(a) * WR * v, WY + sin(a) * WR * v, 11, 11, col, 0.7 * v * (dark ? 1 : 0.5));
        }
        p.circle(WX, WY, 4, rim[2]);
        if (dark)
            rippleOut(p, m, lit, 120, 180, [look.on, [255, 240, 200], vivid(pal.accent, 0.66)]);
    });
    distance(c, 0.14);
    // --- the clock tower at the end of its pier ---
    sea(bg, c, { y0: QUAY, y1: 254, far: mix(hex('#7a9cac'), hz, 0.5), near: dark ? hex('#16284c') : hex('#3c6478') });
    const TX = 374;
    const chalk = at(tones('#8a929c', '#b8c0c6', '#e2e6e6', '#fdfdf8'), 0.02, dark && c.is('tower') ? [250, 236, 214] : h.amb);
    c.touch.push({ id: 'tower', kind: 'flip', x: TX - 16, y: 30, w: 32, h: 160, far: true });
    for (let x = TX - 32; x < TX + 72; x++)
        for (let y = 194; y < 207; y++)
            bg.set(x, y, tone(grey, 0.5 + (speck(floor(x / 8), floor(y / 4), 550) - 0.5) * 0.5 - (y > 203 ? 0.3 : 0) + (y < 196 ? 0.3 : 0), x, y));
    const part = (half, y0, y1, x = TX) => {
        for (let y = y0; y < y1; y++)
            for (let i = -half; i <= half; i++)
                bg.set(x + i, y, tone(chalk, (i * h.side > half * 0.3 ? 0.86 : 0.5) + (y < y0 + 2 ? 0.2 : 0) - (abs(i) === half ? 0.1 : 0), x + i, y));
    };
    part(13, 72, 196);
    part(15, 70, 74);
    part(9, 50, 70);
    part(6, 38, 50);
    for (let j = 0; j < 12; j++)
        bg.rect(TX - 5 + j * 0.45, 38 - j, 11 - j * 0.9, 1, chalk[2]);
    bg.rect(TX, 18, 1, 9, chalk[1]);
    for (const x of [TX - 4, TX + 3])
        bg.rect(x, 54, 2, 12, chalk[0]);
    for (const y of [116, 138, 160])
        bg.rect(TX - 2, y, 4, 9, chalk[0]);
    part(7, 176, 196, TX + 40);
    part(5, 160, 176, TX + 40);
    bg.rect(TX + 12, 186, 24, 10, chalk[1]);
    paint(bg, ell(TX, 88, 10), ramp(dark ? '#f8eccc' : chalk[3]), { sh: 0, hi: 0 });
    for (let k = 0; k < 12; k++)
        bg.rect(TX + sin(k * 0.5236) * 8, 88 - cos(k * 0.5236) * 8, 1, 1, INK);
    // Flags at the end of the pier, for whoever's coming in: the bass has the one with the lilies, the middle the city's.
    const FLAGS = [TX - 26, TX + 60];
    for (const x of FLAGS)
        bg.rect(x, 158, 1, 37, chalk[1]);
    const spray = (x, y) => (x < TX - 34 || x > TX + 74 || y > 209);
    within(c, (p, m) => {
        for (const [k, x] of FLAGS.entries())
            cloth(p, m, { x: x + 1, y: 158, len: 21 - k * 3, hh: 12, k, v: hears(m, k ? 'mids' : 'bass', 0.3), light: t, col: (u, v) => {
                    const cross = abs(v - 0.5) < 0.13 || abs(u - 0.42) < 0.09;
                    if (k)
                        return cross ? hex('#d0342c') : hex('#f6f4ee');
                    return cross ? hex('#f6f4ee') : hypot((abs(u - 0.42) - 0.27) * 1.6, abs(v - 0.5) - 0.3) < 0.13 ? hex('#f6f4ee') : hex('#2a58b0');
                } });
        glitter(p, m, c, { y0: QUAY + 3, y1: 244, n: 300, col: dark ? [255, 230, 180] : [255, 255, 255], seed: 551, a: dark ? 0.55 : 1, at: spray });
    });
    c.liveBg.push((p, m) => {
        const a = m.roll * (PI / 30);
        for (const [len, turn] of [[7, a], [4, a / 12 + 1]])
            p.line(TX, 88, TX + sin(turn) * len, 88 - cos(turn) * len, INK);
        if (dark)
            glowAt(p, TX, 88, 24, 24, [255, 236, 180], 0.5 + 0.35 * m.pulse);
        ripples(p, L, R - L, QUAY + 1, 240, m, mix(hz, [255, 255, 255], 0.3), glint(c, h.sun), (x) => x < TX - 34 || x > TX + 74);
        if (dark)
            for (let k = 0; k < 40; k++) {
                // The lights of it all, drawn out on the water.
                const x = -100 + k * 13;
                p.rect(x + sin(m.clock * 2 + k) * 1.5, QUAY + 3 + (k % 5) * 3, 1, 7 + (k % 4) * 3, [look.on, vivid(pal.accent, 0.64), vivid(pal.primary, 0.62)][k % 3], 0.25 + 0.3 * (m.on ? bar(m, k % 9, 9) : 0.3));
            }
    });
    // Boats in their berths.
    const boats = [[-120, 226, 1.1, '#f6f6f2'], [-66, 220, 0.9, '#f0f0ec'], [-8, 228, 1.2, '#fafaf6'], [58, 221, 0.9, '#e8ecee'], [112, 229, 1.1, '#f6f6f2'], [318, 222, 1, '#f0f0ec'], [520, 226, 1.2, '#fafaf6'], [586, 220, 1, '#e8ecee'], [660, 228, 1.2, '#f6f6f2'], [760, 224, 1, '#f0f0ec']];
    c.liveBg.push((p, m) => boats.forEach(([x, y0, s, col], k) => {
        const y = y0 + round(sin(m.clock * 0.9 + k * 1.7) * 0.8 + 2.4 * (m.on ? m.bass : 0) * sin((PI * m.t) / 2 + k * 1.1));
        const w = 24 * s;
        const hull = ramp(t(hex(col)));
        p.rect(x - w, y + 1, w * 2, 2, [10, 24, 40], 0.4);
        paint(p, poly([[x - w, y - 8 * s], [x + w * 1.1, y - 9 * s], [x + w * 0.8, y + 1], [x - w * 0.9, y + 1]]), hull, { sh: 2, hi: 1 });
        p.rect(x - w * 0.9, y - 4 * s, w * 1.8, 1, t([pal.primary, hex('#24406a'), pal.accent][k % 3]));
        paint(p, poly([[x - w * 0.6, y - 8 * s], [x - w * 0.5, y - 15 * s], [x + w * 0.3, y - 15 * s], [x + w * 0.62, y - 8 * s]]), hull, { sh: 1, hi: 1 });
        p.rect(x - w * 0.44, y - 13 * s, w * 0.72, 4 * s, dark && k % 2 ? [255, 226, 160] : t(hex('#2c3a4c')));
        p.line(x - w * 0.2, y - 15 * s, x - w * 0.3, y - 27 * s, t(hex('#c8ccd2')));
        if (dark) {
            p.rect(x - w * 0.3, y - 28 * s, 1, 1, [255, 255, 240]);
            glowAt(p, x - w * 0.3, y - 28 * s, 5, 5, [255, 255, 230], 0.5);
        }
    }));
    birds(c, 86, 5, [236, 238, 242]);
    c.rate = 0.24;
    // --- the boardwalk ---
    boards(c, 240, 152, hex('#a08468'), 15);
    paint(fg, box(L, 236, R - L, 6), ramp('#8a6e54'), { sh: 2, hi: 2 });
    const iron = ramp('#5a6872');
    for (let x = floor(L / 58) * 58 + 22; x < R; x += 58) {
        paint(fg, box(x, 202, 4, 38), iron, { sh: 1, hi: 1 });
        fg.rect(x - 1, 200, 6, 2, iron[3]);
    }
    for (const y of [207, 215, 223, 231])
        for (let x = L; x < R; x++)
            fg.set(x, y + sin((mod(x - 22, 58) / 58) * PI) * 1.4, iron[y === 207 ? 3 : 1]);
    // Blue parasols, and low wooden chairs in the shade of them.
    const parasol = (x, y, s, col) => {
        const k = ramp(col);
        shadow(fg, x, y, 16, 0.24);
        paint(fg, limb([[x, y], [x, y - 82 * s]], [1.4, 1.4]), ramp('#e8e4da'), { sh: 1, hi: 0 });
        paint(fg, blob([[x - 38 * s, y - 72 * s], [x - 22 * s, y - 84 * s], [x, y - 90 * s], [x + 22 * s, y - 84 * s], [x + 38 * s, y - 72 * s], [x, y - 75 * s]]), k, { sh: 4, hi: 2 });
        for (const e of [-0.6, -0.2, 0.2, 0.6])
            fg.line(x, y - 89 * s, x + e * 38 * s, y - 74 * s, k[1]);
    };
    const muskoka = (x, y, d, col) => {
        const k = ramp(col);
        for (let i = 0; i < 5; i++)
            paint(fg, limb([[x - d * (4 + i * 0.4), y - 10], [x - d * (13 - i * 1.6), y - 36 + abs(i - 2) * 2]], [1.7, 1.7]), k, { sh: 1, hi: 1, line: false });
        paint(fg, poly([[x - d * 9, y - 11], [x + d * 14, y - 15], [x + d * 15, y - 11], [x - d * 8, y - 7]]), k, { sh: 1, hi: 1 });
        paint(fg, box(min(x - d * 10, x + d * 14), y - 20, 25, 3), k, { sh: 1, hi: 1 });
        for (const e of [-7, 12])
            paint(fg, limb([[x + d * e, y - 18], [x + d * (e + 1), y]], [1.5, 1.4]), k, { sh: 1, hi: 0 });
    };
    const azure = hex('#3aa0d4');
    parasol(-74, 262, 1, azure);
    muskoka(-94, 268, 1, hex('#e8e4da'));
    muskoka(-46, 270, -1, pal.accent);
    parasol(556, 260, 1, azure);
    muskoka(538, 268, 1, pal.primary);
    parasol(780, 262, 1, azure);
    // The parasols' edges flutter.
    c.live.push((p, m) => {
        const v = hears(m, 'mids', 0.2);
        for (const [x0, y0] of [[-74, 262], [556, 260], [780, 262]]) {
            if (x0 < c.from - 44 || x0 > c.to + 44)
                continue;
            for (let i = -37; i <= 37; i++) {
                const y = y0 - 72 - 3 * (1 - (i / 37) ** 2);
                const d = 3 + (0.5 + 3.4 * v) * sin(i * 0.42 - m.clock * 3.4);
                p.rect(x0 + i, y, 1, max(1, 1 + d), t(mod(floor((i + 37) / 5), 2) ? hex('#2f8abc') : hex('#7ac8ea')));
            }
        }
    });
    c.live.push((p, m) => {
        extra(p, -92, 262, { top: '#e0b04a', bottom: '#4a5a7a', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: shadeOf(c) }, m.t, 0.3 * m.energy, m.pace);
    });
    // Poplars in a row, straight as brushes.
    const pop = tones('#1a3a1c', '#2a5828', '#447c34', '#74a448', '#a8c860');
    for (const [x, y, hh] of [[34, 246, 150], [2, 248, 168]]) {
        fg.rect(x - 1, y - 16, 4, 16, hex('#5a4636'));
        for (let j = 0; j < hh; j++) {
            // (To a point.)
            const w = 13 * sin(((j + 8) / (hh + 8)) ** 0.9 * PI) ** 0.62 + 0.6;
            for (let i = -16; i <= 16; i++) {
                const n = rough((x + i) / 3.4, (y - j) / 7, 560 + x, 3);
                if (abs(i) > w * (0.7 + n * 0.6))
                    continue;
                fg.set(x + i, y - 10 - j, tone(pop, 0.5 + (i / 14) * h.side * 0.36 + (0.5 - n) * 1.1, x + i, y - j));
            }
        }
    }
    // A cart with hot pastries, and its queue of one; bicycles for hire.
    const cart = c.is('cart');
    c.touch.push({ id: 'cart', kind: 'flip', x: 424, y: 176, w: 78, h: 84 });
    shadow(fg, 462, 262, 42, 0.3);
    paint(fg, box(428, 220, 68, 34), ramp('#c83a3a'), { sh: 4, hi: 2 });
    bigText(fg, 435, 231, 'GAUFRES', hex('#fff2d8'), 2);
    for (const x of [440, 484])
        paint(fg, ell(x, 256, 7), ramp('#3a3640'), { sh: 2, hi: 1 });
    for (const x of [430, 491])
        fg.rect(x, 184, 2, 36, hex('#e8e4da'));
    for (let k = 0; k < 10; k++)
        paint(fg, poly([[424 + k * 8, 176], [432 + k * 8, 176], [432 + k * 8, 188], [428 + k * 8, 191], [424 + k * 8, 188]]), ramp(k % 2 ? '#f6f0e2' : '#c83a3a'), { sh: 1, hi: 1, line: false });
    for (let k = 0; k < 4; k++)
        paint(fg, ell(440 + k * 14, 216, 5, 3), ramp('#c8843c'), { sh: 1, hi: 1 });
    if (cart) {
        const bulbs = [432, 446, 460, 474, 488];
        c.lights.push({ x: 462, y: 210, rx: 80, ry: 60, col: [255, 206, 130], a: dark ? 0.9 : 0.2 });
        c.live.push((p, m) => {
            steam(p, 452, 210, m, 0.4);
            bulbs.forEach((x, k) => {
                const v = m.on ? (mod(k - floor(m.t), 5) === 0 ? 0.6 + 0.4 * m.pulse : 0.3) : 0.4;
                p.rect(x, 193, 2, 3, mix([255, 200, 110], [255, 255, 235], v));
                glowAt(p, x, 194, 14, 13, [255, 206, 120], v * (dark ? 1 : 0.4));
            });
        });
    }
    c.live.push((p, m) => extra(p, 408, 262, { top: '#a83a4a', bottom: '#3a3f5c', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'cap', arms: 'one', shade: shadeOf(c) }, m.t + 1, 0.8 * m.energy, m.pace));
    overhang(c, -1, tones('#1c3420', '#2c5030', '#4a7840', '#78a050'), { n: 280, wide: 100, tall: 62 });
    plant(c.close, c.edge.r - 26, B + 8, 60, hex('#8a6a50'), hex('#5a9a4a'), 3);
}
