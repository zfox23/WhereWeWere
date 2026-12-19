/**
 * Health's contribution to the per-day summary: steps (on the timeline
 * strip), distance, active calories, heart rate, SpO2, weight, and on the
 * /summary/:date page a heart rate line and hourly steps.
 */

import type { DaySummaryChart, PluginDaySummary, PluginDaySummaryHook } from 'wwp-shared';
import { query } from '../../server/src/db';
import {
  addDays,
  dateBounds,
  formatDistance,
  formatMinutes,
  getDistanceUnit,
  groupByDate,
  iso,
  localDateTextSql,
  summaryFor,
} from '../../server/src/services/daySummaryHelpers';
import { accumulatedSeries, dailyHealth, measuredSeries } from './services/series';
import { heartRateScale, workoutLabel } from './services/format';
import { coverageNote, fromDetailedSource, type StepBucket } from './services/stepSources';

/** The local date and hour of a moment in a timezone. */
function localDateHour(at: string, timezone: string): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(at));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
}

function hourName(hour: number): string {
  if (hour === 0) return '12 AM';
  if (hour === 12) return '12 PM';
  return hour < 12 ? `${hour} AM` : `${hour - 12} PM`;
}

async function stepBuckets(userId: string, from: Date, to: Date): Promise<StepBucket[]> {
  const result = await query(
    `SELECT bucket_start, timezone, total, sources
       FROM health_buckets
      WHERE user_id = $1 AND metric = 'steps' AND total IS NOT NULL
        AND bucket_start >= $2 AND bucket_start < $3
      ORDER BY bucket_start`,
    [userId, from.toISOString(), to.toISOString()],
  );
  return result.rows.map((r) => ({
    at: iso(r.bucket_start),
    timezone: r.timezone,
    total: Number(r.total),
    sources: r.sources ?? [],
  }));
}

async function charts(userId: string, date: string, daySteps: number | null): Promise<DaySummaryChart[]> {
  // A window wide enough for the local day in any timezone; points outside
  // the day are dropped below by their own timezone.
  const from = new Date(`${addDays(date, -1)}T00:00:00Z`);
  const to = new Date(`${addDays(date, 2)}T00:00:00Z`);
  const out: DaySummaryChart[] = [];

  const hr = (await measuredSeries(userId, 'heart_rate', from, to, 5)).filter(
    (p) => localDateHour(p.at, p.timezone).date === date,
  );
  if (hr.length > 1) {
    const scale = heartRateScale(hr.map((p) => p.avg));
    out.push({
      kind: 'line',
      title: 'Heart rate (bpm)',
      ...scale,
      dots: false,
      unit: 'bpm',
      points: hr.map((p) => ({ at: p.at, timezone: p.timezone, value: Math.round(p.avg) })),
    });
  }

  const byHour = new Map<number, number>();
  const buckets = (await stepBuckets(userId, from, to)).filter((b) => localDateHour(b.at, b.timezone).date === date);
  const points = buckets.length > 0 ? fromDetailedSource(buckets) : await accumulatedSeries(userId, 'steps', from, to, 60);
  for (const p of points) {
    const local = localDateHour(p.at, p.timezone);
    if (local.date !== date) continue;
    byHour.set(local.hour, (byHour.get(local.hour) ?? 0) + p.total);
  }
  const hours = [...byHour.entries()].filter(([, steps]) => steps >= 1).sort((a, b) => a[0] - b[0]);
  if (hours.length > 0) {
    const shown = hours.reduce((sum, [, steps]) => sum + steps, 0);
    out.push({
      kind: 'bars',
      title: 'Steps by hour',
      bars: hours.map(([hour, steps]) => ({
        label: hourName(hour),
        value: steps,
        display: Math.round(steps).toLocaleString('en-US'),
      })),
      note: coverageNote(shown, daySteps),
    });
  }
  return out;
}

export const daySummary: PluginDaySummaryHook = {
  summarize: async (userId, dates, detail) => {
    const [days, unit] = await Promise.all([dailyHealth(userId, dates), getDistanceUnit(userId)]);
    const wanted = new Set(dates);
    const out: Record<string, PluginDaySummary> = {};

    for (const d of days) {
      if (!wanted.has(d.date)) continue;
      const stats: PluginDaySummary['stats'] = [];
      if (d.steps != null && d.steps > 0) {
        stats.push({ key: 'steps', label: 'steps', value: d.steps, display: Math.round(d.steps).toLocaleString('en-US'), baseline: 'sum', strip: true });
      }
      if (d.distance_m != null && d.distance_m > 0) {
        stats.push({ key: 'distance_m', label: 'distance on foot', value: d.distance_m, display: formatDistance(d.distance_m, unit), baseline: 'sum' });
      }
      if (d.active_kcal != null && d.active_kcal > 0) {
        stats.push({ key: 'active_kcal', label: 'active calories', value: d.active_kcal, display: Math.round(d.active_kcal).toLocaleString('en-US'), baseline: 'sum' });
      }
      if (d.hr_avg != null) {
        stats.push({ key: 'hr_avg', label: 'avg heart rate', value: d.hr_avg, display: `${Math.round(d.hr_avg)} bpm`, baseline: 'mean', personal: true });
      }
      if (d.hr_low != null) {
        stats.push({ key: 'hr_low', label: 'lowest heart rate', value: d.hr_low, display: `${Math.round(d.hr_low)} bpm`, baseline: 'mean', personal: true });
      }
      if (d.workout_minutes > 0) {
        stats.push({ key: 'workout_minutes', label: 'workout time', value: d.workout_minutes, display: formatMinutes(d.workout_minutes), baseline: 'sum' });
      }
      if (d.spo2 != null) {
        stats.push({ key: 'spo2', label: 'blood oxygen', value: d.spo2, display: `${Math.round(d.spo2)}%`, baseline: 'mean', personal: true });
      }
      if (d.weight_kg != null) {
        const display = unit === 'imperial' ? `${(d.weight_kg * 2.20462).toFixed(1)} lb` : `${d.weight_kg.toFixed(1)} kg`;
        stats.push({ key: 'weight', label: 'weight', value: d.weight_kg, display, baseline: 'mean', personal: true });
      }
      if (stats.length > 0) summaryFor(out, d.date).stats = stats;
    }

    if (!detail) return out;

    const workouts = await query(
      `SELECT id, name, title, started_at, ended_at, timezone, kcal, meters,
              ${localDateTextSql('started_at', 'timezone')} AS date
         FROM health_workouts
        WHERE user_id = $1
          AND started_at >= $3::date AND started_at < $4::date
          AND ${localDateTextSql('started_at', 'timezone')} = ANY($2::text[])
        ORDER BY started_at ASC`,
      [userId, dates, ...dateBounds(dates)],
    );
    for (const [date, rows] of groupByDate(workouts.rows)) {
      const s = summaryFor(out, date);
      s.events = rows.map((r) => ({ at: iso(r.started_at), end: iso(r.ended_at), timezone: r.timezone, label: workoutLabel(r) }));
      s.highlights = rows.map((r) => {
        const minutes = (new Date(r.ended_at).getTime() - new Date(r.started_at).getTime()) / 60000;
        const parts = [formatMinutes(minutes)];
        if (r.meters) parts.push(formatDistance(Number(r.meters), unit));
        if (r.kcal) parts.push(`${Math.round(Number(r.kcal))} kcal`);
        return { title: workoutLabel(r), subtitle: parts.join(' · '), href: `/health/workouts/${r.id}`, at: iso(r.started_at), personal: true };
      });
    }

    const stepsOn = new Map(days.map((d) => [d.date, d.steps]));
    for (const date of dates) {
      const dayCharts = await charts(userId, date, stepsOn.get(date) ?? null);
      if (dayCharts.length > 0) summaryFor(out, date).charts = dayCharts;
    }
    return out;
  },
};
