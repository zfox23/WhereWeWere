/**
 * Data › Import › Tracks: .gpx/.tcx files (from a watch, Garmin Connect,
 * Strava's bulk export…) become track check-ins. Each file is read first and
 * listed (name, date, distance, already imported?); ticked files are
 * imported when you press Import.
 */

import { useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, Route, Upload } from 'lucide-react';
import { tracks, type TrackFilePreview } from './api';
import { settings } from '../../../client/src/api/client';
import { formatDistance, type DistanceUnit } from '../../location/ui/geo';
import { useDroppedFiles } from '../../../client/src/plugins/useDroppedFiles';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4';

export const TRACK_FILE_ACCEPT = '.gpx,.tcx,application/gpx+xml';

interface Row {
  file: File;
  preview: TrackFilePreview | null;
  error: string | null;
  selected: boolean;
  outcome?: 'imported' | 'duplicate' | string;
}

function duration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.round((totalSeconds % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

export function TrackFilesImport({ files, onImported }: { files?: File[]; onImported?: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [reading, setReading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState<{ imported: number; failed: number } | null>(null);
  const [unit, setUnit] = useState<DistanceUnit>('metric');

  const take = async (list: File[]) => {
    const picked = list.filter((f) => /\.(gpx|tcx)$/i.test(f.name));
    if (picked.length === 0) return;
    setDone(null);
    setReading(true);
    settings.get().then((s) => { if (s.distance_unit === 'imperial') setUnit('imperial'); }).catch(() => {});
    const next: Row[] = [];
    for (const file of picked) {
      try {
        const preview = await tracks.preview(file);
        next.push({ file, preview, error: null, selected: !preview.duplicate });
      } catch (err) {
        next.push({ file, preview: null, error: err instanceof Error ? err.message : 'Could not read it', selected: false });
      }
      setRows([...next]);
    }
    setReading(false);
  };
  useDroppedFiles(files, (list) => void take(list));

  const selected = rows.filter((r) => r.selected && r.preview);

  const runImport = async () => {
    setImporting(true);
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    let imported = 0;
    let failed = 0;
    const updated = [...rows];
    for (let i = 0; i < updated.length; i++) {
      const row = updated[i];
      if (!row.selected || !row.preview) continue;
      try {
        await tracks.upload(row.file, timezone);
        updated[i] = { ...row, selected: false, outcome: 'imported' };
        imported++;
      } catch (err) {
        const dup = (err as { duplicate?: unknown }).duplicate;
        updated[i] = { ...row, selected: false, outcome: dup ? 'duplicate' : (err instanceof Error ? err.message : 'Failed') };
        if (!dup) failed++;
      }
      setRows([...updated]);
    }
    setImporting(false);
    setDone({ imported, failed });
    if (imported > 0) onImported?.();
  };

  return (
    <div className={CARD}>
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
        <Route size={20} className="text-emerald-600" />
        Import GPX / TCX files
      </h2>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Each .gpx or .tcx file becomes a track check-in with its route, distance and times. Files you imported before
        are unticked. To bring in activities automatically, connect Strava under Data › Connections.
      </p>

      <div
        className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl p-6 text-center cursor-pointer hover:border-primary-400 transition-colors"
        onClick={() => inputRef.current?.click()}
      >
        <Upload size={24} className="mx-auto text-gray-400 mb-2" />
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {rows.length ? `${rows.length} file${rows.length === 1 ? '' : 's'}` : 'Choose .gpx or .tcx files'}
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={TRACK_FILE_ACCEPT}
          className="hidden"
          aria-label="GPX or TCX files"
          onChange={(e) => {
            const list = Array.from(e.target.files ?? []);
            e.target.value = '';
            void take(list);
          }}
        />
      </div>

      {rows.length > 0 && (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
          {rows.map((row, i) => (
            <li key={`${row.file.name}-${i}`} className="flex items-start gap-3 p-3 text-sm">
              <input
                type="checkbox"
                aria-label={`Import ${row.file.name}`}
                checked={row.selected}
                disabled={!row.preview || importing || !!row.outcome}
                onChange={(e) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, selected: e.target.checked } : r)))}
                className="mt-0.5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
              />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-gray-900 dark:text-gray-100 truncate">{row.preview?.name ?? row.file.name}</p>
                {row.preview && (
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {new Date(row.preview.started_at).toLocaleString()}
                    {row.preview.activity_type ? ` · ${row.preview.activity_type}` : ''}
                    {' · '}{formatDistance(row.preview.distance_m, unit)}
                    {' · '}{duration(row.preview.elapsed_time_s)}
                  </p>
                )}
                {row.preview?.duplicate && !row.outcome && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">Already imported as “{row.preview.duplicate.name}”</p>
                )}
                {row.error && <p className="text-xs text-red-600">{row.error}</p>}
                {row.outcome === 'imported' && <p className="text-xs text-green-600">Imported</p>}
                {row.outcome === 'duplicate' && <p className="text-xs text-amber-600">Already imported</p>}
                {row.outcome && row.outcome !== 'imported' && row.outcome !== 'duplicate' && (
                  <p className="text-xs text-red-600">{row.outcome}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {reading && (
        <p className="text-sm text-gray-500 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Reading files…</p>
      )}

      {selected.length > 0 && !reading && (
        <button type="button" onClick={runImport} disabled={importing} className="btn-primary">
          {importing
            ? (<><Loader2 size={16} className="animate-spin mr-2" />Importing…</>)
            : (<><Upload size={16} className="mr-2" />Import {selected.length} track{selected.length === 1 ? '' : 's'}</>)}
        </button>
      )}

      {done && (
        <div className={`flex items-start gap-2 rounded-lg p-3 text-sm ${done.failed ? 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300' : 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300'}`}>
          {done.failed ? <AlertCircle size={16} className="mt-0.5 shrink-0" /> : <Check size={16} className="mt-0.5 shrink-0" />}
          <span>
            Imported {done.imported} track{done.imported === 1 ? '' : 's'}
            {done.failed ? `, ${done.failed} failed` : ''}.
          </span>
        </div>
      )}
    </div>
  );
}
