/**
 * Music plugin: the 3D timeline's weekly soundtrack. Each week's most-played
 * song, and a 30-second preview of it from Apple's iTunes Search API
 * (matched by title and artist like Spotify links, see spotifyMatch.ts).
 *
 * A match (or "no confident match") is kept in `music_previews`; no match is
 * asked again after a while. The preview's audio is passed through this
 * server, so the browser can mix it (Web Audio needs same-origin audio).
 */

import { query } from '../../../server/src/db';
import { fetchPublic } from '../../../server/src/services/publicFetch';
import { fullestArtistsSql, latestTitleSql, songKeySql } from './identity';
import { pickTrack, searchTerm, type TrackCandidate } from './spotifyMatch';

/** "No match" is asked again after this long. */
const RETRY_MISSING_MS = 30 * 24 * 3600 * 1000;
const SEARCH_URL = 'https://itunes.apple.com/search';
/** Previews are about 30 s of AAC: well under this. */
const MAX_PREVIEW_BYTES = 4 * 1024 * 1024;
/** Only Apple's preview hosts are fetched for audio. */
const PREVIEW_HOST = /(^|\.)(itunes|apple)\.com$/;

export interface WeekSong {
  songKey: string;
  title: string;
  artists: string[];
  album: string | null;
  /** Plays in the week. */
  plays: number;
  /** The album's cover (see albumArtUrl), when there is one. */
  artId: string | null;
  /** Whether a preview was found (its audio is at /music/previews/audio). */
  preview: boolean;
}

/**
 * The most-played song between `from` and `to` (ties: more time listened,
 * then the latest play), with its preview looked up; null with no plays.
 */
export async function getWeekSong(userId: string, from: Date, to: Date): Promise<WeekSong | null> {
  const row = (
    await query(
      `SELECT ${songKeySql()} AS song_key, ${latestTitleSql()} AS title, ${fullestArtistsSql()} AS artists,
              (ARRAY_AGG(album ORDER BY played_at DESC))[1] AS album,
              (ARRAY_AGG(album_key ORDER BY played_at DESC))[1] AS album_key,
              COUNT(*)::int AS plays
         FROM music_scrobbles
        WHERE user_id = $1 AND played_at >= $2 AND played_at < $3
        GROUP BY ${songKeySql()}
        ORDER BY COUNT(*) DESC, SUM(COALESCE(listened_for, track_length, 0)) DESC, MAX(played_at) DESC
        LIMIT 1`,
      [userId, from.toISOString(), to.toISOString()],
    )
  ).rows[0];
  if (!row) return null;
  const artists = Array.isArray(row.artists) ? (row.artists as string[]) : [];
  const art = row.album_key
    ? (
        await query(
          `SELECT id FROM music_albums WHERE user_id = $1 AND album_key = $2 AND status = 'matched' AND thumb_file IS NOT NULL`,
          [userId, row.album_key],
        )
      ).rows[0]
    : undefined;
  const previewUrl = await getPreviewUrl(userId, row.song_key, row.title, artists[0] ?? '', row.album);
  return {
    songKey: row.song_key,
    title: row.title,
    artists,
    album: row.album ?? null,
    plays: row.plays,
    artId: art?.id ?? null,
    preview: previewUrl !== null,
  };
}

/**
 * iTunes Search API results as candidates for pickTrack, each identified by
 * its preview URL (so the pick is the URL). A credit like "A & B" counts
 * for each of them.
 */
export function itunesCandidates(results: unknown[]): TrackCandidate[] {
  return results.flatMap((r) => {
    const item = r as { kind?: unknown; trackId?: unknown; trackName?: unknown; artistName?: unknown; collectionName?: unknown; previewUrl?: unknown };
    if (item.kind !== 'song' || typeof item.previewUrl !== 'string' || typeof item.artistName !== 'string') return [];
    const names = [item.artistName, ...item.artistName.split(/\s*(?:,|&|\bfeat\.?|\bft\.?|\bwith\b|\bx\b)\s*/i)].filter(Boolean);
    return [{ id: item.previewUrl, name: item.trackName, artists: names.map((name) => ({ name })), album: { name: item.collectionName } }];
  });
}

/** The song's preview URL (looked up and kept on first ask), or null when there's no confident match. */
export async function getPreviewUrl(userId: string, songKey: string, title: string, artist: string, album: string | null): Promise<string | null> {
  const known = (
    await query(`SELECT preview_url, looked_up_at FROM music_previews WHERE user_id = $1 AND song_key = $2`, [userId, songKey])
  ).rows[0];
  if (known && (known.preview_url || Date.now() - new Date(known.looked_up_at).getTime() < RETRY_MISSING_MS)) {
    return known.preview_url ?? null;
  }
  let url: string | null = null;
  try {
    const term = `${searchTerm(artist)} ${searchTerm(title)}`;
    const { body } = await fetchPublic(`${SEARCH_URL}?${new URLSearchParams({ term, entity: 'song', limit: '25' })}`, {
      typePrefix: '',
      maxBytes: 512 * 1024,
    });
    const results = (JSON.parse(body.toString('utf8')) as { results?: unknown[] }).results ?? [];
    url = pickTrack(itunesCandidates(results), { title, artist, album });
  } catch {
    // Unreachable or odd: try again next time rather than remembering "no match".
    return null;
  }
  await query(
    `INSERT INTO music_previews (user_id, song_key, preview_url, looked_up_at) VALUES ($1, $2, $3, NOW())
     ON CONFLICT (user_id, song_key) DO UPDATE SET preview_url = EXCLUDED.preview_url, looked_up_at = NOW()`,
    [userId, songKey, url],
  );
  return url;
}

/** A song's preview audio (looked up before), fetched from Apple; null when it has none. */
export async function getPreviewAudio(userId: string, songKey: string): Promise<{ contentType: string; body: Buffer } | null> {
  const row = (await query(`SELECT preview_url FROM music_previews WHERE user_id = $1 AND song_key = $2`, [userId, songKey])).rows[0];
  const url = row?.preview_url as string | undefined;
  if (!url || !PREVIEW_HOST.test(new URL(url).hostname)) return null;
  return fetchPublic(url, { typePrefix: 'audio/', maxBytes: MAX_PREVIEW_BYTES });
}
