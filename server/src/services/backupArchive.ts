/**
 * Backup v2 archive helpers: build the backup ZIP bundle (export) and
 * extract one safely (import).
 *
 * ZIP layout (see plans/backup-v2-zip.md):
 *   backup.json               manifest { format, schemaVersion, exportedAt, user, settings }
 *   companions.json           core companion table dump (all check-in types + standalone names)
 *   postcards.json            "Postcard From Your Past" history (Profile > Reflect)
 *   forecasts.json            My Future forecasts and look-backs (Profile > My Future)
 *   day_narratives.json       Day one-liners written on demand (Day summary)
 *   face_links.json           Which Immich person is which account (Settings > Sharing)
 *   plugins/<id>.json         one PluginBackupEntry per plugin
 *   plugins/<id>/files/...    optional plugin-owned files (e.g. tracks GPX)
 *   appearance/wallpaper.<ext> optional photo wallpaper (Settings > Display)
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import { ZipArchive } from 'archiver';
import * as unzipper from 'unzipper';
import type { PluginBackupPayload, PluginBackupFile } from '../plugins/backup';

export const BACKUP_FORMAT = 'wherewewere-backup';
export const LATEST_BACKUP_SCHEMA_VERSION = 2;

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  user: unknown;
  settings: unknown;
}

/**
 * Zip an entire directory (contents, not the directory itself) into a
 * buffer. Used by tests to rebuild partial bundles.
 */
export function zipDirectory(dir: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const archive = new ZipArchive({ zlib: { level: 6 } });
    const chunks: Buffer[] = [];
    archive.on('data', (chunk) => chunks.push(chunk));
    archive.on('error', (err) => reject(err));
    archive.on('end', () => resolve(Buffer.concat(chunks)));
    archive.directory(dir, false);
    archive.finalize().catch(reject);
  });
}

export interface BackupZipProgress {
  /** Archive entries written so far. */
  processed: number;
  /** Total entries that will be written. */
  total: number;
}

/**
 * Build a backup v2 ZIP into a temp file and resolve with its path. Building
 * to disk first (rather than streaming to the response) means the download
 * can carry an exact Content-Length and the caller can report progress. When
 * `companions` is a (possibly empty) array it is written as `companions.json`
 * — the core companion table dump (every check-in type plus standalone
 * names), so the plugins' own payloads no longer carry companion rows.
 * The caller removes the file.
 */
export function buildBackupZip(
  manifest: BackupManifest,
  pluginsPayload: PluginBackupPayload,
  files: PluginBackupFile[],
  companions?: unknown,
  postcards?: unknown,
  onProgress?: (progress: BackupZipProgress) => void,
  /** Core-owned files: `name` is the full path inside the ZIP. */
  coreFiles: { absPath: string; name: string }[] = [],
  forecasts?: unknown,
  /** More core JSON files: each written as `name` when `rows` is an array. */
  coreJson: { name: string; rows: unknown }[] = [],
): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wwb-export-'));
  const zipPath = path.join(dir, 'backup.zip');
  return new Promise((resolve, reject) => {
    const archive = new ZipArchive({ zlib: { level: 6 } });
    const out = fs.createWriteStream(zipPath);
    let settled = false;
    const done = (err?: Error) => {
      if (settled) return;
      settled = true;
      if (err) {
        removeBackupTempDir(dir);
        reject(err);
      } else {
        resolve(zipPath);
      }
    };

    archive.on('warning', (err) => done(err instanceof Error ? err : new Error(String(err))));
    archive.on('error', (err) => done(err));
    out.on('error', (err) => done(err));
    out.on('close', () => done());
    archive.on('progress', (p) => {
      onProgress?.({ processed: p.entries.processed, total: p.entries.total });
    });
    archive.pipe(out);

    archive.append(JSON.stringify(manifest, null, 2), { name: 'backup.json' });
    if (Array.isArray(companions)) {
      archive.append(JSON.stringify(companions, null, 2), { name: 'companions.json' });
    }
    if (Array.isArray(postcards)) {
      archive.append(JSON.stringify(postcards, null, 2), { name: 'postcards.json' });
    }
    if (Array.isArray(forecasts)) {
      archive.append(JSON.stringify(forecasts, null, 2), { name: 'forecasts.json' });
    }
    for (const { name, rows } of coreJson) {
      if (Array.isArray(rows)) archive.append(JSON.stringify(rows, null, 2), { name });
    }
    for (const [pluginId, entry] of Object.entries(pluginsPayload)) {
      archive.append(JSON.stringify(entry, null, 2), { name: `plugins/${pluginId}.json` });
    }
    for (const file of coreFiles) {
      if (!fs.existsSync(file.absPath)) continue;
      // Images are already compressed: store, don't deflate.
      archive.file(file.absPath, { name: file.name, ...({ store: true } as object) });
    }
    for (const file of files) {
      if (!fs.existsSync(file.absPath)) continue; // row already fell back to inline
      // Audio is already compressed: deflating it again only burns CPU.
      const store = /\.(webm|ogg|m4a|mp3|aac|flac|wav)$/i.test(file.zipPath);
      archive.file(file.absPath, { name: `plugins/${file.pluginId}/${file.zipPath}`, ...(store ? { store: true } : {}) });
    }

    archive.finalize().catch((err) => done(err));
  });
}

/**
 * Validate an archive entry name: relative, no `..` segments, and the
 * resolved destination must stay inside `root`. Returns the destination
 * path, or null for unsafe names.
 */
function safeArchiveDest(root: string, name: string): string | null {
  if (name.startsWith('/') || name.split(/[\\/]/).some((seg) => seg === '..')) return null;
  const dest = path.resolve(root, name);
  if (dest !== path.resolve(root) && !dest.startsWith(path.resolve(root) + path.sep)) return null;
  return dest;
}

/** Hard limits on what a restore will unpack, so a hostile or corrupt archive can't fill the disk. */
export const BACKUP_EXTRACT_LIMITS = {
  maxEntries: 50_000,
  maxEntryBytes: 2 * 1024 * 1024 * 1024,
  // Note audio is already compressed, so a backup with hours of it is close to its upload size.
  maxTotalBytes: 32 * 1024 * 1024 * 1024,
  /** Only enforced for entries above minBytesForRatioCheck (tiny text compresses very well legitimately). */
  maxCompressionRatio: 2_000,
  minBytesForRatioCheck: 50 * 1024 * 1024,
};

/**
 * Extract a backup ZIP into a fresh temp directory. `source` is either a
 * Buffer or the path of an already-uploaded file (the upload route streams to
 * disk so a 500 MB archive isn't held in memory). Rejects entries with
 * absolute paths or `..` segments (path traversal), and archives that exceed
 * BACKUP_EXTRACT_LIMITS (entry count, per-entry and total size, compression
 * ratio), counting the bytes actually written so a lying header can't bypass
 * the cap. Returns the extracted root directory; the caller must remove it
 * when done.
 */
export async function extractBackupZip(source: Buffer | string): Promise<string> {
  const limits = BACKUP_EXTRACT_LIMITS;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wherewewere-backup-restore-'));
  const bufferZipPath = path.join(root, '__backup.zip');
  const zipPath = typeof source === 'string' ? source : bufferZipPath;

  try {
    if (typeof source !== 'string') fs.writeFileSync(bufferZipPath, source);
    const cd = await unzipper.Open.file(zipPath);

    if (cd.files.length > limits.maxEntries) {
      throw new Error(`Backup archive has too many entries (${cd.files.length})`);
    }
    let declaredTotal = 0;
    for (const file of cd.files) {
      const size = Number(file.uncompressedSize) || 0;
      const packed = Number(file.compressedSize) || 0;
      if (size > limits.maxEntryBytes) {
        throw new Error(`Backup archive entry is too large: ${file.path}`);
      }
      if (size > limits.minBytesForRatioCheck && packed > 0 && size / packed > limits.maxCompressionRatio) {
        throw new Error(`Backup archive entry has a suspicious compression ratio: ${file.path}`);
      }
      declaredTotal += size;
      if (declaredTotal > limits.maxTotalBytes) {
        throw new Error('Backup archive is too large when extracted');
      }
    }

    let writtenTotal = 0;
    for (const file of cd.files) {
      const name = file.path;
      if (file.type === 'Directory') {
        const dest = safeArchiveDest(root, name);
        if (dest === null) {
          throw new Error(`Blocked unsafe path in backup archive: ${name}`);
        }
        fs.mkdirSync(dest, { recursive: true });
        continue;
      }

      const dest = safeArchiveDest(root, name);
      if (dest === null) {
        throw new Error(`Blocked unsafe path in backup archive: ${name}`);
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });

      const declared = Number(file.uncompressedSize) || 0;
      const entry = file.stream();
      await new Promise<void>((resolve, reject) => {
        const out = fs.createWriteStream(dest);
        let entryBytes = 0;
        const abort = (err: Error) => {
          entry.destroy();
          out.destroy();
          reject(err);
        };
        out.on('finish', () => resolve());
        out.on('error', reject);
        entry.on('error', reject);
        entry.on('data', (chunk: Buffer) => {
          entryBytes += chunk.length;
          writtenTotal += chunk.length;
          if (entryBytes > Math.max(declared, 0) + 1024 || entryBytes > limits.maxEntryBytes) {
            abort(new Error(`Backup archive entry exceeds its declared size: ${name}`));
          } else if (writtenTotal > limits.maxTotalBytes) {
            abort(new Error('Backup archive is too large when extracted'));
          }
        });
        entry.pipe(out);
      });
    }

    if (typeof source !== 'string') fs.unlinkSync(bufferZipPath);
  } catch (err) {
    fs.rmSync(root, { recursive: true, force: true });
    throw err;
  }

  return root;
}

/** Read a JSON file from an extracted backup bundle, or null when absent. */
export function readBackupJsonFile(root: string, relPath: string): unknown | null {
  const abs = path.join(root, relPath);
  if (!abs.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(abs)) return null;
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf-8'));
  } catch {
    return null;
  }
}

/** List `plugins/<id>.json` entries present in an extracted bundle. */
export function listBackupPluginFiles(root: string): string[] {
  const dir = path.join(root, 'plugins');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length));
}

/** Remove an extracted bundle directory, ignoring cleanup failures. */
export function removeBackupTempDir(root: string): void {
  try {
    fs.rmSync(root, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}
