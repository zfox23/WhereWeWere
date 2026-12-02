/**
 * A value over a span of time (e.g. heart rate during a workout or a night):
 * the average as a line, with an optional min-max band behind it. Gaps in the
 * data (longer than `gapMinutes`) break the line instead of bridging it.
 */

import { normalizeTimezoneForDisplay } from '../../utils/checkin';

export interface TimeSeriesPoint {
  at: string;
  value: number;
  min?: number | null;
  max?: number | null;
}

const W = 600;
const PAD = { left: 40, right: 10, top: 10, bottom: 22 };

function clock(ms: number, timezone: string | null | undefined): string {
  const zone = normalizeTimezoneForDisplay(timezone) ?? undefined;
  try {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', ...(zone ? { timeZone: zone } : {}) }).format(new Date(ms));
  } catch {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
  }
}

/** Round gridlines around the data. */
export function niceScale(values: number[], minSpan = 20): { min: number; max: number; ticks: number[] } {
  if (values.length === 0) return { min: 0, max: minSpan, ticks: [0, minSpan] };
  const lo = Math.floor(Math.min(...values) / 10) * 10;
  const hi = Math.ceil(Math.max(...values) / 10) * 10;
  const min = Math.max(0, lo);
  const max = Math.max(hi, min + minSpan);
  const step = max - min > 120 ? 40 : max - min > 50 ? 20 : 10;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) ticks.push(v);
  return { min, max, ticks };
}

export function TimeSeriesChart({
  points,
  from,
  to,
  timezone,
  color,
  height = 150,
  gapMinutes = 20,
  unit,
  label,
}: {
  points: TimeSeriesPoint[];
  from: string;
  to: string;
  timezone?: string | null;
  color: string;
  height?: number;
  gapMinutes?: number;
  unit?: string;
  label: string;
}) {
  const start = Date.parse(from);
  const end = Date.parse(to);
  const span = Math.max(1, end - start);
  const sorted = points
    .map((p) => ({ ...p, t: Date.parse(p.at) }))
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.value))
    .sort((a, b) => a.t - b.t);
  const scale = niceScale(sorted.flatMap((p) => [p.value, p.min ?? p.value, p.max ?? p.value]));
  const x = (t: number) => PAD.left + ((Math.min(Math.max(t, start), end) - start) / span) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - scale.min) / (scale.max - scale.min || 1)) * (height - PAD.top - PAD.bottom);

  // Split into runs without long gaps.
  const runs: (typeof sorted)[] = [];
  for (const p of sorted) {
    const run = runs[runs.length - 1];
    if (run && p.t - run[run.length - 1].t <= gapMinutes * 60_000) run.push(p);
    else runs.push([p]);
  }
  const hasBand = sorted.some((p) => p.min != null && p.max != null && p.max !== p.min);

  const xTicks = 4;
  const labels = Array.from({ length: xTicks + 1 }, (_, i) => start + (span * i) / xTicks);

  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="w-full h-auto" role="img" aria-label={label}>
      {scale.ticks.map((v) => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="stroke-gray-200 dark:stroke-gray-700" strokeWidth={1} />
          <text x={PAD.left - 6} y={y(v)} dy="0.32em" textAnchor="end" className="fill-gray-400 dark:fill-gray-500" fontSize={11}>{v}</text>
        </g>
      ))}
      {labels.map((t, i) => (
        <text key={i} x={x(t)} y={height - 6} textAnchor={i === 0 ? 'start' : i === xTicks ? 'end' : 'middle'} className="fill-gray-400 dark:fill-gray-500" fontSize={11}>
          {clock(t, timezone)}
        </text>
      ))}
      {hasBand && runs.map((run, i) => {
        if (run.length < 2) return null;
        const top = run.map((p) => `${x(p.t).toFixed(1)},${y(p.max ?? p.value).toFixed(1)}`);
        const bottom = [...run].reverse().map((p) => `${x(p.t).toFixed(1)},${y(p.min ?? p.value).toFixed(1)}`);
        return <polygon key={`band-${i}`} points={[...top, ...bottom].join(' ')} fill={color} fillOpacity={0.15} />;
      })}
      {runs.map((run, i) =>
        run.length === 1 ? (
          <circle key={`dot-${i}`} cx={x(run[0].t)} cy={y(run[0].value)} r={2.5} fill={color} />
        ) : (
          <path
            key={`line-${i}`}
            d={run.map((p, j) => `${j === 0 ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')}
            fill="none"
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <title>{`${label}${unit ? ` (${unit})` : ''}`}</title>
          </path>
        ),
      )}
    </svg>
  );
}
