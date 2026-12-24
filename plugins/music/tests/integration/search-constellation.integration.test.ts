/** The Search Constellation, whole: drawn from imported searches by stand-in models, changed, backed up, and never anyone else's. */
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const llm = vi.hoisted(() => ({ asked: [] as { feature: string; system: string; user: string }[], broken: false }));
vi.mock('../../../../server/src/services/publicFetch', async (actual) => ({
  ...(await actual<object>()),
  fetchPublic: vi.fn(async () => ({ contentType: 'application/json', body: Buffer.from('{"results":[]}') })),
}));
vi.mock('../../../../server/src/services/llmClient', async (actual) => ({
  ...(await actual<object>()),
  getLlmSettings: vi.fn(async (_user: string, feature: string) => ({ feature, name: 'Stand-in', provider: 'openai_compatible', api_url: 'http://llm.invalid/v1', api_key: null, model: 'm', reasoning_level: 'none', context_window: 64000, max_output_tokens: null, image_support: false })),
  callLlm: vi.fn(async (settings: { feature: string }, system: string, user: string) => {
    llm.asked.push({ feature: settings.feature, system, user });
    if (llm.broken) return 'I would rather not.';
    if (system.includes('THE STUDENTS') || user.includes('THE STUDENTS')) return JSON.stringify({ students: [{ n: 1, remarks: [{ text: 'All those trains.', group: 1 }, { text: 'It is cold up here.', group: null }] }] });
    // Topics go together by the first word of their first example.
    const groups = new Map<string, number[]>();
    for (const [, n, word] of user.matchAll(/^(\d+)\. \([^)]*\) "(\w+)/gm)) groups.set(word, [...(groups.get(word) ?? []), Number(n)]);
    return JSON.stringify({ groups: [...groups].map(([name, topics]) => ({ name, about: `You like ${name}.`, topics })), stray: [] });
  }),
}));
const vectors = vi.hoisted(() => ({ up: true, asked: 0, model: 'embedder' }));
const KINDS = ['trains', 'bread', 'pandas', 'tides'];
vi.mock('../../../notes/services/embeddings', async (actual) => ({
  ...(await actual<object>()),
  getEmbeddingConfig: vi.fn(async () => ({ apiUrl: 'http://pc.invalid:8001/v1', model: vectors.model, apiKey: null })),
  embedTexts: vi.fn(async (_c: unknown, texts: string[]) => {
    if (!vectors.up) throw new Error('Could not reach the embedding endpoint at http://pc.invalid:8001/v1: fetch failed');
    vectors.asked += texts.length;
    return texts.map((t) => {
      const kind = KINDS.findIndex((k) => t.includes(k));
      let h = 7;
      for (const c of t) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
      return Array.from({ length: 400 }, (_, d) => 1 + (d % KINDS.length === kind ? 2 : 0) + Math.sin(h * (d + 1)) * 0.5);
    });
  }),
}));

import app from '../../../../server/src/index';
import { query } from '../../../../server/src/db';
import { DEFAULT_USER_ID, resetIntegrationDatabase, setupIntegrationDatabase, teardownIntegrationDatabase } from '../../../../server/tests/helpers/testDb';
import { createTestUser } from '../../../../server/tests/helpers/auth';
import { forgetBand } from '../../services/bandHost';

const SKY = '/api/v1/music/band/sky';
const IMPORT = '/api/v1/google-activity/search/import';
const HOUR = 3_600_000;
const T0 = Date.UTC(2019, 5, 1, 12);
const entry = (title: string, at: number, url = 'https://www.google.com/search?q=x') => ({ header: 'Search', products: ['Search'], title, titleUrl: url, time: new Date(at).toISOString() });
/** 120 different things searched for, each hours from the next; the first typed in two steps, and with a page opened after. */
const history = () => [
  entry('Searched for trains numb', T0 - 20_000),
  ...Array.from({ length: 120 }, (_, i) => entry(`Searched for ${KINDS[i % 4]} number ${i} ${'abcdefgh'[i % 8].repeat(3 + (i % 5))}`, T0 + i * 5 * HOUR)),
  entry('Visited A Page About Trains', T0 + 60_000, 'https://www.google.com/url?q=https://example.org/trains&usg=x'),
];
const bring = (entries: object[]) => request(app).post(IMPORT).attach('file', Buffer.from(JSON.stringify(entries)), 'MyActivity.json');

async function drawn(body: object = {}) {
  const res = await request(app).post(`${SKY}/draw`).send(body);
  expect(res.status).toBe(202);
  for (let i = 0; i < 200; i++) {
    const row = (await query('SELECT status, error FROM jobs WHERE id = $1', [res.body.job.id])).rows[0];
    if (!['pending', 'running'].includes(row.status)) return row as { status: string; error: string | null };
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('the job did not finish');
}
const look = async () => (await request(app).get(SKY)).body;

describe('Band Class: the Search Constellation', () => {
  beforeAll(setupIntegrationDatabase);
  beforeEach(async () => {
    await resetIntegrationDatabase();
    forgetBand(DEFAULT_USER_ID);
    Object.assign(llm, { asked: [], broken: false });
    Object.assign(vectors, { up: true, asked: 0, model: 'embedder' });
    for (let i = 0; i < 60; i++) await query(`INSERT INTO music_scrobbles (user_id, played_at, title, artists, timezone, listened_for) VALUES ($1, $2, 'River Song', '{Folk Duo}', 'UTC', 180)`, [DEFAULT_USER_ID, new Date(Date.UTC(2020, i % 6, 10, 12, i)).toISOString()]);
    await query(`INSERT INTO music_band (user_id, state) VALUES ($1, $2)`, [DEFAULT_USER_ID, JSON.stringify({ characters: { 'e-2020-01': { name: 'Ada Reef' } } })]);
  });
  afterAll(teardownIntegrationDatabase);

  it('isn’t there without searches, and draws them when there are some', async () => {
    expect((await request(app).get('/api/v1/music/band')).body.constellation).toBeUndefined();
    await bring(history());
    expect((await request(app).get('/api/v1/music/band')).body.constellation).toBe(true);

    const before = await look();
    expect(before).toMatchObject({ total: 120, sky: null, stars: null, makers: { llm: { name: 'Stand-in', where: 'llm.invalid', cloud: false }, embeddings: { name: 'embedder', where: 'pc.invalid:8001', cloud: false } } });
    expect(await drawn()).toEqual({ status: 'completed', error: null });
    const { sky, stars, waiting } = await look();
    expect(waiting).toBe(0);
    expect(sky.groups.map((g: any) => g.name).sort()).toEqual([...KINDS].sort());
    expect(stars.id).toHaveLength(120);
    // Everything's with its own kind.
    const nameOf = (t: number) => sky.groups.find((g: any) => g.id === sky.topics[t].group)?.name;
    const placed = stars.topic.flatMap((t: number, i: number) => (t < 0 ? [] : [[nameOf(t), stars.text[i].split(' ')[0]]]));
    expect(placed.length).toBeGreaterThan(105);
    for (const [group, kind] of placed) expect(group).toBe(kind);
    expect(sky.remarks['e-2020-01']).toEqual({ name: 'Ada Reef', lines: [{ text: 'All those trains.', group: 's1' }, { text: 'It is cold up here.', group: null }] });
    // Only the model chosen for it was asked, and no words are kept beside the hashes.
    expect(new Set(llm.asked.map((a) => a.feature))).toEqual(new Set(['search_constellation']));
    expect(JSON.stringify((await query('SELECT * FROM band_sky_texts LIMIT 3')).rows)).not.toContain('number');
  });

  it('goes on where it was when the embedding server is off, and leaves the sky alone when the LLM fails', async () => {
    await bring(history());
    vectors.up = false;
    expect(await drawn()).toMatchObject({ status: 'failed', error: expect.stringContaining('Could not reach the embedding endpoint') });
    vectors.up = true;
    expect((await drawn()).status).toBe('completed');
    const was = (await look()).sky;
    llm.broken = true;
    expect((await drawn({ fresh: true })).status).toBe('failed');
    expect((await look()).sky).toEqual(was);
    llm.broken = false;
    expect((await drawn({ fresh: true })).status).toBe('completed');
    // Read once, however often it's drawn.
    expect(vectors.asked).toBe(120);
  });

  it('puts new stars in without moving any, and keeps what was changed', async () => {
    await bring(history());
    await drawn();
    const was = await look();
    const g = was.sky.groups[0];
    const patched = await request(app).patch(`${SKY}/groups/${g.id}`).send({ name: 'My Own Name', colour: '#123456' });
    expect(patched.body).toMatchObject({ name: 'My Own Name', colour: '#123456' });
    expect((await request(app).patch(`${SKY}/groups/nope`).send({ name: 'x' })).status).toBe(404);
    await bring([...history(), entry(`Searched for ${g.name} brand new thing`, T0 + 5000 * HOUR)]);
    expect((await look()).waiting).toBe(1);
    expect((await drawn()).status).toBe('completed');
    const now = await look();
    expect(now.waiting).toBe(0);
    expect(now.sky.groups).toEqual([{ ...g, name: 'My Own Name', colour: '#123456' }, ...was.sky.groups.slice(1)]);
    expect(now.stars.topic.slice(0, 120)).toEqual(was.stars.topic);
    expect(now.stars.near.slice(0, 120)).toEqual(was.stars.near);
    await request(app).patch(`${SKY}/groups/${g.id}`).send({ hidden: true });
    expect((await look()).stars.id.length).toBeLessThan(121);
    // Another embedding model can't place new ones.
    vectors.model = 'another';
    expect(await drawn()).toMatchObject({ status: 'failed', error: expect.stringContaining('another embedding model') });
  });

  it('tells about a star, and deletes it for good: importing again doesn’t bring it back', async () => {
    await bring(history());
    await drawn();
    const { stars } = await look();
    const id = stars.id[0];
    const star = (await request(app).get(`${SKY}/stars/${id}`)).body;
    expect(star).toMatchObject({ text: 'trains number 0 aaa', day: '2019-06-01', time: '8:00 AM', steps: [{ text: 'trains numb' }], pages: [{ title: 'A Page About Trains', url: 'https://example.org/trains' }], others_total: 0 });
    expect((await request(app).delete(`${SKY}/stars/${id}?pages=1`)).status).toBe(204);
    expect((await request(app).get(`${SKY}/stars/${id}`)).status).toBe(404);
    expect((await look()).stars.id).not.toContain(id);
    const again = await request(app).post(`${IMPORT}/preview`).attach('file', Buffer.from(JSON.stringify(history())), 'MyActivity.json');
    expect(again.body).toMatchObject({ new_count: 0, already_imported: 119, deleted_before: 3 });
    expect((await query('SELECT COUNT(*)::int AS n FROM band_sky_texts')).rows[0].n).toBe(119);
  });

  it('is in backups, and goes with the searches', async () => {
    await bring(history());
    await drawn();
    await request(app).delete(`${SKY}/stars/${(await look()).stars.id[5]}`);
    const was = await look();
    const { server } = await import('../../../google_activity/server');
    const saved = JSON.parse(JSON.stringify(await server.backupExport!({ user_id: DEFAULT_USER_ID } as any)));
    await server.deleteUserData!({ user_id: DEFAULT_USER_ID } as any);
    for (const t of ['band_skies', 'band_sky_texts', 'google_activity_deleted']) expect((await query(`SELECT COUNT(*)::int AS n FROM ${t}`)).rows[0].n, t).toBe(0);
    await server.backupImport!({ user_id: DEFAULT_USER_ID } as any, saved);
    // As it was, with neither model asked.
    const asked = [vectors.asked, llm.asked.length];
    expect(await look()).toEqual(was);
    expect([vectors.asked, llm.asked.length]).toEqual(asked);
    expect((await bring(history())).status).toBe(400);
  });

  it('is nobody else’s: not a visitor’s, not a link’s, not another account’s', async () => {
    await bring(history());
    await drawn();
    const id = (await look()).stars.id[0];
    const other = await createTestUser('other');
    const as = (r: request.Test) => r.set('Cookie', other.cookie);
    expect((await as(request(app).get(SKY))).body).toMatchObject({ total: 0, sky: null, stars: null });
    expect((await as(request(app).get(`${SKY}/stars/${id}`))).status).toBe(404);
    expect((await as(request(app).delete(`${SKY}/stars/${id}`))).status).toBe(404);
    expect((await as(request(app).patch(`${SKY}/groups/s1`).send({ name: 'Mine' }))).status).toBe(404);
    // Invited in, and with the link.
    const B = '/api/v1/music/band';
    await request(app).put(`${B}/people/sharing`).send({ on: true });
    await query(`INSERT INTO band_invites (from_id, to_id, status) VALUES ($1, $2, 'accepted')`, [DEFAULT_USER_ID, other.id]);
    const visit = await as(request(app).get(`${B}/visit/${DEFAULT_USER_ID}`));
    expect(visit.status).toBe(200);
    expect(JSON.stringify(visit.body)).not.toMatch(/constellation|"sky"|All those trains|number 0/);
    expect((await as(request(app).get(`${B}/visit/${DEFAULT_USER_ID}/sky`))).status).toBe(404);
  });
});
