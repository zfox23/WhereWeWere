import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

const tick = vi.fn();
vi.mock('../../../src/pages/timeline3d/soundtrack', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/pages/timeline3d/soundtrack')>();
  class FakePlayer {
    running = true;
    unlock() {}
    pause() {}
    setVolume() {}
    dispose() {}
    nowPlaying() {
      return [];
    }
    tick(...args: unknown[]) {
      tick(...args);
    }
  }
  return { ...actual, SoundtrackPlayer: FakePlayer };
});

import { useSoundtrack } from '../../../src/pages/timeline3d/useSoundtrack';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  tick.mockReset();
});

describe('useSoundtrack', () => {
  it('keeps following the camera when animation frames stop (a headset session)', () => {
    vi.useFakeTimers();
    // A headset browser stops the page's animation frames while presenting.
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    localStorage.setItem('timeline3d.soundtrack', 'on');
    let camTime = 1_000_000;
    const { unmount } = renderHook(() => useSoundtrack(() => camTime, true));
    vi.advanceTimersByTime(1000);
    expect(tick).toHaveBeenCalled();
    camTime = 2_000_000;
    vi.advanceTimersByTime(500);
    expect(tick.mock.calls.at(-1)?.[0]).toBe(2_000_000);
    unmount();
  });
});
