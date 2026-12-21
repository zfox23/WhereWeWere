/**
 * Builds the FileSample importers' `detect` reads: the start of the file as
 * text and, for archives, the paths inside. Everything is read in the
 * browser from slices of the file, so a 2 GB Takeout archive costs a few
 * small reads (a zip's central directory) and nothing is uploaded.
 */

import type { FileSample } from 'wwp-shared';

const HEAD_BYTES = 64 * 1024;
/** How much of a .tgz is decompressed looking for entry names. */
const TGZ_SCAN_BYTES = 64 * 1024 * 1024;
const MAX_ENTRIES = 20_000;

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toLowerCase() : '';
}

async function readBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

/** True when the bytes look like text: no NUL bytes and few control characters. */
export function looksLikeText(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return true;
  // UTF-16 with a BOM is text, but our parsers want UTF-8: treat as binary.
  let control = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0) return false;
    if (b < 9 || (b > 13 && b < 32)) control++;
  }
  return control / bytes.length < 0.02;
}

const isZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05);
const isGzip = (b: Uint8Array) => b[0] === 0x1f && b[1] === 0x8b;
const isTar = (b: Uint8Array) => b.length > 262 && String.fromCharCode(...b.subarray(257, 262)) === 'ustar';

const utf8 = new TextDecoder('utf-8', { fatal: false });
const latin1 = new TextDecoder('latin1');

/** Paths in a zip, from its central directory (zip64 included). */
export async function zipEntries(file: Blob): Promise<string[] | null> {
  const tailSize = Math.min(file.size, 66 * 1024);
  const tail = await readBytes(file.slice(file.size - tailSize));
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  // End of central directory record: PK\x05\x06, searched from the end.
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  let count = view.getUint16(eocd + 10, true);
  let size = view.getUint32(eocd + 12, true);
  let offset = view.getUint32(eocd + 16, true);
  // Zip64: the locator sits just before the EOCD and points at the zip64 EOCD.
  if ((offset === 0xffffffff || size === 0xffffffff || count === 0xffff) && eocd >= 20
    && view.getUint32(eocd - 20, true) === 0x07064b50) {
    const zip64Offset = Number(view.getBigUint64(eocd - 20 + 8, true));
    const rec = await readBytes(file.slice(zip64Offset, zip64Offset + 56));
    const rv = new DataView(rec.buffer, rec.byteOffset, rec.byteLength);
    if (rv.getUint32(0, true) !== 0x06064b50) return null;
    count = Number(rv.getBigUint64(32, true));
    size = Number(rv.getBigUint64(40, true));
    offset = Number(rv.getBigUint64(48, true));
  }
  if (offset + size > file.size || size > 64 * 1024 * 1024) return null;
  const dir = await readBytes(file.slice(offset, offset + size));
  const dv = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  const names: string[] = [];
  let p = 0;
  while (p + 46 <= dir.length && names.length < Math.min(count, MAX_ENTRIES)) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const flags = dv.getUint16(p + 8, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const raw = dir.subarray(p + 46, p + 46 + nameLen);
    // Bit 11: the name is UTF-8; otherwise CP437, close enough to latin1 for paths.
    names.push((flags & 0x800 ? utf8 : latin1).decode(raw));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return names;
}

/** Entry names from tar bytes (as many as `bytes` holds). */
export function tarEntries(bytes: Uint8Array): string[] {
  const names: string[] = [];
  let p = 0;
  let longName: string | null = null;
  while (p + 512 <= bytes.length && names.length < MAX_ENTRIES) {
    const header = bytes.subarray(p, p + 512);
    if (header.every((b) => b === 0)) break;
    const field = (start: number, len: number) => {
      const slice = header.subarray(start, start + len);
      const end = slice.indexOf(0);
      return utf8.decode(end >= 0 ? slice.subarray(0, end) : slice);
    };
    const size = parseInt(field(124, 12).trim() || '0', 8) || 0;
    const type = String.fromCharCode(header[156]);
    const body = p + 512;
    if (type === 'L') {
      // GNU long name: the next entry's name is in this entry's body.
      const nameBytes = bytes.subarray(body, Math.min(body + size, bytes.length));
      const end = nameBytes.indexOf(0);
      longName = utf8.decode(end >= 0 ? nameBytes.subarray(0, end) : nameBytes);
    } else if (type !== 'x' && type !== 'g') {
      const prefix = field(345, 155);
      const name = longName ?? (prefix ? `${prefix}/${field(0, 100)}` : field(0, 100));
      names.push(name);
      longName = null;
    }
    p = body + Math.ceil(size / 512) * 512;
  }
  return names;
}

/** Decompresses up to `limit` bytes of a gzip file. */
async function gunzipHead(file: Blob, limit: number): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = file.stream().pipeThrough(new DecompressionStream('gzip'));
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (total < limit) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    reader.cancel().catch(() => {});
    const out = new Uint8Array(Math.min(total, limit));
    let o = 0;
    for (const c of chunks) {
      const take = Math.min(c.length, out.length - o);
      out.set(c.subarray(0, take), o);
      o += take;
      if (o >= out.length) break;
    }
    return out;
  } catch {
    return null;
  }
}

export async function sampleFile(file: File, path = file.name): Promise<FileSample> {
  const head = await readBytes(file.slice(0, HEAD_BYTES));
  let entries: string[] | null = null;
  let text = '';
  let binary = !looksLikeText(head);

  if (isZip(head)) {
    entries = await zipEntries(file).catch(() => null);
    binary = true;
  } else if (isGzip(head)) {
    binary = true;
    const inner = await gunzipHead(file, isTarName(file.name) ? TGZ_SCAN_BYTES : HEAD_BYTES);
    if (inner && isTar(inner)) {
      entries = tarEntries(inner);
    } else if (inner && looksLikeText(inner.subarray(0, HEAD_BYTES))) {
      // A gzipped single file (e.g. a .json.gz): detect on its content.
      text = utf8.decode(inner.subarray(0, HEAD_BYTES)).replace(/^\uFEFF/, '');
      binary = false;
    }
  } else if (isTar(head)) {
    binary = true;
    entries = tarEntries(await readBytes(file.slice(0, Math.min(file.size, TGZ_SCAN_BYTES))));
  } else if (!binary) {
    text = utf8.decode(head).replace(/^\uFEFF/, '');
  }

  return {
    name: file.name,
    path,
    extension: extensionOf(file.name),
    type: file.type,
    size: file.size,
    text,
    binary,
    head,
    entries,
  };
}

function isTarName(name: string): boolean {
  return /\.(tgz|tar\.gz)$/i.test(name);
}
