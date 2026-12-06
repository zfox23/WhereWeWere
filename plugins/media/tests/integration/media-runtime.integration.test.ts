import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../services/tmdb', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/tmdb')>();
  return {
    ...actual,
    tmdb: {
      ...actual.tmdb,
      getMovieDetails: vi.fn(async (_key: string, id: string) =>
        id === 'gone' ? null : { title: 'Film', releaseYear: 2020, imageUrl: null, runtimeMinutes: id === 'noruntime' ? null : 121 }),
      getTvShowDetails: vi.fn(async () => ({ title: 'Show', releaseYear: 2020, imageUrl: null, runtimeMinutes: 44 })),
    },
  };
});

import app from '../../../../server/src/index';
import { query } from '../../../../server/src/db';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';
import { fillRuntimes } from '../../services/runtimeFill';

async function item(mediaType: string, source: string | null, externalId: string | null): Promise<string> {
  const r = await query(
    `INSERT INTO media_items (user_id, media_type, title, external_source, external_id) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [DEFAULT_USER_ID, mediaType, `${mediaType} ${externalId}`, source, externalId],
  );
  return r.rows[0].id;
}

const runtime = async (id: string) =>
  (await query('SELECT runtime_minutes, runtime_checked_at FROM media_items WHERE id = $1', [id])).rows[0];

describe('media runtimes', () => {
  beforeAll(async () => {
    await setupIntegrationDatabase();
  });
  beforeEach(async () => {
    await resetIntegrationDatabase();
    await query(
      `INSERT INTO plugin_settings (user_id, plugin_id, key, value) VALUES ($1, 'media', 'tmdb_api_key', '"k"'::jsonb)`,
      [DEFAULT_USER_ID],
    );
  });
  afterAll(async () => {
    await teardownIntegrationDatabase();
  });

  it('fills film and show runtimes from TMDB, marks missing ones, and retries failures later', async () => {
    const film = await item('movie', 'tmdb', '550');
    const show = await item('tv_show', 'tmdb', '1399');
    const none = await item('movie', 'tmdb', 'noruntime');
    const gone = await item('movie', 'tmdb', 'gone');
    const game = await item('game', 'igdb', '1');
    const manual = await item('movie', null, null);

    expect(await fillRuntimes(DEFAULT_USER_ID, 40, 0)).toBe(2);
    expect((await runtime(film)).runtime_minutes).toBe(121);
    expect((await runtime(show)).runtime_minutes).toBe(44);
    expect((await runtime(none)).runtime_minutes).toBe(0);
    const failed = await runtime(gone);
    expect(failed.runtime_minutes).toBeNull();
    expect(failed.runtime_checked_at).not.toBeNull();
    expect((await runtime(game)).runtime_checked_at).toBeNull();
    expect((await runtime(manual)).runtime_checked_at).toBeNull();

    // Nothing left to do until the failed one's retry is due.
    expect(await fillRuntimes(DEFAULT_USER_ID, 40, 0)).toBe(0);
  });

  it('does nothing without a TMDB key', async () => {
    await query(`DELETE FROM plugin_settings WHERE key = 'tmdb_api_key'`);
    const film = await item('movie', 'tmdb', '550');
    expect(await fillRuntimes(DEFAULT_USER_ID, 40, 0)).toBe(0);
    expect((await runtime(film)).runtime_checked_at).toBeNull();
  });

  it('timeline rows carry the runtime and session playtime', async () => {
    const film = await item('movie', 'tmdb', '550');
    await fillRuntimes(DEFAULT_USER_ID, 40, 0);
    const game = await item('game', 'igdb', '1');
    await query(
      `INSERT INTO media_checkins (user_id, media_item_id, checkin_type, checked_in_at, checkin_timezone, time_played_minutes)
       VALUES ($1, $2, 'completed', '2026-03-14T22:00:00Z', 'UTC', NULL),
              ($1, $3, 'in_progress', '2026-03-14T20:00:00Z', 'UTC', 95)`,
      [DEFAULT_USER_ID, film, game],
    );
    const res = await request(app).get('/api/v1/timeline?types=media&from=2026-03-14&to=2026-03-14');
    expect(res.status).toBe(200);
    const byItem = Object.fromEntries(res.body.map((r: { media_item_id: string; data: unknown }) => [r.media_item_id, r.data]));
    expect(byItem[film]).toEqual({ runtime_minutes: 121, time_played_minutes: null });
    expect(byItem[game]).toEqual({ runtime_minutes: null, time_played_minutes: 95 });
  });
});
