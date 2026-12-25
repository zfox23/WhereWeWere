/**
 * The check-in type plugin contract.
 *
 * A plugin is a build-time TypeScript module that contributes a new check-in
 * type to WhereWeWere. It lives in a single folder (e.g. `plugins/mood/`)
 * containing:
 *
 *   manifest.ts  - pure data: id, version, fields, strings (importable by
 *                  both the client and the server; no React, no Node)
 *   server.ts    - exports the server half (storage, timeline SQL, filters,
 *                  backup/restore, settings schema)
 *   client.tsx   - exports the client half (UI components, strings already in
 *                  the manifest, profile tab, settings sections)
 *
 * Both halves are registered in per-side registries at build time and joined
 * by the plugin `id`.
 *
 * Everything a plugin can omit has a framework-provided default:
 *  - no check-in form UI    -> AutoCheckInForm generated from `fields`
 *  - no timeline card UI    -> AutoCheckInCard generated from `fields`
 *  - no detail page UI      -> generic detail page generated from `fields`
 *  - no filters             -> an "include this type" toggle only
 *  - no profile tab UI      -> a tab showing the count of check-ins
 *  - no settings sections   -> none (backup/restore is always automatic)
 *  - no custom storage      -> the generic `plugin_checkins` JSONB table
 */

import type { NotificationPayload, PluginNotificationTrigger } from './notifications';
import type { PluginField } from './fields';
import type {
  PluginFilterClause,
  PluginTimelineEntry,
  ReflectionEntry,
  TimelineSpan,
} from './timeline';

/**
 * Structural stand-in for a React component so this shared package stays
 * free of a React dependency. Any `React.FC`/function component is
 * assignable to this.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyComponent<P = Record<string, any>> = (props: P) => any;

/** Text strings associated with the check-in type (required). */
export interface CheckinTypeStrings {
  /** Short display name, e.g. "Mood". Used in the FAB, filters, tab bar. */
  title: string;
  /** e.g. "mood check-in" */
  singular: string;
  /** e.g. "mood check-ins" */
  plural: string;
  /** Header of the new check-in page, e.g. "How are you feeling?" */
  newCheckIn: string;
  /** Profile tab label, e.g. "Moods". */
  profileTab: string;
  /** Confirmation dialog when deleting a check-in of this type. */
  confirmDelete: string;
}

/** A plugin-contributed key stored in the generic `plugin_settings` table. */
export interface PluginSettingsKey {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'json';
  label: string;
  default?: unknown;
  /**
   * The value identifies the account (e.g. a key third-party clients send),
   * so no two users may hold the same one: setting it fails with 409 and a
   * restore skips it when another user already has it.
   */
  uniquePerUser?: boolean;
  /**
   * An API key, token or client secret: the settings API returns it masked
   * (shared/src/secrets.ts) and backups leave it out.
   */
  secret?: boolean;
  /**
   * Optional value check run before the value is stored (settings API and
   * backup restore). Return an error message to reject it (400).
   */
  validate?: (value: unknown) => string | null;
}

/**
 * A file that a plugin ships in a backup v2 ZIP bundle. `zipPath` is the
 * path *inside* the ZIP relative to `plugins/<id>/` (e.g.
 * `files/<trackId>.gpx`). `absPath` is where the framework reads it from on
 * disk at export time.
 */
export interface BackupFileRef {
  /** Path inside the ZIP, relative to the plugin's own folder. */
  zipPath: string;
  /** Absolute filesystem path to read from at export time. */
  absPath: string;
}

/**
 * Result of a plugin's `backupFiles` hook. `files` are the entries to add to
 * the bundle; `tempDir` (optional) is a directory the plugin created for
 * generated files — the framework removes it once the archive is complete.
 */
export interface BackupFilesResult {
  files: BackupFileRef[];
  tempDir?: string;
}

/** Context passed to plugin delete/backup hooks. */
export interface PluginHookContext {
  user_id: string;
  /**
   * Optional transaction client (e.g. a pg PoolClient) that the framework
   * is running these hooks inside. Hooks MUST issue their queries on this
   * client when provided so the whole restore/delete stays atomic; they may
   * open their own connection only when it is absent.
   *
   * Typed loosely to keep this package framework-free.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client?: any;
  /**
   * Restore only: append-only list the framework surfaces to the user as
   * restore warnings. Hooks should push a human-readable message for each
   * row they had to skip (e.g. a bundled file that was missing from the
   * bundle) instead of failing the whole restore.
   */
  errors?: string[];
  /**
   * Restore only (backup v2 file bundles): the directory where this
   * plugin's backup files were extracted, when the restored bundle carries
   * any. A plugin whose `backupFiles` hook contributes files to the ZIP
   * reads them back from here during `backupImport` (paths are relative to
   * this directory). Absent for single-JSON restores and for plugins that
   * do not ship files.
   */
  filesDir?: string;
}

/**
 * Server half of a check-in type plugin.
 *
 * When `storage` is 'generic' (the default) the framework persists check-ins
 * in the shared `plugin_checkins` table, validates `data` against the
 * manifest's `fields`, serves `/api/v1/plugins/:id/checkins` CRUD, includes
 * the type in the unified timeline, and backs up/restores/deletes the data
 * automatically.
 *
 * When `storage` is 'custom' the plugin owns its tables (created by a
 * migration in the main repo) and must implement `buildTimelineSelect`,
 * `backupExport`, `backupImport`, and (for start-over) `deleteUserData`.
 */
/**
 * Everything the unified timeline route knows about a request, handed to a
 * custom-storage plugin so it can build its own WHERE clause.
 */
export interface PluginTimelineContext {
  user_id: string | null;
  /** Inclusive start date (YYYY-MM-DD) in the check-in's local timezone. */
  from: string | null;
  /** Inclusive end date (YYYY-MM-DD) in the check-in's local timezone. */
  to: string | null;
  /** Free-text search query. */
  q: string | null;
  /** This plugin's active filter params (name -> value), from the URL. */
  filterParams: Record<string, string>;
}

/** A row returned by a plugin's LLM life-summary hook. */
export interface PluginLlmRow {
  /**
   * Check-in timestamp. The pg driver returns `timestamptz` columns as
   * `Date` objects even though the column is a timestamp; consumers must
   * handle both `Date` and string forms (e.g. normalize before sorting).
   */
  checked_in_at: string | Date;
  /** IANA timezone the check-in was made in, or null. */
  timezone: string | null;
  /** The check-in's typed data. */
  data: Record<string, unknown>;
}

/** Contributes this type's rows to the LLM life summary. */
export interface PluginLlmHook {
  /** Pool label in the prompt, e.g. 'mood check-ins'. */
  label: string;
  gather: (user_id: string, from: string, to: string) => Promise<PluginLlmRow[]>;
  /** Render a row into one or more prompt lines. */
  toLines: (row: PluginLlmRow) => string[];
}

/**
 * One number in a day summary (e.g. "12.3 km tracked"). `value` is the raw
 * number used for the "vs. your usual day" comparison; `display` is the
 * formatted text shown to the user.
 */
export interface DaySummaryStat {
  /** Stable key, unique within the plugin (e.g. 'distance_m'). */
  key: string;
  /** Short label shown as the stat's heading, e.g. 'steps', 'deep sleep'. */
  label: string;
  value: number;
  /** Formatted value, e.g. '12.3 km', '2h 10m'. */
  display: string;
  /**
   * How the 30-day baseline averages this stat: 'sum' stats average over
   * every day (days without data count as 0); 'mean' stats (e.g. average
   * mood) average over the days that have a value. Omit for stats that
   * should not be compared.
   */
  baseline?: 'sum' | 'mean';
  /** Show this stat on the compact timeline strip. */
  strip?: boolean;
  /** Personal (e.g. mood): the share image leaves it out unless asked. */
  personal?: boolean;
}

/** A notable item of the day (a place, a song, a movie...). */
export interface DaySummaryHighlight {
  title: string;
  subtitle?: string | null;
  /** In-app link to the item. */
  href?: string | null;
  /** Same-origin image URL (thumbnails, album art proxied by the app). */
  image?: string | null;
  /** ISO timestamp the item happened at. */
  at?: string | null;
  /** Personal content (notes, mood text) the share image hides by default. */
  personal?: boolean;
  /** Names a place (venue, dive site): hidden from the share image by default. */
  place?: boolean;
}

/** Something on the hour-by-hour strip: a point in time or a span. */
export interface DaySummaryEvent {
  /** ISO start. */
  at: string;
  /** ISO end for spans (sleep, listening, tracks); omit for points. */
  end?: string | null;
  /** IANA timezone used to place the event on the day's clock. */
  timezone: string | null;
  label: string;
}

/** Map data: numbered places and drawn paths. */
export interface DaySummaryGeo {
  points?: { lat: number; lng: number; label: string; at: string }[];
  /** Paths as [lat, lng] pairs. */
  paths?: { label: string; coords: [number, number][] }[];
}

/** A small chart: a line (e.g. mood through the day) or ranked bars. */
export type DaySummaryChart =
  | {
      kind: 'line';
      title: string;
      min: number;
      max: number;
      /** Optional labels for integer values on the y axis (e.g. mood names). */
      valueLabels?: Record<string, string>;
      /**
       * Y-axis gridline values. Defaults to every integer from min to max,
       * which suits small scales (mood 1-5); wide scales (heart rate) name a
       * few levels instead.
       */
      ticks?: number[];
      /** Draw a dot per point (default true). Dense series turn this off. */
      dots?: boolean;
      /** Unit after a value in the hover / touch popup (e.g. 'bpm'). */
      unit?: string;
      points: { at: string; timezone: string | null; value: number }[];
    }
  | {
      kind: 'bars';
      title: string;
      bars: { label: string; value: number; display: string }[];
      /** A caveat shown under the bars (e.g. what they leave out). */
      note?: string;
    };

/** One plugin's contribution to one day. */
export interface PluginDaySummary {
  stats: DaySummaryStat[];
  highlights?: DaySummaryHighlight[];
  events?: DaySummaryEvent[];
  geo?: DaySummaryGeo;
  charts?: DaySummaryChart[];
  /** Names of the people with you (companions on this day's check-ins). */
  companions?: string[];
}

/**
 * Contributes this type's data to the per-day summary (timeline strip and
 * the /summary/:date page). Days are local calendar dates in each row's own
 * timezone, matching how the timeline groups days.
 */
export interface PluginDaySummaryHook {
  /**
   * Summaries for each requested date that has data (dates without data are
   * absent). With `detail` false only `stats` is needed (timeline strip and
   * baselines); with `detail` true fill in highlights, events, geo and charts.
   */
  summarize: (
    user_id: string,
    dates: string[],
    detail: boolean,
  ) => Promise<Record<string, PluginDaySummary>>;
}

/**
 * A batch of Health Connect records, as received from the phone. `records`
 * maps a payload key (e.g. 'sleep') to that key's raw record objects; the
 * shape of each is the Life Dashboard webhook payload's (see docs/health.md).
 */
export interface HealthRecordBatch {
  records: Record<string, Record<string, unknown>[]>;
  /** Records deleted in Health Connect: payload key + record uuid. */
  deleted: { type: string; uuid: string }[];
}

/** Consumes health records of the declared payload keys. */
export interface PluginHealthRecordsHook {
  /** Payload keys this plugin wants, e.g. ['sleep']. */
  types: string[];
  /** Store what the plugin needs. Only the declared types are passed. */
  ingest: (user_id: string, batch: HealthRecordBatch) => Promise<void>;
}

/** One point of a health series: a time window's average, min and max. */
export interface HealthSeriesPoint {
  /** ISO start of the window. */
  at: string;
  avg: number;
  min: number;
  max: number;
}

/** Provides health time series to other plugins. */
export interface PluginHealthSeriesHook {
  /** Heart rate between two moments, averaged into `stepMinutes` windows. */
  heartRate: (user_id: string, from: Date, to: Date, stepMinutes: number) => Promise<HealthSeriesPoint[]>;
}

/** A row scanned by the timestamp reconciliation tool. */
export interface PluginReconciliationRow {
  id: string;
  checked_in_at: string;
  original_timezone: string | null;
  /** Optional coordinates for the check-in (used by geo-aware `suggest`). */
  latitude?: number | string | null;
  longitude?: number | string | null;
}

/** A suggestion produced by a plugin's own `suggest` hook. */
export interface PluginReconciliationSuggestion {
  id: string;
  suggested_timezone: string;
  reason: string;
}

/** A row a plugin's `suggest` hook reports as not inferable. */
export interface PluginReconciliationUninferable {
  id: string;
  reason: string;
}

/**
 * Lets this type participate in the timestamp reconciliation maintenance
 * tool. The framework resolves a suggested timezone from the nearest
 * trustworthy check-in anchor (same algorithm as the built-in types) and
 * hands the result to `apply`, which persists the label-only correction.
 */
export interface PluginReconciliationHook {
  /** Human label for a fallback anchor of this type, e.g. 'mood check-in'. */
  anchorLabel?: string;
  /**
   * True (default): every stored row is scannable. False: only rows stored
   * without a timezone or with a UTC timezone are scanned (media-style).
   */
  scanAll?: boolean;
  /** Detail path for a check-in id, e.g. `/mood-checkins/${id}`. */
  detailPath: (id: string) => string;
  /** Load this plugin's check-in rows for the scan, ordered by time ASC. */
  loadCheckins: (user_id: string) => Promise<PluginReconciliationRow[]>;
  /**
   * Optional: the timezone a row should be treated as for ANCHOR purposes
   * when it differs from the stored label (e.g. the location plugin resolves
   * its venue coordinates). Returns null for rows that are not anchors.
   * Defaults to the row's stored `original_timezone`.
   */
  anchorTimezone?: (row: PluginReconciliationRow) => string | null;
  /**
   * Optional: generate this plugin's suggestions itself (e.g. by resolving
   * coordinates to a timezone), bypassing the framework's anchor-based
   * pass. When present, the framework does not run anchor resolution for
   * this plugin's rows; the hook receives the same rows `loadCheckins`
   * returned.
   */
  suggest?: (
    user_id: string,
    rows: PluginReconciliationRow[],
  ) => Promise<{
    suggestions: PluginReconciliationSuggestion[];
    uninferable: PluginReconciliationUninferable[];
  }>;
  /**
   * Validate and persist a suggested timezone label. Returns false when the
   * suggestion cannot be applied (row missing, invalid timezone, ...).
   *
   * `executor` is the caller's transaction client when applying a batch; the
   * write must go through it (not the pool) so a failed batch rolls back.
   */
  apply: (
    id: string,
    suggested_timezone: string,
    executor?: { query: (sql: string, params?: unknown[]) => Promise<{ rowCount: number | null }> },
  ) => Promise<boolean>;
}

/** A place the user was at a moment (see `locationFixes`). */
export interface PluginLocationFix {
  /** Epoch milliseconds. */
  t: number;
  lat: number;
  lng: number;
}

/** One plugin-owned API mount: an Express Router mounted at `/api/v1<mount>`. */
export interface PluginApiMount {
  mount: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  router: any;
  /**
   * Mount before the login guard, for callers that can't sign in (inbound
   * webhooks). The router must authenticate every route itself, e.g. with the
   * server's `webhookUser` middleware on a `/:token` path, which also sets the
   * user context.
   */
  public?: boolean;
}

/** Progress payload for a plugin job (free-form, stored on the jobs row). */
export interface PluginJobProgress {
 phase?: string;
 updated?: number;
 remaining?: number;
 message?: string;
 [key: string]: unknown;
}

/**
 * Everything the core jobs framework hands a plugin job handler. Handlers
 * check `isCancelled` between work units, report `progress` so the UI never
 * looks frozen, and must not update the jobs row status themselves — the
 * framework marks the job completed/failed when the handler settles.
 */
export interface PluginJobContext {
 jobId: string;
 /** True once the user has cancelled; throwing any error aborts the job. */
 isCancelled: () => boolean;
 /** Persist a progress payload on the jobs row. */
 updateProgress: (progress: PluginJobProgress) => Promise<void>;
 /**
  * What the job was started with (`startJob`'s params; `{}` for jobs started
  * through POST /api/v1/jobs, which takes no params).
  */
 params: Record<string, unknown>;
}

/** A plugin-contributed background job (e.g. a data backfill). */
export interface PluginJobDefinition {
 /** Job type string accepted by POST /api/v1/jobs (e.g. 'venue-backfill'). */
 jobType: string;
 /**
  * Runs in the background after the framework marks the job 'running'.
  * Resolve when done (the framework writes the final 'completed' row);
  * throw to fail the job (or throw an error whose message is 'cancelled'
  * for user cancellations — the framework maps that to status 'cancelled').
  * Whatever it resolves with (other than undefined) is stored as the job's
  * `result` and served with its status.
  */
 handler: (ctx: PluginJobContext) => Promise<unknown>;
 /**
  * Only the plugin's own routes start this job (with params they have
  * validated, via the core `startJob`); POST /api/v1/jobs refuses it.
  */
 internal?: boolean;
}

/** A scheduled notification that is due (see `dueOccurrences`). */
export interface PluginNotificationOccurrence {
  /** The manifest trigger this occurrence belongs to. */
  trigger_key: string;
  /** UTC instant (ms) the occurrence is scheduled for; part of the de-dup key. */
  occurrence_at: number;
  payload: NotificationPayload;
}

export interface PluginNotificationsServer {
  /**
   * Scheduled triggers. Called about once a minute for each user whose
   * toggle for this plugin is on, once per subscribed device, with that
   * device's IANA `timeZone`. Return the occurrences scheduled in the
   * window (since, now] (UTC ms); `dailyTimeOccurrences` handles daily
   * wall-clock schedules. Runs inside the user's context. The core sends
   * each (device, trigger, occurrence) at most once.
   */
  dueOccurrences?: (ctx: {
    user_id: string;
    timeZone: string;
    since: number;
    now: number;
    settings: Record<string, unknown>;
  }) => Promise<PluginNotificationOccurrence[]>;
}

/** Props passed to a plugin's Settings > Notifications section. */
export interface PluginNotificationSettingsProps {
  /** True when the plugin's toggle is on and this device is subscribed. */
  enabled: boolean;
}

/**
 * A planned event (e.g. from a calendar): something the user means to do,
 * not something they did. Times are ISO instants; all-day events also carry
 * their local dates (end exclusive) so no timezone can shift them a day.
 */
export interface PlannedEvent {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  /** YYYY-MM-DD, all-day events only. */
  start_date: string | null;
  /** YYYY-MM-DD, exclusive, all-day events only. */
  end_date: string | null;
  /** IANA zone the event is set in, when known. */
  timezone: string | null;
  location: string | null;
  /** Name of the calendar (or other source) it comes from. */
  calendar: string | null;
  recurring: boolean;
  /** Groups the instances of one repeating event (or one-off with the same title). */
  series_key: string;
  /** For past events: whether the user actually went, when known. */
  attendance: 'attended' | 'missed' | 'unknown' | null;
}

/**
 * Provides the user's planned events (calendars) to core features such as
 * My Future, so the core never reads a plugin's tables.
 */
export interface PluginPlannedHook {
  /**
   * Events overlapping [fromIso, toIso), past or future, ordered by start.
   * `forecast` keeps only sources the user allows in forecasts.
   */
  list: (
    user_id: string,
    fromIso: string,
    toIso: string,
    opts?: { forecast?: boolean },
  ) => Promise<PlannedEvent[]>;
  /** True when the user has at least one source (allowed in forecasts, with `forecast`). */
  hasSources: (user_id: string, opts?: { forecast?: boolean }) => Promise<boolean>;
  /** Work out attendance for ended events in the range now, rather than waiting for the next sync. */
  refreshAttendance?: (user_id: string, fromIso: string, toIso: string) => Promise<void>;
}

export interface CheckinTypeServerPlugin {
  /** Defaults to 'generic'. */
  storage?: 'generic' | 'custom';

  /**
   * Optional plugin-owned API routes. The framework mounts each `router` at
   * `/api/v1<mount>` (e.g. mount '/mood-checkins' -> /api/v1/mood-checkins).
   * Custom-storage plugins typically own their CRUD routes this way;
   * generic-storage plugins use the framework's
   * /api/v1/plugins/:id/checkins instead.
   *
   * A single mount or an array of them (plugins with several stable URL
   * surfaces, e.g. CRUD + webhook + import, declare one entry per mount).
   *
   * Typed loosely (an Express Router) to keep this package framework-free.
   */
  api?: PluginApiMount | PluginApiMount[];

  /**
   * Routes mounted at the server root (`mount` is the full path, e.g.
   * '/apis/mlj_1'), outside the login guard. For protocols that third-party
   * clients speak with their own credentials; the router must authenticate
   * requests itself and run them as the matching user (`runAsUser`).
   */
  rootApi?: PluginApiMount | PluginApiMount[];

  /**
   * Timeline SELECT branch for this type. The returned SQL must be a single
   * SELECT producing at least these columns:
   *
   *   '<pluginId>' AS type,
   *   id,
   *   user_id,
   *   notes,
   *   checked_in_at,
   *   created_at,
   *   <tz expression> AS timezone,
   *   <jsonb expression> AS data
   *
   * plus any legacy columns the existing client card components expect
   * (during the transition, migrated built-in types keep their wire shape).
   *
   * The framework appends `WHERE <where> ORDER BY checked_in_at DESC
   * LIMIT/OFFSET` (the where comes from buildTimelineWhere).
   *
   * `postProcess` (optional) is a row-level JS hook applied to this branch's
   * rows after the query — for post-processing SQL cannot express (e.g.
   * inferring a missing timezone label from coordinates). It receives the
   * branch's rows in order and must return rows in the same order (mutating
   * and returning the same array is fine).
   *
   * Required for custom storage; ignored for generic storage.
   */
  buildTimelineSelect?: () => { sql: string; postProcess?: (rows: unknown[]) => unknown[] };

  /**
   * Build the WHERE clause for the timeline branch, combining the shared
   * user/date/search conditions with this plugin's own filter params.
   * Placeholders must be positional starting at $1. Returns null sql when
   * no conditions apply (rare; user_id usually applies).
   *
   * Required for custom storage. Generic storage builds this itself.
   */
  buildTimelineWhere?: (ctx: PluginTimelineContext) => PluginFilterClause;

  /**
   * Extra tables to include in backups for custom storage. For each table
   * the framework runs `select` with [user_id] and stores the rows under
   * `table` in the backup; on restore it runs `insert` row by row
   * ([user_id, ...rowValues] when `userIdFirst` is set, else [...rowValues]).
   * `insert` must be idempotent (ON CONFLICT ... DO NOTHING / DO UPDATE).
   */
  extraBackupTables?: {
    table: string;
    select: string;
    insert: string;
    /** True when the insert statement takes user_id as its first param. */
    userIdFirst?: boolean;
  }[];

  /**
   * Restore order for backups: a sequence of 'primary' (rows restored by
   * backupImport) and extraBackupTables table names. Defaults to
   * ['primary', ...extra table names] when omitted. Use this to satisfy FK
   * ordering (e.g. groups -> activities -> primary -> junctions).
   */
  backupOrder?: string[];

  /**
   * Legacy backup data keys this plugin takes over at import time (e.g. a
   * custom-storage plugin replacing a hard-coded type claims
   * ['moodCheckins', 'moodCheckinActivities']). When the backup contains
   * this plugin's `plugins.<id>` payload, the framework skips the legacy
   * import for these keys and restores via backupImport/extraBackupTables
   * instead. Old backups without a plugins payload keep the legacy path.
   */
  legacyBackupKeys?: string[];

  /** Custom storage: serialize this user's check-in rows for backup. */
  backupExport?: (ctx: PluginHookContext) => Promise<unknown>;

  /**
   * Custom storage: restore rows previously produced by backupExport.
   * Returns the number of rows restored. When the bundle is a v2 file
   * bundle, `ctx.filesDir` points at this plugin's extracted files (see
   * `backupFiles`).
   */
  backupImport?: (ctx: PluginHookContext, payload: unknown) => Promise<number>;

  /**
   * A file the backup bundle should ship for this plugin (backup v2 ZIP
   * bundles only). The framework reads `absPath` and stores it in the ZIP
   * under `plugins/<id>/<zipPath>`; the row that owns the file references it
   * via `zipPath` (relative to the plugin's own `files/`-style prefix).
   *
   * On restore, the framework extracts these to `ctx.filesDir` and the
   * plugin's `backupImport` reads them back by their `zipPath`.
   *
   * IMPORTANT: the framework runs `backupExport` (via exportPluginData)
   * BEFORE `backupFiles`, so hooks that need per-row context (e.g. a file
   * reference per exported row) should make their decisions in
   * `backupExport` and list the results here.
   *
   * Return an empty file list (or omit the hook) when the plugin ships no
   * files.
   */
  backupFiles?: (ctx: PluginHookContext) => Promise<BackupFilesResult>;

  /**
   * Start-over hook: delete all of this user's data for this type. Returns
   * the number of rows deleted. Generic storage implements this
   * automatically.
   */
  deleteUserData?: (ctx: PluginHookContext) => Promise<number>;

  /**
   * Start-over hook: delete *all* data this plugin owns for the user,
   * including shared/reference data that `deleteUserData` deliberately
   * keeps (e.g. a venues catalog). Only invoked by the start-over route
   * when the user explicitly selects the plugin's all-data option, and
   * only after the plugin's check-ins have been deleted. Must run on the
   * provided transaction client. Returns the number of rows deleted.
   */
  deleteAllData?: (ctx: PluginHookContext) => Promise<number>;

  /**
   * Restore this plugin's data from a *legacy* backup (one that predates the
   * `plugins` section and stores this type under the top-level keys named in
   * `legacyBackupKeys`). The framework only calls this when the backup has
   * NO `plugins.<id>` payload for this plugin. Run on the provided
   * transaction client and return per-legacy-key row counts.
   */
  restoreLegacyBackup?: (
    ctx: PluginHookContext,
    /** The full `backup.data` object; read rows under `legacyBackupKeys`. */
    data: Record<string, unknown>,
  ) => Promise<Record<string, { inserted: number; skipped: number }>>;

  /** Settings keys persisted in the generic `plugin_settings` table. */
  settingsKeys?: PluginSettingsKey[];

  // -----------------------------------------------------------------
  // Cross-cutting service hooks (all optional; built-in behavior for
  // types that do not participate).
  // -----------------------------------------------------------------

  /**
   * Timeline/anchor lookup used by photo (Immich)
   * enrichment: given a set of check-in ids, return their timestamps. The
   * SQL is a single SELECT producing `(id, checked_in_at)` rows and must
   * filter on `$1` (a `uuid[]` parameter). The framework UNIONs this with
   * the built-in check-in/track branches.
   */
  resolveTimestamps?: () => { sql: string };

  /**
   * Timezone inference for integrations that label incoming events before
   * the user chooses a timezone (e.g. the Plex webhook inferring a media
   * check-in's label from the user's most recent check-in of this type).
   * The SQL is a single SELECT producing one `timezone` text column for
   * `$1` (referenceTime, timestamptz) and `$2` (user_id), or a single NULL
   * row when the user has no applicable check-in. The core webhook loops
   * the registered plugins and uses the first non-null result.
   */
  latestTimezoneAsOf?: () => { sql: string };

  /**
   * Every timezone-bearing check-in this type has, for assigning a local
   * timezone to data that arrives without one (e.g. music scrobbles). The SQL
   * is a single SELECT filtering on `$1` (user_id) that produces
   * `(at timestamptz, timezone text)` rows; rows without a timezone should be
   * left out. Consumers sort the union across plugins and give a moment the
   * timezone of the latest anchor at or before it.
   */
  timezoneAnchors?: () => { sql: string };

  /**
   * Anniversary branch for the "this day in previous years" reflection
   * query. The SQL is a single SELECT producing the reflection column set
   * (see the built-in branches) and must filter on `$1` (user_id) and
   * `$2` (target date).
   */
  reflectionBranch?: () => { sql: string };

  /**
   * Earliest check-in date for the "all time" period selector. The SQL
   * selects a single `date` text column (or NULL) for `$1` (user_id).
   */
  earliestDate?: () => { sql: string };

  /** Contribute this type's check-ins to the LLM life summary. */
  llm?: PluginLlmHook;

  /** Contribute this type's data to the per-day summary. */
  daySummary?: PluginDaySummaryHook;

  /** Provide planned events (calendars) to core features such as My Future. */
  planned?: PluginPlannedHook;

  /**
   * Where the user was, from this plugin's own data that the core location
   * sources (check-ins, photos, imported location history) don't cover, e.g.
   * a track's start and end. Points in [fromMs, toMs), any order. Used by
   * features that ask "was the user there?" (the Flights toy's trips).
   */
  locationFixes?: (user_id: string, fromMs: number, toMs: number) => Promise<PluginLocationFix[]>;

  /**
   * Live status of this plugin's Data Toys' needs (see PluginToy.needs),
   * keyed by toy id, then by need id. Served at GET /api/v1/toys/:toyId/needs.
   */
  toyNeeds?: Record<string, (user_id: string) => Promise<Record<string, ToyNeedStatus>>>;

  /**
   * Consume health records another plugin receives (the health plugin's
   * Health Connect webhook). Plugins never read each other's tables, so the
   * receiving plugin hands records of the declared `types` (payload keys such
   * as 'sleep') to every consumer through the core health bus
   * (server/src/plugins/healthBus.ts).
   */
  healthRecords?: PluginHealthRecordsHook;

  /**
   * Provide health time series to other plugins (e.g. heart rate during a
   * night of sleep). Read through the core health bus, which uses the first
   * registered provider and returns nothing when there is none.
   */
  healthSeries?: PluginHealthSeriesHook;

  /** Participate in the timestamp reconciliation maintenance tool. */
  reconcile?: PluginReconciliationHook;

  /**
   * Start-over hook for user-scoped *auxiliary* tables this plugin owns
   * besides its check-in data (which `deleteUserData` owns) — e.g. a
   * user-scoped lookup table or an event log. The framework always deletes
   * this plugin's `plugin_settings` rows itself, both when check-ins are
   * deleted and when settings are reset on their own, so hooks should not
   * touch `plugin_settings`. Must run on the provided transaction client.
   * Returns the number of rows deleted.
   */
   resetSettings?: (ctx: PluginHookContext) => Promise<number>;

  /**
   * Background jobs this plugin contributes to the core jobs framework
   * (`POST /api/v1/jobs` with `type` = the job's `jobType`). The framework
   * owns the jobs row lifecycle (status, progress, cancel, stale cleanup)
   * and dispatches to the plugin's `handler`; the core never needs to know
   * which tables a job touches.
   */
  jobs?: PluginJobDefinition[];

  /**
   * Runs once after migrations when the server process starts, for plugins
   * that own a background worker (e.g. resuming a work queue a restart
   * interrupted). Failures are logged and never stop the server.
   */
  onServerStart?: () => void | Promise<void>;

  /**
   * Notification triggers this plugin implements (declare the triggers in
   * the manifest's `notifications`). The core owns delivery (Web Push to
   * every device the user turned notifications on for), the per-plugin
   * toggle, and de-duplication; plugins never send directly.
   *
   * Event-driven triggers call the core `notifyUser()` helper
   * (server/src/services/notifications/send.ts) instead.
   */
  notifications?: PluginNotificationsServer;

  /**
   * `user_settings` column names this plugin has migrated to
   * `plugin_settings` (same key name must be declared in `settingsKeys`).
   * When restoring a backup whose settings object carries one of these
   * legacy columns (and which has no `plugins.<id>` payload), the framework
   * writes the value into `plugin_settings` for this plugin instead of
   * `user_settings`.
   */
  legacySettingsKeys?: string[];
}

/** Props passed to a plugin-provided timeline card component. */
export interface CheckinCardProps {
  item: PluginTimelineEntry;
  compact?: boolean;
  /** Integration URLs the app has loaded from settings (immich_url, dawarich_url, ...). */
  integrations: Record<string, string | null>;
  /**
   * The plugin's manifest fields. Provided by the framework so the default
   * AutoCheckInCard can render label/value chips without importing the
   * plugin itself. Custom cards may ignore this.
   */
  fields?: PluginField[] | null;
  /** Immich assets resolved for this check-in (when photo enrichment is enabled). */
  // Typed loosely to avoid coupling the contract to the client's asset shapes.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  photos?: any[] | null;
  /**
   * The user's effective settings for this plugin (from `plugin_settings`
   * with declared defaults applied). Cards read type-specific preferences
   * from here (e.g. an icon-pack key declared in `settingsKeys`).
   */
  settings?: Record<string, unknown>;
}

/** Props passed to a plugin-provided check-in (create + edit) page. */
export interface CheckInFormProps {
  /** Present when editing an existing check-in. */
  editId?: string | null;
  /** Date (YYYY-MM-DD) to prefill, when opened from a timeline day dot. */
  dateParam?: string | null;
  /** Called after a successful create; the app navigates Home with the new id. */
  onCreated: (id: string) => void;
  /** Called after a successful edit. */
  onUpdated: () => void;
}

/** Props passed to a plugin-provided detail page. */
export interface CheckInDetailProps {
  id: string;
}

/** Props passed to a plugin-provided Home timeline filter section. */
export interface PluginFilterSectionProps {
  /** True when this type is included in the timeline. */
  included: boolean;
  /** True when this type's filters are locked out by another type's filter. */
  filtersDisabled: boolean;
  /** True when the type is excluded (section shown but controls inert). */
  sectionDisabled: boolean;
  /** True when the type toggle is locked out by another type's filter. */
  typeToggleDisabled: boolean;
  /** This plugin's active filter param values (from the URL). */
  params: Record<string, string>;
  onToggleIncluded: () => void;
  onSetParam: (name: string, value: string) => void;
  /** Optional: fetch filter option lists (e.g. distinct values). */
  loadOptions?: () => Promise<Record<string, unknown>>;
}

/** Props passed to a plugin-provided Settings section. */
export interface PluginSettingsProps {
  /** The user's effective settings for this plugin (defaults applied). */
  settings: Record<string, unknown>;
  /** Persist an update to one or more declared settings keys. */
  onUpdate: (updates: Record<string, unknown>) => Promise<void>;
}

/** Props passed to a plugin-provided Profile tab. */
export interface PluginProfileTabProps {
  userId: string;
}

/** Props passed to a plugin-provided "this day in previous years" card. */
export interface PluginReflectionCardProps {
  item: ReflectionEntry;
  /** The user's effective settings for this plugin. */
  settings: Record<string, unknown>;
}

/** A person sharing with the viewer, as passed to Home's top sections. */
export interface PluginHomeSharer {
  id: string;
  username: string;
  display_name: string | null;
}

/** Props passed to a plugin-provided section at the top of Home. */
export interface PluginHomeTopProps {
  /** False when the viewer has hidden their own check-ins on Home. */
  showMine: boolean;
  /** People sharing this type with the viewer whose check-ins Home shows. */
  sharers: PluginHomeSharer[];
}

/** Props passed to a plugin-provided read-only page for a shared item. */
export interface PluginSharedDetailProps {
  ownerId: string;
  id: string;
}

/**
 * Client half of a check-in type plugin.
 */
export interface CheckinTypeClientPlugin {
  /** Icon component (e.g. a lucide-react icon) shown in the FAB, filters, etc. */
  icon: AnyComponent<{ size?: number; className?: string }>;
  /** Tailwind text color class for the icon, e.g. 'text-green-500'. */
  iconColor?: string;
  /** Single-keyboard-character hotkey on Home (e.g. 'm'). */
  hotkey?: string;
  /** Ordering weight in the expandable FAB (lower = first). Default 100. */
  fabOrder?: number;
  /** Route of the new check-in page, e.g. '/mood-check-in'. */
  checkInPath: string;
  /**
   * True for types whose data arrives from elsewhere (imports, webhooks,
   * scrobblers) and is never created by hand: no FAB entry, hotkey, check-in
   * route, or "add" link on empty days.
   */
  noCheckIn?: boolean;
  /**
   * Route pattern for the detail page, e.g. '/mood-checkins/:id'. When
   * omitted the app routes details to `/checkins/:pluginId/:id` and renders
   * the generic detail page.
   */
  detailPath?: string;
  /**
   * Full UI for the check-in (create + edit) page. Omit to get
   * AutoCheckInForm generated from the manifest `fields`.
   */
  checkInForm?: AnyComponent<CheckInFormProps>;
  /** Full UI for the detail page. Omit to get the generic detail page. */
  detailPage?: AnyComponent<CheckInDetailProps>;
  /** Timeline card UI. Omit to get AutoCheckInCard generated from `fields`. */
  timelineCard?: AnyComponent<CheckinCardProps>;
  /**
   * Start and end of a timeline item that lasts a while (sleep, a workout, a
   * listening session), for drawing it as a bar on the 3D timeline. `end` is
   * null while the item is still going on. Omit, or return null, for items
   * that happen at one moment (`checked_in_at`).
   */
  timelineSpan?: (item: PluginTimelineEntry) => TimelineSpan | null;
  /** Short name for the item on the 3D timeline (a venue, a song, a dish). */
  timelineLabel?: (item: PluginTimelineEntry) => string | null;
  /**
   * An image for the item on the 3D timeline (e.g. a poster or cover),
   * drawn as a WebGL texture: it must be same-origin (or send CORS headers).
   */
  timelineImage?: (item: PluginTimelineEntry) => string | null;
  /**
   * An icon drawn flat on the 3D timeline's track instead of a gem (e.g. the
   * mood's face in the user's icon pack). Rendered once to an image, so it
   * must be static; `settings` are the plugin's effective settings.
   */
  timelineIcon?: AnyComponent<{ item: PluginTimelineEntry; settings?: Record<string, unknown>; size: number }>;
  /**
   * How the icon is drawn: 'flat' (default) lies on the lane in its own
   * colours; 'pin' puts it, white, in a round badge of the lane's colour
   * (like a map pin's head), also lying flat on the lane.
   */
  timelineIconStyle?: 'flat' | 'pin';
  /**
   * A Tailwind text colour class the item's lane takes on from this check-in,
   * blending toward the next check-in's colour (e.g. mood colours).
   */
  timelineTint?: (item: PluginTimelineEntry) => string | null;
  /**
   * Home timeline filter section. Omit to get the default type toggle only.
   */
  filterSection?: AnyComponent<PluginFilterSectionProps>;
  /** Profile tab content. Omit to get the auto check-in count tab. */
  profileTab?: AnyComponent<PluginProfileTabProps>;
  /**
   * Settings page section for this plugin's `settingsKeys`. Omit to get an
   * auto-generated form for the declared keys.
   */
  settings?: AnyComponent<PluginSettingsProps>;
  /**
   * Card for this type's entries in the "this day in previous years"
   * reflection list. Omit for a minimal generic chip.
   */
  reflectionCard?: AnyComponent<PluginReflectionCardProps>;
  /**
   * Services this plugin connects WhereWeWere to (a webhook, an API, an
   * account sign-in, a lookup service), each listed on its own under
   * Data > Connections.
   */
  connections?: PluginConnection[];
  /**
   * Ways to bring in data from a file, listed together under
   * Data > Import > <plugin title>, in this order.
   */
  importers?: PluginImporter[];
  /**
   * Extra configuration rendered under this plugin's toggle in
   * Settings > Notifications (e.g. a reminder schedule). Only used when the
   * manifest declares `notifications`. `enabled` is false while the plugin's
   * toggle is off or this device isn't subscribed.
   */
  notificationSettings?: AnyComponent<PluginNotificationSettingsProps>;
  /**
   * A section rendered at the top of Home, above the timeline (e.g. upcoming
   * calendar events). Hidden while Home is filtered by date or search.
   */
  homeTop?: AnyComponent<PluginHomeTopProps>;
  /**
   * The read-only page for an item someone shared with the viewer, for types
   * the generic shared page can't show (types outside the timeline). Rendered
   * under the owner header.
   */
  sharedDetailPage?: AnyComponent<PluginSharedDetailProps>;
  /**
   * Data Toys this plugin contributes: visualizations and interactive pieces
   * listed in the Data Toys gallery (/toys), each on its own page.
   */
  toys?: PluginToy[];
}

/** The sidebar dot for a connection: set up and working, not set up, or failing. */
export type ConnectionStatus = 'connected' | 'off' | 'error';

/** A service shown under Data > Connections (see CheckinTypeClientPlugin.connections). */
export interface PluginConnection {
  /** Unique across all plugins, e.g. 'mealie'. Used in the URL (?tab=connection:mealie). */
  id: string;
  /** The service's name, e.g. 'Mealie'. */
  title: string;
  icon?: AnyComponent<{ size?: number; className?: string }>;
  /** Terms the Data page search matches besides the title. */
  keywords?: string[];
  /** The page: self-contained, it loads and saves its own settings. */
  component: AnyComponent<Record<string, never>>;
  /** Resolves the sidebar dot. Omit for no dot. A rejection counts as 'off'. */
  status?: () => Promise<ConnectionStatus>;
}

/**
 * The browser's File in the client. Shared has no DOM types, so this reads
 * File off the consuming program's globals (never where there is none).
 */
export type DroppedFile = typeof globalThis extends { File: { prototype: infer F } } ? F : never;

/** Props the Data page passes an importer's component. */
export interface PluginImporterProps {
  /** Called after an import adds data. */
  onImported?: () => void;
  /**
   * Files dropped on the Data page that this importer recognized. Treat them
   * as if picked with the section's own file input (load them, show the
   * preview); never import without the user confirming. A new array means a
   * new drop.
   */
  files?: DroppedFile[];
}

/**
 * What the Data page's drop zone knows about a dropped file, for
 * PluginImporter.detect. Built once per file, without uploading it.
 */
export interface FileSample {
  /** File name, e.g. 'MyActivity.html'. */
  name: string;
  /** Path inside a dropped folder ('Takeout/My Activity/Flights/MyActivity.html'), else the name. */
  path: string;
  /** Lower-case extension without the dot ('html', 'gz'), or ''. */
  extension: string;
  /** The browser's MIME type, often '' or generic. */
  type: string;
  size: number;
  /** The first 64 KB as UTF-8 text (BOM removed); '' when `binary`. */
  text: string;
  /** The start of the file isn't text (an archive, audio, a database). */
  binary: boolean;
  /** The first 64 KB as bytes, for magic numbers ('SQLite format 3', 'PK'). */
  head: Uint8Array;
  /** Entry paths of a .zip (all) or .tar/.tgz (as far as read), else null. */
  entries: string[] | null;
}

/** One way to import a file, shown under Data > Import (see CheckinTypeClientPlugin.importers). */
export interface PluginImporter {
  /** Unique within the plugin, e.g. 'lastfm'. */
  id: string;
  /** e.g. 'Last.fm history'. */
  title: string;
  /** Terms the Data page search matches: the source, file types (csv, zip), file names. */
  keywords?: string[];
  /** The import section: upload, preview, confirm, result. */
  component: AnyComponent<PluginImporterProps>;
  /** File types, as for an <input accept>, e.g. '.csv,text/csv'. */
  accept: string;
  /** One line for Data's "what can I import" table: which file, from where. */
  formats: string;
  /**
   * True when a dropped file is one this importer reads. Look at content,
   * not only the extension, so a CSV from another app isn't claimed.
   */
  detect: (file: FileSample) => boolean;
  /** Several dropped files go to one import (e.g. a folder of voice memos). */
  multiple?: boolean;
}

/** A Data Toy: a visualization or interactive piece made from the user's data. */
export interface PluginToy {
  /** Unique across all plugins, e.g. 'flights'. */
  id: string;
  title: string;
  /** One or two sentences for the gallery card. */
  description: string;
  /** Route of the toy's page, e.g. '/toys/flights'. */
  path: string;
  /** The page. It fills the window below the app header (no page padding). */
  page: AnyComponent<Record<string, never>>;
  /** CSS background for the gallery card (a gradient or colour). */
  cardBackground?: string;
  /** Icon for the gallery card. */
  icon?: AnyComponent<{ size?: number; className?: string }>;
  /**
   * Records everything the page loads, so the toy can be exported (the Export
   * button on its landing page). The copy runs the same page without a
   * server: its API requests are answered from the responses recorded here,
   * and media URLs passed through `toyAssetUrl()` (client toyExport/mode)
   * resolve to the files recorded here.
   */
  snapshot: (ctx: ToySnapshotContext) => Promise<void>;
  /**
   * What an export is: one HTML file that has everything in it ('file', the
   * default), or a ZIP of a folder to put on a web server ('folder'), for a
   * toy with a lot of media, or one that needs web workers.
   */
  exportAs?: 'file' | 'folder';
  /** Things to decide before a folder's exported; `snapshot` reads them with `ctx.choice(id)`. `on`: ticked to begin with. */
  exportChoices?: { id: string; label: string; hint?: string; on?: boolean }[];
  /**
   * The plugin's setting (a string, in `settingsKeys`) that holds code of the
   * user's own for the `<head>` of an exported folder's page, such as a
   * visitor counter's. Asked for when exporting; without this, it isn't.
   */
  exportHeadSetting?: string;
  /**
   * The data the toy is made from, so someone new can see what to bring in.
   * Shown on the toy when a Required need isn't met (with a drop zone), on
   * its gallery card, and on the Data page's importers and connections.
   * Live status comes from the server half's `toyNeeds[toyId]`.
   */
  needs?: ToyNeed[];
  /**
   * Pages of the toy, by their first path segment under `path`, that work
   * without its Required needs: say, for looking at other people's things.
   */
  openTo?: string[];
  /**
   * A page of the toy for anyone, signed in or not (say, one opened by a
   * link somebody shares). It stands on its own, without the app around it,
   * and must get everything it shows from public API routes.
   */
  publicPage?: { path: string; page: AnyComponent<Record<string, never>> };
  /** A section in Settings › Sharing, for a toy with sharing of its own. */
  sharingSection?: AnyComponent<Record<string, never>>;
}

/**
 * How much a need matters: the toy can't work without it (required), it's
 * noticeably better (better), it's at its fullest (best), or WhereWeWere
 * looks it up by itself (automatic: nothing to bring in).
 */
export type ToyNeedTier = 'required' | 'better' | 'best' | 'automatic';

/** One kind of data a toy is made from. */
export interface ToyNeed {
  /** Unique within the toy; the key of its status. */
  id: string;
  tier: ToyNeedTier;
  /** What it is, e.g. 'Google Flights searches'. */
  title: string;
  /** What it gives the toy, one sentence. */
  adds: string;
  /** Where to get it, e.g. 'Google Takeout › My Activity › Flights'. */
  howTo?: string;
  /**
   * Where it comes in, as Data page tabs: 'import:<pluginId>' (any of the
   * plugin's importers), 'import:<pluginId>/<importerId>', or
   * 'connection:<connectionId>'. Files dropped on the toy go to these
   * importers. Empty for automatic needs.
   */
  sources: string[];
}

/** A need's live status for the signed-in user. */
export interface ToyNeedStatus {
  /** Has enough of it (for required: at least the minimum). */
  met: boolean;
  /** What's there now, e.g. '1,204 searches since 2019' or 'Not connected'. */
  summary: string;
  /** For measurable needs: how far from the minimum and the ideal. */
  level?: { value: number; min: number; ideal: number; unit: string };
}

/** What a toy's `snapshot` records with (see PluginToy.snapshot). */
export interface ToySnapshotContext {
  /** GET /api/v1<path> as JSON, without recording it. Throws on failure. */
  get<T = unknown>(path: string): Promise<T>;
  /**
   * GET /api/v1<path> and record the response for the export (a failure is
   * recorded as a failure). Returns the body, after `transform`, or null.
   */
  json<T = unknown>(path: string, transform?: (body: T) => T): Promise<T | null>;
  /** Record `body` as the JSON answer to GET /api/v1<path>. */
  respond(path: string, body: unknown): void;
  /**
   * Embed the file at `url` (an image, audio, a texture), for the page to find
   * at `as` (by default the same). False when it couldn't be fetched.
   */
  asset(url: string, as?: string): Promise<boolean>;
  /** Serve `url` with the file embedded for `target`. */
  alias(url: string, target: string): void;
  /** Data for the page that no URL carries (read with toyExportExtra(key)). */
  extra(key: string, value: unknown): void;
  /** Whether one of the toy's `exportChoices` was ticked. */
  choice(id: string): boolean;
  /** A picture of the toy (PNG, 1200 × 630), for where a link to a folder's page is shown. */
  picture(png: { arrayBuffer(): Promise<ArrayBuffer> }): void;
  /** What's happening, for the Export button. */
  progress(message: string): void;
}

/**
 * Pure-data part of a plugin, shared verbatim by the client and server
 * halves. Lives in `plugins/<name>/manifest.ts`.
 */
export interface CheckinTypeManifest {
  /**
   * Stable unique id, e.g. 'mood'. Used in routes, the timeline `type`
   * column, plugin_checkins.plugin_id, and plugin_settings.plugin_id.
   * Must be a safe SQL/URL identifier: /^[a-z][a-z0-9_]*$/.
   */
  id: string;
  /** Plugin version string (semver). */
  version: string;
  /** The shape of the data stored with each check-in (required). */
  fields: PluginField[];
  /** All text strings associated with the check-in type (required). */
  strings: CheckinTypeStrings;
  /**
   * False for types that never appear in the unified timeline (Home feed,
   * filters, 3D lanes), e.g. planned calendar events. Such a custom-storage
   * type needs no buildTimelineSelect/buildTimelineWhere. Default true.
   */
  timeline?: boolean;
  /**
   * URL query params this plugin contributes to Home timeline filters
   * (names only, e.g. ['mood', 'activity']). The server scopes these into
   * the plugin's timeline WHERE; the framework keeps plugins' params
   * mutually exclusive with every other type's params, matching the
   * existing type-filter behavior.
   */
  filterParams?: string[];
  /**
   * Start-over (danger zone) options for this plugin.
   */
  /**
   * Notification triggers this plugin offers. Declaring this gives the
   * plugin a section (with an on/off toggle) in Settings > Notifications;
   * the server half implements them in `server.notifications`.
   */
  notifications?: { triggers: PluginNotificationTrigger[] };

  startOver?: {
    /**
     * Label override for the plugin's data-deletion checkbox (default:
     * `All <title> <plural>`). Use it when the deletion covers more than
     * the check-ins themselves, e.g. "All Media data (check-ins, items &
     * lists)".
     */
    deleteLabel?: string;
    /**
     * When present, the danger zone renders an extra checkbox for this
     * plugin backed by the server's `deleteAllData` hook, which wipes
     * *all* data the plugin owns — including shared/reference data (e.g.
     * the venues catalog) that check-in deletion keeps. Selecting it
     * always also deletes the plugin's check-ins (the hook may reference
     * rows owned by check-ins).
     */
    allData?: { label: string; description?: string };
  };
}

/** Server-side view of a registered plugin: manifest + server half. */
export interface CheckinTypeServer extends CheckinTypeManifest {
  server: CheckinTypeServerPlugin;
}

/** Client-side view of a registered plugin: manifest + client half. */
export interface CheckinTypeClient extends CheckinTypeManifest {
  client: CheckinTypeClientPlugin;
}

/** Full plugin (manifest + both halves), for documentation and tests. */
export interface CheckinTypePlugin extends CheckinTypeManifest {
  server: CheckinTypeServerPlugin;
  client: CheckinTypeClientPlugin;
}

/** Validates plugin id shape. Exported so both registries enforce it. */
export const PLUGIN_ID_PATTERN = /^[a-z][a-z0-9_]*$/;

export function isValidPluginId(id: string): boolean {
  return PLUGIN_ID_PATTERN.test(id);
}
