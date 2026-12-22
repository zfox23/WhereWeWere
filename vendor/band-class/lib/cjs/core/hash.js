"use strict";
/** Small, stable hashes: the same everywhere, so every browser (and the server) works out the same camp. */
Object.defineProperty(exports, "__esModule", { value: true });
exports.seededHash = seededHash;
exports.shuffled = shuffled;
/** A 32-bit hash of `s`, mixed with `seed` (FNV-1a, then a final avalanche). */
function seededHash(s, seed = 0) {
    let h = (0x811c9dc5 ^ seed) >>> 0;
    for (let i = 0; i < s.length; i++)
        h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
}
/** The items in an order chosen by `seed`, whatever order they came in. */
function shuffled(items, key, seed) {
    return items
        .map((t) => ({ t, k: key(t), h: seededHash(key(t), seed) }))
        .sort((a, b) => a.h - b.h || (a.k < b.k ? -1 : 1))
        .map((x) => x.t);
}
