/**
 * The Data page's file-drop pieces: the landing drop zone, the full-page
 * overlay while dragging, the review dialog for files with several (or no)
 * importers, the queue strip, the formats table, and the help for files
 * nothing recognizes.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronRight, Copy, FolderOpen, Loader2, SkipForward, Upload, X } from 'lucide-react';
import type { FileSample } from 'wwp-shared';
import { copyText } from '../../../utils/clipboard';
import { fromFileList, type DroppedEntry } from './collectDropped';
import { allDropTargets, targetLabel, type DropTarget, type FileMatch, type QueueJob } from './routing';
import { formatBytes, unsupportedPrompt } from './unsupportedPrompt';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3';

/** Hidden pickers for files and folders. */
function usePickers(onEntries: (entries: DroppedEntry[]) => void) {
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const take = (input: HTMLInputElement) => {
    const entries = fromFileList(input.files);
    input.value = '';
    if (entries.length) onEntries(entries);
  };
  const inputs = (
    <>
      <input ref={filesRef} type="file" multiple className="hidden" aria-label="Choose files to import" onChange={(e) => take(e.currentTarget)} />
      <input
        ref={folderRef}
        type="file"
        className="hidden"
        aria-label="Choose a folder to import"
        onChange={(e) => take(e.currentTarget)}
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
      />
    </>
  );
  return { inputs, chooseFiles: () => filesRef.current?.click(), chooseFolder: () => folderRef.current?.click() };
}

export function DropZone({ onEntries, busy, title = 'Drop files or folders anywhere on this page', hint }: {
  onEntries: (entries: DroppedEntry[]) => void;
  busy: boolean;
  title?: string;
  hint?: string;
}) {
  const { inputs, chooseFiles, chooseFolder } = usePickers(onEntries);
  return (
    <div className={`${CARD} p-6`}>
      <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl px-6 py-10 text-center space-y-3">
        {busy
          ? <Loader2 size={32} className="mx-auto text-primary-600 animate-spin" />
          : <Upload size={32} className="mx-auto text-gray-400" />}
        <p className="text-base font-medium text-gray-800 dark:text-gray-200">
          {busy ? 'Looking at your files…' : title}
        </p>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {hint ?? "Exports from other apps go to the plugin that reads them, where you check what's in them before anything is imported."}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <button type="button" onClick={chooseFiles} disabled={busy} className="btn-primary inline-flex items-center gap-2">
            <Upload size={16} /> Choose files
          </button>
          <button type="button" onClick={chooseFolder} disabled={busy} className="btn-secondary inline-flex items-center gap-2">
            <FolderOpen size={16} /> Choose folder
          </button>
        </div>
        {inputs}
      </div>
    </div>
  );
}

/** Phones: a big button above the section list, and the formats behind a link. */
export function MobileImportStart({ onEntries, busy }: { onEntries: (entries: DroppedEntry[]) => void; busy: boolean }) {
  const { inputs, chooseFiles } = usePickers(onEntries);
  return (
    <div className="space-y-2">
      <button type="button" onClick={chooseFiles} disabled={busy} className="btn-primary w-full inline-flex items-center justify-center gap-2 py-3 text-base">
        {busy ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}
        {busy ? 'Looking at your files…' : 'Choose files to import'}
      </button>
      {inputs}
      <details className="text-sm">
        <summary className="cursor-pointer select-none text-primary-700 dark:text-primary-400 px-1">What can I import?</summary>
        <div className="mt-2"><FormatsTable /></div>
      </details>
    </div>
  );
}

/** While files are dragged over the Data page: a full-page target. */
export function DropOverlay({ onEntriesDropped }: { onEntriesDropped: (data: DataTransfer) => void }) {
  const [visible, setVisible] = useState(false);
  const depth = useRef(0);

  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current += 1;
      setVisible(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setVisible(false);
    };
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e) || !e.dataTransfer) return;
      e.preventDefault();
      depth.current = 0;
      setVisible(false);
      onEntriesDropped(e.dataTransfer);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [onEntriesDropped]);

  if (!visible) return null;
  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-primary-900/30 backdrop-blur-sm pointer-events-none" data-testid="drop-overlay">
      <div className="rounded-3xl border-4 border-dashed border-white/80 bg-white/90 dark:bg-gray-900/90 px-12 py-10 text-center shadow-2xl">
        <Upload size={40} className="mx-auto text-primary-600 mb-3" />
        <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">Drop to import</p>
        <p className="text-sm text-gray-500 dark:text-gray-400">Each file goes to the plugin that reads it</p>
      </div>
    </div>
  );
}

function extensions(accept: string): string {
  return accept.split(',').map((a) => a.trim()).filter((a) => a.startsWith('.')).join(' ');
}

/** Every importer: what it takes and from where. */
export function FormatsTable() {
  const targets = useMemo(() => allDropTargets(), []);
  return (
    <div className={`${CARD} p-4 sm:p-6`}>
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3">What can I import?</h2>
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {targets.map((t) => (
          <li key={t.key} className="py-2.5 sm:grid sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-4">
            <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
              {t.importer.title}
              <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{t.section}</span>
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">
              {t.importer.formats}
              {extensions(t.importer.accept) && (
                <span className="block text-xs font-mono text-gray-400 dark:text-gray-500 mt-0.5">{extensions(t.importer.accept)}</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function UnsupportedHelp({ samples }: { samples: FileSample[] }) {
  const prompt = useMemo(() => unsupportedPrompt(samples), [samples]);
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-4 space-y-2 text-sm text-amber-900 dark:text-amber-100">
      <p className="flex items-start gap-2 font-medium">
        <AlertCircle size={16} className="shrink-0 mt-0.5" />
        {samples.length === 1
          ? <>WhereWeWere can't import <span className="font-mono break-all">{samples[0].name}</span> yet.</>
          : <>WhereWeWere can't import {samples.length} of these files yet.</>}
      </p>
      <p>
        No plugin reads {samples.length === 1 ? 'this kind of file' : 'these kinds of file'}. You can teach it: in the
        WhereWeWere source, ask Claude Code to use the <code>import-data-export</code> skill to add it as a new data
        type to an existing plugin, or the <code>create-checkin-plugin</code> skill to make a new check-in type for it.
        This request describes the {samples.length === 1 ? 'file' : 'files'}:
      </p>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-white/70 dark:bg-gray-950/60 p-3 text-xs text-gray-800 dark:text-gray-200">{prompt}</pre>
      <button
        type="button"
        onClick={() => copyText(prompt).then((ok) => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 2000); } })}
        className="btn-secondary inline-flex items-center gap-1.5 text-xs"
      >
        {copied ? <CheckCircle2 size={14} className="text-green-600" /> : <Copy size={14} />}
        {copied ? 'Copied' : 'Copy request'}
      </button>
    </div>
  );
}

/** Review what was recognized: tick importers for files with several, see what nothing reads. */
export function ReviewDialog({ matches, onCancel, onImport }: {
  matches: FileMatch[];
  onCancel: () => void;
  onImport: (chosen: { file: File; targets: DropTarget[] }[]) => void;
}) {
  const [ticked, setTicked] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    matches.forEach((m, i) => m.targets.forEach((t) => { init[`${i}|${t.key}`] = true; }));
    return init;
  });
  const recognized = matches.map((m, i) => ({ m, i })).filter(({ m }) => m.targets.length > 0);
  const unsupported = matches.filter((m) => m.targets.length === 0);
  const chosen = recognized
    .map(({ m, i }) => ({ file: m.entry.file, targets: m.targets.filter((t) => ticked[`${i}|${t.key}`]) }))
    .filter((c) => c.targets.length > 0);
  const jobs = chosen.reduce((n, c) => n + c.targets.length, 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import files"
        className="w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-gray-900 shadow-xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            {recognized.length > 0 ? 'Import files' : 'Nothing to import'}
          </h2>
          <button type="button" onClick={onCancel} aria-label="Close" className="p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
            <X size={18} />
          </button>
        </div>

        {recognized.length > 0 && (
          <ul className="space-y-3">
            {recognized.map(({ m, i }) => (
              <li key={i} className="rounded-xl border border-gray-200 dark:border-gray-700 p-3">
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100 break-all">
                  {m.entry.path} <span className="font-normal text-gray-400">· {formatBytes(m.entry.file.size)}</span>
                </p>
                {m.targets.length > 1 && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">More than one importer reads this file. Untick any you don't want.</p>
                )}
                <div className="mt-2 space-y-1">
                  {m.targets.map((t) => {
                    const id = `${i}|${t.key}`;
                    return (
                      <label key={t.key} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={!!ticked[id]}
                          onChange={(e) => setTicked((prev) => ({ ...prev, [id]: e.target.checked }))}
                          className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                        />
                        {targetLabel(t)}
                      </label>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        )}

        {unsupported.length > 0 && <UnsupportedHelp samples={unsupported.map((m) => m.sample)} />}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="btn-secondary">{recognized.length > 0 ? 'Cancel' : 'Close'}</button>
          {recognized.length > 0 && (
            <button type="button" onClick={() => onImport(chosen)} disabled={jobs === 0} className="btn-primary inline-flex items-center gap-1.5">
              Continue{jobs > 1 ? ` (${jobs} imports)` : ''} <ChevronRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** The imports still to do, one at a time. */
export function QueueStrip({ queue, current, done, onNext, onClose }: {
  queue: QueueJob[];
  current: number;
  done: boolean;
  onNext: () => void;
  onClose: () => void;
}) {
  const job = queue[current];
  const next = queue[current + 1];
  if (!job) return null;
  const remaining = queue.length - current - 1;
  return (
    <div
      role="status"
      className={`sticky top-16 z-30 rounded-2xl border p-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm shadow-sm ${done
        ? 'border-green-300 dark:border-green-800 bg-green-50/95 dark:bg-green-900/40 text-green-900 dark:text-green-100'
        : 'border-primary-200 dark:border-primary-800 bg-primary-50/95 dark:bg-primary-900/40 text-primary-900 dark:text-primary-100'}`}
    >
      <span className="flex-1 min-w-0">
        <span className="font-medium">
          {done ? 'Imported: ' : queue.length > 1 ? `Import ${current + 1} of ${queue.length}: ` : 'Importing: '}
        </span>
        {targetLabel(job.target)}
        <span className="opacity-70"> · {job.files.length === 1 ? job.files[0].name : `${job.files.length} files`}</span>
      </span>
      {next ? (
        <button type="button" onClick={onNext} className={`${done ? 'btn-primary' : 'btn-secondary'} inline-flex items-center gap-1.5 text-xs`}>
          {done ? <ChevronRight size={14} /> : <SkipForward size={14} />}
          {done ? 'Next' : 'Skip to next'}: {targetLabel(next.target)}{remaining > 1 ? ` (${remaining - 1} more)` : ''}
        </button>
      ) : (
        <button type="button" onClick={onClose} className={`${done ? 'btn-primary' : 'btn-secondary'} text-xs`}>
          {done ? 'Done' : 'Skip'}
        </button>
      )}
      <button type="button" onClick={onClose} aria-label="Stop importing these files" className="p-1 rounded-md opacity-60 hover:opacity-100">
        <X size={16} />
      </button>
    </div>
  );
}
