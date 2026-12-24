/**
 * Reading an uploaded export archive (.zip) for an importer: list its files
 * and read the few an importer needs, with size caps so a hostile archive
 * can't exhaust memory. macOS resource forks (__MACOSX/, ._*) are ignored, and
 * paths are normalized to forward slashes with no leading folder assumptions:
 * exports are often re-zipped with an extra top-level folder.
 */

import type { Readable } from 'stream';
import * as unzipper from 'unzipper';

/** Largest single entry an importer may read into memory. */
export const MAX_ENTRY_BYTES = 64 * 1024 * 1024;

export interface ArchiveEntry {
  /** Path inside the archive, forward slashes. */
  path: string;
  /** File name without folders. */
  name: string;
  /** Uncompressed size as recorded in the archive. */
  size: number;
  /** The entry's bytes (refuses entries over MAX_ENTRY_BYTES). */
  read: () => Promise<Buffer>;
  /** The entry's bytes as a stream, for files too big to hold; the caller caps them. */
  stream: () => Readable;
}

export class ArchiveError extends Error {}

/** Every file in the archive. Throws ArchiveError when it isn't a readable ZIP. */
export async function listArchive(zipPath: string): Promise<ArchiveEntry[]> {
  let directory: unzipper.CentralDirectory;
  try {
    directory = await unzipper.Open.file(zipPath);
  } catch {
    throw new ArchiveError('That file isn’t a readable .zip archive');
  }
  const entries: ArchiveEntry[] = [];
  for (const file of directory.files) {
    if (file.type !== 'File') continue;
    const p = file.path.replace(/\\/g, '/');
    const name = p.split('/').pop() ?? p;
    if (p.startsWith('__MACOSX/') || p.includes('/__MACOSX/') || name.startsWith('._') || name === '.DS_Store') continue;
    entries.push({
      path: p,
      name,
      size: file.uncompressedSize,
      read: async () => {
        if (file.uncompressedSize > MAX_ENTRY_BYTES) {
          throw new ArchiveError(`${name} is too large to read (${Math.round(file.uncompressedSize / 1024 / 1024)} MB)`);
        }
        return file.buffer();
      },
      stream: () => file.stream(),
    });
  }
  return entries;
}

/** Decode bytes as UTF-8 (dropping a BOM), falling back to Latin-1 for invalid UTF-8. */
export function decodeArchiveText(bytes: Buffer): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('latin1').decode(bytes);
  }
  return text.replace(/^﻿/, '');
}

/** The entry with this file name (case-insensitive), preferring the shallowest path. */
export function findByName(entries: ArchiveEntry[], name: string): ArchiveEntry | null {
  const lower = name.toLowerCase();
  const hits = entries.filter((e) => e.name.toLowerCase() === lower);
  hits.sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path));
  return hits[0] ?? null;
}
