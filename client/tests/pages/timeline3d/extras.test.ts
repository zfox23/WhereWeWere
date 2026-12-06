import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { pinHeadImage } from '../../../src/pages/timeline3d/glyphs';
import { heartColor, localDate, photoTime, weatherCaption } from '../../../src/pages/timeline3d/useTrackExtras';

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

  it('colours heart rate from blue at rest to red when working hard', () => {
    const hex = (bpm: number) => `#${heartColor(bpm).getHexString()}`;
    expect(hex(45)).toBe('#3b82f6');
    expect(hex(60)).toBe('#3b82f6');
    expect(hex(90)).toBe('#22c55e');
    expect(hex(150)).toBe('#ef4444');
    expect(hex(190)).toBe('#ef4444');
    // Between stops it blends: 100 bpm is between green and yellow.
    const mid = heartColor(100);
    const green = new THREE.Color('#22c55e');
    const yellow = new THREE.Color('#eab308');
    expect(mid.r).toBeGreaterThan(green.r);
    expect(mid.r).toBeLessThan(yellow.r);
    // Higher heart rate is always warmer: the hue moves steadily from blue toward red.
    const hue = (bpm: number) => heartColor(bpm).getHSL({ h: 0, s: 0, l: 0 }).h;
    for (let bpm = 60; bpm < 150; bpm += 5) {
      expect(hue(bpm + 5), `${bpm + 5} bpm`).toBeLessThanOrEqual(hue(bpm) + 1e-6);
    }
  });

  it('draws a pin head: the icon in white on a disc of the lane colour', () => {
    const svg = decodeURIComponent(pinHeadImage('<svg viewBox="0 0 24 24" stroke="currentColor"><path d="M2 2"/></svg>', '#ff8800').split(',')[1]);
    expect(svg).toContain('fill="#ff8800"');
    expect(svg).toContain('<path d="M2 2"/>');
    expect(svg).not.toContain('currentColor');
    const emoji = decodeURIComponent(pinHeadImage('<span>☕</span>', '#123456').split(',')[1]);
    expect(emoji).toContain('>☕</text>');
  });
});
