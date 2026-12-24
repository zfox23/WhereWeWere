/**
 * The user's LLM configurations (Data › LLM): which one is the default, and
 * which features go to another. API keys are only read here and handed to the
 * client that makes the request; views of a configuration have them masked.
 */

import type { PoolClient } from 'pg';
import { isMaskedSecret, maskSecret } from 'wwp-shared';
import { pool, query } from '../db';
import { isUuid } from './batching';
import { normalizeServiceUrl } from './serviceUrl';
import { baseUrlFor, providerInfo, type LlmProvider } from './llmProviders';

/** What the LLM is used for; each can go to its own configuration. */
export const LLM_FEATURES = [
  { id: 'life_summary', label: 'Life Summary' },
  { id: 'postcards', label: 'Postcards' },
  { id: 'day_summaries', label: 'Day summaries' },
  { id: 'future', label: 'My Future' },
  { id: 'band_class', label: 'Band Class' },
  { id: 'search_constellation', label: 'Search Constellation (reads your Google searches)' },
  { id: 'note_themes', label: 'Note theme names' },
  { id: 'meals', label: 'Meal suggestions' },
] as const;

export type LlmFeature = (typeof LLM_FEATURES)[number]['id'];

export function isLlmFeature(value: unknown): value is LlmFeature {
  return LLM_FEATURES.some((f) => f.id === value);
}

export interface LlmConfigRow {
  id: string;
  user_id: string;
  name: string;
  provider: LlmProvider;
  api_url: string | null;
  api_key: string | null;
  model: string;
  reasoning_level: string | null;
  context_window: number;
  max_output_tokens: number | null;
  image_support: boolean;
  is_default: boolean;
}

/** A configuration as the browser sees it. */
export type LlmConfigView = Omit<LlmConfigRow, 'user_id'>;

/** A problem with what the user entered, to be shown as it is. */
export class LlmConfigError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const MAX_CONFIGS = 30;

function view(row: LlmConfigRow): LlmConfigView {
  return {
    id: row.id,
    name: row.name,
    provider: row.provider,
    api_url: row.api_url,
    api_key: maskSecret(row.api_key),
    model: row.model,
    reasoning_level: row.reasoning_level,
    context_window: row.context_window,
    max_output_tokens: row.max_output_tokens,
    image_support: row.image_support,
    is_default: row.is_default,
  };
}

export async function listLlmConfigs(userId: string): Promise<LlmConfigView[]> {
  const r = await query('SELECT * FROM llm_configs WHERE user_id = $1 ORDER BY created_at, id', [userId]);
  return (r.rows as LlmConfigRow[]).map(view);
}

export async function getLlmConfig(userId: string, id: string): Promise<LlmConfigRow | null> {
  if (!isUuid(id)) return null;
  const r = await query('SELECT * FROM llm_configs WHERE id = $1 AND user_id = $2', [id, userId]);
  return (r.rows[0] as LlmConfigRow | undefined) ?? null;
}

/** Features sent somewhere other than the default: { feature: configId }. */
export async function listLlmRoutes(userId: string): Promise<Partial<Record<LlmFeature, string>>> {
  const r = await query('SELECT feature, config_id FROM llm_routes WHERE user_id = $1', [userId]);
  return Object.fromEntries(r.rows.filter((row) => isLlmFeature(row.feature)).map((row) => [row.feature, row.config_id]));
}

/** The configuration a feature uses: the one it's routed to, else the default. */
export async function llmConfigFor(userId: string, feature: LlmFeature): Promise<LlmConfigRow | null> {
  const r = await query(
    `SELECT c.* FROM llm_configs c
     LEFT JOIN llm_routes r ON r.config_id = c.id AND r.user_id = c.user_id AND r.feature = $2
     WHERE c.user_id = $1 AND (r.feature IS NOT NULL OR c.is_default)
     ORDER BY (r.feature IS NOT NULL) DESC LIMIT 1`,
    [userId, feature],
  );
  return (r.rows[0] as LlmConfigRow | undefined) ?? null;
}

// ---------------------------------------------------------------------------
// Changes
// ---------------------------------------------------------------------------

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function count(value: unknown, label: string): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0 || n > 2_000_000_000) throw new LlmConfigError(`${label} must be a whole number of tokens.`);
  return n;
}

/**
 * The key to use for `provider` at `apiUrl`: a new one if entered, null if it
 * was removed, else the saved one. A saved key is only ever sent to the
 * service it was entered for, so moving to another one drops it.
 */
export function effectiveKey(
  entered: unknown,
  saved: Pick<LlmConfigRow, 'provider' | 'api_url' | 'api_key'> | null,
  provider: LlmProvider,
  apiUrl: string | null,
): string | null {
  if (typeof entered === 'string' && !isMaskedSecret(entered)) return entered.trim() || null;
  if (entered === null || !saved?.api_key || saved.provider !== provider) return null;
  const origin = (url: string) => new URL(url).origin;
  return origin(baseUrlFor(provider, apiUrl)) === origin(baseUrlFor(saved.provider, saved.api_url)) ? saved.api_key : null;
}

/** The provider and address in a request, checked. */
export function parseEndpoint(body: Record<string, unknown>): { provider: LlmProvider; apiUrl: string | null } {
  const provider = providerInfo(body.provider)?.id;
  if (!provider) throw new LlmConfigError('Choose a provider.');
  if (provider !== 'openai_compatible') return { provider, apiUrl: null };
  const apiUrl = normalizeServiceUrl(body.api_url);
  if (!apiUrl) throw new LlmConfigError('The API URL must be an http(s) address with no ?, # or user:password@.');
  return { provider, apiUrl };
}

type Fields = Omit<LlmConfigRow, 'id' | 'user_id' | 'is_default'>;

function parseConfig(body: Record<string, unknown>, saved: LlmConfigRow | null): Fields {
  const { provider, apiUrl } = parseEndpoint(body);
  const info = providerInfo(provider)!;
  const model = text(body.model, 200);
  if (!model) throw new LlmConfigError('Choose a model.');
  const level = text(body.reasoning_level, 20).toLowerCase() || null;
  // A self-hosted server may have levels of its own.
  if (level && info.cloud && !info.reasoning_levels.includes(level)) {
    throw new LlmConfigError(`${info.label} has no reasoning level “${level}”.`);
  }
  const apiKey = effectiveKey(body.api_key, saved, provider, apiUrl);
  if (info.cloud && !apiKey) throw new LlmConfigError(`Enter your ${info.label} API key.`);
  return {
    name: text(body.name, 100) || model,
    provider,
    api_url: apiUrl,
    api_key: apiKey,
    model,
    reasoning_level: level,
    context_window: count(body.context_window, 'Context window') ?? info.default_context_window,
    max_output_tokens: count(body.max_output_tokens, 'Longest reply'),
    image_support: body.image_support === true,
  };
}

const values = (f: Fields) => [
  f.name, f.provider, f.api_url, f.api_key, f.model, f.reasoning_level, f.context_window, f.max_output_tokens, f.image_support,
];

/** Run changes for one user at a time, so there's always exactly one default. */
async function change<T>(userId: string, run: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const out = await run(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Add a configuration. The first one becomes the default. */
export async function createLlmConfig(userId: string, body: Record<string, unknown>): Promise<LlmConfigView> {
  const fields = parseConfig(body, null);
  return change(userId, async (client) => {
    const have = (await client.query('SELECT COUNT(*)::int AS n FROM llm_configs WHERE user_id = $1', [userId])).rows[0].n as number;
    if (have >= MAX_CONFIGS) throw new LlmConfigError(`At most ${MAX_CONFIGS} configurations.`);
    const r = await client.query(
      `INSERT INTO llm_configs (user_id, name, provider, api_url, api_key, model, reasoning_level, context_window,
                                max_output_tokens, image_support, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [userId, ...values(fields), have === 0],
    );
    return view(r.rows[0] as LlmConfigRow);
  });
}

export async function updateLlmConfig(userId: string, id: string, body: Record<string, unknown>): Promise<LlmConfigView> {
  const saved = await getLlmConfig(userId, id);
  if (!saved) throw new LlmConfigError('That configuration no longer exists.', 404);
  const fields = parseConfig(body, saved);
  const r = await query(
    `UPDATE llm_configs SET name = $3, provider = $4, api_url = $5, api_key = $6, model = $7, reasoning_level = $8,
            context_window = $9, max_output_tokens = $10, image_support = $11, updated_at = NOW()
     WHERE id = $2 AND user_id = $1 RETURNING *`,
    [userId, id, ...values(fields)],
  );
  if (!r.rows[0]) throw new LlmConfigError('That configuration no longer exists.', 404);
  return view(r.rows[0] as LlmConfigRow);
}

export async function setDefaultLlmConfig(userId: string, id: string): Promise<void> {
  if (!(await getLlmConfig(userId, id))) throw new LlmConfigError('That configuration no longer exists.', 404);
  await change(userId, async (client) => {
    // Two steps: the "one default" index is checked row by row.
    await client.query('UPDATE llm_configs SET is_default = FALSE WHERE user_id = $1 AND is_default', [userId]);
    const r = await client.query('UPDATE llm_configs SET is_default = TRUE WHERE id = $1 AND user_id = $2', [id, userId]);
    if (!r.rowCount) throw new LlmConfigError('That configuration no longer exists.', 404);
  });
}

/**
 * Remove a configuration; its features return to the default. The default
 * itself can only go last: which one replaces it (and so who gets the data)
 * is the user's choice.
 */
export async function deleteLlmConfig(userId: string, id: string): Promise<void> {
  if (!isUuid(id)) throw new LlmConfigError('That configuration no longer exists.', 404);
  await change(userId, async (client) => {
    const rows = (await client.query('SELECT id, is_default FROM llm_configs WHERE user_id = $1', [userId])).rows as LlmConfigRow[];
    const row = rows.find((r) => r.id === id);
    if (!row) throw new LlmConfigError('That configuration no longer exists.', 404);
    if (row.is_default && rows.length > 1) throw new LlmConfigError('Set another configuration as the default first.', 409);
    await client.query('DELETE FROM llm_configs WHERE id = $1 AND user_id = $2', [id, userId]);
  });
}

/** Send a feature to a configuration, or back to the default (null). */
export async function setLlmRoute(userId: string, feature: unknown, configId: unknown): Promise<void> {
  if (!isLlmFeature(feature)) throw new LlmConfigError('Unknown feature.');
  if (configId === null) {
    await query('DELETE FROM llm_routes WHERE user_id = $1 AND feature = $2', [userId, feature]);
    return;
  }
  if (typeof configId !== 'string' || !(await getLlmConfig(userId, configId))) {
    throw new LlmConfigError('That configuration no longer exists.', 404);
  }
  await query(
    `INSERT INTO llm_routes (user_id, feature, config_id) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, feature) DO UPDATE SET config_id = EXCLUDED.config_id`,
    [userId, feature, configId],
  );
}

// ---------------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------------

/** Configurations with the features routed to them, without their API keys. */
export async function exportLlmConfigs(userId: string): Promise<Record<string, unknown>[]> {
  const r = await query(
    `SELECT c.id, c.name, c.provider, c.api_url, c.model, c.reasoning_level, c.context_window, c.max_output_tokens,
            c.image_support, c.is_default, c.created_at,
            ARRAY(SELECT feature FROM llm_routes WHERE config_id = c.id ORDER BY feature) AS features
     FROM llm_configs c WHERE c.user_id = $1 ORDER BY c.created_at, c.id`,
    [userId],
  );
  return r.rows;
}

/**
 * Put configurations back. One that's still here is left as it is (with its
 * key); current choices of default and routes win over the backup's.
 */
export async function restoreLlmConfigs(client: PoolClient, userId: string, rows: unknown[]): Promise<{ inserted: number; skipped: number }> {
  let inserted = 0;
  let skipped = 0;
  for (const raw of rows) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const provider = providerInfo(r.provider);
    const apiUrl = provider && !provider.cloud ? normalizeServiceUrl(r.api_url) : null;
    const model = text(r.model, 200);
    if (!isUuid(r.id) || !provider || !model || (!provider.cloud && !apiUrl)) {
      skipped += 1;
      continue;
    }
    const tokens = (value: unknown) => (Number.isInteger(value) && (value as number) > 0 && (value as number) <= 2_000_000_000 ? value : null);
    const result = await client.query(
      `INSERT INTO llm_configs (id, user_id, name, provider, api_url, model, reasoning_level, context_window,
                                max_output_tokens, image_support, is_default, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
               $11 AND NOT EXISTS (SELECT 1 FROM llm_configs WHERE user_id = $2 AND is_default),
               COALESCE($12::timestamptz, NOW()))
       ON CONFLICT (id) DO NOTHING`,
      [
        r.id, userId, text(r.name, 100) || model, provider.id, apiUrl, model, text(r.reasoning_level, 20) || null,
        tokens(r.context_window) ?? provider.default_context_window, tokens(r.max_output_tokens), r.image_support === true,
        r.is_default === true,
        typeof r.created_at === 'string' && !Number.isNaN(Date.parse(r.created_at)) ? r.created_at : null,
      ],
    );
    if (result.rowCount) inserted += 1;
    else skipped += 1;
    for (const feature of Array.isArray(r.features) ? r.features.filter(isLlmFeature) : []) {
      await client.query(
        `INSERT INTO llm_routes (user_id, feature, config_id)
         SELECT $1, $2, id FROM llm_configs WHERE id = $3 AND user_id = $1
         ON CONFLICT DO NOTHING`,
        [userId, feature, r.id],
      );
    }
  }
  // The backup's default may have been skipped.
  await client.query(
    `UPDATE llm_configs SET is_default = TRUE
     WHERE id = (SELECT id FROM llm_configs WHERE user_id = $1 ORDER BY created_at, id LIMIT 1)
       AND NOT EXISTS (SELECT 1 FROM llm_configs WHERE user_id = $1 AND is_default)`,
    [userId],
  );
  return { inserted, skipped };
}
