import { Router, Request, Response } from 'express';
import { exportLlmConfigs, restoreLlmConfigs } from '../services/llmConfigs';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { randomUUID } from 'crypto';
import { normalizeLaneColors, pickValidAppearance } from 'wwp-shared';
import { normalizeServiceUrl } from '../services/serviceUrl';
import { deleteWallpaper, findWallpaper, restoreWallpaperFromBackup } from '../services/wallpaper';
import multer from 'multer';
import { pool, query } from '../db';
import {
  deletePluginData,
  exportPluginData,
  exportPluginFiles,
  importPluginData,
  restoreLegacyPluginData,
  type PluginBackupPayload,
} from '../plugins/backup';
import {
  BACKUP_FORMAT,
  LATEST_BACKUP_SCHEMA_VERSION,
  extractBackupZip,
  listBackupPluginFiles,
  readBackupJsonFile,
  removeBackupTempDir,
  buildBackupZip,
} from '../services/backupArchive';
import { restoreCompanionRows } from '../services/companions';
import { clearMetCache } from '../services/faces';
import { allPlugins, ownedCheckinTypes } from '../plugins/registry';
import { currentUserId, preserveUserContext } from '../auth/context';

// Backups are per-user: export collects only the signed-in user's data,
// restore writes only as that user (any user id stored in the backup is
// ignored), and Start Over deletes only that user's rows.

const router = Router();

const FIRST_START_OVER_CONFIRMATION = 'DELETE MY DATA';
const SECOND_START_OVER_CONFIRMATION = 'START OVER';

// A v2 backup ZIP carries the original audio of notes, so it can be many GB.
// (A JSON backup stays far smaller; its separate body limit lives in index.ts.)
const MAX_BACKUP_UPLOAD_BYTES = 20 * 1024 * 1024 * 1024;

// Stream uploads to disk instead of buffering them in memory.
const upload = multer({
  storage: multer.diskStorage({ destination: os.tmpdir() }),
  fileFilter: (_req, file, cb) => {
    const name = file.originalname.toLowerCase();
    const isJson =
      file.mimetype === 'application/json' || name.endsWith('.json');
    const isZip =
      file.mimetype === 'application/zip' ||
      file.mimetype === 'application/x-zip-compressed' ||
      name.endsWith('.zip');
    if (isJson || isZip) {
      cb(null, true);
    } else {
      cb(new Error('Only backup .json or .zip files are allowed'));
    }
  },
  limits: { fileSize: MAX_BACKUP_UPLOAD_BYTES },
});

interface BackupUser {
  id: string;
  username: string;
  email: string;
  display_name: string | null;
  created_at: string;
  updated_at: string;
}

interface BackupSettings {
  dawarich_url: string | null;
  /** Only in backups from before API keys were left out. */
  dawarich_api_key?: string | null;
  immich_url: string | null;
  immich_api_key?: string | null;
  theme: string | null;
  system_light_theme: string | null;
  system_dark_theme: string | null;
  distance_unit: string | null;
  /** Display knobs (shared/src/appearance.ts); absent in older backups. */
  appearance?: unknown;
  /** 3D Timeline lane colours (shared/src/laneColors.ts); absent in older backups. */
  lane_colors?: unknown;
  created_at?: string;
  updated_at?: string;
}

interface BackupV1 {
  format: typeof BACKUP_FORMAT;
  schemaVersion: 1;
  exportedAt: string;
  data: {
    user: BackupUser | null;
    settings: BackupSettings | null;
    /** Plugin-owned data (check-in types that are plugins). */
    plugins: Record<string, unknown>;
  };
  /**
   * The original `data` object as received, untyped. Legacy backup restore
   * hooks read their type-specific keys from here (they predate `plugins`).
   */
  raw?: Record<string, unknown>;
}

/**
 * The logical restore input shared by both archive shapes:
 *  - v1: a single JSON document ({ format, schemaVersion, exportedAt, data })
 *  - v2: a ZIP bundle (manifest backup.json + plugins/<id>.json per plugin)
 */
interface ParsedBackup {
  schemaVersion: number;
  user: BackupUser | null;
  settings: BackupSettings | null;
  pluginsPayload: PluginBackupPayload | null;
  /** v2 only: the core companion table rows from companions.json. */
  companions: unknown[] | null;
  /** v2 only: the "Postcard From Your Past" history from postcards.json. */
  postcards: unknown[] | null;
  /** v2 only: My Future forecasts from forecasts.json. */
  forecasts?: unknown[] | null;
  /** v2 only: day one-liners from day_narratives.json. */
  dayNarratives?: unknown[] | null;
  /** v2 only: Immich face links from face_links.json. */
  faceLinks?: unknown[] | null;
  /** v2 only: LLM configurations (without keys) from llm_configs.json. */
  llmConfigs?: unknown[] | null;
  /** v1 only: the full `data` object for legacy restore hooks. */
  raw: Record<string, unknown> | null;
  /**
   * v2 only: for each plugin that has bundled files, the directory inside
   * the extracted temp root where `plugins/<id>/` landed. The route removes
   * the temp root when done.
   */
  tempRoot?: string;
}

function toNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function assertSupportedSchemaVersion(schemaVersion: number): void {
  if (!Number.isInteger(schemaVersion) || schemaVersion <= 0) {
    throw new Error('Backup schemaVersion must be a positive integer');
  }
  if (schemaVersion > LATEST_BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `Backup schemaVersion ${schemaVersion} is newer than supported version ${LATEST_BACKUP_SCHEMA_VERSION}`
    );
  }
}

/** Parse a v1 single-JSON backup document. */
function parseV1Backup(raw: unknown): ParsedBackup {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Backup payload must be a JSON object');
  }

  const source = raw as Record<string, unknown>;
  if (source.format !== BACKUP_FORMAT) {
    throw new Error(`Unsupported backup format: expected "${BACKUP_FORMAT}"`);
  }

  assertSupportedSchemaVersion(toNumber(source.schemaVersion, NaN));

  // Migration hook for future schema upgrades.
  let migrated = source;
  let currentVersion = toNumber(source.schemaVersion, 1);
  while (currentVersion < LATEST_BACKUP_SCHEMA_VERSION) {
    if (currentVersion === 1) {
      // v1 documents remain fully restorable; the v2 ZIP shape changes the
      // *container*, not the per-plugin payload, so no data migration is
      // needed to accept v1 on a v2-aware server.
      break;
    }
    throw new Error(`No migrator available for schemaVersion ${currentVersion}`);
  }

  const migratedData = (migrated.data ?? {}) as Record<string, unknown>;

  const user = migratedData.user && typeof migratedData.user === 'object'
    ? migratedData.user as BackupUser
    : null;

  const settings = migratedData.settings && typeof migratedData.settings === 'object'
    ? migratedData.settings as BackupSettings
    : null;

  return {
    schemaVersion: toNumber(source.schemaVersion, 1),
    user,
    settings,
    pluginsPayload: (migratedData.plugins as PluginBackupPayload) ?? null,
    // v1 bundles have no core companions.json / postcards.json: check-in
    // companions in old backups still restore via the plugins' legacy hooks.
    companions: null,
    postcards: null,
    raw: migratedData,
  };
}

/** Parse a v2 ZIP bundle buffer (already extracted to a temp root). */
function parseV2Backup(tempRoot: string): ParsedBackup {
  const manifest = readBackupJsonFile(tempRoot, 'backup.json');
  if (!manifest || typeof manifest !== 'object') {
    throw new Error('Backup ZIP is missing a valid backup.json manifest');
  }

  const m = manifest as Record<string, unknown>;
  if (m.format !== BACKUP_FORMAT) {
    throw new Error(`Unsupported backup format: expected "${BACKUP_FORMAT}"`);
  }
  assertSupportedSchemaVersion(toNumber(m.schemaVersion, NaN));

  const pluginsPayload: PluginBackupPayload = {};
  for (const pluginId of listBackupPluginFiles(tempRoot)) {
    const entry = readBackupJsonFile(tempRoot, `plugins/${pluginId}.json`);
    if (entry && typeof entry === 'object') {
      pluginsPayload[pluginId] = entry as PluginBackupPayload[string];
    }
  }

  return {
    schemaVersion: toNumber(m.schemaVersion, LATEST_BACKUP_SCHEMA_VERSION),
    user: (m.user as BackupUser) ?? null,
    settings: (m.settings as BackupSettings) ?? null,
    pluginsPayload,
    companions: readCompanionsFile(tempRoot),
    postcards: readPostcardsFile(tempRoot),
    forecasts: readForecastsFile(tempRoot),
    dayNarratives: readArrayFile(tempRoot, 'day_narratives.json'),
    faceLinks: readArrayFile(tempRoot, 'face_links.json'),
    llmConfigs: readArrayFile(tempRoot, 'llm_configs.json'),
    raw: null,
    tempRoot,
  };
}

/**
 * Read companions.json from an extracted v2 bundle (core companion table
 * dump). Missing or malformed files yield null: old bundles predate the
 * file and their check-in companions restore via the plugins' hooks.
 */
function readCompanionsFile(tempRoot: string): unknown[] | null {
  const parsed = readBackupJsonFile(tempRoot, 'companions.json');
  if (!Array.isArray(parsed)) return null;
  return parsed;
}

/** Read a core JSON array file from a v2 bundle (null when missing or malformed). */
function readArrayFile(tempRoot: string, name: string): unknown[] | null {
  const parsed = readBackupJsonFile(tempRoot, name);
  return Array.isArray(parsed) ? parsed : null;
}

/** Read forecasts.json (My Future) from a v2 bundle. */
function readForecastsFile(tempRoot: string): unknown[] | null {
  const parsed = readBackupJsonFile(tempRoot, 'forecasts.json');
  return Array.isArray(parsed) ? parsed : null;
}

/** Read postcards.json (Postcard From Your Past history) from a v2 bundle. */
function readPostcardsFile(tempRoot: string): unknown[] | null {
  const parsed = readBackupJsonFile(tempRoot, 'postcards.json');
  if (!Array.isArray(parsed)) return null;
  return parsed;
}

/**
 * Run the shared restore (user, settings, legacy plugin keys, plugin data)
 * inside the caller's transaction. Returns per-section row counts.
 */
async function runRestore(
  client: import('pg').PoolClient,
  userId: string,
  backup: ParsedBackup,
  errors: string[],
): Promise<Record<string, { inserted: number; skipped: number }>> {
  const counts: Record<string, { inserted: number; skipped: number }> = {};

  // Only the display name is restored from the backup's user record: the
  // username, admin flag, password and webhook token are account settings a
  // backup must never change.
  if (backup.user?.display_name !== undefined) {
    await client.query(
      `UPDATE users
       SET display_name = COALESCE($2, display_name),
           updated_at = NOW()
       WHERE id = $1`,
      [userId, backup.user.display_name]
    );
  }

  if (backup.settings) {
    const s = backup.settings;
    await client.query(
      `INSERT INTO user_settings (
         user_id, dawarich_url, dawarich_api_key,
         immich_url, immich_api_key,
         theme, system_light_theme, system_dark_theme,
         distance_unit, appearance, lane_colors
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::jsonb, '{}'::jsonb), $11::jsonb)
        ON CONFLICT (user_id) DO UPDATE SET
          dawarich_url = COALESCE(EXCLUDED.dawarich_url, user_settings.dawarich_url),
          dawarich_api_key = COALESCE(EXCLUDED.dawarich_api_key, user_settings.dawarich_api_key),
          immich_url = COALESCE(EXCLUDED.immich_url, user_settings.immich_url),
          immich_api_key = COALESCE(EXCLUDED.immich_api_key, user_settings.immich_api_key),
          theme = COALESCE(EXCLUDED.theme, user_settings.theme),
          system_light_theme = COALESCE(EXCLUDED.system_light_theme, user_settings.system_light_theme),
          system_dark_theme = COALESCE(EXCLUDED.system_dark_theme, user_settings.system_dark_theme),
          distance_unit = COALESCE(EXCLUDED.distance_unit, user_settings.distance_unit),
          appearance = CASE WHEN $10::jsonb IS NULL THEN user_settings.appearance
                            ELSE user_settings.appearance || $10::jsonb END,
          lane_colors = COALESCE($11::jsonb, user_settings.lane_colors),
          updated_at = NOW()`,
      [
        userId,
        toStringOrNull(s.dawarich_url),
        toStringOrNull(s.dawarich_api_key),
        // Fetched by the server: only a valid http(s) base (else keep the current one).
        normalizeServiceUrl(s.immich_url),
        toStringOrNull(s.immich_api_key),
        toStringOrNull(s.theme),
        toStringOrNull(s.system_light_theme),
        toStringOrNull(s.system_dark_theme),
        toStringOrNull(s.distance_unit),
        // Lenient: keep only valid known knobs so a backup from another app
        // version can't store junk; null leaves the current appearance alone.
        s.appearance === undefined ? null : JSON.stringify(pickValidAppearance(s.appearance)),
        // Lenient likewise; absent (older backups) leaves the current colours.
        s.lane_colors == null ? null : JSON.stringify(normalizeLaneColors(s.lane_colors)),
      ]
    );

    // Legacy setting values that plugins have moved to plugin_settings
    // (e.g. mood_icon_pack) are claimed by the declaring plugin so old
    // backups restore into plugin_settings.
    for (const plugin of allPlugins()) {
      for (const key of plugin.server.legacySettingsKeys ?? []) {
        const value = (s as unknown as Record<string, unknown>)[key];
        if (value == null) continue;
        await client.query(
          `INSERT INTO plugin_settings (user_id, plugin_id, key, value)
           VALUES ($1, $2, $3, $4::jsonb)
           ON CONFLICT (user_id, plugin_id, key) DO UPDATE SET value = EXCLUDED.value`,
          [userId, plugin.id, key, JSON.stringify(value)]
        );
      }
    }
  }

  // Plugin check-in types: new-format backups (with a plugins payload) are
  // restored by importPluginData below; legacy backups are restored here via
  // each plugin's restoreLegacyBackup hook, which also claims its legacy
  // keys so no core loop runs for them.
  if (backup.pluginsPayload || allPlugins().some((p) => p.server.restoreLegacyBackup)) {
    const legacy = await restoreLegacyPluginData(client, userId, backup.raw ?? {}, backup.pluginsPayload, errors);
    for (const [pluginId, pluginCounts] of Object.entries(legacy)) {
      for (const [key, pc] of Object.entries(pluginCounts)) {
        counts[key] = pc;
      }
    }
  }

  // Plugin data (generic + custom storage) — restored inside the same
  // transaction, honoring each plugin's declared backupOrder.
  if (backup.pluginsPayload) {
    // v2 file bundles: each plugin with extracted files gets its directory.
    const filesDirs: Record<string, string> = {};
    if (backup.tempRoot) {
      for (const pluginId of Object.keys(backup.pluginsPayload)) {
        filesDirs[pluginId] = `${backup.tempRoot}/plugins/${pluginId}`;
      }
    }
    const pluginCounts = await importPluginData(client, userId, backup.pluginsPayload, filesDirs, errors);
    for (const [pluginId, pc] of Object.entries(pluginCounts)) {
      counts[`plugin:${pluginId}`] = pc;
    }
  }

  // Core companion table (v2 companions.json): every check-in type's
  // companion rows plus standalone names added in the Companions tab.
  // Idempotent — the plugins' payloads may re-restore the same rows and
  // ON CONFLICT keeps those no-ops.
  //
  // A companion row may only attach to a check-in the user owns (checked
  // after the plugin restore above, on the same transaction): a check-in id
  // that belongs to someone else — e.g. restoring another user's export,
  // whose check-ins were skipped as conflicts — must not get this user's
  // companion names attached to it.
  if (Array.isArray(backup.companions) && backup.companions.length > 0) {
    const linkedIds = backup.companions
      .map((raw) => (raw && typeof raw === 'object' ? (raw as Record<string, unknown>).checkin_id : null))
      .filter((id): id is string => typeof id === 'string' && id !== '');
    const owned = await ownedCheckinTypes(userId, linkedIds, client);
    const restorable = backup.companions.filter((raw) => {
      if (!raw || typeof raw !== 'object') return true; // counted as skipped below
      const row = raw as Record<string, unknown>;
      if (row.checkin_id == null || row.checkin_id === '') return true; // standalone name
      return typeof row.checkin_id === 'string'
        && owned.get(row.checkin_id.toLowerCase()) === row.checkin_type;
    });
    const result = await restoreCompanionRows(restorable, client);
    counts.companions = {
      inserted: result.inserted,
      skipped: result.skipped + (backup.companions.length - restorable.length),
    };
  }

  // Postcard From Your Past history (v2 postcards.json): re-insert rows with
  // their generated ids so repeated restores are no-ops.
  if (Array.isArray(backup.postcards) && backup.postcards.length > 0) {
    let inserted = 0;
    let skipped = 0;
    for (const raw of backup.postcards) {
      if (!raw || typeof raw !== 'object') {
        skipped += 1;
        continue;
      }
      const p = raw as Record<string, unknown>;
      if (typeof p.id !== 'string' || typeof p.message !== 'string' || typeof p.sender_line !== 'string') {
        skipped += 1;
        continue;
      }
      const day = (v: unknown) =>
        typeof v === 'string' ? v.slice(0, 10) : v instanceof Date ? v.toISOString().slice(0, 10) : '';
      const periodFrom = day(p.period_from);
      const periodTo = day(p.period_to);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(periodFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(periodTo)) {
        skipped += 1;
        continue;
      }
      const result = await client.query(
        `INSERT INTO postcards (id, user_id, period_from, period_to, addressed_to, sender_line,
                                stamp_city, message, images, counts, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (id) DO NOTHING`,
        [
          p.id,
          userId,
          periodFrom,
          periodTo,
          typeof p.addressed_to === 'string' ? p.addressed_to : '',
          p.sender_line,
          typeof p.stamp_city === 'string' ? p.stamp_city : null,
          p.message,
          JSON.stringify(Array.isArray(p.images) ? p.images : []),
          JSON.stringify(p.counts && typeof p.counts === 'object' ? p.counts : {}),
          typeof p.created_at === 'string' ? p.created_at : null,
        ]
      );
      if ((result.rowCount ?? 0) > 0) inserted += 1;
      else skipped += 1;
    }
    counts.postcards = { inserted, skipped };
  }

  // My Future forecasts (forecasts.json): rows keep their ids so repeated
  // restores are no-ops; families are relinked in a second pass.
  if (Array.isArray(backup.forecasts) && backup.forecasts.length > 0) {
    counts.forecasts = await restoreForecasts(client, userId, backup.forecasts);
  }

  // Day one-liners: generated on request by the LLM, so they'd come back
  // different (or not at all). A day that already has one keeps it.
  if (Array.isArray(backup.dayNarratives) && backup.dayNarratives.length > 0) {
    counts.day_narratives = await restoreDayNarratives(client, userId, backup.dayNarratives);
  }

  // Immich face links, for the accounts this server still has.
  if (Array.isArray(backup.faceLinks) && backup.faceLinks.length > 0) {
    counts.face_links = await restoreFaceLinks(client, userId, backup.faceLinks);
  }

  if (Array.isArray(backup.llmConfigs) && backup.llmConfigs.length > 0) {
    counts.llm_configs = await restoreLlmConfigs(client, userId, backup.llmConfigs);
  }

  return counts;
}

async function restoreDayNarratives(client: import('pg').PoolClient, userId: string, rows: unknown[]) {
  let inserted = 0;
  let skipped = 0;
  for (const raw of rows) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const date = typeof r.local_date === 'string' ? r.local_date.slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || typeof r.text !== 'string' || !r.text.trim()) {
      skipped += 1;
      continue;
    }
    const at = typeof r.generated_at === 'string' && !Number.isNaN(Date.parse(r.generated_at)) ? r.generated_at : null;
    const result = await client.query(
      `INSERT INTO day_narratives (user_id, local_date, text, generated_at)
       VALUES ($1, $2::date, $3, COALESCE($4::timestamptz, NOW()))
       ON CONFLICT (user_id, local_date) DO NOTHING`,
      [userId, date, r.text.slice(0, 4000), at],
    );
    if ((result.rowCount ?? 0) > 0) inserted += 1;
    else skipped += 1;
  }
  return { inserted, skipped };
}

/**
 * Face links name another account. It's found by id, or by username when
 * the ids changed (accounts recreated on a new server); a link to an account
 * this server doesn't have is skipped. Links only count once there's a share.
 */
async function restoreFaceLinks(client: import('pg').PoolClient, userId: string, rows: unknown[]) {
  let inserted = 0;
  let skipped = 0;
  for (const raw of rows) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const personId = typeof r.person_id === 'string' && UUID_RE.test(r.person_id) ? r.person_id : null;
    const byId = typeof r.user_id === 'string' && UUID_RE.test(r.user_id) ? r.user_id : null;
    const byName = typeof r.username === 'string' && r.username ? r.username : null;
    const who = personId && (byId || byName)
      ? (await client.query(
          `SELECT id FROM users WHERE id <> $1 AND (id = $2::uuid OR lower(username) = lower($3))
           ORDER BY (id = $2::uuid) DESC LIMIT 1`,
          [userId, byId, byName],
        )).rows[0]?.id
      : null;
    if (!who) {
      skipped += 1;
      continue;
    }
    const result = await client.query(
      `INSERT INTO immich_face_links (owner_id, user_id, person_id, person_name, created_at)
       VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, NOW()))
       ON CONFLICT (owner_id, user_id) DO NOTHING`,
      [
        userId,
        who,
        personId,
        typeof r.person_name === 'string' ? r.person_name.slice(0, 200) : null,
        typeof r.created_at === 'string' && !Number.isNaN(Date.parse(r.created_at)) ? r.created_at : null,
      ],
    );
    if ((result.rowCount ?? 0) > 0) inserted += 1;
    else skipped += 1;
  }
  if (inserted > 0) clearMetCache(userId);
  return { inserted, skipped };
}

const FORECAST_HORIZONS = new Set(['week', 'month', 'quarter']);
const FORECAST_TONES = new Set(['coach', 'fortune', 'analytical', 'blunt']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Restore My Future forecasts (rows first, then parent links). */
async function restoreForecasts(
  client: import('pg').PoolClient,
  userId: string,
  rows: unknown[],
): Promise<{ inserted: number; skipped: number }> {
  let inserted = 0;
  let skipped = 0;
  const links: [string, string][] = [];
  const json = (v: unknown) => (v && typeof v === 'object' ? JSON.stringify(v) : null);
  const text = (v: unknown) => (typeof v === 'string' ? v : null);
  const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
  for (const raw of rows) {
    const f = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const from = day(f.period_from);
    const to = day(f.period_to);
    const status = f.status === 'failed' ? 'failed' : f.status === 'done' ? 'done' : null;
    const lookbackStatus = f.lookback_status === 'done' || f.lookback_status === 'failed' ? f.lookback_status : null;
    if (
      typeof f.id !== 'string' || !UUID_RE.test(f.id) || !FORECAST_HORIZONS.has(String(f.horizon)) ||
      !FORECAST_TONES.has(String(f.tone)) || !from || !to || !status || typeof f.timezone !== 'string'
    ) {
      skipped += 1;
      continue;
    }
    const result = await client.query(
      `INSERT INTO future_forecasts (id, user_id, horizon, tone, note, period_from, period_to, timezone, status,
                                     error, inputs, result, model, lookback, lookback_status, lookback_error,
                                     lookback_at, created_at, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, COALESCE($18::timestamptz, NOW()), $19)
       ON CONFLICT (id) DO NOTHING`,
      [
        f.id, userId, f.horizon, f.tone, text(f.note), from, to, f.timezone, status,
        text(f.error), json(f.inputs), json(f.result), text(f.model), json(f.lookback), lookbackStatus,
        text(f.lookback_error), text(f.lookback_at), text(f.created_at), text(f.completed_at),
      ],
    );
    if ((result.rowCount ?? 0) > 0) {
      inserted += 1;
      if (typeof f.parent_id === 'string' && UUID_RE.test(f.parent_id)) links.push([f.id, f.parent_id]);
    } else {
      skipped += 1;
    }
  }
  for (const [id, parent] of links) {
    await client.query(
      `UPDATE future_forecasts SET parent_id = $2
       WHERE id = $1 AND user_id = $3 AND EXISTS (SELECT 1 FROM future_forecasts WHERE id = $2 AND user_id = $3)`,
      [id, parent, userId],
    );
  }
  return { inserted, skipped };
}

type ExportStage = 'collecting' | 'zipping' | 'ready' | 'error';

interface ExportProgress {
  stage: ExportStage;
  processed: number;
  total: number;
}

/**
 * Collect the backup data and build the ZIP in a temp file. `onProgress`
 * reports the stage and, while zipping, how many entries are done.
 */
async function buildExport(
  userId: string,
  onProgress: (progress: ExportProgress) => void,
): Promise<{ zipPath: string; fileName: string }> {
  let fileTempDirs: string[] = [];
  try {
    onProgress({ stage: 'collecting', processed: 0, total: 0 });
    const [
      userResult,
      settingsResult,
      companionsResult,
      postcardsResult,
      forecastsResult,
      narrativesResult,
      faceLinksResult,
      llmConfigs,
      pluginsData,
    ] = await Promise.all([
        // Profile fields only: never the password hash, webhook token,
        // admin flag, or session data.
        query(
          `SELECT id, username, email, display_name, created_at, updated_at
           FROM users
           WHERE id = $1`,
          [userId]
        ),
        query(
          // API keys stay out of backups.
          `SELECT dawarich_url,
                  immich_url,
                  theme,
                  system_light_theme,
                  system_dark_theme,
                  distance_unit,
                  appearance,
                  lane_colors,
                  created_at,
                  updated_at
           FROM user_settings
           WHERE user_id = $1`,
          [userId]
        ),
        // Core companion table: every check-in type's rows plus standalone
        // names. Row ids are not preserved (they are never referenced).
        query(
          `SELECT checkin_type, checkin_id, name, created_at
           FROM companions
           WHERE user_id = $1
           ORDER BY name, checkin_id`,
          [userId]
        ),
        // Postcard From Your Past history. Full rows so the restored
        // postcards keep their generated id, message, and image metadata.
        query(
          `SELECT id, period_from, period_to, addressed_to, sender_line, stamp_city,
                  message, images, counts, created_at
           FROM postcards
           WHERE user_id = $1
           ORDER BY created_at`,
          [userId]
        ),
        // My Future forecasts that finished (generating rows never complete
        // after a restore).
        query(
          `SELECT id, parent_id, horizon, tone, note, period_from::text AS period_from, period_to::text AS period_to,
                  timezone, status, error, inputs, result, model, lookback,
                  CASE WHEN lookback_status = 'generating' THEN NULL ELSE lookback_status END AS lookback_status,
                  lookback_error, lookback_at, created_at, completed_at
           FROM future_forecasts
           WHERE user_id = $1 AND status <> 'generating'
           ORDER BY created_at`,
          [userId]
        ),
        // Day one-liners (LLM-written on request).
        query(
          `SELECT TO_CHAR(local_date, 'YYYY-MM-DD') AS local_date, text, generated_at
           FROM day_narratives WHERE user_id = $1 ORDER BY local_date`,
          [userId]
        ),
        // Immich face links: the other account by id and username (ids
        // change when accounts are recreated on a new server).
        query(
          `SELECT f.user_id, u.username, f.person_id, f.person_name, f.created_at
           FROM immich_face_links f JOIN users u ON u.id = f.user_id
           WHERE f.owner_id = $1 ORDER BY f.created_at`,
          [userId]
        ),
        exportLlmConfigs(userId),
        exportPluginData(userId),
      ]);

    // File collection runs AFTER the data export: a plugin's backupFiles may
    // stage generated files whose contents depend on its backupExport output
    // (e.g. tracks generates a GPX for rows whose original is missing).
    const { files: pluginFiles, tempDirs } = await exportPluginFiles(userId);
    fileTempDirs = tempDirs;
    const wallpaper = await findWallpaper(userId);

    const manifest: import('../services/backupArchive').BackupManifest = {
      format: BACKUP_FORMAT,
      schemaVersion: LATEST_BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      user: userResult.rows[0] ?? null,
      settings: settingsResult.rows[0] ?? null,
    };

    onProgress({ stage: 'zipping', processed: 0, total: 0 });
    const zipPath = await buildBackupZip(
      manifest,
      pluginsData,
      pluginFiles,
      companionsResult.rows,
      postcardsResult.rows,
      (p) => onProgress({ stage: 'zipping', ...p }),
      wallpaper ? [{ absPath: wallpaper.path, name: `appearance/wallpaper.${wallpaper.ext}` }] : [],
      forecastsResult.rows,
      [
        { name: 'day_narratives.json', rows: narrativesResult.rows },
        { name: 'face_links.json', rows: faceLinksResult.rows },
        { name: 'llm_configs.json', rows: llmConfigs },
      ],
    );
    const day = new Date().toISOString().slice(0, 10);
    return { zipPath, fileName: `wherewewere-backup-v${LATEST_BACKUP_SCHEMA_VERSION}-${day}.zip` };
  } finally {
    for (const dir of fileTempDirs) removeBackupTempDir(dir);
  }
}

/** Send a built backup ZIP with an exact Content-Length, then delete it. */
function sendExport(res: Response, zipPath: string, fileName: string): void {
  const dir = path.dirname(zipPath);
  const cleanup = () => removeBackupTempDir(dir);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Length', String(fs.statSync(zipPath).size));
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.on('close', cleanup);
  fs.createReadStream(zipPath)
    .on('error', (err) => {
      console.error('Error sending backup:', err);
      res.destroy();
    })
    .pipe(res);
}

// Export jobs: the build is slow, so the client starts one, polls its
// progress, then downloads the finished file. A job is visible only to the
// user who started it; anyone else gets the same 404 as an unknown id.
interface ExportJob extends ExportProgress {
  userId: string;
  zipPath?: string;
  fileName?: string;
  error?: string;
  timer?: NodeJS.Timeout;
}
const EXPORT_JOB_TTL_MS = 15 * 60 * 1000;
const exportJobs = new Map<string, ExportJob>();

function dropExportJob(id: string): void {
  const job = exportJobs.get(id);
  if (!job) return;
  if (job.timer) clearTimeout(job.timer);
  if (job.zipPath) removeBackupTempDir(path.dirname(job.zipPath));
  exportJobs.delete(id);
}

/** The export job with this id, if it belongs to the signed-in user. */
function ownExportJob(id: string): ExportJob | undefined {
  const job = exportJobs.get(id);
  return job && job.userId === currentUserId() ? job : undefined;
}

router.post('/export-jobs', (_req: Request, res: Response) => {
  const id = randomUUID();
  const userId = currentUserId();
  const job: ExportJob = { userId, stage: 'collecting', processed: 0, total: 0 };
  exportJobs.set(id, job);
  job.timer = setTimeout(() => dropExportJob(id), EXPORT_JOB_TTL_MS);
  buildExport(userId, (p) => Object.assign(job, p))
    .then(({ zipPath, fileName }) => {
      job.zipPath = zipPath;
      job.fileName = fileName;
      job.stage = 'ready';
    })
    .catch((err) => {
      console.error('Error exporting backup:', err);
      job.stage = 'error';
      job.error = 'Failed to export backup';
    });
  res.status(202).json({ id });
});

router.get('/export-jobs/:id', (req: Request, res: Response) => {
  const job = ownExportJob(String(req.params.id));
  if (!job) return res.status(404).json({ error: 'Export not found' });
  const size = job.zipPath ? fs.statSync(job.zipPath).size : undefined;
  res.json({ stage: job.stage, processed: job.processed, total: job.total, size, error: job.error });
});

router.get('/export-jobs/:id/download', (req: Request, res: Response) => {
  const id = String(req.params.id);
  const job = ownExportJob(id);
  if (!job || job.stage !== 'ready' || !job.zipPath || !job.fileName) {
    return res.status(404).json({ error: 'Export not ready' });
  }
  const { zipPath, fileName } = job;
  // sendExport removes the file once the response closes.
  job.zipPath = undefined;
  dropExportJob(id);
  sendExport(res, zipPath, fileName);
});

router.get('/export', async (_req: Request, res: Response) => {
  try {
    const { zipPath, fileName } = await buildExport(currentUserId(), () => {});
    sendExport(res, zipPath, fileName);
  } catch (err) {
    console.error('Error exporting backup:', err);
    res.status(500).json({ error: 'Failed to export backup' });
  }
});

// preserveUserContext: multer resumes from stream callbacks, which would
// otherwise lose the signed-in user before the handler runs.
router.post('/import', preserveUserContext(upload.single('file')), async (req: Request, res: Response) => {
  const userId = currentUserId();
  let tempRoot: string | undefined;
  // Checked out only once the archive is extracted and parsed: that part is
  // slow and must not pin a pooled connection.
  let client: import('pg').PoolClient | undefined;
  try {
    let backup: ParsedBackup;

    if (req.file) {
      const name = req.file.originalname.toLowerCase();
      const isZip =
        req.file.mimetype === 'application/zip' ||
        req.file.mimetype === 'application/x-zip-compressed' ||
        name.endsWith('.zip');

      if (isZip) {
        tempRoot = await extractBackupZip(req.file.path);
        backup = parseV2Backup(tempRoot);
        backup.tempRoot = tempRoot;
      } else {
        backup = parseV1Backup(JSON.parse(fs.readFileSync(req.file.path, 'utf-8')));
      }
    } else {
      backup = parseV1Backup(req.body);
    }

    const errors: string[] = [];
    client = await pool.connect();
    // withTransaction commits on success and rolls back + rethrows on error.
    const counts = await withTransaction(client, (tx) =>
      runRestore(tx, userId, { ...backup, tempRoot: tempRoot }, errors)
    );
    // Files after the data commits (a file can't roll back with it).
    if (tempRoot && await restoreWallpaperFromBackup(userId, tempRoot, errors)) {
      counts.wallpaper = { inserted: 1, skipped: 0 };
    }

    res.json({
      message: 'Backup import complete',
      schemaVersion: backup.schemaVersion,
      counts,
      errors,
    });
  } catch (err) {
    // withTransaction already rolls back when the restore fails; a pre-
    // transaction failure (parse/extract) has nothing to roll back.
    await client?.query('ROLLBACK').catch(() => {});
    console.error('Error importing backup:', err);
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to import backup' });
  } finally {
    if (tempRoot) removeBackupTempDir(tempRoot);
    if (req.file?.path) fs.rmSync(req.file.path, { force: true });
    client?.release();
  }
});

/** Run `fn` inside an explicit transaction on `client`. */
async function withTransaction<T>(
  client: import('pg').PoolClient,
  fn: (tx: import('pg').PoolClient) => Promise<T>,
): Promise<T> {
  await client.query('BEGIN');
  try {
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

router.post('/start-over', async (req: Request, res: Response) => {
  const userId = currentUserId();
  const client = await pool.connect();
  try {
    const first = (req.body?.first_confirmation ?? '').toString().trim();
    const second = (req.body?.second_confirmation ?? '').toString().trim();

    if (first !== FIRST_START_OVER_CONFIRMATION || second !== SECOND_START_OVER_CONFIRMATION) {
      return res.status(400).json({
        error: 'Start-over confirmation failed',
        required: {
          first_confirmation: FIRST_START_OVER_CONFIRMATION,
          second_confirmation: SECOND_START_OVER_CONFIRMATION,
        },
      });
    }

    const rawOptions = req.body?.options ?? {};
    const deleteAllCheckins = Boolean(rawOptions.delete_all_checkins);
    // Per-plugin check-in deletion: options use `delete_<pluginId>_checkins`.
    // Legacy aliases: `delete_venue_checkins` maps to the location plugin;
    // `delete_media_items` (pre-plugin "All Media" checkbox) maps to the
    // media plugin, whose deleteUserData hook wipes all media tables.
    const legacyVenueDelete = deleteAllCheckins || Boolean(rawOptions.delete_venue_checkins);
    const legacyMediaDelete = deleteAllCheckins || Boolean(rawOptions.delete_media_items);
    const selectedPluginCheckinIds = allPlugins()
      .filter((p) => deleteAllCheckins
        || Boolean(rawOptions[`delete_${p.id}_checkins`])
        || (legacyVenueDelete && p.id === 'location')
        || (legacyMediaDelete && p.id === 'media'))
      .map((p) => p.id);
    // All-data options (e.g. "All Venues") wipe everything a plugin owns,
    // which includes its check-ins, so they imply the check-in deletion.
    const selectedAllDataIds = allPlugins()
      .filter((p) => Boolean(rawOptions[`delete_${p.id}_all`]))
      .map((p) => p.id);
    const pluginCheckinIds = [
      ...new Set([...selectedPluginCheckinIds, ...selectedAllDataIds]),
    ];
    const resetAccountSettings = Boolean(rawOptions.reset_account_settings);
    // Wipes the user's rows in the core companion table: companions on
    // check-ins of every type plus standalone names from the Companions tab. (Check-in
    // companions are also cleaned up by each plugin's deleteUserData hook
    // when its check-ins are deleted; this option covers the rest, e.g.
    // standalone names, when only the companion data is selected.)
    const deleteCompanions = Boolean(rawOptions.delete_companions);
    // "Postcard From Your Past" history (Profile > Reflect).
    const deletePostcards = Boolean(rawOptions.delete_postcards);
    // My Future forecasts (Profile > My Future).
    const deleteForecasts = Boolean(rawOptions.delete_forecasts);
    // Per-plugin settings reset: options use `reset_<pluginId>_settings`.
    const selectedPluginSettingsIds = allPlugins()
      .filter((p) => Boolean(rawOptions[`reset_${p.id}_settings`]))
      .map((p) => p.id);
    const resetIntegrationsSettings = Boolean(rawOptions.reset_integrations_settings);

    if (pluginCheckinIds.length === 0 && selectedAllDataIds.length === 0 && !resetAccountSettings && selectedPluginSettingsIds.length === 0 && !resetIntegrationsSettings && !deleteCompanions && !deletePostcards && !deleteForecasts) {
      return res.status(400).json({
        error: 'No start-over actions selected',
      });
    }

    await client.query('BEGIN');

    const counts: Record<string, number> = {};

    if (pluginCheckinIds.length > 0) {
      // Check-in plugins own their deletion via their deleteUserData hook.
      const pluginCounts = await deletePluginData(client, userId, pluginCheckinIds);
      for (const [pluginId, deleted] of Object.entries(pluginCounts)) {
        counts[`plugin_checkins_${pluginId}`] = deleted;
      }
      // Day one-liners describe check-ins that are now gone.
      const narrativeResult = await client.query('DELETE FROM day_narratives WHERE user_id = $1', [userId]);
      counts.day_narratives_deleted = narrativeResult.rowCount ?? 0;
    }

    for (const plugin of allPlugins()) {
      if (!selectedAllDataIds.includes(plugin.id)) continue;
      // Plugins without a deleteAllData hook keep nothing beyond check-in
      // data, so the check-in deletion above already covered everything.
      if (!plugin.server.deleteAllData) continue;
      // Runs after check-in deletion on purpose: the hook may reference
      // rows owned by check-ins (e.g. check-ins that must reference a venue).
      counts[`plugin_all_data_${plugin.id}`] = await plugin.server.deleteAllData({
        user_id: userId,
        client,
      });
    }

    if (selectedPluginSettingsIds.length > 0) {
      // Settings reset: the framework wipes this plugin's plugin_settings rows;
      // the plugin's resetSettings hook (when present) clears any
      // user-scoped lookup tables it owns.
      for (const plugin of allPlugins()) {
        if (!selectedPluginSettingsIds.includes(plugin.id)) continue;
        const settingsResult = await client.query(
          `DELETE FROM plugin_settings WHERE user_id = $1 AND plugin_id = $2`,
          [userId, plugin.id]
        );
        let deleted = settingsResult.rowCount ?? 0;
        if (plugin.server.resetSettings) {
          deleted += await plugin.server.resetSettings({ user_id: userId, client });
        }
        counts[`plugin_settings_${plugin.id}_reset`] = deleted;
      }
    }

    if (deleteCompanions) {
      const companionResult = await client.query('DELETE FROM companions WHERE user_id = $1', [userId]);
      counts.companions_deleted = companionResult.rowCount ?? 0;
    }

    if (deletePostcards) {
      const postcardsResult = await client.query('DELETE FROM postcards WHERE user_id = $1', [userId]);
      counts.postcards_deleted = postcardsResult.rowCount ?? 0;
    }

    if (deleteForecasts) {
      const forecastsResult = await client.query('DELETE FROM future_forecasts WHERE user_id = $1', [userId]);
      counts.forecasts_deleted = forecastsResult.rowCount ?? 0;
    }

    if (resetIntegrationsSettings) {
      const integrationSettingsResult = await client.query(
        `INSERT INTO user_settings (user_id, dawarich_url, dawarich_api_key, immich_url, immich_api_key)
         VALUES ($1, NULL, NULL, NULL, NULL)
         ON CONFLICT (user_id) DO UPDATE SET
           dawarich_url = NULL,
           dawarich_api_key = NULL,
           immich_url = NULL,
           immich_api_key = NULL,
           updated_at = NOW()`,
        [userId]
      );
      counts.user_settings_integrations_reset = integrationSettingsResult.rowCount ?? 0;
      const llmResult = await client.query('DELETE FROM llm_configs WHERE user_id = $1', [userId]);
      counts.llm_configs_deleted = llmResult.rowCount ?? 0;
    }

    if (resetAccountSettings) {
      const profileResult = await client.query(
        `UPDATE users
         SET display_name = NULL,
             updated_at = NOW()
         WHERE id = $1`,
        [userId]
      );
      counts.user_profile_reset = profileResult.rowCount ?? 0;

      const accountSettingsResult = await client.query(
        `INSERT INTO user_settings (user_id, theme, system_light_theme, system_dark_theme, distance_unit)
         VALUES ($1, 'system', 'sunrise', 'midnight', 'metric')
         ON CONFLICT (user_id) DO UPDATE SET
           theme = 'system',
           system_light_theme = 'sunrise',
           system_dark_theme = 'midnight',
           distance_unit = 'metric',
           appearance = '{}'::jsonb,
           updated_at = NOW()`,
        [userId]
      );
      counts.user_settings_account_reset = accountSettingsResult.rowCount ?? 0;
      // The wallpaper image goes with the appearance it belonged to.
      if (await deleteWallpaper(userId)) counts.wallpaper_removed = 1;
    }

    await client.query('COMMIT');

    res.json({ message: 'Selected data has been reset.', counts });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error running start-over:', err);
    res.status(500).json({ error: 'Failed to start over' });
  } finally {
    client.release();
  }
});

export const backupRouter = router;
