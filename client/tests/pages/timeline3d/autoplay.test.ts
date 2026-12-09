import { describe, expect, it } from 'vitest';
import { formatSpeed, MAX_SPEED, MIN_SPEED, positionOf, speedAt } from '../../../src/pages/timeline3d/autoplay';

describe('autoplay speed', () => {
  it('the slider spans the speeds on a log scale', () => {
    expect(speedAt(0)).toBeCloseTo(MIN_SPEED);
    expect(speedAt(1)).toBeCloseTo(MAX_SPEED);
    expect(positionOf(speedAt(0.37))).toBeCloseTo(0.37);
    expect(positionOf(1000)).toBe(1);
  });

  it('reads naturally', () => {
    expect(formatSpeed(0.25)).toBe('15 min/s');
    expect(formatSpeed(4)).toBe('4 h/s');
    expect(formatSpeed(2.46)).toBe('2.5 h/s');
    expect(formatSpeed(24)).toBe('1 day/s');
    expect(formatSpeed(36)).toBe('1.5 days/s');
  });
});
