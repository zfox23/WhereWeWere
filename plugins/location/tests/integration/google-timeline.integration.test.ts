import fs from 'fs';
import path from 'path';
import { ZipArchive } from 'archiver';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../../server/src/index';
import { config } from '../../../../server/src/config';
import { query } from '../../../../server/src/db';
import { clearPhotoFixCache } from '../../../../server/src/services/proximity';
import { loadTimezoneAnchors } from '../../../../server/src/services/timezoneAnchors';
import { noteFilesDir } from '../../../notes/services/noteFiles';
import { clearPlanCache } from '../../services/googleTimelineImport';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';
import { createTestUser, type TestUser } from '../../../../server/tests/helpers/auth';

const app = createApp();
const stageRoot = (userId: string) => path.join(config.dataDir, userId, 'imports');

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

/** Poll a job to its end. */
async function settle(jobId: string, cookie?: string): Promise<{ status: string; result: any; error: string | null }> {
  for (let i = 0; i < 200; i++) {
    let req = request(app).get(`/api/v1/jobs/${jobId}`);
    if (cookie) req = req.set('Cookie', cookie);
    const res = await req;
    expect(res.status).toBe(200);
    if (!['pending', 'running'].includes(res.body.status)) return res.body;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('job did not finish');
}

async function upload(buf: Buffer, filename: string, cookie?: string) {
  let req = request(app).post('/api/v1/import/google-timeline/uploads');
  if (cookie) req = req.set('Cookie', cookie);
  return req.attach('file', buf, filename);
}

async function preview(buf: Buffer, filename = 'takeout-20241209T130510Z-001.zip', cookie?: string) {
  const res = await upload(buf, filename, cookie);
  expect(res.status).toBe(202);
  const job = await settle(res.body.job_id, cookie);
  expect(job.error).toBeNull();
  expect(job.status).toBe('completed');
  return job.result;
}

async function runImport(uploadId: string, body: Record<string, unknown>, cookie?: string) {
  let req = request(app).post(`/api/v1/import/google-timeline/uploads/${uploadId}/import`);
  if (cookie) req = req.set('Cookie', cookie);
  const res = await req.send(body);
  expect(res.status).toBe(202);
  const job = await settle(res.body.job_id, cookie);
  expect(job.error).toBeNull();
  return job.result;
}

const e7 = (x: number) => Math.round(x * 1e7);
const DIR = 'Takeout/Location History (Timeline)';

/** A Takeout export: raw records plus one month of semantic history. */
function takeoutFiles(): Record<string, string> {
  const records = {
    locations: [
      { latitudeE7: e7(40.7730261), longitudeE7: e7(-73.9181363), accuracy: 20, timestamp: '2024-10-01T08:00:00.000Z' },
      { latitudeE7: e7(40.7730261), longitudeE7: e7(-73.9181363), accuracy: 20, timestamp: '2024-10-01T08:01:00.000Z' }, // thinned
      { latitudeE7: e7(40.7730261), longitudeE7: e7(-73.9181363), accuracy: 20, timestamp: '2024-10-01T08:10:00.000Z' },
      { latitudeE7: e7(40.78), longitudeE7: e7(-73.92), accuracy: 2500, timestamp: '2024-10-01T08:20:00.000Z' }, // inaccurate
    ],
  };
  const pv = (name: string | null, placeId: string, lat: number, lng: number, start: string, end: string, semanticType?: string) => ({
    placeVisit: {
      location: { latitudeE7: e7(lat), longitudeE7: e7(lng), placeId, address: '28-01 24th Ave, Queens, NY 11102, USA', ...(name ? { name } : {}), ...(semanticType ? { semanticType } : {}) },
      duration: { startTimestamp: start, endTimestamp: end },
    },
  });
  const semantic = {
    timelineObjects: [
      pv(null, 'HOMEID', 40.7728766, -73.9181595, '2024-10-01T09:10:41.268Z', '2024-10-01T20:02:22Z', 'TYPE_HOME'),
      pv('Mighty Oak Roasters', 'OAKID', 40.7735087, -73.9168858, '2024-10-02T13:00:00Z', '2024-10-02T14:00:00Z'),
      pv('Brand New Bar', 'BARID', 40.7600, -73.9500, '2024-10-02T22:00:00Z', '2024-10-02T23:30:00Z'),
      pv('Overlapping Deli', 'DELIID', 40.7741720, -73.9176905, '2024-10-03T12:00:00Z', '2024-10-03T12:40:00Z'),
      {
        activitySegment: {
          startLocation: { latitudeE7: e7(40.77328), longitudeE7: e7(-73.91722) },
          endLocation: { latitudeE7: e7(40.77333), longitudeE7: e7(-73.91733) },
          duration: { startTimestamp: '2024-10-01T20:02:22Z', endTimestamp: '2024-10-01T20:48:36.874Z' },
          activityType: 'WALKING',
          waypointPath: { waypoints: [{ latE7: 1, lngE7: 1 }] },
          simplifiedRawPath: { points: [{ latE7: e7(40.7823486), lngE7: e7(-73.9195938), accuracyMeters: 39, timestamp: '2024-10-01T20:23:50Z' }] },
        },
      },
    ],
  };
  return {
    [`${DIR}/Records.json`]: JSON.stringify(records, null, 2),
    [`${DIR}/Semantic Location History/2024/2024_OCTOBER.json`]: JSON.stringify(semantic, null, 2),
    [`${DIR}/Settings.json`]: JSON.stringify({ timelineEnabled: true }),
    [`${DIR}/Tombstones.csv`]: 'Delete Request Time (UTC)\n',
    [`__MACOSX/${DIR}/._Records.json`]: 'junk',
    [`${DIR}/.DS_Store`]: 'junk',
  };
}

async function venue(name: string, lat: number, lng: number, googlePlaceId: string | null = null): Promise<string> {
  const r = await query(`INSERT INTO venues (name, latitude, longitude, google_place_id) VALUES ($1, $2, $3, $4) RETURNING id`, [name, lat, lng, googlePlaceId]);
  return r.rows[0].id;
}

async function historyCounts(userId: string) {
  const r = await query(
    `SELECT COUNT(*) FILTER (WHERE kind = 'point')::int AS points, COUNT(*) FILTER (WHERE kind = 'visit')::int AS visits
     FROM location_history WHERE user_id = $1`,
    [userId],
  );
  return r.rows[0] as { points: number; visits: number };
}

const users = new Set<string>();
async function makeUser(name: string): Promise<TestUser> {
  const u = await createTestUser(name);
  users.add(u.id);
  return u;
}

beforeAll(setupIntegrationDatabase);
afterAll(async () => {
  for (const id of [DEFAULT_USER_ID, ...users]) {
    fs.rmSync(noteFilesDir(id), { recursive: true, force: true });
    fs.rmSync(stageRoot(id), { recursive: true, force: true });
  }
  await teardownIntegrationDatabase();
});

describe('Google Timeline import', () => {
  beforeEach(async () => {
    await resetIntegrationDatabase();
    clearPlanCache();
    fs.rmSync(stageRoot(DEFAULT_USER_ID), { recursive: true, force: true });
    fs.rmSync(noteFilesDir(DEFAULT_USER_ID), { recursive: true, force: true });
  });

  it('previews, imports history and chosen check-ins, keeps the export, and recognizes it all next time', async () => {
    const oak = await venue('Mighty Oak Roasters', 40.7735, -73.9169);
    const deli = await venue('Othello Deli', 40.77417, -73.91769);
    await query(`INSERT INTO checkins (user_id, venue_id, checked_in_at, checkin_timezone) VALUES ($1, $2, '2024-10-03T12:05:00Z', 'America/New_York')`, [DEFAULT_USER_ID, deli]);
    const zip = await makeZip(takeoutFiles());

    const p = await preview(zip);
    expect(p.formats).toEqual(['takeout-records', 'takeout-semantic']);
    expect(p.files.map((f: { path: string }) => f.path)).toEqual([
      `${DIR}/Records.json`,
      `${DIR}/Semantic Location History/2024/2024_OCTOBER.json`,
    ]);
    expect(p.other_files).toEqual([`${DIR}/Settings.json`, `${DIR}/Tombstones.csv`]);
    expect(p.export_date).toBe('2024-12-09');
    expect(p.raw_points).toBe(4 + 3);
    expect(p.inaccurate_points).toBe(1);
    expect(p.kept_points).toBe(5);
    expect(p.visits).toBe(4);
    expect(p.trips).toEqual({ WALKING: 1 });
    expect(p.visits_home_work).toBe(1);
    expect(p.existing_history).toBe(0);
    expect(p.existing_archive_note_id).toBeNull();
    expect(p.rows.map((r: any) => [r.index, r.name, r.venue?.id ?? null, r.duplicate, r.selected_default, r.timezone])).toEqual([
      [0, 'Mighty Oak Roasters', oak, null, true, 'America/New_York'],
      [1, 'Brand New Bar', null, null, false, 'America/New_York'],
      // A different name than the venue there: no match, but your check-in at the deli overlaps it.
      [2, 'Overlapping Deli', null, 'overlap', false, 'America/New_York'],
    ]);
    expect(p.rows[1].local_date).toBe('2024-10-02');

    // The overlapping visit is refused even when asked for.
    const result = await runImport(p.upload.id, { selected: [0, 1, 2], keep_archive: true, timezone: 'America/New_York' });
    expect(result).toMatchObject({
      history_points_added: 5,
      history_visits_added: 4,
      history_already_there: 0,
      checkins_imported: 2,
      venues_created: 1,
    });
    expect(await historyCounts(DEFAULT_USER_ID)).toEqual({ points: 5, visits: 4 });

    const checkins = await query(
      `SELECT v.name, v.google_place_id, v.address, c.checked_in_at, c.checkin_timezone
       FROM checkins c JOIN venues v ON v.id = c.venue_id WHERE c.user_id = $1 ORDER BY c.checked_in_at`,
      [DEFAULT_USER_ID],
    );
    expect(checkins.rows.map((r: any) => [r.name, r.google_place_id, r.checkin_timezone])).toEqual([
      ['Mighty Oak Roasters', 'OAKID', 'America/New_York'],
      ['Brand New Bar', 'BARID', 'America/New_York'],
      ['Othello Deli', null, 'America/New_York'],
    ]);
    expect(checkins.rows[1].address).toBe('28-01 24th Ave');

    // The archive note, with the zip attached and a summary.
    const note = await query(`SELECT id, title, body, source FROM note_checkins WHERE id = $1`, [result.archive_note_id]);
    expect(note.rows[0]).toMatchObject({ title: 'Google Timeline data export (2024-12-09)', source: 'import' });
    expect(note.rows[0].body).toContain('2 place visits as location check-ins');
    expect(note.rows[0].body).toContain('Other files: Settings.json, Tombstones.csv.');
    const files = await query(`SELECT filename, mime, bytes::int AS bytes FROM note_files WHERE note_id = $1`, [result.archive_note_id]);
    expect(files.rows).toEqual([{ filename: 'takeout-20241209T130510Z-001.zip', mime: 'application/zip', bytes: zip.length }]);
    // The staged upload is gone.
    expect(fs.readdirSync(path.join(stageRoot(DEFAULT_USER_ID), 'google-timeline'))).toEqual([]);

    // The history now anchors time zones.
    const anchors = await loadTimezoneAnchors(DEFAULT_USER_ID);
    expect(anchors.some((a) => a.at === Date.parse('2024-10-01T08:00:00Z') && a.timezone === 'America/New_York')).toBe(true);

    // The same export again: everything recognized, nothing doubled.
    clearPlanCache();
    const again = await preview(zip);
    expect(again.existing_history).toBe(9);
    expect(again.existing_archive_note_id).toBe(result.archive_note_id);
    expect(again.rows.map((r: any) => [r.name, r.duplicate, r.selected_default])).toEqual([
      ['Mighty Oak Roasters', 'imported', false],
      ['Brand New Bar', 'imported', false],
      ['Overlapping Deli', 'overlap', false],
    ]);
    const second = await runImport(again.upload.id, { selected: [0, 1], keep_archive: false });
    expect(second).toMatchObject({ history_points_added: 0, history_visits_added: 0, history_already_there: 9, checkins_imported: 0, archive_note_id: null });
    expect(await historyCounts(DEFAULT_USER_ID)).toEqual({ points: 5, visits: 4 });

    const summary = await request(app).get('/api/v1/location-history');
    expect(summary.body).toMatchObject({ points: 5, visits: 4, first: '2024-10-01T08:00:00.000Z', last: '2024-10-03T12:40:00.000Z' });
  });

  it('reads the on-device export (.json), matching visits to venues by Google place id', async () => {
    const oak = await venue('Mighty Oak Roasters', 40.7735, -73.9169, 'OAKID');
    const timeline = {
      semanticSegments: [
        {
          startTime: '2025-05-01T09:00:00.000-04:00',
          endTime: '2025-05-01T10:00:00.000-04:00',
          visit: { topCandidate: { placeId: 'OAKID', semanticType: 'UNKNOWN', placeLocation: { latLng: '40.7735087°, -73.9168858°' } } },
        },
        {
          startTime: '2025-05-01T11:00:00.000-04:00',
          endTime: '2025-05-01T12:00:00.000-04:00',
          visit: { topCandidate: { placeId: 'UNKNOWNID', semanticType: 'UNKNOWN', placeLocation: { latLng: '40.70°, -73.95°' } } },
        },
        { startTime: '2025-05-01T10:00:00.000-04:00', endTime: '2025-05-01T10:30:00.000-04:00', timelinePath: [{ point: '40.75°, -73.93°', time: '2025-05-01T10:15:00.000-04:00' }] },
      ],
      rawSignals: [{ position: { LatLng: '40.7735°, -73.9169°', accuracyMeters: 10, timestamp: '2025-05-01T09:30:00.000-04:00' } }],
      userLocationProfile: { frequentPlaces: [{ placeId: 'OAKID' }] },
    };
    const p = await preview(Buffer.from(JSON.stringify(timeline)), 'Timeline.json');
    expect(p.formats).toEqual(['device-android']);
    expect(p.visits_unnamed).toBe(1);
    expect(p.rows.map((r: any) => [r.name, r.venue?.id, r.selected_default])).toEqual([['Mighty Oak Roasters', oak, true]]);
    const result = await runImport(p.upload.id, { selected: [0], keep_archive: true });
    expect(result).toMatchObject({ checkins_imported: 1, venues_created: 0, history_points_added: 2, history_visits_added: 2 });
    const file = await query(`SELECT mime FROM note_files WHERE note_id = $1`, [result.archive_note_id]);
    expect(file.rows[0].mime).toBe('application/json');
  });

  it('refuses what is not a Google Timeline export, and writes nothing', async () => {
    const txt = await upload(Buffer.from('hello'), 'notes.txt');
    expect(txt.status).toBe(400);

    const broken = await upload(Buffer.from('PK not really a zip'), 'export.zip');
    expect(broken.status).toBe(202);
    const brokenJob = await settle(broken.body.job_id);
    expect(brokenJob.status).toBe('failed');
    expect(brokenJob.error).toMatch(/readable \.zip/);

    const other = await upload(await makeZip({ 'Takeout/Fit/stuff.json': '{"x": []}', 'Takeout/index.html': '<p>' }), 'takeout.zip');
    const otherJob = await settle(other.body.job_id);
    expect(otherJob.status).toBe('failed');
    expect(otherJob.error).toMatch(/doesn’t look like a Google Timeline export/);

    const empty = await upload(await makeZip({ [`${DIR}/Records.json`]: '{"locations": []}' }), 'takeout.zip');
    expect((await settle(empty.body.job_id)).error).toMatch(/no locations/);

    expect(await historyCounts(DEFAULT_USER_ID)).toEqual({ points: 0, visits: 0 });
    expect((await query('SELECT COUNT(*)::int AS n FROM note_checkins')).rows[0].n).toBe(0);

    // A stale upload id, and an internal job through the generic endpoint.
    const gone = await request(app).post('/api/v1/import/google-timeline/uploads/00000000-0000-4000-8000-000000000000/import').send({});
    expect(gone.status).toBe(404);
    const internal = await request(app).post('/api/v1/jobs').send({ type: 'google-timeline-scan' });
    expect(internal.status).toBe(400);
  });

  it('keeps uploads private to their owner', async () => {
    const other = await makeUser('timeline-other');
    const p = await preview(await makeZip(takeoutFiles()));
    const res = await request(app).post(`/api/v1/import/google-timeline/uploads/${p.upload.id}/import`).set('Cookie', other.cookie).send({});
    expect(res.status).toBe(404);
  });

  it('round-trips the history through a backup, and start-over deletes it', async () => {
    const p = await preview(await makeZip(takeoutFiles()));
    await runImport(p.upload.id, { selected: [], keep_archive: false });
    const before = await query(`SELECT kind, recorded_at, until, latitude, longitude, accuracy_m, timezone, source FROM location_history ORDER BY recorded_at, kind`);

    const backup = (await binary(request(app).get('/api/v1/backup/export'))).body as Buffer;
    const del = await request(app).delete('/api/v1/location-history');
    expect(del.body.deleted).toBe(9);
    const restored = await request(app).post('/api/v1/backup/import').attach('file', backup, 'backup.zip');
    expect(restored.status).toBe(200);
    expect(restored.body.errors).toEqual([]);
    const after = await query(`SELECT kind, recorded_at, until, latitude, longitude, accuracy_m, timezone, source FROM location_history ORDER BY recorded_at, kind`);
    expect(after.rows).toEqual(before.rows);

    // Restoring again changes nothing.
    await request(app).post('/api/v1/backup/import').attach('file', backup, 'backup.zip');
    expect(await historyCounts(DEFAULT_USER_ID)).toEqual({ points: 5, visits: 4 });
  });

  it('summarizes history per source, and deletes one source without touching the rest', async () => {
    const p = await preview(await makeZip(takeoutFiles()));
    await runImport(p.upload.id, { selected: [], keep_archive: false });
    // A row from some other (future) source.
    await query(
      `INSERT INTO location_history (user_id, kind, recorded_at, latitude, longitude, source)
       VALUES ($1, 'point', '2023-03-03T12:00:00Z', 51.5, -0.12, 'gpx')`,
      [DEFAULT_USER_ID],
    );
    const bySource = await query(
      `SELECT source, COUNT(*) FILTER (WHERE kind = 'point')::int AS points, COUNT(*) FILTER (WHERE kind = 'visit')::int AS visits
       FROM location_history GROUP BY source`,
    );
    expect(bySource.rows.length).toBeGreaterThan(1);

    const summary = (await request(app).get('/api/v1/location-history')).body;
    expect(summary).toMatchObject({ points: 6, visits: 4, first: '2023-03-03T12:00:00.000Z' });
    expect(summary.sources.map((x: any) => ({ source: x.source, points: x.points, visits: x.visits })).sort((a: any, b: any) => a.source.localeCompare(b.source))).toEqual(
      bySource.rows.sort((a: any, b: any) => a.source.localeCompare(b.source)),
    );
    expect(summary.sources.find((x: any) => x.source === 'gpx')).toMatchObject({ first: '2023-03-03T12:00:00.000Z', last: '2023-03-03T12:00:00.000Z' });

    const del = await request(app).delete('/api/v1/location-history?source=gpx');
    expect(del.body.deleted).toBe(1);
    expect(await historyCounts(DEFAULT_USER_ID)).toEqual({ points: 5, visits: 4 });
    expect((await request(app).delete('/api/v1/location-history?source=nope')).body.deleted).toBe(0);
    expect((await request(app).delete('/api/v1/location-history?source=')).status).toBe(400);
    expect((await request(app).delete('/api/v1/location-history?source=a&source=b')).status).toBe(400);
    expect(await historyCounts(DEFAULT_USER_ID)).toEqual({ points: 5, visits: 4 });
  });
});

describe('Location history in proximity', () => {
  let bee: TestUser;
  beforeEach(async () => {
    await resetIntegrationDatabase();
    clearPlanCache();
    clearPhotoFixCache();
    bee = await makeUser('bee');
  });

  async function shareWithBee(body: Record<string, unknown>) {
    const res = await request(app).post('/api/v1/sharing/outgoing').send({ username: 'bee', ...body });
    expect(res.status).toBeLessThan(300);
  }

  it("counts someone's history toward being together only when they share it", async () => {
    // I was home (from my imported history) all afternoon; Bee checked in next door.
    await query(
      `INSERT INTO location_history (user_id, kind, recorded_at, until, latitude, longitude, source)
       VALUES ($1, 'visit', '2025-03-01T12:00:00Z', '2025-03-02T02:00:00Z', 51.5, -0.1, 'google-semantic')`,
      [DEFAULT_USER_ID],
    );
    const nextDoor = (await query(`INSERT INTO venues (name, latitude, longitude) VALUES ('Next door', 51.5005, -0.1) RETURNING id`)).rows[0].id;
    await query(`INSERT INTO checkins (user_id, venue_id, checked_in_at) VALUES ($1, $2, '2025-03-01T22:00:00Z')`, [bee.id, nextDoor]);
    const range = 'from=2025-03-01T00:00:00Z&to=2025-03-03T00:00:00Z';

    await shareWithBee({ checkin_types: ['mood'] });
    const without = await request(app).get(`/api/v1/sharing/proximity?b=${DEFAULT_USER_ID}&${range}`).set('Cookie', bee.cookie);
    expect(without.body.sources.b).toEqual({ checkins: false, photos: false, history: false });
    expect(without.body.together).toEqual([]);

    await shareWithBee({ checkin_types: ['mood'], share_location_history: true });
    const withHistory = await request(app).get(`/api/v1/sharing/proximity?b=${DEFAULT_USER_ID}&${range}`).set('Cookie', bee.cookie);
    expect(withHistory.body.sources.b).toEqual({ checkins: false, photos: false, history: true });
    expect(withHistory.body.stats.b.history).toBe(1);
    expect(withHistory.body.together).toHaveLength(1);
    // Distances only: no coordinates leave the server.
    expect(JSON.stringify(withHistory.body)).not.toContain('51.5');

    const together = await request(app).get(`/api/v1/sharing/together?${range}`).set('Cookie', bee.cookie);
    expect(together.body.people[0]).toMatchObject({ comparable: true, span_count: 1 });

    const listed = await request(app).get('/api/v1/sharing');
    expect(listed.body.outgoing[0]).toMatchObject({ share_location_history: true });
  });
});
