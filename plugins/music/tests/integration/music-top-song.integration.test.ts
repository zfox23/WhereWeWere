import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const itunes = vi.hoisted(() => ({ calls: [] as string[], refuse: false }));
vi.mock('../../../../server/src/services/publicFetch', async (actual) => ({
  ...(await actual<typeof import('../../../../server/src/services/publicFetch')>()),
  fetchPublic: vi.fn(async (url: string) => {
    itunes.calls.push(url);
    if (url.startsWith('https://itunes.apple.com/search')) {
      if (itunes.refuse) throw new Error('HTTP 429');
      const term = new URL(url).searchParams.get('term') ?? '';
      const results = term.includes('Nobody')
        ? []
        : [{ kind: 'song', trackName: 'Busy Song', artistName: 'Band', collectionName: 'LP', previewUrl: 'https://audio.itunes.apple.com/busy.m4a' }];
      return { contentType: 'text/javascript', body: Buffer.from(JSON.stringify({ results })) };
    }
    if (url === 'https://audio.itunes.apple.com/busy.m4a') return { contentType: 'audio/x-m4a', body: Buffer.from([1, 2, 3]) };
    throw new Error(`unexpected fetch ${url}`);
  }),
}));

import app from '../../../../server/src/index';
import { query } from '../../../../server/src/db';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';
import { createTestUser } from '../../../../server/tests/helpers/auth';
import { clearLookupQueue, itunesLookups } from '../../services/previews';

const WEEK = '2026-03-02T00:00:00.000Z';
const NEXT = '2026-03-09T00:00:00.000Z';

async function play(title: string, artist: string, at: string) {
  await query(`INSERT INTO music_scrobbles (user_id, played_at, title, artists, album) VALUES ($1, $2, $3, $4, 'LP')`, [
    DEFAULT_USER_ID,
    at,
    title,
    [artist],
  ]);
}

describe("the 3D timeline's top song for a period", () => {
  beforeAll(setupIntegrationDatabase);
  beforeEach(async () => {
    await resetIntegrationDatabase();
    itunes.calls.length = 0;
    itunes.refuse = false;
    itunesLookups.reset();
    clearLookupQueue();
  });
  afterAll(teardownIntegrationDatabase);

  it("gives the week's most-played song with its preview, looked up once, and serves the audio", async () => {
    for (const day of [2, 3, 4]) await play('Busy Song', 'Band', `2026-03-0${day}T12:00:00Z`);
    await play('Quiet Song', 'Band', '2026-03-05T12:00:00Z');
    await play('Busy Song', 'Band', '2026-03-10T12:00:00Z'); // next week: doesn't count
    const res = await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: 'Busy Song', artists: ['Band'], plays: 3, preview: true });
    // Asked again: the match is remembered.
    await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT });
    expect(itunes.calls.filter((u) => u.includes('/search'))).toHaveLength(1);

    const audio = await request(app).get('/api/v1/music/previews/audio').query({ song_key: res.body.songKey });
    expect(audio.status).toBe(200);
    expect(audio.headers['content-type']).toContain('audio/');
    expect(audio.headers['cache-control']).toContain('private');
    // In parts, too, so that a browser can start in the middle of it.
    const part = await request(app).get('/api/v1/music/previews/audio').query({ song_key: res.body.songKey }).set('Range', 'bytes=1-1').buffer(true);
    const whole = Number(audio.headers['content-length']);
    expect(part.status).toBe(206);
    expect(part.headers['content-range']).toBe(`bytes 1-1/${whole}`);
    expect(part.headers['content-length']).toBe('1');
    expect((await request(app).get('/api/v1/music/previews/audio').query({ song_key: res.body.songKey }).set('Range', `bytes=${whole}-`)).status).toBe(416);
  });

  it('says so when a week has no plays or its song has no preview, and keeps previews to their owner', async () => {
    expect((await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT })).body).toBeNull();
    await play('Nobody Knows', 'Band', '2026-03-03T12:00:00Z');
    const res = await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT });
    expect(res.body).toMatchObject({ title: 'Nobody Knows', preview: false });
    expect((await request(app).get('/api/v1/music/previews/audio').query({ song_key: res.body.songKey })).status).toBe(404);
    const other = await createTestUser('other');
    expect((await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT }).set('Cookie', other.cookie)).body).toBeNull();
  });

  it('refuses spans that are missing, backwards or longer than a month', async () => {
    expect((await request(app).get('/api/v1/music/top-song')).status).toBe(400);
    expect((await request(app).get('/api/v1/music/top-song').query({ from: NEXT, to: WEEK })).status).toBe(400);
    expect((await request(app).get('/api/v1/music/top-song').query({ from: '2026-01-01T00:00:00Z', to: NEXT })).status).toBe(400);
    // A month is fine.
    expect((await request(app).get('/api/v1/music/top-song').query({ from: '2026-02-08T00:00:00Z', to: NEXT })).status).toBe(200);
  });

  it('rations searches: past the limit, or once Apple refuses, the preview is still to look up (and not remembered as missing)', async () => {
    clearLookupQueue();
    await play('Busy Song', 'Band', '2026-03-03T12:00:00Z');
    // The minute's searches used up.
    while (itunesLookups.take());
    const held = await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT });
    expect(held.body).toMatchObject({ title: 'Busy Song', preview: false, previewPending: true });
    expect(itunes.calls).toHaveLength(0);
    expect((await query('SELECT * FROM music_previews')).rows).toHaveLength(0);

    // Apple refuses: still to look up, and searching pauses.
    clearLookupQueue();
    itunesLookups.reset();
    itunes.refuse = true;
    expect((await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT })).body.previewPending).toBe(true);
    expect(itunesLookups.take()).toBe(false);

    // Later, it's found.
    clearLookupQueue();
    itunesLookups.reset();
    itunes.refuse = false;
    const found = await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT });
    expect(found.body).toMatchObject({ preview: true, previewPending: false });
  });

  it('looks queued songs up by itself as searches come free, newest first', async () => {
    await play('Busy Song', 'Band', '2026-03-03T12:00:00Z');
    while (itunesLookups.take());
    expect((await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT })).body.previewPending).toBe(true);
    // A search comes free: the queue looks it up without being asked again.
    itunesLookups.reset();
    await new Promise((r) => setTimeout(r, 1500));
    expect(itunes.calls.filter((u) => u.includes('/search'))).toHaveLength(1);
    const found = await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT });
    expect(found.body).toMatchObject({ preview: true, previewPending: false });
    expect(itunes.calls.filter((u) => u.includes('/search'))).toHaveLength(1);
  });

  it("falls back to the next most-played song when the top one has no preview", async () => {
    for (const day of [2, 3, 4]) await play('Nobody Knows', 'Band', `2026-03-0${day}T12:00:00Z`);
    for (const day of [5, 6]) await play('Busy Song', 'Band', `2026-03-0${day}T12:00:00Z`);
    const res = await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT });
    expect(res.body).toMatchObject({ title: 'Busy Song', plays: 2, preview: true, previewPending: false });
  });

  it("plays the best song known to have a preview while a higher one's is still to look up", async () => {
    await play('Busy Song', 'Band', '2026-03-05T12:00:00Z');
    // Busy Song's preview is known already.
    await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT });
    for (const day of [2, 3, 4]) await play('Unheard Song', 'Band', `2026-03-0${day}T12:00:00Z`);
    while (itunesLookups.take());
    const res = await request(app).get('/api/v1/music/top-song').query({ from: WEEK, to: NEXT });
    expect(res.body).toMatchObject({ title: 'Busy Song', preview: true, previewPending: true });
  });
});
