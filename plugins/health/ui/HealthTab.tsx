/**
 * Health profile tab: trends over a period (steps, heart rate, workouts,
 * SpO2, weight), using the same period selector as the other profile tabs.
 */

import { useEffect, useMemo, useState } from 'react';
import { Dumbbell, Footprints, HeartPulse, Loader2, Route, Scale } from 'lucide-react';
import type { PluginProfileTabProps } from 'wwp-shared';
import { PeriodRangeSelector } from '../../../client/src/components/PeriodRangeSelector';
import { StatCard } from '../../../client/src/components/Stats';
import {
  type PeriodMode,
  getCurrentDateIso,
  getCurrentMonthIso,
  getPeriodDateRange,
  isValidDateParam,
  isValidMonthParam,
  parsePeriodParam,
} from '../../../client/src/utils/periodRange';
import { formatDistance } from '../../location/ui/geo';
import { health, type HealthDay } from './api';
import { DailyChart, dateRange } from './DailyChart';
import { useDistanceUnit } from './useDistanceUnit';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-4 space-y-2';
const COLORS = { steps: '#14b8a6', hr: '#ef4444', weight: '#6366f1', spo2: '#0ea5e9', workouts: '#f59e0b' };

function param(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

function avg(values: (number | null)[]): number | null {
  const xs = values.filter((v): v is number => v != null);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export function HealthTab(_props: PluginProfileTabProps) {
  const [periodMode, setPeriodMode] = useState<PeriodMode>(() => parsePeriodParam(param('healthPeriod')) ?? 'single');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const m = param('healthMonth');
    return isValidMonthParam(m) ? m : getCurrentMonthIso();
  });
  const [selectedWeek, setSelectedWeek] = useState<string>(() => {
    const w = param('healthWeek');
    return isValidDateParam(w) ? w : getCurrentDateIso();
  });
  const [year, setYear] = useState(() => parseInt(selectedMonth.slice(0, 4), 10));
  const [earliest, setEarliest] = useState<string | null>(null);
  const [data, setData] = useState<{ from: string; to: string; days: HealthDay[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const unit = useDistanceUnit();

  useEffect(() => {
    health.earliest().then((r) => setEarliest(r.date)).catch(() => {});
  }, []);

  const range = useMemo(() => getPeriodDateRange(selectedMonth, periodMode, selectedWeek), [selectedMonth, periodMode, selectedWeek]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    // Never ask past today: the month view would otherwise draw empty future days.
    const today = getCurrentDateIso();
    const to = range.to && range.to < today ? range.to : today;
    health
      .trends(range.from || undefined, to)
      .then((r) => { if (!cancelled) setData(r); })
      .catch(() => { if (!cancelled) setData(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [range.from, range.to]);

  // Keep the period in the URL (the tab param itself belongs to the Profile shell).
  useEffect(() => {
    const url = new URL(window.location.href);
    const set = (key: string, value: string, isDefault: boolean) => {
      if (isDefault) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    };
    set('healthMonth', selectedMonth, selectedMonth === getCurrentMonthIso());
    set('healthPeriod', periodMode, periodMode === 'single');
    set('healthWeek', selectedWeek, selectedWeek === getCurrentDateIso());
    const next = `${url.pathname}${url.search}${url.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState(window.history.state, '', next);
    }
  }, [periodMode, selectedMonth, selectedWeek]);

  const dates = useMemo(() => (data && data.from <= data.to ? dateRange(data.from, data.to) : []), [data]);
  const days = data?.days ?? [];

  const summary = useMemo(() => {
    const stepDays = days.filter((d) => d.steps != null && d.steps > 0);
    const weights = days.filter((d) => d.weight_kg != null);
    return {
      avgSteps: avg(stepDays.map((d) => d.steps)),
      distance: days.reduce((sum, d) => sum + (d.distance_m ?? 0), 0),
      avgHr: avg(days.map((d) => d.hr_avg)),
      lowHr: avg(days.map((d) => d.hr_low)),
      workouts: days.reduce((sum, d) => sum + d.workouts, 0),
      workoutMinutes: days.reduce((sum, d) => sum + d.workout_minutes, 0),
      weight: weights.length ? weights[weights.length - 1].weight_kg : null,
    };
  }, [days]);

  const weightValue = (kg: number) => (unit === 'imperial' ? kg * 2.20462 : kg);
  const weightUnit = unit === 'imperial' ? 'lb' : 'kg';
  const hasWeight = days.some((d) => d.weight_kg != null);
  const hasSpo2 = days.some((d) => d.spo2 != null);
  const hasHr = days.some((d) => d.hr_avg != null);
  const hasSteps = days.some((d) => d.steps != null);

  return (
    <div className="space-y-6">
      <PeriodRangeSelector
        periodMode={periodMode}
        onPeriodModeChange={setPeriodMode}
        year={year}
        onYearChange={setYear}
        selectedMonth={selectedMonth}
        onSelectedMonthChange={setSelectedMonth}
        selectedWeek={selectedWeek}
        onSelectedWeekChange={setSelectedWeek}
        allTimeStartDate={earliest ?? undefined}
        onOpenHome={() => {
          const qp = range.from && range.to ? `?from=${range.from}&to=${range.to}` : '';
          window.open(`/${qp}`, '_blank', 'noopener,noreferrer');
        }}
      />

      {loading && !data ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="animate-spin text-primary-600" size={32} />
        </div>
      ) : days.length === 0 ? (
        <p className="py-12 text-center text-sm text-gray-500 dark:text-gray-400">
          No health data in this period. Connect your phone in Data → Health Connect.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-1.5 md:gap-3">
            <StatCard icon={Footprints} label="Avg steps / day" value={summary.avgSteps != null ? Math.round(summary.avgSteps).toLocaleString() : '—'} />
            <StatCard icon={Route} label="Distance" value={summary.distance > 0 ? formatDistance(summary.distance, unit) : '—'} />
            <StatCard icon={HeartPulse} label="Avg heart rate" value={summary.avgHr != null ? `${Math.round(summary.avgHr)} bpm` : '—'} />
            <StatCard icon={HeartPulse} label="Avg lowest HR" value={summary.lowHr != null ? `${Math.round(summary.lowHr)} bpm` : '—'} />
            <StatCard icon={Dumbbell} label="Workouts" value={summary.workouts > 0 ? `${summary.workouts} · ${Math.round(summary.workoutMinutes / 60 * 10) / 10}h` : '0'} />
            <StatCard icon={Scale} label="Weight" value={summary.weight != null ? `${weightValue(summary.weight).toFixed(1)} ${weightUnit}` : '—'} />
          </div>

          {hasSteps && (
            <div className={CARD}>
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300">Steps</h3>
              <DailyChart
                dates={dates}
                values={days.map((d) => ({ date: d.date, value: d.steps }))}
                kind="bars"
                zeroBased
                color={COLORS.steps}
                label="Steps per day"
                format={(v) => `${Math.round(v).toLocaleString()} steps`}
              />
            </div>
          )}

          {hasHr && (
            <div className={CARD}>
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300">Heart rate</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">Each day's average, with the range of its per-minute averages.</p>
              <DailyChart
                dates={dates}
                values={days.map((d) => ({ date: d.date, value: d.hr_avg, low: d.hr_low, high: d.hr_high }))}
                kind="range"
                color={COLORS.hr}
                label="Heart rate per day"
                format={(v) => `${Math.round(v)} bpm`}
              />
            </div>
          )}

          {days.some((d) => d.workout_minutes > 0) && (
            <div className={CARD}>
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300">Workout minutes</h3>
              <DailyChart
                dates={dates}
                values={days.map((d) => ({ date: d.date, value: d.workout_minutes || null }))}
                kind="bars"
                zeroBased
                color={COLORS.workouts}
                label="Workout minutes per day"
                format={(v) => `${Math.round(v)} min`}
              />
            </div>
          )}

          {hasWeight && (
            <div className={CARD}>
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300">Weight ({weightUnit})</h3>
              <DailyChart
                dates={dates}
                values={days.map((d) => ({ date: d.date, value: d.weight_kg == null ? null : weightValue(d.weight_kg) }))}
                kind="line"
                color={COLORS.weight}
                label="Weight"
                format={(v) => `${v.toFixed(1)} ${weightUnit}`}
              />
            </div>
          )}

          {hasSpo2 && (
            <div className={CARD}>
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300">Blood oxygen (SpO₂ %)</h3>
              <DailyChart
                dates={dates}
                values={days.map((d) => ({ date: d.date, value: d.spo2 }))}
                kind="line"
                color={COLORS.spo2}
                label="Blood oxygen"
                format={(v) => `${Math.round(v)}%`}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
