/**
 * The Flights toy's two flat charts, in SVG, on the toy's dark surface:
 *   RouteTimeline  every day one route was searched (blue ticks, height =
 *                  searches) and the trips taken on it (gold spans)
 *   DaysChart      searches per day across all routes, with a scrubber
 * Blue #3d8fe6 = searching, gold #c8912a = travelling (validated pair).
 */

import { useEffect, useState } from 'react';
import { dayNumber } from './globe';

const BLUE = '#3d8fe6';
const GOLD = '#c8912a';
const GRID = 'rgba(148,163,184,0.18)';
const INK = '#94a3b8';

const fmt = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const isoOfDay = (d: number) => new Date(d * 86_400_000).toISOString().slice(0, 10);

function yearTicks(from: number, to: number): { x: number; label: string }[] {
  const a = new Date(from * 86_400_000).getUTCFullYear();
  const b = new Date(to * 86_400_000).getUTCFullYear();
  const years = [];
  for (let y = a; y <= b + 1; y++) years.push(y);
  const step = years.length > 12 ? Math.ceil(years.length / 8) : 1;
  return years
    .filter((y, i) => i % step === 0)
    .map((y) => ({ x: dayNumber(`${y}-01-01`), label: String(y) }))
    .filter((t) => t.x >= from && t.x <= to);
}

function useWidth(): [(el: HTMLDivElement | null) => void, number] {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    if (!el) return;
    if (el.clientWidth > 0) setW(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect.width ?? 0);
      if (width > 0) setW(width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, w];
}

interface Tip {
  x: number;
  y: number;
  title: string;
  lines: string[];
}

function Tooltip({ tip, width }: { tip: Tip | null; width: number }) {
  if (!tip) return null;
  return (
    <div
      className="pointer-events-none absolute z-10 rounded-lg border border-white/10 bg-slate-950/95 px-3 py-2 text-xs text-slate-200 shadow-xl"
      style={{ left: Math.max(0, Math.min(tip.x + 12, width - 200)), top: Math.max(0, tip.y - 56), width: 190 }}
    >
      <div className="font-semibold text-slate-50">{tip.title}</div>
      {tip.lines.map((l) => (
        <div key={l} className="text-slate-400">{l}</div>
      ))}
    </div>
  );
}

// --- Route timeline --------------------------------------------------------

export interface RouteDay {
  date: string;
  searches: number;
}
export interface RouteTrip {
  id: string;
  depart: string;
  return: string | null;
  label: string;
}

export function RouteTimeline({ days, trips, from, to }: { days: RouteDay[]; trips: RouteTrip[]; from: string; to: string }) {
  const [ref, width] = useWidth();
  const [tip, setTip] = useState<Tip | null>(null);
  const H = 150;
  const pad = { l: 8, r: 8, t: 14, b: 26 };
  const tripTop = H - pad.b - 14;
  const all = [...days.map((d) => dayNumber(d.date)), ...trips.flatMap((t) => [dayNumber(t.depart), dayNumber(t.return ?? t.depart)])];
  if (all.length === 0) return null;
  const start = Math.min(...all) - 20;
  const end = Math.max(...all) + 20;
  const max = Math.max(1, ...days.map((d) => d.searches));
  const x = (d: number) => pad.l + ((d - start) / (end - start)) * (width - pad.l - pad.r);
  const y = (n: number) => tripTop - 6 - (n / max) * (tripTop - 6 - pad.t);
  const byDay = new Map(days.map((d) => [dayNumber(d.date), d]));

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const day = start + ((px - pad.l) / (width - pad.l - pad.r)) * (end - start);
    const trip = trips.find((t) => day >= dayNumber(t.depart) - 3 && day <= dayNumber(t.return ?? t.depart) + 3);
    let best: RouteDay | null = null;
    let bestDist = ((end - start) / width) * 8; // within ~8 px
    for (const [d, v] of byDay) {
      const dist = Math.abs(d - day);
      if (dist < bestDist) {
        best = v;
        bestDist = dist;
      }
    }
    if (best) setTip({ x: px, y: y(best.searches), title: fmt(best.date), lines: [`${best.searches} search${best.searches === 1 ? '' : 'es'} for ${from} ↔ ${to}`] });
    else if (trip) setTip({ x: px, y: tripTop, title: trip.label, lines: ['Trip taken'] });
    else setTip(null);
  };

  return (
    <div ref={ref} className="relative">
      <svg width={width} height={H} onPointerMove={onMove} onPointerLeave={() => setTip(null)} role="img" aria-label={`Days you searched ${from} to ${to}, and the trips you took`}>
        <line x1={pad.l} x2={width - pad.r} y1={tripTop - 4} y2={tripTop - 4} stroke={GRID} />
        {yearTicks(start, end).map((t) => (
          <g key={t.label}>
            <line x1={x(t.x)} x2={x(t.x)} y1={pad.t} y2={H - pad.b + 4} stroke={GRID} />
            <text x={x(t.x) + 3} y={H - 8} fill={INK} fontSize={11}>{t.label}</text>
          </g>
        ))}
        {days.map((d) => {
          const cx = x(dayNumber(d.date));
          return <line key={d.date} x1={cx} x2={cx} y1={tripTop - 4} y2={y(d.searches)} stroke={BLUE} strokeWidth={2} strokeLinecap="round" />;
        })}
        {trips.map((t) => {
          const a = x(dayNumber(t.depart));
          const b = Math.max(a + 4, x(dayNumber(t.return ?? t.depart) + 1));
          return <rect key={t.id} x={a} y={tripTop} width={b - a} height={8} rx={4} fill={GOLD} />;
        })}
      </svg>
      <div className="mt-1 flex gap-5 text-xs text-slate-400">
        <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-0.5 rounded" style={{ background: BLUE }} /> Days searched (height = searches)</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-4 rounded" style={{ background: GOLD }} /> Trips taken</span>
      </div>
      <Tooltip tip={tip} width={width} />
    </div>
  );
}

// --- Days chart + scrubber ------------------------------------------------

export interface DayBar {
  date: string;
  searches: number;
}

export function DaysChart({ days, value, onChange }: { days: DayBar[]; value: number; onChange: (index: number) => void }) {
  const [ref, width] = useWidth();
  const [tip, setTip] = useState<Tip | null>(null);
  const H = 120;
  const pad = { l: 8, r: 8, t: 10, b: 24 };
  if (days.length === 0) return null;
  const start = dayNumber(days[0].date) - 5;
  const end = dayNumber(days[days.length - 1].date) + 5;
  const max = Math.max(1, ...days.map((d) => d.searches));
  const x = (d: number) => pad.l + ((d - start) / (end - start)) * (width - pad.l - pad.r);
  const base = H - pad.b;
  const y = (n: number) => base - (n / max) * (base - pad.t);
  const current = days[value];

  const nearest = (px: number) => {
    const day = start + ((px - pad.l) / (width - pad.l - pad.r)) * (end - start);
    let best = 0;
    let bestDist = Infinity;
    days.forEach((d, i) => {
      const dist = Math.abs(dayNumber(d.date) - day);
      if (dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    });
    return best;
  };

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const i = nearest(px);
    const d = days[i];
    setTip({ x: px, y: y(d.searches), title: fmt(d.date), lines: [`${d.searches} search${d.searches === 1 ? '' : 'es'}`, 'Click to see that day'] });
    if (e.buttons === 1) onChange(i);
  };

  return (
    <div ref={ref} className="relative">
      <svg
        width={width}
        height={H}
        className="cursor-pointer touch-none"
        onPointerMove={onMove}
        onPointerDown={(e) => onChange(nearest(e.clientX - e.currentTarget.getBoundingClientRect().left))}
        onPointerLeave={() => setTip(null)}
        role="img"
        aria-label="Flight searches per day"
      >
        <line x1={pad.l} x2={width - pad.r} y1={base} y2={base} stroke={GRID} />
        {yearTicks(start, end).map((t) => (
          <g key={t.label}>
            <line x1={x(t.x)} x2={x(t.x)} y1={pad.t} y2={base + 4} stroke={GRID} />
            <text x={x(t.x) + 3} y={H - 6} fill={INK} fontSize={11}>{t.label}</text>
          </g>
        ))}
        {days.map((d, i) => {
          const cx = x(dayNumber(d.date));
          return (
            <line
              key={d.date}
              x1={cx}
              x2={cx}
              y1={base}
              y2={Math.min(base - 2, y(d.searches))}
              stroke={BLUE}
              strokeOpacity={i === value ? 1 : 0.55}
              strokeWidth={2}
              strokeLinecap="round"
            />
          );
        })}
        {current && (
          <g>
            <line x1={x(dayNumber(current.date))} x2={x(dayNumber(current.date))} y1={pad.t - 4} y2={base} stroke="#e2e8f0" strokeWidth={1} />
            <circle cx={x(dayNumber(current.date))} cy={y(current.searches)} r={4} fill={BLUE} stroke="#060b17" strokeWidth={2} />
          </g>
        )}
      </svg>
      <Tooltip tip={tip} width={width} />
    </div>
  );
}

export { isoOfDay };
