/**
 * Data › Import › Google Activity: importing Google Search history from Google
 * Takeout. A history can hold 100,000+ entries, so the preview shows totals,
 * years and a few entries rather than a row to tick for each. Stateless:
 * Import uploads the same file again.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Archive, CheckCircle2, ExternalLink, Loader2, Lock, MapPin, Search, Upload } from 'lucide-react';
import { isValidTimeZone, type PluginImporterProps } from 'wwp-shared';
import { useDroppedFiles } from '../../../client/src/plugins/useDroppedFiles';
import { formatDate, formatTime } from '../../../client/src/utils/checkin';
import { TimezoneInput } from '../../notes/ui/TimezoneInput';
import { formatFileSize } from '../../notes/ui/NoteFiles';
import { googleActivity, googleSearchImport, type ActivitySummary, type SearchImportPreview, type SearchImportResult } from './api';

type Phase = 'idle' | 'previewing' | 'previewed' | 'importing' | 'done';

const SECTION = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4';
const CHIP = 'rounded-full px-2.5 py-1';
const GRAY = `${CHIP} bg-gray-100 dark:bg-gray-800`;
const AMBER = `${CHIP} bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300`;

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const searchesAndVisits = (searches: number, visits: number) =>
  `${plural(searches, 'search', 'searches')} and ${plural(visits, 'visited page', 'visited pages')}`;

/** A bar per year, so a gap or a missing stretch stands out. */
function Years({ years }: { years: SearchImportPreview['years'] }) {
  const most = Math.max(1, ...years.map((y) => y.searches + y.visits));
  return (
    <ul className="space-y-1" aria-label="Entries by year">
      {years.map((y) => (
        <li key={y.year} className="grid grid-cols-[3rem_1fr_auto] items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
          <span className="tabular-nums">{y.year}</span>
          <span className="h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
            <span className="block h-full rounded-full bg-blue-500" style={{ width: `${((y.searches + y.visits) / most) * 100}%` }} />
          </span>
          <span className="tabular-nums text-right">
            {plural(y.searches, 'search', 'searches')}
            {y.visits > 0 && ` · ${plural(y.visits, 'visit', 'visits')}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Samples({ samples }: { samples: SearchImportPreview['samples'] }) {
  return (
    <ul className="divide-y divide-gray-100 dark:divide-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 text-sm">
      {samples.map((s, i) => (
        <li key={i} className="flex items-start gap-2 px-3 py-2">
          {s.kind === 'search'
            ? <Search size={14} className="mt-1 shrink-0 text-blue-500" aria-label="Search" />
            : <ExternalLink size={14} className="mt-1 shrink-0 text-gray-400" aria-label="Visited page" />}
          <div className="min-w-0 flex-1">
            <div className="text-gray-900 dark:text-gray-100 break-words line-clamp-2">{s.text}</div>
            {s.places.length > 0 && (
              <div className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                <MapPin size={11} className="shrink-0" /> Google showed {s.places.join(', ')}
              </div>
            )}
            {s.ad && <div className="text-[11px] text-gray-500 dark:text-gray-400">From an ad</div>}
          </div>
          <div className="shrink-0 text-right text-xs text-gray-500 dark:text-gray-400">
            {formatDate(s.checked_in_at, s.timezone)}
            <br />
            {formatTime(s.checked_in_at, s.timezone)}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function SearchImportSection({ files, onImported }: PluginImporterProps = {}) {
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [zone, setZone] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [preview, setPreview] = useState<SearchImportPreview | null>(null);
  const [keepArchive, setKeepArchive] = useState(false);
  const [result, setResult] = useState<SearchImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadSummary = useCallback(() => {
    googleActivity.summary().then(setSummary).catch(() => setSummary(null));
  }, []);
  useEffect(loadSummary, [loadSummary]);
  const stored = summary?.products?.find((p) => p.product === 'search');

  const reset = () => {
    setFile(null);
    setZone('');
    setPreview(null);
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
      const p = await googleSearchImport.preview(picked, tz?.trim() || undefined);
      setPreview(p);
      setZone(p.export_timezone);
      setPhase('previewed');
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : 'Preview failed');
      setPhase('idle');
    }
  };

  const take = (picked: File | null) => {
    setFile(picked);
    setPreview(null);
    setResult(null);
    if (picked) runPreview(picked);
    else setPhase('idle');
  };
  // A file dropped on the Data page: load it as if picked here.
  useDroppedFiles(files, (dropped) => take(dropped[0]));

  const runImport = async () => {
    if (!file || !preview) return;
    setPhase('importing');
    setError(null);
    try {
      // The zone the preview was read with: a zone typed since hasn't been previewed.
      setResult(await googleSearchImport.run(file, { exportTimezone: preview.export_timezone, keepArchive }));
      setPhase('done');
      onImported?.();
      loadSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
      setPhase('previewed');
    }
  };

  const busy = phase === 'previewing' || phase === 'importing';
  const importLabel = !preview?.new_count
    ? 'Keep the file as a note'
    : `Import ${plural(preview.new_count, 'entry', 'entries')}${keepArchive ? ' + keep the file' : ''}`;

  return (
    <section className={SECTION}>
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
        <Search size={20} className="text-blue-500" /> Import Google Search history
      </h2>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        At <a href="https://takeout.google.com" target="_blank" rel="noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline">takeout.google.com</a>,
        export <em>My Activity</em> (JSON is best). Upload <code>Takeout/My Activity/Search/MyActivity.json</code> from it, or a{' '}
        <code>.zip</code> / <code>.tgz</code> that holds it (up to 500 MB). You can import a newer export later: only what's
        new is added.
      </p>
      <p className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400">
        <Lock size={16} className="shrink-0 mt-0.5" />
        <span>
          Only for your <Link to="/toys/band/sky" target="_blank" rel="noopener" className="text-primary-600 dark:text-primary-400 hover:underline">Search Constellation</Link>{' '}
          in Band Class, where nobody but you can go. Searches stay off your timeline, are never shared with anyone, and aren't
          used in your life summary or day narratives. They are in your backups.
        </span>
      </p>
      {stored && (
        <p className="text-sm text-gray-700 dark:text-gray-300">
          Imported so far: {searchesAndVisits(stored.searches, stored.visits ?? 0)}
          {stored.first && stored.last && `, ${formatDate(stored.first)} to ${formatDate(stored.last)}`}.
        </p>
      )}

      {phase === 'done' && result ? (
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-xl border border-green-300 dark:border-green-800 bg-green-50 dark:bg-green-900/20 p-3 text-sm text-green-800 dark:text-green-200">
            <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
            <div>
              Imported {searchesAndVisits(result.imported.searches, result.imported.visits)}.
              <div className="mt-1">
                <Link to="/toys/band/sky" target="_blank" rel="noopener" className="underline">Go to your Search Constellation</Link>
              </div>
              {result.archive_note_id && (
                <div className="mt-1">
                  The file is kept on <Link to={`/notes/${result.archive_note_id}`} className="underline">a new note</Link>.
                </div>
              )}
            </div>
          </div>
          <button type="button" onClick={reset} className="btn-primary text-sm">Import another file</button>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="google-search-file" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Search history: MyActivity.json, .html, .zip or .tgz
              </label>
              <input
                id="google-search-file"
                ref={inputRef}
                type="file"
                accept=".html,.htm,.json,.zip,.tgz,.gz,.tar,text/html,application/json,application/zip,application/gzip"
                onChange={(e) => take(e.target.files?.[0] ?? null)}
                disabled={busy}
                className="block w-full text-sm text-gray-600 dark:text-gray-300 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-600 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-primary-700"
              />
            </div>
            {preview && (preview.time_label || preview.fallback_count > 0) && (
              <div>
                <label htmlFor="google-search-zone" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {preview.time_label ? 'The file’s times are in' : 'Time zone before your first check-in'}
                </label>
                <TimezoneInput id="google-search-zone" value={zone} onChange={setZone} />
                <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                  {preview.time_label
                    ? `Google labels every time “${preview.time_label}”, even in summer; they're read as ${preview.export_timezone} wall-clock time.`
                    : 'Later entries use the time zone your check-ins put you in.'}{' '}
                  {file && zone !== preview.export_timezone && (
                    <button type="button" disabled={busy} onClick={() => runPreview(file, zone)} className="text-primary-600 dark:text-primary-400 hover:underline">
                      Re-read with this zone
                    </button>
                  )}
                </p>
              </div>
            )}
          </div>

          {phase === 'previewing' && (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Loader2 size={16} className="animate-spin" /> Reading the file… A long history can take a little while.
            </div>
          )}

          {preview && phase !== 'previewing' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 text-xs">
                <span className={GRAY}>{plural(preview.counts.searches, 'search', 'searches')}</span>
                <span className={GRAY}>
                  {plural(preview.counts.visits, 'visited page', 'visited pages')}
                  {preview.counts.ads > 0 && ` (${preview.counts.ads.toLocaleString()} from ads)`}
                </span>
                <span className={`${CHIP} bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300`}>
                  {preview.new_count.toLocaleString()} new
                </span>
                {preview.counts.places > 0 && <span className={GRAY}>{preview.counts.places.toLocaleString()} with places Google showed</span>}
                {preview.counts.located > 0 && <span className={GRAY}>{preview.counts.located.toLocaleString()} with a rough area</span>}
                {preview.already_imported > 0 && <span className={AMBER}>{preview.already_imported.toLocaleString()} already imported</span>}
                {!!preview.deleted_before && <span className={AMBER}>{preview.deleted_before.toLocaleString()} you deleted (left out)</span>}
                {preview.repeats > 0 && <span className={AMBER}>{plural(preview.repeats, 'repeat', 'repeats')} skipped</span>}
                {preview.unreadable > 0 && (
                  <span className={`${CHIP} bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300`}>
                    {preview.unreadable.toLocaleString()} with an unreadable time
                  </span>
                )}
              </div>
              {preview.left_out.length > 0 && (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Left out, being neither a search nor a visit:{' '}
                  {preview.left_out.map((l) => `“${l.label}…” (${l.count.toLocaleString()})`).join(', ')}
                </p>
              )}

              <Years years={preview.years} />
              <div className="space-y-1">
                <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300">A few entries from across the file</h3>
                <Samples samples={preview.samples} />
              </div>

              <label className="flex items-start gap-2 rounded-xl border border-gray-200 dark:border-gray-700 p-3 text-sm text-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={keepArchive} onChange={(e) => setKeepArchive(e.target.checked)} className="mt-0.5" />
                <span>
                  <span className="font-medium inline-flex items-center gap-1"><Archive size={14} /> Keep the file as a note</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">
                    Creates a note dated now with <code>{preview.filename}</code> ({formatFileSize(preview.bytes)}) attached. If you
                    share your notes, people see the note but can't open the file.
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
                <button type="button" onClick={reset} disabled={busy} className="text-sm text-gray-500 hover:underline">Cancel</button>
                <button
                  type="button"
                  onClick={runImport}
                  disabled={(preview.new_count === 0 && !keepArchive) || busy}
                  className="btn-primary inline-flex items-center gap-2"
                >
                  {phase === 'importing' ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                  {preview.new_count === 0 && !keepArchive ? 'Nothing new to import' : importLabel}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {error && <div className="flex items-center gap-2 text-sm text-red-600"><AlertCircle size={16} /> {error}</div>}
    </section>
  );
}
