import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// No geocoder traffic: cities the bundled airports don't cover stay unplaced.
vi.mock('../../src/services/photon', async (orig) => ({
  ...(await orig<typeof import('../../src/services/photon')>()),
  searchPlacesByName: vi.fn(async () => []),
}));

import { createApp } from '../../src/index';
import { query } from '../../src/db';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../helpers/testDb';
import { activityHtml, sampleEntries } from '../../../plugins/google_activity/tests/fixtures';

const app = createApp();

beforeAll(setupIntegrationDatabase);
afterAll(teardownIntegrationDatabase);
beforeEach(resetIntegrationDatabase);

async function addPlays(months: string[]) {
  for (const [i, month] of months.entries()) {
    await query(
      `INSERT INTO music_scrobbles (user_id, played_at, title, artists, timezone, listened_for) VALUES ($1, $2, $3, $4, 'UTC', 180)`,
      [DEFAULT_USER_ID, `${month}-10T12:00:00Z`, `Song ${i}`, ['Invented Artist']],
    );
  }
}

describe('GET /api/v1/toys/:toyId/needs', () => {
  it('404s for a toy nobody provides', async () => {
    expect((await request(app).get('/api/v1/toys/nope/needs')).status).toBe(404);
  });

  it('Flights: nothing yet, then searches, with what turns them into trips', async () => {
    const empty = await request(app).get('/api/v1/toys/flights/needs');
    expect(empty.status).toBe(200);
    expect(empty.body.searches).toMatchObject({ met: false, summary: 'None yet', level: { value: 0, min: 1, ideal: 100 } });
    expect(empty.body.places).toMatchObject({ met: false });
    expect(empty.body.photos).toEqual({ met: false, summary: 'Not connected' });
    expect(empty.body.calendar).toEqual({ met: false, summary: 'No calendars connected' });
    expect(Object.keys(empty.body).sort()).toEqual(['calendar', 'checkins', 'location-history', 'photos', 'places', 'searches', 'tracks']);

    const html = activityHtml(sampleEntries());
    expect((await request(app).post('/api/v1/google-activity/import').attach('file', Buffer.from(html), 'MyActivity.html')).status).toBe(200);
    const after = await request(app).get('/api/v1/toys/flights/needs');
    expect(after.body.searches.met).toBe(true);
    expect(after.body.searches.summary).toMatch(/^\d+ search(es)?, /);
    expect(after.body.searches.level.value).toBeGreaterThan(0);
    expect(after.body.places.summary).toMatch(/places? on the globe/);
  });

  it('Band Class: needs two months of plays; counts the LLM\'s background material', async () => {
    await addPlays(['2024-01']);
    const one = await request(app).get('/api/v1/toys/band/needs');
    expect(one.status).toBe(200);
    expect(one.body.plays).toMatchObject({ met: false, summary: '1 play over 1 month, Jan 2024', level: { value: 1, min: 2, ideal: 24, unit: 'months' } });
    expect(one.body.llm).toEqual({ met: false, summary: 'Not connected' });
    expect(one.body.moods).toEqual({ met: false, summary: 'None yet' });
    expect(one.body.genres).toEqual({ met: false, summary: '0% of plays have genres' });

    await addPlays(['2024-03', '2024-04']);
    await query(`INSERT INTO mood_checkins (user_id, mood, checked_in_at) VALUES ($1, 4, '2024-03-02T10:00:00Z')`, [DEFAULT_USER_ID]);
    const three = await request(app).get('/api/v1/toys/band/needs');
    expect(three.body.plays).toMatchObject({ met: true, summary: '3 plays over 3 months, Jan 2024 – Apr 2024' });
    expect(three.body.moods).toEqual({ met: true, summary: '1 mood, Mar 2024' });
  });
});
