/**
 * Faces: which Immich person in a user's library is which WhereWeWere user
 * (migration 096_immich_face_links.sql), and the photos that put two people
 * together because of it.
 *
 * A photo in library L (owned by O) puts X and Y together when each of them
 * is either O (the library's owner is taken to be there: they took it or it
 * came to them) or a person O linked who is in the photo. So, for X and Y:
 *   - a photo of Y in X's library, or of X in Y's library
 *   - a photo of both in anyone else's library
 * Only libraries the viewer may read are searched: their own, and those of
 * people who share Immich with them. Nothing here returns a photo; callers
 * get times (and a location when the photo has one, never sent on).
 */

import { query } from '../db';
import { isUuid } from './batching';
import { getImmichSettings, searchMetadata, IMMICH_TIMEOUT_MS, type ImmichSettings } from './immich';
import type { ShareSummaryUser } from './sharing';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Pages of 1000 per contiguous stretch of days, at most. */
const MAX_PAGES = 20;
/** Pages of the Immich people list, at most. */
const MAX_PEOPLE_PAGES = 20;
const PEOPLE_PAGE_SIZE = 500;

export interface FaceLink {
  user_id: string;
  person_id: string;
  person_name: string | null;
}

/** Someone a user is connected to by a live share, either way. */
export interface ConnectedPerson extends ShareSummaryUser {}

/** The owner's links: which of their Immich people is which account. */
export async function listFaceLinks(ownerId: string): Promise<FaceLink[]> {
  const r = await query(
    `SELECT user_id, person_id, person_name FROM immich_face_links WHERE owner_id = $1 ORDER BY created_at`,
    [ownerId],
  );
  return r.rows.map((row: any) => ({ user_id: row.user_id, person_id: row.person_id, person_name: row.person_name }));
}

/** Active accounts with a share to or from `userId`. */
export async function connectedPeople(userId: string): Promise<ConnectedPerson[]> {
  const r = await query(
    `SELECT DISTINCT u.id, u.username, u.display_name
     FROM shares s
     JOIN users u ON u.id = CASE WHEN s.owner_id = $1 THEN s.grantee_id ELSE s.owner_id END
     WHERE (s.owner_id = $1 OR s.grantee_id = $1) AND u.disabled_at IS NULL
     ORDER BY u.username`,
    [userId],
  );
  return r.rows.map((row: any) => ({ id: row.id, username: row.username, display_name: row.display_name }));
}

/**
 * Link `userId` to an Immich person in the owner's library (or unlink when
 * personId is null). Only people the owner is connected to can be linked.
 */
export async function setFaceLink(
  ownerId: string,
  userId: string,
  personId: string | null,
  personName: string | null,
): Promise<{ error: string; status: number } | { ok: true }> {
  if (!isUuid(userId) || userId === ownerId) return { error: 'Choose someone you share with', status: 400 };
  if (personId === null) {
    await query('DELETE FROM immich_face_links WHERE owner_id = $1 AND user_id = $2', [ownerId, userId]);
    return { ok: true };
  }
  // It goes into Immich URLs later: nothing but a UUID.
  if (!isUuid(personId)) return { error: 'Not an Immich person id', status: 400 };
  const connected = await connectedPeople(ownerId);
  if (!connected.some((p) => p.id === userId)) return { error: 'Choose someone you share with', status: 404 };
  await query(
    `INSERT INTO immich_face_links (owner_id, user_id, person_id, person_name)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (owner_id, user_id) DO UPDATE
       SET person_id = EXCLUDED.person_id, person_name = EXCLUDED.person_name, updated_at = NOW()`,
    [ownerId, userId, personId, personName?.slice(0, 200) ?? null],
  );
  // Who was together may have changed.
  clearMetCache(ownerId);
  return { ok: true };
}

export interface ImmichPerson {
  id: string;
  name: string;
}

/** The named, visible people in an Immich library, by name. */
export async function listImmichPeople(immich: ImmichSettings): Promise<ImmichPerson[]> {
  const out: ImmichPerson[] = [];
  for (let page = 1; page <= MAX_PEOPLE_PAGES; page++) {
    const response = await fetch(`${immich.url}/api/people?withHidden=false&page=${page}&size=${PEOPLE_PAGE_SIZE}`, {
      headers: { 'x-api-key': immich.apiKey },
      signal: AbortSignal.timeout(IMMICH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Immich people failed: ${response.status}`);
    const data = (await response.json()) as { people?: { id: string; name?: string; isHidden?: boolean }[]; hasNextPage?: boolean };
    for (const p of data.people ?? []) {
      if (p.name && p.name.trim() && !p.isHidden && isUuid(p.id)) out.push({ id: p.id, name: p.name.trim() });
    }
    if (!data.hasNextPage) break;
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// --- Photos that put two people together -----------------------------------

/** A photo of two people together: when, and where if it says. */
export interface Met {
  t: number;
  lat?: number;
  lng?: number;
}

/** One library to search, and the people who must be in its photos. */
export interface MetPlan {
  libraryOwnerId: string;
  personIds: string[];
}

/** Libraries the viewer may read: their own, and those shared with them. */
async function readableLibraries(viewerId: string): Promise<string[]> {
  const r = await query(
    `SELECT s.owner_id FROM shares s
     JOIN users o ON o.id = s.owner_id AND o.disabled_at IS NULL
     JOIN users g ON g.id = s.grantee_id AND g.disabled_at IS NULL
     WHERE s.grantee_id = $1 AND s.share_immich`,
    [viewerId],
  );
  return [viewerId, ...r.rows.map((row: any) => String(row.owner_id))];
}

/**
 * Which libraries can show `x` and `y` together, and whom to look for in
 * each (see the top of this file).
 */
export async function metPlans(viewerId: string, x: string, y: string): Promise<MetPlan[]> {
  if (x === y) return [];
  const libraries = await readableLibraries(viewerId);
  const r = await query(
    `SELECT owner_id, user_id, person_id FROM immich_face_links
     WHERE owner_id = ANY($1::uuid[]) AND user_id = ANY($2::uuid[])`,
    [libraries, [x, y]],
  );
  const links = new Map<string, string>();
  for (const row of r.rows) links.set(`${row.owner_id}:${row.user_id}`, row.person_id);
  const plans: MetPlan[] = [];
  for (const owner of libraries) {
    const personIds: string[] = [];
    let ok = true;
    for (const who of [x, y]) {
      if (who === owner) continue;
      const id = links.get(`${owner}:${who}`);
      if (!id) ok = false;
      else personIds.push(id);
    }
    if (ok && personIds.length > 0) plans.push({ libraryOwnerId: owner, personIds });
  }
  return plans;
}

// Per library, people and UTC day. Recent days are re-read often (new photos
// and faces keep arriving); older ones rarely change.
const metCache = new Map<string, { at: number; met: Met[] }>();
const MET_CACHE_MAX = 20_000;
const RECENT_TTL_MS = 10 * MINUTE;
const OLD_TTL_MS = 12 * HOUR;

/** Forget cached photos (tests; or one library's, when its links change). */
export function clearMetCache(libraryOwnerId?: string) {
  if (!libraryOwnerId) return metCache.clear();
  for (const key of [...metCache.keys()]) if (key.startsWith(`${libraryOwnerId}:`)) metCache.delete(key);
}

async function searchMet(immich: ImmichSettings, personIds: string[], from: number, to: number): Promise<Met[]> {
  const out: Met[] = [];
  let page: number | null = 1;
  for (let n = 0; page !== null && n < MAX_PAGES; n++) {
    const { items, nextPage } = await searchMetadata(immich, {
      personIds,
      takenAfter: new Date(from).toISOString(),
      takenBefore: new Date(to).toISOString(),
      withExif: true,
      size: 1000,
      page,
      order: 'asc',
    });
    for (const a of items) {
      const t = Date.parse(a.exifInfo?.dateTimeOriginal ?? a.fileCreatedAt ?? '');
      if (!Number.isFinite(t)) continue;
      const lat = a.exifInfo?.latitude;
      const lng = a.exifInfo?.longitude;
      const located = typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
      out.push(located ? { t, lat, lng } : { t });
    }
    page = nextPage ? Number(nextPage) || null : null;
  }
  return out;
}

async function metInLibrary(plan: MetPlan, from: number, to: number): Promise<Met[]> {
  const immich = await getImmichSettings(plan.libraryOwnerId);
  if (!immich) return [];
  const people = [...plan.personIds].sort().join(',');
  const key = (day: number) => `${plan.libraryOwnerId}:${people}:${day}`;
  const now = Date.now();
  const firstDay = Math.floor(from / DAY);
  const lastDay = Math.floor((to - 1) / DAY);
  const fresh = (day: number) => {
    const hit = metCache.get(key(day));
    if (!hit) return false;
    const ttl = (day + 1) * DAY < now - 3 * DAY ? OLD_TTL_MS : RECENT_TTL_MS;
    return now - hit.at < ttl;
  };
  const runs: [number, number][] = [];
  for (let day = firstDay; day <= lastDay; day++) {
    if (fresh(day)) continue;
    const last = runs[runs.length - 1];
    if (last && last[1] === day - 1) last[1] = day;
    else runs.push([day, day]);
  }
  for (const [a, b] of runs) {
    const got = await searchMet(immich, plan.personIds, a * DAY, (b + 1) * DAY);
    const byDay = new Map<number, Met[]>();
    for (let day = a; day <= b; day++) byDay.set(day, []);
    for (const m of got) byDay.get(Math.floor(m.t / DAY))?.push(m);
    for (const [day, met] of byDay) {
      metCache.delete(key(day));
      metCache.set(key(day), { at: now, met });
    }
    while (metCache.size > MET_CACHE_MAX) metCache.delete(metCache.keys().next().value!);
  }
  const out: Met[] = [];
  for (let day = firstDay; day <= lastDay; day++) {
    for (const m of metCache.get(key(day))?.met ?? []) if (m.t >= from && m.t < to) out.push(m);
  }
  return out;
}

/**
 * Photos in [from, to) that put `x` and `y` together, from every library the
 * viewer may read (a failing library is skipped). Oldest first.
 */
export async function metInPhotos(viewerId: string, x: string, y: string, from: number, to: number, plans?: MetPlan[]): Promise<Met[]> {
  const todo = plans ?? (await metPlans(viewerId, x, y));
  const found = await Promise.all(
    todo.map((plan) =>
      metInLibrary(plan, from, to).catch((err) => {
        console.error('Immich face search failed:', err instanceof Error ? err.message : err);
        return [] as Met[];
      }),
    ),
  );
  return found.flat().sort((p, q) => p.t - q.t);
}
