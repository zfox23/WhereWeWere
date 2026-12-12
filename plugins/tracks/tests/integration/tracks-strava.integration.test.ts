/**
 * Strava sync of the Tracks plugin, against a fake Strava: sign-in, listing,
 * importing GPS activities as tracks, skipping ones without GPS or already
 * uploaded, rate limits, deleted tracks, backups, and hiding the Health
 * workout a track covers.
 */

import request from 'supertest';
import { describe, expect, beforeAll, beforeEach, afterAll, afterEach, it } from 'vitest';
import fs from 'fs';
import { createApp } from '../../../../server/src/index';
import { query, pool } from '../../../../server/src/db';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';
import { createTestUser } from '../../../../server/tests/helpers/auth';
import { exportPluginData, importPluginData } from '../../../../server/src/plugins/backup';
import { setStravaTransport } from '../../services/stravaApi';
import { runStravaSync } from '../../services/stravaSync';
import { storedTrackPath } from '../../services/trackFiles';

const CLIENT_ID = '123456';
const CLIENT_SECRET = 'c'.repeat(40);
const ORIGIN = 'https://www.example.com';
const api = (p: string) => `/api/v1/tracks${p}`;

// ---------------------------------------------------------------------------
// A fake Strava
// ---------------------------------------------------------------------------

interface Activity {
  id: number;
  name: string;
  sport_type: string;
  start_date: string;
  gps: boolean;
  /** [lat, lng] points, one second apart. */
  points?: [number, number][];
}

let calls: URL[] = [];
let world: {
  activities: Activity[];
  /** Read-limit usage to report ("15min,daily"). */
  usage: string;
  /** Answer every API call with 429. */
  limited: boolean;
};

/** A straight 20-point walk north from (lat, lng), ~11 m per point. */
function walk(lat: number, lng: number): [number, number][] {
  return Array.from({ length: 20 }, (_, i) => [lat + i * 0.0001, lng] as [number, number]);
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

async function fakeStrava(url: string, init?: RequestInit): Promise<Response> {
  const u = new URL(url);
  calls.push(u);
  if (u.pathname === '/oauth/token') {
    const body = new URLSearchParams(String(init?.body));
    if (body.get('client_secret') !== CLIENT_SECRET) {
      return json(400, { message: 'Bad Request', errors: [{ resource: 'Application', field: 'client_secret', code: 'invalid' }] });
    }
    return json(200, {
      access_token: 'access-1',
      refresh_token: 'refresh-1',
      expires_at: Math.floor(Date.now() / 1000) + 6 * 3600,
      athlete: { id: 42, firstname: 'Zach', lastname: 'F' },
    });
  }
  if (u.pathname === '/oauth/deauthorize') return json(200, {});
  const rate = { 'X-ReadRateLimit-Limit': '100,1000', 'X-ReadRateLimit-Usage': world.usage };
  if (world.limited) return json(429, { message: 'Rate Limit Exceeded' }, { ...rate, 'X-ReadRateLimit-Usage': '100,500' });
  if (u.pathname === '/api/v3/athlete/activities') {
    const after = Number(u.searchParams.get('after') ?? 0);
    const page = Number(u.searchParams.get('page') ?? 1);
    const list = world.activities
      .filter((a) => Date.parse(a.start_date) / 1000 > after)
      .slice((page - 1) * 200, page * 200)
      .map((a) => ({
        id: a.id,
        name: a.name,
        sport_type: a.sport_type,
        type: a.sport_type,
        start_date: a.start_date,
        start_latlng: a.gps ? a.points![0] : [],
        map: { summary_polyline: a.gps ? 'xyz' : '' },
        manual: false,
        trainer: !a.gps,
      }));
    return json(200, list, rate);
  }
  const m = /^\/api\/v3\/activities\/(\d+)\/streams$/.exec(u.pathname);
  if (m) {
    const a = world.activities.find((x) => String(x.id) === m[1]);
    if (!a) return json(404, { message: 'Record Not Found' }, rate);
    const pts = a.points ?? [];
    return json(
      200,
      {
        latlng: { data: pts },
        time: { data: pts.map((_, i) => i) },
        altitude: { data: pts.map((_, i) => 10 + i) },
        heartrate: { data: pts.map(() => 100) },
      },
      rate,
    );
  }
  return json(404, { message: 'Not Found' });
}

// ---------------------------------------------------------------------------

describe('Tracks: Strava sync', () => {
  const app = createApp();

  beforeAll(async () => {
    await setupIntegrationDatabase();
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    calls = [];
    world = { activities: [], usage: '1,1', limited: false };
    setStravaTransport(fakeStrava);
  });

  afterEach(() => {
    setStravaTransport(null);
  });

  afterAll(async () => {
    await teardownIntegrationDatabase();
  });

  /** Save the app and go through the sign-in the way the browser would. */
  async function connect(): Promise<void> {
    const saved = await request(app).put(api('/strava/credentials')).send({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET });
    expect(saved.status).toBe(200);
    const started = await request(app).post(api('/strava/authorize')).send({ origin: ORIGIN });
    expect(started.status).toBe(200);
    const authUrl = new URL(started.body.url);
    expect(authUrl.origin + authUrl.pathname).toBe('https://www.strava.com/oauth/authorize');
    expect(authUrl.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/v1/tracks/strava/callback`);
    expect(authUrl.searchParams.get('scope')).toBe('read,activity:read_all');
    const back = await request(app)
      .get(api('/strava/callback'))
      .query({ state: authUrl.searchParams.get('state'), code: 'code-1', scope: 'read,activity:read_all' });
    expect(back.status).toBe(302);
    expect(back.headers.location).toBe('/settings?tab=plugin:tracks&strava=connected');
  }

  it('refuses malformed credentials and a sign-in without activity access', async () => {
    const bad = await request(app).put(api('/strava/credentials')).send({ client_id: 'abc', client_secret: 'short' });
    expect(bad.status).toBe(400);

    await request(app).put(api('/strava/credentials')).send({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET });
    const started = await request(app).post(api('/strava/authorize')).send({ origin: ORIGIN });
    const state = new URL(started.body.url).searchParams.get('state');
    const back = await request(app).get(api('/strava/callback')).query({ state, code: 'code-1', scope: 'read' });
    expect(back.headers.location).toMatch(/strava_error=.*activities/);
    expect((await request(app).get(api('/strava/status'))).body.connected).toBe(false);

    // A replayed state is refused.
    const again = await request(app).get(api('/strava/callback')).query({ state, code: 'code-1', scope: 'read,activity:read_all' });
    expect(again.headers.location).toMatch(/strava_error=.*expired/);
  });

  it('imports GPS activities as tracks and skips the rest', async () => {
    await connect();
    const status = await request(app).get(api('/strava/status'));
    expect(status.body).toMatchObject({ configured: true, connected: true, athlete_name: 'Zach F', client_id: CLIENT_ID });

    // An uploaded track already covers the ride.
    const gpx = `<?xml version="1.0"?><gpx version="1.1"><trk><name>Uploaded ride</name><trkseg>
      ${walk(40.0, -105.0).map(([lat, lng], i) => `<trkpt lat="${lat}" lon="${lng}"><time>${new Date(Date.parse('2026-12-09T16:00:00Z') + i * 1000).toISOString()}</time></trkpt>`).join('')}
    </trkseg></trk></gpx>`;
    const uploaded = await request(app).post(api('/')).attach('file', Buffer.from(gpx), 'ride.gpx');
    expect(uploaded.status).toBe(201);

    world.activities = [
      { id: 1001, name: 'Morning Walk', sport_type: 'Walk', start_date: '2026-12-10T15:00:00Z', gps: true, points: walk(37.8, -122.5) },
      { id: 1002, name: 'Gym', sport_type: 'WeightTraining', start_date: '2026-12-10T18:00:00Z', gps: false },
      { id: 1003, name: 'Afternoon Ride', sport_type: 'Ride', start_date: '2026-12-09T16:00:05Z', gps: true, points: walk(40.0, -105.0) },
    ];

    const summary = await runStravaSync(DEFAULT_USER_ID);
    expect(summary).toMatchObject({ listed: 3, imported: 1, no_gps: 0, duplicate: 1, failed: 0, pending: 0, rate_limited_until: null });
    // The indoor workout never had its streams read.
    expect(calls.some((u) => u.pathname.includes('/activities/1002/'))).toBe(false);

    const tracks = await query(
      `SELECT t.id, t.name, t.activity_type, t.timezone, t.point_count, t.avg_hr, s.activity_id::text AS activity_id
       FROM tracks t LEFT JOIN tracks_strava_activities s ON s.track_id = t.id AND s.status = 'imported'
       WHERE t.user_id = $1 ORDER BY t.started_at DESC`,
      [DEFAULT_USER_ID],
    );
    expect(tracks.rows).toHaveLength(2);
    const walkTrack = tracks.rows[0];
    expect(walkTrack).toMatchObject({
      name: 'Morning Walk',
      activity_type: 'Walking',
      timezone: 'America/Los_Angeles',
      point_count: 20,
      avg_hr: 100,
      activity_id: '1001',
    });
    expect(storedTrackPath(DEFAULT_USER_ID, walkTrack.id)).toMatch(/\.gpx$/);
    const detail = await request(app).get(api(`/${walkTrack.id}`));
    expect(detail.status).toBe(200);
    expect(detail.body.geometry).toHaveLength(20);

    const after = await request(app).get(api('/strava/status'));
    expect(after.body.counts).toEqual({ imported: 1, pending: 0, no_gps: 1, duplicate: 1, failed: 0 });

    // A second sync finds nothing new and reads no streams.
    calls = [];
    const again = await runStravaSync(DEFAULT_USER_ID);
    expect(again).toMatchObject({ listed: 0, imported: 0 });
    expect(calls.every((u) => u.pathname === '/api/v3/athlete/activities')).toBe(true);
    // ...and lists from a while before the newest activity, not from the start.
    expect(Number(calls[0].searchParams.get('after'))).toBeGreaterThan(0);
  });

  it('stops at the rate limit, then carries on where it stopped', async () => {
    await connect();
    world.activities = [
      { id: 2001, name: 'Walk A', sport_type: 'Walk', start_date: '2026-12-01T15:00:00Z', gps: true, points: walk(37.8, -122.5) },
      { id: 2002, name: 'Walk B', sport_type: 'Walk', start_date: '2026-12-02T15:00:00Z', gps: true, points: walk(37.9, -122.5) },
    ];
    // Strava reports the 15-minute window as nearly used up.
    world.usage = '98,300';
    const first = await runStravaSync(DEFAULT_USER_ID);
    expect(first.imported).toBe(0);
    expect(first.pending).toBe(2);
    expect(first.rate_limited_until).not.toBeNull();
    // Nothing more was asked of Strava after the listing said stop.
    expect(calls.filter((u) => u.pathname.startsWith('/api/v3/activities/'))).toHaveLength(0);
    const status = await request(app).get(api('/strava/status'));
    expect(status.body.rate_limited_until).not.toBeNull();
    expect(status.body.counts.pending).toBe(2);

    // The window resets.
    world.usage = '1,300';
    await query(`UPDATE tracks_strava_accounts SET rate_limited_until = NULL`);
    const second = await runStravaSync(DEFAULT_USER_ID);
    expect(second).toMatchObject({ imported: 2, pending: 0, rate_limited_until: null });

    // A 429 mid-way is a stop too, not a failure.
    world.activities.push({ id: 2003, name: 'Walk C', sport_type: 'Walk', start_date: '2026-12-03T15:00:00Z', gps: true, points: walk(38, -122.5) });
    world.limited = true;
    const third = await runStravaSync(DEFAULT_USER_ID);
    expect(third.rate_limited_until).not.toBeNull();
    expect((await request(app).get(api('/strava/status'))).body.last_error).toBeNull();
  });

  it('does not bring back a deleted track', async () => {
    await connect();
    world.activities = [
      { id: 3001, name: 'Walk', sport_type: 'Walk', start_date: '2026-12-05T15:00:00Z', gps: true, points: walk(37.8, -122.5) },
    ];
    await runStravaSync(DEFAULT_USER_ID);
    const { rows } = await query(`SELECT id FROM tracks WHERE user_id = $1`, [DEFAULT_USER_ID]);
    expect((await request(app).delete(api(`/${rows[0].id}`))).status).toBe(200);

    // Even a listing from the beginning doesn't import it again.
    await query(`UPDATE tracks_strava_accounts SET listed_through = NULL`);
    const again = await runStravaSync(DEFAULT_USER_ID);
    expect(again.imported).toBe(0);
    expect((await query(`SELECT COUNT(*)::int AS n FROM tracks`)).rows[0].n).toBe(0);
  });

  it('keeps the Strava link through a backup and restore', async () => {
    await connect();
    world.activities = [
      { id: 4001, name: 'Walk', sport_type: 'Walk', start_date: '2026-12-05T15:00:00Z', gps: true, points: walk(37.8, -122.5) },
    ];
    await runStravaSync(DEFAULT_USER_ID);
    const payload = await exportPluginData(DEFAULT_USER_ID);
    const row = (payload.tracks.checkins as Record<string, any>[])[0];
    expect(row.strava_activity_id).toBe('4001');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM tracks_strava_activities');
      await client.query('DELETE FROM tracks');
      // An inline (v1-shaped) row is enough to exercise the link.
      const detail = { ...row, file: undefined, geometry: [[-122.5, 37.8], [-122.5, 37.801]], points: null };
      const counts = await importPluginData(client, DEFAULT_USER_ID, { tracks: { ...payload.tracks, checkins: [detail] } });
      await client.query('COMMIT');
      expect(counts.tracks.inserted).toBe(1);
    } finally {
      client.release();
    }
    const link = await query(`SELECT status, track_id FROM tracks_strava_activities WHERE activity_id = 4001`);
    expect(link.rows).toEqual([{ status: 'imported', track_id: row.id }]);
    expect((await runStravaSync(DEFAULT_USER_ID)).imported).toBe(0);
  });

  it("keeps each user's Strava to themselves", async () => {
    await connect();
    const other = await createTestUser('other');
    const theirs = await request(app).get(api('/strava/status')).set('Cookie', other.cookie);
    expect(theirs.body).toMatchObject({ configured: false, connected: false });
    const started = await request(app).post(api('/strava/authorize')).set('Cookie', other.cookie).send({ origin: ORIGIN });
    expect(started.status).toBe(409);
  });

  it('hides a Health workout that a track covers from the timeline', async () => {
    await connect();
    world.activities = [
      { id: 5001, name: 'Morning Walk', sport_type: 'Walk', start_date: '2026-12-10T15:00:00Z', gps: true, points: walk(37.8, -122.5) },
    ];
    await runStravaSync(DEFAULT_USER_ID);
    await query(
      `INSERT INTO health_workouts (user_id, record_uuid, exercise_type, name, started_at, ended_at)
       VALUES ($1, 'w-walk', 'walking', 'Walking', '2026-12-10T14:59:58Z', '2026-12-10T15:00:21Z'),
              ($1, 'w-gym', 'strength', 'Weights', '2026-12-10T18:00:00Z', '2026-12-10T19:00:00Z')`,
      [DEFAULT_USER_ID],
    );
    const timeline = await request(app).get('/api/v1/timeline');
    expect(timeline.status).toBe(200);
    const types = timeline.body.map((r: { type: string }) => r.type).sort();
    expect(types).toEqual(['health', 'tracks']);
    const health = timeline.body.find((r: { type: string }) => r.type === 'health');
    expect(health.data.name).toBe('Weights');
  });

  it('disconnect and remove forget the sign-in but keep the tracks', async () => {
    await connect();
    world.activities = [
      { id: 6001, name: 'Walk', sport_type: 'Walk', start_date: '2026-12-05T15:00:00Z', gps: true, points: walk(37.8, -122.5) },
    ];
    await runStravaSync(DEFAULT_USER_ID);
    expect((await request(app).post(api('/strava/disconnect'))).status).toBe(200);
    expect(calls.some((u) => u.pathname === '/oauth/deauthorize')).toBe(true);
    expect((await request(app).get(api('/strava/status'))).body).toMatchObject({ configured: true, connected: false });
    await expect(runStravaSync(DEFAULT_USER_ID)).rejects.toThrow(/Connect your Strava account/);

    expect((await request(app).delete(api('/strava'))).status).toBe(200);
    expect((await request(app).get(api('/strava/status'))).body.configured).toBe(false);
    expect((await query(`SELECT COUNT(*)::int AS n FROM tracks`)).rows[0].n).toBe(1);
    const { rows } = await query(`SELECT id FROM tracks`);
    expect(fs.existsSync(storedTrackPath(DEFAULT_USER_ID, rows[0].id)!)).toBe(true);
  });
});
