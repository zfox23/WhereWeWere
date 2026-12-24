"use strict";
/**
 * Band Class — the life behind each student, for the LLM.
 *
 *   LifeContext   what happened in a span, and what changed since the era before (from the host)
 *   lifeFacts     the same as short, true lines ("[trip] Lisbon, Portugal, April 2019...")
 *   fitFacts      as many of them as a context window has room for
 *   pickFacts     a varied handful of them, when the LLM hasn't chosen
 *   sharedArtists artists that carry on from one era to another
 *
 * Never who was there, and nothing about sleep: the LLM makes too much of it.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.monthName = void 0;
exports.lifeFacts = lifeFacts;
exports.pickFacts = pickFacts;
exports.fitFacts = fitFacts;
exports.sharedArtists = sharedArtists;
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
/** "April 2019" for YYYY-MM. */
const monthName = (m) => new Date(`${m.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
exports.monthName = monthName;
const MEDIA = { movie: 'film', tv_show: 'TV show', game: 'video game', book: 'book', board_game: 'board game' };
function lifeFacts(l) {
    const out = [];
    const add = (kind, text) => out.push({ kind, text });
    if (l.home) {
        if (l.movedFrom)
            add('change', `Life was centred on ${l.home}; in the era before it was ${l.movedFrom}.`);
        else
            add('home', `Life was centred on ${l.home}.`);
    }
    for (const t of l.trips) {
        const when = t.months.slice(0, 6).map(exports.monthName).join(', ');
        add('trip', `${t.place}, ${when}${t.first ? ' (for the first time)' : ''}: ${t.days} ${t.days === 1 ? 'day' : 'days'}${t.venues.length ? `; went to ${t.venues.join(', ')}` : ''}.`);
    }
    for (const e of l.events)
        add('event', `${e.title}${e.location ? `, at ${clip(e.location, 80)}` : ''}, ${(0, exports.monthName)(e.month)}.`);
    for (const n of l.notes)
        add('note', `Wrote in ${(0, exports.monthName)(n.month)}: ${n.text}`);
    for (const n of l.moods.notes)
        add('mood', `Felt ${n.mood}/5 in ${(0, exports.monthName)(n.month)}: ${n.text}`);
    for (const n of l.checkinNotes)
        add('place', `At ${n.place}, ${(0, exports.monthName)(n.month)}: ${n.text}`);
    if (l.moods.average !== null) {
        const d = l.moods.before === null ? 0 : l.moods.average - l.moods.before;
        add('mood shape', `Average mood ${l.moods.average}/5${Math.abs(d) >= 0.3 ? `, ${d > 0 ? 'up' : 'down'} from ${l.moods.before} in the era before` : ''}.`);
    }
    if (l.moods.months.length > 1)
        add('mood shape', `Month by month: ${l.moods.months.map((m) => `${(0, exports.monthName)(m.month)} ${m.average}`).join(', ')}.`);
    for (const r of l.regulars.filter((x) => x.began))
        add('change', `A new regular place: ${r.name}${r.category ? ` (${r.category})` : ''}, ${r.visits} visits.`);
    if (l.stopped.length)
        add('change', `Stopped going to ${l.stopped.join(', ')}, regular places of the era before.`);
    for (const a of l.moods.activities.filter((x) => x.more))
        add('change', `Much more "${a.name}" than in the era before.`);
    for (const m of l.movement) {
        const change = m.times >= 5 && m.before === 0 ? '; new since the era before' : m.times >= 5 && m.times >= m.before * 2 ? '; far more than in the era before' : '';
        add('movement', `${m.activity}: ${m.times} ${m.times === 1 ? 'time' : 'times'}${m.km ? `, ${m.km} km in all` : ''}${m.longest ? `; the longest "${m.longest.name}", ${m.longest.km} km, ${(0, exports.monthName)(m.longest.month)}` : ''}${change}.`);
    }
    for (const m of l.media) {
        const verdict = m.rating === null ? '' : m.rating >= 4 ? ' and loved it' : m.rating === 3 ? ' and liked it' : m.rating <= 1 ? ' and disliked it' : '';
        add('media', `${m.finished ? 'Finished' : 'Was into'} the ${MEDIA[m.type] ?? m.type} "${m.title}"${m.by ? ` by ${m.by}` : ''}${verdict}, ${(0, exports.monthName)(m.month)}.`);
    }
    const old = l.regulars.filter((x) => !x.began);
    if (old.length)
        add('routine', `Regular places: ${old.map((r) => `${r.name}${r.category ? ` (${r.category})` : ''}`).join(', ')}.`);
    if (l.routines.length)
        add('routine', `Regularly on the calendar: ${l.routines.map((r) => r.title).join(', ')}.`);
    const acts = l.moods.activities.filter((x) => !x.more);
    if (acts.length)
        add('routine', `Often doing: ${acts.map((a) => a.name).join(', ')}.`);
    return out;
}
/** The first of each kind, then the second of each...: `n` facts of as many kinds as there are. */
function pickFacts(facts, n) {
    const kinds = new Map();
    for (const f of facts)
        kinds.set(f.kind, [...(kinds.get(f.kind) ?? []), f]);
    const out = [];
    for (let i = 0; out.length < Math.min(n, facts.length); i++) {
        for (const list of kinds.values())
            if (list[i] && out.length < n)
                out.push(list[i]);
    }
    return out;
}
/** Kinds whose facts are in order of time, so that no part of an era is the first to go. */
const IN_TIME = new Set(['note', 'mood', 'place', 'event']);
/** The same things, from all over the list: its ends, its middle, the middles of those... */
function spread(list) {
    const out = [];
    const seen = new Set();
    for (let step = Math.max(1, list.length - 1); out.length < list.length; step /= 2) {
        for (let x = 0; x <= list.length - 1 + 1e-9; x += Math.max(step, 0.5)) {
            const i = Math.min(list.length - 1, Math.round(x));
            if (!seen.has(i)) {
                seen.add(i);
                out.push(list[i]);
            }
        }
    }
    return out;
}
/** The facts that fit in `chars`, in their order: every kind gives up some, evenly over the era or its last ones first. */
function fitFacts(facts, chars) {
    const kept = new Set();
    let used = 0;
    const kinds = [...new Set(facts.map((f) => f.kind))].map((k) => {
        const mine = facts.filter((f) => f.kind === k);
        return IN_TIME.has(k) ? spread(mine) : mine;
    });
    for (const f of pickFacts(kinds.flat(), facts.length)) {
        const size = f.text.length + f.kind.length + 10;
        if (used + size > chars)
            continue;
        used += size;
        kept.add(f);
    }
    return facts.filter((f) => kept.has(f));
}
/** Artists played in two or more eras, with the numbers of the students they belong to. */
function sharedArtists(eras) {
    const found = new Map();
    eras.forEach(({ stats }, i) => {
        for (const a of stats.top_artists) {
            const k = a.name.trim().toLowerCase();
            const f = found.get(k) ?? { name: a.name.trim(), in: [] };
            f.in.push(i + 1);
            found.set(k, f);
        }
    });
    return [...found.values()]
        .filter((f) => f.in.length > 1)
        .sort((a, b) => b.in.length - a.in.length)
        .slice(0, 20)
        .map((f) => `${f.name}: students ${f.in.join(', ')}`);
}
