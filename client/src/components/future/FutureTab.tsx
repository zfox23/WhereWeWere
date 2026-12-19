/**
 * Profile › My Future.
 *
 * A forecast of the user's next week, month or 3 months, written by their own
 * LLM from their calendars and history, only when they press the button.
 * Forecasts are saved (with versions when regenerated in another tone or with
 * another note) and can be looked back on once their period has started.
 *
 * Generation runs on the server; this tab polls the forecast while it's
 * being written (every 3 s, slowing down after a minute) and picks a running
 * one back up when the tab is reopened.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, Sparkles } from 'lucide-react';
import { future as futureApi } from '../../api/client';
import type { FutureForecast, FutureForecastSummary, FutureHorizon, FutureStatusInfo, FutureTone } from '../../api/client';
import { GeneratePanel } from './GeneratePanel';
import { ForecastView } from './ForecastView';
import { ForecastList } from './ForecastList';
import { localTimezone, phaseLabel } from './format';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-4';

/** Poll delay: 3 s for the first minute, then gently slower, capped at 15 s. */
export function pollDelay(elapsedMs: number): number {
  if (elapsedMs < 60_000) return 3000;
  return Math.min(15_000, 3000 + Math.floor((elapsedMs - 60_000) / 30_000) * 2000);
}

function isBusy(f: FutureForecast | null): boolean {
  return Boolean(f && (f.status === 'generating' || f.lookback_status === 'generating'));
}

export function FutureTab() {
  const [status, setStatus] = useState<FutureStatusInfo | null>(null);
  const [list, setList] = useState<FutureForecastSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<FutureForecast | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const pollStart = useRef<number>(0);

  const refreshList = useCallback(async () => {
    try {
      setList(await futureApi.list());
    } catch (err) {
      console.error('Failed to load forecasts:', err);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [s, l] = await Promise.all([futureApi.status(), futureApi.list()]);
        if (cancelled) return;
        setStatus(s);
        setList(l);
        const pick = s.running_id ?? s.lookback_running_id ?? l.find((f) => f.status === 'done')?.id ?? l[0]?.id ?? null;
        setSelectedId(pick);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load My Future.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load the selected forecast.
  useEffect(() => {
    if (!selectedId) {
      setSelected(null);
      return;
    }
    let cancelled = false;
    futureApi
      .get(selectedId)
      .then((f) => {
        if (!cancelled) {
          pollStart.current = Date.now();
          setSelected(f);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load the forecast.');
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  // Poll while it's being written or looked back on.
  const busy = isBusy(selected);
  useEffect(() => {
    if (!busy || !selected) return;
    const id = selected.id;
    const timer = window.setTimeout(async () => {
      try {
        const f = await futureApi.get(id);
        setSelected((prev) => (prev?.id === id ? f : prev));
        if (!isBusy(f)) refreshList();
      } catch (err) {
        console.error('Polling the forecast failed:', err);
        // Keep polling: setting the same object would not re-run this effect.
        setSelected((prev) => (prev?.id === id ? { ...prev } : prev));
      }
    }, pollDelay(Date.now() - pollStart.current));
    return () => window.clearTimeout(timer);
  }, [busy, selected, refreshList]);

  const startForecast = async (horizon: FutureHorizon, tone: FutureTone, note: string) => {
    setStarting(true);
    setError(null);
    try {
      const { id } = await futureApi.create({ horizon, tone, note: note.trim() || null, timezone: localTimezone() });
      setSelectedId(id);
      await refreshList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start the forecast.');
    } finally {
      setStarting(false);
    }
  };

  const regenerate = async (tone: FutureTone, note: string) => {
    if (!selected) return;
    setError(null);
    try {
      const { id } = await futureApi.regenerate(selected.id, { tone, note: note.trim() || null });
      setSelectedId(id);
      await refreshList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate the forecast.');
    }
  };

  const remove = async (id: string) => {
    setError(null);
    try {
      await futureApi.remove(id);
      const next = list.filter((f) => f.id !== id);
      setList(next);
      await refreshList();
      if (selectedId === id) setSelectedId(next.find((f) => f.status === 'done')?.id ?? next[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete the forecast.');
    }
  };

  const startLookback = async () => {
    if (!selected) return;
    setError(null);
    try {
      await futureApi.lookback(selected.id);
      pollStart.current = Date.now();
      setSelected({ ...selected, lookback_status: 'generating', lookback_error: null });
      refreshList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start the look-back.');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="animate-spin text-gray-400" size={24} />
      </div>
    );
  }

  const anyGenerating = list.some((f) => f.status === 'generating');

  return (
    <div className="space-y-6">
      <div className={`${CARD} space-y-3`}>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900 dark:text-gray-100">
          <Sparkles size={18} className="text-violet-500" />
          My Future
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          A look ahead from your calendars and your history: what's planned, what will probably happen, how you might feel, and what to keep an eye on.
        </p>
        <GeneratePanel status={status} busy={starting || anyGenerating} onGenerate={startForecast} />
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/20 px-3 py-2 text-sm text-red-700 dark:text-red-300" role="alert">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {selected && selected.status === 'generating' && (
        <div className={`${CARD} flex items-center gap-3 text-sm text-gray-700 dark:text-gray-300`} role="status">
          <Loader2 className="animate-spin text-violet-500 shrink-0" size={18} />
          <div>
            <div className="font-medium">{phaseLabel(selected.phase)}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">This can take a few minutes on a local model. You can leave this page; it keeps going.</div>
          </div>
        </div>
      )}

      {selected && selected.status === 'failed' && (
        <div className={`${CARD} space-y-1 text-sm`} role="alert">
          <div className="flex items-center gap-2 font-medium text-red-700 dark:text-red-300">
            <AlertCircle size={16} />
            This forecast didn't work out
          </div>
          <p className="text-gray-600 dark:text-gray-400">{selected.error ?? 'Something went wrong.'}</p>
        </div>
      )}

      {selected && selected.status === 'done' && selected.result && (
        <ForecastView
          forecast={selected}
          canRegenerate={!anyGenerating && Boolean(status?.llm_configured)}
          onRegenerate={regenerate}
          onLookback={startLookback}
        />
      )}

      {list.length > 0 && <ForecastList forecasts={list} selectedId={selectedId} onSelect={setSelectedId} onDelete={remove} />}
    </div>
  );
}
