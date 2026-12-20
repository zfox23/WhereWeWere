/**
 * Google Activity — API (mounted at /api/v1/google-activity).
 *
 *   POST   /import/preview     what an upload holds (multipart `file`; optional
 *                              `export_timezone`, the zone its times are in)
 *   POST   /import             import the selected rows (`selected`, a JSON array
 *                              of preview indexes) and optionally keep the
 *                              upload as a note (`keep_archive`)
 *   GET    /summary            how much is imported (Settings)
 *   GET    /entries/:id        one entry (its detail page)
 *   DELETE /entries/:id        delete one entry
 *   GET    /flights            the Flights toy's model
 *   GET    /flights/trips      which searched trips were taken (?refresh=1 to recheck)
 *
 * Stateless like the LinkedIn import: the import uploads the same file again
 * and re-plans it, so the preview's indexes point at the same rows.
 */

import { Router, type NextFunction, type Request, type Response } from 'express';
import { isValidTimeZone, localDateInZone } from 'wwp-shared';
import { query } from '../../server/src/db';
import { currentUserId } from '../../server/src/auth/context';
import { isUuid } from '../../server/src/services/batching';
import { createImportUpload, removeImportFile } from '../../server/src/plugins/uploads';
import { loadTimezoneAnchors } from '../../server/src/services/timezoneAnchors';
import { sha256File } from '../notes/services/audioFiles';
import { attachFileToNote, deleteStoredNoteFile } from '../notes/services/noteFiles';
import { withTransaction } from '../notes/services/notesRepo';
import { commonTimeLabel, zoneForLabel } from './services/takeout';
import { ACCEPTED_UPLOAD, UploadError, readFlightsUpload } from './services/upload';
import { PRODUCT_FLIGHTS, planFlightsImport, type FlightsPlan, type PlannedEntry } from './services/plan';
import { flightsToyData, flightsToyTrips, forgetFlightTrips } from './services/toy';

export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
const DEFAULT_EXPORT_ZONE = 'America/New_York';

export const router = Router();

class InputError extends Error {}

const upload = createImportUpload({
  fileFilter: (file) =>
    ACCEPTED_UPLOAD.test(file.originalname)
      ? null
      : `${file.originalname} isn’t MyActivity.html / .json, or a .zip / .tgz holding it`,
  fileSize: MAX_UPLOAD_BYTES,
}).single('file');

function runUpload(req: Request, res: Response, next: NextFunction) {
  upload(req, res, (err?: unknown) => {
    if (!err) return next();
    const e = err as { code?: string; status?: number; message?: string };
    if (e.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: `The upload is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB. Upload just Takeout/My Activity/Flights/MyActivity.html instead`,
      });
    }
    if (e.status && e.status >= 400 && e.status < 500) return res.status(e.status).json({ error: e.message });
    if (e.code === 'LIMIT_UNEXPECTED_FILE') return res.status(400).json({ error: 'Upload one file' });
    console.error('Failed to receive a Google Activity upload:', err);
    return res.status(500).json({ error: 'Failed to receive the file' });
  });
}

function sendError(res: Response, err: unknown, fallback: string) {
  if (err instanceof InputError || err instanceof UploadError) return res.status(400).json({ error: err.message });
  console.error(`${fallback}:`, err);
  return res.status(500).json({ error: fallback });
}

interface Loaded {
  plan: FlightsPlan;
  exportTimezone: string;
  timeLabel: string | null;
  files: string[];
  sha256: string;
  existingArchiveNoteId: string | null;
}

async function loadUpload(req: Request, file: Express.Multer.File): Promise<Loaded> {
  const userId = currentUserId();
  const files = await readFlightsUpload(file.path, file.originalname);
  const timeLabel = commonTimeLabel(files.flatMap((f) => f.entries));
  const requested = typeof req.body?.export_timezone === 'string' ? req.body.export_timezone : '';
  // A zone the user typed that isn't one would read every time wrongly: say so.
  if (requested && !isValidTimeZone(requested)) throw new InputError(`Unknown time zone: ${requested.slice(0, 60)}`);
  const exportTimezone = requested || (zoneForLabel(timeLabel) ?? DEFAULT_EXPORT_ZONE);
  const [anchors, refs, sha256] = await Promise.all([
    loadTimezoneAnchors(userId),
    query(`SELECT source_ref FROM google_activity_entries WHERE user_id = $1 AND product = $2`, [userId, PRODUCT_FLIGHTS]),
    sha256File(file.path),
  ]);
  const existing = await query('SELECT note_id FROM note_files WHERE user_id = $1 AND sha256 = $2 LIMIT 1', [userId, sha256]);
  return {
    plan: planFlightsImport({
      files,
      exportTimezone,
      anchors,
      existingRefs: new Set(refs.rows.map((r: { source_ref: string }) => r.source_ref)),
    }),
    exportTimezone,
    timeLabel,
    files: files.map((f) => f.path),
    sha256,
    existingArchiveNoteId: (existing.rows[0]?.note_id as string | undefined) ?? null,
  };
}

function counts(rows: PlannedEntry[]) {
  return { searches: rows.filter((r) => r.kind === 'search').length, views: rows.filter((r) => r.kind === 'view').length };
}

function parseSelected(raw: unknown): Set<number> | null {
  if (typeof raw !== 'string' || !raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new InputError('selected must be a JSON array of row indexes');
  }
  if (!Array.isArray(parsed)) throw new InputError('selected must be a JSON array of row indexes');
  return new Set(parsed.map(Number).filter(Number.isInteger));
}

/** Body of the note that keeps the upload. */
export function archiveNoteBody(input: {
  filename: string;
  bytes: number;
  files: string[];
  imported: { searches: number; views: number };
  leftOut: number;
  exportTimezone: string;
}): string {
  const mb = input.bytes / 1024 / 1024;
  const size = mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(input.bytes / 1024))} KB`;
  const lines = [
    `My Google Flights activity from Google Takeout (${input.filename}, ${size}), kept as it was uploaded.`,
    '',
    `Imported ${input.imported.searches} flight search${input.imported.searches === 1 ? '' : 'es'} (check-ins) and ${input.imported.views} viewed flight${input.imported.views === 1 ? '' : 's'} (kept for Data Toys › Flights).` +
      (input.leftOut ? ` ${input.leftOut} entr${input.leftOut === 1 ? 'y was' : 'ies were'} left out.` : ''),
    '',
    `Times were read as ${input.exportTimezone} time.`,
  ];
  if (input.files.length) {
    lines.push('', 'Read from:');
    for (const f of input.files) lines.push(`- ${f.replace(/([\\`*_[\]<>])/g, '\\$1')}`);
  }
  return lines.join('\n');
}

router.post('/import/preview', runUpload, async (req: Request, res: Response) => {
  const file = req.file;
  try {
    if (!file) return res.status(400).json({ error: 'No file provided' });
    const loaded = await loadUpload(req, file);
    const rows = loaded.plan.rows;
    res.json({
      filename: file.originalname,
      bytes: file.size,
      files: loaded.files,
      time_label: loaded.timeLabel,
      export_timezone: loaded.exportTimezone,
      existing_archive_note_id: loaded.existingArchiveNoteId,
      total: rows.length,
      selected: rows.filter((r) => r.selected_default).length,
      duplicate_count: rows.filter((r) => r.duplicate).length,
      fallback_count: rows.filter((r) => r.tz_source === 'fallback' && !r.error).length,
      error_count: rows.filter((r) => r.error).length,
      counts: counts(rows),
      rows: rows.map((r) => ({
        index: r.index,
        kind: r.kind,
        title: r.title,
        summary: r.summary,
        checked_in_at: r.checked_in_at,
        timezone: r.timezone,
        local_date: r.local_date,
        tz_source: r.tz_source,
        duplicate: r.duplicate,
        selected_default: r.selected_default,
        error: r.error,
      })),
    });
  } catch (err) {
    sendError(res, err, 'Failed to read the Google Activity export');
  } finally {
    if (file) removeImportFile(file.path);
  }
});

router.post('/import', runUpload, async (req: Request, res: Response) => {
  const file = req.file;
  const userId = currentUserId();
  let storedFileId: string | null = null;
  try {
    if (!file) return res.status(400).json({ error: 'No file provided' });
    const selected = parseSelected(req.body?.selected);
    const keepArchive = req.body?.keep_archive === 'true';
    const loaded = await loadUpload(req, file);
    const rows = loaded.plan.rows;
    const chosen = rows.filter((r) => (selected ? selected.has(r.index) : r.selected_default) && !r.error && r.duplicate !== 'imported');
    if (chosen.length === 0 && !keepArchive) {
      return res.status(400).json({ error: 'Pick something to import, or keep the export as a note' });
    }

    const out = await withTransaction(async (client) => {
      let imported = 0;
      const importedRows: PlannedEntry[] = [];
      for (const r of chosen) {
        const result = await client.query(
          `INSERT INTO google_activity_entries (user_id, product, kind, title, url, occurred_at, timezone, details, source_ref, source_filename)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)
           ON CONFLICT (user_id, source_ref) DO NOTHING`,
          [
            userId, PRODUCT_FLIGHTS, r.kind, r.title, r.url?.slice(0, 4000) ?? null, r.checked_in_at, r.timezone,
            JSON.stringify({ ...r.details, summary: r.summary }), r.source_ref,
            `Google Takeout: ${r.source_file}`.slice(0, 500),
          ],
        );
        if (result.rowCount) {
          imported += 1;
          importedRows.push(r);
        }
      }

      let archiveNoteId: string | null = null;
      if (keepArchive) {
        const now = Date.now();
        const tz = loaded.exportTimezone;
        const note = await client.query(
          `INSERT INTO note_checkins (user_id, title, body, checked_in_at, checkin_timezone, source, source_filename)
           VALUES ($1, $2, $3, $4, $5, 'import', $6) RETURNING id`,
          [
            userId,
            `Google Flights activity export (${localDateInZone(now, tz)})`,
            archiveNoteBody({
              filename: file.originalname,
              bytes: file.size,
              files: loaded.files,
              imported: counts(importedRows),
              leftOut: rows.length - imported,
              exportTimezone: tz,
            }),
            new Date(now).toISOString(),
            tz,
            file.originalname.slice(0, 500),
          ],
        );
        archiveNoteId = note.rows[0].id as string;
        const mime = /\.json$/i.test(file.originalname)
          ? 'application/json'
          : /\.html?$/i.test(file.originalname)
            ? 'text/html'
            : /\.zip$/i.test(file.originalname)
              ? 'application/zip'
              : 'application/gzip';
        const stored = await attachFileToNote(client, userId, archiveNoteId, { path: file.path, filename: file.originalname, mime });
        storedFileId = stored.id;
      }
      return { imported, archiveNoteId };
    });
    forgetFlightTrips(userId);
    res.json({ imported: out.imported, skipped: rows.length - out.imported, archive_note_id: out.archiveNoteId });
  } catch (err) {
    // The transaction rolled back: the stored copy of the upload has no row any more.
    if (storedFileId) deleteStoredNoteFile(userId, storedFileId);
    sendError(res, err, 'Failed to import the Google Activity export');
  } finally {
    if (file) removeImportFile(file.path);
  }
});

router.get('/summary', async (_req: Request, res: Response) => {
  try {
    const result = await query(
      `SELECT product, COUNT(*) FILTER (WHERE kind = 'search')::int AS searches,
              COUNT(*) FILTER (WHERE kind = 'view')::int AS views,
              MIN(occurred_at) AS first, MAX(occurred_at) AS last
         FROM google_activity_entries WHERE user_id = $1 GROUP BY product`,
      [currentUserId()],
    );
    res.json({ products: result.rows });
  } catch (err) {
    sendError(res, err, 'Failed to load Google Activity');
  }
});

router.get('/entries/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!isUuid(id)) return res.status(404).json({ error: 'Not found' });
    const result = await query(
      `SELECT id, product, kind, title, url, occurred_at, timezone, details, source_filename, created_at
         FROM google_activity_entries WHERE id = $1 AND user_id = $2`,
      [id, currentUserId()],
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(result.rows[0]);
  } catch (err) {
    sendError(res, err, 'Failed to load the entry');
  }
});

router.delete('/entries/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!isUuid(id)) return res.status(404).json({ error: 'Not found' });
    const userId = currentUserId();
    const result = await query(`DELETE FROM google_activity_entries WHERE id = $1 AND user_id = $2`, [id, userId]);
    if (!result.rowCount) return res.status(404).json({ error: 'Not found' });
    forgetFlightTrips(userId);
    res.status(204).end();
  } catch (err) {
    sendError(res, err, 'Failed to delete the entry');
  }
});

router.get('/flights', async (_req: Request, res: Response) => {
  try {
    res.json(await flightsToyData(currentUserId()));
  } catch (err) {
    sendError(res, err, 'Failed to load your flight searches');
  }
});

router.get('/flights/trips', async (req: Request, res: Response) => {
  try {
    res.json(await flightsToyTrips(currentUserId(), { refresh: req.query.refresh === '1' }));
  } catch (err) {
    sendError(res, err, 'Failed to work out which trips you took');
  }
});
