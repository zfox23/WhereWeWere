import { describe, expect, it, vi } from 'vitest';
import { createMusicBrainzProvider, ProviderUnavailableError } from '../services/albumProviders';

const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });
const played = { album: 'Group Therapy', artist: 'Above & Beyond', titles: ['Sun & Moon'] };

const credit = (name: string) => [{ name, joinphrase: '' }];

const release = {
  id: 'mbid-1',
  title: 'Group Therapy',
  date: '2011-06-14',
  'label-info': [{ label: { name: 'Anjunabeats' } }],
  'artist-credit': credit('Above & Beyond'),
  'cover-art-archive': { front: true },
  media: [{ tracks: [{ title: 'Sun & Moon', length: 321000 }, { title: 'Oceanic', length: null }] }],
};

/**
 * A fake MusicBrainz: `search` answers /release searches (by the query's
 * artist clause, "Various Artists" or not), `releases` answers lookups by id.
 */
function mbFetch(search: { artist?: unknown[]; various?: unknown[] }, releases: Record<string, unknown>) {
  return vi.fn(async (url: string) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/release')) {
      const various = /artist:"Various Artists"/.test(u.searchParams.get('query') ?? '');
      return json({ releases: (various ? search.various : search.artist) ?? [] });
    }
    const id = u.pathname.split('/').pop() as string;
    return releases[id] ? json(releases[id]) : json({}, 404);
  });
}

const lookedUp = (fetchImpl: ReturnType<typeof mbFetch>) =>
  fetchImpl.mock.calls.map((c) => new URL(c[0] as string).pathname).filter((p) => !p.endsWith('/release'));

describe('MusicBrainz provider', () => {
  it('retries a 503 before giving up', async () => {
    let calls = 0;
    const fetchImpl = vi.fn(async () => (++calls < 3 ? json({}, 503) : json({ releases: [] })));
    expect(await createMusicBrainzProvider(fetchImpl, 0, 0).find(played)).toBeNull();
    // Both passes run once the first one gets through.
    expect(calls).toBe(4);
    const down = vi.fn(async () => json({}, 503));
    await expect(createMusicBrainzProvider(down, 0, 0).find(played)).rejects.toBeInstanceOf(ProviderUnavailableError);
    expect(down).toHaveBeenCalledTimes(4);
  });

  it('maps a release and sends a descriptive User-Agent', async () => {
    const fetchImpl = mbFetch({ artist: [{ id: 'mbid-1', title: 'Group Therapy', 'artist-credit': credit('Above & Beyond') }] }, { 'mbid-1': release });
    const match = await createMusicBrainzProvider(fetchImpl, 0).find(played);
    expect(match).toMatchObject({
      provider: 'musicbrainz',
      externalId: 'mbid-1',
      artist: 'Above & Beyond',
      label: 'Anjunabeats',
      releaseDate: '2011-06-14',
      thumbUrl: 'https://coverartarchive.org/release/mbid-1/front-250',
      largeUrl: 'https://coverartarchive.org/release/mbid-1/front-1200',
    });
    expect(match?.tracks).toEqual([
      { position: 1, title: 'Sun & Moon', length: 321 },
      { position: 2, title: 'Oceanic', length: null },
    ]);
    const headers = (fetchImpl.mock.calls[0] as any)[1].headers;
    expect(headers['User-Agent']).toMatch(/WhereWeWere\/1\.0 \(https:\/\/github\.com\//);
  });

  it('skips mixes and rejects a release whose tracklist has nothing played', async () => {
    const wrong = { ...release, id: 'mbid-9', media: [{ tracks: [{ title: 'Other', length: 100 }] }] };
    const fetchImpl = mbFetch(
      {
        artist: [
          { id: 'mbid-7', title: 'Group Therapy 681 (DJ Mix)', 'artist-credit': credit('Above & Beyond') },
          { id: 'mbid-9', title: 'Group Therapy', 'artist-credit': credit('Above & Beyond') },
        ],
      },
      { 'mbid-9': wrong },
    );
    expect(await createMusicBrainzProvider(fetchImpl, 0).find(played)).toBeNull();
    expect(lookedUp(fetchImpl)).not.toContain('/ws/2/release/mbid-7');
  });

  it('ranks the exact title and official releases first', async () => {
    const fetchImpl = mbFetch(
      {
        artist: [
          { id: 'mbid-2', title: 'Group Therapy Sessions', status: 'Official', 'artist-credit': credit('Above & Beyond') },
          { id: 'mbid-3', title: 'Group Therapy', status: 'Bootleg', 'artist-credit': credit('Above & Beyond') },
          { id: 'mbid-1', title: 'Group Therapy', status: 'Official', 'artist-credit': credit('Above & Beyond') },
        ],
      },
      { 'mbid-1': release, 'mbid-2': { ...release, id: 'mbid-2' }, 'mbid-3': { ...release, id: 'mbid-3' } },
    );
    expect((await createMusicBrainzProvider(fetchImpl, 0).find(played))?.externalId).toBe('mbid-1');
    expect(lookedUp(fetchImpl)).toEqual(['/ws/2/release/mbid-1']);
  });

  it('prefers a release with a cover, but settles for one without', async () => {
    const results = [
      { id: 'mbid-4', title: 'Group Therapy', 'artist-credit': credit('Above & Beyond') },
      { id: 'mbid-1', title: 'Group Therapy', 'artist-credit': credit('Above & Beyond') },
    ];
    const coverless = { ...release, id: 'mbid-4', 'cover-art-archive': { front: false } };
    const both = mbFetch({ artist: results }, { 'mbid-4': coverless, 'mbid-1': release });
    expect((await createMusicBrainzProvider(both, 0).find(played))?.externalId).toBe('mbid-1');
    const onlyCoverless = mbFetch({ artist: results }, { 'mbid-4': coverless });
    expect((await createMusicBrainzProvider(onlyCoverless, 0).find(played))?.externalId).toBe('mbid-4');
  });

  it("won't take a same-named release by another artist", async () => {
    const fetchImpl = mbFetch(
      {
        artist: [{ id: 'mbid-5', title: 'Ghost Hack', 'artist-credit': credit('Someone Else') }],
        various: [{ id: 'mbid-5', title: 'Ghost Hack', 'artist-credit': credit('Someone Else') }],
      },
      { 'mbid-5': { ...release, id: 'mbid-5', title: 'Ghost Hack', media: [{ tracks: [{ title: 'Ghost Hack', length: 200000 }] }] } },
    );
    expect(await createMusicBrainzProvider(fetchImpl, 0).find({ album: 'Ghost Hack', artist: 'Dabin', titles: ['Ghost Hack'] })).toBeNull();
    expect(lookedUp(fetchImpl)).toEqual([]);
  });

  it('finds a Various Artists soundtrack in the second pass', async () => {
    const title = 'Cars (Original Motion Picture Soundtrack)';
    const fetchImpl = mbFetch(
      { various: [{ id: 'mbid-6', title, 'artist-credit': credit('Various Artists') }] },
      {
        'mbid-6': {
          ...release,
          id: 'mbid-6',
          title,
          'artist-credit': credit('Various Artists'),
          media: [{ tracks: [{ title: 'Real Gone', length: 200000 }, { title: 'Our Town', length: 180000 }] }],
        },
      },
    );
    const match = await createMusicBrainzProvider(fetchImpl, 0).find({ album: title, artist: 'Sheryl Crow', titles: ['Real Gone'] });
    expect(match).toMatchObject({ externalId: 'mbid-6', artist: 'Various Artists' });
  });
});
