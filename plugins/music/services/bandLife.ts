/**
 * Band Class — what went on in someone's life in a span, and what changed
 * since the one before it, for the LLM to write their students from
 * (band-class turns it into facts).
 *
 * It favours what's particular to an era (trips, one-off events, what began
 * and stopped) over what's frequent, which is mostly routine. Never who was
 * there, and nothing about sleep: the LLM makes too much of it.
 *
 * `companyIn` says who was there, only for a student's interview with the person
 * themselves: it's never read for a story.
 *
 * Everything reads only the rows of the person it's given.
 */

import type { Company, LifeContext, LifeRange } from 'band-class/server';
import { query } from '../../../server/src/db';
import { listPlanned } from '../../../server/src/services/future/patterns';

/** Farther than this from where they live is a trip; nearer is just another town. */
const TRIP_KM = 80;
const SLEEP = /\b(sleep\w*|slept|asleep|naps?|napping|insomnia|bedtime)\b/i;

/**
 * The most of each kind for one era. Enough to get the feel of it, and no
 * more: with several times as much (tried Dec 2026) the stories were about the
 * record. `fitFacts` trims it further for a short context window.
 */
const MOST = { notes: 60, moodNotes: 60, checkinNotes: 40, events: 60, trips: 30, regulars: 20, media: 30 };

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const oneLine = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();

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

  const [cities, venues, earliest, moods, moodMonths, activities, moodNotes, notes, checkinNotes, media, tracks, workouts, planned] = await Promise.all([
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
      `SELECT ${month('checked_in_at', 'mood_timezone')} AS month, ROUND(AVG(mood), 1)::float AS average
         FROM mood_checkins WHERE user_id = $1 AND ${inSpan('checked_in_at')} GROUP BY 1 HAVING COUNT(*) >= 3 ORDER BY 1`,
      v3,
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
      months: moodMonths.rows,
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

/** Where a check-in type's companions find their date. */
const WITH: [type: string, table: string, at: string][] = [
  ['location', 'checkins', 'checked_in_at'],
  ['media', 'media_checkins', 'checked_in_at'],
  ['food', 'food_checkins', 'checked_in_at'],
  ['notes', 'note_checkins', 'checked_in_at'],
  ['tracks', 'tracks', 'started_at'],
  ['music', 'music_scrobbles', 'played_at'],
];

/** Who they were with in `span`, on the most days first. */
export async function companyIn(userId: string, span: LifeRange): Promise<Company[]> {
  const seen = WITH.map(
    ([type, table, at]) => `SELECT c.name, x.${at} AS at FROM companions c JOIN ${table} x ON x.id = c.checkin_id AND x.user_id = $1
      WHERE c.user_id = $1 AND c.checkin_type = '${type}' AND x.${at} >= $2::timestamptz AND x.${at} < $3::timestamptz`,
  ).join(' UNION ALL ');
  const { rows } = await query(
    `SELECT MIN(btrim(name)) AS name, COUNT(DISTINCT at::date)::int AS times, to_char(MIN(at), 'YYYY-MM') AS first, to_char(MAX(at), 'YYYY-MM') AS last
       FROM (${seen}) s GROUP BY lower(btrim(name)) ORDER BY times DESC, 1 LIMIT 8`,
    [userId, `${span.from}T00:00:00Z`, `${span.to}T00:00:00Z`],
  );
  return rows as Company[];
}
