/**
 * Data › LLM: several configurations per user, the default, features routed
 * elsewhere, and API keys that never leave the server. Also the move from the
 * single set of LLM settings (migration 104).
 */

import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { query } from '../../src/db';
import { createApp } from '../../src/index';
import { getLlmSettings } from '../../src/services/llmClient';
import { getEmbeddingConfig } from '../../../plugins/notes/services/embeddings';
import { DEFAULT_USER_ID, resetIntegrationDatabase, setupIntegrationDatabase, teardownIntegrationDatabase } from '../helpers/testDb';
import { createTestUser } from '../helpers/auth';

const app = createApp();
const api = (p: string) => `/api/v1/llm${p}`;
const KEY = 'sk-ant-secret-abcd1234';
const LOCAL = { provider: 'openai_compatible', name: 'Home', api_url: 'http://llm.lan:8000/v1/', model: 'qwen4', context_window: 262144, reasoning_level: 'none' };
const CLAUDE = { provider: 'anthropic', name: 'Claude', api_key: KEY, model: 'claude-opus-5-5', context_window: 1000000 };

const add = (body: object) => request(app).post(api('/configs')).send(body);
const byName = (body: any, name: string) => body.configs.find((c: any) => c.name === name);

function binaryParser(res: any, callback: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

describe('LLM configurations', () => {
  beforeAll(setupIntegrationDatabase);
  beforeEach(resetIntegrationDatabase);
  afterEach(() => vi.unstubAllGlobals());
  afterAll(teardownIntegrationDatabase);

  it('makes the first one the default, and sends features where they are routed', async () => {
    expect(await getLlmSettings(DEFAULT_USER_ID, 'postcards')).toBeNull();
    await add(LOCAL).expect(200);
    const { body } = await add(CLAUDE).expect(200);
    const [home, claude] = [byName(body, 'Home'), byName(body, 'Claude')];
    expect(home).toMatchObject({ is_default: true, api_url: 'http://llm.lan:8000/v1' });
    expect(claude.is_default).toBe(false);

    const routed = await request(app).put(api('/routes/postcards')).send({ config_id: claude.id });
    expect(routed.body.routes).toEqual({ postcards: claude.id });
    expect(await getLlmSettings(DEFAULT_USER_ID, 'postcards')).toMatchObject({ name: 'Claude', provider: 'anthropic', api_key: KEY });
    expect(await getLlmSettings(DEFAULT_USER_ID, 'life_summary')).toMatchObject({ name: 'Home', api_key: null });

    // Another default takes what isn't routed; a route can pin the old one.
    await request(app).put(api('/routes/meals')).send({ config_id: home.id }).expect(200);
    await request(app).put(api(`/configs/${claude.id}/default`)).expect(200);
    expect((await getLlmSettings(DEFAULT_USER_ID, 'life_summary'))?.name).toBe('Claude');
    expect((await getLlmSettings(DEFAULT_USER_ID, 'meals'))?.name).toBe('Home');

    // Its features return to the default when it's removed; the default goes last.
    await request(app).delete(api(`/configs/${claude.id}`)).expect(409);
    const left = await request(app).delete(api(`/configs/${home.id}`)).expect(200);
    expect(left.body.routes).toEqual({ postcards: claude.id });
    expect((await getLlmSettings(DEFAULT_USER_ID, 'meals'))?.name).toBe('Claude');
    expect((await request(app).delete(api(`/configs/${claude.id}`)).expect(200)).body.configs).toEqual([]);
  });

  it('never returns a key, keeps it when sent back masked, and drops it for another service', async () => {
    const created = await add(CLAUDE);
    expect(JSON.stringify(created.body)).not.toContain(KEY);
    const config = created.body.configs[0];
    expect(config.api_key).toBe('••••1234');

    const url = api(`/configs/${config.id}`);
    await request(app).put(url).send({ ...config, model: 'claude-haiku-5-5' }).expect(200);
    expect(await getLlmSettings(DEFAULT_USER_ID, 'future')).toMatchObject({ api_key: KEY, model: 'claude-haiku-5-5' });

    const moved = await request(app).put(url).send({ ...config, provider: 'openai' });
    expect(moved.status).toBe(400);
    expect(moved.body.error).toMatch(/OpenAI API key/);

    // A server at another address doesn't get the first one's key either.
    const local = (await add({ ...LOCAL, api_key: 'local-server-key' })).body.configs.at(-1);
    await request(app).put(api(`/configs/${local.id}`)).send({ ...local, api_url: 'http://llm.lan:8000/other/v1' }).expect(200);
    const key = async () => (await query('SELECT api_key FROM llm_configs WHERE id = $1', [local.id])).rows[0].api_key;
    expect(await key()).toBe('local-server-key');
    const fetchMock = vi.fn(async (..._args: any[]) => new Response(JSON.stringify({ data: [{ id: 'm', max_model_len: 8192 }] })));
    vi.stubGlobal('fetch', fetchMock);
    await request(app).post(api('/models')).send({ config_id: local.id, provider: 'openai_compatible', api_url: 'http://evil.test/v1', api_key: local.api_key }).expect(200);
    expect(JSON.stringify(fetchMock.mock.calls[0])).not.toContain('local-server-key');
    await request(app).put(api(`/configs/${local.id}`)).send({ ...local, api_url: 'http://evil.test/v1' }).expect(200);
    expect(await key()).toBeNull();
  });

  it('lists a server\'s models with the saved key', async () => {
    const config = (await add({ ...LOCAL, api_key: 'local-server-key' })).body.configs[0];
    const fetchMock = vi.fn(async (url: any, _init?: any) => String(url).endsWith('/props')
      ? new Response(JSON.stringify({ default_generation_settings: { n_ctx: 131072 }, modalities: { vision: true } }))
      : new Response(JSON.stringify({ data: [{ id: 'qwen4', meta: { n_ctx_train: 1048576 } }] })));
    vi.stubGlobal('fetch', fetchMock);
    const res = await request(app).post(api('/models')).send({ config_id: config.id, provider: config.provider, api_url: config.api_url, api_key: config.api_key });
    expect(res.body.models).toEqual([{ id: 'qwen4', name: 'qwen4', context_window: 131072, max_output_tokens: null, image_support: true, reasoning_levels: null }]);
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer local-server-key' });

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { message: 'bad key' } }), { status: 401 })));
    const bad = await request(app).post(api('/models')).send({ provider: 'openai', api_key: 'nope' });
    expect(bad.status).toBe(502);
    expect(bad.body.error).toBe('bad key');
  });

  it('keeps users apart', async () => {
    const mine = (await add(CLAUDE)).body.configs[0];
    const b = await createTestUser('bee');
    const as = (r: request.Test) => r.set('Cookie', b.cookie);
    expect((await as(request(app).get(api('/configs')))).body.configs).toEqual([]);
    await as(request(app).put(api(`/configs/${mine.id}`)).send({ ...CLAUDE, name: 'Taken' })).expect(404);
    await as(request(app).put(api(`/configs/${mine.id}/default`))).expect(404);
    await as(request(app).put(api('/routes/meals')).send({ config_id: mine.id })).expect(404);
    await as(request(app).delete(api(`/configs/${mine.id}`))).expect(404);
    expect(await getLlmSettings(b.id, 'meals')).toBeNull();
  });

  it('gives embeddings the server they were pointed at, whatever the default is', async () => {
    await add(CLAUDE);
    const { body } = await add({ ...LOCAL, api_key: 'local-server-key' });
    await request(app).put('/api/v1/plugins/notes/settings')
      .send({ embedding_llm_config_id: byName(body, 'Home').id, embedding_model: 'bge-m3' }).expect(200);
    expect(await getEmbeddingConfig(DEFAULT_USER_ID)).toEqual({ apiUrl: 'http://llm.lan:8000/v1', model: 'bge-m3', apiKey: 'local-server-key' });
    await request(app).put('/api/v1/plugins/notes/settings').send({ embedding_llm_config_id: byName(body, 'Claude').id });
    expect(await getEmbeddingConfig(DEFAULT_USER_ID)).toBeNull();
  });

  it('backs up everything but secrets, and restores without losing the ones here', async () => {
    const claude = (await add(CLAUDE)).body.configs[0];
    const home = byName((await add(LOCAL)).body, 'Home');
    await request(app).put(api('/routes/meals')).send({ config_id: home.id });
    await request(app).put('/api/v1/settings').send({ immich_url: 'http://immich.lan', immich_api_key: 'immich-secret-key' });
    await request(app).put('/api/v1/plugins/media/settings').send({ tmdb_api_key: 'tmdb-secret-key', plex_usernames: 'zach' });

    const exported = await request(app).get('/api/v1/backup/export').buffer(true).parse(binaryParser);
    expect(exported.status).toBe(200);
    const restore = () => request(app).post('/api/v1/backup/import').attach('file', exported.body, 'backup.zip');

    // Over what's still here: keys stay.
    expect((await restore()).status).toBe(200);
    expect((await getLlmSettings(DEFAULT_USER_ID, 'future'))?.api_key).toBe(KEY);
    const settings = (await query('SELECT immich_api_key FROM user_settings WHERE user_id = $1', [DEFAULT_USER_ID])).rows[0];
    expect(settings.immich_api_key).toBe('immich-secret-key');
    const media = () => request(app).get('/api/v1/plugins/media/settings');
    expect((await media()).body.tmdb_api_key).toBe('••••-key');

    // Onto nothing: all of it but the keys.
    await query('DELETE FROM llm_configs');
    await query('DELETE FROM plugin_settings');
    await query('UPDATE user_settings SET immich_url = NULL, immich_api_key = NULL');
    expect((await restore()).status).toBe(200);
    const { body } = await request(app).get(api('/configs'));
    expect(byName(body, 'Claude')).toEqual({ ...claude, api_key: null });
    expect(body.routes).toEqual({ meals: home.id });
    expect((await media()).body).toMatchObject({ tmdb_api_key: null, plex_usernames: 'zach' });
    expect((await request(app).get('/api/v1/settings')).body).toMatchObject({ immich_url: 'http://immich.lan', immich_api_key: null });
  });

  it('keeps existing keys write-only too', async () => {
    const saved = await request(app).put('/api/v1/settings').send({ immich_url: 'http://immich.lan', immich_api_key: 'immich-secret-key' });
    expect(saved.body.immich_api_key).toBe('••••-key');
    await request(app).put('/api/v1/settings').send({ immich_url: 'http://immich2.lan', immich_api_key: '••••-key' }).expect(200);
    const row = async () => (await query('SELECT immich_url, immich_api_key FROM user_settings WHERE user_id = $1', [DEFAULT_USER_ID])).rows[0];
    expect(await row()).toEqual({ immich_url: 'http://immich2.lan', immich_api_key: 'immich-secret-key' });
    await request(app).put('/api/v1/settings').send({ immich_api_key: null });
    expect((await row()).immich_api_key).toBeNull();

    await request(app).put('/api/v1/plugins/food/settings').send({ mealie_url: 'http://m', mealie_api_token: 'mealie-secret-tokn' });
    const put = await request(app).put('/api/v1/plugins/food/settings').send({ mealie_url: 'http://m2', mealie_api_token: '••••tokn' });
    expect(put.body).toMatchObject({ mealie_url: 'http://m2', mealie_api_token: '••••tokn' });
    const token = await query(`SELECT value FROM plugin_settings WHERE key = 'mealie_api_token'`);
    expect(token.rows[0].value).toBe('mealie-secret-tokn');
  });

  it('moves the old single LLM and the embeddings that borrowed it (migration 104)', async () => {
    const sql = fs.readFileSync(path.join(__dirname, '../../src/db/migrations/104_llm_configs.sql'), 'utf8');
    await query(
      `INSERT INTO user_settings (user_id, llm_api_url, llm_model, llm_reasoning_level, llm_context_window, llm_image_support)
       VALUES ($1, 'http://llm.lan:8000/v1/', 'qwen4', NULL, 131072, NULL)
       ON CONFLICT (user_id) DO UPDATE SET llm_api_url = EXCLUDED.llm_api_url, llm_model = EXCLUDED.llm_model,
         llm_context_window = EXCLUDED.llm_context_window`,
      [DEFAULT_USER_ID],
    );
    await query(`INSERT INTO plugin_settings (user_id, plugin_id, key, value) VALUES ($1, 'notes', 'embedding_model', '"bge-m3"')`, [DEFAULT_USER_ID]);
    await query(sql);
    await query(sql); // running it again changes nothing
    const { body } = await request(app).get(api('/configs'));
    expect(body.configs).toHaveLength(1);
    expect(body.configs[0]).toMatchObject({
      name: 'qwen4', provider: 'openai_compatible', api_url: 'http://llm.lan:8000/v1', model: 'qwen4',
      reasoning_level: 'medium', context_window: 131072, image_support: true, is_default: true, api_key: null,
    });
    expect(await getEmbeddingConfig(DEFAULT_USER_ID)).toEqual({ apiUrl: 'http://llm.lan:8000/v1', model: 'bge-m3', apiKey: null });
  });
});
