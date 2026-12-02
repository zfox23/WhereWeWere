/**
 * The night in detail on the sleep entry page: Sleep as Android's stages
 * (from Health Connect, when it tracked with the watch) as a hypnogram with
 * minutes per stage, and the watch's heart rate through the night (from the
 * health plugin). Renders nothing when neither is available.
 */

import { useEffect, useState } from 'react';
import { Activity, HeartPulse } from 'lucide-react';
import { TimeSeriesChart } from '../../../client/src/components/charts/TimeSeriesChart';
import { normalizeTimezoneForDisplay } from '../../../client/src/utils/checkin';
import { sleepEntries, type SleepNight as SleepNightData } from './api';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-3';

/** Hypnogram rows, top to bottom. */
const ROWS: { key: string; label: string; color: string; stages: string[] }[] = [
  { key: 'awake', label: 'Awake', color: '#f59e0b', stages: ['awake', 'awake_in_bed', 'out_of_bed'] },
  { key: 'rem', label: 'REM', color: '#38bdf8', stages: ['rem'] },
  { key: 'light', label: 'Light', color: '#818cf8', stages: ['light', 'sleeping', 'unknown'] },
  { key: 'deep', label: 'Deep', color: '#4338ca', stages: ['deep'] },
];

function formatMinutes(total: number): string {
  const minutes = Math.round(total);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function clock(ms: number, timezone: string): string {
  const zone = normalizeTimezoneForDisplay(timezone) ?? undefined;
  try {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', ...(zone ? { timeZone: zone } : {}) }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleTimeString();
  }
}

function Hypnogram({ night, timezone }: { night: NonNullable<SleepNightData['session']>; timezone: string }) {
  const W = 600;
  const rowH = 22;
  const PAD = { left: 48, right: 10, top: 4, bottom: 22 };
  const H = PAD.top + ROWS.length * rowH + PAD.bottom;
  const start = Date.parse(night.started_at);
  const end = Date.parse(night.ended_at);
  const span = Math.max(1, end - start);
  const x = (t: number) => PAD.left + ((Math.min(Math.max(t, start), end) - start) / span) * (W - PAD.left - PAD.right);
  const rowOf = (stage: string) => Math.max(0, ROWS.findIndex((r) => r.stages.includes(stage)));
  const ticks = [0, 1, 2, 3, 4].map((i) => start + (span * i) / 4);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Sleep stages">
      {ROWS.map((row, i) => (
        <text key={row.key} x={PAD.left - 6} y={PAD.top + i * rowH + rowH / 2} dy="0.32em" textAnchor="end" className="fill-gray-500 dark:fill-gray-400" fontSize={11}>
          {row.label}
        </text>
      ))}
      {night.stages.map((s, i) => {
        const row = rowOf(s.stage);
        const x1 = x(Date.parse(s.start_time));
        const x2 = x(Date.parse(s.end_time));
        return (
          <rect key={i} x={x1} y={PAD.top + row * rowH + 3} width={Math.max(1, x2 - x1)} height={rowH - 6} rx={3} fill={ROWS[row].color}>
            <title>{`${ROWS[row].label}: ${clock(Date.parse(s.start_time), timezone)}–${clock(Date.parse(s.end_time), timezone)}`}</title>
          </rect>
        );
      })}
      {ticks.map((t, i) => (
        <text key={i} x={x(t)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'} className="fill-gray-400 dark:fill-gray-500" fontSize={11}>
          {clock(t, timezone)}
        </text>
      ))}
    </svg>
  );
}

export function SleepNight({ id, timezone, startedAt, endedAt }: { id: string; timezone: string; startedAt: string; endedAt: string | null }) {
  const [night, setNight] = useState<SleepNightData | null>(null);

  useEffect(() => {
    if (!endedAt) return;
    sleepEntries.night(id).then(setNight).catch(() => setNight(null));
  }, [id, endedAt]);

  if (!night || !endedAt) return null;
  const session = night.session && night.session.stages.length > 0 ? night.session : null;
  if (!session && night.heart_rate.length === 0) return null;

  return (
    <>
      {session && (
        <div className={CARD}>
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2">
            <Activity size={16} className="text-indigo-500" /> Sleep stages
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['deep', 'light', 'rem', 'awake'] as const).map((key) => {
              const row = ROWS.find((r) => r.key === key)!;
              const minutes = key === 'light' ? session.summary.light + session.summary.other : session.summary[key];
              return (
                <div key={key} className="rounded-xl bg-gray-50 dark:bg-gray-800/60 px-3 py-2">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: row.color }} /> {row.label}
                  </div>
                  <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">{formatMinutes(minutes)}</div>
                </div>
              );
            })}
          </div>
          <Hypnogram night={session} timezone={timezone} />
          <p className="text-xs text-gray-400 dark:text-gray-500">From Sleep as Android via Health Connect.</p>
        </div>
      )}

      {night.heart_rate.length > 0 && (
        <div className={CARD}>
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2">
            <HeartPulse size={16} className="text-red-500" /> Heart rate
          </h2>
          <TimeSeriesChart
            points={night.heart_rate.map((p) => ({ at: p.at, value: p.avg, min: p.min, max: p.max }))}
            from={startedAt}
            to={endedAt}
            timezone={timezone}
            color="#ef4444"
            unit="bpm"
            label="Heart rate during the night"
          />
          <p className="text-xs text-gray-400 dark:text-gray-500">
            Lowest {Math.round(Math.min(...night.heart_rate.map((p) => p.avg)))} bpm · average{' '}
            {Math.round(night.heart_rate.reduce((s, p) => s + p.avg, 0) / night.heart_rate.length)} bpm
          </p>
        </div>
      )}
    </>
  );
}
