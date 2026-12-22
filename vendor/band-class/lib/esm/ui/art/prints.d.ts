/**
 * Band Class art — the user's own photographs, shrunk to 30×20 and 4 bits a
 * colour, to hang on walls. Landscapes and creatures only: nobody in them.
 */
import type { Px, RGB } from '../pixel';
declare const DATA: {
    bridge: string;
    titmouse: string;
    kirkjufell: string;
    stars: string;
    balloon: string;
    fuji: string;
    gate: string;
    eclipse: string;
    cove: string;
    umbrella: string;
    lanterns: string;
    jelly: string;
    castle: string;
    canopy: string;
};
export type Print = keyof typeof DATA;
export declare const PRINTS: Print[];
export declare const PRINT_W = 30;
export declare const PRINT_H = 20;
/** One of them at (x, y), every `step`th pixel (2: a snapshot), in a frame if it has one, with a mount round it. */
export declare function hang(p: Px, x: number, y: number, id: Print, frame?: RGB | null, step?: number): void;
export {};
