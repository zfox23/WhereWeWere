/**
 * Health plugin — timezones for incoming records.
 *
 * Health Connect gives a record the UTC offset its source wrote (`+02:00`),
 * not a zone name, and bucketed series carry no offset at all. The timeline
 * and day summaries need an IANA zone, so each moment gets the zone of the
 * user's latest check-in at or before it (the core timezone anchors) when
 * that zone agrees with the record's offset; a record whose offset disagrees
 * (travel without check-ins) gets a fixed-offset zone instead.
 */

import { isValidTimeZone } from 'wwp-shared';
import { timezoneAt } from '../../../server/src/services/timezoneAnchors';
import type { ZoneResolver } from './ingest';

const formatters = new Map<string, Intl.DateTimeFormat>();

/** A zone's UTC offset in minutes at a moment (e.g. 120 for CEST). */
export function zoneOffsetMinutes(timezone: string, atMs: number): number {
  let fmt = formatters.get(timezone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', { timeZone: timezone, timeZoneName: 'longOffset' });
    formatters.set(timezone, fmt);
  }
  const name = fmt.formatToParts(new Date(atMs)).find((p) => p.type === 'timeZoneName')?.value ?? '';
  const m = /GMT([+-])(\d{1,2})(?::?(\d{2}))?/.exec(name);
  if (!m) return 0;
  const minutes = Number(m[2]) * 60 + Number(m[3] ?? 0);
  return m[1] === '-' ? -minutes : minutes;
}

/** '+02:00' / '-05:30' / 'Z' as minutes east of UTC; null when unreadable. */
export function parseZoneOffset(offset: string | null): number | null {
  if (!offset) return null;
  if (offset === 'Z' || offset === 'z') return 0;
  const m = /^([+-])(\d{2}):?(\d{2})(?::?\d{2})?$/.exec(offset.trim());
  if (!m) return null;
  const minutes = Number(m[2]) * 60 + Number(m[3]);
  return m[1] === '-' ? -minutes : minutes;
}

/** A fixed-offset IANA zone for whole-hour offsets ('Etc/GMT-2' is UTC+2). */
export function fixedOffsetZone(minutes: number): string | null {
  if (minutes === 0) return 'UTC';
  if (minutes % 60 !== 0) return null;
  const hours = minutes / 60;
  const zone = `Etc/GMT${hours > 0 ? '-' : '+'}${Math.abs(hours)}`;
  return isValidTimeZone(zone) ? zone : null;
}

/**
 * A resolver over pre-loaded anchors (sorted ascending). Pure, for tests;
 * the payload queue builds one per run from the user's check-in anchors.
 */
export function zoneResolver(anchors: { at: number; timezone: string }[], fallback: string): ZoneResolver {
  const base = isValidTimeZone(fallback) ? fallback : 'UTC';
  return (atMs, zoneOffset) => {
    const anchored = timezoneAt(anchors, atMs, base);
    const offset = parseZoneOffset(zoneOffset);
    if (offset == null) return anchored;
    if (zoneOffsetMinutes(anchored, atMs) === offset) return anchored;
    return fixedOffsetZone(offset) ?? anchored;
  };
}
