/**
 * Band Class — what went on in someone's life in a span, and what changed
 * since the one before it, for the LLM to write their students from
 * (band-class turns it into facts).
 *
 * It favours what's particular to an era (trips, one-off events, what began
 * and stopped) over what's frequent, which is mostly routine. Hard times are
 * in it: only Band Class's reader sees any of this, and what it may pass on is
 * checked. Never who was there, and nothing about sleep: the LLM makes too much
 * of it.
 *
 * Everything reads only the rows of the person it's given.
 */

import type { LifeContext, LifeRange } from 'band-class/server';
import { query } from '../../../server/src/db';
import { albumItemKeySql, songItemKeySql } from './identity';
import { listPlanned } from '../../../server/src/services/future/patterns';

/** Farther than this from where they live is a trip; nearer is just another town. */
const TRIP_KM = 80;
const SLEEP = /\b(sleep\w*|slept|asleep|naps?|napping|insomnia|bedtime)\b/i;

/**
 * The most of each kind for one era. Generous: a long context window takes it
 * all, and `fitFacts` trims it for a short one.
 */
const MOST = { notes: 300, moodNotes: 300, checkinNotes: 200, events: 120, trips: 60, regulars: 40, media: 60, loved: 40, listed: 40, dives: 60, mealNotes: 60 };
/** The most of one note, in characters: about 2,000 words. */
const LONGEST = 12_000;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
/** What an event says about itself, without the way into the meeting. */
const eventDetails = (s: unknown): string | null => {
  const text = String(s ?? '')
    .replace(/<[^>]+>/g, ' ')
    .split(/\r?\n/)
    .filter((l) => !/https?:|www\.|\S@\S|meeting id|passcode|password|dial[- ]?in|join (?:by|with|the|zoom|microsoft)|^\W*$/i.test(l))
    .join(' ');
  return clip(oneLine(text), 500) || null;
};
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
  const hour = (at: string, tz: string) => `EXTRACT(HOUR FROM ${at} AT TIME ZONE COALESCE(${tz}, 'UTC'))::int`;
  const place = `concat_ws(', ', NULLIF(v.city, ''), NULLIF(v.country, ''))`;

  const [cities, venues, earliest, moods, moodMonths, activities, moodNotes, notes, checkinNotes, hours, media, tracks, workouts, planned, details, loved, listed, meals, mealNotes, dives, steps] = await Promise.all([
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
    // A recording is part of its note: what was said in it, after what was written.
    query(
      `SELECT DISTINCT ON (part) part, title, left(body, ${LONGEST + 1}) AS body, left(said, ${LONGEST + 1}) AS said, ${month('checked_in_at', 'checkin_timezone')} AS month
         FROM (SELECT *, ntile(${MOST.notes}) OVER (ORDER BY checked_in_at) AS part
                 FROM (SELECT n.title, n.body, n.checked_in_at, n.checkin_timezone, n.word_count,
                              COALESCE((SELECT string_agg(a.transcript_text, ' ' ORDER BY a.position) FROM note_audio a
                                         WHERE a.note_id = n.id AND a.status = 'done'), '') AS said
                         FROM note_checkins n WHERE n.user_id = $1 AND ${inSpan('n.checked_in_at')}) y
                WHERE word_count >= 8 OR length(said) >= 40) x
        ORDER BY part, LEAST(length(body) + length(said), 2400) DESC, checked_in_at`,
      v3,
    ),
    query(
      `SELECT DISTINCT ON (part) part, name, notes, ${month('checked_in_at', 'checkin_timezone')} AS month, ${hour('checked_in_at', 'checkin_timezone')} AS at
         FROM (SELECT c.checked_in_at, c.checkin_timezone, c.notes, v.name, ntile(${MOST.checkinNotes}) OVER (ORDER BY c.checked_in_at) AS part
                 FROM checkins c JOIN venues v ON v.id = c.venue_id
                WHERE c.user_id = $1 AND ${inSpan('c.checked_in_at')} AND length(btrim(COALESCE(c.notes, ''))) >= 15) x
        ORDER BY part, LEAST(length(notes), 500) DESC, checked_in_at`,
      v3,
    ),
    query(`SELECT ${hour('checked_in_at', 'checkin_timezone')} AS hour, COUNT(*)::int AS n FROM checkins WHERE user_id = $1 AND ${inSpan('checked_in_at')} GROUP BY 1`, v3),
    query(
      `SELECT mi.title, mi.media_type AS type, mi.author, COALESCE(mi.rating, MAX(mc.rating))::int AS rating,
              BOOL_OR(mc.checkin_type = 'completed' AND mc.episode_number IS NULL) AS finished,
              to_char(MAX(mc.checked_in_at), 'YYYY-MM') AS month,
              string_agg(NULLIF(btrim(mc.notes), ''), ' ' ORDER BY mc.checked_in_at) AS note,
              ARRAY(SELECT l.name || CASE WHEN li.rank IS NULL THEN '' ELSE ', #' || li.rank END
                      FROM media_list_items li JOIN media_lists l ON l.id = li.list_id WHERE li.media_item_id = mi.id AND l.user_id = $1 ORDER BY 1) AS lists
         FROM media_checkins mc JOIN media_items mi ON mi.id = mc.media_item_id
        WHERE mc.user_id = $1 AND ${inSpan('mc.checked_in_at')}
        GROUP BY mi.id
       HAVING BOOL_OR(mc.checkin_type = 'completed' AND mc.episode_number IS NULL) OR COALESCE(mi.rating, MAX(mc.rating)) >= 3 OR BOOL_OR(btrim(COALESCE(mc.notes, '')) <> '')
        ORDER BY rating DESC NULLS LAST, finished DESC, COUNT(*) DESC, mi.title LIMIT ${MOST.media}`,
      v3,
    ),
    query(
      `SELECT lower(COALESCE(NULLIF(btrim(activity_type), ''), 'track')) AS activity,
              COUNT(*) FILTER (WHERE ${inSpan('started_at')})::int AS n,
              COUNT(*) FILTER (WHERE ${inBefore('started_at')})::int AS n_before,
              COALESCE(SUM(distance_m) FILTER (WHERE ${inSpan('started_at')}), 0)::float / 1000 AS km,
              COALESCE(SUM(elevation_gain_m) FILTER (WHERE ${inSpan('started_at')}), 0)::float AS climb,
              mode() WITHIN GROUP (ORDER BY ${hour('started_at', 'timezone')}) FILTER (WHERE ${inSpan('started_at')}) AS at,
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
              COALESCE(SUM(w.meters) FILTER (WHERE ${inSpan('w.started_at')}), 0)::float / 1000 AS km,
              0 AS climb, NULL::int AS at
         FROM health_workouts w
        WHERE w.user_id = $1 AND btrim(COALESCE(w.name, '')) <> ''
          AND NOT EXISTS (SELECT 1 FROM tracks t WHERE t.user_id = $1 AND t.started_at < w.ended_at AND t.ended_at > w.started_at)
        GROUP BY 1`,
      v,
    ),
    listPlanned(userId, from, to).catch(() => []),
    query(`SELECT id, description FROM calendar_events WHERE user_id = $1 AND ends_at > $2::timestamptz AND starts_at < $3::timestamptz AND btrim(COALESCE(description, '')) <> ''`, v3),
    query(
      `SELECT v.name, r.rating,
              ARRAY(SELECT l.name || CASE WHEN li.rank IS NULL THEN '' ELSE ', #' || li.rank END
                      FROM venue_list_items li JOIN venue_lists l ON l.id = li.list_id WHERE li.venue_id = v.id AND l.user_id = $1 ORDER BY 1) AS lists
         FROM venues v LEFT JOIN venue_ratings r ON r.venue_id = v.id AND r.user_id = $1
        WHERE EXISTS (SELECT 1 FROM checkins c WHERE c.venue_id = v.id AND c.user_id = $1 AND ${inSpan('c.checked_in_at')})
          AND (r.rating >= 4 OR EXISTS (SELECT 1 FROM venue_list_items li JOIN venue_lists l ON l.id = li.list_id WHERE li.venue_id = v.id AND l.user_id = $1))
        ORDER BY r.rating DESC NULLS LAST, v.name LIMIT ${MOST.loved}`,
      v3,
    ),
    query(
      `SELECT i.title, i.artists[1] AS by, l.name || CASE WHEN i.rank IS NULL THEN '' ELSE ', #' || i.rank END AS list
         FROM music_lists l JOIN music_list_items i ON i.list_id = l.id
        WHERE l.user_id = $1 AND i.item_key IN (
              SELECT ${songItemKeySql('m.')} FROM music_scrobbles m WHERE m.user_id = $1 AND ${inSpan('m.played_at')}
              UNION SELECT ${albumItemKeySql('m.')} FROM music_scrobbles m WHERE m.user_id = $1 AND ${inSpan('m.played_at')})
        ORDER BY i.rank NULLS LAST, l.name, i.position LIMIT ${MOST.listed}`,
      v3,
    ),
    query(
      `SELECT recipe_name AS name, COUNT(*)::int AS n, MAX(rating) AS rating FROM food_checkins WHERE user_id = $1 AND ${inSpan('checked_in_at')} GROUP BY 1 ORDER BY n DESC, rating DESC NULLS LAST, name`,
      v3,
    ),
    query(
      `SELECT recipe_name AS meal, notes, ${month('checked_in_at', 'checkin_timezone')} AS month FROM food_checkins
        WHERE user_id = $1 AND ${inSpan('checked_in_at')} AND length(btrim(COALESCE(notes, ''))) >= 10 ORDER BY checked_in_at LIMIT ${MOST.mealNotes}`,
      v3,
    ),
    // (Not who with.)
    query(
      `SELECT data, ${month('checked_in_at', 'checkin_timezone')} AS month FROM plugin_checkins
        WHERE plugin_id = 'scuba' AND user_id = $1 AND ${inSpan('checked_in_at')} ORDER BY checked_in_at LIMIT ${MOST.dives}`,
      v3,
    ),
    query(
      `SELECT ROUND(AVG(steps) FILTER (WHERE date >= $2::date AND date < $3::date))::int AS average,
              COUNT(steps) FILTER (WHERE date >= $2::date AND date < $3::date)::int AS n,
              ROUND(AVG(steps) FILTER (WHERE date >= $4::date AND date < $5::date))::int AS before,
              (ARRAY_AGG(jsonb_build_object('steps', steps, 'month', to_char(date, 'YYYY-MM')) ORDER BY steps DESC)
                FILTER (WHERE date >= $2::date AND date < $3::date))[1] AS most
         FROM health_daily_totals WHERE user_id = $1 AND steps > 0`,
      [userId, span.from, span.to, before?.from ?? span.from, before?.to ?? span.from],
    ),
  ]);

  // "For the first time" means nothing until there's a history to compare with.
  const known = earliest.rows[0]?.known === true;
  const here = cities.rows.filter((r) => r.days > 0).sort((a, b) => b.days - a.days);
  const home = here[0] ?? null;
  const homeBefore = cities.rows.filter((r) => r.days_before > 0).sort((a, b) => b.days_before - a.days_before)[0] ?? null;
  const away = home ? here.filter((r) => kmBetween(home, r) > TRIP_KM) : [];
  const awayPlaces = new Set(away.map((r) => r.place));

  const said = new Map<string, string | null>(details.rows.map((r) => [r.id, eventDetails(r.description)]));
  const oneOff = new Map<string, { title: string; month: string; location: string | null; details: string | null; score: number; at: string }>();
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
      details: said.get(e.id) ?? null,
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
      .map(({ title, month: mo, location, details: d }) => ({ title, month: mo, location, details: d })),
    routines: [...repeats.values()].filter((r) => r.times >= 3).sort((a, b) => b.times - a.times).slice(0, 12),
    notes: notes.rows.flatMap((r) => {
      const title = r.title ? `${oneLine(r.title)}: ` : '';
      const [body, aloud] = [oneLine(r.body), oneLine(r.said)];
      return [
        ...(body ? [{ month: r.month, text: clip(title + body, LONGEST), spoken: false }] : []),
        ...(aloud ? [{ month: r.month, text: clip(body ? aloud : title + aloud, LONGEST), spoken: true }] : []),
      ];
    }),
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
      notes: moodNotes.rows.map((r) => ({ month: r.month, mood: r.mood, text: clip(oneLine(r.note), 3000) })),
    },
    checkinNotes: checkinNotes.rows.map((r) => ({ month: r.month, at: r.at, place: r.name, text: clip(oneLine(r.notes), 3000) })),
    hours: hours.rows.reduce((n, r) => n + r.n, 0) >= 20 ? Array.from({ length: 24 }, (_, h) => hours.rows.find((r) => r.hour === h)?.n ?? 0) : [],
    media: media.rows.map((r) => ({ title: r.title, type: r.type, by: r.author ?? null, month: r.month, finished: r.finished === true, rating: r.rating ?? null, note: clip(oneLine(r.note), 1500) || null, lists: r.lists })),
    movement: activityRows
      .sort((a, b) => b.n - a.n)
      .slice(0, 10)
      .map((r) => ({
        activity: r.activity,
        times: r.n,
        km: Math.round(r.km),
        before: r.n_before,
        climb: Math.round(r.climb),
        at: r.n >= 3 ? (r.at ?? null) : null,
        longest: r.longest && Number(r.longest.km) >= 1 ? { name: oneLine(r.longest.name), km: Math.round(Number(r.longest.km)), month: r.longest.month } : null,
      })),
    loved: loved.rows,
    listed: listed.rows.map((r) => ({ title: r.title, by: r.by ?? null, list: r.list })),
    meals: {
      times: meals.rows.reduce((n, r) => n + r.n, 0),
      favourites: meals.rows.filter((r) => r.n >= 3 || r.rating === 4).slice(0, 12).map((r) => r.name),
      notes: mealNotes.rows.map((r) => ({ month: r.month, meal: r.meal, text: clip(oneLine(r.notes), 500) })),
    },
    dives: dives.rows.map((r) => {
      const d = (r.data ?? {}) as Record<string, unknown>;
      const said = (k: string, unit = '') => (d[k] === null || d[k] === undefined || d[k] === '' ? '' : `${oneLine(d[k])}${unit}`);
      return {
        month: r.month,
        place: [said('place'), said('city'), said('country')].filter(Boolean).join(', ') || 'an unnamed site',
        text: clip([said('depth', ' m deep'), said('bottom_time', ' minutes'), said('divetype'), said('water_temp', ' °C water'), said('comments')].filter(Boolean).join('; '), 1500),
      };
    }),
    steps: steps.rows[0]?.n >= 14 ? { average: steps.rows[0].average, before: steps.rows[0].before ?? null, most: steps.rows[0].most ?? null } : null,
  };
}
