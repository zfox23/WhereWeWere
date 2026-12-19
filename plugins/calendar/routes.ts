/**
 * Calendar plugin routes, mounted at /api/v1/calendar.
 *
 *   GET    /sources                 the user's calendars (URLs masked)
 *   POST   /sources                 { name?, url, color?, show_on_timeline?, use_in_forecast?, self_emails? }
 *                                   downloads the calendar first (400 with the reason when it can't be read)
 *   PATCH  /sources/:id             any of the above; `url` only when it changes
 *   DELETE /sources/:id             the calendar and its events
 *   POST   /sources/:id/sync        start a `calendar-sync` job for one calendar (202; 409 with job_id when one runs)
 *   POST   /sync                    the same for every calendar
 *   GET    /upcoming?from&to        own events from "show on timeline" calendars (default: next 7 days)
 *   GET    /events/:id              one event, with matched check-ins
 *   PUT    /events/:id/attendance   { attendance: 'attended' | 'missed' | null }  (null = work it out again)
 *   GET    /stats                   Profile tab numbers
 *
 * Read by people the calendar is shared with, through the sharing pass-through
 * (acting as the owner; server/src/routes/sharing.ts VIA_ROUTES):
 *   GET    /shared/upcoming?from&to
 *   GET    /shared/events/:id
 * Both only cover "show on timeline" calendars and leave out matched check-ins.
 */

import { Router, type Request, type Response } from 'express';
import { currentUserId } from '../../server/src/auth/context';
import { query } from '../../server/src/db';
import { startJob } from '../../server/src/services/jobs';
import { isUuid } from '../../server/src/services/batching';
import { normalizeIcsUrl } from './services/ics';
import {
  calendarStats,
  COLOR_PATTERN,
  getEvent,
  getSource,
  listEvents,
  listSources,
  setAttendance,
  sharedEventView,
} from './services/events';
import {
  CalendarError,
  fetchIcs,
  instancesHash,
  parseForSource,
  storeParsed,
  userFallbackZone,
} from './services/sync';
import { calendarSyncJob } from './services/job';
import { runMatchingSoon, verifiedRefs } from './services/matching';

export const router = Router();

const MAX_SOURCES = 20;
const MAX_NAME = 100;
const DAY_MS = 86_400_000;
const MAX_RANGE_DAYS = 62;
const EMAIL = /^[^\s@]+@[^\s@]+$/;

function sendError(res: Response, err: unknown, what: string): void {
  if (err instanceof CalendarError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error(`[calendar] error ${what}:`, err instanceof Error ? err.message : err);
  res.status(500).json({ error: `Failed ${what}` });
}

function parseName(raw: unknown): string | null | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string') return null;
  const name = raw.trim().slice(0, MAX_NAME);
  return name || null;
}

function parseEmails(raw: unknown): string[] | undefined {
  if (raw === undefined) return undefined;
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[,\s]+/) : [];
  const emails = list
    .map((e) => (typeof e === 'string' ? e.trim().toLowerCase() : ''))
    .filter((e) => EMAIL.test(e) && e.length <= 254);
  return [...new Set(emails)].slice(0, 10);
}

function parseBool(raw: unknown): boolean | undefined {
  return typeof raw === 'boolean' ? raw : undefined;
}

function rangeFrom(req: Request): { from: Date; to: Date } | null {
  const now = Date.now();
  const from = typeof req.query.from === 'string' ? new Date(req.query.from) : new Date(now);
  const to = typeof req.query.to === 'string' ? new Date(req.query.to) : new Date(from.getTime() + 7 * DAY_MS);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) return null;
  if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * DAY_MS) return null;
  return { from, to };
}

// --- Calendars ---------------------------------------------------------------

router.get('/sources', async (_req: Request, res: Response) => {
  try {
    res.json(await listSources(currentUserId()));
  } catch (err) {
    sendError(res, err, 'loading calendars');
  }
});

router.post('/sources', async (req: Request, res: Response) => {
  const userId = currentUserId();
  try {
    const url = normalizeIcsUrl(req.body?.url);
    if (!url) return res.status(400).json({ error: 'Paste the calendar\'s secret address (https:// or webcal://).' });
    const color = typeof req.body?.color === 'string' && COLOR_PATTERN.test(req.body.color) ? req.body.color : '#0ea5e9';
    const emails = parseEmails(req.body?.self_emails) ?? [];
    const count = await query(`SELECT COUNT(*)::int AS n FROM calendar_sources WHERE user_id = $1`, [userId]);
    if (count.rows[0].n >= MAX_SOURCES) return res.status(400).json({ error: `At most ${MAX_SOURCES} calendars.` });
    const dup = await query(`SELECT id FROM calendar_sources WHERE user_id = $1 AND url = $2`, [userId, url]);
    if (dup.rows[0]) return res.status(409).json({ error: 'That calendar is already added.', id: dup.rows[0].id });

    // Download it now: a wrong address is reported right away, not on a later sync.
    const text = await fetchIcs(url);
    const parsed = parseForSource(text, emails, await userFallbackZone(userId));
    const name = parseName(req.body?.name) || parsed.name || 'Calendar';
    const inserted = await query(
      `INSERT INTO calendar_sources (user_id, name, url, color, show_on_timeline, use_in_forecast, self_emails, last_attempt_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       RETURNING id`,
      [
        userId,
        name.slice(0, MAX_NAME),
        url,
        color,
        parseBool(req.body?.show_on_timeline) ?? true,
        parseBool(req.body?.use_in_forecast) ?? true,
        emails,
      ],
    );
    const id = inserted.rows[0].id as string;
    await storeParsed(userId, id, parsed, instancesHash(parsed.instances));
    runMatchingSoon(userId);
    res.status(201).json(await getSource(userId, id));
  } catch (err: any) {
    if (err?.code === '23505') return res.status(409).json({ error: 'That calendar is already added.' });
    sendError(res, err, 'adding the calendar');
  }
});

router.patch('/sources/:id', async (req: Request, res: Response) => {
  const userId = currentUserId();
  const id = String(req.params.id);
  try {
    if (!isUuid(id)) return res.status(404).json({ error: 'Calendar not found' });
    const current = await query(`SELECT url FROM calendar_sources WHERE id = $1 AND user_id = $2`, [id, userId]);
    if (!current.rows[0]) return res.status(404).json({ error: 'Calendar not found' });

    const sets: string[] = [];
    const values: unknown[] = [id, userId];
    const set = (column: string, value: unknown) => {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    };
    let resync = false;

    const name = parseName(req.body?.name);
    if (name === null) return res.status(400).json({ error: 'Give the calendar a name.' });
    if (name !== undefined) set('name', name);
    if (req.body?.color !== undefined) {
      if (typeof req.body.color !== 'string' || !COLOR_PATTERN.test(req.body.color)) {
        return res.status(400).json({ error: 'Colour must look like #22c55e.' });
      }
      set('color', req.body.color);
    }
    const show = parseBool(req.body?.show_on_timeline);
    if (show !== undefined) set('show_on_timeline', show);
    const forecast = parseBool(req.body?.use_in_forecast);
    if (forecast !== undefined) set('use_in_forecast', forecast);
    const emails = parseEmails(req.body?.self_emails);
    if (emails !== undefined) {
      set('self_emails', emails);
      resync = true;
    }
    if (req.body?.url !== undefined && req.body.url !== '') {
      const url = normalizeIcsUrl(req.body.url);
      if (!url) return res.status(400).json({ error: 'Paste the calendar\'s secret address (https:// or webcal://).' });
      if (url !== current.rows[0].url) {
        await fetchIcs(url); // reports a wrong address now
        set('url', url);
        resync = true;
      }
    }
    if (resync) sets.push('content_hash = NULL');
    if (sets.length > 0) {
      await query(
        `UPDATE calendar_sources SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $1 AND user_id = $2`,
        values,
      );
    }
    if (resync) await startJob(userId, calendarSyncJob, { source_id: id });
    res.json(await getSource(userId, id));
  } catch (err: any) {
    if (err?.code === '23505') return res.status(409).json({ error: 'That calendar is already added.' });
    sendError(res, err, 'updating the calendar');
  }
});

router.delete('/sources/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!isUuid(id)) return res.status(404).json({ error: 'Calendar not found' });
    const r = await query(`DELETE FROM calendar_sources WHERE id = $1 AND user_id = $2`, [id, currentUserId()]);
    if (!r.rowCount) return res.status(404).json({ error: 'Calendar not found' });
    res.json({ ok: true });
  } catch (err) {
    sendError(res, err, 'removing the calendar');
  }
});

async function startSync(res: Response, sourceId: string | null): Promise<void> {
  const userId = currentUserId();
  if (sourceId) {
    if (!isUuid(sourceId) || !(await getSource(userId, sourceId))) {
      res.status(404).json({ error: 'Calendar not found' });
      return;
    }
  }
  const started = await startJob(userId, calendarSyncJob, sourceId ? { source_id: sourceId } : {});
  if ('conflict' in started) {
    res.status(409).json({ error: 'A sync is already running.', job_id: started.conflict });
    return;
  }
  res.status(202).json({ job_id: started.job.id });
}

router.post('/sources/:id/sync', async (req: Request, res: Response) => {
  try {
    await startSync(res, String(req.params.id));
  } catch (err) {
    sendError(res, err, 'starting the sync');
  }
});

router.post('/sync', async (_req: Request, res: Response) => {
  try {
    await startSync(res, null);
  } catch (err) {
    sendError(res, err, 'starting the sync');
  }
});

// --- Events ------------------------------------------------------------------

router.get('/upcoming', async (req: Request, res: Response) => {
  try {
    const range = rangeFrom(req);
    if (!range) return res.status(400).json({ error: `from/to must be dates at most ${MAX_RANGE_DAYS} days apart` });
    res.json(await listEvents(currentUserId(), range.from, range.to, { timelineOnly: true, limit: 500 }));
  } catch (err) {
    sendError(res, err, 'loading upcoming events');
  }
});

router.get('/shared/upcoming', async (req: Request, res: Response) => {
  try {
    const range = rangeFrom(req);
    if (!range) return res.status(400).json({ error: `from/to must be dates at most ${MAX_RANGE_DAYS} days apart` });
    const events = await listEvents(currentUserId(), range.from, range.to, { timelineOnly: true, limit: 500 });
    res.json(events.map(sharedEventView));
  } catch (err) {
    sendError(res, err, 'loading upcoming events');
  }
});

router.get('/shared/events/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const event = isUuid(id) ? await getEvent(currentUserId(), id, { timelineOnly: true }) : null;
    if (!event) return res.status(404).json({ error: 'Event not found' });
    res.json(sharedEventView(event));
  } catch (err) {
    sendError(res, err, 'loading the event');
  }
});

router.get('/events/:id', async (req: Request, res: Response) => {
  try {
    const userId = currentUserId();
    const id = String(req.params.id);
    const event = isUuid(id) ? await getEvent(userId, id) : null;
    if (!event) return res.status(404).json({ error: 'Event not found' });
    res.json({ ...event, matched_refs: await verifiedRefs(userId, event.matched_refs) });
  } catch (err) {
    sendError(res, err, 'loading the event');
  }
});

router.put('/events/:id/attendance', async (req: Request, res: Response) => {
  try {
    const userId = currentUserId();
    const id = String(req.params.id);
    const value = req.body?.attendance;
    if (value !== null && value !== 'attended' && value !== 'missed') {
      return res.status(400).json({ error: "attendance must be 'attended', 'missed' or null" });
    }
    if (!isUuid(id) || !(await setAttendance(userId, id, value))) {
      return res.status(404).json({ error: 'Event not found' });
    }
    if (value === null) runMatchingSoon(userId);
    const event = await getEvent(userId, id);
    res.json(event ? { ...event, matched_refs: await verifiedRefs(userId, event.matched_refs) } : null);
  } catch (err) {
    sendError(res, err, 'saving attendance');
  }
});

router.get('/stats', async (_req: Request, res: Response) => {
  try {
    res.json(await calendarStats(currentUserId()));
  } catch (err) {
    sendError(res, err, 'loading calendar stats');
  }
});
