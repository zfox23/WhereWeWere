/**
 * Google Activity — the Flights toy's data, from the database and the rest
 * of WhereWeWere:
 *
 *   flightsToyData   searches -> places (airports; cities by their airport
 *                    or, failing that, a cached geocode), the model
 *                    (flights.ts) and the toy's saved prose/settings
 *   flightsToyTrips  which searched trips were taken (trips.ts), from where
 *                    the user was (check-ins, photos, imported location
 *                    history, and plugins' locationFixes such as tracks) and
 *                    their calendars (plugins' `planned` hook). Slow the first
 *                    time (photo locations come from Immich), so cached.
 */

import { createHash } from 'crypto';
import { localDateInZone, zoneOffsetMinutes, isValidTimeZone } from 'wwp-shared';
import { query } from '../../../server/src/db';
import { allPlugins, pluginLocationFixes } from '../../../server/src/plugins/registry';
import { loadFixes } from '../../../server/src/services/proximity';
import { searchPlacesByName } from '../../../server/src/services/photon';
import { airportByCode, airportForCity } from './airports';
import { learnPlaceNames, type FlightPlace } from './flightLink';
import { buildFlightsModel, type FlightEntry, type FlightsModel, type ResolvedPlace } from './flights';
import { evaluateTrips, sightingStretches, type CalendarItem, type Sighting, type TakenTrip, type TripVerdict } from './trips';
import type { FlightDetails } from './plan';

/** New geocoder lookups per request at most (the rest wait for the next visit). */
const MAX_GEOCODES = 25;
const TRIPS_TTL_MS = 6 * 60 * 60_000;

export async function loadFlightEntries(userId: string): Promise<FlightEntry[]> {
  const result = await query(
    `SELECT id, kind, occurred_at, timezone, details
       FROM google_activity_entries
      WHERE user_id = $1 AND product = 'flights'
      ORDER BY occurred_at`,
    [userId],
  );
  return result.rows.map((r: any) => {
    const ms = new Date(r.occurred_at).getTime();
    const tz = isValidTimeZone(r.timezone) ? r.timezone : 'UTC';
    const local = new Date(ms + zoneOffsetMinutes(ms, tz) * 60_000);
    return {
      id: String(r.id),
      kind: r.kind === 'view' ? 'view' : 'search',
      occurred_at: new Date(ms).toISOString(),
      timezone: tz,
      local_date: localDateInZone(ms, tz),
      local_hour: local.getUTCHours(),
      details: (r.details ?? { legs: [] }) as FlightDetails,
    };
  });
}

function normalizeQuery(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 200);
}

async function geocodeName(name: string, near: { lat: number; lng: number } | null, budget: { left: number }) {
  const key = normalizeQuery(name);
  const cached = await query(`SELECT latitude, longitude FROM google_activity_geocodes WHERE query = $1`, [key]);
  if (cached.rows.length) {
    const r = cached.rows[0];
    return r.latitude == null ? null : { lat: Number(r.latitude), lng: Number(r.longitude) };
  }
  if (budget.left <= 0) return null;
  budget.left -= 1;
  const [hit] = await searchPlacesByName(name, 1, near ?? undefined);
  await query(
    `INSERT INTO google_activity_geocodes (query, latitude, longitude, name) VALUES ($1, $2, $3, $4)
     ON CONFLICT (query) DO NOTHING`,
    [key, hit?.latitude ?? null, hit?.longitude ?? null, hit?.name ?? null],
  );
  return hit ? { lat: hit.latitude, lng: hit.longitude } : null;
}

/** Every endpoint the searches name, placed where possible. */
export async function resolvePlaces(entries: FlightEntry[]): Promise<{ resolved: Map<string, ResolvedPlace>; names: Map<string, string> }> {
  const names = learnPlaceNames(entries.map((e) => e.details));
  const resolved = new Map<string, ResolvedPlace>();
  const pending: { place: FlightPlace; other: FlightPlace | null }[] = [];
  const queued = new Set<string>();

  for (const e of entries) {
    for (const leg of e.details.legs ?? []) {
      for (const [place, other] of [[leg.from, leg.to], [leg.to, leg.from]] as const) {
        if (!place || resolved.has(place.id)) continue;
        if (place.type === 'airport') {
          const a = airportByCode(place.id);
          if (a) resolved.set(place.id, { id: place.id, lat: a.lat, lng: a.lng, city: a.city?.split(/\s*[/,(]\s*/)[0] ?? null, code: a.code });
          continue;
        }
        const name = names.get(place.id);
        if (!name) continue;
        const a = airportForCity(name);
        if (a) {
          resolved.set(place.id, { id: place.id, lat: a.lat, lng: a.lng, city: name, code: a.code });
          continue;
        }
        if (!queued.has(place.id)) {
          queued.add(place.id);
          pending.push({ place, other });
        }
      }
    }
  }

  // Cities with no airport of their own ("Kalamazoo"): the geocoder, biased
  // toward the search's other end (so Kalamazoo, Michigan for a flight to DEN).
  const budget = { left: MAX_GEOCODES };
  for (const { place, other } of pending) {
    if (resolved.has(place.id)) continue;
    const name = names.get(place.id)!;
    const near = other ? resolved.get(other.id) ?? (other.type === 'airport' ? airportByCode(other.id) : null) : null;
    try {
      const hit = await geocodeName(name, near ? { lat: near.lat, lng: near.lng } : null, budget);
      if (hit) resolved.set(place.id, { id: place.id, lat: hit.lat, lng: hit.lng, city: name, code: null });
    } catch (err) {
      console.warn('Google Activity: geocoding failed for a place:', err instanceof Error ? err.message : err);
    }
  }
  return { resolved, names };
}

export interface FlightsToyData {
  model: FlightsModel;
  views: number;
}

export async function flightsToyData(userId: string): Promise<FlightsToyData> {
  const entries = await loadFlightEntries(userId);
  const { resolved, names } = await resolvePlaces(entries.filter((e) => e.kind === 'search'));
  return { model: buildFlightsModel(entries, resolved, names), views: entries.filter((e) => e.kind === 'view').length };
}

// ---------------------------------------------------------------------------
// Taken trips
// ---------------------------------------------------------------------------

export interface FlightsToyTrips {
  trips: TakenTrip[];
  verdicts: TripVerdict[];
  sources: { sightings: number; calendar_events: number };
  checked_at: string;
}

const tripsCache = new Map<string, { key: string; at: number; value: FlightsToyTrips }>();

/** Forget a user's cached trips (after an import or a delete). */
export function forgetFlightTrips(userId: string): void {
  tripsCache.delete(userId);
}

async function calendarItems(userId: string, fromIso: string, toIso: string): Promise<CalendarItem[]> {
  const out: CalendarItem[] = [];
  for (const plugin of allPlugins()) {
    const hook = plugin.server.planned;
    if (!hook) continue;
    try {
      for (const e of await hook.list(userId, fromIso, toIso)) {
        out.push({ title: e.title, location: e.location, starts_at: e.starts_at, ends_at: e.ends_at, attendance: e.attendance });
      }
    } catch (err) {
      console.error(`Flights toy: planned events (${plugin.id}) failed:`, err);
    }
  }
  return out;
}

export async function flightsToyTrips(userId: string, opts: { refresh?: boolean } = {}): Promise<FlightsToyTrips> {
  const { model } = await flightsToyData(userId);
  const now = Date.now();
  const key = createHash('md5')
    .update(JSON.stringify([model.candidates.map((c) => c.key), model.places.map((p) => [p.id, p.lat, p.lng])]))
    .digest('hex');
  const cached = tripsCache.get(userId);
  if (!opts.refresh && cached && cached.key === key && now - cached.at < TRIPS_TTL_MS) return cached.value;

  const stretches = sightingStretches(model.candidates, now);
  const sightings: Sighting[] = [];
  const access = { userId, viewerId: userId, checkins: true, photos: true, history: true };
  for (const s of stretches) {
    const [fixes, extra] = await Promise.all([loadFixes(access, s.from, s.to), pluginLocationFixes(userId, s.from, s.to)]);
    for (const f of fixes) sightings.push({ t: f.t, lat: f.lat, lng: f.lng, kind: f.kind ?? (f.place != null ? 'checkin' : 'photo') });
    for (const f of extra) sightings.push({ t: f.t, lat: f.lat, lng: f.lng, kind: f.source });
  }
  sightings.sort((a, b) => a.t - b.t);

  let events: CalendarItem[] = [];
  if (stretches.length) {
    events = await calendarItems(userId, new Date(stretches[0].from).toISOString(), new Date(stretches[stretches.length - 1].to).toISOString());
  }
  const { trips, verdicts } = evaluateTrips({ candidates: model.candidates, places: model.places, sightings, events, now });
  const value: FlightsToyTrips = {
    trips,
    verdicts,
    sources: { sightings: sightings.length, calendar_events: events.length },
    checked_at: new Date(now).toISOString(),
  };
  tripsCache.set(userId, { key, at: now, value });
  return value;
}
