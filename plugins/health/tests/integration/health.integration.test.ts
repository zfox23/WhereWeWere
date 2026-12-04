/**
 * Health plugin end to end: the Life Dashboard webhook (signatures, resends,
 * buckets, running daily totals, deletions), the read APIs, the timeline,
 * day summaries, the sleep enrichment through the health bus, backups.
 */

import crypto from 'crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../../server/src/index';
import { query } from '../../../../server/src/db';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';
import { createTestUser } from '../../../../server/tests/helpers/auth';
import { deletePluginData, exportPluginData, importPluginData } from '../../../../server/src/plugins/backup';
import { pool } from '../../../../server/src/db';
import { drainUser } from '../../services/payloads';
import { server as healthServer } from '../../server';

const app = createApp();
const DAY = '2026-10-04';
const SAMSUNG = 'com.sec.android.app.shealth';

describe('Health plugin (integration)', () => {
  let hook = '';

  beforeAll(async () => {
    await setupIntegrationDatabase();
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    const token = await query('SELECT webhook_token FROM users WHERE id = $1', [DEFAULT_USER_ID]);
    hook = `/api/v1/webhook/health/${token.rows[0].webhook_token}`;
    // Timezone fallback for data before any check-in.
    await query(
      `INSERT INTO plugin_settings (user_id, plugin_id, key, value) VALUES ($1, 'health', 'timezone', '"America/New_York"'::jsonb)`,
      [DEFAULT_USER_ID],
    );
  });

  afterAll(async () => {
    await teardownIntegrationDatabase();
  });

  /** POST a body as the phone does (optionally signed) and wait for processing. */
  async function send(body: Record<string, unknown>, secret?: string, signature?: string) {
    const raw = JSON.stringify(body);
    let req = request(app).post(hook).unset('Cookie').set('Content-Type', 'application/json; charset=utf-8');
    const sig = signature ?? (secret ? `sha256=${crypto.createHmac('sha256', secret).update(raw).digest('hex')}` : undefined);
    if (sig) req = req.set('X-Signature', sig);
    const res = await req.send(raw);
    await drainUser(DEFAULT_USER_ID);
    return res;
  }

  let seq = 0;
  function payload(extra: Record<string, unknown>, timestamp = '2026-10-04T20:00:00Z') {
    seq += 1;
    return { timestamp, app_version: '1.31.0', source: 'health_connect', sequence: seq, ...extra };
  }

  function hrBuckets(start: string, values: number[], complete?: boolean, everyMinutes = 1) {
    return values.map((v, i) => {
      const at = new Date(Date.parse(start) + i * everyMinutes * 60_000);
      return {
        bucket_start: at.toISOString(),
        bucket_end: new Date(at.getTime() + 60_000).toISOString(),
        sample_count: 2,
        avg: v,
        min: v - 2,
        max: v + 2,
        sources: [SAMSUNG],
        ...(complete ? { complete } : {}),
      };
    });
  }

  describe('webhook', () => {
    it('404s an unknown token and rejects non-JSON', async () => {
      const bad = await request(app).post('/api/v1/webhook/health/nope').unset('Cookie').send({ test: true });
      expect(bad.status).toBe(404);
      const text = await request(app).post(hook).unset('Cookie').set('Content-Type', 'text/plain').send('hi');
      expect(text.status).toBe(400);
    });

    it('accepts unsigned payloads while no secret is set, and logs test pings', async () => {
      const res = await send({ test: true, source: 'health_connect' });
      expect(res.status).toBe(204);
      const status = await request(app).get('/api/v1/health/status');
      expect(status.body).toMatchObject({ has_secret: false, payloads: 1, pending: 0, failed: 0 });
      expect(status.body.last.is_test).toBe(true);
    });

    it('requires a valid signature once a secret exists', async () => {
      const created = await request(app).post('/api/v1/health/secret');
      const secret = created.body.secret as string;
      expect(secret).toMatch(/^[0-9a-f]{64}$/);
      expect((await request(app).get('/api/v1/health/secret')).body.secret).toBe(secret);

      const body = payload({ daily_totals: [{ date: DAY, steps: 100 }] });
      expect((await send(body)).status).toBe(401);
      expect((await send(body, undefined, 'sha256=deadbeef')).status).toBe(401);
      expect((await send(body, 'wrong-secret')).status).toBe(401);
      expect((await send(body, secret)).status).toBe(204);
      const totals = await query('SELECT steps FROM health_daily_totals WHERE user_id = $1', [DEFAULT_USER_ID]);
      expect(totals.rows).toEqual([{ steps: 100 }]);

      await request(app).delete('/api/v1/health/secret');
      expect((await send(payload({ daily_totals: [{ date: DAY, steps: 200 }] }))).status).toBe(204);
    });

    it('stores a resent payload only once', async () => {
      const body = payload({ heart_rate: hrBuckets(`${DAY}T12:00:00Z`, [70]) });
      expect((await send(body)).status).toBe(204);
      expect((await send(body)).status).toBe(204);
      const rows = await query('SELECT sample_count FROM health_buckets WHERE user_id = $1', [DEFAULT_USER_ID]);
      expect(rows.rows).toEqual([{ sample_count: 2 }]);
      const payloads = await query('SELECT COUNT(*)::int AS n, COUNT(body)::int AS bodies FROM health_payloads');
      // The body is dropped once processed; the hash stays for dedupe.
      expect(payloads.rows[0]).toEqual({ n: 1, bodies: 0 });
    });
  });

  describe('storage rules', () => {
    it('combines partial buckets and lets a complete one replace the window', async () => {
      await send(payload({ heart_rate: hrBuckets(`${DAY}T12:00:00Z`, [60]) }));
      await send(payload({ heart_rate: [{ ...hrBuckets(`${DAY}T12:00:00Z`, [90])[0], sample_count: 1, sources: ['other'] }] }));
      let row = (await query('SELECT avg, min, max, sample_count, sources FROM health_buckets')).rows[0];
      expect(row).toMatchObject({ avg: 70, min: 58, max: 92, sample_count: 3 });
      expect(row.sources.sort()).toEqual(['other', SAMSUNG].sort());

      const steps = (total: number, complete: boolean) => [{
        bucket_start: `${DAY}T12:00:00Z`, bucket_end: `${DAY}T12:15:00Z`, sample_count: 3, total, ...(complete ? { complete } : {}),
      }];
      await send(payload({ steps: steps(100, true) }));
      await send(payload({ steps: steps(20, false) }));
      row = (await query(`SELECT total FROM health_buckets WHERE metric = 'steps'`)).rows[0];
      expect(row.total).toBe(120);
      await send(payload({ steps: steps(150, true) }));
      row = (await query(`SELECT total FROM health_buckets WHERE metric = 'steps'`)).rows[0];
      expect(row.total).toBe(150);
    });

    it('keeps the running daily total from the newest payload', async () => {
      await send(payload({ daily_totals: [{ date: DAY, steps: 5000 }] }, `${DAY}T18:00:00Z`));
      // An older payload arriving late from the outbox does not win.
      await send(payload({ daily_totals: [{ date: DAY, steps: 3000 }] }, `${DAY}T12:00:00Z`));
      await send(payload({ daily_totals: [{ date: DAY, steps: 7000, distance_meters: 5200.0 }] }, `${DAY}T21:00:00Z`));
      const row = (await query('SELECT steps, distance_m FROM health_daily_totals')).rows[0];
      expect(row).toEqual({ steps: 7000, distance_m: 5200 });
    });

    it('deletes records, including every sample of a multi-sample record', async () => {
      await send(payload({
        heart_rate: [
          { bpm: 60, time: `${DAY}T10:00:00Z`, uuid: 'rec#1', source: SAMSUNG },
          { bpm: 61, time: `${DAY}T10:01:00Z`, uuid: 'rec#2', source: SAMSUNG },
          { bpm: 62, time: `${DAY}T10:02:00Z`, uuid: 'record2#3', source: SAMSUNG },
        ],
        weight: [{ kilograms: 80.5, time: `${DAY}T07:00:00Z`, uuid: 'w1' }],
        exercise: [{ name: 'walking', start_time: `${DAY}T15:00:00Z`, end_time: `${DAY}T15:30:00Z`, uuid: 'ex1' }],
      }));
      expect((await query('SELECT COUNT(*)::int AS n FROM health_measurements')).rows[0].n).toBe(4);
      await send(payload({
        deleted_records: [{ type: 'heart_rate', uuid: 'rec' }, { type: 'weight', uuid: 'w1' }, { type: 'exercise', uuid: 'ex1' }],
      }));
      const left = await query('SELECT record_uuid FROM health_measurements');
      expect(left.rows).toEqual([{ record_uuid: 'record2#3' }]);
      expect((await query('SELECT COUNT(*)::int AS n FROM health_workouts')).rows[0].n).toBe(0);
    });

    it('labels data with the zone of the latest check-in, or the record offset when they disagree', async () => {
      // A location check-in is a timezone anchor.
      const venue = await query(
        `INSERT INTO venues (name, latitude, longitude, city, country) VALUES ('Cafe', 52.37, 4.89, 'Amsterdam', 'NL') RETURNING id`,
      );
      await query(
        `INSERT INTO checkins (user_id, venue_id, checked_in_at, checkin_timezone) VALUES ($1, $2, $3, 'Europe/Amsterdam')`,
        [DEFAULT_USER_ID, venue.rows[0].id, '2026-10-01T10:00:00Z'],
      );
      await send(payload({
        weight: [
          { kilograms: 80.0, time: `${DAY}T07:00:00Z`, uuid: 'a', metadata: { zone_offset: '+02:00' } },
          { kilograms: 80.0, time: `${DAY}T08:00:00Z`, uuid: 'b', metadata: { zone_offset: '-04:00' } },
        ],
        heart_rate: hrBuckets(`${DAY}T12:00:00Z`, [70]),
      }));
      const zones = await query('SELECT record_uuid, timezone FROM health_measurements ORDER BY record_uuid');
      expect(zones.rows).toEqual([
        { record_uuid: 'a', timezone: 'Europe/Amsterdam' },
        { record_uuid: 'b', timezone: 'Etc/GMT+4' },
      ]);
      expect((await query('SELECT timezone FROM health_buckets')).rows[0].timezone).toBe('Europe/Amsterdam');
    });
  });

  describe('reading', () => {
    beforeEach(async () => {
      await send(payload({
        daily_totals: [{ date: DAY, steps: 8421, distance_meters: 6210.4, active_calories: 412.0 }],
        // 9:00-9:15 New York time, every 5 minutes.
        heart_rate: hrBuckets(`${DAY}T13:00:00Z`, [64, 70, 120, 110], undefined, 5),
        steps: [
          { bucket_start: `${DAY}T13:00:00Z`, bucket_end: `${DAY}T13:15:00Z`, sample_count: 5, total: 900.0, complete: true },
          { bucket_start: `${DAY}T13:15:00Z`, bucket_end: `${DAY}T13:30:00Z`, sample_count: 5, total: 300.0, complete: true },
          { bucket_start: `${DAY}T15:00:00Z`, bucket_end: `${DAY}T15:15:00Z`, sample_count: 5, total: 50.0, complete: true },
        ],
        oxygen_saturation: [{ percentage: 97.0, time: `${DAY}T08:00:00Z`, uuid: 'o1' }],
        exercise: [{
          type: '56', name: 'running', start_time: `${DAY}T13:00:00Z`, end_time: `${DAY}T13:30:00Z`,
          duration_seconds: 1800, kcal: 300.0, meters: 5000.0, uuid: 'run1', source: SAMSUNG,
        }],
      }));
    });

    it('serves series and per-day trends', async () => {
      const hr = await request(app).get('/api/v1/health/series').query({
        metric: 'heart_rate', from: `${DAY}T12:00:00Z`, to: `${DAY}T14:00:00Z`, step: 10,
      });
      expect(hr.status).toBe(200);
      expect(hr.body.points.map((p: { avg: number }) => p.avg)).toEqual([67, 115]);
      expect(hr.body.points[1]).toMatchObject({ min: 108, max: 122 });

      const steps = await request(app).get('/api/v1/health/series').query({
        metric: 'steps', from: `${DAY}T00:00:00Z`, to: `${DAY}T23:59:00Z`, step: 60,
      });
      expect(steps.body.points.map((p: { total: number }) => p.total)).toEqual([1200, 50]);

      expect((await request(app).get('/api/v1/health/series').query({ metric: 'bogus', from: DAY, to: DAY })).status).toBe(400);

      const trends = await request(app).get('/api/v1/health/trends').query({ from: '2026-10-01', to: '2026-10-31' });
      expect(trends.status).toBe(200);
      expect(trends.body.days).toEqual([expect.objectContaining({
        date: DAY, steps: 8421, distance_m: 6210.4, active_kcal: 412, hr_avg: 91, hr_low: 64, hr_high: 120,
        spo2: 97, workouts: 1, workout_minutes: 30,
      })]);
      expect((await request(app).get('/api/v1/health/stats/earliest')).body.date).toBe(DAY);
    });

    it('shows workouts on the timeline and in detail with their heart rate', async () => {
      const timeline = await request(app).get('/api/v1/timeline');
      const rows = timeline.body.filter((r: { type: string }) => r.type === 'health');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ timezone: 'America/New_York', data: { name: 'running', meters: 5000, kcal: 300 } });

      const search = await request(app).get('/api/v1/timeline').query({ q: 'runn' });
      expect(search.body.filter((r: { type: string }) => r.type === 'health')).toHaveLength(1);

      const detail = await request(app).get(`/api/v1/health/workouts/${rows[0].id}`);
      expect(detail.status).toBe(200);
      expect(detail.body).toMatchObject({ label: 'Running', duration_s: 1800 });
      expect(detail.body.heart_rate.map((p: { avg: number }) => p.avg)).toEqual([64, 70, 120, 110]);
      expect((await request(app).get('/api/v1/health/workouts/not-a-uuid')).status).toBe(404);
    });

    it('contributes stats, charts and the workout to the day summary', async () => {
      const strip = await request(app).get(`/api/v1/day-summaries?dates=${DAY}`);
      const stats = strip.body.days[DAY].plugins.health.stats;
      expect(stats.find((s: { key: string }) => s.key === 'steps')).toMatchObject({ value: 8421, display: '8,421', strip: true });
      expect(stats.find((s: { key: string }) => s.key === 'hr_avg')).toMatchObject({ value: 91, display: '91 bpm' });

      const full = await request(app).get(`/api/v1/day-summaries/${DAY}`);
      const health = full.body.plugins.health;
      expect(health.highlights[0]).toMatchObject({ title: 'Running', href: expect.stringMatching(/^\/health\/workouts\//) });
      const line = health.charts.find((c: { kind: string }) => c.kind === 'line');
      expect(line).toMatchObject({ dots: false, min: 60, max: 120 });
      const bars = health.charts.find((c: { kind: string }) => c.kind === 'bars');
      expect(bars.bars).toEqual([
        { label: '9 AM', value: 1200, display: '1,200' },
        { label: '11 AM', value: 50, display: '50' },
      ]);
    });

    it('keeps one user out of another user\'s health data', async () => {
      const other = await createTestUser('other');
      const res = await request(app).get('/api/v1/health/trends').query({ from: '2026-10-01', to: '2026-10-31' }).set('Cookie', other.cookie);
      expect(res.body.days).toEqual([]);
      const timeline = await request(app).get('/api/v1/timeline').set('Cookie', other.cookie);
      expect(timeline.body.filter((r: { type: string }) => r.type === 'health')).toHaveLength(0);
    });

    it('round-trips through a backup', async () => {
      const exported = await exportPluginData(DEFAULT_USER_ID);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await deletePluginData(client, DEFAULT_USER_ID, ['health']);
        expect((await client.query('SELECT COUNT(*)::int AS n FROM health_buckets')).rows[0].n).toBe(0);
        await importPluginData(client, DEFAULT_USER_ID, { health: exported.health });
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
      const again = await exportPluginData(DEFAULT_USER_ID);
      expect(again.health.checkins).toEqual(exported.health.checkins);
    });
  });

  describe('privacy', () => {
    const failedPayload = (receivedAt: string) => query(
      `INSERT INTO health_payloads (user_id, body_sha256, body, received_at, processed_at, error)
       VALUES ($1, md5(random()::text), '{"heart_rate": []}'::jsonb, $2, $2, 'boom')`,
      [DEFAULT_USER_ID, receivedAt],
    );

    it('deleting health data also removes stored payloads, so nothing re-applies', async () => {
      await send(payload({ daily_totals: [{ date: DAY, steps: 10 }] }));
      await failedPayload(new Date().toISOString());
      await query(
        `INSERT INTO health_payloads (user_id, body_sha256, body) VALUES ($1, 'pending', '{"daily_totals": [{"date": "${DAY}", "steps": 99}]}'::jsonb)`,
        [DEFAULT_USER_ID],
      );
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await deletePluginData(client, DEFAULT_USER_ID, ['health']);
        await client.query('COMMIT');
      } finally {
        client.release();
      }
      expect((await query('SELECT COUNT(*)::int AS n FROM health_payloads')).rows[0].n).toBe(0);
      await drainUser(DEFAULT_USER_ID);
      expect((await query('SELECT COUNT(*)::int AS n FROM health_daily_totals')).rows[0].n).toBe(0);
    });

    it('purges failed payloads (and their raw bodies) after 30 days', async () => {
      await failedPayload(new Date(Date.now() - 31 * 86_400_000).toISOString());
      await failedPayload(new Date(Date.now() - 2 * 86_400_000).toISOString());
      await send(payload({ test: true }));
      const left = await query(`SELECT COUNT(*)::int AS n FROM health_payloads WHERE error IS NOT NULL`);
      expect(left.rows[0].n).toBe(1);
    });

    it('marks heart rate and workouts personal in the day summary', async () => {
      await send(payload({
        heart_rate: hrBuckets(`${DAY}T13:00:00Z`, [60, 70], undefined, 5),
        exercise: [{ name: 'walking', start_time: `${DAY}T15:00:00Z`, end_time: `${DAY}T15:30:00Z`, uuid: 'ex1' }],
      }));
      const full = await request(app).get(`/api/v1/day-summaries/${DAY}`);
      const health = full.body.plugins.health;
      for (const key of ['hr_avg', 'hr_low']) {
        expect(health.stats.find((s: { key: string }) => s.key === key).personal).toBe(true);
      }
      expect(health.highlights[0].personal).toBe(true);
    });

    it('leaves heart rate out of the AI summary', async () => {
      await send(payload({
        daily_totals: [{ date: DAY, steps: 8421, distance_meters: 6210.4 }],
        heart_rate: hrBuckets(`${DAY}T13:00:00Z`, [60, 70], undefined, 5),
      }));
      const rows = await healthServer.llm!.gather(DEFAULT_USER_ID, DAY, DAY);
      const lines = rows.flatMap((r) => healthServer.llm!.toLines(r));
      expect(lines).toEqual([`- ${DAY}: 8,421 steps, 6.2 km on foot`]);
      expect(JSON.stringify(rows)).not.toMatch(/hr_|heart/);
    });
  });

  describe('sleep enrichment', () => {
    async function sleepEntry() {
      const r = await query(
        `INSERT INTO sleep_entries (user_id, sleep_as_android_id, sleep_timezone, started_at, ended_at)
         VALUES ($1, 1, 'America/New_York', '2026-10-04T03:00:00Z', '2026-10-04T11:00:00Z') RETURNING id`,
        [DEFAULT_USER_ID],
      );
      return r.rows[0].id as string;
    }

    const night = (source: string, uuid: string) => ({
      session_end_time: '2026-10-04T11:05:00Z',
      duration_seconds: 8 * 3600,
      uuid,
      source,
      stages: [
        { stage: 'light', start_time: '2026-10-04T03:05:00Z', end_time: '2026-10-04T04:00:00Z', duration_seconds: 3300 },
        { stage: 'deep', start_time: '2026-10-04T04:00:00Z', end_time: '2026-10-04T05:30:00Z', duration_seconds: 5400 },
        { stage: 'rem', start_time: '2026-10-04T05:30:00Z', end_time: '2026-10-04T06:15:00Z', duration_seconds: 2700 },
        { stage: 'awake', start_time: '2026-10-04T06:15:00Z', end_time: '2026-10-04T06:25:00Z', duration_seconds: 600 },
      ],
    });

    // A watch-like night: in bed 03:00-11:00, asleep from 03:10 for five
    // 90-minute cycles (light 30, deep 20, light 15, REM 20, light 5), then awake.
    const realNight = (source: string, uuid: string) => {
      const stages: { stage: string; start_time: string; end_time: string }[] = [];
      let t = Date.parse('2026-10-04T03:10:00Z');
      const push = (stage: string, minutes: number) => {
        stages.push({ stage, start_time: new Date(t).toISOString(), end_time: new Date(t + minutes * 60000).toISOString() });
        t += minutes * 60000;
      };
      for (let i = 0; i < 5; i++) { push('light', 30); push('deep', 20); push('light', 15); push('rem', 20); push('light', 5); }
      push('awake', 10);
      return { session_end_time: '2026-10-04T10:50:00Z', duration_seconds: 460 * 60, uuid, source, stages };
    };

    it('attaches Sleep as Android stages and overnight heart rate to the matching entry', async () => {
      const id = await sleepEntry();
      await send(payload({
        sleep: [night('com.urbandroid.sleep', 'saa-1')],
        heart_rate: hrBuckets('2026-10-04T05:00:00Z', [52, 54, 50]),
      }));

      const res = await request(app).get(`/api/v1/sleep-entries/${id}/night`);
      expect(res.status).toBe(200);
      expect(res.body.session.source).toBe('com.urbandroid.sleep');
      // Both charts span the entry and the stages.
      expect(res.body.from).toBe('2026-10-04T03:00:00.000Z');
      expect(res.body.to).toBe('2026-10-04T11:05:00.000Z');
      expect(res.body.session.summary).toEqual({ deep: 90, light: 55, rem: 45, awake: 10, other: 0 });
      expect(res.body.session.stages).toHaveLength(4);
      expect(res.body.heart_rate).toHaveLength(1);
      expect(res.body.heart_rate[0].avg).toBeCloseTo(52);

      const day = await request(app).get(`/api/v1/day-summaries?dates=${DAY}`);
      const sleepStats = day.body.days[DAY].plugins.sleep.stats;
      // Shown on the entry, but 47% deep with 3 stage changes is no real
      // night: left out of the day's stage stats.
      expect(sleepStats.find((s: { key: string }) => s.key === 'minutes')).toBeTruthy();
      expect(sleepStats.find((s: { key: string }) => s.key === 'deep_minutes')).toBeUndefined();

      // Deleted in Health Connect: the stages go away.
      await send(payload({ deleted_records: [{ type: 'sleep', uuid: 'saa-1' }] }));
      const after = await request(app).get(`/api/v1/sleep-entries/${id}/night`);
      expect(after.body.session).toBeNull();
    });

    it("shows Samsung Health's hypnogram, merged across its split sessions, over Sleep as Android's unstaged night", async () => {
      const id = await sleepEntry();
      const at = (hm: string) => `2026-10-04T${hm}:00Z`;
      await send(payload({
        sleep: [
          { session_end_time: at('11:00'), duration_seconds: 8 * 3600, uuid: 'saa-3', source: 'com.urbandroid.sleep',
            stages: [{ stage: 'sleeping', start_time: at('03:00'), end_time: at('11:00') }] },
          { session_end_time: at('06:00'), duration_seconds: 2.5 * 3600, uuid: 'sh-a', source: SAMSUNG,
            stages: [
              { stage: 'light', start_time: at('03:30'), end_time: at('04:30') },
              { stage: 'deep', start_time: at('04:30'), end_time: at('06:00') },
            ] },
          { session_end_time: at('10:30'), duration_seconds: 4 * 3600, uuid: 'sh-b', source: SAMSUNG,
            stages: [
              { stage: 'rem', start_time: at('06:30'), end_time: at('07:30') },
              { stage: 'awake', start_time: at('07:30'), end_time: at('07:45') },
              { stage: 'light', start_time: at('07:45'), end_time: at('10:30') },
            ] },
        ],
      }));
      const stored = await query('SELECT record_uuid FROM sleep_hc_sessions ORDER BY record_uuid');
      expect(stored.rows.map((r) => r.record_uuid)).toEqual(['saa-3', 'sh-a', 'sh-b']);

      const res = await request(app).get(`/api/v1/sleep-entries/${id}/night`);
      expect(res.body.session).toMatchObject({ source: SAMSUNG, started_at: at('03:30').replace('Z', '.000Z'), ended_at: at('10:30').replace('Z', '.000Z') });
      expect(res.body.session.stages.map((s: { stage: string }) => s.stage)).toEqual(['light', 'deep', 'rem', 'awake', 'light']);
      expect(res.body.session.summary).toEqual({ deep: 90, light: 225, rem: 60, awake: 15, other: 0 });

      const day = await request(app).get(`/api/v1/day-summaries?dates=${DAY}`);
      const sleepStats = day.body.days[DAY].plugins.sleep.stats;
      // Too few stage changes for a real night: left out of the stats.
      expect(sleepStats.find((s: { key: string }) => s.key === 'rem_minutes')).toBeUndefined();
    });

    it('summarizes stages, coverage and overnight heart rate on the Profile stats, leaving out implausible stages', async () => {
      const id = await sleepEntry();
      // The night before: Sleep as Android with the phone off the bed, near
      // seven hours of "deep" sleep.
      const older = await query(
        `INSERT INTO sleep_entries (user_id, sleep_as_android_id, sleep_timezone, started_at, ended_at)
         VALUES ($1, 2, 'America/New_York', '2026-10-03T03:00:00Z', '2026-10-03T11:00:00Z') RETURNING id`,
        [DEFAULT_USER_ID],
      );
      await send(payload({
        sleep: [
          realNight(SAMSUNG, 'sh-stats'),
          { session_end_time: '2026-10-03T11:00:00Z', duration_seconds: 8 * 3600, uuid: 'saa-phone', source: 'com.urbandroid.sleep',
            stages: [
              { stage: 'light', start_time: '2026-10-03T03:00:00Z', end_time: '2026-10-03T03:30:00Z' },
              { stage: 'deep', start_time: '2026-10-03T03:30:00Z', end_time: '2026-10-03T10:20:00Z' },
              { stage: 'rem', start_time: '2026-10-03T10:20:00Z', end_time: '2026-10-03T11:00:00Z' },
            ] },
        ],
        heart_rate: hrBuckets('2026-10-04T05:00:00Z', [52, 54, 50]),
      }));
      const res = await request(app).get('/api/v1/sleep-entries/stats/stages?from=2026-10-01&to=2026-10-31');
      expect(res.status).toBe(200);
      expect(res.body.coverage).toEqual({ nights: 2, staged: 1, implausible: 1 });
      const [phone, staged] = res.body.nights;
      expect(phone).toMatchObject({ id: older.rows[0].id, source: 'com.urbandroid.sleep', metrics: null, hr: null });
      expect(phone.implausible.map((r: { code: string }) => r.code)).toEqual(['deep_share', 'light_share', 'long_deep', 'few_changes']);
      expect(staged).toMatchObject({ id, date: DAY, source: SAMSUNG, implausible: null });
      // In bed 03:00-11:00; asleep 03:10-10:40 (five cycles), then awake.
      expect(staged.metrics).toMatchObject({
        in_bed_minutes: 480,
        asleep_minutes: 450,
        latency_minutes: 10,
        awakenings: 0,
        stages: { deep: 100, light: 250, rem: 100, awake: 10, other: 0 },
      });
      expect(staged.hr.low).toBeCloseTo(52);
      expect(res.body.typical[0]).toMatchObject({ offset_minutes: 0, nights: 1, light: 15 });
      expect(res.body.typical_bin_minutes).toBe(15);

      // The day summary's stage stats (and their baseline) follow the same rule.
      const days = await request(app).get(`/api/v1/day-summaries?dates=2026-10-03,${DAY}`);
      const statsOf = (date: string) => days.body.days[date].plugins.sleep.stats as { key: string; value: number }[];
      expect(statsOf(DAY).find((s) => s.key === 'deep_minutes')).toMatchObject({ value: 100, personal: true });
      expect(statsOf('2026-10-03').find((s) => s.key === 'deep_minutes')).toBeUndefined();
    });

    it('carries the sessions through a sleep backup', async () => {
      await sleepEntry();
      await send(payload({ sleep: [night('com.urbandroid.sleep', 'saa-2')] }));
      const exported = await exportPluginData(DEFAULT_USER_ID);
      expect(exported.sleep.extra?.sleep_hc_sessions).toHaveLength(1);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await deletePluginData(client, DEFAULT_USER_ID, ['sleep']);
        expect((await client.query('SELECT COUNT(*)::int AS n FROM sleep_hc_sessions')).rows[0].n).toBe(0);
        await importPluginData(client, DEFAULT_USER_ID, { sleep: exported.sleep });
        await client.query('COMMIT');
      } finally {
        client.release();
      }
      const restored = await query('SELECT record_uuid, stages FROM sleep_hc_sessions');
      expect(restored.rows[0].record_uuid).toBe('saa-2');
      expect(restored.rows[0].stages).toHaveLength(4);
    });
  });
});
