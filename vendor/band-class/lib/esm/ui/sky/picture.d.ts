/**
 * Band Class — the Search Constellation drawn with WebGL: tens of thousands
 * of stars, and the clouds they're in, sixty times a second.
 */
import { type RGB } from '../pixel';
import type { Box, Cam } from './view';
/** What the stars are drawn from; one of each for every star. */
export interface StarField {
    n: number;
    /** x, y; r, g, b (0..1); how bright, when (days since `epoch`), its own number. */
    data: Float32Array<ArrayBuffer>;
    epoch: number;
}
export declare const PER_STAR = 8;
export interface CloudShape {
    x: number;
    y: number;
    r: number;
    tilt: number;
    flat: number;
    colour: RGB;
    /** Pairs of points in the sky, x, y, x, y. */
    lines: number[];
}
export interface Shot {
    cam: Cam;
    box: Box;
    /** How close one looks, against the whole sky (1). */
    close: number;
    sunk: number;
    /** The land's foot in the sky's units, and how much sky is over it when all of it's in view. */
    land: [number, number];
    /** ms. */
    from: number;
    to: number;
    /** Seconds, for whatever twinkles and drifts. */
    clock: number;
    asked: boolean;
    /** How many are lit. */
    lit: number;
    /** Of each cloud: how it glows, and its lines, 0..1. */
    glow: readonly number[];
    lines: readonly number[];
}
export declare class SkyPicture {
    private readonly gl;
    private readonly night;
    private readonly grain;
    private readonly back;
    private readonly cloud;
    private readonly line;
    private readonly star;
    private readonly quad;
    private readonly starData;
    private readonly foundData;
    private readonly lineData;
    private readonly table;
    private readonly nightTex;
    private readonly grainTex;
    private readonly most;
    private field;
    private clouds;
    /** Null where there's no WebGL. */
    static on(canvas: HTMLCanvasElement): SkyPicture | null;
    constructor(gl: WebGLRenderingContext);
    private program;
    private texture;
    private painted;
    /** Point the program's attributes at a buffer: [how many numbers, from which]. */
    private feed;
    private only;
    private square;
    setStars(field: StarField): void;
    /** 1 for each star that's asked for. */
    setFound(found: Float32Array<ArrayBuffer> | null): void;
    setClouds(clouds: readonly CloudShape[]): void;
    draw(s: Shot): void;
}
