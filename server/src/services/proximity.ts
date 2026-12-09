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
/**
 * A sighting stands for a stay: you're taken to still be there until
 * you're seen somewhere else (more than TOGETHER_METERS away), for at
 * most this long after a check-in or a photo.
 */
export const CHECKIN_STAY_MS = 8 * HOUR;
export const PHOTO_STAY_MS = 45 * MINUTE;
/** While both of you are known to be somewhere, a distance sample this often. */
const STAY_SAMPLE_MS = 15 * MINUTE;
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
  /** What it is (default: a check-in when it has a place, else a photo). */
  kind?: 'checkin' | 'photo';
}

/** A sighting and how long it stands for (see CHECKIN_STAY_MS). */
export interface Stay extends Fix {
  until: number;
}

function isCheckin(f: Fix): boolean {
  return f.kind ? f.kind === 'checkin' : f.place != null;
}

/** Each sighting as a stay: until the next one somewhere else, or its cap. */
export function toStays(fixes: Fix[]): Stay[] {
  const sorted = [...fixes].sort((x, y) => x.t - y.t);
  return sorted.map((f, i) => {
    const cap = f.t + (isCheckin(f) ? CHECKIN_STAY_MS : PHOTO_STAY_MS);
    let until = cap;
    for (let j = i + 1; j < sorted.length && sorted[j].t < cap; j++) {
      if (haversineMeters(f, sorted[j]) > TOGETHER_METERS) {
        until = sorted[j].t;
        break;
      }
    }
    return { ...f, until };
  });
}

/**
 * Distances while both of you were known to be somewhere (your stays
 * overlap): one sample every STAY_SAMPLE_MS on a fixed grid, the closest
 * pairing at each.
 */
export function staySamples(a: Fix[], b: Fix[]): ProximitySample[] {
  const sa = toStays(a);
  const sb = toStays(b);
  const best = new Map<number, number>();
  let j0 = 0;
  for (const x of sa) {
    while (j0 < sb.length && sb[j0].t < x.t - CHECKIN_STAY_MS) j0++;
    for (let j = j0; j < sb.length && sb[j].t < x.until; j++) {
      const y = sb[j];
      const start = Math.max(x.t, y.t);
      const end = Math.min(x.until, y.until);
      if (end <= start) continue;
      const d = haversineMeters(x, y);
      const first = Math.ceil(start / STAY_SAMPLE_MS);
      const last = Math.floor(end / STAY_SAMPLE_MS);
      // A short overlap between grid points still counts, at its middle grid point.
      const steps = last >= first ? [first, last] : [Math.round((start + end) / 2 / STAY_SAMPLE_MS)];
      for (let k = steps[0]; k <= steps[steps.length - 1]; k++) {
        const held = best.get(k);
        if (held === undefined || d < held) best.set(k, d);
      }
    }
  }
  return [...best.entries()].map(([k, d]) => ({ t: k * STAY_SAMPLE_MS, d, dt: 0 }));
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
 * Distance samples: every sighting of each person paired with the other's
 * nearest in time (within PAIR_WINDOW_MS), plus samples all through the
 * times both were staying somewhere (see staySamples). Oldest first.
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
  for (const s of staySamples(a, b)) out.set(`stay:${s.t}`, s);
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
  // Name each span after a venue either of you was checked in at during it
  // (the check-in's stay overlaps it), the one overlapping most.
  const named = [...toStays(a), ...toStays(b)].filter((f) => f.place);
  for (const span of spans) {
    let best: { place: string; overlap: number } | null = null;
    for (const f of named) {
      const overlap = Math.min(f.until, span.end) - Math.max(f.t - TOGETHER_MS, span.start);
      if (overlap > 0 && (!best || overlap > best.overlap)) best = { place: f.place as string, overlap };
    }
    span.place = best?.place ?? null;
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
    .map((r: any) => ({ t: new Date(r.checked_in_at).getTime(), lat: Number(r.latitude), lng: Number(r.longitude), place: r.name, kind: 'checkin' as const }))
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
        fixes.push({ t, lat, lng, kind: 'photo' });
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
 * Proximity between two people over [from, to), with sightings from before
 * it (a check-in's stay reaches in) and a little after, so the edges pair
 * up too.
 */
export async function proximityBetween(a: FixAccess, b: FixAccess, from: number, to: number): Promise<Proximity> {
  const pad = PAIR_WINDOW_MS;
  const before = Math.max(pad, CHECKIN_STAY_MS);
  const [fa, fb] = await Promise.all([loadFixes(a, from - before, to + pad), loadFixes(b, from - before, to + pad)]);
  const samples = pairFixes(fa, fb);
  const together = togetherSpans(fa, fb, samples).filter((s) => s.end >= from && s.start < to);
  return { samples: samples.filter((s) => s.t >= from - pad && s.t < to + pad), together };
}
