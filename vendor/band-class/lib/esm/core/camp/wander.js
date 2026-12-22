/**
 * Band Camp — where everyone is at a moment.
 *
 * Characters nobody is walking wander from spot to spot by themselves. That
 * isn't simulated anywhere: it's worked out from the camp's seed, who's
 * there and the time, so every browser sees the same camp, and so does the
 * server when it wonders who is standing together. Only what people do (a
 * walk, a chat) has to be sent, as a `Steer`.
 */
import { seededHash, shuffled } from '../hash';
import { alongWay, SPOTS, spotAt, wayBetween, wayLength } from './ground';
/** A character at camp, everywhere: whose it is, and which of theirs. */
export const charKey = (personId, memberId) => `${personId}:${memberId}`;
/** How fast they walk, px a second. */
export const SPEED = 38;
/** How long they stay at a spot before most of them move on, and over how long they set off (ms). */
export const STAY_MS = 210_000;
const SET_OFF_MS = 50_000;
/** About how many gather at each spot. */
const GATHER = 3;
const slotOf = (t) => Math.floor(t / STAY_MS);
const placings = new Map();
/** Who stands where during stay number `slot`. */
function placesFor(seed, keys, slot) {
    const id = `${seed}|${slot}|${[...keys].sort().join(' ')}`;
    let out = placings.get(id);
    if (out)
        return out;
    out = new Map();
    // Only some spots are busy at a time, or a small camp would never meet.
    const busy = Math.max(1, Math.min(SPOTS.length, Math.ceil(keys.length / GATHER)));
    const spots = shuffled(SPOTS, (s) => s.id, seed ^ Math.imul(slot, 7919)).slice(0, busy);
    const taken = new Map();
    const order = shuffled(keys, (k) => k, seed ^ Math.imul(slot, 104729));
    order.forEach((key, i) => {
        // Dealt round, so a spot is as full as the others; a full one passes them on.
        let spot = spots[i % spots.length];
        for (let j = 0; (taken.get(spot.id) ?? 0) >= spot.places.length && j < SPOTS.length; j++)
            spot = SPOTS[(SPOTS.indexOf(spot) + 1) % SPOTS.length];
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
export function wanderAt(seed, keys, key, t) {
    const slot = slotOf(t);
    const now = placesFor(seed, keys, slot).get(key);
    const was = placesFor(seed, keys, slot - 1).get(key);
    if (!now || !was)
        return { x: SPOTS[0].places[0][0], y: SPOTS[0].places[0][1], dir: 0 };
    const off = slot * STAY_MS + (seededHash(key, seed ^ slot) % SET_OFF_MS);
    if (t < off)
        return { x: was.at[0], y: was.at[1], dir: 0 };
    return alongWay(wayBetween(was.at, now.at), ((t - off) / 1000) * SPEED);
}
const returns = new WeakMap();
/** Where a character is at time `t`: where they've been sent, or wandering. */
export function whereIs(seed, keys, key, t, steer) {
    if (!steer || t < steer.at)
        return wanderAt(seed, keys, key, t);
    const sent = (at) => alongWay(steer.way, ((at - steer.at) / 1000) * SPEED);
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
            way = wayBetween([p.x, p.y], [w.x, w.y]);
            ms = (wayLength(way) / SPEED) * 1000;
        }
        const end = wanderAt(seed, keys, key, steer.until + ms);
        way = wayBetween([p.x, p.y], [end.x, end.y]);
        back = { id, way, ms };
        returns.set(steer, back);
    }
    const gone = t - steer.until;
    if (gone >= back.ms)
        return wanderAt(seed, keys, key, t);
    return alongWay(back.way, (gone / back.ms) * wayLength(back.way));
}
/** Everyone's place at time `t`. */
export function everyoneAt(seed, keys, t, steers = new Map()) {
    return new Map(keys.map((k) => [k, whereIs(seed, keys, k, t, steers.get(k))]));
}
/** Who's standing at each spot (walkers aren't there yet). In a steady order. */
export function gatherings(everyone) {
    const out = new Map();
    for (const key of [...everyone.keys()].sort()) {
        const w = everyone.get(key);
        if (w.dir !== 0)
            continue;
        const spot = spotAt(w.x, w.y);
        if (spot)
            out.set(spot.id, [...(out.get(spot.id) ?? []), key]);
    }
    return out;
}
/** Near enough to talk. */
export const TALK_REACH = 80;
export const canTalk = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.6) <= TALK_REACH;
/** Where to stand to talk to someone: beside them, on the side one comes from. */
export const besides = (them, from) => [them.x + (from.x < them.x ? -40 : 40), them.y + 2];
