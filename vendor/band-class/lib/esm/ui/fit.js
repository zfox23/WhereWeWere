/**
 * Band Class — sizing pixel art to fill a box. The art has a core
 * composition (`coreW`×`coreH` art pixels) that must show whole inside a
 * free part of the box; the scale is the largest that fits it there, and the
 * art then grows (more wall, floor, sky...) to cover the whole box at that
 * scale. Each art pixel is a whole number of device pixels where it can be,
 * so the pixels stay crisp.
 */
import { useEffect, useState } from 'react';
/**
 * The frame for a `boxW`×`boxH` box. `free` (default: the whole box) is
 * where the core must fit; the core is centred across it, and set a little
 * low in it (`lift` of the spare height above, the rest below).
 */
export function fitArt(coreW, coreH, boxW, boxH, free, dpr = 1, lift = 0.55) {
    const f = free ?? { x: 0, y: 0, w: boxW, h: boxH };
    let scale = Math.max(0.25, Math.min(f.w / coreW, f.h / coreH));
    // Whole device pixels per art pixel, once there are a few of them.
    if (scale * dpr >= 2)
        scale = Math.floor(scale * dpr) / dpr;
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
export function useBoxSize() {
    const [el, setEl] = useState(null);
    const [size, setSize] = useState(null);
    useEffect(() => {
        if (!el)
            return;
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
/** How many places to put something that glides, for each pixel of art that's `d` of the screen's own: as many as come out even, and no more than do any good. */
export function placesFor(d) {
    const n = Math.round(d);
    if (n < 2)
        return 1;
    return Math.abs(d - n) < 0.02 ? ([5, 4, 3, 2].find((k) => n % k === 0) ?? 3) : 3;
}
export const devicePixelRatio = () => (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
