/**
 * Band Class — the life behind each student, for the LLM.
 *
 *   lifeContext   what happened in a span, and what changed since the era before
 *   lifeFacts     the same as short, true lines ("[trip] Lisbon, Portugal, April 2019...")
 *   musicFacts    the span's music as lines of the same kind
 *   fitFacts      as many of them as a context window has room for
 *   pickFacts     a varied handful of them, when the LLM hasn't chosen
 *   continuities  what really carries on from one era to another
 *
 * The lines favour what's particular to an era (trips, one-off events, what
 * began and stopped) over what's frequent, which is mostly routine. Never who
 * was there, and nothing about sleep: the LLM makes too much of it.
 *
 * Everything reads only the signed-in user's own rows.
 */

import { query } from '../../../server/src/db';
import { listPlanned } from '../../../server/src/services/future/patterns';
import type { BandStats } from '../band/types';

export interface LifeRange {
  /** YYYY-MM-DD. */
  from: string;
  /** Exclusive. */
  to: string;
}

export interface LifeContext {
  /** Where most of their days were. */
  home: string | null;
  /** Where most of their days were in the era before, when that's somewhere else. */
  movedFrom: string | null;
  trips: { place: string; days: number; months: string[]; first: boolean; venues: string[] }[];
  regulars: { name: string; category: string | null; visits: number; began: boolean }[];
  /** Regular places of the era before that they stopped going to. */
  stopped: string[];
  events: { title: string; month: string; location: string | null }[];
  routines: { title: string; times: number }[];
  notes: { month: string; text: string }[];
  moods: {
    average: number | null;
    before: number | null;
    /** Activities logged with moods. `more`: a lot more than in the era before. */
    activities: { name: string; times: number; more: boolean }[];
    notes: { month: string; mood: number; text: string }[];
  };
  checkinNotes: { month: string; place: string; text: string }[];
  media: { title: string; type: string; by: string | null; month: string; finished: boolean; rating: number | null }[];
  movement: { activity: string; times: number; km: number; before: number; longest: { name: string; km: number; month: string } | null }[];
}

/** Farther than this from where they live is a trip; nearer is just another town. */
const TRIP_KM = 80;
const SLEEP = /\b(sleep\w*|slept|asleep|naps?|napping|insomnia|bedtime)\b/i;

/**
 * The most of each kind for one era. Generous: a long context window takes it
 * all, and `fitFacts` trims it for a short one.
 */
const MOST = { notes: 60, moodNotes: 60, checkinNotes: 40, events: 60, trips: 30, regulars: 20, media: 30 };

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const oneLine = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** "April 2019" for YYYY-MM. */
const monthName = (m: string) =>
  new Date(`${m.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function kmBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** What went on in `span`, compared with `before` (the era before it, if any). Not who was there. */
export async function lifeContext(userId: string, span: LifeRange, before: LifeRange | null = null): Promise<LifeContext> {
  const from = `${span.from}T00:00:00Z`;
  const to = `${span.to}T00:00:00Z`;
  // Without an era before, an empty one: nothing is newer or gone.
  const v = [userId, from, to, before ? `${before.from}T00:00:00Z` : from, before ? `${before.to}T00:00:00Z` : from];
  const v3 = v.slice(0, 3);
  const inSpan = (c: string) => `${c} >= $2::timestamptz AND ${c} < $3::timestamptz`;
  const inBefore = (c: string) => `${c} >= $4::timestamptz AND ${c} < $5::timestamptz`;
  const month = (at: string, tz: string) => `to_char(${at} AT TIME ZONE COALESCE(${tz}, 'UTC'), 'YYYY-MM')`;
  const place = `concat_ws(', ', NULLIF(v.city, ''), NULLIF(v.country, ''))`;

  const [cities, venues, earliest, moods, activities, moodNotes, notes, checkinNotes, media, tracks, workouts, planned] = await Promise.all([
    query(
      `SELECT ${place} AS place, AVG(v.latitude)::float AS lat, AVG(v.longitude)::float AS lon,
              COUNT(DISTINCT (c.checked_in_at AT TIME ZONE COALESCE(c.checkin_timezone, 'UTC'))::date) FILTER (WHERE ${inSpan('c.checked_in_at')})::int AS days,
              COUNT(DISTINCT (c.checked_in_at AT TIME ZONE COALESCE(c.checkin_timezone, 'UTC'))::date) FILTER (WHERE ${inBefore('c.checked_in_at')})::int AS days_before,
              MIN(c.checked_in_at) >= $2::timestamptz AS first,
              ARRAY_AGG(DISTINCT ${month('c.checked_in_at', 'c.checkin_timezone')}) FILTER (WHERE ${inSpan('c.checked_in_at')}) AS months
         FROM checkins c JOIN venues v ON v.id = c.venue_id
        WHERE c.user_id = $1 AND c.checked_in_at < $3::timestamptz AND COALESCE(v.city, '') <> ''
        GROUP BY 1`,
      v,
    ),
    query(
      `SELECT v.name, vc.name AS category, ${place} AS place,
              COUNT(*) FILTER (WHERE ${inSpan('c.checked_in_at')})::int AS n,
              COUNT(*) FILTER (WHERE ${inBefore('c.checked_in_at')})::int AS n_before,
              MIN(c.checked_in_at) >= $2::timestamptz AS first
         FROM checkins c JOIN venues v ON v.id = c.venue_id LEFT JOIN venue_categories vc ON vc.id = v.category_id
        WHERE c.user_id = $1 AND c.checked_in_at < $3::timestamptz
        GROUP BY v.id, v.name, vc.name
       HAVING COUNT(*) FILTER (WHERE ${inSpan('c.checked_in_at')} OR (${inBefore('c.checked_in_at')})) > 0
        ORDER BY n DESC, v.name`,
      v,
    ),
    query(`SELECT MIN(checked_in_at) < $2::timestamptz AS known FROM checkins WHERE user_id = $1`, [userId, from]),
    query(
      `SELECT ROUND(AVG(mood) FILTER (WHERE ${inSpan('checked_in_at')}), 1)::float AS average,
              ROUND(AVG(mood) FILTER (WHERE ${inBefore('checked_in_at')}), 1)::float AS before,
              COUNT(*) FILTER (WHERE ${inSpan('checked_in_at')})::int AS n,
              COUNT(*) FILTER (WHERE ${inBefore('checked_in_at')})::int AS n_before
         FROM mood_checkins WHERE user_id = $1`,
      v,
    ),
    query(
      `SELECT ma.name,
              COUNT(*) FILTER (WHERE ${inSpan('mc.checked_in_at')})::int AS n,
              COUNT(*) FILTER (WHERE ${inBefore('mc.checked_in_at')})::int AS n_before
         FROM mood_checkins mc JOIN mood_checkin_activities mca ON mca.mood_checkin_id = mc.id
         JOIN mood_activities ma ON ma.id = mca.activity_id
        WHERE mc.user_id = $1 GROUP BY ma.name ORDER BY n DESC, ma.name`,
      v,
    ),
    // Notes come from all through the span: one from each equal part of it.
    query(
      `SELECT DISTINCT ON (part) part, mood, note, ${month('checked_in_at', 'mood_timezone')} AS month
         FROM (SELECT *, ntile(${MOST.moodNotes}) OVER (ORDER BY checked_in_at) AS part FROM mood_checkins
                WHERE user_id = $1 AND ${inSpan('checked_in_at')} AND length(btrim(COALESCE(note, ''))) >= 20) x
        ORDER BY part, LEAST(length(note), 500) DESC, checked_in_at`,
      v3,
    ),
    // Past a few hundred words, longer isn't more telling.
    query(
      `SELECT DISTINCT ON (part) part, title, left(body, 4000) AS body, ${month('checked_in_at', 'checkin_timezone')} AS month
         FROM (SELECT *, ntile(${MOST.notes}) OVER (ORDER BY checked_in_at) AS part FROM note_checkins
                WHERE user_id = $1 AND ${inSpan('checked_in_at')} AND word_count >= 8) x
        ORDER BY part, LEAST(word_count, 400) DESC, checked_in_at`,
      v3,
    ),
    query(
      `SELECT DISTINCT ON (part) part, name, notes, ${month('checked_in_at', 'checkin_timezone')} AS month
         FROM (SELECT c.checked_in_at, c.checkin_timezone, c.notes, v.name, ntile(${MOST.checkinNotes}) OVER (ORDER BY c.checked_in_at) AS part
                 FROM checkins c JOIN venues v ON v.id = c.venue_id
                WHERE c.user_id = $1 AND ${inSpan('c.checked_in_at')} AND length(btrim(COALESCE(c.notes, ''))) >= 15) x
        ORDER BY part, LEAST(length(notes), 500) DESC, checked_in_at`,
      v3,
    ),
    query(
      `SELECT mi.title, mi.media_type AS type, mi.author, COALESCE(mi.rating, MAX(mc.rating))::int AS rating,
              BOOL_OR(mc.checkin_type = 'completed' AND mc.episode_number IS NULL) AS finished,
              to_char(MAX(mc.checked_in_at), 'YYYY-MM') AS month
         FROM media_checkins mc JOIN media_items mi ON mi.id = mc.media_item_id
        WHERE mc.user_id = $1 AND ${inSpan('mc.checked_in_at')}
        GROUP BY mi.id
       HAVING BOOL_OR(mc.checkin_type = 'completed' AND mc.episode_number IS NULL) OR COALESCE(mi.rating, MAX(mc.rating)) >= 3
        ORDER BY rating DESC NULLS LAST, finished DESC, COUNT(*) DESC, mi.title LIMIT ${MOST.media}`,
      v3,
    ),
    query(
      `SELECT lower(COALESCE(NULLIF(btrim(activity_type), ''), 'track')) AS activity,
              COUNT(*) FILTER (WHERE ${inSpan('started_at')})::int AS n,
              COUNT(*) FILTER (WHERE ${inBefore('started_at')})::int AS n_before,
              COALESCE(SUM(distance_m) FILTER (WHERE ${inSpan('started_at')}), 0)::float / 1000 AS km,
              (ARRAY_AGG(jsonb_build_object('name', name, 'km', distance_m / 1000, 'month', to_char(started_at AT TIME ZONE timezone, 'YYYY-MM'))
                         ORDER BY distance_m DESC) FILTER (WHERE ${inSpan('started_at')}))[1] AS longest
         FROM tracks WHERE user_id = $1 GROUP BY 1`,
      v,
    ),
    // Workouts that were also recorded as a track are counted there.
    query(
      `SELECT lower(btrim(w.name)) AS activity,
              COUNT(*) FILTER (WHERE ${inSpan('w.started_at')})::int AS n,
              COUNT(*) FILTER (WHERE ${inBefore('w.started_at')})::int AS n_before,
              COALESCE(SUM(w.meters) FILTER (WHERE ${inSpan('w.started_at')}), 0)::float / 1000 AS km
         FROM health_workouts w
        WHERE w.user_id = $1 AND btrim(COALESCE(w.name, '')) <> ''
          AND NOT EXISTS (SELECT 1 FROM tracks t WHERE t.user_id = $1 AND t.started_at < w.ended_at AND t.ended_at > w.started_at)
        GROUP BY 1`,
      v,
    ),
    listPlanned(userId, from, to).catch(() => []),
  ]);

  // "For the first time" means nothing until there's a history to compare with.
  const known = earliest.rows[0]?.known === true;
  const here = cities.rows.filter((r) => r.days > 0).sort((a, b) => b.days - a.days);
  const home = here[0] ?? null;
  const homeBefore = cities.rows.filter((r) => r.days_before > 0).sort((a, b) => b.days_before - a.days_before)[0] ?? null;
  const away = home ? here.filter((r) => kmBetween(home, r) > TRIP_KM) : [];
  const awayPlaces = new Set(away.map((r) => r.place));

  const oneOff = new Map<string, { title: string; month: string; location: string | null; score: number; at: string }>();
  const repeats = new Map<string, { title: string; times: number }>();
  const now = new Date().toISOString();
  for (const e of planned) {
    const title = oneLine(e.title);
    if (!title || e.attendance === 'missed' || e.starts_at > now || SLEEP.test(title)) continue;
    const key = title.toLowerCase();
    const seen = repeats.get(key);
    repeats.set(key, { title, times: (seen?.times ?? 0) + 1 });
    if (e.recurring) continue;
    const long = Date.parse(e.ends_at) - Date.parse(e.starts_at) > 26 * 3_600_000;
    oneOff.set(key, {
      title,
      month: (e.start_date ?? e.starts_at).slice(0, 7),
      location: oneLine(e.location) || null,
      score: (long ? 3 : 0) + (e.attendance === 'attended' ? 2 : 0) + (e.location ? 1 : 0),
      at: e.starts_at,
    });
  }

  const m = moods.rows[0] ?? {};
  const activityRows = [...tracks.rows, ...workouts.rows].filter((r) => r.n > 0 && !SLEEP.test(r.activity));
  return {
    home: home?.place ?? null,
    movedFrom: home && homeBefore && kmBetween(home, homeBefore) > TRIP_KM ? homeBefore.place : null,
    trips: away
      .sort((a, b) => (known ? Number(b.first) - Number(a.first) : 0) || b.days - a.days)
      .slice(0, MOST.trips)
      .map((r) => ({
        place: r.place,
        days: r.days,
        months: (r.months ?? []) as string[],
        first: known && r.first === true,
        venues: venues.rows.filter((x) => x.place === r.place && x.n > 0).slice(0, 10).map((x) => x.name),
      })),
    regulars: venues.rows
      .filter((r) => r.n >= 3 && !awayPlaces.has(r.place))
      // New haunts say more about an era than the old ones.
      .sort((a, b) => (known ? Number(b.first) - Number(a.first) : 0) || b.n - a.n)
      .slice(0, MOST.regulars)
      .map((r) => ({ name: r.name, category: r.category ?? null, visits: r.n, began: known && r.first === true })),
    stopped: venues.rows
      .filter((r) => r.n === 0 && r.n_before >= 5)
      .sort((a, b) => b.n_before - a.n_before)
      .slice(0, 8)
      .map((r) => r.name),
    events: [...oneOff.entries()]
      .filter(([k]) => (repeats.get(k)?.times ?? 0) <= 2)
      .map(([, e]) => e)
      .sort((a, b) => b.score - a.score)
      .slice(0, MOST.events)
      .sort((a, b) => a.at.localeCompare(b.at))
      .map(({ title, month: mo, location }) => ({ title, month: mo, location })),
    routines: [...repeats.values()].filter((r) => r.times >= 3).sort((a, b) => b.times - a.times).slice(0, 12),
    notes: notes.rows.map((r) => ({ month: r.month, text: clip(`${r.title ? `${oneLine(r.title)}: ` : ''}${oneLine(r.body)}`, 1800) })),
    moods: {
      average: m.average ?? null,
      before: m.before ?? null,
      activities: activities.rows
        .filter((r) => r.n > 0 && !SLEEP.test(r.name))
        .slice(0, 20)
        .map((r) => ({
          name: r.name,
          times: r.n,
          more: r.n >= 5 && m.n_before >= 10 && r.n / m.n >= (2 * r.n_before) / m.n_before,
        })),
      notes: moodNotes.rows.map((r) => ({ month: r.month, mood: r.mood, text: clip(oneLine(r.note), 700) })),
    },
    checkinNotes: checkinNotes.rows.map((r) => ({ month: r.month, place: r.name, text: clip(oneLine(r.notes), 700) })),
    media: media.rows.map((r) => ({ title: r.title, type: r.type, by: r.author ?? null, month: r.month, finished: r.finished === true, rating: r.rating ?? null })),
    movement: activityRows
      .sort((a, b) => b.n - a.n)
      .slice(0, 10)
      .map((r) => ({
        activity: r.activity,
        times: r.n,
        km: Math.round(r.km),
        before: r.n_before,
        longest: r.longest && Number(r.longest.km) >= 1 ? { name: oneLine(r.longest.name), km: Math.round(Number(r.longest.km)), month: r.longest.month } : null,
      })),
  };
}

// --- as lines ----------------------------------------------------------------

/** One true thing about an era. */
export interface Fact {
  kind: string;
  text: string;
}

const MEDIA: Record<string, string> = { movie: 'film', tv_show: 'TV show', game: 'video game', book: 'book', board_game: 'board game' };

export function lifeFacts(l: LifeContext): Fact[] {
  const out: Fact[] = [];
  const add = (kind: string, text: string) => out.push({ kind, text });
  if (l.home) {
    if (l.movedFrom) add('change', `Life was centred on ${l.home}; in the era before it was ${l.movedFrom}.`);
    else add('home', `Life was centred on ${l.home}.`);
  }
  for (const t of l.trips) {
    const when = t.months.slice(0, 6).map(monthName).join(', ');
    add('trip', `${t.place}, ${when}${t.first ? ' (for the first time)' : ''}: ${t.days} ${t.days === 1 ? 'day' : 'days'}${t.venues.length ? `; went to ${t.venues.join(', ')}` : ''}.`);
  }
  for (const e of l.events) add('event', `${e.title}${e.location ? `, at ${clip(e.location, 80)}` : ''}, ${monthName(e.month)}.`);
  for (const n of l.notes) add('note', `Wrote in ${monthName(n.month)}: ${n.text}`);
  for (const n of l.moods.notes) add('mood', `Felt ${n.mood}/5 in ${monthName(n.month)}: ${n.text}`);
  for (const n of l.checkinNotes) add('place', `At ${n.place}, ${monthName(n.month)}: ${n.text}`);
  if (l.moods.average !== null) {
    const d = l.moods.before === null ? 0 : l.moods.average - l.moods.before;
    add('mood', `Average mood ${l.moods.average}/5${Math.abs(d) >= 0.3 ? `, ${d > 0 ? 'up' : 'down'} from ${l.moods.before} in the era before` : ''}.`);
  }
  for (const r of l.regulars.filter((x) => x.began)) add('change', `A new regular place: ${r.name}${r.category ? ` (${r.category})` : ''}, ${r.visits} visits.`);
  if (l.stopped.length) add('change', `Stopped going to ${l.stopped.join(', ')}, regular places of the era before.`);
  for (const a of l.moods.activities.filter((x) => x.more)) add('change', `Much more "${a.name}" than in the era before.`);
  for (const m of l.movement) {
    const change = m.times >= 5 && m.before === 0 ? '; new since the era before' : m.times >= 5 && m.times >= m.before * 2 ? '; far more than in the era before' : '';
    add(
      'movement',
      `${m.activity}: ${m.times} ${m.times === 1 ? 'time' : 'times'}${m.km ? `, ${m.km} km in all` : ''}${m.longest ? `; the longest "${m.longest.name}", ${m.longest.km} km, ${monthName(m.longest.month)}` : ''}${change}.`,
    );
  }
  for (const m of l.media) {
    const verdict = m.rating === null ? '' : m.rating >= 4 ? ' and loved it' : m.rating === 3 ? ' and liked it' : m.rating <= 1 ? ' and disliked it' : '';
    add('media', `${m.finished ? 'Finished' : 'Was into'} the ${MEDIA[m.type] ?? m.type} "${m.title}"${m.by ? ` by ${m.by}` : ''}${verdict}, ${monthName(m.month)}.`);
  }
  const old = l.regulars.filter((x) => !x.began);
  if (old.length) add('routine', `Regular places: ${old.map((r) => `${r.name}${r.category ? ` (${r.category})` : ''}`).join(', ')}.`);
  if (l.routines.length) add('routine', `Regularly on the calendar: ${l.routines.map((r) => r.title).join(', ')}.`);
  const acts = l.moods.activities.filter((x) => !x.more);
  if (acts.length) add('routine', `Often doing: ${acts.map((a) => a.name).join(', ')}.`);
  return out;
}

/** The era's music as facts, with what stayed and what went since the era before. */
export function musicFacts(s: BandStats, before: BandStats | null): Fact[] {
  const out: Fact[] = [];
  const add = (text: string) => out.push({ kind: 'music', text });
  const key = (n: string) => n.trim().toLowerCase();
  const top = s.top_artists;
  if (top.length) add(`Played ${top[0].name} more than anyone${top.length > 1 ? `, then ${top.slice(1, 4).map((a) => a.name).join(', ')}` : ''}.`);
  if (s.top_songs[0]) add(`The song they played most: "${s.top_songs[0].title}" by ${s.top_songs[0].artists[0] ?? 'an unknown artist'}.`);
  if (s.new_artists.length) add(`Heard for the first time: ${s.new_artists.slice(0, 4).map((a) => a.name).join(', ')}.`);
  if (before) {
    const now = new Set(top.map((a) => key(a.name)));
    const was = before.top_artists.map((a) => a.name);
    const stayed = was.filter((n) => now.has(key(n)));
    const left = was.filter((n) => !now.has(key(n)));
    if (stayed.length) add(`Still playing from the era before: ${stayed.slice(0, 3).join(', ')}.`);
    if (left.length) add(`No longer among their favourites: ${left.slice(0, 3).join(', ')}.`);
  }
  return out;
}

/** The first of each kind, then the second of each...: `n` facts of as many kinds as there are. */
export function pickFacts(facts: Fact[], n: number): Fact[] {
  const kinds = new Map<string, Fact[]>();
  for (const f of facts) kinds.set(f.kind, [...(kinds.get(f.kind) ?? []), f]);
  const out: Fact[] = [];
  for (let i = 0; out.length < Math.min(n, facts.length); i++) {
    for (const list of kinds.values()) if (list[i] && out.length < n) out.push(list[i]);
  }
  return out;
}

/** The facts that fit in `chars`, in their order: every kind gives up its last ones first. */
export function fitFacts(facts: Fact[], chars: number): Fact[] {
  const kept = new Set<Fact>();
  let used = 0;
  for (const f of pickFacts(facts, facts.length)) {
    const size = f.text.length + f.kind.length + 10;
    if (used + size > chars) continue;
    used += size;
    kept.add(f);
  }
  return facts.filter((f) => kept.has(f));
}

/** Artists, places and habits found in two or more eras, with the numbers of the students they belong to. */
export function continuities(eras: { stats: BandStats; life: LifeContext }[]): string[] {
  const found = new Map<string, { label: string; in: Set<number> }>();
  const see = (what: string, name: string, i: number) => {
    const k = `${what}|${name.trim().toLowerCase()}`;
    const f = found.get(k) ?? { label: `${what} ${name.trim()}`, in: new Set<number>() };
    f.in.add(i + 1);
    found.set(k, f);
  };
  eras.forEach(({ stats, life }, i) => {
    for (const a of stats.top_artists) see('The music of', a.name, i);
    if (life.home) see('Living around', life.home, i);
    for (const t of life.trips) see('Trips to', t.place, i);
    for (const r of life.regulars) see('Going to', r.name, i);
    for (const m of life.movement.filter((x) => x.times >= 3)) see('The habit of', m.activity, i);
    for (const m of life.media) see('Coming back to', `"${m.title}"`, i);
  });
  const all = [...found.values()].filter((f) => f.in.size > 1);
  // Something in nearly every era ties nobody to anybody in particular.
  const telling = (f: { in: Set<number> }) => (f.in.size > eras.length * 0.6 && eras.length > 3 ? 0 : f.in.size);
  return all
    .sort((a, b) => telling(b) - telling(a))
    .slice(0, 60)
    .map((f) => `${f.label}: students ${[...f.in].join(', ')}`);
}
