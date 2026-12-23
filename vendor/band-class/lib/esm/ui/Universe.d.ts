/**
 * Band Class — the universe the stories happen in, for whoever's class it is:
 * how it works, its places and who's found there, and what passes from story
 * to story. What a place really stands for, and what each student hides or is
 * about to do, stay out of it.
 */
import type { BandView } from '../core';
/** Whether there's a universe to read about (only its owner is sent one, and an exported copy has what's shown here). */
export declare const hasUniverse: (view: BandView) => boolean;
export declare function Universe({ view }: {
    view: BandView;
}): import("react").JSX.Element | null;
