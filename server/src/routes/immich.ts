import { Router, Request, Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { currentUserId } from '../auth/context';
import { config } from '../config';
import { isUuid, parseCheckinIdList } from '../services/batching';
import {
  checkinTimestamps,
  fetchThumbnail,
  getImmichSettings as immichSettingsFor,
  IMMICH_IMAGE_TIMEOUT_MS,
  IMMICH_TIMEOUT_MS,
  isIsoDate,
  photosForCheckinTimes,
  photosForDay,
  relayImage,
  safeImageType,
  setImageRelayHeaders,
} from '../services/immich';

const router = Router();

// Everything here uses the signed-in user's own Immich server and key, and
// only resolves check-ins that belong to that user. (Photos someone shared
// are served by routes/sharing.ts.)

// Person-photo disk cache: a featured person photo rarely changes, so keep it
// for a day; a "no such person" miss is re-checked after an hour.
const PERSON_PHOTO_TTL_MS = 24 * 60 * 60 * 1000;
const PERSON_MISS_TTL_MS = 60 * 60 * 1000;

function getImmichSettings() {
  return immichSettingsFor(currentUserId());
}

// GET /photos/:checkinId - search Immich for photos around a check-in time
router.get('/photos/:checkinId', async (req: Request, res: Response) => {
  try {
    const checkinId = String(req.params.checkinId);
    const immich = await getImmichSettings();
    if (!immich) return res.json({ assets: [] });

    // Anchor timestamp (any check-in type — location, mood, sleep, tracks,
    // ... — each resolves its rows via its plugin hook).
    const times = await checkinTimestamps(currentUserId(), [checkinId]);
    if (times.size === 0) return res.status(404).json({ error: 'Check-in not found' });

    const photos = await photosForCheckinTimes(immich, [checkinId], times);
    res.json({ assets: photos[checkinId] ?? [] });
  } catch (err) {
    console.error('Error fetching Immich photos:', err);
    res.json({ assets: [] });
  }
});

// GET /day/:date - photos taken on a local calendar date (by the camera's
// local time), for the day summary page.
router.get('/day/:date', async (req: Request, res: Response) => {
  try {
    const date = String(req.params.date);
    if (!isIsoDate(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
    const immich = await getImmichSettings();
    if (!immich) return res.json({ enabled: false, assets: [] });
    res.json({ enabled: true, assets: await photosForDay(immich, date) });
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

    const times = await checkinTimestamps(currentUserId(), checkinIds);
    res.json(await photosForCheckinTimes(immich, checkinIds, times));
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
    await relayImage(await fetchThumbnail(immich, assetId, size), res);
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
          // Cached before types were checked: serve anything odd as a JPEG.
          setImageRelayHeaders(res);
          res.setHeader('Content-Type', safeImageType(meta.contentType) ?? 'image/jpeg');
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
    const contentType = safeImageType(thumb.headers.get('content-type') || 'image/jpeg');
    if (!contentType) {
      console.error('Immich person thumbnail was not an image:', thumb.headers.get('content-type'));
      return res.status(502).send('Failed to fetch person photo');
    }
    const buf = Buffer.from(await thumb.arrayBuffer());

    const file = `${key}.${photoExt(contentType)}`;
    await writeFileAtomic(path.join(dir, file), buf);
    await writeFileAtomic(
      metaPath,
      JSON.stringify({ found: true, personId, contentType, file, fetchedAt: now } satisfies PersonPhotoMeta)
    );

    setImageRelayHeaders(res);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(buf);
  } catch (err) {
    console.error('Error fetching person photo:', err);
    res.status(502).send('Failed to fetch person photo');
  }
});

export const immichRouter = router;
