/**
 * How close two people were, over time: from where each of them was seen
 * (location check-ins' venues, and the GPS in their Immich photos), paired
 * up by time.
 *
 * Only data the viewer may see goes in: your own, and from someone who
 * shares with you, their location check-ins if they share that type and
 * their photos' locations if they share Immich. Nothing here returns a
 * coordinate; callers get distances, times and (for "together" spans) the
 * name of a venue one of you checked in at.
 */

import { query } from '../db';
import { getImmichSettings, searchMetadata, type ImmichSettings } from './immich';
import { findShare, sharedTypes } from './sharing';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Within this distance, at about the same time, you were together. */
export const TOGETHER_METERS = 250;
/** "About the same time": two sightings at most this far apart. */
export const TOGETHER_MS = 30 * MINUTE;
/** Sightings further apart in time than this say nothing about the distance between you. */
export const PAIR_WINDOW_MS = 3 * HOUR;
/** Together spans closer than this merge into one. */
const SPAN_JOIN_MS = 45 * MINUTE;
/** A lone together sighting stands for this much time either side. */
const SPAN_PAD_MS = 10 * MINUTE;

export interface Fix {
  t: number;
  lat: number;
  lng: number;
  /** Venue name, for check-ins. */
  place?: string | null;
}

export interface ProximitySample {
  /** When (ms). */
  t: number;
  /** Distance between you then (metres). */
  d: number;
  /** How far apart in time the two sightings were (ms): the bigger, the rougher. */
  dt: number;
}

export interface TogetherSpan {
  start: number;
  end: number;
  /** A venue one of you checked in at during the span, if any. */
  place: string | null;
  /** Closest you were (metres). */
  closest: number;
}

export function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Index of the fix in `sorted` nearest in time to `t` (or -1 when empty). */
function nearestIndex(sorted: Fix[], t: number): number {
  if (sorted.length === 0) return -1;
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(sorted[lo - 1].t - t) <= Math.abs(sorted[lo].t - t)) return lo - 1;
  return lo;
}

/**
 * Pair every sighting of each person with the other's nearest in time
 * (within PAIR_WINDOW_MS): one distance sample per pairing, newest last.
 */
export function pairFixes(a: Fix[], b: Fix[]): ProximitySample[] {
  const sa = [...a].sort((x, y) => x.t - y.t);
  const sb = [...b].sort((x, y) => x.t - y.t);
  const out = new Map<string, ProximitySample>();
  const pair = (from: Fix[], to: Fix[]) => {
    for (const f of from) {
      const i = nearestIndex(to, f.t);
      if (i < 0) continue;
      const g = to[i];
      const dt = Math.abs(g.t - f.t);
      if (dt > PAIR_WINDOW_MS) continue;
      const t = Math.round((f.t + g.t) / 2);
      const d = haversineMeters(f, g);
      const key = `${Math.min(f.t, g.t)}:${Math.max(f.t, g.t)}`;
      if (!out.has(key)) out.set(key, { t, d, dt });
    }
  };
  pair(sa, sb);
  pair(sb, sa);
  return [...out.values()].sort((x, y) => x.t - y.t);
}

/**
 * Spans when you were together: sightings within TOGETHER_METERS and
 * TOGETHER_MS of each other, padded a little and merged when close.
 */
export function togetherSpans(a: Fix[], b: Fix[], samples = pairFixes(a, b)): TogetherSpan[] {
  const hits = samples.filter((s) => s.d <= TOGETHER_METERS && s.dt <= TOGETHER_MS);
  const spans: TogetherSpan[] = [];
  for (const h of hits) {
    const start = h.t - h.dt / 2 - SPAN_PAD_MS;
    const end = h.t + h.dt / 2 + SPAN_PAD_MS;
    const last = spans[spans.length - 1];
    if (last && start - last.end <= SPAN_JOIN_MS) {
      last.end = Math.max(last.end, end);
      last.closest = Math.min(last.closest, h.d);
    } else {
      spans.push({ start, end, place: null, closest: h.d });
    }
  }
  // Name each span after a venue either of you checked in at during it.
  const named = [...a, ...b].filter((f) => f.place).sort((x, y) => x.t - y.t);
  for (const span of spans) {
    const at = named.find((f) => f.t >= span.start - TOGETHER_MS && f.t <= span.end + TOGETHER_MS);
    span.place = at?.place ?? null;
  }
  return spans;
}

// --- Where each person was seen -------------------------------------------

/** What of a person's whereabouts the viewer may use. */
export interface FixAccess {
  userId: string;
  checkins: boolean;
  photos: boolean;
}

/**
 * The viewer's own data in full; someone else's only through a live share
 * to the viewer (null when there's none).
 */
export async function fixAccessFor(viewerId: string, userId: string): Promise<FixAccess | null> {
  if (userId === viewerId) return { userId, checkins: true, photos: true };
  const share = await findShare(userId, viewerId);
  if (!share) return null;
  return { userId, checkins: sharedTypes(share).has('location'), photos: share.shareImmich };
}

async function checkinFixes(userId: string, from: number, to: number): Promise<Fix[]> {
  const result = await query(
    `SELECT c.checked_in_at, v.latitude, v.longitude, v.name
     FROM checkins c JOIN venues v ON v.id = c.venue_id
     WHERE c.user_id = $1 AND c.checked_in_at >= $2 AND c.checked_in_at < $3`,
    [userId, new Date(from).toISOString(), new Date(to).toISOString()],
  );
  return result.rows
    .map((r: any) => ({ t: new Date(r.checked_in_at).getTime(), lat: Number(r.latitude), lng: Number(r.longitude), place: r.name }))
    .filter((f) => Number.isFinite(f.t) && Number.isFinite(f.lat) && Number.isFinite(f.lng));
}

// Photo locations, a UTC day at a time. Recent days are re-read often (new
// photos keep arriving); older ones rarely change.
const photoCache = new Map<string, { at: number; fixes: Fix[] }>();
const PHOTO_CACHE_MAX = 20_000;
const RECENT_TTL_MS = 10 * MINUTE;
const OLD_TTL_MS = 12 * HOUR;
/** Pages of 1000 per contiguous stretch of days, at most. */
const MAX_PAGES = 40;

/** Forget cached photo locations (tests). */
export function clearPhotoFixCache() {
  photoCache.clear();
}

async function photoFixesFromImmich(immich: ImmichSettings, from: number, to: number): Promise<Fix[]> {
  const fixes: Fix[] = [];
  let page: number | null = 1;
  for (let n = 0; page !== null && n < MAX_PAGES; n++) {
    const { items, nextPage } = await searchMetadata(immich, {
      takenAfter: new Date(from).toISOString(),
      takenBefore: new Date(to).toISOString(),
      withExif: true,
      size: 1000,
      page,
      order: 'asc',
    });
    for (const a of items) {
      const lat = a.exifInfo?.latitude;
      const lng = a.exifInfo?.longitude;
      const t = Date.parse(a.exifInfo?.dateTimeOriginal ?? a.fileCreatedAt ?? '');
      if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(t) && !(lat === 0 && lng === 0)) {
        fixes.push({ t, lat, lng });
      }
    }
    page = nextPage ? Number(nextPage) || null : null;
  }
  return fixes;
}

async function photoFixes(userId: string, from: number, to: number): Promise<Fix[]> {
  const immich = await getImmichSettings(userId);
  if (!immich) return [];
  const now = Date.now();
  const firstDay = Math.floor(from / DAY);
  const lastDay = Math.floor((to - 1) / DAY);
  const fresh = (day: number) => {
    const hit = photoCache.get(`${userId}:${day}`);
    if (!hit) return false;
    const ttl = (day + 1) * DAY < now - 3 * DAY ? OLD_TTL_MS : RECENT_TTL_MS;
    return now - hit.at < ttl;
  };
  // Fetch each run of days not cached, in one go.
  const runs: [number, number][] = [];
  for (let day = firstDay; day <= lastDay; day++) {
    if (fresh(day)) continue;
    const last = runs[runs.length - 1];
    if (last && last[1] === day - 1) last[1] = day;
    else runs.push([day, day]);
  }
  for (const [a, b] of runs) {
    const got = await photoFixesFromImmich(immich, a * DAY, (b + 1) * DAY);
    const byDay = new Map<number, Fix[]>();
    for (let day = a; day <= b; day++) byDay.set(day, []);
    for (const f of got) byDay.get(Math.floor(f.t / DAY))?.push(f);
    for (const [day, list] of byDay) {
      photoCache.delete(`${userId}:${day}`);
      photoCache.set(`${userId}:${day}`, { at: now, fixes: list });
    }
    while (photoCache.size > PHOTO_CACHE_MAX) photoCache.delete(photoCache.keys().next().value!);
  }
  const out: Fix[] = [];
  for (let day = firstDay; day <= lastDay; day++) {
    for (const f of photoCache.get(`${userId}:${day}`)?.fixes ?? []) if (f.t >= from && f.t < to) out.push(f);
  }
  return out;
}

/** Everywhere the person was seen in [from, to), as far as `access` allows. */
export async function loadFixes(access: FixAccess, from: number, to: number): Promise<Fix[]> {
  const [checkins, photos] = await Promise.all([
    access.checkins ? checkinFixes(access.userId, from, to) : Promise.resolve([]),
    access.photos
      ? photoFixes(access.userId, from, to).catch((err) => {
          console.error('Immich photo locations failed:', err);
          return [] as Fix[];
        })
      : Promise.resolve([]),
  ]);
  return [...checkins, ...photos].sort((x, y) => x.t - y.t);
}

export interface Proximity {
  samples: ProximitySample[];
  together: TogetherSpan[];
}

/**
 * Proximity between two people over [from, to), with sightings from a little
 * either side so the edges pair up too.
 */
export async function proximityBetween(a: FixAccess, b: FixAccess, from: number, to: number): Promise<Proximity> {
  const pad = PAIR_WINDOW_MS;
  const [fa, fb] = await Promise.all([loadFixes(a, from - pad, to + pad), loadFixes(b, from - pad, to + pad)]);
  const samples = pairFixes(fa, fb);
  const together = togetherSpans(fa, fb, samples).filter((s) => s.end >= from && s.start < to);
  return { samples: samples.filter((s) => s.t >= from - pad && s.t < to + pad), together };
}
