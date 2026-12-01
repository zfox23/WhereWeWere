/**
 * Pure helpers for the day summary page and its share image: placing times
 * on the day's clock, comparisons with the usual day, and date stepping.
 */

import type { DayComparison } from '../../api/client';

export const MINUTES_PER_DAY = 1440;

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timezone: string | null): Intl.DateTimeFormat {
  const key = timezone ?? '';
  let f = partsFormatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      ...(timezone ? { timeZone: timezone } : {}),
    });
    partsFormatters.set(key, f);
  }
  return f;
}

/**
 * Minutes from local midnight of `date` to the instant `iso`, in `timezone`
 * (negative before the day starts, past 1440 after it ends).
 */
export function minutesIntoDay(iso: string, timezone: string | null, date: string): number {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = partsFormatter(timezone).formatToParts(new Date(iso));
  } catch {
    parts = partsFormatter(null).formatToParts(new Date(iso));
  }
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const local = Date.UTC(get('year'), get('month') - 1, get('day'));
  const dayDiff = Math.round((local - Date.parse(`${date}T00:00:00Z`)) / 86_400_000);
  return dayDiff * MINUTES_PER_DAY + get('hour') * 60 + get('minute');
}

/** Clamp to the day's clock. */
export function clampToDay(minutes: number): number {
  return Math.min(MINUTES_PER_DAY, Math.max(0, minutes));
}

/** "9:05 AM" in the event's timezone. */
export function formatClock(iso: string, timezone: string | null): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      ...(timezone ? { timeZone: timezone } : {}),
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
}

/** "6a", "12p" labels for the hour axis. */
export function hourLabel(hour: number): string {
  const h = hour % 24;
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h < 12 ? `${h}a` : `${h - 12}p`;
}

/** The date `days` days from `date`. */
export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** True for a real YYYY-MM-DD date. */
export function isDateParam(date: string | undefined): date is string {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

/** "Saturday, March 14, 2026". */
export function formatLongDate(date: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

export type ComparisonTone = 'up' | 'down' | 'same';

/**
 * How a stat compares with the usual day, e.g. "2.1× usual", "+35% vs usual",
 * "about usual". Null when there is no meaningful baseline.
 */
export function describeComparison(c: Pick<DayComparison, 'value' | 'baseline'>): { text: string; tone: ComparisonTone } | null {
  if (!(c.baseline > 0) || !Number.isFinite(c.value)) return null;
  const ratio = c.value / c.baseline;
  if (ratio >= 1.95) return { text: `${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}× usual`, tone: 'up' };
  const pct = Math.round((ratio - 1) * 100);
  if (Math.abs(pct) < 10) return { text: 'about usual', tone: 'same' };
  return { text: `${pct > 0 ? '+' : '−'}${Math.abs(pct)}% vs usual`, tone: pct > 0 ? 'up' : 'down' };
}

/**
 * Resolve a Tailwind text color class (e.g. a plugin's iconColor) to a CSS
 * color string, for SVG and canvas drawing.
 */
export function resolveTextColor(className: string | undefined, fallback: string): string {
  if (!className || typeof document === 'undefined') return fallback;
  const el = document.createElement('span');
  el.className = className;
  el.style.display = 'none';
  document.body.appendChild(el);
  const color = getComputedStyle(el).color;
  el.remove();
  return color && color !== 'rgba(0, 0, 0, 0)' && color !== '' ? color : fallback;
}
