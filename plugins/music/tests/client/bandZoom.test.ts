import { describe, expect, it } from 'vitest';
import { MAX_ZOOM, clampView, homeView, pinch, shownFraction, zoomAt, type Stage } from '../../ui/band/zoom';

// A phone: the art just covers a 390×780 box at zoom 1.
const s: Stage = { w: 396, h: 780, boxW: 390, boxH: 780 };

describe('band classroom zoom', () => {
  it('starts on the whole room, centred', () => {
    expect(homeView(s)).toEqual({ z: 1, x: -3, y: 0 });
  });

  it('keeps the art covering the box and the zoom in range', () => {
    expect(clampView({ z: 0.5, x: 50, y: 50 }, s)).toEqual({ z: 1, x: 0, y: 0 });
    const v = clampView({ z: 20, x: -1e6, y: -1e6 }, s);
    expect(v.z).toBe(MAX_ZOOM);
    expect(v.x).toBe(390 - 396 * MAX_ZOOM);
    expect(v.y).toBe(780 - 780 * MAX_ZOOM);
  });

  it('zooms toward a point, keeping it where it is', () => {
    const v = zoomAt(homeView(s), 3, 100, 200, s);
    expect(v.z).toBe(3);
    // The art point under (100, 200) before is still there.
    const ux = (100 - -3) / 1;
    expect(v.x + ux * 3).toBeCloseTo(100);
    expect(v.y + 200 * 3).toBeCloseTo(200);
  });

  it('pinches: spreading fingers zoom, and the art follows their midpoint', () => {
    const from = { view: homeView(s), mid: { x: 200, y: 400 }, spread: 100 };
    const v = pinch(from, { x: 180, y: 380 }, 250, s);
    expect(v.z).toBeCloseTo(2.5);
    expect(v.x + (200 - -3) * 2.5).toBeCloseTo(180);
    expect(v.y + 400 * 2.5).toBeCloseTo(380);
    // Pinching in past the whole room stops there.
    expect(pinch(from, from.mid, 10, s).z).toBe(1);
  });

  it('says how much of the board is in view below the header', () => {
    const board = { x: 40, y: 20, w: 50, h: 40 }; // art px, at 3 CSS px each at zoom 1
    const tiny: Stage = { w: 396, h: 780, boxW: 390, boxH: 780 };
    expect(shownFraction(board, 3, homeView(tiny), tiny, 0)).toBe(1);
    // Under a header 90 px tall, half the board (60..180) is hidden.
    expect(shownFraction(board, 3, homeView(tiny), tiny, 120)).toBeCloseTo(0.5);
    // Zoomed in on the floor, it's gone.
    expect(shownFraction(board, 3, { z: 4, x: -600, y: -2000 }, tiny, 60)).toBe(0);
  });
});
