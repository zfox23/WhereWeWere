/**
 * Google Activity — importing Google Search history (mounted at
 * /api/v1/google-activity/search).
 *
 *   POST /import/preview   totals, years and a few entries (multipart `file`;
 *                          optional `export_timezone`)
 *   POST /import           add everything that isn't here yet, and optionally
 *                          keep the upload as a note (`keep_archive`)
 *
 * Stateless like the Flights import, but all-or-nothing: a history is far too
 * long to tick entry by entry.
 */

import { Router, type Request, type Response } from 'express';
import { isValidTimeZone, localDateInZone } from 'wwp-shared';
import { query } from '../../server/src/db';
import { currentUserId } from '../../server/src/auth/context';
import { removeImportFile } from '../../server/src/plugins/uploads';
import { loadTimezoneAnchors } from '../../server/src/services/timezoneAnchors';
import { sha256File } from '../notes/services/audioFiles';
import { attachFileToNote, deleteStoredNoteFile } from '../notes/services/noteFiles';
import { withTransaction } from '../notes/services/notesRepo';
import { insertEntries } from './services/entries';
import { DEFAULT_EXPORT_ZONE, InputError, runUpload, sendError, uploadMime } from './services/importHttp';
import { PRODUCT_SEARCH, describeSearchPlan, planSearchImport, type SearchPlan } from './services/searchPlan';
import { readSearchUpload } from './services/searchUpload';
import { commonTimeLabel, zoneForLabel } from './services/takeout';

export const searchRouter = Router();

interface Loaded {
  plan: SearchPlan;
  files: string[];
  exportTimezone: string;
  timeLabel: string | null;
}

async function loadUpload(req: Request, file: Express.Multer.File): Promise<Loaded> {
  const userId = currentUserId();
  const requested = typeof req.body?.export_timezone === 'string' ? req.body.export_timezone : '';
  if (requested && !isValidTimeZone(requested)) throw new InputError(`Unknown time zone: ${requested.slice(0, 60)}`);
  const files = await readSearchUpload(file.path, file.originalname);
  const timeLabel = commonTimeLabel(files.flatMap((f) => f.entries));
  const exportTimezone = requested || (zoneForLabel(timeLabel) ?? DEFAULT_EXPORT_ZONE);
  const [anchors, refs, deleted] = await Promise.all([
    loadTimezoneAnchors(userId),
    query('SELECT source_ref FROM google_activity_entries WHERE user_id = $1 AND product = $2', [userId, PRODUCT_SEARCH]),
    query('SELECT source_ref FROM google_activity_deleted WHERE user_id = $1', [userId]),
  ]);
  return {
    plan: planSearchImport({
      files,
      exportTimezone,
      anchors,
      existingRefs: new Set(refs.rows.map((r: { source_ref: string }) => r.source_ref)),
      deletedRefs: new Set(deleted.rows.map((r: { source_ref: string }) => r.source_ref)),
    }),
    files: files.map((f) => f.path),
    exportTimezone,
    timeLabel,
  };
}

/** Body of the note that keeps the upload: counts only, never what was searched for. */
function archiveNoteBody(filename: string, added: { searches: number; visits: number }): string {
  const n = (count: number, one: string, many: string) => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;
  return [
    `My Google Search history from Google Takeout (${filename.replace(/([\\`*_[\]<>])/g, '\\$1')}), kept as it was uploaded.`,
    '',
    `Imported ${n(added.searches, 'search', 'searches')} and ${n(added.visits, 'visited page', 'visited pages')}.`,
  ].join('\n');
}

searchRouter.post('/import/preview', runUpload, async (req: Request, res: Response) => {
  const file = req.file;
  try {
    if (!file) return res.status(400).json({ error: 'No file provided' });
    const loaded = await loadUpload(req, file);
    const existing = await query('SELECT note_id FROM note_files WHERE user_id = $1 AND sha256 = $2 LIMIT 1', [
      currentUserId(),
      await sha256File(file.path),
    ]);
    res.json({
      filename: file.originalname,
      bytes: file.size,
      files: loaded.files,
      time_label: loaded.timeLabel,
      export_timezone: loaded.exportTimezone,
      existing_archive_note_id: (existing.rows[0]?.note_id as string | undefined) ?? null,
      ...describeSearchPlan(loaded.plan),
    });
  } catch (err) {
    sendError(res, err, 'Failed to read the Google Search export');
  } finally {
    if (file) removeImportFile(file.path);
  }
});

searchRouter.post('/import', runUpload, async (req: Request, res: Response) => {
  const file = req.file;
  const userId = currentUserId();
  let storedFileId: string | null = null;
  try {
    if (!file) return res.status(400).json({ error: 'No file provided' });
    const keepArchive = req.body?.keep_archive === 'true';
    const { plan, exportTimezone } = await loadUpload(req, file);
    const fresh = plan.rows.filter((r) => !r.duplicate);
    if (fresh.length === 0 && !keepArchive) {
      return res.status(400).json({ error: 'Everything in this file is already imported' });
    }

    const out = await withTransaction(async (client) => {
      const add = (kind: 'search' | 'visit') =>
        insertEntries(
          client,
          userId,
          fresh.filter((r) => r.kind === kind).map((r) => ({
            product: PRODUCT_SEARCH,
            kind,
            title: r.title,
            url: r.url,
            occurred_at: new Date(r.at).toISOString(),
            timezone: r.timezone,
            details: r.details,
            source_ref: r.source_ref,
            source_filename: `Google Takeout: ${r.source_file}`.slice(0, 500),
          })),
        );
      const imported = { searches: await add('search'), visits: await add('visit') };

      let archiveNoteId: string | null = null;
      if (keepArchive) {
        const now = Date.now();
        const note = await client.query(
          `INSERT INTO note_checkins (user_id, title, body, checked_in_at, checkin_timezone, source, source_filename)
           VALUES ($1, $2, $3, $4, $5, 'import', $6) RETURNING id`,
          [
            userId,
            `Google Search history export (${localDateInZone(now, exportTimezone)})`,
            archiveNoteBody(file.originalname, imported),
            new Date(now).toISOString(),
            exportTimezone,
            file.originalname.slice(0, 500),
          ],
        );
        archiveNoteId = note.rows[0].id as string;
        const stored = await attachFileToNote(client, userId, archiveNoteId, {
          path: file.path,
          filename: file.originalname,
          mime: uploadMime(file.originalname),
        });
        storedFileId = stored.id;
      }
      return { imported, archive_note_id: archiveNoteId };
    });
    res.json(out);
  } catch (err) {
    // The transaction rolled back: the stored copy of the upload has no row any more.
    if (storedFileId) deleteStoredNoteFile(userId, storedFileId);
    sendError(res, err, 'Failed to import the Google Search export');
  } finally {
    if (file) removeImportFile(file.path);
  }
});
