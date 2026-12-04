import { describe, expect, it } from 'vitest';
import { localDate, photoTime, weatherCaption } from '../../../src/pages/timeline3d/useTrackExtras';

describe('3D timeline extras helpers', () => {
  it("reads Immich's localDateTime as local wall-clock time", () => {
    const t = photoTime('2026-12-03T14:05:09.000Z');
    const d = new Date(t);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()]).toEqual([2026, 11, 3, 14, 5, 9]);
    expect(Number.isNaN(photoTime('nonsense'))).toBe(true);
  });

  it('formats local dates', () => {
    expect(localDate(new Date(2026, 0, 5, 23, 30).getTime())).toBe('2026-01-05');
  });

  it('captions the weather for a day marker', () => {
    const w = {
      final: true, code: 61, tmax: 12.4, tmin: 6.6, precip: 3, rain: 3, snow: 0,
      wind_max: null, gust_max: null, humidity_mean: null, sunrise: null, sunset: null, uv_max: null,
    };
    expect(weatherCaption(w, 'metric')).toBe('Rain 12°/7°');
    expect(weatherCaption(w, 'imperial')).toBe('Rain 54°/44°');
    expect(weatherCaption(undefined, 'metric')).toBeNull();
    expect(weatherCaption({ ...w, code: null, tmax: null }, 'metric')).toBeNull();
  });
});
