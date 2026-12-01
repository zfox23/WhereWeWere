import { Router, Request, Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { query } from '../db';
import { ownedCheckinTypes, pluginTimestampUnion } from '../plugins/registry';
import { currentUserId } from '../auth/context';
import { config } from '../config';
import { isUuid, mapWithConcurrency, parseCheckinIdList } from '../services/batching';

// Without a timeout a hung Immich holds the request open forever.
const IMMICH_TIMEOUT_MS = 15_000;
const IMMICH_IMAGE_TIMEOUT_MS = 30_000;
// Per-check-in searches run a few at a time rather than all at once.
const IMMICH_SEARCH_CONCURRENCY = 6;

const router = Router();

// Everything here uses the signed-in user's own Immich server and key, and
// only resolves check-ins that belong to that user.

// Person-photo disk cache: a featured person photo rarely changes, so keep it
// for a day; a "no such person" miss is re-checked after an hour.
const PERSON_PHOTO_TTL_MS = 24 * 60 * 60 * 1000;
const PERSON_MISS_TTL_MS = 60 * 60 * 1000;

/**
 * Anchor timestamps (id, checked_in_at) for those of `ids` that are the
 * user's own check-ins; another user's check-in is treated as missing.
 */
async function ownCheckinTimestamps(ids: string[]): Promise<{ id: string; checked_in_at: string }[]> {
  const owned = await ownedCheckinTypes(currentUserId(), ids);
  if (owned.size === 0) return [];
  const result = await query(
    `${pluginTimestampUnion('       ')}`,
    [[...owned.keys()]]
  );
  return result.rows;
}

async function getImmichSettings(): Promise<{ url: string; apiKey: string } | null> {
  const result = await query(
    'SELECT immich_url, immich_api_key FROM user_settings WHERE user_id = $1',
    [currentUserId()]
  );
  const row = result.rows[0];
  if (!row?.immich_url || !row?.immich_api_key) return null;
  return { url: row.immich_url.replace(/\/+$/, ''), apiKey: row.immich_api_key };
}

// GET /photos/:checkinId - search Immich for photos around a check-in time
router.get('/photos/:checkinId', async (req: Request, res: Response) => {
  try {
    const { checkinId } = req.params;

    const immich = await getImmichSettings();
    if (!immich) return res.json({ assets: [] });

    // Get anchor timestamp (any check-in type — location, mood, sleep,
    // tracks, ... — each resolves its rows via its plugin hook).
    const checkinRows = await ownCheckinTimestamps([String(checkinId)]);
    if (checkinRows.length === 0) {
      return res.status(404).json({ error: 'Check-in not found' });
    }

    const t = new Date(checkinRows[0].checked_in_at);
    const takenAfter = new Date(t.getTime() - 20 * 60 * 1000).toISOString();
    const takenBefore = new Date(t.getTime() + 2 * 60 * 60 * 1000).toISOString();

    const response = await fetch(`${immich.url}/api/search/metadata`, {
      signal: AbortSignal.timeout(IMMICH_TIMEOUT_MS),
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': immich.apiKey,
      },
      body: JSON.stringify({
        takenAfter,
        takenBefore,
        type: 'IMAGE',
        size: 20,
        order: 'asc',
      }),
    });

    if (!response.ok) {
      console.error('Immich search failed:', response.status, await response.text());
      return res.json({ assets: [] });
    }

    const data = await response.json() as {
      assets?: { items?: { id: string; thumbhash: string | null; originalFileName: string }[] };
    };

    const assets = (data.assets?.items || []).map((a) => ({
      id: a.id,
      thumbhash: a.thumbhash,
      originalFileName: a.originalFileName,
    }));

    res.json({ assets });
  } catch (err) {
    console.error('Error fetching Immich photos:', err);
    res.json({ assets: [] });
  }
});

interface ImmichAssetItem {
  id: string;
  thumbhash: string | null;
  originalFileName: string;
  localDateTime: string;
}

const DAY_PHOTO_LIMIT = 200;

// GET /day/:date - photos taken on a local calendar date (by the camera's
// local time), for the day summary page.
router.get('/day/:date', async (req: Request, res: Response) => {
  try {
    const date = String(req.params.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00Z`).getTime())) {
      return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
    }
    const immich = await getImmichSettings();
    if (!immich) return res.json({ enabled: false, assets: [] });
    // Any timezone's version of the date lies within UTC-14h..UTC+14h of it;
    // the camera-local timestamp then picks out the ones from that day.
    const dayStart = new Date(`${date}T00:00:00Z`).getTime();
    const response = await fetch(`${immich.url}/api/search/metadata`, {
      signal: AbortSignal.timeout(IMMICH_TIMEOUT_MS),
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': immich.apiKey },
      body: JSON.stringify({
        takenAfter: new Date(dayStart - 14 * 3600_000).toISOString(),
        takenBefore: new Date(dayStart + 38 * 3600_000).toISOString(),
        type: 'IMAGE',
        size: 1000,
        order: 'asc',
      }),
    });
    if (!response.ok) return res.status(502).json({ error: 'Immich search failed' });
    const data = await response.json() as { assets?: { items?: ImmichAssetItem[] } };
    const assets = (data.assets?.items ?? [])
      .filter((a) => typeof a.localDateTime === 'string' && a.localDateTime.startsWith(date))
      .slice(0, DAY_PHOTO_LIMIT)
      .map((a) => ({ id: a.id, thumbhash: a.thumbhash, originalFileName: a.originalFileName, localDateTime: a.localDateTime }));
    res.json({ enabled: true, assets });
  } catch (err) {
    console.error('Error fetching Immich photos for a day:', err);
    res.status(502).json({ error: 'Failed to fetch photos' });
  }
});

// GET /photos - batch search Immich for photos around multiple check-ins, with deduplication
router.get('/photos', async (req: Request, res: Response) => {
  try {
    const checkinIds = parseCheckinIdList(req.query.checkin_ids);
    if (checkinIds.length === 0) return res.json({});

    const immich = await getImmichSettings();
    if (!immich) {
      const empty: Record<string, never[]> = {};
      for (const id of checkinIds) empty[id] = [];
      return res.json(empty);
    }

    // Fetch all anchor timestamps across all check-in types (each resolves
    // its rows via its plugin hook).
    const checkinRows = await ownCheckinTimestamps(checkinIds);

    const checkinTimes = new Map<string, Date>();
    for (const row of checkinRows) {
      checkinTimes.set(row.id, new Date(row.checked_in_at));
    }

    // For each check-in, search Immich in parallel
    const perCheckinAssets = new Map<string, ImmichAssetItem[]>();

    await mapWithConcurrency(
      Array.from(checkinTimes.entries()),
      IMMICH_SEARCH_CONCURRENCY,
      async ([checkinId, t]) => {
        const takenAfter = new Date(t.getTime() - 20 * 60 * 1000).toISOString();
        const takenBefore = new Date(t.getTime() + 2 * 60 * 60 * 1000).toISOString();

        try {
          const response = await fetch(`${immich.url}/api/search/metadata`, {
            signal: AbortSignal.timeout(IMMICH_TIMEOUT_MS),
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': immich.apiKey,
            },
            body: JSON.stringify({
              takenAfter,
              takenBefore,
              type: 'IMAGE',
              size: 20,
              order: 'asc',
            }),
          });

          if (response.ok) {
            const data = await response.json() as {
              assets?: { items?: ImmichAssetItem[] };
            };
            perCheckinAssets.set(checkinId, data.assets?.items || []);
          } else {
            perCheckinAssets.set(checkinId, []);
          }
        } catch {
          perCheckinAssets.set(checkinId, []);
        }
      }
    );

    // Deduplicate: assign each asset to the latest check-in timestamp.
    // Build map of assetId -> { asset, candidates: [{ checkinId, checkinTime }] }
    const assetCandidates = new Map<
      string,
      { asset: ImmichAssetItem; candidates: { checkinId: string; checkinTime: number }[] }
    >();

    for (const [checkinId, assets] of perCheckinAssets) {
      const checkinTime = checkinTimes.get(checkinId)!.getTime();
      for (const asset of assets) {
        if (!assetCandidates.has(asset.id)) {
          assetCandidates.set(asset.id, { asset, candidates: [] });
        }
        assetCandidates.get(asset.id)!.candidates.push({ checkinId, checkinTime });
      }
    }

    // Assign each asset to the latest check-in
    const result: Record<string, { id: string; thumbhash: string | null; originalFileName: string }[]> = {};
    for (const id of checkinIds) result[id] = [];

    for (const [, { asset, candidates }] of assetCandidates) {
      candidates.sort((a, b) => b.checkinTime - a.checkinTime);
      const bestCheckinId = candidates[0].checkinId;
      if (result[bestCheckinId]) {
        result[bestCheckinId].push({
          id: asset.id,
          thumbhash: asset.thumbhash,
          originalFileName: asset.originalFileName,
        });
      }
    }

    res.json(result);
  } catch (err) {
    console.error('Error batch fetching Immich photos:', err);
    res.status(500).json({ error: 'Failed to fetch photos' });
  }
});

// GET /thumbnail/:assetId - proxy an Immich thumbnail
router.get('/thumbnail/:assetId', async (req: Request, res: Response) => {
  try {
    const { assetId } = req.params;
    // The id is interpolated into the upstream URL (with the user's API key
    // attached): anything but a UUID could address a different Immich endpoint.
    if (!isUuid(assetId)) return res.status(400).send('Invalid asset id');

    const immich = await getImmichSettings();
    if (!immich) return res.status(404).send('Immich not configured');

    const size = req.query.size === 'preview' ? 'preview' : 'thumbnail';
    const response = await fetch(
      `${immich.url}/api/assets/${assetId}/thumbnail?size=${size}`,
      {
        headers: { 'x-api-key': immich.apiKey },
        signal: AbortSignal.timeout(IMMICH_IMAGE_TIMEOUT_MS),
      }
    );

    if (!response.ok) {
      return res.status(response.status).send('Failed to fetch thumbnail');
    }

    const contentType = response.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    // private: the URL is the same for every user, but the image comes from
    // this user's own Immich, so no shared cache may store it.
    res.setHeader('Cache-Control', 'private, max-age=86400');

    const buffer = Buffer.from(await response.arrayBuffer());
    res.send(buffer);
  } catch (err) {
    console.error('Error proxying Immich thumbnail:', err);
    res.status(500).send('Failed to fetch thumbnail');
  }
});

// --- Person (companion) featured photos -------------------------------------

interface PersonPhotoMeta {
  found: boolean;
  personId?: string;
  contentType?: string;
  /** Cache file name (relative to the cache dir), present when found. */
  file?: string;
  fetchedAt: number;
}

function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Cache key unique per normalized name (slug for readability, hash to avoid collisions). */
function personCacheKey(name: string): string {
  const norm = normalizeName(name);
  const slug = norm.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'unknown';
  const hash = createHash('sha1').update(norm).digest('hex').slice(0, 10);
  return `${slug}-${hash}`;
}

/**
 * Cache files live in a per-user directory: each user has their own Immich
 * (and their own "Sam"), so one user's lookup must never serve another's.
 */
function personCachePath(userId: string, name: string): { dir: string; key: string; meta: string } {
  const key = personCacheKey(name);
  const dir = path.join(config.dataDir, 'cache', 'immich-people', userId);
  return { dir, key, meta: path.join(dir, `${key}.json`) };
}

/**
 * Immich's name search is a fuzzy substring match, so "Sam" also returns
 * "Samantha" and the order is not stable. Only accept a case-insensitive exact
 * name match; among several people with the identical name pick the lowest id
 * so the choice is deterministic.
 */
function pickPerson(people: { id: string; name: string }[], name: string) {
  const want = normalizeName(name);
  return people
    .filter((p) => typeof p?.name === 'string' && normalizeName(p.name) === want)
    .sort((a, b) => a.id.localeCompare(b.id))[0];
}

async function writeFileAtomic(file: string, data: string | Buffer) {
  const tmp = `${file}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
  await fs.writeFile(tmp, data);
  await fs.rename(tmp, file);
}

function photoExt(contentType: string | null): string {
  switch (contentType) {
    case 'image/png': return 'png';
    case 'image/webp': return 'webp';
    case 'image/gif': return 'gif';
    default: return 'jpg';
  }
}

async function readPersonMeta(metaPath: string): Promise<PersonPhotoMeta | null> {
  try {
    return JSON.parse(await fs.readFile(metaPath, 'utf8')) as PersonPhotoMeta;
  } catch {
    return null;
  }
}

/**
 * GET /person-photo?name=John%20Doe — the featured photo of the Immich
 * person whose name exactly matches (used next to companion names). Disk-cached under
 * `<dataDir>/cache/immich-people/<userId>/`; the browser is told to cache it for an
 * hour so re-renders don't even reach the server.
 */
router.get('/person-photo', async (req: Request, res: Response) => {
  const name = typeof req.query.name === 'string' ? req.query.name.trim() : '';
  if (!name) return res.status(400).send('Missing name');

  const immich = await getImmichSettings();
  if (!immich) return res.status(404).send('Immich not configured');

  const { dir, key, meta: metaPath } = personCachePath(currentUserId(), name);
  const now = Date.now();

  try {
    // Serve from the disk cache while it is fresh.
    const meta = await readPersonMeta(metaPath);
    if (meta && now - meta.fetchedAt < (meta.found ? PERSON_PHOTO_TTL_MS : PERSON_MISS_TTL_MS)) {
      if (meta.found && meta.file) {
        try {
          const img = await fs.readFile(path.join(dir, meta.file));
          res.setHeader('Content-Type', meta.contentType || 'image/jpeg');
          res.setHeader('Cache-Control', 'private, max-age=3600');
          return res.send(img);
        } catch {
          // Cache image vanished (e.g. data dir wiped) — fall through and refetch.
        }
      } else {
        res.setHeader('Cache-Control', 'private, max-age=300');
        return res.status(404).send('Person not found');
      }
    }

    // 1. Search for the person by name to get their ID.
    const search = await fetch(
      `${immich.url}/api/search/person?name=${encodeURIComponent(name)}`,
      { headers: { 'x-api-key': immich.apiKey }, signal: AbortSignal.timeout(IMMICH_TIMEOUT_MS) }
    );
    if (!search.ok) {
      console.error('Immich person search failed:', search.status);
      return res.status(502).send('Immich person search failed');
    }
    const people = (await search.json()) as { id: string; name: string }[];

    await fs.mkdir(dir, { recursive: true });
    const person = pickPerson(people ?? [], name);
    if (!person) {
      // Negative cache so absent people don't hit Immich on every render.
      await writeFileAtomic(metaPath, JSON.stringify({ found: false, fetchedAt: now } satisfies PersonPhotoMeta));
      res.setHeader('Cache-Control', 'private, max-age=300');
      return res.status(404).send('Person not found');
    }

    // 2. Fetch the person's featured thumbnail.
    const personId = person.id;
    const thumb = await fetch(`${immich.url}/api/people/${encodeURIComponent(personId)}/thumbnail`, {
      headers: { 'x-api-key': immich.apiKey },
      signal: AbortSignal.timeout(IMMICH_IMAGE_TIMEOUT_MS),
    });
    if (!thumb.ok) {
      console.error('Immich person thumbnail failed:', thumb.status);
      return res.status(502).send('Failed to fetch person photo');
    }
    const contentType = thumb.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await thumb.arrayBuffer());

    const file = `${key}.${photoExt(contentType)}`;
    await writeFileAtomic(path.join(dir, file), buf);
    await writeFileAtomic(
      metaPath,
      JSON.stringify({ found: true, personId, contentType, file, fetchedAt: now } satisfies PersonPhotoMeta)
    );

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(buf);
  } catch (err) {
    console.error('Error fetching person photo:', err);
    res.status(502).send('Failed to fetch person photo');
  }
});

export const immichRouter = router;
