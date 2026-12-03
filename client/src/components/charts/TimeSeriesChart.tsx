/**
 * A value over a span of time (e.g. heart rate during a workout or a night):
 * the average as a line, with an optional min-max band behind it. Gaps in the
 * data (longer than `gapMinutes`) break the line instead of bridging it.
 *
 * Hovering (mouse) or pressing and sliding (finger, pen) shows the reading
 * at that moment, like the weather and wave charts. The moment can be shared
 * with other charts on the same time axis through `cursor` /
 * `onCursorChange`, so scrubbing one moves the guide on all of them.
 */

import { useState, type CSSProperties, type PointerEvent } from 'react';
import { normalizeTimezoneForDisplay } from '../../utils/checkin';
import { scrubHandlers } from './scrub';

export interface TimeSeriesPoint {
  at: string;
  value: number;
  min?: number | null;
  max?: number | null;
}

const W = 600;
/** Plot padding; charts meant to line up with this one use the same left / right. */
export const TIME_CHART_PAD = { left: 40, right: 10, top: 10, bottom: 22 };
const PAD = TIME_CHART_PAD;

export function clock(ms: number, timezone: string | null | undefined): string {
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

/**
 * The moment under a pointer on a chart `W` wide (in viewBox units) whose
 * plot runs from `PAD.left` to `W - PAD.right` over `start`..`end`; null off
 * the plot. The SVG scales with its box, so the box maps linearly.
 */
export function timeAtPointer(e: PointerEvent<Element>, start: number, end: number, width = W): number | null {
  const box = e.currentTarget.getBoundingClientRect();
  if (!box.width) return null;
  const vx = ((e.clientX - box.left) / box.width) * width;
  const plot = width - PAD.left - PAD.right;
  if (vx < PAD.left - 4 || vx > width - PAD.right + 4) return null;
  return start + Math.min(1, Math.max(0, (vx - PAD.left) / plot)) * (end - start);
}

/** Popup placement beside a guide at `fx` (0..1 across the chart), on the side with room. */
export function popupSide(fx: number): CSSProperties {
  return fx > 0.6 ? { right: `calc(${(1 - fx) * 100}% + 10px)` } : { left: `calc(${fx * 100}% + 10px)` };
}

export const POPUP_CLASS =
  'pointer-events-none absolute top-0 z-10 w-max max-w-[15rem] rounded-lg border border-gray-200/70 dark:border-gray-700/70 bg-white/95 dark:bg-gray-900/95 backdrop-blur px-2.5 py-1.5 text-[11px] shadow-sm text-gray-600 dark:text-gray-300';

/** A cursor shared between charts, or owned by one chart when not given. */
export function useChartCursor(cursor?: number | null, onCursorChange?: (t: number | null) => void) {
  const [own, setOwn] = useState<number | null>(null);
  return onCursorChange ? ([cursor ?? null, onCursorChange] as const) : ([own, setOwn] as const);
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
  cursor: cursorProp,
  onCursorChange,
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
  /** The moment shown (ms), when shared with other charts; pair with `onCursorChange`. */
  cursor?: number | null;
  onCursorChange?: (t: number | null) => void;
}) {
  const [cursor, setCursor] = useChartCursor(cursorProp, onCursorChange);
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

  // The reading nearest the cursor, unless it is across a gap.
  const at = cursor != null && cursor >= start && cursor <= end ? cursor : null;
  const nearest = at == null || sorted.length === 0
    ? null
    : sorted.reduce((best, p) => (Math.abs(p.t - at) < Math.abs(best.t - at) ? p : best));
  const reading = nearest && at != null && Math.abs(nearest.t - at) <= (gapMinutes * 60_000) / 2 ? nearest : null;
  const scrub = scrubHandlers<SVGSVGElement, number>((e) => timeAtPointer(e, start, end), setCursor);
  const round = (v: number) => Math.round(v).toLocaleString();

  return (
    <div className="relative select-none">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="w-full h-auto"
        role="img"
        aria-label={label}
        onPointerDown={scrub.onPointerDown}
        onPointerMove={scrub.onPointerMove}
        onPointerLeave={scrub.onPointerLeave}
        onPointerUp={scrub.onPointerUp}
        onPointerCancel={scrub.onPointerCancel}
        style={{ ...scrub.style, cursor: 'crosshair' }}
      >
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
            />
          ),
        )}
        {at != null && (
          <g pointerEvents="none" data-testid="chart-guide">
            <line x1={x(at)} x2={x(at)} y1={PAD.top} y2={height - PAD.bottom} className="stroke-gray-400 dark:stroke-gray-500" strokeDasharray="3 3" />
            {reading && (
              <circle cx={x(reading.t)} cy={y(reading.value)} r={4} fill={color} className="stroke-white dark:stroke-gray-900" strokeWidth={2} />
            )}
          </g>
        )}
      </svg>
      {at != null && (
        <div role="status" className={POPUP_CLASS} style={popupSide(x(at) / W)}>
          <div className="font-semibold text-gray-800 dark:text-gray-100">{clock(reading?.t ?? at, timezone)}</div>
          {reading ? (
            <>
              <div className="text-gray-800 dark:text-gray-100 tabular-nums">
                {round(reading.value)}{unit ? ` ${unit}` : ''}
              </div>
              {reading.min != null && reading.max != null && reading.max !== reading.min && (
                <div className="tabular-nums">Range {round(reading.min)}–{round(reading.max)}{unit ? ` ${unit}` : ''}</div>
              )}
            </>
          ) : (
            <div>No reading</div>
          )}
        </div>
      )}
    </div>
  );
}
