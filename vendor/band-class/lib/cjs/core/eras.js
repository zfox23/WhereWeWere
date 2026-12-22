"use strict";
/**
 * Band Class — where one era of listening ends and the next begins.
 *
 * Each month is a direction in "what was played" space: its first artists'
 * shares of the plays, with genres at half weight, each square-rooted so one
 * artist's binge can't swing the month on its own (a broad change in what
 * was played still does). A run of months whose
 * directions agree is an era. An era's cost is how much its months disagree:
 * Σw − |Σ w·v| (w = √plays, v the month's unit vector), which is 0 when every
 * month points the same way. The cheapest cut into eras, paying `lambda` for
 * each one, is found by dynamic programming; `lambda` is searched so the class
 * has 8–20 students (fewer when there are few months).
 *
 * Quiet stretches (3+ months with next to no plays) become interludes that
 * split the timeline; an era whose months barely agree, or that has few plays,
 * becomes an interlude too. Interludes get a page but no seat.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.nextMonth = exports.MIN_ERA_MONTHS = void 0;
exports.detectEras = detectEras;
exports.segmentSpan = segmentSpan;
const state_1 = require("./state");
Object.defineProperty(exports, "nextMonth", { enumerable: true, get: function () { return state_1.nextMonth; } });
exports.MIN_ERA_MONTHS = 2;
const QUIET_RUN = 3;
/** The month's direction: features square-rooted (binges damped), scaled to length 1. */
function unit(features) {
    const damped = Object.entries(features)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => [k, Math.sqrt(v)]);
    let norm = 0;
    for (const [, v] of damped)
        norm += v * v;
    norm = Math.sqrt(norm);
    const out = new Map();
    if (norm === 0)
        return out;
    for (const [k, v] of damped)
        out.set(k, v / norm);
    return out;
}
function median(xs) {
    if (xs.length === 0)
        return 0;
    const s = [...xs].sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
/** cost[i][j]: months i..j-1 as one era (j > i); with `coherence` = |Σwv| / Σw. */
function costs(w, v) {
    const n = w.length;
    const cost = Array.from({ length: n + 1 }, () => new Array(n + 1).fill(0));
    const coherence = Array.from({ length: n + 1 }, () => new Array(n + 1).fill(1));
    for (let i = 0; i < n; i++) {
        const sum = new Map();
        let sq = 0; // |S|²
        let sw = 0;
        for (let j = i; j < n; j++) {
            // |S + w v|² = |S|² + 2w(S·v) + w²|v|²
            let dot = 0;
            let vv = 0;
            for (const [k, x] of v[j]) {
                dot += (sum.get(k) ?? 0) * x;
                vv += x * x;
            }
            sq += 2 * w[j] * dot + w[j] * w[j] * vv;
            for (const [k, x] of v[j])
                sum.set(k, (sum.get(k) ?? 0) + w[j] * x);
            sw += w[j];
            const len = Math.sqrt(Math.max(0, sq));
            cost[i][j + 1] = sw - len;
            coherence[i][j + 1] = sw > 0 ? len / sw : 1;
        }
    }
    return { cost, coherence };
}
/** Best cut of [a, b) into pieces of at least `minLen` (a shorter block stays whole). */
function segmentBlock(a, b, cost, lambda, minLen) {
    if (b - a < 2 * minLen)
        return [a];
    const best = new Array(b + 1).fill(Infinity);
    const from = new Array(b + 1).fill(-1);
    best[a] = 0;
    for (let j = a + minLen; j <= b; j++) {
        for (let i = a; i <= j - minLen; i++) {
            if (best[i] === Infinity)
                continue;
            // The block's remainder must still be cuttable.
            const c = best[i] + cost[i][j] + lambda;
            if (c < best[j]) {
                best[j] = c;
                from[j] = i;
            }
        }
    }
    const starts = [];
    for (let j = b; j > a; j = from[j]) {
        if (from[j] < 0)
            return [a];
        starts.push(from[j]);
    }
    return starts.reverse();
}
/**
 * Eras and interludes from monthly features. Months must be in order;
 * gaps are filled with empty months. Returns segments with ids `e-YYYY-MM`.
 */
function detectEras(input, opts = {}) {
    const given = input.filter((m) => m.plays > 0).sort((a, b) => a.month.localeCompare(b.month));
    if (given.length === 0)
        return [];
    const byMonth = new Map(given.map((m) => [m.month, m]));
    const months = (0, state_1.monthRange)(given[0].month, given[given.length - 1].month).map((month) => byMonth.get(month) ?? { month, plays: 0, features: {} });
    const n = months.length;
    const plays = months.map((m) => m.plays);
    const w = plays.map((p) => Math.sqrt(p));
    const v = months.map((m) => unit(m.features));
    const med = median(plays.filter((p) => p > 0));
    const quietBelow = Math.max(5, 0.15 * med);
    const quiet = plays.map((p) => p < quietBelow);
    // Blocks of listening between quiet runs (a quiet run is QUIET_RUN+ months).
    const blocks = [];
    for (let i = 0; i < n;) {
        let j = i;
        if (quiet[i]) {
            while (j < n && quiet[j])
                j++;
            if (j - i >= QUIET_RUN) {
                blocks.push({ a: i, b: j, quiet: true });
                i = j;
                continue;
            }
        }
        // A listening block runs until the next long quiet run.
        j = i;
        while (j < n) {
            if (quiet[j]) {
                let k = j;
                while (k < n && quiet[k])
                    k++;
                if (k - j >= QUIET_RUN)
                    break;
                j = k;
            }
            else
                j++;
        }
        blocks.push({ a: i, b: j, quiet: false });
        i = j;
    }
    const { cost, coherence } = costs(w, v);
    const active = blocks.filter((b) => !b.quiet);
    const activeMonths = active.reduce((s, b) => s + b.b - b.a, 0);
    const hi = Math.max(1, Math.min(opts.maxEras ?? 20, Math.floor(activeMonths / exports.MIN_ERA_MONTHS)));
    const lo = Math.min(opts.minEras ?? 8, hi, Math.max(1, Math.floor(activeMonths / 3)));
    const cut = (lambda) => active.map((b) => segmentBlock(b.a, b.b, cost, lambda, exports.MIN_ERA_MONTHS));
    const count = (c) => c.reduce((s, x) => s + x.length, 0);
    const meanW = w.reduce((s, x) => s + x, 0) / Math.max(1, w.filter((x) => x > 0).length);
    let lambda = 1.5 * meanW;
    let cuts = cut(lambda);
    if (count(cuts) < lo || count(cuts) > hi) {
        // More lambda, fewer eras: search between "every month" and "one per block".
        let low = 0;
        let high = w.reduce((s, x) => s + x, 0) + 1;
        for (let it = 0; it < 48; it++) {
            lambda = (low + high) / 2;
            cuts = cut(lambda);
            const c = count(cuts);
            if (c > hi)
                low = lambda;
            else if (c < lo)
                high = lambda;
            else
                break;
        }
        // Couldn't land in range (blocks too short): take the side with more eras within the cap.
        if (count(cuts) > hi)
            cuts = cut(high);
    }
    // Pieces, in order, with their kind.
    const pieces = [];
    for (const block of blocks) {
        if (block.quiet) {
            pieces.push({ a: block.a, kind: 'interlude' });
            continue;
        }
        const starts = cuts[active.indexOf(block)];
        starts.forEach((a, k) => {
            const b = k + 1 < starts.length ? starts[k + 1] : block.b;
            const perMonth = plays.slice(a, b).reduce((s, x) => s + x, 0) / (b - a);
            const scattered = b - a >= 3 && coherence[a][b] < 0.2;
            pieces.push({ a, kind: perMonth < 0.3 * med || scattered ? 'interlude' : 'era' });
        });
    }
    // Never a class without students.
    if (!pieces.some((p) => p.kind === 'era'))
        for (const p of pieces)
            p.kind = 'era';
    const segments = [];
    const taken = new Set();
    for (const p of pieces) {
        const last = segments[segments.length - 1];
        if (last && last.kind === 'interlude' && p.kind === 'interlude')
            continue;
        const start = months[p.a].month;
        const id = (0, state_1.segmentIdFor)(start, taken);
        taken.add(id);
        segments.push({ id, start, kind: p.kind });
    }
    return segments;
}
/** A segment's months: from its start to the month before the next one (the last runs to `lastMonth`). */
function segmentSpan(segments, i, lastMonth) {
    const start = segments[i].start;
    const next = segments[i + 1]?.start;
    if (!next)
        return { start, end: lastMonth >= start ? lastMonth : start };
    const [y, m] = next.split('-').map(Number);
    const end = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
    return { start, end };
}
