/**
 * Band Camp — the lie of the land, in art pixels: where one can walk, and
 * the spots people gather at. The picture (ui/art/camp.ts) is painted to
 * match it.
 *
 * The lake is along the back; the shore runs the width of the camp, with a
 * jetty out over the water.
 */
export type Point = readonly [number, number];
export declare const CAMP_W = 1280;
export declare const CAMP_H = 300;
/** Where the ground begins and ends, down the picture (the feet of whoever stands there). */
export declare const SHORE = 200;
export declare const NEAR = 290;
export declare const EDGE = 26;
/** The jetty's deck. */
export declare const JETTY: {
    readonly x: 548;
    readonly y: 150;
    readonly w: 44;
};
export declare const FIRE: Point;
export declare const TABLE: {
    readonly x: 770;
    readonly y: 246;
    readonly rx: 40;
    readonly ry: 9;
};
export declare const STAGE: {
    readonly x: 940;
    readonly y: 206;
    readonly w: 170;
    readonly h: 24;
};
/** The two speakers on it, left and right: where the camp's music comes from. */
export declare const SPEAKERS: readonly [{
    readonly x: number;
    readonly y: 206;
}, {
    readonly x: number;
    readonly y: 206;
}];
export declare function walkable(x: number, y: number): boolean;
export interface Spot {
    id: string;
    label: string;
    /** The middle of it, for how far its music carries. */
    at: Point;
    /** Where people stand, the best places first. */
    places: Point[];
}
export declare const SPOTS: Spot[];
export declare const spotById: (id: string) => Spot | undefined;
/** The spot someone standing here is at, if any. */
export declare function spotAt(x: number, y: number): Spot | null;
/** The nearest place to (x, y) where one can stand. */
export declare function nearestStanding(x: number, y: number): Point;
/** A way from a to b round what's in between: its corners, a first and b last. */
export declare function wayBetween(from: Point, to: Point): Point[];
export declare function wayLength(way: readonly Point[]): number;
/** Where one is after `d` along a way, and which way one is heading (0 when standing). */
export declare function alongWay(way: readonly Point[], d: number): {
    x: number;
    y: number;
    dir: -1 | 0 | 1;
};
