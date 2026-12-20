/**
 * Google Activity — airports (OurAirports, public domain; built by
 * scripts/build-flights-data.mjs into ../data/airports.json).
 */

import fs from 'fs';
import path from 'path';

export interface Airport {
  code: string;
  lat: number;
  lng: number;
  name: string;
  city: string | null;
  country: string | null;
  /** 3 large, 2 medium, 1 small. */
  size: number;
}

type Row = [number, number, string, string | null, string | null, number];

let byCode: Map<string, Airport> | null = null;
let byCity: Map<string, Airport[]> | null = null;

function dataFile(): string {
  const candidates = [
    path.resolve(__dirname, '../data/airports.json'),
    path.resolve(process.cwd(), 'plugins/google_activity/data/airports.json'),
    path.resolve(process.cwd(), '../plugins/google_activity/data/airports.json'),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error('airports.json is missing (run scripts/build-flights-data.mjs)');
  return found;
}

/** Lower case, no accents or punctuation: how city names are compared. */
export function normalizeCityName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\bsaint\b/g, 'st')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function load(): void {
  if (byCode) return;
  const raw = JSON.parse(fs.readFileSync(dataFile(), 'utf8')) as Record<string, Row>;
  byCode = new Map();
  byCity = new Map();
  for (const [code, [lat, lng, name, city, country, size]] of Object.entries(raw)) {
    const a: Airport = { code, lat, lng, name, city, country, size };
    byCode.set(code, a);
    if (!city) continue;
    // "Cincinnati / Covington" is both cities.
    for (const part of city.split(/\s*[/,(]\s*/)) {
      const key = normalizeCityName(part);
      if (!key) continue;
      const list = byCity.get(key) ?? [];
      list.push(a);
      byCity.set(key, list);
    }
  }
}

export function airportByCode(code: string): Airport | null {
  load();
  return byCode!.get(code.toUpperCase()) ?? null;
}

/** The main airport of a city by name (the biggest; null when no airport names it). */
export function airportForCity(name: string): Airport | null {
  load();
  const list = byCity!.get(normalizeCityName(name));
  if (!list?.length) return null;
  return [...list].sort((a, b) => b.size - a.size || a.code.localeCompare(b.code))[0];
}

/** Distance in km. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
