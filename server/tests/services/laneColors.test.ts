import { describe, expect, it } from 'vitest';
import { normalizeHex, normalizeLaneColors, validateLaneColors } from 'wwp-shared';

describe('lane colours (shared)', () => {
  it('normalizes hex in its usual spellings', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc');
    expect(normalizeHex('a1B2c3')).toBe('#a1b2c3');
    expect(normalizeHex(' #a1b2c3 ')).toBe('#a1b2c3');
    expect(normalizeHex('#abcd')).toBeNull();
    expect(normalizeHex('red')).toBeNull();
  });

  it('validates strictly: presets drop custom, custom needs #rrggbb and real lane ids', () => {
    expect(validateLaneColors({ theme: 'pastel', custom: { food: '#000000' } })).toEqual({ ok: true, value: { theme: 'pastel' } });
    expect(validateLaneColors({ theme: 'custom', custom: { food: '#a1b2c3', heart_rate: '#000000' } })).toEqual({
      ok: true,
      value: { theme: 'custom', custom: { food: '#a1b2c3', heart_rate: '#000000' } },
    });
    expect(validateLaneColors({ theme: 'custom' })).toEqual({ ok: true, value: { theme: 'custom', custom: {} } });
    expect(validateLaneColors({ theme: 'nope' }).ok).toBe(false);
    expect(validateLaneColors({ theme: 'custom', custom: { food: '#ABC' } }).ok).toBe(false);
    expect(validateLaneColors({ theme: 'custom', custom: { 'x y': '#aabbcc' } }).ok).toBe(false);
    expect(validateLaneColors({ theme: 'custom', custom: ['#aabbcc'] }).ok).toBe(false);
    const many = Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`lane${i}`, '#aabbcc']));
    expect(validateLaneColors({ theme: 'custom', custom: many }).ok).toBe(false);
  });

  it('reads stored values leniently, falling back to the default', () => {
    expect(normalizeLaneColors(null)).toEqual({ theme: 'default' });
    expect(normalizeLaneColors({ theme: 'from-the-future' })).toEqual({ theme: 'default' });
    expect(normalizeLaneColors({ theme: 'ocean' })).toEqual({ theme: 'ocean' });
    expect(normalizeLaneColors({ theme: 'custom', custom: { food: '#aabbcc', notes: 'junk' } })).toEqual({
      theme: 'custom',
      custom: { food: '#aabbcc' },
    });
  });
});
