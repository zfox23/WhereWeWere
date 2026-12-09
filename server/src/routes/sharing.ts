/**
 * /api/v1/sharing — sharing data with other accounts on this instance.
 *
 *   GET    /                         -> { outgoing, incoming }
 *   POST   /outgoing                 -> share with { username, all_types, checkin_types, share_immich }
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
 *   GET /from/:ownerId/immich/day/:date        -> the owner's photos taken that day
 *   GET /from/:ownerId/immich/thumbnail/:assetId
 *
 * The owner's check-ins themselves come from the unified timeline with
 * `users=<ownerId>` (routes/timeline.ts).
 */

import { Router, Request, Response, NextFunction } from 'express';
import { currentUserId } from '../auth/context';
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
  isIsoDate,
  photosForCheckinTimes,
  photosForDay,
  relayImage,
} from '../services/immich';
import { queryTimeline } from './timeline';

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
    // Your own check-ins: their times come from your account.
    const times = await checkinTimestamps(currentUserId(), ids);
    res.json(await photosForCheckinTimes(immich, ids, times));
  } catch (err) {
    console.error('Error fetching shared photos around check-ins:', err);
    res.status(500).json({ error: 'Failed to fetch photos' });
  }
});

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

export const sharingRouter = router;
