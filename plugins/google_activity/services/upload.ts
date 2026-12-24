/**
 * Google Activity — finding the Flights activity in an upload.
 *
 * Accepted: the MyActivity.html / .json itself, a .zip holding it, or a
 * Takeout .tgz / .tar.gz / .tar (streamed: reading stops at the Flights
 * file, so a big archive is never unpacked). The Flights file is the one in
 * a "Flights" folder (Takeout/My Activity/Flights/MyActivity.html); a .zip
 * without one has every MyActivity file read and its Flights entries kept.
 */

import fs from 'fs';
import zlib from 'zlib';
import { ArchiveError, decodeArchiveText, listArchive, MAX_ENTRY_BYTES } from '../../../server/src/services/importArchive';
import { isFlightsEntry, parseActivityHtml, parseActivityJson, type RawActivityEntry } from './takeout';

export class UploadError extends Error {}

export interface ActivityFile {
  /** Where it was (the upload's own name, or the path inside the archive). */
  path: string;
  entries: RawActivityEntry[];
}

const ACTIVITY_FILE = /(^|\/)MyActivity\.(html?|json)$/i;
const FLIGHTS_FILE = /(^|\/)Flights\/MyActivity\.(html?|json)$/i;

export const ACCEPTED_UPLOAD = /\.(html?|json|zip|tgz|tar\.gz|tar)$/i;

function parseActivityText(name: string, text: string): RawActivityEntry[] {
  if (/\.json$/i.test(name)) {
    try {
      return parseActivityJson(text);
    } catch {
      throw new UploadError(`${name.split('/').pop()} isn’t a My Activity JSON file`);
    }
  }
  return parseActivityHtml(text);
}

// ---------------------------------------------------------------------------
// tar (ustar + GNU long names + pax paths), streamed
// ---------------------------------------------------------------------------

function tarString(block: Buffer, start: number, length: number): string {
  const slice = block.subarray(start, start + length);
  const end = slice.indexOf(0);
  return slice.subarray(0, end === -1 ? length : end).toString('utf8');
}

function tarSize(block: Buffer): number {
  const field = block.subarray(124, 136);
  if (field[0] & 0x80) {
    // Base-256 (GNU, files over 8 GB).
    let n = 0;
    for (let i = 1; i < field.length; i++) n = n * 256 + field[i];
    return n;
  }
  const text = tarString(block, 124, 12).trim();
  return text ? parseInt(text, 8) : 0;
}

function paxPath(data: Buffer): string | null {
  const text = data.toString('utf8');
  let i = 0;
  while (i < text.length) {
    const space = text.indexOf(' ', i);
    if (space === -1) break;
    const len = parseInt(text.slice(i, space), 10);
    if (!Number.isFinite(len) || len <= 0) break;
    const record = text.slice(space + 1, i + len - 1);
    if (record.startsWith('path=')) return record.slice(5);
    i += len;
  }
  return null;
}

/**
 * Files in a tar stream whose path `want` accepts, read whole (each up to
 * `maxBytes`). `stop` ends the read early once it has what it needs.
 */
export async function readTarFiles(
  input: NodeJS.ReadableStream,
  want: (path: string) => boolean,
  stop: (found: { path: string; data: Buffer }[]) => boolean,
  maxBytes = MAX_ENTRY_BYTES,
): Promise<{ path: string; data: Buffer }[]> {
  const found: { path: string; data: Buffer }[] = [];
  let pending: Buffer = Buffer.alloc(0);
  // Current entry being read: bytes left (data + padding), and where to put it.
  let remaining = 0;
  let padding = 0;
  let collecting: { path: string; chunks: Buffer[]; size: number; kind: 'file' | 'longname' | 'pax' } | null = null;
  let nextName: string | null = null;
  let zeroBlocks = 0;
  let done = false;

  const finishEntry = () => {
    if (!collecting) return;
    const data = Buffer.concat(collecting.chunks);
    if (collecting.kind === 'longname') nextName = tarString(data, 0, data.length);
    else if (collecting.kind === 'pax') nextName = paxPath(data) ?? nextName;
    else found.push({ path: collecting.path, data });
    collecting = null;
  };

  for await (const raw of input as AsyncIterable<Buffer>) {
    pending = pending.length ? Buffer.concat([pending, raw]) : raw;
    let offset = 0;
    while (!done) {
      if (remaining > 0) {
        const take = Math.min(remaining, pending.length - offset);
        if (take <= 0) break;
        if (collecting) collecting.chunks.push(pending.subarray(offset, offset + take));
        offset += take;
        remaining -= take;
        if (remaining === 0) {
          finishEntry();
          if (stop(found)) done = true;
        }
        continue;
      }
      if (padding > 0) {
        const take = Math.min(padding, pending.length - offset);
        if (take <= 0) break;
        offset += take;
        padding -= take;
        continue;
      }
      if (pending.length - offset < 512) break;
      const header = pending.subarray(offset, offset + 512);
      offset += 512;
      if (header.every((b) => b === 0)) {
        zeroBlocks += 1;
        if (zeroBlocks >= 2) done = true;
        continue;
      }
      zeroBlocks = 0;
      if (!tarString(header, 257, 6).startsWith('ustar') && tarString(header, 0, 100) === '') {
        throw new UploadError('That file isn’t a readable .tar archive');
      }
      const size = tarSize(header);
      const type = String.fromCharCode(header[156] || 48);
      const prefix = tarString(header, 345, 155);
      const name = nextName ?? (prefix ? `${prefix}/${tarString(header, 0, 100)}` : tarString(header, 0, 100));
      remaining = size;
      padding = (512 - (size % 512)) % 512;
      if (type === 'L') {
        collecting = { path: '', chunks: [], size, kind: 'longname' };
      } else if (type === 'x') {
        collecting = { path: '', chunks: [], size, kind: 'pax' };
      } else {
        nextName = null;
        const isFile = type === '0' || type === '7' || type === '\0';
        if (isFile && want(name)) {
          if (size > maxBytes) throw new UploadError(`${name.split('/').pop()} is too large to read`);
          collecting = { path: name, chunks: [], size, kind: 'file' };
        } else collecting = null;
      }
      if (remaining === 0) {
        finishEntry();
        if (stop(found)) done = true;
      }
    }
    pending = pending.subarray(offset);
    if (done) break;
  }
  if (typeof (input as fs.ReadStream).destroy === 'function') (input as fs.ReadStream).destroy();
  return found;
}

// ---------------------------------------------------------------------------
// The upload
// ---------------------------------------------------------------------------

function pickFlights<T extends { path: string }>(files: T[]): T[] {
  const flights = files.filter((f) => FLIGHTS_FILE.test(f.path));
  return flights.length ? flights : files;
}

/** The Flights activity in an upload. Throws UploadError when there is none. */
export async function readFlightsUpload(filePath: string, originalName: string): Promise<ActivityFile[]> {
  const name = originalName.toLowerCase();
  let files: ActivityFile[];
  if (/\.(html?|json)$/.test(name)) {
    const bytes = await fs.promises.readFile(filePath);
    files = [{ path: originalName, entries: parseActivityText(originalName, decodeArchiveText(bytes)) }];
  } else if (name.endsWith('.zip')) {
    let entries;
    try {
      entries = await listArchive(filePath);
    } catch (err) {
      if (err instanceof ArchiveError) throw new UploadError(err.message);
      throw err;
    }
    const candidates = pickFlights(entries.filter((e) => ACTIVITY_FILE.test(e.path)));
    files = [];
    for (const e of candidates) {
      let bytes: Buffer;
      try {
        bytes = await e.read();
      } catch (err) {
        if (err instanceof ArchiveError) continue;
        throw err;
      }
      files.push({ path: e.path, entries: parseActivityText(e.path, decodeArchiveText(bytes)) });
    }
  } else if (/\.(tgz|tar\.gz|tar)$/.test(name)) {
    const stream = fs.createReadStream(filePath);
    const gz = !name.endsWith('.tar');
    const input = gz ? stream.pipe(zlib.createGunzip()) : stream;
    let found: { path: string; data: Buffer }[];
    try {
      found = await readTarFiles(input, (p) => FLIGHTS_FILE.test(p), (f) => f.length > 0);
    } catch (err) {
      if (err instanceof UploadError) throw err;
      throw new UploadError(gz ? 'That file isn’t a readable .tgz archive' : 'That file isn’t a readable .tar archive');
    } finally {
      stream.destroy();
    }
    files = found.map((f) => ({ path: f.path, entries: parseActivityText(f.path, decodeArchiveText(f.data)) }));
  } else {
    throw new UploadError('Upload MyActivity.html (or .json), or a .zip / .tgz holding it');
  }

  const flights = files
    .map((f) => ({ path: f.path, entries: f.entries.filter(isFlightsEntry) }))
    .filter((f) => f.entries.length > 0);
  if (flights.length === 0) {
    throw new UploadError(
      'No Google Flights activity found. In your Takeout it’s Takeout/My Activity/Flights/MyActivity.html',
    );
  }
  return flights;
}
