/** My Future — one finished forecast. */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Compass, Eye, HeartPulse, Lightbulb, MapPin, RefreshCw, Repeat } from 'lucide-react';
import type { FutureAgendaEvent, FutureAgendaItem, FutureAgendaLikely, FutureForecast, FutureTone } from '../../api/client';
import { pluginDetailPath } from '../../plugins/registry';
import { FeelingsChart } from './FeelingsChart';
import { LookbackPanel } from './LookbackPanel';
import { ToneChips } from './GeneratePanel';
import { clockLabel, dayLabel, horizonLabel, periodLabel, shortDate, todayLocal, toneLabel } from './format';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-4';

function SectionTitle({ icon: Icon, children }: { icon: typeof Compass; children: React.ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
      <Icon size={16} className="text-violet-500" />
      {children}
    </h3>
  );
}

function eventWhen(item: FutureAgendaEvent, weekly: boolean): string {
  const parts: string[] = [];
  if (weekly) {
    if (item.count && item.count > 1 && item.dates) parts.push(item.dates.map((d) => dayLabel(d).slice(0, 3)).join(', '));
    else parts.push(dayLabel(item.date));
  }
  if (item.all_day) parts.push(item.last_date ? `all day, until ${shortDate(item.last_date)}` : 'all day');
  else if (item.time) parts.push(item.end_time ? `${clockLabel(item.time)}–${clockLabel(item.end_time)}` : clockLabel(item.time));
  return parts.join(' · ');
}

function EventRow({ item, weekly }: { item: FutureAgendaEvent; weekly: boolean }) {
  return (
    <li className="flex gap-2">
      <CalendarDays size={14} className="mt-0.5 shrink-0 text-sky-500" aria-hidden="true" />
      <div className="min-w-0">
        <div className="text-sm text-gray-900 dark:text-gray-100">
          <Link to={pluginDetailPath(item.plugin, item.event_id)} className="font-medium hover:text-primary-600 dark:hover:text-primary-400">
            {item.title}
          </Link>
          {item.count && item.count > 1 && <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">×{item.count}</span>}
          <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">{eventWhen(item, weekly)}</span>
        </div>
        {item.location && (
          <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
            <MapPin size={11} aria-hidden="true" />
            <span className="truncate">{item.location}</span>
          </div>
        )}
        {item.note && <p className="mt-0.5 text-xs text-gray-700 dark:text-gray-300">{item.note}</p>}
      </div>
    </li>
  );
}

function LikelyRow({ item, weekly }: { item: FutureAgendaLikely; weekly: boolean }) {
  const when = [weekly ? dayLabel(item.date) : null, item.time ? clockLabel(item.time) : null].filter(Boolean).join(' · ');
  return (
    <li className="flex gap-2 opacity-70">
      <Repeat size={14} className="mt-0.5 shrink-0 text-gray-400" aria-hidden="true" />
      <div className="min-w-0">
        <div className="text-sm italic text-gray-700 dark:text-gray-300">
          {item.title}
          <span className="ml-2 not-italic text-[11px] uppercase tracking-wide text-gray-400">likely</span>
          {when && <span className="ml-2 not-italic text-xs text-gray-500 dark:text-gray-400">{when}</span>}
        </div>
        {item.reason && <p className="text-xs text-gray-500 dark:text-gray-400">{item.reason}</p>}
      </div>
    </li>
  );
}

function AgendaItemRow({ item, weekly }: { item: FutureAgendaItem; weekly: boolean }) {
  return item.kind === 'event' ? <EventRow item={item} weekly={weekly} /> : <LikelyRow item={item} weekly={weekly} />;
}

const LIKELIHOOD_STYLE: Record<string, string> = {
  likely: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200',
  possible: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  wildcard: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200',
};

export function ForecastView({
  forecast,
  canRegenerate,
  onRegenerate,
  onLookback,
}: {
  forecast: FutureForecast;
  canRegenerate: boolean;
  onRegenerate: (tone: FutureTone, note: string) => void;
  onLookback: () => void;
}) {
  const result = forecast.result!;
  const weekly = forecast.horizon === 'quarter';
  const [regenOpen, setRegenOpen] = useState(false);
  const [tone, setTone] = useState<FutureTone>(forecast.tone);
  const [note, setNote] = useState(forecast.note ?? '');
  const [showEmpty, setShowEmpty] = useState(false);
  const started = todayLocal() >= forecast.period_from;

  const buckets = result.agenda.filter((b) => showEmpty || b.items.length > 0);
  const emptyCount = result.agenda.length - result.agenda.filter((b) => b.items.length > 0).length;

  return (
    <div className="space-y-4">
      <div className={`${CARD} space-y-3`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
          <span className="font-medium text-gray-700 dark:text-gray-300">{horizonLabel(forecast.horizon)}</span>
          <span>{periodLabel(forecast.period_from, forecast.period_to)}</span>
          <span>{toneLabel(forecast.tone)}</span>
        </div>
        {result.headline && <p className="text-lg font-medium leading-snug text-gray-900 dark:text-gray-100">{result.headline}</p>}
        {forecast.note && <p className="text-xs text-gray-500 dark:text-gray-400">Your note: “{forecast.note}”</p>}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRegenOpen((v) => !v)}
            disabled={!canRegenerate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 hover:border-violet-400 disabled:opacity-50"
            aria-expanded={regenOpen}
          >
            <RefreshCw size={13} />
            Regenerate
          </button>
        </div>
        {regenOpen && (
          <div className="space-y-2 rounded-xl border border-gray-200 dark:border-gray-700 p-3">
            <p className="text-xs text-gray-500 dark:text-gray-400">A new version for the same dates. This one is kept.</p>
            <ToneChips value={tone} onChange={setTone} />
            <textarea
              value={note}
              maxLength={1000}
              rows={2}
              onChange={(e) => setNote(e.target.value)}
              aria-label="Note for the new version"
              placeholder="Anything it should know? (optional)"
              className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white/80 dark:bg-gray-800/80 px-3 py-2 text-sm text-gray-900 dark:text-gray-100"
            />
            <button
              type="button"
              onClick={() => {
                setRegenOpen(false);
                onRegenerate(tone, note);
              }}
              className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
            >
              Write the new version
            </button>
          </div>
        )}
      </div>

      <div className={`${CARD} space-y-3`}>
        <SectionTitle icon={HeartPulse}>How you might feel</SectionTitle>
        <FeelingsChart curve={result.feelings.curve} lookback={forecast.lookback} />
        {result.feelings.summary && <p className="whitespace-pre-line text-sm text-gray-700 dark:text-gray-300">{result.feelings.summary}</p>}
      </div>

      <div className={`${CARD} space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <SectionTitle icon={CalendarDays}>Agenda</SectionTitle>
          {emptyCount > 0 && (
            <button type="button" className="text-xs text-gray-500 hover:text-gray-700 dark:text-gray-400" onClick={() => setShowEmpty((v) => !v)}>
              {showEmpty ? 'Hide empty' : `Show ${emptyCount} empty ${weekly ? 'weeks' : 'days'}`}
            </button>
          )}
        </div>
        {buckets.length === 0 && <p className="text-sm text-gray-500 dark:text-gray-400">Nothing planned, and no routines to expect.</p>}
        <div className="space-y-3">
          {buckets.map((b) => (
            <div key={b.key}>
              <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{b.label}</div>
              {b.items.length === 0 ? (
                <p className="text-xs text-gray-400">Nothing yet</p>
              ) : (
                <ul className="mt-1 space-y-1.5">
                  {b.items.map((item, i) => (
                    <AgendaItemRow key={`${item.kind}-${item.kind === 'event' ? item.event_id : i}`} item={item} weekly={weekly} />
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>

      {result.possibilities.length > 0 && (
        <div className={`${CARD} space-y-3`}>
          <SectionTitle icon={Compass}>What might happen</SectionTitle>
          <ul className="space-y-2">
            {result.possibilities.map((p, i) => (
              <li key={i}>
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-gray-900 dark:text-gray-100">
                  {p.title}
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${LIKELIHOOD_STYLE[p.likelihood] ?? LIKELIHOOD_STYLE.possible}`}>{p.likelihood}</span>
                </div>
                {p.detail && <p className="text-sm text-gray-600 dark:text-gray-400">{p.detail}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.mindful.length > 0 && (
        <div className={`${CARD} space-y-3`}>
          <SectionTitle icon={Lightbulb}>Be mindful of</SectionTitle>
          <ul className="space-y-2">
            {result.mindful.map((m, i) => (
              <li key={i}>
                <div className="text-sm font-medium text-gray-900 dark:text-gray-100">{m.title}</div>
                {m.detail && <p className="text-sm text-gray-600 dark:text-gray-400">{m.detail}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={`${CARD} space-y-3`}>
        <SectionTitle icon={Eye}>How did it go?</SectionTitle>
        <LookbackPanel forecast={forecast} started={started} onRun={onLookback} />
      </div>

      <p className="text-[11px] text-gray-400 dark:text-gray-500">
        A forecast from your own data{forecast.model ? ` by ${forecast.model}` : ''}, not a promise. It isn't medical advice.
      </p>
    </div>
  );
}
