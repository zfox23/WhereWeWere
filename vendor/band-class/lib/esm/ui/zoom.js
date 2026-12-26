/**
 * Band Class — zooming and panning the classroom, and a student's room. The art covers its
 * box at zoom 1; zoomed in, it's `z` times that, and (x, y) is where its
 * top-left sits in the box (CSS px, never letting the box show past the art).
 */
export const MAX_ZOOM = 6;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Keep a view in bounds: zoom between 1 and MAX_ZOOM, and the art covering the box (centred where it's smaller). */
export function clampView(v, s) {
    const z = clamp(v.z, 1, MAX_ZOOM);
    const along = (pos, size, box) => (size * z <= box ? Math.round((box - size * z) / 2) : clamp(pos, box - size * z, 0));
    return { z, x: along(v.x, s.w, s.boxW), y: along(v.y, s.h, s.boxH) };
}
/** The whole room, as it first shows. */
export const homeView = (s) => clampView({ z: 1, x: (s.boxW - s.w) / 2, y: 0 }, s);
/** Zoom to `z`, keeping the point of the art under (px, py) (box coordinates) where it is. */
export function zoomAt(v, z, px, py, s) {
    const nz = clamp(z, 1, MAX_ZOOM);
    const ux = (px - v.x) / v.z;
    const uy = (py - v.y) / v.z;
    return clampView({ z: nz, x: px - ux * nz, y: py - uy * nz }, s);
}
/**
 * A two-finger gesture: started at `from` (the view, the fingers' midpoint
 * and spread), now at `mid` and `spread`. The art under the starting midpoint
 * follows the fingers, scaled by how far they've spread.
 */
export function pinch(from, mid, spread, s) {
    const v = from.view;
    const z = clamp(v.z * (spread / Math.max(1, from.spread)), 1, MAX_ZOOM);
    const ux = (from.mid.x - v.x) / v.z;
    const uy = (from.mid.y - v.y) / v.z;
    return clampView({ z, x: mid.x - ux * z, y: mid.y - uy * z }, s);
}
/** Drag a view along by (dx, dy). `over`, `overY`: how much of each was past the art's edge, and not taken. */
export function dragBy(v, dx, dy, s) {
    const view = clampView({ z: v.z, x: v.x + dx, y: v.y + dy }, s);
    return { view, over: v.x + dx - view.x, overY: v.y + dy - view.y };
}
/** Is any of the art rectangle (art px at `scale`) in view, below `top` (CSS px)? How much of its height, 0–1. */
export function shownFraction(rect, scale, v, s, top = 0) {
    const k = scale * v.z;
    const x0 = v.x + rect.x * k;
    const x1 = x0 + rect.w * k;
    const y0 = v.y + rect.y * k;
    const y1 = y0 + rect.h * k;
    if (x1 <= 0 || x0 >= s.boxW)
        return 0;
    const seen = Math.max(0, Math.min(y1, s.boxH) - Math.max(y0, top));
    return seen / Math.max(1, y1 - y0);
}
