import { describe, expect, it } from 'vitest';
import { msPerPixel, TimeScroller } from '../../../src/pages/timeline3d/scrollPhysics';
import { HOUR_MS } from '../../../src/pages/timeline3d/timeScale';

const NOW = Date.UTC(2026, 11, 4, 12);

describe('TimeScroller', () => {
  it('scrolling down goes back in time and glides there', () => {
    const s = new TimeScroller(NOW - 10 * HOUR_MS, HOUR_MS);
    s.wheel(100, 60_000, NOW);
    expect(s.target).toBe(NOW - 10 * HOUR_MS - 100 * 60_000);
    expect(s.current).toBe(NOW - 10 * HOUR_MS);
    let moving = true;
    for (let i = 0; i < 200 && moving; i++) moving = s.step(1 / 60, NOW);
    expect(s.current).toBe(s.target);
  });

  it("can't move past the present", () => {
    const s = new TimeScroller(NOW - 2 * HOUR_MS, HOUR_MS);
    s.wheel(-10_000, 60_000, NOW);
    expect(s.target).toBe(NOW - HOUR_MS);
    s.goTo(NOW + 5 * HOUR_MS, NOW);
    expect(s.target).toBe(NOW - HOUR_MS);
  });

  it('drag follows the finger; pushing up goes back in time', () => {
    const s = new TimeScroller(NOW - 10 * HOUR_MS, HOUR_MS);
    s.dragStart(500, 0);
    s.dragMove(400, 16, 60_000, NOW);
    expect(s.current).toBe(NOW - 10 * HOUR_MS - 100 * 60_000);
    expect(s.dragging).toBe(true);
  });

  it('a quick release flings onward; a pause before release does not', () => {
    const fling = new TimeScroller(NOW - 10 * HOUR_MS, HOUR_MS);
    fling.dragStart(500, 0);
    fling.dragMove(450, 16, 60_000, NOW);
    fling.dragMove(400, 32, 60_000, NOW);
    const before = fling.target;
    fling.dragEnd(40, NOW);
    expect(fling.target).toBeLessThan(before);

    const still = new TimeScroller(NOW - 10 * HOUR_MS, HOUR_MS);
    still.dragStart(500, 0);
    still.dragMove(400, 16, 60_000, NOW);
    const held = still.target;
    still.dragEnd(500, NOW);
    expect(still.target).toBe(held);
  });

  it('reduced motion jumps straight there', () => {
    const s = new TimeScroller(NOW - 10 * HOUR_MS, HOUR_MS, { reducedMotion: true });
    s.wheel(100, 60_000, NOW);
    expect(s.current).toBe(s.target);
  });

  it('autoplay drifts steadily forward and stops at the present', () => {
    const s = new TimeScroller(NOW - 10 * HOUR_MS, HOUR_MS);
    expect(s.drift(1, 2 * HOUR_MS, NOW)).toBe(false);
    expect(s.current).toBe(NOW - 8 * HOUR_MS);
    expect(s.target).toBe(NOW - 8 * HOUR_MS);
    expect(s.drift(10, 2 * HOUR_MS, NOW)).toBe(true);
    expect(s.current).toBe(NOW - HOUR_MS);
  });

  it('autoplay waits while a finger holds the track', () => {
    const s = new TimeScroller(NOW - 10 * HOUR_MS, HOUR_MS);
    s.dragStart(500, 0);
    s.drift(1, 2 * HOUR_MS, NOW);
    expect(s.current).toBe(NOW - 10 * HOUR_MS);
  });

  it('one screen of scrolling covers the near stretch', () => {
    expect(msPerPixel(24, 800) * 800).toBe(24 * HOUR_MS);
  });
});
