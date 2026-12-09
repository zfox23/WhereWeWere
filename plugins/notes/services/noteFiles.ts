/**
 * Notes plugin — file attachments of any type (a PDF, an image, the original
 * zip of a data export...). Rows live in `note_files` (migration 091); the
 * bytes live on disk at <DATA_DIR>/<user>/uploads/note_files/<id>, under the
 * row id only, so the user's file name never reaches the filesystem.
 */

import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { config } from '../../../server/src/config';
import { sha256File } from './audioFiles';
import type { Queryable } from './notesRepo';

/** Per-file size cap (matches the 500 MB request limit of the bundled nginx). */
export const MAX_NOTE_FILE_BYTES = 500 * 1024 * 1024;
/** Files accepted in one upload request. */
export const MAX_FILES_PER_UPLOAD = 20;

export interface NoteFileRow {
  id: string;
  note_id: string;
  filename: string;
  mime: string;
  bytes: number;
  sha256: string;
  position: number;
  created_at: string | Date;
}

export const NOTE_FILE_COLUMNS = 'id, note_id, filename, mime, bytes::float8 AS bytes, sha256, position, created_at';

/** <dataDir>/<userId>/uploads/note_files/ */
export function noteFilesDir(userId: string): string {
  return path.join(config.dataDir, userId, 'uploads', 'note_files');
}

export function noteFilePath(userId: string, fileId: string): string {
  return path.join(noteFilesDir(userId), fileId);
}

/** A display name safe to store and to send back in Content-Disposition. */
export function cleanFilename(name: string): string {
  const base = (name.split(/[\\/]/).pop() ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  if (!base || base === '.' || base === '..') return 'file';
  if (base.length <= 255) return base;
  const ext = path.extname(base).slice(0, 20);
  return base.slice(0, 255 - ext.length) + ext;
}

const MIME_RE = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}$/;

/** The browser's MIME type when it is well formed, else a generic binary type. */
export function cleanMime(mime: string | undefined | null): string {
  const base = (mime ?? '').split(';')[0].trim().toLowerCase();
  return MIME_RE.test(base) ? base : 'application/octet-stream';
}

/**
 * Copy `srcPath` into the user's folder as `fileId`, returning its checksum and
 * size. The source is left alone (callers remove their temp files). When
 * `expectedSha256` is given and differs, nothing is kept and this throws.
 */
export async function storeNoteFile(
  userId: string,
  srcPath: string,
  fileId: string,
  expectedSha256?: string,
): Promise<{ sha256: string; bytes: number }> {
  fs.mkdirSync(noteFilesDir(userId), { recursive: true });
  const dest = noteFilePath(userId, fileId);
  await fs.promises.copyFile(srcPath, dest);
  const sha256 = await sha256File(dest);
  if (expectedSha256 && sha256 !== expectedSha256.toLowerCase()) {
    await fs.promises.unlink(dest).catch(() => {});
    throw new Error('Checksum mismatch; the stored file does not match the original');
  }
  const { size } = await fs.promises.stat(dest);
  return { sha256, bytes: size };
}

export function deleteStoredNoteFile(userId: string, fileId: string): void {
  fs.unlink(noteFilePath(userId, fileId), () => {});
}

/**
 * Remove the stored files of rows that were just deleted, but only once each
 * row is really gone (a rolled-back transaction keeps its files). `delayMs`
 * lets callers inside a transaction wait for the commit.
 */
export function scheduleNoteFileCleanup(userId: string, fileIds: string[], isGone: (id: string) => Promise<boolean>, delayMs = 0): void {
  if (fileIds.length === 0) return;
  const run = async () => {
    for (const id of fileIds) {
      try {
        if (await isGone(id)) deleteStoredNoteFile(userId, id);
      } catch {
        // best effort: a leftover file is harmless
      }
    }
  };
  if (delayMs > 0) setTimeout(() => void run(), delayMs).unref();
  else void run();
}

export async function noteFileRowGone(executor: Queryable, fileId: string): Promise<boolean> {
  return ((await executor.query('SELECT 1 FROM note_files WHERE id = $1', [fileId])).rowCount ?? 0) === 0;
}

/**
 * Store `srcPath` and attach it to the note (appended after its other files).
 * The file is copied before the row is written; if the insert fails the copy
 * is removed again. Callers inside a transaction that later rolls back should
 * remove the returned file id themselves.
 */
export async function attachFileToNote(
  executor: Queryable,
  userId: string,
  noteId: string,
  file: { path: string; filename: string; mime?: string | null },
): Promise<NoteFileRow> {
  const id = randomUUID();
  const { sha256, bytes } = await storeNoteFile(userId, file.path, id);
  try {
    const result = await executor.query(
      `INSERT INTO note_files (id, user_id, note_id, filename, mime, bytes, sha256, position)
       VALUES ($1, $2, $3, $4, $5, $6, $7,
               (SELECT COALESCE(MAX(position) + 1, 0) FROM note_files WHERE note_id = $3))
       RETURNING ${NOTE_FILE_COLUMNS}`,
      [id, userId, noteId, cleanFilename(file.filename), cleanMime(file.mime), bytes, sha256],
    );
    return result.rows[0] as NoteFileRow;
  } catch (err) {
    deleteStoredNoteFile(userId, id);
    throw err;
  }
}

export async function listNoteFiles(executor: Queryable, userId: string, noteId: string): Promise<NoteFileRow[]> {
  const result = await executor.query(
    `SELECT ${NOTE_FILE_COLUMNS} FROM note_files WHERE note_id = $1 AND user_id = $2 ORDER BY position, created_at`,
    [noteId, userId],
  );
  return result.rows as NoteFileRow[];
}

export async function noteHasFiles(executor: Queryable, userId: string, noteId: string): Promise<boolean> {
  const r = await executor.query('SELECT 1 FROM note_files WHERE note_id = $1 AND user_id = $2 LIMIT 1', [noteId, userId]);
  return (r.rowCount ?? 0) > 0;
}

/** `Content-Disposition: attachment` with an ASCII fallback and the UTF-8 name (RFC 6266 / 5987). */
export function attachmentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
