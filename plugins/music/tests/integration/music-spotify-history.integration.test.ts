import { ZipArchive } from 'archiver';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../../../server/src/index';
import { query } from '../../../../server/src/db';
import {
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';

function makeZip(files: Record<string, string>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const archive = new ZipArchive({ zlib: { level: 6 } });
    const parts: Buffer[] = [];
    archive.on('data', (c: Buffer) => parts.push(c));
    archive.on('end', () => resolve(Buffer.concat(parts)));
    archive.on('error', reject);
    for (const [name, content] of Object.entries(files)) archive.append(content, { name });
    archive.finalize().catch(reject);
  });
}

const stream = (ts: string, title: string, artist: string, ms: number, over: Record<string, unknown> = {}) => ({
  ts,
  ms_played: ms,
  master_metadata_track_name: title,
  master_metadata_album_artist_name: artist,
  master_metadata_album_album_name: `${title} (Album)`,
  spotify_track_uri: `spotify:track:${title.replace(/\W/g, '')}Id`,
  episode_name: null,
  incognito_mode: false,
  ...over,
});

const DIR = 'Spotify Extended Streaming History';

async function archive() {
  return makeZip({
    [`${DIR}/ReadMeFirst_ExtendedStreamingHistory.pdf`]: '%PDF-1.4',
    [`__MACOSX/${DIR}/._Streaming_History_Audio_2024.json`]: 'junk',
    [`${DIR}/Streaming_History_Audio_2024.json`]: JSON.stringify([
      stream('2024-05-01T12:03:00Z', 'Secret Crowds', 'Angels & Airwaves', 180_000), // started 12:00
      stream('2024-05-01T12:06:00Z', 'Breaking Away', 'Ratatat', 180_000), // started 12:03
      stream('2024-05-01T12:06:10Z', 'Skipped', 'Ratatat', 10_000),
      stream('2024-05-01T12:30:00Z', 'Private', 'Ratatat', 60_000, { incognito_mode: true }),
      { ...stream('2024-05-01T13:00:00Z', '', '', 900_000), master_metadata_track_name: null, master_metadata_album_artist_name: null, episode_name: 'Ep' },
    ]),
    [`${DIR}/Streaming_History_Video_2024.json`]: JSON.stringify([stream('2024-05-01T12:10:00Z', 'Video Song', 'Mister Kipley', 60_000)]),
  });
}

const post = (body: Buffer, name: string) => request(app).post('/api/v1/music/import/spotify').attach('file', body, name);

describe('Spotify streaming-history import', () => {
  beforeAll(async () => {
    await setupIntegrationDatabase();
  });
  beforeEach(async () => {
    await resetIntegrationDatabase();
  });
  afterAll(async () => {
    await teardownIntegrationDatabase();
  });

  it('imports the archive, skips plays already on file from another source, and is idempotent', async () => {
    // Already on file from Last.fm: same song, different case, started 40s later.
    const pushed = await request(app)
      .post('/api/v1/music/import/lastfm')
      .attach('file', Buffer.from(`uts,artist,album,track\n"${Date.parse('2024-05-01T12:03:40Z') / 1000}","Ratatat","","breaking away"`), 'l.csv');
    expect(pushed.body.inserted).toBe(1);

    const zip = await archive();
    const first = await post(zip, 'my_spotify_data.zip');
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ parsed: 4, inserted: 3, duplicates: 1, skipped: 0, short: 1, other: 1 });

    const rows = (await query(
      `SELECT title, artists, album, listened_for, source, played_at FROM music_scrobbles WHERE source = 'spotify' ORDER BY played_at`,
    )).rows;
    expect(rows.map((r: any) => r.title)).toEqual(['Secret Crowds', 'Video Song', 'Private']);
    expect(rows[0]).toMatchObject({ artists: ['Angels & Airwaves'], album: 'Secret Crowds (Album)', listened_for: 180 });
    expect(new Date(rows[0].played_at).toISOString()).toBe('2024-05-01T12:00:00.000Z');

    // Exact track links for "Open in Spotify".
    const links = (await query(`SELECT spotify_id FROM music_spotify_links WHERE kind = 'song' ORDER BY spotify_id`)).rows;
    expect(links.map((l: any) => l.spotify_id)).toContain('SecretCrowdsId');

    const again = await post(zip, 'my_spotify_data.zip');
    expect(again.body).toMatchObject({ inserted: 0, duplicates: 4 });
    expect((await query('SELECT 1 FROM music_scrobbles')).rowCount).toBe(4);
  });

  it('keeps two plays of a song from the same archive, even when close together', async () => {
    const json = JSON.stringify([
      stream('2024-05-01T12:01:00Z', 'Loop', 'Ratatat', 60_000),
      stream('2024-05-01T12:02:00Z', 'Loop', 'Ratatat', 60_000),
    ]);
    const res = await post(Buffer.from(json), 'Streaming_History_Audio_2024.json');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ inserted: 2 });
  });

  it('turns bad uploads into 400s and stores nothing', async () => {
    expect((await post(Buffer.from('not a zip'), 'x.zip')).status).toBe(400);
    const other = await post(await makeZip({ 'Userdata.json': '{}' }), 'x.zip');
    expect(other.status).toBe(400);
    expect(other.body.error).toMatch(/No Spotify streaming history/);
    expect((await post(Buffer.from('{'), 'endsong_0.json')).status).toBe(400);
    expect((await post(Buffer.from('x'), 'x.csv')).status).toBe(400);
    expect((await query('SELECT 1 FROM music_scrobbles')).rowCount).toBe(0);
  });
});
