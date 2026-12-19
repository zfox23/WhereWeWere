/**
 * Sharing between accounts: managing shares, and that a grantee can read
 * exactly what was shared (types, photos) and nothing else.
 *
 * "A" is the default user (owner in most tests), "B" a second account.
 */

import request from 'supertest';
import { describe, expect, beforeAll, beforeEach, afterAll, afterEach, it, vi } from 'vitest';
import { createApp } from '../../src/index';
import { query } from '../../src/db';
import {
  DEFAULT_USER_ID as A,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../helpers/testDb';
import { createTestUser, type TestUser } from '../helpers/auth';
import { registerPlugin } from '../../src/plugins/registry';
import { genericPlugin, PLUGIN_ID } from '../fixtures/genericPlugin';
import { clearPhotoFixCache } from '../../src/services/proximity';
import { clearMetCache } from '../../src/services/faces';

const app = createApp();

async function genericCheckin(cookie?: string, at = '2025-03-01T12:00:00Z'): Promise<string> {
  let req = request(app).post(`/api/v1/plugins/${PLUGIN_ID}/checkins`);
  if (cookie) req = req.set('Cookie', cookie);
  const res = await req.send({ checked_in_at: at, data: { flavor: 'chocolate', score: 4 } });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

async function moodCheckin(userId: string, at = '2025-03-02T09:00:00Z'): Promise<string> {
  const r = await query(
    `INSERT INTO mood_checkins (user_id, mood, note, checked_in_at) VALUES ($1, 4, 'fine', $2) RETURNING id`,
    [userId, at],
  );
  return r.rows[0].id;
}

async function share(body: Record<string, unknown>, cookie?: string) {
  let req = request(app).post('/api/v1/sharing/outgoing');
  if (cookie) req = req.set('Cookie', cookie);
  return req.send(body);
}

describe('Sharing', () => {
  let b: TestUser;
  let c: TestUser;

  beforeAll(async () => {
    await setupIntegrationDatabase();
    registerPlugin(genericPlugin);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    b = await createTestUser('bee');
    c = await createTestUser('sea');
  });

  afterAll(async () => {
    await teardownIntegrationDatabase();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('managing shares', () => {
    it('shares by username (case-insensitive) and lists both sides', async () => {
      const res = await share({ username: 'BEE', checkin_types: ['mood'], share_immich: true });
      expect(res.status).toBe(201);

      const mine = await request(app).get('/api/v1/sharing');
      expect(mine.body.outgoing).toHaveLength(1);
      expect(mine.body.outgoing[0]).toMatchObject({
        grantee: { id: b.id, username: 'bee' },
        all_types: false,
        checkin_types: ['mood'],
        share_immich: true,
        grantee_showing: false,
        active: true,
      });
      expect(mine.body.incoming).toEqual([]);

      const theirs = await request(app).get('/api/v1/sharing').set('Cookie', b.cookie);
      expect(theirs.body.incoming).toHaveLength(1);
      expect(theirs.body.incoming[0]).toMatchObject({
        owner: { id: A },
        checkin_types: ['mood'],
        share_immich: true,
        // Off until the grantee turns it on.
        show_checkins: false,
        show_photos: false,
      });
    });

    it('sharing again updates the existing share', async () => {
      expect((await share({ username: 'bee', checkin_types: ['mood'] })).status).toBe(201);
      expect((await share({ username: 'bee', all_types: true })).status).toBe(200);
      const theirs = await request(app).get('/api/v1/sharing').set('Cookie', b.cookie);
      expect(theirs.body.incoming).toHaveLength(1);
      expect(theirs.body.incoming[0].all_types).toBe(true);
      expect(theirs.body.incoming[0].checkin_types).toContain(PLUGIN_ID);
    });

    it('rejects unknown users, yourself, unknown types and empty shares', async () => {
      expect((await share({ username: 'nobody', all_types: true })).status).toBe(404);
      expect((await share({ username: 'Default', all_types: true })).status).toBe(400);
      expect((await share({ username: 'bee', checkin_types: ['nope'] })).status).toBe(400);
      expect((await share({ username: 'bee' })).status).toBe(400);
      await query(`UPDATE users SET disabled_at = NOW() WHERE id = $1`, [b.id]);
      expect((await share({ username: 'bee', all_types: true })).status).toBe(404);
    });

    it('only the owner edits or revokes; only the grantee sets their view or removes it', async () => {
      const { body } = await share({ username: 'bee', checkin_types: ['mood'] });
      const id = body.id as string;

      // B can't edit A's share as if it were theirs, and C can't touch it at all.
      expect((await request(app).patch(`/api/v1/sharing/outgoing/${id}`).set('Cookie', b.cookie).send({ all_types: true })).status).toBe(404);
      expect((await request(app).delete(`/api/v1/sharing/outgoing/${id}`).set('Cookie', c.cookie)).status).toBe(404);
      expect((await request(app).patch(`/api/v1/sharing/incoming/${id}`).send({ show_checkins: true })).status).toBe(404);
      expect((await request(app).patch(`/api/v1/sharing/incoming/${id}`).set('Cookie', c.cookie).send({ show_checkins: true })).status).toBe(404);

      expect((await request(app).patch(`/api/v1/sharing/incoming/${id}`).set('Cookie', b.cookie).send({ show_checkins: true })).status).toBe(204);
      const mine = await request(app).get('/api/v1/sharing');
      expect(mine.body.outgoing[0].grantee_showing).toBe(true);

      expect((await request(app).patch(`/api/v1/sharing/outgoing/${id}`).send({ share_immich: true })).status).toBe(204);
      const theirs = await request(app).get('/api/v1/sharing').set('Cookie', b.cookie);
      // Changing what's shared keeps the grantee's view choices.
      expect(theirs.body.incoming[0]).toMatchObject({ checkin_types: [], share_immich: true, show_checkins: true });

      expect((await request(app).delete(`/api/v1/sharing/incoming/${id}`).set('Cookie', b.cookie)).status).toBe(204);
      expect((await request(app).get('/api/v1/sharing')).body.outgoing).toEqual([]);
    });

    it("hides a disabled owner's shares from the grantee", async () => {
      await share({ username: 'sea', all_types: true }, b.cookie);
      await query(`UPDATE users SET disabled_at = NOW() WHERE id = $1`, [b.id]);
      const theirs = await request(app).get('/api/v1/sharing').set('Cookie', c.cookie);
      expect(theirs.body.incoming).toEqual([]);
      expect((await request(app).get(`/api/v1/timeline?users=${b.id}`).set('Cookie', c.cookie)).body).toEqual([]);
    });
  });

  describe('shared timeline', () => {
    it('includes only the shared types of the owner, with their user_id', async () => {
      const mood = await moodCheckin(A);
      await genericCheckin();
      await share({ username: 'bee', checkin_types: ['mood'] });

      const res = await request(app).get(`/api/v1/timeline?users=${A}`).set('Cookie', b.cookie);
      expect(res.status).toBe(200);
      expect(res.body.map((r: any) => [r.type, r.id, r.user_id])).toEqual([['mood', mood, A]]);
    });

    it('merges the signed-in user with sharers, newest first', async () => {
      const aMood = await moodCheckin(A, '2025-03-02T09:00:00Z');
      const bMood = await moodCheckin(b.id, '2025-03-03T09:00:00Z');
      const bOld = await moodCheckin(b.id, '2025-03-01T09:00:00Z');
      await share({ username: 'bee', checkin_types: ['mood'] });

      const res = await request(app).get(`/api/v1/timeline?users=me,${A}&types=mood`).set('Cookie', b.cookie);
      expect(res.body.map((r: any) => r.id)).toEqual([bMood, aMood, bOld]);

      // Paging runs across both accounts.
      const page2 = await request(app).get(`/api/v1/timeline?users=me,${A}&types=mood&limit=1&offset=1`).set('Cookie', b.cookie);
      expect(page2.body.map((r: any) => r.id)).toEqual([aMood]);
    });

    it('ignores accounts that share nothing with you, and defaults to just you', async () => {
      await moodCheckin(A);
      const own = await moodCheckin(b.id);
      expect((await request(app).get(`/api/v1/timeline?users=${A}`).set('Cookie', b.cookie)).body).toEqual([]);
      // Sharing with C doesn't let B in.
      await share({ username: 'sea', all_types: true });
      expect((await request(app).get(`/api/v1/timeline?users=${A}`).set('Cookie', b.cookie)).body).toEqual([]);
      expect((await request(app).get('/api/v1/timeline').set('Cookie', b.cookie)).body.map((r: any) => r.id)).toEqual([own]);
    });

    it('serves one shared check-in by type and id, and nothing unshared', async () => {
      const mood = await moodCheckin(A);
      const generic = await genericCheckin();
      await share({ username: 'bee', checkin_types: ['mood'] });

      const ok = await request(app).get(`/api/v1/sharing/from/${A}/item/mood/${mood}`).set('Cookie', b.cookie);
      expect(ok.status).toBe(200);
      expect(ok.body).toMatchObject({ id: mood, type: 'mood', user_id: A });
      expect((await request(app).get(`/api/v1/sharing/from/${A}/item/${PLUGIN_ID}/${generic}`).set('Cookie', b.cookie)).status).toBe(404);
      // C has no share at all.
      expect((await request(app).get(`/api/v1/sharing/from/${A}/item/mood/${mood}`).set('Cookie', c.cookie)).status).toBe(404);
    });
  });

  describe('shared photos', () => {
    function immichMock() {
      const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).includes('/thumbnail')) {
          return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/jpeg' } });
        }
        const body = JSON.parse(String(init?.body ?? '{}'));
        return new Response(JSON.stringify({
          assets: { items: [{ id: '11111111-1111-4111-8111-111111111111', thumbhash: null, originalFileName: `x-${body.takenAfter}.jpg`, localDateTime: '2025-03-02T09:05:00.000Z' }] },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      });
      vi.stubGlobal('fetch', fetchMock);
      return fetchMock;
    }

    beforeEach(async () => {
      await query(
        `INSERT INTO user_settings (user_id, immich_url, immich_api_key) VALUES ($1, 'http://a-immich', 'a-key')`,
        [A],
      );
    });

    it("uses the owner's Immich only when photos are shared", async () => {
      const fetchMock = immichMock();
      await share({ username: 'bee', checkin_types: ['mood'] });
      expect((await request(app).get(`/api/v1/sharing/from/${A}/immich/day/2025-03-02`).set('Cookie', b.cookie)).status).toBe(404);
      expect(fetchMock).not.toHaveBeenCalled();

      await share({ username: 'bee', checkin_types: ['mood'], share_immich: true });
      const day = await request(app).get(`/api/v1/sharing/from/${A}/immich/day/2025-03-02`).set('Cookie', b.cookie);
      expect(day.status).toBe(200);
      expect(day.body.assets).toHaveLength(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('http://a-immich/api/search/metadata');
      expect((init.headers as Record<string, string>)['x-api-key']).toBe('a-key');

      const thumb = await request(app).get(`/api/v1/sharing/from/${A}/immich/thumbnail/11111111-1111-4111-8111-111111111111`).set('Cookie', b.cookie);
      expect(thumb.status).toBe(200);
      expect(thumb.headers['cache-control']).toContain('private');
      expect((await request(app).get(`/api/v1/sharing/from/${A}/immich/thumbnail/not-a-uuid`).set('Cookie', b.cookie)).status).toBe(400);
    });

    it("relays only real images from the owner's Immich, inert if opened directly", async () => {
      await share({ username: 'bee', checkin_types: ['mood'], share_immich: true });
      const thumbUrl = `/api/v1/sharing/from/${A}/immich/thumbnail/11111111-1111-4111-8111-111111111111`;
      const serve = (type: string, body = '<script>alert(1)</script>') =>
        vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status: 200, headers: { 'content-type': type } })));

      // A hostile "Immich" (the owner picks its URL) can't put HTML or SVG on this origin.
      for (const type of ['text/html', 'image/svg+xml', 'application/xhtml+xml', 'text/html; charset=utf-8']) {
        serve(type);
        const res = await request(app).get(thumbUrl).set('Cookie', b.cookie);
        expect(res.status, type).toBe(502);
        expect(res.headers['content-type'], type).toMatch(/^text\/plain/);
        expect(res.headers['x-content-type-options']).toBe('nosniff');
      }

      serve('image/webp; charset=binary', 'RIFF....WEBP');
      const ok = await request(app).get(thumbUrl).set('Cookie', b.cookie);
      expect(ok.status).toBe(200);
      expect(ok.headers['content-type']).toBe('image/webp');
      expect(ok.headers['x-content-type-options']).toBe('nosniff');
      expect(ok.headers['content-security-policy']).toBe("default-src 'none'; sandbox");
    });

    it("never fetches an owner's Immich URL that could reach another path", async () => {
      const fetchMock = immichMock();
      // Stored before URLs were validated: the appended API path would become a query string.
      await query(`UPDATE user_settings SET immich_url = 'http://internal-host/admin?x=' WHERE user_id = $1`, [A]);
      await share({ username: 'bee', checkin_types: ['mood'], share_immich: true });
      const day = await request(app).get(`/api/v1/sharing/from/${A}/immich/day/2025-03-02`).set('Cookie', b.cookie);
      expect(day.body).toEqual({ enabled: false, assets: [] });
      const thumb = await request(app).get(`/api/v1/sharing/from/${A}/immich/thumbnail/11111111-1111-4111-8111-111111111111`).set('Cookie', b.cookie);
      expect(thumb.status).toBe(404);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("finds photos around the owner's shared check-ins only", async () => {
      immichMock();
      const mood = await moodCheckin(A);
      const generic = await genericCheckin();
      await share({ username: 'bee', checkin_types: ['mood'], share_immich: true });
      const res = await request(app)
        .get(`/api/v1/sharing/from/${A}/immich/photos?checkin_ids=${mood},${generic}`)
        .set('Cookie', b.cookie);
      expect(res.status).toBe(200);
      expect(res.body[mood]).toHaveLength(1);
      expect(res.body[generic]).toEqual([]);
    });

    async function placeAt(name: string, lat: number, lng: number): Promise<string> {
      const r = await query(`INSERT INTO venues (name, latitude, longitude) VALUES ($1, $2, $3) RETURNING id`, [name, lat, lng]);
      return r.rows[0].id;
    }
    async function checkInAt(userId: string, venueId: string, at: string) {
      await query(`INSERT INTO checkins (user_id, venue_id, checked_in_at) VALUES ($1, $2, $3)`, [userId, venueId, at]);
    }

    it("finds the owner's photos around the grantee's own check-ins they were together at", async () => {
      clearPhotoFixCache();
      immichMock();
      const cafe = await placeAt('Cafe', 51.5, -0.1);
      const far = await placeAt('Elsewhere', 52.5, -0.1);
      // Together on the 2nd (same cafe), apart on the 5th.
      await checkInAt(A, cafe, '2025-03-02T08:50:00Z');
      await checkInAt(b.id, cafe, '2025-03-02T08:55:00Z');
      await checkInAt(A, far, '2025-03-05T08:50:00Z');
      await checkInAt(b.id, cafe, '2025-03-05T08:55:00Z');
      const together = await moodCheckin(b.id, '2025-03-02T09:00:00Z');
      const apart = await moodCheckin(b.id, '2025-03-05T09:00:00Z');
      const aMood = await moodCheckin(A);
      await share({ username: 'bee', checkin_types: ['location'], share_immich: true });
      const res = await request(app)
        .get(`/api/v1/sharing/from/${A}/immich/around?checkin_ids=${together},${apart},${aMood}`)
        .set('Cookie', b.cookie);
      expect(res.status).toBe(200);
      expect(res.body[together]).toHaveLength(1);
      expect(res.body[apart]).toEqual([]);
      // A's own check-in isn't B's, so it isn't a valid anchor here.
      expect(res.body[aMood]).toEqual([]);
    });

    it("finds nothing around the grantee's check-ins when the owner shares no location", async () => {
      clearPhotoFixCache();
      immichMock();
      const own = await moodCheckin(b.id, '2025-03-02T09:00:00Z');
      await share({ username: 'bee', share_immich: true });
      const res = await request(app)
        .get(`/api/v1/sharing/from/${A}/immich/around?checkin_ids=${own}`)
        .set('Cookie', b.cookie);
      expect(res.status).toBe(200);
      expect(res.body[own]).toEqual([]);
    });

    it("finds the grantee's own photos around the owner's shared check-ins they were together at", async () => {
      clearPhotoFixCache();
      const fetchMock = immichMock();
      await query(`INSERT INTO user_settings (user_id, immich_url, immich_api_key) VALUES ($1, 'http://b-immich', 'b-key')`, [b.id]);
      const cafe = await placeAt('Cafe', 51.5, -0.1);
      const far = await placeAt('Elsewhere', 52.5, -0.1);
      await checkInAt(A, cafe, '2025-03-02T08:50:00Z');
      await checkInAt(b.id, cafe, '2025-03-02T08:55:00Z');
      await checkInAt(A, far, '2025-03-05T08:50:00Z');
      await checkInAt(b.id, cafe, '2025-03-05T08:55:00Z');
      const together = await moodCheckin(A, '2025-03-02T09:00:00Z');
      const apart = await moodCheckin(A, '2025-03-05T09:00:00Z');
      const notShared = await genericCheckin(undefined, '2025-03-02T09:00:00Z');
      // No Immich share needed: the photos are B's own.
      await share({ username: 'bee', checkin_types: ['location', 'mood'] });
      const res = await request(app)
        .get(`/api/v1/sharing/from/${A}/immich/mine?checkin_ids=${together},${apart},${notShared}`)
        .set('Cookie', b.cookie);
      expect(res.status).toBe(200);
      expect(res.body[together]).toHaveLength(1);
      expect(res.body[apart]).toEqual([]);
      expect(res.body[notShared]).toEqual([]);
      // Only B's Immich was searched for them.
      const hosts = fetchMock.mock.calls.map(([url]) => new URL(String(url)).host);
      expect(hosts.length).toBeGreaterThan(0);
      expect(hosts.every((h) => h === 'b-immich')).toBe(true);
    });
  });

  describe('proximity', () => {
    async function venue(name: string, lat: number, lng: number): Promise<string> {
      const r = await query(
        `INSERT INTO venues (name, latitude, longitude) VALUES ($1, $2, $3) RETURNING id`,
        [name, lat, lng],
      );
      return r.rows[0].id;
    }
    async function locationCheckin(userId: string, venueId: string, at: string) {
      await query(`INSERT INTO checkins (user_id, venue_id, checked_in_at) VALUES ($1, $2, $3)`, [userId, venueId, at]);
    }
    const range = 'from=2025-03-01T00:00:00Z&to=2025-03-03T00:00:00Z';

    beforeEach(() => clearPhotoFixCache());

    it('finds when you were together, from shared location check-ins', async () => {
      const cafe = await venue('Cafe', 51.5, -0.1);
      const nextDoor = await venue('Bakery', 51.5005, -0.1);
      const farAway = await venue('Elsewhere', 52.5, -0.1);
      await locationCheckin(A, cafe, '2025-03-01T12:00:00Z');
      await locationCheckin(b.id, nextDoor, '2025-03-01T12:10:00Z');
      await locationCheckin(A, farAway, '2025-03-02T12:00:00Z');
      await locationCheckin(b.id, cafe, '2025-03-02T12:05:00Z');
      await share({ username: 'bee', checkin_types: ['location'] });

      const res = await request(app).get(`/api/v1/sharing/proximity?b=${A}&${range}`).set('Cookie', b.cookie);
      expect(res.status).toBe(200);
      expect(res.body.together).toHaveLength(1);
      expect(res.body.together[0].place).toBeTruthy();
      expect(res.body.samples.length).toBeGreaterThanOrEqual(2);
      // Distances only: no coordinates leave the server.
      expect(JSON.stringify(res.body)).not.toContain('51.5');
      expect(res.body.sources.b).toEqual({ checkins: true, photos: false, history: false });
      expect(res.body.stats.b).toMatchObject({ checkins: 2, photos: 0, immich: 'not shared' });
      expect(res.body.stats.a).toMatchObject({ checkins: 2, immich: 'not set up' });

      const together = await request(app).get('/api/v1/sharing/together?from=2025-03-01T00:00:00Z&to=2025-03-03T00:00:00Z').set('Cookie', b.cookie);
      expect(together.status).toBe(200);
      expect(together.body.people).toHaveLength(1);
      expect(together.body.people[0]).toMatchObject({ owner: { id: A }, comparable: true, span_count: 1, day_count: 1 });
      expect(together.body.people[0].total_ms).toBeGreaterThan(0);
    });

    it("uses nothing of someone's location unless they share it", async () => {
      const cafe = await venue('Cafe', 51.5, -0.1);
      await locationCheckin(A, cafe, '2025-03-01T12:00:00Z');
      await locationCheckin(b.id, cafe, '2025-03-01T12:00:00Z');
      // A shares only mood.
      await share({ username: 'bee', checkin_types: ['mood'] });
      const res = await request(app).get(`/api/v1/sharing/proximity?b=${A}&${range}`).set('Cookie', b.cookie);
      expect(res.body).toMatchObject({ samples: [], together: [] });
      // No share at all: 404.
      expect((await request(app).get(`/api/v1/sharing/proximity?b=${A}&${range}`).set('Cookie', c.cookie)).status).toBe(404);
    });

    it("pairs shared photos' GPS with your own sightings", async () => {
      await query(
        `INSERT INTO user_settings (user_id, immich_url, immich_api_key) VALUES ($1, 'http://a-immich', 'a-key')`,
        [A],
      );
      const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? '{}'));
        expect(body.withExif).toBe(true);
        return new Response(JSON.stringify({
          assets: {
            items: [{
              id: '11111111-1111-4111-8111-111111111111', thumbhash: null, originalFileName: 'a.jpg',
              localDateTime: '2025-03-01T12:05:00.000Z', fileCreatedAt: '2025-03-01T12:05:00.000Z',
              exifInfo: { latitude: 51.5002, longitude: -0.1, dateTimeOriginal: '2025-03-01T12:05:00.000Z' },
            }],
            nextPage: null,
          },
        }), { status: 200 });
      });
      vi.stubGlobal('fetch', fetchMock);
      const cafe = await venue('Cafe', 51.5, -0.1);
      await locationCheckin(b.id, cafe, '2025-03-01T12:00:00Z');
      await share({ username: 'bee', share_immich: true });

      const res = await request(app).get(`/api/v1/sharing/proximity?b=${A}&${range}`).set('Cookie', b.cookie);
      expect(res.status).toBe(200);
      expect(res.body.together).toHaveLength(1);
      expect(res.body.together[0].place).toBe('Cafe');
      expect(fetchMock).toHaveBeenCalled();
      expect(res.body.stats.b).toMatchObject({ photos: 1, photosWithGps: 1, photosWithoutExif: 0, immich: 'ok' });
    });

    it('suggests who you were with at a moment, including where you are now', async () => {
      const cafe = await venue('Cafe', 51.5, -0.1);
      await locationCheckin(A, cafe, '2025-03-01T12:00:00Z');
      await share({ username: 'bee', checkin_types: ['location'] });
      // B has no sighting then: nothing, unless B says where they are.
      const none = await request(app).get('/api/v1/sharing/together-at?at=2025-03-01T12:05:00Z').set('Cookie', b.cookie);
      expect(none.body.people).toEqual([]);
      const here = await request(app).get('/api/v1/sharing/together-at?at=2025-03-01T12:05:00Z&lat=51.5003&lng=-0.1').set('Cookie', b.cookie);
      expect(here.status).toBe(200);
      expect(here.body.people).toHaveLength(1);
      expect(here.body.people[0]).toMatchObject({ owner: { id: A }, place: 'Cafe' });
      // Far away: no one.
      const far = await request(app).get('/api/v1/sharing/together-at?at=2025-03-01T12:05:00Z&lat=40&lng=-74').set('Cookie', b.cookie);
      expect(far.body.people).toEqual([]);
    });

    it('rejects missing or huge ranges', async () => {
      expect((await request(app).get(`/api/v1/sharing/proximity?b=${A}`).set('Cookie', b.cookie)).status).toBe(400);
      expect((await request(app).get(`/api/v1/sharing/proximity?b=${A}&from=2020-01-01&to=2025-01-01`).set('Cookie', b.cookie)).status).toBe(400);
    });
  });

  describe('faces', () => {
    const P1 = 'aaaaaaaa-1111-4111-8111-111111111111';
    const P2 = 'bbbbbbbb-2222-4222-8222-222222222222';
    const P3 = 'cccccccc-3333-4333-8333-333333333333';
    const range = 'from=2025-03-01T00:00:00Z&to=2025-03-03T00:00:00Z';
    const photoAt = (t: string) => ({
      id: '11111111-1111-4111-8111-111111111111', thumbhash: null, originalFileName: 'p.jpg',
      localDateTime: t, fileCreatedAt: t, exifInfo: { dateTimeOriginal: t, latitude: null, longitude: null },
    });

    async function immichFor(userId: string, host: string) {
      await query(
        `INSERT INTO user_settings (user_id, immich_url, immich_api_key) VALUES ($1, $2, 'key')
         ON CONFLICT (user_id) DO UPDATE SET immich_url = EXCLUDED.immich_url, immich_api_key = 'key'`,
        [userId, `http://${host}`],
      );
    }

    /** Immich servers by host: a photo at noon on 1 March for exactly `faces` (sorted ids), nothing else. */
    function immichMock(photos: Record<string, string>) {
      const searches: { host: string; personIds?: string[] }[] = [];
      const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
        const { host, pathname } = new URL(url);
        if (pathname === '/api/people') {
          return new Response(JSON.stringify({
            people: [
              { id: P2, name: 'Zed', isHidden: false },
              { id: P1, name: 'Bee', isHidden: false },
              { id: P3, name: '', isHidden: false },
            ],
            hasNextPage: false,
          }), { status: 200 });
        }
        const body = JSON.parse(String(init?.body ?? '{}'));
        searches.push({ host, personIds: body.personIds });
        const key = `${host}:${[...(body.personIds ?? [])].sort().join(',')}`;
        const items = body.personIds && photos[key] ? [photoAt(photos[key])] : [];
        return new Response(JSON.stringify({ assets: { items, nextPage: null } }), { status: 200 });
      });
      vi.stubGlobal('fetch', fetchMock);
      return searches;
    }

    beforeEach(() => {
      clearPhotoFixCache();
      clearMetCache();
    });

    it('links only people you share with, to an Immich person id', async () => {
      await immichFor(A, 'a-immich');
      immichMock({});
      await share({ username: 'bee', checkin_types: ['mood'] });
      const listed = await request(app).get('/api/v1/sharing/faces');
      expect(listed.status).toBe(200);
      expect(listed.body).toMatchObject({ immich: true, people: [{ id: b.id, username: 'bee', link: null }] });

      const people = await request(app).get('/api/v1/sharing/faces/immich-people');
      expect(people.body.people).toEqual([{ id: P1, name: 'Bee' }, { id: P2, name: 'Zed' }]);

      expect((await request(app).put(`/api/v1/sharing/faces/${c.id}`).send({ person_id: P1 })).status).toBe(404);
      expect((await request(app).put(`/api/v1/sharing/faces/${b.id}`).send({ person_id: '../admin' })).status).toBe(400);
      expect((await request(app).put(`/api/v1/sharing/faces/${A}`).send({ person_id: P1 })).status).toBe(400);
      expect((await request(app).put(`/api/v1/sharing/faces/${b.id}`).send({ person_id: P1, person_name: 'Bee' })).status).toBe(204);
      const linked = await request(app).get('/api/v1/sharing/faces');
      expect(linked.body.people[0].link).toEqual({ person_id: P1, person_name: 'Bee' });
      // B's own list is separate: A isn't linked in B's library.
      const theirs = await request(app).get('/api/v1/sharing/faces').set('Cookie', b.cookie);
      expect(theirs.body).toMatchObject({ immich: false, people: [{ id: A, link: null }] });

      expect((await request(app).delete(`/api/v1/sharing/faces/${b.id}`)).status).toBe(204);
      expect((await request(app).get('/api/v1/sharing/faces')).body.people[0].link).toBeNull();
    });

    it('counts a photo of them in your own library as together, with no location shared', async () => {
      await immichFor(A, 'a-immich');
      const searches = immichMock({ [`a-immich:${P1}`]: '2025-03-01T12:00:00.000Z' });
      // B shares only mood with A: no location to compare.
      await query(`INSERT INTO shares (owner_id, grantee_id, checkin_types) VALUES ($1, $2, '{mood}')`, [b.id, A]);
      const before = await request(app).get(`/api/v1/sharing/together?${range}`);
      expect(before.body.people[0]).toMatchObject({ owner: { id: b.id }, comparable: false });

      await request(app).put(`/api/v1/sharing/faces/${b.id}`).send({ person_id: P1 });
      const res = await request(app).get(`/api/v1/sharing/proximity?b=${b.id}&${range}`);
      expect(res.status).toBe(200);
      expect(res.body.together).toHaveLength(1);
      expect(res.body.photosTogether).toBe(1);
      expect(searches.some((q) => q.host === 'a-immich' && q.personIds?.join() === P1)).toBe(true);
      const together = await request(app).get(`/api/v1/sharing/together?${range}`);
      expect(together.body.people[0]).toMatchObject({ comparable: true, span_count: 1 });
      const at = await request(app).get('/api/v1/sharing/together-at?at=2025-03-01T12:05:00Z');
      expect(at.body.people).toMatchObject([{ owner: { id: b.id } }]);
    });

    it('counts a photo of you in their library, only when they share Immich with you', async () => {
      await immichFor(b.id, 'b-immich');
      immichMock({ [`b-immich:${P2}`]: '2025-03-01T12:00:00.000Z' });
      await query(`INSERT INTO shares (owner_id, grantee_id, checkin_types) VALUES ($1, $2, '{mood}')`, [b.id, A]);
      // B links A in B's library.
      expect((await request(app).put(`/api/v1/sharing/faces/${A}`).set('Cookie', b.cookie).send({ person_id: P2 })).status).toBe(204);
      const unshared = await request(app).get(`/api/v1/sharing/proximity?b=${b.id}&${range}`);
      expect(unshared.body.together).toEqual([]);

      await query(`UPDATE shares SET share_immich = TRUE WHERE owner_id = $1`, [b.id]);
      const res = await request(app).get(`/api/v1/sharing/proximity?b=${b.id}&${range}`);
      expect(res.body.together).toHaveLength(1);
      expect(res.body.photosTogether).toBe(1);
    });

    it("counts a photo of you both in a third person's library they share with you", async () => {
      await immichFor(c.id, 'c-immich');
      immichMock({ [`c-immich:${[P1, P2].sort().join(',')}`]: '2025-03-01T12:00:00.000Z' });
      await query(
        `INSERT INTO shares (owner_id, grantee_id, checkin_types, share_immich) VALUES ($1, $2, '{mood}', FALSE), ($3, $2, '{mood}', TRUE), ($3, $1, '{mood}', FALSE)`,
        [b.id, A, c.id],
      );
      // C names both of them in C's library.
      expect((await request(app).put(`/api/v1/sharing/faces/${A}`).set('Cookie', c.cookie).send({ person_id: P1 })).status).toBe(204);
      expect((await request(app).put(`/api/v1/sharing/faces/${b.id}`).set('Cookie', c.cookie).send({ person_id: P2 })).status).toBe(204);
      const res = await request(app).get(`/api/v1/sharing/proximity?b=${b.id}&${range}`);
      expect(res.body.together).toHaveLength(1);
      // Only one of the two named: nothing.
      await request(app).delete(`/api/v1/sharing/faces/${b.id}`).set('Cookie', c.cookie);
      const one = await request(app).get(`/api/v1/sharing/proximity?b=${b.id}&${range}`);
      expect(one.body.together).toEqual([]);
    });
  });

  describe('plugin reads for the 3D view', () => {
    const series = '/health/series?metric=heart_rate&from=2025-03-01T00:00:00Z&to=2025-03-02T00:00:00Z';

    it('serves allowlisted reads for shared types only, as the owner', async () => {
      await share({ username: 'bee', checkin_types: ['health'] });
      const ok = await request(app).get(`/api/v1/sharing/from/${A}/via${series}`).set('Cookie', b.cookie);
      expect(ok.status).toBe(200);
      expect(ok.body).toMatchObject({ metric: 'heart_rate', points: [] });
      // Music isn't shared.
      const tracks = `/music/sessions/11111111-1111-4111-8111-111111111111/tracks`;
      expect((await request(app).get(`/api/v1/sharing/from/${A}/via${tracks}`).set('Cookie', b.cookie)).status).toBe(404);
      // No share: nothing.
      expect((await request(app).get(`/api/v1/sharing/from/${A}/via${series}`).set('Cookie', c.cookie)).status).toBe(404);
    });

    it('refuses anything not on the list, and anything but GET', async () => {
      await share({ username: 'bee', all_types: true, share_immich: true });
      for (const path of ['/music/lists', '/sleep-entries', '/health/series/../../settings', '/settings']) {
        expect((await request(app).get(`/api/v1/sharing/from/${A}/via${path}`).set('Cookie', b.cookie)).status).toBe(404);
      }
      expect((await request(app).post(`/api/v1/sharing/from/${A}/via/music/lists`).set('Cookie', b.cookie).send({ name: 'x' })).status).toBe(404);
      expect((await query('SELECT count(*)::int AS n FROM music_lists')).rows[0].n).toBe(0);
    });
  });
});
