/**
 * Data › Import › Google Activity: what's imported, and importing Google Flights
 * activity from Google Takeout. Upload MyActivity.html / .json (or a .zip /
 * .tgz holding it), preview every entry (time, zone, already imported),
 * untick rows, optionally keep the upload as a note, import. Stateless:
 * Import uploads the same file again.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Archive, CheckCircle2, Copy, Eye, Loader2, MapPin, Plane, Search, Sparkles, Upload } from 'lucide-react';
import { isValidTimeZone } from 'wwp-shared';
import { formatDate, formatTime } from '../../../client/src/utils/checkin';
import { TimezoneInput } from '../../notes/ui/TimezoneInput';
import { formatFileSize } from '../../notes/ui/NoteFiles';
import {
  googleActivity,
  googleActivityImport,
  type ActivitySummary,
  type ImportPreview,
  type ImportPreviewRow,
  type ImportResult,
} from './api';
import { useDroppedFiles } from '../../../client/src/plugins/useDroppedFiles';
import type { PluginImporterProps } from 'wwp-shared';

type Phase = 'idle' | 'previewing' | 'previewed' | 'importing' | 'done';

const SECTION = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4';

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

function Flags({ row }: { row: ImportPreviewRow }) {
  const flags: { icon: React.ReactNode; text: string; tone: string }[] = [];
  if (row.error) flags.push({ icon: <AlertCircle size={12} />, text: row.error, tone: 'text-red-600 dark:text-red-400' });
  if (row.duplicate === 'imported') {
    flags.push({ icon: <Copy size={12} />, text: 'Already imported', tone: 'text-amber-700 dark:text-amber-300' });
  } else if (row.duplicate === 'batch') {
    flags.push({ icon: <Copy size={12} />, text: 'Repeats another entry in this file', tone: 'text-amber-700 dark:text-amber-300' });
  }
  if (row.kind === 'view') {
    flags.push({ icon: <Eye size={12} />, text: 'Kept for Data Toys, not shown on your timeline', tone: 'text-gray-500 dark:text-gray-400' });
  }
  if (flags.length === 0) return null;
  return (
    <ul className="space-y-0.5">
      {flags.map((f) => (
        <li key={f.text} className={`flex items-center gap-1 text-[11px] ${f.tone}`}>{f.icon}{f.text}</li>
      ))}
    </ul>
  );
}

function ImportedSummary({ summary }: { summary: ActivitySummary | null }) {
  const flights = summary?.products.find((p) => p.product === 'flights');
  if (!flights) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">No flight searches imported yet.</p>;
  }
  const year = (iso: string | null) => (iso ? new Date(iso).getFullYear() : null);
  const first = year(flights.first);
  const last = year(flights.last);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-900/30 px-3 py-1 text-blue-800 dark:text-blue-200">
        <Plane size={14} /> {plural(flights.searches, 'flight search', 'flight searches')}
        {flights.views > 0 && ` · ${plural(flights.views, 'viewed flight', 'viewed flights')}`}
        {first && ` · ${first === last ? first : `${first}–${last}`}`}
      </span>
      <Link to="/toys/flights" target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-sm text-primary-600 dark:text-primary-400 hover:underline">
        <Sparkles size={14} /> See them in Data Toys › Flights
      </Link>
    </div>
  );
}

export function GoogleActivitySettings({ files, onImported }: PluginImporterProps = {}) {
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [zone, setZone] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [keepArchive, setKeepArchive] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadSummary = useCallback(() => {
    googleActivity.summary().then(setSummary).catch(() => setSummary(null));
  }, []);
  useEffect(loadSummary, [loadSummary]);

  const reset = () => {
    setFile(null);
    setZone('');
    setPreview(null);
    setSelected(new Set());
    setKeepArchive(false);
    setResult(null);
    setError(null);
    setPhase('idle');
    if (inputRef.current) inputRef.current.value = '';
  };

  const runPreview = async (picked: File, tz?: string) => {
    if (tz && !isValidTimeZone(tz.trim())) {
      setError('Pick a valid time zone first.');
      return;
    }
    setError(null);
    setPhase('previewing');
    try {
      const p = await googleActivityImport.preview(picked, tz?.trim() || undefined);
      setPreview(p);
      setZone(p.export_timezone);
      setSelected(new Set(p.rows.filter((r) => r.selected_default).map((r) => r.index)));
      setPhase('previewed');
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : 'Preview failed');
      setPhase('idle');
    }
  };

  const take = (picked: File | null) => {
    setFile(picked);
    setResult(null);
    if (picked) runPreview(picked);
  };
  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => take(e.target.files?.[0] ?? null);
  // A file dropped on the Data page: load it as if picked here.
  useDroppedFiles(files, (dropped) => take(dropped[0]));

  const runImport = async () => {
    if (!file || !preview || (selected.size === 0 && !keepArchive)) return;
    setPhase('importing');
    setError(null);
    try {
      const res = await googleActivityImport.run(file, {
        exportTimezone: zone.trim() || preview.export_timezone,
        selected: [...selected].sort((a, b) => a - b),
        keepArchive,
      });
      setResult(res);
      onImported?.();
      setPhase('done');
      loadSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
      setPhase('previewed');
    }
  };

  const importable = useMemo(() => (preview?.rows ?? []).filter((r) => !r.error), [preview]);
  const allSelected = importable.length > 0 && importable.every((r) => selected.has(r.index));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(importable.map((r) => r.index)));
  const toggle = (index: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const importLabel = (() => {
    const part = selected.size > 0 ? `Import ${plural(selected.size, 'entry', 'entries')}` : null;
    if (part && keepArchive) return `${part} + keep the file`;
    return part ?? 'Keep the file as a note';
  })();

  return (
    <div className="space-y-6">
      <section className={SECTION}>
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
          <Search size={20} className="text-blue-500" /> Google Activity
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Activity Google kept about you, from a Google Takeout export: your Google Flights searches, and your Google Search
          history (further down). Every flight you searched for becomes a check-in, and they all feed{' '}
          <Link to="/toys/flights" target="_blank" rel="noopener" className="text-primary-600 dark:text-primary-400 hover:underline">Data Toys › Flights</Link>.
        </p>
        <ImportedSummary summary={summary} />
      </section>

      <section className={SECTION}>
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
          <Plane size={20} className="text-blue-500" /> Import Google Flights activity
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          At <a href="https://takeout.google.com" target="_blank" rel="noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline">takeout.google.com</a>,
          export <em>My Activity</em> (HTML or JSON). Upload <code>Takeout/My Activity/Flights/MyActivity.html</code> from it, or a
          small <code>.zip</code> / <code>.tgz</code> that holds it (up to 500 MB). Each search becomes a check-in at the time you made
          it, shown in the time zone your check-ins put you in then. “Viewed flight” entries are kept for Data Toys but stay off
          your timeline. Entries you already imported from an earlier export are unticked.
        </p>

        {phase === 'done' && result ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border border-green-300 dark:border-green-800 bg-green-50 dark:bg-green-900/20 p-3 text-sm text-green-800 dark:text-green-200">
              <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              <div>
                Imported {plural(result.imported, 'entry', 'entries')}
                {result.skipped > 0 ? `; ${result.skipped.toLocaleString()} skipped` : ''}.
                {result.archive_note_id && (
                  <div className="mt-1">
                    The file is kept on <Link to={`/notes/${result.archive_note_id}`} className="underline">a new note</Link>.
                  </div>
                )}
                <div className="mt-1">
                  <Link to="/toys/flights" target="_blank" rel="noopener" className="underline">Open Data Toys › Flights</Link>
                </div>
              </div>
            </div>
            <button type="button" onClick={reset} className="btn-primary text-sm">Import another file</button>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="google-activity-file" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  MyActivity.html, .json, .zip or .tgz
                </label>
                <input
                  id="google-activity-file"
                  ref={inputRef}
                  type="file"
                  accept=".html,.htm,.json,.zip,.tgz,.gz,.tar,text/html,application/json,application/zip,application/gzip"
                  onChange={onPick}
                  disabled={phase === 'previewing' || phase === 'importing'}
                  className="block w-full text-sm text-gray-600 dark:text-gray-300 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-600 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-primary-700"
                />
              </div>
              {preview && (
                <div>
                  <label htmlFor="google-activity-zone" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    The file's times are in
                  </label>
                  <TimezoneInput id="google-activity-zone" value={zone} onChange={setZone} />
                  <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                    {preview.time_label
                      ? `Google labels every time “${preview.time_label}”, even in summer; they're read as ${preview.export_timezone} wall-clock time, with daylight saving.`
                      : 'The zone Google wrote the times in.'}{' '}
                    {file && zone !== preview.export_timezone && (
                      <button type="button" onClick={() => runPreview(file, zone)} className="text-primary-600 dark:text-primary-400 hover:underline">
                        Re-read with this zone
                      </button>
                    )}
                  </p>
                </div>
              )}
            </div>

            {phase === 'previewing' && (
              <div className="flex items-center gap-2 text-sm text-gray-500"><Loader2 size={16} className="animate-spin" /> Reading the file…</div>
            )}

            {preview && phase !== 'previewing' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-1">{plural(preview.counts.searches, 'search', 'searches')}</span>
                  {preview.counts.views > 0 && (
                    <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-1">{plural(preview.counts.views, 'viewed flight', 'viewed flights')}</span>
                  )}
                  <span className="rounded-full bg-primary-50 dark:bg-primary-900/30 px-2.5 py-1 text-primary-700 dark:text-primary-300">{selected.size} selected</span>
                  {preview.total - preview.fallback_count - preview.error_count > 0 && (
                    <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-1 inline-flex items-center gap-1">
                      <MapPin size={11} /> {preview.total - preview.fallback_count - preview.error_count} zoned from your history
                    </span>
                  )}
                  {preview.fallback_count > 0 && (
                    <span className="rounded-full bg-amber-50 dark:bg-amber-900/30 px-2.5 py-1 text-amber-700 dark:text-amber-300">
                      {preview.fallback_count} shown in {preview.export_timezone}
                    </span>
                  )}
                  {preview.duplicate_count > 0 && (
                    <span className="rounded-full bg-amber-50 dark:bg-amber-900/30 px-2.5 py-1 text-amber-700 dark:text-amber-300">
                      {preview.duplicate_count} already imported (unticked)
                    </span>
                  )}
                  {preview.error_count > 0 && (
                    <span className="rounded-full bg-red-50 dark:bg-red-900/30 px-2.5 py-1 text-red-700 dark:text-red-300">
                      {preview.error_count} unreadable
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700 max-h-[60vh] overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-gray-50 dark:bg-gray-800 text-left text-xs text-gray-500 dark:text-gray-400">
                      <tr>
                        <th className="px-3 py-2 w-8">
                          <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all" />
                        </th>
                        <th className="px-3 py-2">Entry</th>
                        <th className="px-3 py-2 whitespace-nowrap">Date &amp; time</th>
                        <th className="px-3 py-2">Time zone</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {preview.rows.map((row) => (
                        <tr key={row.index} className={selected.has(row.index) ? '' : 'opacity-60'}>
                          <td className="px-3 py-2 align-top">
                            <input
                              type="checkbox"
                              checked={selected.has(row.index)}
                              disabled={Boolean(row.error)}
                              onChange={() => toggle(row.index)}
                              aria-label={`Import ${row.kind === 'view' ? 'viewed flight' : 'search'} from ${row.local_date}: ${row.summary}`}
                            />
                          </td>
                          <td className="px-3 py-2 align-top min-w-[14rem]">
                            <div className="font-medium text-gray-900 dark:text-gray-100">{row.summary}</div>
                            <div className="text-xs text-gray-500 dark:text-gray-400">{row.title}</div>
                            <Flags row={row} />
                          </td>
                          <td className="px-3 py-2 align-top whitespace-nowrap text-xs text-gray-700 dark:text-gray-300">
                            {row.checked_in_at ? (
                              <>
                                {formatDate(row.checked_in_at, row.timezone)}
                                <br />
                                {formatTime(row.checked_in_at, row.timezone)}
                              </>
                            ) : '—'}
                          </td>
                          <td className="px-3 py-2 align-top text-xs">
                            <div className="text-gray-700 dark:text-gray-300 whitespace-nowrap">{row.timezone}</div>
                            <div className={row.tz_source === 'history' ? 'text-gray-400' : 'text-amber-600 dark:text-amber-400'}>
                              {row.tz_source === 'history' ? 'from your check-ins' : 'the file’s zone'}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <label className="flex items-start gap-2 rounded-xl border border-gray-200 dark:border-gray-700 p-3 text-sm text-gray-700 dark:text-gray-300">
                  <input type="checkbox" checked={keepArchive} onChange={(e) => setKeepArchive(e.target.checked)} className="mt-0.5" />
                  <span>
                    <span className="font-medium inline-flex items-center gap-1"><Archive size={14} /> Keep the file as a note</span>
                    <span className="block text-xs text-gray-500 dark:text-gray-400">
                      Creates a note dated now with <code>{preview.filename}</code> ({formatFileSize(preview.bytes)}) attached, so the
                      original is saved and backed up with your data.
                    </span>
                    {preview.existing_archive_note_id && (
                      <span className="block text-xs text-amber-700 dark:text-amber-300 mt-1">
                        This exact file is already attached to{' '}
                        <Link to={`/notes/${preview.existing_archive_note_id}`} className="underline">a note</Link>.
                      </span>
                    )}
                  </span>
                </label>

                <div className="flex items-center justify-end gap-3">
                  <button type="button" onClick={reset} className="text-sm text-gray-500 hover:underline">Cancel</button>
                  <button
                    type="button"
                    onClick={runImport}
                    disabled={(selected.size === 0 && !keepArchive) || phase === 'importing'}
                    className="btn-primary inline-flex items-center gap-2"
                  >
                    {phase === 'importing' ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                    {importLabel}
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {error && (
          <div className="flex items-center gap-2 text-sm text-red-600"><AlertCircle size={16} /> {error}</div>
        )}
      </section>
    </div>
  );
}
