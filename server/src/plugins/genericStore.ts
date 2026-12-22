/**
 * Generic storage for plugin check-in types.
 *
 * Plugins using the default ('generic') storage keep all per-check-in data in
 * the shared `plugin_checkins` table: a first-class timestamp/timezone plus a
 * JSONB `data` object validated against the plugin's field schema. Backup,
 * restore, and start-over are driven by the same helpers below.
 */

import type { CheckinTypeServer, PluginSettingsKey, PluginTimelineContext } from 'wwp-shared';
import { isMaskedSecret, isValidTimeZone, maskSecret, NOTIFICATIONS_ENABLED_KEY, validatePluginData } from 'wwp-shared';

/** A stored zone must be one Postgres' AT TIME ZONE accepts; a bad label poisons every date query. */
function validZoneOrNull(value: unknown): string | null {
  return typeof value === 'string' && value && isValidTimeZone(value) ? value : null;
}
import { query, pool } from '../db';
import { timelineColumnList } from './timeline';
import { timelineWhereConditions } from './sql';
import { escapeLike } from '../services/queryParams';

export interface GenericCheckinRow {
  id: string;
  plugin_id: string;
  user_id: string;
  checked_in_at: string;
  checkin_timezone: string | null;
  data: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

/**
 * Validate a payload `data` object against the plugin's field schema,
 * applying field defaults for missing optional values.
 * Returns `{ data, errors }`; `data` is the normalized object to store.
 */
export function normalizePluginData(
  plugin: CheckinTypeServer,
  data: Record<string, unknown> | undefined | null,
): { data: Record<string, unknown>; errors: string[] } {
  const input = data && typeof data === 'object' ? { ...data } : {};

  for (const field of plugin.fields) {
    if (input[field.name] === undefined && field.default !== undefined) {
      input[field.name] = field.default;
    }
  }

  const errors = validatePluginData(plugin.fields, input);
  return { data: input, errors };
}

/**
 * Build the timeline WHERE clause for generic storage, combining the shared
 * user/date/search conditions with (optionally) plugin filter params.
 * Placeholders are positional starting at $1.
 */
export function genericTimelineWhere(
  plugin: CheckinTypeServer,
  ctx: PluginTimelineContext,
): { sql: string | null; values: unknown[] } {
  const conds = timelineWhereConditions(ctx, {
    alias: 'pc',
    timestampColumn: 'checked_in_at',
    timezoneColumn: 'checkin_timezone',
    // Search free text across the whole JSONB data payload.
    search: (c, q) => c.push(`(pc.data::text ILIKE ?)`, `%${escapeLike(q)}%`),
  });

  // Scope to this plugin's own rows. The generic branch SELECTs from the
  // shared `plugin_checkins` table, so without this every generic type would
  // return every generic check-in (each re-labelled as its own type) and a
  // single-type `types` filter could not isolate one plugin's rows.
  conds.push(`pc.plugin_id = ?`, plugin.id);

  // Plugin-specific filters for generic storage: equality on data keys.
  // The convention is `data.<field> = value` for string values; numeric
  // fields compare numerically when the stored value is a number.
  for (const [name, value] of Object.entries(ctx.filterParams)) {
    if (value === undefined || value === '') continue;
    const field = plugin.fields.find((f) => f.name === name);
    if (!field) continue;
    if (field.kind === 'number' || field.kind === 'integer' || field.kind === 'rating') {
      // A non-numeric filter value would make the ::numeric cast throw and 500
      // the whole unified timeline; ignore it instead.
      if (value.trim() === '' || !Number.isFinite(Number(value))) continue;
      conds.push(`(pc.data->>'${field.name}')::numeric = ?::numeric`, value);
    } else {
      conds.push(`pc.data->>'${field.name}' = ?`, value);
    }
  }

  return conds.build();
}

/** Timeline SELECT branch for generic storage (full shared envelope). */
export function genericTimelineSelect(pluginId: string): string {
  return `
    SELECT ${timelineColumnList({
      type: `'${pluginId}'`,
      id: 'pc.id',
      user_id: 'pc.user_id',
      checked_in_at: 'pc.checked_in_at',
      created_at: 'pc.created_at',
      data: 'pc.data',
      timezone: 'pc.checkin_timezone',
    })}
    FROM plugin_checkins pc
  `;
}

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

export async function createGenericCheckin(
  user_id: string,
  plugin: CheckinTypeServer,
  input: {
    checked_in_at?: string | null;
    checkin_timezone?: string | null;
    data?: Record<string, unknown>;
  },
): Promise<GenericCheckinRow> {
  const { data, errors } = normalizePluginData(plugin, input.data);
  if (errors.length > 0) {
    const err = new Error(`Invalid check-in data: ${errors.join('; ')}`) as Error & { status?: number };
    err.status = 400;
    throw err;
  }
  const result = await query(
    `INSERT INTO plugin_checkins (plugin_id, user_id, checked_in_at, checkin_timezone, data)
     VALUES ($1, $2, COALESCE($3::timestamptz, NOW()), $4, $5::jsonb)
     RETURNING *`,
    [plugin.id, user_id, input.checked_in_at || null, validZoneOrNull(input.checkin_timezone), JSON.stringify(data)],
  );
  return result.rows[0];
}

export async function getGenericCheckin(
  id: string,
  pluginId: string,
  user_id: string,
): Promise<GenericCheckinRow | null> {
  const result = await query(
    `SELECT * FROM plugin_checkins WHERE id = $1 AND plugin_id = $2 AND user_id = $3`,
    [id, pluginId, user_id],
  );
  return result.rows[0] ?? null;
}

/**
 * Update a generic check-in. `data` (when provided) is a SHALLOW MERGE over
 * the stored payload: only the keys present in the input are changed, and
 * omitted keys keep their stored values. The merged payload is validated
 * against the plugin's field schema before it is written.
 */
export async function updateGenericCheckin(
  id: string,
  plugin: CheckinTypeServer,
  user_id: string,
  input: {
    checked_in_at?: string | null;
    checkin_timezone?: string | null;
    data?: Record<string, unknown>;
  },
): Promise<GenericCheckinRow | null> {
  let data: Record<string, unknown> | undefined;
  if (input.data !== undefined) {
    const existing = await getGenericCheckin(id, plugin.id, user_id);
    if (!existing) return null;
    const merged = { ...(existing.data ?? {}), ...input.data };
    const normalized = normalizePluginData(plugin, merged);
    if (normalized.errors.length > 0) {
      const err = new Error(`Invalid check-in data: ${normalized.errors.join('; ')}`) as Error & { status?: number };
      err.status = 400;
      throw err;
    }
    data = normalized.data;
  }
  const result = await query(
    data !== undefined
      ? `UPDATE plugin_checkins
         SET data = $4::jsonb,
             checked_in_at = COALESCE($5::timestamptz, checked_in_at),
             checkin_timezone = COALESCE($6, checkin_timezone)
         WHERE id = $1 AND plugin_id = $2 AND user_id = $3
         RETURNING *`
      : `UPDATE plugin_checkins
         SET checked_in_at = COALESCE($4::timestamptz, checked_in_at),
             checkin_timezone = COALESCE($5, checkin_timezone)
         WHERE id = $1 AND plugin_id = $2 AND user_id = $3
         RETURNING *`,
    data !== undefined
      ? [id, plugin.id, user_id, JSON.stringify(data), input.checked_in_at || null, validZoneOrNull(input.checkin_timezone)]
      : [id, plugin.id, user_id, input.checked_in_at || null, validZoneOrNull(input.checkin_timezone)],
  );
  return result.rows[0] ?? null;
}

export async function deleteGenericCheckin(id: string, pluginId: string, user_id: string): Promise<boolean> {
  const result = await query(
    `DELETE FROM plugin_checkins WHERE id = $1 AND plugin_id = $2 AND user_id = $3 RETURNING id`,
    [id, pluginId, user_id],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listGenericCheckins(
  pluginId: string,
  user_id: string,
  opts: { limit: number; offset: number } = { limit: 50, offset: 0 },
): Promise<GenericCheckinRow[]> {
  const result = await query(
    `SELECT * FROM plugin_checkins
     WHERE plugin_id = $1 AND user_id = $2
     ORDER BY checked_in_at DESC
     LIMIT $3 OFFSET $4`,
    [pluginId, user_id, opts.limit, opts.offset],
  );
  return result.rows;
}

// ---------------------------------------------------------------------------
// Backup / restore / start-over
// ---------------------------------------------------------------------------

export interface PluginCheckinBackupRow {
  id: string;
  plugin_id: string;
  checked_in_at: string;
  checkin_timezone: string | null;
  data: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export async function exportGenericCheckins(
  user_id: string,
  pluginId: string,
): Promise<PluginCheckinBackupRow[]> {
  const result = await query(
    `SELECT id, plugin_id, checked_in_at, checkin_timezone, data, created_at, updated_at
     FROM plugin_checkins
     WHERE user_id = $1 AND plugin_id = $2
     ORDER BY checked_in_at ASC`,
    [user_id, pluginId],
  );
  return result.rows;
}

/**
 * Re-insert backed-up generic check-in rows (idempotent, ON CONFLICT DO
 * NOTHING). When a transaction `client` is provided the rows are restored on
 * that client so the whole restore stays atomic; otherwise a connection is
 * borrowed from the pool.
 */
export async function importGenericCheckins(
  user_id: string,
  rows: PluginCheckinBackupRow[] | null | undefined,
  client?: import('pg').PoolClient,
): Promise<{ inserted: number; skipped: number }> {
  let inserted = 0;
  let skipped = 0;
  const ownsClient = client == null;
  const run = ownsClient ? (await pool.connect()) : client!;
  try {
    for (const row of rows ?? []) {
      if (!row || typeof row.id !== 'string' || typeof row.plugin_id !== 'string') {
        skipped++;
        continue;
      }
      const result = await run.query(
        `INSERT INTO plugin_checkins (id, plugin_id, user_id, checked_in_at, checkin_timezone, data, created_at, updated_at)
         VALUES ($1, $2, $3, $4::timestamptz, $5, $6::jsonb, COALESCE($7::timestamptz, NOW()), COALESCE($8::timestamptz, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [
          row.id,
          row.plugin_id,
          user_id,
          row.checked_in_at,
          validZoneOrNull(row.checkin_timezone),
          JSON.stringify(row.data ?? {}),
          row.created_at ?? null,
          row.updated_at ?? null,
        ],
      );
      if ((result.rowCount ?? 0) > 0) inserted++;
      else skipped++;
    }
  } finally {
    if (ownsClient) run.release();
  }
  return { inserted, skipped };
}

export async function deleteAllGenericCheckins(user_id: string): Promise<number> {
  const result = await query(
    `DELETE FROM plugin_checkins WHERE user_id = $1 RETURNING id`,
    [user_id],
  );
  return result.rowCount ?? 0;
}

export async function deletePluginCheckins(user_id: string, pluginId: string): Promise<number> {
  const result = await query(
    `DELETE FROM plugin_checkins WHERE user_id = $1 AND plugin_id = $2 RETURNING id`,
    [user_id, pluginId],
  );
  return result.rowCount ?? 0;
}

// ---------------------------------------------------------------------------
// Plugin settings (generic key/value per user per plugin)
// ---------------------------------------------------------------------------

/**
 * Return the effective settings object for a plugin: declared keys with
 * defaults, overlaid with stored values.
 */
/**
 * A plugin's settings keys: the ones it declares, plus the core
 * `notifications_enabled` toggle when it declares notification triggers.
 */
export function pluginSettingsKeys(plugin: CheckinTypeServer): PluginSettingsKey[] {
  const keys = plugin.server.settingsKeys ?? [];
  if (!plugin.notifications?.triggers?.length || keys.some((k) => k.name === NOTIFICATIONS_ENABLED_KEY)) {
    return keys;
  }
  return [
    ...keys,
    {
      name: NOTIFICATIONS_ENABLED_KEY,
      type: 'boolean',
      label: 'Notifications',
      default: false,
      validate: (v) => (typeof v === 'boolean' ? null : 'Notifications setting must be true or false'),
    },
  ];
}

export async function getPluginSettings(
  user_id: string,
  plugin: CheckinTypeServer,
): Promise<Record<string, unknown>> {
  const keys = pluginSettingsKeys(plugin);
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    out[key.name] = key.default ?? null;
  }
  if (keys.length > 0) {
    const names = keys.map((k) => k.name);
    const result = await query(
      `SELECT key, value FROM plugin_settings
       WHERE user_id = $1 AND plugin_id = $2 AND key = ANY($3::text[])`,
      [user_id, plugin.id, names],
    );
    for (const row of result.rows) {
      out[row.key] = row.value;
    }
  }
  return out;
}

/**
 * Upsert a subset of a plugin's declared settings keys. Unknown keys are
 * rejected (400).
 */
/**
 * Whether another user stores the same value for a `uniquePerUser` setting.
 * Null/empty values never clash.
 */
export async function heldByAnotherUser(
  executor: { query: (sql: string, values?: unknown[]) => Promise<{ rowCount: number | null }> },
  user_id: string,
  pluginId: string,
  key: string,
  value: unknown,
): Promise<boolean> {
  if (value === null || value === undefined || value === '') return false;
  const result = await executor.query(
    `SELECT 1 FROM plugin_settings
     WHERE plugin_id = $1 AND key = $2 AND value = $3::jsonb AND user_id <> $4
     LIMIT 1`,
    [pluginId, key, JSON.stringify(value), user_id],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function setPluginSettings(
  user_id: string,
  plugin: CheckinTypeServer,
  updates: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const declared = new Map(pluginSettingsKeys(plugin).map((k) => [k.name, k]));
  for (const [key, value] of Object.entries(updates)) {
    if (!declared.has(key)) {
      const err = new Error(`Unknown setting: ${key}`) as Error & { status?: number };
      err.status = 400;
      throw err;
    }
    const problem = declared.get(key)!.validate?.(value);
    if (problem) {
      const err = new Error(problem) as Error & { status?: number };
      err.status = 400;
      throw err;
    }
  }
  // A masked secret is one the form didn't change.
  const entries = Object.entries(updates).filter(([key, value]) => !(declared.get(key)?.secret && isMaskedSecret(value)));
  const client = await pool.connect();
  try {
    for (const [key, value] of entries) {
      if (declared.get(key)?.uniquePerUser && (await heldByAnotherUser(client, user_id, plugin.id, key, value))) {
        const err = new Error(`That ${declared.get(key)!.label.toLowerCase()} is already in use`) as Error & { status?: number };
        err.status = 409;
        throw err;
      }
      await client.query(
        `INSERT INTO plugin_settings (user_id, plugin_id, key, value)
         VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (user_id, plugin_id, key) DO UPDATE SET value = EXCLUDED.value`,
        [user_id, plugin.id, key, JSON.stringify(value)],
      );
    }
  } finally {
    client.release();
  }
  return getPluginSettings(user_id, plugin);
}

/** Settings as a browser may see them: secrets are masked. */
export function maskPluginSettings(
  plugin: CheckinTypeServer,
  settings: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...settings };
  for (const key of pluginSettingsKeys(plugin)) {
    if (key.secret) out[key.name] = maskSecret(out[key.name]);
  }
  return out;
}
