"use strict";
/**
 * Band Camp — where everyone is at a moment.
 *
 * Characters nobody is walking wander from spot to spot by themselves. That
 * isn't simulated anywhere: it's worked out from the camp's seed, who's
 * there and the time, so every browser sees the same camp, and so does the
 * server when it wonders who is standing together. Only what people do (a
 * walk, a chat) has to be sent, as a `Steer`.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.besides = exports.canTalk = exports.TALK_REACH = exports.STAY_MS = exports.SPEED = exports.charKey = void 0;
exports.wanderAt = wanderAt;
exports.whereIs = whereIs;
exports.everyoneAt = everyoneAt;
exports.gatherings = gatherings;
const hash_1 = require("../hash");
const ground_1 = require("./ground");
/** A character at camp, everywhere: whose it is, and which of theirs. */
const charKey = (personId, memberId) => `${personId}:${memberId}`;
exports.charKey = charKey;
/** How fast they walk, px a second. */
exports.SPEED = 38;
/** How long they stay at a spot before most of them move on, and over how long they set off (ms). */
exports.STAY_MS = 210_000;
const SET_OFF_MS = 50_000;
/** About how many gather at each spot. */
const GATHER = 3;
const slotOf = (t) => Math.floor(t / exports.STAY_MS);
const placings = new Map();
/** Who stands where during stay number `slot`. */
function placesFor(seed, keys, slot) {
    const id = `${seed}|${slot}|${[...keys].sort().join(' ')}`;
    let out = placings.get(id);
    if (out)
        return out;
    out = new Map();
    // Only some spots are busy at a time, or a small camp would never meet.
    const busy = Math.max(1, Math.min(ground_1.SPOTS.length, Math.ceil(keys.length / GATHER)));
    const spots = (0, hash_1.shuffled)(ground_1.SPOTS, (s) => s.id, seed ^ Math.imul(slot, 7919)).slice(0, busy);
    const taken = new Map();
    const order = (0, hash_1.shuffled)(keys, (k) => k, seed ^ Math.imul(slot, 104729));
    order.forEach((key, i) => {
        // Dealt round, so a spot is as full as the others; a full one passes them on.
        let spot = spots[i % spots.length];
        for (let j = 0; (taken.get(spot.id) ?? 0) >= spot.places.length && j < ground_1.SPOTS.length; j++)
            spot = ground_1.SPOTS[(ground_1.SPOTS.indexOf(spot) + 1) % ground_1.SPOTS.length];
        const n = taken.get(spot.id) ?? 0;
        taken.set(spot.id, n + 1);
        out.set(key, { spot, at: spot.places[n % spot.places.length] });
    });
    if (placings.size > 40)
        placings.clear();
    placings.set(id, out);
    return out;
}
/** Where someone wandering is at time `t` (ms). */
function wanderAt(seed, keys, key, t) {
    const slot = slotOf(t);
    const now = placesFor(seed, keys, slot).get(key);
    const was = placesFor(seed, keys, slot - 1).get(key);
    if (!now || !was)
        return { x: ground_1.SPOTS[0].places[0][0], y: ground_1.SPOTS[0].places[0][1], dir: 0 };
    const off = slot * exports.STAY_MS + ((0, hash_1.seededHash)(key, seed ^ slot) % SET_OFF_MS);
    if (t < off)
        return { x: was.at[0], y: was.at[1], dir: 0 };
    return (0, ground_1.alongWay)((0, ground_1.wayBetween)(was.at, now.at), ((t - off) / 1000) * exports.SPEED);
}
const returns = new WeakMap();
/** Where a character is at time `t`: where they've been sent, or wandering. */
function whereIs(seed, keys, key, t, steer) {
    if (!steer || t < steer.at)
        return wanderAt(seed, keys, key, t);
    const sent = (at) => (0, ground_1.alongWay)(steer.way, ((at - steer.at) / 1000) * exports.SPEED);
    if (steer.until === null || t < steer.until)
        return sent(t);
    // Let go: they walk to where they'd be by the time they get there.
    const id = `${steer.until}|${keys.length}`;
    let back = returns.get(steer);
    if (!back || back.id !== id) {
        const p = sent(steer.until);
        let ms = 0;
        let way = [[p.x, p.y]];
        for (let i = 0; i < 3; i++) {
            const w = wanderAt(seed, keys, key, steer.until + ms);
            way = (0, ground_1.wayBetween)([p.x, p.y], [w.x, w.y]);
            ms = ((0, ground_1.wayLength)(way) / exports.SPEED) * 1000;
        }
        const end = wanderAt(seed, keys, key, steer.until + ms);
        way = (0, ground_1.wayBetween)([p.x, p.y], [end.x, end.y]);
        back = { id, way, ms };
        returns.set(steer, back);
    }
    const gone = t - steer.until;
    if (gone >= back.ms)
        return wanderAt(seed, keys, key, t);
    return (0, ground_1.alongWay)(back.way, (gone / back.ms) * (0, ground_1.wayLength)(back.way));
}
/** Everyone's place at time `t`. */
function everyoneAt(seed, keys, t, steers = new Map()) {
    return new Map(keys.map((k) => [k, whereIs(seed, keys, k, t, steers.get(k))]));
}
/** Who's standing at each spot (walkers aren't there yet). In a steady order. */
function gatherings(everyone) {
    const out = new Map();
    for (const key of [...everyone.keys()].sort()) {
        const w = everyone.get(key);
        if (w.dir !== 0)
            continue;
        const spot = (0, ground_1.spotAt)(w.x, w.y);
        if (spot)
            out.set(spot.id, [...(out.get(spot.id) ?? []), key]);
    }
    return out;
}
/** Near enough to talk. */
exports.TALK_REACH = 80;
const canTalk = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.6) <= exports.TALK_REACH;
exports.canTalk = canTalk;
/** Where to stand to talk to someone: beside them, on the side one comes from. */
const besides = (them, from) => [them.x + (from.x < them.x ? -40 : 40), them.y + 2];
exports.besides = besides;
