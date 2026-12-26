/**
 * Band Class art — how people get up the mountain in Tahoe (tahoe.ts), and
 * where they come from: a chairlift that's one loop, round a wheel at either
 * end; the line for it; the gondola and its two houses; and those on their way
 * down before they're on the run. Nobody comes out of nowhere: whoever's on a
 * chair stood in the line for it, whoever's on the run came over its brow, and
 * a cabin that goes into a house is behind its wall when it stops being drawn.
 * Everything goes by the clock.
 */
import { Px, hex, mix, sprite, spriteApart } from '../pixel';
import { bayer, speck, tone } from './canvas';
import { tinter } from './land';
import { FAR, ROUND, coloursOf, glideBy, onBoard, onSlope, riding, tallAt, unit } from './riders';
import { glowAt, mod } from './stage';
const { sin, cos, max, min, abs, round, floor, ceil, hypot, PI } = Math;
const clamp01 = (v) => max(0, min(1, v));
const smooth = (v) => clamp01(v) ** 2 * (3 - 2 * clamp01(v));
// --- among the trees ------------------------------------------------------------------
/** What stands in a layer of the background, for people to go behind and in front of: where the foot of the nearest is, at each pixel. */
export class Stood {
    bg;
    foot;
    constructor(bg) {
        this.bg = bg;
        this.foot = new Int16Array(bg.w * bg.h).fill(-999);
    }
    /** Paint something `h` tall that stands at (x, y). (Furthest first.) */
    paint(x, y, h, draw) {
        const { bg, foot } = this;
        const d = new Uint32Array(bg.data.buffer);
        const [x0, x1] = [max(0, floor(x - h * 0.3) - 2 + bg.ox), min(bg.w, ceil(x + h * 0.3) + 3 + bg.ox)];
        const [y0, y1] = [max(0, floor(y - h) - 1 + bg.oy), min(bg.h, ceil(y) + 2 + bg.oy)];
        if (x1 <= x0 || y1 <= y0)
            return draw();
        const w = x1 - x0;
        const was = new Uint32Array(w * (y1 - y0));
        for (let j = y0; j < y1; j++)
            was.set(d.subarray(j * bg.w + x0, j * bg.w + x1), (j - y0) * w);
        draw();
        for (let j = y0; j < y1; j++)
            for (let i = x0; i < x1; i++)
                if (d[j * bg.w + i] !== was[(j - y0) * w + i - x0])
                    foot[j * bg.w + i] = round(y);
    }
    /** Nothing nearer than this covers it. */
    clear(x, y) {
        const [i, j] = [round(x) + this.bg.ox, round(y) + this.bg.oy];
        return i >= 0 && j >= 0 && i < this.bg.w && j < this.bg.h && this.foot[j * this.bg.w + i] < -900;
    }
    /** Whether somebody with their foot at `y` can be seen at these pixels, past what's nearer than they are; `keep`: and only where it says. */
    past(y, keep) {
        const { bg, foot } = this;
        const at = round(y);
        return (u, v) => {
            const [s, t] = [u + bg.ox, v + bg.oy];
            return !(s >= 0 && t >= 0 && s < bg.w && t < bg.h && foot[t * bg.w + s] > at) && (!keep || keep(u, v));
        };
    }
}
// --- the chairlift --------------------------------------------------------------------
/** Beside the run: how far across; how far either cable is from the middle; how high they are, along it and at its ends (units). */
export const LIFT = -1.3;
const ARM = 0.17;
const HIGH = 0.66;
const LOW = 0.25;
/** Where its wheels are, down the slope. The upper one's far beyond the brow of the run, up on the near peak. */
export const FOOT = 10.9;
export const HEAD = -13.3;
/** Where that is in the picture (on the near peak's layer). */
export const HEAD_AT = [1, 85];
/** Its towers: those on the run, and those on the peak. */
export const TOWERS = [0.4, 3, 5.4, 7.5, 9.2];
export const UPPER_TOWERS = [-3.6, -7.2, -10.4];
const STOPS = [...TOWERS, ...UPPER_TOWERS].sort((a, b) => a - b);
const RUN = FOOT - HEAD;
const TURN = PI * ARM;
/** All the way round, how many chairs are on it, how fast they go (units of the slope a second), and how long from one to the next (s). */
const LOOP = 2 * RUN + 2 * TURN;
export const CHAIRS = 28;
const PACE = 0.2;
export const EVERY = LOOP / CHAIRS / PACE;
/** How far round from the lower wheel people get on, and off. */
const ON = 0.16;
const OFF = RUN - 0.12;
const Z0 = FAR;
const Z1 = FAR - HEAD;
const CREST = onSlope(LIFT, 0);
export const zoomAt = (d) => (d >= 0 ? unit(d) : 400 / (Z0 - d));
/**
 * On the lift's way, `off` across from its middle, `up` over the snow: on the
 * run, and above its brow on the near peak's layer. That goes by more slowly, so
 * from there the brow (`shift`: how far) moves along, and what's between it and
 * the peak's first tower stretches.
 */
export function onLift(off, d, up, shift = 0) {
    if (d >= 0)
        return onSlope(LIFT + off, d, up);
    // (Straight on, up the peak, as it's seen from here.)
    const f = d / HEAD;
    const [a, b] = [(1 - f) * Z0, f * Z1];
    const k = zoomAt(d);
    return [(CREST[0] * a + HEAD_AT[0] * b) / (a + b) + off * k + shift * (1 - min(1, -d / 3.6)), (CREST[1] * a + HEAD_AT[1] * b) / (a + b) - up * k];
}
/** How high the cables are: held up by the towers, and down at both ends for people to get on and off. */
export function cableAt(d) {
    const ends = min(1, max(0, (FOOT - 0.4 - d) / 1.3), max(0, (d - HEAD - 0.4) / 1.3));
    let sag = 0;
    for (let i = 1; i < STOPS.length; i++)
        if (d > STOPS[i - 1] && d < STOPS[i]) {
            const f = (d - STOPS[i - 1]) / (STOPS[i] - STOPS[i - 1]);
            sag = 0.2 * f * (1 - f);
        }
    return LOW + (HIGH - LOW) * ends - sag;
}
/** Chair `i` of them, `clock` seconds on. */
export function chairAt(i, clock) {
    const far = clock * PACE + (i * LOOP) / CHAIRS;
    const s = mod(far, LOOP);
    const trip = floor((far - ON) / LOOP);
    const n = trip * CHAIRS - i;
    const up = mod(far - ON, LOOP) < OFF - ON;
    if (s < RUN)
        return { off: -ARM, d: FOOT - s, n, up };
    if (s < RUN + TURN)
        return { off: -ARM * cos((s - RUN) / ARM), d: HEAD - ARM * sin((s - RUN) / ARM), n, up };
    if (s < 2 * RUN + TURN)
        return { off: ARM, d: HEAD + s - RUN - TURN, n, up };
    const a = (s - 2 * RUN - TURN) / ARM;
    return { off: ARM * cos(a), d: FOOT + ARM * sin(a), n, up };
}
/** When chair `n` is there to be got on (s). */
export const boards = (n) => n * EVERY + ON / PACE;
/** Who gets on chair `n`: nobody, one, or two. `busy`: how many of them are taken, 0..1. */
export function whoTakes(n, busy) {
    if (speck(n, 1, 181) > busy)
        return [];
    const many = speck(n, 2, 181) < 0.66 ? 2 : 1;
    return Array.from({ length: many }, (_, i) => ({ k: floor(speck(n, 3 + i, 181) * 60), style: speck(n, 5 + i, 181) < 0.42 ? 'carve' : 'parallel', side: (i ? 1 : -1) }));
}
/** From one place in the line to the next (px), how many of them there are, and how far people come toward it while one chair goes by. */
const SPACE = 11;
const PLACES = 4;
const COMES = 130;
/** Where whoever takes a chair is, that many chairs before it comes: px to the left of where it's got on. They wait, and move up as each one leaves. */
export function inLine(before) {
    const at = (v) => floor(v) + smooth((v - floor(v) - 0.6) / 0.4);
    return before <= PLACES ? at(before) * SPACE : at(PLACES) * SPACE + (before - PLACES) * COMES;
}
/** Where a chair's got on. */
export const BOARDING = onSlope(LIFT - ARM, FOOT - ON);
/** The lower end: a wheel in a housing on a post, a hut for whoever minds it, and ropes for the line. Painted on the run. */
export function liftFoot(c, col, snow, dark) {
    const { bg } = c;
    const [x, y] = onSlope(LIFT, FOOT).map(round);
    // Trodden flat, all the way out along the line.
    for (let i = c.L; i < x + 46; i++)
        for (let j = -10; j <= 12; j++) {
            const e = hypot(max(0, i - x - 4) / 42, j < 0 ? j / 10 : j / 12);
            // (Worn away at its edges, not cut out.)
            if ((1 - e) * 2.4 < bayer(i, y + j))
                continue;
            bg.set(i, y + 1 + j, snow(0.7 + (speck(floor(i / 4), j, 183) - 0.5) * 0.3, i, y + 1 + j));
        }
    // The hut.
    const [hx, hy] = [x - 47, y - 5];
    for (let j = 0; j < 17; j++)
        for (let i = 0; i < 21; i++)
            bg.set(hx + i, hy - 17 + j, col(mix(hex('#8a5434'), hex('#4a2c20'), j % 4 === 3 ? 0.8 : (speck(i, floor(j / 4), 184) * 0.4))));
    bg.rect(hx + 3, hy - 13, 8, 6, dark ? [255, 214, 140] : col(hex('#9ccbe0')));
    bg.rect(hx + 7, hy - 13, 1, 6, col(hex('#3c241c')));
    bg.rect(hx + 14, hy - 12, 5, 12, col(hex('#8c3434')));
    for (let j = 0; j < 6; j++)
        bg.rect(hx - 3 + j * 1.2, hy - 17 - j, 27 - j * 2.4, 1, col(j ? hex('#f4f8ff') : hex('#a8bbdc')));
    // Posts and a rope along the back of the line.
    for (let k = 0; k < 6; k++)
        bg.rect(BOARDING[0] - 4 - k * 13, y - 12, 1, 7, col(hex('#3a4058')));
    for (let i = 0; i < 66; i++)
        bg.set(BOARDING[0] - 4 - i, y - 11 + 1.6 * sin((mod(i, 13) / 13) * PI), col(hex('#f07a34')));
    // The post, and the wheel.
    const k = unit(FOOT);
    const top = round(y - LOW * k);
    for (let i = -3; i <= 3; i++)
        bg.rect(x + i, top, 1, y - top + 1, col(mix(hex('#2f8460'), hex('#123c30'), (i + 3) / 6)));
    bg.rect(x - 6, y - 1, 13, 3, col(hex('#8a90a4')));
    for (let g = 0; g < 80; g++)
        bg.set(x + cos((g / 40) * PI) * ARM * k, top + sin((g / 40) * PI) * 4.4, col(hex('#20283a')));
}
/** Over the lower wheel, and what hangs from it. */
function housing(p, col) {
    const k = unit(FOOT);
    const [x, y] = onSlope(LIFT, FOOT, LOW).map(round);
    const w = round(ARM * k) + 7;
    for (let j = 0; j < 11; j++) {
        const inset = j < 3 ? 3 - j : 0;
        p.rect(x - w + inset, y - 12 + j, (w - inset) * 2 + 1, 1, col(j === 10 ? hex('#0f3026') : j > 7 ? hex('#1c5c46') : hex('#2f8460')));
    }
    p.rect(x - w + 1, y - 6, w * 2 - 1, 1, col([236, 240, 246]));
    p.text(x - 13, y - 11, 'EXPRESS', col([240, 244, 236]));
    for (let j = 0; j < 3; j++)
        p.rect(x - w + 2 + j, y - 13 - j, (w - 2 - j) * 2 + 1, 1, col(j ? [250, 252, 255] : [196, 210, 234]));
}
/** The hut at the upper end, about its foot: painted on the peak. */
export function liftHead(p, x, y, col, dark) {
    [x, y] = [round(x), round(y)];
    p.rect(x - 6, y - 7, 12, 8, col(hex('#6a4632')));
    for (let i = 0; i < 12; i += 3)
        p.rect(x - 6 + i, y - 7, 1, 8, col(hex('#4c3024')));
    p.rect(x + 1, y - 5, 4, 6, dark ? [255, 206, 130] : col(hex('#2c2430')));
    for (let j = 0; j < 4; j++)
        p.rect(x - 8 + j * 1.6, y - 8 - j, 16 - j * 3.2, 1, col(j ? [246, 250, 255] : [176, 192, 224]));
}
function chair(p, t, x, y, z, sw, going, who, kick) {
    const steel = t([44, 48, 66]);
    const wood = t([52, 146, 108]);
    const [cw, drop] = [max(2, round(z * 0.15)), round(z * 0.17)];
    const cx = x + sw * z * 0.05;
    const seat = y + drop;
    const back = max(1, round(z * 0.055));
    p.line(x, y, cx, seat - (z > 40 ? back : 0), steel);
    if (z > 40) {
        // A frame round it, slats across, and somewhere to put one's skis.
        p.rect(cx - cw / 2, seat - back, 1, back + 1, steel);
        p.rect(cx + cw / 2 - 1, seat - back, 1, back + 1, steel);
        if (!who.length)
            for (let j = 0; j < back; j += 2)
                p.rect(cx - cw / 2 + 1, seat - back + j, cw - 2, 1, wood);
    }
    p.rect(cx - cw / 2, seat, cw, max(1, z * 0.02), wood);
    const tall = z * 0.1;
    const w = max(1, round(z * 0.045));
    for (const q of who) {
        const look = coloursOf(q);
        const px = cx + q.side * cw * (who.length > 1 ? 0.25 : 0.1);
        p.rect(px - w / 2, seat - tall * 0.75, w, max(1, tall * 0.75), t(look.jacket));
        p.rect(px - w / 2, seat - tall * 1.05, w, max(1, tall * 0.35), t(look.hat));
        if (z < 18)
            continue;
        // What's on their feet hangs down, and swings when it's made to.
        const [kx, ky] = [px + kick * z * 0.06, seat + tall * 0.6];
        p.line(px, seat + 1, kx, ky, t(look.legs));
        p.line(kx - z * (onBoard(q.style) ? 0.045 : 0.03), ky + 1, kx + z * (onBoard(q.style) ? 0.045 : 0.03), ky + (onBoard(q.style) ? 1 : 0), t(look.plank));
    }
    // (Going away from us, it's the back of the seat we see, over theirs.)
    if (going && who.length && z > 40)
        p.rect(cx - cw / 2, seat - back * 0.45, cw, 1, wood);
}
const cables = (p, t, from, to, shift) => {
    const steel = t([44, 48, 66]);
    for (const e of [-1, 1]) {
        let [px, py] = onLift(e * ARM, from, cableAt(from), shift);
        for (let d = from - 0.4; d > to - 0.4; d -= 0.4) {
            const at = max(to, d);
            const [x, y] = onLift(e * ARM, at, cableAt(at), shift);
            p.line(px, py, x, y, steel, at > 0 ? 0.95 : 0.6 + 0.3 * (1 - at / HEAD));
            [px, py] = [x, y];
        }
    }
};
/** One chair, wherever it is. `rate`: how fast that goes by, if it's not with the layer. */
function hang(p, m, t, q, shift, busy, shows, rate) {
    const [x, y] = onLift(q.off, q.d, cableAt(q.d), shift);
    const z = round(zoomAt(q.d));
    const s = m.since('chairlift');
    const sw = s < 4 ? sin(s * 6 + q.n) * (1 - s / 4) : 0;
    const reach = [z * 0.12 + 3, 1, z * 0.28 + 3];
    const draw = (to, x0, y0) => chair(to, t, x0, y0, z, sw * 3, q.up, q.up ? whoTakes(q.n, busy) : [], s < 3 ? sin(s * 9 + q.n) * (1 - s / 3) : 0);
    if (rate === undefined)
        return sprite(p, x, y, reach, draw, shows);
    const [ahead] = onLift(q.off, q.d, 0);
    spriteApart(p, `chair${mod(q.n, CHAIRS)}`, ahead, y, { rate, now: x - ahead }, reach, draw, shows);
}
const allChairs = (clock) => Array.from({ length: CHAIRS }, (_, i) => chairAt(i, clock)).sort((a, b) => a.d - b.d);
/** The lift above the brow: on the near peak's layer, which the run hides the foot of. It ends in its hut. */
export function upperLift(c, o) {
    const t = tinter(c);
    const [hx, hy] = HEAD_AT;
    const inHut = (x, y) => x > hx - 8 && x < hx + 6 && y > hy - 12 && y < hy + 3;
    const FIRST = UPPER_TOWERS[0];
    // From the peak's first tower to the brow, each end goes by with its own hill: a picture of each cable, for the page to draw out between them.
    const spans = [-1, 1].map((e) => {
        const [a, b] = [onLift(e * ARM, FIRST, cableAt(FIRST)), onLift(e * ARM, 0, cableAt(0))];
        const w = max(1, round(b[0] - a[0]));
        const [x, y] = [b[0] - w, min(a[1], b[1]) - 4];
        const px = Object.assign(new Px(w, ceil(abs(a[1] - b[1])) + 10), { glass: true });
        const steel = t([44, 48, 66]);
        let was = [0, a[1] - y];
        for (let i = 1; i <= 12; i++) {
            const d = FIRST * (1 - i / 12);
            const at = onLift(e * ARM, d, cableAt(d));
            const to = [min(w - 1, at[0] - x), at[1] - y];
            px.line(was[0], was[1], to[0], to[1], steel, 0.88);
            was = to;
        }
        return { id: `span${e}`, px, x, y, rate: o.peakRate, to: o.rate };
    });
    const [from, till] = [onLift(0, FIRST, 0)[0], onLift(0, 0, 0)[0]];
    return (p, m) => {
        const shift = (c.past / o.peakRate) * (o.peakRate - o.rate);
        if (p.apart) {
            for (const q of spans)
                p.apart(q);
            cables(p, t, FIRST, HEAD + 0.75, 0);
        }
        else
            cables(p, t, 0, HEAD + 0.75, shift);
        for (const q of allChairs(m.clock))
            if (q.d < 0) {
                const [ahead, foot] = onLift(q.off, q.d, 0);
                const shows = o.stood.past(foot, (x, y) => !inHut(x, y));
                hang(p, m, t, q, shift, o.busy, shows, q.d > FIRST ? o.peakRate + (o.rate - o.peakRate) * clamp01((ahead - q.off * zoomAt(q.d) - from) / (till - from)) : undefined);
            }
    };
}
/** The chairlift on the run, live, on its layer. `busy`: how many chairs are taken (0: it's not open yet). */
export function chairlift(c, o) {
    const t = tinter(c);
    // (Under its lamps, the line's better lit than the hill.)
    const lit = o.dark ? (v) => mix(t(v), v, 0.62) : t;
    const [fx, fy] = onSlope(LIFT, FOOT, LOW).map(round);
    const roof = Object.assign(new Px(61, 25), { glass: true, ox: 30, oy: 20 });
    [roof.ox, roof.oy] = [30 - fx, 20 - fy];
    housing(roof, lit);
    [roof.ox, roof.oy] = [30, 20];
    c.liveBg.push((p, m) => {
        cables(p, t, FOOT, 0, 0);
        if (o.dark) {
            const [x, y] = onSlope(LIFT, FOOT, LOW);
            glowAt(p, x, y + 6, 40, 20, [255, 226, 170], 0.42);
            glowAt(p, x - 40, y + 5, 20, 13, [255, 200, 120], 0.4);
        }
        const all = allChairs(m.clock).filter((q) => q.d >= 0);
        const draw = (q) => hang(p, m, q.d > FOOT - 2 ? lit : t, q, 0, o.busy);
        for (const q of all)
            if (q.d < FOOT - 0.4)
                draw(q);
        // The line: those who are next, and those who are only now coming, from as far off as can be seen.
        if (o.busy) {
            const next = ceil((m.clock - ON / PACE) / EVERY);
            const line = [];
            for (let n = next + 14; n >= next; n--) {
                const before = (boards(n) - m.clock) / EVERY;
                const left = inLine(before);
                if (before < 0 || BOARDING[0] - left < c.from - 24)
                    continue;
                const moving = clamp01((inLine(before) - inLine(max(0, before - 0.02))) / 1.2);
                for (const q of whoTakes(n, o.busy))
                    line.push({ x: BOARDING[0] - left + q.side * 2.5, y: BOARDING[1] + 1 + q.side * 1.5, q, moving });
            }
            for (const { x, y, q, moving } of line.sort((a, b) => a.y - b.y || a.x - b.x)) {
                const a = { u: 0, d: 0, lean: moving * 0.32 * sin(m.clock * 4 + q.k), way: 2.6, sat: 0 };
                glideBy(p, x, y, tallAt(FOOT), q, a, lit, m.clock, 0, o.stood.past(y));
            }
        }
        for (const q of all)
            if (q.d >= FOOT - 0.4)
                draw(q);
        // (Over the wheel, and what hangs from it.)
        if (p.crisp)
            p.crisp().put(roof, fx + p.ox, fy + p.oy);
        else
            p.blit(roof, fx - 30, fy - 20);
    });
}
// --- down the near peak, to the brow of the run -------------------------------------------
/** The way down the peak: its middle at this height in the picture, and half its width. */
const DOWN = [86, 134];
export const pisteAt = (y) => {
    const g = clamp01((y - DOWN[0]) / (DOWN[1] - DOWN[0]));
    return [8 + 74 * g ** 0.92, 4 + 20 * g];
};
/** The path from the gondola's door down to where that begins. */
export const PATH = [[15, 74], [12, 79], [20, 83], [32, 86], [35, 90], [28, 95]];
function along(pts, u) {
    const long = pts.slice(1).map(([x, y], i) => hypot(x - pts[i][0], y - pts[i][1]));
    let left = clamp01(u) * long.reduce((a, b) => a + b, 0);
    for (const [i, l] of long.entries()) {
        if (left <= l)
            return [pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * left) / l, pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * left) / l];
        left -= l;
    }
    return pts[pts.length - 1];
}
/** How long somebody's on the way down to the brow (s): the last of it, out of sight behind that, then coming up over it. */
const BEFORE = { plough: 30, school: 30, leaf: 28, parallel: 24, short: 22, carve: 22, tuck: 17 };
const UNSEEN = 0.9;
const OVER = 0.8;
/** Where one is before they're on the run: null when they're on it, or not out. */
export function comingDown(r, clock) {
    const left = mod(r.from - clock, ROUND);
    const all = BEFORE[r.style];
    if (left === 0 || left > all)
        return null;
    if (left <= OVER)
        return { on: 'brow', at: r.path[0], up: 1 - left / OVER };
    if (left <= OVER + UNSEEN)
        return null;
    const u = 1 - (left - OVER - UNSEEN) / (all - OVER - UNSEEN);
    // Every third one has come by gondola, and has the path to come down first.
    const walk = r.k % 3 === 0 ? 0.3 : 0;
    if (u < walk) {
        const [x, y] = along(PATH, u / walk);
        return { on: 'peak', x, y, way: along(PATH, u / walk + 0.02)[0] - x, lean: 0 };
    }
    const v = (u - walk) / (1 - walk);
    const [x0, y0] = walk ? PATH[PATH.length - 1] : [9, DOWN[0] + 2];
    // (Nearer, it goes by faster.)
    const spot = (q) => {
        const y = y0 + (DOWN[1] + 4 - y0) * (0.55 * q + 0.45 * q * q);
        const [mid, half] = pisteAt(y);
        const end = onSlope(r.path[0].u, 0)[0];
        const wind = mid + half * 0.6 * sin(q * (6 + (r.k % 4)) + r.k) * min(1, q * 5);
        return [wind + (end - wind) * smooth((q - 0.45) / 0.55) + (x0 - wind) * (1 - smooth(q * 5)), y];
    };
    const [[x, y], [x2, y2]] = [spot(v), spot(min(1, v + 0.01))];
    return { on: 'peak', x, y, way: (x2 - x) / max(0.05, y2 - y), lean: 0 };
}
/** How tall people are on the peak, at this height in the picture. */
const peakTall = (y) => 3 + 1.2 * clamp01((y - DOWN[0]) / (DOWN[1] - DOWN[0]));
/** Those on the peak: on its layer, so that the run hides whoever's behind its brow. */
export function onThePeak(who, stood, lit) {
    return (p, m) => {
        const now = who.flatMap((r) => {
            const a = comingDown(r, m.clock);
            return a?.on === 'peak' ? [{ r, a }] : [];
        }).sort((u, v) => u.a.y - v.a.y);
        for (const { r, a } of now)
            glideBy(p, a.x, a.y, peakTall(a.y), r, { u: 0, d: 0, lean: a.lean, way: a.way, sat: 0 }, lit, m.clock, 0, stood.past(a.y));
    };
}
// --- the gondola ----------------------------------------------------------------------------
/** It goes from the near peak's house to the far one's, which is four times as far off. (Where its cables end, inside.) */
const DEPART = [49, 48];
export const ARRIVE = [321, 62];
const FAR_OFF = 4;
const CABINS = 9;
/** From well inside one house to well inside the other. */
const [IN, OUT] = [-0.011, 1.03];
const RIDE = 0.0075;
/** The near house: its walls, floor and eaves; its open end's to the right, from `MOUTH`. */
const HOUSE = { x0: 17, x1: 57, floor: 72, eave: 43 };
const MOUTH = 47;
export function gondolaAt(w, side, shift = 0) {
    const z = 1 + (FAR_OFF - 1) * w;
    const f = (FAR_OFF * w) / z;
    return { x: DEPART[0] + (ARRIVE[0] + shift - DEPART[0]) * f, y: DEPART[1] + (ARRIVE[1] - DEPART[1]) * f + 4 * 29 * f * (1 - f) + (side * 4) / z, z: 1 / z };
}
/** Every cabin just now: how far along it is, and which cable it's on. */
export function cabinsAt(clock) {
    const all = OUT - IN;
    return [-1, 1].flatMap((side) => Array.from({ length: CABINS }, (_, k) => ({ w: IN + mod((k / CABINS) * all + side * clock * RIDE + (side < 0 ? 0.05 : 0), all), side, k: k + (side < 0 ? CABINS : 0) }))).sort((a, b) => b.w - a.w);
}
/** `front`: only what cabins go behind. */
export function nearHouse(p, col, dark, front) {
    const { x0, x1, floor: y1, eave } = HOUSE;
    const plank = (i, j) => mix(hex('#8a5a3c'), hex('#4c3024'), (mod(i, 4) === 0 ? 0.75 : 0) + 0.3 * speck(floor(i / 4), 1, 191) + (j > y1 - 6 ? 0.15 : 0));
    if (!front) {
        // The open end: dark, lit from within, with the wheel in it.
        p.rect(MOUTH, eave, x1 - MOUTH, y1 - eave, dark ? hex('#7a4a2c') : col(hex('#2a2632')));
        if (dark)
            p.rect(MOUTH, eave + 2, x1 - MOUTH, 9, hex('#ffca80'));
        p.rect(MOUTH, eave + 5, x1 - MOUTH - 2, 2, col(hex('#5c647c')));
        // What it stands on: a floor of concrete, on stone, let into the hill.
        for (let y = y1; y < y1 + 8; y++)
            for (let x = x0 - 3; x < x1 + 5; x++) {
                if (y > y1 + 1 && speck(floor((x + (floor(y / 3) % 2) * 2) / 5), floor(y / 3), 192) * 7 < (y - y1 - 3))
                    continue;
                p.set(x, y, col(y < y1 + 2 ? hex('#b4bac8') : mix(hex('#8c8890'), hex('#4e4a58'), speck(floor((x + (floor(y / 3) % 2) * 2) / 5), floor(y / 3), 193) * 0.8 + (y % 3 === 0 ? 0.25 : 0))));
            }
        // Legs under the end that's out over the drop, braced.
        for (const x of [x1 - 6, x1 + 3])
            p.rect(x, y1 + 2, 2, 17, col(hex('#3c4258')));
        for (const [a, b] of [[x1 - 5, x1 + 4], [x1 + 4, x1 - 5]])
            p.line(a, y1 + 3, b, y1 + 14, col(hex('#5c647c')));
    }
    for (let j = eave; j < y1; j++)
        for (let i = x0; i < MOUTH; i++)
            p.set(i, j, col(plank(i, j)));
    // A band of windows, the door, a lamp over it.
    for (let k = 0; k < 4; k++) {
        p.rect(x0 + 10 + k * 5, eave + 6, 4, 7, dark ? mix([255, 190, 104], [255, 232, 170], speck(k, 1, 194)) : col(hex('#8fc0d8')));
        if (!dark)
            p.rect(x0 + 10 + k * 5, eave + 6, 4, 2, col(hex('#cfe8f4')));
    }
    p.rect(x0 + 5, y1 - 11, 6, 11, col(hex('#2f5a78')));
    p.rect(x0 + 6, y1 - 10, 4, 4, dark ? [255, 214, 140] : col(hex('#a8d0e0')));
    // Posts at the open end, and the beam over it.
    for (const x of [MOUTH, x1 - 1])
        p.rect(x, eave, 1, y1 - eave, col(hex('#3c241c')));
    p.rect(x0 - 1, eave, x1 - x0 + 3, 2, col(hex('#5a3828')));
    // A balcony along the front.
    p.rect(x0 + 12, y1 - 6, MOUTH - x0 - 11, 1, col(hex('#c8945e')));
    for (let x = x0 + 12; x < MOUTH + 1; x += 3)
        p.rect(x, y1 - 6, 1, 6, col(hex('#a87248')));
    // The roof, with a winter on it; its ice; a chimney and a flag.
    p.rect(x0 + 7, eave - 15, 4, 8, col(hex('#6e6872')));
    p.rect(x0 + 6, eave - 16, 6, 2, col(hex('#f4f8ff')));
    for (let j = 0; j < 9; j++)
        for (let i = x0 - 4 + j * 1.1; i < x1 + 5 - j * 1.1; i++)
            p.set(i, eave - 1 - j, col(j === 0 ? hex('#8ea2cc') : tone([hex('#a6bbdf'), hex('#d3def0'), hex('#eef3fb'), hex('#ffffff')], 0.35 + j * 0.09 + (speck(floor(i / 3), j, 195) - 0.5) * 0.25, round(i), j)));
    for (let i = x0 - 3; i < x1 + 4; i += 2)
        if (speck(i, 1, 196) > 0.45)
            p.rect(i, eave, 1, 1 + 2 * speck(i, 2, 196), col([214, 234, 250]));
    p.rect(x1 - 5, eave - 20, 1, 12, col(hex('#4a4458')));
}
/** The far house, on a deck held up off the side of the mountain. */
export function farHouse(p, dx, col, dark, ground) {
    const [x, y] = [ARRIVE[0] + dx, ARRIVE[1] + 11];
    if (ground) {
        // Steel under it: down to the rock at each foot, and braced; stone at the back, where it meets the hill.
        for (const i of [-10, -6, -2, 3])
            p.rect(x + i, y + 2, 1, max(3, ground(ARRIVE[0] + i) + 5 - y), col(hex('#343a50')));
        for (const [a, b] of [[-10, -6], [-6, -2], [-2, 3]]) {
            p.line(x + a, y + 3, x + b, y + 8, col(hex('#565e78')));
            p.line(x + b, y + 3, x + a, y + 8, col(hex('#565e78')));
        }
        for (let j = 0; j < 8; j++)
            for (let i = 5; i < 14 + j * 0.4; i++)
                p.set(x + i, y + 2 + j, col(mix(hex('#8c8890'), hex('#55505e'), speck(floor(i / 2), floor(j / 2), 197))));
        p.rect(x - 6, y - 10, 6, 10, dark ? hex('#d08a48') : col(hex('#2a2632')));
    }
    p.rect(x - 11, y, 25, 2, col(hex('#b4bac8')));
    // (Cabins come in on the left.)
    for (let j = -10; j < 0; j++)
        for (let i = -1; i < 12; i++)
            p.set(x + i, y + j, col(mod(i, 3) === 0 ? hex('#54362a') : hex('#7e523a')));
    for (const i of [3, 7])
        p.rect(x + i, y - 7, 2, 3, dark ? [255, 222, 150] : col(hex('#8fc0d8')));
    p.rect(x - 7, y - 10, 1, 10, col(hex('#3c241c')));
    for (let j = 0; j < 5; j++)
        p.rect(x - 8 + j, y - 11 - j, 22 - j * 2, 1, col(j ? [248, 251, 255] : [176, 192, 224]));
}
/** Where each house's own walls are, for cabins to go behind: they're painted on the mountains they stand on, and never move against them. */
export function housefronts() {
    const plain = (v) => v;
    const near = Object.assign(new Px(64, 66), { glass: true, ox: 8 - HOUSE.x0, oy: 26 - HOUSE.eave });
    nearHouse(near, plain, false, true);
    const far = Object.assign(new Px(40, 30), { glass: true, ox: 18 - ARRIVE[0], oy: 10 - ARRIVE[1] });
    farHouse(far, 0, plain, false, null);
    const on = (q, x, y) => {
        const [i, j] = [x + q.ox, y + q.oy];
        return i >= 0 && j >= 0 && i < q.w && j < q.h && q.data[(j * q.w + i) * 4 + 3] > 0;
    };
    return (x, y, shift) => on(near, x, y) || on(far, x - round(shift), y);
}
/** A cable's colour, and how thin it is in the air, `far` of the way over (0..1). */
const wireAt = (t, haze, side, far) => [mix(t([52, 54, 72]), haze, 0.3 * far), (side < 0 ? 0.75 : 0.95) * (1 - 0.68 * far ** 1.2)];
/** Both cables, from the one end to the other: each pixel once, or where two pieces meet would be darker. */
function wires(p, t, haze, shift, x0, y0, shows) {
    for (const side of [-1, 1]) {
        let was = gondolaAt(IN, side, shift);
        for (let i = 1; i <= 90; i++) {
            const at = gondolaAt(IN + ((1 - IN) * i) / 90, side, shift);
            const [col, a] = wireAt(t, haze, side, clamp01((at.x - DEPART[0]) / (ARRIVE[0] - DEPART[0])));
            const n = max(1, round(at.x) - round(was.x));
            for (let q = 0; q < n; q++) {
                const [f0, f1] = [q / n, (q + 1) / n];
                const [from, to] = [round(was.y + (at.y - was.y) * f0), round(was.y + (at.y - was.y) * f1)];
                for (let y = min(from, to); y < max(from + 1, to, from); y++)
                    if (shows(round(was.x) + q, y))
                        p.set(round(was.x) + q - x0, y - y0, col, a);
            }
            was = at;
        }
    }
}
/** The cables as a picture, from where they leave the near peak to where they reach the far one, for the page to draw out between the two. */
export function gondolaWires(t, haze, behind) {
    const px = Object.assign(new Px(ARRIVE[0] - DEPART[0], 60), { glass: true });
    const y = DEPART[1] - 10;
    wires(px, t, haze, 0, DEPART[0], y, (u, v) => !behind(u, v, 0));
    return { id: 'wires', px, x: DEPART[0], y };
}
/** All of the gondola that moves: on the near peak's layer, with the far end fast to its own. `rates`: how fast each goes by. `ringing`: how loud the voices are, for each cabin's light. `open`: there's somebody up there. */
export function gondola(p, m, o) {
    const { shift, t, dark } = o;
    const shows = (x, y) => !o.behind(x, y, shift);
    // The cables: thinner in the air, the further off they are.
    if (p.apart)
        p.apart({ ...o.wires, rate: o.rates[0], to: o.rates[1] });
    else
        wires(p, t, o.haze, shift, 0, 0, shows);
    const s = m.since('gondola');
    const swing = s < 4 ? sin(s * 5) * (1 - s / 4) : 0;
    for (const { w, side, k } of cabinsAt(m.clock)) {
        const { x, y, z } = gondolaAt(w, side, shift);
        // (Where that is looking straight ahead: it's as far between the two peaks' speeds as it is between the peaks.)
        const ahead = gondolaAt(w, side).x;
        const rate = o.rates[0] + ((o.rates[1] - o.rates[0]) * (ahead - DEPART[0])) / (ARRIVE[0] - DEPART[0]);
        const size = 13 * z;
        const hang = 6 * z;
        // (They hang still while they're in a house.)
        const lean = swing * size * 0.45 * smooth((x - HOUSE.x1) / 20) * smooth((ARRIVE[0] + shift - 12 - x) / 20);
        const [cw, ch, drop] = [max(3, round(size * 0.86)), max(3, round(size * 0.9)), max(1, round(hang))];
        const far = (v) => mix(t(v), o.haze, 0.3 * clamp01(w));
        const red = far([214, 40, 44]);
        // Lit up inside like lanterns, a little brighter with the voices.
        const v = o.ringing(k);
        const near = s < 2.4 ? max(0, sin(s * 7 - w * 9)) : 0;
        const glass = dark ? mix([196, 120, 60], [255, 240, 190], min(1, v + near)) : mix(far([120, 190, 226]), [255, 255, 255], 0.6 * near + 0.2 * (m.on ? m.mids : 0));
        // (No light through the walls; and it's behind them, so that they're as sharp as the rest.)
        const out = smooth((x - HOUSE.x1 + 6) / 10) * smooth((ARRIVE[0] + shift - 3 - x) / 6);
        const light = (q, gx, gy) => {
            if (dark)
                glowAt(q, gx + lean, gy + hang + ch * 0.45, 5 + size, 5 + size * 0.9, [255, 190, 100], (0.7 * v + 0.35 * near) * out);
            else
                glowAt(q, gx + lean, gy + hang + ch * 0.45, 5 + size, 4 + size, [255, 250, 220], 0.7 * near * out);
        };
        spriteApart(p, `cabin${k}`, ahead, y, { rate, now: x - ahead }, [cw / 2 + 5, 1, drop + ch + 1], (q, cx, cy) => {
            const by = round(lean);
            const [x0, top] = [cx - (cw >> 1) + by, cy + drop];
            q.line(cx, cy, cx + by, top, far([52, 54, 72]));
            q.rect(x0, top, cw, ch, red);
            q.rect(x0, top + ch - 1, cw, 1, far([128, 20, 38]));
            if (cw > 3)
                q.rect(x0 + 1, top - 1, cw - 2, 1, far([240, 246, 252]));
            const rim = cw > 4 ? 1 : 0;
            q.rect(x0 + rim, top + max(1, round(ch * 0.2)), cw - rim * 2, max(1, round(ch * 0.44)), glass);
            if (cw > 7)
                for (const e of [0.36, 0.68])
                    q.rect(x0 + round(cw * e), top + 1, 1, ch - 2, red);
            if (cw > 8)
                q.rect(x0 + 3 + (k % 3), top + round(ch * 0.36), 2, 3, t([60, 50, 80]));
        }, shows, out > 0.02 && (dark || near > 0.1) ? light : undefined);
    }
    // Its flag, and those on the balcony, looking out.
    for (let i = 0; i < 7; i++)
        p.rect(HOUSE.x1 - 4 + i, HOUSE.eave - 20 + 0.9 * sin(m.clock * 5 - i * 0.9), 1, 4 - i * 0.2, t(i < 3 ? [224, 60, 66] : [240, 240, 246]));
    if (o.open)
        for (const [i, col] of [[31, [246, 176, 40]], [35, [30, 158, 128]], [42, [122, 78, 190]]].entries()) {
            const bob = mod(m.clock * 0.3 + i * 0.37, 1) < 0.12 ? 1 : 0;
            p.rect(col[0], HOUSE.floor - 9 - bob, 2, 3, t([...col[1]]));
            p.rect(col[0], HOUSE.floor - 11 - bob, 2, 2, t([226, 176, 146]));
        }
}
/** Where the snow's been cleared for a path: lit along its top edge, in the shade of itself below, with poles so that it can be found. */
export function footpath(bg, snow, col) {
    for (let k = 0; k <= 160; k++) {
        const [x, y] = along(PATH, k / 160);
        bg.rect(x - 1, y - 1, 3, 1, snow[5]);
        bg.rect(x - 1, y, 3, 1, snow[4]);
        bg.rect(x - 1, y + 1, 3, 1, snow[0]);
        bg.rect(x - 1, y + 2, 3, 1, snow[1], 0.7);
    }
    for (let k = 1; k < 9; k++) {
        const [x, y] = along(PATH, k / 9);
        bg.rect(x + 1, y - 3, 1, 4, col(hex('#d8643a')));
    }
}
/** Ways down between trees: over the top edge of the wood (`edge`), and winding on round every trunk in the way, to out of sight. */
export function throughTrees(trees, edge, to) {
    const starts = [384, 372, 396, 352, 330, 410, 300, 432, 364, 282, 388, 342, 316, 420];
    return starts.map((x0, k) => {
        let x = x0;
        let vx = 0;
        const y0 = edge(x0) - 1;
        const path = [];
        for (let y = y0; y < to; y += 0.5) {
            const near = trees.filter((q) => q.y > y - 1 && q.y < y + 8 && abs(q.x - x) < 7);
            let push = 0.09 * sin((y - y0) * 0.2 + k * 2) - (x - x0 - (320 - x0) * 0.35 * ((y - y0) / (to - y0))) * 0.012;
            for (const q of near)
                push += ((x >= q.x ? 1 : -1) * (7 - abs(q.x - x))) / 7 / (1.5 + max(0, q.y - y)) * 0.6;
            vx = max(-1.1, min(1.1, (vx + push) * 0.86));
            x += vx * 0.5;
            path.push([x, y]);
        }
        return { takes: 14 + 9 * speck(k, 1, 201), from: k * 12.3 + 5 * speck(k, 2, 201), k, path };
    });
}
/** How often each comes by again (s). */
const AGAIN = 31;
export function inTheWood(ways, edge, stood, lit, lamps, open) {
    return (p, m) => {
        const now = ways.slice(0, open()).flatMap((o) => {
            const s = mod(m.clock - o.from, AGAIN);
            if (s >= o.takes)
                return [];
            const at = (s / o.takes) * (o.path.length - 1);
            const i = floor(at);
            const [[ax, ay], [bx, by]] = [o.path[i], o.path[min(o.path.length - 1, i + 1)]];
            return [{ o, s, x: ax + (bx - ax) * (at - i), y: ay + (by - ay) * (at - i), way: (bx - ax) * 2 }];
        }).sort((a, b) => a.y - b.y);
        for (const { o, s, x, y, way } of now) {
            const h = 4.6 + (y - 150) * 0.04;
            // Over the edge: they come up from behind it first.
            const under = h * (1 - smooth(s / 1.1));
            const rider = { k: o.k * 3 + 1, style: (o.k % 3 ? 'parallel' : 'carve') };
            const pose = { u: 0, d: 0, lean: max(-1, min(1, way * 1.4)), way, sat: 0 };
            glideBy(p, x, y + under, h, rider, pose, lit, m.clock, 0.6, stood.past(y + under, under > 0.3 ? (u, v) => v < edge(u) : undefined));
            if (lamps && under < h * 0.4) {
                // Their lamp, on them and on the snow ahead.
                glowAt(p, x + way * 2, y + 1, 6, 3.5, [214, 230, 255], 0.5);
                sprite(p, x, y, [2, h + 2, 2], (q, x0, y0) => q.set(x0, y0 - round(h), [255, 250, 226]), stood.past(y));
            }
        }
    };
}
/** Whoever's just coming over the brow of the run, on its layer. `brow`: where its edge is. */
export function overTheBrow(p, who, m, brow, lit, stood) {
    for (const r of who) {
        const a = comingDown(r, m.clock);
        if (a?.on !== 'brow' || riding(r, m.clock))
            continue;
        const [x, y] = onSlope(a.at.u, a.at.d);
        const h = tallAt(0);
        const under = (h + 2) * (1 - a.up);
        glideBy(p, x, y + under, h, r, a.at, lit, m.clock, 0, stood.past(y + under, (u, v) => v < brow(u)));
    }
}
