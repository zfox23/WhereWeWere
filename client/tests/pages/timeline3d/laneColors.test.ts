import { describe, expect, it } from 'vitest';
import { normalizeHex } from 'wwp-shared';
import { LANE_ORDER, LANE_PALETTES, parsePastedColors, resolveLaneColors } from '../../../src/pages/timeline3d/laneColors';

const lanes = [
  { id: 'photos', color: '#a3e635' },
  { id: 'food', color: '#f97316' },
  { id: 'brand_new_type', color: '#123123' },
];

describe('lane colours', () => {
  it('keeps the by-type colours by default', () => {
    expect(resolveLaneColors(lanes, null)).toEqual({ photos: '#a3e635', food: '#f97316', brand_new_type: '#123123' });
    expect(resolveLaneColors(lanes, { theme: 'default' })).toEqual(resolveLaneColors(lanes, null));
  });

  it('uses a preset, and lanes it doesn’t name keep their by-type colour', () => {
    expect(resolveLaneColors(lanes, { theme: 'pastel' })).toEqual({
      photos: LANE_PALETTES.pastel.photos,
      food: LANE_PALETTES.pastel.food,
      brand_new_type: '#123123',
    });
  });

  it('uses custom colours where given', () => {
    expect(resolveLaneColors(lanes, { theme: 'custom', custom: { food: '#000000' } })).toEqual({
      photos: '#a3e635',
      food: '#000000',
      brand_new_type: '#123123',
    });
  });

  it('gives every preset a colour for every lane there is today', () => {
    for (const palette of Object.values(LANE_PALETTES)) {
      expect(Object.keys(palette).sort()).toEqual([...LANE_ORDER, 'photos', 'heart_rate'].sort());
      for (const hex of Object.values(palette)) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('reads pasted colours separated by spaces (or commas), and says what it skipped', () => {
    expect(parsePastedColors('  #AABBCC fff,#123456\nnope  ', normalizeHex)).toEqual({
      colors: ['#aabbcc', '#ffffff', '#123456'],
      invalid: ['nope'],
    });
  });
});
