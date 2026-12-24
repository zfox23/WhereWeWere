"use strict";
/**
 * Band Class — telling searches apart by what they mean, from their vectors:
 * made small enough to keep, sorted into topics of much the same thing, and
 * measured against them. The long loops let everything else go on meanwhile.
 * Pure.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.packed = exports.unsqueezed = exports.KEPT = void 0;
exports.unit = unit;
exports.dot = dot;
exports.squeezer = squeezer;
exports.meanOf = meanOf;
exports.apart = apart;
exports.nearestTo = nearestTo;
exports.topicsOf = topicsOf;
exports.sorted = sorted;
exports.marksOf = marksOf;
exports.along = along;
exports.unpacked = unpacked;
const random_1 = require("./random");
/** Numbers kept of each vector. */
exports.KEPT = 256;
const breathe = () => new Promise((go) => setImmediate(go));
/** Lets others have a turn when it's gone on for a while; `stop` may throw. */
function pacer(stop) {
    let since = Date.now();
    return async () => {
        if (Date.now() - since < 25)
            return;
        await breathe();
        stop();
        since = Date.now();
    };
}
function unit(v) {
    let n = 0;
    for (let i = 0; i < v.length; i++)
        n += v[i] * v[i];
    n = Math.sqrt(n);
    if (n > 0)
        for (let i = 0; i < v.length; i++)
            v[i] /= n;
    return v;
}
function dot(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++)
        s += a[i] * b[i];
    return s;
}
/**
 * Squeezes vectors of `size` numbers into KEPT of them, each a sum of the
 * others with signs drawn once and for all: angles between them stay about
 * what they were.
 */
function squeezer(size) {
    const r = (0, random_1.rng)(0x5eed + size);
    const signs = size > exports.KEPT ? Int8Array.from({ length: size * exports.KEPT }, () => (r() < 0.5 ? -1 : 1)) : null;
    return (v) => {
        const out = new Float32Array(exports.KEPT);
        if (!signs)
            for (let i = 0; i < size; i++)
                out[i] = v[i];
        else
            for (let k = 0; k < exports.KEPT; k++) {
                let s = 0;
                for (let i = 0, at = k * size; i < size; i++, at++)
                    s += v[i] * signs[at];
                out[k] = s;
            }
        let most = 0;
        for (const x of out)
            most = Math.max(most, Math.abs(x));
        return Buffer.from(Int8Array.from(out, (x) => (most ? Math.round((x / most) * 127) : 0)).buffer);
    };
}
const unsqueezed = (b) => unit(Float32Array.from(new Int8Array(b.buffer, b.byteOffset, b.length)));
exports.unsqueezed = unsqueezed;
function meanOf(vecs) {
    const out = new Float32Array(vecs[0]?.length ?? exports.KEPT);
    for (const v of vecs)
        for (let i = 0; i < out.length; i++)
            out[i] += v[i] / vecs.length;
    return out;
}
/** What's special about it: without what all of them have in common. */
function apart(v, mean) {
    const out = new Float32Array(v.length);
    for (let i = 0; i < v.length; i++)
        out[i] = v[i] - mean[i];
    return unit(out);
}
/** The nearest of `centres`, and how near. */
function nearestTo(v, centres) {
    let i = -1;
    let fit = -Infinity;
    for (let c = 0; c < centres.length; c++) {
        const s = dot(v, centres[c]);
        if (s > fit) {
            fit = s;
            i = c;
        }
    }
    return { i, fit };
}
/** How many are looked at to find the topics: enough for a couple of hundred. */
const SAMPLE = 12_000;
const ROUNDS = 12;
/** The middles of `k` topics (fewer, if there aren't as many different things). */
async function topicsOf(vecs, k, seed, stop = () => { }) {
    const r = (0, random_1.rng)(seed);
    const pause = pacer(stop);
    let some = vecs;
    if (vecs.length > SAMPLE) {
        const step = vecs.length / SAMPLE;
        some = Array.from({ length: SAMPLE }, (_, i) => vecs[Math.floor(i * step + r() * step)]);
    }
    // To begin with, some as different from each other as can be had.
    const centres = [Float32Array.from(some[Math.floor(r() * some.length)])];
    const off = new Float64Array(some.length).fill(Infinity);
    while (centres.length < k) {
        let all = 0;
        for (let i = 0; i < some.length; i++) {
            off[i] = Math.min(off[i], Math.max(0, 1 - dot(some[i], centres[centres.length - 1])));
            all += off[i];
        }
        if (all < 1e-6)
            break;
        let at = r() * all;
        let pick = 0;
        for (; pick < some.length - 1; pick++)
            if ((at -= off[pick]) <= 0)
                break;
        centres.push(Float32Array.from(some[pick]));
        await pause();
    }
    const whose = new Int32Array(some.length).fill(-1);
    for (let round = 0; round < ROUNDS; round++) {
        let moved = 0;
        const sums = centres.map((c) => new Float32Array(c.length));
        const sizes = new Array(centres.length).fill(0);
        for (let i = 0; i < some.length; i++) {
            const { i: c } = nearestTo(some[i], centres);
            if (whose[i] !== c)
                moved++;
            whose[i] = c;
            sizes[c]++;
            const sum = sums[c];
            const v = some[i];
            for (let d = 0; d < sum.length; d++)
                sum[d] += v[d];
            if (i % 64 === 0)
                await pause();
        }
        for (let c = 0; c < centres.length; c++)
            if (sizes[c])
                centres[c] = unit(sums[c]);
        if (moved < some.length / 200)
            break;
    }
    return centres;
}
/** Each one's topic, and how typical it is of it. */
async function sorted(vecs, centres, stop = () => { }) {
    const pause = pacer(stop);
    const out = [];
    for (let i = 0; i < vecs.length; i++) {
        out.push(nearestTo(vecs[i], centres));
        if (i % 64 === 0)
            await pause();
    }
    return out;
}
/** Marks to tell how far along a value is among `values`, kept so that later ones are told by the same. */
const MARKS = 33;
function marksOf(values) {
    const s = [...values].sort((a, b) => a - b);
    return s.length ? Array.from({ length: MARKS }, (_, i) => s[Math.round((i / (MARKS - 1)) * (s.length - 1))]) : [];
}
/** 0 below them all, 1 above. */
function along(marks, v) {
    if (!marks.length)
        return 0.5;
    const last = marks.length - 1;
    if (v <= marks[0])
        return 0;
    if (v >= marks[last])
        return 1;
    let i = 0;
    while (marks[i + 1] <= v)
        i++;
    return (i + (v - marks[i]) / (marks[i + 1] - marks[i] || 1)) / last;
}
const packed = (v) => Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64');
exports.packed = packed;
function unpacked(s) {
    const b = Buffer.from(s, 'base64');
    const out = new Float32Array(Math.floor(b.length / 4));
    for (let i = 0; i < out.length; i++)
        out[i] = b.readFloatLE(i * 4);
    return out;
}
