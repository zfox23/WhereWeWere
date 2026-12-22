"use strict";
/**
 * Band Camp — what each gathering is playing at a moment. Everyone at a spot
 * takes turns: one of theirs, then one of another's, each fading into the
 * next. It follows the clock, so everyone who is listening hears the same
 * song at the same point in it.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.OVERLAP_MS = exports.TURN_MS = void 0;
exports.turnStart = turnStart;
exports.turnAt = turnAt;
const hash_1 = require("../hash");
/** How long each song has before the next comes in (previews are 30 s), and how long the two overlap (ms). */
exports.TURN_MS = 26_000;
exports.OVERLAP_MS = 3_000;
/** Spots change songs at different moments, so the whole camp doesn't at once. */
const offsetOf = (spotId, seed) => (0, hash_1.seededHash)(spotId, seed) % exports.TURN_MS;
/** When the turn at a spot at time `t` began (ms). Who was there then takes part in it. */
function turnStart(seed, spotId, t) {
    const off = offsetOf(spotId, seed);
    return Math.floor((t - off) / exports.TURN_MS) * exports.TURN_MS + off;
}
/** The turn at a spot at time `t`, among those there who have songs; null when nobody has. */
function turnAt(seed, spotId, players, t) {
    const able = players.filter((p) => p.songs.length > 0).sort((a, b) => (a.key < b.key ? -1 : 1));
    if (!able.length)
        return null;
    const off = offsetOf(spotId, seed);
    const n = Math.floor((t - off) / exports.TURN_MS);
    const player = able[((n % able.length) + able.length) % able.length];
    // Their own songs in an order of their own, which changes once they've all been heard.
    const mine = Math.floor(n / able.length);
    const round = Math.floor(mine / player.songs.length);
    const order = (0, hash_1.shuffled)(player.songs, (s) => s, seed ^ Math.imul(round, 31) ^ (0, hash_1.seededHash)(player.key));
    return { player: player.key, song: order[((mine % order.length) + order.length) % order.length], from: n * exports.TURN_MS + off, n };
}
