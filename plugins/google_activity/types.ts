/**
 * Google Activity — types shared by the server and the client. Kept free of
 * Node and server imports: the client's build type-checks this file.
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

export type FlightTripType = 'round_trip' | 'one_way' | 'multi_city';

/** What's stored in `details` for a Flights entry. */
export interface FlightDetails {
  trip: FlightTripType | null;
  /** Names as the entry wrote them for the first leg ("San Francisco", "LIS"). */
  from_name: string | null;
  to_name: string | null;
  /** Viewed flights: the airline as written. */
  airline: string | null;
  legs: FlightLeg[];
  passengers: number;
  cabin: string | null;
  currency: string | null;
}

export interface ToyPlace {
  id: string;
  label: string;
  code: string | null;
  lat: number;
  lng: number;
  searches: number;
  days: number;
  routes: number;
  /** Every code and name that fell in this place (for calendar matching). */
  aliases: string[];
}

export interface ToyRoute {
  key: string;
  a: string;
  b: string;
  searches: number;
  days: number;
  first: string;
  last: string;
}

export interface ToyThread {
  route: string;
  date: string;
  searches: number;
}

export interface ToyDay {
  date: string;
  searches: number;
  routes: string[];
}

export interface TripCandidate {
  key: string;
  origin: string;
  dest: string;
  depart: string;
  /** null for one-way searches. */
  return: string | null;
  searches: number;
  first_searched: string;
}

export interface ToyStats {
  searches: number;
  days: number;
  routes: number;
  places: number;
  /** Searches whose route couldn't be placed (e.g. "SFO to ?"). */
  unplaced: number;
  first: string | null;
  last: string | null;
  busiest_day: string | null;
  busiest_count: number;
  gap_days: number;
  gap_from: string | null;
  gap_to: string | null;
  peak_hour: number | null;
  late_share: number;
}

export interface FlightsModel {
  places: ToyPlace[];
  routes: ToyRoute[];
  threads: ToyThread[];
  days: ToyDay[];
  candidates: TripCandidate[];
  stats: ToyStats;
}

export interface TakenTrip {
  id: string;
  origin: string;
  dest: string;
  depart: string;
  return: string | null;
  /** Candidate searches this trip stands for. */
  candidates: number;
  evidence: {
    sightings: number;
    kinds: string[];
    first_seen: string | null;
    last_seen: string | null;
    calendar: string[];
  };
}

export interface TripVerdict {
  key: string;
  taken: boolean;
  trip: string | null;
}

/** The rough area Google recorded with a search. Its guess, never used as my location. */
export interface SearchLocation {
  latitude: number;
  longitude: number;
  zoom: number | null;
  /** In Google's words: "From your device", "From your places (Home)", "Based on your past activity". */
  source: string | null;
}

/** What's stored in `details` for a Google search. */
export interface SearchDetails {
  /** What was typed. */
  query: string;
  /** Places Google showed with the results (not opened): a hint about what was meant. */
  places?: string[];
  location?: SearchLocation;
}

/** What's stored in `details` for a visited result. */
export interface VisitDetails {
  /** null when Google only kept the address. */
  page_title: string | null;
  /** Opened from an ad. */
  ad: boolean;
}
