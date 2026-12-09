/**
 * File attachments on a note: a download list for the detail page, and the
 * editor's field (attach, remove; changes apply when the note is saved).
 */

import { useRef } from 'react';
import { Download, File as FileIcon, FileArchive, Paperclip, Plus, Undo2, X } from 'lucide-react';
import { notes, type NoteFile } from './api';

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(Math.round(bytes / 1024), 1)} KB`;
}

function KindIcon({ name, mime }: { name: string; mime: string }) {
  const archive = /zip|compressed|tar|gzip/.test(mime) || /\.(zip|tar|gz|tgz|7z|rar)$/i.test(name);
  return archive
    ? <FileArchive size={16} className="text-gray-400 shrink-0" aria-hidden />
    : <FileIcon size={16} className="text-gray-400 shrink-0" aria-hidden />;
}

/** The note's files, each with a download button. Renders nothing when there are none. */
export function NoteFileList({ files }: { files: NoteFile[] }) {
  if (files.length === 0) return null;
  return (
    <ul className="space-y-1.5" aria-label="Attached files">
      {files.map((f) => (
        <li
          key={f.id}
          className="flex items-center gap-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white/50 dark:bg-gray-800/40 px-3 py-2"
        >
          <KindIcon name={f.filename} mime={f.mime} />
          <span className="min-w-0 flex-1 truncate text-sm text-gray-800 dark:text-gray-200" title={f.filename}>{f.filename}</span>
          <span className="text-xs text-gray-500 dark:text-gray-400 shrink-0">{formatFileSize(Number(f.bytes))}</span>
          <a
            href={notes.fileUrl(f.id)}
            download={f.filename}
            aria-label={`Download ${f.filename}`}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-primary-700 dark:text-primary-300 hover:bg-primary-50 dark:hover:bg-primary-900/30"
          >
            <Download size={13} /> Download
          </a>
        </li>
      ))}
    </ul>
  );
}

interface FieldProps {
  /** Files the note already has (edit mode). */
  existing: NoteFile[];
  /** Ids of `existing` to remove on save. */
  removed: Set<string>;
  onToggleRemove: (id: string) => void;
  /** Files chosen here, uploaded on save. */
  pending: File[];
  onPendingChange: (files: File[]) => void;
}

/** The note form's attachments: what's there, what will be added, what will be removed. */
export function NoteFilesField({ existing, removed, onToggleRemove, pending, onPendingChange }: FieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rowClass = 'flex items-center gap-2 rounded-xl border border-gray-200 dark:border-gray-700 px-3 py-1.5';

  return (
    <div>
      <span className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Files</span>
      {(existing.length > 0 || pending.length > 0) && (
        <ul className="space-y-1.5 mb-2">
          {existing.map((f) => {
            const gone = removed.has(f.id);
            return (
              <li key={f.id} className={`${rowClass} ${gone ? 'opacity-50' : ''}`}>
                <KindIcon name={f.filename} mime={f.mime} />
                <span className={`min-w-0 flex-1 truncate text-sm ${gone ? 'line-through' : ''}`} title={f.filename}>{f.filename}</span>
                <span className="text-xs text-gray-500 dark:text-gray-400 shrink-0">
                  {gone ? 'Removed on save' : formatFileSize(Number(f.bytes))}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleRemove(f.id)}
                  aria-label={gone ? `Keep ${f.filename}` : `Remove ${f.filename}`}
                  className="rounded-md p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  {gone ? <Undo2 size={14} /> : <X size={14} />}
                </button>
              </li>
            );
          })}
          {pending.map((f, i) => (
            <li key={`${f.name}-${i}`} className={rowClass}>
              <KindIcon name={f.name} mime={f.type} />
              <span className="min-w-0 flex-1 truncate text-sm" title={f.name}>{f.name}</span>
              <span className="text-xs text-gray-500 dark:text-gray-400 shrink-0">{formatFileSize(f.size)} · attached on save</span>
              <button
                type="button"
                onClick={() => onPendingChange(pending.filter((_, j) => j !== i))}
                aria-label={`Don't attach ${f.name}`}
                className="rounded-md p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={inputRef}
        type="file"
        multiple
        className="sr-only"
        aria-label="Attach files"
        onChange={(e) => {
          const chosen = Array.from(e.target.files ?? []);
          if (chosen.length) onPendingChange([...pending, ...chosen]);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-gray-300 dark:border-gray-600 px-3 py-1.5 text-sm text-gray-600 dark:text-gray-300 hover:border-primary-400 hover:text-primary-700 dark:hover:text-primary-300"
      >
        {existing.length + pending.length > 0 ? <Plus size={14} /> : <Paperclip size={14} />}
        Attach files
      </button>
    </div>
  );
}
