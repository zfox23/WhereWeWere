/**
 * Notes plugin — import a LinkedIn data export (.zip). Mounted on the import
 * router (/api/v1/import/notes):
 *
 *   POST /linkedin/preview   every post, article and recommendation the export
 *                            offers as a note: date, zone, duplicates (multipart `file`)
 *   POST /linkedin           import the selected items with one tag and,
 *                            optionally, keep the export itself as a new note
 *                            with the .zip attached
 *
 * Stateless like the text-file import: the import uploads the same .zip again
 * and re-plans it, so the preview's indexes point at the same items.
 */

import type { NextFunction, Request, Response, Router } from 'express';
import { isValidTimeZone, localDateInZone } from 'wwp-shared';
import { query } from '../../server/src/db';
import { currentUserId } from '../../server/src/auth/context';
import { createImportUpload, removeImportFile } from '../../server/src/plugins/uploads';
import { loadTimezoneAnchors } from '../../server/src/services/timezoneAnchors';
import { ArchiveError, decodeArchiveText, findByName, listArchive, type ArchiveEntry } from '../../server/src/services/importArchive';
import { sha256File } from './services/audioFiles';
import { MAX_NOTE_FILE_BYTES, attachFileToNote, deleteStoredNoteFile } from './services/noteFiles';
import {
  InputError,
  addTagsToNotes,
  normalizeTagNames,
  resolveTags,
  withTransaction,
} from './services/notesRepo';
import {
  LINKEDIN_MARKER_FILES,
  archiveNoteBody,
  exportDateFromFilename,
  planLinkedInImport,
  type LinkedInExportFiles,
  type LinkedInKind,
  type LinkedInPlan,
} from './services/linkedin';

export const DEFAULT_LINKEDIN_TAG = 'Imported from LinkedIn';

const upload = createImportUpload({
  fileFilter: (file) => (/\.zip$/i.test(file.originalname) ? null : `${file.originalname} is not a .zip file`),
  fileSize: MAX_NOTE_FILE_BYTES,
}).single('file');

function runUpload(req: Request, res: Response, next: NextFunction) {
  upload(req, res, (err?: unknown) => {
    if (!err) return next();
    const e = err as { code?: string; status?: number; message?: string };
    if (e.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: `The export is larger than ${MAX_NOTE_FILE_BYTES / 1024 / 1024} MB` });
    }
    if (e.status && e.status >= 400 && e.status < 500) return res.status(e.status).json({ error: e.message });
    if (e.code === 'LIMIT_UNEXPECTED_FILE') return res.status(400).json({ error: 'Upload one .zip file' });
    console.error('Failed to receive a LinkedIn export:', err);
    return res.status(500).json({ error: 'Failed to receive the file' });
  });
}

function sendError(res: Response, err: unknown, fallback: string) {
  if (err instanceof InputError || err instanceof ArchiveError) return res.status(400).json({ error: err.message });
  console.error(`${fallback}:`, err);
  return res.status(500).json({ error: fallback });
}

async function readExportFiles(entries: ArchiveEntry[]): Promise<LinkedInExportFiles> {
  if (!LINKEDIN_MARKER_FILES.some((name) => findByName(entries, name))) {
    throw new InputError('This doesn’t look like a LinkedIn data export (it has no Profile.csv, Connections.csv or Shares.csv)');
  }
  const text = async (name: string) => {
    const entry = findByName(entries, name);
    return entry ? decodeArchiveText(await entry.read()) : null;
  };
  const articles = await Promise.all(
    entries
      .filter((e) => /(^|\/)Articles\/.+\.html?$/i.test(e.path))
      .map(async (e) => ({ path: e.path, html: decodeArchiveText(await e.read()) })),
  );
  return {
    shares: await text('Shares.csv'),
    recommendationsReceived: await text('Recommendations_Received.csv'),
    recommendationsGiven: await text('Recommendations_Given.csv'),
    articles,
  };
}

interface LoadedExport {
  plan: LinkedInPlan;
  fallback: string;
  exportDate: string | null;
  fileCount: number;
  sha256: string;
  /** A note that already has this exact file attached (an earlier import kept it). */
  existingArchiveNoteId: string | null;
}

async function loadExport(req: Request, file: Express.Multer.File): Promise<LoadedExport> {
  const userId = currentUserId();
  const fallback = typeof req.body?.fallback_timezone === 'string' && isValidTimeZone(req.body.fallback_timezone)
    ? req.body.fallback_timezone
    : 'UTC';
  const entries = await listArchive(file.path);
  const files = await readExportFiles(entries);
  const [anchors, refs, sha256] = await Promise.all([
    loadTimezoneAnchors(userId),
    query(`SELECT source_ref FROM note_checkins WHERE user_id = $1 AND source_ref LIKE 'linkedin:%'`, [userId]),
    sha256File(file.path),
  ]);
  const existing = await query('SELECT note_id FROM note_files WHERE user_id = $1 AND sha256 = $2 LIMIT 1', [userId, sha256]);
  return {
    plan: planLinkedInImport({
      files,
      anchors,
      fallbackTimezone: fallback,
      existingRefs: new Set(refs.rows.map((r: { source_ref: string }) => r.source_ref)),
    }),
    fallback,
    exportDate: exportDateFromFilename(file.originalname),
    fileCount: entries.length,
    sha256,
    existingArchiveNoteId: (existing.rows[0]?.note_id as string | undefined) ?? null,
  };
}

function countByKind(rows: { kind: LinkedInKind }[]): Record<LinkedInKind, number> {
  const counts: Record<LinkedInKind, number> = { share: 0, article: 0, recommendation_received: 0, recommendation_given: 0 };
  for (const r of rows) counts[r.kind] += 1;
  return counts;
}

function parseSelected(raw: unknown): Set<number> | null {
  if (typeof raw !== 'string' || !raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new InputError('selected must be a JSON array of item indexes');
  }
  if (!Array.isArray(parsed)) throw new InputError('selected must be a JSON array of item indexes');
  return new Set(parsed.map(Number).filter(Number.isInteger));
}

export function registerLinkedInImportRoutes(router: Router): void {
  router.post('/linkedin/preview', runUpload, async (req: Request, res: Response) => {
    const file = req.file;
    try {
      if (!file) return res.status(400).json({ error: 'No file provided' });
      const loaded = await loadExport(req, file);
      const rows = loaded.plan.rows;
      res.json({
        filename: file.originalname,
        bytes: file.size,
        export_date: loaded.exportDate,
        file_count: loaded.fileCount,
        existing_archive_note_id: loaded.existingArchiveNoteId,
        default_tag: DEFAULT_LINKEDIN_TAG,
        total: rows.length,
        selected: rows.filter((r) => r.selected_default).length,
        fallback_count: rows.filter((r) => r.tz_source === 'fallback').length,
        duplicate_count: rows.filter((r) => r.duplicate).length,
        skipped_reposts: loaded.plan.skipped_reposts,
        counts: countByKind(rows),
        rows: rows.map(({ body, source_ref: _ref, ...rest }) => ({
          ...rest,
          word_count: body.trim() ? body.trim().split(/\s+/).length : 0,
        })),
      });
    } catch (err) {
      sendError(res, err, 'Failed to read the LinkedIn export');
    } finally {
      if (file) removeImportFile(file.path);
    }
  });

  router.post('/linkedin', runUpload, async (req: Request, res: Response) => {
    const file = req.file;
    const userId = currentUserId();
    let storedFileId: string | null = null;
    try {
      if (!file) return res.status(400).json({ error: 'No file provided' });
      const selected = parseSelected(req.body?.selected);
      const tagNames = normalizeTagNames(typeof req.body?.tag === 'string' ? [req.body.tag] : []);
      const keepArchive = req.body?.keep_archive === 'true';

      const loaded = await loadExport(req, file);
      const rows = loaded.plan.rows;
      const chosen = rows.filter((r) => (selected ? selected.has(r.index) : r.selected_default) && !r.error);
      if (chosen.length === 0 && !keepArchive) {
        return res.status(400).json({ error: 'Pick something to import, or keep the export as a note' });
      }

      const out = await withTransaction(async (client) => {
        const ids: string[] = [];
        for (const r of chosen) {
          const result = await client.query(
            `INSERT INTO note_checkins (user_id, title, body, checked_in_at, checkin_timezone, source, source_filename, source_ref)
             VALUES ($1, $2, $3, $4, $5, 'import', $6, $7) RETURNING id`,
            [userId, r.title, r.body, r.checked_in_at, r.timezone, `LinkedIn export: ${r.source_file}`.slice(0, 500), r.source_ref],
          );
          ids.push(result.rows[0].id as string);
        }

        let archiveNoteId: string | null = null;
        if (keepArchive) {
          const now = Date.now();
          const tz = loaded.fallback;
          const result = await client.query(
            `INSERT INTO note_checkins (user_id, title, body, checked_in_at, checkin_timezone, source, source_filename)
             VALUES ($1, $2, $3, $4, $5, 'import', $6) RETURNING id`,
            [
              userId,
              `LinkedIn data export (${loaded.exportDate ?? localDateInZone(now, tz)})`,
              archiveNoteBody({
                filename: file.originalname,
                bytes: file.size,
                fileCount: loaded.fileCount,
                exportDate: loaded.exportDate,
                imported: countByKind(chosen),
                skippedReposts: loaded.plan.skipped_reposts,
                leftOut: rows.length - chosen.length,
              }),
              new Date(now).toISOString(),
              tz,
              file.originalname.slice(0, 500),
            ],
          );
          archiveNoteId = result.rows[0].id as string;
          const stored = await attachFileToNote(client, userId, archiveNoteId, {
            path: file.path,
            filename: file.originalname,
            mime: 'application/zip',
          });
          storedFileId = stored.id;
        }

        const tagIds = await resolveTags(client, userId, tagNames);
        await addTagsToNotes(client, archiveNoteId ? [...ids, archiveNoteId] : ids, tagIds);
        return { ids, archiveNoteId };
      });

      res.json({
        imported: out.ids.length,
        skipped: rows.length - out.ids.length,
        imported_ids: out.ids,
        archive_note_id: out.archiveNoteId,
      });
    } catch (err) {
      // The transaction rolled back: the stored copy of the export has no row any more.
      if (storedFileId) deleteStoredNoteFile(userId, storedFileId);
      sendError(res, err, 'Failed to import the LinkedIn export');
    } finally {
      if (file) removeImportFile(file.path);
    }
  });
}
