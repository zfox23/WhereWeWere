"use strict";
/**
 * Band Class — edits to the era boundaries (pure; the era bar uses them).
 * Segments are in order; each runs to the next one's start.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.splitSegment = splitSegment;
exports.mergeWithNext = mergeWithNext;
exports.toggleKind = toggleKind;
exports.moveBoundary = moveBoundary;
exports.monthsOf = monthsOf;
const state_1 = require("./state");
/** Split a segment so a new one starts at `month` (inside it, not its first month). */
function splitSegment(segs, id, month, lastMonth) {
    const i = segs.findIndex((s) => s.id === id);
    if (i < 0)
        return segs;
    const end = segs[i + 1]?.start ?? null;
    if (month <= segs[i].start || (end && month >= end) || (!end && month > lastMonth))
        return segs;
    const taken = new Set(segs.map((s) => s.id));
    const added = { id: (0, state_1.segmentIdFor)(month, taken), start: month, kind: segs[i].kind };
    return [...segs.slice(0, i + 1), added, ...segs.slice(i + 1)];
}
/** Fold the next segment into this one (this one keeps its id and story). */
function mergeWithNext(segs, id) {
    const i = segs.findIndex((s) => s.id === id);
    if (i < 0 || i === segs.length - 1)
        return segs;
    return [...segs.slice(0, i + 1), ...segs.slice(i + 2)];
}
/** Student ↔ interlude. */
function toggleKind(segs, id) {
    return segs.map((s) => (s.id === id ? { ...s, kind: s.kind === 'era' ? 'interlude' : 'era' } : s));
}
/** Move the boundary before segment `index` to `month`, keeping every segment at least a month long. */
function moveBoundary(segs, index, month, lastMonth) {
    if (index <= 0 || index >= segs.length)
        return segs;
    const lo = segs[index - 1].start;
    const hi = segs[index + 1]?.start ?? null;
    const months = (0, state_1.monthRange)(lo, hi ?? lastMonth);
    // Allowed: after the previous start, and before the next start (or up to the last month).
    const allowed = months.filter((m) => m > lo && (hi ? m < hi : m <= lastMonth));
    if (allowed.length === 0)
        return segs;
    const clamped = month < allowed[0] ? allowed[0] : month > allowed[allowed.length - 1] ? allowed[allowed.length - 1] : month;
    return segs.map((s, k) => (k === index ? { ...s, start: clamped } : s));
}
/** The months of segment `i`, first to last. */
function monthsOf(segs, i, lastMonth) {
    const next = segs[i + 1]?.start;
    const all = (0, state_1.monthRange)(segs[i].start, next ?? lastMonth);
    return next ? all.slice(0, -1) : all;
}
