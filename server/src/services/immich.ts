/**
 * Talking to a user's Immich server.
 *
 * Every function takes the account's Immich settings explicitly, so the
 * same code serves a user's own photos (routes/immich.ts) and photos an
 * owner shared with them (routes/sharing.ts), which use the owner's key on
 * the server; a key never reaches a browser.
 */

import { query } from '../db';
import { ownedCheckinTypes, pluginTimestampUnion } from '../plugins/registry';
import { mapWithConcurrency } from './batching';
import { normalizeServiceUrl } from './serviceUrl';

// Without a timeout a hung Immich holds the request open forever.
export const IMMICH_TIMEOUT_MS = 15_000;
export const IMMICH_IMAGE_TIMEOUT_MS = 30_000;
// Per-check-in searches run a few at a time rather than all at once.
const IMMICH_SEARCH_CONCURRENCY = 6;
/** Photos from this long before a check-in to this long after it belong to it. */
const AROUND_BEFORE_MS = 20 * 60 * 1000;
const AROUND_AFTER_MS = 2 * 60 * 60 * 1000;
const DAY_PHOTO_LIMIT = 200;

export interface ImmichSettings {
  url: string;
  apiKey: string;
}

/** The account's Immich server and key, or null when it hasn't set one up. */
export async function getImmichSettings(userId: string): Promise<ImmichSettings | null> {
  const result = await query(
    'SELECT immich_url, immich_api_key FROM user_settings WHERE user_id = $1',
    [userId]
  );
  const row = result.rows[0];
  if (!row?.immich_url || !row?.immich_api_key) return null;
  // Checked again on every read: values stored before validation existed,
  // or restored from a backup, must not reach fetch().
  const url = normalizeServiceUrl(row.immich_url);
  return url ? { url, apiKey: String(row.immich_api_key) } : null;
}

export interface ImmichAssetItem {
  id: string;
  /** The Immich user who owns it: partners' photos come back from search too. */
  ownerId?: string;
  thumbhash: string | null;
  originalFileName: string;
  localDateTime: string;
  fileCreatedAt?: string;
  exifInfo?: { latitude?: number | null; longitude?: number | null; dateTimeOriginal?: string | null } | null;
}

const ownIdCache = new Map<string, { id: string | null; at: number }>();
const OWN_ID_TTL_MS = 60 * 60 * 1000;

/**
 * The Immich user id the API key belongs to (GET /api/users/me), or null when
 * Immich won't say (e.g. a key without the user.read permission). Cached.
 */
export async function immichOwnUserId(immich: ImmichSettings): Promise<string | null> {
  const key = `${immich.url}\u0000${immich.apiKey}`;
  const hit = ownIdCache.get(key);
  if (hit && Date.now() - hit.at < OWN_ID_TTL_MS) return hit.id;
  let id: string | null = null;
  try {
    const response = await fetch(`${immich.url}/api/users/me`, {
      signal: AbortSignal.timeout(IMMICH_TIMEOUT_MS),
      headers: { 'x-api-key': immich.apiKey },
    });
    if (response.ok) {
      const me = (await response.json()) as { id?: unknown };
      id = typeof me.id === 'string' && me.id ? me.id : null;
    }
  } catch {
    // Unreachable: try again next time.
    return null;
  }
  ownIdCache.set(key, { id, at: Date.now() });
  return id;
}

/** POST /api/search/metadata; throws on a failed response. */
export async function searchMetadata(
  immich: ImmichSettings,
  body: Record<string, unknown>,
): Promise<{ items: ImmichAssetItem[]; nextPage: string | null }> {
  const response = await fetch(`${immich.url}/api/search/metadata`, {
    signal: AbortSignal.timeout(IMMICH_TIMEOUT_MS),
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': immich.apiKey },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Immich search failed: ${response.status} ${await response.text().catch(() => '')}`);
  }
  const data = (await response.json()) as { assets?: { items?: ImmichAssetItem[]; nextPage?: string | null } };
  return { items: data.assets?.items ?? [], nextPage: data.assets?.nextPage ?? null };
}

/**
 * Anchor timestamps (id, checked_in_at) for those of `ids` that are
 * `userId`'s check-ins, optionally only of the given types; anything else is
 * treated as missing.
 */
export async function checkinTimestamps(
  userId: string,
  ids: string[],
  allowedTypes?: Set<string>,
): Promise<Map<string, Date>> {
  const owned = await ownedCheckinTypes(userId, ids);
  const keep = [...owned.entries()].filter(([, type]) => !allowedTypes || allowedTypes.has(type)).map(([id]) => id);
  const out = new Map<string, Date>();
  if (keep.length === 0) return out;
  const result = await query(`${pluginTimestampUnion('       ')}`, [keep]);
  for (const row of result.rows) out.set(String(row.id), new Date(row.checked_in_at));
  return out;
}

export interface CheckinPhoto {
  id: string;
  thumbhash: string | null;
  originalFileName: string;
}

/** Photos taken around one moment (the check-in photo window). */
export async function photosAround(immich: ImmichSettings, t: Date, size = 20): Promise<ImmichAssetItem[]> {
  const { items } = await searchMetadata(immich, {
    takenAfter: new Date(t.getTime() - AROUND_BEFORE_MS).toISOString(),
    takenBefore: new Date(t.getTime() + AROUND_AFTER_MS).toISOString(),
    type: 'IMAGE',
    size,
    order: 'asc',
  });
  return items;
}

/**
 * Photos around each check-in, searched a few at a time. A photo near
 * several check-ins goes to the latest of them only. Every requested id gets
 * an entry (empty when it isn't in `times`).
 */
export async function photosForCheckinTimes(
  immich: ImmichSettings,
  ids: string[],
  times: Map<string, Date>,
): Promise<Record<string, CheckinPhoto[]>> {
  const perCheckin = new Map<string, ImmichAssetItem[]>();
  await mapWithConcurrency([...times.entries()], IMMICH_SEARCH_CONCURRENCY, async ([checkinId, t]) => {
    try {
      perCheckin.set(checkinId, await photosAround(immich, t));
    } catch {
      perCheckin.set(checkinId, []);
    }
  });

  // Deduplicate: assign each asset to the latest check-in timestamp.
  const candidates = new Map<string, { asset: ImmichAssetItem; best: { id: string; at: number } }>();
  for (const [checkinId, assets] of perCheckin) {
    const at = times.get(checkinId)!.getTime();
    for (const asset of assets) {
      const seen = candidates.get(asset.id);
      if (!seen || at > seen.best.at) candidates.set(asset.id, { asset, best: { id: checkinId, at } });
    }
  }

  const result: Record<string, CheckinPhoto[]> = {};
  for (const id of ids) result[id] = [];
  for (const { asset, best } of candidates.values()) {
    result[best.id]?.push({ id: asset.id, thumbhash: asset.thumbhash, originalFileName: asset.originalFileName });
  }
  return result;
}

export interface DayPhoto {
  id: string;
  thumbhash: string | null;
  originalFileName: string;
  localDateTime: string;
}

/** Photos taken on a local calendar date (by the camera's local time). Throws when Immich fails. */
export async function photosForDay(immich: ImmichSettings, date: string): Promise<DayPhoto[]> {
  // Any timezone's version of the date lies within UTC-14h..UTC+14h of it;
  // the camera-local timestamp then picks out the ones from that day.
  const dayStart = new Date(`${date}T00:00:00Z`).getTime();
  const { items } = await searchMetadata(immich, {
    takenAfter: new Date(dayStart - 14 * 3600_000).toISOString(),
    takenBefore: new Date(dayStart + 38 * 3600_000).toISOString(),
    type: 'IMAGE',
    size: 1000,
    order: 'asc',
  });
  return items
    .filter((a) => typeof a.localDateTime === 'string' && a.localDateTime.startsWith(date))
    .slice(0, DAY_PHOTO_LIMIT)
    .map((a) => ({ id: a.id, thumbhash: a.thumbhash, originalFileName: a.originalFileName, localDateTime: a.localDateTime }));
}

/** Whether `date` is a real YYYY-MM-DD date. */
export function isIsoDate(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(new Date(`${date}T00:00:00Z`).getTime());
}

/** Fetch an asset's thumbnail (`thumbnail`) or larger preview (`preview`). `assetId` must already be a UUID. */
export function fetchThumbnail(immich: ImmichSettings, assetId: string, size: 'thumbnail' | 'preview'): Promise<Response> {
  return fetch(`${immich.url}/api/assets/${assetId}/thumbnail?size=${size}`, {
    headers: { 'x-api-key': immich.apiKey },
    signal: AbortSignal.timeout(IMMICH_IMAGE_TIMEOUT_MS),
  });
}

/** Raster image types an Immich image may be relayed as (never SVG or HTML: those can run script). */
const RELAYABLE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']);

/**
 * The upstream Content-Type if it is a plain raster image, else null. The
 * Immich server is whatever URL its account chose, and shared photos are
 * served on this app's origin to other people, so anything else is refused.
 */
export function safeImageType(raw: string | null | undefined): string | null {
  const type = raw?.split(';')[0].trim().toLowerCase();
  return type && RELAYABLE_IMAGE_TYPES.has(type) ? type : null;
}

/** Headers for a relayed image: no type sniffing, and inert if opened directly. */
export function setImageRelayHeaders(res: import('express').Response): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
}

/** Send an Immich image response on to the browser (privately cacheable for a day). */
export async function relayImage(upstream: Response, res: import('express').Response): Promise<void> {
  if (!upstream.ok) {
    res.status(upstream.status).type('text/plain').send('Failed to fetch thumbnail');
    return;
  }
  const contentType = safeImageType(upstream.headers.get('content-type'));
  if (!contentType) {
    res.status(502).type('text/plain').send('Immich did not return an image');
    return;
  }
  setImageRelayHeaders(res);
  res.setHeader('Content-Type', contentType);
  // private: the URL is the same for every user, but the image comes from one
  // account's own Immich, so no shared cache may store it.
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.send(Buffer.from(await upstream.arrayBuffer()));
}
