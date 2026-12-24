import fs from 'fs';
import { gzipSync } from 'zlib';
import { ZipArchive } from 'archiver';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../../server/src/index';
import { query } from '../../../../server/src/db';
import { noteFilesDir } from '../../../notes/services/noteFiles';
import { allPlugins } from '../../../../server/src/plugins/registry';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';
import { activityHtml, sampleEntries, searchJson } from '../fixtures';

const app = createApp();
const BASE = '/api/v1/google-activity/search/import';

beforeAll(setupIntegrationDatabase);
afterAll(async () => {
  fs.rmSync(noteFilesDir(DEFAULT_USER_ID), { recursive: true, force: true });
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

/** A one-file .tgz. */
function makeTgz(name: string, content: string): Buffer {
  const data = Buffer.from(content);
  const header = Buffer.alloc(512);
  header.write(name, 0);
  header.write(data.length.toString(8).padStart(11, '0'), 124);
  header.write('0', 156);
  header.write('ustar', 257);
  return gzipSync(Buffer.concat([header, data, Buffer.alloc((512 - (data.length % 512)) % 512), Buffer.alloc(1024)]));
}

const JSON_TEXT = JSON.stringify(searchJson(), null, 2);
const takeoutZip = () =>
  makeZip({
    'x/Takeout/My Activity/Search/MyActivity.json': JSON_TEXT,
    'x/Takeout/My Activity/Flights/MyActivity.html': activityHtml(sampleEntries()),
    '__MACOSX/x/Takeout/My Activity/Search/._MyActivity.json': 'junk',
  });
const count = async () =>
  (await query(`SELECT COUNT(*)::int AS n FROM google_activity_entries WHERE product = 'search'`)).rows[0].n as number;

describe('Google Activity: Search history import', () => {
  beforeEach(async () => {
    await resetIntegrationDatabase();
    fs.rmSync(noteFilesDir(DEFAULT_USER_ID), { recursive: true, force: true });
  });

  it('previews, imports with the file kept, skips what it has, and survives a backup', async () => {
    const zip = await takeoutZip();
    const preview = await request(app).post(`${BASE}/preview`).attach('file', zip, 'takeout.zip');
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({
      files: ['x/Takeout/My Activity/Search/MyActivity.json'],
      time_label: null,
      total: 5,
      new_count: 5,
      counts: { searches: 3, visits: 2, ads: 1, places: 1, located: 1 },
    });
    expect(await count()).toBe(0);

    const run = await request(app).post(BASE).field('keep_archive', 'true').attach('file', zip, 'takeout.zip');
    expect(run.status).toBe(200);
    expect(run.body.imported).toEqual({ searches: 3, visits: 2 });
    const note = await request(app).get(`/api/v1/notes/checkins/${run.body.archive_note_id}`);
    expect(note.body.body).toContain('3 searches and 2 visited pages');
    expect(note.body.body).not.toContain('lighthouse');

    const again = await request(app).post(`${BASE}/preview`).attach('file', Buffer.from(JSON_TEXT), 'MyActivity.json');
    expect(again.body).toMatchObject({ new_count: 0, already_imported: 5 });
    expect((await request(app).post(BASE).attach('file', Buffer.from(JSON_TEXT), 'MyActivity.json')).status).toBe(400);

    const saved = async () =>
      (await query(`SELECT id, kind, title, url, occurred_at, timezone, details, source_ref FROM google_activity_entries ORDER BY occurred_at`)).rows;
    const before = await saved();
    expect(before[4]).toMatchObject({ kind: 'search', url: null, details: { query: 'lighthouse cafe', places: ['Lighthouse Cafe'] } });
    const backup = await request(app).get('/api/v1/backup/export').buffer(true).parse((res, cb) => {
      const parts: Buffer[] = [];
      res.on('data', (c: Buffer) => parts.push(c));
      res.on('end', () => cb(null, Buffer.concat(parts)));
    });
    await query('DELETE FROM google_activity_entries');
    const restored = await request(app).post('/api/v1/backup/import').attach('file', backup.body as Buffer, 'backup.zip');
    expect(restored.body.errors).toEqual([]);
    expect(await saved()).toEqual(before);
  });

  it('keeps searches off the timeline and out of every hook that shows or describes entries', async () => {
    const zip = await takeoutZip();
    await request(app).post(BASE).attach('file', zip, 'takeout.zip');
    const timeline = await request(app).get('/api/v1/timeline').query({ user_id: DEFAULT_USER_ID });
    expect(timeline.body.filter((r: { type: string }) => r.type === 'google_activity')).toEqual([]);

    const plugin = allPlugins().find((p) => p.id === 'google_activity')!.server;
    const { rows } = await query('SELECT array_agg(id) AS ids FROM google_activity_entries');
    expect((await query(plugin.resolveTimestamps!().sql, [rows[0].ids])).rows).toEqual([]);
    expect((await query(plugin.earliestDate!().sql, [DEFAULT_USER_ID])).rows[0].date).toBeNull();
    expect(await plugin.llm!.gather(DEFAULT_USER_ID, '2000-01-01', '2030-01-01')).toEqual([]);

    // Flights from the same zip still work beside them.
    const flights = await request(app).post('/api/v1/google-activity/import').attach('file', zip, 'takeout.zip');
    expect(flights.body.imported).toBe(5);
    const summary = await request(app).get('/api/v1/google-activity/summary');
    expect(summary.body.products).toEqual(expect.arrayContaining([
      expect.objectContaining({ product: 'search', searches: 3, visits: 2 }),
      expect.objectContaining({ product: 'flights', searches: 4, views: 1 }),
    ]));
  });

  it('reads a .tgz', async () => {
    const tgz = makeTgz('Takeout/My Activity/Search/MyActivity.json', JSON_TEXT);
    const run = await request(app).post(BASE).attach('file', tgz, 'takeout.tgz');
    expect(run.body.imported).toEqual({ searches: 3, visits: 2 });
  });

  it('turns bad uploads into 400s and writes nothing', async () => {
    const cases: [Buffer, string][] = [
      [Buffer.from('hello'), 'notes.txt'],
      [Buffer.from('not a zip'), 'takeout.zip'],
      [Buffer.from('not gzip'), 'takeout.tgz'],
      [Buffer.from(JSON_TEXT.slice(0, -30)), 'MyActivity.json'],
      [Buffer.from(activityHtml(sampleEntries())), 'MyActivity.html'],
    ];
    for (const [data, name] of cases) {
      const res = await request(app).post(BASE).field('keep_archive', 'true').attach('file', data, name);
      expect(res.status, name).toBe(400);
      expect(res.body.error).toBeTruthy();
    }
    expect((await request(app).post(`${BASE}/preview`)).status).toBe(400);
    expect(await count()).toBe(0);
    expect((await query('SELECT COUNT(*)::int AS n FROM note_checkins')).rows[0].n).toBe(0);
  });
});
