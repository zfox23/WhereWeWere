/**
 * Profile → Sleep: what the watch's sleep stages say about a period.
 *
 * - Cards: time in each stage (and its share of the night), sleep
 *   efficiency, awakenings, time to fall asleep.
 * - Charts: stages per night, deep and REM against the usual amount, the
 *   typical night (stage mix by time after falling asleep), and overnight
 *   heart rate. Hovering (mouse) or pressing and sliding (finger) shows a
 *   night's details, like the other charts.
 * - The nights with the most deep sleep and the most REM.
 *
 * Stage stats cover only nights with plausible stages (older nights have
 * none; phone-tracked ones are often nonsense, see implausibleReasons); a
 * note says how many, and lists the nights left out and why. Renders nothing when no night in the period has stages or
 * heart rate.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlarmClock, BedDouble, HeartPulse, Hourglass, Layers, TrendingUp } from 'lucide-react';
import { scrubHandlers } from '../../../client/src/components/charts/scrub';
import { POPUP_CLASS, niceScale, popupSide } from '../../../client/src/components/charts/TimeSeriesChart';
import { sleepStats, type SleepStageNight, type SleepStageStats as StageStats } from './api';
import { STAGE_COLOR, STAGE_ROWS, formatMinutes } from './stageColors';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-4';
const H3 = 'text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2 mb-3';
const HR_COLOR = '#ef4444';
const HR_AVG_COLOR = '#f97316';

type Staged = SleepStageNight & { metrics: NonNullable<SleepStageNight['metrics']> };

// ---- Dates -------------------------------------------------------------------

const DAY_MS = 86_400_000;
const dayNumber = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};
const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
const fmtDate = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
const longDate = (date: string) => fmtDate(date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

// ---- A column chart with scrubbing ---------------------------------------------

const W = 600;
const PAD = { left: 40, right: 10, top: 10, bottom: 22 };

interface Geometry {
  /** Centre x of column i. */
  x: (i: number) => number;
  /** Width of one column. */
  band: number;
  y: (v: number) => number;
  height: number;
}

/**
 * Columns (nights or slices of a night) left to right, with y gridlines.
 * `draw` paints the data; `popup(i)` describes column i when it is under the
 * pointer (null: nothing there, only its label shows).
 */
function ColumnChart({
  count,
  height = 160,
  yMax,
  yTicks,
  yFormat,
  xTicks,
  columnLabel,
  label,
  draw,
  popup,
}: {
  count: number;
  height?: number;
  yMax: number;
  yTicks: number[];
  yFormat: (v: number) => string;
  xTicks: { i: number; label: string }[];
  columnLabel: (i: number) => string;
  label: string;
  draw: (g: Geometry) => ReactNode;
  popup: (i: number) => ReactNode | null;
}) {
  const [active, setActive] = useState<number | null>(null);
  const plotW = W - PAD.left - PAD.right;
  const band = plotW / Math.max(1, count);
  const g: Geometry = {
    x: (i) => PAD.left + (i + 0.5) * band,
    band,
    y: (v) => PAD.top + (1 - v / (yMax || 1)) * (height - PAD.top - PAD.bottom),
    height,
  };
  const pick = (e: React.PointerEvent<SVGSVGElement>): number | null => {
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.width) return null;
    const vx = ((e.clientX - box.left) / box.width) * W;
    if (vx < PAD.left - 4 || vx > W - PAD.right + 4) return null;
    return Math.min(count - 1, Math.max(0, Math.floor((vx - PAD.left) / band)));
  };
  const scrub = scrubHandlers<SVGSVGElement, number>(pick, setActive);
  const content = active != null ? popup(active) : null;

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
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={g.y(v)} y2={g.y(v)} className="stroke-gray-200 dark:stroke-gray-700" strokeWidth={1} />
            <text x={PAD.left - 6} y={g.y(v)} dy="0.32em" textAnchor="end" className="fill-gray-400 dark:fill-gray-500" fontSize={11}>{yFormat(v)}</text>
          </g>
        ))}
        {xTicks.map((t, k) => (
          <text
            key={t.i}
            x={g.x(t.i)}
            y={height - 6}
            textAnchor={k === 0 && xTicks.length > 1 ? 'start' : k === xTicks.length - 1 && xTicks.length > 1 ? 'end' : 'middle'}
            className="fill-gray-400 dark:fill-gray-500"
            fontSize={11}
          >
            {t.label}
          </text>
        ))}
        {active != null && (
          <rect pointerEvents="none" x={g.x(active) - band / 2} y={PAD.top} width={band} height={height - PAD.top - PAD.bottom} className="fill-gray-400/15 dark:fill-gray-400/20" />
        )}
        {draw(g)}
      </svg>
      {active != null && (
        <div role="status" className={POPUP_CLASS} style={popupSide(g.x(active) / W)}>
          <div className="font-semibold text-gray-800 dark:text-gray-100">{columnLabel(active)}</div>
          {content ?? <div>No data</div>}
        </div>
      )}
    </div>
  );
}

/** About five labelled days across a period. */
function dayTicks(first: number, count: number): { i: number; label: string }[] {
  const step = Math.max(1, Math.round((count - 1) / 4));
  const opts: Intl.DateTimeFormatOptions = count > 400 ? { month: 'short', year: 'numeric' } : { month: 'short', day: 'numeric' };
  const out: { i: number; label: string }[] = [];
  for (let i = 0; i < count; i += step) out.push({ i, label: fmtDate(dateOf(first + i), opts) });
  return out;
}

/** A polyline through points, breaking where `gap` columns or more have nothing. */
function linePath(points: { i: number; v: number }[], g: Geometry, gap = 7): string {
  return points
    .map((p, k) => `${k === 0 || p.i - points[k - 1].i >= gap ? 'M' : 'L'}${g.x(p.i).toFixed(1)},${g.y(p.v).toFixed(1)}`)
    .join(' ');
}

function StageRow({ k, minutes, extra }: { k: 'deep' | 'light' | 'rem' | 'awake'; minutes: number; extra?: string }) {
  const row = STAGE_ROWS.find((r) => r.key === k)!;
  return (
    <div className="flex items-center gap-1.5">
      <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: row.color }} aria-hidden />
      <span className="flex-1">{row.label}</span>
      <span className="tabular-nums text-gray-800 dark:text-gray-100">{formatMinutes(minutes)}{extra ? ` · ${extra}` : ''}</span>
    </div>
  );
}

const lightOf = (s: { light: number; other: number }) => s.light + s.other;

// ---- Cards -----------------------------------------------------------------

function MetricCard({ icon: Icon, label, value, sub }: { icon: React.ElementType; label: string; value: string; sub?: string }) {
  return (
    <div className={CARD}>
      <div className="flex items-center gap-2 text-gray-500 mb-1">
        <Icon size={16} />
        <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
      </div>
      <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{value}</p>
      {sub && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

function TopNights({ title, nights, value, color }: { title: string; nights: Staged[]; value: (n: Staged) => number; color: string }) {
  const top = [...nights].sort((a, b) => value(b) - value(a) || b.date.localeCompare(a.date)).slice(0, 10);
  const max = Math.max(1, ...top.map(value));
  return (
    <div className={CARD}>
      <h3 className={H3}>{title}</h3>
      <ul className="space-y-1.5">
        {top.map((n) => (
          <li key={n.id} className="flex items-center gap-2">
            <Link to={`/sleep-entries/${n.id}`} className="text-xs text-gray-500 dark:text-gray-400 hover:text-primary-600 w-24 shrink-0">
              {n.date}
            </Link>
            <div className="flex-1 bg-gray-100 dark:bg-gray-700 rounded-full h-5 overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${(value(n) / max) * 100}%`, backgroundColor: color }} />
            </div>
            <span className="text-xs font-medium text-gray-600 dark:text-gray-400 w-14 text-right">{formatMinutes(value(n))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Nights whose stages failed the plausibility checks (phone tracking off the
 * bed, mostly), collapsed: each with why, linked to its hypnogram.
 */
function LeftOutNights({ nights }: { nights: SleepStageNight[] }) {
  const out = nights.filter((n) => n.implausible && n.implausible.length > 0);
  if (out.length === 0) return null;
  return (
    <details className="text-xs text-gray-500 dark:text-gray-400 -mt-2">
      <summary className="cursor-pointer select-none">
        {out.length} night{out.length === 1 ? '' : 's'} left out: stages that don't look like a real night
      </summary>
      <ul className="mt-2 space-y-1.5">
        {[...out].reverse().map((n) => (
          <li key={n.id} className="flex gap-2">
            <Link to={`/sleep-entries/${n.id}`} className="hover:text-primary-600 w-24 shrink-0">{n.date}</Link>
            <span>{n.implausible!.map((r) => r.message).join(' · ')}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

// ---- The section -------------------------------------------------------------

export function SleepStageStats({ from, to }: { from?: string; to?: string }) {
  const [data, setData] = useState<StageStats | null>(null);

  useEffect(() => {
    let cancelled = false;
    sleepStats
      .stages(from, to)
      .then((d) => !cancelled && setData(d))
      .catch((err) => {
        console.error('Failed to load sleep stage stats:', err);
        if (!cancelled) setData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  const view = useMemo(() => {
    if (!data || data.nights.length === 0) return null;
    const staged = data.nights.filter((n): n is Staged => n.metrics != null);
    const withHr = data.nights.filter((n) => n.hr != null);
    // The period's days (all time: the first to the last night).
    const first = dayNumber(from || data.nights[0].date);
    const last = dayNumber(to || data.nights[data.nights.length - 1].date);
    const days = Math.max(1, last - first + 1);
    const byDay = new Map<number, Staged>();
    for (const n of staged) byDay.set(dayNumber(n.date) - first, n);
    const hrByDay = new Map<number, SleepStageNight>();
    for (const n of withHr) hrByDay.set(dayNumber(n.date) - first, n);
    const mean = (f: (n: Staged) => number) => (staged.length ? staged.reduce((s, n) => s + f(n), 0) / staged.length : 0);
    const avg = {
      deep: mean((n) => n.metrics.stages.deep),
      light: mean((n) => lightOf(n.metrics.stages)),
      rem: mean((n) => n.metrics.stages.rem),
      awake: mean((n) => n.metrics.stages.awake),
      efficiency: mean((n) => n.metrics.efficiency),
      awakenings: mean((n) => n.metrics.awakenings),
      waso: mean((n) => n.metrics.waso_minutes),
      latency: mean((n) => n.metrics.latency_minutes),
    };
    return { staged, withHr, first, days, byDay, hrByDay, avg };
  }, [data, from, to]);

  if (!data || !view || (view.staged.length === 0 && view.withHr.length === 0 && !data.coverage.implausible)) return null;
  const { staged, withHr, first, days, byDay, hrByDay, avg } = view;
  const ticks = dayTicks(first, days);
  const dayLabel = (i: number) => longDate(dateOf(first + i));
  const stageTotal = avg.deep + avg.light + avg.rem + avg.awake;
  const pct = (m: number) => `${Math.round((m / (stageTotal || 1)) * 100)}%`;

  // Stages per night: hours on the y axis.
  const maxNight = Math.max(60, ...staged.map((n) => n.metrics.stages.deep + lightOf(n.metrics.stages) + n.metrics.stages.rem + n.metrics.stages.awake));
  const hourMax = Math.ceil(maxNight / 60) * 60;
  const hourTicks = Array.from({ length: hourMax / 60 + 1 }, (_, h) => h * 60).filter((v, _, all) => all.length <= 7 || v % 120 === 0);

  // Deep & REM per night.
  const drMax = Math.ceil(Math.max(30, ...staged.flatMap((n) => [n.metrics.stages.deep, n.metrics.stages.rem])) / 30) * 30;
  const drTicks = Array.from({ length: drMax / 30 + 1 }, (_, k) => k * 30).filter((v, _, all) => all.length <= 6 || v % 60 === 0);
  const deepPoints = [...byDay].sort((a, b) => a[0] - b[0]).map(([i, n]) => ({ i, v: n.metrics.stages.deep }));
  const remPoints = [...byDay].sort((a, b) => a[0] - b[0]).map(([i, n]) => ({ i, v: n.metrics.stages.rem }));

  // Typical night: slices most nights reach (at least a quarter of them).
  const minNights = Math.max(1, Math.ceil(staged.length / 4));
  const typical = data.typical.filter((b) => b.nights >= minNights);
  const binMinutes = data.typical_bin_minutes;

  // Overnight heart rate.
  const hrScale = niceScale(withHr.flatMap((n) => [n.hr!.low, n.hr!.avg]));
  const hrSorted = [...hrByDay].sort((a, b) => a[0] - b[0]);
  const hrY = (v: number) => (v - hrScale.min);

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-2">
          <Activity size={18} className="text-indigo-500" /> Sleep stages
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {staged.length === 0
            ? 'No nights with usable stages in this period.'
            : `Stages from ${staged.length} of ${data.coverage.nights} night${data.coverage.nights === 1 ? '' : 's'}`}
        </p>
      </div>

      <LeftOutNights nights={data.nights} />

      {staged.length > 0 && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 md:gap-3">
            <div className={CARD}>
              <div className="flex items-center gap-2 text-gray-500 mb-2">
                <Layers size={16} />
                <span className="text-xs font-medium uppercase tracking-wide">Avg per night</span>
              </div>
              <div className="space-y-1 text-xs text-gray-600 dark:text-gray-300">
                <StageRow k="deep" minutes={avg.deep} extra={pct(avg.deep)} />
                <StageRow k="light" minutes={avg.light} extra={pct(avg.light)} />
                <StageRow k="rem" minutes={avg.rem} extra={pct(avg.rem)} />
                <StageRow k="awake" minutes={avg.awake} extra={pct(avg.awake)} />
              </div>
            </div>
            <MetricCard icon={BedDouble} label="Efficiency" value={`${Math.round(avg.efficiency * 100)}%`} sub="Asleep ÷ time in bed" />
            <MetricCard
              icon={AlarmClock}
              label="Awakenings"
              value={avg.awakenings.toFixed(1)}
              sub={`Per night · ${formatMinutes(avg.waso)} awake after falling asleep`}
            />
            <MetricCard icon={Hourglass} label="To fall asleep" value={formatMinutes(avg.latency)} sub="From going to bed" />
          </div>

          <div className={CARD}>
            <h3 className={H3}><Layers size={16} className="text-indigo-500" /> Stages per night</h3>
            <ColumnChart
              count={days}
              yMax={hourMax}
              yTicks={hourTicks}
              yFormat={(v) => `${v / 60}h`}
              xTicks={ticks}
              columnLabel={dayLabel}
              label="Sleep stages per night"
              draw={(g) =>
                [...byDay].map(([i, n]) => {
                  const s = n.metrics.stages;
                  let base = 0;
                  const parts: [keyof typeof STAGE_COLOR, number][] = [['deep', s.deep], ['light', lightOf(s)], ['rem', s.rem], ['awake', s.awake]];
                  const w = Math.max(1, g.band * 0.75);
                  return (
                    <g key={n.id} pointerEvents="none">
                      {parts.map(([k, m]) => {
                        const y1 = g.y(base + m);
                        const y0 = g.y(base);
                        base += m;
                        return m > 0 ? <rect key={k} x={g.x(i) - w / 2} y={y1} width={w} height={Math.max(0, y0 - y1)} fill={STAGE_COLOR[k]} /> : null;
                      })}
                    </g>
                  );
                })
              }
              popup={(i) => {
                const n = byDay.get(i);
                if (!n) return null;
                const s = n.metrics.stages;
                return (
                  <div className="space-y-0.5 min-w-[9rem]">
                    <StageRow k="deep" minutes={s.deep} />
                    <StageRow k="light" minutes={lightOf(s)} />
                    <StageRow k="rem" minutes={s.rem} />
                    <StageRow k="awake" minutes={s.awake} />
                    <div className="pt-0.5">Efficiency {Math.round(n.metrics.efficiency * 100)}% · {n.metrics.awakenings} awakening{n.metrics.awakenings === 1 ? '' : 's'}</div>
                  </div>
                );
              }}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className={CARD}>
              <h3 className={H3}><TrendingUp size={16} className="text-sky-500" /> Deep &amp; REM</h3>
              <ColumnChart
                count={days}
                yMax={drMax}
                yTicks={drTicks}
                yFormat={(v) => formatMinutes(v)}
                xTicks={ticks}
                columnLabel={dayLabel}
                label="Deep and REM sleep per night"
                draw={(g) => (
                  <g pointerEvents="none">
                    {(['deep', 'rem'] as const).map((k) => (
                      <line key={`avg-${k}`} x1={PAD.left} x2={W - PAD.right} y1={g.y(avg[k])} y2={g.y(avg[k])} stroke={STAGE_COLOR[k]} strokeDasharray="4 4" strokeOpacity={0.7} />
                    ))}
                    {([['deep', deepPoints], ['rem', remPoints]] as const).map(([k, pts]) => (
                      <g key={k}>
                        <path d={linePath(pts, g)} fill="none" stroke={STAGE_COLOR[k]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                        {pts.length <= 62 && pts.map((p) => <circle key={p.i} cx={g.x(p.i)} cy={g.y(p.v)} r={2.5} fill={STAGE_COLOR[k]} />)}
                      </g>
                    ))}
                  </g>
                )}
                popup={(i) => {
                  const n = byDay.get(i);
                  if (!n) return null;
                  const diff = (v: number, usual: number) => {
                    const d = Math.round(v - usual);
                    return d === 0 ? 'usual' : `${d > 0 ? '+' : '−'}${formatMinutes(Math.abs(d))} vs usual`;
                  };
                  return (
                    <div className="space-y-0.5 min-w-[11rem]">
                      <StageRow k="deep" minutes={n.metrics.stages.deep} extra={diff(n.metrics.stages.deep, avg.deep)} />
                      <StageRow k="rem" minutes={n.metrics.stages.rem} extra={diff(n.metrics.stages.rem, avg.rem)} />
                    </div>
                  );
                }}
              />
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
                Dashed: your usual ({formatMinutes(avg.deep)} deep, {formatMinutes(avg.rem)} REM).
              </p>
            </div>

            <div className={CARD}>
              <h3 className={H3}><Activity size={16} className="text-indigo-500" /> Typical night</h3>
              {typical.length === 0 ? (
                <p className="text-sm text-gray-400">Not enough nights yet.</p>
              ) : (
                <>
                  <ColumnChart
                    count={typical.length}
                    yMax={1}
                    yTicks={[0, 0.5, 1]}
                    yFormat={(v) => `${Math.round(v * 100)}%`}
                    xTicks={typical
                      .map((b, i) => ({ i, m: b.offset_minutes }))
                      .filter(({ m }) => m % 60 === 0 && (typical.length <= 32 || m % 120 === 0))
                      .map(({ i, m }) => ({ i, label: `${m / 60}h` }))}
                    columnLabel={(i) => {
                      const m = typical[i].offset_minutes;
                      return `${formatMinutes(m)}–${formatMinutes(m + binMinutes)} after falling asleep`;
                    }}
                    label="Typical night: stage mix by time after falling asleep"
                    draw={(g) =>
                      typical.map((b, i) => {
                        const total = b.deep + b.light + b.rem + b.awake || 1;
                        let base = 0;
                        return (
                          <g key={i} pointerEvents="none">
                            {(['deep', 'light', 'rem', 'awake'] as const).map((k) => {
                              const share = b[k] / total;
                              const y1 = g.y(base + share);
                              const y0 = g.y(base);
                              base += share;
                              return share > 0 ? <rect key={k} x={g.x(i) - g.band / 2} y={y1} width={g.band + 0.5} height={Math.max(0, y0 - y1)} fill={STAGE_COLOR[k]} /> : null;
                            })}
                          </g>
                        );
                      })
                    }
                    popup={(i) => {
                      const b = typical[i];
                      const total = b.deep + b.light + b.rem + b.awake || 1;
                      const share = (m: number) => `${Math.round((m / total) * 100)}%`;
                      return (
                        <div className="space-y-0.5 min-w-[9rem]">
                          {(['deep', 'light', 'rem', 'awake'] as const).map((k) => (
                            <div key={k} className="flex items-center gap-1.5">
                              <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: STAGE_COLOR[k] }} aria-hidden />
                              <span className="flex-1">{STAGE_ROWS.find((r) => r.key === k)!.label}</span>
                              <span className="tabular-nums text-gray-800 dark:text-gray-100">{share(b[k])}</span>
                            </div>
                          ))}
                          <div className="pt-0.5">{b.nights} night{b.nights === 1 ? '' : 's'}</div>
                        </div>
                      );
                    }}
                  />
                  <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">How often you're in each stage, by time after falling asleep.</p>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {withHr.length > 0 && (
        <div className={CARD}>
          <h3 className={H3}><HeartPulse size={16} className="text-red-500" /> Overnight heart rate</h3>
          <ColumnChart
            count={days}
            yMax={hrScale.max - hrScale.min}
            yTicks={hrScale.ticks.map((v) => v - hrScale.min)}
            yFormat={(v) => String(v + hrScale.min)}
            xTicks={ticks}
            columnLabel={dayLabel}
            label="Overnight heart rate per night"
            draw={(g) => (
              <g pointerEvents="none">
                {([['avg', HR_AVG_COLOR], ['low', HR_COLOR]] as const).map(([k, color]) => {
                  const pts = hrSorted.map(([i, n]) => ({ i, v: hrY(n.hr![k]) }));
                  return (
                    <g key={k}>
                      <path d={linePath(pts, g)} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                      {pts.length <= 62 && pts.map((p) => <circle key={p.i} cx={g.x(p.i)} cy={g.y(p.v)} r={2.5} fill={color} />)}
                    </g>
                  );
                })}
              </g>
            )}
            popup={(i) => {
              const n = hrByDay.get(i);
              if (!n?.hr) return null;
              return (
                <div className="tabular-nums">
                  <div className="text-gray-800 dark:text-gray-100">Lowest {Math.round(n.hr.low)} bpm</div>
                  <div>Average {Math.round(n.hr.avg)} bpm</div>
                </div>
              );
            }}
          />
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-2 flex gap-3">
            <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-3" style={{ backgroundColor: HR_COLOR }} /> Lowest</span>
            <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-3" style={{ backgroundColor: HR_AVG_COLOR }} /> Average</span>
          </p>
        </div>
      )}

      {staged.length > 0 && (
        <div className="grid md:grid-cols-2 gap-4">
          <TopNights title="Most deep sleep" nights={staged} value={(n) => n.metrics.stages.deep} color={STAGE_COLOR.deep} />
          <TopNights title="Most REM sleep" nights={staged} value={(n) => n.metrics.stages.rem} color={STAGE_COLOR.rem} />
        </div>
      )}
    </div>
  );
}
