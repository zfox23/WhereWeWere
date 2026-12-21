/**
 * Music plugin — autocomplete for the hand-entry form.
 *
 * Songs the user already plays come first (their own spelling, album and
 * length), then Apple's catalog (the iTunes Search API, which the
 * soundtrack's previews also use). Apple allows about 20 searches a minute,
 * so these share the previews' allowance (see previews.ts) and repeated
 * searches are answered from a short cache. The catalog fetch is injectable
 * and off under test, like album lookups.
 */

import { query } from '../../../server/src/db';
import { escapeLike } from '../../../server/src/services/queryParams';
import { normalizeTitle, sameArtist } from './albumMatch';
import { fullestArtistsSql, latestTitleSql } from './identity';
import { ProviderUnavailableError, type FetchLike } from './albumProviders';
import { itunesLookups } from './previews';

export interface Suggestion {
  source: 'library' | 'itunes';
  title: string;
  artists: string[];
  album: string | null;
  album_artist: string | null;
  /** Seconds. */
  length: number | null;
  /** A small cover, from the catalog. */
  cover_url: string | null;
  /** Your plays of it (library only). */
  plays: number | null;
}

export interface SuggestQuery {
  artist: string;
  title: string;
}

const MIN_QUERY_CHARS = 2;

export async function searchLibrary(userId: string, q: SuggestQuery, limit: number): Promise<Suggestion[]> {
  const result = await query(
    `SELECT ${latestTitleSql()} AS title, ${fullestArtistsSql()} AS artists,
            (ARRAY_AGG(album ORDER BY played_at DESC) FILTER (WHERE album IS NOT NULL))[1] AS album,
            (ARRAY_AGG(COALESCE(album_artists[1], artists[1]) ORDER BY played_at DESC) FILTER (WHERE album IS NOT NULL))[1] AS album_artist,
            MAX(track_length) AS length, COUNT(*)::int AS plays, MAX(played_at) AS last_played
     FROM music_scrobbles
     WHERE user_id = $1
       AND ($2 = '' OR lower(title) LIKE '%' || lower($2) || '%' ESCAPE '\\')
       AND ($3 = '' OR lower(array_to_string(artists, ' ')) LIKE '%' || lower($3) || '%' ESCAPE '\\')
     GROUP BY song_key
     ORDER BY plays DESC, last_played DESC
     LIMIT $4`,
    [userId, escapeLike(q.title.trim()), escapeLike(q.artist.trim()), limit],
  );
  return result.rows.map((r: any) => ({
    source: 'library' as const,
    title: r.title,
    artists: r.artists,
    album: r.album,
    album_artist: r.album_artist,
    length: r.length,
    cover_url: null,
    plays: r.plays,
  }));
}

// ---- iTunes ---------------------------------------------------------------

const SEARCH_URL = 'https://itunes.apple.com/search';
const CACHE_MS = 10 * 60 * 1000;
const CACHE_MAX = 200;
const cache = new Map<string, { at: number; suggestions: Suggestion[] }>();

export async function searchCatalog(fetchImpl: FetchLike, q: SuggestQuery, limit: number): Promise<Suggestion[]> {
  const artist = q.artist.trim();
  const title = q.title.trim();
  const key = `${normalizeTitle(artist)}|${normalizeTitle(title)}|${limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.suggestions;
  if (!itunesLookups.take()) throw new ProviderUnavailableError('Too many catalog searches just now');
  let res;
  try {
    const term = `${artist} ${title}`.trim();
    res = await fetchImpl(`${SEARCH_URL}?${new URLSearchParams({ term, media: 'music', entity: 'song', limit: '25' })}`, {
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new ProviderUnavailableError(`Couldn't reach Apple: ${err instanceof Error ? err.message : 'network error'}`);
  }
  // Turned away: give Apple a rest (previews pause too).
  if (res.status === 403 || res.status === 429) itunesLookups.pause();
  const body = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(body?.results)) throw new ProviderUnavailableError('The catalog is unavailable');
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  for (const t of body.results) {
    if (t?.kind !== 'song') continue;
    const name = String(t.trackName ?? '').trim();
    const by = String(t.artistName ?? '').trim();
    if (!name || !by) continue;
    // The search matches the words anywhere; keep what agrees with each field typed so far.
    if (artist && !sameArtist(artist, by)) continue;
    if (title && !normalizeTitle(name).includes(normalizeTitle(title))) continue;
    const dedupe = `${normalizeTitle(name)}|${normalizeTitle(by)}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const album = t.collectionName ? String(t.collectionName) : null;
    out.push({
      source: 'itunes',
      title: name,
      artists: [by],
      album,
      album_artist: album ? String(t.collectionArtistName ?? by) : null,
      length: Number(t.trackTimeMillis) > 0 ? Math.round(Number(t.trackTimeMillis) / 1000) : null,
      cover_url: typeof t.artworkUrl60 === 'string' ? t.artworkUrl60 : null,
      plays: null,
    });
    if (out.length >= limit) break;
  }
  cache.set(key, { at: Date.now(), suggestions: out });
  for (const old of cache.keys()) {
    if (cache.size <= CACHE_MAX) break;
    cache.delete(old);
  }
  return out;
}

// Tests never reach the network: they inject a fetch with `setSuggestFetch`.
let fetchImpl: FetchLike | null = process.env.NODE_ENV === 'test' ? null : (url, init) => fetch(url, init);

export function setSuggestFetch(next: FetchLike | null): void {
  fetchImpl = next;
  cache.clear();
}

/** Library matches first, then catalog matches the library didn't already offer. */
export async function suggest(
  userId: string,
  q: SuggestQuery,
  limit = 8,
): Promise<{ suggestions: Suggestion[]; catalog_unavailable: boolean }> {
  if (`${q.artist}${q.title}`.trim().length < MIN_QUERY_CHARS) return { suggestions: [], catalog_unavailable: false };
  const library = await searchLibrary(userId, q, Math.ceil(limit / 2));
  let catalog: Suggestion[] = [];
  let unavailable = false;
  if (fetchImpl) {
    try {
      catalog = await searchCatalog(fetchImpl, q, limit);
    } catch (err) {
      if (!(err instanceof ProviderUnavailableError)) throw err;
      unavailable = true;
    }
  }
  const known = library.map((s) => ({ t: normalizeTitle(s.title), a: s.artists[0] ?? '' }));
  const fresh = catalog.filter((c) => !known.some((k) => k.t === normalizeTitle(c.title) && sameArtist(k.a, c.artists[0])));
  return { suggestions: [...library, ...fresh].slice(0, limit), catalog_unavailable: unavailable };
}
