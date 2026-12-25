/**
 * A ZIP archive, for exports made of many files. Nothing in it is compressed:
 * nearly all of it is audio and pictures, which wouldn't get smaller.
 */

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  /** With "/" between folders. */
  path: string;
  bytes: Uint8Array<ArrayBuffer>;
}

/** (Up to 4 GB and 65,535 files, which is what a plain ZIP holds.) */
export function zip(entries: ZipEntry[], at = new Date()): Blob {
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1);
  const date = ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  const parts: BlobPart[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const { path, bytes } of entries) {
    const name = new TextEncoder().encode(path);
    /** What the entry's own header and its line in the directory both say. */
    const about = new DataView(new ArrayBuffer(26));
    about.setUint16(0, 20, true); // version needed
    about.setUint16(2, 0x0800, true); // names are UTF-8
    about.setUint16(6, time, true); // (4: stored as it is)
    about.setUint16(8, date, true);
    about.setUint32(10, crc32(bytes), true);
    about.setUint32(14, bytes.length, true);
    about.setUint32(18, bytes.length, true);
    about.setUint16(22, name.length, true);
    const shared = new Uint8Array(about.buffer);

    const local = new Uint8Array(30 + name.length);
    local.set([0x50, 0x4b, 3, 4]);
    local.set(shared, 4);
    local.set(name, 30);
    parts.push(local, bytes);

    const line = new Uint8Array(46 + name.length);
    line.set([0x50, 0x4b, 1, 2, 20, 0]);
    line.set(shared, 6);
    new DataView(line.buffer).setUint32(42, offset, true);
    line.set(name, 46);
    directory.push(line);
    offset += local.length + bytes.length;
  }
  const size = directory.reduce((n, d) => n + d.length, 0);
  if (offset + size > 0xffffffff || entries.length > 0xffff) throw new Error('That’s too much for one ZIP file');
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end.buffer], { type: 'application/zip' });
}
