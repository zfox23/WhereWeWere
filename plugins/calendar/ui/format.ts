/**
 * Calendar plugin — dates and times for display, in the browser's zone.
 *
 * All-day events carry plain local dates (`start_date`, `end_date` exclusive)
 * and are never put through `new Date('YYYY-MM-DD')`, which reads as UTC
 * midnight and shows the previous day west of Greenwich.
 */

import type { CalendarEvent } from './api';

const DAY_MS = 86_400_000;

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const longDayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/** A YYYY-MM-DD string as a local Date at midnight. */
export function dateFromString(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** The local YYYY-MM-DD of a Date. */
export function localDateString(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(date: string, days: number): string {
  const d = dateFromString(date);
  d.setDate(d.getDate() + days);
  return localDateString(d);
}

/** The local dates an event covers (an all-day trip covers each of its days). */
export function eventDates(event: CalendarEvent): string[] {
  if (event.all_day && event.start_date) {
    const end = event.end_date && event.end_date > event.start_date ? event.end_date : addDays(event.start_date, 1);
    const out: string[] = [];
    for (let d = event.start_date; d < end && out.length < 60; d = addDays(d, 1)) out.push(d);
    return out;
  }
  const start = new Date(event.starts_at);
  const end = new Date(Math.max(start.getTime(), new Date(event.ends_at).getTime() - 1));
  const out: string[] = [];
  for (let d = localDateString(start); d <= localDateString(end) && out.length < 60; d = addDays(d, 1)) out.push(d);
  return out;
}

export function formatTime(iso: string): string {
  return timeFmt.format(new Date(iso));
}

/** "Today", "Tomorrow", else "Mon, Dec 22". */
export function dayLabel(date: string, today = localDateString(new Date())): string {
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  if (date === addDays(today, -1)) return 'Yesterday';
  return dayFmt.format(dateFromString(date));
}

/** The time part of an event on one of its days: "All day", "9:00 AM", "until 11:00 AM". */
export function timeOnDay(event: CalendarEvent, date: string): string {
  if (event.all_day) return 'All day';
  const startDate = localDateString(new Date(event.starts_at));
  const endDate = localDateString(new Date(new Date(event.ends_at).getTime() - 1));
  if (startDate === date) return formatTime(event.starts_at);
  if (endDate === date) return `until ${formatTime(event.ends_at)}`;
  return 'All day';
}

/** The whole span: "Friday, July 10, 2026 – Sunday, July 12, 2026" or "Tue, Mar 3 · 9:00 – 10:00 AM". */
export function formatSpan(event: CalendarEvent): string {
  if (event.all_day && event.start_date) {
    const last = event.end_date && event.end_date > event.start_date ? addDays(event.end_date, -1) : event.start_date;
    const first = longDayFmt.format(dateFromString(event.start_date));
    return last === event.start_date ? `${first} · all day` : `${first} – ${longDayFmt.format(dateFromString(last))}`;
  }
  const start = new Date(event.starts_at);
  const end = new Date(event.ends_at);
  const sameDay = localDateString(start) === localDateString(new Date(end.getTime() - 1)) || end <= start;
  if (sameDay) {
    return end > start
      ? `${longDayFmt.format(start)} · ${formatTime(event.starts_at)} – ${formatTime(event.ends_at)}`
      : `${longDayFmt.format(start)} · ${formatTime(event.starts_at)}`;
  }
  return `${longDayFmt.format(start)} ${formatTime(event.starts_at)} – ${longDayFmt.format(end)} ${formatTime(event.ends_at)}`;
}

/** True while the event is going on. */
export function isHappening(event: CalendarEvent, now = Date.now()): boolean {
  return new Date(event.starts_at).getTime() <= now && new Date(event.ends_at).getTime() > now;
}

/** True once the event is over. */
export function isPast(event: CalendarEvent, now = Date.now()): boolean {
  return new Date(event.ends_at).getTime() <= now;
}

/** Midnight that starts the local day `days` from today. */
export function startOfDayFromToday(days: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

/** "3 min ago", "2 h ago", "Dec 3". */
export function relativeTime(iso: string | null, now = Date.now()): string {
  if (!iso) return 'never';
  const diff = now - new Date(iso).getTime();
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)} min ago`;
  if (diff < DAY_MS) return `${Math.round(diff / 3_600_000)} h ago`;
  return dayFmt.format(new Date(iso));
}
