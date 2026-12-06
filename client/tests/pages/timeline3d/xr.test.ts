import { describe, expect, it } from 'vitest';
import { grabDeltaMs, stickDeltaMs, supportedXRModes, xrRangeMs, xrScale, XR_TRACK_WIDTH_M } from '../../../src/pages/timeline3d/xr';
import { TimeScroller } from '../../../src/pages/timeline3d/scrollPhysics';
import { HOUR_MS } from '../../../src/pages/timeline3d/timeScale';

const fakeXR = (supported: string[], throwing: string[] = []) =>
  ({
    isSessionSupported: async (mode: string) => {
      if (throwing.includes(mode)) throw new Error('blocked');
      return supported.includes(mode);
    },
  }) as unknown as XRSystem;

describe('supportedXRModes', () => {
  it('lists what the device can do, VR first', async () => {
    expect(await supportedXRModes(fakeXR(['immersive-ar', 'immersive-vr']))).toEqual(['immersive-vr', 'immersive-ar']);
    expect(await supportedXRModes(fakeXR(['immersive-vr']))).toEqual(['immersive-vr']);
    expect(await supportedXRModes(fakeXR(['immersive-vr'], ['immersive-ar']))).toEqual(['immersive-vr']);
    expect(await supportedXRModes(undefined)).toEqual([]);
  });
});

describe('headset scale and motion', () => {
  it('makes the whole track about 1.5 m wide', () => {
    expect(xrScale(14) * 14).toBeCloseTo(XR_TRACK_WIDTH_M);
  });

  it('pulling the track toward you moves toward the present; pushing it away, into the past', () => {
    const s = xrScale(14);
    expect(grabDeltaMs(0.1, s, 2)).toBeGreaterThan(0);
    expect(grabDeltaMs(-0.1, s, 2)).toBeLessThan(0);
    // Pulling it by one unit's length in metres moves one unit of time.
    expect(grabDeltaMs(s, s, 2)).toBeCloseTo(HOUR_MS / 2);
  });

  it('thumbstick forward moves toward the present, with a dead zone', () => {
    expect(stickDeltaMs(-1, 1, 2)).toBeGreaterThan(0);
    expect(stickDeltaMs(1, 1, 2)).toBeLessThan(0);
    expect(stickDeltaMs(0.1, 1, 2)).toBe(0);
    expect(Math.abs(stickDeltaMs(-0.5, 1, 2))).toBeLessThan(Math.abs(stickDeltaMs(-1, 1, 2)));
  });

  it('draws about 20 m each way', () => {
    const s = xrScale(14);
    expect(xrRangeMs(s, 2)).toBeCloseTo(((20 / s) / 2) * HOUR_MS);
  });

  it('nudging never passes the present', () => {
    const now = Date.UTC(2026, 11, 6, 12);
    const sc = new TimeScroller(now - 5 * HOUR_MS, HOUR_MS / 2);
    sc.nudge(-HOUR_MS, now);
    expect(sc.current).toBe(now - 6 * HOUR_MS);
    sc.nudge(100 * HOUR_MS, now);
    expect(sc.current).toBe(now - HOUR_MS / 2);
  });
});
