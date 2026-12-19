/** My Future — labels and date formatting shared by the tab's pieces. */

import type { FutureHorizon, FutureTone } from '../../api/client';

export const HORIZON_OPTIONS: { value: FutureHorizon; label: string; short: string }[] = [
  { value: 'week', label: 'Next week', short: 'Week' },
  { value: 'month', label: 'Next month', short: 'Month' },
  { value: 'quarter', label: 'Next 3 months', short: '3 months' },
];

export const TONE_OPTIONS: { value: FutureTone; label: string; hint: string }[] = [
  { value: 'coach', label: 'Warm coach', hint: 'Kind, practical encouragement' },
  { value: 'fortune', label: 'Fortune-teller', hint: 'Playful omens, still grounded' },
  { value: 'analytical', label: 'Analytical', hint: 'Numbers and patterns' },
  { value: 'blunt', label: 'Blunt friend', hint: 'Straight talk, no sugar' },
];

export function horizonLabel(h: FutureHorizon): string {
  return HORIZON_OPTIONS.find((o) => o.value === h)?.label ?? h;
}

export function toneLabel(t: FutureTone): string {
  return TONE_OPTIONS.find((o) => o.value === t)?.label ?? t;
}

const MOOD_WORDS = ['awful', 'bad', 'meh', 'good', 'great'];

/** The nearest mood word for a 1–5 value. */
export function moodWord(v: number): string {
  return MOOD_WORDS[Math.min(4, Math.max(0, Math.round(v) - 1))];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Dec 19" from a YYYY-MM-DD string (never through new Date(string), so no zone shift). */
export function shortDate(date: string): string {
  return `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`;
}

/** "Sat Dec 19". */
export function dayLabel(date: string): string {
  const wd = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))).getUTCDay();
  return `${WEEKDAYS[wd]} ${shortDate(date)}`;
}

export function periodLabel(from: string, to: string): string {
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${shortDate(from)}${sameYear ? '' : `, ${from.slice(0, 4)}`} – ${shortDate(to)}, ${to.slice(0, 4)}`;
}

/** "14:30" -> "2:30 PM". */
export function clockLabel(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export const PHASE_LABELS: Record<string, string> = {
  queued: 'Starting…',
  gathering: 'Reading your calendar and history…',
  condensing: 'Condensing your history…',
  writing: 'Writing your forecast…',
  checking: 'Checking it against your calendar…',
};

export function phaseLabel(phase: string | null): string {
  return (phase && PHASE_LABELS[phase]) || 'Working…';
}

export function localTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Today's local date (browser zone). */
export function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
