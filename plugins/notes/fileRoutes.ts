/**
 * File attachments for notes — upload, list, download, delete.
 * Mounted on the notes router (/api/v1/notes).
 *
 *   GET    /checkins/:id/files   the note's files
 *   POST   /checkins/:id/files   attach files (multipart field `files`, up to 20 per request)
 *   GET    /files/:id            download the original (always as an attachment)
 *   DELETE /files/:id            remove the row and the stored file
 *
 * Files are sent back with `Content-Disposition: attachment` and `nosniff`
 * whatever their type, so an uploaded HTML or SVG file is never rendered as a
 * page of this site.
 */

import fs from 'fs';
import { pipeline } from 'stream/promises';
import type { NextFunction, Request, Response, Router } from 'express';
import { query } from '../../server/src/db';
import { isUuid } from '../../server/src/services/batching';
import { currentUserId } from '../../server/src/auth/context';
import { createImportUpload, removeImportFile } from '../../server/src/plugins/uploads';
import {
  MAX_FILES_PER_UPLOAD,
  MAX_NOTE_FILE_BYTES,
  attachFileToNote,
  attachmentDisposition,
  deleteStoredNoteFile,
  listNoteFiles,
  noteFilePath,
  type NoteFileRow,
} from './services/noteFiles';
import { db } from './services/notesRepo';

const upload = createImportUpload({ fileFilter: () => null, fileSize: MAX_NOTE_FILE_BYTES })
  .array('files', MAX_FILES_PER_UPLOAD);

function fail(res: Response, err: unknown, fallback: string) {
  console.error(`${fallback}:`, err);
  return res.status(500).json({ error: fallback });
}

/** Multer's rejections (too big, too many) as 400s. */
function runUpload(req: Request, res: Response, next: NextFunction) {
  upload(req, res, (err?: unknown) => {
    if (!err) return next();
    const code = (err as { code?: string }).code;
    if (code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: `A file is larger than ${MAX_NOTE_FILE_BYTES / 1024 / 1024} MB` });
    }
    if (code === 'LIMIT_UNEXPECTED_FILE' || code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ error: `Attach at most ${MAX_FILES_PER_UPLOAD} files at a time` });
    }
    return fail(res, err, 'Failed to receive the files');
  });
}

async function ownsNote(userId: string, noteId: string): Promise<boolean> {
  return ((await query('SELECT 1 FROM note_checkins WHERE id = $1 AND user_id = $2', [noteId, userId])).rowCount ?? 0) > 0;
}

export function registerFileRoutes(router: Router): void {
  router.get('/checkins/:id/files', async (req: Request, res: Response) => {
    const userId = currentUserId();
    try {
      const id = String(req.params.id);
      if (!isUuid(id) || !(await ownsNote(userId, id))) return res.status(404).json({ error: 'Note not found' });
      res.json(await listNoteFiles(db, userId, id));
    } catch (err) {
      fail(res, err, 'Failed to list files');
    }
  });

  router.post('/checkins/:id/files', runUpload, async (req: Request, res: Response) => {
    const userId = currentUserId();
    const files = Array.isArray(req.files) ? req.files : [];
    try {
      const id = String(req.params.id);
      if (!isUuid(id) || !(await ownsNote(userId, id))) return res.status(404).json({ error: 'Note not found' });
      if (files.length === 0) return res.status(400).json({ error: 'No files provided' });
      const rows: NoteFileRow[] = [];
      for (const f of files) {
        rows.push(await attachFileToNote(db, userId, id, { path: f.path, filename: f.originalname, mime: f.mimetype }));
      }
      res.status(201).json(rows);
    } catch (err) {
      fail(res, err, 'Failed to attach the files');
    } finally {
      for (const f of files) removeImportFile(f.path);
    }
  });

  router.get('/files/:id', async (req: Request, res: Response) => {
    const userId = currentUserId();
    try {
      const id = String(req.params.id);
      if (!isUuid(id)) return res.status(404).json({ error: 'File not found' });
      const row = (await query('SELECT filename, mime FROM note_files WHERE id = $1 AND user_id = $2', [id, userId])).rows[0];
      const file = noteFilePath(userId, id);
      if (!row || !fs.existsSync(file)) return res.status(404).json({ error: 'File not found' });
      res.setHeader('Content-Type', row.mime);
      res.setHeader('Content-Length', String(fs.statSync(file).size));
      res.setHeader('Content-Disposition', attachmentDisposition(row.filename));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      await pipeline(fs.createReadStream(file), res).catch((err) => {
        if ((err as NodeJS.ErrnoException).code === 'ERR_STREAM_PREMATURE_CLOSE') return; // the browser hung up
        console.error('Failed to send a note file:', err);
      });
    } catch (err) {
      if (res.headersSent) res.destroy();
      else fail(res, err, 'Failed to read the file');
    }
  });

  router.delete('/files/:id', async (req: Request, res: Response) => {
    const userId = currentUserId();
    try {
      const id = String(req.params.id);
      if (!isUuid(id)) return res.status(404).json({ error: 'File not found' });
      // Removing the only content of an otherwise empty note would leave a blank note.
      const sole = await query(
        `SELECT 1 FROM note_files f JOIN note_checkins n ON n.id = f.note_id
          WHERE f.id = $1 AND f.user_id = $2
            AND COALESCE(btrim(n.title), '') = '' AND n.body !~ '\\S'
            AND NOT EXISTS (SELECT 1 FROM note_files o WHERE o.note_id = n.id AND o.id <> f.id)
            AND NOT EXISTS (SELECT 1 FROM note_audio a WHERE a.note_id = n.id)`,
        [id, userId],
      );
      if ((sole.rowCount ?? 0) > 0) {
        return res.status(409).json({ error: 'This is the only content of the note; delete the note instead' });
      }
      const r = await query('DELETE FROM note_files WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
      if (r.rowCount === 0) return res.status(404).json({ error: 'File not found' });
      deleteStoredNoteFile(userId, id);
      res.json({ message: 'File deleted', id });
    } catch (err) {
      fail(res, err, 'Failed to delete the file');
    }
  });
}
