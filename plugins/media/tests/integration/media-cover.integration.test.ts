import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../../../server/src/index';
import { query } from '../../../../server/src/db';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';
import { createTestUser, type TestUser } from '../../../../server/tests/helpers/auth';

/** GET /media/items/:id/image: a same-origin copy of the item's cover, for WebGL textures. */
describe('media cover route', () => {
  let other: TestUser;

  async function item(imageUrl: string | null): Promise<string> {
    const r = await query(
      `INSERT INTO media_items (user_id, media_type, title, image_url) VALUES ($1, 'movie', 'Film', $2) RETURNING id`,
      [DEFAULT_USER_ID, imageUrl],
    );
    return r.rows[0].id;
  }

  beforeAll(async () => {
    await setupIntegrationDatabase();
  });
  beforeEach(async () => {
    await resetIntegrationDatabase();
    other = await createTestUser('other');
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(async () => {
    await teardownIntegrationDatabase();
  });

  it('serves the cover from a public host', async () => {
    const id = await item('http://93.184.216.34/poster.jpg');
    const realFetch = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (url: RequestInfo | URL, init?: RequestInit) =>
      String(url).startsWith('http://93.184.216.34/')
        ? new Response(new Uint8Array([0xff, 0xd8, 0xff]), { headers: { 'content-type': 'image/jpeg' } })
        : realFetch(url, init)));
    const res = await request(app).get(`/api/v1/media/items/${id}/image`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/jpeg');
    expect(res.headers['cache-control']).toContain('private');
  });

  it("refuses private hosts, items without a cover, and other users' items", async () => {
    const internal = await item('http://127.0.0.1:3001/api/v1/settings');
    expect((await request(app).get(`/api/v1/media/items/${internal}/image`)).status).toBe(502);
    const none = await item(null);
    expect((await request(app).get(`/api/v1/media/items/${none}/image`)).status).toBe(404);
    const mine = await item('http://93.184.216.34/poster.jpg');
    expect((await request(app).get(`/api/v1/media/items/${mine}/image`).set('Cookie', other.cookie)).status).toBe(404);
  });
});
