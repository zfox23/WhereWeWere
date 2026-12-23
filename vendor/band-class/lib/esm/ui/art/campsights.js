/**
 * Band Class art — what comes and goes at Band Camp (which, and when, is
 * core/camp/sights.ts): clouds, balloons, birds, planes and lights in the
 * sky; boats, birds and lamps on the lake; and a few things over the grass.
 * Much of it keeps time with the song, and nothing flashes.
 *
 * Each is drawn from its seed and its age, so it's in the same place for
 * everyone. What's far away hardly moves as one looks along the camp: the sky
 * is drawn in coordinates of its own, which slide at its own rate.
 */
import { CAMP_W, SHORE } from '../../core/camp/ground';
import { Px, hex, lay, mix, rng } from '../pixel';
import { beam, speck } from './canvas';
import { swing } from './dance';
import { balloon, tones } from './land';
import { bar, curtain, heard, starlight, way } from './lights';
import { cloud } from './scenery';
import { INK, blob, ell, glowAt, limb, mod, paint, poly, ramp } from './stage';
const { sin, cos, floor, max, min, round, abs, PI } = Math;
const clamp = (v) => max(0, min(1, v));
const ease = (v) => v * v * (3 - 2 * v);
/** Where the sky ends and the lake begins. */
export const HORIZON = 116;
// How fast each goes by as one looks along the camp, against the ground's 1.
export const SKY_RATE = 0.02;
export const CLOUD_RATE = 0.03;
export const HILLS_RATE = 0.05;
export const AIR_RATE = 0.09;
export const FAR_SHORE = 0.12;
/** The lake, by how far down the picture: from the far shore's rate to the near one's. */
export const lakeRate = (y) => FAR_SHORE + (1 - FAR_SHORE) * clamp((y - HORIZON) / (SHORE - HORIZON)) ** 1.7;
/** How long something takes to come, and to go (s). */
const COMING = 14;
/** How strongly the `k`th of `n` answers this beat: they take turns. Breathing slowly when nothing plays. */
const turn = (m, k, n) => (m.on ? (mod(m.near + k, n) === 0 ? m.dip : 0) : 0.35 + 0.35 * sin(m.clock * 0.9 + k * 1.7));
const WIDE = CAMP_W + 240;
/** Something that keeps going across, coming round again: where it is. */
const across = (from, moved) => mod(from + moved, WIDE) - 120;
/** A single pass over the camp, again after a while; null between, and when there isn't time for another. */
function pass({ s, lo, hi }, speed, rest, room) {
    const takes = (hi - lo + room * 2) / speed;
    const n = floor(s.age / (takes + rest));
    const into = s.age - n * (takes + rest);
    if (into > takes || s.left < takes - into)
        return null;
    const d = (s.seed + n) % 2 ? 1 : -1;
    return { x: d > 0 ? lo - room + into * speed : hi + room - into * speed, d, n };
}
// --- in the sky --------------------------------------------------------------------
const SETS = [tones('#e8482c', '#f0b42c', '#f4ead0'), tones('#3f8f8a', '#f4ead0', '#f2c46d'), tones('#7a4f8f', '#e58aa8', '#f4d8c0'), tones('#2f5f9a', '#7fc4e0', '#f4f0e0'), tones('#5f9450', '#f2d060', '#e8733c')];
const balloons = ({ p, m, c, s, seen, high }) => {
    for (let k = 0; k < 6; k++) {
        const r = 9 + ((s.seed >> k) % 3) * 3 + (k % 2) * 3;
        const x = across(k * 247 + (s.seed % 200), s.age * (2.2 + (k % 3) * 0.5));
        if (!seen(x, r * 2))
            continue;
        const y = high(0.3 + 0.55 * speck(k, 3, s.seed % 999)) + sin(m.clock * 0.35 + k * 2) * 3 - m.energy * 2;
        // They light their burners one after another, each on its beat.
        const fire = max(c.dark ? 0.35 : 0, turn(m, k, 4) * (c.dark ? 1 : 0.75));
        balloon(p, round(x), round(y), r, SETS[(k + s.seed) % SETS.length], fire, c.light, c.hour.side, k % 2 === 0);
    }
};
const jet = (a0) => {
    const { p, m, c, s, x0, x1, high } = a0;
    const at = pass(a0, 24, 26, 60);
    if (!at)
        return;
    const { x, d } = at;
    const y0 = high(0.12 + 0.3 * speck(at.n, 1, s.seed % 997));
    const yAt = (q) => y0 - ((q - CAMP_W / 2) / CAMP_W) * d * 16;
    if (c.time !== 'night') {
        // Its trail: a level meter, the lows by the plane.
        const col = c.time === 'day' ? [255, 255, 255] : mix(c.hour.sun, [255, 255, 255], 0.35);
        const long = 420;
        for (let q = max(floor(x0), d > 0 ? x - long : x + 9); q < min(x1, d > 0 ? x - 9 : x + long); q++) {
            const u = abs(q - x) / long;
            const v = m.on ? heard(m, u) : 0.35;
            const a = (1 - u) ** 1.2 * (0.35 + 0.5 * v);
            const half = 0.5 + u * 3.5 + v * 1.6;
            for (let j = -floor(half); j <= half; j++)
                p.set(q, yAt(q) + j, col, a * (1 - abs(j) / (half + 1)));
        }
    }
    const y = yAt(x);
    const body = c.light(hex('#e8ecf4'));
    p.rect(x - 8, y - 1, 17, 2, body);
    p.set(x + d * 9, y, body);
    p.line(x, y, x - d * 7, y + 5, c.light(hex('#aab4c8')));
    p.line(x + d, y, x - d * 6, y + 5, c.light(hex('#aab4c8')));
    p.line(x - d * 6, y - 1, x - d * 9, y - 5, c.light(hex('#c8553d')));
    if (c.dark)
        for (const [q, col, v] of [[-d * 8, [255, 90, 80], turn(m, 0, 2)], [d * 8, [255, 255, 240], turn(m, 1, 2)], [-d * 5, [90, 255, 150], 0.6]]) {
            p.set(x + q, y, col);
            glowAt(p, x + q, y, 8, 7, col, 0.25 + 0.6 * v);
        }
};
const SAYS = ['ONE MORE SONG', 'BAND CAMP', 'PLAY IT AGAIN', 'EVERYBODY SING', 'TURN IT UP', 'SWIM AFTER LUNCH'];
const biplane = (a0) => {
    const { p, m, c, s, high } = a0;
    const says = SAYS[s.seed % SAYS.length];
    const long = says.length * 4 + 10;
    const at = pass(a0, 17, 34, long + 50);
    if (!at)
        return;
    const { x, d } = at;
    const y = round(high(0.45) + sin(m.clock * 0.7) * 3);
    const red = c.light(hex('#d8483f'));
    const dim = c.light(hex('#8a2f2a'));
    for (const j of [-5, 3]) {
        p.rect(x - 5, y + j, 11, 2, red);
        p.rect(x - 5, y + j + 1, 11, 1, dim);
    }
    p.line(x - 4, y - 4, x - 4, y + 3, INK);
    p.line(x + 4, y - 4, x + 4, y + 3, INK);
    paint(p, limb([[x + d * 8, y], [x - d * 11, y - 1]], [3, 1.4]), ramp(c.light(hex('#f2c46d'))), { sh: 1, hi: 1 });
    p.rect(x - d * 12 - 1, y - 5, 3, 5, red);
    // Its propeller, a blur.
    for (let j = -5; j <= 5; j++)
        p.set(x + d * 12, y + j, [240, 240, 250], 0.35 + 0.3 * sin(m.clock * 40 + j));
    // The banner ripples along its length with the beat.
    const cloth = c.light(hex('#f7efe0'));
    const behind = (q) => x - d * (24 + q);
    const wave = (q) => round(sin(m.roll * PI - q * 0.12) * (1 + 1.6 * m.energy) * min(1, q / 14));
    p.line(x - d * 13, y, behind(0), y, INK, 0.6);
    for (let q = 0; q < long; q++)
        p.rect(behind(q), y - 4 + wave(q), 1, 9, q < 2 || q > long - 3 ? red : cloth);
    for (let k = 0; k < says.length; k++) {
        // Read from the left, whichever way it's towed.
        const left = d > 0 ? x - 24 - long + 6 + k * 4 : x + 24 + 6 + k * 4;
        p.text(left, y - 2 + wave(abs(left + 1 - behind(0))), says[k], c.light(hex('#3a3050')));
    }
};
/** A bird a long way off: its wings `up` -1..1. */
function bird(p, x, y, up, span, col) {
    const tip = y - round(up * span * 0.7);
    p.line(x - span, tip, x, y, col);
    p.line(x, y, x + span, tip, col);
}
const dusky = (c) => mix(c.hour.far.startsWith('#') ? hex(c.hour.far) : INK, INK, 0.62);
const geese = (a0) => {
    const { p, m, c, s, seen, high } = a0;
    const at = pass(a0, 19, 22, 130);
    if (!at)
        return;
    const col = dusky(c);
    const y0 = high(0.2 + 0.4 * speck(at.n, 5, s.seed % 991));
    for (let k = 0; k < 13; k++) {
        const row = Math.ceil(k / 2);
        const x = at.x - at.d * row * 9 + sin(m.clock * 0.6 + k) * 1.5;
        if (!seen(x, 8))
            continue;
        const y = y0 + (k % 2 ? 1 : -1) * row * 4.5 + sin(m.clock * 0.8 + k * 2) * 1.2;
        // Every other row beats its wings with every other beat.
        const up = m.on ? (mod(m.near + row, 2) ? 1 : -1) * m.dip : sin(m.clock * 5 + row);
        bird(p, round(x), round(y), up, 5, col);
        p.set(round(x) + at.d * 2, round(y), col);
    }
};
const gulls = ({ p, m, c, s, seen, high }) => {
    const col = dusky(c);
    for (let k = 0; k < 9; k++) {
        const x = across(k * 171 + (s.seed % 300), s.age * (9 + (k % 3) * 2));
        if (!seen(x, 6))
            continue;
        bird(p, x, high(0.72) + sin(m.clock * 0.7 + k * 2) * 5 + (k % 3) * 9, m.on ? 1 - 2 * turn(m, k, 2) : sin(m.clock * 4 + k), 4, col);
    }
};
const starlings = ({ p, m, c, s, seen, high, lo, hi }) => {
    const col = dusky(c);
    // Two flocks, each a shape that turns itself inside out, and swells with the bass.
    for (const f of [0, 1]) {
        const cx = lo + (hi - lo) * (0.28 + f * 0.44 + 0.16 * sin(s.age * 0.09 + f * 2 + s.seed));
        if (!seen(cx, 110))
            continue;
        const cy = high(0.55) + sin(s.age * 0.17 + f) * 10;
        const big = 1 + 0.45 * m.bass + 0.2 * m.dip;
        for (let k = 0; k < 190; k++) {
            const a = speck(k, 1, f + 7) * PI * 2;
            const r = Math.sqrt(speck(k, 2, f + 7));
            const u = cos(a) * r;
            const v = sin(a) * r;
            const x = cx + (u * 58 + sin(v * 3 + s.age * 0.8) * 24) * big;
            const y = cy + (v * 15 + sin(u * 4 - s.age * 1.1) * 11) * big;
            p.set(x, y, col, 0.9);
            if ((k + floor(m.clock * 5)) % 3 === 0)
                p.set(x + 1, y, col, 0.7);
        }
    }
};
const KITES = ['#e8482c', '#f2c46d', '#3f8f8a', '#c8558f', '#4f86d8'];
const kites = ({ p, m, c, s, seen, high }) => {
    for (let k = 0; k < 6; k++) {
        const foot = 90 + k * 214 + (s.seed % 90);
        const lean = 26 + sin(m.clock * 0.3 + k) * 8 + (m.on ? swing(m.t + k, 4) * (3 + 7 * m.energy) : 0);
        const x = foot + lean;
        if (!seen(x, 60))
            continue;
        const y = high(0.2 + 0.4 * speck(k, 9, s.seed % 983)) + sin(m.clock * 0.6 + k * 2) * 3 - 4 * turn(m, k, 2);
        const col = c.light(hex(KITES[(k + s.seed) % KITES.length]));
        // The string, sagging down to somebody on the far shore.
        for (let q = 0; q <= 1; q += 0.012)
            p.set(x + (foot - x) * q, y + (HORIZON - y) * q ** 0.82, [255, 255, 255], 0.4);
        paint(p, poly([[x, y - 9], [x + 6, y - 1], [x, y + 9], [x - 6, y - 1]]), ramp(col), { sh: 1, hi: 1 });
        p.line(x, y - 8, x, y + 8, mix(col, INK, 0.4));
        p.line(x - 5, y - 1, x + 5, y - 1, mix(col, INK, 0.4));
        for (let q = 1; q < 24; q++) {
            const tx = x - q * 0.5 + sin(q * 0.55 - m.roll * PI) * min(4, q * 0.35);
            p.set(tx, y + 9 + q, q % 6 < 2 ? c.light([250, 240, 220]) : col);
            if (q % 6 === 0)
                p.rect(tx - 1, y + 9 + q, 3, 1, c.light([250, 240, 220]));
        }
    }
};
const BOW = [[232, 70, 70], [244, 140, 50], [250, 220, 80], [90, 200, 110], [70, 160, 235], [90, 90, 220], [160, 80, 200]];
const rainbow = ({ p, m, s, c, x0, x1, lo, hi }) => {
    const cx = round(lo + (hi - lo) * (0.3 + (s.seed % 41) / 100));
    const [rx, ry] = [round(min(300, max(150, (hi - lo) * 0.45))), 92 + min(120, c.top * 0.5)];
    for (let x = max(floor(x0), cx - rx); x < min(x1, cx + rx); x++) {
        const e = 1 - ((x - cx) / rx) ** 2;
        if (e <= 0)
            continue;
        // Seven notes: each colour is a part of the song, the lows inside.
        for (let b = 0; b < 21; b++) {
            const k = floor(b / 3);
            const y = HORIZON + 8 - (ry - b) * Math.sqrt(e) ** 0.98;
            p.set(x, round(y), BOW[k], (0.14 + 0.42 * (m.on ? bar(m, 6 - k, 7) : 0.35)) * min(1, (b + 1) / 3, (21 - b) / 3));
        }
    }
};
const airship = ({ p, m, c, s, seen, high, lo, hi }) => {
    const d = s.seed % 2 ? 1 : -1;
    const x = round(lo - 60 + mod(60 + (s.seed % 300) + d * s.age * 5, hi - lo + 120));
    if (!seen(x, 60))
        return;
    const y = round(high(0.42) + sin(m.clock * 0.3) * 2);
    const skin = c.light(hex('#e9e2d4'));
    for (const q of [-1, 1])
        paint(p, poly([[x - d * 34, y], [x - d * 50, y + q * 13], [x - d * 43, y + q * 3]]), ramp(c.light(hex('#c8553d'))), { sh: 1, hi: 1 });
    paint(p, ell(x, y, 45, 14), ramp(skin), { sh: 5, hi: 2 });
    paint(p, poly([[x - 9, y + 13], [x + 11, y + 13], [x + 7, y + 19], [x - 7, y + 19]]), ramp(c.light(hex('#6a5a68'))), { sh: 1, hi: 1 });
    // A board of lights along its side.
    p.rect(x - 28, y - 6, 57, 12, [16, 14, 34]);
    for (let k = 0; k < 14; k++) {
        const up = bar(m, k, 14) * 5;
        for (let r = 0; r < 5; r++) {
            const on = clamp(up - r);
            p.rect(x - 27 + k * 4, y + 4 - r * 2, 3, 1, r < 3 ? [90, 230, 190] : r < 4 ? [255, 214, 100] : [255, 110, 130], 0.12 + 0.88 * on);
        }
    }
    if (c.dark) {
        glowAt(p, x, y, 62, 26, [120, 220, 200], 0.14 + 0.25 * m.energy);
        for (const q of [-4, 1, 6])
            p.set(x + q, y + 15, [255, 224, 150]);
    }
};
const lanterns = ({ p, m, c, s, seen }) => {
    const rise = HORIZON + c.top + 40;
    for (let k = 0; k < 74; k++) {
        const h = mod(speck(k, 1, s.seed % 977) * rise + s.age * (3 + (k % 4) * 0.7), rise);
        // Let go a few at a time: none is there before it would have got there.
        if (h > s.age * 5.5)
            continue;
        const x = speck(k, 2, s.seed % 977) * CAMP_W + sin(m.clock * 0.25 + k) * 9;
        if (!seen(x, 16))
            continue;
        const y = HORIZON + 6 - h;
        const near = k % 3 === 0;
        const v = turn(m, k, 4);
        const a = min(1, (rise - h) / 50);
        const [w, hh] = near ? [5, 7] : [3, 4];
        p.rect(x - w / 2, y - hh, w, hh, mix([240, 140, 60], [255, 226, 150], 0.3 + 0.7 * v), a);
        p.rect(x - w / 2 + 1, y - 1, w - 2, 1, [255, 246, 200], a);
        glowAt(p, x, y - hh / 2, near ? 15 : 9, near ? 14 : 8, [255, 160, 70], (0.25 + 0.6 * v) * a);
    }
};
// Pictures made of points, each from -1 to 1. `u`: how far along it, 0..1.
const line = (pts) => {
    const lens = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
    const all = lens.reduce((a, b) => a + b, 0);
    return (u) => {
        let d = u * all;
        for (let i = 0; i < lens.length; i++) {
            if (d <= lens[i]) {
                const f = d / lens[i];
                return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
            }
            d -= lens[i];
        }
        return pts[pts.length - 1];
    };
};
const star = line(Array.from({ length: 11 }, (_, i) => [sin((i * PI) / 5) * (i % 2 ? 0.42 : 1), -cos((i * PI) / 5) * (i % 2 ? 0.42 : 1)]));
const stems = line([[-0.35, 0.6], [-0.35, -0.85], [0.75, -1], [0.75, 0.42]]);
const FLIGHTS = [
    // A pair of quavers.
    (u) => (u < 0.6 ? stems(u / 0.6) : u < 0.8 ? [-0.6 + 0.26 * cos(u * 10 * PI), 0.66 + 0.2 * sin(u * 10 * PI)] : [0.5 + 0.26 * cos(u * 10 * PI), 0.48 + 0.2 * sin(u * 10 * PI)]),
    // A heart.
    (u) => [sin(u * 2 * PI) ** 3, -(13 * cos(u * 2 * PI) - 5 * cos(u * 4 * PI) - 2 * cos(u * 6 * PI) - cos(u * 8 * PI)) / 16],
    star,
    // The song itself.
    (u, m) => {
        const k = min(8, floor(u * 9));
        return [k * 0.3 - 1.2, 0.8 - 1.7 * bar(m, k, 9) * (u * 9 - k)];
    },
    // A wheel within a wheel.
    (u) => (u < 0.62 ? [cos((u / 0.62) * 2 * PI), sin((u / 0.62) * 2 * PI)] : [0.5 * cos((u / 0.38) * 2 * PI), 0.5 * sin((u / 0.38) * 2 * PI)]),
];
const LIT = [[110, 230, 255], [255, 120, 190], [255, 214, 110], [130, 255, 170], [190, 150, 255]];
const drones = ({ p, m, c, s, seen, high, lo, hi }) => {
    const N = 72;
    // Another picture every 16 beats, going over to it in three.
    const beats = m.roll / 16;
    const n = floor(beats);
    const go = ease(clamp((beats - n) * (16 / 3)));
    const size = 25 + min(16, c.top * 0.08);
    const flights = max(1, min(3, round((hi - lo) / 330)));
    for (let f = 0; f < flights; f++) {
        const cx = round(lo + ((hi - lo) * (f + 0.5)) / flights) - 30 + (s.seed % 60);
        if (!seen(cx, size * 1.6))
            continue;
        const cy = high(0.42) + sin(m.clock * 0.4 + f) * 2;
        const pick = (q) => mod(q + f * 2 + (s.seed % 5), FLIGHTS.length);
        const [was, is] = [pick(n - 1), pick(n)];
        const turnBy = 0.92 + 0.08 * cos(m.clock * 0.5 + f);
        for (let k = 0; k < N; k++) {
            const u = k / N;
            const [ax, ay] = FLIGHTS[was](u, m);
            const [bx, by] = FLIGHTS[is](u, m);
            const x = cx + (ax + (bx - ax) * go) * size * turnBy;
            const y = cy + (ay + (by - ay) * go) * size;
            const col = mix(LIT[was], LIT[is], go);
            // Light runs round the picture with the beat.
            const v = m.on ? 0.55 + 0.45 * max(m.dip * 0.7, 1 - abs(mod(u - m.roll / 8, 1) - 0.5) * 5) : 0.7;
            p.set(x, y, mix(col, [255, 255, 255], 0.45), v);
            if (k % 2 === 0)
                glowAt(p, x, y, 4, 4, col, 0.4 * v);
        }
    }
};
const beams = ({ p, m, c, s, seen }) => {
    // (Past the top of the picture, however they lean.)
    const long = 190 + c.top * 1.3;
    for (let k = 0; k < 9; k++) {
        const x = 80 + k * 142 + (s.seed % 50);
        if (!seen(x, long * 0.75))
            continue;
        const a = way(m, ((k % 3) - 1) * 0.9, floor(k / 3)) * 0.6;
        const [tx, ty] = [x + sin(a) * long, HORIZON - cos(a) * long];
        const col = LIT[(floor(k / 3) + s.seed) % LIT.length];
        beam(p, [[x - 2, HORIZON], [tx - 17, ty], [tx + 17, ty], [x + 2, HORIZON]], col, 0.12 + 0.24 * (m.on ? m.energy : 0.3) + 0.08 * m.dip);
    }
};
// Stars joined up: points, and which are joined.
const JOINED = [
    // A guitar.
    { at: [[-0.9, 0.55], [-0.55, 0.95], [-0.15, 0.62], [-0.3, 0.2], [-0.7, 0.15], [0.35, -0.3], [0.8, -0.72], [0.98, -0.62], [0.88, -0.95]], to: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [3, 5], [5, 6], [6, 7], [6, 8]] },
    // A quaver.
    { at: [[-0.5, 0.7], [-0.1, 0.55], [-0.2, 0.9], [-0.05, -0.1], [0, -0.9], [0.4, -0.55], [0.55, -0.1]], to: [[0, 1], [1, 2], [2, 0], [1, 3], [3, 4], [4, 5], [5, 6]] },
    // A drum, with its sticks.
    { at: [[-0.7, 0], [0.7, 0], [0.6, 0.8], [-0.6, 0.8], [0, 0.95], [-0.9, -0.8], [-0.1, -0.12], [0.9, -0.8], [0.15, -0.12]], to: [[0, 1], [1, 2], [2, 4], [4, 3], [3, 0], [5, 6], [7, 8]] },
    // A trumpet.
    { at: [[-1, 0], [-0.3, 0], [0.4, 0], [0.95, -0.5], [0.95, 0.5], [-0.3, 0.5], [0.3, 0.5], [-0.1, -0.35], [0.12, -0.35]], to: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 2], [1, 5], [5, 6], [6, 2], [1, 7], [7, 8]] },
];
const constellations = ({ p, m, c, s, x0, x1, seen, high, lo, hi }) => {
    const size = 27 + min(14, c.top * 0.06);
    const many = max(1, min(4, round((hi - lo) / 250)));
    for (let f = 0; f < many; f++) {
        const cx = round(lo + ((hi - lo) * (f + 0.5)) / many) - 20 + (s.seed % 40);
        if (!seen(cx, size * 1.4))
            continue;
        const cy = high(0.32 + (f % 2) * 0.22);
        const { at, to } = JOINED[(f + s.seed) % JOINED.length];
        const pt = (k) => [cx + at[k][0] * size, cy + at[k][1] * size];
        for (const [i, j] of to)
            p.line(...pt(i), ...pt(j), [170, 190, 255], 0.16 + 0.34 * (m.on ? m.mids : 0.3));
        at.forEach((_, k) => {
            const [x, y] = pt(k);
            const v = 0.4 + 0.6 * turn(m, k, at.length > 8 ? 3 : 2);
            p.set(x, y, [255, 255, 255]);
            for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
                p.set(x + i, y + j, [200, 214, 255], v);
            glowAt(p, x, y, 9, 9, [170, 196, 255], 0.7 * v);
        });
    }
    starlight(p, m, { x0: 0, x1: CAMP_W, top: -c.top, below: () => 80, n: 130, seed: s.seed % 97, from: x0, to: x1 });
};
const aurora = ({ p, m, c, s, seen }) => {
    // One curtain after another along the north, each a whole equalizer.
    for (let k = 0; k < 4; k++) {
        const x = k * 330 - 20;
        if (!seen(x + 165, 190))
            continue;
        for (const back of [1, 0])
            curtain(p, m, x + back * 40, x + 335 - back * 30, {
                foot: (q) => 74 - back * 22 + sin(q * 0.017 + s.seed + m.clock * 0.05 + back * 2) * 12,
                tall: (62 + c.top * 0.45) * (back ? 0.6 : 1), a: back ? 0.35 : 0.6, wide: 30, seed: k + back * 5 + (s.seed % 11),
            });
    }
};
const meteors = ({ p, m, c, s, seen, high }) => {
    // A few every four beats, each its own way across.
    const n = floor(m.roll / 4);
    const f = m.roll / 4 - n;
    for (let k = 0; k < 7; k++) {
        const late = speck(k, 4, 3) * 0.5;
        const u = (f - late) / 0.4;
        if (u <= 0 || u >= 1 || speck(n, k, s.seed % 971) > 0.62)
            continue;
        const x = (k + speck(n, k, 5)) * (CAMP_W / 7) - u * 74;
        if (!seen(x, 60))
            continue;
        const y = high(0.05 + 0.5 * speck(n, k, 6)) + u * 30;
        const a = sin(u * PI);
        for (let q = 0; q < 34; q++)
            p.set(x + q, y - q * 0.4, mix([255, 255, 255], [150, 180, 255], q / 34), a * (1 - q / 34) ** 1.4);
        glowAt(p, x, y, 7, 7, [210, 224, 255], 0.7 * a);
    }
    if (c.dark)
        glowAt(p, 640, -c.top, 500, 40, [60, 70, 160], 0.1);
};
const saucer = ({ p, m, s, seen, high, lo, hi }) => {
    // It hangs about, then is somewhere else.
    const n = floor(m.roll / 32);
    const go = ease(clamp((m.roll / 32 - n) * 12));
    const spot = (q) => [lo + 40 + speck(q, 1, s.seed % 967) * (hi - lo - 80), high(0.2 + 0.45 * speck(q, 2, s.seed % 967))];
    const [a, b] = [spot(n - 1), spot(n)];
    const x = round(a[0] + (b[0] - a[0]) * go);
    const y = round(a[1] + (b[1] - a[1]) * go + sin(m.clock * 1.3) * 2 - 3 * m.dip);
    if (!seen(x, 40))
        return;
    beam(p, [[x - 5, y + 5], [x - 24, HORIZON + 4], [x + 24, HORIZON + 4], [x + 5, y + 5]], [150, 255, 210], (0.1 + 0.3 * m.bass) * (go < 1 ? 0 : 1));
    paint(p, ell(x, y - 4, 9, 7), ramp('#8fd8e0'), { sh: 2, hi: 2 });
    paint(p, ell(x, y, 21, 5), ramp('#8a8fae'), { sh: 2, hi: 1 });
    for (let k = 0; k < 7; k++) {
        const v = m.on ? (mod(k - m.near, 4) === 0 ? 1 : 0.2) : 0.5;
        p.rect(x - 16 + k * 5, y + 1, 2, 2, mix([70, 70, 100], LIT[k % LIT.length], v));
        glowAt(p, x - 15 + k * 5, y + 2, 6, 5, LIT[k % LIT.length], 0.5 * v);
    }
};
// --- the clouds --------------------------------------------------------------------
/** The sky's whole width of clouds, one way or another, with its right edge running on into its left. */
function strip(id, c) {
    const q = new Px(CAMP_W, HORIZON + c.top);
    q.oy = c.top;
    const r = rng(id.length * 41 + 7);
    const y = (u) => -c.top + u * (HORIZON + c.top - 30);
    const put = (x, yy, size, seed) => {
        for (const w of [-CAMP_W, 0, CAMP_W])
            if (x + w > -size * 5 && x + w < CAMP_W + size * 5)
                cloud(q, x + w, yy, size, c.hour, seed);
    };
    const more = 1 + c.top / 260;
    if (id === 'puffs')
        for (let i = 0; i < 9 * more; i++)
            put(r() * CAMP_W, y(0.12 + r() * 0.62), 7 + r() * 11, i + 3);
    if (id === 'towers')
        for (let i = 0; i < 6; i++) {
            const x = ((i + r() * 0.6) / 6) * CAMP_W;
            for (let j = 4; j >= 0; j--)
                put(x + (r() - 0.5) * 16, y(0.92) - j * 13, 21 - j * 3.2, i * 7 + j);
        }
    if (id === 'rows')
        for (let row = 0; row < 5 * more; row++)
            for (let i = 0; i < 26; i++) {
                const x = (i / 26) * CAMP_W + (row % 2) * 24 + r() * 8;
                if (sin((x / CAMP_W) * PI * 4 + row) > -0.35)
                    put(x, y(0.1) + row * 13 + r() * 3, 3.4 + r() * 1.8, row * 31 + i);
            }
    if (id === 'wisps') {
        const col = hex(c.hour.cloud);
        for (let i = 0; i < 17 * more; i++) {
            const [x, yy, long] = [r() * CAMP_W, y(r() * 0.72), 60 + r() * 130];
            for (let d = 0; d < long; d++) {
                const u = d / long;
                const h = 1 + sin(u * PI) * 2.6;
                for (let j = -h; j <= h; j++)
                    q.set(mod(x + d, CAMP_W), yy - 9 * u * u + sin(d * 0.07 + i) * 1.6 + j, col, 0.6 * sin(u * PI) * (1 - abs(j) / (h + 1)));
            }
        }
    }
    return q;
}
function clouds({ p, m, c, s, x0 }, k) {
    if (s.id === 'clear')
        return;
    let q = c.strips.get(s.id);
    if (!q)
        c.strips.set(s.id, (q = strip(s.id, c)));
    const by = floor(s.age * (s.id === 'wisps' ? 1.6 : s.id === 'rows' ? 0.8 : 1.1));
    const [to, from] = [p.data, q.data];
    const solid = new Uint32Array(from.buffer);
    const rows = min(p.h, q.h);
    // Those at night have a little lightning in them, with the bass, too far off to hear.
    const stormy = s.id === 'towers' && c.time === 'night';
    const lit = new Float32Array(p.w);
    if (stormy && m.on)
        for (let x = 0; x < p.w; x++) {
            const sx = mod(floor(x0) + x - by, CAMP_W);
            if (mod(floor(sx / 214) + floor(m.near / 2), 3) === 0)
                lit[x] = 0.5 * m.bass * m.dip * sin(((sx % 214) / 214) * PI);
        }
    const first = mod(floor(x0) - by, CAMP_W);
    for (let y = 0; y < rows; y++) {
        const row = y * CAMP_W;
        for (let x = 0, sx = first, o = y * p.w * 4; x < p.w; x++, o += 4, sx = sx + 1 === CAMP_W ? 0 : sx + 1) {
            if (!solid[row + sx])
                continue;
            const i = (row + sx) * 4;
            const a = (from[i + 3] / 255) * k;
            const w = lit[x];
            if (p.glass) {
                lay(to, o, from[i] + (190 - from[i]) * w, from[i + 1] + (180 - from[i + 1]) * w, from[i + 2] + (255 - from[i + 2]) * w, a);
                continue;
            }
            to[o] += (from[i] + (190 - from[i]) * w - to[o]) * a;
            to[o + 1] += (from[i + 1] + (180 - from[i + 1]) * w - to[o + 1]) * a;
            to[o + 2] += (from[i + 2] + (255 - from[i + 2]) * w - to[o + 2]) * a;
        }
    }
}
// --- on the lake -------------------------------------------------------------------
const regatta = ({ p, m, c, s, seen, out }) => {
    const sails = ['#f4ead0', '#e8733c', '#7fc4e0', '#f2c46d', '#e58aa8', '#b8d8a0', '#f4ead0'];
    for (let k = 0; k < 7; k++) {
        const near = k % 3;
        const x = across(k * 208 + (s.seed % 150), s.age * (3 + near)) + out(126 + near * 9);
        if (!seen(x, 24))
            continue;
        const y = 124 + near * 9 + sin(m.clock + k * 2);
        const z = 0.7 + near * 0.25;
        // They all lean with the beat, over and back.
        const lean = (m.on ? swing(m.t, 2) * (1 + 3 * m.energy) : sin(m.clock * 0.6 + k) * 1.4) * z;
        const cloth = c.light(hex(sails[(k + s.seed) % sails.length]));
        p.line(x, y, x + lean, y - 22 * z, INK);
        paint(p, poly([[x + lean, y - 22 * z], [x + 1, y - 3], [x + 11 * z, y - 3]]), ramp(cloth), { sh: 1, hi: 1 });
        paint(p, poly([[x + lean - 1, y - 18 * z], [x - 1, y - 3], [x - 8 * z, y - 3]]), ramp(mix(cloth, [255, 255, 255], 0.3)), { sh: 1, hi: 0 });
        paint(p, poly([[x - 10 * z, y - 2], [x + 12 * z, y - 2], [x + 8 * z, y + 2], [x - 7 * z, y + 2]]), ramp(c.light(hex('#8a4a3a'))), { sh: 1, hi: 0 });
        for (let j = 3; j < 15 * z; j += 2)
            p.rect(x - 4 * z + sin(j + m.clock * 2) * 2, y + j, 8 * z, 1, cloth, 0.3);
    }
};
const swans = ({ p, m, c, s, seen, out }) => {
    const white = c.light(hex('#fbf6f0'));
    for (let k = 0; k < 7; k++) {
        const d = k < 4 ? 1 : -1;
        const x = round(across((k < 4 ? 260 : 900) + k * 34 + (s.seed % 260), d * s.age * 2.4) + out(152 + (k % 3) * 9));
        // (Clear of the jetty, which is in front of them.)
        if (!seen(x, 20))
            continue;
        const y = round(152 + (k % 3) * 9 + sin(m.clock * 0.9 + k) * 0.8);
        const small = k === 3;
        const z = small ? 0.6 : 1;
        // Heads bob, one and then the next.
        const nod = round((m.on ? turn(m, k, 2) * 4 : 1 + sin(m.clock * 0.8 + k)) * z);
        paint(p, blob([[x - d * 10 * z, y - 5 * z], [x - d * 4 * z, y - 6 * z], [x + d * 7 * z, y - 3 * z], [x + d * 6 * z, y + 1], [x - d * 6 * z, y + 1]]), ramp(small ? c.light(hex('#c8bcb0')) : white), { sh: 1, hi: 1, line: false });
        paint(p, limb([[x + d * 6 * z, y - 2], [x + d * 8 * z, y - 8 * z + nod], [x + d * 7 * z, y - 13 * z + nod], [x + d * 10 * z, y - 14 * z + nod]], [1.3, 1, 1, 1.3]), ramp(small ? c.light(hex('#c8bcb0')) : white), { sh: 0, hi: 0, line: false });
        p.rect(x + d * 12 * z, y - 14 * z + nod, 2, 1, c.light(hex('#f08a3c')));
        for (let q = 0; q < 12; q++) {
            p.set(x - d * (10 + q * 1.5), y + 2 + q * 0.35, [244, 250, 255], 0.5 * (1 - q / 12));
            p.set(x - 6 + q, y + 3 + sin(q + m.clock * 3) * 0.7, white, 0.35);
        }
    }
};
const mist = ({ p, m, s, seen, out }) => {
    for (let k = 0; k < 13; k++) {
        const x = across(k * 121 + (s.seed % 100), s.age * (1.5 + (k % 3))) + out(122 + (k % 4) * 11);
        if (!seen(x, 120))
            continue;
        // It breathes with the middle of the song.
        glowAt(p, x, 122 + (k % 4) * 11 + sin(m.clock * 0.3 + k) * 3, 92 + (k % 3) * 16, 9 + 6 * (m.on ? m.mids : 0.4), [255, 236, 232], 0.42 + 0.2 * sin(m.clock * 0.5 + k));
    }
};
/** A village on the far shore, every window of it in the song, and all of it again in the water. */
const village = ({ p, m, s, seen, out }) => {
    for (let f = 0; f < 6; f++) {
        const x = 60 + f * 212 + (s.seed % 60) + out(HORIZON);
        if (!seen(x + 30, 60))
            continue;
        const cols = f % 2 ? [[255, 170, 90], [255, 236, 170]] : [[90, 220, 200], [255, 220, 140]];
        for (let k = 0; k < 14; k++) {
            const up = 1 + bar(m, k, 14) * (7 + (k * 5) % 4);
            for (let r = 0; r < up; r++) {
                const a = clamp(up - r);
                const col = mix(cols[0], cols[1], r / 10);
                p.rect(x + k * 5, HORIZON - 1 - r * 3, 3, 2, col, a);
                p.rect(x + k * 5 + round(sin(r * 1.4 + m.clock * 2)), HORIZON + 3 + r * 3, 3, 1, col, a * 0.5 * (1 - r / 14));
            }
        }
        glowAt(p, x + 34, HORIZON - 4, 56, 24, cols[0], 0.2 + 0.3 * m.energy);
    }
};
const floats = ({ p, m, s, seen, out }) => {
    for (let k = 0; k < 64; k++) {
        const far = speck(k, 2, s.seed % 953);
        const x = mod(speck(k, 1, s.seed % 953) * CAMP_W + s.age * 0.9 + sin(m.clock * 0.2 + k) * 5, CAMP_W) + out(126 + far * 54);
        if (!seen(x, 16))
            continue;
        const y = 126 + far * 54 + sin(m.clock * 0.9 + k) * 0.9;
        const v = turn(m, k, 3);
        const z = far > 0.45 ? 1 : 0;
        p.rect(x - 2 - z, y, 5 + z * 2, 1 + z, [150, 70, 90]);
        p.rect(x - 1 - z, y - 3 - z, 3 + z * 2, 3 + z, mix([255, 150, 80], [255, 236, 170], v));
        glowAt(p, x, y - 2, 11 + z * 4, 9 + z * 2, [255, 170, 90], 0.3 + 0.55 * v);
        for (let j = 2; j < 9 + z * 3; j += 2)
            p.rect(x - 1 + sin(j + m.clock * 2 + k), y + j, 3, 1, [255, 190, 110], (0.2 + 0.35 * v) * (1 - j / 13));
    }
};
// --- over the grass ----------------------------------------------------------------
/** Lamps low along the path, lit in turn: the beat walks along it. */
const pathlights = ({ p, m, s, seen }) => {
    for (let k = 0; k < 98; k++) {
        const x = 20 + floor(k / 2) * 26 + (k % 2) * 13;
        if (!seen(x, 16))
            continue;
        const y = 250 + sin(x * 0.011) * 12 + (k % 2 ? 17 : -17);
        const col = LIT[(floor(m.near / 16) + floor(k / 8) + s.seed) % LIT.length];
        const v = m.on ? (mod(floor(k / 2) - m.near, 4) === 0 ? m.dip : 0.12) : 0.4 + 0.3 * sin(m.clock * 0.8 - k * 0.3);
        p.rect(x, y - 5, 1, 5, [58, 52, 70]);
        p.rect(x - 1, y - 7, 3, 3, mix([120, 110, 120], mix(col, [255, 255, 255], 0.4), 0.3 + 0.7 * v));
        glowAt(p, x, y - 3, 14, 9, col, 0.18 + 0.7 * v);
    }
};
/** Bulbs strung from pole to pole. */
const POLES = [292, 424, 536, 668, 790, 896];
const garlands = ({ p, m, s, seen }) => {
    POLES.forEach((x, i) => {
        if (seen(x, 4)) {
            p.rect(x - 1, 134, 3, 73, [92, 66, 58]);
            p.rect(x - 1, 134, 1, 73, [132, 96, 78]);
            p.rect(x - 2, 132, 5, 2, [60, 44, 46]);
        }
        const to = POLES[i + 1];
        if (!to || !seen((x + to) / 2, 80))
            return;
        const n = round((to - x) / 9);
        const y = (u) => 136 + sin(u * PI) * (13 + 2 * m.dip);
        for (let q = x; q < to; q++)
            p.set(q, y((q - x) / (to - x)), [40, 30, 50]);
        for (let k = 1; k < n; k++) {
            const u = k / n;
            // Each stretch is the whole of the song from end to end.
            const v = m.on ? clamp(0.15 + 0.85 * bar(m, k, n)) : 0.5;
            const col = LIT[(k + i + s.seed) % LIT.length];
            const bx = x + u * (to - x);
            p.rect(bx - 1, y(u) + 1, 3, 3, mix(mix(col, INK, 0.45), mix(col, [255, 255, 255], 0.35), v));
            glowAt(p, bx, y(u) + 2, 9, 8, col, 0.75 * v);
        }
    });
};
const WINGS = ['#f2a03c', '#7fb4f0', '#f4e27a', '#e58aa8', '#fbf6f0'];
const butterflies = ({ p, m, c, s, seen }) => {
    for (let k = 0; k < 40; k++) {
        const x = speck(k, 1, s.seed % 947) * CAMP_W + sin(m.clock * 0.5 + k * 1.9) * 16 + sin(m.clock * 1.7 + k) * 4;
        if (!seen(x, 6))
            continue;
        const v = turn(m, k, 2);
        const y = 208 + speck(k, 2, s.seed % 947) * 66 + sin(m.clock * 0.9 + k * 2.3) * 8 - 5 * v;
        const col = c.light(hex(WINGS[(k + s.seed) % WINGS.length]));
        // Wings together, or open.
        const w = round(3 - 2 * clamp(v));
        p.rect(x - w, y - 2, w, 3, col);
        p.rect(x + 1, y - 2, w, 3, col);
        p.rect(x - w + 1, y + 1, max(1, w - 1), 1, mix(col, INK, 0.25));
        p.rect(x + 1, y + 1, max(1, w - 1), 1, mix(col, INK, 0.25));
        p.rect(x, y - 2, 1, 4, INK);
    }
};
const bubbles = ({ p, m, s, seen }) => {
    for (let k = 0; k < 46; k++) {
        const life = mod(speck(k, 1, s.seed % 941) * 24 + m.clock * (0.8 + (k % 3) * 0.2), 24);
        const x = speck(k, 2, s.seed % 941) * CAMP_W + sin(m.clock * 0.6 + k) * 8 + life * 2;
        if (!seen(x, 8))
            continue;
        const y = 280 - life * 7.5;
        const r = 1.6 + (k % 4) * 0.8 + 1.1 * turn(m, k, 3);
        const a = min(1, life, (24 - life) / 2) * 0.75;
        for (let q = 0; q < 20; q++) {
            const t = (q / 20) * PI * 2;
            p.set(x + cos(t) * r, y + sin(t) * r, mix([190, 235, 255], [255, 190, 235], 0.5 + 0.5 * sin(t * 2 + m.clock + k)), a);
        }
        p.set(x - r * 0.4, y - r * 0.4, [255, 255, 255], a);
    }
};
const DRAWN = {
    balloons: ['air', balloons], jet: ['air', jet], biplane: ['air', biplane], geese: ['air', geese], gulls: ['air', gulls], starlings: ['air', starlings],
    kites: ['air', kites], rainbow: ['far', rainbow], airship: ['air', airship], lanterns: ['air', lanterns], drones: ['air', drones], beams: ['air', beams],
    constellations: ['far', constellations], aurora: ['far', aurora], meteors: ['far', meteors], saucer: ['air', saucer],
    regatta: ['lake', regatta], swans: ['lake', swans], mist: ['lake', mist], village: ['lake', village], floats: ['lake', floats],
    garlands: ['ground', garlands], pathlights: ['ground', pathlights], butterflies: ['front', butterflies], bubbles: ['front', bubbles],
};
/** What's far off comes first: lights in the sky are behind the clouds, and whatever flies is in front of them. */
const BEHIND_CLOUDS = new Set(['aurora', 'constellations', 'meteors', 'rainbow']);
const order = (s) => (BEHIND_CLOUDS.has(s.id) ? 0 : s.id in DRAWN ? 2 : 1);
const layerOf = (id) => (id in DRAWN ? DRAWN[id][0] : 'far');
export const anySights = (sights, layer) => sights.some((s) => s.id !== 'clear' && layerOf(s.id) === layer);
/**
 * Draw those of one layer that are about, where `p` is at the layer's own rate.
 * `x0`: the left of the picture, as the layer has it. `look`: the middle of the view along the camp, and its width.
 */
export function drawSights(p, m, c, sights, layer, x0, look) {
    const x1 = x0 + p.w;
    const rate = layer === 'far' ? CLOUD_RATE : layer === 'air' ? AIR_RATE : 1;
    const half = (look.w + rate * (CAMP_W - look.w)) / 2;
    const [lo, hi] = [CAMP_W / 2 - half, CAMP_W / 2 + half];
    const out = (y) => round((1 - lakeRate(y)) * (look.mid - CAMP_W / 2));
    const high = (u) => -c.top + 14 + u * (c.top + 58);
    for (const s of [...sights].sort((a, b) => order(a) - order(b))) {
        const k = ease(clamp(min(s.age, s.left) / COMING));
        const at = { p, m, c, s, x0, x1, lo, hi, out, high, seen: (x, r) => x + r >= x0 && x - r <= x1 };
        if (!(s.id in DRAWN)) {
            if (layer === 'far')
                clouds(at, k);
            continue;
        }
        const [where, draw] = DRAWN[s.id];
        if (where !== layer || k <= 0)
            continue;
        if (k >= 1) {
            draw(at);
            continue;
        }
        // Coming or going: drawn by itself, and laid on faintly.
        const q = new Px(p.w, p.h);
        [q.ox, q.oy, q.glass] = [p.ox, p.oy, true];
        draw({ ...at, p: q });
        for (let i = 3; i < q.data.length; i += 4)
            q.data[i] *= k;
        [q.ox, q.oy] = [0, 0];
        p.blit(q, -p.ox, -p.oy);
    }
}
