import fs from 'fs';
import { ZipArchive } from 'archiver';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../../../server/src/index';
import { query } from '../../../../server/src/db';
import { noteFilesDir } from '../../../notes/services/noteFiles';
import { clearPhotoFixCache } from '../../../../server/src/services/proximity';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';
import { createTestUser } from '../../../../server/tests/helpers/auth';
import { activityHtml, sampleEntries } from '../fixtures';

const app = createApp();
const createdUserIds = new Set<string>();

beforeAll(setupIntegrationDatabase);
afterAll(async () => {
  for (const id of [DEFAULT_USER_ID, ...createdUserIds]) fs.rmSync(noteFilesDir(id), { recursive: true, force: true });
  await teardownIntegrationDatabase();
});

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

function binary(req: request.Test): Promise<request.Response> {
  return req.buffer(true).parse((res, cb) => {
    const parts: Buffer[] = [];
    res.on('data', (c: Buffer) => parts.push(c));
    res.on('end', () => cb(null, Buffer.concat(parts)));
  });
}

const HTML = activityHtml(sampleEntries());
const exportZip = () =>
  makeZip({
    'takeout-20260302/Takeout/My Activity/Flights/MyActivity.html': HTML,
    '__MACOSX/takeout-20260302/Takeout/My Activity/Flights/._MyActivity.html': 'junk',
    'takeout-20260302/Takeout/archive_browser.html': '<html></html>',
  });

const count = async () => (await query('SELECT COUNT(*)::int AS n FROM google_activity_entries')).rows[0].n as number;

describe('Google Activity: Flights import', () => {
  beforeEach(async () => {
    await resetIntegrationDatabase();
    fs.rmSync(noteFilesDir(DEFAULT_USER_ID), { recursive: true, force: true });
  });

  it('previews, imports, skips what it has, shows searches on the timeline, and survives a backup', async () => {
    const zip = await exportZip();
    const preview = await request(app).post('/api/v1/google-activity/import/preview').attach('file', zip, 'takeout.zip');
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({
      files: ['takeout-20260302/Takeout/My Activity/Flights/MyActivity.html'],
      time_label: 'EST',
      export_timezone: 'America/New_York',
      total: 5,
      selected: 5,
      counts: { searches: 4, views: 1 },
      duplicate_count: 0,
    });
    expect(preview.body.rows[0]).toMatchObject({ checked_in_at: '2019-08-15T02:02:00.000Z', local_date: '2019-08-14' });

    // Untick the first; keep the export as a note.
    const run = await request(app)
      .post('/api/v1/google-activity/import')
      .field('export_timezone', 'America/New_York')
      .field('selected', JSON.stringify([1, 2, 3, 4]))
      .field('keep_archive', 'true')
      .attach('file', zip, 'takeout.zip');
    expect(run.status).toBe(200);
    expect(run.body).toMatchObject({ imported: 4, skipped: 1 });
    expect(run.body.archive_note_id).toBeTruthy();
    const note = await request(app).get(`/api/v1/notes/checkins/${run.body.archive_note_id}`);
    expect(note.body.title).toMatch(/^Google Flights activity export \(\d{4}-\d{2}-\d{2}\)$/);
    expect(note.body.files[0]).toMatchObject({ filename: 'takeout.zip', mime: 'application/zip' });

    // Re-preview: the four are known, the unticked one is still new.
    const again = await request(app).post('/api/v1/google-activity/import/preview').attach('file', zip, 'takeout.zip');
    expect(again.body.duplicate_count).toBe(4);
    expect(again.body.selected).toBe(1);
    expect(again.body.existing_archive_note_id).toBe(run.body.archive_note_id);

    // Searches show on the timeline; viewed flights don't.
    const timeline = await request(app).get('/api/v1/timeline').query({ user_id: DEFAULT_USER_ID });
    const rows = timeline.body.filter((r: { type: string }) => r.type === 'google_activity');
    expect(rows).toHaveLength(3);
    expect(rows.map((r: { data: { summary: string } }) => r.data.summary).sort()).toEqual([
      'BOS → SFO · Feb 2, 2020',
      'SFO → LIS → MAD → SFO · Jun 10 – Jun 18, 2020',
      'San Francisco → LIS · Jun 10 – Jun 18, 2020',
    ]);

    const summary = await request(app).get('/api/v1/google-activity/summary');
    expect(summary.body.products).toEqual([
      expect.objectContaining({ product: 'flights', searches: 3, views: 1 }),
    ]);

    // The toy's words are a plugin setting, validated.
    const bad = await request(app).put('/api/v1/plugins/google_activity/settings').send({ flights_toy: { prose: { intro: 5 } } });
    expect(bad.status).toBe(400);
    const saved = await request(app)
      .put('/api/v1/plugins/google_activity/settings')
      .send({ flights_toy: { prose: { intro: 'I looked for {searches} flights.' }, home_route: null } });
    expect(saved.status).toBe(200);

    // Backup round-trip: wipe, restore, same rows and prose.
    const backup = await binary(request(app).get('/api/v1/backup/export'));
    expect(backup.status).toBe(200);
    await query('DELETE FROM google_activity_entries');
    await query(`DELETE FROM plugin_settings WHERE plugin_id = 'google_activity'`);
    const restored = await request(app).post('/api/v1/backup/import').attach('file', backup.body as Buffer, 'backup.zip');
    expect(restored.status).toBe(200);
    expect(restored.body.errors).toEqual([]);
    expect(await count()).toBe(4);
    const settings = await request(app).get('/api/v1/plugins/google_activity/settings');
    expect(settings.body.flights_toy.prose.intro).toBe('I looked for {searches} flights.');
    // Restoring twice doesn't double up.
    await request(app).post('/api/v1/backup/import').attach('file', backup.body as Buffer, 'backup.zip');
    expect(await count()).toBe(4);
  });

  it('serves entries to their owner only, and deletes them', async () => {
    await request(app).post('/api/v1/google-activity/import').attach('file', Buffer.from(HTML), 'MyActivity.html');
    const { rows } = await query(`SELECT id FROM google_activity_entries WHERE kind = 'search' ORDER BY occurred_at LIMIT 1`);
    const id = rows[0].id as string;
    const entry = await request(app).get(`/api/v1/google-activity/entries/${id}`);
    expect(entry.status).toBe(200);
    expect(entry.body.details.legs).toHaveLength(2);

    const other = await createTestUser('other');
    createdUserIds.add(other.id);
    expect((await request(app).get(`/api/v1/google-activity/entries/${id}`).set('Cookie', other.cookie)).status).toBe(404);
    expect((await request(app).delete(`/api/v1/google-activity/entries/${id}`).set('Cookie', other.cookie)).status).toBe(404);

    expect((await request(app).delete(`/api/v1/google-activity/entries/${id}`)).status).toBe(204);
    expect(await count()).toBe(4);
  });

  it("draws the toy's model", async () => {
    await request(app).post('/api/v1/google-activity/import').attach('file', Buffer.from(HTML), 'MyActivity.html');
    const res = await request(app).get('/api/v1/google-activity/flights');
    expect(res.status).toBe(200);
    expect(res.body.views).toBe(1);
    expect(res.body.model.stats).toMatchObject({ searches: 4, days: 3 });
    // San Francisco (a /m/ id) is placed by its airport, without a geocoder.
    const labels = res.body.model.places.map((p: { label: string }) => p.label).sort();
    expect(labels).toEqual(['Boston', 'Lisbon', 'Madrid', 'San Francisco']);
    const trips = await request(app).get('/api/v1/google-activity/flights/trips');
    expect(trips.status).toBe(200);
    expect(trips.body.trips).toEqual([]);
  });

  describe('trips are worked out from my data only', () => {
    afterEach(() => vi.unstubAllGlobals());

    /** Immich with one photo in Lisbon during the searched trip, owned by `owner`. */
    async function immichWithLisbonPhoto(owner: string) {
      await query(
        `INSERT INTO user_settings (user_id, immich_url, immich_api_key) VALUES ($1, 'http://my-immich', 'k')
         ON CONFLICT (user_id) DO UPDATE SET immich_url = EXCLUDED.immich_url, immich_api_key = EXCLUDED.immich_api_key`,
        [DEFAULT_USER_ID],
      );
      clearPhotoFixCache();
      vi.stubGlobal('fetch', vi.fn(async (url: string) => {
        if (String(url).endsWith('/api/users/me')) return new Response(JSON.stringify({ id: 'me' }), { status: 200 });
        const items = [
          {
            id: '11111111-1111-4111-8111-111111111111',
            ownerId: owner,
            thumbhash: null,
            originalFileName: 'x.jpg',
            localDateTime: '2020-06-12T12:00:00.000Z',
            fileCreatedAt: '2020-06-12T12:00:00.000Z',
            exifInfo: { latitude: 38.72, longitude: -9.14, dateTimeOriginal: '2020-06-12T12:00:00.000Z' },
          },
        ];
        return new Response(JSON.stringify({ assets: { items, nextPage: null } }), { status: 200 });
      }));
    }

    async function lisbonTrips(): Promise<number> {
      const res = await request(app).get('/api/v1/google-activity/flights/trips?refresh=1');
      expect(res.status).toBe(200);
      const model = (await request(app).get('/api/v1/google-activity/flights')).body.model;
      const lisbon = model.places.find((p: { label: string }) => p.label === 'Lisbon').id;
      return res.body.trips.filter((t: { dest: string }) => t.dest === lisbon).length;
    }

    beforeEach(async () => {
      await request(app).post('/api/v1/google-activity/import').attach('file', Buffer.from(HTML), 'MyActivity.html');
    });

    it('counts my own photos', async () => {
      await immichWithLisbonPhoto('me');
      expect(await lisbonTrips()).toBe(1);
    });

    it("ignores an Immich partner's photos", async () => {
      await immichWithLisbonPhoto('partner');
      expect(await lisbonTrips()).toBe(0);
    });

    it("ignores a sharer's check-ins and calendar", async () => {
      const sharer = await createTestUser('sharer');
      createdUserIds.add(sharer.id);
      // The sharer shares everything with me, and was in Lisbon during my searched trip.
      await query(
        `INSERT INTO shares (owner_id, grantee_id, all_types, checkin_types, share_immich, show_checkins, show_photos, share_location_history)
         VALUES ($1, $2, true, '{}', true, true, true, true)`,
        [sharer.id, DEFAULT_USER_ID],
      );
      const inLisbon = (userId: string) =>
        query(
          `INSERT INTO location_history (user_id, kind, recorded_at, latitude, longitude, source)
           VALUES ($1, 'point', '2020-06-12T12:00:00Z', 38.72, -9.14, 'test')`,
          [userId],
        );
      await inLisbon(sharer.id);
      expect(await lisbonTrips()).toBe(0);
      // The same row, mine, does count.
      await inLisbon(DEFAULT_USER_ID);
      expect(await lisbonTrips()).toBe(1);
    });
  });

  it('turns bad uploads into 400s and writes nothing', async () => {
    const cases: [Buffer, string][] = [
      [Buffer.from('hello'), 'notes.txt'],
      [Buffer.from('not a zip'), 'takeout.zip'],
      [Buffer.from('not gzip'), 'takeout.tgz'],
      [await makeZip({ 'Takeout/My Activity/Search/MyActivity.html': activityHtml([{ title: 'Searched for weather', time: 'Jan 1, 2020, 1:00:00 PM EST', product: 'Search' }]) }), 'takeout.zip'],
    ];
    for (const [data, name] of cases) {
      const res = await request(app).post('/api/v1/google-activity/import').field('keep_archive', 'true').attach('file', data, name);
      expect(res.status, name).toBe(400);
      expect(res.body.error).toBeTruthy();
    }
    const noFile = await request(app).post('/api/v1/google-activity/import/preview');
    expect(noFile.status).toBe(400);
    const badZone = await request(app).post('/api/v1/google-activity/import/preview').field('export_timezone', 'Mars/Olympus').attach('file', Buffer.from(HTML), 'MyActivity.html');
    expect(badZone.status).toBe(400);
    expect(await count()).toBe(0);
    expect((await query(`SELECT COUNT(*)::int AS n FROM note_checkins`)).rows[0].n).toBe(0);
  });
});
