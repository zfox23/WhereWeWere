/** My Future — saved forecasts, versions grouped under their first forecast. */

import { useState } from 'react';
import { AlertCircle, History, Loader2, Trash2 } from 'lucide-react';
import type { FutureForecastSummary } from '../../api/client';
import { HORIZON_OPTIONS, periodLabel, toneLabel } from './format';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-4';

/** Families (first forecast + its versions, oldest first), newest family first. */
export function groupForecasts(list: FutureForecastSummary[]): FutureForecastSummary[][] {
  const ids = new Set(list.map((f) => f.id));
  const families = new Map<string, FutureForecastSummary[]>();
  for (const f of list) {
    const head = f.parent_id && ids.has(f.parent_id) ? f.parent_id : f.id;
    const fam = families.get(head) ?? [];
    fam.push(f);
    families.set(head, fam);
  }
  const groups = [...families.values()].map((fam) => fam.sort((a, b) => a.created_at.localeCompare(b.created_at)));
  const latest = (fam: FutureForecastSummary[]) => fam[fam.length - 1].created_at;
  return groups.sort((a, b) => latest(b).localeCompare(latest(a)));
}

function Row({
  f,
  version,
  selected,
  onSelect,
  onDelete,
}: {
  f: FutureForecastSummary;
  version: number | null;
  selected: boolean;
  onSelect: () => void;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const horizon = HORIZON_OPTIONS.find((o) => o.value === f.horizon)?.short ?? f.horizon;
  return (
    <li className={`rounded-xl px-3 py-2 ${selected ? 'bg-violet-50 dark:bg-violet-900/20' : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'}`}>
      <div className="flex items-start gap-2">
        <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left" aria-current={selected ? 'true' : undefined}>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-gray-500 dark:text-gray-400">
            <span className="font-medium text-gray-700 dark:text-gray-300">{horizon}</span>
            <span>{periodLabel(f.period_from, f.period_to)}</span>
            <span>{toneLabel(f.tone)}</span>
            {version !== null && <span>v{version}</span>}
            {f.lookback_status === 'done' && <span className="text-violet-600 dark:text-violet-400">{f.lookback_final ? 'looked back' : 'checked in'}</span>}
          </div>
          <div className="truncate text-sm text-gray-900 dark:text-gray-100">
            {f.status === 'generating' ? (
              <span className="inline-flex items-center gap-1.5 text-gray-500"><Loader2 size={12} className="animate-spin" />Being written…</span>
            ) : f.status === 'failed' ? (
              <span className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400"><AlertCircle size={12} />Failed</span>
            ) : (
              f.headline || 'Forecast'
            )}
          </div>
        </button>
        {f.status !== 'generating' && !confirming && (
          <button type="button" onClick={() => setConfirming(true)} className="p-1 text-gray-400 hover:text-red-500" aria-label="Delete forecast">
            <Trash2 size={14} />
          </button>
        )}
      </div>
      {confirming && (
        <div className="mt-2 flex items-center gap-2 rounded-lg bg-red-50 dark:bg-red-900/20 px-2 py-1.5 text-xs text-red-800 dark:text-red-200" role="alert">
          <span className="flex-1">Delete this forecast{f.lookback_status === 'done' ? ' and its look-back' : ''}?</span>
          <button type="button" className="rounded px-2 py-0.5 font-semibold bg-red-600 text-white hover:bg-red-700" onClick={() => { setConfirming(false); onDelete(); }}>
            Delete
          </button>
          <button type="button" className="rounded px-2 py-0.5 hover:bg-red-100 dark:hover:bg-red-900/40" onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </div>
      )}
    </li>
  );
}

export function ForecastList({
  forecasts,
  selectedId,
  onSelect,
  onDelete,
}: {
  forecasts: FutureForecastSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const groups = groupForecasts(forecasts);
  return (
    <div className={`${CARD} space-y-2`}>
      <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
        <History size={16} className="text-violet-500" />
        Saved forecasts
      </h3>
      <ul className="space-y-1">
        {groups.map((fam) => (
          <li key={fam[0].id}>
            <ul className={fam.length > 1 ? 'space-y-0.5 border-l-2 border-violet-200 dark:border-violet-900/60 pl-2' : ''}>
              {[...fam].reverse().map((f) => (
                <Row
                  key={f.id}
                  f={f}
                  version={fam.length > 1 ? fam.indexOf(f) + 1 : null}
                  selected={f.id === selectedId}
                  onSelect={() => onSelect(f.id)}
                  onDelete={() => onDelete(f.id)}
                />
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
