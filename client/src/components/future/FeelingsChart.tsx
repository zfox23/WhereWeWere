/**
 * My Future — predicted mood and energy, and (after a look-back) what
 * actually happened.
 *
 * Mood (1–5) and energy (0–1) have different scales, so they are two small
 * charts sharing one x axis rather than one chart with two y axes. Forecast
 * is a solid blue line; actual a dashed orange one (dash + legend + table so
 * identity never rests on colour alone). Points the model left out (filled
 * from the user's usual days) are hollow. Hovering either chart shows the
 * bucket's values on both.
 */

import { useState, type PointerEvent } from 'react';
import type { FutureCurvePoint, FutureLookback } from '../../api/client';
import { moodWord } from './format';

const W = 600;
const H = 120;
const PAD = { left: 34, right: 10, top: 10, bottom: 20 };

const FORECAST_STROKE = 'stroke-[#257de0] dark:stroke-[#338ced]';
const FORECAST_FILL = 'fill-[#257de0] dark:fill-[#338ced]';
const ACTUAL_STROKE = 'stroke-[#f47230] dark:stroke-[#e76624]';
const ACTUAL_FILL = 'fill-[#f47230] dark:fill-[#e76624]';
const SURFACE_FILL = 'fill-white dark:fill-gray-900';
const SURFACE_STROKE = 'stroke-white dark:stroke-gray-900';

interface Metric {
  key: 'mood' | 'energy';
  title: string;
  min: number;
  max: number;
  ticks: { value: number; label: string }[];
  format: (v: number) => string;
}

const METRICS: Metric[] = [
  {
    key: 'mood',
    title: 'Mood',
    min: 1,
    max: 5,
    ticks: [
      { value: 1, label: '1' },
      { value: 3, label: '3' },
      { value: 5, label: '5' },
    ],
    format: (v) => `${v.toFixed(1)} · ${moodWord(v)}`,
  },
  {
    key: 'energy',
    title: 'Energy',
    min: 0,
    max: 1,
    ticks: [
      { value: 0, label: 'calm' },
      { value: 0.5, label: 'usual' },
      { value: 1, label: 'busy' },
    ],
    format: (v) => `${Math.round(v * 100)}%`,
  },
];

function xAt(i: number, n: number): number {
  const plot = W - PAD.left - PAD.right;
  return n <= 1 ? PAD.left + plot / 2 : PAD.left + (i / (n - 1)) * plot;
}

function yAt(v: number, m: Metric): number {
  const plot = H - PAD.top - PAD.bottom;
  return PAD.top + (1 - (v - m.min) / (m.max - m.min)) * plot;
}

/** SVG path through the points, broken at gaps (null values). */
function linePath(values: (number | null)[], m: Metric): string {
  let d = '';
  let pen = false;
  values.forEach((v, i) => {
    if (v === null) {
      pen = false;
      return;
    }
    d += `${pen ? 'L' : 'M'}${xAt(i, values.length).toFixed(1)},${yAt(v, m).toFixed(1)}`;
    pen = true;
  });
  return d;
}

function shortLabel(label: string): string {
  return label.replace(/^Week of /, '');
}

export function FeelingsChart({ curve, lookback }: { curve: FutureCurvePoint[]; lookback?: FutureLookback | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const actualByKey = new Map((lookback?.curve ?? []).map((c) => [c.key, c]));
  const hasActual = actualByKey.size > 0;
  const n = curve.length;
  if (n === 0) return null;

  // Every few labels so they never collide (≈ 6 on the axis).
  const labelEvery = Math.max(1, Math.ceil(n / 6));

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.width) return;
    const vx = ((e.clientX - box.left) / box.width) * W;
    const plot = W - PAD.left - PAD.right;
    const i = n <= 1 ? 0 : Math.round(((vx - PAD.left) / plot) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };

  const hovered = hover !== null ? curve[hover] : null;
  const hoveredActual = hovered ? actualByKey.get(hovered.key) : undefined;
  const fx = hover !== null ? xAt(hover, n) / W : 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4 text-xs text-gray-600 dark:text-gray-300">
        <span className="flex items-center gap-1.5">
          <svg width="18" height="8" aria-hidden="true">
            <line x1="1" y1="4" x2="17" y2="4" strokeWidth="2" strokeLinecap="round" className={FORECAST_STROKE} />
          </svg>
          Forecast
        </span>
        {hasActual && (
          <span className="flex items-center gap-1.5">
            <svg width="18" height="8" aria-hidden="true">
              <line x1="1" y1="4" x2="17" y2="4" strokeWidth="2" strokeDasharray="4 3" strokeLinecap="round" className={ACTUAL_STROKE} />
            </svg>
            Actual
          </span>
        )}
        <span className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
          <svg width="10" height="10" aria-hidden="true">
            <circle cx="5" cy="5" r="3.5" strokeWidth="1.5" className={`${FORECAST_STROKE} ${SURFACE_FILL}`} />
          </svg>
          from your usual days
        </span>
      </div>

      <div className="relative" onPointerLeave={() => setHover(null)}>
        {METRICS.map((m) => {
          const forecast = curve.map((p) => p[m.key]);
          const actual = curve.map((p) => actualByKey.get(p.key)?.[m.key] ?? null);
          return (
            <div key={m.key}>
              <div className="text-xs font-medium text-gray-700 dark:text-gray-200">
                {m.title} <span className="font-normal text-gray-500 dark:text-gray-400">{m.key === 'mood' ? '(1 awful – 5 great)' : '(busyness vs your usual day)'}</span>
              </div>
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="w-full h-auto touch-none select-none"
                role="img"
                aria-label={`${m.title} forecast${hasActual ? ' and actual' : ''}`}
                onPointerMove={onMove}
                onPointerDown={onMove}
              >
                {m.ticks.map((t) => (
                  <g key={t.value}>
                    <line
                      x1={PAD.left}
                      x2={W - PAD.right}
                      y1={yAt(t.value, m)}
                      y2={yAt(t.value, m)}
                      className="stroke-gray-200 dark:stroke-gray-700"
                      strokeWidth="1"
                    />
                    <text x={PAD.left - 6} y={yAt(t.value, m) + 3.5} textAnchor="end" className="fill-gray-500 dark:fill-gray-400 text-[10px]">
                      {t.label}
                    </text>
                  </g>
                ))}
                {curve.map((p, i) =>
                  i % labelEvery === 0 || i === n - 1 ? (
                    <text key={p.key} x={xAt(i, n)} y={H - 5} textAnchor="middle" className="fill-gray-500 dark:fill-gray-400 text-[10px]">
                      {i % labelEvery === 0 ? shortLabel(p.label) : ''}
                    </text>
                  ) : null,
                )}
                {hover !== null && (
                  <line x1={xAt(hover, n)} x2={xAt(hover, n)} y1={PAD.top} y2={H - PAD.bottom} className="stroke-gray-400 dark:stroke-gray-500" strokeWidth="1" />
                )}
                <path d={linePath(forecast, m)} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" className={FORECAST_STROKE} />
                {hasActual && (
                  <path d={linePath(actual, m)} fill="none" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" className={ACTUAL_STROKE} />
                )}
                {forecast.map((v, i) =>
                  v === null || (n > 14 && hover !== i && !curve[i].estimated) ? null : (
                    <circle
                      key={`f${i}`}
                      cx={xAt(i, n)}
                      cy={yAt(v, m)}
                      r={hover === i ? 4.5 : 3.5}
                      strokeWidth={curve[i].estimated ? 1.5 : 2}
                      className={curve[i].estimated ? `${FORECAST_STROKE} ${SURFACE_FILL}` : `${FORECAST_FILL} ${SURFACE_STROKE}`}
                    />
                  ),
                )}
                {hasActual &&
                  actual.map((v, i) =>
                    v === null ? null : (
                      <circle key={`a${i}`} cx={xAt(i, n)} cy={yAt(v, m)} r={hover === i ? 4.5 : 3.5} strokeWidth="2" className={`${ACTUAL_FILL} ${SURFACE_STROKE}`} />
                    ),
                  )}
              </svg>
            </div>
          );
        })}

        {hovered && (
          <div
            className="pointer-events-none absolute top-6 z-10 w-max max-w-[15rem] rounded-lg border border-gray-200/70 dark:border-gray-700/70 bg-white/95 dark:bg-gray-900/95 backdrop-blur px-2.5 py-1.5 text-[11px] shadow-sm text-gray-600 dark:text-gray-300"
            style={fx > 0.6 ? { right: `calc(${(1 - fx) * 100}% + 10px)` } : { left: `calc(${fx * 100}% + 10px)` }}
          >
            <div className="font-medium text-gray-800 dark:text-gray-100">{hovered.label}</div>
            {METRICS.map((m) => {
              const f = hovered[m.key];
              const a = hoveredActual?.[m.key] ?? null;
              return (
                <div key={m.key}>
                  {m.title}: {f === null ? '—' : m.format(f)}
                  {hasActual && <> → {a === null ? 'no data' : m.format(a)}</>}
                </div>
              );
            })}
            {hovered.note && <div className="mt-0.5 italic">{hovered.note}</div>}
            {hovered.estimated && <div className="mt-0.5 text-gray-500 dark:text-gray-400">Filled in from your usual days</div>}
          </div>
        )}
      </div>

      <details className="text-xs text-gray-600 dark:text-gray-300">
        <summary className="cursor-pointer text-gray-500 dark:text-gray-400">Show as a table</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-gray-500 dark:text-gray-400">
            <tr>
              <th className="py-1 pr-2 font-medium">When</th>
              <th className="py-1 pr-2 font-medium">Mood</th>
              <th className="py-1 pr-2 font-medium">Energy</th>
              {hasActual && <th className="py-1 pr-2 font-medium">Actual mood</th>}
              {hasActual && <th className="py-1 font-medium">Actual energy</th>}
            </tr>
          </thead>
          <tbody>
            {curve.map((p) => {
              const a = actualByKey.get(p.key);
              return (
                <tr key={p.key} className="border-t border-gray-100 dark:border-gray-800">
                  <td className="py-1 pr-2">{p.label}</td>
                  <td className="py-1 pr-2">{p.mood === null ? '—' : METRICS[0].format(p.mood)}</td>
                  <td className="py-1 pr-2">{p.energy === null ? '—' : METRICS[1].format(p.energy)}</td>
                  {hasActual && <td className="py-1 pr-2">{a?.mood == null ? '—' : METRICS[0].format(a.mood)}</td>}
                  {hasActual && <td className="py-1">{a?.energy == null ? '—' : METRICS[1].format(a.energy)}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </details>
    </div>
  );
}
