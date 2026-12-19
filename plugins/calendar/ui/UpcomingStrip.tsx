/**
 * Home's "Upcoming" strip: the next 7 days of calendar events, yours and
 * those of people who share their calendar with you (when Home shows their
 * check-ins). Collapsed to one line by default; the choice is remembered.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronDown, MapPin } from 'lucide-react';
import type { PluginHomeTopProps, PluginHomeSharer } from 'wwp-shared';
import { OwnerDot } from '../../../client/src/sharing/OwnerDot';
import { sharedDetailPath } from '../../../client/src/sharing/SharedCard';
import { calendarApi, type CalendarEvent } from './api';
import { dayLabel, eventDates, isHappening, localDateString, startOfDayFromToday, timeOnDay } from './format';

const EXPANDED_KEY = 'www.calendar.upcoming.expanded';
const DAYS = 7;

export type UpcomingEvent = CalendarEvent & { owner?: PluginHomeSharer };

function readExpanded(): boolean {
  try {
    return localStorage.getItem(EXPANDED_KEY) === '1';
  } catch {
    return false;
  }
}

/** Events grouped by each local date they cover, today first. */
export function groupUpcoming(events: UpcomingEvent[], today: string, days = DAYS): [string, UpcomingEvent[]][] {
  const last = localDateString(startOfDayFromToday(days - 1));
  const byDate = new Map<string, UpcomingEvent[]>();
  for (const event of events) {
    for (const date of eventDates(event)) {
      if (date < today || date > last) continue;
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date)!.push(event);
    }
  }
  const sorted = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b));
  for (const [, list] of sorted) {
    list.sort((a, b) => Number(b.all_day) - Number(a.all_day) || a.starts_at.localeCompare(b.starts_at));
  }
  return sorted;
}

/** The collapsed line: the next thing, then how many more this week. */
export function summaryLine(groups: [string, UpcomingEvent[]][], today: string): string {
  const total = new Set(groups.flatMap(([, list]) => list.map((e) => `${e.owner?.id ?? 'me'}:${e.id}`))).size;
  if (groups.length === 0) return 'Nothing planned this week';
  const [date, list] = groups[0];
  const next = list.find((e) => !e.all_day) ?? list[0];
  const title = next.title || 'Untitled event';
  const when = next.all_day ? dayLabel(date, today) : `${dayLabel(date, today)} ${timeOnDay(next, date)}`;
  const more = total - 1;
  return `${when}: ${title}${more > 0 ? ` · ${more} more this week` : ''}`;
}

function detailPath(event: UpcomingEvent): string {
  return event.owner
    ? sharedDetailPath({ user_id: event.owner.id, type: 'calendar', id: event.id })
    : `/calendar/events/${event.id}`;
}

export function UpcomingStrip({ showMine, sharers }: PluginHomeTopProps) {
  const [events, setEvents] = useState<UpcomingEvent[] | null>(null);
  const [expanded, setExpanded] = useState(readExpanded);
  const sharerKey = sharers.map((s) => s.id).sort().join(',');

  useEffect(() => {
    let cancelled = false;
    const from = new Date();
    const to = startOfDayFromToday(DAYS);
    const loads: Promise<UpcomingEvent[]>[] = [];
    if (showMine) loads.push(calendarApi.upcoming(from, to));
    for (const owner of sharers) {
      loads.push(calendarApi.sharedUpcoming(owner.id, from, to).then((list) => list.map((e) => ({ ...e, owner }))));
    }
    Promise.allSettled(loads).then((results) => {
      if (cancelled) return;
      setEvents(results.flatMap((r) => (r.status === 'fulfilled' && Array.isArray(r.value) ? r.value : [])));
    });
    return () => {
      cancelled = true;
    };
    // sharers is rebuilt on every Home render; its ids are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showMine, sharerKey]);

  const today = localDateString(new Date());
  const groups = useMemo(() => groupUpcoming(events ?? [], today), [events, today]);

  if (!events || groups.length === 0) return null;

  const toggle = () => {
    setExpanded((prev) => {
      try {
        localStorage.setItem(EXPANDED_KEY, prev ? '0' : '1');
      } catch {
        // storage unavailable: remember for this visit only
      }
      return !prev;
    });
  };

  return (
    <section
      aria-label="Upcoming events"
      className="bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3"
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={expanded}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left"
      >
        <CalendarDays size={16} className="shrink-0 text-sky-500" />
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Upcoming</span>
        {!expanded && (
          <span className="min-w-0 flex-1 truncate text-sm text-gray-700 dark:text-gray-200">{summaryLine(groups, today)}</span>
        )}
        {expanded && <span className="flex-1" />}
        <ChevronDown size={16} className={`shrink-0 text-gray-400 transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>
      {expanded && (
        <div className="space-y-3 px-4 pb-3">
          {groups.map(([date, list]) => (
            <div key={date}>
              <h3 className="mb-1 text-xs font-semibold text-gray-500 dark:text-gray-400">{dayLabel(date, today)}</h3>
              <ul className="space-y-1">
                {list.map((event) => (
                  <li key={`${event.owner?.id ?? 'me'}:${event.id}`}>
                    <Link
                      to={detailPath(event)}
                      className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-white/70 dark:hover:bg-gray-800/70"
                    >
                      <span className="h-6 w-1 shrink-0 rounded-full" style={{ backgroundColor: event.color }} aria-hidden />
                      <span className="w-20 shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
                        {isHappening(event) && !event.all_day ? 'Now' : timeOnDay(event, date)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-gray-800 dark:text-gray-100">
                          {event.title || 'Untitled event'}
                        </span>
                        {event.location && (
                          <span className="flex items-center gap-1 truncate text-xs text-gray-400 dark:text-gray-500">
                            <MapPin size={10} className="shrink-0" />
                            <span className="truncate">{event.location.split('\n')[0]}</span>
                          </span>
                        )}
                      </span>
                      {event.owner && <OwnerDot person={event.owner} size={16} />}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
