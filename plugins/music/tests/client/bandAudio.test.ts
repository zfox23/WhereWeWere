import { describe, expect, it } from 'vitest';
import { mixWeights } from '../../ui/band/audio';

const pts = [
  { id: 'a', x: 0, y: 0 },
  { id: 'b', x: 100, y: 0 },
  { id: 'c', x: 200, y: 0 },
  { id: 'd', x: 300, y: 0 },
];

describe('band class mix', () => {
  it('plays only the student under the cursor', () => {
    expect([...mixWeights(pts, { x: 3, y: 0 }, 'a', 50)]).toEqual([['a', 1]]);
  });

  it('crossfades the nearest students by distance, never past full volume', () => {
    const near = mixWeights(pts, { x: 30, y: 0 }, null, 50);
    expect(near.get('a')!).toBeGreaterThan(near.get('b')!);
    expect(near.has('d')).toBe(false);
    const total = [...near.values()].reduce((s, v) => s + v, 0);
    expect(total).toBeLessThanOrEqual(1.0001);
    const between = mixWeights(pts, { x: 150, y: 0 }, null, 50);
    expect(between.get('b')).toBeCloseTo(between.get('c')!, 5);
  });

  it('is silent off the room', () => {
    expect(mixWeights(pts, null, null, 50).size).toBe(0);
  });
});
