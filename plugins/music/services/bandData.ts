/**
 * Band Class — the music (and, for the LLM, the life) behind each student.
 *
 *   loadBandState / saveBandState   the user's document (music_band)
 *   monthlyFeatures                 what each month sounded like, for era detection
 *   rangeStats                      plays, top songs/artists/albums, genres... per span
 *   lifeContext                     places, moods, notes and calendar per span (never people)
 *
 * Everything reads only the signed-in user's own rows.
 */

import { pool, query } from '../../../server/src/db';
import { listPlanned } from '../../../server/src/services/future/patterns';
import { fullestArtistsSql, latestTitleSql } from './identity';
import { playGenres } from './genreSql';
import { getPreviewUrl } from './previews';
import { detectEras, segmentSpan, type MonthFeatures } from '../band/eras';
import { EMPTY_STATE, nextMonth, sanitizeState, type BandSegment, type BandState } from '../band/state';
import type { BandStats, PickCandidates } from '../band/types';

type Db = { query: (sql: string, values?: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }> };

export async function loadBandState(userId: string, db: Db = { query }): Promise<BandState> {
  const row = (await db.query(`SELECT state FROM music_band WHERE user_id = $1`, [userId])).rows[0];
  return row ? sanitizeState(row.state) : { ...EMPTY_STATE, characters: {}, guests: [], catalog: {} };
}

export async function saveBandState(userId: string, state: BandState, db: Db = { query }): Promise<void> {
  await db.query(
    `INSERT INTO music_band (user_id, state, updated_at) VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (user_id) DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()`,
    [userId, JSON.stringify(sanitizeState(state))],
  );
}

/**
 * Change the stored document under a row lock, so two quick edits (a typed
 * name, then a picked outfit) can't overwrite each other.
 */
export async function updateBandState(userId: string, change: (s: BandState) => BandState | void): Promise<BandState> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`INSERT INTO music_band (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [userId]);
    const row = (await client.query(`SELECT state FROM music_band WHERE user_id = $1 FOR UPDATE`, [userId])).rows[0];
    const current = sanitizeState(row?.state);
    const next = sanitizeState(change(current) ?? current);
    await client.query(`UPDATE music_band SET state = $2::jsonb, updated_at = NOW() WHERE user_id = $1`, [userId, JSON.stringify(next)]);
    await client.query('COMMIT');
    return next;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// --- months -----------------------------------------------------------------

/** How many of their most-played songs each student (and guest) has: their playlist. */
export const TOP_SONGS = 15;
const MAX_FEATURES_PER_MONTH = 40;
const localMonth = `to_char(m.played_at AT TIME ZONE m.timezone, 'YYYY-MM')`;

/** Each month's plays and its sound: first artists' plays, and genres at half weight. */
export async function monthlyFeatures(userId: string): Promise<MonthFeatures[]> {
  const pg = playGenres('m');
  const [artists, genres] = await Promise.all([
    query(
      `SELECT ${localMonth} AS month, lower(btrim(COALESCE(m.artists[1], ''))) AS k, COUNT(*)::int AS n
         FROM music_scrobbles m WHERE m.user_id = $1 GROUP BY 1, 2`,
      [userId],
    ),
    query(
      `SELECT ${localMonth} AS month, g AS k, COUNT(*)::int AS n
         FROM music_scrobbles m ${pg.join}, unnest(${pg.genres}) g
        WHERE m.user_id = $1 GROUP BY 1, 2`,
      [userId],
    ),
  ]);
  const months = new Map<string, { plays: number; a: [string, number][]; g: [string, number][] }>();
  const at = (month: string) => {
    let m = months.get(month);
    if (!m) months.set(month, (m = { plays: 0, a: [], g: [] }));
    return m;
  };
  for (const r of artists.rows) {
    const m = at(r.month);
    m.plays += r.n;
    if (r.k) m.a.push([r.k, r.n]);
  }
  for (const r of genres.rows) at(r.month).g.push([r.k, r.n]);
  return [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, m]) => {
      const features: Record<string, number> = {};
      for (const [k, n] of m.a.sort((x, y) => y[1] - x[1]).slice(0, MAX_FEATURES_PER_MONTH)) features[`a:${k}`] = n;
      for (const [k, n] of m.g.sort((x, y) => y[1] - x[1]).slice(0, MAX_FEATURES_PER_MONTH / 2)) features[`g:${k}`] = n * 0.5;
      return { month, plays: m.plays, features };
    });
}

// --- spans ------------------------------------------------------------------

/** A span to describe: days [from, to) in each play's own zone, optionally only some songs or artists. */
export interface StatsRange {
  id: string;
  from: string;
  /** Exclusive. */
  to: string;
  songs?: string[];
  artists?: string[];
}

const RANGES_CTE = `
  r0 AS (SELECT * FROM jsonb_to_recordset($2::jsonb) AS x(id text, s date, e date, songs jsonb, artists jsonb)),
  r AS (SELECT id, s, e,
               ARRAY(SELECT jsonb_array_elements_text(COALESCE(songs, '[]'::jsonb))) AS songs,
               ARRAY(SELECT lower(btrim(jsonb_array_elements_text(COALESCE(artists, '[]'::jsonb))))) AS artists
          FROM r0),
  p AS (SELECT r.id AS rid, m.*
          FROM r JOIN music_scrobbles m
            ON m.user_id = $1
           AND m.played_at >= (r.s - 1) AND m.played_at < (r.e + 1)
           AND (m.played_at AT TIME ZONE m.timezone)::date >= r.s
           AND (m.played_at AT TIME ZONE m.timezone)::date < r.e
           AND ((cardinality(r.songs) = 0 AND cardinality(r.artists) = 0)
                OR m.song_key = ANY(r.songs)
                OR lower(btrim(COALESCE(m.artists[1], ''))) = ANY(r.artists)))`;

const ART_JOIN = (keyExpr: string) =>
  `LEFT JOIN music_albums al ON al.user_id = $1 AND al.album_key = ${keyExpr} AND al.status = 'matched' AND al.thumb_file IS NOT NULL`;

const cache = new Map<string, { at: number; value: Map<string, BandStats> }>();
const CACHE_MS = 10 * 60 * 1000;

export function forgetBandStats(userId: string): void {
  for (const k of cache.keys()) if (k.startsWith(`${userId}|`)) cache.delete(k);
}

function emptyStats(): BandStats {
  return {
    plays: 0,
    hours: 0,
    songs: 0,
    artists: 0,
    days: 0,
    first_play: null,
    last_play: null,
    busiest_day: null,
    peak_hour: null,
    top_songs: [],
    top_artists: [],
    top_albums: [],
    genres: [],
    new_artists: [],
  };
}

/** Statistics for each span (cached for a while: the class is browsed a lot, plays change rarely). */
export async function rangeStats(userId: string, ranges: StatsRange[]): Promise<Map<string, BandStats>> {
  const json = JSON.stringify(ranges.map((r) => ({ id: r.id, s: r.from, e: r.to, songs: r.songs ?? [], artists: r.artists ?? [] })));
  const key = `${userId}|${json}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const out = new Map<string, BandStats>(ranges.map((r) => [r.id, emptyStats()]));
  if (ranges.length === 0) return out;
  const v = [userId, json];
  const pg = playGenres('p');
  const [totals, busiest, songs, artists, albums, genres, debuts] = await Promise.all([
    query(
      `WITH ${RANGES_CTE}
       SELECT rid, COUNT(*)::int AS plays,
              ROUND(SUM(COALESCE(listened_for, track_length, 0)) / 3600.0, 1)::float AS hours,
              COUNT(DISTINCT song_key)::int AS songs,
              COUNT(DISTINCT lower(btrim(COALESCE(artists[1], ''))))::int AS artists,
              COUNT(DISTINCT (played_at AT TIME ZONE timezone)::date)::int AS days,
              MIN(played_at) AS first_play, MAX(played_at) AS last_play,
              mode() WITHIN GROUP (ORDER BY EXTRACT(HOUR FROM played_at AT TIME ZONE timezone)::int) AS peak_hour
         FROM p GROUP BY rid`,
      v,
    ),
    query(
      `WITH ${RANGES_CTE}
       SELECT DISTINCT ON (rid) rid, d::text AS date, n
         FROM (SELECT rid, (played_at AT TIME ZONE timezone)::date AS d, COUNT(*)::int AS n FROM p GROUP BY 1, 2) x
        ORDER BY rid, n DESC, d`,
      v,
    ),
    query(
      `WITH ${RANGES_CTE},
       x AS (SELECT rid, song_key, ${latestTitleSql()} AS title, ${fullestArtistsSql()} AS artists,
                    (ARRAY_AGG(album ORDER BY played_at DESC))[1] AS album,
                    (ARRAY_AGG(album_key ORDER BY played_at DESC))[1] AS album_key,
                    COUNT(*)::int AS plays,
                    ROW_NUMBER() OVER (PARTITION BY rid ORDER BY COUNT(*) DESC, MAX(played_at) DESC) AS rn
               FROM p GROUP BY rid, song_key)
       SELECT x.rid, x.song_key, x.title, x.artists, x.album, x.album_key, x.plays, al.id AS art_id,
              pv.preview_url IS NOT NULL AS preview, pv.user_id IS NOT NULL AS looked_up
         FROM x ${ART_JOIN('x.album_key')}
         LEFT JOIN music_previews pv ON pv.user_id = $1 AND pv.song_key = x.song_key
        WHERE x.rn <= ${TOP_SONGS} ORDER BY x.rid, x.rn`,
      v,
    ),
    query(
      `WITH ${RANGES_CTE}
       SELECT rid, name, plays FROM (
         SELECT rid, (ARRAY_AGG(artists[1] ORDER BY played_at DESC))[1] AS name, COUNT(*)::int AS plays,
                ROW_NUMBER() OVER (PARTITION BY rid ORDER BY COUNT(*) DESC) AS rn
           FROM p WHERE artists[1] IS NOT NULL GROUP BY rid, lower(btrim(artists[1]))) x
        WHERE rn <= 5 ORDER BY rid, rn`,
      v,
    ),
    query(
      `WITH ${RANGES_CTE},
       x AS (SELECT rid, album_key, (ARRAY_AGG(album ORDER BY played_at DESC))[1] AS title,
                    (ARRAY_AGG(COALESCE(album_artists[1], artists[1]) ORDER BY played_at DESC))[1] AS artist,
                    COUNT(*)::int AS plays,
                    ROW_NUMBER() OVER (PARTITION BY rid ORDER BY COUNT(*) DESC) AS rn
               FROM p WHERE album_key IS NOT NULL GROUP BY rid, album_key)
       SELECT x.rid, x.title, x.artist, x.album_key, x.plays, al.id AS art_id
         FROM x ${ART_JOIN('x.album_key')}
        WHERE x.rn <= 3 ORDER BY x.rid, x.rn`,
      v,
    ),
    query(
      `WITH ${RANGES_CTE}
       SELECT rid, g AS name, plays FROM (
         SELECT p.rid, g, COUNT(*)::int AS plays, ROW_NUMBER() OVER (PARTITION BY p.rid ORDER BY COUNT(*) DESC, g) AS rn
           FROM p ${pg.join}, unnest(${pg.genres}) g GROUP BY p.rid, g) x
        WHERE rn <= 5 ORDER BY rid, rn`,
      v,
    ),
    query(
      `WITH ${RANGES_CTE},
       firsts AS (SELECT lower(btrim(artists[1])) AS k, MIN(played_at) AS f
                    FROM music_scrobbles WHERE user_id = $1 AND artists[1] IS NOT NULL GROUP BY 1)
       SELECT rid, name, plays FROM (
         SELECT x.rid, x.name, x.plays, ROW_NUMBER() OVER (PARTITION BY x.rid ORDER BY x.plays DESC) AS rn
           FROM (SELECT rid, lower(btrim(artists[1])) AS k, (ARRAY_AGG(artists[1] ORDER BY played_at DESC))[1] AS name,
                        COUNT(*)::int AS plays, MIN(played_at) AS fp
                   FROM p WHERE artists[1] IS NOT NULL GROUP BY 1, 2) x
           JOIN firsts ON firsts.k = x.k AND firsts.f = x.fp) y
        WHERE rn <= 5 ORDER BY rid, rn`,
      v,
    ),
  ]);
  for (const r of totals.rows) {
    const s = out.get(r.rid);
    if (!s) continue;
    Object.assign(s, {
      plays: r.plays,
      hours: r.hours ?? 0,
      songs: r.songs,
      artists: r.artists,
      days: r.days,
      first_play: r.first_play ? new Date(r.first_play).toISOString() : null,
      last_play: r.last_play ? new Date(r.last_play).toISOString() : null,
      peak_hour: r.peak_hour ?? null,
    });
  }
  for (const r of busiest.rows) {
    const s = out.get(r.rid);
    if (s) s.busiest_day = { date: r.date, plays: r.n };
  }
  for (const r of songs.rows) {
    out.get(r.rid)?.top_songs.push({
      song_key: r.song_key,
      title: r.title,
      artists: Array.isArray(r.artists) ? r.artists : [],
      album: r.album ?? null,
      album_ref: r.album_key ?? null,
      plays: r.plays,
      art_id: r.art_id ?? null,
      preview: r.preview === true,
      looked_up: r.looked_up === true,
    });
  }
  for (const r of artists.rows) out.get(r.rid)?.top_artists.push({ name: r.name, plays: r.plays });
  for (const r of albums.rows) out.get(r.rid)?.top_albums.push({ title: r.title, artist: r.artist ?? '', plays: r.plays, art_id: r.art_id ?? null, album_ref: r.album_key ?? null });
  for (const r of genres.rows) out.get(r.rid)?.genres.push({ name: r.name, plays: r.plays });
  for (const r of debuts.rows) out.get(r.rid)?.new_artists.push({ name: r.name, plays: r.plays });
  cache.set(key, { at: Date.now(), value: out });
  if (cache.size > 50) cache.delete(cache.keys().next().value!);
  return out;
}

/**
 * Look up previews for the top songs that have never been looked up, in the
 * background (searches are rationed; the rest queue). The next visit plays them.
 */
export function warmPreviews(userId: string, stats: Iterable<BandStats>): void {
  // Rank by rank across the class (everyone's #1, then everyone's #2...),
  // so every student gets more of their playlist before anyone gets all of it.
  const lists = [...stats].map((s) => s.top_songs);
  const wanted: BandStats['top_songs'] = [];
  for (let rank = 0; rank < TOP_SONGS; rank++) for (const l of lists) if (l[rank] && !l[rank].looked_up) wanted.push(l[rank]);
  if (wanted.length === 0) return;
  void (async () => {
    for (const t of wanted.slice(0, 60)) {
      try {
        await getPreviewUrl(userId, t.song_key, t.title, t.artists[0] ?? '', t.album);
      } catch {
        /* next time */
      }
    }
  })();
}

// --- the class's shape --------------------------------------------------------

export interface ResolvedSegment extends BandSegment {
  /** YYYY-MM, inclusive. */
  end: string;
}

/** The segments in use (the user's, or detected) with their last months. */
export async function resolveSegments(userId: string, state: BandState): Promise<{ segments: ResolvedSegment[]; detected: BandSegment[]; firstMonth: string | null; lastMonth: string | null }> {
  const months = await monthlyFeatures(userId);
  const played = months.filter((m) => m.plays > 0);
  const firstMonth = played[0]?.month ?? null;
  const lastMonth = played[played.length - 1]?.month ?? null;
  const detected = detectEras(months);
  const base = state.segments ?? detected;
  const segments = base.map((s, i) => ({ ...s, end: segmentSpan(base, i, lastMonth ?? s.start).end }));
  return { segments, detected, firstMonth, lastMonth };
}

/** The stats range of a segment. */
export const segmentRange = (s: ResolvedSegment): StatsRange => ({ id: s.id, from: `${s.start}-01`, to: `${nextMonth(s.end)}-01` });

// --- life, for the LLM --------------------------------------------------------

export interface LifeContext {
  places: string[];
  cities: string[];
  moods: { average: number | null; count: number; activities: string[]; notes: string[] };
  notes: string[];
  calendar: string[];
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** What else was going on in [from, to): places, moods, notes, calendar. Not who was there. */
export async function lifeContext(userId: string, from: string, to: string): Promise<LifeContext> {
  const v = [userId, `${from}T00:00:00Z`, `${to}T00:00:00Z`];
  const [places, cities, moods, activities, moodNotes, notes, planned] = await Promise.all([
    query(
      `SELECT v.name, vc.name AS category, COUNT(*)::int AS n
         FROM checkins c JOIN venues v ON v.id = c.venue_id LEFT JOIN venue_categories vc ON vc.id = v.category_id
        WHERE c.user_id = $1 AND c.checked_in_at >= $2 AND c.checked_in_at < $3
        GROUP BY v.id, v.name, vc.name ORDER BY n DESC LIMIT 8`,
      v,
    ),
    query(
      `SELECT concat_ws(', ', NULLIF(v.city, ''), NULLIF(v.country, '')) AS place, COUNT(*)::int AS n
         FROM checkins c JOIN venues v ON v.id = c.venue_id
        WHERE c.user_id = $1 AND c.checked_in_at >= $2 AND c.checked_in_at < $3 AND COALESCE(v.city, '') <> ''
        GROUP BY 1 ORDER BY n DESC LIMIT 5`,
      v,
    ),
    query(
      `SELECT ROUND(AVG(mood), 1)::float AS average, COUNT(*)::int AS count
         FROM mood_checkins WHERE user_id = $1 AND checked_in_at >= $2 AND checked_in_at < $3`,
      v,
    ),
    query(
      `SELECT ma.name, COUNT(*)::int AS n
         FROM mood_checkins mc JOIN mood_checkin_activities mca ON mca.mood_checkin_id = mc.id
         JOIN mood_activities ma ON ma.id = mca.activity_id
        WHERE mc.user_id = $1 AND mc.checked_in_at >= $2 AND mc.checked_in_at < $3
        GROUP BY ma.name ORDER BY n DESC LIMIT 8`,
      v,
    ),
    query(
      `SELECT mood, note FROM mood_checkins
        WHERE user_id = $1 AND checked_in_at >= $2 AND checked_in_at < $3 AND btrim(COALESCE(note, '')) <> ''
        ORDER BY length(note) DESC LIMIT 5`,
      v,
    ),
    query(
      `SELECT title, left(body, 400) AS body FROM note_checkins
        WHERE user_id = $1 AND checked_in_at >= $2 AND checked_in_at < $3
        ORDER BY word_count DESC LIMIT 6`,
      v,
    ),
    listPlanned(userId, v[1], v[2]).catch(() => []),
  ]);
  const titles = new Map<string, number>();
  for (const e of planned) {
    const t = (e.title ?? '').trim();
    if (t) titles.set(t, (titles.get(t) ?? 0) + 1);
  }
  return {
    places: places.rows.map((r) => `${r.name}${r.category ? ` (${r.category})` : ''} ×${r.n}`),
    cities: cities.rows.map((r) => `${r.place} ×${r.n}`),
    moods: {
      average: moods.rows[0]?.average ?? null,
      count: moods.rows[0]?.count ?? 0,
      activities: activities.rows.map((r) => `${r.name} ×${r.n}`),
      notes: moodNotes.rows.map((r) => `(${r.mood}/5) ${clip(String(r.note).replace(/\s+/g, ' '), 200)}`),
    },
    notes: notes.rows.map((r) => clip(`${r.title ? `${r.title}: ` : ''}${String(r.body).replace(/\s+/g, ' ')}`, 300)),
    calendar: [...titles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t, n]) => (n > 1 ? `${t} ×${n}` : t)),
  };
}

// --- guests -----------------------------------------------------------------


/** Songs and first artists played between two days (inclusive), most played first, optionally matching `q`. */
export async function pickCandidates(userId: string, from: string, to: string, q: string): Promise<PickCandidates> {
  const like = q.trim() ? `%${q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  const v = [userId, from, to, like];
  const span = `m.user_id = $1 AND (m.played_at AT TIME ZONE m.timezone)::date BETWEEN $2::date AND $3::date
                AND m.played_at >= ($2::date - 1) AND m.played_at < ($3::date + 2)`;
  const [songs, artists] = await Promise.all([
    query(
      `SELECT m.song_key, ${latestTitleSql('m.')} AS title, (ARRAY_AGG(m.artists[1] ORDER BY m.played_at DESC))[1] AS artist, COUNT(*)::int AS plays
         FROM music_scrobbles m
        WHERE ${span} AND ($4::text IS NULL OR m.title ILIKE $4 OR m.artists[1] ILIKE $4)
        GROUP BY m.song_key ORDER BY plays DESC, MAX(m.played_at) DESC LIMIT 40`,
      v,
    ),
    query(
      `SELECT (ARRAY_AGG(m.artists[1] ORDER BY m.played_at DESC))[1] AS name, COUNT(*)::int AS plays
         FROM music_scrobbles m
        WHERE ${span} AND m.artists[1] IS NOT NULL AND ($4::text IS NULL OR m.artists[1] ILIKE $4)
        GROUP BY lower(btrim(m.artists[1])) ORDER BY plays DESC LIMIT 30`,
      v,
    ),
  ]);
  return { songs: songs.rows, artists: artists.rows };
}
