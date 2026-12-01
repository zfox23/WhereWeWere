/**
 * Helpers shared by every plugin's `daySummary` hook (kept apart from the
 * aggregation in ./daySummary so plugins can import them without importing
 * the plugin registry).
 *
 * A "day" is a local calendar date in each row's own timezone, the same rule
 * the timeline uses to group check-ins under a date header.
 */

import type { PluginDaySummary } from 'wwp-shared';
import { query } from '../db';

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Most dates one request may ask about (a timeline page holds far fewer). */
export const MAX_SUMMARY_DATES = 200;

/** Days before the summarized day that make up "your usual day". */
export const BASELINE_DAYS = 30;

/** SQL for a timestamp's local calendar date in a row's timezone column. */
export function localDateSql(timestampCol: string, timezoneCol: string): string {
  return `(${timestampCol} AT TIME ZONE COALESCE(${timezoneCol}, 'UTC'))::date`;
}

/** SQL text for that local date as 'YYYY-MM-DD'. */
export function localDateTextSql(timestampCol: string, timezoneCol: string): string {
  return `TO_CHAR(${localDateSql(timestampCol, timezoneCol)}, 'YYYY-MM-DD')`;
}

/** True for a real calendar date in YYYY-MM-DD form. */
export function isValidDate(date: string): boolean {
  if (!DATE_RE.test(date)) return false;
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

/** Parse a comma-separated `dates` query param into unique valid dates. */
export function parseDateList(raw: unknown): string[] {
  const dates = String(raw ?? '')
    .split(',')
    .map((d) => d.trim())
    .filter(isValidDate);
  return [...new Set(dates)].slice(0, MAX_SUMMARY_DATES);
}

/** The date `days` days after `date` (negative goes back). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The `count` dates before `date`, oldest first. */
export function datesBefore(date: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(date, i - count));
}

/** "2h 10m", "45m", "0m" for a number of minutes. */
export function formatMinutes(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export type DistanceUnit = 'metric' | 'imperial';

/** "12.3 km" / "7.6 mi" (or meters/feet for short distances). */
export function formatDistance(meters: number, unit: DistanceUnit): string {
  if (unit === 'imperial') {
    const miles = meters / 1609.344;
    if (miles >= 0.1) return `${miles.toFixed(1)} mi`;
    return `${Math.round(meters * 3.28084)} ft`;
  }
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}

/** The user's distance unit preference. */
export async function getDistanceUnit(userId: string): Promise<DistanceUnit> {
  const result = await query(`SELECT distance_unit FROM user_settings WHERE user_id = $1`, [userId]);
  return result.rows[0]?.distance_unit === 'imperial' ? 'imperial' : 'metric';
}

/** `n thing`/`n things`. */
export function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

/** Get (creating when missing) a date's summary in a result map. */
export function summaryFor(map: Record<string, PluginDaySummary>, date: string): PluginDaySummary {
  if (!map[date]) map[date] = { stats: [] };
  return map[date];
}

/** A pg timestamp (Date or string) as an ISO string. */
export function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString();
}


/**
 * A UTC range that safely contains every requested local date in any
 * timezone (a day before the first through two days after the last), so
 * hooks can add an index-friendly `ts >= lo AND ts < hi` next to their exact
 * local-date match.
 */
export function dateBounds(dates: string[]): [string, string] {
  const sorted = [...dates].sort();
  return [addDays(sorted[0], -1), addDays(sorted[sorted.length - 1], 2)];
}

/** Group rows by their `date` column, preserving order. */
export function groupByDate<T extends { date: string }>(rows: T[]): Map<string, T[]> {
  const byDate = new Map<string, T[]>();
  for (const row of rows) {
    if (!byDate.has(row.date)) byDate.set(row.date, []);
    byDate.get(row.date)!.push(row);
  }
  return byDate;
}
