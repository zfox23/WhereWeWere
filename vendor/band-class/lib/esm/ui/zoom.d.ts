/**
 * Band Class — zooming and panning the classroom, and a student's room. The art covers its
 * box at zoom 1; zoomed in, it's `z` times that, and (x, y) is where its
 * top-left sits in the box (CSS px, never letting the box show past the art).
 */
export interface View {
    z: number;
    x: number;
    y: number;
}
export declare const MAX_ZOOM = 6;
/** The art is `w`×`h` CSS px at zoom 1, in a `boxW`×`boxH` box. */
export interface Stage {
    w: number;
    h: number;
    boxW: number;
    boxH: number;
}
/** Keep a view in bounds: zoom between 1 and MAX_ZOOM, and the art covering the box (centred where it's smaller). */
export declare function clampView(v: View, s: Stage): View;
/** The whole room, as it first shows. */
export declare const homeView: (s: Stage) => View;
/** Zoom to `z`, keeping the point of the art under (px, py) (box coordinates) where it is. */
export declare function zoomAt(v: View, z: number, px: number, py: number, s: Stage): View;
/**
 * A two-finger gesture: started at `from` (the view, the fingers' midpoint
 * and spread), now at `mid` and `spread`. The art under the starting midpoint
 * follows the fingers, scaled by how far they've spread.
 */
export declare function pinch(from: {
    view: View;
    mid: {
        x: number;
        y: number;
    };
    spread: number;
}, mid: {
    x: number;
    y: number;
}, spread: number, s: Stage): View;
/** Drag a view along by (dx, dy). `over`, `overY`: how much of each was past the art's edge, and not taken. */
export declare function dragBy(v: View, dx: number, dy: number, s: Stage): {
    view: View;
    over: number;
    overY: number;
};
/** Is any of the art rectangle (art px at `scale`) in view, below `top` (CSS px)? How much of its height, 0–1. */
export declare function shownFraction(rect: {
    x: number;
    y: number;
    w: number;
    h: number;
}, scale: number, v: View, s: Stage, top?: number): number;
