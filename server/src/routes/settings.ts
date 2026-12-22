import express, { Router, Request, Response } from 'express';
import { pool, query } from '../db';
import {
  applyReconciliationUpdate,
  getTimestampReconciliationSuggestions,
  reconciliationOwnership,
  type TimestampReconciliationUpdate,
} from '../services/timestampReconciliation';

import { isMaskedSecret, maskSecret, normalizeLaneColors, validateAppearancePatch, validateLaneColors } from 'wwp-shared';
import { normalizeServiceUrl } from '../services/serviceUrl';
import { currentUserId, preserveUserContext } from '../auth/context';
import {
  MAX_WALLPAPER_BYTES,
  WALLPAPER_CONTENT_TYPES,
  deleteWallpaper,
  findWallpaper,
  saveWallpaper,
  sniffImageType,
  wallpaperContentType,
} from '../services/wallpaper';

// The signed-in user's own settings. Username/display name changes live at
// PUT /api/v1/auth/profile.
const router = Router();

const DISTANCE_UNITS = new Set(['metric', 'imperial']);
const TIMELINE_DENSITIES = new Set(['comfortable', 'compact']);
const DEFAULT_SYSTEM_LIGHT_THEME = 'sunrise';
const DEFAULT_SYSTEM_DARK_THEME = 'midnight';

// GET / - get user settings
router.get('/', async (_req: Request, res: Response) => {
  try {
    const result = await query(
      `SELECT u.username, u.email, u.display_name,
              us.dawarich_url, us.dawarich_api_key,
              us.immich_url, us.immich_api_key,
              COALESCE(us.theme, 'system') AS theme,
                    COALESCE(us.system_light_theme, $2) AS system_light_theme,
                    COALESCE(us.system_dark_theme, $3) AS system_dark_theme,
                    COALESCE(us.distance_unit, 'metric') AS distance_unit,
              COALESCE(us.timeline_density, 'comfortable') AS timeline_density,
              COALESCE(us.appearance, '{}'::jsonb) AS appearance,
              us.lane_colors
       FROM users u
       LEFT JOIN user_settings us ON us.user_id = u.id
       WHERE u.id = $1`,
      [currentUserId(), DEFAULT_SYSTEM_LIGHT_THEME, DEFAULT_SYSTEM_DARK_THEME]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(settingsView(result.rows[0]));
  } catch (err) {
    console.error('Error getting settings:', err);
    res.status(500).json({ error: 'Failed to get settings' });
  }
});

router.get('/timestamp-reconciliation', async (_req: Request, res: Response) => {
  try {
    const result = await getTimestampReconciliationSuggestions(currentUserId());
    res.json(result);
  } catch (err) {
    console.error('Error scanning timestamp reconciliation suggestions:', err);
    res.status(500).json({ error: 'Failed to scan timestamp reconciliation suggestions' });
  }
});

// PUT / - update integration settings
// Order matches the $13.. flag parameters in the settings upsert below.
const CLEARABLE_SETTINGS = [
  'dawarich_url', 'dawarich_api_key', 'immich_url', 'immich_api_key',
] as const;

/** Settings as a browser may see them: API keys are masked. */
function settingsView(row: Record<string, unknown>) {
  return {
    ...row,
    dawarich_api_key: maskSecret(row.dawarich_api_key),
    immich_api_key: maskSecret(row.immich_api_key),
    lane_colors: normalizeLaneColors(row.lane_colors),
  };
}

router.put('/', async (req: Request, res: Response) => {
  try {
    const {
      dawarich_url, dawarich_api_key,
      immich_url, immich_api_key,
      theme, system_light_theme, system_dark_theme,
      distance_unit,
      timeline_density,
      appearance,
      lane_colors,
    } = req.body;

    // The server fetches this URL (also for people the user shares with), so
    // it must be a plain http(s) base; empty or null clears it.
    let immichUrl: string | null = immich_url ?? null;
    if (typeof immich_url === 'string' && immich_url.trim() !== '') {
      immichUrl = normalizeServiceUrl(immich_url);
      if (!immichUrl) {
        return res.status(400).json({ error: 'Immich URL must be an http(s) address with no ?, # or user:password@' });
      }
    } else if (immich_url !== undefined && immich_url !== null && typeof immich_url !== 'string') {
      return res.status(400).json({ error: 'immich_url must be a string' });
    }

    // 3D Timeline lane colours: replaced whole when present.
    let laneColors: string | null = null;
    if (typeof lane_colors !== 'undefined' && lane_colors !== null) {
      const validated = validateLaneColors(lane_colors);
      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }
      laneColors = JSON.stringify(validated.value);
    }

    // Partial appearance patch, merged into the stored object below.
    let appearancePatch: string | null = null;
    if (typeof appearance !== 'undefined' && appearance !== null) {
      const validated = validateAppearancePatch(appearance);
      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }
      appearancePatch = JSON.stringify(validated.value);
    }

    if (typeof distance_unit !== 'undefined' && !DISTANCE_UNITS.has(distance_unit)) {
      return res.status(400).json({ error: 'distance_unit must be either "metric" or "imperial"' });
    }

    if (typeof timeline_density !== 'undefined' && !TIMELINE_DENSITIES.has(timeline_density)) {
      return res.status(400).json({ error: 'timeline_density must be either "comfortable" or "compact"' });
    }

    const result = await query(
      `INSERT INTO user_settings (
        user_id,
        dawarich_url,
        dawarich_api_key,
        immich_url,
        immich_api_key,
        theme,
        system_light_theme,
        system_dark_theme,
        distance_unit,
        timeline_density,
        appearance,
        lane_colors)
       VALUES ($1, $2, $3, $4, $5,
               $6, COALESCE($7, $11), COALESCE($8, $12), $9,
               $10,
               COALESCE($17::jsonb, '{}'::jsonb), $18::jsonb)
       ON CONFLICT (user_id) DO UPDATE SET
         dawarich_url = CASE WHEN $13::boolean THEN $2 ELSE user_settings.dawarich_url END,
         dawarich_api_key = CASE WHEN $14::boolean THEN $3 ELSE user_settings.dawarich_api_key END,
         immich_url = CASE WHEN $15::boolean THEN $4 ELSE user_settings.immich_url END,
         immich_api_key = CASE WHEN $16::boolean THEN $5 ELSE user_settings.immich_api_key END,
         theme = COALESCE($6, user_settings.theme),
         system_light_theme = COALESCE($7, user_settings.system_light_theme, $11),
         system_dark_theme = COALESCE($8, user_settings.system_dark_theme, $12),
         distance_unit = COALESCE($9, user_settings.distance_unit),
         timeline_density = COALESCE($10, user_settings.timeline_density),
         appearance = COALESCE(user_settings.appearance, '{}'::jsonb) || COALESCE($17::jsonb, '{}'::jsonb),
         lane_colors = COALESCE($18::jsonb, user_settings.lane_colors),
         updated_at = NOW()
       RETURNING *`,
      [
        currentUserId(),
        dawarich_url ?? null,
        isMaskedSecret(dawarich_api_key) ? null : dawarich_api_key ?? null,
        immichUrl,
        isMaskedSecret(immich_api_key) ? null : immich_api_key ?? null,
        theme ?? null,
        system_light_theme ?? null,
        system_dark_theme ?? null,
        distance_unit ?? null,
        timeline_density ?? null,
        DEFAULT_SYSTEM_LIGHT_THEME,
        DEFAULT_SYSTEM_DARK_THEME,
        // $13..$16: for the integration text fields an explicit null/'' in the
        // body clears the stored value; an absent key keeps it, and so does a
        // masked API key (the form didn't change it).
        ...CLEARABLE_SETTINGS.map((key) => key in req.body && !isMaskedSecret(req.body[key])),
        // $17: validated appearance patch (JSON) or null to leave it alone.
        appearancePatch,
        // $18: validated lane colours (JSON) or null to leave them alone.
        laneColors,
      ]
    );

    res.json(settingsView(result.rows[0]));
  } catch (err) {
    console.error('Error updating settings:', err);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

router.post('/timestamp-reconciliation/apply', async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const updates = Array.isArray(req.body?.updates) ? req.body.updates as TimestampReconciliationUpdate[] : [];

    if (updates.length === 0) {
      return res.status(400).json({ error: 'updates must contain at least one item' });
    }

    await client.query('BEGIN');

    const ownership = reconciliationOwnership(currentUserId());
    let updated = 0;

    for (const update of updates) {
      if (!update?.id || !update.type || !update.suggested_timezone) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Each update must include id, type, and suggested_timezone' });
      }

      // Label-only: the stored instant is the true moment the event happened;
      // reconciliation only corrects the stored timezone label. Built-in
      // types are updated here; plugin types persist via their own hook.
      // Checks the check-in belongs to the user before the plugin writes.
      const applied = await applyReconciliationUpdate(client as any, update, ownership);
      if (!applied) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `Unable to reconcile ${update.type} check-in ${update.id}` });
      }

      updated += 1;
    }

    await client.query('COMMIT');
    res.json({ updated });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error applying timestamp reconciliation updates:', err);
    res.status(500).json({ error: 'Failed to apply timestamp reconciliation updates' });
  } finally {
    client.release();
  }
});

// --- Photo wallpaper (Settings > Display > Background) ----------------------
// The file only; whether it's shown is the `wallpaper` appearance knob.

router.get('/wallpaper', async (_req: Request, res: Response) => {
  try {
    const found = await findWallpaper(currentUserId());
    if (!found) return res.status(404).json({ error: 'No wallpaper' });
    res.setHeader('Content-Type', wallpaperContentType(found.ext));
    // Private (it's this user's photo) and revalidated on every load, so a
    // wallpaper changed on another device shows up; unchanged it's a 304.
    res.setHeader('Cache-Control', 'private, no-cache');
    res.sendFile(found.path, (err) => {
      if (err && !res.headersSent) res.status(500).json({ error: 'Failed to read wallpaper' });
    });
  } catch (err) {
    console.error('Error reading wallpaper:', err);
    res.status(500).json({ error: 'Failed to read wallpaper' });
  }
});

// The image is the raw request body (Content-Type: image/jpeg, png, webp or
// avif). Too large → 413 from the app's error handler.
router.put(
  '/wallpaper',
  preserveUserContext(express.raw({ type: [...WALLPAPER_CONTENT_TYPES], limit: MAX_WALLPAPER_BYTES })),
  async (req: Request, res: Response) => {
    try {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        return res.status(400).json({ error: 'Send a JPEG, PNG, WebP or AVIF image as the request body' });
      }
      const ext = sniffImageType(body);
      if (!ext) {
        return res.status(400).json({ error: 'Wallpaper must be a JPEG, PNG, WebP or AVIF image' });
      }
      await saveWallpaper(currentUserId(), body, ext);
      res.json({ ok: true });
    } catch (err) {
      console.error('Error saving wallpaper:', err);
      res.status(500).json({ error: 'Failed to save wallpaper' });
    }
  }
);

router.delete('/wallpaper', async (_req: Request, res: Response) => {
  try {
    const removed = await deleteWallpaper(currentUserId());
    res.json({ removed });
  } catch (err) {
    console.error('Error deleting wallpaper:', err);
    res.status(500).json({ error: 'Failed to delete wallpaper' });
  }
});

export const settingsRouter = router;
