/** My Future — pick a horizon, a tone and an optional note, then press the button. */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Wand2 } from 'lucide-react';
import type { FutureHorizon, FutureStatusInfo, FutureTone } from '../../api/client';
import { HORIZON_OPTIONS, TONE_OPTIONS } from './format';

const MAX_NOTE = 1000;

export function chipClass(active: boolean): string {
  return `px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
    active
      ? 'bg-violet-600 border-violet-600 text-white'
      : 'bg-white/70 dark:bg-gray-800/70 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-violet-400'
  }`;
}

export function ToneChips({ value, onChange }: { value: FutureTone; onChange: (t: FutureTone) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tone">
      {TONE_OPTIONS.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} title={o.hint} className={chipClass(value === o.value)} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function GeneratePanel({
  status,
  busy,
  onGenerate,
}: {
  status: FutureStatusInfo | null;
  busy: boolean;
  onGenerate: (horizon: FutureHorizon, tone: FutureTone, note: string) => void;
}) {
  const [horizon, setHorizon] = useState<FutureHorizon>('week');
  const [tone, setTone] = useState<FutureTone>('coach');
  const [note, setNote] = useState('');

  const missingLlm = status ? !status.llm_configured : false;
  const missingCalendar = status ? !status.has_calendars : false;
  const disabled = busy || missingLlm || missingCalendar || !status;

  return (
    <div className="space-y-3">
      {(missingLlm || missingCalendar) && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900/40 px-3 py-2 text-sm text-amber-800 dark:text-amber-200 space-y-1">
          {missingLlm && (
            <p>
              Set up an LLM in{' '}
              <Link to="/settings?tab=integrations" className="font-medium underline">
                Settings → Integrations
              </Link>{' '}
              first.
            </p>
          )}
          {missingCalendar && (
            <p>
              Add a calendar with "Use in forecast" on in{' '}
              <Link to="/settings?tab=plugin:calendar" className="font-medium underline">
                Settings → Calendar
              </Link>{' '}
              first.
            </p>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <div className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">How far ahead</div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="How far ahead">
          {HORIZON_OPTIONS.map((o) => (
            <button key={o.value} type="button" role="radio" aria-checked={horizon === o.value} className={chipClass(horizon === o.value)} onClick={() => setHorizon(o.value)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Tone</div>
        <ToneChips value={tone} onChange={setTone} />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="future-note" className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Anything it should know? <span className="normal-case font-normal">(optional)</span>
        </label>
        <textarea
          id="future-note"
          value={note}
          maxLength={MAX_NOTE}
          rows={2}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. I'm training for a 10k, or work will be hectic until the 15th"
          className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white/80 dark:bg-gray-800/80 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
        />
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onGenerate(horizon, tone, note)}
        className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
        {busy ? 'Writing a forecast…' : 'See my future'}
      </button>
    </div>
  );
}
