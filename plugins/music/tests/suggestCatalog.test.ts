import { beforeEach, describe, expect, it, vi } from 'vitest';
import { searchCatalog, setSuggestFetch } from '../services/suggest';
import { itunesLookups } from '../services/previews';
import { ProviderUnavailableError } from '../services/albumProviders';

const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });
const song = (trackName: string, artistName: string, extra: Record<string, unknown> = {}) => ({
  kind: 'song',
  trackName,
  artistName,
  collectionName: 'Exodus',
  trackTimeMillis: 270_400,
  artworkUrl60: 'https://is1.mzstatic.com/60.jpg',
  ...extra,
});

describe('catalog autocomplete (iTunes)', () => {
  beforeEach(() => {
    itunesLookups.reset();
    setSuggestFetch(null); // clears the cache
  });

  it('maps songs and keeps only what agrees with the fields typed', async () => {
    const fetchImpl = vi.fn(async () =>
      json({
        results: [
          { kind: 'music-video', trackName: 'Sun Is Shining', artistName: 'Bob Marley' },
          song('Sun Is Shining', 'Bob Marley & The Wailers'),
          song('Sun Is Shining', 'Bob Marley & The Wailers'), // the same song on another album
          song('Sun Is Shining', 'Axwell & Ingrosso'),
          song('Exodus', 'Bob Marley & The Wailers'),
          song('Sun Is Shining (Live)', 'Bob Marley & The Wailers', { collectionName: 'Live!', collectionArtistName: 'Various Artists' }),
        ],
      }),
    );
    const out = await searchCatalog(fetchImpl, { artist: 'bob marley', title: 'sun is' }, 8);
    expect(out).toEqual([
      {
        source: 'itunes',
        title: 'Sun Is Shining',
        artists: ['Bob Marley & The Wailers'],
        album: 'Exodus',
        album_artist: 'Bob Marley & The Wailers',
        length: 270,
        cover_url: 'https://is1.mzstatic.com/60.jpg',
        plays: null,
      },
      expect.objectContaining({ title: 'Sun Is Shining (Live)', album: 'Live!', album_artist: 'Various Artists' }),
    ]);
    const url = new URL((fetchImpl.mock.calls[0] as unknown as [string])[0]);
    expect(url.origin + url.pathname).toBe('https://itunes.apple.com/search');
    expect(url.searchParams.get('term')).toBe('bob marley sun is');
    expect(url.searchParams.get('entity')).toBe('song');
  });

  it('answers a repeated search from the cache', async () => {
    const fetchImpl = vi.fn(async () => json({ results: [song('Exodus', 'Bob Marley')] }));
    await searchCatalog(fetchImpl, { artist: 'Bob Marley', title: '' }, 8);
    await searchCatalog(fetchImpl, { artist: 'bob  marley ', title: '' }, 8);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("shares the previews' allowance, and pauses it when Apple says too many", async () => {
    const fetchImpl = vi.fn(async () => json({}, 429));
    await expect(searchCatalog(fetchImpl, { artist: 'a', title: 'b' }, 8)).rejects.toBeInstanceOf(ProviderUnavailableError);
    expect(itunesLookups.take()).toBe(false); // paused for the previews too
    const ok = vi.fn(async () => json({ results: [] }));
    await expect(searchCatalog(ok, { artist: 'c', title: 'd' }, 8)).rejects.toBeInstanceOf(ProviderUnavailableError);
    expect(ok).not.toHaveBeenCalled();
  });
});
