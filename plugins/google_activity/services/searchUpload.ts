/**
 * Google Activity — finding the Google Search history in an upload.
 *
 * Accepts what the Flights importer does: MyActivity.json / .html itself, or
 * a .zip / .tgz / .tar holding Takeout/My Activity/Search/MyActivity.*. A
 * search history runs to tens or hundreds of megabytes, so files are read as
 * a stream, one entry at a time, instead of being held and parsed whole.
 */

import fs from 'fs';
import { Readable } from 'stream';
import zlib from 'zlib';
import { ArchiveError, listArchive } from '../../../server/src/services/importArchive';
import { HTML_ENTRY_START, entryFromHtml, entryFromJson, type RawActivityEntry } from './takeout';
import { UploadError, readTarFiles, type ActivityFile } from './upload';

const ACTIVITY_FILE = /(^|\/)MyActivity\.(html?|json)$/i;
const SEARCH_FILE = /(^|\/)Search\/MyActivity\.(html?|json)$/i;

/** Unpacked size limits: a file streamed from disk or a .zip, and one held from a .tgz. */
const MAX_STREAMED_BYTES = 1024 * 1024 * 1024;
const MAX_TAR_FILE_BYTES = 256 * 1024 * 1024;
/** One entry is about 1 KB. Anything near this isn't an activity file. */
const MAX_ENTRY_CHARS = 4 * 1024 * 1024;

/** True for an entry of Google Search. */
export function isSearchEntry(e: RawActivityEntry): boolean {
  return e.header === 'Search' || e.products.includes('Search');
}

async function* textChunks(input: Readable): AsyncGenerator<string> {
  const decoder = new TextDecoder('utf-8');
  let bytes = 0;
  for await (const chunk of input as AsyncIterable<Buffer>) {
    bytes += chunk.length;
    if (bytes > MAX_STREAMED_BYTES) throw new UploadError('That file is too large to read');
    yield decoder.decode(chunk, { stream: true });
  }
  yield decoder.decode();
}

/** Each object of a JSON array, parsed as soon as it is complete. */
export async function* jsonArrayItems(chunks: AsyncIterable<string>): AsyncGenerator<unknown> {
  const QUOTE = 34, BACKSLASH = 92, OPEN = 123, CLOSE = 125, OPEN_LIST = 91, CLOSE_LIST = 93;
  let opened = false;
  let depth = 0; // inside the outer array
  let inString = false;
  let escaped = false;
  let carry = '';
  for await (const chunk of chunks) {
    let i = 0;
    if (!opened) {
      const first = chunk.search(/\S/);
      if (first === -1) continue;
      if (chunk.charCodeAt(first) !== OPEN_LIST) throw new UploadError('That isn’t a My Activity JSON file');
      opened = true;
      i = first + 1;
    }
    let start = depth > 0 ? 0 : -1;
    for (; i < chunk.length; i++) {
      const c = chunk.charCodeAt(i);
      if (inString) {
        if (escaped) escaped = false;
        else if (c === BACKSLASH) escaped = true;
        else if (c === QUOTE) inString = false;
      } else if (c === QUOTE) {
        inString = true;
      } else if (c === OPEN || c === OPEN_LIST) {
        if (depth === 0) start = i;
        depth += 1;
      } else if (c === CLOSE || c === CLOSE_LIST) {
        if (depth === 0) return; // the outer array's end
        depth -= 1;
        if (depth === 0) {
          const text = carry + chunk.slice(start, i + 1);
          carry = '';
          start = -1;
          let item: unknown;
          try {
            item = JSON.parse(text);
          } catch {
            throw new UploadError('That isn’t a readable JSON file');
          }
          yield item;
        }
      }
    }
    if (start >= 0) carry += chunk.slice(start);
    if (carry.length > MAX_ENTRY_CHARS) throw new UploadError('That isn’t a My Activity JSON file');
  }
  throw new UploadError(opened ? 'That JSON file is cut short: its end is missing' : 'That file is empty');
}

/** The markup of each entry of a My Activity .html file. */
export async function* htmlEntryBlocks(chunks: AsyncIterable<string>): AsyncGenerator<string> {
  let buffer = '';
  let inEntry = false;
  for await (const chunk of chunks) {
    buffer += chunk;
    let at = buffer.indexOf(HTML_ENTRY_START);
    while (at !== -1) {
      if (inEntry) yield buffer.slice(0, at);
      inEntry = true;
      buffer = buffer.slice(at + HTML_ENTRY_START.length);
      at = buffer.indexOf(HTML_ENTRY_START);
    }
    if (buffer.length > MAX_ENTRY_CHARS) throw new UploadError('That isn’t a My Activity page');
  }
  if (inEntry) yield buffer;
}

async function searchEntries(name: string, input: Readable): Promise<RawActivityEntry[]> {
  const out: RawActivityEntry[] = [];
  const add = (e: RawActivityEntry | null) => {
    if (e && isSearchEntry(e)) out.push(e);
  };
  try {
    if (/\.json$/i.test(name)) for await (const item of jsonArrayItems(textChunks(input))) add(entryFromJson(item));
    else for await (const block of htmlEntryBlocks(textChunks(input))) add(entryFromHtml(block));
  } finally {
    input.destroy();
  }
  return out;
}

/** The Google Search activity in an upload. Throws UploadError when there is none. */
export async function readSearchUpload(filePath: string, originalName: string): Promise<ActivityFile[]> {
  const name = originalName.toLowerCase();
  const files: ActivityFile[] = [];
  if (/\.(html?|json)$/.test(name)) {
    files.push({ path: originalName, entries: await searchEntries(originalName, fs.createReadStream(filePath)) });
  } else if (name.endsWith('.zip')) {
    try {
      const all = (await listArchive(filePath)).filter((e) => ACTIVITY_FILE.test(e.path));
      const search = all.filter((e) => SEARCH_FILE.test(e.path));
      for (const e of search.length ? search : all) {
        files.push({ path: e.path, entries: await searchEntries(e.path, e.stream()) });
      }
    } catch (err) {
      if (err instanceof UploadError) throw err;
      throw new UploadError(err instanceof ArchiveError ? err.message : 'That .zip couldn’t be read; it may be damaged');
    }
  } else if (/\.(tgz|tar\.gz|tar)$/.test(name)) {
    const kind = name.endsWith('.tar') ? '.tar' : '.tgz';
    const stream = fs.createReadStream(filePath);
    try {
      const input = kind === '.tar' ? stream : stream.pipe(zlib.createGunzip());
      const found = await readTarFiles(input, (p) => SEARCH_FILE.test(p), (f) => f.length > 0, MAX_TAR_FILE_BYTES);
      for (const f of found) files.push({ path: f.path, entries: await searchEntries(f.path, Readable.from([f.data])) });
    } catch (err) {
      if (err instanceof UploadError) throw err;
      throw new UploadError(`That file isn’t a readable ${kind} archive`);
    } finally {
      stream.destroy();
    }
  } else {
    throw new UploadError('Upload MyActivity.json (or .html), or a .zip / .tgz holding it');
  }

  const withEntries = files.filter((f) => f.entries.length > 0);
  if (withEntries.length === 0) {
    throw new UploadError(
      'No Google Search activity found. In your Takeout it’s Takeout/My Activity/Search/MyActivity.json (or .html)',
    );
  }
  return withEntries;
}
