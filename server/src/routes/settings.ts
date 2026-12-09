import express, { Router, Request, Response } from 'express';
import { pool, query } from '../db';
import {
  applyReconciliationUpdate,
  getTimestampReconciliationSuggestions,
  reconciliationOwnership,
  type TimestampReconciliationUpdate,
} from '../services/timestampReconciliation';

import { validateAppearancePatch, validateLaneColors, normalizeLaneColors } from 'wwp-shared';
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
              us.llm_api_url, us.llm_model, us.llm_reasoning_level,
              us.llm_context_window, us.llm_image_support,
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

    res.json({ ...result.rows[0], lane_colors: normalizeLaneColors(result.rows[0].lane_colors) });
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
// Order matches the $18.. flag parameters in the settings upsert below.
const CLEARABLE_SETTINGS = [
  'dawarich_url', 'dawarich_api_key', 'immich_url', 'immich_api_key',
  'llm_api_url', 'llm_model',
] as const;

router.put('/', async (req: Request, res: Response) => {
  try {
    const {
      dawarich_url, dawarich_api_key,
      immich_url, immich_api_key,
      theme, system_light_theme, system_dark_theme,
      distance_unit,
      timeline_density,
      llm_api_url, llm_model, llm_reasoning_level, llm_context_window, llm_image_support,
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

    if (typeof llm_context_window !== 'undefined' && llm_context_window !== null) {
      const parsed = Number(llm_context_window);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        return res.status(400).json({ error: 'llm_context_window must be a positive integer' });
      }
    }

    if (typeof llm_image_support !== 'undefined' && llm_image_support !== null && typeof llm_image_support !== 'boolean') {
      return res.status(400).json({ error: 'llm_image_support must be a boolean' });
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
        llm_api_url,
        llm_model,
        llm_reasoning_level,
        llm_context_window,
        llm_image_support,
        appearance,
        lane_colors)
       VALUES ($1, $2, $3, $4, $5,
               $6, COALESCE($7, $16), COALESCE($8, $17), $9,
               $10, $11, $12, $13, $14, $15,
               COALESCE($24::jsonb, '{}'::jsonb), $25::jsonb)
       ON CONFLICT (user_id) DO UPDATE SET
         dawarich_url = CASE WHEN $18::boolean THEN $2 ELSE user_settings.dawarich_url END,
         dawarich_api_key = CASE WHEN $19::boolean THEN $3 ELSE user_settings.dawarich_api_key END,
         immich_url = CASE WHEN $20::boolean THEN $4 ELSE user_settings.immich_url END,
         immich_api_key = CASE WHEN $21::boolean THEN $5 ELSE user_settings.immich_api_key END,
         theme = COALESCE($6, user_settings.theme),
         system_light_theme = COALESCE($7, user_settings.system_light_theme, $16),
         system_dark_theme = COALESCE($8, user_settings.system_dark_theme, $17),
         distance_unit = COALESCE($9, user_settings.distance_unit),
         timeline_density = COALESCE($10, user_settings.timeline_density),
         llm_api_url = CASE WHEN $22::boolean THEN $11 ELSE user_settings.llm_api_url END,
         llm_model = CASE WHEN $23::boolean THEN $12 ELSE user_settings.llm_model END,
         llm_reasoning_level = COALESCE($13, user_settings.llm_reasoning_level),
         llm_context_window = COALESCE($14, user_settings.llm_context_window),
         llm_image_support = COALESCE($15, user_settings.llm_image_support),
         appearance = COALESCE(user_settings.appearance, '{}'::jsonb) || COALESCE($24::jsonb, '{}'::jsonb),
         lane_colors = COALESCE($25::jsonb, user_settings.lane_colors),
         updated_at = NOW()
       RETURNING *`,
      [
        currentUserId(),
        dawarich_url ?? null,
        dawarich_api_key ?? null,
        immichUrl,
        immich_api_key ?? null,
        theme ?? null,
        system_light_theme ?? null,
        system_dark_theme ?? null,
        distance_unit ?? null,
        timeline_density ?? null,
        llm_api_url ?? null,
        llm_model ?? null,
        llm_reasoning_level ?? null,
        llm_context_window ?? null,
        llm_image_support ?? null,
        DEFAULT_SYSTEM_LIGHT_THEME,
        DEFAULT_SYSTEM_DARK_THEME,
        // $18..$23: for the integration text fields an explicit null/'' in the
        // body clears the stored value; an absent key keeps it.
        ...CLEARABLE_SETTINGS.map((key) => key in req.body),
        // $24: validated appearance patch (JSON) or null to leave it alone.
        appearancePatch,
        // $25: validated lane colours (JSON) or null to leave them alone.
        laneColors,
      ]
    );

    res.json({ ...result.rows[0], lane_colors: normalizeLaneColors(result.rows[0].lane_colors) });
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
