/**
 * The night in detail on the sleep entry page: sleep stages from Health
 * Connect (Samsung Health's hypnogram from the watch, or Sleep as Android's)
 * with minutes per stage, and the watch's heart rate through the night (from
 * the health plugin), on one shared time axis. Hovering or sliding a finger
 * over either chart shows that moment on both. Renders nothing when neither
 * is available.
 */

import { useEffect, useState } from 'react';
import { Activity, HeartPulse } from 'lucide-react';
import { scrubHandlers } from '../../../client/src/components/charts/scrub';
import {
  POPUP_CLASS,
  TIME_CHART_PAD,
  TimeSeriesChart,
  clock,
  popupSide,
  timeAtPointer,
} from '../../../client/src/components/charts/TimeSeriesChart';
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

/** Health Connect source packages, as people know them. */
const SOURCE_NAMES: Record<string, string> = {
  'com.sec.android.app.shealth': 'Samsung Health',
  'com.urbandroid.sleep': 'Sleep as Android',
  'com.google.android.apps.fitness': 'Google Fit',
  'com.fitbit.FitbitMobile': 'Fitbit',
};

/** The stage at a moment, if any (gaps between split sessions have none). */
export function stageAt(stages: NonNullable<SleepNightData['session']>['stages'], t: number) {
  return stages.find((s) => Date.parse(s.start_time) <= t && t < Date.parse(s.end_time)) ?? null;
}

function Hypnogram({ night, timezone, from, to, cursor, onCursorChange }: {
  night: NonNullable<SleepNightData['session']>;
  timezone: string;
  from: string;
  to: string;
  cursor: number | null;
  onCursorChange: (t: number | null) => void;
}) {
  const W = 600;
  const rowH = 22;
  // Same left / right as the heart rate chart, so the two line up.
  const PAD = { left: TIME_CHART_PAD.left, right: TIME_CHART_PAD.right, top: 4, bottom: 22 };
  const H = PAD.top + ROWS.length * rowH + PAD.bottom;
  const start = Date.parse(from);
  const end = Date.parse(to);
  const span = Math.max(1, end - start);
  const x = (t: number) => PAD.left + ((Math.min(Math.max(t, start), end) - start) / span) * (W - PAD.left - PAD.right);
  const rowOf = (stage: string) => Math.max(0, ROWS.findIndex((r) => r.stages.includes(stage)));
  const ticks = [0, 1, 2, 3, 4].map((i) => start + (span * i) / 4);

  const at = cursor != null && cursor >= start && cursor <= end ? cursor : null;
  const current = at == null ? null : stageAt(night.stages, at);
  const currentRow = current ? ROWS[rowOf(current.stage)] : null;
  const scrub = scrubHandlers<SVGSVGElement, number>((e) => timeAtPointer(e, start, end, W), onCursorChange);

  return (
    <div className="relative select-none">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto"
        role="img"
        aria-label="Sleep stages"
        onPointerDown={scrub.onPointerDown}
        onPointerMove={scrub.onPointerMove}
        onPointerLeave={scrub.onPointerLeave}
        onPointerUp={scrub.onPointerUp}
        onPointerCancel={scrub.onPointerCancel}
        style={{ ...scrub.style, cursor: 'crosshair' }}
      >
        {ROWS.map((row, i) => (
          <text key={row.key} x={PAD.left - 6} y={PAD.top + i * rowH + rowH / 2} dy="0.32em" textAnchor="end" className="fill-gray-500 dark:fill-gray-400" fontSize={11}>
            {row.label}
          </text>
        ))}
        {night.stages.map((s, i) => {
          const row = rowOf(s.stage);
          const x1 = x(Date.parse(s.start_time));
          const x2 = x(Date.parse(s.end_time));
          const active = s === current;
          return (
            <rect
              key={i}
              x={x1}
              y={PAD.top + row * rowH + 3}
              width={Math.max(1, x2 - x1)}
              height={rowH - 6}
              rx={3}
              fill={ROWS[row].color}
              fillOpacity={current && !active ? 0.55 : 1}
            />
          );
        })}
        {ticks.map((t, i) => (
          <text key={i} x={x(t)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'} className="fill-gray-400 dark:fill-gray-500" fontSize={11}>
            {clock(t, timezone)}
          </text>
        ))}
        {at != null && (
          <line pointerEvents="none" x1={x(at)} x2={x(at)} y1={PAD.top} y2={H - PAD.bottom} className="stroke-gray-500 dark:stroke-gray-400" strokeDasharray="3 3" />
        )}
      </svg>
      {at != null && (
        <div role="status" className={POPUP_CLASS} style={popupSide(x(at) / W)}>
          <div className="font-semibold text-gray-800 dark:text-gray-100">{clock(at, timezone)}</div>
          {current && currentRow ? (
            <>
              <div className="flex items-center gap-1.5 text-gray-800 dark:text-gray-100">
                <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: currentRow.color }} aria-hidden />
                {currentRow.label}
              </div>
              <div className="tabular-nums">
                {clock(Date.parse(current.start_time), timezone)}–{clock(Date.parse(current.end_time), timezone)} ·{' '}
                {formatMinutes((Date.parse(current.end_time) - Date.parse(current.start_time)) / 60000)}
              </div>
            </>
          ) : (
            <div>No stage data</div>
          )}
        </div>
      )}
    </div>
  );
}

export function SleepNight({ id, timezone, startedAt, endedAt }: { id: string; timezone: string; startedAt: string; endedAt: string | null }) {
  const [night, setNight] = useState<SleepNightData | null>(null);
  // The moment under the pointer, shared so both charts show it.
  const [cursor, setCursor] = useState<number | null>(null);

  useEffect(() => {
    if (!endedAt) return;
    sleepEntries.night(id).then(setNight).catch(() => setNight(null));
  }, [id, endedAt]);

  if (!night || !endedAt) return null;
  const session = night.session && night.session.stages.length > 0 ? night.session : null;
  if (!session && night.heart_rate.length === 0) return null;
  const from = night.from ?? startedAt;
  const to = night.to ?? endedAt;
  const sourceName = session?.source ? SOURCE_NAMES[session.source] ?? session.source : 'another app';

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
          <Hypnogram night={session} timezone={timezone} from={from} to={to} cursor={cursor} onCursorChange={setCursor} />
          <p className="text-xs text-gray-400 dark:text-gray-500">From {sourceName} via Health Connect.</p>
        </div>
      )}

      {night.heart_rate.length > 0 && (
        <div className={CARD}>
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2">
            <HeartPulse size={16} className="text-red-500" /> Heart rate
          </h2>
          <TimeSeriesChart
            points={night.heart_rate.map((p) => ({ at: p.at, value: p.avg, min: p.min, max: p.max }))}
            from={from}
            to={to}
            timezone={timezone}
            color="#ef4444"
            unit="bpm"
            label="Heart rate during the night"
            cursor={cursor}
            onCursorChange={setCursor}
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
