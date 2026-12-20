/**
 * How close two people were, over time: from where each of them was seen
 * (location check-ins' venues, and the GPS in their Immich photos), paired
 * up by time.
 *
 * Only data the viewer may see goes in: your own, and from someone who
 * shares with you, their location check-ins if they share that type,
 * their photos' locations if they share Immich, and their imported location
 * history (Google Timeline) if they share that. Photos with both of you in
 * them count too (services/faces.ts): you were together when they were
 * taken, wherever that was. Nothing here returns a
 * coordinate; callers get distances, times and (for "together" spans) the
 * name of a venue one of you checked in at.
 */

import { query } from '../db';
import { getImmichSettings, immichOwnUserId, searchMetadata, type ImmichSettings } from './immich';
import { findShare, sharedTypes } from './sharing';
import { metInPhotos, metPlans, type Met } from './faces';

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
/** A location-history point (thinned to one per ~5 minutes while still). */
export const HISTORY_STAY_MS = 30 * MINUTE;
/** History visits that started up to this long before a window still reach into it. */
const VISIT_LOOKBACK_MS = 7 * DAY;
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
  kind?: 'checkin' | 'photo' | 'history';
  /** A history visit's end: it stands for exactly [t, until]. */
  until?: number;
}

/** A sighting and how long it stands for (see CHECKIN_STAY_MS). */
export interface Stay extends Fix {
  until: number;
}

function stayCap(f: Fix): number {
  const kind = f.kind ?? (f.place != null ? 'checkin' : 'photo');
  return kind === 'checkin' ? CHECKIN_STAY_MS : kind === 'history' ? HISTORY_STAY_MS : PHOTO_STAY_MS;
}

/**
 * Each sighting as a stay: until the next one somewhere else, or its cap. A
 * history visit stands for its own span, whatever else was seen meanwhile.
 */
export function toStays(fixes: Fix[]): Stay[] {
  const sorted = [...fixes].sort((x, y) => x.t - y.t);
  return sorted.map((f, i) => {
    if (f.until !== undefined) return { ...f, until: Math.max(f.t, f.until) };
    const cap = f.t + stayCap(f);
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
  // No stay of b's is longer than this, so ones starting earlier are over.
  const longest = sb.reduce((m, y) => Math.max(m, y.until - y.t), CHECKIN_STAY_MS);
  const best = new Map<number, number>();
  let j0 = 0;
  for (const x of sa) {
    while (j0 < sb.length && sb[j0].t < x.t - longest) j0++;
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
export function pairFixes(a: Fix[], b: Fix[], met: Met[] = []): ProximitySample[] {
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
  // In a photo together: no distance at all, then.
  for (const m of met) out.set(`met:${m.t}`, { t: m.t, d: 0, dt: 0 });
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
  /** Who is asking: whose readable Immich libraries may show the two of you together. */
  viewerId?: string;
  checkins: boolean;
  photos: boolean;
  /** Imported location history (location_history). */
  history: boolean;
}

/**
 * The viewer's own data in full; someone else's only through a live share
 * to the viewer (null when there's none).
 */
export async function fixAccessFor(viewerId: string, userId: string): Promise<FixAccess | null> {
  if (userId === viewerId) return { userId, viewerId, checkins: true, photos: true, history: true };
  const share = await findShare(userId, viewerId);
  if (!share) return null;
  return { userId, viewerId, checkins: sharedTypes(share).has('location'), photos: share.shareImmich, history: share.shareLocationHistory };
}

/** Whether there's anything of theirs to compare with at all. */
export function hasLocationAccess(access: FixAccess): boolean {
  return access.checkins || access.photos || access.history;
}

/**
 * Whether photos could show the two together: a readable library has the
 * faces linked (see services/faces.ts).
 */
export async function canMeetInPhotos(a: FixAccess, b: FixAccess): Promise<boolean> {
  if (!a.viewerId) return false;
  return (await metPlans(a.viewerId, a.userId, b.userId)).length > 0;
}

/**
 * Photos of the two together in [from, to), and both sides' sightings with
 * the located ones added to each (so the distances around them agree).
 */
export async function withMet(
  a: FixAccess,
  b: FixAccess,
  fa: Fix[],
  fb: Fix[],
  from: number,
  to: number,
): Promise<{ met: Met[]; fa: Fix[]; fb: Fix[] }> {
  const met = a.viewerId ? await metInPhotos(a.viewerId, a.userId, b.userId, from, to) : [];
  const located: Fix[] = met
    .filter((m) => m.lat !== undefined && m.lng !== undefined)
    .map((m) => ({ t: m.t, lat: m.lat!, lng: m.lng!, kind: 'photo' }));
  if (located.length === 0) return { met, fa, fb };
  const byTime = (x: Fix, y: Fix) => x.t - y.t;
  return { met, fa: [...fa, ...located].sort(byTime), fb: [...fb, ...located].sort(byTime) };
}

/** Imported history in [from, to): points, and visits overlapping it. */
async function historyFixes(userId: string, from: number, to: number): Promise<Fix[]> {
  const result = await query(
    `SELECT kind, recorded_at, until, latitude, longitude
     FROM location_history
     WHERE user_id = $1
       AND recorded_at < $3
       AND (recorded_at >= $2 OR (kind = 'visit' AND recorded_at >= $4 AND until >= $2))
     ORDER BY recorded_at`,
    [userId, new Date(from).toISOString(), new Date(to).toISOString(), new Date(from - VISIT_LOOKBACK_MS).toISOString()],
  );
  return result.rows
    .map((r: any): Fix => {
      const f: Fix = { t: new Date(r.recorded_at).getTime(), lat: Number(r.latitude), lng: Number(r.longitude), kind: 'history' };
      if (r.kind === 'visit' && r.until) f.until = new Date(r.until).getTime();
      return f;
    })
    .filter((f) => Number.isFinite(f.t) && Number.isFinite(f.lat) && Number.isFinite(f.lng));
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
const photoCache = new Map<string, PhotoDay>();
const PHOTO_CACHE_MAX = 20_000;
const RECENT_TTL_MS = 10 * MINUTE;
const OLD_TTL_MS = 12 * HOUR;
/** Pages of 1000 per contiguous stretch of days, at most. */
const MAX_PAGES = 40;

/** Forget cached photo locations (tests). */
export function clearPhotoFixCache() {
  photoCache.clear();
}

/** What a person's sightings were made of (the 3D view's debug readout). */
export interface FixStats {
  checkins: number;
  /** Location-history points and visits. */
  history: number;
  /** Photos Immich returned for the period. */
  photos: number;
  /** Of those, with a usable location. */
  photosWithGps: number;
  /** Of those, without any EXIF block at all (Immich left it out). */
  photosWithoutExif: number;
  /** 'ok', 'not shared', 'not set up', or 'failed: <reason>'. */
  immich: string;
}

interface PhotoDay {
  at: number;
  fixes: Fix[];
  seen: number;
  noExif: number;
}

async function photoFixesFromImmich(
  immich: ImmichSettings,
  from: number,
  to: number,
): Promise<{ fixes: Fix[]; seen: number[]; noExif: number[] }> {
  const fixes: Fix[] = [];
  // When each photo returned was taken, and those without EXIF, for the counts.
  const seen: number[] = [];
  const noExif: number[] = [];
  // Immich's search also returns photos its partners share into this
  // account's timeline: those say where someone else was, so only the
  // account's own count. (When Immich won't say whose key it is, all do.)
  const ownId = await immichOwnUserId(immich);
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
      if (ownId && a.ownerId && a.ownerId !== ownId) continue;
      const lat = a.exifInfo?.latitude;
      const lng = a.exifInfo?.longitude;
      const t = Date.parse(a.exifInfo?.dateTimeOriginal ?? a.fileCreatedAt ?? '');
      const when = Number.isFinite(t) ? t : Date.parse(a.fileCreatedAt ?? a.localDateTime ?? '');
      seen.push(when);
      if (!a.exifInfo) noExif.push(when);
      if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(t) && !(lat === 0 && lng === 0)) {
        fixes.push({ t, lat, lng, kind: 'photo' });
      }
    }
    page = nextPage ? Number(nextPage) || null : null;
  }
  return { fixes, seen, noExif };
}

async function photoFixes(userId: string, from: number, to: number): Promise<{ fixes: Fix[]; seen: number; noExif: number; immich: string }> {
  const immich = await getImmichSettings(userId);
  if (!immich) return { fixes: [], seen: 0, noExif: 0, immich: 'not set up' };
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
    const byDay = new Map<number, PhotoDay>();
    for (let day = a; day <= b; day++) byDay.set(day, { at: now, fixes: [], seen: 0, noExif: 0 });
    for (const f of got.fixes) byDay.get(Math.floor(f.t / DAY))?.fixes.push(f);
    for (const t of got.seen) {
      const d = byDay.get(Math.floor(t / DAY));
      if (d) d.seen++;
    }
    for (const t of got.noExif) {
      const d = byDay.get(Math.floor(t / DAY));
      if (d) d.noExif++;
    }
    for (const [day, entry] of byDay) {
      photoCache.delete(`${userId}:${day}`);
      photoCache.set(`${userId}:${day}`, entry);
    }
    while (photoCache.size > PHOTO_CACHE_MAX) photoCache.delete(photoCache.keys().next().value!);
  }
  const out: Fix[] = [];
  let seen = 0;
  let noExif = 0;
  for (let day = firstDay; day <= lastDay; day++) {
    const entry = photoCache.get(`${userId}:${day}`);
    if (!entry) continue;
    seen += entry.seen;
    noExif += entry.noExif;
    for (const f of entry.fixes) if (f.t >= from && f.t < to) out.push(f);
  }
  return { fixes: out, seen, noExif, immich: 'ok' };
}

/** Everywhere the person was seen in [from, to), as far as `access` allows, and what that was made of. */
export async function loadFixesWithStats(access: FixAccess, from: number, to: number): Promise<{ fixes: Fix[]; stats: FixStats }> {
  const [checkins, history, photos] = await Promise.all([
    access.checkins ? checkinFixes(access.userId, from, to) : Promise.resolve([]),
    access.history ? historyFixes(access.userId, from, to) : Promise.resolve([]),
    access.photos
      ? photoFixes(access.userId, from, to).catch((err) => {
          console.error('Immich photo locations failed:', err);
          return { fixes: [] as Fix[], seen: 0, noExif: 0, immich: `failed: ${err instanceof Error ? err.message.slice(0, 120) : 'error'}` };
        })
      : Promise.resolve({ fixes: [] as Fix[], seen: 0, noExif: 0, immich: 'not shared' }),
  ]);
  return {
    fixes: [...checkins, ...history, ...photos.fixes].sort((x, y) => x.t - y.t),
    stats: {
      checkins: checkins.length,
      history: history.length,
      photos: photos.seen,
      photosWithGps: photos.fixes.length,
      photosWithoutExif: photos.noExif,
      immich: photos.immich,
    },
  };
}

/** Everywhere the person was seen in [from, to), as far as `access` allows. */
export async function loadFixes(access: FixAccess, from: number, to: number): Promise<Fix[]> {
  return (await loadFixesWithStats(access, from, to)).fixes;
}

export interface Proximity {
  samples: ProximitySample[];
  together: TogetherSpan[];
  /** What each side's sightings were made of. */
  stats: { a: FixStats; b: FixStats };
  /** Photos with the two of you in them (see services/faces.ts). */
  photosTogether: number;
}

/**
 * Proximity between two people over [from, to), with sightings from before
 * it (a check-in's stay reaches in) and a little after, so the edges pair
 * up too.
 */
export async function proximityBetween(a: FixAccess, b: FixAccess, from: number, to: number): Promise<Proximity> {
  const pad = PAIR_WINDOW_MS;
  const before = Math.max(pad, CHECKIN_STAY_MS);
  const [la, lb] = await Promise.all([loadFixesWithStats(a, from - before, to + pad), loadFixesWithStats(b, from - before, to + pad)]);
  const { met, fa, fb } = await withMet(a, b, la.fixes, lb.fixes, from - before, to + pad);
  const samples = pairFixes(fa, fb, met);
  const together = togetherSpans(fa, fb, samples).filter((s) => s.end >= from && s.start < to);
  return {
    samples: samples.filter((s) => s.t >= from - pad && s.t < to + pad),
    together,
    stats: { a: la.stats, b: lb.stats },
    photosTogether: met.filter((m) => m.t >= from && m.t < to).length,
  };
}

/** Times further apart than this are looked up separately (see togetherAtTimes). */
const TIME_CLUSTER_GAP_MS = 2 * DAY;
/** Longest stretch one lookup covers. */
const TIME_CLUSTER_MAX_MS = 21 * DAY;

/**
 * Which of `times` (keyed by e.g. check-in id) the viewer and `otherId`
 * were together at: inside a confirmed together span (not the smoothed 3D
 * level), with the same slack as the companion suggestions. Uses only what
 * `otherId` shares with the viewer; nothing when that can't place them.
 * Times close together are looked up in one go, far-apart ones separately,
 * so a batch spanning years doesn't load years of sightings.
 */
export async function togetherAtTimes(viewerId: string, otherId: string, times: Map<string, Date>): Promise<Set<string>> {
  const hits = new Set<string>();
  if (times.size === 0 || otherId === viewerId) return hits;
  const [mine, theirs] = await Promise.all([fixAccessFor(viewerId, viewerId), fixAccessFor(viewerId, otherId)]);
  if (!mine || !theirs) return hits;
  const photos = await canMeetInPhotos(mine, theirs);
  if (!hasLocationAccess(theirs) && !photos) return hits;

  const sorted = [...times.entries()]
    .map(([id, d]) => ({ id, t: d.getTime() }))
    .filter((x) => Number.isFinite(x.t))
    .sort((x, y) => x.t - y.t);
  const clusters: { id: string; t: number }[][] = [];
  for (const x of sorted) {
    const last = clusters[clusters.length - 1];
    if (last && x.t - last[last.length - 1].t <= TIME_CLUSTER_GAP_MS && x.t - last[0].t <= TIME_CLUSTER_MAX_MS) last.push(x);
    else clusters.push([x]);
  }

  for (const cluster of clusters) {
    // A check-in hours earlier still says where someone was (see toStays).
    const from = cluster[0].t - CHECKIN_STAY_MS;
    const to = cluster[cluster.length - 1].t + 2 * TOGETHER_MS;
    const [fa, fb] = await Promise.all([
      loadFixes(mine, from, to),
      hasLocationAccess(theirs) ? loadFixes(theirs, from, to) : Promise.resolve([] as Fix[]),
    ]);
    const met = photos ? await withMet(mine, theirs, fa, fb, from, to) : { met: [] as Met[], fa, fb };
    const spans = togetherSpans(met.fa, met.fb, pairFixes(met.fa, met.fb, met.met));
    for (const x of cluster) {
      if (spans.some((s) => s.start - TOGETHER_MS / 2 <= x.t && x.t <= s.end + TOGETHER_MS / 2)) hits.add(x.id);
    }
  }
  return hits;
}
