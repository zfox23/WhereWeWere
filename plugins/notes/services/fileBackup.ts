/**
 * Backup v2 / restore of note file attachments.
 *
 * The ZIP carries, under plugins/notes/attachments/:
 *   index.json              every file row (metadata), each naming its file
 *   <id>/<original name>    the file, byte for byte (browsable in the ZIP)
 * Restore runs inside the notes backupImport transaction, after the notes. Rows
 * are bound to the restoring user (the backup's user ids are ignored), each
 * file's SHA-256 is checked against the index before it is placed, a file whose
 * note didn't restore is skipped, and nothing is overwritten (restoring twice
 * is harmless).
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import type { BackupFileRef } from 'wwp-shared';
import { query } from '../../../server/src/db';
import { isUuid } from '../../../server/src/services/batching';
import { cleanFilename, cleanMime, noteFilePath, storeNoteFile } from './noteFiles';
import type { Queryable } from './notesRepo';

export const FILES_ZIP_DIR = 'attachments';
export const FILES_INDEX = `${FILES_ZIP_DIR}/index.json`;

interface IndexEntry {
  id: string;
  note_id: string;
  filename: string;
  mime: string;
  bytes: number;
  sha256: string;
  position: number;
  created_at: string;
  /** ZIP path of the file, relative to the plugin folder. */
  file: string;
}

/** A ZIP entry name for the file: its own folder, its own (sanitized) name. */
function zipName(id: string, filename: string): string {
  const safe = cleanFilename(filename).replace(/[<>:"|?*]/g, '_');
  return `${FILES_ZIP_DIR}/${id}/${safe}`;
}

/**
 * Everything the backup should ship for this user's note files. The index is
 * written into `tempDir` when given (so it can share the audio's staging
 * folder), else into a new folder returned as `tempDir`.
 */
export async function planFileBackup(userId: string, tempDir?: string): Promise<{ files: BackupFileRef[]; tempDir?: string }> {
  const rows = (await query(
    `SELECT id, note_id, filename, mime, bytes::float8 AS bytes, sha256, position, created_at
       FROM note_files WHERE user_id = $1 ORDER BY created_at`,
    [userId],
  )).rows as Omit<IndexEntry, 'file'>[];
  const files: BackupFileRef[] = [];
  const entries: IndexEntry[] = [];
  for (const row of rows) {
    const abs = noteFilePath(userId, row.id);
    if (!fs.existsSync(abs)) continue; // a row without its file can't be restored
    const file = zipName(row.id, row.filename);
    entries.push({ ...row, file });
    files.push({ zipPath: file, absPath: abs });
  }
  if (entries.length === 0) return { files: [] };

  const dir = tempDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'wwp-note-files-backup-'));
  const indexPath = path.join(dir, 'attachments-index.json');
  fs.writeFileSync(indexPath, JSON.stringify({ version: 1, files: entries }));
  files.unshift({ zipPath: FILES_INDEX, absPath: indexPath });
  return { files, tempDir: tempDir ? undefined : dir };
}

/**
 * Restore note files from an extracted backup (`filesDir` is this plugin's
 * folder in it). Returns how many were restored; skips are reported in `errors`.
 */
export async function restoreFileBackup(
  client: Queryable,
  userId: string,
  filesDir: string | undefined,
  errors: string[] = [],
): Promise<number> {
  if (!filesDir) return 0;
  const root = path.resolve(filesDir);
  const indexPath = path.join(root, FILES_INDEX);
  if (!fs.existsSync(indexPath)) return 0; // an older backup, or one without attachments
  let entries: IndexEntry[];
  try {
    const parsed = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as { files?: IndexEntry[] };
    entries = Array.isArray(parsed.files) ? parsed.files : [];
  } catch {
    errors.push('The attachment index in this backup could not be read, so its attachments were skipped.');
    return 0;
  }
  let restored = 0;
  for (const e of entries) {
    const label = typeof e?.filename === 'string' ? e.filename : String(e?.id ?? 'unknown');
    try {
      if (!isUuid(e.id) || !isUuid(e.note_id) || typeof e.file !== 'string' || !/^[0-9a-f]{64}$/i.test(String(e.sha256))) {
        errors.push(`Skipped attachment "${label}": its entry in the backup is invalid.`);
        continue;
      }
      // The path comes from the backup: stay inside the extracted folder.
      const inside = path.resolve(root, e.file);
      if (!inside.startsWith(path.join(root, FILES_ZIP_DIR) + path.sep)) {
        errors.push(`Skipped attachment "${label}": unsafe file path.`);
        continue;
      }
      if (!fs.existsSync(inside)) {
        errors.push(`Skipped attachment "${label}": the file is missing from the backup.`);
        continue;
      }
      const noteOk = ((await client.query('SELECT 1 FROM note_checkins WHERE id = $1 AND user_id = $2', [e.note_id, userId])).rowCount ?? 0) > 0;
      if (!noteOk) {
        errors.push(`Skipped attachment "${label}": its note was not restored.`);
        continue;
      }
      const exists = await client.query('SELECT 1 FROM note_files WHERE id = $1', [e.id]);
      if ((exists.rowCount ?? 0) > 0) continue; // already there
      const sha = String(e.sha256).toLowerCase();
      let stored: { bytes: number };
      try {
        stored = await storeNoteFile(userId, inside, e.id, sha);
      } catch {
        errors.push(`Skipped attachment "${label}": the file is corrupted (checksum mismatch).`);
        continue;
      }
      const inserted = await client.query(
        `INSERT INTO note_files (id, user_id, note_id, filename, mime, bytes, sha256, position, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::timestamptz, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [
          e.id, userId, e.note_id, cleanFilename(label), cleanMime(e.mime), stored.bytes, sha,
          Number.isInteger(e.position) ? e.position : 0, e.created_at ?? null,
        ],
      );
      if ((inserted.rowCount ?? 0) > 0) restored += 1;
    } catch (err) {
      errors.push(`Skipped attachment "${label}": ${err instanceof Error ? err.message : 'restore failed'}.`);
    }
  }
  return restored;
}
