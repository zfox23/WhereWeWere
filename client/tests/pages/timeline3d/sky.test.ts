import { describe, expect, it } from 'vitest';
import { galacticOf, localSiderealTime, sunPosition, worldToGalactic } from '../../../src/pages/timeline3d/sky/astro';
import { phaseWeights, skyMix, starVisibility, weatherForCode } from '../../../src/pages/timeline3d/sky/skyState';
import { localClock, skyConditionsFrom } from '../../../src/pages/timeline3d/sky/conditions';
import { SKY_MANIFEST } from '../../../src/pages/timeline3d/sky/skyManifest';
import { SKY_PHASES, SKY_WEATHERS, skyKey } from '../../../src/pages/timeline3d/sky/skyState';
import { CLOSE_PITCH_DEG, DEFAULT_PITCH_DEG, MAX_ZOOM, MIN_ZOOM, OVERHEAD_PITCH_DEG, pitchFor } from '../../../src/pages/timeline3d/zoom';
import type { WeatherSummary } from '../../../../plugins/location/ui/weatherFormat';

const DEG = Math.PI / 180;

describe('sunPosition', () => {
  it('puts the midsummer sun high in the south at London noon', () => {
    const sun = sunPosition(Date.UTC(2026, 5, 21, 12, 0), 51.5, -0.13);
    expect(sun.altitude).toBeGreaterThan(60);
    expect(sun.altitude).toBeLessThan(63);
    expect(Math.abs(sun.azimuth - 180)).toBeLessThan(5);
  });

  it('is below the horizon at midnight and rises in the east', () => {
    expect(sunPosition(Date.UTC(2026, 2, 20, 0, 0), 0, 0).altitude).toBeLessThan(-60);
    const dawn = sunPosition(Date.UTC(2026, 2, 20, 6, 10), 0, 0);
    expect(Math.abs(dawn.altitude)).toBeLessThan(3);
    expect(Math.abs(dawn.azimuth - 90)).toBeLessThan(3);
  });
});

describe('worldToGalactic', () => {
  it('finds the north celestial pole where it should be in galactic coordinates', () => {
    const lat = 40;
    const m = worldToGalactic(Date.UTC(2026, 0, 1), lat, -75);
    // North (-z), raised by the latitude.
    const pole: [number, number, number] = [0, Math.sin(lat * DEG), -Math.cos(lat * DEG)];
    const g = galacticOf(m, pole);
    expect(g.l).toBeCloseTo(122.93, 0);
    expect(g.b).toBeCloseTo(27.13, 0);
  });

  it('puts the galactic centre overhead when it crosses the zenith', () => {
    // The galactic centre: RA 266.405°, dec -28.936°. Find when the local
    // sidereal time at longitude 0 matches its RA.
    let ms = Date.UTC(2026, 6, 1);
    const target = 266.405 * DEG;
    for (let i = 0; i < 3; i++) {
      const diff = (((target - localSiderealTime(ms, 0)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      ms += (diff / (2 * Math.PI)) * 86164091;
    }
    const g = galacticOf(worldToGalactic(ms, -28.936, 0), [0, 1, 0]);
    expect(Math.min(g.l, 360 - g.l)).toBeLessThan(0.5);
    expect(Math.abs(g.b)).toBeLessThan(0.5);
  });
});

describe('skyState', () => {
  it('maps weather codes to skies', () => {
    expect(weatherForCode(0)).toBe('clear');
    expect(weatherForCode(2)).toBe('partly');
    expect(weatherForCode(3)).toBe('overcast');
    expect(weatherForCode(45)).toBe('fog');
    expect(weatherForCode(63)).toBe('rain');
    expect(weatherForCode(81)).toBe('rain');
    expect(weatherForCode(73)).toBe('snow');
    expect(weatherForCode(95)).toBe('storm');
    expect(weatherForCode(null)).toBe('clear');
  });

  it('weights phases by the sun, adding to one', () => {
    for (const alt of [-40, -10, -6, -2, 0, 3, 8, 40]) {
      const w = phaseWeights(alt);
      expect(w.day + w.twilight + w.night).toBeCloseTo(1, 6);
    }
    expect(phaseWeights(40).day).toBe(1);
    expect(phaseWeights(-30).night).toBe(1);
    expect(phaseWeights(-2).twilight).toBe(1);
    expect(starVisibility(10)).toBe(0);
    expect(starVisibility(-20)).toBe(1);
  });

  it('crossfades toward the next hour’s weather late in the hour', () => {
    const noon = Date.UTC(2026, 5, 21, 12, 0);
    const base = { latitude: 51.5, longitude: 0, code: 0, nextCode: 63 };
    expect(skyMix(noon, { ...base, hourFraction: 0.2 }).layers).toEqual([{ key: 'day-clear', weight: 1 }]);
    const late = skyMix(noon, { ...base, hourFraction: 0.9 }).layers;
    expect(late.map((l) => l.key).sort()).toEqual(['day-clear', 'day-rain']);
    expect(late.reduce((s, l) => s + l.weight, 0)).toBeCloseTo(1, 6);
  });

  it('has a sky for every cell of the grid', () => {
    for (const p of SKY_PHASES) for (const w of SKY_WEATHERS) expect(SKY_MANIFEST.skies).toHaveProperty(skyKey(p, w));
  });
});

describe('skyConditionsFrom', () => {
  const summary = (over: Partial<WeatherSummary>): WeatherSummary => ({
    final: true, code: 3, tmax: 10, tmin: 2, precip: 0, rain: 0, snow: 0, wind_max: 0, gust_max: 0, humidity_mean: 50,
    sunrise: null, sunset: null, uv_max: 0, ...over,
  });

  it('reads the local hour in the weather’s time zone', () => {
    expect(localClock(Date.UTC(2026, 0, 15, 17, 30), 'America/New_York')).toEqual({ hour: 12, minute: 30 });
  });

  it('gives the hour’s code and borrows a nearby day’s place', () => {
    const codes = Array.from({ length: 24 }, (_, h) => (h < 12 ? 0 : 61));
    const days = new Map<number, WeatherSummary>();
    const day = new Date(2026, 0, 15).getTime();
    days.set(day, summary({ latitude: 10, longitude: 20, timezone: null, hourly_codes: codes }));
    days.set(new Date(2026, 0, 16).getTime(), summary({ code: 71 }));
    const of = skyConditionsFrom((d) => days.get(d));
    const at = (h: number, m = 0) => of(new Date(2026, 0, 15, h, m).getTime());
    expect(at(9)).toMatchObject({ latitude: 10, longitude: 20, code: 0, nextCode: 0 });
    expect(at(11, 45)).toMatchObject({ code: 0, nextCode: 61, hourFraction: 0.75 });
    // The next day has no place of its own: it borrows this one's, with its own code.
    expect(of(new Date(2026, 0, 16, 9).getTime())).toMatchObject({ latitude: 10, code: 71 });
    expect(of(new Date(2026, 3, 1).getTime())).toBeNull();
  });
});

describe('pitchFor', () => {
  it('tilts up toward eye level zooming in and down to overhead zooming out', () => {
    expect(pitchFor(1)).toBeCloseTo(DEFAULT_PITCH_DEG * DEG, 6);
    expect(pitchFor(MAX_ZOOM)).toBeCloseTo(CLOSE_PITCH_DEG * DEG, 6);
    expect(pitchFor(MIN_ZOOM)).toBeCloseTo(OVERHEAD_PITCH_DEG * DEG, 6);
    let last = Infinity;
    for (let z = MIN_ZOOM; z <= MAX_ZOOM; z *= 1.1) {
      const p = pitchFor(z);
      expect(p).toBeLessThanOrEqual(last + 1e-9);
      last = p;
    }
  });
});

describe('skyTurn', () => {
  it('sways gently either side of the noon sun instead of following it round', async () => {
    const { skyTurn, SKY_SWAY_DEG } = await import('../../../src/pages/timeline3d/sky/skyState');
    expect(skyTurn(45, 0)).toBe(180);
    expect(skyTurn(45, 90)).toBeCloseTo(180 + SKY_SWAY_DEG, 6);
    expect(skyTurn(45, -90)).toBeCloseTo(180 - SKY_SWAY_DEG, 6);
    expect(skyTurn(-30, 0)).toBe(0);
    // No jump at solar midnight.
    expect(Math.abs(skyTurn(45, 179.9) - skyTurn(45, -179.9))).toBeLessThan(0.2);
  });
});
