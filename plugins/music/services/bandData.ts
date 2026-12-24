/**
 * Band Class — the music behind each student, for the band-class package
 * (bandHost.ts):
 *
 *   monthlyFeatures   what each month sounded like, for era detection
 *   rangeStats        plays, top songs/artists/albums, genres... per span
 *   rangeSound        more of a span's artists and genres, for inventing the universe
 *   pickCandidates    songs and artists to make a guest from
 *   musicInCommon     what two people both played, each within a span
 *
 * Everything reads only the rows of the person it's given.
 */

import type { BandStats, MonthFeatures, MusicInCommon, PickCandidates } from 'band-class/core';
import type { Sound, StatsRange } from 'band-class/server';
import { query } from '../../../server/src/db';
import { fullestArtistsSql, latestTitleSql } from './identity';
import { playGenres } from './genreSql';
import { getPreviewUrl } from './previews';

// --- months -----------------------------------------------------------------

/** How many of their most-played songs to give for each student (and guest): what their playlist is picked from. */
export const TOP_SONGS = 50;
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

/** How far down to go for the universe. Genres overlap (electronic, edm, house): further down they say little. */
const SOUND = { artists: 15, genres: 8 };

/** More of each span's artists and genres than its statistics have. */
export async function rangeSound(userId: string, ranges: StatsRange[]): Promise<Map<string, Sound>> {
  const out = new Map<string, Sound>(ranges.map((r) => [r.id, { artists: [], genres: [] }]));
  if (ranges.length === 0) return out;
  const v = [userId, JSON.stringify(ranges.map((r) => ({ id: r.id, s: r.from, e: r.to, songs: r.songs ?? [], artists: r.artists ?? [] })))];
  const pg = playGenres('p');
  const [artists, genres] = await Promise.all([
    query(
      `WITH ${RANGES_CTE}
       SELECT rid, name, plays FROM (
         SELECT rid, (ARRAY_AGG(artists[1] ORDER BY played_at DESC))[1] AS name, COUNT(*)::int AS plays,
                ROW_NUMBER() OVER (PARTITION BY rid ORDER BY COUNT(*) DESC, lower(btrim(artists[1]))) AS rn
           FROM p WHERE btrim(COALESCE(artists[1], '')) <> '' GROUP BY rid, lower(btrim(artists[1]))) x
        WHERE rn <= ${SOUND.artists} ORDER BY rid, rn`,
      v,
    ),
    query(
      `WITH ${RANGES_CTE}
       SELECT rid, g AS name, plays FROM (
         SELECT p.rid, g, COUNT(*)::int AS plays, ROW_NUMBER() OVER (PARTITION BY p.rid ORDER BY COUNT(*) DESC, g) AS rn
           FROM p ${pg.join}, unnest(${pg.genres}) g GROUP BY p.rid, g) x
        WHERE rn <= ${SOUND.genres} ORDER BY rid, rn`,
      v,
    ),
  ]);
  for (const r of artists.rows) out.get(r.rid)?.artists.push({ name: r.name, plays: r.plays });
  for (const r of genres.rows) out.get(r.rid)?.genres.push({ name: r.name, plays: r.plays });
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

/** Whether a song has a preview, looked up now if it hasn't been; null when it can't be just now. */
export async function findPreview(userId: string, song: { song_key: string; title: string; artists: string[]; album: string | null }): Promise<boolean | null> {
  const { url, pending } = await getPreviewUrl(userId, song.song_key, song.title, song.artists[0] ?? '', song.album);
  // (The statistics say which songs have one.)
  forgetBandStats(userId);
  return pending ? null : url !== null;
}

/** Songs by title and artist, as the statistics have them: played or not, with their key, cover and preview. */
export async function findSongs(userId: string, songs: { title: string; artist: string }[]): Promise<BandStats['top_songs']> {
  const rows = (
    await query(
      `WITH s AS (SELECT n, title, artist, music_song_key(title, ARRAY[artist]) AS song_key
                    FROM jsonb_to_recordset($2::jsonb) AS x(n int, title text, artist text))
       SELECT s.n, s.title, s.artist, s.song_key, m.album, m.album_key, al.id AS art_id,
              pv.preview_url IS NOT NULL AS preview, pv.user_id IS NOT NULL AS looked_up
         FROM s
         LEFT JOIN LATERAL (SELECT album, album_key FROM music_scrobbles
                             WHERE user_id = $1 AND song_key = s.song_key ORDER BY played_at DESC LIMIT 1) m ON TRUE
         ${ART_JOIN('m.album_key')}
         LEFT JOIN music_previews pv ON pv.user_id = $1 AND pv.song_key = s.song_key
        ORDER BY s.n`,
      [userId, JSON.stringify(songs.map((s, n) => ({ n, title: s.title, artist: s.artist })))],
    )
  ).rows;
  return rows.map((r) => ({
    song_key: r.song_key,
    title: r.title,
    artists: [r.artist],
    album: r.album ?? null,
    album_ref: r.album_key ?? null,
    plays: 0,
    art_id: r.art_id ?? null,
    preview: r.preview === true,
    looked_up: r.looked_up === true,
  }));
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

// --- two people ---------------------------------------------------------------

/** The most songs, and artists, to say two have in common. */
const IN_COMMON = 12;

/** One person's plays within a span: parameters $n.. are their id, the first day, the day after the last, songs and artists. */
const playsWithin = (n: number) => `
  SELECT m.song_key, m.title, m.artists[1] AS artist, lower(btrim(COALESCE(m.artists[1], ''))) AS artist_key, m.played_at,
         to_char(m.played_at AT TIME ZONE m.timezone, 'YYYY-MM') AS month
    FROM music_scrobbles m
   WHERE m.user_id = $${n}
     AND m.played_at >= ($${n + 1}::date - 1) AND m.played_at < ($${n + 2}::date + 1)
     AND (m.played_at AT TIME ZONE m.timezone)::date >= $${n + 1}::date
     AND (m.played_at AT TIME ZONE m.timezone)::date < $${n + 2}::date
     AND ((cardinality($${n + 3}::text[]) = 0 AND cardinality($${n + 4}::text[]) = 0)
          OR m.song_key = ANY($${n + 3}::text[]) OR lower(btrim(COALESCE(m.artists[1], ''))) = ANY($${n + 4}::text[]))`;

/** Songs and artists both played, each in their own span: what both played most first. */
export async function musicInCommon(a: { personId: string; range: StatsRange }, b: { personId: string; range: StatsRange }): Promise<MusicInCommon> {
  const of = (x: typeof a) => [x.personId, x.range.from, x.range.to, x.range.songs ?? [], (x.range.artists ?? []).map((n) => n.trim().toLowerCase())];
  const v = [...of(a), ...of(b)];
  const both = (key: string, name: string) =>
    `WITH a AS (${playsWithin(1)}), b AS (${playsWithin(6)}),
     x AS (SELECT ${key} AS k, (ARRAY_AGG(${name} ORDER BY played_at DESC))[1] AS name, (ARRAY_AGG(artist ORDER BY played_at DESC))[1] AS artist, COUNT(*)::int AS n, MIN(month) AS first
             FROM a WHERE ${key} <> '' GROUP BY 1),
     y AS (SELECT ${key} AS k, COUNT(*)::int AS n, MIN(month) AS first FROM b WHERE ${key} <> '' GROUP BY 1)
     SELECT x.name, x.artist, x.n AS a, y.n AS b, x.first AS a_first, y.first AS b_first
       FROM x JOIN y USING (k) ORDER BY LEAST(x.n, y.n) DESC, x.n + y.n DESC, k LIMIT ${IN_COMMON}`;
  const [songs, artists] = await Promise.all([query(both('song_key', 'title'), v), query(both('artist_key', 'artist'), v)]);
  return { songs: songs.rows, artists: artists.rows.map(({ artist: _same, ...r }) => r) };
}
