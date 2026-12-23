/**
 * Band Class art — what comes and goes at Band Camp (which, and when, is
 * core/camp/sights.ts): clouds, balloons, birds, planes and lights in the
 * sky; boats, birds and lamps on the lake; and a few things over the grass.
 * Much of it keeps time with the song, and nothing flashes.
 *
 * Each is drawn in the camp's own coordinates, from its seed and its age, so
 * it's in the same place for everyone.
 */
import type { Sight, SightId } from '../../core/camp/sights';
import { Px, type RGB } from '../pixel';
import { type Hour } from './scenery';
import { type Music, type Time } from './stage';
/** Where the sky ends and the lake begins. */
export declare const HORIZON = 116;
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
type Layer = 'sky' | 'lake' | 'ground' | 'front';
/** Draw those of one layer that are about. `x0`: the left of the view. */
export declare function drawSights(p: Px, m: Music, c: SightCtx, sights: readonly Sight[], layer: Layer, x0: number): void;
export {};
