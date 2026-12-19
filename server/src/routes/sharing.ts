/**
 * /api/v1/sharing — sharing data with other accounts on this instance.
 *
 *   GET    /                         -> { outgoing, incoming }
 *   POST   /outgoing                 -> share with { username, all_types, checkin_types, share_immich,
 *                                        share_location_history }
 *   PATCH  /outgoing/:id             -> change what's shared
 *   DELETE /outgoing/:id             -> stop sharing
 *   PATCH  /incoming/:id             -> { show_checkins?, show_photos? } (the grantee's view)
 *   DELETE /incoming/:id             -> remove a share someone gave you
 *
 * Reading what someone shared (each checks the share first, then acts as
 * its owner, and only ever reads):
 *
 *   GET /from/:ownerId/item/:type/:id          -> one shared check-in (timeline row)
 *   GET /from/:ownerId/immich/photos?checkin_ids -> photos around the owner's shared check-ins
 *   GET /from/:ownerId/immich/around?checkin_ids -> the owner's photos around *your* check-ins
 *                                               you were together at
 *   GET /from/:ownerId/immich/mine?checkin_ids   -> *your* photos around the owner's shared
 *                                               check-ins you were together at
 *   GET /from/:ownerId/immich/day/:date        -> the owner's photos taken that day
 *   GET /from/:ownerId/immich/thumbnail/:assetId
 *   GET /from/:ownerId/via/<plugin route>      -> a few plugin reads for the 3D view
 *                                               (heart rate, sleep stages, album covers),
 *                                               only for shared types
 *
 * The owner's check-ins themselves come from the unified timeline with
 * `users=<ownerId>` (routes/timeline.ts).
 *
 * Proximity (see services/proximity.ts), from data each person shared:
 *
 *   GET /proximity?a=me&b=<ownerId>&from&to  -> distance samples and together spans
 *   GET /together?from&to                    -> time together with each sharer (Profile)
 *   GET /together-at?at[&lat&lng]            -> who you were with at a moment (companion
 *                                               suggestions); lat/lng add where you are now
 *
 * Faces (see services/faces.ts): which person in your Immich library is
 * which account you share with, so photos of you together count as together:
 *
 *   GET    /faces                         -> { immich, people: [{ id, username, display_name, link }] }
 *   GET    /faces/immich-people           -> the named people in your Immich library
 *   GET    /faces/immich-people/:id/thumbnail
 *   PUT    /faces/:userId                 -> { person_id, person_name } links them
 *   DELETE /faces/:userId                 -> unlinks them
 */

import { Router, Request, Response, NextFunction } from 'express';
import { currentUserId, runAsUser } from '../auth/context';
import { allPlugins } from '../plugins/registry';
import type { PluginApiMount } from 'wwp-shared';
import { isUuid, parseCheckinIdList } from '../services/batching';
import {
  deleteShare,
  findShare,
  listShares,
  parseShareInput,
  sharedTypes,
  updateIncomingPrefs,
  updateOutgoingShare,
  upsertShareByUsername,
  type Share,
} from '../services/sharing';
import {
  checkinTimestamps,
  fetchThumbnail,
  getImmichSettings,
  IMMICH_IMAGE_TIMEOUT_MS,
  isIsoDate,
  photosForCheckinTimes,
  photosForDay,
  relayImage,
} from '../services/immich';
import { queryTimeline } from './timeline';
import {
  canMeetInPhotos,
  CHECKIN_STAY_MS,
  fixAccessFor,
  hasLocationAccess,
  loadFixes,
  pairFixes,
  proximityBetween,
  togetherAtTimes,
  togetherSpans,
  TOGETHER_MS,
  withMet,
  type Fix,
  type TogetherSpan,
} from '../services/proximity';
import { connectedPeople, listFaceLinks, listImmichPeople, setFaceLink } from '../services/faces';

const router = Router();

// --- Managing shares --------------------------------------------------------

router.get('/', async (_req: Request, res: Response) => {
  try {
    res.json(await listShares(currentUserId()));
  } catch (err) {
    console.error('Error listing shares:', err);
    res.status(500).json({ error: 'Failed to list shares' });
  }
});

router.post('/outgoing', async (req: Request, res: Response) => {
  try {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    if (!username) return res.status(400).json({ error: 'Enter the username to share with' });
    const parsed = parseShareInput(req.body);
    if ('error' in parsed) return res.status(400).json({ error: parsed.error });
    const result = await upsertShareByUsername(currentUserId(), username, parsed.value);
    if ('error' in result) return res.status(result.status).json({ error: result.error });
    res.status(result.created ? 201 : 200).json({ id: result.id });
  } catch (err) {
    console.error('Error creating share:', err);
    res.status(500).json({ error: 'Failed to share' });
  }
});

router.patch('/outgoing/:id', async (req: Request, res: Response) => {
  try {
    const parsed = parseShareInput(req.body);
    if ('error' in parsed) return res.status(400).json({ error: parsed.error });
    const ok = await updateOutgoingShare(currentUserId(), String(req.params.id), parsed.value);
    if (!ok) return res.status(404).json({ error: 'Share not found' });
    res.status(204).end();
  } catch (err) {
    console.error('Error updating share:', err);
    res.status(500).json({ error: 'Failed to update share' });
  }
});

router.delete('/outgoing/:id', async (req: Request, res: Response) => {
  try {
    const ok = await deleteShare(currentUserId(), String(req.params.id), 'owner');
    if (!ok) return res.status(404).json({ error: 'Share not found' });
    res.status(204).end();
  } catch (err) {
    console.error('Error deleting share:', err);
    res.status(500).json({ error: 'Failed to stop sharing' });
  }
});

router.patch('/incoming/:id', async (req: Request, res: Response) => {
  try {
    const b = req.body ?? {};
    const prefs: { show_checkins?: boolean; show_photos?: boolean } = {};
    if (typeof b.show_checkins === 'boolean') prefs.show_checkins = b.show_checkins;
    if (typeof b.show_photos === 'boolean') prefs.show_photos = b.show_photos;
    const ok = await updateIncomingPrefs(currentUserId(), String(req.params.id), prefs);
    if (!ok) return res.status(404).json({ error: 'Share not found' });
    res.status(204).end();
  } catch (err) {
    console.error('Error updating shared view:', err);
    res.status(500).json({ error: 'Failed to update' });
  }
});

router.delete('/incoming/:id', async (req: Request, res: Response) => {
  try {
    const ok = await deleteShare(currentUserId(), String(req.params.id), 'grantee');
    if (!ok) return res.status(404).json({ error: 'Share not found' });
    res.status(204).end();
  } catch (err) {
    console.error('Error removing share:', err);
    res.status(500).json({ error: 'Failed to remove share' });
  }
});

// --- Proximity ----------------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000;
/** Longest window one proximity request covers. */
const MAX_PROXIMITY_DAYS = 70;
/** Longest period the together summary covers. */
const MAX_TOGETHER_DAYS = 4 * 366;

/** A time bound: an ISO date/time or epoch milliseconds. */
function parseTime(raw: unknown): number | null {
  if (typeof raw !== 'string' || raw === '') return null;
  const t = /^\d+$/.test(raw) ? Number(raw) : Date.parse(raw);
  return Number.isFinite(t) ? t : null;
}

// How close two people were over [from, to): each of a and b is "me" or
// someone who shares with you. Only what they share with you is used.
router.get('/proximity', async (req: Request, res: Response) => {
  try {
    const me = currentUserId();
    const from = parseTime(req.query.from);
    const to = parseTime(req.query.to);
    if (from === null || to === null || to <= from) return res.status(400).json({ error: 'from and to are required' });
    if (to - from > MAX_PROXIMITY_DAYS * DAY_MS) return res.status(400).json({ error: `At most ${MAX_PROXIMITY_DAYS} days at a time` });
    const id = (raw: unknown) => (raw === undefined || raw === 'me' ? me : String(raw));
    const [a, b] = await Promise.all([fixAccessFor(me, id(req.query.a)), fixAccessFor(me, id(req.query.b))]);
    if (!a || !b) return res.status(404).json({ error: 'Nothing shared with you by that account' });
    const result = await proximityBetween(a, b, from, to);
    res.json({
      ...result,
      // Whether there was anything to compare at all (for "no location shared").
      sources: {
        a: { checkins: a.checkins, photos: a.photos, history: a.history },
        b: { checkins: b.checkins, photos: b.photos, history: b.history },
      },
    });
  } catch (err) {
    console.error('Error computing proximity:', err);
    res.status(500).json({ error: 'Failed to work out proximity' });
  }
});

/** Sum up together spans for the Profile: totals, places, longest, by month. */
function summarizeTogether(spans: TogetherSpan[]) {
  const total = spans.reduce((sum, s) => sum + (s.end - s.start), 0);
  const days = new Set(spans.map((s) => new Date(s.start).toISOString().slice(0, 10)));
  const places = new Map<string, { name: string; count: number; total_ms: number }>();
  for (const s of spans) {
    if (!s.place) continue;
    const p = places.get(s.place) ?? { name: s.place, count: 0, total_ms: 0 };
    p.count++;
    p.total_ms += s.end - s.start;
    places.set(s.place, p);
  }
  const months = new Map<string, number>();
  for (const s of spans) {
    const m = new Date(s.start).toISOString().slice(0, 7);
    months.set(m, (months.get(m) ?? 0) + (s.end - s.start));
  }
  const longest = spans.reduce<TogetherSpan | null>((best, s) => (!best || s.end - s.start > best.end - best.start ? s : best), null);
  return {
    total_ms: total,
    span_count: spans.length,
    day_count: days.size,
    longest,
    places: [...places.values()].sort((x, y) => y.total_ms - x.total_ms).slice(0, 10),
    by_month: [...months.entries()].map(([month, ms]) => ({ month, ms })).sort((x, y) => x.month.localeCompare(y.month)),
    recent: [...spans].sort((x, y) => y.start - x.start).slice(0, 12),
  };
}

// Time together with each person who shares with you, over [from, to)
// (default: the last year).
router.get('/together', async (req: Request, res: Response) => {
  try {
    const me = currentUserId();
    const to = parseTime(req.query.to) ?? Date.now();
    const from = parseTime(req.query.from) ?? to - 365 * DAY_MS;
    if (to <= from) return res.status(400).json({ error: 'from must be before to' });
    if (to - from > MAX_TOGETHER_DAYS * DAY_MS) return res.status(400).json({ error: `At most ${MAX_TOGETHER_DAYS} days at a time` });
    const { incoming } = await listShares(me);
    const mine = (await fixAccessFor(me, me))!;
    const people = [];
    for (const share of incoming) {
      const theirs = await fixAccessFor(me, share.owner.id);
      if (!theirs) continue;
      const comparable = hasLocationAccess(theirs) || (await canMeetInPhotos(mine, theirs));
      const { together } = comparable ? await proximityBetween(mine, theirs, from, to) : { together: [] };
      people.push({
        owner: share.owner,
        comparable,
        sources: { checkins: theirs.checkins, photos: theirs.photos, history: theirs.history },
        ...summarizeTogether(together),
      });
    }
    res.json({ from, to, people });
  } catch (err) {
    console.error('Error summarizing time together:', err);
    res.status(500).json({ error: 'Failed to work out time together' });
  }
});

// Who was with you at `at`: people who share location data (check-ins or
// photos) with you and were within the together distance then. `lat`/`lng`
// add a sighting of you at that moment (a check-in being written).
router.get('/together-at', async (req: Request, res: Response) => {
  try {
    const me = currentUserId();
    const at = parseTime(req.query.at);
    if (at === null) return res.status(400).json({ error: 'at is required' });
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const here: Fix[] =
      req.query.lat !== undefined && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
        ? [{ t: at, lat, lng, kind: 'checkin' }]
        : [];
    // A check-in hours earlier still says where someone is (see toStays).
    const from = at - CHECKIN_STAY_MS;
    const to = at + 2 * TOGETHER_MS;
    const { incoming } = await listShares(me);
    if (incoming.length === 0) return res.json({ people: [] });
    const myAccess = (await fixAccessFor(me, me))!;
    const mine = [...(await loadFixes(myAccess, from, to)), ...here];
    const people = [];
    for (const share of incoming) {
      const access = await fixAccessFor(me, share.owner.id);
      if (!access) continue;
      const photos = await canMeetInPhotos(myAccess, access);
      if (!hasLocationAccess(access) && !photos) continue;
      const theirs = hasLocationAccess(access) ? await loadFixes(access, from, to) : [];
      const met = photos ? await withMet(myAccess, access, mine, theirs, from, to) : { met: [], fa: mine, fb: theirs };
      const spans = togetherSpans(met.fa, met.fb, pairFixes(met.fa, met.fb, met.met));
      const hit = spans.find((s) => s.start - TOGETHER_MS / 2 <= at && at <= s.end + TOGETHER_MS / 2);
      if (hit) people.push({ owner: share.owner, place: hit.place, closest: hit.closest });
    }
    res.json({ people });
  } catch (err) {
    console.error('Error finding who you were with:', err);
    res.status(500).json({ error: 'Failed to look up who you were with' });
  }
});

// --- Faces ------------------------------------------------------------------

router.get('/faces', async (_req: Request, res: Response) => {
  try {
    const me = currentUserId();
    const [people, links, immich] = await Promise.all([connectedPeople(me), listFaceLinks(me), getImmichSettings(me)]);
    const byUser = new Map(links.map((l) => [l.user_id, l]));
    res.json({
      immich: immich !== null,
      people: people.map((p) => {
        const link = byUser.get(p.id);
        return { ...p, link: link ? { person_id: link.person_id, person_name: link.person_name } : null };
      }),
    });
  } catch (err) {
    console.error('Error listing faces:', err);
    res.status(500).json({ error: 'Failed to list faces' });
  }
});

router.get('/faces/immich-people', async (_req: Request, res: Response) => {
  try {
    const immich = await getImmichSettings(currentUserId());
    if (!immich) return res.status(404).json({ error: 'Immich is not set up' });
    res.json({ people: await listImmichPeople(immich) });
  } catch (err) {
    console.error('Error listing Immich people:', err);
    res.status(502).json({ error: 'Could not read people from Immich' });
  }
});

router.get('/faces/immich-people/:personId/thumbnail', async (req: Request, res: Response) => {
  try {
    const personId = String(req.params.personId);
    // Interpolated into the upstream URL with the key attached: UUIDs only.
    if (!isUuid(personId)) return res.status(400).send('Invalid person id');
    const immich = await getImmichSettings(currentUserId());
    if (!immich) return res.status(404).send('Immich not configured');
    const upstream = await fetch(`${immich.url}/api/people/${personId}/thumbnail`, {
      headers: { 'x-api-key': immich.apiKey },
      signal: AbortSignal.timeout(IMMICH_IMAGE_TIMEOUT_MS),
    });
    await relayImage(upstream, res);
  } catch (err) {
    console.error('Error proxying Immich person thumbnail:', err);
    res.status(502).send('Failed to fetch person photo');
  }
});

router.put('/faces/:userId', async (req: Request, res: Response) => {
  try {
    const personId = typeof req.body?.person_id === 'string' ? req.body.person_id : '';
    const personName = typeof req.body?.person_name === 'string' ? req.body.person_name.trim() || null : null;
    if (!personId) return res.status(400).json({ error: 'person_id is required' });
    const result = await setFaceLink(currentUserId(), String(req.params.userId), personId, personName);
    if ('error' in result) return res.status(result.status).json({ error: result.error });
    res.status(204).end();
  } catch (err) {
    console.error('Error linking a face:', err);
    res.status(500).json({ error: 'Failed to save' });
  }
});

router.delete('/faces/:userId', async (req: Request, res: Response) => {
  try {
    const result = await setFaceLink(currentUserId(), String(req.params.userId), null, null);
    if ('error' in result) return res.status(result.status).json({ error: result.error });
    res.status(204).end();
  } catch (err) {
    console.error('Error unlinking a face:', err);
    res.status(500).json({ error: 'Failed to save' });
  }
});

// --- Reading shared data ----------------------------------------------------

/** The share from :ownerId to the signed-in user, set by requireShare. */
function shareOf(res: Response): Share {
  return res.locals.share as Share;
}

/** 404 unless :ownerId currently shares with the signed-in user. */
async function requireShare(req: Request, res: Response, next: NextFunction) {
  try {
    const share = await findShare(String(req.params.ownerId), currentUserId());
    if (!share) return res.status(404).json({ error: 'Nothing shared with you by that account' });
    res.locals.share = share;
    next();
  } catch (err) {
    next(err);
  }
}

/** 404 unless the share includes the owner's Immich library. */
function requireImmichShare(_req: Request, res: Response, next: NextFunction) {
  if (!shareOf(res).shareImmich) return res.status(404).json({ error: 'Photos are not shared with you' });
  next();
}

const from = Router({ mergeParams: true });
router.use('/from/:ownerId', requireShare, from);

// One shared check-in, as a timeline row (for the read-only detail page).
from.get('/item/:type/:id', async (req: Request, res: Response) => {
  try {
    const share = shareOf(res);
    const type = String(req.params.type);
    const id = String(req.params.id);
    const types = sharedTypes(share);
    if (!types.has(type) || !isUuid(id)) return res.status(404).json({ error: 'Check-in not found' });
    const rows = await queryTimeline({
      sources: [{ userId: share.ownerId, types }],
      from: null,
      to: null,
      q: null,
      companion: null,
      types: new Set([type]),
      pluginFilterParams: new Map(),
      limit: 1,
      offset: 0,
      ids: [id],
    });
    if (rows.length === 0) return res.status(404).json({ error: 'Check-in not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error('Error reading shared check-in:', err);
    res.status(500).json({ error: 'Failed to load check-in' });
  }
});

// Photos around the owner's shared check-ins (only check-ins of shared types).
from.get('/immich/photos', requireImmichShare, async (req: Request, res: Response) => {
  try {
    const share = shareOf(res);
    const ids = parseCheckinIdList(req.query.checkin_ids);
    const immich = await getImmichSettings(share.ownerId);
    const empty = Object.fromEntries(ids.map((id) => [id, []]));
    if (ids.length === 0 || !immich) return res.json(empty);
    const times = await checkinTimestamps(share.ownerId, ids, sharedTypes(share));
    res.json(await photosForCheckinTimes(immich, ids, times));
  } catch (err) {
    console.error('Error fetching shared photos:', err);
    res.status(500).json({ error: 'Failed to fetch photos' });
  }
});

// The owner's photos taken around the signed-in user's own check-ins.
from.get('/immich/around', requireImmichShare, async (req: Request, res: Response) => {
  try {
    const share = shareOf(res);
    const ids = parseCheckinIdList(req.query.checkin_ids);
    const immich = await getImmichSettings(share.ownerId);
    const empty = Object.fromEntries(ids.map((id) => [id, []]));
    if (ids.length === 0 || !immich) return res.json(empty);
    // Your own check-ins: their times come from your account. Only those
    // you were together at (proximity), so photos from elsewhere stay off.
    const me = currentUserId();
    const times = await checkinTimestamps(me, ids);
    const together = await togetherAtTimes(me, share.ownerId, times);
    res.json(await photosForCheckinTimes(immich, ids, onlyKeys(times, together)));
  } catch (err) {
    console.error('Error fetching shared photos around check-ins:', err);
    res.status(500).json({ error: 'Failed to fetch photos' });
  }
});

// Your own photos taken around the owner's shared check-ins you were
// together at (proximity). Read from your Immich, so no Immich share needed.
from.get('/immich/mine', async (req: Request, res: Response) => {
  try {
    const share = shareOf(res);
    const me = currentUserId();
    const ids = parseCheckinIdList(req.query.checkin_ids);
    const immich = await getImmichSettings(me);
    const empty = Object.fromEntries(ids.map((id) => [id, []]));
    if (ids.length === 0 || !immich) return res.json(empty);
    const times = await checkinTimestamps(share.ownerId, ids, sharedTypes(share));
    const together = await togetherAtTimes(me, share.ownerId, times);
    res.json(await photosForCheckinTimes(immich, ids, onlyKeys(times, together)));
  } catch (err) {
    console.error('Error fetching your photos around shared check-ins:', err);
    res.status(500).json({ error: 'Failed to fetch photos' });
  }
});

function onlyKeys<V>(map: Map<string, V>, keep: Set<string>): Map<string, V> {
  return new Map([...map].filter(([k]) => keep.has(k)));
}

from.get('/immich/day/:date', requireImmichShare, async (req: Request, res: Response) => {
  try {
    const date = String(req.params.date);
    if (!isIsoDate(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
    const immich = await getImmichSettings(shareOf(res).ownerId);
    if (!immich) return res.json({ enabled: false, assets: [] });
    res.json({ enabled: true, assets: await photosForDay(immich, date) });
  } catch (err) {
    console.error('Error fetching shared photos for a day:', err);
    res.status(502).json({ error: 'Failed to fetch photos' });
  }
});

from.get('/immich/thumbnail/:assetId', requireImmichShare, async (req: Request, res: Response) => {
  try {
    const assetId = req.params.assetId;
    // Interpolated into the upstream URL with the owner's key attached.
    if (!isUuid(assetId)) return res.status(400).send('Invalid asset id');
    const immich = await getImmichSettings(shareOf(res).ownerId);
    if (!immich) return res.status(404).send('Immich not configured');
    const size = req.query.size === 'preview' ? 'preview' : 'thumbnail';
    await relayImage(await fetchThumbnail(immich, assetId, size), res);
  } catch (err) {
    console.error('Error proxying shared Immich thumbnail:', err);
    res.status(500).send('Failed to fetch thumbnail');
  }
});

// --- Plugin reads for the 3D view -------------------------------------------

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
/**
 * The only plugin routes a grantee may read as the owner, each needing its
 * check-in type to be shared. Everything else under /via is a 404.
 */
const VIA_ROUTES: { pattern: RegExp; type: string }[] = [
  { pattern: /^\/health\/series$/, type: 'health' },
  { pattern: new RegExp(`^/sleep-entries/${UUID}/night$`, 'i'), type: 'sleep' },
  { pattern: new RegExp(`^/music/sessions/${UUID}/tracks$`, 'i'), type: 'music' },
  { pattern: new RegExp(`^/music/albums/${UUID}/art$`, 'i'), type: 'music' },
  // Calendar: upcoming events (Home's Upcoming strip) and one event's page.
  // These routes only cover "show on timeline" calendars and leave out matched check-ins.
  { pattern: /^\/calendar\/shared\/upcoming$/, type: 'calendar' },
  { pattern: new RegExp(`^/calendar/shared/events/${UUID}$`, 'i'), type: 'calendar' },
];

function apiMounts(): PluginApiMount[] {
  return allPlugins().flatMap((p) => {
    const api = p.server.api;
    return api ? (Array.isArray(api) ? api : [api]) : [];
  });
}

from.use('/via', (req: Request, res: Response, next: NextFunction) => {
  const share = shareOf(res);
  const path = req.path;
  const route = req.method === 'GET' ? VIA_ROUTES.find((r) => r.pattern.test(path)) : undefined;
  const mount = route && sharedTypes(share).has(route.type)
    ? apiMounts().find((m) => !m.public && path.startsWith(`${m.mount}/`))
    : undefined;
  if (!mount) return res.status(404).json({ error: 'Not found' });
  const q = req.url.indexOf('?');
  req.url = path.slice(mount.mount.length) + (q >= 0 ? req.url.slice(q) : '');
  // The plugin's own handler, acting as the owner.
  runAsUser(share.ownerId, () => mount.router(req, res, next));
});

export const sharingRouter = router;
