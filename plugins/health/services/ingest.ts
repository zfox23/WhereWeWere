/**
 * Health plugin — payload parsing (pure; no database).
 *
 * Turns one Life Dashboard webhook body (Health Connect data from the phone)
 * into the row sets the store writes. The payload format is documented in the
 * Life Dashboard repo (docs/webhook.md); the parts this plugin relies on:
 *
 * - Every timestamp is UTC ISO 8601; `date` fields are the phone's local day.
 * - `daily_totals`: per-day totals Health Connect computed itself.
 * - A series key (e.g. `heart_rate`) holds either raw records or, when the app
 *   buckets that type, objects with `bucket_start` (never both).
 * - Records carry Health Connect's `uuid`; multi-sample records send one
 *   object per sample with `<record uuid>#<epoch ms>`.
 * - `deleted_records` names records deleted in Health Connect.
 */

/** Payload keys stored as single measurements, with the field holding the value. */
export const MEASUREMENT_FIELDS: Record<string, string> = {
  steps: 'count',
  distance: 'meters',
  active_calories: 'calories',
  total_calories: 'calories',
  floors_climbed: 'floors',
  elevation_gained: 'meters',
  heart_rate: 'bpm',
  resting_heart_rate: 'bpm',
  heart_rate_variability: 'heart_rate_variability_millis',
  oxygen_saturation: 'percentage',
  respiratory_rate: 'rate',
  speed: 'meters_per_second',
  power: 'watts',
  steps_cadence: 'steps_per_minute',
  cycling_pedaling_cadence: 'rpm',
  weight: 'kilograms',
  height: 'meters',
  body_fat: 'percentage',
  lean_body_mass: 'kilograms',
  bone_mass: 'kilograms',
  body_water_mass: 'kilograms',
  basal_metabolic_rate: 'kilocalories_per_day',
  vo2_max: 'vo2_ml_per_min_per_kg',
  body_temperature: 'celsius',
  blood_pressure: 'systolic',
  blood_glucose: 'mmol_per_liter',
  skin_temperature: 'delta_celsius',
};

/** Keys whose records are workouts. */
export const WORKOUT_KEY = 'exercise';

/** Assigns an IANA timezone to a moment, given the zone offset its source wrote (if any). */
export type ZoneResolver = (atMs: number, zoneOffset: string | null) => string;

export interface DailyTotalRow {
  date: string;
  steps: number | null;
  distance_m: number | null;
  active_kcal: number | null;
  total_kcal: number | null;
  floors: number | null;
  elevation_m: number | null;
}

export interface BucketRow {
  metric: string;
  bucket_start: string;
  bucket_end: string;
  avg: number | null;
  min: number | null;
  max: number | null;
  total: number | null;
  sample_count: number;
  sources: string[];
  /** True: the bucket holds the whole window and replaces a stored one. */
  complete: boolean;
  timezone: string;
}

export interface MeasurementRow {
  type: string;
  record_uuid: string;
  start_at: string;
  end_at: string | null;
  value: number | null;
  data: Record<string, unknown>;
  source: string | null;
  timezone: string;
  last_modified: string | null;
}

export interface WorkoutRow {
  record_uuid: string;
  exercise_type: string | null;
  name: string | null;
  title: string | null;
  started_at: string;
  ended_at: string;
  timezone: string;
  duration_s: number | null;
  kcal: number | null;
  meters: number | null;
  source: string | null;
  data: Record<string, unknown>;
  last_modified: string | null;
}

export interface DeletedRecord {
  type: string;
  uuid: string;
}

export interface ParsedPayload {
  isTest: boolean;
  sequence: number | null;
  /** When the app built the payload (orders running daily totals). */
  payloadAt: string | null;
  dailyTotals: DailyTotalRow[];
  buckets: BucketRow[];
  measurements: MeasurementRow[];
  workouts: WorkoutRow[];
  deleted: DeletedRecord[];
  /** Every record array in the payload, for the health bus (e.g. 'sleep'). */
  records: Record<string, Record<string, unknown>[]>;
  /** Entries that could not be read, per payload key. */
  skipped: Record<string, number>;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/** An ISO timestamp normalized through Date, or null when unparseable. */
export function isoTime(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/** The zone offset the source wrote for a record, from its metadata. */
function zoneOffsetOf(record: Obj): string | null {
  const meta = isObj(record.metadata) ? record.metadata : null;
  if (!meta) return null;
  return str(meta.zone_offset) ?? str(meta.start_zone_offset) ?? str(meta.end_zone_offset);
}

function lastModifiedOf(record: Obj): string | null {
  const meta = isObj(record.metadata) ? record.metadata : null;
  return meta ? isoTime(meta.last_modified) : null;
}

/** The record without its envelope (ids, times, metadata): what's left is the measurement. */
function recordData(record: Obj): Obj {
  const out: Obj = {};
  for (const [key, value] of Object.entries(record)) {
    if (['uuid', 'source', 'time', 'start_time', 'end_time', 'metadata'].includes(key)) continue;
    out[key] = value;
  }
  const meta = isObj(record.metadata) ? record.metadata : null;
  if (meta && isObj(meta.device)) out.device = meta.device;
  if (meta && typeof meta.recording_method === 'string') out.recording_method = meta.recording_method;
  return out;
}

function bump(skipped: Record<string, number>, key: string): void {
  skipped[key] = (skipped[key] ?? 0) + 1;
}

/**
 * Combine two buckets of the same window. `b` is the newer one: when it is
 * complete it replaces `a`; otherwise it holds only the samples that changed,
 * so counts and totals add, min/max widen and the average is weighted.
 */
export function combineBuckets(a: BucketRow, b: BucketRow): BucketRow {
  if (b.complete) return b;
  const n = a.sample_count + b.sample_count;
  let avg: number | null;
  if (a.avg != null && b.avg != null) {
    avg = n > 0 ? (a.avg * a.sample_count + b.avg * b.sample_count) / n : b.avg;
  } else {
    avg = b.avg ?? a.avg;
  }
  const both = (x: number | null, y: number | null, pick: (p: number, q: number) => number) =>
    x == null ? y : y == null ? x : pick(x, y);
  return {
    ...b,
    avg,
    min: both(a.min, b.min, Math.min),
    max: both(a.max, b.max, Math.max),
    total: a.total == null && b.total == null ? null : (a.total ?? 0) + (b.total ?? 0),
    sample_count: n,
    sources: [...new Set([...a.sources, ...b.sources])],
    complete: a.complete,
  };
}

function parseBucket(metric: string, item: Obj, zoneFor: ZoneResolver): BucketRow | null {
  const start = isoTime(item.bucket_start);
  const end = isoTime(item.bucket_end);
  if (!start || !end) return null;
  const sources = Array.isArray(item.sources) ? item.sources.filter((s): s is string => typeof s === 'string') : [];
  return {
    metric,
    bucket_start: start,
    bucket_end: end,
    avg: num(item.avg),
    min: num(item.min),
    max: num(item.max),
    total: num(item.total),
    sample_count: Math.max(0, Math.round(num(item.sample_count) ?? 0)),
    sources,
    complete: item.complete === true,
    timezone: zoneFor(Date.parse(start), null),
  };
}

function parseMeasurement(type: string, item: Obj, zoneFor: ZoneResolver): MeasurementRow | null {
  const uuid = str(item.uuid);
  const start = isoTime(item.time) ?? isoTime(item.start_time);
  if (!uuid || !start) return null;
  const field = MEASUREMENT_FIELDS[type];
  return {
    type,
    record_uuid: uuid,
    start_at: start,
    end_at: isoTime(item.end_time),
    value: field ? num(item[field]) : null,
    data: recordData(item),
    source: str(item.source),
    timezone: zoneFor(Date.parse(start), zoneOffsetOf(item)),
    last_modified: lastModifiedOf(item),
  };
}

function parseWorkout(item: Obj, zoneFor: ZoneResolver): WorkoutRow | null {
  const uuid = str(item.uuid);
  const start = isoTime(item.start_time);
  const end = isoTime(item.end_time);
  if (!uuid || !start || !end || Date.parse(end) < Date.parse(start)) return null;
  const data: Obj = {};
  for (const key of ['segments', 'laps', 'notes']) {
    if (item[key] != null) data[key] = item[key];
  }
  const rest = recordData(item);
  if (rest.device) data.device = rest.device;
  if (rest.recording_method) data.recording_method = rest.recording_method;
  const duration = num(item.duration_seconds);
  return {
    record_uuid: uuid,
    exercise_type: item.type == null ? null : String(item.type),
    name: str(item.name),
    title: str(item.title),
    started_at: start,
    ended_at: end,
    timezone: zoneFor(Date.parse(start), zoneOffsetOf(item)),
    duration_s: duration == null ? Math.round((Date.parse(end) - Date.parse(start)) / 1000) : Math.round(duration),
    kcal: num(item.kcal),
    meters: num(item.meters),
    source: str(item.source),
    data,
    last_modified: lastModifiedOf(item),
  };
}

function parseDailyTotal(item: Obj): DailyTotalRow | null {
  const date = str(item.date);
  if (!date || !DATE_RE.test(date)) return null;
  const steps = num(item.steps);
  return {
    date,
    steps: steps == null ? null : Math.round(steps),
    distance_m: num(item.distance_meters),
    active_kcal: num(item.active_calories),
    total_kcal: num(item.total_calories),
    floors: num(item.floors_climbed),
    elevation_m: num(item.elevation_gained_meters),
  };
}

/** Keep the newest copy of each key (by last_modified, else the later one). */
function newestBy<T extends { last_modified: string | null }>(rows: T[], key: (row: T) => string): T[] {
  const byKey = new Map<string, T>();
  for (const row of rows) {
    const k = key(row);
    const held = byKey.get(k);
    if (!held || !held.last_modified || !row.last_modified || row.last_modified >= held.last_modified) {
      byKey.set(k, row);
    }
  }
  return [...byKey.values()];
}

/** Parse one webhook body. Never throws on bad entries: they are counted in `skipped`. */
export function parsePayload(body: unknown, zoneFor: ZoneResolver): ParsedPayload {
  const out: ParsedPayload = {
    isTest: false,
    sequence: null,
    payloadAt: null,
    dailyTotals: [],
    buckets: [],
    measurements: [],
    workouts: [],
    deleted: [],
    records: {},
    skipped: {},
  };
  if (!isObj(body)) return out;
  out.isTest = body.test === true;
  const seq = num(body.sequence);
  out.sequence = seq == null ? null : Math.round(seq);
  out.payloadAt = isoTime(body.timestamp);
  if (out.isTest) return out;

  if (Array.isArray(body.daily_totals)) {
    for (const item of body.daily_totals) {
      const row = isObj(item) ? parseDailyTotal(item) : null;
      if (row) out.dailyTotals.push(row);
      else bump(out.skipped, 'daily_totals');
    }
  }

  if (Array.isArray(body.deleted_records)) {
    for (const item of body.deleted_records) {
      const type = isObj(item) ? str(item.type) : null;
      const uuid = isObj(item) ? str(item.uuid) : null;
      if (type && uuid) out.deleted.push({ type, uuid });
      else bump(out.skipped, 'deleted_records');
    }
  }

  const buckets = new Map<string, BucketRow>();
  const measurements: MeasurementRow[] = [];
  const workouts: WorkoutRow[] = [];

  for (const [key, value] of Object.entries(body)) {
    if (key === 'daily_totals' || key === 'deleted_records' || key.startsWith('_')) continue;
    if (!Array.isArray(value)) continue;
    const items = value.filter(isObj);
    if (items.length < value.length) out.skipped[key] = value.length - items.length;
    if (items.length === 0) continue;

    if (items.some((item) => 'bucket_start' in item)) {
      for (const item of items) {
        const row = parseBucket(key, item, zoneFor);
        if (!row) { bump(out.skipped, key); continue; }
        const k = `${row.metric}|${row.bucket_start}`;
        const held = buckets.get(k);
        buckets.set(k, held ? combineBuckets(held, row) : row);
      }
      continue;
    }

    out.records[key] = items;
    if (key === WORKOUT_KEY) {
      for (const item of items) {
        const row = parseWorkout(item, zoneFor);
        if (row) workouts.push(row);
        else bump(out.skipped, key);
      }
    } else if (key in MEASUREMENT_FIELDS) {
      for (const item of items) {
        const row = parseMeasurement(key, item, zoneFor);
        if (row) measurements.push(row);
        else bump(out.skipped, key);
      }
    }
  }

  out.buckets = [...buckets.values()];
  out.measurements = newestBy(measurements, (r) => `${r.type}|${r.record_uuid}`);
  out.workouts = newestBy(workouts, (r) => r.record_uuid);
  return out;
}

/** How many of each kind a payload carried (for the settings status line). */
export function payloadCounts(parsed: ParsedPayload): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of parsed.buckets) counts[row.metric] = (counts[row.metric] ?? 0) + 1;
  for (const row of parsed.measurements) counts[row.type] = (counts[row.type] ?? 0) + 1;
  if (parsed.workouts.length) counts.exercise = parsed.workouts.length;
  for (const [key, rows] of Object.entries(parsed.records)) {
    if (!(key in counts)) counts[key] = rows.length;
  }
  if (parsed.dailyTotals.length) counts.daily_totals = parsed.dailyTotals.length;
  if (parsed.deleted.length) counts.deleted = parsed.deleted.length;
  return counts;
}
