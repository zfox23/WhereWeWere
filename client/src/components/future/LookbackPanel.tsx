/** My Future — "How did it go?": the forecast compared with what happened. */

import { AlertCircle, Check, Loader2, X } from 'lucide-react';
import type { FutureEventOutcome, FutureForecast } from '../../api/client';
import { shortDate } from './format';

const OUTCOME_LABEL: Record<FutureEventOutcome, string> = {
  attended: 'went',
  missed: 'missed',
  unknown: 'unclear',
  pending: 'not checked yet',
  removed: 'taken off the calendar',
};

function pct(n: number, d: number): string {
  return d === 0 ? '—' : `${Math.round((n / d) * 100)}%`;
}

export function LookbackPanel({ forecast, started, onRun }: { forecast: FutureForecast; started: boolean; onRun: () => void }) {
  const lb = forecast.lookback;
  const running = forecast.lookback_status === 'generating';

  if (!started) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">Come back once the period starts on {shortDate(forecast.period_from)} to see how it's going.</p>;
  }

  const runButton = (
    <button
      type="button"
      onClick={onRun}
      disabled={running}
      className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 hover:border-violet-400 disabled:opacity-50"
    >
      {running && <Loader2 size={13} className="animate-spin" />}
      {running ? 'Looking back…' : lb ? (lb.final ? 'Look again' : 'Update') : 'See how it went'}
    </button>
  );

  if (!lb) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-gray-600 dark:text-gray-400">Compare the forecast with what actually happened so far: plans kept, routines that showed up, and mood and energy.</p>
        {forecast.lookback_status === 'failed' && forecast.lookback_error && (
          <p className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400"><AlertCircle size={13} />{forecast.lookback_error}</p>
        )}
        {runButton}
      </div>
    );
  }

  const c = lb.events.counts;
  const decided = c.attended + c.missed;
  const likelyTotal = lb.likely.hit + lb.likely.miss;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
        <span className={`rounded-full px-2 py-0.5 font-medium ${lb.final ? 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200' : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'}`}>
          {lb.final ? 'Final' : 'So far'}
        </span>
        <span>through {shortDate(lb.through)}</span>
        {runButton}
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <dt className="text-xs text-gray-500 dark:text-gray-400">Plans kept</dt>
          <dd className="text-lg font-semibold text-gray-900 dark:text-gray-100">{decided ? `${c.attended} of ${decided}` : '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500 dark:text-gray-400">Routines that showed up</dt>
          <dd className="text-lg font-semibold text-gray-900 dark:text-gray-100">{likelyTotal ? `${lb.likely.hit} of ${likelyTotal}` : '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500 dark:text-gray-400">Mood off by</dt>
          <dd className="text-lg font-semibold text-gray-900 dark:text-gray-100">{lb.accuracy.mood_error === null ? '—' : lb.accuracy.mood_error.toFixed(1)}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500 dark:text-gray-400">Energy off by</dt>
          <dd className="text-lg font-semibold text-gray-900 dark:text-gray-100">{lb.accuracy.energy_error === null ? '—' : `${Math.round(lb.accuracy.energy_error * 100)} pts`}</dd>
        </div>
      </dl>
      {(c.unknown > 0 || c.pending > 0 || c.removed > 0) && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {[c.unknown && `${c.unknown} unclear`, c.pending && `${c.pending} not checked yet`, c.removed && `${c.removed} taken off the calendar`].filter(Boolean).join(' · ')}
          {decided > 0 && ` · ${pct(c.attended, decided)} kept of those we could tell`}
        </p>
      )}

      {lb.reflection && <p className="whitespace-pre-line text-sm text-gray-700 dark:text-gray-300">{lb.reflection}</p>}
      {lb.reflection_error && <p className="text-xs text-gray-500 dark:text-gray-400">The reflection couldn't be written: {lb.reflection_error}</p>}

      {(lb.events.items.length > 0 || lb.likely.items.length > 0) && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-gray-500 dark:text-gray-400">Item by item</summary>
          <ul className="mt-2 space-y-1">
            {lb.events.items.map((e) => (
              <li key={e.event_id} className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                {e.outcome === 'attended' ? <Check size={13} className="text-emerald-600" aria-hidden="true" /> : e.outcome === 'missed' ? <X size={13} className="text-red-500" aria-hidden="true" /> : <span className="w-[13px]" />}
                <span className="text-xs text-gray-500 dark:text-gray-400 w-14 shrink-0">{shortDate(e.date)}</span>
                <span className="truncate">{e.title}</span>
                <span className="ml-auto text-xs text-gray-500 dark:text-gray-400">{OUTCOME_LABEL[e.outcome]}</span>
              </li>
            ))}
            {lb.likely.items.map((l, i) => (
              <li key={`l${i}`} className="flex items-center gap-2 italic text-gray-600 dark:text-gray-400">
                {l.hit ? <Check size={13} className="text-emerald-600" aria-hidden="true" /> : <X size={13} className="text-gray-400" aria-hidden="true" />}
                <span className="text-xs not-italic text-gray-500 dark:text-gray-400 w-14 shrink-0">{shortDate(l.date)}</span>
                <span className="truncate">{l.title}</span>
                <span className="ml-auto text-xs not-italic text-gray-500 dark:text-gray-400">{l.hit ? 'happened' : "didn't show up"}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
