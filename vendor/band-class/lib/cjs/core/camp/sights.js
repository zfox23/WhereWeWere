"use strict";
/**
 * Band Camp — what there is to see at a moment, besides the camp itself: in
 * the sky, on the lake and over the grass. Never all of it at once. Each day
 * has its own few of everything there is; they take turns, a quarter of an
 * hour or so each, and never all change together.
 *
 * It's worked out from the camp's seed, the clock and the hour's light, so
 * whoever looks in at the same moment (by the same light) sees the same.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIGHTS = void 0;
exports.castOf = castOf;
exports.sightsAt = sightsAt;
const hash_1 = require("../hash");
const ALL = ['dawn', 'day', 'dusk', 'night'];
const LIGHT = ['dawn', 'day', 'dusk'];
const DARK = ['dusk', 'night'];
exports.SIGHTS = {
    // How the clouds are.
    puffs: { place: 'clouds', hours: ALL },
    wisps: { place: 'clouds', hours: ALL },
    towers: { place: 'clouds', hours: ALL },
    rows: { place: 'clouds', hours: ALL },
    clear: { place: 'clouds', hours: ALL },
    balloons: { place: 'sky', hours: LIGHT },
    jet: { place: 'sky', hours: ALL },
    biplane: { place: 'sky', hours: ['day'] },
    geese: { place: 'sky', hours: LIGHT },
    gulls: { place: 'sky', hours: LIGHT },
    starlings: { place: 'sky', hours: ['dawn', 'dusk'] },
    kites: { place: 'sky', hours: ['day'] },
    rainbow: { place: 'sky', hours: ['dawn', 'day'] },
    airship: { place: 'sky', hours: ['day', 'dusk', 'night'] },
    lanterns: { place: 'sky', hours: DARK },
    drones: { place: 'sky', hours: DARK },
    beams: { place: 'sky', hours: DARK },
    constellations: { place: 'sky', hours: ['night'] },
    aurora: { place: 'sky', hours: ['night'] },
    meteors: { place: 'sky', hours: ['night'] },
    saucer: { place: 'sky', hours: ['night'], rare: 4 },
    regatta: { place: 'low', hours: ['dawn', 'day'] },
    swans: { place: 'low', hours: LIGHT },
    mist: { place: 'low', hours: ['dawn'] },
    butterflies: { place: 'low', hours: ['dawn', 'day'] },
    bubbles: { place: 'low', hours: ['day', 'dusk'] },
    village: { place: 'low', hours: DARK },
    floats: { place: 'low', hours: DARK },
    garlands: { place: 'low', hours: DARK },
    pathlights: { place: 'low', hours: DARK },
};
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
/** Those that take turns: one of each lane at a time. Lanes change at different moments. */
const LANES = [
    { place: 'clouds', nth: 0, of: 1, every: 50 * MIN, off: 0 },
    { place: 'sky', nth: 0, of: 2, every: 16 * MIN, off: 0 },
    { place: 'sky', nth: 1, of: 2, every: 16 * MIN, off: 8 * MIN },
    { place: 'low', nth: 0, of: 2, every: 20 * MIN, off: 4 * MIN },
    { place: 'low', nth: 1, of: 2, every: 20 * MIN, off: 14 * MIN },
];
/** How much of what there is belongs to any one day. */
const OF_A_DAY = 0.7;
const MOST_GAP = 2 * MIN;
/** Those of a kind that are about on a day, by this light, in the day's order. */
function castOf(seed, day, place, hour) {
    const ids = Object.keys(exports.SIGHTS).filter((id) => {
        const k = exports.SIGHTS[id];
        return k.place === place && k.hours.includes(hour) && (!k.rare || (0, hash_1.seededHash)(`${id}|${day}`, seed) % k.rare === 0);
    });
    return (0, hash_1.shuffled)(ids, (id) => `${id}|${day}`, seed).slice(0, Math.max(3, Math.ceil(ids.length * OF_A_DAY)));
}
/** What's to be seen at time `t` (ms). */
function sightsAt(seed, t, hour) {
    const out = [];
    LANES.forEach((lane, i) => {
        const slot = Math.floor((t - lane.off) / lane.every);
        const start = slot * lane.every + lane.off;
        // Each lane has its own share of the day's, so that two never show the same.
        const cast = castOf(seed, Math.floor(start / DAY), lane.place, hour).filter((_, k) => k % lane.of === lane.nth);
        if (!cast.length)
            return;
        const id = cast[((slot % cast.length) + cast.length) % cast.length];
        const own = (0, hash_1.seededHash)(`${i}|${slot}`, seed);
        // A while with nothing, now and then; the clouds are always some way.
        const gap = lane.place === 'clouds' ? 0 : own % MOST_GAP;
        const from = start + gap;
        if (t < from || out.some((s) => s.id === id))
            return;
        out.push({ id, age: (t - from) / 1000, left: (start + lane.every - t) / 1000, seed: own });
    });
    return out;
}
