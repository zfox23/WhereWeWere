/**
 * Google Activity — what a Google Flights entry says (pure).
 *
 * The entry's link carries the whole search in its `tfs` parameter: URL-safe
 * base64 of a protobuf message. Reverse-engineered from real exports:
 *
 *   1: 12                      (version)
 *   3: leg, repeated           2: date "YYYY-MM-DD"
 *                              4: segment, repeated (viewed flights only):
 *                                 1 from IATA, 2 date, 3 to IATA, 5 airline, 6 flight number
 *                              5: max stops (varint)
 *                              13: origin       { 1: place type, 2: IATA code or /m/ id }
 *                              14: destination  (same)
 *   8: passenger, repeated     1 adult, 2 child, 3 infant in seat, 4 infant on lap
 *   9: cabin                   1 economy, 2 premium economy, 3 business, 4 first
 *   10: currency               "USD"
 *
 * Place types: 1 airport, 2 city (Knowledge Graph /m/ id), 3 region.
 * A leg with no destination is an "anywhere" search ("SFO to ?").
 */

export type PlaceType = 'airport' | 'city' | 'region';

export interface FlightPlace {
  type: PlaceType;
  /** IATA code for airports, a /m/ id for cities and regions. */
  id: string;
}

export interface FlightSegment {
  from: string;
  to: string;
  date: string | null;
  airline: string | null;
  number: string | null;
}

export interface FlightLeg {
  date: string | null;
  from: FlightPlace | null;
  to: FlightPlace | null;
  segments: FlightSegment[];
}

export interface FlightLink {
  legs: FlightLeg[];
  passengers: number;
  cabin: 'economy' | 'premium_economy' | 'business' | 'first' | null;
  currency: string | null;
}

// ---------------------------------------------------------------------------
// A minimal protobuf reader
// ---------------------------------------------------------------------------

type Field = { n: number; wire: number; varint?: number; bytes?: Uint8Array };

class ProtoError extends Error {}

function readFields(buf: Uint8Array): Field[] {
  const out: Field[] = [];
  let i = 0;
  const varint = (): number => {
    let result = 0;
    let shift = 0;
    for (;;) {
      if (i >= buf.length) throw new ProtoError('truncated varint');
      const b = buf[i++];
      result += (b & 0x7f) * 2 ** shift;
      shift += 7;
      if (b < 0x80) return result;
      if (shift > 56) throw new ProtoError('varint too long');
    }
  };
  while (i < buf.length) {
    const key = varint();
    const n = Math.floor(key / 8);
    const wire = key % 8;
    if (n === 0) throw new ProtoError('field 0');
    if (wire === 0) out.push({ n, wire, varint: varint() });
    else if (wire === 2) {
      const len = varint();
      if (i + len > buf.length) throw new ProtoError('truncated bytes');
      out.push({ n, wire, bytes: buf.subarray(i, i + len) });
      i += len;
    } else if (wire === 1) i += 8;
    else if (wire === 5) i += 4;
    else throw new ProtoError(`wire type ${wire}`);
  }
  if (i !== buf.length) throw new ProtoError('trailing bytes');
  return out;
}

const decoder = new TextDecoder('utf-8', { fatal: false });
const str = (f: Field | undefined): string | null => (f?.bytes ? decoder.decode(f.bytes) : null);
const first = (fields: Field[], n: number) => fields.find((f) => f.n === n);

function base64UrlBytes(text: string): Uint8Array | null {
  const clean = text.replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, '');
  if (!clean) return null;
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
  try {
    return new Uint8Array(Buffer.from(padded, 'base64'));
  } catch {
    return null;
  }
}

const IATA = /^[A-Z0-9]{3}$/;
const MID = /^\/[mg]\/[0-9a-z_]+$/;

function place(bytes: Uint8Array | undefined): FlightPlace | null {
  if (!bytes) return null;
  const fields = readFields(bytes);
  const typeNum = first(fields, 1)?.varint;
  const id = str(first(fields, 2))?.trim() ?? '';
  if (!id) return null;
  if (IATA.test(id) && (typeNum === 1 || typeNum === undefined)) return { type: 'airport', id };
  if (MID.test(id)) return { type: typeNum === 3 ? 'region' : 'city', id };
  if (IATA.test(id)) return { type: 'airport', id };
  return null;
}

const CABINS: FlightLink['cabin'][] = [null, 'economy', 'premium_economy', 'business', 'first'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Decode a Google Flights link (null when it has no readable `tfs`). */
export function decodeFlightLink(url: string | null): FlightLink | null {
  if (!url) return null;
  let tfs: string | null = null;
  try {
    tfs = new URL(url).searchParams.get('tfs');
  } catch {
    const m = /[?&]tfs=([^&#]+)/.exec(url);
    tfs = m ? decodeURIComponent(m[1]) : null;
  }
  if (!tfs) return null;
  const bytes = base64UrlBytes(tfs);
  if (!bytes) return null;
  try {
    const top = readFields(bytes);
    const legs: FlightLeg[] = [];
    for (const f of top) {
      if (f.n !== 3 || !f.bytes) continue;
      const lf = readFields(f.bytes);
      const date = str(first(lf, 2));
      const segments: FlightSegment[] = [];
      for (const s of lf) {
        if (s.n !== 4 || !s.bytes) continue;
        const sf = readFields(s.bytes);
        const from = str(first(sf, 1));
        const to = str(first(sf, 3));
        if (!from || !to || !IATA.test(from) || !IATA.test(to)) continue;
        const sd = str(first(sf, 2));
        segments.push({
          from,
          to,
          date: sd && DATE.test(sd) ? sd : null,
          airline: str(first(sf, 5)),
          number: str(first(sf, 6)),
        });
      }
      legs.push({
        date: date && DATE.test(date) ? date : null,
        from: place(first(lf, 13)?.bytes),
        to: place(first(lf, 14)?.bytes),
        segments,
      });
    }
    if (legs.length === 0) return null;
    const cabin = first(top, 9)?.varint;
    const currency = str(first(top, 10));
    return {
      legs,
      passengers: top.filter((f) => f.n === 8 && f.wire === 0).length,
      cabin: cabin != null ? CABINS[cabin] ?? null : null,
      currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : null,
    };
  } catch (err) {
    if (err instanceof ProtoError) return null;
    throw err;
  }
}

// ---------------------------------------------------------------------------
// The entry's text
// ---------------------------------------------------------------------------

export type FlightTripType = 'round_trip' | 'one_way' | 'multi_city';

export interface FlightTitle {
  kind: 'search' | 'view';
  trip: FlightTripType | null;
  /** Names as written for the first leg ("San Francisco", "LIS"; "?" becomes null). */
  from: string | null;
  to: string | null;
  /** Viewed flights: the airline ("United", "Multiple airlines"). */
  airline: string | null;
}

/**
 * Read an entry's text:
 *   "Searched for flights from Kalamazoo to DEN on Mar 3, 2027 returning Mar 9, 2027"
 *   "Searched for flights from BOS to SFO on Feb 2, 2020"
 *   "Searched for multi-city flights from ORD to DEN and 2 other destinations from ..."
 *   "Searched for flights from SFO to ? on Dec 5, 2018 returning Dec 9, 2018"
 *   "Viewed flight on United" / "Multiple airlines"
 * Anything else is a search when its link has legs.
 */
export function parseFlightTitle(title: string): FlightTitle {
  const t = title.replace(/\s+/g, ' ').trim();
  const search = /^Searched for (multi-city )?flights? from (.+?) to (.+?)(?: and \d+ other destinations?)?(?: (?:on|from) [A-Z][a-z]{2,8}\.? \d{1,2}, \d{4}.*)?$/.exec(t);
  if (search) {
    const multi = Boolean(search[1]);
    const returning = / returning /.test(t);
    const clean = (s: string) => (s.trim() === '?' ? null : s.trim());
    return {
      kind: 'search',
      trip: multi ? 'multi_city' : returning ? 'round_trip' : 'one_way',
      from: clean(search[2]),
      to: clean(search[3]),
      airline: null,
    };
  }
  const viewed = /^Viewed flights? on (.+)$/.exec(t);
  if (viewed) return { kind: 'view', trip: null, from: null, to: null, airline: viewed[1].trim() };
  if (/^Multiple airlines$/i.test(t)) return { kind: 'view', trip: null, from: null, to: null, airline: 'Multiple airlines' };
  return { kind: 'search', trip: null, from: null, to: null, airline: null };
}

/** Trip type from the legs, when the text doesn't say. */
export function tripTypeOf(link: FlightLink | null): FlightTripType | null {
  if (!link) return null;
  if (link.legs.length === 1) return 'one_way';
  if (link.legs.length === 2) {
    const [a, b] = link.legs;
    if (a.from && b.to && a.from.id === b.to.id) return 'round_trip';
    if (!a.to && !b.from) return 'round_trip';
  }
  return 'multi_city';
}

/**
 * Names for cities and regions (/m/ ids), learned from entries whose text
 * names them ("from San Francisco to LIS": the first leg's origin is /m/0d6lp).
 * The first name seen for an id wins.
 */
export function learnPlaceNames(
  items: { legs: FlightLeg[]; from_name: string | null; to_name: string | null }[],
): Map<string, string> {
  const names = new Map<string, string>();
  const learn = (place: FlightPlace | null | undefined, name: string | null) => {
    if (!place || !name || place.type === 'airport' || names.has(place.id)) return;
    names.set(place.id, name);
  };
  for (const item of items) {
    const leg = item.legs[0];
    if (!leg) continue;
    learn(leg.from, item.from_name);
    learn(leg.to, item.to_name);
  }
  return names;
}
