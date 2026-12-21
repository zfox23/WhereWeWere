import request from 'supertest';
import { describe, expect, beforeAll, beforeEach, afterAll, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import { createApp } from '../../../../server/src/index';
import { query, pool } from '../../../../server/src/db';
import { config } from '../../../../server/src/config';
import {
  extractBackupZip,
  listBackupPluginFiles,
  readBackupJsonFile,
  removeBackupTempDir,
  zipDirectory,
} from '../../../../server/src/services/backupArchive';
import { NO_ACTIVITY_TYPE } from '../../constants';
import {
  gpsTracksDir,
  storedTrackPath,
  deleteStoredTrack,
} from '../../services/trackFiles';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';
import {
  exportPluginData,
  exportPluginFiles,
  importPluginData,
  deletePluginData,
} from '../../../../server/src/plugins/backup';
import { createTestUser, type TestUser } from '../../../../server/tests/helpers/auth';

const BASE_MS = 1_700_000_000_000;
const POINT_COUNT = 10;

/** The backup fallback name for the synthetic trim-test track (UTC). */
const TRIM_TEST_FALLBACK_NAME = '2023-11-14_22-13-20_Trim Test.gpx';

/**
 * Insert a synthetic track with `POINT_COUNT` points, one second apart and
 * moving ~14.2 m/s in a straight line (fast, but below the 30 m/s GPS-jump
 * threshold).
 */
async function insertTrimTestTrack(opts: { withPoints?: boolean } = {}): Promise<string> {
  const coordinates: [number, number][] = [];
  const points: { t: number; ele: number; hr: number }[] = [];
  for (let i = 0; i < POINT_COUNT; i++) {
    coordinates.push([-122.5 + i * 0.0001, 37.8 + i * 0.0001]);
    points.push({ t: BASE_MS + i * 1000, ele: 10 + i, hr: 100 + i });
  }
  const wkt =
    'LINESTRING(' + coordinates.map(([lon, lat]) => `${lon} ${lat}`).join(', ') + ')';

  const result = await query(
    `INSERT INTO tracks (
       user_id, name, activity_type, timezone, started_at, ended_at,
       distance_m, elapsed_time_s, moving_time_s, elevation_gain_m,
       avg_speed_mps, max_speed_mps, avg_hr, max_hr, point_count, path, points
     )
     VALUES (
       $1, 'Trim Test', 'Cycling', 'UTC', $2, $3,
       128, 9, 9, 9, 14.18, 14.18, 105, 109, 10,
       ST_SetSRID(ST_GeomFromText($4), 4326), $5::jsonb
     )
     RETURNING id`,
    [
      DEFAULT_USER_ID,
      new Date(BASE_MS).toISOString(),
      new Date(BASE_MS + (POINT_COUNT - 1) * 1000).toISOString(),
      wkt,
      opts.withPoints === false ? null : JSON.stringify(points),
    ]
  );
  return result.rows[0].id as string;
}

/** A minimal valid GPX: 3 points, ~300 m, with times (no name/type, so the
 *  route derives them from the filename). */
const GPX_FILE = `<?xml version="1.0"?>
<gpx version="1.1" creator="test">
  <trk>
    <trkseg>
      <trkpt lat="37.80000000" lon="-122.50000000"><ele>10.5</ele><time>2024-01-01T10:00:00Z</time></trkpt>
      <trkpt lat="37.80100000" lon="-122.50000000"><ele>20</ele><time>2024-01-01T10:00:03Z</time></trkpt>
      <trkpt lat="37.80200000" lon="-122.50000000"><time>2024-01-01T10:00:07Z</time></trkpt>
    </trkseg>
  </trk>
</gpx>`;

describe('Tracks plugin API', () => {
  beforeAll(async () => {
    await setupIntegrationDatabase();
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await teardownIntegrationDatabase();
  });

  const app = createApp();

  describe('manifest', () => {
    it('is registered with its filter params and fields', async () => {
      const res = await request(app).get('/api/v1/plugins/tracks');
      expect(res.status).toBe(200);
      expect(res.body.id).toBe('tracks');
      expect(res.body.filterParams).toEqual(['track_activity']);
      expect(res.body.fields.map((f: any) => f.name)).toEqual([
        'name',
        'activity_type',
        'started_at',
        'ended_at',
        'distance_m',
        'elapsed_time_s',
      ]);
    });

    it('rejects generic check-in CRUD (custom storage owns its routes)', async () => {
      const res = await request(app).post('/api/v1/plugins/tracks/checkins').send({ data: { name: 'x' } });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('custom storage');
    });
  });

  describe('check-in CRUD', () => {
    it('creates a track from an uploaded GPX, lists it back, and maps it', async () => {
      const created = await request(app)
        .post('/api/v1/tracks')
        .attach('file', Buffer.from(GPX_FILE), '2024-01-01_10-00-00_Morning Ride_Cycling.gpx');
      expect(created.status).toBe(201);
      const id = created.body.id as string;
      // The file carries no <trk><name> or <type>, so both are derived from
      // the Garmin-style filename (YYYY-MM-DD_HH-MM-SS_Name_Sport).
      expect(created.body.name).toBe('10-00-00_Morning Ride');
      expect(created.body.activity_type).toBe('Cycling');
      expect(created.body.point_count).toBe(3);
      expect(created.body.started_at).toBe('2024-01-01T10:00:00.000Z');
      expect(created.body.ended_at).toBe('2024-01-01T10:00:07.000Z');

      const listed = await request(app).get('/api/v1/tracks').query({ user_id: DEFAULT_USER_ID });
      expect(listed.status).toBe(200);
      expect(listed.body).toHaveLength(1);
      expect(listed.body[0].id).toBe(id);

      const full = await request(app).get(`/api/v1/tracks/${id}`);
      expect(full.status).toBe(200);
      expect(full.body.geometry).toHaveLength(3);
      expect(full.body.points).toHaveLength(3);
      expect(full.body.points[0]).toMatchObject({ ele: 10.5 });

      const map = await request(app).get('/api/v1/tracks/map-data').query({ user_id: DEFAULT_USER_ID });
      expect(map.status).toBe(200);
      expect(map.body).toHaveLength(1);
      expect(map.body[0].id).toBe(id);
      // Simplified for the overview map: collinear interior points may be dropped, endpoints stay.
      expect(map.body[0].coordinates.length).toBeGreaterThanOrEqual(2);
      expect(map.body[0].coordinates.length).toBeLessThanOrEqual(3);
      expect(map.body[0].bounds).toMatchObject({ minLat: 37.8, maxLat: 37.802 });
    });

    it('rejects uploads without a file and malformed GPX', async () => {
      const missing = await request(app).post('/api/v1/tracks');
      expect(missing.status).toBe(400);

      const malformed = await request(app)
        .post('/api/v1/tracks')
        .attach('file', Buffer.from('<gpx></gpx>'), 'bad.gpx');
      expect(malformed.status).toBe(400);
    });

    it('rejects duplicate uploads with a 409 and the existing track', async () => {
      const first = await request(app)
        .post('/api/v1/tracks')
        .attach('file', Buffer.from(GPX_FILE), 'dupe.gpx');
      expect(first.status).toBe(201);

      const second = await request(app)
        .post('/api/v1/tracks')
        .attach('file', Buffer.from(GPX_FILE), 'dupe-again.gpx');
      expect(second.status).toBe(409);
      expect(second.body.duplicate).toEqual({ id: first.body.id, name: first.body.name });
    });

    it('previews a file without saving it, and flags one already imported', async () => {
      const name = '2024-01-01_10-00-00_Morning Ride_Cycling.gpx';
      const preview = await request(app).post('/api/v1/tracks/preview').attach('file', Buffer.from(GPX_FILE), name);
      expect(preview.status).toBe(200);
      expect(preview.body).toMatchObject({
        name: '10-00-00_Morning Ride',
        activity_type: 'Cycling',
        started_at: '2024-01-01T10:00:00.000Z',
        ended_at: '2024-01-01T10:00:07.000Z',
        point_count: 3,
        duplicate: null,
      });
      expect(preview.body.distance_m).toBeGreaterThan(0);
      const listed = await request(app).get('/api/v1/tracks').query({ user_id: DEFAULT_USER_ID });
      expect(listed.body).toHaveLength(0);

      const created = await request(app).post('/api/v1/tracks').attach('file', Buffer.from(GPX_FILE), name);
      const again = await request(app).post('/api/v1/tracks/preview').attach('file', Buffer.from(GPX_FILE), 'renamed.gpx');
      expect(again.body.duplicate).toEqual({ id: created.body.id, name: created.body.name });
    });

    it('rejects previews without a file or with malformed GPX', async () => {
      expect((await request(app).post('/api/v1/tracks/preview')).status).toBe(400);
      const malformed = await request(app).post('/api/v1/tracks/preview').attach('file', Buffer.from('<gpx></gpx>'), 'bad.gpx');
      expect(malformed.status).toBe(400);
    });

    it('updates name and activity type, rejecting invalid payloads', async () => {
      const id = await insertTrimTestTrack();

      const updated = await request(app)
        .put(`/api/v1/tracks/${id}`)
        .send({ name: 'Renamed', activity_type: '' });
      expect(updated.status).toBe(200);
      expect(updated.body.name).toBe('Renamed');
      expect(updated.body.activity_type).toBeNull();

      const emptyName = await request(app).put(`/api/v1/tracks/${id}`).send({ name: '   ' });
      expect(emptyName.status).toBe(400);

      const noFields = await request(app).put(`/api/v1/tracks/${id}`).send({});
      expect(noFields.status).toBe(400);

      const unknown = await request(app)
        .put('/api/v1/tracks/00000000-0000-0000-0000-000000000000')
        .send({ name: 'x' });
      expect(unknown.status).toBe(404);
    });

    it('lists distinct activity types and honors the date range on list', async () => {
      const a = await insertTrimTestTrack();
      await query('UPDATE tracks SET activity_type = $1 WHERE id = $2', ['Running', a]);
      const res = await request(app)
        .get('/api/v1/tracks/activity-types')
        .query({ user_id: DEFAULT_USER_ID });
      expect(res.status).toBe(200);
      expect(res.body).toEqual(['Running']);

      const before = await request(app)
        .get('/api/v1/tracks')
        .query({ user_id: DEFAULT_USER_ID, from: '2000-01-01', to: '2023-01-01' });
      expect(before.body).toHaveLength(0);
    });

    it('downloads a GPX generated from the current database state', async () => {
      const id = await insertTrimTestTrack();
      const res = await request(app).get(`/api/v1/tracks/${id}/download`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/gpx\+xml/);
      expect(res.headers['content-disposition']).toMatch(/attachment; filename=".*\.gpx"/);
      expect(res.text).toContain('<gpx');
      expect(res.text).toContain('Trim Test');
    });

    it('deletes a track and 404s afterwards', async () => {
      const id = await insertTrimTestTrack();
      const res = await request(app).delete(`/api/v1/tracks/${id}`);
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(id);
      expect((await request(app).get(`/api/v1/tracks/${id}`)).status).toBe(404);
      expect((await request(app).delete(`/api/v1/tracks/${id}`)).status).toBe(404);
    });
  });

  describe('trim', () => {
    it('trims both ends and recomputes stats', async () => {
      const id = await insertTrimTestTrack();

      const response = await request(app)
        .post(`/api/v1/tracks/${id}/trim`)
        .send({ start_index: 2, end_index: 7 });

      expect(response.status).toBe(200);
      const body = response.body;
      expect(body.id).toBe(id);
      expect(body.point_count).toBe(6);
      expect(body.geometry).toHaveLength(6);
      expect(body.points).toHaveLength(6);
      expect(body.started_at).toBe(new Date(BASE_MS + 2000).toISOString());
      expect(body.ended_at).toBe(new Date(BASE_MS + 7000).toISOString());
      // 5 segments of ~14.18 m
      expect(Number(body.distance_m)).toBeCloseTo(70.89, 0);
      expect(Number(body.elapsed_time_s)).toBe(5);
      expect(Number(body.elevation_gain_m)).toBe(5);
      expect(body.avg_hr).toBe(105);
      expect(body.max_hr).toBe(107);
      // The persisted row reflects the trimmed geometry
      const row = await query(
        'SELECT ST_NPoints(path) AS n, point_count, points->0 AS first FROM tracks WHERE id = $1',
        [id]
      );
      expect(row.rows[0].n).toBe(6);
      expect(row.rows[0].point_count).toBe(6);
      expect(row.rows[0].first).toEqual({ t: BASE_MS + 2000, ele: 12, hr: 102 });
    });

    it('allows trimming only the start', async () => {
      const id = await insertTrimTestTrack();

      const response = await request(app)
        .post(`/api/v1/tracks/${id}/trim`)
        .send({ start_index: 4, end_index: POINT_COUNT - 1 });

      expect(response.status).toBe(200);
      expect(response.body.point_count).toBe(6);
      expect(response.body.started_at).toBe(new Date(BASE_MS + 4000).toISOString());
      expect(response.body.ended_at).toBe(new Date(BASE_MS + 9000).toISOString());
    });

    it('rejects invalid ranges', async () => {
      const id = await insertTrimTestTrack();

      const startAfterEnd = await request(app)
        .post(`/api/v1/tracks/${id}/trim`)
        .send({ start_index: 5, end_index: 3 });
      expect(startAfterEnd.status).toBe(400);

      const outOfBounds = await request(app)
        .post(`/api/v1/tracks/${id}/trim`)
        .send({ start_index: 0, end_index: POINT_COUNT });
      expect(outOfBounds.status).toBe(400);

      const negative = await request(app)
        .post(`/api/v1/tracks/${id}/trim`)
        .send({ start_index: -1, end_index: 5 });
      expect(negative.status).toBe(400);

      const nonInteger = await request(app)
        .post(`/api/v1/tracks/${id}/trim`)
        .send({ start_index: 0.5, end_index: 5 });
      expect(nonInteger.status).toBe(400);
    });

    it('rejects keeping fewer than 2 points', async () => {
      const id = await insertTrimTestTrack();

      const response = await request(app)
        .post(`/api/v1/tracks/${id}/trim`)
        .send({ start_index: 3, end_index: 3 });

      expect(response.status).toBe(400);
      expect(response.body.error).toMatch(/at least 2 points/);
    });

    it('rejects tracks without per-point data', async () => {
      const id = await insertTrimTestTrack({ withPoints: false });

      const response = await request(app)
        .post(`/api/v1/tracks/${id}/trim`)
        .send({ start_index: 0, end_index: POINT_COUNT - 1 });

      expect(response.status).toBe(409);
      expect(response.body.error).toMatch(/per-point data/);
    });

    it('returns 404 for unknown tracks', async () => {
      const response = await request(app)
        .post('/api/v1/tracks/00000000-0000-0000-0000-000000000000/trim')
        .send({ start_index: 0, end_index: 5 });

      expect(response.status).toBe(404);
    });
  });

  describe('unified timeline', () => {
    it('emits tracks rows with the full envelope and honors the activity filter', async () => {
      const id = await insertTrimTestTrack();
      await query('UPDATE tracks SET name = $1, activity_type = $2 WHERE id = $3', [
        'Evening Spin',
        'Cycling',
        id,
      ]);
      const untypedId = await insertTrimTestTrack();
      await query('UPDATE tracks SET name = $1, activity_type = NULL WHERE id = $2', [
        'Mystery Ride',
        untypedId,
      ]);

      const all = await request(app).get('/api/v1/timeline').query({ user_id: DEFAULT_USER_ID });
      expect(all.status).toBe(200);
      const trackRows = all.body.filter((row: any) => row.type === 'tracks');
      expect(trackRows).toHaveLength(2);
      const row = trackRows.find((r: any) => r.id === id);
      expect(row.notes).toBe('Evening Spin');
      expect(row.track_name).toBe('Evening Spin');
      expect(row.track_timezone).toBe('UTC');
      expect(row.timezone).toBe('UTC');
      expect(row.checked_in_at).toBe(new Date(BASE_MS).toISOString());
      expect(Number(row.track_distance_m)).toBe(128);

      const byActivity = await request(app)
        .get('/api/v1/timeline')
        .query({ user_id: DEFAULT_USER_ID, track_activity: 'Cycling' });
      expect(byActivity.body).toHaveLength(1);
      expect(byActivity.body[0].id).toBe(id);

      const noMatch = await request(app)
        .get('/api/v1/timeline')
        .query({ user_id: DEFAULT_USER_ID, track_activity: 'Running' });
      expect(noMatch.body).toHaveLength(0);

      const noType = await request(app)
        .get('/api/v1/timeline')
        .query({ user_id: DEFAULT_USER_ID, track_activity: NO_ACTIVITY_TYPE });
      expect(noType.body).toHaveLength(1);
      expect(noType.body[0].id).toBe(untypedId);
      expect(noType.body[0].track_name).toBe('Mystery Ride');
    });
  });

  describe('backup round-trip', () => {
    it('survives export -> wipe -> import with geometry and points intact', async () => {
      const id = await insertTrimTestTrack();

      // Export the way the /backup/export route does: data first, then the
      // file refs decided during backupExport.
      const payload = await exportPluginData(DEFAULT_USER_ID);
      const rows = payload.tracks.checkins as Record<string, any>[];
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        id,
        name: 'Trim Test',
        activity_type: 'Cycling',
        point_count: POINT_COUNT,
      });
      // No uploaded original exists for this synthetic row, so the export
      // must have staged a generated GPX and referenced it by file + trim.
      // Without a source_filename the fallback name is
      // YYYY-MM-DD_HH-mm-SS_<title>.gpx (track timezone is UTC).
      expect(rows[0].file).toBe(`files/${TRIM_TEST_FALLBACK_NAME}`);
      expect(rows[0].source_filename).toBeNull();
      expect(rows[0].trim).toBeNull();
      expect(rows[0].geometry).toBeUndefined();
      expect(rows[0].points).toBeUndefined();

      const { files, tempDirs } = await exportPluginFiles(DEFAULT_USER_ID);
      const trackFiles = files.filter((f) => f.pluginId === 'tracks');
      expect(trackFiles).toHaveLength(1);

      // Lay the files out like a bundle extract: <root>/plugins/tracks/files/...
      const bundleRoot = fs.mkdtempSync(path.join(config.dataDir, 'tracks-bundle-'));
      try {
        for (const f of trackFiles) {
          const destDir = path.join(bundleRoot, 'plugins', f.pluginId);
          fs.mkdirSync(path.dirname(path.join(destDir, f.zipPath)), { recursive: true });
          fs.copyFileSync(f.absPath, path.join(destDir, f.zipPath));
        }

        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query('DELETE FROM tracks');
          const counts = await importPluginData(
            client,
            DEFAULT_USER_ID,
            { tracks: payload.tracks },
            { tracks: path.join(bundleRoot, 'plugins', 'tracks') },
          );
          await client.query('COMMIT');
          expect(counts.tracks.inserted).toBe(1);
        } finally {
          client.release();
        }

        const restored = await request(app).get(`/api/v1/tracks/${id}`);
        expect(restored.status).toBe(200);
        expect(restored.body.name).toBe('Trim Test');
        expect(restored.body.geometry).toHaveLength(POINT_COUNT);
        expect(restored.body.points).toHaveLength(POINT_COUNT);
        // The generated original was restored to disk.
        expect(storedTrackPath(DEFAULT_USER_ID, id)).toBe(path.join(gpsTracksDir(DEFAULT_USER_ID), `${id}.gpx`));
      } finally {
        fs.rmSync(bundleRoot, { recursive: true, force: true });
        for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it('start-over deletes the user\'s tracks', async () => {
      await insertTrimTestTrack();
      await insertTrimTestTrack();

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const counts = await deletePluginData(client, DEFAULT_USER_ID, ['tracks']);
        await client.query('COMMIT');
        expect(counts.tracks).toBe(2);
      } finally {
        client.release();
      }

      const remaining = await query('SELECT COUNT(*) AS c FROM tracks');
      expect(Number(remaining.rows[0].c)).toBe(0);
    });

    // -----------------------------------------------------------------
    // Backup v2: ZIP bundle with original GPX files + trim diff
    // -----------------------------------------------------------------

    /** Fetch the /backup/export ZIP as a raw buffer. */
    async function fetchBackupZip(): Promise<Buffer> {
      return new Promise((resolve, reject) => {
        request(app)
          .get('/api/v1/backup/export')
          .buffer(true)
          .parse((res: any, cb: any) => {
            const chunks: Buffer[] = [];
            res.on('data', (c: Buffer) => chunks.push(c));
            res.on('end', () => cb(null, Buffer.concat(chunks)));
            res.on('error', reject);
          })
          .end((err: any, res: any) => {
            if (err) return reject(err);
            if (res.status !== 200) return reject(new Error(`export failed: ${res.status}`));
            resolve(res.body as Buffer);
          });
      });
    }

    it('exports a ZIP whose tracks rows carry a file ref + trim range, and restores them from the bundle', async () => {
      // 1. Upload a real GPX (creates the DB row + the stored original).
      const created = await request(app)
        .post('/api/v1/tracks')
        .attach('file', Buffer.from(GPX_FILE), '2024-01-01_10-00-00_Ride_Cycling.gpx');
      expect(created.status).toBe(201);
      const id = created.body.id as string;
      const originalFile = storedTrackPath(DEFAULT_USER_ID, id);
      expect(originalFile).not.toBeNull();
      // The original upload name is persisted for backup naming.
      const sourceRow = await query('SELECT source_filename FROM tracks WHERE id = $1', [id]);
      expect(sourceRow.rows[0].source_filename).toBe('2024-01-01_10-00-00_Ride_Cycling.gpx');

      // 2. Trim both ends so the stored track differs from the original.
      const trimmed = await request(app)
        .post(`/api/v1/tracks/${id}/trim`)
        .send({ start_index: 0, end_index: 1 }); // keep points 0..1 of 3? no: 3 points, keep 2
      expect(trimmed.status).toBe(200);
      const expectedPointCount = 2;

      // 3. Export the v2 ZIP.
      const zipBuffer = await fetchBackupZip();
      expect(zipBuffer.subarray(0, 2).toString()).toBe('PK'); // ZIP magic

      // 4. Inspect the bundle: manifest, per-plugin JSON, and the original
      //    GPX are all present; the tracks row ships file+trim, not geometry.
      let tempRoot: string | undefined;
      try {
        tempRoot = await extractBackupZip(zipBuffer);
        const manifest = readBackupJsonFile(tempRoot, 'backup.json') as any;
        expect(manifest.format).toBe('wherewewere-backup');
        expect(manifest.schemaVersion).toBe(2);
        expect(manifest.user).toMatchObject({ username: 'default' });

        expect(listBackupPluginFiles(tempRoot)).toContain('tracks');
        const tracksEntry = readBackupJsonFile(tempRoot, 'plugins/tracks.json') as any;
        const rows = tracksEntry.checkins as Record<string, any>[];
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ id, name: created.body.name, point_count: expectedPointCount });
        expect(rows[0].geometry).toBeUndefined();
        expect(rows[0].points).toBeUndefined();
        // The bundled file keeps the originally-uploaded filename.
        expect(rows[0].file).toBe('files/2024-01-01_10-00-00_Ride_Cycling.gpx');
        expect(rows[0].source_filename).toBe('2024-01-01_10-00-00_Ride_Cycling.gpx');
        expect(rows[0].trim).toEqual({ start_index: 0, end_index: 1 });

        const bundledFile = path.join(
          tempRoot,
          'plugins',
          'tracks',
          'files',
          '2024-01-01_10-00-00_Ride_Cycling.gpx',
        );
        expect(fs.existsSync(bundledFile)).toBe(true);
        expect(fs.readFileSync(bundledFile, 'utf-8')).toBe(fs.readFileSync(originalFile!, 'utf-8'));
      } finally {
        if (tempRoot) removeBackupTempDir(tempRoot);
      }

      // 5. Wipe the user's tracks (rows + stored originals) and restore.
      await query('DELETE FROM tracks');
      // Synchronous delete (deleteStoredTrack is async-fire-and-forget).
      for (const ext of ['.gpx', '.tcx']) {
        fs.rmSync(path.join(gpsTracksDir(DEFAULT_USER_ID), `${id}${ext}`), { force: true });
      }
      expect(storedTrackPath(DEFAULT_USER_ID, id)).toBeNull();
      const empty = await request(app).get('/api/v1/tracks').query({ user_id: DEFAULT_USER_ID });
      expect(empty.body).toHaveLength(0);

      const importRes = await request(app)
        .post('/api/v1/backup/import')
        .attach('file', zipBuffer, `wherewewere-backup-v2.zip`)
        .set('Content-Type', 'application/zip');
      expect(importRes.status).toBe(200);
      expect(importRes.body.schemaVersion).toBe(2);
      expect(importRes.body.counts['plugin:tracks']).toMatchObject({ inserted: 1 });
      expect(importRes.body.errors).toHaveLength(0);

      // 6. The restored track matches the trimmed state and its original
      //    file is back on disk.
      const restored = await request(app).get(`/api/v1/tracks/${id}`);
      expect(restored.status).toBe(200);
      expect(restored.body.name).toBe(created.body.name);
      expect(restored.body.activity_type).toBe('Cycling');
      expect(restored.body.point_count).toBe(expectedPointCount);
      expect(restored.body.geometry).toHaveLength(expectedPointCount);
      expect(restored.body.points).toHaveLength(expectedPointCount);
      expect(restored.body.started_at).toBe(created.body.started_at);
      expect(storedTrackPath(DEFAULT_USER_ID, id)).toBe(path.join(gpsTracksDir(DEFAULT_USER_ID), `${id}.gpx`));
      // The original upload name survives the round-trip.
      const sourceAfter = await query('SELECT source_filename FROM tracks WHERE id = $1', [id]);
      expect(sourceAfter.rows[0].source_filename).toBe('2024-01-01_10-00-00_Ride_Cycling.gpx');
    }, 30000);

    it('restores an untrimmed track from the bundle with a null trim', async () => {
      const created = await request(app)
        .post('/api/v1/tracks')
        .attach('file', Buffer.from(GPX_FILE), '2024-02-02_09-00-00_Walk_Walking.gpx');
      expect(created.status).toBe(201);
      const id = created.body.id as string;

      const zipBuffer = await fetchBackupZip();
      let tempRoot: string | undefined;
      try {
        tempRoot = await extractBackupZip(zipBuffer);
        const tracksEntry = readBackupJsonFile(tempRoot, 'plugins/tracks.json') as any;
        const rows = tracksEntry.checkins as Record<string, any>[];
        expect(rows).toHaveLength(1);
        expect(rows[0].trim).toBeNull();
        expect(rows[0].file).toBe('files/2024-02-02_09-00-00_Walk_Walking.gpx');
      } finally {
        if (tempRoot) removeBackupTempDir(tempRoot);
      }

      await query('DELETE FROM tracks');
      deleteStoredTrack(DEFAULT_USER_ID, id);

      const importRes = await request(app)
        .post('/api/v1/backup/import')
        .attach('file', zipBuffer, 'backup.zip');
      expect(importRes.status).toBe(200);
      expect(importRes.body.counts['plugin:tracks']).toMatchObject({ inserted: 1 });

      const restored = await request(app).get(`/api/v1/tracks/${id}`);
      expect(restored.status).toBe(200);
      expect(restored.body.point_count).toBe(3);
      expect(restored.body.geometry).toHaveLength(3);
      expect(restored.body.name).toBe(created.body.name);
    }, 30000);

    it('reports a missing bundled file as a restore warning and skips the row', async () => {
      const created = await request(app)
        .post('/api/v1/tracks')
        .attach('file', Buffer.from(GPX_FILE), '2024-03-03_08-00-00_Run_Running.gpx');
      expect(created.status).toBe(201);
      const id = created.body.id as string;

      // Rebuild the ZIP without the bundled GPX (simulating a partial backup).
      const zipBuffer = await fetchBackupZip();
      const tempRoot = await extractBackupZip(zipBuffer);
      fs.rmSync(
        path.join(tempRoot, 'plugins', 'tracks', 'files', '2024-03-03_08-00-00_Run_Running.gpx'),
      );
      const partialZip = await zipDirectory(tempRoot);
      removeBackupTempDir(tempRoot);

      await query('DELETE FROM tracks');
      deleteStoredTrack(DEFAULT_USER_ID, id);

      const importRes = await request(app)
        .post('/api/v1/backup/import')
        .attach('file', partialZip, 'partial.zip');
      expect(importRes.status).toBe(200);
      expect(importRes.body.counts['plugin:tracks']).toMatchObject({ inserted: 0, skipped: 0 });
      expect(importRes.body.errors).toHaveLength(1);
      expect(importRes.body.errors[0]).toContain('missing from backup');

      const gone = await request(app).get(`/api/v1/tracks/${id}`);
      expect(gone.status).toBe(404);
    }, 30000);

    it('still restores legacy v1 JSON backups with inline track geometry', async () => {
      const id = await insertTrimTestTrack();

      // Simulate an actual v1 document: v1 exports inlined geometry/points
      // under the top-level `tracks` key (no plugins section, no files).
      const row = await query(
        `SELECT name, activity_type, timezone, started_at, ended_at,
                distance_m::float AS distance_m, elapsed_time_s::int AS elapsed_time_s,
                moving_time_s::int AS moving_time_s, elevation_gain_m::float AS elevation_gain_m,
                avg_speed_mps::float AS avg_speed_mps, max_speed_mps::float AS max_speed_mps,
                avg_hr, max_hr, point_count::int AS point_count, file_hash,
                created_at, updated_at,
                ST_AsGeoJSON(path) AS geojson, points
         FROM tracks WHERE id = $1`,
        [id],
      );
      const r = row.rows[0];
      const coordinates = JSON.parse(r.geojson).coordinates as [number, number][];
      const v1Doc = {
        format: 'wherewewere-backup',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        data: {
          user: null,
          settings: null,
          tracks: [
            {
              id,
              name: r.name,
              activity_type: r.activity_type,
              timezone: r.timezone,
              started_at: r.started_at,
              ended_at: r.ended_at,
              distance_m: Number(r.distance_m),
              elapsed_time_s: Number(r.elapsed_time_s),
              moving_time_s: Number(r.moving_time_s),
              elevation_gain_m: Number(r.elevation_gain_m),
              avg_speed_mps: Number(r.avg_speed_mps),
              max_speed_mps: Number(r.max_speed_mps),
              avg_hr: r.avg_hr,
              max_hr: r.max_hr,
              point_count: Number(r.point_count),
              file_hash: r.file_hash,
              created_at: r.created_at,
              updated_at: r.updated_at,
              geometry: coordinates,
              points: r.points,
            },
          ],
        },
      };

      await query('DELETE FROM tracks');
      const importRes = await request(app)
        .post('/api/v1/backup/import')
        .attach('file', Buffer.from(JSON.stringify(v1Doc)), 'legacy.json');
      expect(importRes.status).toBe(200);
      expect(importRes.body.schemaVersion).toBe(1);
      // Legacy restore reports counts under the top-level legacy key.
      expect(importRes.body.counts['tracks']).toMatchObject({ inserted: 1 });

      const restored = await request(app).get(`/api/v1/tracks/${id}`);
      expect(restored.status).toBe(200);
      expect(restored.body.point_count).toBe(POINT_COUNT);
    });

    it('generates a GPX for tracks whose original file is missing (v1-restored rows)', async () => {
      // insertTrimTestTrack creates a DB row without an on-disk original —
      // exactly the state tracks restored from a v1 backup are in.
      const id = await insertTrimTestTrack();
      expect(storedTrackPath(DEFAULT_USER_ID, id)).toBeNull();

      const zipBuffer = await fetchBackupZip();
      expect(zipBuffer.subarray(0, 2).toString()).toBe('PK');

      let tempRoot: string | undefined;
      try {
        tempRoot = await extractBackupZip(zipBuffer);
        const tracksEntry = readBackupJsonFile(tempRoot, 'plugins/tracks.json') as any;
        const rows = tracksEntry.checkins as Record<string, any>[];
        expect(rows).toHaveLength(1);
        // No original on disk -> no inlined geometry/points in the JSON, but
        // a generated GPX shipped in the bundle.
        expect(rows[0].geometry).toBeUndefined();
        expect(rows[0].points).toBeUndefined();
        expect(rows[0].file).toBe(`files/${TRIM_TEST_FALLBACK_NAME}`);
        expect(rows[0].trim).toBeNull();

        const generated = path.join(tempRoot, 'plugins', 'tracks', 'files', TRIM_TEST_FALLBACK_NAME);
        expect(fs.existsSync(generated)).toBe(true);
        expect(fs.readFileSync(generated, 'utf-8')).toContain('<gpx');

        // Restore from the bundle: the row comes back with identical state
        // and a restored original file.
        await query('DELETE FROM tracks');
        const importRes = await request(app)
          .post('/api/v1/backup/import')
          .attach('file', zipBuffer, 'backup.zip')
          .set('Content-Type', 'application/zip');
        expect(importRes.status).toBe(200);
        expect(importRes.body.counts['plugin:tracks']).toMatchObject({ inserted: 1 });
        expect(importRes.body.errors).toHaveLength(0);

        const restored = await request(app).get(`/api/v1/tracks/${id}`);
        expect(restored.status).toBe(200);
        expect(restored.body.point_count).toBe(POINT_COUNT);
        expect(restored.body.geometry).toHaveLength(POINT_COUNT);
        expect(storedTrackPath(DEFAULT_USER_ID, id)).toBe(path.join(gpsTracksDir(DEFAULT_USER_ID), `${id}.gpx`));
      } finally {
        if (tempRoot) removeBackupTempDir(tempRoot);
      }
    }, 30000);
  });

  describe('multi-user isolation', () => {
    let other: TestUser;
    const as = (r: request.Test) => r.set('Cookie', other.cookie);

    beforeEach(async () => {
      other = await createTestUser('other');
    });

    async function uploadAsDefault(name = '2024-01-01_10-00-00_Ride_Cycling.gpx') {
      const created = await request(app).post('/api/v1/tracks').attach('file', Buffer.from(GPX_FILE), name);
      expect(created.status).toBe(201);
      return created.body.id as string;
    }

    it("can't list, map, read, edit, trim, download, or delete another user's tracks", async () => {
      const id = await uploadAsDefault();
      const original = storedTrackPath(DEFAULT_USER_ID, id);
      expect(original).not.toBeNull();

      const q = { user_id: DEFAULT_USER_ID };
      expect((await as(request(app).get('/api/v1/tracks').query(q))).body).toEqual([]);
      expect((await as(request(app).get('/api/v1/tracks/map-data').query(q))).body).toEqual([]);
      expect((await as(request(app).get('/api/v1/tracks/activity-types').query(q))).body).toEqual([]);
      expect((await as(request(app).get('/api/v1/tracks/activity-types/summary').query(q))).body).toEqual([]);
      expect((await as(request(app).get('/api/v1/tracks/stats/earliest'))).body).toEqual({ date: null });

      expect((await as(request(app).get(`/api/v1/tracks/${id}`))).status).toBe(404);
      expect((await as(request(app).put(`/api/v1/tracks/${id}`)).send({ name: 'Hijacked' })).status).toBe(404);
      expect((await as(request(app).put(`/api/v1/tracks/${id}`)).send({ companions: ['Mallory'] })).status).toBe(404);
      expect((await as(request(app).post(`/api/v1/tracks/${id}/trim`)).send({ start_index: 0, end_index: 1 })).status).toBe(404);
      // The GPX download (the only route serving track files) is scoped too.
      expect((await as(request(app).get(`/api/v1/tracks/${id}/download`))).status).toBe(404);
      expect((await as(request(app).delete(`/api/v1/tracks/${id}`))).status).toBe(404);

      const mine = await request(app).get(`/api/v1/tracks/${id}`);
      expect(mine.status).toBe(200);
      expect(mine.body.point_count).toBe(3);
      expect(mine.body.companions).toEqual([]);
      expect(fs.existsSync(original!)).toBe(true);
      expect((await request(app).get('/api/v1/tracks/stats/earliest')).body).toEqual({ date: '2024-01-01' });
    });

    it("stores uploads under the uploader's own directory, deduping per user", async () => {
      const mineId = await uploadAsDefault();
      // The very same file is not a duplicate for someone else.
      const theirs = await as(request(app).post('/api/v1/tracks'))
        .attach('file', Buffer.from(GPX_FILE), '2024-01-01_10-00-00_Ride_Cycling.gpx');
      expect(theirs.status).toBe(201);
      const theirId = theirs.body.id as string;

      expect(storedTrackPath(other.id, theirId)).toBe(path.join(gpsTracksDir(other.id), `${theirId}.gpx`));
      expect(storedTrackPath(DEFAULT_USER_ID, theirId)).toBeNull();
      expect(storedTrackPath(other.id, mineId)).toBeNull();

      const owners = await query('SELECT id, user_id FROM tracks ORDER BY user_id = $1', [DEFAULT_USER_ID]);
      expect(owners.rows).toEqual([
        { id: theirId, user_id: other.id },
        { id: mineId, user_id: DEFAULT_USER_ID },
      ]);

      // Deleting their own track removes only their file.
      expect((await as(request(app).delete(`/api/v1/tracks/${theirId}`))).status).toBe(200);
      expect(storedTrackPath(other.id, theirId)).toBeNull();
      expect(storedTrackPath(DEFAULT_USER_ID, mineId)).not.toBeNull();
    });

    it("the timeline (search and filters) never shows another user's tracks", async () => {
      await uploadAsDefault();
      for (const q of [{}, { q: 'Ride' }, { user_id: DEFAULT_USER_ID, track_activity: 'Cycling' }]) {
        const res = await as(request(app).get('/api/v1/timeline').query(q));
        expect(res.status).toBe(200);
        expect(res.body.filter((r: any) => r.type === 'tracks')).toEqual([]);
      }
      const mine = await request(app).get('/api/v1/timeline').query({ q: 'Ride' });
      expect(mine.body.filter((r: any) => r.type === 'tracks')).toHaveLength(1);
    });

    it("renaming an activity type only renames the caller's tracks", async () => {
      await uploadAsDefault(); // activity_type 'Cycling'
      const theirs = await as(request(app).post('/api/v1/tracks'))
        .attach('file', Buffer.from(GPX_FILE), '2024-01-01_10-00-00_Ride_Paddleboard.gpx');
      expect(theirs.status).toBe(201);

      // 'Cycling' exists only for the default user: no clash for the other user.
      const renamed = await as(request(app).put('/api/v1/tracks/activity-types')).send({ from: 'Paddleboard', to: 'Cycling' });
      expect(renamed.body).toEqual({ updated: 1, merged: false });
      const sneaky = await as(request(app).put('/api/v1/tracks/activity-types')).send({ from: 'Cycling', to: 'Pwned', merge: true });
      expect(sneaky.body.updated).toBe(1); // their own (just-renamed) track only

      const types = await query('SELECT user_id, activity_type FROM tracks ORDER BY user_id = $1', [DEFAULT_USER_ID]);
      expect(types.rows).toEqual([
        { user_id: other.id, activity_type: 'Pwned' },
        { user_id: DEFAULT_USER_ID, activity_type: 'Cycling' },
      ]);
    });

    it("a restore of another user's backup skips their ids and never touches their files", async () => {
      const id = await uploadAsDefault();
      const original = storedTrackPath(DEFAULT_USER_ID, id)!;
      const originalContent = fs.readFileSync(original, 'utf-8');

      const payload = await exportPluginData(DEFAULT_USER_ID);
      const { files, tempDirs } = await exportPluginFiles(DEFAULT_USER_ID);
      const bundleRoot = fs.mkdtempSync(path.join(config.dataDir, 'tracks-bundle-'));
      try {
        for (const f of files.filter((x) => x.pluginId === 'tracks')) {
          const dest = path.join(bundleRoot, 'plugins', 'tracks', f.zipPath);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.writeFileSync(dest, '<gpx>tampered</gpx>');
        }
        (payload.tracks.checkins as any[])[0].name = 'Overwritten?';

        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const counts = await importPluginData(
            client,
            other.id,
            { tracks: payload.tracks },
            { tracks: path.join(bundleRoot, 'plugins', 'tracks') },
          );
          await client.query('COMMIT');
          expect(counts.tracks.inserted).toBe(0);
        } finally {
          client.release();
        }
      } finally {
        fs.rmSync(bundleRoot, { recursive: true, force: true });
        for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
      }

      const rows = await query('SELECT id, user_id, name FROM tracks');
      expect(rows.rows).toEqual([{ id, user_id: DEFAULT_USER_ID, name: '10-00-00_Ride' }]);
      expect(fs.readFileSync(original, 'utf-8')).toBe(originalContent);
      expect(storedTrackPath(other.id, id)).toBeNull();
    });

    it("interleaved exports by two users each ship only their own files", async () => {
      const mineId = await uploadAsDefault();
      const theirs = await as(request(app).post('/api/v1/tracks'))
        .attach('file', Buffer.from(GPX_FILE), '2024-01-01_10-00-00_Theirs_Cycling.gpx');
      const theirId = theirs.body.id as string;

      // Both exports plan their files before either collects them.
      await exportPluginData(DEFAULT_USER_ID);
      await exportPluginData(other.id);
      const mine = await exportPluginFiles(DEFAULT_USER_ID);
      const their = await exportPluginFiles(other.id);
      try {
        const mineTracks = mine.files.filter((f) => f.pluginId === 'tracks');
        const theirTracks = their.files.filter((f) => f.pluginId === 'tracks');
        expect(mineTracks.map((f) => f.absPath)).toEqual([storedTrackPath(DEFAULT_USER_ID, mineId)]);
        expect(theirTracks.map((f) => f.absPath)).toEqual([storedTrackPath(other.id, theirId)]);
      } finally {
        for (const dir of [...mine.tempDirs, ...their.tempDirs]) fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it("start-over for one user leaves another user's tracks and files alone", async () => {
      const id = await uploadAsDefault();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await deletePluginData(client, other.id, ['tracks']);
        await client.query('COMMIT');
      } finally {
        client.release();
      }
      expect((await query('SELECT COUNT(*)::int AS c FROM tracks')).rows[0].c).toBe(1);
      expect(storedTrackPath(DEFAULT_USER_ID, id)).not.toBeNull();
    });
  });
});
