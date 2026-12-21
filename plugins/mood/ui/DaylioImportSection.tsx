/**
 * Mood check-in type — Daylio import section (Data › Import › Mood).
 *
 * Pure mood functionality: imports a Daylio backup or CSV export into mood check-ins and
 * offers a note-normalization maintenance action.
 */

import { useState, useRef } from 'react';
import { DownloadIcon, Upload, FileText, Loader2, Check, AlertCircle, Ruler } from 'lucide-react';
import { daylioImport, type DaylioMoodMappingNeeded } from './api';
import { levelName, loadMoodOptions, useMoodOptions } from './moodOptions';
import { MOOD_COLORS } from './MoodIcons';
import { useDroppedFiles } from '../../../client/src/plugins/useDroppedFiles';

type ImportResult = {
  imported: number;
  skipped: number;
  errors: string[];
  total_errors: number;
};

export function DaylioImportSection({ files, onImported }: { files?: File[]; onImported?: () => void } = {}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [replacingBreaks, setReplacingBreaks] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [replaceUpdatedCount, setReplaceUpdatedCount] = useState<number | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [replaceError, setReplaceError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  // Mood names the file uses that WhereWeWere doesn't know, and the choice
  // for each: "new:<level>" (a new mood) or "opt:<id>" (an existing one).
  const [unknownMoods, setUnknownMoods] = useState<DaylioMoodMappingNeeded['unknown_moods'] | null>(null);
  const [moodChoices, setMoodChoices] = useState<Record<string, string>>({});
  const moodOptions = useMoodOptions();

  const take = (file: File | null) => {
    setSelectedFile(file);
    setResult(null);
    setImportError(null);
    setUnknownMoods(null);
  };
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => take(e.target.files?.[0] || null);
  // A file dropped on the Data page: select it as if picked here.
  useDroppedFiles(files, (dropped) => take(dropped[0]));

  const handleImport = async () => {
    if (!selectedFile) return;
    setImporting(true);
    setResult(null);
    setImportError(null);
    try {
      const mapping = unknownMoods
        ? Object.fromEntries(unknownMoods.map((u) => {
            const choice = moodChoices[u.name] ?? '';
            return [u.name, choice.startsWith('opt:') ? { option_id: choice.slice(4) } : { level: Number(choice.slice(4)) || 3 }];
          }))
        : undefined;
      const data = await daylioImport.importFile(selectedFile, mapping);
      if ('needs_mood_mapping' in data) {
        setUnknownMoods(data.unknown_moods);
        setMoodChoices(Object.fromEntries(data.unknown_moods.map((u) => [u.name, `new:${u.suggested_level ?? 3}`])));
        return;
      }
      setResult(data);
      onImported?.();
      setUnknownMoods(null);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (mapping) await loadMoodOptions(true).catch(() => {});
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleReplaceBreaks = async () => {
    setReplacingBreaks(true);
    setReplaceError(null);
    setReplaceUpdatedCount(null);
    try {
      const data = await daylioImport.replaceBreaks();
      setReplaceUpdatedCount(data.updated);
    } catch (err) {
      setReplaceError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setReplacingBreaks(false);
    }
  };

  return (
    <div className="bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
        <DownloadIcon size={20} className="text-gray-600 dark:text-gray-400" />
        Daylio Import
      </h2>
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Import your mood history from a Daylio backup (.daylio) or a Daylio CSV export
        (.csv). CSV times carry no time zone, so each is read in the time zone your other
        check-ins place you in at that moment (this browser&apos;s time zone before your
        first one), and their activities go to the matching activity you already have,
        or to a new &ldquo;Daylio&rdquo; group. Moods match yours by name; for any the file
        names that you don&apos;t have, you choose where they go before anything is imported.
      </p>

      <div
        onClick={() => fileInputRef.current?.click()}
        className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl p-6 text-center cursor-pointer hover:border-primary-400 hover:bg-primary-50/30 dark:hover:bg-primary-900/20 transition-colors"
      >
        <Upload size={24} className="mx-auto text-gray-400 mb-2" />
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {selectedFile ? selectedFile.name : 'Select a .daylio backup or .csv export'}
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".daylio,.csv,text/csv"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {selectedFile && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-xs text-gray-700 dark:text-gray-300">
              <FileText size={12} />
              {selectedFile.name}
            </span>
          </div>
          {unknownMoods && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-900/10 p-3 space-y-2">
              <p className="text-sm text-gray-700 dark:text-gray-300">
                This file uses {unknownMoods.length === 1 ? 'a mood' : `${unknownMoods.length} moods`} WhereWeWere
                doesn&apos;t have yet. Choose where each one goes, then import again.
              </p>
              {unknownMoods.map((u) => (
                <label key={u.name} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium text-gray-800 dark:text-gray-200 min-w-24">
                    &ldquo;{u.name}&rdquo;
                    <span className="ml-1 text-xs font-normal text-gray-500">({u.count} entr{u.count === 1 ? 'y' : 'ies'})</span>
                  </span>
                  <select
                    value={moodChoices[u.name] ?? ''}
                    onChange={(e) => setMoodChoices({ ...moodChoices, [u.name]: e.target.value })}
                    className="input flex-1 min-w-48"
                    aria-label={`Where "${u.name}" goes`}
                  >
                    <optgroup label={`New mood "${u.name}" at level`}>
                      {[5, 4, 3, 2, 1].map((level) => (
                        <option key={level} value={`new:${level}`}>
                          New mood, level {level} (with {levelName(moodOptions, level)})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Same as an existing mood">
                      {moodOptions.filter((o) => !o.id.startsWith('builtin-')).map((o) => (
                        <option key={o.id} value={`opt:${o.id}`}>{o.name} (level {o.level})</option>
                      ))}
                    </optgroup>
                  </select>
                  {(() => {
                    const choice = moodChoices[u.name] ?? '';
                    const level = choice.startsWith('new:')
                      ? Number(choice.slice(4))
                      : moodOptions.find((o) => `opt:${o.id}` === choice)?.level;
                    return level ? <span className={`text-xs ${MOOD_COLORS[level]}`}>level {level}</span> : null;
                  })()}
                </label>
              ))}
            </div>
          )}
          <button
            onClick={handleImport}
            disabled={importing}
            className="btn-primary"
          >
            {importing ? (
              <>
                <Loader2 size={16} className="animate-spin mr-2" />
                Importing...
              </>
            ) : (
              <>
                <Upload size={16} className="mr-2" />
                {unknownMoods ? 'Import with these moods' : 'Import'}
              </>
            )}
          </button>
        </div>
      )}

      {importError && (
        <div className="flex items-center gap-2 text-sm text-red-600">
          <AlertCircle size={16} />
          {importError}
        </div>
      )}

      {result && (
        <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400">
            <Check size={16} />
            Import complete
          </div>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{result.imported}</p>
              <p className="text-xs text-gray-500">Imported</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{result.skipped}</p>
              <p className="text-xs text-gray-500">Skipped</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{result.total_errors}</p>
              <p className="text-xs text-gray-500">Errors</p>
            </div>
          </div>
          {result.errors.length > 0 && (
            <div>
              <button
                onClick={() => setShowErrors(!showErrors)}
                className="text-xs text-primary-600 hover:text-primary-700"
              >
                {showErrors ? 'Hide' : 'Show'} error details
              </button>
              {showErrors && (
                <ul className="mt-2 space-y-1 text-xs text-red-600 max-h-40 overflow-y-auto">
                  {result.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      <div className="border-t border-gray-100 dark:border-gray-800 pt-4 space-y-2">
        <button
          onClick={handleReplaceBreaks}
          disabled={replacingBreaks || importing}
          className="btn-secondary"
        >
          {replacingBreaks ? (
            <>
              <Loader2 size={16} className="animate-spin mr-2" />
              Replacing...
            </>
          ) : (
            <>
              <Ruler size={16} className="mr-2" />
              Replace &lt;br&gt; with newlines
            </>
          )}
        </button>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Maintenance: replace literal &lt;br&gt; text in existing Mood checkins with real newlines.
        </p>

        {replaceError && (
          <div className="flex items-center gap-2 text-sm text-red-600">
            <AlertCircle size={16} />
            {replaceError}
          </div>
        )}

        {replaceUpdatedCount !== null && (
          <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400">
            <Check size={16} />
            Updated {replaceUpdatedCount} Mood checkin{replaceUpdatedCount === 1 ? '' : 's'}.
          </div>
        )}
      </div>
    </div>
  );
}
