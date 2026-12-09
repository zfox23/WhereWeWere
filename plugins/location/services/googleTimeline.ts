/**
 * Google Timeline (Location History) exports — the pure part of the importer:
 * turning the export's JSON items into points and visits, thinning the
 * points, and planning which visits become location check-ins.
 *
 * Formats understood (any number of files, in a .zip or as one .json):
 *
 *   Takeout (until 2024)
 *     Records.json                       { locations: [ { latitudeE7, longitudeE7,
 *                                          accuracy, timestamp | timestampMs } ] }
 *     Semantic Location History/YYYY/YYYY_MONTH.json
 *                                        { timelineObjects: [ { placeVisit } | { activitySegment } ] }
 *   On-device export (Maps app, 2024 on)
 *     Android  Timeline.json             { semanticSegments: [...], rawSignals: [...] },
 *                                        coordinates as "40.77°, -73.91°"
 *     iOS      location-history.json     [ { startTime, endTime, visit | activity | timelinePath } ],
 *                                        coordinates as "geo:40.77,-73.91"
 *
 * Every timestamp is an ISO instant (UTC "Z" in Takeout, with a UTC offset on
 * device exports) or, in old Takeout files, epoch milliseconds as a string.
 */

import { haversineMeters } from './distance';

// --- Thresholds ---------------------------------------------------------------

/** Fixes less accurate than this say little about who was within 250 m. */
export const MAX_ACCURACY_M = 500;
/** Thinning: keep a point at least this often while staying put... */
export const KEEP_EVERY_MS = 5 * 60_000;
/** ...and sooner once you've moved this far... */
export const KEEP_MOVED_M = 200;
/** ...but never closer together than this. */
export const MIN_GAP_MS = 30_000;
/** A visit or trip longer than this is treated as broken data. */
export const MAX_SEGMENT_MS = 31 * 24 * 60 * 60_000;
/** Instants outside these bounds are rejected. */
const MIN_TIME = Date.UTC(2005, 0, 1);
const MAX_FUTURE_MS = 2 * 24 * 60 * 60_000;

/** Keys of the top-level arrays that hold items, in any of the formats. */
export const TIMELINE_ARRAY_KEYS: ReadonlySet<string> = new Set(['locations', 'timelineObjects', 'semanticSegments', 'rawSignals']);

export type PointSource = 'google-records' | 'google-semantic' | 'google-device';
export const POINT_SOURCES: readonly PointSource[] = ['google-records', 'google-semantic', 'google-device'];

export type TimelineFormat = 'takeout-records' | 'takeout-semantic' | 'device-android' | 'device-ios';

export interface TimelineVisit {
  start: number;
  end: number;
  lat: number;
  lng: number;
  placeId: string | null;
  name: string | null;
  address: string | null;
  /** HOME, WORK, ALIASED_LOCATION, SEARCHED_ADDRESS, UNKNOWN... (TYPE_ prefix dropped, upper case). */
  semanticType: string | null;
  source: PointSource;
  /** The file it came from (path inside the archive). */
  file: string;
}

// --- Primitive parsers ------------------------------------------------------

/** An instant (ms) from an ISO string, epoch-ms string or number; null when invalid or implausible. */
export function parseInstant(raw: unknown, now = Date.now()): number | null {
  let t: number;
  if (typeof raw === 'number') t = raw;
  else if (typeof raw === 'string') {
    const s = raw.trim();
    if (/^\d{11,14}$/.test(s)) t = Number(s);
    // A full date and time, with Z or an offset (Date.parse would also take local times).
    else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
      t = Date.parse(s);
      // Date.parse rolls 2024-02-30 over to March: confirm the calendar date (in the given offset).
      if (Number.isFinite(t)) {
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)!;
        const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
        const probe = new Date(Date.UTC(y, mo - 1, d));
        if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
      }
    } else return null;
  } else return null;
  if (!Number.isFinite(t) || t < MIN_TIME || t > now + MAX_FUTURE_MS) return null;
  return t;
}

/** Degrees from an E7 integer. Some old exports overflowed int32: wrap those back. */
export function fromE7(raw: unknown): number | null {
  let n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(n)) return null;
  if (n > 1_800_000_000) n -= 4_294_967_296;
  if (n < -1_800_000_000) n += 4_294_967_296;
  return n / 1e7;
}

function validCoord(lat: number | null, lng: number | null): lat is number {
  return (
    lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)
  );
}

/** "40.7728766°, -73.9181595°", "geo:40.772877,-73.918160", or { latLng: ... }. */
export function parseLatLng(raw: unknown): { lat: number; lng: number } | null {
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    if ('latLng' in o) return parseLatLng(o.latLng);
    if ('LatLng' in o) return parseLatLng(o.LatLng);
    if ('latitudeE7' in o) return e7Pair(o.latitudeE7, o.longitudeE7);
    if ('latE7' in o) return e7Pair(o.latE7, o.lngE7);
    return null;
  }
  if (typeof raw !== 'string') return null;
  const m = /^\s*(?:geo:)?\s*(-?\d+(?:\.\d+)?)\s*°?\s*,\s*(-?\d+(?:\.\d+)?)\s*°?\s*$/i.exec(raw);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return validCoord(lat, lng) ? { lat, lng } : null;
}

function e7Pair(latRaw: unknown, lngRaw: unknown): { lat: number; lng: number } | null {
  const lat = fromE7(latRaw);
  const lng = fromE7(lngRaw);
  return validCoord(lat, lng) ? { lat, lng: lng as number } : null;
}

function num(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  return Number.isFinite(n) ? n : null;
}

function str(raw: unknown): string | null {
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

function obj(raw: unknown): Record<string, unknown> | null {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
}

/** TYPE_HOME / INFERRED_HOME / Home -> HOME etc. */
export function normalizeSemanticType(raw: unknown): string | null {
  const s = str(raw);
  if (!s) return null;
  return s.toUpperCase().replace(/^TYPE_/, '').replace(/^INFERRED_/, '');
}

export function isHomeOrWork(semanticType: string | null): boolean {
  return semanticType === 'HOME' || semanticType === 'WORK';
}

// --- Collecting items ---------------------------------------------------------

/**
 * Points in compact parallel arrays (a full Records.json can hold millions).
 * Coordinates are kept as E7 integers.
 */
export class PointBuffer {
  t = new Float64Array(1024);
  lat = new Int32Array(1024);
  lng = new Int32Array(1024);
  /** Accuracy in metres; NaN when unknown. */
  acc = new Float32Array(1024);
  src = new Uint8Array(1024);
  length = 0;

  push(t: number, lat: number, lng: number, acc: number | null, source: PointSource) {
    if (this.length === this.t.length) this.grow();
    const i = this.length++;
    this.t[i] = t;
    this.lat[i] = Math.round(lat * 1e7);
    this.lng[i] = Math.round(lng * 1e7);
    this.acc[i] = acc ?? NaN;
    this.src[i] = POINT_SOURCES.indexOf(source);
  }

  private grow() {
    const size = this.t.length * 2;
    const t = new Float64Array(size); t.set(this.t); this.t = t;
    const lat = new Int32Array(size); lat.set(this.lat); this.lat = lat;
    const lng = new Int32Array(size); lng.set(this.lng); this.lng = lng;
    const acc = new Float32Array(size); acc.set(this.acc); this.acc = acc;
    const src = new Uint8Array(size); src.set(this.src); this.src = src;
  }
}

/** Everything read out of an export, before thinning and planning. */
export class TimelineCollector {
  points = new PointBuffer();
  visits: TimelineVisit[] = [];
  /** Trips by mode (WALKING, IN_SUBWAY, ...). */
  trips = new Map<string, number>();
  /** Points dropped for poor accuracy. */
  inaccurate = 0;
  /** Items that had no usable time or place. */
  unusable = 0;
  /** Trip waypoints without times (not usable for proximity). */
  untimedWaypoints = 0;
  formats = new Set<TimelineFormat>();
  first = Infinity;
  last = -Infinity;

  constructor(private now = Date.now()) {}

  private point(t: number | null, at: { lat: number; lng: number } | null, acc: number | null, source: PointSource): boolean {
    if (t === null || !at) {
      this.unusable++;
      return false;
    }
    if (acc !== null && acc > MAX_ACCURACY_M) {
      this.inaccurate++;
      return false;
    }
    this.points.push(t, at.lat, at.lng, acc, source);
    this.seen(t);
    return true;
  }

  private seen(t: number) {
    if (t < this.first) this.first = t;
    if (t > this.last) this.last = t;
  }

  private trip(mode: string | null) {
    const key = (mode ?? 'UNKNOWN').toUpperCase();
    this.trips.set(key, (this.trips.get(key) ?? 0) + 1);
  }

  private visit(v: Omit<TimelineVisit, 'file'>, file: string) {
    if (v.end < v.start || v.end - v.start > MAX_SEGMENT_MS) {
      this.unusable++;
      return;
    }
    this.visits.push({ ...v, file });
    this.seen(v.start);
    this.seen(v.end);
  }

  /** One item from `key`'s array (null: a top-level array) of `file`. */
  add(key: string | null, item: Record<string, unknown>, file: string) {
    if (key === 'locations') return this.addRecord(item);
    if (key === 'timelineObjects') return this.addTimelineObject(item, file);
    if (key === 'rawSignals') return this.addRawSignal(item);
    if (key === 'semanticSegments') {
      this.formats.add('device-android');
      return this.addSegment(item, file);
    }
    if (key === null && ('startTime' in item || 'endTime' in item)) {
      this.formats.add('device-ios');
      return this.addSegment(item, file);
    }
    this.unusable++;
  }

  private addRecord(r: Record<string, unknown>) {
    this.formats.add('takeout-records');
    this.point(parseInstant(r.timestamp ?? r.timestampMs, this.now), e7Pair(r.latitudeE7, r.longitudeE7), num(r.accuracy), 'google-records');
  }

  private addTimelineObject(o: Record<string, unknown>, file: string) {
    this.formats.add('takeout-semantic');
    const pv = obj(o.placeVisit);
    if (pv) {
      const loc = obj(pv.location) ?? {};
      const dur = obj(pv.duration) ?? {};
      const start = parseInstant(dur.startTimestamp ?? dur.startTimestampMs, this.now);
      const end = parseInstant(dur.endTimestamp ?? dur.endTimestampMs, this.now);
      const at = e7Pair(loc.latitudeE7, loc.longitudeE7) ?? e7Pair(pv.centerLatE7, pv.centerLngE7);
      if (start === null || end === null || !at) {
        this.unusable++;
        return;
      }
      this.visit(
        {
          start,
          end,
          lat: at.lat,
          lng: at.lng,
          placeId: str(loc.placeId),
          name: str(loc.name),
          address: str(loc.address),
          semanticType: normalizeSemanticType(loc.semanticType),
          source: 'google-semantic',
        },
        file,
      );
      return;
    }
    const seg = obj(o.activitySegment);
    if (seg) {
      const dur = obj(seg.duration) ?? {};
      const start = parseInstant(dur.startTimestamp ?? dur.startTimestampMs, this.now);
      const end = parseInstant(dur.endTimestamp ?? dur.endTimestampMs, this.now);
      if (start === null || end === null || end < start || end - start > MAX_SEGMENT_MS) {
        this.unusable++;
        return;
      }
      this.trip(str(seg.activityType));
      this.point(start, parseLatLng(seg.startLocation), null, 'google-semantic');
      this.point(end, parseLatLng(seg.endLocation), null, 'google-semantic');
      const raw = obj(seg.simplifiedRawPath);
      for (const p of Array.isArray(raw?.points) ? raw!.points : []) {
        const po = obj(p);
        if (po) this.point(parseInstant(po.timestamp ?? po.timestampMs, this.now), e7Pair(po.latE7, po.lngE7), num(po.accuracyMeters), 'google-semantic');
      }
      // Transit stops are timed by the matching stopTimesInfo entry.
      const transit = obj(seg.transitPath);
      const stops = Array.isArray(transit?.transitStops) ? transit!.transitStops : [];
      const times = Array.isArray(transit?.stopTimesInfo) ? transit!.stopTimesInfo : [];
      stops.forEach((stop, i) => {
        const info = obj(times[i]) ?? {};
        const t = parseInstant(
          info.realtimeDepartureTimestamp ?? info.realtimeArrivalTimestamp ?? info.scheduledDepartureTimestamp ?? info.scheduleArrivalTimestamp,
          this.now,
        );
        const at = parseLatLng(stop);
        if (t !== null && at) this.point(t, at, null, 'google-semantic');
      });
      const waypoints = obj(seg.waypointPath)?.waypoints;
      if (Array.isArray(waypoints)) this.untimedWaypoints += waypoints.length;
      return;
    }
    this.unusable++;
  }

  private addRawSignal(o: Record<string, unknown>) {
    this.formats.add('device-android');
    const pos = obj(o.position);
    if (!pos) return; // wifi scans, activity records: nothing positional
    this.point(parseInstant(pos.timestamp, this.now), parseLatLng(pos.LatLng ?? pos.latLng), num(pos.accuracyMeters), 'google-device');
  }

  /** A device-export segment (Android semanticSegments item or iOS array item). */
  private addSegment(o: Record<string, unknown>, file: string) {
    const start = parseInstant(o.startTime, this.now);
    const end = parseInstant(o.endTime, this.now);
    const visit = obj(o.visit);
    if (visit) {
      const top = obj(visit.topCandidate) ?? {};
      const at = parseLatLng(top.placeLocation);
      if (start === null || end === null || !at) {
        this.unusable++;
        return;
      }
      this.visit(
        {
          start,
          end,
          lat: at.lat,
          lng: at.lng,
          placeId: str(top.placeId ?? top.placeID),
          name: null,
          address: null,
          semanticType: normalizeSemanticType(top.semanticType),
          source: 'google-device',
        },
        file,
      );
      return;
    }
    const activity = obj(o.activity);
    if (activity) {
      if (start === null || end === null || end < start || end - start > MAX_SEGMENT_MS) {
        this.unusable++;
        return;
      }
      this.trip(str(obj(activity.topCandidate)?.type));
      this.point(start, parseLatLng(activity.start), null, 'google-device');
      this.point(end, parseLatLng(activity.end), null, 'google-device');
      return;
    }
    if (Array.isArray(o.timelinePath)) {
      for (const p of o.timelinePath) {
        const po = obj(p);
        if (!po) continue;
        let t = parseInstant(po.time, this.now);
        // iOS: minutes after the segment's start.
        if (t === null && start !== null) {
          const offset = num(po.durationMinutesOffsetFromStartTime);
          if (offset !== null) t = start + offset * 60_000;
        }
        this.point(t, parseLatLng(po.point), null, 'google-device');
      }
      return;
    }
    // timelineMemory and other segment kinds carry no position of their own.
  }
}

// --- Thinning ----------------------------------------------------------------

export interface ThinnedPoints {
  t: Float64Array;
  lat: Float64Array;
  lng: Float64Array;
  acc: Float32Array;
  src: Uint8Array;
  length: number;
}

/**
 * Sort the points by time and keep enough of them for proximity: one at least
 * every KEEP_EVERY_MS, and one whenever you've moved KEEP_MOVED_M from the last
 * kept (but none within MIN_GAP_MS of it). Same-instant duplicates go.
 * Deterministic for a given input.
 */
export function thinPoints(points: PointBuffer): ThinnedPoints {
  const n = points.length;
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  order.sort((a, b) => points.t[a] - points.t[b] || points.src[a] - points.src[b] || points.lat[a] - points.lat[b] || points.lng[a] - points.lng[b]);
  const keep: number[] = [];
  let lastT = -Infinity;
  let lastLat = 0;
  let lastLng = 0;
  for (let k = 0; k < n; k++) {
    const i = order[k];
    const t = points.t[i];
    const lat = points.lat[i] / 1e7;
    const lng = points.lng[i] / 1e7;
    const gap = t - lastT;
    if (gap <= 0) continue;
    if (gap >= KEEP_EVERY_MS || (gap >= MIN_GAP_MS && haversineMeters(lastLat, lastLng, lat, lng) >= KEEP_MOVED_M)) {
      keep.push(i);
      lastT = t;
      lastLat = lat;
      lastLng = lng;
    }
  }
  const out: ThinnedPoints = {
    t: new Float64Array(keep.length),
    lat: new Float64Array(keep.length),
    lng: new Float64Array(keep.length),
    acc: new Float32Array(keep.length),
    src: new Uint8Array(keep.length),
    length: keep.length,
  };
  keep.forEach((i, j) => {
    out.t[j] = points.t[i];
    out.lat[j] = points.lat[i] / 1e7;
    out.lng[j] = points.lng[i] / 1e7;
    out.acc[j] = points.acc[i];
    out.src[j] = points.src[i];
  });
  return out;
}

/**
 * The time zone to store with each thinned point: only where it differs from
 * the point before (those rows double as timezone anchors). `zoneOf` maps a
 * coordinate to an IANA zone (null when unknown).
 */
export function zoneChanges(points: ThinnedPoints, zoneOf: (lat: number, lng: number) => string | null): (string | null)[] {
  const out: (string | null)[] = new Array(points.length).fill(null);
  let current: string | null = null;
  for (let i = 0; i < points.length; i++) {
    const zone = zoneOf(points.lat[i], points.lng[i]);
    if (zone && zone !== current) {
      out[i] = zone;
      current = zone;
    }
  }
  return out;
}

/** Visits sorted by start, same-start same-place repeats (two files covering one stay) dropped. */
export function uniqueVisits(visits: TimelineVisit[]): TimelineVisit[] {
  const sorted = [...visits].sort(
    (a, b) => a.start - b.start || a.end - b.end || (a.placeId ?? '').localeCompare(b.placeId ?? '') || a.lat - b.lat || a.lng - b.lng,
  );
  const out: TimelineVisit[] = [];
  const seen = new Set<string>();
  for (const v of sorted) {
    const key = `${v.start}|${v.placeId ?? `${v.lat.toFixed(5)},${v.lng.toFixed(5)}`}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

// --- Planning check-ins ---------------------------------------------------------

/** An existing location check-in of the user's (for overlap). */
export interface ExistingCheckin {
  t: number;
  lat: number;
  lng: number;
  venueId: string;
}

export interface VenueMatch {
  id: string;
  name: string;
}

/** Check-ins within this distance of a visit, during it, mean you already have it. */
export const OVERLAP_METERS = 250;
/** ...counting check-ins from this long before the visit's start. */
export const OVERLAP_BEFORE_MS = 30 * 60_000;

export interface VisitRow {
  index: number;
  /** Visit start (the check-in's time), UTC ISO. */
  checked_in_at: string;
  ended_at: string;
  timezone: string;
  local_date: string;
  name: string;
  address: string | null;
  place_id: string | null;
  /** The venue it would be checked in at: an existing one, or null (a new venue is created). */
  venue: VenueMatch | null;
  /** 'imported': checked in there at that moment already; 'overlap': another check-in of yours nearby at the time. */
  duplicate: 'imported' | 'overlap' | null;
  selected_default: boolean;
  file: string;
}

export interface PlannedVisit {
  row: VisitRow;
  visit: TimelineVisit;
}

export interface VisitPlan {
  rows: PlannedVisit[];
  /** Visits not offered as check-ins, and why. */
  homeWork: number;
  unnamed: number;
}

/**
 * Which visits are offered as location check-ins, in a fixed order (the
 * import trusts the preview's indexes):
 *
 *   - named places only (on-device exports have no names: a visit there is
 *     offered only when its place id is a venue's already), never Home/Work;
 *   - ticked when the venue already exists on the instance, unticked when a
 *     new venue would be created;
 *   - never ticked (and refused on import) when you have a check-in nearby
 *     during the visit.
 */
export function planVisitCheckins(input: {
  visits: TimelineVisit[];
  /** Venue for a visit (by place id or name and position), or null. */
  venueFor: (v: TimelineVisit) => VenueMatch | null;
  existing: ExistingCheckin[];
  zoneOf: (lat: number, lng: number) => string | null;
  localDate: (ms: number, zone: string) => string;
}): VisitPlan {
  const existing = [...input.existing].sort((a, b) => a.t - b.t);
  const rows: PlannedVisit[] = [];
  let homeWork = 0;
  let unnamed = 0;
  for (const visit of input.visits) {
    if (isHomeOrWork(visit.semanticType)) {
      homeWork++;
      continue;
    }
    const venue = input.venueFor(visit);
    const name = visit.name ?? venue?.name ?? null;
    if (!name) {
      unnamed++;
      continue;
    }
    let duplicate: VisitRow['duplicate'] = null;
    for (const c of existing) {
      if (c.t < visit.start - OVERLAP_BEFORE_MS) continue;
      if (c.t > visit.end) break;
      if (haversineMeters(c.lat, c.lng, visit.lat, visit.lng) > OVERLAP_METERS) continue;
      if (venue && c.venueId === venue.id && Math.abs(c.t - visit.start) < 1000) {
        duplicate = 'imported';
        break;
      }
      duplicate = 'overlap';
    }
    const timezone = input.zoneOf(visit.lat, visit.lng) ?? 'UTC';
    rows.push({
      visit,
      row: {
        index: rows.length,
        checked_in_at: new Date(visit.start).toISOString(),
        ended_at: new Date(visit.end).toISOString(),
        timezone,
        local_date: input.localDate(visit.start, timezone),
        name,
        address: visit.address,
        place_id: visit.placeId,
        venue,
        duplicate,
        selected_default: duplicate === null && venue !== null,
        file: visit.file,
      },
    });
  }
  return { rows, homeWork, unnamed };
}
