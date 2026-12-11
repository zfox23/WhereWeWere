/**
 * TogetherTab — the Profile "Together" tab: for each person who shares
 * with you, how much time you spent together (from the location check-ins
 * and photo locations they share), where, and when.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartHandshake, Loader2, MapPin } from 'lucide-react';
import { sharing, type TogetherPerson, type TogetherSpan, type TogetherSummary } from '../api/client';
import { OwnerDot } from './OwnerDot';
import { personColor, personName } from './people';

const DAY_MS = 86_400_000;
const PERIODS = [
  { id: '30d', label: '30 days', days: 30 },
  { id: '90d', label: '90 days', days: 90 },
  { id: '1y', label: '1 year', days: 365 },
  { id: '4y', label: '4 years', days: 4 * 365 },
] as const;
type PeriodId = (typeof PERIODS)[number]['id'];

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-5 space-y-4';
const LABEL = 'text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400';
const MONTH = new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit', timeZone: 'UTC' });
const WHEN = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** "3 h 20 min", "45 min", "12 h". */
export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h >= 10 || m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

function dayLink(span: TogetherSpan): string {
  const d = new Date(span.start);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `/?from=${date}&to=${date}`;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <div className={LABEL}>{label}</div>
      <div className="text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-100">{value}</div>
      {hint && <div className="truncate text-xs text-gray-500 dark:text-gray-400">{hint}</div>}
    </div>
  );
}

/** Hours together per month: one bar per month in the period, in their colour. */
function MonthBars({ person, from, to }: { person: TogetherPerson; from: number; to: number }) {
  const months = useMemo(() => {
    const byMonth = new Map(person.by_month.map((m) => [m.month, m.ms]));
    const out: { month: string; ms: number; label: string }[] = [];
    const d = new Date(from);
    const cursor = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    while (cursor.getTime() <= to) {
      const key = cursor.toISOString().slice(0, 7);
      out.push({ month: key, ms: byMonth.get(key) ?? 0, label: MONTH.format(cursor) });
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return out;
  }, [person.by_month, from, to]);
  const max = Math.max(...months.map((m) => m.ms), 1);
  const [hover, setHover] = useState<number | null>(null);
  if (months.length < 2) return null;
  const color = personColor(person.owner.id);
  return (
    <figure className="space-y-1">
      <figcaption className={LABEL}>Hours together each month</figcaption>
      <div className="relative">
        <div className="flex h-24 items-end gap-[2px] border-b border-gray-200 dark:border-gray-700" role="list">
          {months.map((m, i) => (
            <div
              key={m.month}
              role="listitem"
              aria-label={`${m.label}: ${formatDuration(m.ms)}`}
              className="relative flex h-full flex-1 items-end"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover((h) => (h === i ? null : h))}
            >
              <div
                className="w-full rounded-t-[4px] transition-opacity"
                style={{ height: `${m.ms > 0 ? Math.max(2, (m.ms / max) * 100) : 0}%`, backgroundColor: color, opacity: hover === null || hover === i ? 1 : 0.55 }}
              />
            </div>
          ))}
        </div>
        {hover !== null && (
          <div
            className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-gray-900 px-2 py-1 text-xs text-white shadow dark:bg-gray-100 dark:text-gray-900"
            style={{ left: `${((hover + 0.5) / months.length) * 100}%` }}
          >
            {months[hover].label}: {formatDuration(months[hover].ms)}
          </div>
        )}
      </div>
      <div className="flex justify-between text-[11px] text-gray-400 dark:text-gray-500 tabular-nums">
        <span>{months[0].label}</span>
        <span>{months[months.length - 1].label}</span>
      </div>
    </figure>
  );
}

function PersonCard({ person, from, to }: { person: TogetherPerson; from: number; to: number }) {
  const name = personName(person.owner);
  return (
    <section className={CARD} aria-label={`Time with ${name}`}>
      <div className="flex items-center gap-2">
        <OwnerDot person={person.owner} size={26} />
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">{name}</h2>
      </div>
      {!person.comparable ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {name} doesn't share location check-ins, photos or location history with you, so there's nothing to compare.
          Linking {name} to their face in Settings &gt; Sharing lets photos of you together count.
        </p>
      ) : person.span_count === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          No time together found in this period. Together means within about 250 m of each other, about the same time,
          from your location check-ins and photos and what {name} shares, or a photo of you together (with their face
          linked in Settings &gt; Sharing).
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Stat label="Together" value={formatDuration(person.total_ms)} />
            <Stat label="Days" value={String(person.day_count)} />
            <Stat label="Times" value={String(person.span_count)} />
            {person.longest && (
              <Stat
                label="Longest"
                value={formatDuration(person.longest.end - person.longest.start)}
                hint={person.longest.place ?? new Date(person.longest.start).toLocaleDateString()}
              />
            )}
          </div>
          <MonthBars person={person} from={from} to={to} />
          {person.places.length > 0 && (
            <div className="space-y-1.5">
              <h3 className={LABEL}>Places</h3>
              <ul className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
                {person.places.map((p) => (
                  <li key={p.name} className="flex items-center gap-2 py-1.5">
                    <MapPin size={14} className="shrink-0 text-gray-400" />
                    <span className="flex-1 truncate text-gray-800 dark:text-gray-200">{p.name}</span>
                    <span className="tabular-nums text-gray-500 dark:text-gray-400">
                      {p.count}× · {formatDuration(p.total_ms)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="space-y-1.5">
            <h3 className={LABEL}>Recently</h3>
            <ul className="space-y-1 text-sm">
              {person.recent.map((s) => (
                <li key={s.start}>
                  <Link to={dayLink(s)} className="flex flex-wrap gap-x-2 hover:text-primary-600 dark:hover:text-primary-400">
                    <span className="text-gray-800 dark:text-gray-200">{WHEN.format(s.start)}</span>
                    <span className="text-gray-500 dark:text-gray-400">
                      {formatDuration(s.end - s.start)}
                      {s.place ? ` · ${s.place}` : ''}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}

export function TogetherTab() {
  const [period, setPeriod] = useState<PeriodId>('1y');
  const [data, setData] = useState<TogetherSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const days = PERIODS.find((p) => p.id === period)!.days;
    const to = Date.now();
    setData(null);
    setError(null);
    sharing
      .together(to - days * DAY_MS, to)
      .then((d) => live && setData(d))
      .catch((err) => live && setError(err instanceof Error ? err.message : 'Could not work out time together.'));
    return () => {
      live = false;
    };
  }, [period]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <HeartHandshake size={16} className="shrink-0" />
          Time you spent with people who share with you.
        </p>
        <div className="flex gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-800/60" role="group" aria-label="Period">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                period === p.id
                  ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-gray-100'
                  : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!data && !error && (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 size={16} className="animate-spin" /> Comparing where you both were…
        </div>
      )}
      {data && data.people.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Nobody shares with you yet. When someone does (Settings → Sharing), time together shows here.
        </p>
      )}
      {data?.people.map((p) => <PersonCard key={p.owner.id} person={p} from={data.from} to={data.to} />)}
    </div>
  );
}
