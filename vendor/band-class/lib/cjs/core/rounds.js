"use strict";
/**
 * Band Class — where everyone is. A student has a room of their own (home) and
 * a few others they go to, each at its usual hours; those tied to each other in
 * their stories look each other up. Nothing is simulated or stored: a day's
 * comings and goings are worked out from who's in the class and the date, so
 * every browser sees the same, by the clock on its own wall.
 *
 * A day runs from five in the morning to the next. Nobody is out over that, so
 * each day can be worked out by itself.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.togetherWith = exports.residentOf = exports.wallMinutes = exports.ROOMFUL = void 0;
exports.whereEveryoneIs = whereEveryoneIs;
exports.whoIsIn = whoIsIn;
exports.isFull = isFull;
exports.sentUntil = sentUntil;
const hash_1 = require("./hash");
/** How many a room holds. */
exports.ROOMFUL = 4;
const DAY = 1440;
const DAWN = 5 * 60;
/** Nobody goes anywhere for less (minutes). */
const SHORTEST = 40;
/** Between two places with less time than this, they don't go home. */
const NO_TIME = 50;
/** Out this often a day at most (visits aside). */
const OUTINGS = 3;
/** The chance on a day, in a hundred: of going to one of their rooms; of two who are close meeting; of two who are uneasy; and of one of those staying away when the other's there. */
const GOES = 75;
const CLOSE = 45;
const UNEASY = 12;
const AVOIDS = 70;
/** Minutes on the clock on the wall, counted from long ago: 11 pm is 11 pm, wherever one is. */
const wallMinutes = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()) / 60_000;
exports.wallMinutes = wallMinutes;
const dayOf = (wall) => Math.floor((wall - DAWN) / DAY);
/** The usual hours, as minutes into a day that starts at five. */
function hoursOf({ from, to }) {
    // From before dawn into the morning: the morning is what there is of it.
    const start = from < 5 ? (to > 5 && to < 12 ? 5 : from + 24) : from;
    let end = start + (((to - start) % 24) + 24) % 24;
    if (end === start)
        end = start + 3;
    return [start * 60, Math.min(end * 60, DAWN + DAY)];
}
/** Where somebody would go on a day, left to themselves. */
function outingsOf(m, day, placeOf) {
    const h = (what) => (0, hash_1.seededHash)(`${m.id}|${what}`, day);
    const usual = m.rounds.haunts.filter((x) => x.kit !== m.home);
    if (m.rounds.held?.until === null || !usual.length)
        return [];
    const chosen = usual.filter((x) => h(`go ${x.kit}`) % 100 < GOES);
    const going = (0, hash_1.shuffled)(chosen.length ? chosen : (0, hash_1.shuffled)(usual, (x) => x.kit, h('one')).slice(0, 1), (x) => x.kit, h('few')).slice(0, OUTINGS);
    const latest = DAWN + DAY - 5 - (h('late') % 40);
    const all = going
        .map((x) => {
        const [a, b] = hoursOf(x);
        const from = Math.max(DAWN + (h(`up ${x.kit}`) % 20), a + (h(`from ${x.kit}`) % 61) - 30);
        return { id: m.id, kit: x.kit, place: placeOf(x.kit, m.id), from: day * DAY + from, to: day * DAY + Math.min(latest, Math.max(from + SHORTEST, b + (h(`to ${x.kit}`) % 61) - 30)), why: x.why };
    })
        .sort((a, b) => a.from - b.from || (a.kit < b.kit ? -1 : 1));
    const out = [];
    for (const o of all) {
        const last = out.at(-1);
        if (last && o.from < last.to + NO_TIME) {
            // Straight from one to the other; and with the same hours for both, half each.
            const cut = o.from - last.from < 60 ? Math.round((last.from + Math.max(last.to, o.to)) / 2) : o.from;
            o.to = Math.max(o.to, Math.min(last.to, day * DAY + latest));
            last.to = o.from = cut;
        }
        if (o.to - o.from >= SHORTEST)
            out.push(o);
    }
    return out;
}
/** Everyone tied to somebody else here, once. It only takes one of them to be uneasy. */
function pairsOf(movers) {
    const at = new Map(movers.map((m, i) => [m.id, i]));
    const out = new Map();
    for (const m of movers)
        for (const c of m.rounds.company) {
            const i = at.get(c.id);
            if (i === undefined || c.id === m.id)
                continue;
            const [a, b] = m.id < c.id ? [m, movers[i]] : [movers[i], m];
            const key = `${a.id} ${b.id}`;
            out.set(key, { a, b, uneasy: c.uneasy || !!out.get(key)?.uneasy });
        }
    return out;
}
/** Which room a kit is, for somebody: their own; the one it's home to; or nobody's. */
function places(movers) {
    const homes = new Map();
    for (const m of movers)
        if (!homes.has(m.home))
            homes.set(m.home, m.id);
    const own = new Map(movers.map((m) => [m.id, m.home]));
    return (kit, id) => (own.get(id) === kit ? `${kit}@${id}` : homes.has(kit) ? `${kit}@${homes.get(kit)}` : kit);
}
/** Whose home a place is, if anyone's. */
const residentOf = (place) => place.split('@')[1] ?? null;
exports.residentOf = residentOf;
/** Where everyone goes on a day. */
function planOf(movers, day) {
    const placeOf = places(movers);
    const pairs = pairsOf(movers);
    const plan = new Map(movers.map((m) => [m.id, outingsOf(m, day, placeOf)]));
    const kept = (m) => m.rounds.held?.until === null;
    // Who looks up whom. Whoever's being visited stays put that day, and nobody pays two visits.
    const role = new Map();
    for (const [key, { a, b, uneasy }] of (0, hash_1.shuffled)([...pairs], ([k]) => k, day)) {
        const h = (what) => (0, hash_1.seededHash)(`${key}|${what}`, day);
        if (h('meet') % 100 >= (uneasy ? UNEASY : CLOSE))
            continue;
        const could = (m, as) => (as === 'host' ? role.get(m.id) !== 'guest' : !role.has(m.id) && !kept(m));
        const [first, second] = h('who') % 2 ? [a, b] : [b, a];
        const [host, guest] = could(first, 'host') && could(second, 'guest') ? [first, second] : [second, first];
        if (!could(host, 'host') || !could(guest, 'guest'))
            continue;
        const theirs = plan.get(host.id).filter((o) => o.to - o.from >= SHORTEST + 40 && o.kit !== guest.home);
        const outing = theirs.length ? theirs[h('which') % theirs.length] : null;
        // They're out, but nowhere to be joined.
        if (!outing && plan.get(host.id).length)
            continue;
        const kit = outing?.kit ?? host.rounds.held?.kit ?? host.home;
        const from = outing ? outing.from + 5 + (h('from') % 20) : day * DAY + 11 * 60 + (h('from') % 540);
        const to = Math.min(outing ? outing.to - (h('to') % 15) : Infinity, from + 60 + (h('long') % 120));
        const visit = { id: guest.id, kit, place: outing?.place ?? placeOf(kit, host.id), from, to, why: '', with: { host: host.id, outing } };
        if (visit.place === placeOf(guest.home, guest.id))
            continue;
        // What they'd have done meanwhile makes way.
        const rest = plan.get(guest.id).flatMap((o) => {
            if (o.to <= from || o.from >= to)
                return [o];
            if (from - o.from >= SHORTEST)
                return [{ ...o, to: from }];
            return o.to - to >= SHORTEST ? [{ ...o, from: to }] : [];
        });
        plan.set(guest.id, [...rest, visit].sort((x, y) => x.from - y.from));
        role.set(host.id, 'host');
        role.set(guest.id, 'guest');
    }
    // First come, first in: a room that's full turns away whoever's next, so nobody there is ever put out by it.
    const here = new Map();
    const inside = (place) => here.get(place) ?? here.set(place, []).get(place);
    for (const m of movers) {
        const { held } = m.rounds;
        if (!held)
            continue;
        const place = placeOf(held.kit, m.id);
        // (Someone at home has a place there already.)
        if ((0, exports.residentOf)(place) !== m.id)
            inside(place).push({ id: m.id, from: (0, exports.wallMinutes)(new Date(held.at)), to: held.until === null ? Infinity : (0, exports.wallMinutes)(new Date(held.until)) });
    }
    const accepted = new Set();
    const queue = [...plan.values()].flat().sort((a, b) => a.from - b.from || (0, hash_1.seededHash)(a.id, day) - (0, hash_1.seededHash)(b.id, day) || (a.id < b.id ? -1 : 1));
    for (const o of queue) {
        if (o.with?.outing && !accepted.has(o.with.outing))
            continue;
        const there = inside(o.place).filter((x) => x.id !== o.id && x.from < o.to && x.to > o.from);
        const most = Math.max(0, ...[o.from, ...there.map((x) => Math.max(o.from, x.from))].map((t) => new Set(there.filter((x) => x.from <= t && x.to > t).map((x) => x.id)).size));
        if (most + ((0, exports.residentOf)(o.place) ? 1 : 0) >= exports.ROOMFUL)
            continue;
        if (!o.with && there.some((x) => pairs.get(o.id < x.id ? `${o.id} ${x.id}` : `${x.id} ${o.id}`)?.uneasy && (0, hash_1.seededHash)(`${[o.id, x.id].sort().join(' ')}|avoid`, day) % 100 < AVOIDS))
            continue;
        accepted.add(o);
        inside(o.place).push(o);
    }
    return [...accepted].sort((a, b) => a.from - b.from);
}
/** Where they are by their own ways at a time, given that day's plan. */
function usually(m, wall, plan, placeOf) {
    const mine = plan.filter((o) => o.id === m.id);
    const o = mine.find((x) => x.from <= wall && x.to > wall);
    if (o)
        return { kit: o.kit, place: o.place, from: o.from, to: o.to, how: o.with ? 'visit' : 'haunt', ...(o.with ? { host: o.with.host } : {}), why: o.why };
    const day = dayOf(wall) * DAY + DAWN;
    return {
        kit: m.home,
        place: placeOf(m.home, m.id),
        from: Math.max(day, ...mine.filter((x) => x.to <= wall).map((x) => x.to)),
        to: Math.min(day + DAY, ...mine.filter((x) => x.from > wall).map((x) => x.from)),
        how: 'home',
        why: '',
    };
}
/** Where everyone is. */
function whereEveryoneIs(movers, now) {
    const wall = (0, exports.wallMinutes)(now);
    const plan = planOf(movers, dayOf(wall));
    const placeOf = places(movers);
    return new Map(movers.map((m) => {
        const { held } = m.rounds;
        if (!held || (held.until !== null && held.until <= now.getTime()))
            return [m.id, usually(m, wall, plan, placeOf)];
        const why = m.rounds.haunts.find((x) => x.kit === held.kit)?.why ?? '';
        return [m.id, { kit: held.kit, place: placeOf(held.kit, m.id), from: (0, exports.wallMinutes)(new Date(held.at)), to: held.until === null ? Infinity : (0, exports.wallMinutes)(new Date(held.until)), how: held.until === null ? 'locked' : 'sent', why }];
    }));
}
/** Who's in a room: whoever lives there first, then as they came. Never more than it holds, and `sure` before anyone. */
function whoIsIn(where, place, sure) {
    const rank = (x) => ((0, exports.residentOf)(place) === x ? -Infinity : where.get(x).from);
    const all = [...where.keys()].filter((x) => where.get(x).place === place).sort((a, b) => (rank(a) === rank(b) ? (a < b ? -1 : 1) : rank(a) - rank(b)));
    const kept = [...all.filter((x) => x === sure), ...all.filter((x) => x !== sure)].slice(0, exports.ROOMFUL);
    return all.filter((x) => kept.includes(x));
}
/** Who's in the room somebody is in, them included. */
const togetherWith = (where, id) => whoIsIn(where, where.get(id)?.place ?? '', id);
exports.togetherWith = togetherWith;
/** Whether there's no more space in a room, for somebody who isn't in it. Whoever lives there can always come home. */
function isFull(movers, id, kit, now) {
    const where = whereEveryoneIs(movers, now);
    const place = places(movers)(kit, id);
    const lives = (0, exports.residentOf)(place);
    if (lives === id)
        return false;
    const there = [...where].filter(([x, w]) => x !== id && w.place === place).map(([x]) => x);
    return there.length + (lives && !there.includes(lives) ? 1 : 0) >= exports.ROOMFUL;
}
/** Sent somewhere, they stay at least this long, and at most (minutes). */
const SENT = [30, 8 * 60];
/** When somebody sent off now goes back to their own ways: the next time they'd have moved anyway (ms). */
function sentUntil(movers, id, now) {
    const free = movers.map((m) => (m.id === id ? { ...m, rounds: { ...m.rounds, held: null } } : m));
    const me = free.find((m) => m.id === id);
    const wall = (0, exports.wallMinutes)(now);
    let t = wall;
    while (me && t < wall + SENT[1]) {
        t = usually(me, t, planOf(free, dayOf(t)), places(free)).to;
        if (t >= wall + SENT[0])
            break;
    }
    return now.getTime() + Math.max(SENT[0], Math.min(SENT[1], t - wall)) * 60_000;
}
