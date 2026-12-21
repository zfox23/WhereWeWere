/**
 * Music plugin — public catalogs used to find album art and release info.
 *
 * MusicBrainz for the release (date, label, tracklist) and the Cover Art
 * Archive for its cover. (Deezer was the first choice until it closed its
 * public API in January 2027.) Takes an injected `fetch` so tests never
 * reach the network.
 */

import {
  acceptsRelease,
  isVariantOf,
  plausibleTitle,
  rankCandidate,
  sameArtist,
  type AlbumMatch,
  type Played,
  type ReleaseTrack,
} from './albumMatch';

export type HttpResponse = { ok: boolean; status: number; json(): Promise<any> };
export type FetchLike = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<HttpResponse>;

export interface AlbumProvider {
  find(played: Played): Promise<AlbumMatch | null>;
}

/** Thrown when a catalog is throttling or down; the caller should stop and retry later. */
export class ProviderUnavailableError extends Error {}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Serialises requests with a minimum gap, since the catalog rate-limits. */
function gate(minGapMs: number) {
  let last = 0;
  let chain: Promise<void> = Promise.resolve();
  return () => {
    const turn = chain.then(async () => {
      const wait = last + minGapMs - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
    });
    chain = turn.catch(() => {});
    return turn;
  };
}

// ---------------------------------------------------------------------------
// MusicBrainz + Cover Art Archive
// ---------------------------------------------------------------------------

const MB = 'https://musicbrainz.org/ws/2';
const CAA = 'https://coverartarchive.org/release';
/** MusicBrainz requires a descriptive User-Agent and allows one request a second. */
const MB_USER_AGENT = 'WhereWeWere/1.0 (https://github.com/zfox23/WhereWeWere)';

const MB_ATTEMPTS = 4;

/** A rate-limited MusicBrainz GET returning parsed JSON, or null for a 404 / unreadable answer. */
export type MusicBrainzGet = (path: string, params: Record<string, string>) => Promise<any | null>;

/**
 * One gate per client: album and genre lookups share a client (see
 * `sharedMusicBrainz`) so together they stay within the one-a-second limit.
 */
export function createMusicBrainzClient(fetchImpl: FetchLike, gapMs = 1100, retryMs = 3_000): MusicBrainzGet {
  const wait = gate(gapMs);

  return async function get(path, params) {
    const url = `${MB}${path}?${new URLSearchParams({ ...params, fmt: 'json' })}`;
    // MusicBrainz answers 503 when it is over its rate limit; that clears quickly.
    for (let attempt = 0; attempt < MB_ATTEMPTS; attempt++) {
      await wait();
      let res: HttpResponse;
      try {
        res = await fetchImpl(url, {
          headers: { 'User-Agent': MB_USER_AGENT, Accept: 'application/json' },
          signal: AbortSignal.timeout(30_000),
        });
      } catch (err) {
        throw new ProviderUnavailableError(`Couldn't reach MusicBrainz: ${err instanceof Error ? err.message : 'network error'}`);
      }
      if (res.status === 404) return null;
      if (res.status === 503 || res.status === 429 || res.status >= 500) {
        if (attempt < MB_ATTEMPTS - 1) {
          await sleep(retryMs * 2 ** attempt);
          continue;
        }
        throw new ProviderUnavailableError(`MusicBrainz returned HTTP ${res.status}`);
      }
      if (!res.ok) return null;
      return res.json().catch(() => null);
    }
    return null;
  };
}

let shared: MusicBrainzGet | null = null;

/** The process-wide MusicBrainz client over the real network. */
export function sharedMusicBrainz(): MusicBrainzGet {
  shared ??= createMusicBrainzClient((url, init) => fetch(url, init));
  return shared;
}

export function createMusicBrainzProvider(fetchImpl: FetchLike, gapMs = 1100, retryMs = 3_000): AlbumProvider {
  return musicBrainzProvider(createMusicBrainzClient(fetchImpl, gapMs, retryMs));
}

/** Search results kept per pass, and releases whose tracklists are fetched to check them. */
const MB_CANDIDATES = 25;
const MB_VERIFY = 4;

const creditName = (r: any): string =>
  (Array.isArray(r?.['artist-credit']) ? r['artist-credit'] : [])
    .map((a: any) => `${a.name ?? ''}${a.joinphrase ?? ''}`)
    .join('');

export function musicBrainzProvider(get: MusicBrainzGet): AlbumProvider {
  async function loadRelease(id: string, played: Played): Promise<{ match: AlbumMatch; hasFront: boolean } | null> {
    const r = await get(`/release/${id}`, { inc: 'recordings+labels+artist-credits' });
    if (!r) return null;
    const tracks: ReleaseTrack[] = (Array.isArray(r.media) ? r.media : [])
      .flatMap((m: any) => (Array.isArray(m.tracks) ? m.tracks : []))
      .map((t: any, i: number) => ({
        position: i + 1,
        title: String(t.title ?? ''),
        length: Number(t.length) > 0 ? Math.round(Number(t.length) / 1000) : null,
      }));
    if (!acceptsRelease(played, { title: String(r.title ?? ''), tracks })) return null;
    return {
      // Lookups say whether the Cover Art Archive has a front cover; assume so when they don't.
      hasFront: r['cover-art-archive']?.front !== false,
      match: {
        provider: 'musicbrainz',
        externalId: String(r.id),
        title: String(r.title ?? ''),
        artist: creditName(r) || played.artist,
        releaseDate: typeof r.date === 'string' && r.date ? r.date : null,
        label: r['label-info']?.[0]?.label?.name ?? null,
        tracks,
        thumbUrl: `${CAA}/${r.id}/front-250`,
        largeUrl: `${CAA}/${r.id}/front-1200`,
      },
    };
  }

  async function search(q: string, played: Played, requireArtist: boolean): Promise<AlbumMatch | null> {
    const found = await get('/release', { query: q, limit: String(MB_CANDIDATES) });
    const title = (r: any) => String(r.title ?? '');
    const official = (r: any) => (String(r.status ?? '').toLowerCase() === 'official' ? 1 : 0);
    const candidates = (Array.isArray(found?.releases) ? found.releases : [])
      .filter((r: any) => plausibleTitle(played.album, title(r)) && !isVariantOf(played.album, title(r)))
      // Even the album-only pass (compilations, soundtracks) needs the artist to agree
      // or the release to be a "Various Artists" collection; a same-named single by
      // someone else is not this album.
      .filter((r: any) => {
        const name = creditName(r);
        return sameArtist(played.artist, name) || (!requireArtist && /^various artists$/i.test(name.trim()));
      })
      // An album has many releases (editions, countries): exact title and artist,
      // then official ones, before spending the verification budget.
      .sort(
        (a: any, b: any) =>
          rankCandidate(played, { title: title(b), artist: creditName(b) }) * 2 + official(b) -
          (rankCandidate(played, { title: title(a), artist: creditName(a) }) * 2 + official(a)),
      )
      .slice(0, MB_VERIFY);
    // Prefer a release that has a cover; settle for one without.
    let coverless: AlbumMatch | null = null;
    for (const c of candidates) {
      const loaded = await loadRelease(String(c.id), played);
      if (!loaded) continue;
      if (loaded.hasFront) return loaded.match;
      coverless ??= loaded.match;
    }
    return coverless;
  }

  return {
    async find(played) {
      const esc = (s: string) => s.replace(/["\\]/g, ' ');
      // Artist-constrained first; the album-only pass covers compilations and
      // soundtracks filed under "Various Artists" (the tracklist check guards it).
      return (
        (await search(`release:"${esc(played.album)}" AND artist:"${esc(played.artist)}"`, played, true)) ??
        (await search(`release:"${esc(played.album)}" AND artist:"Various Artists"`, played, false))
      );
    },
  };
}
