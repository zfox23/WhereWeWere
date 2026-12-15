/**
 * Mood options: the moods a user picks from (see migration 098).
 *
 * Every mood sits on a 1–5 level, which stats, averages and colours use. The
 * five defaults (default_level set) are seeded lazily, one per level; they can
 * be renamed, re-iconed, reordered and hidden but never deleted or moved to
 * another level. Custom moods can change level (their check-ins follow) and be
 * deleted once their check-ins move to another mood.
 *
 * A check-in stores its level in mood_checkins.mood and its custom mood in
 * mood_option_id; NULL there means the level's default mood.
 */

import type { Router, Request, Response } from 'express';
import { query, pool } from '../../server/src/db';
import { currentUserId } from '../../server/src/auth/context';

export interface Executor {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }>;
}

export interface MoodOption {
  id: string;
  name: string;
  level: number;
  /** Set (= level) for the five defaults, null for custom moods. */
  default_level: number | null;
  icon_emoji: string | null;
  icon_lucide: string | null;
  icon_nature: string | null;
  display_order: number;
  hidden: boolean;
}

/** The defaults, in their initial picker order (awful first, as before). */
export const DEFAULT_MOOD_NAMES: Record<number, string> = {
  1: 'Awful',
  2: 'Bad',
  3: 'Meh',
  4: 'Good',
  5: 'Excellent',
};

const OPTION_COLUMNS = `id, name, level, default_level, icon_emoji, icon_lucide, icon_nature, display_order, hidden`;

/** Seed the five defaults for `userId` when missing (idempotent). */
export async function ensureMoodOptions(exec: Executor, userId: string): Promise<void> {
  await exec.query(
    `INSERT INTO mood_options (user_id, name, level, default_level, display_order)
     SELECT $1::uuid, d.name, d.level, d.level, d.level - 1
       FROM (VALUES (1, $2::varchar), (2, $3::varchar), (3, $4::varchar), (4, $5::varchar), (5, $6::varchar))
            AS d(level, name)
      WHERE NOT EXISTS (SELECT 1 FROM mood_options WHERE user_id = $1::uuid AND default_level = d.level)
     ON CONFLICT (user_id, default_level) DO NOTHING`,
    [userId, DEFAULT_MOOD_NAMES[1], DEFAULT_MOOD_NAMES[2], DEFAULT_MOOD_NAMES[3], DEFAULT_MOOD_NAMES[4], DEFAULT_MOOD_NAMES[5]],
  );
}

/** The user's moods in picker order (defaults seeded first). */
export async function listMoodOptions(exec: Executor, userId: string): Promise<MoodOption[]> {
  await ensureMoodOptions(exec, userId);
  const result = await exec.query(
    `SELECT ${OPTION_COLUMNS} FROM mood_options WHERE user_id = $1
      ORDER BY display_order, level, name`,
    [userId],
  );
  return result.rows as MoodOption[];
}

/** The value to store in mood_checkins.mood_option_id for `option`. */
export function storedOptionId(option: Pick<MoodOption, 'id' | 'default_level'>): string | null {
  return option.default_level == null ? option.id : null;
}

/**
 * The level and stored option id for a check-in, from a request's
 * `mood_option_id` (wins) or bare `mood` level. Undefined when neither is
 * given; an error string when what was given is invalid.
 */
export async function resolveMoodChoice(
  exec: Executor,
  userId: string,
  body: { mood?: unknown; mood_option_id?: unknown },
): Promise<{ level: number; optionId: string | null } | string | undefined> {
  if (typeof body.mood_option_id === 'string' && body.mood_option_id) {
    const result = await exec.query(
      'SELECT id, level, default_level FROM mood_options WHERE id::text = $1 AND user_id = $2',
      [body.mood_option_id, userId],
    );
    const option = result.rows[0];
    if (!option) return 'Unknown mood';
    return { level: Number(option.level), optionId: storedOptionId(option) };
  }
  if (body.mood === undefined || body.mood === null) return undefined;
  const level = Number(body.mood);
  if (!Number.isInteger(level) || level < 1 || level > 5) return 'mood must be between 1 and 5';
  return { level, optionId: null };
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const ICON_NAME = /^[A-Za-z][A-Za-z0-9]{0,63}$/;

function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim().replace(/\s+/g, ' ');
  return name && name.length <= 100 ? name : null;
}

function cleanLevel(value: unknown): number | null {
  const level = Number(value);
  return Number.isInteger(level) && level >= 1 && level <= 5 ? level : null;
}

/** An icon field: undefined = leave alone, null = level default, string = icon. */
function cleanIcon(value: unknown, kind: 'emoji' | 'name'): string | null | undefined | false {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string') return false;
  const icon = value.trim();
  if (!icon) return null;
  if (kind === 'emoji') return icon.length <= 32 && !/[<>]/.test(icon) ? icon : false;
  return ICON_NAME.test(icon) ? icon : false;
}

function cleanIcons(body: Record<string, unknown>): Record<'icon_emoji' | 'icon_lucide' | 'icon_nature', string | null | undefined> | string {
  const emoji = cleanIcon(body.icon_emoji, 'emoji');
  const lucide = cleanIcon(body.icon_lucide, 'name');
  const nature = cleanIcon(body.icon_nature, 'name');
  if (emoji === false || lucide === false || nature === false) return 'Invalid icon';
  return { icon_emoji: emoji, icon_lucide: lucide, icon_nature: nature };
}

async function nameTaken(exec: Executor, userId: string, name: string, exceptId?: string): Promise<boolean> {
  const result = await exec.query(
    `SELECT 1 FROM mood_options
      WHERE user_id = $1 AND LOWER(name) = LOWER($2) AND ($3::uuid IS NULL OR id <> $3::uuid)`,
    [userId, name, exceptId ?? null],
  );
  return result.rows.length > 0;
}

/**
 * Create a custom mood, placed right after the last mood of its level in the
 * user's order. Returns the option or an error string.
 */
export async function createMoodOption(
  exec: Executor,
  userId: string,
  input: { name: unknown; level: unknown; icon_emoji?: unknown; icon_lucide?: unknown; icon_nature?: unknown },
): Promise<MoodOption | string> {
  const name = cleanName(input.name);
  if (!name) return 'Name is required (at most 100 characters)';
  const level = cleanLevel(input.level);
  if (!level) return 'level must be between 1 and 5';
  const icons = cleanIcons(input as Record<string, unknown>);
  if (typeof icons === 'string') return icons;

  const options = await listMoodOptions(exec, userId);
  if (options.some((o) => o.name.toLowerCase() === name.toLowerCase())) return `A mood named "${name}" already exists`;

  let at = -1;
  options.forEach((o, i) => { if (o.level === level) at = i; });
  const position = at + 1;
  // Make room: everything from `position` on moves down one.
  const order = options.map((o) => o.id);
  for (let i = position; i < order.length; i++) {
    await exec.query('UPDATE mood_options SET display_order = $2 WHERE id = $1', [order[i], i + 1]);
  }
  const result = await exec.query(
    `INSERT INTO mood_options (user_id, name, level, icon_emoji, icon_lucide, icon_nature, display_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING ${OPTION_COLUMNS}`,
    [userId, name, level, icons.icon_emoji ?? null, icons.icon_lucide ?? null, icons.icon_nature ?? null, position],
  );
  return result.rows[0] as MoodOption;
}

// ---------------------------------------------------------------------------
// API: /api/v1/mood-checkins/moods/options
// (two path segments, so they never collide with the router's GET /:id)
// ---------------------------------------------------------------------------

async function withTransaction<T>(fn: (client: Executor) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

class HttpError extends Error {
  constructor(public status: number, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

function sendError(res: Response, err: unknown, fallback: string) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...err.extra });
  console.error(`${fallback}:`, err);
  return res.status(500).json({ error: fallback });
}

export function registerMoodOptionRoutes(router: Router): void {
  // GET /moods/options - the user's moods in order, with check-in counts
  router.get('/moods/options', async (_req: Request, res: Response) => {
    try {
      const userId = currentUserId();
      const options = await listMoodOptions({ query }, userId);
      const counts = await query(
        `SELECT mo.id,
                (SELECT COUNT(*)::int FROM mood_checkins mc
                  WHERE mc.user_id = $1
                    AND (mc.mood_option_id = mo.id
                         OR (mo.default_level IS NOT NULL AND mc.mood_option_id IS NULL AND mc.mood = mo.level))
                ) AS checkin_count
           FROM mood_options mo WHERE mo.user_id = $1`,
        [userId],
      );
      const byId = new Map(counts.rows.map((r: { id: string; checkin_count: number }) => [r.id, r.checkin_count]));
      res.json(options.map((o) => ({ ...o, checkin_count: byId.get(o.id) ?? 0 })));
    } catch (err) {
      sendError(res, err, 'Failed to list moods');
    }
  });

  // POST /moods/options - create a custom mood
  router.post('/moods/options', async (req: Request, res: Response) => {
    try {
      const userId = currentUserId();
      const option = await withTransaction((client) => createMoodOption(client, userId, req.body ?? {}));
      if (typeof option === 'string') return res.status(400).json({ error: option });
      res.status(201).json(option);
    } catch (err) {
      sendError(res, err, 'Failed to create mood');
    }
  });

  // PUT /moods/options/reorder - { ids: [...] } in the new order (all of them)
  router.put('/moods/options/reorder', async (req: Request, res: Response) => {
    try {
      const userId = currentUserId();
      const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : null;
      await withTransaction(async (client) => {
        const options = await listMoodOptions(client, userId);
        const known = new Set(options.map((o) => o.id));
        if (!ids || ids.length !== known.size || new Set(ids).size !== ids.length || ids.some((id: string) => !known.has(id))) {
          throw new HttpError(400, 'ids must list every mood exactly once');
        }
        for (let i = 0; i < ids.length; i++) {
          await client.query(
            'UPDATE mood_options SET display_order = $2, updated_at = NOW() WHERE id = $1 AND user_id = $3',
            [ids[i], i, userId],
          );
        }
      });
      res.json(await listMoodOptions({ query }, userId));
    } catch (err) {
      sendError(res, err, 'Failed to reorder moods');
    }
  });

  // PUT /moods/options/:id - rename, change level (custom only), icons, hidden
  router.put('/moods/options/:id', async (req: Request, res: Response) => {
    try {
      const userId = currentUserId();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const updated = await withTransaction(async (client) => {
        const options = await listMoodOptions(client, userId);
        const option = options.find((o) => o.id === req.params.id);
        if (!option) throw new HttpError(404, 'Mood not found');

        let name = option.name;
        if (body.name !== undefined) {
          const cleaned = cleanName(body.name);
          if (!cleaned) throw new HttpError(400, 'Name is required (at most 100 characters)');
          if (await nameTaken(client, userId, cleaned, option.id)) {
            throw new HttpError(400, `A mood named "${cleaned}" already exists`);
          }
          name = cleaned;
        }

        let level = option.level;
        if (body.level !== undefined) {
          const cleaned = cleanLevel(body.level);
          if (!cleaned) throw new HttpError(400, 'level must be between 1 and 5');
          if (option.default_level != null && cleaned !== option.level) {
            throw new HttpError(400, "A default mood's level can't change");
          }
          level = cleaned;
        }

        const icons = cleanIcons(body);
        if (typeof icons === 'string') throw new HttpError(400, icons);

        const hidden = body.hidden === undefined ? option.hidden : body.hidden === true;
        if (hidden && !option.hidden && options.every((o) => o.id === option.id || o.hidden)) {
          throw new HttpError(400, 'At least one mood must stay visible');
        }

        const result = await client.query(
          `UPDATE mood_options
              SET name = $2, level = $3,
                  icon_emoji = CASE WHEN $4::boolean THEN $5 ELSE icon_emoji END,
                  icon_lucide = CASE WHEN $6::boolean THEN $7 ELSE icon_lucide END,
                  icon_nature = CASE WHEN $8::boolean THEN $9 ELSE icon_nature END,
                  hidden = $10, updated_at = NOW()
            WHERE id = $1 AND user_id = $11
            RETURNING ${OPTION_COLUMNS}`,
          [
            option.id, name, level,
            icons.icon_emoji !== undefined, icons.icon_emoji ?? null,
            icons.icon_lucide !== undefined, icons.icon_lucide ?? null,
            icons.icon_nature !== undefined, icons.icon_nature ?? null,
            hidden, userId,
          ],
        );
        if (level !== option.level) {
          // Check-ins keep their level equal to their mood's.
          await client.query(
            'UPDATE mood_checkins SET mood = $2, updated_at = NOW() WHERE mood_option_id = $1 AND user_id = $3',
            [option.id, level, userId],
          );
        }
        return result.rows[0] as MoodOption;
      });
      res.json(updated);
    } catch (err) {
      sendError(res, err, 'Failed to update mood');
    }
  });

  // DELETE /moods/options/:id?move_to=<id> - delete a custom mood; its
  // check-ins (if any) move to `move_to` first.
  router.delete('/moods/options/:id', async (req: Request, res: Response) => {
    try {
      const userId = currentUserId();
      const moveTo = typeof req.query.move_to === 'string' && req.query.move_to ? req.query.move_to : null;
      const moved = await withTransaction(async (client) => {
        const options = await listMoodOptions(client, userId);
        const option = options.find((o) => o.id === req.params.id);
        if (!option) throw new HttpError(404, 'Mood not found');
        if (option.default_level != null) throw new HttpError(400, "Default moods can't be deleted; hide them instead");

        const used = await client.query(
          'SELECT COUNT(*)::int AS c FROM mood_checkins WHERE mood_option_id = $1 AND user_id = $2',
          [option.id, userId],
        );
        const count = Number(used.rows[0]?.c ?? 0);
        let movedCount = 0;
        if (count > 0) {
          const target = moveTo ? options.find((o) => o.id === moveTo && o.id !== option.id) : undefined;
          if (!target) {
            throw new HttpError(409, 'Choose a mood to move this mood\'s check-ins to', { checkin_count: count });
          }
          const result = await client.query(
            `UPDATE mood_checkins SET mood = $2, mood_option_id = $3, updated_at = NOW()
              WHERE mood_option_id = $1 AND user_id = $4`,
            [option.id, target.level, storedOptionId(target), userId],
          );
          movedCount = result.rowCount ?? 0;
        }
        await client.query('DELETE FROM mood_options WHERE id = $1 AND user_id = $2', [option.id, userId]);
        // Close the gap in the order.
        const rest = options.filter((o) => o.id !== option.id);
        for (let i = 0; i < rest.length; i++) {
          if (rest[i].display_order !== i) {
            await client.query('UPDATE mood_options SET display_order = $2 WHERE id = $1', [rest[i].id, i]);
          }
        }
        return movedCount;
      });
      res.json({ id: req.params.id, moved: moved });
    } catch (err) {
      sendError(res, err, 'Failed to delete mood');
    }
  });
}

// ---------------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------------

/**
 * extraBackupTables entry. A default in the backup updates the restoring
 * user's default of that level (whatever its id); a custom mood is added
 * unless its id is taken (by anyone) or the user already has a mood of that
 * name. Select column order = insert parameters $2.. ($1 = user_id).
 */
export const MOOD_OPTIONS_BACKUP_TABLE = {
  table: 'moodOptions',
  select: `SELECT id, name, level, default_level, icon_emoji, icon_lucide, icon_nature,
                  display_order, hidden, created_at, updated_at
             FROM mood_options WHERE user_id = $1 ORDER BY display_order`,
  insert: `INSERT INTO mood_options (user_id, id, name, level, default_level, icon_emoji, icon_lucide, icon_nature,
                                    display_order, hidden, created_at, updated_at)
           SELECT $1::uuid, $2::uuid, $3::varchar, $4::smallint, $5::smallint, $6::varchar, $7::varchar, $8::varchar,
                  COALESCE($9::int, 0), COALESCE($10::boolean, FALSE),
                  COALESCE($11::timestamptz, NOW()), COALESCE($12::timestamptz, NOW())
            WHERE NOT EXISTS (SELECT 1 FROM mood_options WHERE id = $2::uuid)
              AND ($5::smallint IS NOT NULL
                   OR NOT EXISTS (SELECT 1 FROM mood_options WHERE user_id = $1::uuid AND LOWER(name) = LOWER($3::varchar)))
           ON CONFLICT (user_id, default_level) DO UPDATE
              SET name = EXCLUDED.name, icon_emoji = EXCLUDED.icon_emoji, icon_lucide = EXCLUDED.icon_lucide,
                  icon_nature = EXCLUDED.icon_nature, display_order = EXCLUDED.display_order,
                  hidden = EXCLUDED.hidden, updated_at = NOW()`,
  userIdFirst: true,
};
