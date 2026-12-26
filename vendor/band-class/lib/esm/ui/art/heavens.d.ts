/**
 * Band Class art — the sun and the moon, and the shadows they throw. Each
 * room has an arc: the sun comes up on the left, crosses and goes down on
 * the right, and then the moon does the same. They're drawn every frame
 * behind whatever stands in front of the sky, so they can be anywhere.
 *
 * Shadows are worked out, not painted. In a picture in perspective, the
 * shadow of an upright thing lies along the line from the point on the
 * horizon under the sun through the thing's foot, and ends where the line
 * from the sun through its top meets that. So they swing round as the sun
 * crosses and stretch as it sinks. The sun is as good as endlessly far off, so
 * it's in the same direction from everything in the room, wherever that is and
 * wherever we look: each thing's shadow falls as if we stood in front of it.
 * Pure (no DOM).
 */
import { Px, type RGB } from '../pixel';
/** Where the sun and moon go, in core coordinates. */
export interface Arc {
    x0: number;
    x1: number;
    /** The horizon, and how far above it they get. */
    hz: number;
    top: number;
}
export interface Heaven {
    arc: Arc;
    r: number;
    /** A moon in eclipse. */
    copper?: boolean;
    /** The moon goes over the sun in the middle of the day: all of it, at noon. */
    eclipse?: boolean;
    /** Another world's sun: the colour of its glow, and of its face. */
    own?: {
        glow: RGB;
        face: RGB;
    };
    /** No moon (what lights the night is painted): its shadows still turn. */
    moonless?: boolean;
    /** The bare sky, and the sky with its clouds, as they were painted (0: no sky there). */
    bare: Uint32Array;
    clouded: Uint32Array;
    /** How much of what's behind the clouds shows at each pixel (0: no sky there). */
    open: Uint8Array;
}
/** The sun or moon just now. */
export interface Now {
    kind: 'sun' | 'moon';
    x: number;
    y: number;
    /** How far up it is, 0 (going down) to 1 (as high as it gets). */
    high: number;
    /** How strong its light is, 0..1: gone when it's down. */
    a: number;
    /** Which way light leans, coming in past us: 1 at its rising (to the right), -1 at its setting. */
    lean: number;
    /** How much of it can be seen past the land and the clouds, 0..1 (a frame of a room works it out; else 1). */
    seen: number;
}
/** The arc of a room with no sky of its own to say. */
export declare const ARC: Arc;
/** What's in the sky at `hours` (0 dawn, 1 day, 2 dusk, 3 night, and round again). */
export declare function nowAt(hours: number, arc?: Arc, r?: number): Now;
/** An eclipse: how far the moon is from the middle of the sun, in their diameters (it comes in from the right), and how much of the light is gone, 0..1. */
export declare function eclipsed(n: Now): {
    aside: number;
    dark: number;
    total: number;
};
/** Where the sun or moon is touched, on a canvas of its own coordinates (null when it's down). */
export declare const bodyZone: (n: Now, r: number) => {
    x: number;
    y: number;
    w: number;
    h: number;
} | null;
export declare function newHeaven(p: Px, arc: Arc, r: number): Heaven;
/** Remember part of the sky as painted so far: `bare` before its clouds go on, then with them. */
export declare function skyPainted(h: Heaven, p: Px, x: number, y: number, w: number, hh: number, bare: boolean): void;
/** With the sky painted (`w` across): how much shows through its clouds. */
export declare function findOpen(h: Heaven, w: number): void;
/** Points over the face of the sun or moon, for telling how much of it can be seen. */
export declare const FACE: readonly (readonly [number, number])[];
/** How far from its middle the sun or moon and its glow reach (px). */
export declare const bodyReach: (r: number) => {
    x: number;
    y: number;
};
/**
 * Draw the sun or moon, and the glow round it, wherever there's sky: what
 * stands in front of it is laid over them after. It's where it is, not at the
 * nearest whole pixel: each one at its edge has as much of it as falls there, so
 * it floats over them where it would hop from one to the next.
 */
export declare function drawBody(p: Px, h: Heaven, n: Now, world: Px): void;
/** Something upright that throws a shadow: which of its pixels are solid, and the row its foot is on (canvas coordinates). */
export interface Upright {
    x: number;
    y: number;
    w: number;
    h: number;
    solid: (x: number, y: number) => boolean;
    foot: number;
}
/** The ground shadows fall on. */
export interface Ground {
    /** Where its lines meet: the horizon, as this floor is drawn (core coordinates). */
    hz: number;
    /** The ground as it was laid, to tell what's been stood on it since. */
    laid: Uint32Array;
    /** 1 where there's ground at all; 2 where nothing covers it. */
    at: Uint8Array;
    uprights: Upright[];
    /** What's too broad to throw a shadow of its own, but still stands there (a sofa with its lamp and table). */
    broad: Upright[];
    /** How dark each pixel is this frame, and with only the room's own things (kept while the light is the same). */
    shade: Uint8Array;
    still: Uint8Array;
    key: string;
}
/** The ground is down, from `y0` (at x): what's painted on `p` after this stands on it. */
export declare function layGround(p: Px, hz: number, y0: (x: number) => number): Ground;
/** Find what has been stood on the ground since it was laid (`near`: and on the layer over it), each piece by itself. */
export declare function findUprights(g: Ground, fg: Px, near: Px): void;
/** Where the light comes from: how far to the right of straight ahead the sun is, and its height in the picture (px, canvas coordinates). */
export interface Bearing {
    aside: number;
    y: number;
}
/** The part of the ground that's in the picture (canvas coordinates). */
export interface Within {
    from: number;
    to: number;
    end: number;
}
/** Lay one upright's shadow into `shade`, as dark as `a` (0..1) at its foot. `within`: no further than can be seen. */
export declare function throwShadow(shade: Uint8Array, w: number, h: number, u: Upright, sun: Bearing, hz: number, a: number, each?: (i: number, was: number, is: number) => void, within?: Within): void;
/** What a picture carries while it's drawn, so that anyone drawn on it throws a shadow too. */
export interface Casting {
    ground: Ground;
    sun: Bearing;
    hz: number;
    a: number;
    /** The whole of the ground's size, and how far into it the picture starts. The sun's `y` and `hz` are in its coordinates. */
    w: number;
    h: number;
    dx: number;
    dy: number;
}
/** Everything standing in the room, and `who` (a sprite with its top-left at x, y and its foot `foot` down): their shadows, on `p`. */
export declare function drawShadows(p: Px, c: Casting, who?: {
    px: Px;
    x: number;
    y: number;
    foot: number;
}[], still?: boolean): void;
/** The shadows of what stands still, as last worked out, on a picture the size of the ground. */
export declare function drawStill(p: Px, g: Ground): void;
/** One more, drawn while the room is moving: a sprite about to be put at (x, y) of the canvas. */
export declare function castSprite(p: Px, q: Px, x: number, y: number, foot: number): void;
