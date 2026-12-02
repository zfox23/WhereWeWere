/**
 * Day-by-day charts for the Health profile tab: bars (steps), ranges (heart
 * rate low-high with the average marked) and lines (weight, SpO2). Days
 * without a value leave a gap.
 */

import { niceScale } from '../../../client/src/components/charts/TimeSeriesChart';

export interface DailyValue {
  date: string;
  value: number | null;
  low?: number | null;
  high?: number | null;
}

const W = 600;
const H = 160;
const PAD = { left: 44, right: 10, top: 10, bottom: 22 };

/** Every date from `from` to `to`, inclusive. */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (d <= end && out.length < 5000) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function shortDate(date: string, withYear: boolean): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: '2-digit' } : {}),
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

function compact(v: number): string {
  if (v >= 10_000) return `${Math.round(v / 1000)}k`;
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.round(v * 10) / 10);
}

export function DailyChart({
  dates,
  values,
  kind,
  color,
  label,
  format,
  zeroBased = false,
}: {
  dates: string[];
  values: DailyValue[];
  kind: 'bars' | 'range' | 'line';
  color: string;
  label: string;
  format: (v: number) => string;
  zeroBased?: boolean;
}) {
  const byDate = new Map(values.map((v) => [v.date, v]));
  const n = Math.max(1, dates.length);
  const slot = (W - PAD.left - PAD.right) / n;
  const cx = (i: number) => PAD.left + slot * (i + 0.5);

  const all = values.flatMap((v) => [v.value, v.low, v.high]).filter((v): v is number => v != null && Number.isFinite(v));
  let scale: { min: number; max: number; ticks: number[] };
  if (zeroBased) {
    const top = Math.max(1, ...all);
    const magnitude = 10 ** Math.floor(Math.log10(top));
    const max = Math.ceil(top / magnitude) * magnitude;
    scale = { min: 0, max, ticks: [0, max / 2, max] };
  } else {
    scale = niceScale(all, 4);
  }
  const y = (v: number) => PAD.top + (1 - (v - scale.min) / (scale.max - scale.min || 1)) * (H - PAD.top - PAD.bottom);

  const withYear = dates.length > 0 && dates[0].slice(0, 4) !== dates[dates.length - 1].slice(0, 4);
  const labelIdx = n <= 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1];

  const linePath = () => {
    let d = '';
    let open = false;
    dates.forEach((date, i) => {
      const v = byDate.get(date)?.value;
      if (v == null) { open = false; return; }
      d += `${open ? 'L' : 'M'}${cx(i).toFixed(1)},${y(v).toFixed(1)} `;
      open = true;
    });
    return d.trim();
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={label}>
      {scale.ticks.map((v) => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="stroke-gray-200 dark:stroke-gray-700" strokeWidth={1} />
          <text x={PAD.left - 6} y={y(v)} dy="0.32em" textAnchor="end" className="fill-gray-400 dark:fill-gray-500" fontSize={11}>
            {compact(v)}
          </text>
        </g>
      ))}
      {labelIdx.map((i, k) => (
        <text key={k} x={cx(i)} y={H - 6} textAnchor={k === 0 && n > 1 ? 'start' : k === labelIdx.length - 1 && n > 1 ? 'end' : 'middle'} className="fill-gray-400 dark:fill-gray-500" fontSize={11}>
          {dates[i] ? shortDate(dates[i], withYear) : ''}
        </text>
      ))}

      {kind === 'bars' && dates.map((date, i) => {
        const v = byDate.get(date)?.value;
        if (v == null || v <= 0) return null;
        const w = Math.max(1, slot * 0.7);
        return (
          <rect key={date} x={cx(i) - w / 2} y={y(v)} width={w} height={Math.max(0.5, y(scale.min) - y(v))} rx={Math.min(2, w / 2)} fill={color}>
            <title>{`${shortDate(date, true)}: ${format(v)}`}</title>
          </rect>
        );
      })}

      {kind === 'range' && dates.map((date, i) => {
        const d = byDate.get(date);
        if (!d || d.value == null) return null;
        const low = d.low ?? d.value;
        const high = d.high ?? d.value;
        return (
          <g key={date}>
            <line x1={cx(i)} x2={cx(i)} y1={y(low)} y2={y(high)} stroke={color} strokeOpacity={0.35} strokeWidth={Math.max(1.5, Math.min(8, slot * 0.6))} strokeLinecap="round" />
            <circle cx={cx(i)} cy={y(d.value)} r={Math.max(1.5, Math.min(3.5, slot * 0.35))} fill={color}>
              <title>{`${shortDate(date, true)}: avg ${format(d.value)} (${format(low)}–${format(high)})`}</title>
            </circle>
          </g>
        );
      })}

      {kind === 'line' && (
        <>
          <path d={linePath()} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {dates.map((date, i) => {
            const v = byDate.get(date)?.value;
            if (v == null) return null;
            return (
              <circle key={date} cx={cx(i)} cy={y(v)} r={2.5} fill={color}>
                <title>{`${shortDate(date, true)}: ${format(v)}`}</title>
              </circle>
            );
          })}
        </>
      )}
    </svg>
  );
}
