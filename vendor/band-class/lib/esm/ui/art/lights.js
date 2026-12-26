/**
 * Band Class art — light that plays the music: bars that rise with the bass,
 * middle and highs, buildings that are one great equalizer, auroras that are
 * another, lasers and beams.
 *
 * Nothing here flashes: levels come smoothed (levels.ts), and what answers a
 * beat fades. Anything big and bright (a bank of lamps on the crowd) comes no
 * more than every other beat.
 */
import { lay, mix } from '../pixel';
import { screen, speck } from './canvas';
import { swing } from './dance';
import { glowAt, mod } from './stage';
const { sin, cos, floor, max, min, round, abs, PI } = Math;
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** How strong the music is at `u`, from its lowest (0) to its highest (1). */
export const heard = (m, u) => (u < 0.5 ? m.bass + (m.mids - m.bass) * u * 2 : m.mids + (m.highs - m.mids) * (u - 0.5) * 2);
/** How high bar `k` of `n` stands, 0..1: its part of the music, each with a life of its own, the low ones kicking. Barely stirring when nothing plays. */
export function bar(m, k, n) {
    const u = n > 1 ? k / (n - 1) : 0.3;
    const v = heard(m, u);
    if (v < 0.01 && !m.on)
        return 0.12 + 0.06 * sin(m.clock * 0.9 + k * 1.3);
    const own = 0.68 + 0.32 * sin(k * 2.4 + m.roll * (1.1 + (k % 3) * 0.45));
    return clamp(v * own * 0.95 + m.dip * (0.3 - 0.2 * u) + 0.04);
}
/** A building with lights all over its face, playing as an equalizer: one bar for each column of them, or one for all of a narrow one. */
export function facade(p, m, f) {
    const n = max(1, floor((f.w - 1) / 3));
    const rows = max(1, floor((f.base - f.top - 3) / 3));
    const x0 = f.x + round((f.w - n * 3 + 1) / 2);
    // Its windows go out, so that the lights are what's seen.
    p.rect(f.x + 1, f.top + 1, f.w - 2, f.base - f.top - 1, [12, 10, 26], 0.72);
    let most = 0;
    for (let i = 0; i < n; i++) {
        const v = n < 4 ? bar(m, f.seed ?? 0, 7) : bar(m, i, n);
        most = max(most, v);
        const up = v * rows;
        for (let r = 0; r < rows; r++) {
            const on = clamp(up - r);
            const u = r / max(1, rows - 1);
            const col = u < 0.6 ? mix(f.cols[0], f.cols[1], u / 0.6) : mix(f.cols[1], f.cols[2], (u - 0.6) / 0.4);
            p.rect(x0 + i * 3, f.base - 4 - r * 3, 2, 2, col, 0.1 + 0.9 * on);
        }
    }
    glowAt(p, f.x + f.w / 2, f.base - most * (f.base - f.top) * 0.6, f.w * 0.9, (f.base - f.top) * 0.55, f.cols[1], 0.12 + 0.3 * most);
    glowAt(p, f.x + f.w / 2, f.top, f.w * 0.8, 12, f.cols[2], 0.5 * max(0, most - 0.55));
}
/** A laser: a thin line from (x, y), `a` round from straight up (clockwise), thinning out over `len`. Not past `till` down. */
export function laser(p, x, y, a, len, col, k, till = Infinity) {
    if (k < 0.02)
        return;
    const [dx, dy] = [sin(a), -cos(a)];
    // One step for each px of its longer side.
    const by = 1 / max(abs(dx), abs(dy));
    for (let d = 0; d < len; d += by) {
        const yy = y + dy * d;
        if (yy > till)
            break;
        screen(p, x + dx * d, yy, d < 5 ? mix(col, [255, 255, 255], 0.6) : col, k * (1 - (d / len) ** 1.5));
    }
}
/** Ways for a bank of `lasers` or lamps to move. `u`: which of them, -1 to 1; gives -1 to 1, about. */
const WAYS = [
    // A fan, opening and closing.
    (u, t) => u * (0.7 + 0.3 * swing(t, 4)),
    // All of them over to one side and back.
    (u, t) => u * 0.45 + 0.5 * swing(t, 4),
    // A wave along the fan.
    (u, t) => u * 0.85 + 0.16 * sin((PI * t) / 2 + u * 4),
    // Two halves, through each other.
    (u, t) => u * swing(t, 4) + 0.12 * u,
];
/** Which way one of them points now: another way every eight beats, going over to it in one. */
export function way(m, u, from = 0) {
    const turn = floor(m.t / 8) + from;
    const into = clamp(m.t - floor(m.t / 8) * 8);
    const e = into * into * (3 - 2 * into);
    const at = (n) => WAYS[((n % WAYS.length) + WAYS.length) % WAYS.length](u, m.t);
    return at(turn - 1) * (1 - e) + at(turn) * e;
}
/** Bright on every other beat, and gone well before the next: for whatever's too big to go on each. */
export const flare = (t) => {
    const f = t / 2 - floor(t / 2);
    return max(0, 1 - f / 0.7) ** 2;
};
/** The colours of an aurora, foot to top. */
const AURORA = Array.from({ length: 33 }, (_, i) => (i < 17 ? mix([70, 255, 150], [80, 235, 205], i / 16) : i < 25 ? mix([80, 235, 205], [130, 120, 245], (i - 16) / 9) : mix([130, 120, 245], [230, 80, 200], (i - 24) / 8)));
/** A curtain of northern lights from `x0` to `x1`, that's an equalizer too: it stands taller and burns brighter where the music is strong, lows to the left and highs to the right. */
export function curtain(p, m, x0, x1, c) {
    const n = max(2, Math.ceil((x1 - x0) / c.wide) + 1);
    const bars = Array.from({ length: n }, (_, k) => bar(m, k, n));
    for (let x = floor(x0); x < x1; x++) {
        const at = (x - x0) / c.wide;
        const k = min(n - 2, floor(at));
        const f = at - k;
        const s = f * f * (3 - 2 * f);
        const v = bars[k] * (1 - s) + bars[k + 1] * s;
        const pleat = 0.72 + 0.2 * sin(x * 0.55 + c.seed * 3 + m.clock * 0.7 + 2 * sin(x * 0.07 - m.clock * 0.3)) + 0.12 * sin(x * 1.7 + c.seed);
        const tall = c.tall * (0.3 + 0.7 * v) * (0.88 + 0.12 * pleat);
        const a = c.a * pleat * (0.3 + 0.7 * v);
        const y = round(c.foot(x));
        for (let j = 0; j < tall; j++) {
            const u = j / tall;
            screen(p, x, y - j, AURORA[floor(u * 32)], a * (1 - u) ** 1.25 * min(1, j / 3 + 0.3));
        }
    }
}
/** How a curtain fades, foot to top. */
const FADE = Float32Array.from({ length: 129 }, (_, i) => (1 - i / 128) ** 1.25);
/**
 * Several curtains, one behind another, that are soft at the foot: a whole
 * sky of them. Their light's added up first and laid down once, which costs a
 * good deal less than each by itself, and looks the same however the page
 * puts the picture together. They hang from `x0` to `x1` wherever we look, and
 * only what's between `from` and `to` is drawn. `below(x)`: where the land hides them.
 */
export function curtains(p, m, { x0, x1, from, to }, all, top, below) {
    const own = all.map((c) => {
        const n = max(2, Math.ceil((x1 - x0) / c.wide) + 1);
        return Array.from({ length: n }, (_, k) => bar(m, k, n));
    });
    const H = 400;
    const sum = new Float32Array(H * 3);
    // (Two columns at a time, and every other row, with what's between them in between: they're soft.)
    for (let x = floor(from / 2) * 2; x < to; x += 2) {
        const end = floor(below(x));
        sum.fill(0);
        for (const [q, c] of all.entries()) {
            const bars = own[q];
            const at = (x - x0) / c.wide;
            const k = max(0, min(bars.length - 2, floor(at)));
            const f = clamp(at - k);
            const s = f * f * (3 - 2 * f);
            const v = bars[k] * (1 - s) + bars[k + 1] * s;
            const pleat = 0.72 + 0.2 * sin(x * 0.55 + c.seed * 3 + m.clock * 0.7 + 2 * sin(x * 0.07 - m.clock * 0.3)) + 0.12 * sin(x * 1.7 + c.seed);
            const tall = c.tall * (0.42 + 0.58 * v) * (0.88 + 0.12 * pleat);
            const a = c.a * pleat * (0.36 + 0.64 * v);
            const foot = round(c.foot(x));
            // (Its top twentieth is too faint to see.)
            const first = max(top, floor(foot - tall * 0.95));
            const until = min(end + 1, foot + c.soft);
            for (let y = first + ((first - top) & 1); y < until; y += 2) {
                const j = foot - y;
                const u = j <= 0 ? 0 : j >= tall ? 1 : j / tall;
                const b = (a * FADE[(u * 128) | 0] * (j < c.soft ? (j + c.soft) / (2 * c.soft) : 1)) / 255;
                const col = AURORA[(u * 32) | 0];
                const i = (y - top) * 3;
                // (As one light over another.)
                sum[i] += (1 - sum[i]) * col[0] * b;
                sum[i + 1] += (1 - sum[i + 1]) * col[1] * b;
                sum[i + 2] += (1 - sum[i + 2]) * col[2] * b;
            }
        }
        const px = round(x + p.ox);
        const rows = min(H - 2, end - top);
        for (let i = 3; i < rows * 3; i += 6)
            for (let q = i; q < i + 3; q++)
                sum[q] = (sum[q - 3] + sum[q + 3]) / 2;
        for (let i = 0; i < rows; i++) {
            const r = sum[i * 3];
            const g = sum[i * 3 + 1];
            const b = sum[i * 3 + 2];
            const most = r > g ? (r > b ? r : b) : g > b ? g : b;
            if (most < 0.012)
                continue;
            // (Laid on as paint that's as strong as the light is: over a dark sky it's the same, and it's the same in every browser.)
            const up = 255 / most;
            const py = round(top + i + p.oy);
            if (py < 0 || py >= p.h)
                continue;
            const a = most < 0.99 ? most : 0.99;
            for (let q = px < 0 ? 0 : px; q < px + 2 && q < p.w; q++) {
                if (p.glass)
                    lay(p.data, (py * p.w + q) * 4, r * up, g * up, b * up, a);
                else
                    p.set(q - p.ox, top + i, [r * up, g * up, b * up], a);
            }
        }
    }
}
/** Fireflies from `x0` to `x1`, wandering between `y0` and `y1`: with a song on, half of them light on one beat and half on the next. */
export function fireflies(p, m, o) {
    for (let k = 0; k < o.n; k++) {
        const x = o.x0 + mod(speck(k, 1, o.seed) * (o.x1 - o.x0) + sin(m.clock * 0.3 + k) * 20, o.x1 - o.x0);
        if (x < o.from || x > o.to)
            continue;
        const y = o.y0 + speck(k, 2, o.seed) * (o.y1 - o.y0) + sin(m.clock * 0.8 + k * 2) * 5;
        const v = m.on ? (mod(m.near + k, 2) === 0 ? m.dip : 0.1) : max(0, sin(m.clock * 1.4 + k * 1.7)) ** 3;
        p.set(x, y, [236, 255, 140], 0.2 + 0.8 * v);
        if (v > 0.15)
            glowAt(p, x, y, 7, 7, [206, 255, 90], 0.85 * v);
    }
}
/** Stars that keep time: a fifth of them to a beat, and a glint of the rest with the highs. `below(x)`: where the land starts. */
export function starlight(p, m, o) {
    for (let n = 0; n < o.n; n++) {
        const x = o.x0 + speck(n, 1, o.seed) * (o.x1 - o.x0);
        if (x < o.from || x > o.to)
            continue;
        const y = o.top + speck(n, 2, o.seed) * 118;
        if (y > o.below(x) - 3)
            continue;
        // (From one brightness to another, three a second.)
        const f = m.clock * 3 + speck(n, 3, o.seed);
        const twinkle = speck(n, floor(f), o.seed + 1) + (speck(n, floor(f) + 1, o.seed + 1) - speck(n, floor(f), o.seed + 1)) * (f - floor(f));
        const v = m.on ? (mod(n + m.near, 5) === 0 ? m.dip : 0) + 0.3 * m.highs * twinkle : max(0, sin(m.clock * 1.1 + n * 2)) ** 4;
        if (v < 0.08)
            continue;
        p.set(x, y, [255, 255, 255], v);
        for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
            p.set(x + i, y + j, [190, 214, 255], 0.6 * v);
        if (n % 4 === 0)
            glowAt(p, x, y, 6, 6, [180, 206, 255], 0.6 * v);
    }
}
