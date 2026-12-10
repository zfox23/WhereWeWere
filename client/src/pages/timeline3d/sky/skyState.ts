/**
 * Which sky photos show at a moment: the time of day (from where the sun
 * really was) and the weather (the hour's, from Open-Meteo), blended.
 *
 * The skies form a grid, phase × weather (see skyManifest.json, built by
 * scripts/build-skies.mjs). At any moment up to two cells show, crossfaded:
 * across dawn and dusk the phase blends, and around an hour whose weather
 * changes the weather does.
 */

import { sunPosition } from './astro';

export type SkyPhase = 'day' | 'twilight' | 'night';
export type SkyWeather = 'clear' | 'partly' | 'overcast' | 'fog' | 'rain' | 'snow' | 'storm';

export const SKY_PHASES: SkyPhase[] = ['day', 'twilight', 'night'];
export const SKY_WEATHERS: SkyWeather[] = ['clear', 'partly', 'overcast', 'fog', 'rain', 'snow', 'storm'];

export function skyKey(phase: SkyPhase, weather: SkyWeather): string {
  return `${phase}-${weather}`;
}

/** The sky for a WMO weather code (as Open-Meteo gives them); clear when unknown. */
export function weatherForCode(code: number | null | undefined): SkyWeather {
  if (code == null) return 'clear';
  if (code <= 1) return 'clear';
  if (code === 2) return 'partly';
  if (code === 3) return 'overcast';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'clear';
}

function smooth(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/** How much of each phase shows at this sun altitude (degrees); they add up to 1. */
export function phaseWeights(sunAltitude: number): Record<SkyPhase, number> {
  // Day from well up; night once the sky is properly dark (past civil
  // twilight); twilight between, fullest just round sunset.
  const day = smooth((sunAltitude - 1) / 9);
  const night = smooth((-sunAltitude - 5) / 7);
  return { day, night, twilight: Math.max(0, 1 - day - night) };
}

/** How bright the stars are at this sun altitude (0..1), before clouds. */
export function starVisibility(sunAltitude: number): number {
  return smooth((-sunAltitude - 4) / 10);
}

/** What the sky needs to know about where you were. */
export interface SkyConditions {
  latitude: number;
  longitude: number;
  /** The weather this hour, and the next hour's, and how far through the hour (0..1). */
  code: number | null;
  nextCode: number | null;
  hourFraction: number;
}

export interface SkyLayer {
  key: string;
  weight: number;
}

export interface SkyMix {
  /** One or two skies, weights adding to 1, heaviest first. */
  layers: SkyLayer[];
  sun: { altitude: number; azimuth: number };
  /** Where (degrees from north) the photos put their sun: see skyTurn. */
  turn: number;
  stars: number;
}

/** How far (degrees) the photos' sun sways either side of the noon sun's direction over a day. */
export const SKY_SWAY_DEG = 30;

/**
 * Where the sky photos put their sun (degrees from north): where the noon
 * sun is (south in the north, north in the south), swaying gently east in
 * the morning and west in the evening. Following the real sun turned the
 * whole sky round by half a turn a day, which spun past when scrolling.
 */
export function skyTurn(latitude: number, hourAngle: number): number {
  const noon = latitude >= 0 ? 180 : 0;
  const sway = SKY_SWAY_DEG * Math.sin((hourAngle * Math.PI) / 180);
  // The sun moves westward: clockwise seen from the north, anticlockwise from the south.
  return noon + (latitude >= 0 ? sway : -sway);
}

/** The skies to show at `ms`. */
export function skyMix(ms: number, c: SkyConditions): SkyMix {
  const sun = sunPosition(ms, c.latitude, c.longitude);
  const phases = phaseWeights(sun.altitude);
  const now = weatherForCode(c.code);
  const next = weatherForCode(c.nextCode);
  // The last part of the hour turns toward the next hour's weather.
  const toward = now === next ? 0 : smooth((c.hourFraction - 0.6) / 0.4);
  const weathers: [SkyWeather, number][] = toward > 0 ? [[now, 1 - toward], [next, toward]] : [[now, 1]];
  const cells: SkyLayer[] = [];
  for (const phase of SKY_PHASES) {
    if (phases[phase] <= 0) continue;
    for (const [w, ww] of weathers) {
      const weight = phases[phase] * ww;
      if (weight > 0) cells.push({ key: skyKey(phase, w), weight });
    }
  }
  cells.sort((a, b) => b.weight - a.weight);
  const layers = cells.slice(0, 2);
  const total = layers.reduce((s, l) => s + l.weight, 0) || 1;
  for (const l of layers) l.weight /= total;
  return { layers, sun, turn: skyTurn(c.latitude, sun.hourAngle), stars: starVisibility(sun.altitude) };
}
