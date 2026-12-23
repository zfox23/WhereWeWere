/**
 * Band Camp — the noises of the place, made from scratch: a fire, water,
 * wind, crickets, birds, clapping, steps. Each is samples (mono, about -1 to
 * 1); those that go on for ever join their own beginning without a seam.
 * Pure (no Web Audio).
 */
import { rng } from './pixel';
/** Samples a second: plenty for these, and half the work. */
export const RATE = 24_000;
const { sin, exp, PI, max, min, floor, abs, sqrt } = Math;
const TAU = PI * 2;
/** Lets through what's below `hz`, sample by sample. */
const below = (hz) => {
    const k = 1 - exp((-TAU * hz) / RATE);
    let y = 0;
    return (x) => (y += (x - y) * k);
};
const between = (lo, hi) => {
    const [a, b] = [below(hi), below(lo)];
    return (x) => {
        const v = a(x);
        return v - b(v);
    };
};
/** As loud as asked (RMS), and never past full. */
function even(d, rms) {
    let sum = 0;
    let peak = 0;
    for (const v of d) {
        sum += v * v;
        peak = max(peak, abs(v));
    }
    const k = min(rms / sqrt(sum / d.length || 1), 0.98 / (peak || 1));
    for (let i = 0; i < d.length; i++)
        d[i] *= k;
    return d;
}
/** `s` seconds that go round: a little more is made, and its end is faded into the beginning. */
function round(s, rms, make) {
    const n = floor(s * RATE);
    const over = floor(0.25 * RATE);
    const d = make(n + over);
    const out = d.slice(0, n);
    for (let i = 0; i < over; i++) {
        const u = i / over;
        out[i] = d[i] * sqrt(u) + d[n + i] * sqrt(1 - u);
    }
    return even(out, rms);
}
/** A swell that comes `times` in the loop, 0 to 1. */
const swell = (i, n, times, at) => 0.5 + 0.5 * sin(TAU * ((i / n) * times + at));
export function fire() {
    const r = rng(11);
    return round(7, 0.1, (n) => {
        const d = new Float32Array(n);
        const low = between(60, 260);
        for (let i = 0; i < n; i++)
            d[i] = low(r() * 2 - 1) * 1.1;
        // Crackles: many small, a few that pop.
        for (let i = 0; i < n; i += floor((0.01 + r() * r() * 0.24) * RATE)) {
            const loud = 0.12 + 0.88 * r() ** 5;
            const lasts = (0.0015 + 0.009 * r()) * RATE;
            const tone = between(700 + 900 * r(), 5200);
            for (let j = 0; j < lasts * 5 && i + j < n; j++)
                d[i + j] += tone(r() * 2 - 1) * loud * exp(-j / lasts);
        }
        return d;
    });
}
export function water() {
    const r = rng(12);
    const loop = 12 * RATE;
    return round(12, 0.1, (n) => {
        const d = new Float32Array(n);
        const [deep, light] = [between(120, 520), between(600, 2400)];
        for (let i = 0; i < n; i++) {
            // Small waves, each running up the sand and draining back.
            const a = swell(i, loop, 4, 0) ** 2 * (0.6 + 0.4 * swell(i, loop, 1, 0.3));
            const b = swell(i, loop, 7, 0.4) ** 3;
            const x = r() * 2 - 1;
            d[i] = deep(x) * (0.25 + a) + light(x) * (0.05 + 0.3 * a * b);
        }
        return d;
    });
}
export function wind() {
    const r = rng(13);
    const loop = 15 * RATE;
    return round(15, 0.1, (n) => {
        const d = new Float32Array(n);
        const [low, leaves] = [between(140, 600), between(1500, 5000)];
        for (let i = 0; i < n; i++) {
            const gust = 0.25 + 0.75 * swell(i, loop, 1, 0) * (0.5 + 0.5 * swell(i, loop, 3, 0.2));
            const x = r() * 2 - 1;
            d[i] = low(x) * gust + leaves(x) * gust * gust * 0.5;
        }
        return d;
    });
}
/** Crickets: one near, others answering. `n`: which lot. */
export function crickets(n) {
    const r = rng(20 + n);
    const s = n ? 5.6 : 6.4;
    return round(s, 0.05, (len) => {
        const d = new Float32Array(len);
        for (let k = 0; k < 3; k++) {
            const hz = 4100 + 320 * n + 260 * k;
            const each = s / (6 + k + n);
            for (let t = k * 0.21; t < len / RATE; t += each * (0.96 + 0.08 * r()))
                for (let p = 0; p < 4; p++) {
                    const from = floor((t + p * 0.034) * RATE);
                    const lasts = floor(0.021 * RATE);
                    for (let j = 0; j < lasts && from + j < len; j++)
                        d[from + j] += sin((TAU * hz * j) / RATE) * sin((PI * j) / lasts) ** 2 * (1 - k * 0.34);
                }
        }
        return d;
    });
}
/** Notes, one after another: from one pitch to another, each so long (s), with a wait after. */
function whistle(notes, rms, wobble = 0) {
    const d = new Float32Array(floor(notes.reduce((t, n) => t + n[2] + n[3], 0) * RATE));
    let at = 0;
    for (const [from, to, lasts, rest] of notes) {
        const n = floor(lasts * RATE);
        let phase = 0;
        for (let j = 0; j < n && at + j < d.length; j++) {
            const u = j / n;
            phase += (TAU * (from + (to - from) * u) * (1 + wobble * sin(TAU * 26 * (j / RATE)))) / RATE;
            d[at + j] = (sin(phase) + 0.12 * sin(phase * 2)) * sin(PI * u) ** 0.7;
        }
        at += n + floor(rest * RATE);
    }
    return even(d, rms);
}
/** Songs of the birds there are. */
export const birds = () => [
    whistle([[3900, 3700, 0.16, 0.05], [3100, 3050, 0.24, 0.02]], 0.1),
    whistle([[2600, 3400, 0.07, 0.04], [3500, 2900, 0.08, 0.05], [2700, 3600, 0.07, 0.04], [3600, 2500, 0.13, 0.02]], 0.1),
    whistle(Array.from({ length: 9 }, (_, i) => [4600 - i * 90, 3700 - i * 90, 0.045, 0.028]), 0.08),
    whistle([[2300, 2350, 0.2, 0.09], [2900, 2850, 0.14, 0.05], [2500, 3100, 0.26, 0.02]], 0.1, 0.02),
];
export const owl = () => whistle([[330, 350, 0.22, 0.3], [340, 350, 0.12, 0.08], [345, 355, 0.14, 0.1], [355, 315, 0.6, 0.05]], 0.12, 0.006);
/** `n` people clapping, and a cheer or two if there are enough of them; it swells, and dies away. */
export function applause(n) {
    const r = rng(40 + n);
    const s = 3.6;
    const len = floor(s * RATE);
    const d = new Float32Array(len);
    for (let k = 0; k < n; k++) {
        const each = 0.2 + 0.09 * r();
        const [from, to] = [r() * 0.5, 1.7 + r() * 1.7];
        const hands = 900 + 900 * r();
        const near = 0.35 + 0.65 * r();
        for (let t = from; t < to; t += each * (0.9 + 0.2 * r())) {
            const tone = between(hands * 0.6, hands * 1.7);
            const i = floor(t * RATE);
            const loud = near * (0.7 + 0.3 * r()) * min(1, (to - t) * 1.5);
            const lasts = (0.004 + 0.004 * r()) * RATE;
            for (let j = 0; j < lasts * 5 && i + j < len; j++)
                d[i + j] += tone(r() * 2 - 1) * loud * exp(-j / lasts) * 2;
        }
    }
    for (let k = 0; k < floor(n / 5); k++) {
        // "Woo!"
        const [i, lasts, hz] = [floor((0.15 + r() * 0.9) * RATE), floor((0.5 + r() * 0.4) * RATE), 330 + r() * 280];
        let phase = 0;
        for (let j = 0; j < lasts && i + j < len; j++) {
            const u = j / lasts;
            phase += (TAU * hz * (1 + 0.55 * sin(PI * min(1, u * 1.25)))) / RATE;
            d[i + j] += (sin(phase) + 0.35 * sin(phase * 2) + 0.12 * sin(phase * 3)) * sin(PI * u) * 0.13;
        }
    }
    return even(d, 0.09);
}
export function step(on, n = 0) {
    const r = rng(60 + n * 7 + on.length);
    const len = floor((on === 'sand' ? 0.17 : 0.13) * RATE);
    const d = new Float32Array(len);
    const tone = on === 'wood' ? between(90, 900) : on === 'sand' ? between(300, 2600) : between(500, 4200);
    const hz = 118 + 14 * n;
    for (let j = 0; j < len; j++) {
        const t = j / RATE;
        const rise = min(1, t / (on === 'wood' ? 0.002 : 0.018));
        const grit = tone(r() * 2 - 1) * rise * exp(-t / (on === 'wood' ? 0.012 : 0.035));
        d[j] = on === 'wood' ? grit * 1.2 + (sin(TAU * hz * t) + 0.4 * sin(TAU * hz * 2.7 * t)) * exp(-t / 0.03) * rise : grit;
    }
    return even(d, on === 'wood' ? 0.1 : 0.06);
}
