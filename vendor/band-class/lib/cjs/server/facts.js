"use strict";
/**
 * Band Class — the life behind each student, for the LLM.
 *
 *   LifeContext   what happened in a span, and what changed since the era before (from the host)
 *   lifeFacts     the same as short, true lines ("[trip] Lisbon, Portugal, April 2019...")
 *   musicFacts    the span's music as lines of the same kind
 *   fitFacts      as many of them as a context window has room for
 *   pickFacts     a varied handful of them, when the LLM hasn't chosen
 *   continuities  what really carries on from one era to another
 *
 * Never who was there, and nothing about sleep: the LLM makes too much of it.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.lifeFacts = lifeFacts;
exports.musicFacts = musicFacts;
exports.pickFacts = pickFacts;
exports.fitFacts = fitFacts;
exports.continuities = continuities;
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
/** "April 2019" for YYYY-MM. */
const monthName = (m) => new Date(`${m.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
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
        const when = t.months.slice(0, 6).map(monthName).join(', ');
        add('trip', `${t.place}, ${when}${t.first ? ' (for the first time)' : ''}: ${t.days} ${t.days === 1 ? 'day' : 'days'}${t.venues.length ? `; went to ${t.venues.join(', ')}` : ''}.`);
    }
    for (const e of l.events)
        add('event', `${e.title}${e.location ? `, at ${clip(e.location, 80)}` : ''}, ${monthName(e.month)}.`);
    for (const n of l.notes)
        add('note', `Wrote in ${monthName(n.month)}: ${n.text}`);
    for (const n of l.moods.notes)
        add('mood', `Felt ${n.mood}/5 in ${monthName(n.month)}: ${n.text}`);
    for (const n of l.checkinNotes)
        add('place', `At ${n.place}, ${monthName(n.month)}: ${n.text}`);
    if (l.moods.average !== null) {
        const d = l.moods.before === null ? 0 : l.moods.average - l.moods.before;
        add('mood', `Average mood ${l.moods.average}/5${Math.abs(d) >= 0.3 ? `, ${d > 0 ? 'up' : 'down'} from ${l.moods.before} in the era before` : ''}.`);
    }
    for (const r of l.regulars.filter((x) => x.began))
        add('change', `A new regular place: ${r.name}${r.category ? ` (${r.category})` : ''}, ${r.visits} visits.`);
    if (l.stopped.length)
        add('change', `Stopped going to ${l.stopped.join(', ')}, regular places of the era before.`);
    for (const a of l.moods.activities.filter((x) => x.more))
        add('change', `Much more "${a.name}" than in the era before.`);
    for (const m of l.movement) {
        const change = m.times >= 5 && m.before === 0 ? '; new since the era before' : m.times >= 5 && m.times >= m.before * 2 ? '; far more than in the era before' : '';
        add('movement', `${m.activity}: ${m.times} ${m.times === 1 ? 'time' : 'times'}${m.km ? `, ${m.km} km in all` : ''}${m.longest ? `; the longest "${m.longest.name}", ${m.longest.km} km, ${monthName(m.longest.month)}` : ''}${change}.`);
    }
    for (const m of l.media) {
        const verdict = m.rating === null ? '' : m.rating >= 4 ? ' and loved it' : m.rating === 3 ? ' and liked it' : m.rating <= 1 ? ' and disliked it' : '';
        add('media', `${m.finished ? 'Finished' : 'Was into'} the ${MEDIA[m.type] ?? m.type} "${m.title}"${m.by ? ` by ${m.by}` : ''}${verdict}, ${monthName(m.month)}.`);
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
/** The era's music as facts, with what stayed and what went since the era before. */
function musicFacts(s, before) {
    const out = [];
    const add = (text) => out.push({ kind: 'music', text });
    const key = (n) => n.trim().toLowerCase();
    const top = s.top_artists;
    if (top.length)
        add(`Played ${top[0].name} more than anyone${top.length > 1 ? `, then ${top.slice(1, 4).map((a) => a.name).join(', ')}` : ''}.`);
    if (s.top_songs[0])
        add(`The song they played most: "${s.top_songs[0].title}" by ${s.top_songs[0].artists[0] ?? 'an unknown artist'}.`);
    if (s.new_artists.length)
        add(`Heard for the first time: ${s.new_artists.slice(0, 4).map((a) => a.name).join(', ')}.`);
    if (before) {
        const now = new Set(top.map((a) => key(a.name)));
        const was = before.top_artists.map((a) => a.name);
        const stayed = was.filter((n) => now.has(key(n)));
        const left = was.filter((n) => !now.has(key(n)));
        if (stayed.length)
            add(`Still playing from the era before: ${stayed.slice(0, 3).join(', ')}.`);
        if (left.length)
            add(`No longer among their favourites: ${left.slice(0, 3).join(', ')}.`);
    }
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
/** The facts that fit in `chars`, in their order: every kind gives up its last ones first. */
function fitFacts(facts, chars) {
    const kept = new Set();
    let used = 0;
    for (const f of pickFacts(facts, facts.length)) {
        const size = f.text.length + f.kind.length + 10;
        if (used + size > chars)
            continue;
        used += size;
        kept.add(f);
    }
    return facts.filter((f) => kept.has(f));
}
/** Artists, places and habits found in two or more eras, with the numbers of the students they belong to. */
function continuities(eras) {
    const found = new Map();
    const see = (what, name, i) => {
        const k = `${what}|${name.trim().toLowerCase()}`;
        const f = found.get(k) ?? { label: `${what} ${name.trim()}`, in: new Set() };
        f.in.add(i + 1);
        found.set(k, f);
    };
    eras.forEach(({ stats, life }, i) => {
        for (const a of stats.top_artists)
            see('The music of', a.name, i);
        if (life.home)
            see('Living around', life.home, i);
        for (const t of life.trips)
            see('Trips to', t.place, i);
        for (const r of life.regulars)
            see('Going to', r.name, i);
        for (const m of life.movement.filter((x) => x.times >= 3))
            see('The habit of', m.activity, i);
        for (const m of life.media)
            see('Coming back to', `"${m.title}"`, i);
    });
    const all = [...found.values()].filter((f) => f.in.size > 1);
    // Something in nearly every era ties nobody to anybody in particular.
    const telling = (f) => (f.in.size > eras.length * 0.6 && eras.length > 3 ? 0 : f.in.size);
    return all
        .sort((a, b) => telling(b) - telling(a))
        .slice(0, 60)
        .map((f) => `${f.label}: students ${[...f.in].join(', ')}`);
}
