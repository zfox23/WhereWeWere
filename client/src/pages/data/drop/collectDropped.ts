/**
 * The files in a drop or a file picker, with folders walked recursively.
 * Hidden files and folders (a leading dot, e.g. .DS_Store) are left out.
 */

export interface DroppedEntry {
  file: File;
  /** Path inside a dropped folder, e.g. 'Takeout/My Activity/Flights/MyActivity.html', else the name. */
  path: string;
}

const hidden = (name: string) => name.startsWith('.') || name === 'Thumbs.db' || name === 'desktop.ini';

function readAll(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = [];
    const next = () => reader.readEntries((batch) => {
      if (batch.length === 0) resolve(all);
      else { all.push(...batch); next(); }
    }, reject);
    next();
  });
}

async function walk(entry: FileSystemEntry, out: DroppedEntry[]): Promise<void> {
  if (hidden(entry.name)) return;
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
    out.push({ file, path: entry.fullPath.replace(/^\//, '') || file.name });
  } else if (entry.isDirectory) {
    const children = await readAll((entry as FileSystemDirectoryEntry).createReader());
    for (const child of children) await walk(child, out);
  }
}

/** Files from a drop. Falls back to the flat file list where entries aren't supported. */
export async function collectDropped(data: DataTransfer): Promise<DroppedEntry[]> {
  const items = Array.from(data.items ?? []).filter((i) => i.kind === 'file');
  const entries = items.map((i) => i.webkitGetAsEntry?.() ?? null);
  if (entries.length > 0 && entries.every(Boolean)) {
    const out: DroppedEntry[] = [];
    for (const e of entries) await walk(e as FileSystemEntry, out);
    return out;
  }
  return fromFileList(data.files);
}

/** Files from an <input type="file"> (with `webkitdirectory`, they carry their relative path). */
export function fromFileList(list: FileList | File[] | null): DroppedEntry[] {
  return Array.from(list ?? [])
    .map((file) => ({ file, path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name }))
    .filter(({ path }) => !path.split('/').some(hidden));
}
