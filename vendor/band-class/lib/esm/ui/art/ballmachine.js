/**
 * Band Class art — the ball machine: the tall glass hall of a science museum,
 * and in the middle of it a rolling ball sculpture three storeys high, after
 * George Rhoads's in Boston (a tapering frame of pale blue tubes, wire
 * tracks, red ovals and orange sheets on top) and the wooden ones people
 * build at home. The hall is made up. What's outside is the view from that
 * museum, upriver to the south-southwest: the Longfellow Bridge with the Red
 * Line on it, and Back Bay behind; the sun goes over it from left to right,
 * as it does there.
 *
 * Where the balls are is worked out in `rolling.ts`; what's behind the walls
 * is in `backstage.ts`; the machine itself in `contraption.ts`. It's twice as tall
 * as a picture: one looks up at it, or zooms out to all of it.
 */
import { sizeIn } from '../../core/catalog';
import { Px, hex, mix, sprite, toHex } from '../pixel';
import { backstage, panels } from './backstage';
import { bayer, dots, noise, rough, speck, tone } from './canvas';
import { block, clouds, dye, onlooker, sea, skyline, tinter, tones } from './land';
import { clear, greenery } from './orsay';
import { contraption } from './contraption';
import { HIGH, oneAt } from './rolling';
import { HOURS, indoorLight, sky } from './scenery';
import { INK, box, distance, ell, extra, floor3d, glowAt, mod, paint, passing, poly, ramp, screen, secret, shadow, within } from './stage';
const { abs, atan2, ceil, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math;
const clampTo = (v, most) => max(0, min(most, v));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => clamp01(v) ** 2 * (3 - 2 * clamp01(v));
/** The glass: its edges, and where it stops above the floor. How high our eyes are; where the wall meets the floor. */
const WIN = { l: 62, r: 428, b: 194 };
const EYE = 150;
const FOOT = 218;
/** The galleries: how high up each one's floor is; and the roof. */
const GALLERIES = [-14, -144];
const ROOF = -240;
/** The landing, half way up to the first of them. */
const LANDING = 122;
/** What folds open. */
const LEFT = { x: -112, y: 6, w: 156, h: 84 };
const RIGHT = { x: 442, y: 6, w: 156, h: 84 };
const WALLS = [LEFT, RIGHT];
// --- people, seen from behind ------------------------------------------------------------------
const KIDS = ['#d8483f', '#3f86c8', '#f0b83a', '#4fa86a', '#8a5ab0', '#f08ab0', '#e8e6ee', '#2fa8a8'].map(hex);
const HAIR = ['#2b2028', '#7a4a2c', '#d8b060', '#4a2f22', '#b85a2c', '#1c1a24'].map(hex);
/** Somebody small in a sleeping bag, from the foot of it at (x, y) to their head: `d` which way that is. */
function sleeper(p, x, y, d, col, k, t) {
    const r = ramp(t(col));
    for (let i = 0; i < 30; i++) {
        const u = i / 29;
        const up = (3 + 5.4 * sin(min(1, u * 1.15 + 0.12) * PI * 0.62)) * (0.92 + 0.08 * sin(i * 0.9 + k));
        for (let j = 0; j < up; j++)
            p.set(x + d * i, y - j, j > up - 1.6 ? r[3] : j < 1.4 ? r[0] : mod(i, 7) === 0 ? r[1] : r[2]);
    }
    const hx = x + d * 33;
    paint(p, ell(hx + d, y - 3, 6, 3), ramp(t(hex('#f0ece4'))), { sh: 1, hi: 0 });
    paint(p, ell(hx, y - 6, 3.4, 3.2), ramp(t(HAIR[k % 6])), { sh: 1, hi: 0 });
    p.rect(hx - (d > 0 ? 3 : 0), y - 6, 3, 3, t(hex(k % 3 ? '#e0ac86' : '#8d5636')));
}
/** A staff member in blue overalls and a cap. */
const KEEPER = { top: '#3a6ea8', bottom: '#3a6ea8', hair: '#a8a4ac', skin: '#b97a52', hairStyle: 'cap' };
export function ballmachine(c) {
    c.size = sizeIn('ballmachine');
    const { bg, fg, L, R, T, B, pal, time } = c;
    const night = time === 'night';
    const late = time === 'dusk' || night;
    const lampsOn = c.is('lamps', time !== 'day');
    const lightsOn = c.is('lights', late);
    indoorLight(c, { dawn: [178, 158, 174], day: [224, 224, 228], dusk: [168, 134, 148], night: lampsOn ? [92, 88, 130] : [62, 64, 106] }, { fig: { dawn: [226, 206, 214], day: [246, 246, 248], dusk: [226, 188, 190], night: lampsOn ? [182, 176, 206] : [150, 150, 196] }, rim: { dawn: [255, 210, 170], day: [240, 248, 255], dusk: [255, 170, 130], night: [255, 206, 140] }, side: late ? 1 : -1 });
    const t = tinter(c);
    c.floor = [[146, 290], [336, 290], [118, 296], [364, 296]];
    c.wall = [[52, 150], [434, 150]];
    c.gear = [272, 281];
    c.beyond = 150;
    const side = time === 'dusk' ? 1 : -1;
    const hour = {
        dawn: { amb: [240, 208, 206], haze: hex('#f2c4b4'), cloud: ['#a88ab0', '#f0b4ac', '#ffe6c4'], cover: 0.46 },
        day: { amb: [255, 253, 247], haze: hex('#cfe4f0'), cloud: ['#b0c2d6', '#ecf2f6', '#ffffff'], cover: 0.5 },
        dusk: { amb: [216, 154, 162], haze: hex('#ec9c88'), cloud: ['#6a4684', '#d06c80', '#ffb684'], cover: 0.58 },
        night: { amb: [88, 90, 138], haze: hex('#38345c'), cloud: ['#14183c', '#25274e', '#443a58'], cover: 0.34 },
    }[time];
    const far = (cols, k) => dye(cols, hour.amb, hour.haze, k);
    const [ox0, ox1] = [WIN.l - 150, WIN.r + 150];
    // --- the sky over the river -----------------------------------------------------------------
    // (Paler than it is out of doors: thin rails have to be seen against it.)
    const pale = { dawn: 0.3, day: 0.42, dusk: 0.24, night: 0.04 }[time];
    const wan = (h) => toHex(mix(hex(h), hour.haze, pale));
    const SKY = T + c.rise * 0.9 - 30;
    sky(c, ox0, SKY, ox1 - ox0, EYE + 4 - SKY, { hour: { ...HOURS[time], sky: HOURS[time].sky.map(wan) }, r: 9, clouds: 0, arc: { x0: 92, x1: 398, hz: 150, top: 116 } });
    clouds(c, { cols: hour.cloud.map((h) => toHex(mix(hex(h), hour.haze, pale))), cover: hour.cover, to: EYE, low: time !== 'day', seed: 71, size: 46 });
    if (night)
        within(c, (p, m) => {
            for (let k = 0; k < 40; k++) {
                const x = WIN.l + speck(k, 1, 321) * (WIN.r - WIN.l);
                const v = m.on ? m.highs * (0.4 + 0.6 * sin(m.clock * 2 + k * 1.7) ** 2) : 0.3 + 0.2 * sin(m.clock * 1.2 + k);
                p.set(x, 2 + speck(k, 2, 321) * 96, [255, 250, 230], v);
            }
        });
    distance(c, 0.02);
    // --- Back Bay, two kilometres off -----------------------------------------------------------
    const look = {
        wall: far(tones('#6a5a62', '#8c7470', '#b09488', '#d4bca8'), time === 'day' ? 0.5 : 0.4),
        on: [255, 214, 140], off: far(tones('#4a5670'), 0.4)[0], lit: { dawn: 0.05, day: 0, dusk: 0.3, night: 0.36 }[time], haze: hour.haze, mist: 0.5,
    };
    const glassy = (...h) => ({ ...look, wall: far(tones(...h), 0.34), mist: 0.4 });
    const dark = [];
    dark.push(...skyline(bg, c, { base: 153, look: { ...look, wall: far(tones('#7a7080', '#94889a', '#b0a4b0', '#ccc0c4'), 0.6) }, side, seed: 331, low: 8, high: 24, from: ox0, till: ox1, wide: 9 }));
    // The old John Hancock with its beacon; the new one, all glass; 111 Huntington; the Prudential; One Dalton.
    dark.push(...block(bg, 153, 123, 10, 27, 'point', look, side, 332));
    dark.push(...block(bg, 153, 154, 14, 58, 'flat', glassy('#48688c', '#6c92b4', '#98bcd4', '#d0e6f0'), side, 334));
    dark.push(...block(bg, 153, 254, 10, 36, 'step', glassy('#5a6478', '#7c889c', '#a0acbc', '#ccd4dc'), side, 333));
    dark.push(...block(bg, 153, 271, 15, 47, 'flat', glassy('#4c5464', '#687284', '#8c98a8', '#b8c4cc'), side, 337));
    bg.rect(277, 98, 2, 8, look.wall[0]);
    bg.rect(271, 106, 15, 2, look.wall[0]);
    dark.push(...block(bg, 153, 291, 8, 44, 'slant', glassy('#4a5c78', '#6a84a0', '#94b0c4', '#c8dce8'), side, 338));
    dark.push(...skyline(bg, c, { base: 154, look, side, seed: 339, low: 4, high: 11, from: ox0, till: ox1, wide: 12 }));
    within(c, (p, m) => {
        // Its windows are the middle of the song's; the beacon on the old Hancock tower says what the weather's up to.
        if (time === 'day') {
            // (By day it's the sun in the glass of the new one.)
            for (let j = 0; j < 50; j += 2)
                for (let i = 1; i < 13; i += 3)
                    p.set(154 + i, 99 + j, [255, 255, 255], 0.75 * (m.on ? m.mids : 0.2) * speck(i, j, 341));
            return;
        }
        const v = m.on ? m.mids : 0.2 + 0.08 * sin(m.clock * 0.4);
        for (const [k, [x, y]] of dark.entries())
            if (speck(k, floor(m.roll / 8 + speck(k, 1, 342)), 343) < v * 0.55)
                p.set(x, y, k % 4 ? [255, 212, 136] : [255, 240, 208], late ? 0.95 : 0.55);
        if (late) {
            const on = 0.6 + 0.4 * sin(m.clock * 1.4);
            p.rect(127, 115, 2, 3, [120, 170, 255], on);
            glowAt(p, 128, 116, 9, 8, [90, 140, 255], 0.5 * on);
            p.rect(277, 97, 1, 1, [255, 80, 70], 0.4 + 0.6 * sin(m.clock * 1.1) ** 2);
        }
    });
    distance(c, 0.06);
    // --- the Charles, and the Longfellow Bridge -------------------------------------------------
    const water = { dawn: ['#6c7ca0', '#e8b8b0'], day: ['#4a86b0', '#a8cfe2'], dusk: ['#4a3868', '#e08a80'], night: ['#0c1434', '#2a2c56'] }[time].map(hex);
    sea(bg, c, { y0: 154, y1: 232, near: water[0], far: water[1], seed: 351, rough: 0.8 });
    // What's lit over there, on the water.
    if (late)
        for (let k = 0; k < 60; k++) {
            const x = ox0 + speck(k, 1, 352) * (ox1 - ox0);
            for (let y = 155; y < 168 + speck(k, 2, 352) * 12; y++)
                if (speck(k, y, 353) > 0.3)
                    bg.rect(x + (speck(k, y, 354) - 0.5) * 3, y, 2, 1, k % 5 ? [255, 200, 120] : [140, 180, 255], 0.3 * (1 - (y - 155) / 28));
        }
    const deck = (x) => 156 - 8 * max(0, 1 - ((x - 345) / 210) ** 2);
    const GRANITE = far(tones('#6a6468', '#8a8280', '#aca29a', '#d0c6b8'), 0.16);
    const STEEL = far(tones('#3a4a50', '#54686c', '#7a9090'), 0.2);
    const [PIER, FROM] = [21, 345 - 21 * 11];
    for (let x = FROM - 60; x < ox1; x++) {
        const y = round(deck(x));
        const u = mod(x - FROM, PIER) / PIER;
        const arch = deck(x) + 3 + (167 - deck(x) - 3) * (2 * abs(u - 0.5)) ** 2.4;
        for (let j = y; j < 169; j++) {
            if (x < FROM)
                bg.set(x, j, tone(GRANITE, 0.45 + (rough(x / 5, j / 2, 355, 2) - 0.5) * 0.6, x, j));
            else if (u < 0.15)
                bg.set(x, j, GRANITE[u < 0.05 === side < 0 ? 3 : u > 0.1 ? 1 : 2]);
            else if (j < y + 2 || abs(j - arch) < 1 || (j < arch && mod(x, 3) === 0))
                bg.set(x, j, STEEL[j < y + 1 ? 2 : j < arch - 1 ? 1 : 0]);
        }
        bg.set(x, y - 1, GRANITE[3]);
        if (mod(x, 3) === 0)
            bg.set(x, y - 2, STEEL[1]);
        // Its shadow on the water.
        for (let j = 169; j < 173; j++)
            bg.set(x, j, water[0], 0.5);
    }
    // Salt and pepper shakers, everybody calls them.
    for (const [x, back] of [[335, 1], [366, 1], [324, 0], [356, 0]]) {
        const y = deck(x) - back;
        for (let j = 0; j < 17 - back * 2; j++)
            for (let i = -3; i <= 3; i++) {
                if (j > 11 && abs(i) > 3 - (j - 11) * 0.65)
                    continue;
                if (abs(i) === 3 && j < 8)
                    continue;
                bg.set(x + i, y - j, GRANITE[clampTo(2 + (i * side > 0 ? 1 : i * side < -1 ? -1 : 0) - (j === 8 || j === 11 ? 1 : 0) - back, 3)]);
            }
        bg.rect(x, y - 18 + back * 2, 1, 2, GRANITE[1]);
    }
    c.touch.push({ id: 'train', kind: 'poke', x: 176, y: 138, w: 128, h: 28, far: true });
    within(c, (p, m) => {
        // The Red Line goes over in the middle of the bridge, by the clock.
        for (const [s, d, y0] of [[passing(m, 'train', 31, 11), -1, 1], [passing(m, 'back again', 43, 13, 17), 1, 0]]) {
            if (!Number.isFinite(s))
                continue;
            const u = s / (d < 0 ? 11 : 13);
            const x0 = d < 0 ? ox1 + 10 - u * (ox1 - ox0 + 100) : ox0 - 80 + u * (ox1 - ox0 + 100);
            sprite(p, x0 + 35, deck(x0 + 35) - y0, [40, 10, 6], (q, a) => {
                for (let k = 0; k < 4; k++)
                    for (let i = 0; i < 16; i++) {
                        const x = a - 34 + k * 17 + i;
                        const y = round(deck(x0 + 35 + (x - a)) - deck(x0 + 35)) - 6;
                        q.rect(x, y, 1, 1, far(tones('#e8e8ec'), 0.1)[0]);
                        q.rect(x, y + 1, 1, 2, i % 5 === 4 || i === 0 ? far(tones('#d8d8de'), 0.1)[0] : time === 'day' ? far(tones('#3a4454'), 0.1)[0] : [255, 236, 180]);
                        q.rect(x, y + 3, 1, 2, far(tones('#d03038'), late ? 0 : 0.08)[0]);
                    }
            });
            if (late)
                glowAt(p, x0 + 35, deck(x0 + 35) - 4, 40, 7, [255, 220, 150], 0.35);
        }
        if (late || time === 'dawn')
            for (let x = FROM; x < ox1; x += 14) {
                p.set(x, deck(x) - 5, [255, 226, 160], late ? 1 : 0.5);
                if (late)
                    glowAt(p, x, deck(x) - 5, 4, 4, [255, 200, 110], 0.5);
            }
    });
    within(c, (p, m) => {
        // The river rolls with the bass, and glitters with the highs.
        const col = time === 'night' ? [150, 160, 226] : time === 'day' ? [246, 253, 255] : [255, 226, 190];
        for (let k = 0; k < 90; k++) {
            const y = 158 + speck(k, 2, 361) * 34;
            const x = WIN.l - 10 + mod(speck(k, 1, 361) * 460 + m.clock * (2 + (k % 3)), WIN.r - WIN.l + 20);
            const v = m.on ? 0.1 + 0.9 * m.bass * (0.5 + 0.5 * sin(y * 0.55 - m.roll * PI * 0.5)) : 0.24;
            p.rect(x, y, 3 + 9 * v, 1, col, (0.12 + 0.6 * v) * (night ? 0.7 : 1));
        }
        for (let k = 0; k < 46; k++) {
            const x = c.now.x + (speck(k, 3, 362) - 0.5) * 90;
            const y = 157 + speck(k, 4, 362) * 36;
            const v = (0.2 + 0.8 * m.highs) * c.now.a * c.now.seen * sin(m.clock * 1.6 + k * 2.2) ** 4;
            p.rect(x, y, 2, 1, [255, 252, 232], v);
        }
        // Who's out on it: rowers at dawn, everybody's little sails by day, and the last of them coming in.
        const sails = { dawn: 0, day: 8, dusk: 4, night: 0 }[time];
        for (let k = 0; k < sails; k++) {
            const d = k % 2 ? 1 : -1;
            const span = ox1 - ox0 + 40;
            const x = ox0 - 20 + mod(speck(k, 5, 363) * span + d * m.clock * (1.6 + speck(k, 6, 363)), span);
            const y = 168 + (k % 4) * 2.8;
            const s = 6 + (y - 168) * 0.6;
            sprite(p, x, y + 0.3 * sin(m.clock + k), [8, 14, 4], (q, a, b) => {
                for (let j = 0; j < s; j++)
                    q.rect(d > 0 ? a : a - floor(j * 0.55), b - s + j, 1 + floor(j * 0.55), 1, t(k % 3 ? [255, 255, 255] : KIDS[k % 8]));
                q.rect(a - 3, b, 7, 2, t([244, 244, 240]));
                q.rect(a - 3, b + 1, 7, 1, t([90, 100, 130]));
            });
        }
        if (time === 'dawn')
            for (const [k, y] of [[0, 168], [1, 174]]) {
                const x = ox0 - 40 + mod(k * 270 + m.clock * 7, ox1 - ox0 + 80);
                const pull = sin(m.clock * 2.4 + k);
                sprite(p, x, y, [24, 6, 4], (q, a, b) => {
                    q.rect(a - 21, b, 42, 1, t([240, 232, 220]));
                    for (let i = -3; i <= 3; i++) {
                        q.rect(a + i * 5 + round(pull), b - 3, 2, 3, t(KIDS[k * 2]));
                        q.line(a + i * 5, b, a + i * 5 - round(pull * 3), b + 2, t([200, 190, 190]));
                    }
                });
            }
    });
    distance(c, 0.14);
    // --- the bank below: trees, a path, lamps ---------------------------------------------------
    const LEAF = far(tones('#23402f', '#35603a', '#57883f', '#88ae50', '#bcd070'), 0.06);
    greenery(bg, ox0, ox1, (x) => 186 - 9 * noise(x / 24, 3, 371) + 5 * noise(x / 9, 5, 371), 262, LEAF, 372, -side, 7);
    c.rate = 0.3;
    if (time !== 'day')
        c.liveBg.push((p, m) => {
            for (let x = WIN.l + 14; x < WIN.r; x += 46) {
                p.rect(x, 184, 1, 1, [255, 232, 176], late ? 1 : 0.6);
                glowAt(p, x, 184, 14, 10, [255, 196, 110], (late ? 0.55 : 0.2) * (0.8 + 0.4 * (m.on ? m.mids : 0)));
            }
        });
    // --- the hall: granite, and a wall of glass ------------------------------------------------
    const STONE = tones('#6c6a74', '#8e8a90', '#aca6a6', '#c4bdb8', '#d8d0c8');
    for (let y = T; y < FOOT; y++)
        for (let x = L; x < R; x++) {
            const [i, j] = [floor((x + 400) / 46), floor((y + 90) / 38)];
            const seam = mod(x + 400, 46) < 1 || mod(y + 90, 38) < 1;
            const n = rough(x / 21, y / 17, 381, 3);
            fg.set(x, y, seam ? STONE[0] : tone(STONE, 0.5 + (speck(i, j, 382) - 0.5) * 0.2 + (n - 0.5) * 0.3 + (speck(x, y, 383) - 0.5) * 0.08 + (mod(y + 90, 38) < 2 ? 0.16 : 0), x, y));
        }
    for (let y = T; y < WIN.b; y++)
        for (let x = WIN.l; x < WIN.r; x++)
            clear(fg, x, y);
    const BRONZE = ramp('#7c8290');
    for (let k = 0; k <= 6; k++)
        paint(fg, box(WIN.l - 2 + round((k * (WIN.r - WIN.l)) / 6), T, k % 6 ? 3 : 5, WIN.b - T), BRONZE, { sh: 1, hi: 1, line: false });
    for (let y = 120; y > T; y -= 80)
        paint(fg, box(WIN.l, y, WIN.r - WIN.l, 2), BRONZE, { sh: 1, hi: 0, line: false });
    paint(fg, box(WIN.l - 4, WIN.b, WIN.r - WIN.l + 8, 4), ramp('#c8c0b8'), { sh: 1, hi: 1, line: false });
    // Warm air comes up through a grille all along under it.
    for (let x = WIN.l + 6; x < WIN.r - 6; x++)
        if (mod(x, 4) < 2)
            fg.rect(x, 203, 1, 9, STONE[0]);
    for (let x = L; x < R; x++)
        fg.rect(x, FOOT - 3, 1, 3, tone(tones('#36323c', '#4a4450', '#605864'), 0.5 + (noise(x / 9, 1, 384) - 0.5), x, 1));
    // The floor's terrazzo, polished: the daylight and the machine are both in it.
    const CHIP = tones('#8c8078', '#a2968c', '#b8aca0', '#ccc0b2', '#ded4c6');
    floor3d(c, fg, FOOT, EYE, (u, v, x, y) => {
        const [i, j] = [floor(u / 40 + 50), floor(v / 4.8)];
        if (mod(u / 40 + 50, 1) < 0.014 * (100 / (y - EYE)) + 0.012 || mod(v / 4.8, 1) < 0.03)
            return tones('#c8a05c')[0];
        const n = speck(x, y, 385);
        if (n > 0.975)
            return tones('#b0603c', '#5a6a80', '#f0e8da')[floor(speck(x, y, 386) * 3)];
        const near = clamp01(1 - (y - FOOT) / 62);
        const lit = x > WIN.l && x < WIN.r ? 0.26 * near : 0;
        return tone(CHIP, 0.44 + (mod(i + j, 2) ? 0.1 : -0.04) + (rough(x / 13, y / 5, 387, 2) - 0.5) * 0.34 + lit, x, y);
    });
    c.lights.push({ x: 240, y: 130, rx: 330, ry: 190, col: { dawn: [255, 206, 180], day: [255, 252, 240], dusk: [255, 156, 130], night: [84, 96, 160] }[time], a: night ? 0.5 : 0.55 });
    if (lightsOn)
        c.lights.push({ x: 240, y: 270, rx: 290, ry: 78, col: [255, 206, 150], a: { dawn: 0.3, day: 0.2, dusk: 0.6, night: 1.1 }[time] });
    // --- walls that aren't as solid as they look -------------------------------------------------
    for (const w of WALLS)
        panels(fg, w);
    // --- further up: two galleries, and the roof ----------------------------------------------------
    const IRON = ramp('#6c7484');
    const CASE = ramp('#54505c');
    const spans = [[L, 58], [432, R]];
    for (const y of GALLERIES)
        for (const [a, b] of spans) {
            fg.rect(a, y, b - a, 2, ramp('#c8bcb0')[4]);
            fg.rect(a, y + 2, b - a, 5, ramp('#a89c98')[2]);
            fg.rect(a, y + 7, b - a, 2, STONE[0]);
            for (let x = a; x < b; x++)
                if (mod(x, 26) < 2)
                    fg.rect(x, y + 2, 1, 5, STONE[1]);
            // (Held up by brackets.)
            for (let x = a + mod(-a, 104) + 4; x < b; x += 104)
                paint(fg, poly([[x, y + 9], [x + 12, y + 9], [x, y + 20]]), IRON, { sh: 1, hi: 1 });
        }
    /** A picture on a wall, or a case with something in it. */
    const hung = (x, y, w, h2, back, draw) => {
        paint(fg, box(x - 2, y - 2, w + 4, h2 + 4), CASE, { sh: 1, hi: 1 });
        fg.rect(x, y, w, h2, hex(back));
        draw();
    };
    // Left, on the first: the planets in a row; and a case of butterflies.
    hung(-110, -114, 92, 44, '#1c2350', () => {
        for (let i = 0; i < 60; i++)
            fg.set(-109 + speck(i, 1, 501) * 90, -113 + speck(i, 2, 501) * 42, [230, 230, 255], 0.3 + 0.5 * speck(i, 3, 501));
        paint(fg, ell(-118, -92, 20).and((x) => x >= -110), ramp('#ffcf4a'), { sh: 0, hi: 0, line: false });
        for (const [x, r, col] of [[-92, 1.4, '#b0a090'], [-85, 2.4, '#e8b878'], [-76, 2.6, '#4a90d8'], [-68, 2, '#d8603c'], [-55, 7, '#d8a878'], [-38, 5, '#e8d090'], [-25, 3, '#8ad0e0']])
            paint(fg, ell(x, -92, r), ramp(col), { sh: r > 2 ? 1 : 0, hi: 0, line: false });
        for (let i = -9; i <= 9; i++)
            fg.set(-38 + i, -92 + i * 0.25, hex('#f4e8c0'));
        fg.text(-82, -78, 'YOU ARE HERE', hex('#8a96c8'));
        fg.line(-76, -87, -76, -81, hex('#8a96c8'));
    });
    hung(-6, -112, 48, 40, '#efe6d2', () => {
        for (let i = 0; i < 12; i++) {
            const [x, y] = [1 + (i % 4) * 11, -107 + floor(i / 4) * 12];
            const col = ramp(KIDS[(i * 5 + 1) % 8]);
            for (const e of [-1, 1]) {
                fg.rect(x + (e > 0 ? 1 : -3), y, 3, 3, col[2]);
                fg.rect(x + (e > 0 ? 1 : -2), y + 3, 2, 2, col[1]);
            }
            fg.rect(x, y, 1, 5, INK);
        }
    });
    // Right: a big clock, and how high things are.
    paint(fg, ell(468, -88, 25), ramp('#c8a05c'), { sh: 3, hi: 1 });
    paint(fg, ell(468, -88, 22), ramp('#f4ecd8'), { sh: 1, hi: 0, line: false });
    for (let i = 0; i < 12; i++)
        fg.rect(468 + cos((i / 6) * PI) * 19 - 0.5, -88 + sin((i / 6) * PI) * 19 - 0.5, i % 3 ? 1 : 2, i % 3 ? 1 : 2, INK);
    hung(506, -114, 92, 44, '#dfeae4', () => {
        for (const [x, h3, col] of [[512, 8, '#c8653c'], [524, 13, '#4a7a58'], [537, 20, '#4a5a8a'], [551, 27, '#8a3a44'], [566, 34, '#d8a03a'], [582, 40, '#2f6f78']]) {
            fg.rect(x, -70 - h3, 9, h3, hex(col));
            fg.rect(x, -70 - h3, 2, h3, ramp(col)[3]);
            for (let j = 3; j < h3 - 1; j += 3)
                fg.rect(x + 3, -70 - j, 4, 1, ramp(col)[4]);
            fg.rect(x + 4, -73 - h3, 1, 3, INK);
        }
    });
    // On the second: telescopes to look out with, a globe, a rocket.
    for (const [x, d] of [[34, 1], [-70, 1], [452, -1]]) {
        for (const e of [-3, 0, 3])
            fg.line(x, -154, x + e, -145, INK);
        fg.line(x - 7 * d, -152, x + 7 * d, -160, hex('#d8a03a'));
        fg.line(x - 7 * d, -151, x + 7 * d, -159, hex('#8a5a24'));
        fg.rect(x + 6 * d - 1, -161, 3, 4, hex('#f4d890'));
    }
    paint(fg, ell(-14, -161, 10), ramp('#3f86c8'), { sh: 3, hi: 1 });
    for (const [x, y, r] of [[-18, -165, 3], [-12, -160, 4], [-9, -167, 2], [-17, -157, 2]])
        paint(fg, ell(x, y, r).and((i, j) => hypot(i + 14, j + 161) < 9), ramp('#5aa85a'), { sh: 1, hi: 0, line: false });
    fg.rect(-15, -151, 3, 6, IRON[1]);
    fg.rect(-20, -147, 13, 2, IRON[2]);
    for (let y = -200; y < -145; y++) {
        const u = (y + 200) / 55;
        const w = u < 0.3 ? 9 * sqrt(u / 0.3) : 9;
        for (let i = -round(w); i <= w; i++)
            fg.set(530 + i, y, tone(mod(floor((y + 200) / 14), 2) && i < 0 ? ramp('#3a3a48') : ramp('#ece8e2'), 0.66 - (i / 9) * 0.4, 530 + i, y));
    }
    for (const e of [-1, 1])
        paint(fg, poly([[530 + e * 9, -168], [530 + e * 19, -146], [530 + e * 9, -146]]), ramp('#c8483f'), { sh: 1, hi: 1 });
    paint(fg, ell(530, -183, 3), ramp('#3f86c8'), { sh: 1, hi: 1 });
    // Flags down the walls.
    for (const [i, x] of [-134, 574].entries()) {
        const r2 = ramp(['#c8483f', '#3a5aa0'][i]);
        for (let j = 0; j < 58; j++)
            for (let e = 0; e < 26; e++)
                if (j < 50 || abs(e - 12.5) > (j - 50) * 1.4)
                    fg.set(x + e, -226 + j, r2[mod(e + 2, 9) < 2 ? 1 : mod(e, 9) > 6 ? 3 : 2]);
        fg.rect(x - 2, -228, 30, 2, hex('#d8b060'));
        paint(fg, ell(x + 12, -204, 7), ramp('#f4ecd8'), { sh: 0, hi: 0, line: false });
        paint(fg, ell(x + 12, -204, 4), r2, { sh: 1, hi: 0, line: false });
    }
    // The roof: trusses, and above them the dark.
    for (let y = T; y < ROOF + 7; y++)
        for (let x = L; x < R; x++) {
            const u = y - ROOF;
            const truss = u >= 4 ? 0.7 : u >= -1 && u < 1 ? 0.5 : u >= 1 && u < 4 && mod(x + u * 4, 24) < 3 ? 0.4 : u < -1 && u > -14 && abs(mod(x, 28) - 14 - (mod(floor(x / 28), 2) ? 1 : -1) * (u + 7) * 1.6) < 1.6 ? 0.36 : u <= -14 && u > -18 ? 0.6 : -1;
            if (truss >= 0)
                fg.set(x, y, IRON[clampTo(floor(truss * 5), 4)]);
            else if (u < -1)
                fg.set(x, y, mix(STONE[0], INK, 0.5));
            else if (x < WIN.l || x >= WIN.r)
                fg.set(x, y, STONE[0]);
        }
    // Out to the sides, for whoever sees that much: a glass lift on the left.
    const CAR = { x: -214, w: 44 };
    fg.rect(CAR.x - 6, T, CAR.w + 12, FOOT - T, mix(hex('#4a5a70'), STONE[0], 0.4));
    for (const x of [CAR.x - 6, CAR.x + CAR.w + 2])
        paint(fg, box(x, T, 5, FOOT - T), IRON, { sh: 1, hi: 1, line: false });
    for (let y = FOOT - 26; y > T; y -= 26)
        fg.rect(CAR.x - 1, y, CAR.w + 3, 1, IRON[1]);
    for (const y of [LANDING, ...GALLERIES])
        fg.rect(CAR.x - 6, y, CAR.w + 12, 5, IRON[2]);
    c.live.push((p, m) => {
        // It calls at every floor in turn.
        const stops = [FOOT, LANDING, GALLERIES[0], GALLERIES[1], GALLERIES[0], LANDING];
        const u = mod(m.clock / 9, stops.length);
        const [a, b] = [stops[floor(u)], stops[(floor(u) + 1) % stops.length]];
        const y = a + (b - a) * smooth((mod(u, 1) - 0.4) / 0.6);
        p.rect(CAR.x + CAR.w / 2, T, 1, y - 40 - T, t(IRON[1]));
        p.rect(CAR.x + 1, y - 40, CAR.w - 2, 40, late ? [255, 226, 170] : t([214, 232, 238]), late ? 0.5 : 0.4);
        for (const [x, w] of [[CAR.x + 1, 2], [CAR.x + CAR.w / 2 - 1, 2], [CAR.x + CAR.w - 3, 2]])
            p.rect(x, y - 40, w, 40, t(IRON[2]));
        p.rect(CAR.x, y - 42, CAR.w, 4, t(IRON[3]));
        p.rect(CAR.x, y - 2, CAR.w, 4, t(IRON[2]));
        for (const [i, x] of [CAR.x + 12, CAR.x + 32].entries())
            extra(p, x, y - 2, { top: ['#e0b04a', '#3f86c8'][i], hair: ['#2b2028', '#b85a2c'][i], skin: ['#8d5636', '#e0ac86'][i], hairStyle: i ? 'long' : 'short' }, m.t + i, m.on ? m.energy : 0, m.pace, 0.5);
        if (late)
            glowAt(p, CAR.x + CAR.w / 2, y - 20, 34, 34, [255, 214, 140], 0.4);
    });
    // --- left: the stairs up to the landing, where one sees the top of it ---------------------------
    const TREAD = ramp('#b8aea6');
    const [LAND, TURN] = [LANDING, -34];
    const step = (k) => [TURN + k * 6.2, LAND + (k * (FOOT - LAND)) / 14];
    for (let k = 0; k < 14; k++) {
        const [x, y] = step(k);
        for (let j = round(y); j < FOOT; j++)
            for (let i = 0; i < 7; i++)
                fg.set(x + i, j, mix(tone(STONE, 0.4 + (rough((x + i) / 12, j / 9, 388, 2) - 0.5) * 0.5, round(x + i), j), INK, 0.3));
        for (let j = 0; j < 11; j++)
            fg.rect(x, y + j, 1, 1, TREAD[j < 7 ? 2 : 1]);
        fg.line(x, y + 11, x + 6, y + 18, STONE[0]);
        fg.rect(x, y, 7, 2, TREAD[4]);
        fg.rect(x, y + 2, 7, 1, TREAD[1]);
    }
    for (let y = LAND + 6; y < FOOT; y++)
        for (let x = max(L, -164); x < TURN; x++)
            fg.set(x, y, mix(tone(STONE, 0.42 + (rough(x / 12, y / 9, 388, 2) - 0.5) * 0.5, x, y), INK, 0.34 - clamp01((y - LAND - 6) / 60) * 0.2));
    fg.rect(L, LAND, TURN - L + 4, 2, TREAD[4]);
    fg.rect(L, LAND + 2, TURN - L + 3, 4, TREAD[1]);
    for (const x of [-52, -106, -158])
        paint(fg, box(x, LAND + 6, 5, FOOT - LAND - 6), ramp('#8a8088'), { sh: 2, hi: 1, line: false });
    // (The rail goes in front of whoever's up there.)
    const rail = (p) => {
        const RAIL = dye(tones('#8c6a4a', '#c89a68', '#f0cc98'), c.figure.ambient);
        for (let x = L; x < TURN; x++) {
            p.rect(x, LAND - 13, 1, 2, RAIL[1]);
            p.set(x, LAND - 13, RAIL[2]);
            for (let y = LAND - 11; y < LAND; y++)
                p.set(x, y, [200, 226, 232], mod(x + y, 17) < 2 ? 0.34 : 0.16);
            if (mod(x + 400, 24) === 0)
                p.rect(x, LAND - 11, 1, 11, RAIL[0]);
        }
        for (let k = 0; k <= 14; k += 0.16) {
            const [x, y] = [TURN + k * 6.2, LAND + (k * (FOOT - LAND)) / 14];
            p.rect(x, y - 13, 1, 2, RAIL[1]);
            p.set(x, y - 13, RAIL[2]);
            if (mod(round(k * 6.25), 13) === 0)
                p.rect(x, y - 11, 1, 11, RAIL[0]);
        }
    };
    // The staff door, under it. Somebody's painted a ball on it.
    const DOOR = { x: -88, y: 184, w: 18, h: FOOT - 184 };
    paint(fg, box(DOOR.x - 3, DOOR.y - 3, DOOR.w + 6, DOOR.h + 3), ramp('#54505c'), { sh: 1, hi: 1 });
    paint(fg, box(DOOR.x, DOOR.y, DOOR.w, DOOR.h), ramp('#c8653c'), { sh: 2, hi: 1 });
    fg.rect(DOOR.x + 13, DOOR.y + 18, 2, 3, hex('#f4d890'));
    paint(fg, ell(DOOR.x + 8, DOOR.y + 10, 3.4), ramp('#2f62e0'), { sh: 1, hi: 1, line: false });
    paint(fg, box(DOOR.x - 3, DOOR.y - 14, 24, 9), ramp('#2c3448'), { sh: 0, hi: 0, line: false });
    c.emit.push((p) => p.text(DOOR.x - 1, DOOR.y - 12, 'STAFF', [236, 232, 220]));
    c.touch.push({ id: 'door', kind: 'poke', x: DOOR.x - 5, y: DOOR.y - 16, w: DOOR.w + 10, h: DOOR.h + 16 });
    // Everybody's coats, and what's on tonight.
    fg.rect(-64, 184, 27, 2, hex('#8a6444'));
    for (let i = 0; i < 5; i++) {
        const r = ramp(KIDS[(i * 3 + 1) % 8]);
        paint(fg, poly([[-63 + i * 5.4, 186], [-59 + i * 5.4, 186], [-57 + i * 5.4, 203 - (i % 2) * 3], [-64 + i * 5.4, 203 - (i % 2) * 3]]), r, { sh: 1, hi: 1 });
    }
    for (let i = 0; i < 4; i++)
        paint(fg, box(-63 + i * 7, 211 - (i % 2), 6, 7 + (i % 2)), ramp(KIDS[(i * 5 + 2) % 8]), { sh: 1, hi: 1 });
    paint(fg, box(-35, 180, 32, 30), ramp('#26306a'), { sh: 0, hi: 1 });
    paint(fg, ell(-10, 186, 3), ramp('#f4e8b8'), { sh: 0, hi: 0, line: false });
    for (let i = 0; i < 9; i++)
        fg.set(-33 + i * 2.2, 182 + speck(i, 1, 392) * 8, [230, 232, 255]);
    for (let i = 0; i < 17; i++)
        fg.rect(-30 + i, 198 - 1.5 - 2.4 * sin((i / 16) * 2.4), 1, 4, hex(i % 5 ? '#d8483f' : '#a83038'));
    fg.rect(-12, 194, 4, 4, hex('#e0ac86'));
    fg.rect(-12, 193, 4, 2, hex('#4a2f22'));
    fg.text(-33, 203, 'TONIGHT', hex('#f4e8b8'));
    // Somewhere to sit, and what somebody's left there.
    shadow(fg, -20, 256, 34, 0.24);
    for (const x of [-46, 0])
        paint(fg, box(x, 248, 6, 8), ramp('#6a626c'), { sh: 1, hi: 1 });
    paint(fg, box(-52, 242, 64, 6), ramp('#9a8e90'), { sh: 2, hi: 1 });
    paint(fg, box(-38, 234, 10, 8), ramp('#d8a03a'), { sh: 2, hi: 1 });
    fg.rect(-35, 232, 4, 2, hex('#5a4a44'));
    paint(fg, ell(-22, 240, 2), ramp('#d8483f'), { sh: 1, hi: 1 });
    // --- right: a hatch, how it works, the dinosaurs ----------------------------------------------
    const HATCH = { x: 452, y: 102 };
    paint(fg, box(HATCH.x - 7, HATCH.y - 7, 15, 14), ramp('#54505c'), { sh: 1, hi: 1 });
    const WAY = [[HATCH.x + 6, 112], [524, 121], [531, 125], [526, 130], [470, 138]];
    const wayAt = (u) => {
        const long = [0];
        for (let k = 1; k < WAY.length; k++)
            long.push(long[k - 1] + hypot(WAY[k][0] - WAY[k - 1][0], WAY[k][1] - WAY[k - 1][1]));
        const s = clamp01(u) * long[long.length - 1];
        let k = 1;
        while (k < WAY.length - 1 && long[k] < s)
            k++;
        const f = (s - long[k - 1]) / (long[k] - long[k - 1]);
        return [WAY[k - 1][0] + (WAY[k][0] - WAY[k - 1][0]) * f, WAY[k - 1][1] + (WAY[k][1] - WAY[k - 1][1]) * f];
    };
    for (let u = 0; u <= 1; u += 0.004) {
        const [x, y] = wayAt(u);
        fg.set(x, y + 4, hex('#5a9ad8'));
        fg.set(x, y + 5, hex('#2a5a94'));
        if (mod(round(u * 250), 34) === 8)
            fg.rect(x, y + 5, 1, 5, hex('#4a4652'));
    }
    paint(fg, ell(465, 139, 6), ramp('#3c3844'), { sh: 0, hi: 1 });
    // How it works, in three pictures: some hanging tubes, a gong, and a door that's nowhere on the machine.
    const PLAQUE = { x: 464, y: 154, w: 66, h: 42 };
    paint(fg, box(PLAQUE.x, PLAQUE.y, PLAQUE.w, PLAQUE.h), ramp('#efe6d2'), { sh: 1, hi: 0 });
    fg.text(PLAQUE.x + 10, PLAQUE.y + 4, 'HOW IT WORKS', hex('#3a3444'));
    for (let k = 0; k < 3; k++) {
        const x = PLAQUE.x + 4 + k * 20;
        fg.rect(x, PLAQUE.y + 12, 18, 26, hex(['#cfe0dc', '#f0dcb0', '#f0c8b4'][k]));
        fg.text(x + 1, PLAQUE.y + 14, `${k + 1}`, hex('#b03a34'));
        if (k < 2)
            fg.text(x + 17, PLAQUE.y + 23, '-', hex('#b03a34'));
    }
    for (let i = 0; i < 4; i++)
        fg.rect(PLAQUE.x + 9 + i * 3, PLAQUE.y + 18, 2, 8 + i * 3, hex('#8a5a34'));
    paint(fg, ell(PLAQUE.x + 34, PLAQUE.y + 27, 6), ramp('#d8a03a'), { sh: 1, hi: 1 });
    fg.rect(PLAQUE.x + 27, PLAQUE.y + 18, 14, 1, hex('#5a4a44'));
    fg.rect(PLAQUE.x + 50, PLAQUE.y + 18, 9, 18, hex('#c8653c'));
    fg.rect(PLAQUE.x + 52, PLAQUE.y + 21, 4, 4, hex('#2f62e0'));
    // Next door.
    const DINO = { x: 556, y: 156, w: 46 };
    fg.rect(DINO.x, DINO.y, DINO.w, FOOT - DINO.y, hex('#2c3040'));
    for (let y = DINO.y; y < FOOT; y++)
        for (let x = DINO.x; x < DINO.x + DINO.w; x++)
            fg.set(x, y, tone(tones('#262a3a', '#3a3f54', '#565c70'), 0.4 + (y - DINO.y) / 130 + (rough(x / 9, y / 9, 391, 2) - 0.5) * 0.5, x, y));
    paint(fg, box(DINO.x - 5, DINO.y - 5, DINO.w + 10, 5), ramp('#8a8088'), { sh: 1, hi: 1 });
    for (const x of [DINO.x - 5, DINO.x + DINO.w])
        paint(fg, box(x, DINO.y, 5, FOOT - DINO.y), ramp('#8a8088'), { sh: 1, hi: 1 });
    paint(fg, box(DINO.x + 2, DINO.y - 15, 41, 9), ramp('#2c3448'), { sh: 0, hi: 0, line: false });
    c.emit.push((p) => {
        p.text(DINO.x + 5, DINO.y - 13, 'DINOSAURS', [255, 214, 120]);
        for (let y = DINO.y; y < FOOT - 11; y++)
            for (let x = DINO.x; x < DINO.x + DINO.w; x++)
                if (abs(x - DINO.x - 23) < 4 + (y - DINO.y) * 0.42)
                    screen(p, x, y, [255, 236, 190], (bayer(x, y) > 0.5 ? 0.2 : 0.14) * (1 - (y - DINO.y) / 110));
        paint(p, box(DINO.x + 4, FOOT - 11, 38, 11), night ? ramp('#3c3a56') : ramp('#7a727c'), { sh: 1, hi: 1 });
        dots(p, DINO.x + 8, FOOT - 31, TREX, { o: mix([250, 236, 206], [60, 66, 96], night ? 0.5 : 0.24), x: mix([190, 170, 140], [50, 54, 84], night ? 0.5 : 0.3) });
    });
    // Lamps on the walls, up and down.
    const SCONCES = [[51, 104], [436, 104], [544, 176], [-22, 104], [53, -44], [437, -44], [53, -176], [437, -176], [-150, 160], [616, 160]];
    for (const [x, y] of SCONCES)
        paint(fg, box(x - 3, y - 4, 7, 9), ramp('#c8a05c'), { sh: 1, hi: 1 });
    for (const [x, y] of SCONCES.slice(0, 3))
        c.touch.push({ id: 'lamps', kind: 'flip', x: x - 9, y: y - 14, w: 19, h: 28 });
    if (lampsOn)
        for (const [x, y] of SCONCES)
            c.lights.push({ x, y: y - 24, rx: 44, ry: 56, col: [255, 190, 116], a: late ? 1.3 : 0.5 }, { x, y: y + 24, rx: 40, ry: 56, col: [255, 190, 116], a: late ? 1.1 : 0.4 });
    c.live.push((p, m) => {
        if (!lampsOn)
            return;
        for (const [x, y] of SCONCES)
            for (const d of [-1, 1]) {
                p.rect(x - 2, y + d * 5 - (d < 0 ? 0 : 0), 5, 1, [255, 240, 200]);
                glowAt(p, x, y + d * 9, 14, 17, [255, 186, 110], (late ? 0.42 : 0.18) + 0.4 * (m.on ? m.mids : 0.1));
            }
    });
    // --- the machine --------------------------------------------------------------------------------
    const found = secret(c, ['chimes', 'gong', 'door'], 20);
    const LASTS = 16;
    /** How far the walls are open, 0 to 1. */
    const open = (m) => {
        const s = found(m);
        return s < LASTS ? smooth(s / 1.4) * (1 - smooth((s - LASTS + 1.4) / 1.4)) : 0;
    };
    const glow = lightsOn ? { dawn: 0.2, day: 0.08, dusk: 0.44, night: 0.78 }[time] : 0;
    contraption(c, {
        light: mix({ dawn: [232, 208, 214], day: [255, 255, 255], dusk: [216, 170, 178], night: [104, 108, 160] }[time], [255, 236, 212], glow),
        haze: hour.haze, on: lightsOn, late, open,
    });
    c.touch.push({ id: 'switch', kind: 'flip', x: 326, y: -208, w: 30, h: 26 }, { id: 'chimes', kind: 'poke', x: 160, y: -160, w: 118, h: 48 }, { id: 'harp', kind: 'poke', x: 186, y: 66, w: 90, h: 76 }, { id: 'gong', kind: 'poke', x: 270, y: 183, w: 32, h: 32 }, { id: 'basket', kind: 'poke', x: 316, y: -98, w: 36, h: 26 }, { id: 'pinwheels', kind: 'poke', x: 120, y: -240, w: 240, h: 30 }, { id: 'lights', kind: 'flip', x: 98, y: 146, w: 88, h: 88 });
    // --- sun through the orange sheets, across the floor -----------------------------------------------
    if (time !== 'night')
        c.live.push((p, m) => {
            if (c.now.kind !== 'sun')
                return;
            const a = c.now.a * max(c.now.seen, c.now.high) * (time === 'day' ? 0.4 : 0.5) * (0.62 + 0.38 * (m.on ? m.mids : 0.5));
            if (a < 0.02)
                return;
            const lean = -c.now.lean;
            for (const [i, [x, w, col]] of PATCHES.entries()) {
                const at = x + lean * 90;
                const y = 254 + (i % 3) * 9;
                for (let j = 0; j < 13; j++)
                    for (let q = 0; q < w; q++) {
                        const [px, py] = [round(at + q + j * (0.5 + lean)), y + j];
                        // (Soft at its edges, by being thinner there.)
                        const edge = min(1, (q + 1) / 4, (w - q) / 4, (j + 1) / 3, (13 - j) / 3);
                        screen(p, px, py, col, a * edge);
                    }
            }
        });
    // --- the blue ball that comes out of the wall ---------------------------------------------------------
    c.live.push((p, m) => {
        const s = mod(m.clock + 6, 19);
        // The hatch opens, a glove puts it on the rail, and off it goes, in at the hole.
        const out = smooth(s / 0.8) * (1 - smooth((s - 3.4) / 0.8));
        const wide = round(11 * smooth(s / 0.5) * (1 - smooth((s - 4) / 0.5)));
        p.rect(HATCH.x - 5, HATCH.y - 5, 11, 10, t(hex('#c8653c')));
        p.rect(HATCH.x - 5, HATCH.y - 5, 11, 1, t(hex('#e8906a')));
        p.rect(HATCH.x + 3, HATCH.y - 1, 1, 2, t(hex('#f4d890')));
        if (wide)
            p.rect(HATCH.x + 6 - wide, HATCH.y - 5, wide, 10, [24, 20, 34]);
        const start = wayAt(0);
        if (out > 0.02) {
            const [hx, hy] = [HATCH.x + (start[0] - HATCH.x) * out, HATCH.y + (start[1] - 4 - HATCH.y) * out];
            p.line(HATCH.x, HATCH.y, hx, hy, t(hex('#3a6ea8')));
            p.line(HATCH.x, HATCH.y + 1, hx, hy + 1, t(hex('#2a5288')));
            p.rect(hx - 1, hy - 1, 4, 3, t([250, 248, 240]));
        }
        if (s < 0.4 || s > 11)
            return;
        const u = clamp01((s - 3) / 8);
        const [x, y] = s < 3 ? [HATCH.x + (start[0] - HATCH.x) * out, HATCH.y + (start[1] - HATCH.y) * out] : wayAt(u ** 1.4);
        sprite(p, x, y, [4, 4, 4], (q, a, d) => paint(q, ell(a, d, 3), ramp(t(hex('#2f62f0'))), { sh: 1, hi: 1, line: false }), (i, j) => !(j > 134 && i < 467));
    });
    // --- the staff door ------------------------------------------------------------------------------------
    c.live.push((p, m) => {
        const s = m.since('door');
        if (s > 4.4)
            return;
        const w = smooth(s / 0.4) * (1 - smooth((s - 3.8) / 0.5));
        const wide = round(DOOR.w * w);
        p.rect(DOOR.x, DOOR.y, wide, DOOR.h, [22, 24, 44]);
        for (let j = 0; j < 9; j++)
            p.rect(DOOR.x + 1, DOOR.y + 2 + j * 4, max(0, wide - 2), 1, [58, 88, 170], 0.5);
        if (wide > 9)
            extra(p, DOOR.x + 9 - round((1 - smooth((s - 0.3) / 0.5)) * 6), FOOT, { ...KEEPER, arms: 'one' }, m.clock * 2, 0.6, 1, 0.5);
        glowAt(p, DOOR.x + 8, DOOR.y + 18, 34, 34, [120, 160, 255], 0.5 * w);
    });
    // --- the walls, open --------------------------------------------------------------------------------------
    c.live.push((p, m) => {
        const u = open(m);
        if (u <= 0)
            return;
        const s = found(m);
        for (const [i, w] of WALLS.entries())
            backstage(p, m, w, u, s, i);
    });
    // --- what hangs from the roof --------------------------------------------------------------------------
    // A pterosaur, or what's left of one, over the stairs.
    c.live.push((p, m) => {
        const [x, y] = [-20 + 2 * sin(m.clock * 0.3), -204 + 1.2 * sin(m.clock * 0.5)];
        const BONE = [[190, 170, 140], [250, 236, 206]].map((v) => t(v));
        for (const e of [-26, 26])
            p.line(x + e, ROOF + 7, x + e * 0.8, y - 2, [120, 126, 140], 0.6);
        sprite(p, x, y, [80, 30, 24], (q) => {
            const flap = 2 * sin(m.clock * 0.5);
            for (const e of [-1, 1]) {
                const [a, b, d] = [[e * 6, -2], [e * 30, -14 - flap], [e * 74, 2 + flap]];
                for (const w of [0, 1]) {
                    q.line(a[0], a[1] + w, b[0], b[1] + w, BONE[w ? 0 : 1]);
                    q.line(b[0], b[1] + w, d[0], d[1] + w, BONE[w ? 0 : 1]);
                }
                for (let i = 0; i < 3; i++)
                    q.line(b[0], b[1], b[0] + e * (3 - i * 3), b[1] - 5 + i, BONE[1]);
                for (let i = 0; i < 9; i++)
                    q.line(b[0] + (d[0] - b[0]) * (i / 9), b[1] + (d[1] - b[1]) * (i / 9), e * (8 + i * 5), 8 + i * 0.6, BONE[0], 0.28);
            }
            for (let i = 0; i < 14; i++)
                q.rect(-1, -8 + i, 3, 1, BONE[i % 2]);
            for (let i = 0; i < 5; i++)
                q.rect(-4 + (i >> 1), -3 + i * 2, 9 - (i >> 1) * 2, 1, BONE[1]);
            q.rect(0, 6, 1, 9, BONE[1]);
            for (const e of [-2, 2])
                q.line(0, 6, e * 2, 14, BONE[0]);
            paint(q, poly([[-3, -8], [3, -8], [2, -13], [16, -20], [1, -17], [-8, -21], [-3, -13]]), ramp(BONE[1]), { sh: 1, hi: 0 });
            q.rect(1, -14, 1, 1, INK);
        });
    });
    // Right: the planets, going round their lamp; quicker, the more there is in the song.
    c.live.push((p, m) => {
        const x = 498;
        const cy = -221;
        p.rect(x, ROOF + 7, 1, cy - ROOF - 7, t(hex('#8a94a8')));
        glowAt(p, x, cy, 26, 22, [255, 206, 110], (late ? 0.6 : 0.34) + 0.3 * (m.on ? m.energy : 0));
        const round2 = [[14, 1.3, 2, '#b0a090'], [24, 0.9, 3, '#4a90d8'], [36, 0.62, 2.4, '#d8603c'], [50, 0.34, 5, '#d8a878'], [66, 0.21, 4, '#e8d090']];
        const at = round2.map(([r, v, s, col], i) => {
            const a = m.clock * v * 0.5 + m.ran.energy * v * 1.6 + i * 1.9;
            return { x: x + cos(a) * r, y: cy + sin(a) * r * 0.2 + i, z: sin(a), s, col, i };
        });
        for (const q of at)
            p.line(x, cy + q.i, q.x, q.y, t(hex('#8a94a8')), 0.7);
        for (const q of [...at, { x, y: cy, z: 0, s: 6, col: '#ffd060', i: 9 }].sort((a, b) => a.z - b.z))
            sprite(p, q.x, q.y, [12, 12, 12], (z) => {
                paint(z, ell(0, 0, q.s), q.i === 9 ? ramp('#ffdc80') : ramp(t(hex(q.col))), { sh: q.s > 3 ? 2 : 1, hi: 1, line: false });
                if (q.i === 4)
                    for (let i = -8; i <= 8; i++)
                        if (abs(i) > 3)
                            z.set(i, i * 0.2, t(hex('#f4e8c0')));
            });
    });
    c.live.push((p) => {
        // The clock tells the hour it is in here.
        // (Half past four to half past seven, and the night between.)
        const at = c.now.kind === 'sun' ? 12 - c.now.lean * 7.5 : 24 - c.now.lean * 4.5;
        for (const [turn, long] of [[at / 12, 11], [mod(at, 1), 17]])
            p.line(468, -88, 468 + sin(turn * 2 * PI) * long, -88 - cos(turn * 2 * PI) * long, INK);
    });
    // A pendulum, hung from the roof, that shows the world going round; far over to the right.
    const PIT = { x: 664, y: 244 };
    for (let j = -9; j <= 9; j++)
        for (let i = -44; i <= 44; i++) {
            const d = hypot(i / 44, j / 9);
            if (d <= 1)
                fg.set(PIT.x + i, PIT.y + j, d > 0.93 ? hex('#d8b060') : d > 0.86 ? hex('#8a6a34') : tone(tones('#28304c', '#38446a', '#4a5a88'), 0.5 + (mod(atan2(j / 9, i / 44) * 6, 1) < 0.1 ? 0.4 : 0) - (1 - d) * 0.2, PIT.x + i, PIT.y + j));
        }
    c.live.push((p, m) => {
        const a = sin(m.clock * 0.95) * 0.074;
        const [bx, by] = [PIT.x + sin(a) * 470, ROOF + cos(a) * 470 + 4];
        for (let i = 0; i < 24; i++) {
            const e = (i / 24) * 2 * PI;
            const down = i % 12 < 3;
            p.rect(PIT.x + cos(e) * 38, PIT.y + sin(e) * 7 - (down ? 0 : 3), down ? 3 : 1, down ? 1 : 4, t(hex('#f4d890')));
        }
        p.line(PIT.x, ROOF, bx, by - 9, t([190, 196, 206]), 0.8);
        shadow(p, round(bx), PIT.y + 2, 7, 0.3);
        sprite(p, bx, by - 4, [10, 12, 12], (z) => {
            paint(z, ell(0, 0, 7), ramp(t(hex('#dca842'))), { sh: 3, hi: 2 });
            z.rect(0, 7, 1, 4, t(hex('#8a6a34')));
        });
        if (m.on)
            glowAt(p, bx, by, 22, 18, [255, 210, 120], 0.4 * m.bass);
    });
    // --- a little wooden one, to crank ----------------------------------------------------------------------------
    const DESK = { x: 470, y: 240, w: 66 };
    paint(fg, box(DESK.x, DESK.y, DESK.w, 4), ramp('#c89a68'), { sh: 1, hi: 1 });
    for (const x of [DESK.x + 3, DESK.x + DESK.w - 6])
        paint(fg, box(x, DESK.y + 4, 3, 20), ramp('#8a6444'), { sh: 1, hi: 0 });
    fg.rect(DESK.x + 4, DESK.y + 16, DESK.w - 8, 2, hex('#7a583c'));
    const PINE = ramp('#e8c088');
    const slats = Array.from({ length: 4 }, (_, i) => (i % 2 ? [[DESK.x + 28, 219 + i * 5], [DESK.x + 56, 222 + i * 5]] : [[DESK.x + 56, 219 + i * 5], [DESK.x + 28, 222 + i * 5]]));
    for (const x of [DESK.x + 26, DESK.x + 58])
        fg.rect(x, 216, 2, 24, PINE[1]);
    for (const [a, b] of slats)
        for (const e of [0, 1])
            fg.line(a[0], a[1] + e, b[0], b[1] + e, PINE[e ? 1 : 3]);
    fg.rect(DESK.x + 6, 237, 54, 3, PINE[1]);
    c.touch.push({ id: 'crank', kind: 'poke', x: DESK.x - 2, y: 212, w: DESK.w + 2, h: 30 });
    c.live.push((p, m) => {
        const s = m.since('crank');
        const going = s < 6;
        const a = going ? 9 * (1 - (1 - s / 6) ** 2) * 2 : 0;
        const [x, y] = [DESK.x + 15, 226];
        const cols = dye(PINE, c.ambient.map((v) => min(255, v * 1.2)));
        for (let j = -11; j <= 11; j++)
            for (let i = -11; i <= 11; i++) {
                const r = hypot(i, j);
                const q = atan2(j, i) + a;
                if (r > 11 || (r > 9 && mod((q / (2 * PI)) * 16, 1) > 0.5) || (r > 3 && r < 7 && mod((q / (2 * PI)) * 4, 1) > 0.3))
                    continue;
                p.set(x + i, y + j, cols[r > 9 ? 1 : r > 8 || r < 3 ? 0 : i + j < 0 ? 3 : 2]);
            }
        p.line(x, y, x + cos(a) * 7, y + sin(a) * 7, t(hex('#8a3a34')));
        p.rect(x + cos(a) * 7 - 1, y + sin(a) * 7 - 1, 3, 3, t(hex('#d8483f')));
        for (let n = 0; n < 5; n++) {
            const u = going ? mod(s * 0.42 + n / 5, 1) * 4.999 : 0;
            const [f, g] = slats[min(3, floor(u))] ?? slats[0];
            const v = u - floor(u);
            const [bx, by] = !going ? [DESK.x + 32 + n * 5, 235] : u >= 4 ? [DESK.x + 56 - v * 41, 235 - (v > 0.8 ? (v - 0.8) * 60 : 0)] : [f[0] + (g[0] - f[0]) * v, f[1] + (g[1] - f[1]) * v - 2];
            sprite(p, bx, by, [4, 4, 4], (q, i, j) => {
                q.rect(i - 1, j - 1, 3, 3, t(KIDS[n]));
                q.set(i - 1, j - 1, [255, 255, 255]);
            });
        }
        if (going)
            glowAt(p, x + 20, y, 44, 24, [255, 214, 150], 0.4 * (1 - s / 6));
    });
    // A wishing well, the kind that a coin goes round and round in.
    const WELL = { x: 578, y: 240 };
    shadow(fg, WELL.x, 266, 17, 0.3);
    paint(fg, poly([[WELL.x - 7, 250], [WELL.x + 7, 250], [WELL.x + 11, 266], [WELL.x - 11, 266]]), ramp('#3a5aa0'), { sh: 3, hi: 1 });
    const GOLD = ramp('#f0b83a');
    for (let j = 0; j < 12; j++)
        for (let i = -21 + j * 1.2; i <= 21 - j * 1.2; i++)
            fg.set(WELL.x + i, WELL.y + j, tone([GOLD[0], GOLD[1], GOLD[2]], 0.75 - (i / 21) * 0.3 - j * 0.03, round(WELL.x + i), WELL.y + j));
    for (let j = -7; j <= 7; j++)
        for (let i = -22; i <= 22; i++) {
            const d = hypot(i / 22.4, j / 7.4);
            if (d <= 1)
                fg.set(WELL.x + i, WELL.y + j, d > 0.92 ? GOLD[4] : hypot(i / 3, (j - 1) / 1.6) < 1 ? INK : tone([GOLD[1], GOLD[2], GOLD[3]], 0.3 + d * 0.5 + (j / 7) * 0.24, WELL.x + i, WELL.y + j));
        }
    c.touch.push({ id: 'well', kind: 'poke', x: WELL.x - 22, y: WELL.y - 10, w: 44, h: 36 });
    c.live.push((p, m) => {
        // Down the slot, round, and round quicker, and gone.
        const s = m.since('well');
        if (s > 6)
            return;
        const u = s / 6;
        const out = (1 - u) ** 0.6;
        const a = PI + 2 * PI * 9 * (0.3 * u + 0.7 * u ** 3);
        const [x, y] = [WELL.x + cos(a) * 18 * out, WELL.y + sin(a) * 5.4 * out + (1 - out) * 1.5];
        sprite(p, x, y, [4, 6, 4], (q, i, j) => {
            q.rect(i - 1, j - 3, 3, 4, t([236, 226, 200]));
            q.rect(i, j - 2, 1, 2, t([190, 160, 90]));
        });
        glowAt(p, x, y - 1, 10, 8, [255, 240, 170], 0.7);
        glowAt(p, WELL.x, WELL.y, 34, 16, [255, 220, 120], 0.3 + 0.2 * sin(a));
    });
    // --- the sign by the stairs ------------------------------------------------------------------------------------
    const SIGN = { x: 58, y: 238 };
    const stays = c.is('sign') === late;
    shadow(fg, SIGN.x, 262, 9, 0.3);
    fg.rect(SIGN.x - 1, SIGN.y, 2, 24, hex('#54505c'));
    fg.rect(SIGN.x - 6, 261, 12, 2, hex('#3c3844'));
    c.touch.push({ id: 'sign', kind: 'flip', x: SIGN.x - 19, y: SIGN.y - 14, w: 38, h: 26 });
    c.live.push((p, m) => {
        // (It goes round on its post.)
        const s = min(1, m.since('sign') / 0.6);
        const wide = max(1, round(18 * abs(cos((1 - s) * PI))));
        const after = s >= 0.5 ? stays : !stays;
        const back = after ? hex('#2c3a78') : hex('#e8e0cc');
        p.rect(SIGN.x - wide, SIGN.y - 12, wide * 2, 21, t(hex('#54505c')));
        p.rect(SIGN.x - wide + 1, SIGN.y - 11, max(0, wide * 2 - 2), 19, t(back));
        if (wide < 16)
            return;
        const ink = after ? t([255, 224, 140]) : t(hex('#b03a34'));
        p.text(SIGN.x - (after ? 9 : 11), SIGN.y - 8, after ? 'SLEEP' : 'PLEASE', ink);
        p.text(SIGN.x - (after ? 10 : 9), SIGN.y, after ? 'OVER!' : 'STARE', ink);
    });
    // --- who's here -------------------------------------------------------------------------------------------------
    /** Whoever's got their back to us, each way they lean: drawn once. */
    const backs = new Map();
    const back = (p, x, y, s, i, m, o = {}) => {
        const lean = m.on && mod(m.near + i, 2) ? 1 : 0;
        const key = `${s}|${i}|${lean}|${o.pack}|${o.coat}`;
        let q = backs.get(key);
        if (!q) {
            q = Object.assign(new Px(24, 46), { glass: true, ox: 12, oy: 40 });
            onlooker(q, 0, 0, s, { coat: t(o.coat ?? KIDS[i % 8]), legs: t(hex(['#3a4668', '#4a3f3a', '#5a5470'][i % 3])), hair: t(HAIR[(i * 5) % 6]), pack: o.pack ? t(KIDS[(i + 3) % 8]) : undefined }, lean, c.figure.rim.col);
            backs.set(key, q);
        }
        p.blit(q, x - 12, y - 40);
    };
    /** The galleries' rails go in front of whoever's up there: drawn once, all of them. */
    const RAIL2 = dye(tones('#8c6a4a', '#c89a68', '#f0cc98'), c.figure.ambient);
    const rails = spans.map(([a, b]) => {
        const q = Object.assign(new Px(max(1, ceil(b - a)), 14), { glass: true });
        for (let i = 0; i < q.w; i++) {
            const x = a + i;
            if (x > CAR.x - 6 && x < CAR.x + CAR.w + 6)
                continue;
            q.rect(i, 0, 1, 2, RAIL2[1]);
            q.set(i, 0, RAIL2[2]);
            for (let j = 2; j < 13; j++)
                if (mod(x + j, 17) < 2)
                    q.set(i, j, [200, 226, 232], 0.4);
            if (mod(x + 400, 24) === 0)
                q.rect(i, 2, 1, 11, RAIL2[0]);
        }
        return q;
    });
    c.live.push((p, m) => {
        // Up on the landing, for the top of it.
        const amp = m.on ? m.energy : 0;
        const who = [[-52, { top: '#d8a03a', hair: '#2b2028', skin: '#8d5636', arms: 'fold' }], [-72, { top: '#8a5ab0', hair: '#d8b060', hairStyle: 'long' }]];
        if (time === 'day')
            who.push([-100, { top: '#4fa86a', hair: '#7a4a2c', arms: 'one' }]);
        if (night)
            who.length = 0;
        for (const [x, l] of who)
            extra(p, x, LAND, l, m.t + (x & 1), amp, m.pace, 0.5);
        if (night)
            extra(p, -58, LAND, { ...KEEPER, arms: 'fold' }, m.t, amp * 0.6, m.pace, 0.5);
        rail(p);
        // And higher up, as near to the glass as they can get.
        const up = [
            [40, 0, { top: '#c8483f', hair: '#4a2f22', arms: 'fold' }], [14, 0, { top: '#e8e2f0', hair: '#2b2333', skin: '#b97a52', hairStyle: 'bun' }], [450, 0, { top: '#5f9a6a', hair: '#e0bd6a', arms: 'one' }], [492, 0, { top: '#2f3a5a', hair: '#a3a3ab' }],
            [-46, 0, { top: '#e2844a', hair: '#2b2333', skin: '#5e3a26' }], [20, 1, { top: '#4f86b8', hair: '#c8662c', arms: 'glass' }], [468, 1, { top: '#7a4f8f', hair: '#4a2f22', skin: '#d9a07a', arms: 'glass' }], [-92, 1, { top: '#e0b04a', hair: '#2b2333' }], [560, 1, { top: '#c8483f', hair: '#e0bd6a', hairStyle: 'long' }], [640, 0, { top: '#4f86b8', hair: '#2b2333' }],
        ];
        const some = { dawn: [2, 5], day: up.map((_, i) => i), dusk: [0, 1, 3, 5, 6], night: [1, 6] }[time];
        for (const i of some)
            extra(p, up[i][0], GALLERIES[up[i][1]], up[i][2], m.t + i, amp, m.pace, 0.5);
        for (const y of GALLERIES)
            for (const [k, [a]] of spans.entries())
                p.blit(rails[k], a, y - 13);
    });
    const bag = (p, x, y, i, d) => {
        shadow(p, x + d * 16, y, 21, 0.3);
        sleeper(p, x, y, d, KIDS[i % 8], i, t);
    };
    const roll = (p, x, y, i) => {
        shadow(p, x, y, 8, 0.28);
        const r = ramp(t(KIDS[i % 8]));
        paint(p, box(x - 7, y - 8, 14, 8), r, { sh: 2, hi: 1 });
        paint(p, ell(x - 7, y - 4, 2, 4), r, { sh: 1, hi: 1 });
        p.rect(x - 2, y - 8, 1, 8, r[0]);
        p.rect(x + 4, y - 8, 1, 8, r[0]);
    };
    const lantern = (p, x, y, m, i) => {
        p.rect(x - 2, y - 6, 5, 6, t(hex('#5a6470')));
        p.rect(x - 1, y - 5, 3, 4, [255, 232, 160]);
        p.rect(x, y - 8, 1, 2, t(hex('#5a6470')));
        glowAt(p, x, y - 4, 24, 15, [255, 196, 100], 0.4 + 0.24 * (m.on ? m.mids : 0) + 0.04 * sin(m.clock * 3 + i));
    };
    // (What lies still is painted once.)
    c.emit.push((p) => {
        if (time === 'dawn') {
            for (const [x, y, i] of [[92, 268, 0], [108, 272, 3], [372, 268, 1], [388, 272, 6], [404, 268, 4]])
                roll(p, x, y, i);
            bag(p, 424, 280, 7, 1);
        }
        if (time === 'dusk') {
            roll(p, 112, 268, 4);
            roll(p, 360, 270, 1);
        }
        if (time === 'night') {
            bag(p, 96, 262, 0, -1);
            bag(p, 78, 276, 3, 1);
            bag(p, 386, 262, 1, 1);
            bag(p, 412, 277, 4, -1);
            bag(p, 440, 266, 5, 1);
        }
    });
    c.live.push((p, m) => {
        const amp = m.on ? m.energy : 0;
        if (time === 'dawn') {
            // Up early: bags rolled, one still at it, and the keeper with an oil can.
            back(p, 128, 262, 24, 2, m, { pack: true });
            back(p, 352, 262, 23, 5, m, { pack: true });
            extra(p, 76, 272, { top: '#4fa86a', hair: '#7a4a2c', arms: 'up' }, m.t, amp, m.pace, 0.5);
            extra(p, 420, 262, { top: '#e8e6ee', hair: '#2b2028', skin: '#8d5636', arms: 'glass' }, m.t + 1, amp, m.pace, 0.62);
            // (On a step, so as to reach.)
            p.rect(156, 252, 18, 3, t(hex('#c8a05c')));
            p.rect(158, 255, 2, 8, t(hex('#8a6444')));
            p.rect(170, 255, 2, 8, t(hex('#8a6444')));
            extra(p, 165, 252, { ...KEEPER, arms: 'one' }, m.t, 0.1 + amp * 0.4, m.pace, 0.62);
            p.rect(173, 222, 5, 3, t(hex('#d8483f')));
            p.line(178, 222, 182, 219, t(hex('#d8dce4')));
        }
        else if (time === 'day') {
            // A whole class, as near as they can get.
            for (const [x, y, s, i] of [[98, 260, 23, 0], [114, 257, 24, 1], [133, 261, 22, 2], [151, 258, 25, 3], [330, 259, 23, 4], [347, 261, 25, 6], [366, 257, 22, 7], [384, 261, 24, 5]])
                back(p, x, y, s, i, m, { pack: i % 3 === 0 });
            back(p, 78, 268, 33, 1, m, { coat: hex('#c8b48a') });
            extra(p, 408, 268, { top: '#2f6fae', hair: '#b85a2c', arms: 'one', hairStyle: 'bun' }, m.t, amp, m.pace, 0.62);
            extra(p, 548, 266, { top: '#d8483f', hair: '#4a2f22', skin: '#c98f68' }, m.t + 1, amp, m.pace, 0.5);
        }
        else if (time === 'dusk') {
            // They're let in as everybody else goes home.
            for (const [x, y, s, i] of [[384, 264, 24, 2], [402, 268, 23, 0], [421, 264, 25, 5], [440, 269, 24, 7]])
                back(p, x, y, s, i, m, { pack: true });
            back(p, 130, 260, 23, 4, m, { pack: true });
            back(p, 88, 266, 33, 0, m, { coat: hex('#5a4a5a') });
            back(p, 101, 268, 31, 2, m, { coat: hex('#8a3a44') });
            extra(p, 462, 270, { ...KEEPER, arms: 'mop' }, m.t, amp, m.pace, 0.62);
        }
        else {
            // Nobody's asleep but one.
            back(p, 140, 262, 20, 2, m);
            back(p, 346, 262, 20, 7, m);
            lantern(p, 122, 266, m, 0);
            lantern(p, 366, 268, m, 2);
            // A torch, on whatever ball it can keep up with.
            // (On the blue one: a moment behind, and taking the corners wide.)
            let [ax, ay] = [0, 0];
            for (let q = 0; q < 5; q++) {
                const was = oneAt(HIGH, 0, m.roll - q * 0.45) ?? { x: 480, y: 0 };
                ax += was.x / 10;
                ay += was.y / 10;
            }
            const [x0, y0] = [349, 248];
            const l = hypot(ax - x0, ay - y0);
            const [dx, dy] = [(ax - x0) / l, (ay - y0) / l];
            for (let y = floor(min(ay, y0) - 6); y <= y0; y++) {
                // (Only as far to either side as it reaches at that height.)
                const mid = x0 + (dx / min(-0.2, dy)) * (y - y0);
                const wide = (2 + (l + 10) * 0.035) / max(0.2, -dy);
                for (let x = floor(mid - wide); x <= mid + wide; x++) {
                    const on = (x - x0) * dx + (y - y0) * dy;
                    if (on < 5 || on > l + 10)
                        continue;
                    const off = abs((x - x0) * dy - (y - y0) * dx) / (1.4 + on * 0.035);
                    if (off < 1)
                        screen(p, x, y, [255, 246, 200], 0.2 * (1 - off * off) * (on > l ? 1 - (on - l) / 10 : 1));
                }
            }
            glowAt(p, ax, ay, 18, 16, [255, 246, 200], 0.35);
        }
    });
    // --- close to us: a handrail, somebody's coat over it, and a fern ----------------------------------------------------
    const { l, r } = c.edge;
    const near = c.close;
    paint(near, box(round(l), 250, 104, 6), ramp('#c89a5c'), { sh: 2, hi: 1 });
    for (const x of [22, 62, 98])
        paint(near, box(round(l + x), 256, 5, B - 256), ramp('#6c7484'), { sh: 2, hi: 1 });
    for (let y = 258; y < min(B, 330); y++)
        for (let x = l; x < l + 100; x++)
            if (mod(x + y * 2, 31) < 3)
                near.set(x, y, [180, 206, 214], 0.3);
    paint(near, poly([[l + 48, 247], [l + 78, 247], [l + 84, 292], [l + 42, 290]]), ramp('#8a3a44'), { sh: 4, hi: 1 });
    near.line(l + 62, 252, l + 60, 288, ramp('#8a3a44')[0]);
    const FERN = ramp('#4a8a50');
    paint(near, poly([[r - 78, 282], [r - 22, 282], [r - 30, B], [r - 70, B]]), ramp('#8a7a70'), { sh: 5, hi: 1 });
    for (let q = 0; q < 17; q++) {
        const a = -PI * (0.06 + 0.88 * (q / 16));
        const long = 34 + speck(q, 1, 421) * 20;
        for (let s = 0; s < long; s++) {
            const u = s / long;
            const [x, y] = [r - 50 + cos(a) * s * 0.92, 284 + sin(a) * s + u * u * 26];
            const w = 4.6 * sin(min(1, u * 1.1 + 0.08) * PI);
            near.set(x, y, FERN[1]);
            if (s % 2)
                for (let j = 1; j < w; j++)
                    for (const e of [-1, 1])
                        near.set(x - sin(a) * j * e * 0.9 + cos(a) * j * 0.6, y + cos(a) * j * e * 0.9 + sin(a) * j * 0.6, FERN[q % 3 ? 2 : 3]);
        }
    }
}
/** What the sun throws through them: where, how wide, what colour. */
const PATCHES = [
    [92, 34, [255, 120, 50]],
    [150, 20, [255, 210, 70]],
    [214, 26, [255, 90, 60]],
    [292, 24, [255, 130, 60]],
    [340, 36, [255, 120, 50]],
    [396, 18, [120, 190, 255]],
];
/** Somebody who's been here longer than anybody. */
const TREX = [
    '...................ooooooo..',
    '..................ooxooooooo',
    '..................oooooooooo',
    '.................xooooo.x.x.',
    '................ox.oooooooo.',
    '...............ox...........',
    '.............oox............',
    '..........ooooxo............',
    '........ooxoxoxo............',
    '......ooxoxoxoxooo..........',
    '.....ooxoxoxoxo...o.........',
    '....oo.ooxoxox..............',
    '...oo...ooox................',
    '..oo....oooo................',
    '.oo.....oo.oo...............',
    'oo.......oo.oo..............',
    'o.........o..o..............',
    '.........oo.oo..............',
    '.........o...o..............',
    '.........ooo.ooo............',
];
