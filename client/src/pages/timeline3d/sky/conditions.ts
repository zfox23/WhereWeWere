/**
 * The sky's conditions at a moment (see skyState.ts) from the day weather
 * the timeline loads: where you were that day (the weather is for where you
 * were at noon) and the hour's weather code, in that place's time zone.
 */

import type { WeatherSummary } from '../../../../../plugins/location/ui/weatherFormat';
import type { SkyConditions } from './skyState';
import { DAY_MS, startOfLocalDay } from '../timeScale';

/** Days either side to borrow a location from when a day has none. */
const BORROW_DAYS = 3;

const formatters = new Map<string, Intl.DateTimeFormat | null>();

/** Local hour and minute of `ms` in an IANA time zone (the browser's when unknown). */
export function localClock(ms: number, timeZone: string | null | undefined): { hour: number; minute: number } {
  if (timeZone) {
    let f = formatters.get(timeZone);
    if (f === undefined) {
      try {
        f = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', hour: 'numeric', minute: 'numeric' });
      } catch {
        f = null;
      }
      formatters.set(timeZone, f);
    }
    if (f) {
      let hour = 0;
      let minute = 0;
      for (const p of f.formatToParts(ms)) {
        if (p.type === 'hour') hour = Number(p.value) % 24;
        else if (p.type === 'minute') minute = Number(p.value);
      }
      return { hour, minute };
    }
  }
  const d = new Date(ms);
  return { hour: d.getHours(), minute: d.getMinutes() };
}

const hasPlace = (w: WeatherSummary | undefined): w is WeatherSummary & { latitude: number; longitude: number } =>
  !!w && typeof w.latitude === 'number' && typeof w.longitude === 'number';

/**
 * Conditions at any moment from `weatherOn(dayStart)` (a day's weather by
 * its local midnight, once loaded). Null when no day nearby says where you
 * were.
 */
export function skyConditionsFrom(weatherOn: (dayStart: number) => WeatherSummary | undefined): (ms: number) => SkyConditions | null {
  return (ms) => {
    const day = startOfLocalDay(ms);
    const w = weatherOn(day);
    let place = hasPlace(w) ? w : undefined;
    for (let k = 1; !place && k <= BORROW_DAYS; k++) {
      const before = weatherOn(startOfLocalDay(day - k * DAY_MS + DAY_MS / 2));
      const after = weatherOn(startOfLocalDay(day + k * DAY_MS + DAY_MS / 2));
      place = hasPlace(before) ? before : hasPlace(after) ? after : undefined;
    }
    if (!place) return null;
    const { hour, minute } = localClock(ms, w?.timezone ?? place.timezone);
    const codes = w?.hourly_codes;
    const code = codes?.[hour] ?? w?.code ?? null;
    let nextCode = codes?.[hour + 1];
    if (nextCode === undefined && w) {
      const tomorrow = weatherOn(startOfLocalDay(day + DAY_MS + DAY_MS / 2));
      nextCode = tomorrow?.hourly_codes?.[0] ?? tomorrow?.code;
    }
    return {
      latitude: place.latitude,
      longitude: place.longitude,
      code,
      nextCode: nextCode ?? code,
      hourFraction: minute / 60,
    };
  };
}
