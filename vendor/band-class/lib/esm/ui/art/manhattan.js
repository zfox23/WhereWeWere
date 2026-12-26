/**
 * Band Class art — Lower Manhattan as it's seen from Downtown Brooklyn, tower
 * by tower, after the user's photographs: each one where it is in them, as
 * wide, as tall and of the same stuff. Also what paints them: walls with
 * windows in them (`City`), and what keeps account of the windows, so that
 * they can be played, and go out as it gets late.
 *
 * Where anything is: a photograph's px (at 2000 across) times 0.24, less 22 going down.
 */
import { hex, mix } from '../pixel';
import { bayer, noise, rough, speck, tone } from './canvas';
import { along, dye, tones } from './land';
const { abs, floor, max, min, round, sin } = Math;
const clamp01 = (v) => max(0, min(1, v));
// What they're made of, by plain daylight.
export const STONE = tones('#6f675f', '#91877c', '#b0a496', '#cdc0af', '#e8decd');
export const WHITE = tones('#80848e', '#a3a6ad', '#c2c4c8', '#dcdcdc', '#f2f1ee');
export const GREY = tones('#4e525c', '#6a6e77', '#878b92', '#a5a9ad', '#c4c7c9');
export const BROWN = tones('#33242a', '#4b3438', '#654846', '#805c56', '#9d766c');
export const BLACK = tones('#10131c', '#191d29', '#252a38', '#343a4a', '#4a5162');
export const TEAL = tones('#0f343e', '#184a52', '#266468', '#3e807f', '#66a29c');
export const BLUE = tones('#2c4664', '#3f6084', '#587ca2', '#7a9ec0', '#a4c0da');
export const BRICK = tones('#331a1c', '#4a2626', '#653531', '#80463c', '#9e5c4b');
export const SAND = tones('#625540', '#847354', '#a59069', '#c2ae84', '#dccca6');
export const YELLOW = tones('#3a3a40', '#8a7430', '#c49c34', '#e2bc48', '#f4d870');
export const VERDE = tones('#1c5a50', '#2a7a68', '#40987e', '#68b898', '#9cd8ba');
const rgb = (a, b) => [hex(a), hex(b)];
export const LIT = {
    dawn: { amb: [176, 150, 176], haze: hex('#8c84ae'), glass: rgb('#7d80b4', '#4f5688'), gold: rgb('#f6cdb8', '#f4a02c'), on: 0.34 },
    day: { amb: [250, 250, 252], haze: hex('#a8c8e4'), glass: rgb('#83aed8', '#4a74a6'), gold: rgb('#a4c9ea', '#5f8cbc'), on: 0 },
    dusk: { amb: [86, 102, 170], haze: hex('#5a62ac'), glass: rgb('#5274bc', '#223a7a'), gold: rgb('#6484cc', '#284284'), on: 0.88 },
    night: { amb: [58, 64, 118], haze: hex('#2c2c5e'), glass: rgb('#26356e', '#141c46'), gold: rgb('#2a3a76', '#161e4a'), on: 1 },
};
const WARM = tones('#e09a48', '#f4bc62', '#ffd684', '#ffe8b4');
const COOL = tones('#a8c0dc', '#c8d8e8', '#e6eef2', '#fbf8ea');
/** Buildings on one layer of the background, `far` into the haze. */
export class City {
    c;
    p;
    far;
    /** (Those that nothing stands in front of, once `light` has been.) */
    wins = [];
    sheets = [];
    /** The top of whatever's highest, at each x from `c.L`. */
    tops;
    lit;
    /** Which wall's at each pixel, and the one that's being built. */
    own;
    id = 0;
    constructor(c, p, far) {
        this.c = c;
        this.p = p;
        this.far = far;
        this.lit = LIT[c.time];
        this.tops = new Int16Array(c.R - c.L).fill(999);
        this.own = new Int32Array(p.w * p.h);
    }
    dyed(cols, far = this.far) {
        return dye(cols, this.lit.amb, this.lit.haze, far);
    }
    at(x, y) {
        const [i, j] = [round(x + this.p.ox), round(y + this.p.oy)];
        return i < 0 || j < 0 || i >= this.p.w || j >= this.p.h ? -1 : j * this.p.w + i;
    }
    /** Nothing's been built in front of that wall, here. */
    seen(of, x, y) {
        return this.own[this.at(x, y)] === of;
    }
    put(x, y, col) {
        this.p.set(x, y, col);
        const o = this.at(x, y);
        if (o >= 0)
            this.own[o] = this.id;
        const i = round(x) - this.c.L;
        if (i >= 0 && i < this.tops.length && y < this.tops[i])
            this.tops[i] = round(y);
    }
    /** One wall of a building. */
    face(f) {
        this.id++;
        const { lit } = this;
        const walls = this.dyed(f.wall);
        const [px, py, wx, wy] = [f.px ?? 2, f.py ?? 3, f.wx ?? 1, f.wy ?? 2];
        const cap = f.cap ?? 2;
        const v0 = f.v ?? 0.6;
        const sheen = f.glass ? (f.glass === 'gold' ? lit.gold : lit.glass) : null;
        const dim = this.dyed([mix(f.wall[0], hex('#1c2434'), 0.5)])[0];
        const share = (f.lit ?? 0.5) * lit.on;
        const [X0, X1, Y0, Y1] = [round(f.x0), round(f.x1), round(f.top), round(f.base)];
        for (let y = Y0; y < Y1; y++) {
            const j = y - Y0;
            const cut = f.inset ? round(f.inset(y)) : 0;
            const w = clamp01(j / 100);
            for (let x = X0 + cut; x < X1 - cut; x++) {
                const i = x - X0;
                const edge = x === X0 + cut || x === X1 - cut - 1;
                let col = tone(walls, v0 + (rough(x / 6, y / 9, f.seed, 2) - 0.5) * 0.22 + (j === 0 ? 0.25 : 0) - w * 0.08, x, y);
                if (sheen && j >= cap) {
                    // The sky in it: paler up high; other buildings lower down; and the joins between panes.
                    const at = clamp01((j / max(20, Y1 - Y0)) * 1.05 + (rough(x / 5, y / 13, f.seed + 3, 2) - 0.5) * 0.5);
                    col = mix(mix(sheen[0], sheen[1], at), walls[2], 0.16);
                    if (i % 4 === 0)
                        col = mix(col, walls[0], 0.2);
                    if (j % 3 === 0)
                        col = mix(col, walls[0], 0.26);
                }
                const window = j >= cap && !edge && i % px < wx && (j - cap) % py < wy && y < Y1 - 1;
                if (window) {
                    if (!sheen)
                        col = mix(col, dim, 0.62);
                    const [ci, cj] = [floor(i / px), floor((j - cap) / py)];
                    const q = f.how === 'home'
                        ? speck(ci, cj, f.seed)
                        // A floor at a time, and most of the way along it.
                        : 0.35 * speck(1, cj, f.seed + 1) + 0.75 * noise(ci / 3.2, cj * 5.3, f.seed + 2) + 0.12 * (speck(ci, cj, f.seed) - 0.5);
                    if (q < share && i % px === 0 && (j - cap) % py === 0) {
                        const b = speck(ci, cj, f.seed + 5);
                        const on = (speck(ci + 3, cj, f.seed + 6) < (f.cool ?? 0.25) ? COOL : WARM)[min(3, floor(b * 4))];
                        const bright = f.how === 'home' ? 0.55 + 0.45 * b : 0.5 + 0.36 * b;
                        this.wins.push({ x, y, w: min(wx, X1 - 1 - cut - x), h: min(wy, Y1 - 1 - y), col: mix(col, on, bright * (1 - this.far * 0.5)), off: col, q: speck(ci, cj, f.seed + 7), of: this.id });
                    }
                }
                this.put(x, y, col);
            }
        }
        if (sheen)
            this.sheets.push({ x0: X0, x1: X1, top: Y0 + cap, base: Y1, gold: f.glass === 'gold', of: this.id });
        return this;
    }
    /** Windows go in last: light spills over the edges of whatever's next to them. */
    light() {
        this.wins = this.wins.filter((w) => this.seen(w.of, w.x, w.y) && this.seen(w.of, w.x + w.w - 1, w.y + w.h - 1));
        for (const w of this.wins)
            this.p.rect(w.x, w.y, w.w, w.h, w.col);
    }
    /** Floodlight on what's just been built: the last `n` walls of it, between two heights. */
    flood(n, y0, y1, col, a) {
        if (this.c.time !== 'dusk' && this.c.time !== 'night')
            return this;
        for (let y = y0; y < y1; y++)
            for (let x = this.c.L; x < this.c.R; x++) {
                const was = this.p.get(x + this.p.ox, y + this.p.oy);
                if (!was || this.own[this.at(x, y)] <= this.id - n)
                    continue;
                // (What's light by day is lightest now.)
                const k = 0.55 + 0.45 * min(1, (was[0] + was[1] + was[2]) / 330);
                this.p.set(x, y, [col[0] * k, col[1] * k, col[2] * k], a);
            }
        return this;
    }
    /** A roof that comes to a point (or, with `flat`, to a ridge that wide). */
    peak(x0, x1, top, base, cols, flat = 0, v = 0.55) {
        this.id++;
        const walls = this.dyed(cols);
        const mid = (x0 + x1) / 2;
        for (let y = round(top); y < base; y++) {
            const half = flat / 2 + ((x1 - x0 - flat) / 2) * ((y - top + 0.6) / (base - top));
            for (let x = round(mid - half); x < mid + half; x++)
                this.put(x, y, tone(walls, v + ((mid - x) / max(1, half)) * 0.22 + (y % 3 === 0 ? -0.12 : 0.04), x, y));
        }
        return this;
    }
    /** A mast. */
    mast(x, top, base, col = GREY, w = 1) {
        const [a, b] = [this.dyed(col)[2], this.dyed(col)[1]];
        for (let y = round(top); y < base; y++)
            for (let i = 0; i < w; i++)
                this.put(x + i, y, i ? b : a);
        return this;
    }
    /** A plain box: tanks, plant, whatever's on a roof. */
    box(x, y, w, h, cols, v = 0.5) {
        this.id++;
        const walls = this.dyed(cols);
        for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++)
                this.put(x + i, y + j, tone(walls, v + (j === 0 ? 0.25 : 0) + (i === 0 ? 0.1 : i === round(w) - 1 ? -0.15 : 0), round(x + i), round(y + j)));
        return this;
    }
}
/** One World Trade Center: from its left to its right, its roof, and the tip of its mast. */
export const ONE = { x0: 218, x1: 236, roof: 51, tip: 16, foot: 150 };
/** Lights to keep planes off, on whatever's tall: the red ones, and white lanterns. */
export const BEACONS = [[227, 15], [168, 80], [179, 80], [193, 70], [205, 70], [151, 84], [56, 91], [240, 94], [247, 94], [287, 84], [294, 84], [303, 83], [314, 83], [454, 97], [404, 114], [37, 106], [253, 105], [444, 115]];
export const LANTERNS = [[110, 82], [126, 84]];
/** The far shore's own land, over the Hudson: ridges of New Jersey, and a few towers of it. */
export function jersey(c) {
    const { bg, L, R, time } = c;
    const lit = LIT[time];
    const ridge = along([[-600, 132], [180, 134], [300, 134], [340, 131], [372, 129.5], [410, 131], [470, 130], [520, 131], [1000, 133]]);
    const [far, near, land] = {
        dawn: ['#8086b0', '#6d76a6', '#5a628f'], day: ['#93bcdc', '#7ea8c6', '#7c9fae'], dusk: ['#5a70b8', '#3f62ae', '#2c4684'], night: ['#22285a', '#1b2350', '#131a40'],
    }[time].map(hex);
    for (let x = L; x < R; x++) {
        const a = round(ridge(x) + 1.6 * noise(x / 21, 1, 11) + 0.7 * noise(x / 5, 1, 12));
        const b = round(138 + 1.2 * noise(x / 26, 1, 13));
        for (let y = a; y < 176; y++) {
            const g = rough(x / 9, y / 1.6, 14, 2) - 0.5;
            bg.set(x, y, y < b ? mix(far, near, clamp01((y - a) / 7)) : mix(mix(near, land, clamp01((y - b) / 9)), g > 0 ? lit.haze : [20, 30, 60], abs(g) * 0.5));
        }
        // Everything there is on it, from here only specks.
        for (let y = b + 2; y < 160; y++) {
            const s = speck(x, y, 15);
            if (time === 'day' ? s < 0.05 : s < 0.055 * lit.on + 0.006)
                bg.set(x, y, time === 'day' ? (s < 0.02 ? hex('#d8dcdc') : hex('#5f8a78')) : s < 0.012 ? hex('#ff8a5a') : hex('#ffd894'), time === 'day' ? 0.7 : 0.8);
        }
    }
    const city = new City(c, bg, 0.42);
    // The one with a twist in it, and its neighbours.
    city.face({ x0: 327, x1: 334, top: 135, base: 158, wall: BLUE, glass: true, lit: 0.7, cool: 0.8, seed: 21, cap: 1, inset: (y) => 0.6 + 0.6 * sin(y / 4) });
    city.face({ x0: 334, x1: 337, top: 144, base: 158, wall: BLUE, lit: 0.5, seed: 22 });
    for (let k = 0; k < 26; k++) {
        const x = [-190, 336, 545][k % 3] + speck(k, 1, 23) * 60;
        city.face({ x0: x, x1: x + 3 + speck(k, 2, 23) * 4, top: 146 - 5 * speck(k, 3, 23), base: 160, wall: GREY, lit: 0.4, how: 'home', seed: 24 + k });
    }
    city.light();
}
/** The towers at the back, behind the ones on the river. */
export function towers(c) {
    const city = new City(c, c.bg, { dawn: 0.2, day: 0.24, dusk: 0.2, night: 0.16 }[c.time]);
    const B = 178;
    const D = [BLACK, GREY, BROWN, STONE, BLUE, TEAL];
    // What only wide screens see, on either side.
    for (let k = 0, x = c.L; x < -76; k++) {
        const w = 9 + 12 * speck(k, 1, 31);
        city.face({ x0: x, x1: x + w, top: 168 - 60 * speck(k, 2, 31) ** 1.4 - 0.1 * (x + 225), base: B, wall: D[k % 6], glass: k % 6 > 3, lit: 0.5, seed: 500 + k * 9, how: k % 2 ? 'home' : 'office' });
        x += w;
    }
    for (let k = 0, x = 474; x < c.R; k++) {
        const w = 9 + 13 * speck(k, 1, 32);
        city.face({ x0: x, x1: x + w, top: 163 - 26 * speck(k, 2, 32) ** 2, base: B, wall: [STONE, BRICK, GREY, BROWN][k % 4], lit: 0.45, how: 'home', seed: 700 + k * 9 });
        x += w;
    }
    city
        // The foot of the island.
        .face({ x0: -90, x1: -75, top: 120, base: B, wall: WHITE, px: 3, wx: 2, py: 30, wy: 29, lit: 0.1, seed: 41 })
        .face({ x0: -78, x1: -63, top: 133, base: B, wall: BROWN, seed: 42, lit: 0.45 })
        .face({ x0: -62, x1: -24, top: 98, base: 196, wall: STONE, v: 0.72, px: 2, py: 3, wx: 1, wy: 2, lit: 0.42, seed: 43, cap: 5 })
        .face({ x0: -24, x1: -10, top: 126, base: B, wall: GREY, seed: 44, lit: 0.5 })
        .face({ x0: -14, x1: -2, top: 114, base: B, wall: BLUE, glass: 'gold', seed: 45, lit: 0.5, cap: 1 })
        .face({ x0: -4, x1: 6, top: 113, base: B, wall: BLACK, v: 0.5, seed: 46, lit: 0.6, cool: 0.6 })
        .face({ x0: 32, x1: 43, top: 107, base: B, wall: BLUE, v: 0.7, seed: 47, lit: 0.5, cool: 0.7, glass: true })
        .face({ x0: 10, x1: 34, top: 115, base: B, wall: BLUE, v: 0.4, px: 5, wx: 5, py: 3, wy: 1, seed: 48, lit: 0.72, cool: 0.5, cap: 3 })
        // Yellow and black, like a game of something.
        .face({ x0: 34, x1: 52, top: 124, base: B, wall: YELLOW, v: 0.62, px: 3, py: 4, wx: 2, wy: 2, seed: 49, lit: 0.5, how: 'home', cap: 3 })
        // 20 Exchange Place.
        .face({ x0: 52, x1: 64, top: 99, base: B, wall: STONE, v: 0.76, px: 2, py: 4, wy: 3, lit: 0.22, how: 'home', seed: 50, cap: 5 })
        .face({ x0: 54, x1: 62, top: 96, base: 100, wall: STONE, v: 0.8, lit: 0, seed: 51 })
        .flood(1, 96, 100, [255, 226, 150], 0.85)
        .box(56, 92, 3, 4, GREY).mast(57, 89, 92)
        .face({ x0: 62, x1: 85, top: 128, base: B, wall: BROWN, v: 0.52, px: 2, py: 3, seed: 52, lit: 0.4, how: 'home', cap: 3 })
        .box(72, 120, 7, 6, BLACK).box(64, 126, 18, 2, STONE)
        .face({ x0: 84, x1: 95, top: 134, base: B, wall: STONE, v: 0.5, seed: 53, lit: 0.4, how: 'home' })
        .face({ x0: 88, x1: 96, top: 107, base: B, wall: STONE, v: 0.62, px: 3, py: 4, wx: 1, wy: 2, seed: 54, lit: 0.62, how: 'home', cap: 3 })
        // 40 Wall Street, its green roof showing over the one in front.
        .face({ x0: 107, x1: 116, top: 98, base: 110, wall: STONE, v: 0.6, seed: 55, lit: 0.2 })
        .peak(107, 115, 85, 98, VERDE, 1).flood(1, 85, 98, [120, 236, 196], 0.45).mast(110, 78, 86, VERDE)
        // 60 Wall Street.
        .face({ x0: 95, x1: 116, top: 103, base: B, wall: BLUE, v: 0.5, px: 2, py: 3, wy: 2, seed: 56, lit: 0.62, cool: 0.6, cap: 3, glass: true })
        .peak(95, 117, 96, 104, BLACK, 12, 0.66)
        // 70 Pine Street.
        .face({ x0: 129, x1: 132, top: 89, base: B, wall: STONE, v: 0.42, seed: 57, lit: 0.2, how: 'home' })
        .face({ x0: 121, x1: 131, top: 97, base: B, wall: STONE, v: 0.62, px: 2, py: 4, wy: 3, seed: 58, lit: 0.26, how: 'home' })
        .face({ x0: 122, x1: 130, top: 91, base: 98, wall: STONE, v: 0.72, py: 4, wy: 3, seed: 59, lit: 0.3, how: 'home' })
        .peak(123, 129, 85, 91, STONE, 2, 0.8).flood(2, 85, 96, [255, 224, 160], 0.45).mast(126, 73, 85)
        // Green glass, dark at one side.
        .box(116, 111, 13, 7, BLACK)
        .face({ x0: 110, x1: 117, top: 118, base: B, wall: BLACK, glass: true, seed: 60, lit: 0.4, cap: 1 })
        .face({ x0: 116, x1: 129, top: 118, base: B, wall: TEAL, v: 0.6, seed: 61, lit: 0.5, cool: 0.5, px: 2, py: 3 })
        .face({ x0: 129, x1: 135, top: 119, base: B, wall: TEAL, v: 0.36, seed: 62, lit: 0.4 })
        .face({ x0: 134, x1: 144, top: 121, base: B, wall: STONE, v: 0.46, seed: 63, lit: 0.4, how: 'home' })
        .box(136, 117, 5, 4, STONE)
        // One with a grille round its top, and a thin glass one in front of it.
        .face({ x0: 143, x1: 159, top: 88, base: B, wall: GREY, v: 0.6, px: 4, wx: 3, py: 3, wy: 1, seed: 64, lit: 0.72, cool: 0.4, cap: 9 })
        .mast(150, 84, 88)
        .face({ x0: 144, x1: 152, top: 105, base: B, wall: BLUE, v: 0.6, glass: 'gold', seed: 65, lit: 0.5, cool: 0.6, cap: 1 })
        .face({ x0: 158, x1: 164, top: 105, base: B, wall: BLACK, v: 0.44, seed: 66, lit: 0.42 })
        .face({ x0: 162, x1: 168, top: 128, base: B, wall: STONE, v: 0.5, seed: 67, lit: 0.4, how: 'home' })
        // 4 World Trade Center, and black steel before it.
        .face({ x0: 165, x1: 183, top: 81, base: B, wall: BLUE, v: 0.8, glass: 'gold', seed: 68, lit: 0.58, cool: 0.75, cap: 1 })
        .face({ x0: 168, x1: 187, top: 101, base: B, wall: BLACK, v: 0.46, px: 3, wx: 2, py: 3, wy: 1, seed: 69, lit: 0.66, cool: 0.65, cap: 3 })
        .face({ x0: 166, x1: 187, top: 128, base: B, wall: STONE, v: 0.62, px: 3, py: 4, seed: 70, lit: 0.34, how: 'home' })
        .face({ x0: 169, x1: 174, top: 121, base: 130, wall: STONE, v: 0.7, seed: 71, lit: 0.3 })
        // 3 World Trade Center, with its crossed braces.
        .face({ x0: 189, x1: 194, top: 105, base: B, wall: BLUE, glass: 'gold', seed: 72, lit: 0.6, cap: 1 })
        .face({ x0: 206, x1: 211, top: 85, base: B, wall: BLUE, v: 0.4, glass: true, seed: 73, lit: 0.66, cap: 1 })
        .face({ x0: 192, x1: 207, top: 71, base: B, wall: BLUE, v: 0.75, glass: 'gold', seed: 74, lit: 0.72, cool: 0.45, cap: 5 });
    const steel = city.dyed(GREY)[1];
    for (let y = 86; y < 134; y++)
        city.p.set(208 + round(1.4 * (abs(((y - 86) % 12) - 6) / 3 - 1)), y, steel, 0.7);
    city
        .face({ x0: 189, x1: 201, top: 113, base: B, wall: BLACK, v: 0.4, seed: 75, lit: 0.2 })
        .face({ x0: 189, x1: 199, top: 117, base: B, wall: WHITE, v: 0.72, px: 2, py: 40, wy: 39, seed: 76, lit: 0 })
        .face({ x0: 210, x1: 218, top: 113, base: B, wall: BLUE, v: 0.6, seed: 77, lit: 0.56, cool: 0.5 })
        .peak(210, 218, 107, 114, VERDE, 1, 0.75);
    oneWorldTrade(city, B);
    city
        .face({ x0: 219, x1: 232, top: 117, base: B, wall: BLACK, v: 0.4, px: 3, wx: 1, seed: 79, lit: 0.12 })
        .face({ x0: 237, x1: 250, top: 95, base: B, wall: BLACK, v: 0.62, px: 2, py: 3, seed: 80, lit: 0.42, cap: 6 })
        .face({ x0: 263, x1: 267, top: 116, base: B, wall: BLUE, v: 0.6, px: 1, py: 2, wy: 1, seed: 81, lit: 0.9, cool: 0.2 })
        .face({ x0: 250, x1: 264, top: 106, base: B, wall: BLUE, v: 0.6, glass: true, seed: 82, lit: 0.85, cool: 0.35, cap: 4 })
        // Round City Hall: a cross-braced one, 30 Park Place, the Woolworth Building, and 8 Spruce Street all in ripples.
        .face({ x0: 271, x1: 280, top: 109, base: B, wall: STONE, v: 0.56, seed: 83, lit: 0.42, how: 'home' }).box(273, 107, 5, 2, STONE)
        .face({ x0: 279, x1: 291, top: 107, base: B, wall: BLACK, v: 0.52, seed: 84, lit: 0.3 })
        .face({ x0: 285, x1: 296, top: 85, base: B, wall: STONE, v: 0.72, px: 2, py: 4, wy: 2, seed: 85, lit: 0.5, how: 'home', cap: 5 }).flood(1, 85, 90, [255, 216, 120], 0.85)
        .face({ x0: 291, x1: 303, top: 124, base: B, wall: WHITE, v: 0.78, px: 2, py: 4, wy: 3, seed: 86, lit: 0.26, how: 'home' });
    const brace = city.dyed(GREY)[3];
    for (let y = 110; y < 146; y++)
        for (const e of [-1, 1])
            city.p.set(284 + round(e * 3 * (abs(((y - 110) % 12) - 6) / 3 - 1)), y, brace, 0.5);
    city
        .face({ x0: 293, x1: 301, top: 115, base: 126, wall: WHITE, v: 0.84, py: 5, wy: 4, seed: 87, lit: 0.4, how: 'home' })
        .face({ x0: 294, x1: 300, top: 107, base: 116, wall: WHITE, v: 0.86, py: 5, wy: 4, seed: 88, lit: 0.5, how: 'home', cap: 1 })
        .peak(294, 300, 98, 107, VERDE, 1, 0.7).mast(297, 95, 99, VERDE).flood(3, 95, 126, [255, 206, 84], 0.86)
        .face({ x0: 301, x1: 317, top: 116, base: B, wall: BLUE, v: 0.66, px: 2, py: 3, seed: 89, lit: 0.46, how: 'home', cool: 0.3 })
        .face({ x0: 301, x1: 316, top: 84, base: 118, wall: BLUE, v: 0.68, px: 2, py: 3, seed: 90, lit: 0.46, how: 'home', cool: 0.3, cap: 2 })
        .face({ x0: 317, x1: 324, top: 133, base: B, wall: BLACK, v: 0.6, seed: 91, lit: 0.4 }).box(319, 131, 4, 2, BLACK)
        // The far side of the bridge.
        .face({ x0: 356, x1: 363, top: 142, base: B, wall: BROWN, v: 0.6, seed: 92, lit: 0.4, how: 'home' })
        .face({ x0: 367, x1: 373, top: 141, base: B, wall: STONE, v: 0.6, seed: 93, lit: 0.36, how: 'home' })
        .face({ x0: 361, x1: 368, top: 137, base: B, wall: STONE, v: 0.68, px: 3, py: 3, seed: 94, lit: 0.42, how: 'home' }).box(363, 133, 3, 4, STONE)
        .face({ x0: 377, x1: 387, top: 152, base: B, wall: BLACK, seed: 95, lit: 0.1 })
        .face({ x0: 385, x1: 399, top: 139, base: B, wall: STONE, v: 0.76, px: 3, wx: 1, py: 4, wy: 2, seed: 96, lit: 0.3, how: 'home', cap: 3 }).box(384, 141, 15, 1, STONE, 0.9);
    // 375 Pearl Street: one blank wall, and a great window at each side of it.
    city
        .face({ x0: 427, x1: 433, top: 124, base: B, wall: BROWN, v: 0.4, seed: 97, lit: 0.3 })
        .face({ x0: 398, x1: 427, top: 118, base: B, wall: WHITE, v: 0.6, px: 2, py: 60, wy: 59, seed: 98, lit: 0, cap: 5 })
        .face({ x0: 400, x1: 413, top: 124, base: 149, wall: TEAL, v: 0.6, px: 2, py: 2, wy: 1, wx: 2, seed: 99, lit: 0.86, cool: 0.25, cap: 0, glass: true })
        .face({ x0: 422.6, x1: 427, top: 124, base: 149, wall: TEAL, v: 0.5, px: 2, py: 2, wy: 1, wx: 2, seed: 100, lit: 0.8, cool: 0.25, cap: 0, glass: true })
        .box(404, 115, 18, 3, WHITE, 0.6)
        .face({ x0: 413, x1: 423, top: 116, base: B, wall: STONE, v: 0.72, lit: 0, px: 99, wx: 0, seed: 101 });
    city
        .face({ x0: 432, x1: 441, top: 122, base: B, wall: BROWN, v: 0.66, px: 3, wx: 1, py: 50, wy: 49, seed: 102, lit: 0 });
    // 56 Leonard Street: glass boxes, no two in line; behind the Federal Building.
    for (const [k, [dx, w]] of [[0, 9], [2, 8], [-1, 9], [1, 9], [-1, 8], [1, 10], [0, 9]].entries())
        city.face({ x0: 450 + dx, x1: 450 + dx + w, top: 98 + k * 3, base: 101 + k * 3 + (k === 6 ? 10 : 0), wall: BLUE, v: 0.9 - (k % 2) * 0.35, px: 2, py: 3, wy: 1, wx: 2, seed: 103 + k, lit: 0.3, cap: 1, glass: k % 2 === 0 });
    city
        .face({ x0: 440, x1: 473, top: 116, base: B, wall: GREY, v: 0.5, px: 2, py: 2, wy: 1, seed: 112, lit: 0.28, cool: 0.6, cap: 5 })
        // The courthouse on Foley Square, with a gold roof.
        .face({ x0: 447, x1: 459, top: 138, base: B, wall: STONE, v: 0.76, px: 2, py: 4, wy: 2, seed: 113, lit: 0.24, how: 'home', cap: 2 })
        .face({ x0: 448, x1: 458, top: 129, base: 139, wall: STONE, v: 0.86, px: 2, py: 9, wy: 6, seed: 114, lit: 0.3, how: 'home', cap: 2 }).flood(1, 129, 139, [255, 206, 120], 0.55)
        .peak(448, 458, 118, 129, tones('#6a4a20', '#a07830', '#d0a448', '#eec868', '#fbe49a'), 1, 0.7).flood(1, 118, 129, [255, 168, 44], 0.95);
    city.light();
    return city;
}
/** Its eight long triangles: from here, one that points up, between two that point down. */
function oneWorldTrade(city, B) {
    const { lit, p } = city;
    city.id++;
    const { x0, x1, roof } = ONE;
    const mid = 227.5;
    const at = 0.72;
    const cols = city.dyed(BLUE, 0.1);
    for (let y = roof; y < B; y++) {
        const v = clamp01((y - roof) / 98);
        const half = 0.4 + 5.2 * v;
        for (let x = x0; x < x1; x++) {
            const inner = abs(x + 0.5 - mid) < half;
            const n = (rough(x / 4, y / 15, 78, 2) - 0.5) * 0.4;
            let col = inner ? mix(lit.gold[0], lit.gold[1], clamp01(v * at + n + 0.1)) : mix(lit.glass[0], lit.glass[1], clamp01(v * 0.8 + n + (x > mid ? 0.22 : 0.06)));
            if (!inner && abs(x + 0.5 - mid) < half + 1)
                col = mix(col, [236, 240, 255], 0.22);
            if ((y - roof) % 3 === 0)
                col = mix(col, cols[0], 0.2);
            if (y < roof + 8 && y > roof + 1 && x % 2)
                col = mix(col, cols[0], 0.22);
            city.put(x, y, mix(col, cols[2], 0.1));
            // Whole floors on, white, more of them near the top.
            const row = floor((y - roof) / 2);
            if ((y - roof) % 2 === 1 && x > x0 && x < x1 - 1) {
                const q = 0.4 * speck(1, row, 79) + 0.8 * noise(x / 4.2, row * 5.1, 80);
                if (q < 0.74 * lit.on * (y < roof + 26 ? 1.2 : 0.95)) {
                    const on = (speck(x, row, 81) < 0.72 ? COOL : WARM)[floor(speck(x, row, 82) * 4)];
                    city.wins.push({ x, y, w: 1, h: 1, col: mix(col, on, 0.5 + 0.35 * speck(x, row, 83)), off: col, q: speck(x, row, 84), of: city.id });
                }
            }
        }
    }
    city.sheets.push({ x0, x1, top: roof, base: B, gold: true, of: city.id });
    // The ring its aerials stand on, stays, and the mast, thinner as it goes.
    const iron = city.dyed(BLACK, 0.1);
    for (let x = x0 + 2; x < x1 - 2; x++) {
        city.put(x, roof - 1, iron[2]);
        city.put(x, roof - 3, iron[x % 2 ? 3 : 1]);
        if (x % 3 === 0)
            city.put(x, roof - 2, iron[1]);
    }
    for (let k = 0; k < 11; k++)
        for (const e of [-1, 1])
            p.set(mid - 0.5 + e * (5.5 - k * 0.5), roof - 4 - k, iron[2], 0.5);
    for (let y = ONE.tip; y < roof - 3; y++)
        for (let i = 0; i < (y > 36 ? 3 : y > 25 ? 2 : 1); i++)
            city.put(227 - (y > 36 ? 1 : 0) + i, y, iron[(y % 5 === 0 ? 1 : 3) - (i ? 1 : 0)]);
}
/** Those along the river, down to the highway; and that, and what's moored there. */
export function waterfront(c) {
    const city = new City(c, c.bg, { dawn: 0.13, day: 0.12, dusk: 0.12, night: 0.08 }[c.time]);
    const { bg, L, R, time } = c;
    const B = 189;
    const D = [BRICK, STONE, GREY, BROWN];
    for (const [from, to] of [[L, 40], [472, R]])
        for (let k = 0, x = from; x < to; k++) {
            const w = min(to - x, 10 + 13 * speck(k, 1, from + 900));
            city.face({ x0: x, x1: x + w, top: 178 - 24 * speck(k, 2, from + 900) ** 1.5, base: B, wall: D[k % 4], v: 0.55, lit: 0.42, how: 'home', seed: 1000 + k * 7 + from });
            x += w;
        }
    city
        .face({ x0: 40, x1: 72, top: 144, base: B, wall: BROWN, v: 0.4, px: 3, wx: 2, py: 4, wy: 3, seed: 121, lit: 0.72, cap: 4 })
        .face({ x0: 71, x1: 78, top: 152, base: B, wall: BLACK, seed: 122, lit: 0.4 })
        .face({ x0: 76, x1: 82, top: 160, base: B, wall: STONE, seed: 123, lit: 0.4, how: 'home' })
        .face({ x0: 104, x1: 118, top: 142, base: B, wall: GREY, v: 0.4, seed: 124, lit: 0.42 });
    // 120 Wall Street, a white wedding cake.
    for (const [k, [a, b, y]] of [[88, 99, 132], [87, 101, 140], [86, 102, 146], [84, 103, 153], [82, 105, 160], [81, 106, 168]].entries())
        city.face({ x0: a, x1: b, top: y, base: k === 5 ? B : y + 12, wall: WHITE, v: 0.78, px: 2, py: 3, wy: 2, seed: 125 + k, lit: 0.44, how: 'home', cap: 2 });
    city
        .face({ x0: 144, x1: 162, top: 150, base: B, wall: GREY, seed: 131, lit: 0.4 })
        .face({ x0: 160, x1: 184, top: 138, base: B, wall: BROWN, v: 0.36, px: 4, wx: 4, py: 2, wy: 1, seed: 132, lit: 0.4 })
        .face({ x0: 178, x1: 183, top: 138, base: B, wall: BLUE, v: 0.36, seed: 133, lit: 0.4, glass: true })
        .face({ x0: 184, x1: 191, top: 142, base: B, wall: TEAL, v: 0.7, px: 3, wx: 3, py: 2, wy: 1, seed: 134, lit: 0.62 })
        .face({ x0: 191, x1: 221, top: 132, base: B, wall: GREY, v: 0.66, px: 2, py: 2, wy: 1, seed: 135, lit: 0.55, cap: 3 });
    // Its corners are notched, all the way down.
    const notch = city.dyed(GREY)[0];
    for (const x of [196, 203, 209, 215])
        for (let y = 135; y < B; y++)
            bg.set(x, y, notch, 0.75);
    city
        .box(200, 129, 10, 3, GREY)
        .face({ x0: 221, x1: 233, top: 137, base: B, wall: TEAL, v: 0.86, px: 3, wx: 3, py: 2, wy: 1, seed: 136, lit: 0.42 }).box(223, 134, 7, 3, WHITE)
        .face({ x0: 240, x1: 251, top: 139, base: B, wall: BLACK, v: 0.6, seed: 137, lit: 0.42, how: 'home' })
        .face({ x0: 233, x1: 242, top: 139, base: B, wall: BRICK, v: 0.5, px: 3, wx: 3, py: 2, wy: 1, seed: 138, lit: 0.4 })
        .face({ x0: 263, x1: 266, top: 141, base: 150, wall: STONE, seed: 139, lit: 0.2 })
        .face({ x0: 260, x1: 269, top: 147, base: 160, wall: STONE, v: 0.6, seed: 140, lit: 0.34, how: 'home' })
        .face({ x0: 257, x1: 272, top: 156, base: B, wall: STONE, v: 0.55, seed: 141, lit: 0.34, how: 'home' })
        .face({ x0: 250, x1: 259, top: 152, base: B, wall: BLUE, v: 0.4, seed: 142, lit: 0.4 })
        .face({ x0: 249, x1: 271, top: 165, base: B, wall: SAND, v: 0.66, px: 2, py: 3, seed: 143, lit: 0.5, how: 'home', cap: 3 })
        .face({ x0: 283, x1: 290, top: 143, base: B, wall: BRICK, v: 0.45, seed: 144, lit: 0.34 })
        .face({ x0: 271, x1: 282, top: 152, base: B, wall: BLACK, v: 0.6, px: 4, wx: 3, py: 2, wy: 1, seed: 145, lit: 0.42, how: 'home', cap: 2 }).box(274, 149, 5, 3, GREY)
        .face({ x0: 285, x1: 297, top: 154, base: B, wall: BLACK, v: 0.6, px: 4, wx: 3, py: 2, wy: 1, seed: 146, lit: 0.42, how: 'home', cap: 2 }).box(288, 151, 5, 3, GREY)
        .face({ x0: 324, x1: 341, top: 154, base: B, wall: GREY, v: 0.38, px: 3, wx: 2, py: 2, wy: 1, seed: 147, lit: 0.4, how: 'home', cap: 2 })
        .face({ x0: 340, x1: 353, top: 153, base: B, wall: GREY, v: 0.5, px: 3, wx: 2, py: 2, wy: 1, seed: 148, lit: 0.36, how: 'home', cap: 2 })
        .peak(341, 346, 147, 154, BLACK, 1)
        .face({ x0: 353, x1: 371, top: 158, base: 180, wall: STONE, v: 0.6, seed: 149, lit: 0.4, how: 'home' })
        .face({ x0: 427, x1: 450, top: 157, base: B, wall: BROWN, v: 0.44, px: 3, wx: 2, py: 5, wy: 2, seed: 150, lit: 0.42, cap: 3 });
    // Brick, brick and more brick: the Smith Houses.
    for (const [k, [a, b, y]] of [[405, 413, 166], [411, 421, 170], [424, 433, 167], [431, 440, 171], [444, 453, 168], [451, 462, 171], [463, 473, 168]].entries())
        city.face({ x0: a, x1: b, top: y, base: B, wall: BRICK, v: k % 2 ? 0.6 : 0.42, px: 2, py: 3, wy: 1, seed: 151 + k, lit: 0.4, how: 'home' });
    // Small old houses, and the trees at the end of the bridge.
    for (let k = 0, x = 236; x < 345; k++) {
        const w = 5 + 7 * speck(k, 1, 161);
        city.face({ x0: x, x1: x + w, top: 183 - 6 * speck(k, 2, 161), base: B, wall: [BRICK, WHITE, STONE, BLUE][floor(speck(k, 3, 161) * 4)], v: 0.6, seed: 162 + k, lit: 0.5, how: 'home', cap: 1 });
        x += w;
    }
    const LEAF = city.dyed(tones('#1c3a24', '#2c5a2c', '#447a34', '#64963c', '#8cb44c'));
    for (let x = 345; x < 474; x++) {
        const h = x < 372 ? 178 - 7 * noise(x / 6, 1, 171) : x > 402 ? 187 - 4 * noise(x / 5, 1, 172) : 999;
        for (let y = round(h); y < B; y++)
            bg.set(x, y, tone(LEAF, 0.6 + (rough(x / 2.6, y / 2.4, 173, 2) - 0.5) * 1.3 - (y - h) * 0.03, x, y));
    }
    city.light();
    // The highway along the water, on its legs; purple by day.
    const road = city.dyed([hex('#5c62a4'), hex('#7c82c0'), hex('#3c3e58')]);
    for (let x = L; x < R; x++) {
        bg.set(x, 187, road[1]);
        bg.set(x, 188, road[0]);
        bg.set(x, 189, road[2]);
        for (let y = 190; y < 193; y++)
            bg.set(x, y, x % 7 === 0 ? road[1] : mix(road[2], [10, 12, 26], 0.6));
    }
    // Pier 17, and the tall ship beside it.
    city.face({ x0: 202, x1: 240, top: 181, base: 192, wall: time === 'day' || time === 'dawn' ? TEAL : BLUE, v: 0.8, px: 3, wx: 2, py: 11, wy: 9, seed: 181, lit: 0, cap: 2 });
    if (time !== 'day')
        for (let x = 203; x < 239; x++)
            if (x % 3 !== 2)
                for (let y = 183; y < 191; y++)
                    bg.set(x, y, mix([96, 170, 232], [236, 246, 255], 0.35 + 0.65 * speck(x, 1, 182)), time === 'dawn' ? 0.35 : x > 214 && x < 225 ? 0.45 : 0.92);
    const spar = city.dyed(STONE)[4];
    for (const [x, y] of [[172, 170], [178, 165], [184, 171]]) {
        for (let j = y; j < 192; j++)
            bg.set(x, j, spar, 0.85);
        for (const j of [4, 9, 14])
            for (let i = -3; i <= 3; i++)
                bg.set(x + i, y + j, spar, 0.6);
    }
    for (let x = 167; x < 190; x++)
        for (let y = 190; y < 193; y++)
            if (x - 167 > (y - 190) && 190 - x > (y - 190))
                bg.set(x, y, city.dyed(BRICK)[y === 190 ? 4 : 1]);
    return city;
}
/** Light moving over glass: `at` says how far along the sun's got, 0..1; `v` how strong. */
export function gleam(p, city, sheets, at, v, col, from, to) {
    if (v < 0.02)
        return;
    for (const [k, s] of sheets.entries()) {
        if (s.x1 < from || s.x0 > to)
            continue;
        const span = s.base - s.top;
        const mid = s.top + span * (0.1 + 0.75 * ((at + speck(k, 1, 191)) % 1));
        const reach = 9 + span * 0.24;
        for (let y = max(s.top, round(mid - reach)); y < min(s.base, mid + reach); y++) {
            const a = v * (1 - abs(y - mid) / reach);
            for (let x = s.x0 + 1; x < s.x1 - 1; x++)
                if (city.seen(s.of, x, y))
                    p.set(x, y, col, a * (bayer(x, 1) > 0.5 ? 1 : 0.7));
        }
    }
}
