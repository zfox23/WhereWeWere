/**
 * Band Class art — people on skis and snowboards, coming down a run toward us.
 *
 * Nobody ever runs into anybody, because nobody decides anything: each way
 * down is worked out beforehand (where they are and how they lean, every tenth
 * of a second), and given a time to set off when it keeps clear of all the
 * others the whole way. Then it all repeats. `tests/riders.test.ts` checks it.
 * They go by the clock, never the music.
 *
 * Out on the slope a metre is a metre: `u` is across it (-1 to 1, edge to
 * edge), `d` down it, both in halves of its width (HALF metres).
 */
import { drift, mix, rng, sprite } from '../pixel';
import { speck } from './canvas';
import { INK, mod } from './stage';
const { sin, cos, max, min, abs, round, sqrt, hypot, floor, PI } = Math;
// --- the slope, as it's seen ----------------------------------------------------------
/** Half its width, in metres. */
const HALF = 12;
/** Its lines meet at this height; what's `Z` away is this many px to the unit over Z. */
const VANISH = 96;
const LENS = 400;
export const FAR = LENS / 25.5;
/** How far down it goes: on past where our own bit of snow hides it. */
export const LONG = FAR - 3.2;
/** Px to the unit, `d` down. */
export const unit = (d) => LENS / (FAR - d);
/** Where (u, d) is in the picture; `up`: that many units over the snow. */
export function onSlope(u, d, up = 0) {
    const k = unit(d);
    return [64.7 + (k / 0.75) * (0.45 + 0.75 * u), VANISH + k / 0.75 - up * k];
}
/** What's at (x, y) of the picture: across, and down. */
export function slopeAt(x, y) {
    const q = max(1, y - VANISH);
    return [((x - 64.7) / q - 0.45) / 0.75, FAR - LENS / (0.75 * q)];
}
/** How tall somebody is, `d` down (px). */
export const tallAt = (d) => 0.145 * unit(d);
/** Metres a second, from one turn to the next but one, and out to each side; how far they lean. */
const STYLES = {
    plough: { v: 3.4, wave: 27, out: 4.6, lean: 0.25 },
    school: { v: 3.1, wave: 30, out: 5, lean: 0.2 },
    parallel: { v: 7.4, wave: 25, out: 3.3, lean: 0.75 },
    short: { v: 8.6, wave: 12, out: 1.3, lean: 0.6 },
    carve: { v: 8.8, wave: 36, out: 4.8, lean: 1 },
    leaf: { v: 3.7, wave: 24, out: 4.2, lean: 0.3 },
    tuck: { v: 16.5, wave: 88, out: 2, lean: 0.4 },
};
export const onBoard = (s) => s === 'carve' || s === 'leaf';
/** Between one written-down moment and the next (seconds). */
const TICK = 0.1;
/** One way down, moment by moment. `falls`: how far down they sit down for a while (m), if they do. */
function wayDown(style, lane, turn, falls) {
    const s = STYLES[style];
    const out = [];
    let d = 0;
    let sat = 0;
    while (d < LONG * HALF) {
        const a = (2 * PI * d) / s.wave + turn;
        const way = ((s.out * 2 * PI) / s.wave) * cos(a);
        const down = falls && d >= falls && sat < 6.5 ? (sat += TICK, min(1, sat / 0.4, (6.5 - sat) / 1.2)) : 0;
        out.push({ u: (lane + s.out * sin(a)) / HALF, d: d / HALF, lean: -sin(a) * s.lean, way, sat: max(0, down) });
        // Quickest straight down, slower across; and getting going again takes a moment.
        const v = s.v * (0.72 + 0.28 * abs(sin(a))) * (falls && d > falls ? min(1, 0.25 + (d - falls) / 6) : 1);
        if (!falls || d < falls || sat >= 6.5)
            d += (v * TICK) / sqrt(1 + way * way);
    }
    return out;
}
/** After this long everybody comes down again, the same way (seconds). */
export const ROUND = 96;
/** Where one is at `t` seconds, or null when they're not on it. */
export function riding(r, t) {
    const i = mod(t - r.from, ROUND) / TICK;
    const n = floor(i);
    if (n + 1 >= r.path.length)
        return null;
    const [a, b, f] = [r.path[n], r.path[n + 1], i - n];
    const to = (p, q) => p + (q - p) * f;
    return { u: to(a.u, b.u), d: to(a.d, b.d), lean: to(a.lean, b.lean), way: to(a.way, b.way), sat: to(a.sat, b.sat) };
}
/**
 * How clear two are of each other: under 1, they're too close. On the snow
 * they need a few metres; and close enough to be seen well, they mustn't look
 * as if they touched either.
 */
export function clearance(a, b) {
    const metres = hypot(a.u - b.u, a.d - b.d) * HALF / 3;
    const h = (tallAt(a.d) + tallAt(b.d)) / 2;
    if (h < 7)
        return metres;
    const [[ax, ay], [bx, by]] = [onSlope(a.u, a.d), onSlope(b.u, b.d)];
    return min(metres, hypot((ax - bx) / (h * 0.95), (ay - by) / (h * 0.8)));
}
const WANTED = [['school', 1], ['plough', 5], ['leaf', 5], ['parallel', 11], ['carve', 9], ['short', 6], ['tuck', 4]];
let plan = null;
/** Everybody who comes down in a round, each with a time to set off when their way's clear. */
export function riders() {
    if (plan)
        return plan;
    const q = rng(1960);
    const out = [];
    const free = (r) => {
        for (let i = 0; i < r.path.length; i += 2) {
            const me = r.path[i];
            for (const o of out) {
                const them = riding(o, r.from + i * TICK);
                if (them && clearance(me, them) < 1.15)
                    return false;
            }
        }
        return true;
    };
    for (const [style, n] of WANTED)
        for (let k = 0; k < n; k++)
            for (let go = 0; go < 1500; go++) {
                const room = HALF - 1 - STYLES[style].out;
                const falls = (style === 'leaf' && k % 2 === 0) || (style === 'plough' && k === 1) ? 40 + q() * 70 : 0;
                const path = wayDown(style, (q() * 2 - 1) * room, q() * 2 * PI, falls);
                const from = q() * ROUND;
                // A teacher, and four small ones after them, turning where they turned.
                const line = Array.from({ length: style === 'school' ? 5 : 1 }, (_, i) => ({ style, from: from + i * 3.1, path, k: out.length + i }));
                if (!line.every(free))
                    continue;
                out.push(...line);
                break;
            }
    return (plan = out);
}
// --- what they look like ------------------------------------------------------------------
const JACKETS = [[214, 48, 62], [38, 118, 206], [246, 176, 40], [30, 158, 128], [232, 92, 150], [122, 78, 190], [244, 116, 44], [40, 52, 92], [120, 200, 60], [238, 238, 244]];
const PANTS = [[40, 44, 66], [96, 92, 112], [30, 70, 104], [120, 44, 60], [56, 60, 58]];
const HELMETS = [[34, 34, 46], [240, 240, 244], [214, 60, 50], [40, 130, 160], [246, 196, 60]];
const PLANKS = [[232, 60, 70], [40, 40, 56], [30, 150, 200], [250, 180, 40], [90, 200, 120]];
/** What somebody has on. */
export const coloursOf = ({ k, style }) => ({
    jacket: style === 'school' ? (k % 5 ? [250, 206, 40] : [214, 48, 62]) : JACKETS[mod(k * 7, 10)],
    legs: PANTS[mod(k * 3, 5)],
    hat: HELMETS[mod(k * 4 + 1, 5)],
    plank: PLANKS[mod(k * 3 + 2, 5)],
});
/** A line `w` px thick. */
function bar(p, x0, y0, x1, y1, w, col) {
    const n = max(1, Math.ceil(max(abs(x1 - x0), abs(y1 - y0))));
    const o = (w - 1) / 2;
    for (let i = 0; i <= n; i++)
        p.rect(round(x0 + ((x1 - x0) * i) / n - o), round(y0 + ((y1 - y0) * i) / n - o), w, w, col);
}
/** Snow thrown to the outside of the turn, by those who are quick enough: soft, and always in flight, so it isn't part of them. */
function throwSnow(p, x, y, h, r, a, lit, clock, much, shows) {
    if (STYLES[r.style].v <= 5 || much <= 0 || h < 7 || (shows && !shows(round(x), round(y))))
        return;
    const [white, blue] = [lit([255, 255, 255]), lit([176, 198, 236])];
    const n = 14 * max(0, abs(a.lean) - 0.12) * much;
    const side = a.lean > 0 ? -1 : 1;
    for (let i = 0; i < n; i++) {
        const q = mod(clock * 1.5 + speck(i, r.k, 41), 1);
        const sx = x + side * h * (0.12 + q * (0.35 + 0.6 * speck(i, r.k, 42)));
        const sy = y + h * 0.05 - h * 1.9 * speck(i, r.k, 43) * q * (1 - q) - q * h * 0.08;
        drift(p, sx, sy, i % 3 ? white : blue, min(1, n - i) * min(1, q * 6) * (1 - q) * 0.8);
    }
}
/**
 * Somebody `h` tall, gliding by at (x, y): in one of a few poses, and a whole
 * number of pixels high, so that they change all at once and seldom. Which pose
 * goes by how far they are into their turn: straight on, half way, or right over.
 */
export function glideBy(p, x, y, h, r, a, lit, clock, spray, shows) {
    const tall = max(3, round(h));
    throwSnow(p, x, y, h, r, a, lit, clock, spray, shows);
    const most = STYLES[r.style].lean;
    const turned = max(-1, min(1, a.lean / most));
    const into = abs(turned) < 0.38 ? 0 : abs(turned) < 0.8 ? 0.6 : 1;
    const way = abs(a.way) < 0.3 ? 0 : abs(a.way) < 1.1 ? 0.7 : 1.6;
    const pose = { ...a, lean: into * most * (turned < 0 ? -1 : 1), way: way * (a.way < 0 ? -1 : 1), sat: a.sat < 0.3 ? 0 : a.sat < 0.8 ? 0.5 : 1 };
    sprite(p, x, y, [tall * 1.1 + 3, tall + 4, 5], (q, x0, y0) => drawRider(q, x0, y0, tall, r, pose, lit), shows);
}
/** Somebody coming down, `h` px tall, their feet at (x, y). `lit`: what the light makes of a colour. */
export function drawRider(p, x, y, h, r, a, lit) {
    const [k, board] = [r.k, onBoard(r.style)];
    const has = coloursOf(r);
    const [jacket, legs, hat, plank] = [lit(has.jacket), lit(has.legs), lit(has.hat), lit(has.plank)];
    const dark = lit([44, 40, 62]);
    const shade = lit([96, 118, 176]);
    // Their shadow on the snow.
    for (let i = -h * 0.42; i <= h * 0.42; i++)
        for (let j = -h * 0.09; j <= h * 0.09; j++)
            if (hypot(i / (h * 0.42), j / (h * 0.1)) < 1)
                p.set(x + i + h * 0.12, y + j + 1, shade, 0.5);
    // Which way they're pointed, on the picture: the slope's seen at a slant.
    const len = hypot(a.way, 1);
    const [fx, fy] = [a.way / len, 0.42 / len];
    if (h < 7) {
        const w = h < 5 ? 1 : 2;
        p.line(x - fx * h * 0.45, y - fy * h * 0.45, x + fx * h * 0.45, y + fy * h * 0.45, plank);
        const top = h * (1 - 0.45 * a.sat) * (r.style === 'tuck' ? 0.75 : 1);
        p.rect(x - w / 2, y - top * 0.42, w, top * 0.42, legs);
        p.rect(x - w / 2 + a.lean * h * 0.14, y - top * 0.8, w + 1, top * 0.45, jacket);
        p.rect(x - w / 2 + a.lean * h * 0.26, y - top - 0.5, w, max(1, top * 0.25), hat);
        return;
    }
    const small = r.style === 'school' && k % 5 ? 0.76 : 1;
    h *= small;
    const crouch = (r.style === 'tuck' ? 0.66 : r.style === 'plough' || r.style === 'leaf' ? 0.93 : 0.95 - 0.16 * abs(a.lean)) - 0.5 * a.sat;
    const lean = a.lean * h * 0.36;
    const w = max(2, round(h * 0.17));
    const thin = max(1, round(h * 0.1));
    const half = h * (board ? 0.44 : 0.5);
    const hip = [x + lean * 0.45, y - h * 0.44 * crouch];
    const neck = [x + lean * 0.86 + (a.sat ? -h * 0.14 * a.sat : 0), y - h * 0.76 * crouch];
    const head = [x + lean + (a.sat ? -h * 0.18 * a.sat : 0), y - h * 0.9 * crouch];
    if (board) {
        // Side on to where they're going, a foot at either end.
        const [bx, by] = a.sat > 0.5 ? [1, 0.12] : [abs(fx) < 0.35 ? 0.35 * (fx < 0 ? -1 : 1) : fx, fy];
        bar(p, x - bx * half, y - by * half, x + bx * half, y + by * half, max(1, round(h * 0.12)), plank);
        for (const e of [-1, 1])
            bar(p, x + bx * half * 0.5 * e, y + by * half * 0.5 * e - 1, hip[0], hip[1], w - 1 || 1, legs);
        const reach = h * 0.36;
        for (const e of [-1, 1])
            bar(p, neck[0], neck[1] + h * 0.06, neck[0] + e * reach * (0.75 + 0.25 * abs(bx)), neck[1] + h * (a.sat > 0.4 ? 0.3 : 0.1 + e * a.lean * 0.16), thin, jacket);
    }
    else {
        // Two skis: side by side, or their tips together to go slowly.
        const wedge = r.style === 'plough' || r.style === 'school';
        const apart = h * (wedge ? 0.2 : r.style === 'tuck' ? 0.13 : 0.1);
        for (const e of [-1, 1]) {
            const [tip, tail] = wedge ? [apart * 0.35, apart * 1.7] : [apart, apart];
            bar(p, x + e * tail - fx * half, y - fy * half, x + e * tip + fx * half, y + fy * half + (wedge ? h * 0.1 : 0), 1, plank);
            bar(p, x + e * apart, y - 1, hip[0] + e * w * 0.35, hip[1], w - 1 || 1, legs);
            // Arms forward, and a pole from each hand.
            const hand = r.style === 'tuck' ? [neck[0] + e * h * 0.08, neck[1] + h * 0.16] : [neck[0] + e * h * 0.27, neck[1] + h * (0.2 + 0.05 * e * a.lean)];
            if (small === 1)
                p.line(hand[0], hand[1], hand[0] + e * h * (r.style === 'tuck' ? 0.3 : 0.12), r.style === 'tuck' ? hand[1] - h * 0.02 : min(y + 1, hand[1] + h * 0.42), dark);
            bar(p, neck[0], neck[1] + h * 0.05, hand[0], hand[1], thin, jacket);
        }
    }
    bar(p, hip[0], hip[1], neck[0], neck[1], w + 1, jacket);
    p.line(neck[0] + w * 0.6, neck[1], hip[0] + w * 0.6, hip[1], mix(jacket, INK, 0.3));
    const hw = max(2, round(h * 0.2));
    const headW = hw + (hw % 2 ? 0 : 1);
    p.rect(round(head[0] - hw / 2), round(head[1] - hw * 0.6), headW, hw, hat);
    if (h > 9) {
        p.rect(round(head[0] - hw / 2), round(head[1] - hw * 0.6) + floor(hw * 0.45), headW, max(1, round(hw * 0.3)), lit([250, 190, 80]));
        p.rect(round(head[0] - hw / 2) + 1, round(head[1] - hw * 0.6) + hw - 1, max(1, hw - 1), 1, lit([226, 176, 146]));
    }
}
