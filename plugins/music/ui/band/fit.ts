/**
 * Band Class — sizing pixel art to fill a box. The art has a core
 * composition (`coreW`×`coreH` art pixels) that must show whole inside a
 * free part of the box; the scale is the largest that fits it there, and the
 * art then grows (more wall, floor, sky...) to cover the whole box at that
 * scale. Each art pixel is a whole number of device pixels where it can be,
 * so the pixels stay crisp.
 */

import { useEffect, useState } from 'react';

export interface Free {
  /** The free part of the box, in CSS px from its top-left. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ArtFrame {
  /** Art size in art pixels. */
  w: number;
  h: number;
  /** CSS px per art pixel. */
  scale: number;
  /** Where the core's top-left sits in the art (art px). */
  ox: number;
  oy: number;
}

/**
 * The frame for a `boxW`×`boxH` box. `free` (default: the whole box) is
 * where the core must fit; the core is centred across it, and set a little
 * low in it (`lift` of the spare height above, the rest below).
 */
export function fitArt(coreW: number, coreH: number, boxW: number, boxH: number, free?: Free, dpr = 1, lift = 0.55): ArtFrame {
  const f = free ?? { x: 0, y: 0, w: boxW, h: boxH };
  let scale = Math.max(0.25, Math.min(f.w / coreW, f.h / coreH));
  // Whole device pixels per art pixel, once there are a few of them.
  if (scale * dpr >= 2) scale = Math.floor(scale * dpr) / dpr;
  const w = Math.max(coreW, Math.ceil(boxW / scale));
  const h = Math.max(coreH, Math.ceil(boxH / scale));
  const ox = Math.max(0, Math.min(w - coreW, Math.round(f.x / scale + (f.w / scale - coreW) / 2)));
  const oy = Math.max(0, Math.min(h - coreH, Math.round(f.y / scale + (f.h / scale - coreH) * lift)));
  return { w, h, scale, ox, oy };
}

/**
 * The size of an element's box, kept up to date. Returns a callback ref to
 * put on the element (it may mount after the page first renders).
 */
export function useBoxSize(): [(el: HTMLElement | null) => void, { w: number; h: number } | null] {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    };
    read();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', read);
      return () => window.removeEventListener('resize', read);
    }
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, size];
}

export const devicePixelRatio = () => (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
