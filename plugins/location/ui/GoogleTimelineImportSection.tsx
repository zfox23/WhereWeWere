/**
 * Data › Import › Location › Google Timeline: upload a Google Timeline export
 * (Takeout .zip, or the Maps app's on-device .json), see what's in it, pick
 * which named place visits become location check-ins, optionally keep the
 * export itself as a note, import. The whole location history always goes
 * in (merged; repeats skipped): it powers proximity and time zones only.
 *
 * The file is uploaded once and staged on the server; reading it and the
 * import itself run as background jobs, so large exports show progress.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Archive, CheckCircle2, Copy, History, Loader2, MapPin, Plus, Trash2, Upload } from 'lucide-react';
import { deviceTimezone } from '../../../client/src/utils/slugify';
import { formatDate, formatTime } from '../../../client/src/utils/checkin';
import {
  googleTimeline,
  waitForJob,
  type HistorySummary,
  type JobProgress,
  type TimelineFormat,
  type TimelineImportResult,
  type TimelinePreview,
  type TimelineVisitRow,
} from './googleTimelineApi';
import { useDroppedFiles } from '../../../client/src/plugins/useDroppedFiles';

type Phase = 'idle' | 'uploading' | 'reading' | 'previewed' | 'importing' | 'done';

/** Rows shown before "Show all". */
const PAGE = 200;

const FORMAT_LABEL: Record<TimelineFormat, string> = {
  'takeout-records': 'Raw locations',
  'takeout-semantic': 'Semantic Location History',
  'device-android': 'On-device Timeline (Android)',
  'device-ios': 'On-device Timeline (iOS)',
};

function n(x: number): string {
  return x.toLocaleString();
}

function bytes(x: number): string {
  if (x >= 1024 ** 3) return `${(x / 1024 ** 3).toFixed(1)} GB`;
  if (x >= 1024 ** 2) return `${(x / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(x / 1024))} KB`;
}

function day(iso: string | null): string {
  return iso ? iso.slice(0, 10) : '?';
}

function duration(row: TimelineVisitRow): string {
  const mins = Math.round((Date.parse(row.ended_at) - Date.parse(row.checked_in_at)) / 60_000);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function progressText(p: JobProgress): string {
  if (p.phase === 'reading' && p.bytes_total) {
    return `Reading the export: ${bytes(p.bytes_read ?? 0)} of ${bytes(p.bytes_total)}`;
  }
  if (p.total) return `${p.message ?? 'Working'}: ${n(p.done ?? 0)} of ${n(p.total)}`;
  return p.message ?? 'Working…';
}

function progressFraction(p: JobProgress): number | null {
  if (p.phase === 'reading' && p.bytes_total) return Math.min(1, (p.bytes_read ?? 0) / p.bytes_total);
  if (p.total) return Math.min(1, (p.done ?? 0) / p.total);
  return null;
}

function Bar({ fraction }: { fraction: number | null }) {
  return (
    <div className="h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
      <div
        className={`h-full bg-primary-500 transition-all ${fraction === null ? 'animate-pulse w-1/3' : ''}`}
        style={fraction === null ? undefined : { width: `${Math.round(fraction * 100)}%` }}
      />
    </div>
  );
}

function Flags({ row }: { row: TimelineVisitRow }) {
  if (row.duplicate === 'imported') {
    return (
      <div className="flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300"><Copy size={12} /> Already checked in here then</div>
    );
  }
  if (row.duplicate === 'overlap') {
    return (
      <div className="flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300"><Copy size={12} /> You have a check-in nearby then</div>
    );
  }
  return row.venue ? (
    <div className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400"><MapPin size={12} /> At your venue “{row.venue.name}”</div>
  ) : (
    <div className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400"><Plus size={12} /> New venue</div>
  );
}

/** What each location_history.source is; unknown ones show as-is. */
const SOURCE_LABEL: Record<string, string> = {
  'google-records': 'Google Takeout: raw locations',
  'google-semantic': 'Google Takeout: Semantic Location History',
  'google-device': 'Google Maps app (on-device Timeline)',
};

function sourceLabel(source: string): string {
  return SOURCE_LABEL[source] ?? source;
}

/** Deletes all history (source null) or one source's, after confirming. */
function DeleteHistoryButton({ source, label, onDeleted }: { source: string | null; label: string; onDeleted: () => void }) {
  // Several per-source buttons share a visible label; name each by its source.
  const name = source ? `${label}: ${sourceLabel(source)}` : label;
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await googleTimeline.deleteHistory(source ?? undefined);
      setConfirming(false);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="text-xs">
      {confirming ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-red-700 dark:text-red-300">
            {source ? `Delete everything from ${sourceLabel(source)}?` : 'Delete all of it?'} Check-ins made from it stay.
          </span>
          <button type="button" onClick={remove} disabled={busy} aria-label={name} className="rounded-lg bg-red-600 px-2.5 py-1 font-medium text-white hover:bg-red-700">
            {busy ? 'Deleting…' : label}
          </button>
          <button type="button" onClick={() => setConfirming(false)} className="text-gray-500 hover:underline">Keep it</button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} aria-label={name} className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline">
          <Trash2 size={12} /> {label}
        </button>
      )}
      {error && <div className="text-red-600">{error}</div>}
    </div>
  );
}

function HistoryCard({ summary, onDeleted }: { summary: HistorySummary | null; onDeleted: () => void }) {
  if (!summary || summary.points + summary.visits === 0) return null;
  const sources = summary.sources ?? [];
  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-3 text-sm text-gray-700 dark:text-gray-300 space-y-2">
      <div className="flex items-center gap-2">
        <History size={16} className="text-gray-500" />
        <span>
          Your location history: {n(summary.points)} points and {n(summary.visits)} visits, {day(summary.first)} to {day(summary.last)}
          {sources.length === 1 ? `, from ${sourceLabel(sources[0].source)}` : ''}.
        </span>
      </div>
      {sources.length > 1 && (
        <ul className="space-y-2 border-l-2 border-gray-200 dark:border-gray-700 pl-3">
          {sources.map((s) => (
            <li key={s.source} className="space-y-0.5">
              <div className="font-medium text-gray-800 dark:text-gray-200">{sourceLabel(s.source)}</div>
              <div className="text-xs text-gray-500 dark:text-gray-400">
                {n(s.points)} points and {n(s.visits)} visits, {day(s.first)} to {day(s.last)}
              </div>
              <DeleteHistoryButton source={s.source} label="Delete this source" onDeleted={onDeleted} />
            </li>
          ))}
        </ul>
      )}
      <DeleteHistoryButton source={null} label="Delete location history" onDeleted={onDeleted} />
    </div>
  );
}

export function GoogleTimelineImportSection({ files, onImported }: { files?: File[]; onImported?: () => void } = {}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [uploadFraction, setUploadFraction] = useState(0);
  const [progress, setProgress] = useState<JobProgress>({});
  const [preview, setPreview] = useState<TimelinePreview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [keepArchive, setKeepArchive] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [result, setResult] = useState<TimelineImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<HistorySummary | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const signal = useRef({ cancelled: false });

  const loadSummary = () => {
    googleTimeline.history().then(setSummary).catch(() => setSummary(null));
  };
  useEffect(() => {
    loadSummary();
    const s = signal.current;
    return () => {
      s.cancelled = true;
    };
  }, []);

  const reset = (discard = true) => {
    if (discard && preview && phase === 'previewed') googleTimeline.discard(preview.upload.id).catch(() => {});
    setPhase('idle');
    setPreview(null);
    setSelected(new Set());
    setKeepArchive(false);
    setShowAll(false);
    setResult(null);
    setError(null);
    setProgress({});
    setJobId(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void take(file);
  };
  // A file dropped on the Data page: upload and read it as if picked here.
  useDroppedFiles(files, (dropped) => void take(dropped[0]));

  async function take(file: File) {
    setError(null);
    setResult(null);
    setPreview(null);
    setPhase('uploading');
    setUploadFraction(0);
    try {
      const staged = await googleTimeline.upload(file, setUploadFraction);
      setPhase('reading');
      setJobId(staged.job_id);
      setProgress({ message: 'Reading the export…' });
      const p = await waitForJob<TimelinePreview>(staged.job_id, setProgress, { signal: signal.current, getJob: googleTimeline.job });
      setPreview(p);
      setSelected(new Set(p.rows.filter((r) => r.selected_default).map((r) => r.index)));
      setPhase('previewed');
    } catch (err) {
      if (signal.current.cancelled) return;
      const message = err instanceof Error ? err.message : 'Upload failed';
      setError(message === 'cancelled' ? 'Stopped' : message);
      setPhase('idle');
      if (inputRef.current) inputRef.current.value = '';
    } finally {
      setJobId(null);
    }
  }

  const stop = () => {
    if (jobId) googleTimeline.cancelJob(jobId).catch(() => {});
  };

  const runImport = async () => {
    if (!preview) return;
    setPhase('importing');
    setError(null);
    setProgress({ message: 'Starting…' });
    try {
      const { job_id } = await googleTimeline.startImport(preview.upload.id, {
        selected: [...selected].sort((a, b) => a - b),
        keepArchive,
        timezone: deviceTimezone(),
      });
      setJobId(job_id);
      const res = await waitForJob<TimelineImportResult>(job_id, setProgress, { signal: signal.current, getJob: googleTimeline.job });
      setResult(res);
      onImported?.();
      setPhase('done');
      loadSummary();
    } catch (err) {
      if (signal.current.cancelled) return;
      setError(err instanceof Error ? (err.message === 'cancelled' ? 'Import stopped' : err.message) : 'Import failed');
      setPhase('previewed');
    } finally {
      setJobId(null);
    }
  };

  const importable = useMemo(() => (preview?.rows ?? []).filter((r) => r.duplicate === null), [preview]);
  const allSelected = importable.length > 0 && importable.every((r) => selected.has(r.index));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(importable.map((r) => r.index)));
  const toggle = (index: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  const rows = preview ? (showAll ? preview.rows : preview.rows.slice(0, PAGE)) : [];
  const busy = phase === 'uploading' || phase === 'reading' || phase === 'importing';
  const tripTotal = preview ? Object.values(preview.trips).reduce((s, x) => s + x, 0) : 0;
  const importLabel = [
    'Import history',
    selected.size > 0 ? `${n(selected.size)} ${selected.size === 1 ? 'check-in' : 'check-ins'}` : null,
    keepArchive ? 'keep the export' : null,
  ]
    .filter(Boolean)
    .join(' + ');

  return (
    <div className="bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
        <History size={20} className="text-primary-500" />
        Import Google Timeline
      </h2>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Upload your Google Timeline (Location History) export: the Takeout <code>.zip</code>, or the <code>.json</code> the Google
        Maps app exports from your phone. Everywhere it says you were goes into your <strong>location history</strong>. That's not
        shown as check-ins; it's used to work out when you were with people who share with you (and how close the 3D timeline's
        tracks run), and the time zone for imports that carry none. Importing again merges, skipping what's already there. You
        can also turn named places you visited into location check-ins.
      </p>

      <HistoryCard summary={summary} onDeleted={loadSummary} />

      {phase === 'done' && result ? (
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-xl border border-green-300 dark:border-green-800 bg-green-50 dark:bg-green-900/20 p-3 text-sm text-green-800 dark:text-green-200">
            <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div>
                Added {n(result.history_points_added)} points and {n(result.history_visits_added)} visits to your location history
                {result.history_already_there > 0 ? ` (${n(result.history_already_there)} were there already)` : ''}.
              </div>
              {result.checkins_imported > 0 && (
                <div>
                  Checked in at {n(result.checkins_imported)} {result.checkins_imported === 1 ? 'place' : 'places'}
                  {result.venues_created > 0 ? `, ${n(result.venues_created)} of them new venues` : ''}.{' '}
                  <Link to="/profile?tab=plugin:location" className="underline">See them</Link>
                </div>
              )}
              {result.archive_note_id && (
                <div>
                  The export is kept on <Link to={`/notes/${result.archive_note_id}`} className="underline">a new note</Link>.
                </div>
              )}
            </div>
          </div>
          <button type="button" onClick={() => reset(false)} className="btn-primary text-sm">Import another export</button>
        </div>
      ) : (
        <>
          {phase !== 'previewed' && (
            <div>
              <label htmlFor="google-timeline-file" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Google Timeline export (.zip or .json)
              </label>
              <input
                id="google-timeline-file"
                ref={inputRef}
                type="file"
                accept=".zip,.json,application/zip,application/json"
                onChange={onPick}
                disabled={busy}
                className="block w-full text-sm text-gray-600 dark:text-gray-300 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-600 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-primary-700"
              />
            </div>
          )}

          {phase === 'uploading' && (
            <div className="space-y-1 text-sm text-gray-500">
              <div className="flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Uploading… {Math.round(uploadFraction * 100)}%</div>
              <Bar fraction={uploadFraction} />
            </div>
          )}
          {(phase === 'reading' || phase === 'importing') && (
            <div className="space-y-1 text-sm text-gray-500">
              <div className="flex items-center gap-2">
                <Loader2 size={16} className="animate-spin" /> {progressText(progress)}
                {jobId && (
                  <button type="button" onClick={stop} className="text-xs text-gray-500 hover:underline">Stop</button>
                )}
              </div>
              <Bar fraction={progressFraction(progress)} />
            </div>
          )}

          {preview && phase !== 'reading' && phase !== 'uploading' && (
            <div className="space-y-3">
              <div className="text-sm text-gray-700 dark:text-gray-300">
                <strong>{preview.upload.filename}</strong> ({bytes(preview.upload.bytes)}): {day(preview.first)} to {day(preview.last)}
                {preview.formats.length > 0 && <> · {preview.formats.map((f) => FORMAT_LABEL[f]).join(', ')}</>}
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-1">
                  {n(preview.kept_points)} history points (of {n(preview.raw_points)} raw)
                </span>
                <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-1">{n(preview.visits)} visits</span>
                {tripTotal > 0 && <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-1">{n(tripTotal)} trips</span>}
                <span className="rounded-full bg-primary-50 dark:bg-primary-900/30 px-2.5 py-1 text-primary-700 dark:text-primary-300">
                  {n(selected.size)} check-ins selected
                </span>
                {preview.existing_history > 0 && (
                  <span className="rounded-full bg-amber-50 dark:bg-amber-900/30 px-2.5 py-1 text-amber-700 dark:text-amber-300">
                    {n(preview.existing_history)} history entries already in these dates (repeats are skipped)
                  </span>
                )}
                {preview.visits_home_work > 0 && (
                  <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-1 text-gray-500 dark:text-gray-400">
                    {n(preview.visits_home_work)} at Home/Work (history only)
                  </span>
                )}
                {preview.visits_unnamed > 0 && (
                  <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-1 text-gray-500 dark:text-gray-400">
                    {n(preview.visits_unnamed)} without a place name (history only)
                  </span>
                )}
                {preview.inaccurate_points > 0 && (
                  <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-1 text-gray-500 dark:text-gray-400">
                    {n(preview.inaccurate_points)} too inaccurate (left out)
                  </span>
                )}
              </div>

              {preview.rows.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  No named place visits to offer as check-ins
                  {preview.formats.some((f) => f.startsWith('device')) ? ' (the phone export has no place names; only places you already have as venues can be matched)' : ''}.
                  The location history is still imported.
                </p>
              ) : (
                <>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Place visits at venues you already have are ticked; new places are not. Visits overlapping a check-in you already
                    have can’t be ticked.
                  </p>
                  <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700 max-h-[60vh] overflow-y-auto">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-gray-50 dark:bg-gray-800 text-left text-xs text-gray-500 dark:text-gray-400">
                        <tr>
                          <th className="px-3 py-2 w-8">
                            <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Import all or none of the named places as location check-ins" />
                          </th>
                          <th className="px-3 py-2">Place</th>
                          <th className="px-3 py-2 whitespace-nowrap">Arrived</th>
                          <th className="px-3 py-2">Stayed</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {rows.map((row) => (
                          <tr key={row.index} className={selected.has(row.index) ? '' : 'opacity-60'}>
                            <td className="px-3 py-2 align-top">
                              <input
                                type="checkbox"
                                checked={selected.has(row.index)}
                                disabled={row.duplicate !== null}
                                onChange={() => toggle(row.index)}
                                aria-label={`Check in at ${row.name} on ${row.local_date}`}
                              />
                            </td>
                            <td className="px-3 py-2 align-top min-w-[14rem]">
                              <div className="font-medium text-gray-900 dark:text-gray-100">{row.name}</div>
                              {row.address && <div className="text-xs text-gray-500 dark:text-gray-400">{row.address}</div>}
                              <Flags row={row} />
                            </td>
                            <td className="px-3 py-2 align-top whitespace-nowrap text-xs text-gray-700 dark:text-gray-300">
                              {formatDate(row.checked_in_at, row.timezone)}
                              <br />
                              {formatTime(row.checked_in_at, row.timezone)}
                              <div className="text-gray-400">{row.timezone}</div>
                            </td>
                            <td className="px-3 py-2 align-top whitespace-nowrap text-xs text-gray-700 dark:text-gray-300">{duration(row)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!showAll && preview.rows.length > PAGE && (
                    <button type="button" onClick={() => setShowAll(true)} className="text-xs text-primary-600 dark:text-primary-400 hover:underline">
                      Show all {n(preview.rows.length)} visits
                    </button>
                  )}
                </>
              )}

              <label className="flex items-start gap-2 rounded-xl border border-gray-200 dark:border-gray-700 p-3 text-sm text-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={keepArchive} onChange={(e) => setKeepArchive(e.target.checked)} className="mt-0.5" />
                <span>
                  <span className="font-medium inline-flex items-center gap-1"><Archive size={14} /> Keep the export as a note</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">
                    Creates a note dated now with <code>{preview.upload.filename}</code> ({bytes(preview.upload.bytes)}) attached, so the
                    whole export (trip details, settings and everything not imported) is saved and backed up with your data.
                  </span>
                  {preview.existing_archive_note_id && (
                    <span className="block text-xs text-amber-700 dark:text-amber-300 mt-1">
                      This exact file is already attached to <Link to={`/notes/${preview.existing_archive_note_id}`} className="underline">a note</Link>.
                    </span>
                  )}
                </span>
              </label>

              {phase === 'previewed' && (
                <div className="flex items-center justify-end gap-3">
                  <button type="button" onClick={() => reset()} className="text-sm text-gray-500 hover:underline">Cancel</button>
                  <button type="button" onClick={runImport} className="btn-primary inline-flex items-center gap-2">
                    <Upload size={16} /> {importLabel}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {error && (
        <div className="flex items-center gap-2 text-sm text-red-600"><AlertCircle size={16} /> {error}</div>
      )}
    </div>
  );
}
