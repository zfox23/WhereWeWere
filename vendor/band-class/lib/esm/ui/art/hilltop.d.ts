/**
 * Band Class art — the hill the Search Constellation is seen from: a dark
 * ridge with trees, a rock somebody's sitting on, and them, all against the
 * light of the sky. Pure (no DOM).
 */
import type { Character } from '../../core/state';
import { Px } from '../pixel';
import { type Gaze, type Palette } from './figure';
export interface Hill {
    px: Px;
    /** Where they sit, and where their instrument stands (its foot), in its pixels. */
    seat: [number, number];
    beside: [number, number];
}
/** `seat`: how far along, and how high above the bottom, they sit. */
export declare function paintHill(w: number, h: number, seat: {
    x: number;
    up: number;
}): Hill;
/** Black against the sky, with a little of their colours left, and a line of light where it catches them. */
export declare function silhouette(p: Px): Px;
/** Somebody on the hill: their dark shape in any pose, and what they play beside them. */
export declare class Gazer {
    private readonly who;
    private readonly palette;
    private readonly poses;
    private readonly instrument;
    constructor(who: Character, palette: Palette);
    shape(g: Gaze): Px;
    /** The hill with them on it. */
    on(hill: Hill, g: Gaze): Px;
}
/** How far above where they sit the top of their head is, about. */
export declare const HEAD_UP = 52;
