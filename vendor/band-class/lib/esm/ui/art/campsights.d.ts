/**
 * Band Class art — what comes and goes at Band Camp (which, and when, is
 * core/camp/sights.ts): clouds, balloons, birds, planes and lights in the
 * sky; boats, birds and lamps on the lake; and a few things over the grass.
 * Much of it keeps time with the song, and nothing flashes.
 *
 * Each is drawn from its seed and its age, so it's in the same place for
 * everyone. What's far away hardly moves as one looks along the camp: the sky
 * is drawn in coordinates of its own, which slide at its own rate.
 */
import type { Sight, SightId } from '../../core/camp/sights';
import { Px, type RGB } from '../pixel';
import { type Hour } from './scenery';
import { type Music, type Time } from './stage';
/** Where the sky ends and the lake begins. */
export declare const HORIZON = 116;
export declare const SKY_RATE = 0.02;
export declare const CLOUD_RATE = 0.03;
export declare const HILLS_RATE = 0.05;
export declare const AIR_RATE = 0.09;
export declare const FAR_SHORE = 0.12;
/** The lake, by how far down the picture: from the far shore's rate to the near one's. */
export declare const lakeRate: (y: number) => number;
export interface SightCtx {
    time: Time;
    dark: boolean;
    hour: Hour;
    /** The sky added over the picture, in art px. */
    top: number;
    /** The hour's light on a colour. */
    light: (c: RGB) => RGB;
    /** The clouds, painted once for each way they can be. */
    strips: Map<SightId, Px>;
}
type Layer = 'far' | 'air' | 'lake' | 'ground' | 'front';
export declare const anySights: (sights: readonly Sight[], layer: Layer) => boolean;
/**
 * Draw those of one layer that are about, where `p` is at the layer's own rate.
 * `x0`: the left of the picture, as the layer has it. `look`: the middle of the view along the camp, and its width.
 */
export declare function drawSights(p: Px, m: Music, c: SightCtx, sights: readonly Sight[], layer: Layer, x0: number, look: {
    mid: number;
    w: number;
}): void;
export {};
