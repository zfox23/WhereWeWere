/**
 * Google Timeline import — the stateful part: the staged upload, reading it
 * (streamed, so a multi-gigabyte Records.json never sits in memory whole),
 * and the two background jobs.
 *
 *   google-timeline-scan    read the staged export, plan, and return the
 *                           preview (what's in it, the visits offered as
 *                           check-ins) as the job's result
 *   google-timeline-import  merge the history in, check in at the chosen
 *                           visits, optionally keep the export as a note
 *
 * The upload is staged under <DATA_DIR>/<user>/imports/google-timeline/ (one
 * at a time per user) so a large export is uploaded once; the scan's plan is
 * kept in memory for the import, which re-reads the file if the server
 * restarted in between. Staged files go once imported or discarded, and
 * after a day at the latest.
 */

import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import * as unzipper from 'unzipper';
import { isValidTimeZone, localDateInZone } from 'wwp-shared';
import type { PluginJobContext } from 'wwp-shared';
import { config } from '../../../server/src/config';
import { query } from '../../../server/src/db';
import { currentUserId } from '../../../server/src/auth/context';
import { jsonArrayItems, type JsonStreamStats } from '../../../server/src/services/jsonStream';
import { sha256File } from '../../notes/services/audioFiles';
import { attachFileToNote, deleteStoredNoteFile } from '../../notes/services/noteFiles';
import { withTransaction } from '../../notes/services/notesRepo';
import { getVenueTimezone } from './geoTimezone';
import { findBestVenueMatch, findOrReuseVenue } from './venueMerge';
import {
  TIMELINE_ARRAY_KEYS,
  TimelineCollector,
  isHomeOrWork,
  planVisitCheckins,
  thinPoints,
  uniqueVisits,
  zoneChanges,
  type ExistingCheckin,
  type ThinnedPoints,
  type TimelineFormat,
  type TimelineVisit,
  type VenueMatch,
  type VisitPlan,
  type VisitRow,
} from './googleTimeline';
import { historyCountBetween, historyRows, insertHistoryRows, type HistoryRow } from './locationHistory';

export const SCAN_JOB = 'google-timeline-scan';
export const IMPORT_JOB = 'google-timeline-import';

/** Uploads are capped by the bundled nginx's request limit. */
export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
/** Staged uploads older than this are removed. */
const STAGE_TTL_MS = 24 * 60 * 60_000;
/** A scan's plan is kept this long for the import. */
const PLAN_TTL_MS = 2 * 60 * 60_000;
/** More raw points than this is not a Timeline export we can hold. */
const MAX_RAW_POINTS = 30_000_000;

export class ImportInputError extends Error {}

// --- Staging ------------------------------------------------------------------

export interface StagedUpload {
  id: string;
  filename: string;
  bytes: number;
  created_at: string;
}

function stageDir(userId: string): string {
  return path.join(config.dataDir, userId, 'imports', 'google-timeline');
}

const UPLOAD_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Move a received file into the user's staging folder (replacing any earlier one). */
export async function stageUpload(userId: string, file: { path: string; originalname: string; size: number }): Promise<StagedUpload> {
  await discardAllStaged(userId);
  const dir = stageDir(userId);
  await fs.promises.mkdir(dir, { recursive: true });
  const meta: StagedUpload = { id: randomUUID(), filename: file.originalname.slice(0, 255), bytes: file.size, created_at: new Date().toISOString() };
  const dest = path.join(dir, meta.id);
  try {
    await fs.promises.rename(file.path, dest);
  } catch {
    // A different filesystem: copy instead.
    await fs.promises.copyFile(file.path, dest);
    await fs.promises.unlink(file.path).catch(() => {});
  }
  await fs.promises.writeFile(`${dest}.json`, JSON.stringify(meta));
  return meta;
}

export async function loadStaged(userId: string, id: unknown): Promise<{ meta: StagedUpload; path: string } | null> {
  if (typeof id !== 'string' || !UPLOAD_ID_RE.test(id)) return null;
  const file = path.join(stageDir(userId), id);
  try {
    const meta = JSON.parse(await fs.promises.readFile(`${file}.json`, 'utf8')) as StagedUpload;
    await fs.promises.access(file);
    return { meta, path: file };
  } catch {
    return null;
  }
}

export async function discardStaged(userId: string, id: string): Promise<void> {
  if (!UPLOAD_ID_RE.test(id)) return;
  const file = path.join(stageDir(userId), id);
  await fs.promises.rm(file, { force: true });
  await fs.promises.rm(`${file}.json`, { force: true });
  const cached = plans.get(userId);
  if (cached?.uploadId === id) plans.delete(userId);
}

async function discardAllStaged(userId: string): Promise<void> {
  await fs.promises.rm(stageDir(userId), { recursive: true, force: true });
  plans.delete(userId);
}

/** Remove every user's staged uploads older than a day (server start). */
export async function cleanupStaleStages(now = Date.now()): Promise<void> {
  let users: string[];
  try {
    users = await fs.promises.readdir(config.dataDir);
  } catch {
    return;
  }
  for (const user of users) {
    const dir = path.join(config.dataDir, user, 'imports', 'google-timeline');
    let names: string[];
    try {
      names = await fs.promises.readdir(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      const full = path.join(dir, name);
      try {
        const stat = await fs.promises.stat(full);
        if (now - stat.mtimeMs > STAGE_TTL_MS) await fs.promises.rm(full, { force: true });
      } catch {
        /* gone already */
      }
    }
  }
}

// --- Reading an export -----------------------------------------------------------

export interface ExportRead {
  collector: TimelineCollector;
  /** Files read for location data (path inside the archive, uncompressed size). */
  files: { path: string; bytes: number }[];
  /** Other files in the archive (not read). */
  otherFiles: string[];
  invalidItems: number;
  /** The newest file date in the archive (or the date in a takeout-YYYYMMDD name). */
  exportDate: string | null;
}

/** Does this archive path hold location data worth reading? */
export function isTimelineJsonPath(p: string): boolean {
  if (!/\.json$/i.test(p)) return false;
  const name = p.split('/').pop() ?? p;
  if (/^(settings|timeline edits)\.json$/i.test(name)) return false;
  return /(location[ _-]?history|timeline|semantic|records\.json$)/i.test(p);
}

function exportDateFromName(filename: string): string | null {
  const m = /takeout-(\d{4})(\d{2})(\d{2})T/i.exec(filename);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

type Progress = (p: Record<string, unknown>) => Promise<void>;

/** A stream wrapper counting bytes for progress. */
async function* counted(stream: NodeJS.ReadableStream, onBytes: (n: number) => void): AsyncGenerator<Buffer> {
  for await (const chunk of stream as AsyncIterable<Buffer>) {
    onBytes(chunk.length);
    yield chunk;
  }
}

export async function readExport(
  filePath: string,
  filename: string,
  opts: { progress?: Progress; isCancelled?: () => boolean; now?: number } = {},
): Promise<ExportRead> {
  const collector = new TimelineCollector(opts.now);
  const stats: JsonStreamStats = { invalid: 0 };
  const files: { path: string; bytes: number }[] = [];
  const otherFiles: string[] = [];
  let exportDate = exportDateFromName(filename);

  type Source = { path: string; bytes: number; open: () => NodeJS.ReadableStream };
  const sources: Source[] = [];
  if (/\.json$/i.test(filename)) {
    const { size } = await fs.promises.stat(filePath);
    sources.push({ path: filename, bytes: size, open: () => fs.createReadStream(filePath) });
  } else {
    let directory: unzipper.CentralDirectory;
    try {
      directory = await unzipper.Open.file(filePath);
    } catch {
      throw new ImportInputError('That file isn’t a readable .zip archive');
    }
    let newest = 0;
    for (const file of directory.files) {
      if (file.type !== 'File') continue;
      const p = file.path.replace(/\\/g, '/');
      const name = p.split('/').pop() ?? p;
      if (p.startsWith('__MACOSX/') || p.includes('/__MACOSX/') || name.startsWith('._') || name === '.DS_Store') continue;
      const mtime = file.lastModifiedDateTime instanceof Date ? file.lastModifiedDateTime.getTime() : NaN;
      if (Number.isFinite(mtime) && mtime > newest) newest = mtime;
      if (isTimelineJsonPath(p)) sources.push({ path: p, bytes: file.uncompressedSize, open: () => file.stream() });
      else otherFiles.push(p);
    }
    if (!exportDate && newest > 0) exportDate = new Date(newest).toISOString().slice(0, 10);
  }
  if (sources.length === 0) {
    throw new ImportInputError(
      'This doesn’t look like a Google Timeline export (no Records.json, Semantic Location History, Timeline.json or location-history.json in it)',
    );
  }
  // A fixed order, so a re-read plans the same rows.
  sources.sort((a, b) => a.path.localeCompare(b.path));

  const total = sources.reduce((sum, s) => sum + s.bytes, 0);
  let done = 0;
  let lastReport = 0;
  for (const source of sources) {
    files.push({ path: source.path, bytes: source.bytes });
    const stream = counted(source.open(), (n) => {
      done += n;
    });
    for await (const { key, value } of jsonArrayItems(stream, TIMELINE_ARRAY_KEYS, stats)) {
      collector.add(key, value, source.path);
      if (collector.points.length > MAX_RAW_POINTS) {
        throw new ImportInputError(`This export has more than ${MAX_RAW_POINTS.toLocaleString()} location points, more than one import can take`);
      }
      if (opts.isCancelled?.()) throw new Error('cancelled');
      const now = Date.now();
      if (opts.progress && now - lastReport > 1000) {
        lastReport = now;
        await opts.progress({ phase: 'reading', file: source.path, bytes_read: done, bytes_total: total, message: `Reading ${source.path}` });
      }
    }
  }
  if (collector.points.length === 0 && collector.visits.length === 0) {
    throw new ImportInputError('This Google Timeline export has no locations in it');
  }
  return { collector, files, otherFiles, invalidItems: stats.invalid, exportDate };
}

// --- Planning ---------------------------------------------------------------------

export interface TimelinePlan {
  uploadId: string;
  read: Omit<ExportRead, 'collector'> & {
    formats: TimelineFormat[];
    rawPoints: number;
    inaccurate: number;
    unusable: number;
    untimedWaypoints: number;
    trips: Record<string, number>;
    first: number | null;
    last: number | null;
  };
  points: ThinnedPoints;
  zones: (string | null)[];
  visits: TimelineVisit[];
  visitPlan: VisitPlan;
  zoneOf: (lat: number, lng: number) => string | null;
}

/** IANA zone for a coordinate, cached at ~1 km. */
export function makeZoneLookup(): (lat: number, lng: number) => string | null {
  const cache = new Map<string, string | null>();
  return (lat, lng) => {
    const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    let zone = cache.get(key);
    if (zone === undefined) {
      zone = getVenueTimezone(lat, lng);
      cache.set(key, zone);
    }
    return zone;
  };
}

async function existingCheckins(userId: string, from: number, to: number): Promise<ExistingCheckin[]> {
  const result = await query(
    `SELECT c.checked_in_at, c.venue_id, v.latitude, v.longitude
     FROM checkins c JOIN venues v ON v.id = c.venue_id
     WHERE c.user_id = $1 AND c.checked_in_at BETWEEN $2 AND $3`,
    [userId, new Date(from).toISOString(), new Date(to).toISOString()],
  );
  return result.rows.map((r: any) => ({
    t: new Date(r.checked_in_at).getTime(),
    venueId: r.venue_id,
    lat: Number(r.latitude),
    lng: Number(r.longitude),
  }));
}

/** Existing venues for the visits that could become check-ins (one lookup per place). */
async function matchVenues(visits: TimelineVisit[], progress?: Progress, isCancelled?: () => boolean): Promise<Map<string, VenueMatch | null>> {
  const out = new Map<string, VenueMatch | null>();
  const todo = visits.filter((v) => !isHomeOrWork(v.semanticType) && (v.name || v.placeId));
  let n = 0;
  for (const v of todo) {
    const key = venueKey(v);
    if (out.has(key)) continue;
    if (isCancelled?.()) throw new Error('cancelled');
    let match: VenueMatch | null = null;
    if (v.name) {
      const found = await findBestVenueMatch({ name: v.name, latitude: v.lat, longitude: v.lng, google_place_id: v.placeId });
      if (found) match = { id: found.id, name: found.name };
    } else if (v.placeId) {
      const found = await query('SELECT id, name FROM venues WHERE google_place_id = $1 ORDER BY created_at LIMIT 1', [v.placeId]);
      if (found.rows[0]) match = { id: found.rows[0].id, name: found.rows[0].name };
    }
    out.set(key, match);
    if (progress && ++n % 50 === 0) await progress({ phase: 'matching', done: n, total: todo.length, message: 'Matching places to venues' });
  }
  return out;
}

function venueKey(v: TimelineVisit): string {
  return v.placeId ? `id:${v.placeId}` : `name:${v.name}|${v.lat.toFixed(4)},${v.lng.toFixed(4)}`;
}

export async function buildPlan(
  userId: string,
  staged: { meta: StagedUpload; path: string },
  opts: { progress?: Progress; isCancelled?: () => boolean } = {},
): Promise<TimelinePlan> {
  const read = await readExport(staged.path, staged.meta.filename, opts);
  const c = read.collector;
  await opts.progress?.({ phase: 'thinning', message: 'Thinning location points' });
  const points = thinPoints(c.points);
  const zoneOf = makeZoneLookup();
  const zones = zoneChanges(points, zoneOf);
  const visits = uniqueVisits(c.visits);
  const first = Number.isFinite(c.first) ? c.first : null;
  const last = Number.isFinite(c.last) ? c.last : null;
  const venues = await matchVenues(visits, opts.progress, opts.isCancelled);
  const existing = first !== null && last !== null ? await existingCheckins(userId, first - 3_600_000, last + 3_600_000) : [];
  const visitPlan = planVisitCheckins({
    visits,
    venueFor: (v) => venues.get(venueKey(v)) ?? null,
    existing,
    zoneOf,
    localDate: (ms, zone) => localDateInZone(ms, zone),
  });
  const { collector: _c, ...rest } = read;
  return {
    uploadId: staged.meta.id,
    read: {
      ...rest,
      formats: [...c.formats].sort(),
      rawPoints: c.points.length + c.inaccurate,
      inaccurate: c.inaccurate,
      unusable: c.unusable,
      untimedWaypoints: c.untimedWaypoints,
      trips: Object.fromEntries([...c.trips.entries()].sort((a, b) => b[1] - a[1])),
      first,
      last,
    },
    points,
    zones,
    visits,
    visitPlan,
    zoneOf,
  };
}

const plans = new Map<string, { uploadId: string; plan: TimelinePlan; at: number }>();

function cachedPlan(userId: string, uploadId: string): TimelinePlan | null {
  const hit = plans.get(userId);
  if (!hit || hit.uploadId !== uploadId || Date.now() - hit.at > PLAN_TTL_MS) return null;
  return hit.plan;
}

/** Forget cached plans (tests). */
export function clearPlanCache() {
  plans.clear();
}

// --- The preview -----------------------------------------------------------------

export interface TimelinePreview {
  upload: StagedUpload;
  formats: TimelineFormat[];
  files: { path: string; bytes: number }[];
  other_files: string[];
  export_date: string | null;
  first: string | null;
  last: string | null;
  raw_points: number;
  kept_points: number;
  inaccurate_points: number;
  unusable_items: number;
  visits: number;
  trips: Record<string, number>;
  /** History rows you already have in the export's date range (re-import: merged, duplicates skipped). */
  existing_history: number;
  visits_home_work: number;
  visits_unnamed: number;
  rows: VisitRow[];
  existing_archive_note_id: string | null;
}

async function previewOf(userId: string, staged: { meta: StagedUpload; path: string }, plan: TimelinePlan): Promise<TimelinePreview> {
  const r = plan.read;
  const sha256 = await sha256File(staged.path);
  const [existingHistory, archive] = await Promise.all([
    r.first !== null && r.last !== null ? historyCountBetween(userId, r.first, r.last) : Promise.resolve(0),
    query('SELECT note_id FROM note_files WHERE user_id = $1 AND sha256 = $2 LIMIT 1', [userId, sha256]),
  ]);
  return {
    upload: staged.meta,
    formats: r.formats,
    files: r.files,
    other_files: r.otherFiles,
    export_date: r.exportDate,
    first: r.first !== null ? new Date(r.first).toISOString() : null,
    last: r.last !== null ? new Date(r.last).toISOString() : null,
    raw_points: r.rawPoints,
    kept_points: plan.points.length,
    inaccurate_points: r.inaccurate,
    unusable_items: r.unusable + r.invalidItems,
    visits: plan.visits.length,
    trips: r.trips,
    existing_history: existingHistory,
    visits_home_work: plan.visitPlan.homeWork,
    visits_unnamed: plan.visitPlan.unnamed,
    rows: plan.visitPlan.rows.map((p) => p.row),
    existing_archive_note_id: (archive.rows[0]?.note_id as string | undefined) ?? null,
  };
}

// --- Jobs ------------------------------------------------------------------------------

function cancelCheck(ctx: PluginJobContext) {
  return () => ctx.isCancelled();
}

async function scanHandler(ctx: PluginJobContext): Promise<TimelinePreview> {
  const userId = currentUserId();
  const staged = await loadStaged(userId, ctx.params.upload_id);
  if (!staged) throw new Error('That upload is gone; upload the export again');
  const plan = await buildPlan(userId, staged, { progress: ctx.updateProgress, isCancelled: cancelCheck(ctx) });
  plans.set(userId, { uploadId: staged.meta.id, plan, at: Date.now() });
  return previewOf(userId, staged, plan);
}

export interface TimelineImportResult {
  history_points_added: number;
  history_visits_added: number;
  history_already_there: number;
  checkins_imported: number;
  checkins_skipped: number;
  venues_created: number;
  archive_note_id: string | null;
}

/** Street part of a Google address ("24-34 28th St, Queens, NY ..." -> "24-34 28th St"), when it has one. */
export function streetOf(address: string | null): string | null {
  const first = address?.split(',')[0]?.trim();
  return first && /^\d/.test(first) ? first.slice(0, 500) : null;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

function formatBytes(n: number): string {
  if (n >= 1024 * 1024 * 1024) return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

const TRIP_LABEL: Record<string, string> = {
  WALKING: 'walking',
  RUNNING: 'running',
  CYCLING: 'cycling',
  IN_PASSENGER_VEHICLE: 'driving',
  IN_VEHICLE: 'in a vehicle',
  IN_BUS: 'bus',
  IN_SUBWAY: 'subway',
  IN_TRAIN: 'train',
  IN_TRAM: 'tram',
  IN_FERRY: 'ferry',
  FLYING: 'flying',
  MOTORCYCLING: 'motorcycling',
  SAILING: 'sailing',
  SKIING: 'skiing',
};

/** The archive note's body: what the export held, and what was and wasn't imported. */
export function timelineArchiveNoteBody(input: {
  filename: string;
  bytes: number;
  plan: Pick<TimelinePlan['read'], 'files' | 'otherFiles' | 'formats' | 'rawPoints' | 'inaccurate' | 'trips' | 'untimedWaypoints' | 'first' | 'last'>;
  keptPoints: number;
  visits: number;
  pointsAdded: number;
  visitsAdded: number;
  checkins: number;
  visitsNotCheckedIn: number;
  homeWork: number;
  unnamed: number;
  timezone: string;
}): string {
  const p = input.plan;
  const day = (ms: number | null) => (ms === null ? '?' : localDateInZone(ms, input.timezone));
  const formatNames: Record<TimelineFormat, string> = {
    'takeout-records': 'raw locations (Records.json)',
    'takeout-semantic': 'Semantic Location History',
    'device-android': 'on-device Timeline (Android)',
    'device-ios': 'on-device Timeline (iOS)',
  };
  const lines: string[] = [];
  lines.push(
    `Google Timeline export **${input.filename}** (${formatBytes(input.bytes)}), kept here as it was uploaded. ` +
      `It covers ${day(p.first)} to ${day(p.last)}: ${p.formats.map((f) => formatNames[f]).join(', ')}.`,
  );
  lines.push('');
  lines.push('**Imported**');
  lines.push('');
  lines.push(
    `- Location history: ${plural(input.pointsAdded, 'point')} and ${plural(input.visitsAdded, 'visit')} new ` +
      `(of ${plural(input.keptPoints, 'point')} and ${plural(input.visits, 'visit')} kept from the export). ` +
      'Used to work out when you were with people who share with you, and for time zones; not shown as check-ins.',
  );
  lines.push(`- ${plural(input.checkins, 'place visit')} as location check-ins.`);
  lines.push('');
  lines.push('**Not imported**');
  lines.push('');
  if (input.visitsNotCheckedIn > 0) lines.push(`- ${plural(input.visitsNotCheckedIn, 'named place visit')} not chosen as check-ins.`);
  if (input.homeWork > 0) lines.push(`- ${plural(input.homeWork, 'visit')} at Home or Work (in the history only).`);
  if (input.unnamed > 0) lines.push(`- ${plural(input.unnamed, 'visit')} without a place name (in the history only).`);
  const trips = Object.entries(p.trips);
  if (trips.length > 0) {
    const total = trips.reduce((s, [, n]) => s + n, 0);
    const parts = trips.map(([mode, n]) => `${n.toLocaleString('en-US')} ${TRIP_LABEL[mode] ?? mode.toLowerCase().replace(/_/g, ' ')}`);
    lines.push(`- ${plural(total, 'trip')} (${parts.join(', ')}): their modes, distances, routes and transit lines. Only their timed positions went into the history.`);
  }
  const thinned = p.rawPoints - p.inaccurate - input.keptPoints;
  if (p.inaccurate > 0) lines.push(`- ${plural(p.inaccurate, 'raw point')} less accurate than 500 m.`);
  if (thinned > 0) lines.push(`- ${plural(thinned, 'raw point')} thinned out (within 5 minutes and 200 m of the one before).`);
  if (p.untimedWaypoints > 0) lines.push(`- ${plural(p.untimedWaypoints, 'route waypoint')} without times.`);
  const other = p.otherFiles.map((f) => f.split('/').pop() ?? f);
  if (other.length > 0) lines.push(`- Other files: ${other.slice(0, 20).join(', ')}${other.length > 20 ? `, and ${other.length - 20} more` : ''}.`);
  return lines.join('\n');
}

async function importHandler(ctx: PluginJobContext): Promise<TimelineImportResult> {
  const userId = currentUserId();
  const staged = await loadStaged(userId, ctx.params.upload_id);
  if (!staged) throw new Error('That upload is gone; upload the export again');
  const selected = new Set(Array.isArray(ctx.params.selected) ? ctx.params.selected.map(Number).filter(Number.isInteger) : []);
  const keepArchive = ctx.params.keep_archive === true;
  const noteZone = typeof ctx.params.timezone === 'string' && isValidTimeZone(ctx.params.timezone) ? ctx.params.timezone : 'UTC';
  const isCancelled = cancelCheck(ctx);

  const plan =
    cachedPlan(userId, staged.meta.id) ?? (await buildPlan(userId, staged, { progress: ctx.updateProgress, isCancelled }));

  // 1. History: merged in batches (re-running skips what's there).
  const total = plan.points.length + plan.visits.length;
  let pointsAdded = 0;
  let visitsAdded = 0;
  let done = 0;
  const STEP = 20_000;
  let chunk: HistoryRow[] = [];
  const flush = async () => {
    if (isCancelled()) throw new Error('cancelled');
    pointsAdded += await insertHistoryRows({ query }, userId, chunk.filter((r) => r.kind === 'point'));
    visitsAdded += await insertHistoryRows({ query }, userId, chunk.filter((r) => r.kind === 'visit'));
    done += chunk.length;
    chunk = [];
    await ctx.updateProgress({ phase: 'history', done, total, message: 'Saving location history' });
  };
  for (const row of historyRows(plan.points, plan.zones, plan.visits, plan.zoneOf)) {
    chunk.push(row);
    if (chunk.length >= STEP) await flush();
  }
  if (chunk.length > 0) await flush();

  // 2. Check-ins and the archive note, together.
  const chosen = plan.visitPlan.rows.filter((p) => selected.has(p.row.index) && p.row.duplicate === null);
  await ctx.updateProgress({ phase: 'checkins', message: 'Checking in at the chosen places' });
  let storedFileId: string | null = null;
  let out: { checkins: number; venuesCreated: number; archiveNoteId: string | null };
  try {
    out = await withTransaction(async (client) => {
      let checkins = 0;
      let venuesCreated = 0;
      for (const { row, visit } of chosen) {
        const venue = await findOrReuseVenue(
          {
            name: row.name,
            latitude: visit.lat,
            longitude: visit.lng,
            address: streetOf(visit.address),
            google_place_id: visit.placeId,
          },
          client,
        );
        if (venue.created) venuesCreated++;
        const inserted = await client.query(
          `INSERT INTO checkins (user_id, venue_id, checked_in_at, checkin_timezone)
           SELECT $1, $2, $3::timestamptz, $4
           WHERE NOT EXISTS (SELECT 1 FROM checkins WHERE user_id = $1 AND venue_id = $2 AND checked_in_at = $3::timestamptz)
           RETURNING id`,
          [userId, venue.id, row.checked_in_at, row.timezone],
        );
        checkins += inserted.rowCount ?? 0;
      }

      let archiveNoteId: string | null = null;
      if (keepArchive) {
        const now = Date.now();
        const note = await client.query(
          `INSERT INTO note_checkins (user_id, title, body, checked_in_at, checkin_timezone, source, source_filename)
           VALUES ($1, $2, $3, $4, $5, 'import', $6) RETURNING id`,
          [
            userId,
            `Google Timeline data export (${plan.read.exportDate ?? localDateInZone(now, noteZone)})`,
            timelineArchiveNoteBody({
              filename: staged.meta.filename,
              bytes: staged.meta.bytes,
              plan: plan.read,
              keptPoints: plan.points.length,
              visits: plan.visits.length,
              pointsAdded,
              visitsAdded,
              checkins,
              visitsNotCheckedIn: plan.visitPlan.rows.length - checkins,
              homeWork: plan.visitPlan.homeWork,
              unnamed: plan.visitPlan.unnamed,
              timezone: noteZone,
            }),
            new Date(now).toISOString(),
            noteZone,
            staged.meta.filename.slice(0, 500),
          ],
        );
        archiveNoteId = note.rows[0].id as string;
        await ctx.updateProgress({ phase: 'archive', message: 'Keeping the export as a note' });
        const stored = await attachFileToNote(client, userId, archiveNoteId, {
          path: staged.path,
          filename: staged.meta.filename,
          mime: /\.json$/i.test(staged.meta.filename) ? 'application/json' : 'application/zip',
        });
        storedFileId = stored.id;
      }
      return { checkins, venuesCreated, archiveNoteId };
    });
  } catch (err) {
    // Rolled back: the stored copy of the export has no row any more.
    if (storedFileId) deleteStoredNoteFile(userId, storedFileId);
    throw err;
  }

  await discardStaged(userId, staged.meta.id);
  if (out.venuesCreated > 0) {
    // Fill in new venues' city, country and category, as after a Swarm import.
    // (Imported here: the jobs service loads the plugin registry, which loads this file.)
    const { findPluginJob, startJob } = await import('../../../server/src/services/jobs');
    const backfill = findPluginJob('backfill');
    if (backfill) await startJob(userId, backfill).catch(() => {});
  }

  return {
    history_points_added: pointsAdded,
    history_visits_added: visitsAdded,
    history_already_there: total - pointsAdded - visitsAdded,
    checkins_imported: out.checkins,
    checkins_skipped: chosen.length - out.checkins,
    venues_created: out.venuesCreated,
    archive_note_id: out.archiveNoteId,
  };
}

export const googleTimelineJobs = [
  { jobType: SCAN_JOB, handler: scanHandler, internal: true },
  { jobType: IMPORT_JOB, handler: importHandler, internal: true },
];
