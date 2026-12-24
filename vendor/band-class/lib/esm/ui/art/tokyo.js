/**
 * Band Class art — Tokyo at street level: signs up both sides of the street,
 * a wet crossing with everyone going over it at once, a stall with red
 * lanterns, a train on the viaduct, and Tokyo Tower at the end of it all.
 * After photographs of Shinjuku, Shibuya and Akihabara in the rain.
 */
import { hex, mix, rng } from '../pixel';
import { rough, speck, tone, vivid } from './canvas';
import { CITY, DECK, billboard, glints, hears, low, showLights } from './city';
import { bar, facade } from './lights';
import { block, clouds, dye, soil, tinter, tones, folk } from './land';
import { bigText, daylight, isDark, sky, steam } from './scenery';
import { INK, blob, box, distance, ell, extra, glowAt, limb, mod, paint, passing, poly, ramp, shadow, within } from './stage';
const { abs, floor, max, min, round, sin, PI } = Math;
/** Letters for signs, seven dots square. The long vowel's upright, as it is in a sign that reads downward. */
const KANA = {
    ラ: ['.#####.', '.......', '#######', '......#', '.....#.', '...##..', '.##....'],
    ー: ['...#...', '...#...', '...#...', '...#...', '...#...', '...#...', '...#...'],
    メ: ['.....#.', '.....#.', '.#..#..', '..##...', '...##..', '..#..#.', '##.....'],
    ン: ['#......', '.##...#', '......#', '.....#.', '....#..', '..##...', '##.....'],
    カ: ['...#...', '...#...', '#######', '...#..#', '..#...#', '.#....#', '#...##.'],
    オ: ['....#..', '....#..', '#######', '...##..', '..#.#..', '.#..#..', '#..##..'],
    ケ: ['..#....', '..#....', '.######', '.#..#..', '#...#..', '...#...', '.##....'],
    ス: ['.#####.', '.....#.', '....#..', '...#...', '..#.#..', '.#...#.', '#.....#'],
    シ: ['##.....', '...#..#', '##....#', '.....#.', '....#..', '..##...', '##.....'],
    ビ: ['#...#.#', '#..#.#.', '####...', '#......', '#......', '#......', '.#####.'],
    ル: ['..#.#..', '..#.#..', '..#.#..', '..#.#.#', '.#..#.#', '.#..##.', '#...#..'],
    本: ['...#...', '#######', '..###..', '.#.#.#.', '#..#..#', '..###..', '...#...'],
    酒: ['#.#####', '...#.#.', '#.#####', '..##.##', '..#...#', '#.#####', '#.#####'],
};
const WORDS = ['ラーメン', 'カラオケ', 'ビール', 'スシ', '本', '酒', 'カラオケ', 'ラーメン'];
function kana(p, x, y, ch, c, k = 1) {
    KANA[ch]?.forEach((row, j) => [...row].forEach((q, i) => q === '#' && p.rect(x + i * k, y + j * k, k, k, c)));
}
/** Tokyo Tower, `tall` px from its feet to its tip. */
function tower(p, x, base, tall, red, white, side) {
    const half = (u) => (u < 0.36 ? 24 * (1 - u / 0.36) ** 1.7 + 5.4 : u < 0.72 ? 5.4 - (u - 0.36) * 8 : u < 0.8 ? 2.2 : 0.6);
    for (let j = 0; j < tall; j++) {
        const u = j / tall;
        const w = half(u);
        const cols = floor(u * 9) % 2 ? white : red;
        for (let i = -round(w); i <= w; i++) {
            const edge = abs(i) > w - 1.6 - (1 - u);
            const arch = u < 0.13 && abs(i) < w * 0.62 * Math.sqrt(max(0, 1 - (u / 0.13) ** 2));
            const brace = mod(j, 7) === 0 || abs(mod(j, 14) - 7 - (i / max(1, w)) * 7) < 0.8 || abs(mod(j, 14) - 7 + (i / max(1, w)) * 7) < 0.8;
            if (arch || (!edge && !brace))
                continue;
            p.set(x + i, base - j, tone(cols, 0.5 + (i / max(1, w)) * side * 0.4 + (edge ? 0.12 : -0.1), x + i, j));
        }
    }
    for (const [u, w, hh] of [[0.36, 9, 7], [0.68, 5, 4]])
        paint(p, box(round(x - w), round(base - u * tall - hh), w * 2 + 1, hh), ramp(white[white.length - 1]), { sh: 1, hi: 1 });
}
/** Something painted on the ground, over again: for what stands in front of whoever's walking by. */
const again = (c, s) => (p) => {
    const q = c.fg;
    for (let j = 0; j < s.h; j++)
        for (let i = 0; i < s.w; i++) {
            const [x, y] = [s.x + i, s.y + j];
            if (!s.bits[j * s.w + i] || x < c.from || x > c.to)
                continue;
            const k = ((y + q.oy) * q.w + x + q.ox) * 4;
            if (q.data[k + 3] === 255)
                p.set(x, y, [q.data[k], q.data[k + 1], q.data[k + 2]]);
        }
};
export function tokyo(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'night' ? { sky: ['#0a0a1e', '#141330', '#241c46', '#3c2a58'], amb: [118, 106, 140], fig: [226, 206, 226], rim: [255, 120, 200], rimA: 0.7 } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[152, 288], [336, 288], [20, 290], [512, 290]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [214, 28] : [212, 84];
    sky(c, L, T, R - L, 206 - T, { sun, r: 9, hour: h, clouds: 0, stars: 0.3, arc: { x0: 150, x1: 330, hz: 140, top: 100 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.35 : 0.5, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 11 } });
    const look = { ...CITY[time], lit: { night: 0.56, dusk: 0.5, dawn: 0.2, day: 0.12 }[time], mist: 0.4 };
    const hz = mix(look.haze, hex(h.sky[h.sky.length - 1]), 0.4);
    const at = (v, far) => dye(v, h.amb, hz, far);
    const [X, GROUND] = [262, 208];
    // --- the tower, over the roofs at the end of the street ---
    for (let k = 0; k < 12; k++)
        block(bg, GROUND, 168 + k * 14, 13, 34 + ((k * 29) % 34), k % 4 ? 'flat' : 'tank', { ...look, wall: look.wall.map((v) => mix(v, look.haze, 0.35)), mist: 0.6 }, h.side, 1100 + k);
    const orange = dark ? tones('#a84410', '#e87820', '#ffb040', '#ffe088') : at(tones('#8a2a1c', '#cc4a2c', '#f07048', '#ffa880'), 0.12);
    tower(bg, X, GROUND - 4, 178, orange, dark ? tones('#b86a20', '#f0a040', '#ffd070', '#fff0b8') : at(tones('#9a9a9a', '#c8c8c8', '#ececec', '#ffffff'), 0.12), h.side);
    const alight = c.is('tower', dark);
    c.touch.push({ id: 'tower', kind: 'flip', x: X - 20, y: 28, w: 40, h: 140, far: true });
    within(c, (p, m) => {
        if (!alight)
            return;
        // Lit from its feet up, as far as the song goes; its "diamond" lamps change colour every eight beats.
        const v = m.on ? 0.25 + 0.75 * (0.45 * m.bass + 0.55 * m.energy) : 0.55;
        const col = [[255, 150, 50], vivid(pal.accent, 0.64), [120, 190, 255], vivid(pal.primary, 0.62)][mod(floor(m.t / 8), 4)];
        for (let j = 4; j < 176; j += 6) {
            const on = max(0, min(1, (v * 176 - j) / 14));
            if (!on)
                break;
            const u = j / 178;
            const w = u < 0.36 ? 24 * (1 - u / 0.36) ** 1.7 + 5.4 : u < 0.72 ? 5 : 1;
            for (const e of [-1, 1])
                p.rect(X + e * w - 1, GROUND - 4 - j, 2, 2, mix(col, [255, 255, 255], 0.45), on);
            if (j % 12 === 4)
                glowAt(p, X, GROUND - 4 - j, w + 9, 12, col, 0.42 * on);
        }
        glowAt(p, X, 28, 12, 12, [255, 80, 60], 0.35 + 0.5 * m.pulse);
    });
    distance(c, 0.06);
    // --- the street, narrowing to it ---
    const panes = [];
    const row = (x0, wide, lows, more, far, seed, plays) => {
        const l = { ...look, wall: look.wall.map((v) => mix(v, look.haze, far)), mist: far };
        for (const e of [-1, 1])
            for (let x = e < 0 ? 250 - x0 - wide : 250 + x0, k = 0; e < 0 ? x > L - wide : x < R; x += e * (wide + 1), k++) {
                const hh = round(lows + speck(k, e + 2, seed) * more);
                block(bg, GROUND, x, wide, hh, k % 3 ? 'flat' : 'tank', l, h.side, seed * 40 + k * 2 + (e > 0 ? 1 : 0));
                for (let g = 0; g < 7; g++)
                    panes.push([x + 2 + floor(speck(g, k * 2 + e, seed + 1) * (wide - 4)), GROUND - 36 - floor(speck(g, k * 2 + e, seed + 2) * (hh - 40))]);
                const n = k * 2 + (e > 0 ? 1 : 0);
                if (dark && plays.includes(n))
                    within(c, (p, m) => facade(p, m, { x, w: wide, base: GROUND, top: GROUND - hh, cols: showLights(pal)[n % 3], seed: n }));
            }
    };
    const HUES = [[[232, 48, 60], [255, 246, 220]], [[36, 110, 232], [255, 255, 255]], [[250, 206, 50], [180, 24, 40]], [[30, 170, 120], [255, 255, 255]], [[240, 70, 160], [255, 255, 255]], [[250, 246, 236], [214, 36, 50]], [[130, 70, 220], [255, 236, 130]], [[246, 120, 40], [255, 255, 255]]];
    const shine = c.is('signs', time !== 'day');
    /** Upright signs, out over the street: each breathes with its own part of the music. */
    const signs = (all) => (p, m) => {
        for (const [n, { x, y, s, k, z }] of all.entries()) {
            const [w, tall] = [7 * z + 5, [...s].length * 8 * z + 4];
            if (x > c.to + 20 || x + w < c.from - 20)
                continue;
            const [back, ink] = HUES[mod(k, 8)];
            const v = !shine ? 0 : m.on ? 0.45 + 0.55 * bar(m, n % 9, 9) : 0.75 + 0.1 * sin(m.clock * 2 + n);
            p.rect(x - 1, y - 1, w + 2, tall + 2, t(hex('#2a2632')));
            p.rect(x, y, w, tall, shine ? mix(mix(back, INK, 0.45), mix(back, [255, 255, 255], 0.12), v) : t(back));
            [...s].forEach((ch, i) => kana(p, x + round((w - 7 * z) / 2), y + 3 + i * 8 * z, ch, shine ? mix(ink, back, 0.4 * (1 - v)) : t(ink), z));
            if (shine) {
                glowAt(p, x + w / 2, y + tall / 2, w * 1.5, tall * 0.75, back, (dark ? 0.5 : 0.16) * v);
                // Tubes round the edge, running.
                for (let i = 0; i < tall; i += 3)
                    for (const a of [x - 1, x + w])
                        if (mod(i / 3 + floor(m.t * 2) + n, 4) === 0)
                            p.set(a, y + i, [255, 255, 240]);
            }
        }
    };
    row(24, 17, 62, 34, 0.32, 21, [2]);
    const far = [];
    for (const e of [-1, 1])
        for (let k = 0; k < 4; k++)
            far.push({ x: 250 + e * (30 + k * 13) - (e < 0 ? 12 : 0), y: 138 + ((k * 17 + (e > 0 ? 9 : 0)) % 34), s: WORDS[(k * 3 + (e > 0 ? 1 : 0)) % 6], k: k * 3 + (e > 0 ? 2 : 0), z: 1 });
    within(c, signs(far));
    distance(c, 0.15);
    panes.length = 0;
    // The Yamanote line, over the street on its viaduct.
    row(70, 30, 104, 40, 0.14, 22, [0, 3]);
    const front = panes.splice(0);
    if (!dark)
        within(c, (p, m) => glints(p, m, c, front, 0.9, h.sun));
    const conc = at(tones('#4c4a52', '#6e6c74', '#94929a', '#bcbac0'), 0.08);
    for (let x = L; x < R; x++) {
        for (let j = 0; j < 9; j++)
            bg.set(x, 176 + j, conc[j === 0 ? 3 : j > 6 ? 0 : mod(x, 22) === 0 ? 0 : 2]);
        if (mod(x - 180, 70) < 7)
            for (let y = 185; y < GROUND; y++)
                bg.set(x, y, conc[mod(x - 180, 70) < 2 ? 3 : 1]);
    }
    c.touch.push({ id: 'train', kind: 'poke', x: -60, y: 156, w: 620, h: 28, far: true });
    within(c, (p, m) => {
        const s = passing(m, 'train', 19, 8, 13);
        if (s >= 8)
            return;
        const x0 = L - 20 + (s / 8) * (R - L + 370);
        for (let k = 0; k < 6; k++) {
            const x = round(x0 - k * 54);
            if (x > c.to || x + 52 < c.from)
                continue;
            paint(p, box(x, 159, 52, 16), ramp(t(hex('#dfe3e6'))), { sh: 2, hi: 1 });
            p.rect(x, 170, 52, 3, t(hex('#8ac53f')));
            for (let i = 3; i < 48; i += 8) {
                p.rect(x + i, 162, 6, 6, dark ? [255, 246, 214] : t(hex('#5a7488')));
                if (i % 3)
                    p.rect(x + i + 2, 164 - (m.on ? round(m.dip * ((i + k) % 2)) : 0), 2, 4, t(hex('#3a3444')));
            }
            if (dark)
                glowAt(p, x + 26, 166, 34, 12, [255, 240, 200], 0.4);
        }
    });
    c.rate = 0.35;
    for (let x = L; x < R; x++)
        for (let y = GROUND; y < 218; y++)
            bg.set(x, y, tone(at(tones('#2a2832', '#3c3a46', '#52505c'), 0.1), rough(x / 8, y / 2, 1131), x, y));
    // --- either side of the crossing: signs from the pavement to the roof ---
    const [LEFT, RIGHT] = [84, 398];
    const walls = { ...look, mist: 0 };
    for (let x = LEFT, k = 0; x > L - 60; x -= 58, k++)
        block(fg, 216, x - 58, 58, 160 + ((k * 47 + 20) % 50), 'flat', walls, h.side, 1140 + k);
    for (let x = RIGHT, k = 0; x < R; x += 58, k++)
        block(fg, 216, x, 58, 166 + ((k * 41 + 8) % 46), 'flat', walls, h.side, 1160 + k);
    const boards = [[24, 40, 46, 50], [-36, 58, 48, 38], [-94, 36, 46, 62], [410, 46, 44, 60], [470, 30, 46, 44], [526, 60, 46, 40]];
    for (let x = -152; x > L - 40; x -= 58)
        boards.push([x, 44 + mod(x * 3, 30), 46, 48]);
    for (let x = 586; x < R; x += 58)
        boards.push([x, 40 + mod(x * 3, 34), 46, 48]);
    for (const [x, y, w, hh] of boards)
        paint(fg, box(x - 2, y - 2, w + 4, hh + 4), ramp('#24202e'), { sh: 1, hi: 1 });
    const near = [];
    for (const [n, x] of [LEFT - 14, LEFT - 34, 26, 2, -24, -48, -76, -100, -130, -160, -190].entries())
        near.push({ x, y: 98 + ((n * 23) % 30), s: WORDS[n % 8], k: n * 3 + 1, z: n % 3 === 0 ? 2 : 1 });
    for (const [n, x] of [RIGHT - 6, RIGHT + 18, 440, 462, 488, 512, 540, 566, 600, 640, 680, 720, 770, 820, 870].entries())
        near.push({ x, y: 104 + ((n * 19) % 28), s: WORDS[(n + 3) % 8], k: n * 5 + 2, z: n % 3 === 1 ? 2 : 1 });
    // (The stall's in front of these: they hang clear of its roof.)
    for (const s of near)
        if (s.x < 12 && s.x + 7 * s.z + 6 > -114)
            s.y = min(s.y, 152 - [...s.s].length * 8 * s.z - 4);
    c.touch.push({ id: 'signs', kind: 'flip', x: L, y: 34, w: LEFT - L, h: 130 }, { id: 'signs', kind: 'flip', x: RIGHT, y: 34, w: R - RIGHT, h: 130 });
    const neon = [vivid(pal.accent), hex('#2f7fe8'), vivid(pal.primary, 0.58), hex('#f0c22c'), hex('#e8303c'), hex('#22b8a0'), vivid(pal.secondary)];
    if (shine)
        for (const [x, k] of [[-120, 4], [20, 0], [450, 2], [610, 1]])
            c.lights.push({ x, y: 226, rx: 150, ry: 80, col: neon[k], a: dark ? 0.95 : 0.16 });
    c.live.push((p, m) => {
        for (const [i, [x, y, w, hh]] of boards.entries())
            if (x + w > c.from && x < c.to) {
                billboard(p, x, y, w, hh, i * 5 + 1, m, neon, shine ? 1 : 0.3);
                if (shine && dark)
                    glowAt(p, x + w / 2, y + hh / 2, w * 0.9, hh, neon[(i * 5 + 1) % 7], 0.2 + 0.14 * m.pulse);
            }
    });
    c.live.push(signs(near));
    // Shops at the foot of them: a convenience store, game centre, more.
    for (const [a, b] of [[L, LEFT], [RIGHT, R]])
        for (let x = a, k = 0; x < b; x += 40, k++) {
            const w = min(39, b - x);
            fg.rect(x, 178, w, 38, hex('#26222e'));
            const face = [['#2f8a4a', '#f4f4f0', '#e8702c'], ['#d83a4a', '#ffffff', '#d83a4a'], ['#3a5ab8', '#f4e04a', '#3a5ab8']][k % 3].map(hex);
            for (let j = 0; j < 3; j++)
                fg.rect(x, 172 + j * 3, w, 3, face[j]);
            c.emit.push((p) => {
                p.rect(x + 2, 184, w - 4, 30, mix(hex('#fff0cc'), hex('#8a8088'), dark ? 0 : 0.5));
                for (let i = 4; i < w - 6; i += 5)
                    for (let j = 0; j < 3; j++)
                        p.rect(x + i, 188 + j * 8, 3, 5, hex(['#e2574c', '#4fa3c7', '#f0c653', '#5cb87a', '#a98ae0'][(i + j * 3 + k) % 5]));
                p.rect(x + w / 2 - 5, 186, 10, 28, mix(hex('#d8ecf4'), hex('#6a7480'), dark ? 0.1 : 0.4));
            });
        }
    // --- the crossing: wet, and everything above it upside down in it ---
    soil(fg, c, { y0: () => 214, cols: tones('#1e1c28', '#2c2a38', '#3c3a4a', '#50505e', '#6a6a7a'), horizon: 172, seed: 1170, grit: 0.003 });
    paint(fg, box(L - 2, 213, LEFT + 6 - L, 4), ramp('#a09cac'), { sh: 1, hi: 1 });
    paint(fg, box(RIGHT - 4, 213, R - RIGHT + 6, 4), ramp('#a09cac'), { sh: 1, hi: 1 });
    const paintwork = tones('#9a98a8', '#c0beca', '#e4e2ea');
    for (let y = 222; y < B; y++) {
        const z = (y - 172) / 100;
        for (let x = L; x < R; x++) {
            const u = (x - 250) / z;
            const v = 100 / z;
            // Straight over in front of us, and corner to corner beyond.
            const ahead = v > 88 && v < 118 && abs(u) < 330 && mod(u, 30) < 15;
            const slant = v > 126 && v < 190 && abs(u - (v - 158) * 2.2) < 46 && mod(u * 0.7 + v * 1.4, 22) < 11;
            const other = v > 126 && v < 190 && abs(u + (v - 158) * 2.2) < 46 && mod(u * 0.7 - v * 1.4, 22) < 11;
            if ((ahead || slant || other) && rough(x / 5, y / 3, 1171, 3) > 0.33)
                fg.set(x, y, tone(paintwork, rough(x / 9, y / 4, 1172), x, y));
        }
    }
    const wet = c.is('rain', dark);
    c.live.push((p, m) => {
        // The signs, run down the road in streaks, long as they're bright.
        if (!shine || !(dark || wet))
            return;
        for (const [n, { x, s, k, z }] of near.entries()) {
            if (x < c.from - 20 || x > c.to + 20)
                continue;
            const v = m.on ? 0.35 + 0.65 * bar(m, n % 9, 9) : 0.6;
            const w = 7 * z + 5;
            for (let j = 0; j < 20 + [...s].length * 8 * v; j += 2)
                p.rect(x + sin(m.clock * 1.6 + j * 0.5 + n) * 2 + (speck(j, n, 1173) - 0.5) * 4, 218 + j, w * (0.5 + 0.5 * speck(j, n, 1174)), 1, HUES[mod(k, 8)][0], 0.5 * v * (1 - j / 70));
        }
        for (let j = 0; j < 46; j += 2)
            p.rect(X - 12 + sin(m.clock + j * 0.4) * 2, 216 + j, 6 + j * 0.05, 1, [255, 150, 60], 0.3 * (1 - j / 50));
        // Rings where drops land: more of them for the highs.
        const drops = 16 + 34 * hears(m, 'highs');
        for (let k = 0; k < drops; k++) {
            const u = mod(m.clock * 1.3 + k * 0.37, 1);
            const x = L + mod(k * 71 + floor(m.clock * 1.3 + k * 0.37) * 137, R - L);
            if (x < c.from || x > c.to)
                continue;
            const y = 226 + mod(k * 29, max(20, min(B, 300) - 230));
            const r = 1 + u * 5;
            for (const [a, b] of [[-r, 0], [r, 0], [-r * 0.7, -r * 0.25], [r * 0.7, -r * 0.25], [-r * 0.7, r * 0.25], [r * 0.7, r * 0.25]])
                p.set(x + a, y + b, [214, 226, 255], 0.55 * (1 - u) * min(1, drops - k));
        }
    });
    c.live.push((p, m) => {
        // A taxi goes through, then everybody else, under umbrellas, all ways at once.
        const s = mod(m.clock, 17);
        if (s < 5) {
            const x = round(R + 40 - (s / 5) * (R - L + 80));
            const y = 230;
            const car = ramp(t(hex('#f0c22c')));
            shadow(p, x, y + 1, 28, 0.34);
            paint(p, blob([[x - 29, y - 2], [x - 29, y - 10], [x - 16, y - 12], [x - 10, y - 21], [x + 10, y - 21], [x + 17, y - 12], [x + 29, y - 10], [x + 29, y - 2]]), car, { sh: 3, hi: 2 });
            p.rect(x - 28, y - 8, 57, 2, t(hex('#d83040')));
            for (const e of [-1, 1])
                paint(p, poly([[x + e, y - 12], [x + e, y - 19], [x + e * 8, y - 19], [x + e * 13, y - 12]]), ramp(t(hex('#8fb0c4'))), { sh: 1, hi: 1 });
            paint(p, box(x - 4, y - 25, 9, 4), ramp(dark ? [120, 255, 170] : t(hex('#3a9a5a'))), { sh: 0, hi: 1 });
            for (const e of [-17, 17])
                paint(p, ell(x + e, y - 2, 5), ramp(t(hex('#26242e'))), { sh: 1, hi: 0 });
            if (dark)
                glowAt(p, x - 32, y - 7, 24, 9, [255, 246, 214], 0.85);
            if (dark)
                glowAt(p, x + 30, y - 7, 10, 7, [255, 60, 50], 0.7);
        }
        const BROLLY = ['#f4f4f8', '#e2574c', '#3a4a6a', '#f0c653', '#e8e8f0', '#5a8ac8', '#2c2c38', '#e889b0'];
        for (let k = 0; k < 22; k++) {
            const d = k % 2 ? 1 : -1;
            const x = round(L + mod(d * m.clock * (6 + (k % 5) * 1.7) + k * 61, R - L + 40) - 20);
            if (x < c.from - 14 || x > c.to + 14)
                continue;
            const y = 222 + (k % 5) * 4;
            const tall = 20 + (k % 5) * 1.6;
            folk(p, x, y, tall, k + 1, 1 + (floor(m.clock * 4 + k) % 2), t);
            if (wet && k % 3) {
                const top = y - tall - 6 + (m.on ? round(m.dip * (k % 2)) : 0);
                const col = t(hex(BROLLY[k % 8]));
                p.rect(x, top + 3, 1, 9, t(INK));
                for (let j = 0; j < 5; j++)
                    p.rect(x - 4 - j * 1.4, top + j, 9 + j * 2.8, 1, mix(col, j < 1 ? [255, 255, 255] : INK, j < 1 ? 0.3 : j * 0.05));
            }
        }
    });
    // --- a stall down an alley: skewers over charcoal, red lanterns ---
    const wood = ramp('#7a4a30');
    shadow(fg, -52, 262, 48, 0.36);
    paint(fg, box(-100, 226, 96, 34), wood, { sh: 3, hi: 1 });
    for (let x = -98; x < -6; x += 8)
        fg.rect(x, 229, 1, 30, wood[0]);
    paint(fg, box(-104, 222, 104, 6), ramp('#b07a4c'), { sh: 1, hi: 1 });
    for (const x of [-102, -5])
        paint(fg, box(x, 168, 3, 92), wood, { sh: 1, hi: 1 });
    paint(fg, poly([[-112, 172], [-104, 156], [2, 156], [10, 172]]), ramp('#3a3a48'), { sh: 3, hi: 1 });
    const lanternsOn = c.is('lanterns', time !== 'day');
    c.touch.push({ id: 'lanterns', kind: 'flip', x: -110, y: 156, w: 116, h: 44 });
    c.touch.push({ id: 'grill', kind: 'poke', x: -100, y: 204, w: 96, h: 40 });
    if (lanternsOn)
        c.lights.push({ x: -52, y: 214, rx: 90, ry: 60, col: [255, 150, 80], a: dark ? 1.1 : 0.3 });
    c.live.push((p, m) => {
        // A half curtain across the front, stirring; the cook behind it.
        const shade = { ambient: dark ? [226, 178, 140] : h.fig, rim: [255, 170, 90], a: 0.6, side: 1 };
        extra(p, -52, 238, { top: '#f4f0ea', bottom: '#2a2a3a', skin: '#e0b088', hair: '#2f5fa8', hairStyle: 'cap', arms: m.since('grill') < 2 ? 'up' : 'glass', shade }, m.t, 0.4 + 0.4 * m.energy, m.pace);
        paint(p, box(-100, 226, 96, 10), ramp(t(hex('#8a5434'))), { sh: 1, hi: 1 });
        paint(p, box(-104, 222, 104, 5), ramp(t(hex('#b07a4c'))), { sh: 1, hi: 1 });
        for (let k = 0; k < 6; k++) {
            const x = -98 + k * 16;
            const w = round(m.on ? sin(((m.t + k) * PI) / 2 + PI / 2) * (0.3 + 2.4 * m.mids) : sin(m.clock + k));
            paint(p, poly([[x, 173], [x + 14, 173], [x + 14 + w, 188], [x + w, 188]]), ramp(t(hex('#28407a'))), { sh: 2, hi: 1 });
            if ('ラーメン'[k - 1])
                kana(p, x + 4 + round(w / 2), 177, 'ラーメン'[k - 1], t([246, 244, 236]));
        }
        // Skewers, turned on the beat, spitting when they're touched.
        const hot = 0.6 + 0.4 * (m.on ? m.pulse : 0.3);
        p.rect(-92, 219, 34, 3, t(hex('#3a3640')));
        for (let k = 0; k < 11; k++)
            p.rect(-91 + k * 3, 220, 2, 1, [255, 110, 40], hot);
        for (let k = 0; k < 6; k++) {
            p.rect(-90 + k * 5.4, 211, 1, 10, t(hex('#e0c890')));
            for (let j = 0; j < 3; j++)
                p.rect(-91 + k * 5.4, 212 + j * 3, 3, 2, t(hex(mod(j + k + (m.on ? m.near : 0), 2) ? '#a85a30' : '#c87a40')));
        }
        glowAt(p, -75, 217, 24, 12, [255, 120, 50], 0.5 * hot);
        steam(p, -76, 208, m, 0.5 + 0.5 * (m.on ? m.bass : 0.3) + (m.since('grill') < 2 ? 0.5 : 0));
        for (const [k, col] of ['#f4f0ea', '#e8c040', '#f4f0ea'].entries()) {
            paint(p, box(-44 + k * 12, 214, 7, 8), ramp(t(hex(col))), { sh: 1, hi: 1 });
            if (k === 1)
                p.rect(-32, 212, 7, 3, t([255, 252, 240]));
        }
        // The lanterns.
        for (let k = 0; k < 5; k++) {
            const v = !lanternsOn ? 0 : m.on ? bar(m, k * 2, 10) : 0.45;
            const x = round(-98 + k * 23.5 + (m.on ? sin(((m.t + k + 1) * PI) / 2 + PI / 2) * (0.3 + 3 * m.bass) : sin(m.clock + k)));
            paint(p, ell(x, 199, 6, 8), ramp(lanternsOn ? mix([222, 38, 30], [255, 170, 96], 0.15 + 0.5 * v) : t(hex('#d8281e'))), { sh: 2, hi: 2 });
            kana(p, x - 3, 196, '酒', lanternsOn ? [60, 10, 10] : t(INK));
            p.rect(x - 3, 190, 7, 2, t(INK));
            p.rect(x - 3, 206, 7, 2, t(INK));
            if (lanternsOn)
                glowAt(p, x, 199, 18, 18, [255, 90, 50], 0.3 + 0.55 * v);
        }
    });
    // Tall banners on the pavement, either side: the bass fills one, the middle of the song the other.
    for (const [k, x] of [96, 372].entries()) {
        fg.rect(x, 160, 2, 66, hex('#c8ccd4'));
        fg.rect(x - 4, 224, 10, 3, hex('#4a4854'));
        fg.rect(x, 160, 16, 1, hex('#c8ccd4'));
        c.live.push((p, m) => {
            const v = hears(m, k ? 'mids' : 'bass', 0.2);
            const [back, ink] = HUES[k ? 1 : 0];
            for (let j = 0; j < 50; j++) {
                const u = j / 50;
                const turn = u * 6 - m.clock * 2.8 + k;
                const [dx, lit] = [(0.5 + 6 * v) * u * sin(turn), Math.cos(turn) * v];
                p.rect(x + 2 + dx, 161 + j, 13, 1, t(mix(back, lit > 0 ? [255, 255, 255] : INK, abs(lit) * 0.24)));
            }
            ['ラーメン', 'カラオケ'][k].split('').forEach((ch, i) => {
                const u = (6 + i * 11) / 50;
                kana(p, round(x + 5 + (0.5 + 6 * v) * u * sin(u * 6 - m.clock * 2.8 + k)), 164 + i * 11, ch, t(ink));
            });
        });
    }
    // Two machines that never close, and a good dog who waited.
    for (const [n, x] of [414, 436].entries()) {
        shadow(fg, x + 10, 248, 13, 0.3);
        paint(fg, box(x, 204, 21, 44), ramp(n ? '#e8ecf0' : '#d83040'), { sh: 2, hi: 1 });
        c.emit.push((p) => {
            p.rect(x + 2, 207, 17, 20, dark ? [226, 244, 255] : hex('#a8b8c4'));
            for (let j = 0; j < 3; j++)
                for (let i = 0; i < 5; i++)
                    p.rect(x + 3 + i * 3, 208 + j * 7, 2, 5, hex(['#e2574c', '#4fa3c7', '#5cb87a', '#f0c653', '#8a5a3a', '#f4f4f4'][(i * 2 + j + n) % 6]));
            p.rect(x + 4, 238, 13, 5, hex('#2a2a34'));
        });
        if (dark)
            c.lights.push({ x: x + 10, y: 240, rx: 34, ry: 30, col: [210, 236, 255], a: 0.7 });
    }
    c.touch.push({ id: 'hachiko', kind: 'poke', x: 482, y: 206, w: 40, h: 58 });
    shadow(fg, 502, 264, 24, 0.3);
    paint(fg, box(484, 244, 37, 20), ramp('#8a8690'), { sh: 3, hi: 1 });
    fg.text(489, 251, 'HACHI', hex('#3a3642'));
    const bronze = ramp('#6a5a48');
    paint(fg, blob([[490, 245], [491, 232], [496, 222], [506, 222], [512, 232], [515, 245]]), bronze, { sh: 3, hi: 1 });
    for (const x of [494, 503])
        paint(fg, box(x, 234, 4, 11), bronze, { sh: 1, hi: 1 });
    paint(fg, ell(499, 217, 8, 7), bronze, { sh: 2, hi: 1 });
    paint(fg, box(488, 217, 7, 5), bronze, { sh: 1, hi: 1 });
    for (const [a, b] of [[494, 206], [506, 206]])
        paint(fg, poly([[a - 3, 213], [a, b], [a + 4, 212]]), bronze, { sh: 1, hi: 1 });
    fg.rect(495, 215, 2, 2, INK);
    fg.rect(487, 218, 2, 2, INK);
    // (Everyone goes by behind these.)
    for (const s of [box(414, 204, 21, 44), box(436, 204, 21, 44), box(484, 244, 37, 20), blob([[490, 245], [491, 232], [496, 222], [506, 222], [512, 232], [515, 245]]), ell(499, 217, 8, 7), box(488, 217, 7, 5), poly([[491, 213], [494, 206], [498, 212]]), poly([[503, 213], [506, 206], [510, 212]])])
        c.live.push(again(c, s));
    c.live.push((p, m) => {
        for (const [n, x] of [414, 436].entries())
            for (let i = 0; i < 5; i++)
                p.rect(x + 3 + i * 3, 229, 2, 2, mod(i + n + floor(m.t * 2), 5) === 0 ? [140, 255, 170] : t(hex('#4a7a5a')));
    });
    c.live.push((p, m) => {
        const s = m.since('hachiko');
        if (s < 2.4)
            for (let k = 0; k < 4; k++) {
                const u = s / 2.4 - k * 0.12;
                if (u < 0 || u > 1)
                    continue;
                const [x, y] = [500 + sin(u * 6 + k * 2) * 9, 204 - u * 34];
                for (const [a, b, w] of [[-3, 0, 3], [1, 0, 3], [-3, 1, 7], [-2, 2, 5], [-1, 3, 3], [0, 4, 1]])
                    p.rect(x + a, y + b, w, 1, [255, 110, 140], 1 - u);
            }
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, 60, 262, { top: '#f07ab0', bottom: '#f4f0ea', skin: '#eec1a0', hair: '#e8c060', hairStyle: 'bun', arms: m.energy > 0.5 ? 'up' : 'one', shade }, m.t, 0.55 * m.energy, m.pace);
        extra(p, 84, 264, { top: '#2c2c38', bottom: '#5a6a8a', skin: '#e0b088', hair: '#2b2333', arms: 'glass', shade }, m.t + 1, 0.5 * m.energy, m.pace);
    });
    if (time !== 'day')
        bigText(fg, -96, 159, 'YAKITORI', hex('#ffd890'), 1);
    // Cables over our heads; somebody's bicycle; an umbrella going by close to.
    const q = rng(c.seed + 117);
    for (const [x0, d] of [[c.edge.l, 1], [c.edge.r, -1]]) {
        for (let k = 0; k < 5; k++)
            c.close.line(x0 - d * 4, T + 4 + k * 5, x0 + d * 104, T - 6 + k * 3 + q() * 4, INK);
        paint(c.close, box(d > 0 ? x0 : x0 - 9, T - 4, 9, 70), ramp('#4a4654'), { sh: 2, hi: 1 });
        paint(c.close, blob([[x0 - d * 4, B - 34], [x0 + d * 20, B - 54], [x0 + d * 50, B - 50], [x0 + d * 72, B - 28], [x0 + d * 50, B - 33], [x0 + d * 22, B - 30]]), ramp(d > 0 ? '#5a6a9a' : '#a84a5a'), { sh: 3, hi: 2 });
        paint(c.close, limb([[x0 + d * 34, B - 34], [x0 + d * 32, B + 4]], [1, 1]), ramp('#2a2632'), { sh: 0, hi: 0 });
    }
}
