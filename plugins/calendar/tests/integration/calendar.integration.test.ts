/**
 * Calendar plugin against the test database, with a fake ICS server:
 * adding calendars (masked URLs, bad addresses), syncing (upserts that keep
 * attendance, deletions, history a feed no longer publishes), staying out of
 * the unified timeline, sharing, attendance matching, backups and start-over.
 */

import request from 'supertest';
import { describe, expect, beforeAll, beforeEach, afterAll, it, vi } from 'vitest';

const feeds = new Map<string, string>();
vi.mock('../../../../server/src/services/publicFetch', () => ({
  fetchPublic: vi.fn(async (url: string) => {
    const body = feeds.get(url);
    if (body === undefined) throw new Error('HTTP 404');
    return { contentType: 'text/calendar', body: Buffer.from(body) };
  }),
}));
vi.mock('../../../../server/src/services/photon', () => ({
  searchPlacesByName: vi.fn(async (q: string) =>
    q.includes('12 Main St') ? [{ name: "Luigi's", latitude: 40.0, longitude: -75.0 }] : [],
  ),
  reverseGeocode: vi.fn(async () => ({})),
}));

import { createApp } from '../../../../server/src/index';
import { pool, query } from '../../../../server/src/db';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';
import { createTestUser, type TestUser } from '../../../../server/tests/helpers/auth';
import { deletePluginData, exportPluginData, importPluginData } from '../../../../server/src/plugins/backup';
import { syncUserSources } from '../../services/sync';
import { runCalendarMatching } from '../../services/matching';

const URL_A = 'https://cal.example.com/private-secret-token-abc/basic.ics';
const api = (p: string) => `/api/v1/calendar${p}`;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function stamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function vevent(uid: string, title: string, start: Date, end: Date, extra = ''): string {
  return ['BEGIN:VEVENT', `UID:${uid}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${title}`, extra, 'END:VEVENT']
    .filter(Boolean)
    .join('\r\n');
}

function ics(...events: string[]): string {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Personal', 'X-WR-TIMEZONE:America/New_York', ...events, 'END:VCALENDAR'].join('\r\n');
}

const now = Date.now();
const tomorrow = new Date(Math.floor((now + DAY) / HOUR) * HOUR);
const lastWeek = new Date(Math.floor((now - 7 * DAY) / HOUR) * HOUR);

describe('Calendar plugin', () => {
  const app = createApp();

  beforeAll(async () => {
    await setupIntegrationDatabase();
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    feeds.clear();
  });

  afterAll(async () => {
    await teardownIntegrationDatabase();
  });

  async function addCalendar(body: Record<string, unknown> = {}) {
    return request(app).post(api('/sources')).send({ url: URL_A, ...body });
  }

  it('adds a calendar, masks its address and stores its events', async () => {
    feeds.set(URL_A, ics(vevent('a', 'Dentist', tomorrow, new Date(tomorrow.getTime() + HOUR), 'LOCATION:12 Main St')));
    const res = await addCalendar();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Personal', event_count: 1, show_on_timeline: true, use_in_forecast: true });
    expect(JSON.stringify(res.body)).not.toContain('private-secret-token');

    const list = await request(app).get(api('/sources'));
    expect(list.body).toHaveLength(1);
    expect(list.body[0].url_masked).toBe('https://cal.example.com/….ics');
    expect(JSON.stringify(list.body)).not.toContain('secret');

    const upcoming = await request(app).get(api('/upcoming'));
    expect(upcoming.status).toBe(200);
    expect(upcoming.body.map((e: any) => e.title)).toEqual(['Dentist']);

    expect((await addCalendar()).status).toBe(409);
  });

  it('reports a wrong address without saving it', async () => {
    const missing = await addCalendar({ url: 'https://cal.example.com/nope.ics' });
    expect(missing.status).toBe(400);
    expect(missing.body.error).toMatch(/refused \(HTTP 404\)/);
    feeds.set('https://cal.example.com/page', '<html>hello</html>');
    const html = await addCalendar({ url: 'https://cal.example.com/page' });
    expect(html.status).toBe(400);
    expect(html.body.error).toMatch(/didn't return a calendar/);
    expect((await request(app).post(api('/sources')).send({ url: 'ftp://x' })).status).toBe(400);
    expect((await request(app).get(api('/sources'))).body).toEqual([]);
  });

  it('re-syncs: keeps attendance set by hand, deletes dropped events, keeps history the feed stopped publishing', async () => {
    const old = vevent('old', 'Old dinner', lastWeek, new Date(lastWeek.getTime() + HOUR));
    const keep = vevent('keep', 'Book club', tomorrow, new Date(tomorrow.getTime() + HOUR));
    const drop = vevent('drop', 'Cancelled plan', new Date(tomorrow.getTime() + 2 * HOUR), new Date(tomorrow.getTime() + 3 * HOUR));
    feeds.set(URL_A, ics(old, keep, drop));
    const added = await addCalendar();
    const sourceId = added.body.id;
    const oldRow = (await query(`SELECT id FROM calendar_events WHERE uid = 'old'`)).rows[0];
    expect((await request(app).put(api(`/events/${oldRow.id}/attendance`)).send({ attendance: 'missed' })).status).toBe(200);

    // The feed now only publishes from tomorrow on, without the dropped plan, and renames one.
    feeds.set(URL_A, ics(keep.replace('Book club', 'Book club (Dune)')));
    const [result] = await syncUserSources(DEFAULT_USER_ID, { sourceId });
    expect(result).toMatchObject({ ok: true, events: 2 });
    const rows = (await query(`SELECT uid, title, attendance, attendance_source FROM calendar_events ORDER BY starts_at`)).rows;
    expect(rows).toEqual([
      { uid: 'old', title: 'Old dinner', attendance: 'missed', attendance_source: 'user' },
      { uid: 'keep', title: 'Book club (Dune)', attendance: null, attendance_source: null },
    ]);

    // An identical feed writes nothing.
    const [again] = await syncUserSources(DEFAULT_USER_ID, { sourceId });
    expect(again.unchanged).toBe(true);

    // A broken feed is recorded on the calendar, events stay.
    feeds.delete(URL_A);
    const [broken] = await syncUserSources(DEFAULT_USER_ID, { sourceId });
    expect(broken.ok).toBe(false);
    const source = (await request(app).get(api('/sources'))).body[0];
    expect(source.last_error).toMatch(/HTTP 404/);
    expect(source.last_error).not.toContain('private-secret-token');
    expect((await query(`SELECT COUNT(*)::int AS n FROM calendar_events`)).rows[0].n).toBe(2);
  });

  it('stays out of the unified timeline', async () => {
    feeds.set(URL_A, ics(vevent('a', 'Dentist', lastWeek, new Date(lastWeek.getTime() + HOUR))));
    await addCalendar();
    const all = await request(app).get('/api/v1/timeline');
    expect(all.status).toBe(200);
    expect(all.body.some((r: any) => r.type === 'calendar')).toBe(false);
    const only = await request(app).get('/api/v1/timeline?types=calendar');
    expect(only.status).toBe(200);
    expect(only.body).toEqual([]);
  });

  it('honours the per-calendar switches', async () => {
    feeds.set(URL_A, ics(vevent('a', 'Dentist', tomorrow, new Date(tomorrow.getTime() + HOUR))));
    const { body } = await addCalendar();
    const patched = await request(app).patch(api(`/sources/${body.id}`)).send({ show_on_timeline: false, name: 'Work', color: '#22c55e' });
    expect(patched.body).toMatchObject({ name: 'Work', color: '#22c55e', show_on_timeline: false });
    expect((await request(app).get(api('/upcoming'))).body).toEqual([]);
    expect((await request(app).patch(api(`/sources/${body.id}`)).send({ color: 'red' })).status).toBe(400);
    expect((await request(app).delete(api(`/sources/${body.id}`))).status).toBe(200);
    expect((await query(`SELECT COUNT(*)::int AS n FROM calendar_events`)).rows[0].n).toBe(0);
  });

  describe('sharing', () => {
    let bee: TestUser;
    let eventId: string;

    beforeEach(async () => {
      bee = await createTestUser('bee');
      feeds.set(
        URL_A,
        ics(vevent('a', 'Dentist', tomorrow, new Date(tomorrow.getTime() + HOUR), 'LOCATION:12 Main St\r\nDESCRIPTION:Bring forms')),
      );
      await addCalendar();
      eventId = (await query(`SELECT id FROM calendar_events`)).rows[0].id;
    });

    const via = (p: string) => `/api/v1/sharing/from/${DEFAULT_USER_ID}/via/calendar${p}`;

    it('lets someone read shared calendars, without addresses or matched check-ins', async () => {
      expect((await request(app).get(via('/shared/upcoming')).set('Cookie', bee.cookie)).status).toBe(404);
      await request(app).post('/api/v1/sharing/outgoing').send({ username: 'bee', checkin_types: ['calendar'] });
      const upcoming = await request(app).get(via('/shared/upcoming')).set('Cookie', bee.cookie);
      expect(upcoming.status).toBe(200);
      expect(upcoming.body.map((e: any) => e.title)).toEqual(['Dentist']);
      expect(upcoming.body[0].matched_refs).toBeUndefined();
      expect(JSON.stringify(upcoming.body)).not.toContain('secret');
      const event = await request(app).get(via(`/shared/events/${eventId}`)).set('Cookie', bee.cookie);
      expect(event.status).toBe(200);
      expect(event.body.description).toBe('Bring forms');
      // Only the allowlisted read routes.
      expect((await request(app).get(via('/sources')).set('Cookie', bee.cookie)).status).toBe(404);
      expect((await request(app).get(via(`/events/${eventId}`)).set('Cookie', bee.cookie)).status).toBe(404);
      // The generic shared item route never serves calendar rows.
      expect(
        (await request(app).get(`/api/v1/sharing/from/${DEFAULT_USER_ID}/item/calendar/${eventId}`).set('Cookie', bee.cookie)).status,
      ).toBe(404);
    });

    it('shares calendars under All data, but never hidden ones', async () => {
      await request(app).post('/api/v1/sharing/outgoing').send({ username: 'bee', all_types: true });
      expect((await request(app).get(via('/shared/upcoming')).set('Cookie', bee.cookie)).body).toHaveLength(1);
      const source = (await request(app).get(api('/sources'))).body[0];
      await request(app).patch(api(`/sources/${source.id}`)).send({ show_on_timeline: false });
      expect((await request(app).get(via('/shared/upcoming')).set('Cookie', bee.cookie)).body).toEqual([]);
      expect((await request(app).get(via(`/shared/events/${eventId}`)).set('Cookie', bee.cookie)).status).toBe(404);
    });

    it("keeps one user's calendars from another", async () => {
      expect((await request(app).get(api('/sources')).set('Cookie', bee.cookie)).body).toEqual([]);
      expect((await request(app).get(api(`/events/${eventId}`)).set('Cookie', bee.cookie)).status).toBe(404);
      const source = (await request(app).get(api('/sources'))).body[0];
      expect((await request(app).delete(api(`/sources/${source.id}`)).set('Cookie', bee.cookie)).status).toBe(404);
    });
  });

  it('works out attendance from check-ins near the event', async () => {
    const start = new Date(lastWeek.getTime());
    feeds.set(
      URL_A,
      ics(
        vevent('dinner', "Dinner at Luigi's", start, new Date(start.getTime() + 2 * HOUR), 'LOCATION:Luigi\'s\\, 12 Main St'),
        vevent('online', 'Standup', new Date(start.getTime() - 5 * HOUR), new Date(start.getTime() - 4 * HOUR), 'LOCATION:https://zoom.us/j/1'),
      ),
    );
    await addCalendar();
    const venue = await query(
      `INSERT INTO venues (name, latitude, longitude, created_by) VALUES ('Trattoria Luigi', 40.0005, -75.0, $1) RETURNING id`,
      [DEFAULT_USER_ID],
    );
    const checkin = await query(
      `INSERT INTO checkins (user_id, venue_id, checked_in_at, checkin_timezone) VALUES ($1, $2, $3, 'America/New_York') RETURNING id`,
      [DEFAULT_USER_ID, venue.rows[0].id, new Date(start.getTime() + 15 * 60_000)],
    );

    const totals = await runCalendarMatching(DEFAULT_USER_ID);
    expect(totals.attended).toBe(1);
    expect(totals.unknown).toBe(1); // the online standup, a week ago
    const dinner = (await query(`SELECT id FROM calendar_events WHERE uid = 'dinner'`)).rows[0];
    const res = await request(app).get(api(`/events/${dinner.id}`));
    expect(res.body.attendance).toBe('attended');
    expect(res.body.attendance_source).toBe('auto');
    expect(res.body.matched_refs).toEqual([
      expect.objectContaining({ type: 'location', id: checkin.rows[0].id, label: 'Trattoria Luigi' }),
    ]);
    // A deleted check-in drops out of the matched list.
    await query(`DELETE FROM checkins WHERE id = $1`, [checkin.rows[0].id]);
    expect((await request(app).get(api(`/events/${dinner.id}`))).body.matched_refs).toEqual([]);

    // Day Summary shows it as a kept plan.
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(start);
    const summary = await request(app).get(`/api/v1/day-summaries/${date}`);
    expect(summary.status).toBe(200);
    expect(JSON.stringify(summary.body)).toContain('plans kept');
  });

  it('round-trips through a backup and empties on start-over', async () => {
    feeds.set(URL_A, ics(vevent('a', 'Dentist', lastWeek, new Date(lastWeek.getTime() + HOUR))));
    await addCalendar();
    const row = (await query(`SELECT id FROM calendar_events`)).rows[0];
    await request(app).put(api(`/events/${row.id}/attendance`)).send({ attendance: 'attended' });
    const payload = await exportPluginData(DEFAULT_USER_ID);
    // The secret address stays out of it.
    expect(JSON.stringify(payload.calendar)).not.toContain(URL_A);

    await query(`DELETE FROM calendar_sources`);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await importPluginData(client, DEFAULT_USER_ID, { calendar: payload.calendar });
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    const restored = (await query(`SELECT title, attendance, attendance_source FROM calendar_events`)).rows;
    expect(restored).toEqual([{ title: 'Dentist', attendance: 'attended', attendance_source: 'user' }]);
    // It waits for its address, and isn't synced until then.
    const source = (await request(app).get(api('/sources'))).body[0];
    expect(source).toMatchObject({ event_count: 1, url_masked: null });
    await request(app).patch(api(`/sources/${source.id}`)).send({ url: URL_A }).expect(200);
    expect((await request(app).get(api('/sources'))).body[0].url_masked).toMatch(/^https:/);

    const del = await pool.connect();
    try {
      await deletePluginData(del, DEFAULT_USER_ID, ['calendar']);
    } finally {
      del.release();
    }
    expect((await query(`SELECT COUNT(*)::int AS n FROM calendar_events`)).rows[0].n).toBe(0);
    expect((await query(`SELECT COUNT(*)::int AS n FROM calendar_sources`)).rows[0].n).toBe(1);
  });
});
