/**
 * Calendar plugin — reading ICS feeds.
 *
 * `parseCalendar` turns an iCalendar text (RFC 5545) into event instances:
 * repeating events are expanded (RRULE, RDATE, EXDATE, moved or cancelled
 * instances via RECURRENCE-ID) inside a window around now. ical.js expands
 * repeats in each event's own timezone, from the VTIMEZONE definitions the
 * feed ships, so a weekly 9:00 meeting stays at 9:00 across DST changes.
 *
 * Times without a usable zone (floating times, all-day dates, a TZID with no
 * VTIMEZONE that isn't an IANA name) are read in `fallbackTz`: the calendar's
 * own zone (X-WR-TIMEZONE), else the caller's (the user's latest zone).
 *
 * Cancelled events and events the user declined (an ATTENDEE matching
 * `selfEmails` with PARTSTAT=DECLINED) are left out.
 *
 * Everything here is synchronous: ical.js keeps registered timezones in one
 * global service, and a synchronous parse can't interleave with another.
 */

import ICAL from 'ical.js';
import { isValidTimeZone, wallTimeToUtcMs } from 'wwp-shared';
import { parseHtml, textContent } from '../../../server/src/services/htmlToMarkdown';

export interface ParsedInstance {
  uid: string;
  /** '' for a one-off event; the instance's original start for repeats. */
  instance_key: string;
  title: string;
  description: string | null;
  location: string | null;
  starts_at: Date;
  ends_at: Date;
  all_day: boolean;
  /** YYYY-MM-DD (all-day only). */
  start_date: string | null;
  /** YYYY-MM-DD, exclusive (all-day only). */
  end_date: string | null;
  timezone: string | null;
  recurring: boolean;
  status: string | null;
}

export interface ParsedCalendar {
  name: string | null;
  /** The calendar's own IANA zone, when it names one. */
  timezone: string | null;
  instances: ParsedInstance[];
  /** Earliest instance start, or null when the feed has none in the window. */
  earliest: Date | null;
  /** True when the instance cap cut the expansion short. */
  truncated: boolean;
}

export interface ParseOptions {
  windowStart: Date;
  windowEnd: Date;
  /** The user's addresses on this calendar (for declined invitations). */
  selfEmails?: string[];
  /** Zone for times that carry none, when the calendar names none either. */
  fallbackTz?: string;
  /** Most instances kept in total. */
  maxInstances?: number;
  /** Most occurrences one repeating event is iterated through. */
  maxStepsPerSeries?: number;
}

export const MAX_DESCRIPTION = 10_000;
const MAX_TITLE = 500;
const MAX_LOCATION = 1_000;
const DAY_MS = 86_400_000;

/** A feed URL as fetched: webcal(s):// becomes https://; only http(s) is accepted. */
export function normalizeIcsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/^webcals?:\/\//i, 'https://');
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  return url.toString();
}

/** A secret URL made safe to show: scheme and host, then the last 4 characters. */
export function maskUrl(raw: string): string {
  try {
    const url = new URL(raw);
    const rest = `${url.pathname}${url.search}`.replace(/\/+$/, '');
    const tail = rest.length > 4 ? rest.slice(-4) : '';
    return `${url.protocol}//${url.host}/…${tail}`;
  } catch {
    return '…';
  }
}

/** True when the text starts like an iCalendar file. */
export function looksLikeIcs(text: string): boolean {
  return /^﻿?\s*BEGIN:VCALENDAR/i.test(text);
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function dateString(t: ICAL.Time): string {
  return `${t.year}-${pad(t.month)}-${pad(t.day)}`;
}

function addDaysToDateString(date: string, days: number): string {
  const ms = Date.parse(`${date}T00:00:00Z`) + days * DAY_MS;
  return new Date(ms).toISOString().slice(0, 10);
}

/** The zone a time is really in, or null for floating / unknown zones. */
function knownZone(t: ICAL.Time): string | null {
  const tzid = t.zone?.tzid;
  if (!tzid || tzid === 'floating') return null;
  return tzid;
}

/** The instant (ms) a time stands for. */
function timeToMs(t: ICAL.Time, fallbackTz: string): number {
  if (t.isDate) {
    return wallTimeToUtcMs(t.year, t.month, t.day, 0, 0, 0, 0, fallbackTz);
  }
  if (knownZone(t)) return t.toUnixTime() * 1000;
  // Floating, or a TZID the feed didn't define: an IANA name we can still use.
  const named = (t as unknown as { timezone?: string }).timezone;
  const zone = named && isValidTimeZone(named) ? named : fallbackTz;
  return wallTimeToUtcMs(t.year, t.month, t.day, t.hour, t.minute, t.second, 0, zone);
}

/** The IANA zone to label an event with. */
function eventZone(t: ICAL.Time, fallbackTz: string): string {
  const tzid = knownZone(t) ?? (t as unknown as { timezone?: string }).timezone ?? null;
  if (tzid === 'UTC' || tzid === 'Z') return fallbackTz;
  return tzid && isValidTimeZone(tzid) ? tzid : fallbackTz;
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\r\n?/g, '\n').trim();
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Plain-text description: HTML (Google sends some) is reduced to its text. */
export function plainDescription(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  let text = raw;
  if (/<[a-z][^>]*>/i.test(text)) {
    text = textContent(parseHtml(text.replace(/<\/(p|div|li|h\d)>/gi, '$&\n')));
  }
  text = text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  return cleanText(text, MAX_DESCRIPTION);
}

function isCancelled(component: ICAL.Component): boolean {
  const status = component.getFirstPropertyValue('status');
  return typeof status === 'string' && status.toUpperCase() === 'CANCELLED';
}

function declinedBy(component: ICAL.Component, selfEmails: Set<string>): boolean {
  if (selfEmails.size === 0) return false;
  for (const attendee of component.getAllProperties('attendee')) {
    const value = String(attendee.getFirstValue() ?? '').replace(/^mailto:/i, '').trim().toLowerCase();
    if (!selfEmails.has(value)) continue;
    const partstat = String(attendee.getParameter('partstat') ?? '').toUpperCase();
    if (partstat === 'DECLINED') return true;
  }
  return false;
}

function statusOf(component: ICAL.Component): string | null {
  const status = component.getFirstPropertyValue('status');
  return typeof status === 'string' ? status.toUpperCase() : null;
}

/** Stable key of a repeat's instance: its original start. */
function instanceKey(recurrenceId: ICAL.Time, fallbackTz: string): string {
  if (recurrenceId.isDate) return dateString(recurrenceId);
  return new Date(timeToMs(recurrenceId, fallbackTz)).toISOString();
}

interface Built {
  instance: ParsedInstance;
  endMs: number;
}

function buildInstance(
  item: ICAL.Event,
  start: ICAL.Time,
  end: ICAL.Time | null,
  key: string,
  recurring: boolean,
  fallbackTz: string,
): Built {
  const allDay = start.isDate;
  const zone = allDay ? fallbackTz : eventZone(start, fallbackTz);
  const startMs = timeToMs(start, fallbackTz);
  let startDate: string | null = null;
  let endDate: string | null = null;
  let endMs: number;
  if (allDay) {
    startDate = dateString(start);
    endDate = end && end.isDate ? dateString(end) : null;
    if (!endDate || endDate <= startDate) endDate = addDaysToDateString(startDate, 1);
    endMs = wallTimeToUtcMs(
      Number(endDate.slice(0, 4)), Number(endDate.slice(5, 7)), Number(endDate.slice(8, 10)), 0, 0, 0, 0, fallbackTz,
    );
  } else {
    endMs = end ? timeToMs(end, fallbackTz) : startMs;
    if (!(endMs >= startMs)) endMs = startMs;
  }
  return {
    endMs,
    instance: {
      uid: item.uid,
      instance_key: key,
      title: cleanText(item.summary, MAX_TITLE) ?? '',
      description: plainDescription(item.description),
      location: cleanText(item.location, MAX_LOCATION),
      starts_at: new Date(startMs),
      ends_at: new Date(endMs),
      all_day: allDay,
      start_date: startDate,
      end_date: endDate,
      timezone: zone,
      recurring,
      status: statusOf(item.component),
    },
  };
}

function registerTimezones(root: ICAL.Component): string | null {
  let first: string | null = null;
  for (const vtz of root.getAllSubcomponents('vtimezone')) {
    try {
      const tzid = vtz.getFirstPropertyValue('tzid');
      if (typeof tzid !== 'string' || !tzid) continue;
      ICAL.TimezoneService.register(vtz);
      if (!first && isValidTimeZone(tzid)) first = tzid;
    } catch {
      // A broken VTIMEZONE: its events fall back to the calendar zone.
    }
  }
  return first;
}

/** Parse an ICS text into event instances inside the window. Throws on text that isn't iCalendar. */
export function parseCalendar(text: string, opts: ParseOptions): ParsedCalendar {
  if (!looksLikeIcs(text)) throw new Error('Not an iCalendar file');
  const jcal = ICAL.parse(text.replace(/^﻿/, ''));
  const roots = (Array.isArray(jcal[0]) ? jcal : [jcal]) as unknown[];
  const root = new ICAL.Component(roots[0] as ConstructorParameters<typeof ICAL.Component>[0]);

  const vtzZone = registerTimezones(root);
  const wrZone = root.getFirstPropertyValue('x-wr-timezone');
  const calendarTz = typeof wrZone === 'string' && isValidTimeZone(wrZone) ? wrZone : vtzZone;
  const fallbackTz = calendarTz ?? (opts.fallbackTz && isValidTimeZone(opts.fallbackTz) ? opts.fallbackTz : 'UTC');
  const nameValue = root.getFirstPropertyValue('x-wr-calname');
  const name = typeof nameValue === 'string' && nameValue.trim() ? nameValue.trim() : null;

  const windowStart = opts.windowStart.getTime();
  const windowEnd = opts.windowEnd.getTime();
  const maxInstances = opts.maxInstances ?? 25_000;
  const maxSteps = opts.maxStepsPerSeries ?? 50_000;
  const selfEmails = new Set((opts.selfEmails ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean));

  // Group components by UID: the master and its RECURRENCE-ID overrides.
  const masters = new Map<string, ICAL.Component>();
  const overrides = new Map<string, ICAL.Component[]>();
  for (const vevent of root.getAllSubcomponents('vevent')) {
    const uid = vevent.getFirstPropertyValue('uid');
    if (typeof uid !== 'string' || !uid) continue;
    if (vevent.hasProperty('recurrence-id')) {
      const list = overrides.get(uid) ?? [];
      list.push(vevent);
      overrides.set(uid, list);
    } else if (!masters.has(uid)) {
      masters.set(uid, vevent);
    }
  }

  const instances: ParsedInstance[] = [];
  const seen = new Set<string>();
  let truncated = false;
  const push = (built: Built, startMs: number) => {
    if (built.endMs < windowStart || startMs > windowEnd) return;
    const key = `${built.instance.uid}\u0000${built.instance.instance_key}`;
    if (seen.has(key)) return;
    seen.add(key);
    instances.push(built.instance);
  };
  const skip = (component: ICAL.Component) => isCancelled(component) || declinedBy(component, selfEmails);

  for (const [uid, master] of masters) {
    if (instances.length >= maxInstances) {
      truncated = true;
      break;
    }
    let event: ICAL.Event;
    try {
      event = new ICAL.Event(master, { exceptions: overrides.get(uid) ?? [], strictExceptions: true });
    } catch {
      continue;
    }
    if (!event.startDate) continue;
    if (!event.isRecurring()) {
      if (skip(master)) continue;
      const built = buildInstance(event, event.startDate, event.endDate ?? null, '', false, fallbackTz);
      push(built, built.instance.starts_at.getTime());
      continue;
    }
    // A cancelled or declined series is skipped whole; its overrides with it.
    if (skip(master)) continue;
    const iterator = event.iterator();
    for (let step = 0; step < maxSteps; step++) {
      const next = iterator.next();
      if (!next) break;
      const occurrenceMs = timeToMs(next, fallbackTz);
      if (occurrenceMs > windowEnd + 366 * DAY_MS) break;
      let details;
      try {
        details = event.getOccurrenceDetails(next);
      } catch {
        continue;
      }
      const item = details.item;
      if (item !== event && skip(item.component)) continue;
      const built = buildInstance(
        item,
        details.startDate,
        details.endDate ?? null,
        instanceKey(details.recurrenceId, fallbackTz),
        true,
        fallbackTz,
      );
      push(built, built.instance.starts_at.getTime());
      if (instances.length >= maxInstances) {
        truncated = true;
        break;
      }
    }
  }

  // Overrides whose series isn't in the feed (shared single instances).
  for (const [uid, list] of overrides) {
    if (masters.has(uid)) continue;
    for (const component of list) {
      if (instances.length >= maxInstances) {
        truncated = true;
        break;
      }
      if (skip(component)) continue;
      try {
        const event = new ICAL.Event(component);
        if (!event.startDate) continue;
        const built = buildInstance(
          event,
          event.startDate,
          event.endDate ?? null,
          instanceKey(event.recurrenceId, fallbackTz),
          true,
          fallbackTz,
        );
        push(built, built.instance.starts_at.getTime());
      } catch {
        // skip unreadable component
      }
    }
  }

  instances.sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime());
  return {
    name,
    timezone: calendarTz,
    instances,
    earliest: instances.length > 0 ? instances[0].starts_at : null,
    truncated,
  };
}
