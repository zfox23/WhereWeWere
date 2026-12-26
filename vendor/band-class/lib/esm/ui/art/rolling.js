/**
 * Band Class art — the ball machine's balls: where each of them is at any
 * beat, for ever.
 *
 * Nothing's decided as it goes along. The machine is two nets of ways, each
 * with a lift that brings the balls back to the top of it. One ball sets off
 * from the top of a net every so many beats; which way it takes, switch after
 * switch, goes by its turn (one of 12 in the upper net, one of 4 in the lower).
 * Every stretch of the way takes a whole number of beats, so whatever a ball
 * strikes at the end of one it strikes on the beat; and they're chosen so that
 * all the balls that set off come back one to a beat, each to another turn than
 * it had. So nobody's ever lost or made, no two want the same place, and any
 * ball one follows goes every way there is in the end. `tests/rolling.test.ts`
 * checks all that.
 *
 * Places are in half px: the machine is painted twice as finely as the room
 * (`sharpen` in stage.ts). Times are in beats.
 */
import { speck } from './canvas';
import { loopOf, trackThrough } from './rails';
import { mod } from './stage';
const { sin, cos, max, min, floor, sqrt, PI } = Math;
export const smooth = (v) => {
    const k = max(0, min(1, v));
    return k * k * (3 - 2 * k);
};
/** Every rail and pipe there is, to paint. */
export const RAILS = [];
/** Rolling through these points, quicker the further it's come down. `e`: how fast it's going already (as so many px of fall). */
function roll(id, beats, pts, e = 16, kind = 'wires') {
    const t = trackThrough(pts);
    if (kind !== 'none')
        RAILS.push({ id, t, kind });
    const when = new Float32Array(t.length + 1);
    for (let s = 1; s <= t.length; s++)
        when[s] = when[s - 1] + 1 / sqrt(max(3, e + t.y[s] - t.y[0]));
    const all = when[t.length];
    const end = pts[pts.length - 1];
    return {
        id, beats,
        at: (u) => {
            if (u >= 1)
                return { x: end[0], y: end[1] };
            const w = max(0, u) * all;
            let [a, b] = [0, t.length];
            while (b - a > 1) {
                const m = (a + b) >> 1;
                if (when[m] <= w)
                    a = m;
                else
                    b = m;
            }
            const f = (w - when[a]) / (when[b] - when[a] || 1);
            return { x: t.x[a] + (t.x[b] - t.x[a]) * f, y: t.y[a] + (t.y[b] - t.y[a]) * f };
        },
    };
}
/** Through the air, `up` over the straight way there. */
const fly = (beats, a, b, up, id = '') => ({ id, beats, at: (u) => ({ x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u - 4 * up * u * (1 - u) }) });
/** One after another, as one. */
function joined(id, parts) {
    const beats = parts.reduce((s, l) => s + l.beats, 0);
    return {
        id, beats,
        at: (u, n) => {
            let t = u * beats;
            for (const l of parts) {
                if (t < l.beats || l === parts[parts.length - 1])
                    return l.at(min(1, t / l.beats), n);
                t -= l.beats;
            }
            return parts[0].at(0, n);
        },
    };
}
export function coilAt(c, v) {
    const a = 2 * PI * c.turns * v;
    const r = c.wide[0] + (c.wide[1] - c.wide[0]) * v;
    return { x: c.x + r * cos(a), y: c.top + (c.foot - c.top) * v + c.tilt * r * sin(a), back: sin(a) < -0.05 };
}
/** (It gets quicker as it goes.) */
export const coiled = (u) => 0.72 * u + 0.28 * u * u;
/** Round a bowl and in at the hole in the middle: from its rim at the left (`from` -1) or the right. */
function bowl(id, beats, b, from, turns) {
    const r = b.rx - 6;
    return {
        id, beats,
        at: (u) => {
            // Slowly round the rim, then in and quicker and quicker.
            const out = (1 - u) ** 0.62;
            const a = (from < 0 ? PI : 0) + 2 * PI * turns * (0.45 * u + 0.55 * u ** 2.4) * -from;
            return { x: b.x + cos(a) * r * out, y: b.y - 3 + sin(a) * r * 0.32 * out + (1 - out) * b.deep, hid: u > 0.975 };
        },
    };
}
const rim = (b, d) => [b.x + d * (b.rx - 6), b.y - 3];
const spout = (b) => [b.x, b.y + b.under];
/** Down through the hole. */
const through = (beats, b) => ({ id: '', beats, at: (u) => ({ x: b.x, y: b.y - 3 + b.deep + (b.under + 3 - b.deep) * u, hid: u < 0.7 }) });
// --- the upper net ------------------------------------------------------------------------------------
/** The chain that takes them up: where it is, from its foot to its head. */
export const LIFT = { x: 716, foot: 456, top: -379, beats: 26 };
/** The first switch. */
export const SWITCH = [684, -381];
export const SCREW = { x: 600, top: -364, foot: -240, wide: [26, 26], turns: 5, tilt: 0.42 };
/** The wheel that's pushed round by the balls: a paddle every eighth of a turn. */
export const PADDLES = { x: 232, y: -254, r: 30, blades: 8 };
/** What the balls hit going by: seven hanging tubes, high to low. */
export const CHIMES = Array.from({ length: 7 }, (_, k) => ({ x: 546 - k * 36, y: -230 + k * 1.8 }));
/** The board of pegs: its first peg, how far down to the next row and across, and how many rows; the box under it; its way out. */
export const PEGS = { x: 262, y: -193, down: 16, over: 8, rows: 8, box: -60, out: [338, -36] };
export const WOK = { x: 510, y: -170, rx: 66, deep: 24, under: 46 };
export const KICKER = [566, -84];
/** Eight ramps, one a beat, each the other way. */
export const RAMPS = Array.from({ length: 8 }, (_, k) => {
    const y = -360 + k * 19;
    return k % 2 ? [[648, y], [692, y + 10]] : [[692, y], [648, y + 10]];
});
/** The basket that tips when there are three in it. */
export const BASKET = { x: 670, y: -168, pivot: [642, -152], full: 3 };
const QUEUE = { x: 656, y: -92, dx: 13.4, dy: -3.6 };
/** The helter-skelter. */
export const HELTER = { x: 648, top: -46, foot: 104, wide: [15, 42], turns: 4.5, tilt: 0.2 };
/** The stairs that are a xylophone: where a ball is when it lands on each. */
export const BARS = Array.from({ length: 14 }, (_, k) => ({ x: 352 + k * 16, y: 34 + k * 5 }));
/** Where everything meets again. */
export const MEET = [592, 128];
export const CYMBALS = [[572, 172], [608, 214], [574, 258], [606, 302]];
export const DRUM = { x: 652, y: 418 };
const [sx, sy] = SWITCH;
const run = roll('run', 6, [[sx, sy], [640, -376], [540, -371], [440, -365], [382, -356], [352, -340]], 30);
const loops = roll('loops', 5, [
    [352, -340], [340, -322], [326, -306],
    ...loopOf(306, -300, 29, -1, 26),
    ...loopOf(254, -300, 23, -1, 14),
    [232, -299], [PADDLES.x + PADDLES.r * cos((-100 * PI) / 180), PADDLES.y + PADDLES.r * sin((-100 * PI) / 180)],
], 60);
const paddles = {
    id: 'paddles', beats: 2,
    at: (u) => {
        const a = (-100 - 150 * u) * (PI / 180);
        return { x: PADDLES.x + PADDLES.r * cos(a), y: PADDLES.y + PADDLES.r * sin(a) };
    },
};
const offPaddles = paddles.at(1, 0);
const PEG_IN = [PEGS.x, PEGS.y - 22];
const toPegs = roll('toPegs', 1, [[offPaddles.x, offPaddles.y], [230, -222], [246, -217], PEG_IN], 24);
const twist = roll('twist', 1, [[sx, sy], [664, -378], [640, -373], [SCREW.x + SCREW.wide[0], SCREW.top]], 16);
const coil = (id, beats, c) => ({ id, beats, at: (u) => coilAt(c, coiled(u)) });
const screw = coil('screw', 5, SCREW);
const offScrew = [SCREW.x + SCREW.wide[0], SCREW.foot];
/** One tube on each beat, a little slower for having hit it. */
const chimes = {
    id: 'chimes', beats: 8,
    at: (u) => {
        const t = u * 8;
        const k = min(7, floor(t));
        const spot = (i) => (i < 0 ? offScrew : i > 6 ? PEG_IN : [CHIMES[i].x, CHIMES[i].y]);
        const [a, b] = [spot(k - 1), spot(k)];
        const f = t - k;
        const g = 0.8 * f + 0.2 * f * f;
        return { x: a[0] + (b[0] - a[0]) * g, y: a[1] + (b[1] - a[1]) * (k ? g : smooth(g * 1.6)) };
    },
};
RAILS.push({ id: 'chimes', kind: 'wires', t: trackThrough([offScrew, [606, -232], ...CHIMES.map((k) => [k.x, k.y]), PEG_IN]) });
/** Which way it goes at each row of pegs: -1 or 1. */
const chance = (n, row) => (speck(n, row, 77) < 0.5 ? -1 : 1);
/** How far over (in pegs) the `n`th ball is at a row. */
export const pegAt = (n, row) => {
    let s = 0;
    for (let j = 0; j < row; j++)
        s += chance(n, j);
    return s;
};
/** A peg every half beat; then in at one of the holes, counted, and out at the side. */
const pegs = {
    id: 'pegs', beats: 7,
    at: (u, n) => {
        const t = u * 7;
        const row = (j) => (j <= 0 ? PEG_IN : j > PEGS.rows ? [PEGS.x + PEGS.over * pegAt(n, PEGS.rows), PEGS.box] : [PEGS.x + PEGS.over * pegAt(n, j - 1), PEGS.y + (j - 1) * PEGS.down - 9]);
        if (t < 4.5) {
            const k = floor(t * 2);
            const f = t * 2 - k;
            const [a, b] = [row(k), row(k + 1)];
            return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f - (k ? 4 * 3.4 : 0) * f * (1 - f) };
        }
        const a = row(PEGS.rows + 1);
        if (t < 4.8)
            return { x: a[0], y: a[1] + ((t - 4.5) / 0.3) * 14, hid: t > 4.65 };
        const f = min(1, (t - 4.8) / 1.7);
        const mouth = [PEGS.out[0] - 16, PEGS.out[1] - 4];
        if (f < 1)
            return { x: a[0] + (mouth[0] - a[0]) * f, y: a[1] + 14 + (mouth[1] - a[1] - 14) * f, hid: true };
        const g = (t - 6.5) / 0.5;
        return { x: mouth[0] + 16 * g, y: mouth[1] + 4 * g };
    },
};
const first = [BARS[0].x, BARS[0].y];
const toStairs = joined('to the stairs', [roll('toStairs', 1.4, [PEGS.out, [352, -26], [350, -8], [338, 8]], 10, 'pipe'), fly(0.6, [338, 8], first, 6)]);
const stairs = {
    id: 'stairs', beats: 7,
    at: (u) => {
        const t = min(13.999, u * 14);
        const k = floor(t);
        const f = t - k;
        const [a, b] = [BARS[k], BARS[k + 1] ?? { x: 576, y: 106 }];
        return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f - 4 * 8 * f * (1 - f) };
    },
};
const offStairs = roll('offStairs', 1, [[576, 106], [584, 114], MEET], 20);
const toWok = roll('toWok', 1, [offScrew, [631, -224], [622, -202], [600, -184], rim(WOK, 1)], 12);
const wok = bowl('wok', 8, WOK, 1, 4);
const wokOut = spout(WOK);
const loopLeft = joined('the lone loop', [
    through(0.4, WOK),
    roll('loopLeft', 4, [wokOut, [500, -110], [476, -88], [456, -72], ...loopOf(436, -66, 25, -1, 16), [408, -62], [396, -48], [402, -26], [398, -6], [384, 10]], 14),
    fly(0.6, [384, 10], first, 6),
]);
const toKicker = joined('to the kicker', [through(0.3, WOK), roll('toKicker', 0.7, [wokOut, [522, -112], [546, -96], KICKER], 12)]);
const headOfHelter = coilAt(HELTER, 0);
const kicked = fly(2, KICKER, [headOfHelter.x, headOfHelter.y], 48, 'kicked');
const helter = coil('helter', 6, HELTER);
const footOfHelter = coilAt(HELTER, 1);
const offHelter = roll('offHelter', 1, [[footOfHelter.x, footOfHelter.y], [600, 114], MEET], 16);
const zigzag = joined('zigzag', RAMPS.map(([a, b], k) => joined('', [fly(0.25, k ? RAMPS[k - 1][1] : SWITCH, a, 0), roll(`ramp${k}`, 0.75, [a, b], 3, 'none')])));
const TIPS = 11;
const offRamps = RAMPS[7][1];
const pour = roll('pour', 2, [[632, -142], [640, -132], [664, -125], [692, -120]], 8);
/** Round the end, to the line. */
const back = roll('queue', 1, [[692, -120], [699, -112], [692, -105], [QUEUE.x + 2 * QUEUE.dx, QUEUE.y + 2 * QUEUE.dy]], 12, 'none');
RAILS.push({ id: 'line', kind: 'wires', t: trackThrough([[692, -120], [699, -112], [692, -105], [676, -98], [QUEUE.x, QUEUE.y]]) });
const inLine = (k) => ({ x: QUEUE.x + k * QUEUE.dx, y: QUEUE.y + k * QUEUE.dy });
/** Beats between one and the next into the basket: a third of the turns. */
const EACH = 4;
const place = (n) => floor(mod(n, 12) / EACH);
/** Into the basket, out when there are three, and into line: the three of them set off again as far apart as they came. */
const basket = {
    id: 'basket', beats: 14,
    at: (u, n) => {
        const i = place(n);
        const mine = i * EACH;
        const t = u * 14 + mine;
        const rest = [BASKET.x - 12 + i * 13, BASKET.y];
        if (t < mine + 1)
            return fly(1, offRamps, rest, 5).at(t - mine, 0);
        const out = TIPS + i * 0.5;
        const lip = [638, -156];
        if (t < out) {
            // (Sliding to the edge as it goes over.)
            const k = smooth((t - TIPS + 0.5) / (0.5 + i * 0.5));
            return { x: rest[0] + (lip[0] - rest[0]) * k, y: rest[1] + (lip[1] - rest[1]) * k };
        }
        if (t < out + 0.25)
            return fly(1, lip, [632, -142], 0).at((t - out) * 4, 0);
        if (t < out + 1.5)
            return pour.at((t - out - 0.25) / 1.25, 0);
        let ahead = 0;
        for (let k = 1; k <= i; k++)
            ahead += 1 - smooth((t - 14 - EACH * (k - 1) - 0.5) / 1);
        const p = inLine(ahead);
        const k = (t - out - 1.5) / 1;
        if (k >= 1)
            return p;
        const q = back.at(k, 0);
        const e = smooth((k - 0.4) / 0.6);
        return { x: q.x + (p.x - q.x) * e, y: q.y + (p.y - q.y) * e };
    },
};
const front = inLine(0);
const offLine = roll('offLine', 2, [[front.x, front.y], [643, -86], [638, -72], [648, -58], [headOfHelter.x, headOfHelter.y]], 8);
/** From one cymbal to the next, a beat each; and down a chute. */
const cymbals = joined('cymbals', [
    fly(1, MEET, CYMBALS[0], 12), fly(1, CYMBALS[0], CYMBALS[1], 16), fly(1, CYMBALS[1], CYMBALS[2], 16), fly(1, CYMBALS[2], CYMBALS[3], 16),
    joined('', [fly(0.5, CYMBALS[3], [622, 326], 8), roll('chute', 0.5, [[622, 326], [626, 344], [622, 364]], 30, 'pipe')]),
    fly(1, [622, 364], [DRUM.x, DRUM.y], 6),
]);
/** Or by the long way down, swinging from side to side. */
const snake = joined('snake', [
    roll('snake', 5, [MEET, [622, 140], [672, 150], [692, 162], [688, 178], [660, 186], [640, 196], [640, 212], [664, 222], [690, 234], [690, 252], [664, 262], [642, 274], [642, 290], [666, 300], [690, 312], [692, 334], [680, 352]], 14),
    fly(1, [680, 352], [DRUM.x, DRUM.y], 10),
]);
const offDrum = joined('off the drum', [fly(1, [DRUM.x, DRUM.y], [688, 444], 22), roll('home', 2, [[688, 444], [700, 451], [LIFT.x, LIFT.foot]], 10)]);
const lift = joined('lift', [
    { id: '', beats: LIFT.beats, at: (u) => ({ x: LIFT.x, y: LIFT.foot + (LIFT.top - LIFT.foot) * u }) },
    roll('over', 1, [[LIFT.x, LIFT.top], [708, -388], [696, -388], [sx, sy]], 14, 'none'),
]);
// --- the lower net ----------------------------------------------------------------------------------------
/** The great wooden wheel: how far out it carries them, its rim, how many pockets it has, how far it turns in a beat, and where they get in. */
export const WHEEL = { x: 284, y: 384, r: 72, rim: 82, pockets: 12, turn: PI / 12, from: (95 * PI) / 180, beats: 13 };
/** Archimedes' own: a screw in a slanting pipe, that lifts them. */
export const ARCHIMEDES = { a: [322, 296], b: [216, 78], beats: 11, r: 15 };
export const BELLS = [[338, 176], [316, 218], [342, 260]];
export const BOWLS = [{ x: 424, y: 326, rx: 42, deep: 13, under: 32 }, { x: 502, y: 366, rx: 36, deep: 12, under: 28 }, { x: 424, y: 414, rx: 40, deep: 13, under: 30 }];
export const GONG = { x: 572, y: 398, r: 28 };
/** The harp: where its strings are, from the left; and where a ball is at each beat. */
export const HARP = { strings: [384, 420, 456, 492, 528], top: 132, foot: 292 };
const there = HARP.strings.map((x, k) => [x, 158 + k * 9]);
const andBack = [...HARP.strings].reverse().map((x, k) => [x, 226 + k * 11]);
const [b1, b2, b3] = BOWLS;
const wheel = {
    id: 'wheel', beats: WHEEL.beats,
    at: (u) => {
        const a = WHEEL.from + WHEEL.turn * WHEEL.beats * u;
        return { x: WHEEL.x + WHEEL.r * cos(a), y: WHEEL.y + WHEEL.r * sin(a) };
    },
};
const [up, low] = [wheel.at(1, 0), wheel.at(0, 0)];
/** The other switch, at the top of the wheel. */
export const SECOND = [up.x, up.y];
const straight = roll('offWheel', 3, [SECOND, [332, 320], [360, 321], rim(b1, -1)], 10);
const { a: sa, b: sb } = ARCHIMEDES;
const archimedes = joined('archimedes', [
    roll('toScrew', 1, [SECOND, [316, 310], sa], 10, 'none'),
    { id: '', beats: ARCHIMEDES.beats, at: (u) => ({ x: sa[0] + (sb[0] - sa[0]) * u, y: sa[1] + (sb[1] - sa[1]) * u }) },
    roll('high', 2, [sb, [218, 64], [232, 62], [264, 78], [300, 98], [326, 124]], 14),
]);
const bells = joined('bells', [fly(1, [326, 124], BELLS[0], 3), fly(1, BELLS[0], BELLS[1], 14), fly(1, BELLS[1], BELLS[2], 14), fly(1, BELLS[2], [366, 298], 14), fly(1, [366, 298], rim(b1, -1), 2)]);
/** Along the strings of a harp, one to a beat, and back along them lower down. */
const across = (id, at) => {
    RAILS.push({ id, kind: 'wires', t: trackThrough(at) });
    return {
        id: '', beats: at.length - 1,
        at: (u) => {
            const t = min(at.length - 1.0001, u * (at.length - 1));
            const k = floor(t);
            const f = t - k;
            // (Held up a moment by each.)
            const g = 0.75 * f + 0.25 * f * f;
            return { x: at[k][0] + (at[k + 1][0] - at[k][0]) * g, y: at[k][1] + (at[k + 1][1] - at[k][1]) * g };
        },
    };
};
const strings = joined('harp', [
    roll('toHarp', 1, [[326, 124], [340, 138], [360, 150], there[0]], 10),
    across('harp1', there),
    roll('roundHarp', 2, [there[4], [548, 198], [560, 206], [552, 217], andBack[0]], 10),
    across('harp2', andBack),
    roll('offHarp', 2, [andBack[4], [372, 276], [366, 292], [374, 312], rim(b1, -1)], 8),
]);
const long = [
    joined('chute1', [through(0.25, b1), roll('c1', 0.75, [spout(b1), [440, 362], rim(b2, -1)], 8)]),
    bowl('bowl2', 5, b2, -1, 3.5),
    joined('chute2', [through(0.25, b2), fly(0.75, spout(b2), [GONG.x - 17, GONG.y + 6], 8)]),
    fly(2, [GONG.x - 17, GONG.y + 6], rim(b3, 1), 3, 'off the gong'),
];
const short = [joined('chute3', [through(0.3, b1), roll('c3', 0.7, [spout(b1), [432, 380], [452, 398], rim(b3, 1)], 10)])];
const homeward = [bowl('bowl3', 5, b3, 1, 3.5), joined('home again', [through(0.5, b3), roll('c4', 6.5, [spout(b3), [408, 452], [372, 454], [320, 456], [low.x, low.y]], 6)])];
const intoOne = bowl('bowl1', 5, b1, -1, 3.5);
/** Whose turn is which (see the top): found by trying them all. */
const TURNS = ['basket', 'bells', 'bells', 'kick', 'basket', 'bells', 'loop', 'left', 'basket', 'loop', 'left', 'left'];
const DOWN = {
    left: [run, loops, paddles, toPegs, pegs, toStairs, stairs, offStairs],
    bells: [twist, screw, chimes, pegs, toStairs, stairs, offStairs],
    loop: [twist, screw, toWok, wok, loopLeft, stairs, offStairs],
    kick: [twist, screw, toWok, wok, toKicker, kicked, helter, offHelter],
    basket: [zigzag, basket, offLine, helter, offHelter],
};
const long_ = (w) => w.reduce((s, l) => s + l.beats, 0);
/** (They meet one to a beat, and go on by turns.) */
const wholeWay = (kind, turn) => [...DOWN[kind], (turn + long_(DOWN[kind])) % 2 ? snake : cymbals, offDrum, lift];
const flip = { left: 'bells', bells: 'left', loop: 'loop', kick: 'kick', basket: 'basket' };
export const HIGH = { every: 1, ways: TURNS.map(wholeWay), over: TURNS.map((k, i) => wholeWay(flip[k], i)) };
const LOWER = [[[straight], long], [[archimedes, bells], short], [[straight], short], [[archimedes, strings], long]];
const lowWay = ([a, b]) => [wheel, ...a, intoOne, ...b, ...homeward];
const LOW_WAYS = LOWER.map(lowWay);
export const LOW = { every: 2, ways: LOW_WAYS, over: LOW_WAYS };
/** How long each way is. */
const LENGTHS = new Map();
export const lengthOf = (w) => {
    let l = LENGTHS.get(w);
    if (l === undefined)
        LENGTHS.set(w, (l = long_(w)));
    return l;
};
/**
 * The ball that set off `n`th has been others before: each time it's back it
 * has another turn. Its name is what's the same all along.
 */
const NAMES = new Map();
function nameOf(net, n) {
    let q = NAMES.get(net);
    if (!q) {
        const P = net.ways.length;
        const on = net.ways.map((w) => Math.round(lengthOf(w) / net.every));
        // How far on each is after going every way once, and so when it's all the same again.
        let [r, round] = [0, 0];
        do {
            round += on[r];
            r = round % P;
        } while (r);
        const names = new Array(round).fill(-1);
        let next = 0;
        for (let k = 0; k < round; k++) {
            if (names[k] >= 0)
                continue;
            let i = k;
            while (names[i] < 0) {
                names[i] = next;
                i = (i + on[i % P]) % round;
            }
            next++;
        }
        NAMES.set(net, (q = { names, round }));
    }
    return q.names[mod(n, q.round)];
}
/** How many balls there are. */
export const countOf = (net) => net.ways.reduce((s, w) => s + lengthOf(w), 0) / net.ways.length / net.every;
const never = () => false;
/** Where the `n`th to set off is, `age` beats after. */
function onWay(way, n, age) {
    let t = age;
    for (const l of way) {
        if (t < l.beats)
            return { ...l.at(t / l.beats, n), leg: l.id };
        t -= l.beats;
    }
    const l = way[way.length - 1];
    return { ...l.at(1, n), leg: l.id };
}
const LONGEST = new Map();
/** Every ball there is, at a beat. `over`: whether the switch was thrown over at that beat. */
export function ballsAt(net, beat, over = never) {
    let most = LONGEST.get(net);
    if (most === undefined)
        LONGEST.set(net, (most = max(...net.ways.map(lengthOf))));
    const out = [];
    const P = net.ways.length;
    for (let n = floor(beat / net.every); n * net.every > beat - most; n--) {
        const at = n * net.every;
        const way = (over(at) ? net.over : net.ways)[mod(n, P)];
        if (beat - at < lengthOf(way))
            out.push({ ...onWay(way, n, beat - at), id: nameOf(net, n), n });
    }
    return out;
}
/** Only one of them, by its name. */
export function oneAt(net, id, beat, over = never) {
    // (Nobody's away longer than this.)
    for (let n = floor(beat / net.every); n * net.every > beat - 90; n--) {
        if (nameOf(net, n) !== id)
            continue;
        const at = n * net.every;
        const way = (over(at) ? net.over : net.ways)[mod(n, net.ways.length)];
        if (beat - at < lengthOf(way))
            return onWay(way, n, beat - at);
    }
    return null;
}
/** Where one of them was, a little before: `by` beats. (On this way down, or up from the last.) */
export function before(net, b, beat, by, over = never) {
    const at = b.n * net.every;
    const age = beat - at - by;
    return age < 0 ? null : onWay((over(at) ? net.over : net.ways)[mod(b.n, net.ways.length)], b.n, age);
}
/** When (in each round of turns) balls begin a leg. */
const BEGINS = new Map();
/** Beats since a leg was last begun by any ball (whatever it strikes there, it's just struck). `off`: that far into it. */
export function struck(net, leg, beat, off = 0, over = false) {
    const key = `${net === HIGH}${over}${leg}`;
    let all = BEGINS.get(key);
    if (!all) {
        all = (over ? net.over : net.ways).flatMap((w, r) => {
            let t = r * net.every;
            const at = [];
            for (const l of w) {
                if (l.id === leg)
                    at.push(t);
                t += l.beats;
            }
            return at;
        });
        BEGINS.set(key, all);
    }
    const round = net.ways.length * net.every;
    let least = Infinity;
    for (const t of all)
        least = min(least, mod(beat - t - off, round));
    return least;
}
/** Which of the holes under the pegs balls have just gone in at, and how long ago. */
export function dropped(beat, over = false) {
    const out = [];
    const ways = over ? HIGH.over : HIGH.ways;
    for (let n = floor(beat) - 14 - 9; n <= floor(beat) - 14; n++) {
        if (!ways[mod(n, 12)].includes(pegs))
            continue;
        const ago = beat - n - 14 - 4.5;
        if (ago >= 0)
            out.push({ hole: pegAt(n, PEGS.rows) / 2 + 4, ago });
    }
    return out;
}
/** Beats since each of the pegs in reach was hit: row and place, as `pegAt` counts them. */
export function rung(beat, over = false) {
    const out = [];
    const ways = over ? HIGH.over : HIGH.ways;
    for (let n = floor(beat) - 14 - 6; n <= floor(beat) - 14; n++) {
        if (!ways[mod(n, 12)].includes(pegs))
            continue;
        for (let row = 0; row < PEGS.rows; row++) {
            const ago = beat - n - 14 - (row + 1) / 2;
            if (ago >= 0 && ago < 1.5)
                out.push({ row, at: pegAt(n, row), ago });
        }
    }
    return out;
}
/** How far the basket's tipped, 0..1. */
export function tipped(beat) {
    // (The first of three gets to the end of the ramps 8 beats after it set off.)
    let t = mod(beat - 8, 12);
    if (t < 6)
        t += 12;
    return smooth(t - TIPS + 0.5) * (1 - smooth((t - TIPS - 1.1) / 0.8));
}
/** How far round the paddles are (radians), so that there's always one under the ball. */
export const paddlesAt = (beat) => -(((beat - 11) * 75 + 100) * PI) / 180;
/** Balls by the look of them: one's blue, some have the student's colours, the rest are orange, red, yellow or steel. */
export const lookOf = (id) => (id === 0 ? 'blue' : id % 9 === 4 ? 'theirs' : ['steel', 'orange', 'steel', 'red', 'steel', 'yellow'][floor(speck(id, 3, 5) * 6)]);
