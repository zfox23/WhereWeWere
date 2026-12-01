import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Loader2, Share2, X } from 'lucide-react';
import { immich as immichApi, type DayPhoto, type DaySummaryDetail } from '../../api/client';
import { getClientPlugin } from '../../plugins/registry';
import { collectGeo } from './DayMap';
import { orderedPlugins } from './pluginOrder';
import {
  DEFAULT_SHARE_OPTIONS,
  canvasBlob,
  renderShareImage,
  type ShareInput,
  type ShareOptions,
} from './shareImage';

function cssColor(variable: string, fallback: string): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return raw ? `rgb(${raw})` : fallback;
}

const TOGGLES: { key: Exclude<keyof ShareOptions, 'format'>; label: string; hint?: string }[] = [
  { key: 'narrative', label: 'Summary sentence', hint: 'May mention places and people' },
  { key: 'map', label: 'Map' },
  { key: 'places', label: 'Place names' },
  { key: 'photos', label: 'Photos' },
  { key: 'companions', label: 'Who you were with' },
  { key: 'personal', label: 'Mood and notes' },
];

/** Share dialog: live preview of the day as an image, with privacy toggles. */
export function ShareDayDialog({
  date,
  data,
  photos,
  colors,
  onClose,
}: {
  date: string;
  data: DaySummaryDetail;
  photos: DayPhoto[];
  colors: Record<string, string>;
  onClose: () => void;
}) {
  const [options, setOptions] = useState<ShareOptions>(DEFAULT_SHARE_OPTIONS);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [busy, setBusy] = useState<'share' | 'copy' | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const input = useMemo<ShareInput>(() => {
    const plugins = orderedPlugins(data.plugins);
    const geo = collectGeo(plugins, colors);
    const d = new Date(`${date}T00:00:00Z`);
    return {
      date,
      dateTitle: new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(d),
      dateSubtitle: new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(d),
      narrative: data.narrative?.text ?? null,
      plugins: plugins.map(({ id, summary }) => ({
        id,
        title: getClientPlugin(id)?.strings.title ?? id,
        color: colors[id] ?? '#9ca3af',
        stats: summary.stats,
        events: summary.events ?? [],
        highlights: summary.highlights ?? [],
      })),
      points: geo.points,
      paths: geo.paths,
      companions: [...new Set(plugins.flatMap((p) => p.summary.companions ?? []))].sort(),
      photoUrls: photos.map((p) => immichApi.thumbnailUrl(p.id, 'preview')),
      theme: {
        from: cssColor('--color-primary-600', '#ea580c'),
        to: cssColor('--color-primary-900', '#7c2d12'),
        accent: cssColor('--color-primary-300', '#fdba74'),
        font: getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif',
      },
    };
  }, [date, data, photos, colors]);

  // Re-render the preview whenever the options change.
  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    const canvas = canvasRef.current ?? document.createElement('canvas');
    canvasRef.current = canvas;
    setRendering(true);
    setError(null);
    renderShareImage(canvas, input, options)
      .then(() => canvasBlob(canvas, 'image/jpeg'))
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      })
      .catch((err: unknown) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Could not draw the image'); })
      .finally(() => { if (!cancelled) setRendering(false); });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [input, options]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    dialogRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const fileName = `wherewewere-${date}.jpg`;

  const download = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const share = async () => {
    if (!canvasRef.current) return;
    setBusy('share');
    setError(null);
    try {
      const blob = await canvasBlob(canvasRef.current, 'image/jpeg');
      const file = new File([blob], fileName, { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: input.dateTitle });
        } catch (err) {
          // Closing the share sheet isn't an error.
          if (!(err instanceof DOMException && err.name === 'AbortError')) throw err;
        }
      } else {
        download(blob);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share the image');
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    if (!canvasRef.current) return;
    setBusy('copy');
    setError(null);
    try {
      // Clipboards take PNG images, not JPEG.
      const blob = await canvasBlob(canvasRef.current, 'image/png');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Copying images isn’t supported here. Use Share or Download instead.');
    } finally {
      setBusy(null);
    }
  };

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';
  const canCopy = typeof window !== 'undefined' && 'ClipboardItem' in window && !!navigator.clipboard?.write;

  return (
    <div className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Share this day"
        tabIndex={-1}
        className="w-full sm:max-w-3xl max-h-[95vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-gray-900 shadow-xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 px-4 py-3">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Share this day</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="grid sm:grid-cols-[1fr_15rem] gap-4 p-4">
          <div className="flex items-center justify-center rounded-xl bg-gray-100 dark:bg-gray-800 p-3 min-h-[16rem]">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Preview of the image to share"
                className={`max-h-[60vh] w-auto rounded-lg shadow transition-opacity ${rendering ? 'opacity-60' : ''}`}
              />
            ) : (
              <Loader2 className="animate-spin text-gray-400" size={24} />
            )}
          </div>

          <div className="space-y-4">
            <fieldset>
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Format</legend>
              <div className="grid grid-cols-2 gap-2">
                {([['square', 'Square'], ['story', 'Story 9:16']] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={options.format === value}
                    onClick={() => setOptions((o) => ({ ...o, format: value }))}
                    className={`rounded-lg border px-2 py-1.5 text-sm ${options.format === value
                      ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Include</legend>
              <div className="space-y-1.5">
                {TOGGLES.map(({ key, label, hint }) => (
                  <label key={key} className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={options[key]}
                      onChange={(e) => setOptions((o) => ({ ...o, [key]: e.target.checked }))}
                    />
                    <span>
                      {label}
                      {hint && <span className="block text-xs text-gray-400 dark:text-gray-500">{hint}</span>}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

            <div className="space-y-2">
              <button type="button" onClick={share} disabled={rendering || busy !== null} className="btn-primary w-full inline-flex items-center justify-center gap-1.5">
                {busy === 'share' ? <Loader2 size={14} className="animate-spin" /> : canNativeShare ? <Share2 size={14} /> : <Download size={14} />}
                {canNativeShare ? 'Share' : 'Download JPG'}
              </button>
              {canNativeShare && (
                <button
                  type="button"
                  onClick={async () => { if (canvasRef.current) download(await canvasBlob(canvasRef.current, 'image/jpeg')); }}
                  disabled={rendering || busy !== null}
                  className="btn-secondary w-full inline-flex items-center justify-center gap-1.5"
                >
                  <Download size={14} /> Download JPG
                </button>
              )}
              {canCopy && (
                <button type="button" onClick={copy} disabled={rendering || busy !== null} className="btn-secondary w-full inline-flex items-center justify-center gap-1.5">
                  {copied ? <Check size={14} /> : busy === 'copy' ? <Loader2 size={14} className="animate-spin" /> : <Copy size={14} />}
                  {copied ? 'Copied' : 'Copy image'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
