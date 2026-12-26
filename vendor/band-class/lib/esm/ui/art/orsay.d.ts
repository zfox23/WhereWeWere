/**
 * Band Class art — Paris, from the top floor of the Musée d'Orsay: a dark
 * gallery behind one of the station's two great glass clocks, with the city
 * seen through the dial. The dial is off photographs of it (backwards, from in
 * here); so is the view: the Tuileries, the rue de Rivoli, the Opéra's roof,
 * Montmartre. It faces north by north-east, so no sun crosses it: only at a
 * midsummer dawn does it come in, low, from the right. The paintings are made
 * up. What's hidden in it is a day in December 1783, off the prints of it.
 */
import { Px } from '../pixel';
import { type Tones } from './land';
import { type Ctx } from './stage';
/** Trees in a mass along the bottom of something: the tops from `top(x)`, down to `to`. */
export declare function greenery(p: Px, from: number, till: number, top: (x: number) => number, to: number, cols: Tones, seed: number, side: number, size?: number): void;
/** Cut a hole in the foreground, to what's outside. */
export declare const clear: (p: Px, x: number, y: number) => void;
export declare function orsay(c: Ctx): void;
