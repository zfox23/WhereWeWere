/**
 * Band Class art — days and nights out, off the user's photographs: a night
 * game at Fenway Park, an air show at a small airfield, and a film on a sheet
 * in somebody's back garden.
 */
import { hex, mix, rng } from '../pixel';
import { bayer, noise, rough, screen, speck, tone, vivid } from './canvas';
import { CITY, DECK, low } from './city';
import { overhang, shadeOf } from './abroad';
import { bar, fireflies, heard } from './lights';
import { COATS, HAIRS, SKINS, block, clouds, dye, folk, leafy, range, skyline, soil, tinter, tones, tuft } from './land';
import { bigText, birds, daylight, isDark, sky, steam, table } from './scenery';
import { INK, blob, box, distance, ell, extra, floor3d, glowAt, growing, laid, limb, mod, paint, passing, poly, ramp, shadow, wire, within } from './stage';
const { abs, cos, floor, hypot, max, min, round, sin, PI } = Math;
// --- Fenway ----------------------------------------------------------------------------------------
/** Rows and rows of people in the stands from (x0, y0) to (x1, y1): where each sits, for the wave to lift. */
function stands(p, x0, x1, y0, y1, s, seed, light, far, haze) {
    const cols = dye([...COATS, hex('#c8202c'), hex('#c8202c'), hex('#1e2c54'), hex('#f2efe8')], light, haze, far);
    const skins = dye(SKINS, light, haze, far);
    const hats = dye([...HAIRS, hex('#1e2c54'), hex('#c8202c')], light, haze, far);
    const seat = dye(tones('#5a1a1e', '#8a2a2a', '#1e3a30'), light, haze, far);
    for (let x = x0; x < x1; x++)
        for (let y = round(y0(x)); y < y1(x); y++)
            p.set(x, y, seat[mod(y, s) < 1 ? 0 : 1]);
    for (let y = 0; y < 90; y += s)
        for (let x = x0 + speck(y, 1, seed) * s; x < x1; x += s * 0.92) {
            const top = y0(x) + y;
            if (top > y1(x) - 1 || speck(round(x), y, seed) < 0.1)
                continue;
            const k = floor(speck(round(x), y, seed + 1) * 97);
            p.rect(x, top - s * 0.3, max(1, s * 0.5), max(1, s * 0.42), skins[k % skins.length]);
            p.rect(x, top - s * 0.5, max(1, s * 0.5), max(1, s * 0.24), hats[(k * 3) % hats.length]);
            p.rect(x - s * 0.14, top + s * 0.12, max(1, s * 0.76), max(1, s * 0.62), cols[(k * 5) % cols.length]);
        }
}
export function fenway(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'dusk' ? { sky: ['#26346c', '#4a5c94', '#8a80a8', '#e0a088', '#ffcc90'], cloud: '#6a6a94', amb: [206, 178, 172] } : time === 'night' ? { amb: [150, 152, 178], fig: [222, 222, 236] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[150, 288], [332, 288], [36, 292], [478, 292]];
    c.wall = [];
    c.gear = [302, 284];
    sky(c, L, T, R - L, 150 - T, { sun: time === 'day' ? [320, 34] : [300, 36], r: 12, hour: h, clouds: 0, arc: { x0: 140, x1: 400, hz: 132, top: 98 } });
    clouds(c, { cols: time === 'dusk' ? ['#2a3866', '#5a6494', '#e8b0a0'] : time === 'night' ? ['#141a40', '#26305c', '#4a5684'] : DECK[time], cover: 0.6, to: 128, low: low(time) });
    const floods = c.is('floods', dark);
    /** What the lights do to the place: all but daylight. */
    const lawn = dark && floods ? [248, 252, 240] : h.amb;
    const hz = mix(CITY[time].haze, hex(h.sky[h.sky.length - 1]), 0.4);
    const look = { ...CITY[time], mist: 0.3 };
    const at = (v, far = 0, own = h.amb) => dye(v, own, hz, far);
    // The two towers of the Back Bay, over the bleachers.
    skyline(bg, c, { base: 136, look, side: h.side, seed: 1501, low: 6, high: 22, wide: 12 });
    block(bg, 136, 356, 15, 62, 'flat', { ...look, wall: at(tones('#3a6478', '#5a8ca0', '#8abcc8', '#c4e0e4'), 0.12) }, h.side, 1502);
    block(bg, 136, 398, 17, 52, 'flat', { ...look, wall: at(tones('#4a4a54', '#6c6c76', '#94949c', '#c0c0c4'), 0.12) }, h.side, 1503);
    if (dark)
        within(c, (p, m) => {
            for (const [x, w, y] of [[356, 15, 74], [398, 17, 84]])
                for (let j = 0; j < 3; j++)
                    p.rect(x, y + j * 2, w, 1, j % 2 ? vivid(pal.primary, 0.6) : vivid(pal.accent, 0.6), 0.4 + 0.6 * m.pulse);
        });
    // A sign over the street behind: a triangle in red neon.
    const sign = at(tones('#f6f2ea'), 0.05, dark ? [255, 255, 255] : h.amb)[0];
    bg.rect(66, 62, 32, 32, sign);
    for (const x of [70, 92])
        bg.rect(x, 94, 2, 24, at(tones('#4a4a54'))[0]);
    const neon = (p, v) => {
        for (let j = 0; j < 19; j++)
            for (let i = -j * 0.62; i <= j * 0.62; i++)
                p.set(82 + i, 66 + j, mix(hex('#7a1c1c'), hex('#ff4a34'), v));
        p.text(71, 87, 'ENCORE', mix(hex('#24346c'), hex('#5a8aff'), v));
    };
    neon(bg, dark ? 0.6 : 0.85);
    if (dark)
        within(c, (p, m) => {
            // Its triangle fills and empties, as it always has.
            const n = m.on ? m.t / 8 : m.clock / 7;
            const f = min(1, mod(n, 1) * 1.6);
            neon(p, 0.35);
            for (let j = 19 - round(19 * f); j < 19; j++)
                for (let i = -j * 0.62; i <= j * 0.62; i++)
                    p.set(82 + i, 66 + j, [255, 96, 70]);
            glowAt(p, 82, 78, 34, 30, [255, 80, 60], 0.3 + 0.3 * f);
        });
    distance(c, 0.05);
    // --- the far side of the field: the wall, the bleachers, the lights ---
    const TOWERS = [[-70, 34], [148, 44], [300, 50], [446, 36], [620, 30], [820, 34]];
    const steel = at(tones('#2a3a38', '#4a5e58', '#7a8e84'));
    for (const [x, y] of TOWERS) {
        for (let j = y + 14; j < 132; j++)
            for (const e of [-1, 1]) {
                bg.set(x + e * (3 + (j - y) * 0.03), j, steel[e > 0 ? 2 : 1]);
                if (mod(j, 9) < 1)
                    bg.rect(x - 4, j, 9, 1, steel[1]);
                if (mod(j + e * 4, 18) < 9)
                    bg.set(x + e * (mod(j, 9) - 4), j, steel[0]);
            }
        bg.rect(x - 16, y, 33, 15, steel[0]);
        for (let r = 0; r < 3; r++)
            for (let k = 0; k < 7; k++)
                bg.rect(x - 14 + k * 4.4, y + 2 + r * 4.4, 3, 3, floods ? hex('#fffbe8') : steel[2]);
    }
    c.touch.push({ id: 'floods', kind: 'flip', x: 128, y: 34, w: 40, h: 34, far: true });
    const crowdTop = (x) => (x < 250 ? 112 : 108 + 5 * sin((x - 250) / 70));
    stands(bg, max(L, 246), R, (x) => crowdTop(x), () => 148, 4, 1510, lawn, 0.1, hz);
    stands(bg, L, -62, () => 100, () => 150, 4, 1511, lawn, 0.08, hz);
    const PENNANTS = [270, 338, 404, 498, 566, 660, 780].filter((x) => x < R - 4);
    for (const x of PENNANTS)
        bg.rect(x, crowdTop(x) - 23, 1, 25, steel[2]);
    // The wall: thirty-seven feet of green, seats on top, numbers in it.
    const GREEN = at(tones('#0e3a2c', '#17523e', '#206a50', '#2f8464'), 0.03, lawn);
    stands(bg, -62, 246, () => 103, () => 112, 4, 1512, lawn, 0.05, hz);
    for (let x = -62; x < 246; x++)
        for (let y = 112; y < 150; y++)
            bg.set(x, y, tone(GREEN, 0.56 + (y < 114 ? 0.3 : 0) + (mod(x, 38) < 1 ? -0.3 : 0) + (rough(x / 20, y / 8, 1513, 2) - 0.5) * 0.3, x, y));
    bg.rect(38, 118, 128, 29, GREEN[0]);
    for (let k = 0; k <= 14; k++)
        bg.rect(74 + k * 6, 124, 1, 18, GREEN[2]);
    bg.rect(38, 132, 128, 1, GREEN[2]);
    c.touch.push({ id: 'score', kind: 'poke', x: 38, y: 116, w: 128, h: 32, far: true });
    const RUNS = ['01020300', '20003001'];
    c.liveBg.push((p, m) => {
        const white = dark && !floods ? [150, 160, 170] : [246, 246, 236];
        p.text(42, 125, 'BAND', white);
        p.text(42, 135, 'REST', white);
        p.text(74, 118, '12345678 R', [240, 206, 100]);
        // An inning to every sixteen beats; the home side's always ahead by the end.
        const inning = m.on ? mod(floor(m.t / 16), 8) + 1 : 5;
        for (let r = 0; r < 2; r++)
            for (let k = 0; k < inning; k++)
                p.text(75 + k * 6, 126 + r * 10, RUNS[r][k], white);
        const total = (r) => [...RUNS[r].slice(0, inning)].reduce((a, v) => a + Number(v), 0);
        const won = m.since('homer') < 8 ? 1 : 0;
        for (const [r, n] of [[0, total(0) + won], [1, min(total(0) + won - 1, total(1)) < 0 ? 0 : min(total(0) + won - 1, total(1))]])
            p.text(136, 126 + r * 10, `${n}`, [255, 226, 120]);
        // A lamp each for balls and strikes: what the song's doing.
        for (let k = 0; k < 5; k++)
            p.rect(146 + k * 4, 128, 2, 2, (m.on ? bar(m, k, 5) > 0.5 : k < 2) ? [255, 90, 70] : GREEN[2]);
        for (let k = 0; k < 5; k++)
            p.rect(146 + k * 4, 138, 2, 2, (m.on ? heard(m, k / 4) > 0.4 : k < 3) ? [110, 255, 140] : GREEN[2]);
    });
    // The wave, round and round the ground; the lamps up there, as loud as the song.
    c.liveBg.push((p, m) => {
        const at0 = m.on ? m.t / 8 : m.clock / 11;
        for (let x = max(c.from, L); x < min(c.to, R); x += 2) {
            const u = mod(x / 620 - at0, 1);
            const up = u < 0.14 ? sin((u / 0.14) * PI) : 0;
            if (up < 0.1)
                continue;
            const [y0, y1] = x > -62 && x < 246 ? [103, 112] : x < -62 ? [100, 150] : [crowdTop(x), 143];
            for (let y = y0; y < y1 - 2; y += 4) {
                const k = floor(speck(x, round(y), 1520) * 97);
                if (k % 3 === 0)
                    continue;
                p.rect(x, y - 3 * up, 1, 4, t(SKINS[k % 5]));
                if (k % 7 === 0)
                    p.rect(x - 1, y - 4 - 2 * up, 3, 2, [255, 255, 255]);
            }
        }
        // Up on the roof of the stand, pennants: the wind in them is the bass.
        for (const [k, x] of PENNANTS.entries()) {
            const wind = m.on ? 0.3 + 0.9 * m.bass : 0.5;
            const top = crowdTop(x) - 22;
            const col = t([hex('#c8202c'), hex('#1e2c54'), hex('#f0c850')][k % 3]);
            for (let i = 0; i < 15; i++)
                p.rect(x + 1 + i, top + (1 - min(1, wind)) * i * 0.8 + wind * 1.8 * (i / 15) * sin(i * 0.6 - m.clock * 5 + k), 1, max(1, 7 - i * 0.44), col);
        }
        // In the seats, the highs: sun on glasses by day, and phones after dark.
        if (m.on)
            for (let k = 0; k < 80; k++) {
                const x = L + speck(k, 1, 1525) * (R - L);
                if (x < c.from || x > c.to)
                    continue;
                const v = m.highs * max(0, sin(m.clock * 1.7 + k * 2.4)) ** 1.5;
                if (v < 0.1)
                    continue;
                const y = x > -62 && x < 246 ? 104 + speck(k, 2, 1525) * 6 : crowdTop(x) + 3 + speck(k, 2, 1525) * 30;
                p.rect(x, y, 2, 1, [255, 255, 250], min(1, v * 1.5));
                for (const [i, j] of [[-1, 0], [2, 0], [0, -1], [0, 1]])
                    p.set(x + i, y + j, [255, 252, 236], 0.6 * v);
            }
        if (floods)
            for (const [k, [x, y]] of TOWERS.entries()) {
                const v = m.on ? 0.6 + 0.4 * bar(m, k, TOWERS.length) : 0.75;
                glowAt(p, x, y + 7, 60, 50, [255, 250, 224], (dark ? 0.85 : 0.3) * v);
                glowAt(p, x, y + 7, 24, 16, [255, 255, 246], (dark ? 0.9 : 0.4) * v);
                if (dark)
                    for (let i = -44; i <= 44; i++)
                        screen(p, x + i, y + 7, [255, 250, 230], 0.5 * (1 - abs(i) / 44) * v);
            }
    });
    distance(c, 0.1);
    // --- the field ---
    const GRASS = at(tones('#1c4a1c', '#2c6a24', '#46882e', '#62a63a', '#86c450'), 0, lawn);
    const DIRT = at(tones('#5e3420', '#82492c', '#a8623c', '#c48050'), 0, lawn);
    const HX = 268;
    const HZ = 128;
    /** A point on the field, in feet from the plate: across to first base side, and out. */
    const spot = (u, v) => {
        const k = 70 / (v + 74);
        return [HX + u * k * 1.75, HZ + 92 * k];
    };
    for (let y = 146; y < 236; y++) {
        const k = (y - HZ) / 92;
        const v = 70 / k - 74;
        for (let x = L; x < R; x++) {
            const u = (x - HX) / (k * 1.75);
            const track = v > 288 - max(0, -u) * 0.1;
            const infield = hypot(u, v - 60) < 92 && v > -14;
            const [a, b] = [(u + v) / 2, (v - u) / 2];
            const square = a > 5 && b > 5 && a < 57 && b < 57;
            const mound = hypot(u, v - 60) < 9;
            const line = v > 0 && abs(abs(u) - v) < 0.9 + v * 0.004;
            const plate = hypot(u, v) < 13;
            let col;
            if (line && !plate)
                col = at(tones('#f6f4ec'), 0, lawn)[0];
            else if (track || mound || plate || (infield && !square && v > -8 && abs(u) < v + 26))
                col = tone(DIRT, 0.55 + (rough(x / 6, y / 2, 1530, 2) - 0.5) * 0.5, x, y);
            else
                col = tone(GRASS, 0.5 + (mod(floor(a / 21) + floor(b / 21), 2) ? 0.17 : -0.1) + (rough(x / 5, y / 2, 1531, 2) - 0.5) * 0.24, x, y);
            bg.set(x, y, col);
        }
    }
    for (const [u, v] of [[63, 63], [0, 126], [-63, 63]]) {
        const [x, y] = spot(u, v);
        bg.rect(x - 2, y - 1, 5, 2, at(tones('#ffffff'), 0, lawn)[0]);
    }
    c.touch.push({ id: 'homer', kind: 'poke', x: 206, y: 150, w: 124, h: 72, far: true });
    c.liveBg.push((p, m) => {
        const hit = m.since('homer');
        const man = (u, v, home, step, arm = 0) => {
            const [x, y] = spot(u, v);
            const s = 11 + (y - 150) * 0.24;
            for (let i = -4; i <= 4; i++)
                p.set(x + i, y, [10, 20, 10], 0.3);
            folk(p, x, y, s, 4, step, (q) => q);
            const top = at([home ? hex('#f6f2ea') : hex('#7a8494')], 0, lawn)[0];
            p.rect(x - s * 0.17, y - s * 0.72, s * 0.36, s * 0.44, top);
            p.rect(x - s * 0.13, y - s * 0.3, s * 0.28, s * 0.3, top);
            p.rect(x - s * 0.15, y - s, s * 0.3, 2, at([home ? hex('#1e2c54') : hex('#c8202c')], 0, lawn)[0]);
            if (arm)
                p.line(x, y - s * 0.6, x + s * 0.5 * sin(arm), y - s * 0.6 - s * 0.5 * cos(arm), at([hex('#d9a07a')], 0, lawn)[0]);
        };
        const f = m.on ? mod(m.t, 8) : mod(m.clock * 0.9, 8);
        for (const [u, v] of [[-150, 210], [10, 262], [150, 214], [-34, 108], [40, 112], [76, 74], [-72, 76]])
            man(u + 3 * sin(m.clock * 0.6 + u), v, true, 0);
        man(0, 60, true, 0, f > 6.4 ? (f - 6.4) * 3 : 0);
        man(0, -12, true, 0);
        // The batter; and, when it's hit, away he goes, round all four.
        if (hit > 7) {
            const swing = f < 0.6 ? f * 3.4 : 0;
            man(-7, 2, false, 0);
            const [x, y] = spot(-7, 2);
            p.line(x + 3, y - 15, x + 3 + cos(-1.4 + swing) * 12, y - 15 + sin(-1.4 + swing) * 12, at([hex('#d8b070')], 0, lawn)[0]);
        }
        else {
            const u = min(3.99, (hit / 7) * 4);
            const path = [[0, 0], [63, 63], [0, 126], [-63, 63], [0, 0]];
            const [a, b] = [path[floor(u)], path[floor(u) + 1]];
            man(a[0] + (b[0] - a[0]) * mod(u, 1), a[1] + (b[1] - a[1]) * mod(u, 1), false, 1 + (floor(m.clock * 8) % 2));
        }
        if (hit < 2.4) {
            // Up, and up, and over the wall.
            const u = hit / 2.4;
            const [x0, y0] = spot(-4, 2);
            p.rect(x0 + (54 - x0) * u, y0 - 12 + (98 - y0) * u - sin(u * PI) * 88, 3 - u * 1.4, 3 - u * 1.4, [255, 255, 255]);
        }
        else if (f > 7.2) {
            const u = (f - 7.2) / 0.8;
            const [a, b] = [spot(0, 58), spot(0, 2)];
            p.rect(a[0] + (b[0] - a[0]) * u, a[1] - 12 + (b[1] - a[1] + 4) * u, 2, 2, [255, 255, 255]);
        }
        if (hit < 6)
            for (let k = 0; k < 40; k++) {
                const u = mod(hit * 0.3 + k * 0.137, 1);
                p.rect(-60 + mod(k * 71, 600), 60 + u * 100, 2, 2, [vivid(pal.accent, 0.62), vivid(pal.primary, 0.6), [255, 255, 255]][k % 3], 1 - hit / 6);
            }
    });
    c.rate = 0.24;
    // --- our side: a green rail, a row of heads in front of it, the aisle ---
    floor3d(c, fg, 238, 150, (u, v, x, y) => tone(tones('#6a6a6a', '#86868a', '#a0a0a2', '#bab8b6'), 0.5 + (rough(u / 9, v / 6, 1540, 3) - 0.5) * 0.7 - (mod(u, 44) < 0.8 || mod(v, 22) < 0.6 ? 0.3 : 0), x, y));
    const rail = ramp('#1c5a44');
    // Seats in rows, down below us, and the backs of everybody's heads.
    const FANS = Array.from({ length: Math.ceil((R - L) / 25) }, (_, k) => ({ x: L + 6 + k * 25 + speck(k, 1, 1541) * 7, k }));
    c.live.push((p, m) => {
        const at0 = m.on ? m.t / 8 : m.clock / 11;
        for (const { x, k } of FANS) {
            if (x < c.from - 20 || x > c.to + 20 || k % 9 === 4)
                continue;
            const u = mod(x / 620 - at0, 1);
            const up = u < 0.14 ? sin((u / 0.14) * PI) : 0;
            const cheer = m.since('homer') < 6;
            const y = 236 - up * 9 - (cheer ? 3 + 3 * m.dip : 0);
            const coat = ramp(t([hex('#c8202c'), hex('#1e2c54'), hex('#f2efe8'), hex('#5f7a8a'), pal.accent][k % 5]));
            paint(p, blob([[x - 10, y + 14], [x - 9, y - 1], [x, y - 4], [x + 9, y - 1], [x + 10, y + 14]]), coat, { sh: 2, hi: 1 });
            if (k % 3 === 0)
                p.text(x - 3, y + 3, `${(k * 7) % 90 + 10}`, coat[k % 5 === 2 ? 0 : 4]);
            if (up > 0.4 || cheer)
                for (const e of [-1, 1])
                    paint(p, limb([[x + e * 8, y + 2], [x + e * 13, y - 15]], [2.6, 2]), ramp(t(SKINS[k % 5])), { sh: 0, hi: 0 });
            paint(p, ell(round(x), round(y - 11), 7), ramp(t(k % 2 ? HAIRS[k % 5] : k % 4 ? hex('#1e2c54') : hex('#c8202c'))), { sh: 2, hi: 1 });
        }
        // (The rail, in front of them.)
        for (const [y, w] of [[241, 5], [252, 3]])
            paint(p, box(max(c.from, L) - 2, y, min(c.to, R) - max(c.from, L) + 4, w), ramp(t(hex('#1c5a44'))), { sh: 1, hi: 1 });
        for (let x = floor(max(c.from, L) / 46) * 46; x < min(c.to, R); x += 46)
            p.rect(x, 241, 4, 24, t(rail[2]));
    });
    if (dark && floods)
        c.lights.push({ x: 240, y: 230, rx: 420, ry: 90, col: [220, 226, 230], a: 0.24 });
    // A pretzel cart to the left; a vendor with a tray to the right.
    const PX = -66;
    const cart = c.is('cart', true);
    c.touch.push({ id: 'cart', kind: 'flip', x: PX - 36, y: 184, w: 72, h: 84 });
    shadow(fg, PX, 268, 42, 0.36);
    paint(fg, box(PX - 32, 226, 64, 34), ramp('#c8a03c'), { sh: 4, hi: 1 });
    bigText(fg, PX - 27, 236, 'HOT', hex('#7a1c1c'), 2);
    fg.text(PX - 1, 238, 'PRETZEL', hex('#7a1c1c'));
    paint(fg, box(PX - 26, 196, 52, 30), ramp(cart ? '#f8d888' : '#6a6a6a'), { sh: 0, hi: 0 });
    for (let k = 0; k < 6; k++) {
        const [x, y] = [PX - 18 + (k % 3) * 18, 204 + floor(k / 3) * 12];
        for (let a = 0; a < 22; a++)
            fg.rect(x + cos(a * 0.29) * 5, y + sin(a * 0.29) * 3.4, 2, 2, hex('#a8622c'));
        fg.line(x - 3, y + 2, x + 3, y - 2, hex('#c8803c'));
        fg.line(x + 3, y + 2, x - 3, y - 2, hex('#c8803c'));
    }
    for (let k = 0; k < 9; k++)
        paint(fg, box(PX - 36 + k * 8, 184, 8, 11), ramp(k % 2 ? '#f6f0e2' : '#c8202c'), { sh: 1, hi: 1, line: false });
    for (const x of [PX - 22, PX + 20])
        paint(fg, ell(x, 262, 7), ramp('#3a3640'), { sh: 2, hi: 1 });
    if (cart) {
        c.lights.push({ x: PX, y: 214, rx: 90, ry: 70, col: [255, 206, 120], a: dark ? 0.8 : 0.15 });
        c.live.push((p, m) => {
            glowAt(p, PX, 208, 44, 32, [255, 206, 120], (0.35 + 0.25 * m.pulse) * (dark ? 1 : 0.5));
            steam(p, PX + 8, 194, m, 0.4);
        });
    }
    c.live.push((p, m) => {
        extra(p, 520, 270, { top: '#f0c040', bottom: '#2a3a5a', skin: '#8d5636', hair: '#f0c040', hairStyle: 'cap', arms: m.energy > 0.5 ? 'up' : 'one', shade: shadeOf(c) }, m.t, 0.6 * m.energy, m.pace);
        paint(p, box(502, 248, 36, 8), ramp(t(hex('#c8202c'))), { sh: 1, hi: 1 });
        for (let k = 0; k < 7; k++)
            paint(p, box(504 + k * 5, 241, 4, 8), ramp(t(k % 2 ? [250, 246, 236] : hex('#c8202c'))), { sh: 0, hi: 1, line: false });
        extra(p, 408, 272, { top: '#c8202c', bottom: '#3a4a7a', skin: '#f0c8a8', hair: '#1e2c54', hairStyle: 'cap', arms: m.since('homer') < 6 || m.energy > 0.7 ? 'up' : 'glass', shade: shadeOf(c) }, m.t + 1, 0.8 * m.energy, m.pace);
    });
    // A green girder either side, as there has been since 1912.
    for (const e of [-1, 1]) {
        const x = (e < 0 ? c.edge.l : c.edge.r) - e * 46;
        paint(c.close, box(round(x - 9), T, 18, B - T), ramp('#1c5a44'), { sh: 5, hi: 2 });
        for (let y = T + 8; y < B; y += 13)
            for (const i of [-5, 4])
                c.close.rect(x + i, y, 2, 2, hex('#6ab494'));
    }
}
// --- the airfield --------------------------------------------------------------------------------------
/** A biplane from its side, facing `d`, its wheels at y; `spin` 0..1: how fast its propeller's going. */
function biplane(p, x, y, d, s, body, trim, spin, clock, light) {
    const col = ramp(light(body));
    const second = ramp(light(trim));
    const at = (a, b) => [x + a * d * s, y - b * s];
    paint(p, blob([at(-50, 18), at(-46, 24), at(-10, 31), at(24, 32), at(33, 25), at(30, 13), at(-8, 11)]), second, { sh: 4, hi: 1 });
    paint(p, poly([at(-52, 20), at(-60, 42), at(-50, 44), at(-38, 24)]), col, { sh: 2, hi: 1 });
    paint(p, poly([at(-62, 22), at(-62, 25), at(-38, 25), at(-38, 22)]), col, { sh: 0, hi: 1 });
    paint(p, blob([at(-6, 31), at(0, 39), at(10, 38), at(12, 31)]), ramp(light(hex('#9ac4d4'))), { sh: 1, hi: 1 });
    // Lower wing, struts and wires, upper wing.
    paint(p, poly([at(-14, 13), at(-12, 17), at(26, 17), at(28, 13)]), col, { sh: 1, hi: 1 });
    for (const [a, b] of [[-6, -10], [20, 16]])
        paint(p, limb([at(a, 17), at(b, 50)], [1.3 * s, 1.3 * s]), col, { sh: 0, hi: 0 });
    p.line(...at(-6, 17), ...at(16, 50), light(hex('#e8e8e8')), 0.6);
    p.line(...at(20, 17), ...at(-10, 50), light(hex('#e8e8e8')), 0.6);
    paint(p, blob([at(-22, 50), at(-18, 55), at(24, 55), at(30, 51), at(20, 49), at(-16, 48)]), col, { sh: 2, hi: 2 });
    // Its nose, all cylinders; the propeller.
    paint(p, blob([at(30, 32), at(37, 29), at(38, 17), at(30, 13)]), ramp(light(hex('#3a3a46'))), { sh: 2, hi: 1 });
    const nose = at(41, 23);
    p.rect(nose[0] - 1, nose[1] - 2, 4, 4, light(hex('#d8d8dc')));
    if (spin > 0.1)
        for (let j = -19; j <= 19; j++)
            p.rect(nose[0], nose[1] + j * s, 2, 1, light([210, 214, 222]), 0.3 + 0.3 * abs(sin(clock * 40 + j * 0.3)));
    else
        for (const e of [-1, 1])
            paint(p, limb([nose, [nose[0] + e * 3, nose[1] + e * 18 * s]], [1.4, 2.2]), ramp(light(hex('#3a3a46'))), { sh: 0, hi: 1 });
    // Undercarriage.
    for (const a of [12, 22])
        p.line(...at(a, 13), ...at(17, 5), light(hex('#3a3a46')));
    paint(p, ell(round(at(17, 5)[0]), round(at(17, 5)[1]), round(5 * s)), ramp(light(hex('#2a2a32'))), { sh: 1, hi: 1 });
    p.circle(at(17, 5)[0], at(17, 5)[1], round(2 * s), light(hex('#c8c8d0')));
    paint(p, ell(round(at(-46, 3)[0]), round(at(-46, 3)[1]), 2), ramp(light(hex('#2a2a32'))), { sh: 0, hi: 0 });
    p.line(...at(-46, 5), ...at(-44, 18), light(hex('#3a3a46')));
}
/** An old car with its bonnet up, facing `d`. */
function motor(p, x, y, d, col) {
    const k = ramp(col);
    const at = (a, b) => [x + a * d, y - b];
    shadow(p, x, y, 40, 0.36);
    paint(p, blob([at(-38, 6), at(-38, 16), at(-20, 19), at(-10, 19), at(38, 17), at(41, 11), at(39, 5)]), k, { sh: 4, hi: 2 });
    paint(p, blob([at(-24, 18), at(-14, 29), at(2, 30), at(12, 19)]), k, { sh: 2, hi: 1 });
    paint(p, poly([at(-18, 19), at(-11, 27), at(-4, 27), at(-4, 19)]), ramp('#8ab0bc'), { sh: 1, hi: 1 });
    paint(p, poly([at(-2, 19), at(-2, 27), at(2, 27), at(9, 19)]), ramp('#8ab0bc'), { sh: 1, hi: 1 });
    paint(p, limb([at(14, 19), at(30, 40)], [1.8, 1.8]), k, { sh: 1, hi: 1 });
    p.line(...at(32, 18), ...at(28, 37), hex('#c8c8d0'));
    for (let i = 0; i < 6; i++)
        p.rect(at(17 + i * 3, 21)[0], y - 21, 2, 3, hex(i % 2 ? '#c8c8d0' : '#5a5a66'));
    p.rect(min(at(-37, 0)[0], at(40, 0)[0]), y - 10, 78, 2, k[4]);
    p.rect(at(38, 0)[0] - 1, y - 14, 3, 4, hex('#fff6d8'));
    for (const a of [-24, 25]) {
        paint(p, ell(round(at(a, 5)[0]), y - 5, 8), ramp('#26262e'), { sh: 2, hi: 1 });
        p.circle(at(a, 5)[0], y - 5, 4, hex('#d0d0d8'));
        p.circle(at(a, 5)[0], y - 5, 1, hex('#5a5a66'));
    }
}
export function airfield(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#2f6ab8', '#5a94d4', '#94c0e6', '#d4e6ee'] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[150, 288], [326, 290], [34, 292], [470, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const HZ = 176;
    sky(c, L, T, R - L, HZ + 6 - T, { sun: time === 'day' ? [96, 34] : [110, 40], r: 12, hour: h, clouds: 0, arc: { x0: 60, x1: 380, hz: 160, top: 126 } });
    clouds(c, { cols: DECK[time], cover: time === 'day' ? 0.12 : 0.22, to: 160, low: low(time) });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.4);
    const at = (v, far = 0) => dye(v, h.amb, hz, far);
    const WOOD = tones('#1c301c', '#2e4a26', '#4a6830', '#728a3e', '#a0a850');
    range(bg, c, { top: (x) => 164 - 7 * noise(x / 26, 2, 1601) - 5 * noise(x / 8, 3, 1601), to: HZ + 6, cols: at(WOOD, 0.3), side: h.side, seed: 1602, relief: 1.4 });
    distance(c, 0.05);
    // The four of them, wing to wing, two trailing smoke. It hangs there a good while after.
    c.touch.push({ id: 'four', kind: 'poke', x: 130, y: 30, w: 240, h: 80, far: true });
    const [A, Z] = [max(L, -240), min(R, 760)];
    c.liveBg.push((p, m) => {
        const s = passing(m, 'four', 29, 16, 24);
        if (s > 16)
            return;
        const wide = Z - A + 160;
        const x0 = Z + 60 - min(1.4, s / 6) * wide;
        const up = (x) => 78 - 34 * sin(max(0, min(1, (Z - x) / wide)) * PI);
        const smoke = [vivid(pal.accent, 0.72), vivid(pal.primary, 0.7), [250, 250, 252]];
        for (const [k, [dx, dy]] of [[0, 0], [16, 12]].entries()) {
            const fade = max(0, min(1, (16 - s) / 8));
            for (let x = max(x0 + dx + 8, max(c.from, A)); x < min(c.to, Z + 60); x++) {
                const age = (x - x0 - dx) / wide;
                const w = 1.5 + age * 7;
                const v = m.on ? bar(m, floor(mod(x / 22, 7)), 7) : 0.3;
                for (let j = -w; j <= w; j++)
                    if ((1 - age * 0.6) * fade * (1 - abs(j) / (w + 1)) * (0.7 + 0.6 * noise(x / 7, j / 3, k)) > bayer(round(x), round(j + 40)))
                        p.set(x, up(x) + dy + j + (noise(x / 20, s * 0.3, 4) - 0.5) * age * 14, mix(dye([[255, 255, 255]], h.amb)[0], smoke[k], 0.2 + 0.4 * v), 0.85);
            }
        }
        for (const [dx, dy] of [[0, 0], [16, 12], [18, -14], [34, 24]]) {
            const [x, y] = [x0 + dx, up(x0 + dx) + dy];
            if (x < A - 40)
                continue;
            const body = t(hex('#3a4660'));
            p.rect(x, y, 13, 3, body);
            p.rect(x + 11, y - 4, 3, 5, body);
            p.rect(x + 4, y - 1, 4, 5, t(hex('#5a6a88')));
            p.rect(x + 3, y - 2, 3, 2, t(hex('#a8c8d8')));
            p.rect(x - 1, y - 2, 1, 7, t([220, 224, 230]), 0.7);
            if (dark)
                glowAt(p, x + 13, y, 5, 5, [255, 90, 70], 0.8);
        }
    });
    // Somebody coming down under a wing of their own colors.
    c.liveBg.push((p, m) => {
        const u = mod(m.clock / 34, 1);
        const [x, y] = [400 - u * 190 + 14 * sin(u * 16), 20 + u * 142];
        if (y > 160)
            return;
        const cols = [hex('#f0c020'), hex('#2a6ad8'), pal.accent, hex('#f0c020'), hex('#2a6ad8')];
        for (let i = -13; i <= 13; i++)
            for (let j = 0; j < 5; j++)
                p.set(x + i, y + (i / 13) ** 2 * 6 + j, t(cols[floor((i + 13) / 5.5)] ?? cols[0]));
        for (const e of [-12, -5, 5, 12])
            p.line(x + e, y + 5 + (e / 13) ** 2 * 6, x, y + 21, t(INK), 0.5);
        p.rect(x - 1, y + 20, 3, 3, t(SKINS[0]));
        p.rect(x - 2, y + 23, 5, 7, t(hex('#2a2a36')));
    });
    // --- across the grass: the runway, and what's parked along it ---
    const FIELD = at(tones('#5a6a2a', '#7a8a3a', '#a0a850', '#c4c070'), 0.12);
    for (let y = HZ; y < 246; y++)
        for (let x = L; x < R; x++)
            bg.set(x, y, tone(FIELD, 0.5 + (rough(x / 22, (y - 160) / 5, 1605, 3) - 0.5) * 0.8, x, y));
    for (let x = L; x < R; x++)
        for (let y = 186; y < 193; y++)
            bg.set(x, y, at(tones('#5e5e68', '#74747c'), 0.12)[mod(x, 26) < 13 && y === 189 ? 1 : 0]);
    for (let x = floor(L / 26) * 26; x < R; x += 26)
        bg.rect(x, 189, 13, 1, at(tones('#f0f0ea'), 0.1)[0]);
    const lamps = c.is('runway', dark);
    c.touch.push({ id: 'runway', kind: 'flip', x: 120, y: 182, w: 250, h: 14, far: true });
    // A jet, and three others, nose to tail.
    const jet = (x, y, col) => {
        const k = ramp(at([col], 0.08)[0]);
        paint(bg, blob([[x - 32, y - 5], [x - 26, y - 11], [x + 22, y - 12], [x + 32, y - 8], [x + 24, y - 3], [x - 24, y - 3]]), k, { sh: 2, hi: 1 });
        paint(bg, poly([[x + 18, y - 11], [x + 29, y - 26], [x + 34, y - 26], [x + 30, y - 9]]), ramp(at([hex('#24508a')], 0.08)[0]), { sh: 1, hi: 1 });
        for (let i = 0; i < 6; i++)
            bg.rect(x - 14 + i * 5, y - 9, 2, 2, at(tones('#2a3a4a'))[0]);
        for (const e of [-18, 6])
            bg.rect(x + e, y - 3, 2, 4, INK);
    };
    jet(110, 200, hex('#f0f0f2'));
    jet(196, 202, hex('#e8ecf0'));
    // (A windsock, and a tower with a light that goes round.)
    bg.rect(302, 166, 1, 32, at(tones('#d8d8dc'))[0]);
    const tower = at(tones('#8a8e94', '#b4b8bc', '#dce0e2'), 0.08);
    for (let y = 136; y < 200; y++)
        for (let i = -7; i <= 7; i++)
            if (y > 152 ? abs(i) < 6 : true)
                bg.set(410 + i, y, y < 140 ? tower[2] : y < 150 ? (mod(i, 5) === 0 ? tower[1] : at(tones('#3a6474'))[0]) : tone(tower, 0.6 + (i / 7) * h.side * 0.3, 410 + i, y));
    // (Behind the hangar, all of this.)
    within(c, (p, m) => {
        const wind = 0.3 + 0.4 * noise(m.clock * 0.3, 2, 3) + (m.on ? 0.6 * m.bass : 0.1);
        for (let i = 0; i < 18; i++)
            p.rect(303 + i, 167 + (1 - wind) * i * 0.8 + sin(m.clock * 6 + i * 0.6) * i * 0.06, 1, 6 - i * 0.18, t(floor(i / 4) % 2 ? [250, 250, 246] : hex('#f07030')));
        // The beacon: white, then green, every fourth beat.
        const a = m.on ? m.t / 8 : m.clock / 5;
        const face = cos(a * PI * 2);
        glowAt(p, 410, 134, 16 + 14 * abs(face), 12, face > 0 ? [255, 255, 240] : [110, 255, 150], (dark ? 0.9 : 0.35) * abs(face) ** 3);
        if (lamps)
            for (let x = floor(max(c.from, L) / 18) * 18, k = floor(max(c.from, L) / 18); x < min(c.to, R); x += 18, k++) {
                // Lights run down the runway, toward wherever it goes.
                const v = m.on ? max(0.2, 1 - mod(k / 5 - m.t, 4) / 1.4) : 0.5;
                const col = vivid([pal.accent, pal.primary][mod(k, 2)], 0.7);
                p.rect(x, 193, 2, 2, mix(col, [255, 255, 255], 0.5 * v));
                glowAt(p, x, 194, 10, 8, col, v * (dark ? 1 : 0.5));
            }
    });
    distance(c, 0.15);
    // The hangar, its doors open, something being mended in it.
    const [HX, HW] = [-96, 190];
    const tin = at(tones('#3a5a78', '#5a80a0', '#84a8c0', '#b4d0dc'), 0.03);
    const inside = c.is('hangar', dark);
    c.touch.push({ id: 'hangar', kind: 'flip', x: HX + 40, y: 150, w: 120, h: 56, far: true });
    for (let x = 0; x < HW; x++) {
        const top = 148 - 18 * sin((x / HW) * PI);
        for (let y = round(top); y < 212; y++)
            bg.set(HX + x, y, y < top + 4 ? tin[3] : tone(tin, 0.55 + (mod(x, 5) < 1 ? -0.3 : mod(x, 5) < 2 ? 0.14 : 0) - (y > 206 ? 0.2 : 0), HX + x, y));
    }
    for (let y = 162; y < 212; y++)
        for (let x = 40; x < 152; x++)
            bg.set(HX + x, y, inside ? mix(hex('#ffdc98'), hex('#8a5a34'), (y - 162) / 70 + (rough(x / 9, y / 9, 1610, 2) - 0.5) * 0.4) : at(tones('#1c2430', '#2a3440'))[mod(x, 14) < 1 ? 1 : 0]);
    bg.text(HX + 70, 152, 'FLY WITH THE BAND', at(tones('#f4f4ee'))[0]);
    const shop = inside ? hex('#5a3a24') : at(tones('#4a5a68'))[0];
    bg.rect(HX + 66, 186, 56, 5, shop);
    bg.rect(HX + 58, 196, 70, 3, shop);
    bg.rect(HX + 90, 176, 12, 26, shop);
    bg.rect(HX + 116, 182, 5, 14, shop);
    if (inside)
        c.liveBg.push((p, m) => {
            glowAt(p, HX + 96, 184, 80, 36, [255, 206, 120], (dark ? 0.5 : 0.2) + 0.2 * m.pulse);
            if (m.on && m.dip > 0.5 && mod(m.near, 4) === 1)
                for (let k = 0; k < 8; k++)
                    p.rect(HX + 104 + cos(k) * 7 * m.dip, 190 + sin(k * 2) * 5, 1, 1, [255, 246, 190]);
        });
    for (let x = 96, k = 0; x < R; x += 24, k++)
        if (k % 5 < 3 && x > 300)
            leafy(bg, x + 120, 200, 30 + speck(k, 1, 1611) * 14, at(WOOD, 0.06), h.side, 1612 + k, { full: 0.6 });
    c.liveBg.push((p, m) => {
        for (let k = 0; k < 15; k++) {
            const x = A - 20 + mod(k * 97 + (k % 2 ? 1 : -1) * m.clock * (3 + (k % 3)), Z - A + 40);
            folk(p, x, 218 + (k % 4) * 3, 21, k, 1 + (floor(m.clock * 2 + k) % 2), t);
        }
    });
    birds(c, 120, 3);
    c.rate = 0.34;
    // --- the apron ---
    const edge = 226;
    floor3d(c, fg, edge, 152, (u, v, x, y) => {
        const slab = mod(u, 58) < 0.7 || mod(v, 30) < 0.5;
        const oil = rough(u / 26, v / 16, 1620, 3) > 0.66;
        return tone(tones('#5c5c64', '#787880', '#94949a', '#aeaeb2', '#c8c8ca'), 0.56 - (slab ? 0.34 : 0) - (oil ? 0.2 : 0) + (rough(u / 5, v / 4, 1621, 2) - 0.5) * 0.4, x, y);
    });
    for (let x = L; x < R; x++)
        for (let j = 0; j < 3; j++)
            fg.set(x, 233 + j + 3 * sin(x / 90), hex(j === 1 ? '#f4c020' : '#e0ac18'));
    // A yellow biplane, close enough to touch; a green one, nose on.
    const YX = 456;
    c.touch.push({ id: 'prop', kind: 'poke', x: YX - 62, y: 196, w: 110, h: 66 });
    shadow(fg, YX, 261, 58, 0.36);
    c.live.push((p, m) => {
        const s = m.since('prop');
        const spin = s < 7 ? min(1, s, 7 - s) : m.on && m.energy > 0.62 ? 1 : 0;
        biplane(p, YX, 260 - (spin && floor(m.clock * 18) % 2 ? 1 : 0), -1, 1, hex('#f4bc1c'), hex('#7a8490'), spin, m.clock, t);
        p.text(YX + 34, 226, 'N7BC', t(hex('#24346c')));
        if (spin)
            for (let k = 0; k < 9; k++) {
                const u = mod(m.clock * 1.6 + k / 9, 1);
                p.rect(YX + 20 + u * 90, 240 + sin(k * 3) * 14, 7, 1, [240, 244, 250], 0.4 * (1 - u) * spin);
            }
    });
    const GX = 74;
    const lime = ramp('#5ac828');
    shadow(fg, GX, 256, 56, 0.34);
    for (const [y, w] of [[196, 66], [234, 60]])
        paint(fg, box(GX - w, y, w * 2, 6), lime, { sh: 2, hi: 1 });
    for (const e of [-1, 1]) {
        for (const a of [30, 52])
            paint(fg, limb([[GX + e * a, 201], [GX + e * (a - 3), 235]], [1.3, 1.3]), ramp('#26262e'), { sh: 0, hi: 1 });
        fg.line(GX + e * 14, 202, GX + e * 50, 234, hex('#c8d8b8'));
        fg.line(GX + e * 50, 202, GX + e * 14, 234, hex('#c8d8b8'));
        paint(fg, limb([[GX + e * 5, 236], [GX + e * 23, 250]], [2.4, 1.8]), ramp('#26262e'), { sh: 1, hi: 1 });
        paint(fg, box(GX + e * 24 - 3, 244, 7, 13), ramp('#1e1e26'), { sh: 1, hi: 1 });
        paint(fg, limb([[GX + e * 8, 214], [GX + e * 12, 201]], [1.2, 1.2]), lime, { sh: 0, hi: 0 });
    }
    paint(fg, ell(GX, 222, 17), ramp('#2a2a34'), { sh: 3, hi: 2 });
    for (let k = 0; k < 9; k++)
        paint(fg, limb([[GX, 222], [GX + cos(k * 0.698) * 13, 222 + sin(k * 0.698) * 13]], [1.6, 2.4]), ramp('#6a6a76'), { sh: 1, hi: 1 });
    paint(fg, ell(GX, 222, 4), ramp('#a8a8b4'), { sh: 1, hi: 1 });
    for (const e of [-1, 1])
        paint(fg, limb([[GX, 222], [GX + e * 38, 222 - e * 3]], [2.4, 1.6]), ramp('#d4d8dc'), { sh: 1, hi: 1 });
    // Cars, with their bonnets up, being admired.
    motor(fg, -78, 268, 1, hex('#f07420'));
    motor(fg, 582, 270, -1, hex('#2a9a8a'));
    fg.rect(-126, 244, 1, 22, INK);
    paint(fg, box(-138, 232, 24, 14), ramp('#f4f0e4'), { sh: 1, hi: 1 });
    fg.text(-136, 236, '1ST', hex('#c8202c'));
    c.live.push((p, m) => {
        extra(p, -36, 268, { top: '#3a5a8a', bottom: '#8a7a5a', skin: '#d9a07a', hair: '#e8e4dc', hairStyle: 'cap', arms: 'fold', shade: shadeOf(c) }, m.t, 0.4 * m.energy, m.pace);
        extra(p, 370, 268, { top: '#8a5a34', bottom: '#5a5a4a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: m.since('prop') < 7 ? 'up' : 'one', shade: shadeOf(c) }, m.t + 1, 0.7 * m.energy, m.pace);
        extra(p, 534, 272, { top: '#e85a9c', bottom: '#4a5a7a', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'long', arms: 'glass', shade: shadeOf(c) }, m.t, 0.6 * m.energy, m.pace);
        // A leather jacket hung on the yellow wing, and a cone or two.
        paint(p, blob([[YX + 14, 212], [YX + 22, 212], [YX + 24, 230], [YX + 12, 230]]), ramp(t(hex('#6a3a20'))), { sh: 2, hi: 1 });
    });
    for (const x of [330, 520, -20]) {
        paint(fg, poly([[x - 1, 250], [x + 2, 250], [x + 5, 264], [x - 4, 264]]), ramp('#f06a1c'), { sh: 1, hi: 1 });
        fg.rect(x - 2, 256, 5, 3, hex('#f8f4ec'));
        fg.rect(x - 6, 264, 13, 2, hex('#c84c10'));
    }
    if (dark)
        c.live.push((p, m) => {
            for (const [x, y] of [[GX - 64, 199], [GX + 64, 199]])
                glowAt(p, x, y, 12, 12, x < GX ? [110, 255, 140] : [255, 90, 80], 0.5 + 0.5 * m.pulse);
        });
    // Bunting, over the crowd's rope.
    for (let x = floor(L / 160) * 160; x < R; x += 160)
        for (const [k, [a, b]] of wire(fg, [x, 2], [x + 160, 2], 10, 12).entries())
            c.live.push((p, m) => {
                if (a < c.from || a > c.to)
                    return;
                const w = sin(m.clock * 3 + k) + (m.on ? 1.4 * m.dip * (k % 2 ? 1 : -1) : 0);
                paint(p, poly([[a - 4, b], [a + 4, b], [a + w, b + 9]]), ramp(t([pal.accent, [250, 246, 236], pal.primary, hex('#f4bc1c')][k % 4])), { sh: 1, hi: 1, line: false });
            });
    // The tail of something, close by.
    paint(c.close, poly([[c.edge.l + 4, B + 4], [c.edge.l + 26, B - 74], [c.edge.l + 62, B - 80], [c.edge.l + 92, B + 4]]), ramp('#c8202c'), { sh: 10, hi: 3 });
    for (let k = 0; k < 3; k++)
        c.close.rect(c.edge.l + 30 - k * 3, B - 62 + k * 12, 42 + k * 9, 5, hex('#f4f0e4'));
    const q = rng(c.seed + 61);
    for (let k = 0; k < 40; k++) {
        const v = q();
        const x = c.edge.r - v * v * 90;
        paint(c.close, limb([[x, B + 4], [x - 4 + q() * 8, B - (16 + q() * 34) * (1.1 - v * 0.6)]], [1.5, 0.5]), ramp(['#7a8a3a', '#a0a850', '#5a6a2a'][k % 3]), { sh: 1, hi: 1, line: false });
    }
}
// --- movie night -----------------------------------------------------------------------------------------
/** What's on: a small boat, a wide sea, and something under it. `t`: seconds in. */
function film(p, x, y, w, h, m, a) {
    const s = mod(m.clock, 36);
    const put = (i, j, c, k = 1) => p.set(x + i, y + j, c, a * k);
    const sea0 = h * 0.52;
    const under = s > 14 && s < 25;
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            let col;
            if (under) {
                // From below: light coming down, and the dark coming up.
                const ray = noise(i / 7 + j * 0.05 - m.clock * 0.3, 2, 1701);
                col = mix([60, 160, 190], [6, 26, 52], j / h + (ray - 0.5) * 0.3);
            }
            else if (j < sea0)
                col = mix([110, 160, 214], [250, 214, 170], j / sea0);
            else {
                const wave = noise(i / 6 + m.clock * 0.6, j / 1.6, 1702);
                col = mix([30, 80, 120], [70, 140, 170], wave * 0.9 + (j === floor(sea0) ? 0.4 : 0));
            }
            put(i, j, col);
        }
    if (under) {
        // It comes nearer with the bass.
        const near = min(1, (s - 14) / 9) * (0.75 + 0.25 * m.bass);
        const [cx, cy, r] = [w * 0.52, h * (0.92 - near * 0.42), 5 + near * 15];
        for (let j = -r; j <= r; j++)
            for (let i = -r; i <= r; i++)
                if ((i / r) ** 2 * 1.5 + (j / r) ** 2 <= 1 && cy + j < h && cy + j > 0)
                    put(cx + i, cy + j, j > r * 0.1 ? [196, 206, 214] : [70, 88, 108]);
        for (let i = -r * 0.5; i <= r * 0.5; i++)
            if (cy + r * 0.42 < h)
                put(cx + i, cy + r * 0.42 + abs(i) * 0.12, mod(floor(i), 3) === 0 ? [40, 20, 30] : [255, 255, 255]);
        for (const e of [-1, 1])
            if (cy - r * 0.2 > 0 && cy - r * 0.2 < h)
                put(cx + e * r * 0.42, cy - r * 0.2, [8, 8, 16]);
        for (const e of [-0.12, 0.16])
            for (let j = 0; j < 7; j++)
                put(w * 0.4 + e * 30 + sin(m.clock * 5 + e * 9) * 2, j, [220, 170, 140]);
        return;
    }
    const bx = w * 0.34 + sin(m.clock * 0.3) * 4;
    const by = sea0 + 2 + sin(m.clock * 1.4) * 1.4;
    for (let j = 0; j < 5; j++)
        for (let i = -11 + j; i <= 11 - j; i++)
            put(bx + i, by + j - 3, j < 1 ? [250, 246, 236] : [150, 60, 40]);
    for (let j = 0; j < 7; j++)
        put(bx - 2, by - 4 - j, [250, 246, 236]);
    for (let i = -5; i < 4; i++)
        for (let j = 0; j < 4; j++)
            put(bx + i, by - 8 + j, [244, 240, 228]);
    // The fin.
    const fx = w - mod(m.clock * 5, w * 1.5);
    if (fx > bx + 12 && fx < w - 8)
        for (let j = 0; j < 8; j++)
            for (let i = 0; i < j * 0.9; i++)
                put(fx + 7 - i, by - 5 + j, [60, 72, 88]);
    if (s > 32)
        for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++)
                put(i, j, [10, 10, 14], (s - 32) / 4);
}
export function movienight(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'dusk' ? { sky: ['#34306c', '#6a5a9c', '#a880b4', '#e8a4a4', '#ffcc9c'], cloud: '#9a80b0', amb: [178, 150, 176] } : time === 'night' ? { amb: [84, 98, 130] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[140, 288], [330, 290], [30, 292], [474, 292]];
    c.wall = [];
    c.gear = [302, 286];
    sky(c, L, T, R - L, 180 - T, { sun: time === 'day' ? [80, 34] : [86, 40], r: 11, hour: h, clouds: 0, stars: 1.4, arc: { x0: 40, x1: 260, hz: 160, top: 126 } });
    clouds(c, { cols: DECK[time], cover: 0.16, to: 150, low: low(time) });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.5);
    const at = (v, far = 0, own = h.amb) => dye(v, own, hz, far);
    const LEAF = tones('#142818', '#22401f', '#386028', '#5e8a38', '#92b450');
    for (let x = L; x < R; x++)
        for (let y = 156; y < 232; y++)
            bg.set(x, y, tone(at(LEAF, 0.2), 0.2 + (rough(x / 6, y / 5, 1709, 2) - 0.5) * 0.6, x, y));
    for (let x = L - 10, k = 0; x < R + 20; x += 22, k++)
        leafy(bg, x, 182, 58 + speck(k, 1, 1710) * 30, at(LEAF, 0.26), h.side, 1711 + k, { full: 0.7 });
    distance(c, 0.1);
    // Next door's, through the trees, a light on.
    const near = at(tones('#5a5a62', '#7c7a80', '#a29c9c', '#c8c0b8'), 0.12);
    for (let y = 142; y < 190; y++)
        for (let x = 20; x < 104; x++) {
            const roof = y < 158;
            if (roof && abs(x - 62) > 44 - (158 - y) * 1.1)
                continue;
            bg.set(x, y, roof ? tone(at(tones('#3a2a2e', '#5a4044', '#7a5a5a'), 0.12), 0.5 + (mod(y, 4) < 1 ? -0.3 : 0.1), x, y) : tone(near, 0.6 + (mod(y, 5) < 1 ? -0.26 : 0), x, y));
        }
    for (const x of [32, 58, 82])
        bg.rect(x, 166, 10, 12, dark && x !== 58 ? hex('#ffd68a') : at(tones('#4a5a6a'))[0]);
    for (let x = L - 10, k = 0; x < R + 20; x += 31, k++)
        if (x < 14 || x > 100)
            leafy(bg, x, 192, 66 + speck(k, 1, 1730) * 34, at(LEAF, 0.08), h.side, 1731 + k, { full: 0.7 });
    for (let x = L; x < R; x++)
        for (let y = 184; y < 232; y++)
            bg.set(x, y, tone(at(LEAF, 0.05), 0.4 + (rough(x / 5, y / 4, 1740, 3) - 0.5) * 1.1, x, y));
    if (dark)
        c.liveBg.push((p, m) => {
            for (const x of [37, 87])
                glowAt(p, x, 172, 15, 14, [255, 206, 120], 0.5 + 0.1 * m.pulse);
        });
    c.rate = 0.22;
    // --- the lawn ---
    const brow = (x) => 218 + 3 * noise(x / 60, 1, 1741);
    const GRASS = tones('#1c3a16', '#2e5a1e', '#447a28', '#62983a', '#8cba54');
    soil(fg, c, { y0: brow, cols: GRASS, horizon: 160, seed: 1742, grit: 0 });
    const q = rng(c.seed + 67);
    growing(c, () => {
        for (let k = 0; k < (R - L) * 1.5; k++) {
            const x = L + q() * (R - L);
            const y = brow(x) + 2 + q() * (B - brow(x));
            const up = 1.5 + (y - 214) / 22;
            fg.line(x, y, x + (q() - 0.5) * 3, y - up, GRASS[1 + floor(q() * 4)]);
        }
    });
    // --- the house, its end wall to us, and the sheet hung on it ---
    const HX = 356;
    const [W0, W1, EAVE, PEAK] = [HX - 92, HX + 92, 118, 50];
    const lap = tones('#6a6468', '#928a8a', '#b8b0a8', '#dcd4c8', '#f4eee0');
    shadow(fg, HX, 224, 104, 0.3);
    for (let y = PEAK; y < 224; y++)
        for (let x = W0; x <= W1; x++) {
            if (y < EAVE && abs(x - HX) > ((y - PEAK) / (EAVE - PEAK)) * 92)
                continue;
            fg.set(x, y, tone(lap, 0.6 + (mod(y, 6) < 1 ? -0.3 : mod(y, 6) > 4 ? 0.1 : 0) + (rough(x / 24, y / 9, 1750, 2) - 0.5) * 0.2, x, y));
        }
    for (const e of [-1, 1])
        for (let k = 0; k <= 104; k++)
            for (let j = 0; j < 7; j++)
                fg.set(HX + e * k, PEAK - 6 + k * 0.72 + j, tone(tones('#3a2024', '#5e3438', '#865050'), j < 2 ? 0.85 : 0.35, HX + e * k, j));
    paint(fg, box(HX - 7, 72, 14, 18), ramp('#e8e0d4'), { sh: 1, hi: 1 });
    for (let j = 0; j < 7; j++)
        fg.rect(HX - 5, 74 + j * 2, 10, 1, hex('#8a8280'));
    // The rest of it runs on behind, to the right, with a kitchen lit up in it.
    for (let x = W1 + 1; x < min(R, W1 + 210); x++)
        for (let y = 110; y < 224; y++) {
            if (y < 140)
                fg.set(x, y, tone(tones('#3a2024', '#5e3438', '#865050'), 0.5 + (mod(y, 5) < 1 || mod(x + floor(y / 5) * 4, 9) < 1 ? -0.3 : 0.1), x, y));
            else
                fg.set(x, y, tone(lap, 0.48 + (mod(y, 6) < 1 ? -0.3 : 0), x, y));
        }
    const kitchen = c.is('kitchen', dark);
    c.touch.push({ id: 'kitchen', kind: 'flip', x: 486, y: 158, w: 44, h: 38 });
    for (const x of [488, 574]) {
        paint(fg, box(x - 4, 156, 48, 40), ramp('#f0e8da'), { sh: 1, hi: 1 });
        fg.rect(x, 160, 40, 32, kitchen ? hex('#ffd892') : hex('#4a5a68'));
        fg.rect(x + 19, 160, 2, 32, hex('#f0e8da'));
        fg.rect(x, 175, 40, 2, hex('#f0e8da'));
        if (kitchen) {
            c.emit.push((p) => {
                for (let y = 160; y < 192; y++)
                    for (let i = 0; i < 40; i++)
                        if (i !== 19 && i !== 20 && y !== 175 && y !== 176)
                            p.set(x + i, y, mix([255, 230, 164], [240, 170, 96], (y - 160) / 44));
            });
            c.lights.push({ x: x + 20, y: 204, rx: 70, ry: 50, col: [255, 206, 120], a: dark ? 0.6 : 0.1 });
            c.live.push((p) => glowAt(p, x + 20, 176, 36, 30, [255, 210, 130], dark ? 0.4 : 0.1));
        }
    }
    // Hydrangeas at the foot of it.
    for (const [x, w] of [[W0 + 2, 22], [W1 - 4, 24], [540, 20], [452, 14]])
        for (let k = 0; k < w * 7; k++) {
            const a = q() * PI;
            const d = q() ** 0.5 * w;
            fg.rect(x + cos(a) * d, 226 - sin(a) * d * 0.9, 3, 2, k % 6 === 0 ? hex(['#f0ecf4', '#c8c0ec', '#e8c8dc'][k % 3]) : LEAF[1 + floor(q() * 3)]);
        }
    const [SX, SY, SW, SH] = [HX - 58, 118, 116, 72];
    const rolling = c.is('film', true);
    c.touch.push({ id: 'film', kind: 'flip', x: SX, y: SY, w: SW, h: SH });
    paint(fg, box(SX - 4, SY - 4, SW + 8, SH + 8), ramp('#1e1c26'), { sh: 0, hi: 1 });
    fg.rect(SX, SY, SW, SH, hex('#f4f2ec'));
    for (const x of [SX - 4, SX + SW])
        fg.rect(x, SY + SH + 4, 4, 34, hex('#1e1c26'));
    const show = time === 'day' ? 0.4 : time === 'dawn' ? 0.6 : 1;
    c.live.push((p, m) => {
        if (!rolling)
            return;
        film(p, SX, SY, SW, SH, m, show);
        // It's a sheet on a house: the bass gets behind it, and it breathes.
        if (m.on)
            for (let x = SX; x < SX + SW; x++) {
                const v = m.bass * sin(x * 0.075 + m.clock * 1.3) * sin(((x - SX) / SW) * PI);
                if (abs(v) > 0.06)
                    p.rect(x, SY, 1, SH, v > 0 ? [255, 255, 255] : [20, 30, 60], 0.26 * abs(v));
            }
        // Film grain, and the odd scratch.
        for (let k = 0; k < 9; k++)
            p.set(SX + speck(k, floor(m.clock * 12), 1) * SW, SY + speck(k, floor(m.clock * 12), 2) * SH, [255, 255, 255], 0.5 * show);
        if (dark) {
            glowAt(p, HX, SY + SH / 2, 130, 90, [170, 214, 240], 0.28 + 0.2 * m.pulse);
            glowAt(p, HX, 236, 170, 34, [150, 200, 230], 0.16 + 0.12 * m.bass);
        }
    });
    if (rolling)
        c.lights.push({ x: HX - 20, y: 232, rx: 220, ry: 70, col: [170, 210, 240], a: dark ? 0.8 : 0.06 });
    // --- the projector on its table, and its beam ---
    const PX = 64;
    table(fg, PX - 30, 258, 62, 26, hex('#d8d4cc'));
    paint(fg, box(PX - 8, 224, 24, 9), ramp('#f0f0f2'), { sh: 1, hi: 1 });
    fg.rect(PX + 15, 226, 4, 5, hex('#2a2a34'));
    paint(fg, poly([[PX - 27, 233], [PX - 12, 233], [PX - 14, 222], [PX - 29, 222]]), ramp('#3a3a46'), { sh: 1, hi: 1 });
    for (const x of [PX - 24, PX + 8])
        paint(fg, box(x, 240, 18, 15), ramp('#24406a'), { sh: 1, hi: 1 });
    c.live.push((p, m) => {
        if (!rolling || time === 'day')
            return;
        // It widens to the sheet; moths and dust turn over in it.
        const [x0, y0] = [PX + 19, 228];
        const a = (dark ? 0.2 : 0.07) * (0.7 + 0.5 * m.energy);
        for (let x = x0; x < SX; x++) {
            const u = (x - x0) / (SX - x0);
            const [y1, y2] = [y0 + (SY - y0) * u, y0 + 2 + (SY + SH - y0 - 2) * u];
            for (let y = round(y1); y < y2; y++)
                if (a * (1.6 - u) * (0.6 + 0.8 * noise(x / 16 - m.clock * 0.4, y / 9, 1760)) * 2.4 > bayer(x, y))
                    screen(p, x, y, [200, 224, 246], 0.34);
        }
        for (let k = 0; k < 16; k++) {
            const u = mod(k * 0.618 + sin(m.clock * 0.2 + k) * 0.06, 1);
            const x = x0 + u * (SX - x0);
            const y = y0 + (SY + SH / 2 - y0) * u + sin(m.clock * 1.3 + k * 2) * 30 * u;
            p.rect(x, y, k % 5 ? 1 : 2, 1, [255, 255, 246], 0.8);
        }
        glowAt(p, x0, y0, 16, 14, [255, 255, 246], 0.9);
    });
    // --- the audience, from behind, in all sorts of chairs ---
    const SEATS = [
        [150, 240, '#c8303a', '#e8e4dc', '#e8e4dc', 'short'], [196, 236, '#2a7a6a', '#4f86b8', '#4a2f22', 'long'], [286, 238, '#3a5aa8', '#e0b04a', '#a3a3ab', 'bun'], [392, 240, '#e08030', '#7a4f8f', '#c8662c', 'cap'], [438, 236, '#5a5a66', '#5f9a6a', '#2b2333', 'short'],
        [-22, 262, '#3a5aa8', '#a83a4a', '#e8e4dc', 'bun'], [118, 266, '#5a8a3a', '#f0ece0', '#2b2333', 'cap'], [402, 270, '#c8303a', '#4a6a8a', '#e0bd6a', 'long'], [452, 266, '#2a8a9a', '#e8e4dc', '#a3a3ab', 'short'], [500, 256, '#5a5a66', '#c8483f', '#4a2f22', 'long'],
    ];
    for (const [x, y] of SEATS)
        shadow(fg, x, y, 15, 0.3);
    c.live.push((p, m) => {
        for (const [k, [x, y, canvas, coat, hair, style]] of SEATS.entries()) {
            const big = y > 250 ? 1.16 : 0.92;
            const jump = rolling && mod(m.clock, 36) > 24.4 && mod(m.clock, 36) < 25 ? 3 : 0;
            const sway = m.on ? round(sin((m.t + k) * PI * 0.5) * 1.4 * m.energy) : 0;
            const by = y - jump;
            // Legs of the chair, whoever's in it, then its back.
            for (const e of [-1, 1]) {
                p.line(x + e * 12 * big, y, x + e * 9 * big, y - 17 * big, t(hex('#3a3a44')));
                p.line(x + e * 9 * big, y, x + e * 12 * big, y - 15 * big, t(hex('#3a3a44')));
            }
            const c1 = ramp(t(hex(coat)));
            paint(p, blob([[x - 9 * big, by - 12 * big], [x - 8 * big, by - 27 * big], [x + sway, by - 30 * big], [x + 8 * big, by - 27 * big], [x + 9 * big, by - 12 * big]]), c1, { sh: 2, hi: 1 });
            const hd = [round(x + sway), round(by - 36 * big)];
            const c2 = ramp(t(hex(hair)));
            if (style === 'long')
                paint(p, blob([[hd[0] - 8, hd[1] - 2], [hd[0], hd[1] - 8], [hd[0] + 8, hd[1] - 2], [hd[0] + 8, hd[1] + 11], [hd[0] - 8, hd[1] + 11]]), c2, { sh: 2, hi: 1 });
            if (style === 'bun')
                paint(p, ell(hd[0], hd[1] - 9, 3), c2, { sh: 1, hi: 1 });
            paint(p, ell(hd[0], hd[1], round(7.4 * big), round(7 * big)), c2, { sh: 2, hi: 1 });
            if (style === 'cap')
                p.rect(hd[0] - 8, hd[1] + 1, 17, 2, c2[1]);
            paint(p, blob([[x - 12 * big, y - 9 * big], [x - 12 * big, y - 25 * big], [x, y - 23 * big], [x + 12 * big, y - 25 * big], [x + 12 * big, y - 9 * big], [x, y - 7 * big]]), ramp(t(hex(canvas))), { sh: 3, hi: 1 });
            if (rolling && dark)
                for (let i = -6; i <= 6; i++)
                    p.set(hd[0] + i, hd[1] - Math.sqrt(max(0, 50 - i * i)) * big, [190, 224, 244], 0.55);
        }
    });
    // --- to the left: the popcorn machine; to the right, the golf cart that brought it all ---
    const MX = -92;
    const pop = c.is('popcorn', true);
    c.touch.push({ id: 'popcorn', kind: 'flip', x: MX - 24, y: 180, w: 48, h: 64 });
    table(fg, MX - 34, 268, 68, 26, hex('#a8acb4'));
    paint(fg, box(MX - 22, 178, 44, 11), ramp('#7a1c2a'), { sh: 2, hi: 1 });
    fg.text(MX - 13, 181, 'POPCORN', hex('#f8e0a0'));
    paint(fg, box(MX - 20, 189, 40, 50), ramp('#d8d8dc'), { sh: 1, hi: 1 });
    fg.rect(MX - 17, 191, 34, 42, pop ? hex('#ffcf7a') : hex('#6a7078'));
    if (pop)
        c.lights.push({ x: MX, y: 220, rx: 110, ry: 76, col: [255, 196, 100], a: dark ? 1 : 0.2 });
    c.live.push((p, m) => {
        if (pop)
            for (let y = 191; y < 233; y++)
                for (let i = 0; i < 34; i++)
                    p.set(MX - 17 + i, y, mix([255, 236, 176], [255, 176, 80], (y - 191) / 44 + (noise(i / 6, y / 6, 1770) - 0.5) * 0.3));
        paint(p, blob([[MX - 9, 196], [MX + 8, 196], [MX + 6, 207], [MX - 7, 207]]), ramp(t(hex('#8a8a94'))), { sh: 2, hi: 1 });
        p.rect(MX, 191, 2, 6, t(hex('#5a5a66')));
        for (let k = 0; k < 90; k++)
            p.rect(MX - 16 + speck(k, 1, 1771) * 31, 233 - speck(k, 2, 1771) * (7 + 4 * sin(speck(k, 1, 1771) * PI)), 2, 2, k % 3 ? [255, 246, 214] : [248, 214, 140]);
        if (!pop)
            return;
        // It pops on the beat, more of it the more there is up in the highs.
        const beat = m.on ? m.t : m.clock * 1.4;
        for (let k = 0; k < 14; k++) {
            const n = floor(beat) - (k % 2);
            const u = beat - n;
            if (speck(k, n, 1772) > 0.25 + (m.on ? 0.75 * m.highs : 0.1) || u > 1.2)
                continue;
            const dx = (speck(k, n, 1773) - 0.5) * 26;
            p.rect(MX + dx * u, 200 - sin(min(1, u) * PI) * 7 + u * u * 26, 2, 2, [255, 252, 230]);
        }
        glowAt(p, MX, 212, 48, 44, [255, 200, 104], (dark ? 0.55 : 0.2) + 0.2 * m.pulse);
        extra(p, MX + 46, 262, { top: '#6a8a9a', bottom: '#5a5a6a', skin: '#f0c8a8', hair: '#8a3a24', hairStyle: 'bun', arms: 'one', shade: shadeOf(c) }, m.t, 0.4 * m.energy, m.pace);
        paint(p, poly([[MX + 55, 226], [MX + 63, 226], [MX + 62, 234], [MX + 56, 234]]), ramp(t(hex('#c8202c'))), { sh: 0, hi: 1 });
        p.rect(MX + 55, 223, 8, 3, t([255, 246, 214]));
    });
    const CX = 566;
    const blue = ramp('#2458c0');
    shadow(fg, CX, 262, 50, 0.36);
    for (const x of [CX - 30, CX + 32])
        fg.rect(x, 194, 2, 44, hex('#2a2a32'));
    paint(fg, box(CX - 44, 189, 88, 6), ramp('#f0ece4'), { sh: 2, hi: 1 });
    paint(fg, blob([[CX - 44, 252], [CX - 46, 238], [CX - 30, 234], [CX + 8, 240], [CX + 28, 232], [CX + 46, 240], [CX + 46, 252]]), blue, { sh: 4, hi: 2 });
    paint(fg, box(CX - 22, 226, 26, 8), ramp('#e8e4dc'), { sh: 1, hi: 1 });
    paint(fg, box(CX - 24, 212, 6, 18), ramp('#e8e4dc'), { sh: 1, hi: 1 });
    fg.line(CX + 20, 232, CX + 12, 216, INK);
    for (const x of [CX - 28, CX + 30]) {
        paint(fg, ell(x, 253, 9), ramp('#24242c'), { sh: 2, hi: 1 });
        hub(fg, x, 253);
    }
    for (let r = 0; r < 2; r++)
        paint(fg, box(CX - 44, 220 + r * 9, 17, 9), ramp('#c89a60'), { sh: 1, hi: 1 });
    // A great oak over it all, with lights strung from it to the house.
    const OX = 232;
    for (let y = T; y < 236; y++) {
        const w = 10 + max(0, y - 200) * 0.28 + max(0, 40 - y) * 0.1;
        for (let i = -round(w); i <= w; i++)
            fg.set(OX + i, y, tone(tones('#2a201c', '#4a3a30', '#6e5a48', '#947c62'), 0.5 + (noise((OX + i) / 2.2, y / 17, 1780) - 0.5) * 0.9 + (i / w) * h.side * 0.26, OX + i, y));
    }
    for (const [a, b] of [[170, 18], [292, 8], [140, 44]])
        paint(fg, limb([[OX, 66], [(OX + a) / 2, (66 + b) / 2 + 6], [a, b]], [6, 4.4, 2]), ramp('#5e4a3c'), { sh: 2, hi: 1 });
    for (let k = 0; k < 1500; k++) {
        const [x, y] = [120 + q() * 210, T + q() ** 1.3 * (76 - T)];
        if (rough(x / 24, y / 17, 1781, 3) < 0.46)
            continue;
        fg.rect(x, y, 3, 2, LEAF[floor(q() * 5)]);
    }
    // Leaves turn over in the light, up there, with the highs.
    c.live.push((p, m) => {
        if (!m.on)
            return;
        for (let k = 0; k < 70; k++) {
            const [x, y] = [124 + speck(k, 1, 1782) * 200, max(T, 0) + speck(k, 2, 1782) ** 1.3 * 70];
            const v = m.highs * max(0, sin(m.clock * 2 + k * 2.4));
            if (v < 0.12 || rough(x / 24, y / 17, 1781, 3) < 0.47)
                continue;
            p.rect(x, y, 3, 2, t(dark ? hex('#8ab488') : hex('#e4f0a0')), min(1, v * 1.4));
        }
    });
    const strung = [...wire(fg, [OX - 6, 84], [PX - 60, 116], 16, 12), ...wire(fg, [OX + 8, 86], [W0, 116], 10, 12), ...wire(fg, [PX - 60, 116], [MX - 90, 90], 14, 12)];
    paint(fg, limb([[PX - 60, 240], [PX - 60, 114]], [1.8, 1.5]), ramp('#5a4a3e'), { sh: 1, hi: 1 });
    c.live.push((p, m) => strung.forEach(([x, y], k) => {
        if (x < c.from || x > c.to)
            return;
        const v = m.on ? (mod(k - floor(m.t), 4) === 0 ? 0.35 + 0.35 * m.pulse + 0.3 * m.highs : 0.18 + 0.5 * m.highs) : 0.4;
        p.rect(x - 1, y, 2, 3, mix([255, 200, 110], [255, 252, 230], v));
        if (dark || v > 0.6)
            glowAt(p, x, y + 1, 12, 11, k % 3 ? [255, 206, 120] : vivid(pal.accent, 0.68), v * (dark ? 1 : 0.4));
    }));
    if (dark)
        c.front.push((p, m) => fireflies(p, m, { x0: L, x1: R, y0: 176, y1: 264, n: 34, seed: 1790, from: c.from, to: c.to }));
    growing(c, () => {
        for (let k = 0; k < 14; k++)
            tuft(fg, OX - 20 + q() * 40, 236 + q() * 4, 0.6, GRASS, q, 10);
    });
    laid(c, 160, brow);
    overhang(c, -1, tones('#142818', '#22401f', '#386028', '#5e8a38'), { n: 320, wide: 104, tall: 70 });
    // The back of a chair, close by, and somebody's popcorn on its arm.
    const x0 = c.edge.r - 52;
    paint(c.close, blob([[x0 - 34, B + 4], [x0 - 32, B - 54], [x0, B - 48], [x0 + 32, B - 54], [x0 + 34, B + 4]]), ramp('#c8303a'), { sh: 8, hi: 2 });
}
/** A hub cap. */
function hub(p, x, y) {
    for (let k = 0; k < 6; k++)
        p.line(x, y, x + cos(k * 1.047) * 5, y + sin(k * 1.047) * 5, hex('#c8c8d0'));
}
