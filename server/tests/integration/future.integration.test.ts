/**
 * Profile › My Future against the test database, with a fake ICS feed and a
 * fake LLM: readiness checks, generating in the background, one at a time,
 * versions, deleting, look-backs, restarts, backup and start-over.
 */

import request from 'supertest';
import { describe, expect, beforeAll, beforeEach, afterAll, it, vi } from 'vitest';

const feeds = new Map<string, string>();
vi.mock('../../src/services/publicFetch', () => ({
  fetchPublic: vi.fn(async (url: string) => {
    const body = feeds.get(url);
    if (body === undefined) throw new Error('HTTP 404');
    return { contentType: 'text/calendar', body: Buffer.from(body) };
  }),
}));
vi.mock('../../src/services/photon', () => ({
  searchPlacesByName: vi.fn(async () => []),
  reverseGeocode: vi.fn(async () => ({})),
}));

const llmState = { configured: true, prompts: [] as { system: string; user: string }[] };
vi.mock('../../src/services/llmClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/services/llmClient')>();
  return {
    ...actual,
    getLlmSettings: vi.fn(async () =>
      llmState.configured
        ? { api_url: 'http://llm.test', model: 'test-model', reasoning_level: 'low', context_window: 32000, image_support: false }
        : null,
    ),
    condenseLifeData: vi.fn(async (_llm: unknown, entries: { lines: string[] }[]) => ({
      text: entries.map((e) => e.lines.join('\n')).join('\n'),
      mode: 'single',
      chunks: 0,
      digest_levels: 0,
    })),
    callLlm: vi.fn(async (_llm: unknown, system: string, user: string) => {
      llmState.prompts.push({ system, user });
      if (system.startsWith('You look back')) return 'You kept most of your plans.';
      return `<think>planning</think>\`\`\`json
${JSON.stringify({
  headline: 'A steady week with one big appointment',
  agenda_notes: [{ event: 'e1', note: 'Leave early, traffic' }, { event: 'e99', note: 'made up' }],
  likely: [],
  possibilities: [{ title: 'A quiet evening', detail: 'Probably.', likelihood: 'likely' }],
  feelings: { summary: 'Mostly fine.', curve: [{ key: 'nope', mood: 4, energy: 0.5 }] },
  mindful: [{ title: 'Rest', detail: 'Sleep a little earlier.' }],
})}
\`\`\``;
    }),
  };
});

import { createApp } from '../../src/index';
import { query } from '../../src/db';
import { DEFAULT_USER_ID, resetIntegrationDatabase, setupIntegrationDatabase, teardownIntegrationDatabase } from '../helpers/testDb';
import { createTestUser } from '../helpers/auth';
import { cleanupStaleForecasts } from '../../src/services/future/generate';

const URL_A = 'https://cal.example.com/secret/future.ics';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function stamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function ics(events: { uid: string; title: string; start: Date }[]): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'X-WR-CALNAME:Personal',
    ...events.flatMap((e) => ['BEGIN:VEVENT', `UID:${e.uid}`, `DTSTART:${stamp(e.start)}`, `DTEND:${stamp(new Date(e.start.getTime() + HOUR))}`, `SUMMARY:${e.title}`, 'END:VEVENT']),
    'END:VCALENDAR',
  ].join('\r\n');
}

function binaryParser(res: any, callback: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

describe('My Future', () => {
  const app = createApp();
  const inTwoDays = new Date(Math.floor((Date.now() + 2 * DAY) / HOUR) * HOUR);

  async function addCalendar() {
    feeds.set(URL_A, ics([{ uid: 'dentist', title: 'Dentist', start: inTwoDays }]));
    const res = await request(app).post('/api/v1/calendar/sources').send({ url: URL_A });
    expect(res.status).toBe(201);
  }

  async function waitFor(id: string, done: (f: any) => boolean): Promise<any> {
    for (let i = 0; i < 100; i++) {
      const res = await request(app).get(`/api/v1/future/${id}`);
      if (done(res.body)) return res.body;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('timed out');
  }

  async function generate(body: Record<string, unknown> = {}) {
    const res = await request(app).post('/api/v1/future').send({ horizon: 'week', tone: 'coach', timezone: 'UTC', ...body });
    expect(res.status).toBe(202);
    return waitFor(res.body.id, (f) => f.status !== 'generating');
  }

  beforeAll(async () => {
    await setupIntegrationDatabase();
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    feeds.clear();
    llmState.configured = true;
    llmState.prompts = [];
  });

  afterAll(async () => {
    await teardownIntegrationDatabase();
  });

  it('says what is missing before it can forecast', async () => {
    llmState.configured = false;
    let status = await request(app).get('/api/v1/future/status');
    expect(status.body).toEqual({ llm_configured: false, has_calendars: false, running_id: null, lookback_running_id: null });
    expect((await request(app).post('/api/v1/future').send({ horizon: 'week', timezone: 'UTC' })).body.error).toMatch(/LLM/);

    llmState.configured = true;
    expect((await request(app).post('/api/v1/future').send({ horizon: 'week', timezone: 'UTC' })).body.error).toMatch(/calendar/);
    await addCalendar();
    status = await request(app).get('/api/v1/future/status');
    expect(status.body.has_calendars).toBe(true);
    expect((await request(app).post('/api/v1/future').send({ horizon: 'year', timezone: 'UTC' })).status).toBe(400);
    expect((await request(app).post('/api/v1/future').send({ horizon: 'week', timezone: 'Mars/Base' })).status).toBe(400);
    expect((await request(app).post('/api/v1/future').send({ horizon: 'week', tone: 'snarky', timezone: 'UTC' })).status).toBe(400);
  });

  it('writes a forecast in the background, grounded in the calendar', async () => {
    await addCalendar();
    const f = await generate({ note: '  Big week at work  ' });
    expect(f.status).toBe('done');
    expect(f.note).toBe('Big week at work');
    expect(f.model).toBe('test-model');
    expect(f.result.headline).toBe('A steady week with one big appointment');
    const items = f.result.agenda.flatMap((b: any) => b.items);
    expect(items).toEqual([expect.objectContaining({ kind: 'event', title: 'Dentist', note: 'Leave early, traffic' })]);
    expect(f.result.feelings.curve).toHaveLength(7);
    expect(f.result.feelings.curve.every((p: any) => p.estimated)).toBe(true);
    expect(f.meta.events_total).toBe(1);

    const prompt = llmState.prompts[0];
    expect(prompt.system).toMatch(/warm, encouraging coach/);
    expect(prompt.user).toContain('Big week at work');
    expect(prompt.user).toMatch(/e1 \| .* \| Dentist/);
    expect(prompt.user).not.toContain('secret');

    const list = await request(app).get('/api/v1/future');
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({ id: f.id, headline: 'A steady week with one big appointment', status: 'done' });
    expect(list.body[0].result).toBeUndefined();
  });

  it('runs one forecast at a time and fails ones a restart interrupted', async () => {
    await addCalendar();
    await query(
      `INSERT INTO future_forecasts (user_id, horizon, tone, period_from, period_to, timezone) VALUES ($1, 'week', 'coach', CURRENT_DATE, CURRENT_DATE + 6, 'UTC')`,
      [DEFAULT_USER_ID],
    );
    const busy = await request(app).post('/api/v1/future').send({ horizon: 'week', timezone: 'UTC' });
    expect(busy.status).toBe(409);
    expect((await request(app).get('/api/v1/future/status')).body.running_id).toBeTruthy();

    await cleanupStaleForecasts();
    const rows = await query(`SELECT status, error FROM future_forecasts`);
    expect(rows.rows[0]).toMatchObject({ status: 'failed', error: expect.stringMatching(/restart/) });
  });

  it('keeps versions when regenerating and relinks them when the first is deleted', async () => {
    await addCalendar();
    const first = await generate();
    const regen = await request(app).post(`/api/v1/future/${first.id}/regenerate`).send({ tone: 'blunt', note: 'More honesty' });
    expect(regen.status).toBe(202);
    const second = await waitFor(regen.body.id, (f) => f.status !== 'generating');
    expect(second).toMatchObject({ parent_id: first.id, tone: 'blunt', note: 'More honesty', period_from: first.period_from, status: 'done' });
    expect(llmState.prompts[1].system).toMatch(/blunt, caring friend/);

    const third = await waitFor((await request(app).post(`/api/v1/future/${second.id}/regenerate`).send({})).body.id, (f) => f.status !== 'generating');
    expect(third).toMatchObject({ parent_id: first.id, tone: 'blunt', note: 'More honesty' });

    expect((await request(app).delete(`/api/v1/future/${first.id}`)).status).toBe(204);
    const after = await query(`SELECT id, parent_id FROM future_forecasts ORDER BY created_at`);
    expect(after.rows).toEqual([
      { id: second.id, parent_id: null },
      { id: third.id, parent_id: second.id },
    ]);
    expect((await request(app).delete(`/api/v1/future/${first.id}`)).status).toBe(404);
  });

  it('keeps forecasts private to their owner', async () => {
    await addCalendar();
    const f = await generate();
    const other = await createTestUser('other');
    expect((await request(app).get(`/api/v1/future/${f.id}`).set('Cookie', other.cookie)).status).toBe(404);
    expect((await request(app).get('/api/v1/future').set('Cookie', other.cookie)).body).toEqual([]);
    expect((await request(app).delete(`/api/v1/future/${f.id}`).set('Cookie', other.cookie)).status).toBe(404);
    expect((await request(app).post(`/api/v1/future/${f.id}/lookback`).set('Cookie', other.cookie)).status).toBe(404);
  });

  it('looks back once the period has started', async () => {
    await addCalendar();
    const f = await generate();
    const res = await request(app).post(`/api/v1/future/${f.id}/lookback`);
    expect(res.status).toBe(202);
    const looked = await waitFor(f.id, (x) => x.lookback_status !== 'generating');
    expect(looked.lookback_status).toBe('done');
    expect(looked.lookback).toMatchObject({ final: false, reflection: 'You kept most of your plans.' });
    // The dentist is two days out: not counted yet.
    expect(looked.lookback.events.items).toEqual([]);
    expect(llmState.prompts.at(-1)!.system).toMatch(/warm, encouraging coach/);

    await query(`UPDATE future_forecasts SET period_from = CURRENT_DATE + 3, period_to = CURRENT_DATE + 9 WHERE id = $1`, [f.id]);
    expect((await request(app).post(`/api/v1/future/${f.id}/lookback`)).status).toBe(409);
  });

  it('backs up, restores and starts over', async () => {
    await addCalendar();
    const f = await generate();
    const regen = await request(app).post(`/api/v1/future/${f.id}/regenerate`).send({ tone: 'fortune' });
    await waitFor(regen.body.id, (x) => x.status !== 'generating');

    const exported = await request(app).get('/api/v1/backup/export').buffer(true).parse(binaryParser);
    expect(exported.status).toBe(200);

    const wiped = await request(app)
      .post('/api/v1/backup/start-over')
      .send({ first_confirmation: 'DELETE MY DATA', second_confirmation: 'START OVER', options: { delete_forecasts: true } });
    expect(wiped.status).toBe(200);
    expect((await query(`SELECT COUNT(*)::int AS n FROM future_forecasts`)).rows[0].n).toBe(0);

    const restore = await request(app)
      .post('/api/v1/backup/import')
      .attach('file', exported.body as Buffer, { filename: 'backup.zip', contentType: 'application/zip' });
    expect(restore.status).toBe(200);
    const rows = await query(`SELECT id, parent_id, tone, result->>'headline' AS headline FROM future_forecasts ORDER BY created_at`);
    expect(rows.rows).toEqual([
      { id: f.id, parent_id: null, tone: 'coach', headline: 'A steady week with one big appointment' },
      { id: regen.body.id, parent_id: f.id, tone: 'fortune', headline: 'A steady week with one big appointment' },
    ]);
  });
});
