/**
 * Per-day summaries across plugins: the timeline strip batch, the full day
 * (with the 30-day comparison), the AI one-liner, and user isolation.
 */

import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/index';
import { query } from '../../src/db';
import {
  DEFAULT_USER_ID as A,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../helpers/testDb';
import { createTestUser, type TestUser } from '../helpers/auth';
import * as llmClient from '../../src/services/llmClient';

const app = createApp();
const DAY = '2026-03-14';

async function seedVenue(name: string): Promise<string> {
  const r = await query(
    `INSERT INTO venues (name, latitude, longitude, city, country) VALUES ($1, 40.7128, -74.006, 'New York', 'US') RETURNING id`,
    [name],
  );
  return r.rows[0].id;
}

async function seedLocation(userId: string, venueId: string, at: string, tz = 'America/New_York') {
  await query(
    `INSERT INTO checkins (user_id, venue_id, checked_in_at, checkin_timezone) VALUES ($1, $2, $3, $4)`,
    [userId, venueId, at, tz],
  );
}

async function seedMood(userId: string, at: string, mood: number) {
  await query(
    `INSERT INTO mood_checkins (user_id, mood, note, checked_in_at, mood_timezone) VALUES ($1, $2, 'fine day', $3, 'America/New_York')`,
    [userId, mood, at],
  );
}

async function seedScrobble(userId: string, at: string, title: string, artist: string) {
  await query(
    `INSERT INTO music_scrobbles (user_id, played_at, title, artists, track_length, listened_for, timezone)
     VALUES ($1, $2, $3, ARRAY[$4], 240, 240, 'America/New_York')`,
    [userId, at, title, artist],
  );
}

describe('Day summaries (integration)', () => {
  let b: TestUser;

  beforeAll(async () => {
    await setupIntegrationDatabase();
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    b = await createTestUser('bea');
    const venue = await seedVenue('Corner Cafe');
    const park = await seedVenue('Central Park');
    // 9am and 1pm New York time on DAY.
    await seedLocation(A, venue, `${DAY}T13:00:00Z`);
    await seedLocation(A, park, `${DAY}T17:00:00Z`);
    // 11pm New York on DAY is already the next day in UTC: still DAY locally.
    await seedLocation(A, venue, '2026-03-15T03:00:00Z');
    await seedMood(A, `${DAY}T14:00:00Z`, 4);
    await seedMood(A, `${DAY}T22:00:00Z`, 2);
    await seedScrobble(A, `${DAY}T15:00:00Z`, 'Song One', 'Band');
    await seedScrobble(A, `${DAY}T15:04:00Z`, 'Song One', 'Band');
    await seedScrobble(A, `${DAY}T15:08:00Z`, 'Song Two', 'Other Band');
    // The night before (ends on DAY morning) belongs to DAY.
    await query(
      `INSERT INTO sleep_entries (user_id, sleep_as_android_id, sleep_timezone, started_at, ended_at, rating)
       VALUES ($1, 1, 'America/New_York', '2026-03-14T03:30:00Z', '2026-03-14T11:00:00Z', 4)`,
      [A],
    );
    await query(
      `INSERT INTO plugin_checkins (plugin_id, user_id, checked_in_at, checkin_timezone, data)
       VALUES ('scuba', $1, $2, 'UTC', '{"place": "Reef", "depth": 18, "bottom_time": 42}'::jsonb)`,
      [A, `${DAY}T16:00:00Z`],
    );
    // Baseline: one song a day on 3 of the previous 30 days.
    for (const d of ['2026-03-01', '2026-03-05', '2026-03-10']) {
      await seedScrobble(A, `${d}T15:00:00Z`, 'Old Song', 'Band');
    }
    // B's data on the same day must never show up for A.
    await seedLocation(b.id, venue, `${DAY}T13:30:00Z`);
    await seedMood(b.id, `${DAY}T14:30:00Z`, 1);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await teardownIntegrationDatabase();
  });

  it('returns strip stats for each requested date, local-date grouped', async () => {
    const res = await request(app).get(`/api/v1/day-summaries?dates=${DAY},2026-03-13,bogus`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.days).sort()).toEqual(['2026-03-13', DAY]);
    expect(res.body.days['2026-03-13'].plugins).toEqual({});

    const day = res.body.days[DAY].plugins;
    const stat = (plugin: string, key: string) => day[plugin].stats.find((s: { key: string }) => s.key === key);
    expect(stat('location', 'places').value).toBe(2);
    expect(stat('mood', 'avg_mood').value).toBe(3);
    expect(stat('music', 'plays').value).toBe(3);
    expect(stat('music', 'minutes').value).toBe(12);
    expect(stat('sleep', 'minutes').value).toBe(450);
    expect(stat('scuba', 'dives').value).toBe(1);
    // Strip data stays light: no highlights or map data.
    expect(day.location.highlights).toBeUndefined();
    expect(res.body.days[DAY].narrative).toBeNull();
  });

  it('returns the full day with highlights, map, charts and comparisons', async () => {
    const res = await request(app).get(`/api/v1/day-summaries/${DAY}`);
    expect(res.status).toBe(200);
    const { plugins, comparisons } = res.body;
    expect(plugins.location.highlights.map((h: { title: string }) => h.title)).toEqual([
      'Corner Cafe',
      'Central Park',
      'Corner Cafe',
    ]);
    expect(plugins.location.geo.points).toHaveLength(3);
    expect(plugins.mood.charts[0].points.map((p: { value: number }) => p.value)).toEqual([4, 2]);
    expect(plugins.music.highlights[0]).toMatchObject({ title: 'Song One', subtitle: 'Band · 2 plays' });
    expect(plugins.music.events).toHaveLength(1);
    expect(plugins.sleep.events[0].end).toBe('2026-03-14T11:00:00.000Z');

    const plays = comparisons.find((c: { plugin_id: string; key: string }) => c.plugin_id === 'music' && c.key === 'plays');
    expect(plays).toMatchObject({ value: 3, baseline_days: 3 });
    expect(plays.baseline).toBeCloseTo(3 / 30);
    expect(res.body.llm_configured).toBe(false);
  });

  it('keeps each user to their own data', async () => {
    const res = await request(app).get(`/api/v1/day-summaries?dates=${DAY}`).set('Cookie', b.cookie);
    expect(res.status).toBe(200);
    const day = res.body.days[DAY].plugins;
    expect(Object.keys(day).sort()).toEqual(['location', 'mood']);
    expect(day.mood.stats[0].value).toBe(1);
  });

  it('scores each day\'s energy against the previous 90 days', async () => {
    const res = await request(app).get(`/api/v1/day-summaries/energy?from=2026-03-13&to=${DAY}`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.days).sort()).toEqual(['2026-03-13', DAY]);
    // DAY is the busiest day on record: places, check-ins and listening rank
    // at the top. Movement is only the dive, and with no earlier dives to
    // compare it with it sits in the middle.
    const day = res.body.days[DAY];
    expect(day.parts).toEqual({ movement: 0.5, places: 1, checkins: 1, listening: 1 });
    expect(day.score).toBe(0.875);
    expect(Object.keys(day.parts).sort()).toEqual(['checkins', 'listening', 'movement', 'places']);
    // The day before had nothing logged.
    expect(res.body.days['2026-03-13'].score).toBe(0);
  });

  it('keeps energy to the signed-in user and checks its range', async () => {
    const res = await request(app).get(`/api/v1/day-summaries/energy?from=${DAY}&to=${DAY}`).set('Cookie', b.cookie);
    expect(res.status).toBe(200);
    expect(res.body.days[DAY].parts.listening).toBe(0);
    expect((await request(app).get('/api/v1/day-summaries/energy?from=2026-03-14&to=2026-03-01')).status).toBe(400);
    expect((await request(app).get('/api/v1/day-summaries/energy?from=2025-01-01&to=2026-03-01')).status).toBe(400);
  });

  it('rejects an invalid date', async () => {
    expect((await request(app).get('/api/v1/day-summaries/2026-02-30')).status).toBe(400);
  });

  it('writes, saves and shows the one-liner', async () => {
    vi.spyOn(llmClient, 'getLlmSettings').mockResolvedValue({
      api_url: 'http://llm.test/v1',
      model: 'test-model',
      reasoning_level: 'medium',
      context_window: 32768,
      image_support: false,
    });
    const call = vi.spyOn(llmClient, 'callLlm').mockResolvedValue('"You dove the reef and danced to Song One."\n');

    const res = await request(app).post(`/api/v1/day-summaries/${DAY}/narrative`);
    expect(res.status).toBe(200);
    expect(res.body.text).toBe('You dove the reef and danced to Song One.');
    const prompt = call.mock.calls[0][2] as string;
    expect(prompt).toContain('Corner Cafe');
    expect(prompt).toContain('Song One');

    const strip = await request(app).get(`/api/v1/day-summaries?dates=${DAY}`);
    expect(strip.body.days[DAY].narrative).toBe('You dove the reef and danced to Song One.');
    // B sees nothing of A's one-liner.
    const other = await request(app).get(`/api/v1/day-summaries?dates=${DAY}`).set('Cookie', b.cookie);
    expect(other.body.days[DAY].narrative).toBeNull();
  });

  it('refuses the one-liner without an LLM or with nothing logged', async () => {
    expect((await request(app).post(`/api/v1/day-summaries/${DAY}/narrative`)).status).toBe(400);
    vi.spyOn(llmClient, 'getLlmSettings').mockResolvedValue({
      api_url: 'http://llm.test/v1',
      model: 'test-model',
      reasoning_level: 'medium',
      context_window: 32768,
      image_support: false,
    });
    const call = vi.spyOn(llmClient, 'callLlm');
    const res = await request(app).post('/api/v1/day-summaries/2020-01-01/narrative');
    expect(res.status).toBe(400);
    expect(call).not.toHaveBeenCalled();
  });
});
