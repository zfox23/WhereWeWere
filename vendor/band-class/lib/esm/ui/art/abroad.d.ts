/**
 * Band Class art — places from journeys, each from the user's own photographs
 * of it: Lisbon at sunset from the Miradouro da Graça, a corner of London with
 * St Paul's at the end of the street, Montreal's Old Port.
 */
import { type RGB } from '../pixel';
import { type Tones } from './land';
import { type Ctx } from './stage';
export declare const shadeOf: (c: Ctx) => {
    ambient: RGB;
    rim: RGB;
    a: number;
    side: -1 | 1;
};
/** Leaves, close to us, hanging in at a top corner of the picture. */
export declare function overhang(c: Ctx, side: -1 | 1, cols: Tones, o?: {
    n?: number;
    wide?: number;
    tall?: number;
    seed?: number;
}): void;
export declare function lisbon(c: Ctx): void;
export declare function london(c: Ctx): void;
export declare function montreal(c: Ctx): void;
