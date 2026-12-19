/**
 * Calendar plugin — did the user actually go?
 *
 * Once an event is over (an hour after its end), its time is compared with
 * the user's check-ins (through the core timeline query; plugins never read
 * each other's tables):
 *   - attended: a check-in near the event's place (within 300 m of its
 *     geocoded location), or one whose name matches the event's location or
 *     title (a venue, a track, a film, a song...), around the event's time;
 *   - missed: check-ins during the event were all far (over 5 km) from where
 *     it was. Only an address-like location (a number or a comma) that lands
 *     near the user's places that day counts: a bare "Starbucks" geocodes to
 *     any Starbucks;
 *   - unknown: no evidence either way two days after the event.
 * Online meetings (Zoom, Meet, Teams, links) are never geocoded.
 *
 * Results are stored with attendance_source 'auto'; attendance the user set
 * is never changed.
 */

import { query } from '../../../server/src/db';
import { runAsUser } from '../../../server/src/auth/context';
import { queryTimeline } from '../../../server/src/routes/timeline';
import { ownedCheckinTypes } from '../../../server/src/plugins/registry';
import { searchPlacesByName } from '../../../server/src/services/photon';
import { textMatches } from '../../../server/src/services/textMatch';
import type { MatchedRef } from './events';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const NEAR_M = 300;
const FAR_M = 5_000;
const PLAUSIBLE_M = 200_000;
const UNKNOWN_AFTER_MS = 48 * HOUR_MS;
const BEFORE_MS = 30 * 60_000;
const STAY_BEFORE_MS = 90 * 60_000;
const AFTER_MS = 30 * 60_000;
const MAX_REFS = 5;
const GEOCODE_RETRY_DAYS = 30;

export interface MatchEvent {
  id: string;
  title: string;
  location: string | null;
  starts_at: Date;
  ends_at: Date;
  all_day: boolean;
  start_date: string | null;
  timezone: string | null;
}

/** The fields of a timeline row the matcher reads. */
export interface MatchRow {
  type: string;
  id: string;
  checked_in_at: string | Date;
  venue_name?: string | null;
  venue_latitude?: number | string | null;
  venue_longitude?: number | string | null;
  track_name?: string | null;
  track_started_at?: string | Date | null;
  track_ended_at?: string | Date | null;
  media_title?: string | null;
  notes?: string | null;
  data?: Record<string, unknown> | null;
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface MatchResult {
  attendance: 'attended' | 'missed' | 'unknown' | null;
  refs: MatchedRef[];
  reason: string | null;
}

const ONLINE = /\b(zoom|teams|meet\.google|google meet|webex|skype|hangouts|whereby|jitsi|online|virtual)\b|https?:\/\//i;

export function isOnlineLocation(location: string | null): boolean {
  return Boolean(location && ONLINE.test(location));
}

/** Location text that names a specific place (a street number or a comma), worth geocoding. */
export function isAddressLike(location: string | null): boolean {
  return Boolean(location && !isOnlineLocation(location) && (/\d/.test(location) || location.includes(',')));
}

/** Distance in metres. */
export function haversineM(a: GeoPoint, b: GeoPoint): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function ms(value: string | Date | null | undefined): number | null {
  if (value == null) return null;
  const t = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

function rowPoint(row: MatchRow): GeoPoint | null {
  const lat = Number(row.venue_latitude);
  const lng = Number(row.venue_longitude);
  if (row.venue_latitude == null || row.venue_longitude == null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }
  return { lat, lng };
}

/** A row's name for matching and for showing as a matched check-in. */
export function rowLabel(row: MatchRow): string | null {
  const data = row.data ?? {};
  const candidates = [row.venue_name, row.track_name, row.media_title, data.title, data.name, data.dish, row.notes];
  for (const c of candidates) if (typeof c === 'string' && c.trim()) return c.trim().slice(0, 200);
  return null;
}

/** The first part of a location ("Luigi's, 12 Main St" -> "Luigi's"). */
function placeName(location: string | null): string | null {
  if (!location) return null;
  const first = location.split(/[,\n]/)[0].trim();
  return first || null;
}

function overlaps(row: MatchRow, from: number, to: number): boolean {
  const start = ms(row.track_started_at) ?? ms(row.checked_in_at);
  const end = ms(row.track_ended_at) ?? start;
  if (start == null || end == null) return false;
  return start <= to && end >= from;
}

function ref(row: MatchRow): MatchedRef {
  const at = ms(row.checked_in_at);
  return { type: row.type, id: row.id, label: rowLabel(row), at: at == null ? null : new Date(at).toISOString() };
}

/**
 * Score one ended event against the rows around it. `geo` is the event's
 * geocoded location (null when it has none or it isn't address-like).
 */
export function scoreEvent(event: MatchEvent, rows: MatchRow[], geo: GeoPoint | null, now: number): MatchResult {
  const start = event.starts_at.getTime();
  const end = event.ends_at.getTime();
  const from = event.all_day ? start : start - BEFORE_MS;
  const to = event.all_day ? end : end + AFTER_MS;
  const stayFrom = event.all_day ? start : start - STAY_BEFORE_MS;

  const during = rows.filter((r) => overlaps(r, from, to));
  const locations = rows.filter((r) => r.type === 'location' && overlaps(r, stayFrom, to));

  const matches = new Map<string, MatchRow>();
  const reasons: string[] = [];
  if (geo) {
    for (const r of locations) {
      const p = rowPoint(r);
      if (p && haversineM(p, geo) <= NEAR_M) matches.set(`${r.type}:${r.id}`, r);
    }
    if (matches.size > 0) reasons.push('checked in near the event');
  }
  const place = placeName(event.location);
  for (const r of [...during, ...locations]) {
    const label = rowLabel(r);
    if (!label) continue;
    if ((place && !isOnlineLocation(place) && textMatches(label, place)) || textMatches(label, event.title)) {
      if (!matches.has(`${r.type}:${r.id}`)) {
        matches.set(`${r.type}:${r.id}`, r);
        if (!reasons.includes('names match')) reasons.push('names match');
      }
    }
  }
  if (matches.size > 0) {
    return { attendance: 'attended', refs: [...matches.values()].slice(0, MAX_REFS).map(ref), reason: reasons.join('; ') };
  }

  if (geo) {
    const points = locations.map(rowPoint).filter((p): p is GeoPoint => p !== null);
    const sameDay = rows.map(rowPoint).filter((p): p is GeoPoint => p !== null);
    const plausible = sameDay.some((p) => haversineM(p, geo) <= PLAUSIBLE_M);
    if (plausible && points.length > 0 && points.every((p) => haversineM(p, geo) > FAR_M)) {
      return {
        attendance: 'missed',
        refs: locations.filter((r) => rowPoint(r)).slice(0, MAX_REFS).map(ref),
        reason: 'checked in elsewhere during the event',
      };
    }
  }

  if (now - end > UNKNOWN_AFTER_MS) return { attendance: 'unknown', refs: [], reason: null };
  return { attendance: null, refs: [], reason: null };
}

// ---------------------------------------------------------------------------
// Geocoding (cached; self-hosted Photon, PHOTON_URL)
// ---------------------------------------------------------------------------

let lastGeocodeAt = 0;

async function throttle(): Promise<void> {
  const wait = lastGeocodeAt + 1000 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastGeocodeAt = Date.now();
}

/** Coordinates for a location text, from the cache or Photon. Null when unknown. */
export async function geocodeLocation(userId: string, location: string): Promise<GeoPoint | null> {
  const key = location.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 300);
  if (!key) return null;
  const cached = await query(
    `SELECT latitude, longitude, looked_up_at FROM calendar_geocodes WHERE user_id = $1 AND query = $2`,
    [userId, key],
  );
  const hit = cached.rows[0];
  if (hit) {
    if (hit.latitude != null && hit.longitude != null) return { lat: Number(hit.latitude), lng: Number(hit.longitude) };
    if (Date.now() - new Date(hit.looked_up_at).getTime() < GEOCODE_RETRY_DAYS * DAY_MS) return null;
  }
  await throttle();
  const [first] = await searchPlacesByName(location, 1);
  const point = first ? { lat: first.latitude, lng: first.longitude } : null;
  await query(
    `INSERT INTO calendar_geocodes (user_id, query, latitude, longitude, name, looked_up_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (user_id, query) DO UPDATE
       SET latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, name = EXCLUDED.name, looked_up_at = NOW()`,
    [userId, key, point?.lat ?? null, point?.lng ?? null, first?.name ?? null],
  );
  return point;
}

// ---------------------------------------------------------------------------
// Running the matcher
// ---------------------------------------------------------------------------

function localDate(event: MatchEvent): string {
  if (event.all_day && event.start_date) return event.start_date;
  const zone = event.timezone ?? 'UTC';
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
      event.starts_at,
    );
  } catch {
    return event.starts_at.toISOString().slice(0, 10);
  }
}

function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Work out attendance for the user's ended, unmatched events (newest first). */
export async function runCalendarMatching(
  userId: string,
  opts: { maxEvents?: number; maxGeocodes?: number; from?: Date; to?: Date; now?: Date } = {},
): Promise<{ checked: number; attended: number; missed: number; unknown: number }> {
  const now = (opts.now ?? new Date()).getTime();
  const values: unknown[] = [userId, new Date(now - HOUR_MS)];
  let range = '';
  if (opts.from) {
    values.push(opts.from);
    range += ` AND ends_at >= $${values.length}`;
  }
  if (opts.to) {
    values.push(opts.to);
    range += ` AND starts_at < $${values.length}`;
  }
  values.push(Math.min(opts.maxEvents ?? 300, 2000));
  const candidates = await query(
    `SELECT id, title, location, starts_at, ends_at, all_day, start_date::text AS start_date, timezone
     FROM calendar_events
     WHERE user_id = $1 AND attendance IS NULL AND ends_at < $2 ${range}
     ORDER BY ends_at DESC
     LIMIT $${values.length}`,
    values,
  );
  const totals = { checked: 0, attended: 0, missed: 0, unknown: 0 };
  if (candidates.rows.length === 0) return totals;

  const byDate = new Map<string, MatchEvent[]>();
  for (const row of candidates.rows) {
    const event: MatchEvent = {
      id: row.id,
      title: row.title ?? '',
      location: row.location,
      starts_at: new Date(row.starts_at),
      ends_at: new Date(row.ends_at),
      all_day: row.all_day,
      start_date: row.start_date,
      timezone: row.timezone,
    };
    const date = localDate(event);
    const list = byDate.get(date) ?? [];
    list.push(event);
    byDate.set(date, list);
  }

  let geocodesLeft = opts.maxGeocodes ?? 20;
  for (const [date, events] of byDate) {
    const rows = (await queryTimeline({
      sources: [{ userId, types: null }],
      from: shiftDate(date, -1),
      to: shiftDate(date, events.some((e) => e.all_day) ? 3 : 1),
      q: null,
      companion: null,
      types: null,
      pluginFilterParams: new Map(),
      limit: 1000,
      offset: 0,
    })) as MatchRow[];
    for (const event of events) {
      let geo: GeoPoint | null = null;
      if (isAddressLike(event.location) && geocodesLeft > 0) {
        geocodesLeft--;
        try {
          geo = await geocodeLocation(userId, event.location!);
        } catch {
          geo = null;
        }
      }
      const result = scoreEvent(event, rows, geo, now);
      if (!result.attendance) continue;
      totals.checked++;
      totals[result.attendance]++;
      await query(
        `UPDATE calendar_events
         SET attendance = $3, attendance_source = 'auto', matched_refs = $4::jsonb,
             match_detail = $5::jsonb, matched_at = NOW()
         WHERE id = $1 AND user_id = $2 AND attendance_source IS DISTINCT FROM 'user'`,
        [event.id, userId, result.attendance, JSON.stringify(result.refs), JSON.stringify({ reason: result.reason })],
      );
    }
  }
  return totals;
}

const running = new Set<string>();

/** Run the matcher in the background (once per user at a time). Not in tests. */
export function runMatchingSoon(userId: string): void {
  if (process.env.NODE_ENV === 'test' || running.has(userId)) return;
  running.add(userId);
  setImmediate(() => {
    runAsUser(userId, () => runCalendarMatching(userId))
      .catch((err) => console.warn('[calendar] matching failed:', err instanceof Error ? err.message : err))
      .finally(() => running.delete(userId));
  });
}

/** Matched check-ins that still exist and still belong to the user. */
export async function verifiedRefs(userId: string, refs: MatchedRef[]): Promise<MatchedRef[]> {
  if (refs.length === 0) return refs;
  const owned = await ownedCheckinTypes(userId, refs.map((r) => r.id));
  return refs.filter((r) => owned.has(String(r.id).toLowerCase()));
}
