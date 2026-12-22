"use strict";
/**
 * Band Class — the life behind each student, for the LLM.
 *
 *   LifeContext   what happened in a span, and what changed since the era before (from the host)
 *   lifeFacts     the same as short, true lines ("[trip] Lisbon, Portugal, April 2019...")
 *   musicFacts    the span's music as lines of the same kind
 *   fitFacts      as many of them as a context window has room for
 *   pickFacts     a varied handful of them, when the LLM hasn't chosen
 *   sharedArtists artists that carry on from one era to another
 *
 * Hard times are in it, for the reader alone (draft.ts). Never who was there,
 * and nothing about sleep: the LLM makes too much of it.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.lifeFacts = lifeFacts;
exports.musicFacts = musicFacts;
exports.pickFacts = pickFacts;
exports.fitFacts = fitFacts;
exports.sharedArtists = sharedArtists;
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
/** "April 2019" for YYYY-MM. */
const monthName = (m) => new Date(`${m.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const hourName = (h) => (h < 5 ? 'the middle of the night' : h < 8 ? 'early morning' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'late evening');
/** "late evening 31%, evening 28%": when in the day they were out and about. */
function hoursLine(hours) {
    const parts = new Map();
    hours.forEach((n, h) => parts.set(hourName(h), (parts.get(hourName(h)) ?? 0) + n));
    const all = hours.reduce((a, b) => a + b, 0);
    return [...parts].filter(([, n]) => n / all >= 0.08).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${p} ${Math.round((100 * n) / all)}%`).join(', ');
}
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
        add('event', `${e.title}${e.location ? `, at ${clip(e.location, 80)}` : ''}, ${monthName(e.month)}.${e.details ? ` (${e.details})` : ''}`);
    for (const n of l.notes)
        add('note', `${n.spoken ? 'Said aloud' : 'Wrote'} in ${monthName(n.month)}: ${n.text}`);
    for (const n of l.moods.notes)
        add('mood', `Felt ${n.mood}/5 in ${monthName(n.month)}: ${n.text}`);
    for (const n of l.checkinNotes)
        add('place', `At ${n.place}, ${hourName(n.at)}, ${monthName(n.month)}: ${n.text}`);
    if (l.moods.average !== null) {
        const d = l.moods.before === null ? 0 : l.moods.average - l.moods.before;
        add('mood shape', `Average mood ${l.moods.average}/5${Math.abs(d) >= 0.3 ? `, ${d > 0 ? 'up' : 'down'} from ${l.moods.before} in the era before` : ''}.`);
    }
    if (l.moods.months.length > 1)
        add('mood shape', `Month by month: ${l.moods.months.map((m) => `${monthName(m.month)} ${m.average}`).join(', ')}.`);
    for (const r of l.regulars.filter((x) => x.began))
        add('change', `A new regular place: ${r.name}${r.category ? ` (${r.category})` : ''}, ${r.visits} visits.`);
    if (l.stopped.length)
        add('change', `Stopped going to ${l.stopped.join(', ')}, regular places of the era before.`);
    for (const a of l.moods.activities.filter((x) => x.more))
        add('change', `Much more "${a.name}" than in the era before.`);
    for (const m of l.movement) {
        const change = m.times >= 5 && m.before === 0 ? '; new since the era before' : m.times >= 5 && m.times >= m.before * 2 ? '; far more than in the era before' : '';
        add('movement', `${m.activity}: ${m.times} ${m.times === 1 ? 'time' : 'times'}${m.km ? `, ${m.km} km in all` : ''}${m.climb >= 100 ? `, ${m.climb} m climbed` : ''}${m.at === null ? '' : `, mostly in the ${hourName(m.at).replace(/^the /, '')}`}${m.longest ? `; the longest "${m.longest.name}", ${m.longest.km} km, ${monthName(m.longest.month)}` : ''}${change}.`);
    }
    for (const m of l.media) {
        const verdict = m.rating === null ? '' : m.rating >= 4 ? ' and loved it' : m.rating === 3 ? ' and liked it' : m.rating <= 1 ? ' and disliked it' : '';
        add('media', `${m.finished ? 'Finished' : 'Was into'} the ${MEDIA[m.type] ?? m.type} "${m.title}"${m.by ? ` by ${m.by}` : ''}${verdict}, ${monthName(m.month)}.${m.lists.length ? ` On their list ${m.lists.join('; ')}.` : ''}${m.note ? ` Noted: ${m.note}` : ''}`);
    }
    for (const d of l.dives)
        add('dive', `Dived at ${d.place}, ${monthName(d.month)}${d.text ? `: ${d.text}` : '.'}`);
    for (const n of l.meals.notes)
        add('meal', `${n.meal}, ${monthName(n.month)}: ${n.text}`);
    if (l.meals.favourites.length)
        add('meal', `Ate most often: ${l.meals.favourites.join(', ')}.`);
    for (const p of l.loved)
        add('favourite', `${p.name}${p.rating ? `, rated ${p.rating}/4` : ''}${p.lists.length ? `, on their list ${p.lists.join('; ')}` : ''}.`);
    if (l.listed.length)
        add('favourite', `Music of the era on their lists: ${l.listed.map((x) => `"${x.title}"${x.by ? ` by ${x.by}` : ''} (${x.list})`).join(', ')}.`);
    if (l.steps) {
        const { average, before, most } = l.steps;
        const change = before && Math.abs(average - before) >= before * 0.15 ? `, ${average > before ? 'up' : 'down'} from ${before} in the era before` : '';
        add('routine', `About ${average} steps a day${change}${most ? `; ${most.steps} on the busiest, ${monthName(most.month)}` : ''}.`);
    }
    if (l.hours.some((n) => n > 0))
        add('routine', `Out and about: ${hoursLine(l.hours)}.`);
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
/** The era's music as facts: what it was, how they listened, and what stayed and went since the era before. */
function musicFacts(s, before) {
    const out = [];
    const add = (text) => out.push({ kind: 'music', text });
    const key = (n) => n.trim().toLowerCase();
    const top = s.top_artists;
    if (top.length)
        add(`Played ${top[0].name} more than anyone${top.length > 1 ? `, then ${top.slice(1, 4).map((a) => a.name).join(', ')}` : ''}.`);
    if (s.plays > 0 && top[0]) {
        const share = top[0].plays / s.plays;
        if (share >= 0.35)
            add(`${Math.round(share * 100)}% of all they played was ${top[0].name}.`);
    }
    if (s.top_songs.length)
        add(`Songs they played most: ${s.top_songs.slice(0, 10).map((t) => `"${t.title}" by ${t.artists[0] ?? 'an unknown artist'} (${t.plays} times)`).join(', ')}.`);
    if (s.genres.length)
        add(`Sound: ${s.genres.map((g) => g.name).join(', ')}.`);
    if (s.days > 0) {
        const busy = s.busiest_day && s.busiest_day.plays >= 3 * (s.plays / s.days) ? `; one day in ${monthName(s.busiest_day.date)} they played ${s.busiest_day.plays}` : '';
        add(`Listened on ${s.days} days, about ${Math.round(s.plays / s.days)} songs each${s.peak_hour === null ? '' : `, most of all in the ${hourName(s.peak_hour).replace(/^the /, '')}`}${busy}.`);
    }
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
/** Kinds whose facts are in order of time, so that no part of an era is the first to go. */
const IN_TIME = new Set(['note', 'mood', 'place', 'event', 'dive', 'meal']);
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
