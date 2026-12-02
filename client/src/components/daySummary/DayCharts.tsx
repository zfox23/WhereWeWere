import type { DaySummaryChart } from 'wwp-shared';
import { MINUTES_PER_DAY, clampToDay, formatClock, hourLabel, minutesIntoDay } from './dayMath';

const W = 600;
const H = 150;
const PAD = { left: 64, right: 12, top: 10, bottom: 22 };

/** A value across the day's clock (e.g. mood through the day). */
function LineChart({ chart, date, color }: { chart: Extract<DaySummaryChart, { kind: 'line' }>; date: string; color: string }) {
  const x = (minutes: number) => PAD.left + (clampToDay(minutes) / MINUTES_PER_DAY) * (W - PAD.left - PAD.right);
  const span = chart.max - chart.min || 1;
  const y = (v: number) => PAD.top + (1 - (v - chart.min) / span) * (H - PAD.top - PAD.bottom);
  const pts = chart.points
    .map((p) => ({ ...p, m: minutesIntoDay(p.at, p.timezone, date) }))
    .filter((p) => p.m >= 0 && p.m <= MINUTES_PER_DAY)
    .sort((a, b) => a.m - b.m);
  const levels = chart.ticks ?? Array.from({ length: Math.floor(span) + 1 }, (_, i) => chart.min + i);
  const dots = chart.dots !== false;
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.m).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={chart.title}>
      {levels.map((v) => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="stroke-gray-200 dark:stroke-gray-700" strokeWidth={1} />
          <text x={PAD.left - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-gray-400 dark:fill-gray-500" fontSize={11}>
            {chart.valueLabels?.[String(v)] ?? v}
          </text>
        </g>
      ))}
      {[0, 6, 12, 18, 24].map((h) => (
        <text key={h} x={x(h * 60)} y={H - 6} textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'} className="fill-gray-400 dark:fill-gray-500" fontSize={11}>
          {hourLabel(h)}
        </text>
      ))}
      {pts.length > 1 && (
        <path d={line} fill="none" stroke={color} strokeWidth={dots ? 2.5 : 1.75} strokeLinejoin="round" strokeLinecap="round">
          {!dots && <title>{chart.title}</title>}
        </path>
      )}
      {pts.length === 1 && !dots && <circle cx={x(pts[0].m)} cy={y(pts[0].value)} r={2.5} fill={color} />}
      {dots && pts.map((p, i) => (
        <circle key={i} cx={x(p.m)} cy={y(p.value)} r={4.5} fill={color} className="stroke-white dark:stroke-gray-900" strokeWidth={2}>
          <title>{`${formatClock(p.at, p.timezone)} · ${chart.valueLabels?.[String(p.value)] ?? p.value}`}</title>
        </circle>
      ))}
    </svg>
  );
}

/** Ranked horizontal bars (e.g. top artists). */
function BarsChart({ chart, color }: { chart: Extract<DaySummaryChart, { kind: 'bars' }>; color: string }) {
  const max = Math.max(...chart.bars.map((b) => b.value), 1);
  return (
    <ul className="space-y-1.5">
      {chart.bars.map((b) => (
        <li key={b.label} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-2 text-xs">
          <span className="truncate text-gray-700 dark:text-gray-200" title={b.label}>{b.label}</span>
          <span className="h-2.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
            <span className="block h-full rounded-full" style={{ width: `${(b.value / max) * 100}%`, backgroundColor: color }} />
          </span>
          <span className="tabular-nums text-gray-500 dark:text-gray-400">{b.display}</span>
        </li>
      ))}
    </ul>
  );
}

export function DayChart({ chart, date, color }: { chart: DaySummaryChart; date: string; color: string }) {
  return (
    <figure className="space-y-2">
      <figcaption className="text-xs font-medium text-gray-500 dark:text-gray-400">{chart.title}</figcaption>
      {chart.kind === 'line' ? <LineChart chart={chart} date={date} color={color} /> : <BarsChart chart={chart} color={color} />}
    </figure>
  );
}
