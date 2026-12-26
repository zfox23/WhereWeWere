/**
 * Band Class art — the ball machine as it's seen: after George Rhoads's in
 * Boston, and the wooden ones people build at home. It's painted twice as finely
 * as the hall it stands in, in half px (`sharpen` in stage.ts, `sharply` in
 * pixel.ts); where its balls are is worked out in `rolling.ts`.
 */
import { Px, SHARP, blunted, hex, mix, sharply, sharplyKept, shine } from '../pixel';
import { rough, speck, tone } from './canvas';
import { bar } from './lights';
import { tones } from './land';
import { ARCHIMEDES, BARS, BASKET, BELLS, HARP, BOWLS, CHIMES, CYMBALS, DRUM, GONG, HELTER, HIGH, KICKER, LIFT, LOW, PADDLES, PEGS, RAILS, RAMPS, SCREW, SECOND, SWITCH, WHEEL, WOK, ballsAt, before, coilAt, dropped, lookOf, paddlesAt, pegAt, rung, smooth, struck, tipped, } from './rolling';
import { INK, box, ell, glowAt, mod, paint, poly, ramp, screen, sharpen } from './stage';
const { abs, atan2, ceil, cos, exp, floor, hypot, max, min, round, sin, sqrt, PI } = Math;
const clampTo = (v, most) => max(0, min(most, v));
/** Its front corners, at its foot and at its top (half px). */
export const FRAME = { foot: 492, top: -424, l0: 144, l1: 204, r0: 816, r1: 756 };
const frameAt = (y) => {
    const u = (FRAME.foot - y) / (FRAME.foot - FRAME.top);
    return [FRAME.l0 + (FRAME.l1 - FRAME.l0) * u, FRAME.r0 + (FRAME.r1 - FRAME.r0) * u];
};
/** What everything's fixed to: poles from top to bottom, at the back. */
const POLES = [350, 470, 590];
/** Half px to the room's own. */
const h = (v) => v / SHARP;
/** A colour of the song: red for its lowest, by way of yellow and green to blue for its highest. */
const noteOf = (u) => {
    const stops = tones('#ff4a44', '#ff9a3c', '#ffe04a', '#5ade7a', '#4ac8f0', '#8a7aff');
    const v = u * (stops.length - 1);
    const i = min(stops.length - 2, floor(v));
    return mix(stops[i], stops[i + 1], v - i);
};
// --- the great wheel ---------------------------------------------------------------------------------
/** It looks the same again after a sixth of a turn, so it's kept in as many steps as that takes, as which of its colours goes where. */
const STEPS = 72;
const HALF = 94;
const WIDE = HALF * 2 + 1;
const stampOf = (all) => {
    const at = new Int32Array(all.length);
    let n = 0;
    for (let i = 0; i < all.length; i++)
        if (all[i])
            at[n++] = i;
    const some = at.slice(0, n);
    return { at: some, col: Uint8Array.from(some, (i) => all[i] - 1) };
};
const turned = [];
function wheelAt(n) {
    const was = turned[n];
    if (was)
        return was;
    const out = new Uint8Array(WIDE * WIDE);
    const turn = (n / STEPS) * (PI / 3);
    for (let j = -HALF; j <= HALF; j++)
        for (let i = -HALF; i <= HALF; i++) {
            const r = hypot(i, j);
            if (r > 92)
                continue;
            const at = atan2(j, i);
            const a = mod((at - turn) / (2 * PI), 1);
            const inRim = r > 58;
            const tooth = mod(a * 48, 1);
            if (r > WHEEL.rim && (tooth > 0.6 - (r - WHEEL.rim) * 0.012 || tooth < (r - WHEEL.rim) * 0.012))
                continue;
            const spoke = abs(mod(a * 6, 1) - 0.5) * ((2 * PI) / 6) * r;
            const thick = 6.4 - (r / 58) * 1.4;
            if (!inRim && r > 17 && spoke > thick)
                continue;
            // (Its grain goes round with it, in boards that meet between the spokes.)
            const grain = rough(inRim ? mod(a * 6, 1) * 7 : r / 16, inRim ? r / 3 : spoke / 1.7, 411, 3) - 0.5;
            const lit = (-cos(at) * 0.5 - sin(at)) * 0.14;
            let v = 0.56 + grain * 0.62 + lit;
            if (r > WHEEL.rim)
                v += -0.12 + (tooth < 0.12 ? 0.22 : tooth > 0.42 ? -0.2 : 0);
            else if (r > 80)
                v = 0.24;
            else if (inRim && r < 60)
                v = 0.92;
            else if (inRim && r < 61.5)
                v = 0.3;
            else if (inRim && mod(a * 6, 1) * r < 1.1)
                v = 0.16;
            else if (inRim && hypot(mod(a * 6 + 0.06, 1) * r - 6, 3 * sin(r * 1.1)) < 1.6 && (abs(r - 65) < 1.4 || abs(r - 78) < 1.4))
                v = 0.05;
            else if (!inRim && r > 17)
                v += spoke > thick - 1.3 ? -0.34 : spoke < 0.9 ? 0.16 : 0;
            else if (r <= 17)
                v = r > 15 ? 0.16 : r > 13 ? 0.95 : r < 4.6 ? (r < 2.4 ? 0.95 : 0.08) : abs(r - 9.5) < 1.6 && mod(a * 6, 1) < 0.3 ? 0.1 : 0.72 + lit;
            let col = 1 + clampTo(floor(v * 7), 6);
            if (inRim) {
                // The pockets they ride in: lined with felt.
                const d = hypot((mod((a - WHEEL.from / (2 * PI)) * 12 + 0.5, 1) - 0.5) * ((2 * PI) / 12) * r, r - WHEEL.r);
                if (d < 8.6)
                    col = d > 7.4 ? 2 : d > 6.2 ? 8 : 9;
            }
            out[(j + HALF) * WIDE + i + HALF] = col;
        }
    return (turned[n] = stampOf(out));
}
/** Archimedes' screw, the same way: how many steps between one turn of it and the next. */
const CLIMB = 40;
const climbed = [];
const SCREWED = (() => {
    const { a, b, r } = ARCHIMEDES;
    return { mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, w: ceil(abs(a[0] - b[0]) / 2 + r + 4), t: ceil(abs(a[1] - b[1]) / 2 + r + 4) };
})();
/** Its colours: glass (lit, shaded, a gleam, and next to nothing), the blade (light, middle, dark, and the far side), the post. */
function screwAt(n) {
    const was = climbed[n];
    if (was)
        return was;
    const { a, b, r } = ARCHIMEDES;
    const { mx, my, w, t } = SCREWED;
    const l = hypot(b[0] - a[0], b[1] - a[1]);
    const [dx, dy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const pitch = (l / ARCHIMEDES.beats) * 2;
    const out = new Uint8Array((w * 2 + 1) * (t * 2 + 1));
    for (let j = -t, k = 0; j <= t; j++)
        for (let i = -w; i <= w; i++, k++) {
            const s = (i + mx - a[0]) * dx + (j + my - a[1]) * dy;
            const e = -(i + mx - a[0]) * dy + (j + my - a[1]) * dx;
            if (s < 0 || s > l || abs(e) > r)
                continue;
            const side = e / r;
            // The near edge of the blade goes one way across, and the far edge the other.
            const near = mod(s / pitch - n / CLIMB + Math.asin(side) / (2 * PI), 1);
            const farther = mod(s / pitch - n / CLIMB + 0.5 - Math.asin(side) / (2 * PI), 1);
            out[k] = abs(side) > 0.9 ? (side < 0 ? 1 : 2) : near < 0.13 ? (near < 0.03 ? 5 : near < 0.09 ? 6 : 7) : abs(e) < 2.5 ? (e < 0 ? 9 : 10) : farther < 0.1 ? 8 : abs(side + 0.5) < 0.12 ? 3 : 4;
        }
    return (climbed[n] = stampOf(out));
}
/** A gear, in as many steps as it takes to look the same again (arms go into its teeth evenly). Colours: a ramp's five, then ink. */
const cut = new Map();
const GEAR_STEPS = 24;
function gearAt(r, teeth, arms, turn) {
    const n = mod(round(mod((turn / (2 * PI)) * arms, 1) * GEAR_STEPS), GEAR_STEPS);
    const key = `${r}|${teeth}|${arms}|${n}`;
    const was = cut.get(key);
    if (was)
        return was;
    const half = r + 5;
    const out = new Uint8Array((half * 2 + 1) ** 2);
    for (let j = -half, k = 0; j <= half; j++)
        for (let i = -half; i <= half; i++, k++) {
            const e = hypot(i, j);
            const a = mod(atan2(j, i) / (2 * PI) - n / GEAR_STEPS / arms, 1);
            if (e > r + 4 || (e > r && abs(mod(a * teeth, 1) - 0.5) > 0.29 - (e - r) * 0.03))
                continue;
            if (e > r * 0.32 && e < r * 0.76 && abs(mod(a * arms, 1) - 0.5) * ((2 * PI) / arms) * e > 2.4)
                continue;
            out[k] = 1 + (e < 2.2 ? 5 : e > r ? 1 : e > r * 0.92 ? 3 : e > r * 0.78 ? (i + j < 0 ? 4 : 2) : i + j < 0 ? 3 : 1);
        }
    const st = stampOf(out);
    cut.set(key, st);
    return st;
}
/** Lay one down on a picture as big as it is: `cols` as the picture keeps them. */
function stamp(z, s, wide, dx, dy, cols) {
    const d = new Uint32Array(z.data.buffer);
    for (let i = 0; i < s.at.length; i++) {
        const x = s.at[i] % wide;
        d[((s.at[i] - x) / wide + dy) * z.w + x + dx] = cols[s.col[i]];
    }
}
const word = (v, a = 255) => ((a << 24) | (round(v[2]) << 16) | (round(v[1]) << 8) | round(v[0])) >>> 0;
// --- all of it ---------------------------------------------------------------------------------------------
/** When the switch was last thrown, and which way: kept from one painting of the room to the next, since throwing it has the room painted again. */
let thrown = null;
export function contraption(c, o) {
    const p = sharpen(c, 56, -248, 368, 508);
    const { on, late, haze } = o;
    const k = (v) => ramp((typeof v === 'string' ? hex(v) : v).map((q, i) => (q * o.light[i]) / 255));
    const TUBE = k('#a4cbdc');
    const POLE = k('#7ea4b8');
    const WOOD = k('#dcae6c');
    const DARK = k('#a8703c');
    const [RED, PURPLE, TEAL, AMBER, BLUE, GREY, ORANGE, YELLOW, GREEN, PINK] = ['#d83c34', '#8a56c4', '#2a8f94', '#e88a24', '#2f72bc', '#5c6c84', '#f0743a', '#f4cc3c', '#3f9a58', '#e0709a'].map(k);
    const BRASS = k('#dca842');
    const COPPER = k('#c8703c');
    const WHITE = k('#f0ece2');
    const STEEL = k('#a8b4c4');
    /** What's in front of balls on the far side of what they go round. */
    const fore = new Uint8Array(p.w * p.h);
    const isFore = (x, y) => {
        const [i, j] = [x + p.ox, y + p.oy];
        return i >= 0 && j >= 0 && i < p.w && j < p.h && fore[j * p.w + i] === 1;
    };
    /** Paint something that's in front of them. */
    const infront = (draw) => {
        const q = Object.assign(new Px(p.w, p.h), { ox: p.ox, oy: p.oy });
        draw(q);
        for (let i = 0; i < fore.length; i++)
            if (q.data[i * 4 + 3])
                fore[i] = 1;
        p.blit(q, -p.ox, -p.oy);
    };
    /** A round bar from one place to another, `w` thick. */
    const tube = (q, [x0, y0], [x1, y1], w, r) => {
        const n = ceil(max(abs(x1 - x0), abs(y1 - y0)));
        const flat = abs(x1 - x0) > abs(y1 - y0);
        for (let i = 0; i <= n; i++)
            for (let j = 0; j < w; j++) {
                const u = w < 2 ? 0.4 : j / (w - 1);
                const col = r[w < 3 ? (j ? 1 : 3) : u < 0.12 ? 2 : u < 0.36 ? 4 : u < 0.55 ? 3 : u < 0.76 ? 2 : u < 0.95 ? 1 : 0];
                const [x, y] = [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n];
                q.set(flat ? x : x + j - (w - 1) / 2, flat ? y + j - (w - 1) / 2 : y, col);
            }
    };
    /** A clamp, where two of them cross. */
    const clamp = (q, x, y, r = GREY) => {
        q.rect(x - 4, y - 4, 9, 9, r[1]);
        q.rect(x - 4, y - 4, 9, 1, r[3]);
        q.rect(x - 4, y - 4, 1, 9, r[3]);
        q.rect(x - 4, y + 4, 9, 1, r[0]);
        q.rect(x - 1, y - 1, 3, 3, r[4]);
        q.set(x, y, r[0]);
    };
    /** From something to the nearest pole, so that nothing hangs from nothing. */
    const held = (q, x, y, to) => {
        const pole = to ?? [...POLES].sort((a, b) => abs(a - x) - abs(b - x))[0];
        tube(q, [x, y], [pole, y], 3, GREY);
        clamp(q, pole, y);
    };
    /** Bolts at these places. */
    const bolts = (q, at, r = GREY) => {
        for (const [x, y] of at) {
            q.rect(x - 1, y - 1, 3, 3, r[1]);
            q.set(x - 1, y - 1, r[4]);
            q.set(x + 1, y + 1, r[0]);
        }
    };
    /** Where the lamps along the rails are (in the room's px), and each one's colour. */
    const bulbs = [];
    const COLOUR = {
        run: RED, loops: RED, toPegs: RED, twist: PURPLE, chimes: TEAL, toStairs: BLUE, offStairs: BLUE, toWok: PINK, loopLeft: PINK, toKicker: YELLOW, pour: AMBER, line: AMBER, offLine: AMBER,
        offHelter: GREEN, snake: GREEN, home: BLUE, offWheel: DARK, high: PURPLE, toHarp: WHITE, harp1: WHITE, roundHarp: WHITE, harp2: WHITE, offHarp: WHITE, c1: DARK, c3: DARK, c4: DARK,
    };
    /** Two wires under the middles of the balls, tied together. */
    const wires = (q, t, cols, id) => {
        const n = t.length;
        const way = (s) => {
            const [a, b] = [max(0, s - 3), min(n, s + 3)];
            const l = hypot(t.x[b] - t.x[a], t.y[b] - t.y[a]) || 1;
            return [(t.x[b] - t.x[a]) / l, (t.y[b] - t.y[a]) / l];
        };
        // Under them wherever it's flattest: and on that side all the way.
        let [flattest, s0] = [0, 1];
        for (let s = 0; s <= n; s += 3)
            if (abs(way(s)[0]) > flattest + 0 || !s)
                [flattest, s0] = [abs(way(s)[0]), way(s)[0] > 0 ? 1 : -1];
        const at = (s) => {
            const [dx, dy] = way(s);
            // (One that swings from side to side has its balls between two walls: it's always underneath.)
            const e = s0;
            const [nx, ny] = BENDY.has(id) ? [0, 1] : [-dy * e, dx * e];
            const [x, y] = [t.x[s] + nx * 6.5, t.y[s] + ny * 6.5];
            return BENDY.has(id) ? [x, y, x + 1.5, y - 4.5, nx, ny] : [x, y, x + 3 * abs(dy) * (nx > 0 ? -1 : 1), y - 4.5 * abs(dx), nx, ny];
        };
        for (const lay of [0, 1, 2])
            for (let s = 0; s <= n; s++) {
                const [x, y, fx, fy, nx, ny] = at(s);
                if (lay === 0) {
                    q.set(fx, fy, mix(cols[3], haze, 0.25));
                    q.set(fx + nx, fy + ny, mix(cols[1], haze, 0.15));
                }
                else if (lay === 1) {
                    if (mod(s, 11) === 5)
                        for (const e of [0, 1])
                            q.line(fx + e * ny, fy - e * nx, x + e * ny, y - e * nx, cols[e ? 0 : 1]);
                }
                else {
                    q.set(x - nx, y - ny, cols[4]);
                    q.set(x, y, cols[2]);
                    q.set(x + nx, y + ny, cols[1]);
                    q.set(x + nx * 1.9, y + ny * 1.9, cols[0], 0.6);
                    if (mod(s, 22) === 16) {
                        q.rect(x + nx * 3 - 1, y + ny * 3 - 1, 3, 3, mix(cols[4], [255, 255, 255], 0.4));
                        bulbs.push({ x: h(x + nx * 3), y: h(y + ny * 3), col: cols[2] });
                    }
                }
            }
    };
    const glass = (q, t, r = 8) => {
        for (let s = 0; s <= t.length; s++) {
            for (let i = -r; i <= r; i++)
                q.set(t.x[s] + i, t.y[s], [214, 236, 244], 0.06);
            q.set(t.x[s] - r, t.y[s], TUBE[1]);
            q.set(t.x[s] + r, t.y[s], TUBE[0]);
            q.set(t.x[s] - r + 3, t.y[s], [255, 255, 255], 0.4);
        }
        for (const s of [0, t.length]) {
            q.rect(t.x[s] - r - 1, t.y[s] - 2, r * 2 + 3, 5, BRASS[1]);
            q.rect(t.x[s] - r - 1, t.y[s] - 2, r * 2 + 3, 1, BRASS[4]);
        }
    };
    /** A coil round a post: the half that's nearer to us, or the half that's further. */
    const coil = (q, a, r, front, thick = 1) => {
        const n = 2400;
        for (let s = 0; s <= n; s++) {
            const b = coilAt(a, s / n);
            if (!!b.back === front)
                continue;
            const wide = a.wide[0] + (a.wide[1] - a.wide[0]) * (s / n);
            const out = 1 + 2 / wide;
            const [x, y] = [a.x + (b.x - a.x) * out, b.y + 6.5];
            q.set(x, y, r[front ? 4 : 2]);
            q.set(x, y + 1, r[front ? 2 : 1]);
            q.set(x, y + 2, r[front ? 1 : 0]);
            if (thick > 1)
                for (let j = 3; j < 2 + thick; j++)
                    q.set(x, y + j, r[0]);
        }
    };
    // --- what stands still --------------------------------------------------------------------------------------
    // What it stands on: steel plates, painted blue.
    for (let y = 454; y < 482; y++) {
        const u = (y - 454) / 28;
        const e = 46 * u;
        for (let x = round(200 - e); x < 760 + e; x++) {
            // (In plates, with a line between them.)
            const across = (x - 480) / (560 + 92 * u) * 9 + 20.5;
            const line = abs(mod(across + 0.5, 1) - 0.5) * 70 < 0.8 || y === 466;
            p.set(x, y, line ? BLUE[0] : abs(mod(across + 0.5, 1) - 0.5) * 70 < 2 || y === 467 ? BLUE[3] : tone([BLUE[0], BLUE[1], mix(BLUE[1], BLUE[2], 0.6), BLUE[2]], 0.42 + u * 0.3 + (rough(x / 30, y / 7, 401, 3) - 0.5) * 0.6, x, y));
        }
    }
    p.rect(154, 481, 652, 1, BLUE[4]);
    p.rect(154, 482, 652, 1, BLUE[3]);
    for (let y = 483; y < 502; y++)
        for (let x = 154; x < 806; x++)
            p.set(x, y, tone([GREY[0], mix(GREY[0], GREY[1], 0.5), GREY[1]], 0.62 - (y - 483) * 0.022 + (rough(x / 9, y / 5, 402, 2) - 0.5) * 0.5, x, y));
    p.rect(154, 501, 652, 1, INK);
    bolts(p, Array.from({ length: 16 }, (_, i) => [172 + i * 41, 498]));
    const words = 'ALL OF IT GOES ROUND AND ROUND';
    for (let i = 0; i < words.length; i++) {
        const q = new Px(3, 5);
        q.text(0, 0, words[i], YELLOW[2]);
        for (let y = 0; y < 5; y++)
            for (let x = 0; x < 3; x++)
                if (q.data[(y * 3 + x) * 4 + 3]) {
                    p.rect(362 + i * 8 + x * 2, 485 + y * 2, 2, 2, YELLOW[y < 2 ? 3 : 2]);
                }
    }
    // The frame at the back, the poles, and the wires that keep it square.
    const back = (y, e) => frameAt(y)[e] + (e ? -30 : 30);
    for (const [a, b] of [[-404, -160], [-160, 150], [150, 440]])
        for (const e of [0, 1]) {
            p.line(back(a, e), a, back(b, e) + (e ? -60 : 60), b, mix(POLE[1], haze, 0.35));
        }
    for (const e of [0, 1])
        tube(p, [back(460, e), 460], [back(-410, e), -410], 6, POLE);
    for (const x of POLES)
        tube(p, [x, -412], [x, 460], 4, POLE);
    for (const y of [-404, -196, 14, 300]) {
        tube(p, [back(y, 0), y], [back(y, 1), y], 4, POLE);
        for (const x of POLES)
            clamp(p, x, y);
    }
    // Sheets of orange, held up on arms; a yellow moon, a blue one, and a red.
    for (const [pts, r, arm] of SHEETS) {
        const r2 = { orange: ORANGE, yellow: YELLOW, blue: BLUE, red: RED }[r];
        const [mx, my] = [0, 1].map((i) => pts.reduce((s, q) => s + q[i], 0) / pts.length);
        if (arm)
            held(p, mx, my, arm > 1 ? arm : undefined);
        paint(p, poly(pts), r2, { sh: 2, hi: 2, line: false });
        bolts(p, pts.map(([x, y]) => [x + (mx - x) * 0.18, y + (my - y) * 0.18]), r2);
    }
    for (const [x, y, r, col] of [[226, -386, 15, YELLOW], [420, -20, 11, BLUE], [212, 14, 9, RED]]) {
        paint(p, ell(x, y, r), col, { sh: 3, hi: 2, line: false });
        bolts(p, [[x, y]], col);
    }
    held(p, 409, -20);
    held(p, 512, -10, 470);
    tube(p, [444, 4], [470, 4], 3, GREY);
    // --- the ways down: the ramps, on a board of their own ---
    for (const e of [0, 1])
        tube(p, [664 + e * 12, -374], [664 + e * 12, -198], 4, DARK);
    for (const [i, [a, b]] of RAMPS.entries()) {
        const d = b[0] > a[0] ? 1 : -1;
        for (let q = -5; q <= abs(b[0] - a[0]) + 3; q++) {
            const [x, y] = [a[0] + q * d, a[1] + (q * 10) / 44 + 6];
            const grain = rough(x / 9, i * 3, 421, 2) > 0.52 ? 1 : 0;
            p.set(x, y - 3, mix(WOOD[3], haze, 0.2));
            p.set(x, y, WOOD[4]);
            p.set(x, y + 1, WOOD[2 + grain]);
            p.set(x, y + 2, WOOD[2]);
            p.set(x, y + 3, WOOD[1]);
            p.set(x, y + 4, WOOD[0]);
        }
        // A block at the end of each to knock against, with a nail in it.
        p.rect(b[0] + (d > 0 ? 7 : -10), b[1] - 8, 4, 17, RED[1]);
        p.rect(b[0] + (d > 0 ? 7 : -10), b[1] - 8, 1, 17, RED[3]);
        p.set(b[0] + (d > 0 ? 8 : -8), b[1] - 3, WHITE[4]);
    }
    // The bar the chimes hang from.
    tube(p, [318, -322], [562, -322], 4, GREY);
    for (const x of [350, 470])
        clamp(p, x, -322);
    for (const { x } of CHIMES)
        p.rect(x - 1, -320, 3, 3, BRASS[2]);
    // The corkscrew, round its post.
    coil(p, SCREW, PURPLE, false);
    infront((q) => {
        tube(q, [SCREW.x, -392], [SCREW.x, -216], 7, GREY);
        paint(q, ell(SCREW.x, -394, 7), BRASS, { sh: 3, hi: 2 });
        coil(q, SCREW, PURPLE, true);
    });
    held(p, 600, -220, 590);
    // The board of pegs, behind perspex: every way a ball could go.
    {
        const [x0, y0, x1, y1] = [186, -206, 338, PEGS.box];
        for (let y = y0; y < y1; y++)
            for (let x = x0; x < x1; x++)
                p.set(x, y, mix([232, 244, 250], haze, 0.4), 0.2 + (mod(x + y, 41) < 3 ? 0.12 : 0));
        for (const [a, b, w, q] of [[x0 - 4, y0, 5, y1 - y0], [x1 - 1, y0, 5, y1 - y0]])
            paint(p, box(a, b, w, q), WOOD, { sh: 1, hi: 1 });
        for (const y of [y0 - 5]) {
            paint(p, box(x0 - 4, y, 60, 5), WOOD, { sh: 1, hi: 1 });
            paint(p, box(290, y, 52, 5), WOOD, { sh: 1, hi: 1 });
        }
        for (let row = 0; row < PEGS.rows; row++)
            for (let i = -8; i <= 8; i++) {
                if (mod(i + row, 2))
                    continue;
                const [x, y] = [PEGS.x + i * PEGS.over, PEGS.y + row * PEGS.down];
                p.rect(x - 1, y - 1, 3, 3, BRASS[1]);
                p.rect(x - 1, y - 1, 2, 2, BRASS[3]);
                p.set(x - 1, y - 1, BRASS[4]);
                p.set(x + 2, y + 2, INK, 0.25);
            }
        // Nine holes, and what's under them: it counts, and hands them on.
        for (let i = 0; i <= 9; i++)
            p.rect(PEGS.x - 73 + i * 16, y1 - 13, 2, 13, WOOD[1]);
        paint(p, box(x0 - 6, y1, 158, 42), k('#3a4a78'), { sh: 4, hi: 2 });
        for (let i = 0; i < 9; i++) {
            p.rect(PEGS.x - 70 + i * 16, y1, 12, 4, INK);
            p.rect(PEGS.x - 70 + i * 16, y1 + 12, 12, 22, k('#232c50')[1]);
        }
        paint(p, box(334, -46, 12, 22), BRASS, { sh: 2, hi: 2 });
        p.rect(337, -43, 9, 14, INK);
        held(p, x1 + 2, -110);
        held(p, x1 + 2, -190);
        bolts(p, [[x0 - 1, y1 + 6], [x0 - 1, y1 + 36], [x1 - 7, y1 + 36]], WHITE);
    }
    // The great copper pan, that they go round and round in.
    const basin = (b, r, wood) => {
        const ry = b.rx * 0.33;
        const tall = b.under - 3;
        for (let j = 0; j < tall; j++) {
            const half = j > tall * 0.72 ? 5 + (tall - j) * 0.3 : b.rx * sqrt(max(0, 1 - (j / (tall * 0.78)) ** 2)) + (j < 5 ? 2 : 0);
            for (let i = -round(half); i <= half; i++) {
                const v = 0.6 - (i / b.rx) * 0.3 - (j / tall) * 0.16 + (abs(i + half * 0.45) < half * 0.12 ? 0.2 : 0);
                const n = wood ? (rough(i / 18, j / 2.6, 403, 3) - 0.5) * 0.5 : (speck(floor((i + (floor(j / 4) % 2) * 3) / 6), floor(j / 4), 405) - 0.5) * 0.34;
                p.set(b.x + i, b.y + j + ry * 0.5 * sqrt(max(0, 1 - (i / b.rx) ** 2)), tone(r, v + n, b.x + i, b.y + j));
            }
        }
        for (let j = -ceil(ry) - 2; j <= ry + 2; j++)
            for (let i = -b.rx - 3; i <= b.rx + 3; i++) {
                const d = hypot(i / (b.rx + 2.6), j / (ry + 2));
                if (d > 1)
                    continue;
                const a = atan2(j / ry, i / b.rx);
                const n = wood ? (mod(d * 11 + (rough(i / 20, j / 7, 404, 2) - 0.5) * 1.6, 1) < 0.3 ? -0.14 : 0) : (speck(floor(a * 7 + floor(d * 8) * 0.5), floor(d * 8), 406) - 0.5) * 0.3;
                const hole = hypot(i / 9, (j - b.deep * 0.3) / 4.4) < 1;
                p.set(b.x + i, b.y - 1 + j, hole ? (hypot(i / 9, (j - b.deep * 0.3 - 1) / 4.4) < 1 ? INK : r[0]) : d > 0.955 ? r[4] : d > 0.9 ? r[3] : tone(r, 0.42 + (j / ry) * 0.26 - (1 - d) * 0.14 + n + (d > 0.7 && a > 0.4 && a < 1.3 ? 0.16 : 0), b.x + i, b.y + j));
            }
        paint(p, box(b.x - 8, b.y + b.under - 6, 17, 6), BRASS, { sh: 2, hi: 1 });
    };
    tube(p, [470, -152], [WOK.x - 52, -152], 4, GREY);
    tube(p, [590, -148], [WOK.x + 50, -148], 4, GREY);
    clamp(p, 470, -152);
    clamp(p, 590, -148);
    basin(WOK, COPPER, false);
    // The spring that throws them.
    paint(p, box(KICKER[0] - 9, KICKER[1] + 24, 20, 12), RED, { sh: 3, hi: 2 });
    p.text(KICKER[0] - 5, KICKER[1] + 28, 'HUP', WHITE[4]);
    held(p, KICKER[0] + 8, KICKER[1] + 30, 590);
    // The basket's arm.
    tube(p, [BASKET.pivot[0], -130], [BASKET.pivot[0], -152], 4, GREY);
    tube(p, [590, -128], [BASKET.pivot[0], -128], 4, GREY);
    clamp(p, 590, -128);
    // The helter-skelter: a striped tower with a slide round it, windows, and a flag.
    coil(p, HELTER, GREEN, false, 2);
    infront((q) => {
        const wideAt = (y) => 9 + (26 * (y - HELTER.top + 10)) / (HELTER.foot - HELTER.top + 10);
        for (let y = HELTER.top - 10; y < HELTER.foot + 26; y++) {
            const w = wideAt(min(y, HELTER.foot));
            for (let i = -round(w); i <= w; i++) {
                const turn = Math.asin(clampOne(i / (w + 0.5))) / PI;
                const stripe = mod((y - HELTER.top) / 26 + turn * 1.3, 1) < 0.5;
                const v = 0.62 - (i / w) * 0.34 - (abs(i / w) > 0.88 ? 0.2 : 0);
                q.set(HELTER.x + i, y, tone(stripe ? RED : WHITE, v + (rough(i / 7, y / 7, 407, 2) - 0.5) * 0.12, HELTER.x + i, y));
            }
        }
        for (let j = 0; j < 16; j++)
            for (let i = -round(j * 0.9); i <= j * 0.9; i++)
                q.set(HELTER.x + i, HELTER.top - 26 + j, tone(BLUE, 0.7 - (i / (j + 1)) * 0.4, HELTER.x + i, j));
        q.rect(HELTER.x, HELTER.top - 40, 1, 15, GREY[1]);
        for (const [y, w] of [[-8, 5], [36, 7], [78, 9]]) {
            paint(q, ell(HELTER.x - 2, y, w * 0.5, w * 0.75), k('#5a3a2c'), { sh: 0, hi: 0 });
            q.rect(HELTER.x - 3, y - 2, 2, 3, on && late ? [255, 224, 140] : k('#7a94a8')[2]);
        }
        paint(q, box(HELTER.x - 40, HELTER.foot + 20, 80, 6), DARK, { sh: 2, hi: 1 });
        coil(q, HELTER, GREEN, true, 3);
    });
    held(p, HELTER.x - 40, 126, 590);
    // The stairs' two stringers, on the poles.
    for (const e of [0, 1])
        for (let i = 0; i < 3; i++)
            p.line(342, 47 + e * 5 + i, 572, 119 + e * 5 + i, GREY[i ? (i > 1 ? 0 : 2) : 4]);
    clamp(p, 350, 52);
    clamp(p, 470, 90);
    // What the cymbals stand on.
    for (const [x, y] of CYMBALS) {
        tube(p, [x, y + 8], [x, y + 20], 3, GREY);
        tube(p, [x, y + 20], [590, y + 20], 3, GREY);
        clamp(p, 590, y + 20);
    }
    for (const y of [152, 206, 240, 288, 322])
        tube(p, [696, y], [710, y], 3, GREY);
    // Archimedes' screw, in its pipe: the ends of it, and what turns it.
    {
        const { a, b, r } = ARCHIMEDES;
        const l = hypot(b[0] - a[0], b[1] - a[1]);
        const [dx, dy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        for (const [s, w] of [[-8, 7], [l + 2, 8]])
            for (let q = 0; q < w; q++)
                for (let i = -r - 3; i <= r + 3; i += 0.5)
                    p.set(a[0] + dx * (s + q) - dy * i, a[1] + dy * (s + q) + dx * i, BRASS[q === 0 ? 4 : i > r - 2 ? 1 : i < -r + 4 ? 3 : 2]);
        tube(p, [a[0] + dx * 70 - dy * 16, a[1] + dy * 70 + dx * 16], [350, 236], 4, GREY);
        clamp(p, 350, 236);
        tube(p, [a[0] + dx * 190 + dy * 16, a[1] + dy * 190 - dx * 16], [back(110, 0), 118], 4, GREY);
    }
    for (const [x, y] of BELLS)
        held(p, x, y + 22);
    // Wooden posts for the bowls, turned; the gong's stand; the wheel's.
    for (const [x, y0] of [[408, 350], [440, 350], [486, 388], [518, 388], [406, 440], [442, 440]]) {
        tube(p, [x, y0], [x, 466], 6, WOOD);
        for (const y of [y0 + 16, 456])
            p.rect(x - 4, y, 9, 3, WOOD[1]);
    }
    basin(BOWLS[0], WOOD, true);
    basin(BOWLS[2], WOOD, true);
    basin(BOWLS[1], WOOD, true);
    const POST = k('#9a3a34');
    for (const x of [540, 604])
        tube(p, [x, 366], [x, 468], 6, POST);
    tube(p, [532, 362], [612, 362], 7, POST);
    for (const x of [532, 612])
        paint(p, ell(x, 362, 5), BRASS, { sh: 2, hi: 1 });
    for (const x of [540, 604])
        p.rect(x - 7, 466, 15, 4, POST[1]);
    paint(p, poly([[274, 384], [294, 384], [314, 472], [254, 472]]), WOOD, { sh: 5, hi: 2 });
    for (let y = 396; y < 470; y += 3)
        p.line(276 - (y - 384) * 0.2, y, 292 + (y - 384) * 0.2, y + 1, WOOD[1], 0.3);
    // The lift: a channel with a chain in it.
    paint(p, box(LIFT.x - 12, -396, 25, 872), BLUE, { sh: 4, hi: 2 });
    p.rect(LIFT.x - 7, -388, 15, 856, BLUE[0]);
    p.rect(LIFT.x - 7, -388, 1, 856, INK);
    bolts(p, Array.from({ length: 22 }, (_, i) => [LIFT.x - 9.5 + (i % 2) * 19, -380 + i * 40]), BLUE);
    for (const y of [-300, -60, 180, 400])
        tube(p, [LIFT.x + 13, y], [back(y, 1), y], 4, GREY);
    // The drum: red, roped, with a skin on it.
    const D = DRUM.y + 8;
    for (let y = 0; y < 40; y++)
        for (let x = -27; x <= 27; x++) {
            const v = 0.62 - (x / 27) * 0.36 - (y > 34 ? 0.1 : 0);
            p.set(DRUM.x + x, D + y + 5 * sqrt(max(0, 1 - (x / 27.5) ** 2)), tone(RED, v + (rough(x / 13, y / 5, 408, 2) - 0.5) * 0.16, DRUM.x + x, D + y));
        }
    for (let i = -26; i <= 26; i++) {
        const y = D + 9 + abs(mod(i + 26, 13) - 6.5) * 3.6 + 5 * sqrt(max(0, 1 - (i / 27.5) ** 2));
        p.rect(DRUM.x + i, y, 1, 2, WHITE[3]);
    }
    for (const y of [2, 36])
        for (let i = -28; i <= 28; i++) {
            const down = 5 * sqrt(max(0, 1 - (i / 28.5) ** 2));
            p.rect(DRUM.x + i, D + y + down, 1, 4, BRASS[2]);
            p.set(DRUM.x + i, D + y + down, BRASS[4]);
            p.set(DRUM.x + i, D + y + 3 + down, BRASS[0]);
        }
    for (const x of [-20, 16])
        p.rect(DRUM.x + x, D + 40, 5, 6, GREY[0]);
    // The harp: a gilt frame, a pillar and a curved neck, held between two poles.
    {
        const [x0, x1] = [HARP.strings[0] - 16, HARP.strings[4] + 22];
        for (let s = 0; s <= 200; s++) {
            const u = s / 200;
            const x = x0 + (x1 - x0) * u;
            const y = HARP.top - 2 + 14 * sin(u * PI * 1.6) + u * 14;
            for (let j = -5; j <= 5; j++)
                p.set(x, y + j, BRASS[j < -4 ? 3 : j < -2 ? 4 : j < 1 ? 2 : j < 4 ? 1 : 0]);
            // (And the sounding board, along the foot.)
            const f = HARP.foot + 4 - u * 34;
            for (let j = 0; j < 9; j++)
                p.set(x, f + j, DARK[j < 1 ? 4 : j < 3 ? 3 : j < 6 ? 2 : j < 8 ? 1 : 0]);
        }
        tube(p, [x1, HARP.top + 2], [x1, HARP.foot - 24], 7, BRASS);
        for (const y of [HARP.top + 4, HARP.foot - 28])
            paint(p, ell(x1, y, 7), BRASS, { sh: 3, hi: 2 });
        paint(p, ell(x0 + 1, HARP.top - 2, 7), BRASS, { sh: 3, hi: 2 });
        tube(p, [x0, HARP.top], [350, HARP.top], 3, GREY);
        tube(p, [x0, HARP.foot + 8], [350, HARP.foot + 8], 3, GREY);
        tube(p, [x1, 214], [590, 214], 3, GREY);
        for (const [x, y] of [[350, HARP.top], [350, HARP.foot + 8], [590, 214]])
            clamp(p, x, y);
    }
    // Every rail there is, and what holds each.
    for (const r of RAILS) {
        if (r.kind === 'pipe')
            glass(p, r.t);
        else if (COLOUR[r.id])
            wires(p, r.t, COLOUR[r.id], r.id);
    }
    for (const [x, y, to] of [[470, -360, 470], [590, -366, 590], [350, -332, 350], [470, -218, 470], [590, 110, 590]])
        clamp(p, x, y, GREY), void to;
    held(p, 336, -300);
    held(p, 412, -58);
    // The frame in front of it all: feet, legs, a bar across the top.
    for (const e of [0, 1]) {
        const [a, b] = [frameAt(492)[e], frameAt(-424)[e]];
        tube(p, [a, 490], [b, -424], 10, TUBE);
        for (const y of [300, 14, -196]) {
            const x = frameAt(y)[e];
            paint(p, box(round(x) - 8, y - 5, 17, 10), TUBE, { sh: 2, hi: 2 });
            tube(p, [x, y], [back(y, e), y], 5, TUBE);
        }
        paint(p, box(round(a) - 13, 486, 27, 8), GREY, { sh: 2, hi: 2 });
        bolts(p, [[a - 9, 490], [a + 9, 490]]);
    }
    tube(p, [FRAME.l1 - 6, -424], [FRAME.r1 + 6, -424], 9, TUBE);
    for (const x of [FRAME.l1, FRAME.r1])
        paint(p, ell(x, -424, 8), BRASS, { sh: 3, hi: 2 });
    // Somebody's left a duck up there.
    paint(p, ell(312, -434, 8, 5), YELLOW, { sh: 3, hi: 1 });
    paint(p, ell(319, -441, 4.4), YELLOW, { sh: 2, hi: 1 });
    p.rect(323, -441, 4, 2, ORANGE[2]);
    p.set(320, -442, INK);
    // And a bird has built on it.
    for (let i = 0; i < 60; i++)
        p.line(640 + speck(i, 1, 409) * 20, -430 - speck(i, 2, 409) * 7, 640 + speck(i, 3, 409) * 24, -430 - speck(i, 4, 409) * 6, DARK[floor(speck(i, 5, 409) * 4)]);
    // All of it again, in the polish of the floor. (That's of the hall's own px.)
    c.emit.push((q) => {
        const seen = blunted(p);
        for (let y = 251; y < min(c.B, 280); y++)
            for (let x = 70; x < 410; x++) {
                const wob = round((speck(floor(x / 5), floor(y / 2), 405) - 0.5) * 1.6);
                const at = seen.get(x + wob + seen.ox, 249 - round((y - 251) * 2.2) + seen.oy);
                if (at)
                    q.set(x, y, at, 0.32 * (1 - (y - 251) / 29));
            }
    });
    // --- what moves ------------------------------------------------------------------------------------------------
    /** Something in half px, at (x, y) of them. */
    const draw = (q, x, y, reach, f) => sharply(q, h(x), h(y), [h(reach[0]), h(reach[1]), h(reach[2])], f);
    const usual = c.is('switch');
    let first = true;
    const over = (m) => {
        // (It remembers when it was thrown, so that whoever's past it already stays on their way.)
        const s = m.since('switch');
        if (first && s < 1.5)
            thrown = { beat: m.roll - s * (m.on ? 2 : 0.55), over: !usual };
        first = false;
        // (Another room's, or one from before the song was changed.)
        if (thrown && (thrown.over !== !usual || thrown.beat > m.roll + 1))
            thrown = null;
        return (beat) => (thrown && beat < thrown.beat ? usual : !usual);
    };
    /** One of those kept as only the px there's anything on: `w` to either side of (x, y), and `t` up and down. */
    const press = (q, x, y, w, t, st, cols) => {
        const fine = q.crisp?.();
        if (fine?.k === SHARP)
            fine.stamp(st.at, st.col, cols, w * 2 + 1, t * 2 + 1, round(x) - w + q.ox * SHARP, round(y) - t + q.oy * SHARP);
        else
            draw(q, x, y, [w + 1, t + 1, t + 1], (z) => stamp(z, st, w * 2 + 1, z.ox - w, z.oy - t, cols));
    };
    const gear = (q, x, y, r, teeth, arms, turn, cols) => press(q, x, y, r + 5, r + 5, gearAt(r, teeth, arms, turn), cols);
    const words2 = (r) => [...r.map((v) => word(v)), word(INK)];
    const DARKS = words2(DARK);
    const GEARED = { brass: words2(BRASS), copper: words2(COPPER), steel: words2(STEEL) };
    /** Something that's always drawn the same, drawn once. */
    const kept = (reach, f) => {
        const z = Object.assign(new Px(reach[0] * 2 + 1, reach[1] + reach[2] + 1), { glass: true, ox: reach[0], oy: reach[1] });
        f(z);
        return z;
    };
    const show = (q, x, y, z) => sharplyKept(q, h(x), h(y), z);
    // The wheel, and the little one that drives it. (Every step of them's worked out now, so that nothing waits for one later.)
    for (let n = 0; n < STEPS; n++)
        wheelAt(n);
    for (let n = 0; n < CLIMB; n++)
        screwAt(n);
    const WHEELED = [WOOD[0], mix(WOOD[0], WOOD[1], 0.5), WOOD[1], mix(WOOD[1], WOOD[2], 0.5), WOOD[2], WOOD[3], WOOD[4], k('#7a2c38')[1], k('#7a2c38')[0]].map((v) => word(v));
    c.live.push((q, m) => {
        const turn = WHEEL.turn * m.roll;
        press(q, WHEEL.x, WHEEL.y, HALF, HALF, wheelAt(mod(round((turn / (PI / 3)) * STEPS), STEPS)), WHEELED);
        gear(q, 196, 310, 19, 12, 4, -turn * (48 / 12), DARKS);
        const s = m.since('lights');
        glowAt(q, h(WHEEL.x), h(WHEEL.y), 48, 46, [255, 170, 84], (late ? 0.6 : 0.44) * (m.on ? m.bass : 0) + (s < 1 ? 0.5 * (1 - s) : 0));
    });
    // The paddles, that every ball on the red track pushes round.
    c.live.push((q, m) => {
        const a = paddlesAt(m.roll);
        draw(q, PADDLES.x, PADDLES.y, [40, 40, 40], (z) => {
            for (let i = 0; i < 130; i++)
                for (const r of [17, 18])
                    z.set(cos((i / 130) * 2 * PI) * r, sin((i / 130) * 2 * PI) * r, GREY[r > 17 ? 1 : 3]);
            for (let b = 0; b < PADDLES.blades; b++) {
                const e = a + (b / PADDLES.blades) * 2 * PI + 0.2;
                const [dx, dy] = [cos(e), sin(e)];
                const r = b % 2 ? YELLOW : RED;
                for (let j = 5; j < 33; j += 0.5)
                    for (let w = -1; w < (j > 19 ? 3 : 1); w += 0.5)
                        z.set(dx * j - dy * w, dy * j + dx * w, j < 19 ? GREY[w < 0 ? 3 : 1] : r[w < 0 ? 4 : w < 1 ? 2 : j > 31 ? 0 : 1]);
            }
            paint(z, ell(0, 0, 5), BRASS, { sh: 2, hi: 1 });
        });
    });
    // The chimes: struck one after another, a beat apart.
    const TUBES = CHIMES.map((_, i) => kept([5, 1, 80], (z) => {
        const long = 44 + i * 5;
        const r = i % 2 ? BRASS : COPPER;
        for (let y = 0; y <= long; y++)
            for (let x = -4; x <= 4; x++) {
                const v = x < -3 ? 1 : x < -1 ? 4 : x < 1 ? 3 : x < 3 ? 2 : x < 4 ? 1 : 0;
                z.set(x, y, r[y < 3 || y > long - 3 ? max(0, v - 2) : v]);
            }
    }));
    c.live.push((q, m) => {
        const s = m.since('chimes');
        const thrownOver = over(m)(m.roll);
        for (const [i, e] of CHIMES.entries()) {
            const ago = struck(HIGH, 'chimes', m.roll, i + 1, thrownOver);
            const mine = s - i * 0.09;
            const hit = max(exp(-ago * 0.9), mine > 0 && mine < 5 ? exp(-mine * 0.8) : 0);
            const swing = 5 * exp(-ago * 0.8) * -sin(ago * 5) + (mine > 0 && mine < 5 ? 10 * exp(-mine * 0.8) * sin(mine * 8) : 0);
            const long = 44 + i * 5;
            const foot = e.y - 7;
            q.line(h(e.x), -159, h(e.x + swing * 0.5), h(foot - long), GREY[1]);
            show(q, e.x + swing * 0.5, foot - long, TUBES[i]);
            const v = max(hit, m.on ? m.mids * 0.7 : 0);
            if (v > 0.04)
                glowAt(q, h(e.x + swing), h(foot - long / 2), 13, 24, [255, 206, 130], (late ? 0.6 : 0.4) * v);
        }
    });
    // The pegs ring where they're hit, and the box under them counts.
    c.live.push((q, m) => {
        const t = over(m)(m.roll);
        for (const { row, at, ago } of rung(m.roll, t)) {
            const v = exp(-ago * 2.6);
            const [x, y] = [h(PEGS.x + at * PEGS.over), h(PEGS.y + row * PEGS.down)];
            glowAt(q, x, y, 9, 9, noteOf(row / 7), 0.9 * v);
            q.rect(x - 0.5, y - 0.5, 1, 1, [255, 255, 230], v);
        }
        const in9 = dropped(m.roll, t);
        for (let i = 0; i < 9; i++) {
            const last = min(...in9.filter((d) => d.hole === i).map((d) => d.ago), Infinity);
            const v = max(exp(-last * 0.5), m.on ? bar(m, i, 9) * 0.55 : 0.12);
            const [x, y] = [PEGS.x - 70 + i * 16, PEGS.box + 12];
            const col = noteOf(i / 8);
            const lit = round(v * 5);
            for (let j = 0; j < 5; j++)
                if (j < lit)
                    q.rect(h(x) + 1, h(y) + 8.5 - j * 2, 4, 1, col, 0.95);
            if (v > 0.1)
                glowAt(q, h(x) + 3, h(y) + 6, 7, 9, col, 0.5 * v);
        }
    });
    // The stairs: a bar of the song each, low to high, and a note when they're landed on.
    // (A tube under each for it to sound in, that fills with light.)
    const longOf = (i) => round(46 - i * 1.4);
    for (const [i, b] of BARS.entries()) {
        const [x, y, long] = [b.x, round(b.y) + 11, longOf(i)];
        p.rect(x - 5, y, 11, long, mix(GREY[0], INK, 0.3));
        p.rect(x - 5, y, 1, long, GREY[3]);
        p.rect(x + 5, y, 1, long, GREY[0]);
        p.rect(x - 5, y + long - 1, 11, 2, GREY[2]);
    }
    c.live.push((q, m) => {
        const a = o.open(m);
        for (const [i, b] of BARS.entries()) {
            const ago = struck(HIGH, 'stairs', m.roll, i / 2);
            const hit = exp(-ago * 2.4);
            const v = max(m.on ? bar(m, i, BARS.length) : 0.16 + 0.1 * sin(m.clock * 0.8 - i * 0.6), a * (0.5 + 0.5 * sin(m.clock * 6 - i)));
            const col = noteOf(i / (BARS.length - 1));
            const long = longOf(i);
            const full = v * (long - 3);
            draw(q, b.x, round(b.y) + 11 + long, [6, long, 2], (z) => {
                for (let y = 0; y < full; y++)
                    z.rect(-3, -2 - y, 7, 1, mix(col, [255, 255, 255], y > full - 3 ? 0.6 : mod(y, 4) === 3 ? 0 : 0.12), min(1, full - y));
                z.rect(-2, -long, 1, long, [255, 255, 255], 0.3);
            });
            draw(q, b.x, b.y + 7 + 2.4 * hit, [8, 2, 6], (z) => {
                const top = mix(WOOD[2], col, 0.45 + 0.4 * hit);
                z.rect(-7, 0, 15, 5, top);
                z.rect(-7, 0, 15, 1, mix(WOOD[4], [255, 255, 255], hit));
                z.rect(-7, 4, 15, 1, mix(top, INK, 0.45));
                for (const x of [-5, 5])
                    z.set(x, 2, WHITE[4]);
            });
            if (v + hit > 0.1)
                glowAt(q, h(b.x), h(b.y) + 13, 14, 20, col, (late ? 0.5 : 0.26) * v + 0.4 * hit);
        }
    });
    // The gong, the cymbals, the bells and the drum.
    const DISC = kept([32, 36, 32], (z) => {
        const { r } = GONG;
        for (const e of [-1, 1])
            for (const w of [0, 1])
                z.line(e * 14 + w, -33, e * 12 + w, -22, WHITE[w ? 1 : 3]);
        for (let j = -r; j <= r; j++)
            for (let i = -r; i <= r; i++) {
                const d = hypot(i, j) / (r + 0.3);
                if (d > 1)
                    continue;
                const beaten = (speck(floor((atan2(j, i) + 4) * 6 * d + 9), floor(d * 9), 412) - 0.5) * 0.22;
                const v = d > 0.93 ? 0.9 : d > 0.86 ? 0.2 : d < 0.3 ? 0.84 - (i + j) * 0.03 : d < 0.36 ? 0.25 : 0.62 - ((i + j) / r) * 0.24 + beaten;
                z.set(i, j, BRASS[clampTo(floor(v * 5), 4)]);
            }
    });
    /** A cymbal, tipped so many steps one way or the other. */
    const TIPPED = Array.from({ length: 13 }, (_, n) => kept([22, 14, 14], (z) => {
        const tip = (n - 6) * 0.045;
        for (let u = -20; u <= 20; u += 0.5)
            for (let v = -4; v <= 4; v++) {
                const d = hypot(u / 20, v / 4.4);
                if (d > 1)
                    continue;
                const lit = 0.6 - (u / 20) * 0.26 + (mod(d * 7, 1) < 0.35 ? -0.12 : 0.06) + (abs(u + 7) < 2.5 ? 0.3 : 0);
                z.set(u, v + u * tip, d > 0.88 && v > 0 ? BRASS[0] : BRASS[clampTo(floor(lit * 5), 4)]);
            }
        paint(z, ell(0, -2, 4, 2.6), BRASS, { sh: 1, hi: 1 });
        z.rect(0, -7, 1, 4, GREY[1]);
    }));
    c.live.push((q, m) => {
        const s = m.since('gong');
        const ago = struck(LOW, 'off the gong', m.roll);
        const hit = max(exp(-ago * 0.8), s < 6 ? 1.3 * exp(-s * 0.6) : 0);
        const { x, y, r } = GONG;
        const wob = hit * 2 * sin(m.clock * 26);
        show(q, x + wob, y, DISC);
        for (const [from, a] of [[ago / 1.6, late ? 0.3 : 0.2], [s / 1.3, 0.7]])
            for (const e of [0, 0.16]) {
                const u = from - e;
                if (u <= 0 || u >= 1)
                    continue;
                const rr = h(r) + u * (a > 0.5 ? 60 : 26);
                for (let w = 0; w < 2 * PI; w += 1 / rr)
                    screen(q, h(x) + cos(w) * rr, h(y) + sin(w) * rr, [255, 220, 140], a * (1 - u));
            }
        glowAt(q, h(x), h(y), 40, 34, [255, 190, 90], min(0.8, 0.4 * hit + (m.on ? 0.4 * m.bass : 0)));
    });
    c.live.push((q, m) => {
        for (const [i, [x, y]] of CYMBALS.entries()) {
            const ago = struck(HIGH, 'cymbals', m.roll, i + 1);
            const hit = exp(-ago * 1.6);
            const tip = 0.24 * hit * sin(ago * 14) * (i % 2 ? 1 : -1) + (i % 2 ? -0.08 : 0.08);
            show(q, x, y + 8, TIPPED[clampTo(round(tip / 0.045) + 6, 12)]);
            // (The highs are in these.)
            const v = max(hit, m.on ? m.highs * (0.55 + 0.45 * sin(m.clock * 9 + i * 2)) : 0);
            if (v > 0.05)
                glowAt(q, h(x), h(y) + 3, 17, 10, [255, 244, 190], (late ? 0.7 : 0.55) * v);
        }
        for (const [i, [x, y]] of BELLS.entries()) {
            const ago = struck(LOW, 'bells', m.roll, i + 1);
            const hit = exp(-ago * 0.9);
            draw(q, x, y + 8, [14, 6, 20], (z) => {
                const lean = hit * 0.24 * sin(ago * 9);
                for (let j = 0; j < 13; j++) {
                    const w = j < 2 ? 3 + j : j > 10 ? 9 : 5 + j * 0.28;
                    for (let u = -round(w); u <= w; u++)
                        z.set(u + (j - 2) * lean, j, mix(COPPER[u < -w * 0.5 ? 4 : u < 0 ? 3 : u < w * 0.6 ? 2 : 1], [255, 255, 240], 0.4 * hit));
                }
                z.rect(-1 + 12 * lean * 1.6, 13, 3, 3, BRASS[2]);
            });
            if (hit > 0.05)
                glowAt(q, h(x), h(y) + 6, 12, 12, [220, 236, 255], 0.6 * hit);
        }
    });
    c.live.push((q, m) => {
        const ago = struck(HIGH, 'off the drum', m.roll);
        const hit = exp(-ago * 2.6);
        const boom = max(hit * (m.on ? 0.5 + 0.5 * m.bass : 0.4), m.on ? 0.85 * m.bass : 0);
        draw(q, DRUM.x, DRUM.y + 9, [32, 10, 10], (z) => {
            const skin = k('#f0e6d4');
            for (let j = -8; j <= 8; j++)
                for (let i = -28; i <= 28; i++) {
                    const d = hypot(i / 28.4, j / 8.4);
                    if (d > 1)
                        continue;
                    const wave = mod(d * 4 - ago * 3, 1) < 0.35 ? hit : 0;
                    z.set(i, j, d > 0.94 ? BRASS[j < 0 ? 4 : 2] : d > 0.88 ? BRASS[0] : mix(skin[d > 0.7 ? 1 : d < 0.25 ? 1 : 2], RED[2], wave * 0.6));
                }
        });
        // It goes through the floor.
        glowAt(q, h(DRUM.x), h(DRUM.y) + 16, 44, 28, [255, 90, 70], 0.75 * boom);
        glowAt(q, 240, 265, 170, 22, [255, 130, 90], (late ? 0.5 : 0.36) * boom + 0.42 * m.pulse);
        // Lamps along the front of it, every other one on each beat.
        for (let i = 0; i < 41; i++)
            q.rect(80 + i * 8, 251, 2, 1, [255, 226, 150], (late ? 0.5 : 0.35) + (mod(i + m.near, 2) ? 0.5 * m.dip : 0));
    });
    // The harp's strings, plucked one after another; and a train of gears, for the look of it.
    c.live.push((q, m) => {
        const s = m.since('harp');
        for (const [i, x] of HARP.strings.entries()) {
            const ago = min(struck(LOW, 'harp', m.roll, i + 1), struck(LOW, 'harp', m.roll, 11 - i));
            const mine = s - i * 0.12;
            const hit = max(exp(-ago * 0.9), mine > 0 && mine < 6 ? 1.6 * exp(-mine * 0.7) : 0);
            const wide = 3 * hit * sin(m.clock * 40 + i);
            const u = (x - HARP.strings[0] + 16) / (HARP.strings[4] - HARP.strings[0] + 38);
            const [top, foot] = [HARP.top + 4 + 14 * sin(u * PI * 1.6) + u * 14, HARP.foot + 4 - u * 34];
            const col = noteOf(0.2 + i * 0.18);
            draw(q, x, top, [8, 4, 170], (z) => {
                for (let y = 0; y < foot - top; y++)
                    z.set(round(wide * sin((y / (foot - top)) * PI)), y, mix(WHITE[3], col, min(1, 0.35 + hit * 0.65)));
                z.rect(-1, -2, 3, 3, GREY[3]);
            });
            const v = max(hit, m.on ? m.mids * (0.5 + 0.5 * sin(m.roll * 1.3 + i * 1.2)) : 0);
            if (v > 0.05)
                glowAt(q, h(x), h((top + foot) / 2), 9, 42, col, (late ? 0.55 : 0.35) * v);
        }
        const turn = m.clock * 0.5 + m.ran.energy * 1.4;
        for (const [x, y, r, teeth, arms, d, of] of GEARS)
            gear(q, x, y, r, teeth, arms, (turn * d * 24) / teeth, GEARED[of]);
    });
    // Lamps up both its front legs, as high as the song's strong.
    c.live.push((q, m) => {
        const full = m.on ? m.energy : 0.08 + 0.03 * sin(m.clock * 0.7);
        const n = 30;
        for (let i = 0; i < n; i++) {
            const y = 470 - i * 30;
            const v = max(0, min(1, full * 1.08 * n - i));
            const col = noteOf(1 - i / (n - 1));
            for (const e of [0, 1]) {
                const x = frameAt(y)[e];
                q.rect(h(x) - 0.5, h(y) - 0.5, 1, 1, mix(TUBE[0], [255, 255, 255], v * 0.8));
                if (v > 0.04)
                    glowAt(q, h(x), h(y), 7, 7, col, (late ? 0.95 : 0.8) * v);
            }
        }
    });
    // Lights along every rail, for the middle of the song; and up at the hall from the foot of it.
    // (All their light's worked out once: which px, what colour, how much, and which of the lamps it's from.)
    const [lx, ly, lw, lh] = [52, -252, 376, 516];
    const shone = new Float32Array(lw * lh * 4);
    const whose = new Uint8Array(lw * lh);
    const PHASES = 32;
    const reach = late ? 7.4 : 6.5;
    for (const [i, b] of bulbs.entries()) {
        const col = mix(b.col, [255, 226, 170], 0.45);
        for (let y = floor(b.y - reach); y <= b.y + reach; y++)
            for (let x = floor(b.x - reach); x <= b.x + reach; x++) {
                const d = hypot(x - b.x, y - b.y) / reach;
                if (d >= 1 || x < lx || y < ly || x >= lx + lw || y >= ly + lh)
                    continue;
                const a = (1 - d) * (1 - d) * (0.6 + 0.4 * (1 - d));
                const k2 = (y - ly) * lw + x - lx;
                if (a > shone[k2 * 4 + 3] * 0.5)
                    whose[k2] = mod(floor((i * 0.5 * PHASES) / (2 * PI)), PHASES);
                for (let e = 0; e < 3; e++)
                    shone[k2 * 4 + e] += col[e] * a;
                shone[k2 * 4 + 3] += a;
            }
    }
    // (Six numbers for each px: across, down, its colour at its brightest, and whose it is.)
    const lit = [];
    for (let i = 0; i < whose.length; i++) {
        const a = shone[i * 4 + 3];
        if (a < 0.08)
            continue;
        const k2 = min(1, a) / a;
        lit.push(lx + (i % lw), ly + floor(i / lw), shone[i * 4] * k2, shone[i * 4 + 1] * k2, shone[i * 4 + 2] * k2, whose[i]);
    }
    const LIT = Float32Array.from(lit);
    c.live.push((q, m) => {
        const s = m.since('lights');
        const a = o.open(m);
        const v = (m.on ? 0.4 + 0.6 * m.mids : 0.5) * (on ? 1 : 0.3);
        const flash = s < 1.4 ? smooth(1.4 - s) : 0;
        const much = Array.from({ length: PHASES }, (_, i) => max(v * (0.6 + 0.4 * sin((i / PHASES) * 2 * PI - m.roll * PI * 0.5)), flash, a) * (late ? 0.8 : 0.42));
        for (let i = 0; i < LIT.length; i += 6) {
            const [x, y] = [LIT[i] + q.ox, LIT[i + 1] + q.oy];
            if (x < 0 || y < 0 || x >= q.w || y >= q.h)
                continue;
            const v2 = much[LIT[i + 5]];
            const top = a > 0.5 ? max(LIT[i + 2], LIT[i + 3], LIT[i + 4]) / 255 : 0;
            if (top)
                shine(q.data, (y * q.w + x) * 4, 80 * top * v2, 130 * top * v2, 255 * top * v2);
            else
                shine(q.data, (y * q.w + x) * 4, LIT[i + 2] * v2, LIT[i + 3] * v2, LIT[i + 4] * v2);
        }
        const up = (late ? 0.4 : 0.2) * (m.on ? m.mids : 0.15) * (on ? 1 : 0.6);
        for (const [x, y, col] of [[146, 210, [120, 190, 255]], [334, 210, [255, 160, 110]]])
            glowAt(q, x, y, 40, 34, col, up * 1.2);
    });
    // The two switches, the spring, the chain, and what turns it.
    c.live.push((q, m) => {
        const s = m.since('switch');
        const u = s < 0.35 ? smooth(s / 0.35) : 1;
        const lean = (usual ? 1 : -1) * (2 * u - 1);
        const [x, y] = SWITCH;
        draw(q, x, y, [34, 34, 20], (z) => {
            for (const e of [0, 1, 2])
                z.line(-2 + e, -12, -9 + e + lean * 9, -28, RED[e === 0 ? 4 : e === 1 ? 2 : 0]);
            paint(z, box(-6, -14, 13, 6), GREY, { sh: 2, hi: 1 });
            paint(z, ell(round(-8 + lean * 9), -30, 3.6), YELLOW, { sh: 2, hi: 1 });
            for (const e of [0, 1])
                z.line(2, 7 + e, -16, 7 + e + lean * 3, YELLOW[e ? 1 : 4]);
        });
        if (s < 1.2) {
            glowAt(q, h(x) - 3, h(y) - 6, 26, 24, [255, 236, 150], 0.8 * (1 - s / 1.2));
            for (let i = 0; i < 12; i++)
                q.set(h(x) - 3 + cos(i * 0.52) * (4 + s * 22), h(y) - 6 + sin(i * 0.52) * (4 + s * 22), [255, 246, 190], 1 - s / 1.2);
        }
        // (This one goes over by itself, for every other ball.)
        const turn = floor(m.roll / 2 - 6.5);
        const f = smooth((mod(m.roll / 2 - 6.5, 1) - 0.7) / 0.3);
        const way = mod(turn, 2) ? 1 - f : f;
        draw(q, SECOND[0], SECOND[1], [16, 22, 14], (z) => {
            for (const e of [0, 1, 2])
                z.line(0, 8 + e, 14, 8 + e - way * 13, WOOD[e === 0 ? 4 : e === 1 ? 2 : 0]);
            paint(z, ell(0, 9, 3), BRASS, { sh: 1, hi: 1 });
        });
        const gone = struck(HIGH, 'kicked', m.roll);
        const up = gone < 1 ? 14 * exp(-gone * 5) : 0;
        draw(q, KICKER[0], KICKER[1], [14, 20, 30], (z) => {
            for (let j = 8 - up; j < 24; j++) {
                const i = 5 * sin(((j + up) / (16 + up)) * PI * 7);
                z.rect(round(i), j, 2, 1, STEEL[cos(((j + up) / (16 + up)) * PI * 7) > 0 ? 3 : 1]);
            }
            paint(z, box(-8, 6 - round(up), 17, 4), YELLOW, { sh: 1, hi: 1 });
        });
        if (gone < 0.6)
            glowAt(q, h(KICKER[0]), h(KICKER[1]) + 2, 12, 12, [255, 240, 160], 0.8 * (1 - gone / 0.6));
        const step = (LIFT.foot - LIFT.top) / LIFT.beats;
        for (let i = 0; i <= LIFT.beats + 1; i++) {
            const cy = LIFT.foot + step - (i + mod(m.roll, 1)) * step;
            if (cy < LIFT.top - 6 || cy > LIFT.foot + 12)
                continue;
            draw(q, LIFT.x, cy, [12, 4, 34], (z) => {
                for (let j = 12; j < step + 6 && cy + j < 466; j += 4) {
                    z.rect(-1, j, 3, 3, GREY[2]);
                    z.set(0, j + 1, INK);
                }
                z.rect(-9, 6, 19, 2, STEEL[3]);
                z.rect(-9, 8, 19, 2, STEEL[1]);
                for (const x of [-9, 9])
                    z.rect(x, 1, 1, 6, STEEL[2]);
                z.rect(-3, 10, 7, 2, GREY[1]);
            });
        }
        for (const cy of [-386, 464])
            draw(q, LIFT.x, cy, [14, 14, 14], (z) => {
                for (let j = -12; j <= 12; j++)
                    for (let i = -12; i <= 12; i++) {
                        const r = hypot(i, j);
                        const a = atan2(j, i) + m.roll * 1.6;
                        if (r < 9.5 || (r < 12 && mod((a / (2 * PI)) * 10, 1) < 0.5))
                            z.set(i, j, r < 2.5 ? BRASS[4] : r < 4 ? BRASS[0] : r > 9.5 ? GREY[1] : mod((a / (2 * PI)) * 5, 1) < 0.4 && r < 8 ? GREY[0] : GREY[i + j < 0 ? 4 : 2]);
                    }
            });
        // Pinwheels along the top, that the whole song blows round; or whoever touches them.
        const blown = m.since('pinwheels');
        const puff = blown < 6 ? 26 * (1 - (1 - blown / 6) ** 3) : 26;
        for (const [i, x] of [270, 400, 560, 690].entries()) {
            const a = (m.clock * 0.7 + puff) * (i % 2 ? 1 : -1) + m.ran.energy * (i % 2 ? 3.4 : -3);
            if (blown < 6)
                glowAt(q, h(x), h(-446), 18, 16, [255, 240, 180], 0.7 * (1 - blown / 6));
            draw(q, x, -446, [20, 20, 24], (z) => {
                z.rect(-1, 0, 3, 20, TUBE[2]);
                for (let b = 0; b < 6; b++) {
                    const r = [RED, YELLOW, TEAL][b % 3];
                    for (let j = 2; j < 16; j += 0.5)
                        for (let w = 0; w < 6 * sin((j / 16) * PI); w += 0.5) {
                            const e = a + (b / 6) * 2 * PI + w * 0.05;
                            z.set(cos(e) * j - sin(e) * w * 0.8, sin(e) * j + cos(e) * w * 0.8, r[w < 1 ? 4 : w < 3 ? 2 : 1]);
                        }
                }
                paint(z, ell(0, 0, 2.4), BRASS, { sh: 1, hi: 1 });
            });
        }
        draw(q, HELTER.x, HELTER.top - 40, [20, 4, 16], (z) => {
            for (let i = 0; i < 16; i++)
                z.rect(1 + i, 1 + sin(m.clock * 5 - i * 0.5) * i * 0.13 + i * 0.2, 1, max(1, 9 - i * 0.5), i % 6 < 3 ? RED[2] : WHITE[2]);
        });
    });
    // Archimedes' screw goes round: its blade climbs, and so does what's on it.
    const BLADE = [word(TUBE[3]), word(TUBE[1]), word(TUBE[4], 128), word(TUBE[4], 36), word(PURPLE[4]), word(PURPLE[2]), word(PURPLE[1]), word(PURPLE[0]), word(GREY[4]), word(GREY[1])];
    c.live.push((q, m) => {
        const { mx, my, w, t } = SCREWED;
        press(q, mx, my, w, t, screwAt(mod(round((m.roll / 2) * CLIMB), CLIMB)), BLADE);
        if (m.on)
            glowAt(q, h(mx), h(my), 26, 52, [170, 120, 255], 0.3 * m.mids * (late ? 1 : 0.6));
    });
    // --- the balls --------------------------------------------------------------------------------------------------
    const LOOKS = { blue: k('#2f62f0'), theirs: k(c.pal.accent), orange: k('#f07a2c'), steel: STEEL, red: k('#d8342c'), yellow: k('#f4cc3c') };
    const SHINE = { blue: [90, 140, 255], theirs: c.pal.accent, orange: [255, 150, 70], steel: [210, 224, 255], red: [255, 100, 80], yellow: [255, 230, 120] };
    /** One of them, by its colour. */
    const BALLS = Object.fromEntries(Object.entries(LOOKS).map(([look, r]) => [look, kept([6, 6, 6], (z) => {
            for (let j = -6; j <= 6; j++)
                for (let i = -6; i <= 6; i++) {
                    const d = hypot(i, j);
                    if (d > 5.8)
                        continue;
                    const v = 0.62 - (i + j) * 0.075 - (d > 4.9 ? 0.16 : 0) + (d > 4 && i + j > 5 ? 0.12 : 0);
                    z.set(i, j, r[clampTo(floor(v * 5), 3)]);
                }
            z.rect(-3, -3, 2, 2, [255, 255, 255]);
            z.set(-1, -4, r[4]);
            z.set(-4, -1, r[4]);
        })]));
    c.live.push((q, m) => {
        const thrownAt = over(m);
        const a = o.open(m);
        const tug = m.since('basket');
        const all = [...ballsAt(HIGH, m.roll, thrownAt).map((b) => ({ ...b, net: HIGH, look: lookOf(b.id) })), ...ballsAt(LOW, m.roll).map((b) => ({ ...b, net: LOW, look: lookOf(b.id + 100) }))];
        const ball = (b) => {
            if (b.hid)
                return;
            const { x } = b;
            let { y } = b;
            // (Shaken about in the basket.)
            if (tug < 2.5 && abs(x - BASKET.x) < 18 && abs(y - BASKET.y) < 6)
                y -= 16 * abs(sin(tug * 7 + b.id)) * (1 - tug / 2.5);
            const look = a > 0.5 ? 'blue' : b.look;
            if (on && late) {
                const was = before(b.net, b, m.roll, 0.12, thrownAt);
                if (was && !was.hid && hypot(was.x - x, was.y - y) > 6)
                    glowAt(q, h(was.x), h(was.y), 5, 5, SHINE[look], 0.4);
                glowAt(q, h(x), h(y), 6, 6, SHINE[look], 0.8);
            }
            const [rx, ry] = [round(x), round(y)];
            if (!b.back)
                show(q, x, y, BALLS[look]);
            else
                draw(q, x, y, [7, 7, 7], (z) => {
                    z.blit(BALLS[look], -6, -6);
                    // (Behind something, it's cut off by it.)
                    for (let j = -6; j <= 6; j++)
                        for (let i = -6; i <= 6; i++)
                            if (isFore(rx + i, ry + j))
                                z.data[((j + z.oy) * z.w + i + z.ox) * 4 + 3] = 0;
                });
            // A glint, for the highs.
            const g = (m.on ? m.highs : 0.1) * max(0, sin(m.clock * 2.1 + b.id * 2.4)) ** 3;
            if (g > 0.03)
                glowAt(q, h(x) - 1, h(y) - 1.5, 8, 8, [255, 252, 236], 0.9 * g);
        };
        for (const b of all)
            if (b.back)
                ball(b);
        for (const b of all)
            if (!b.back)
                ball(b);
        // The basket's in front of what's in it.
        const tip = tipped(m.roll) * 1.05 + (tug < 2.5 ? 0.3 * abs(sin(tug * 7)) * (1 - tug / 2.5) : 0);
        draw(q, BASKET.pivot[0], BASKET.pivot[1], [66, 60, 44], (z) => {
            const at = (u, v) => [u * cos(-tip) - v * sin(-tip), u * sin(-tip) + v * cos(-tip)];
            for (let u = 0; u <= 56; u += 0.5) {
                const e = min(1, u / 8, (56 - u) / 8);
                const floor0 = -2 - 7 * (1 - e);
                for (let v = 0; v < 3; v++)
                    z.set(...at(u, floor0 + v), AMBER[v === 0 ? 4 : v === 1 ? 2 : 0]);
                for (let v = 0; v < 2; v++)
                    z.set(...at(u, -17 + v), AMBER[v ? 1 : 3]);
                if (mod(round(u * 2), 14) < 1)
                    for (let v = -15; v < floor0; v += 0.5)
                        z.set(...at(u, v), AMBER[1]);
            }
            for (let u = 4; u < 52; u += 0.5)
                z.set(...at(u, -10), AMBER[1]);
            paint(z, ell(0, 0, 4), BRASS, { sh: 1, hi: 1 });
        });
        if (tug < 1.5)
            glowAt(q, h(BASKET.x), h(BASKET.y), 24, 20, [255, 190, 90], 0.6 * (1 - tug / 1.5));
    });
    void pegAt;
}
const clampOne = (v) => max(-1, min(1, v));
/** Rails that swing from side to side: they're always straight under the balls. */
const BENDY = new Set(['snake', 'line', 'roundHarp', 'offHarp', 'toWok']);
/** Sheets of painted steel: their corners, colour, and whether they're on an arm (0: they stand on the frame; more than 1: from there). */
const SHEETS = [
    [[[178, -470], [262, -486], [284, -446], [206, -420]], 'orange', 0],
    [[[700, -482], [790, -462], [768, -424], [706, -436]], 'orange', 0],
    [[[404, -318], [452, -334], [462, -294], [416, -282]], 'orange', 470],
    [[[540, -44], [576, -54], [582, -32], [548, -20]], 'yellow', 590],
    [[[196, -10], [236, -22], [246, 4], [206, 12]], 'orange', 0],
];
/** Gears that turn each other: where, how big, how many teeth and arms, which way, and what of. */
const GEARS = [
    [470, -34, 25, 24, 6, 1, 'brass'],
    [512, -10, 19, 18, 6, -1, 'copper'],
    [444, 4, 13, 12, 4, -1, 'steel'],
];
