/**
 * Band Camp's journal: what's been said there. Over each conversation are the
 * two who had it, drawn, with their titles and years, and each speaks in a
 * colour of their own. Their names (there, and beside what they say) open who
 * they are, right where one is reading: their story and their margin note, as
 * far as one may see them. That's what their page would show, and it's asked
 * for the same way, so it's never more than their person shares.
 */
import { type CampCharacter, type CampView, type Talk } from '../core';
import type { Character } from '../core/state';
import { type Palette } from './art/figure';
/** Somebody at the camp, as they're drawn. */
export interface Drawn {
    card: CampCharacter;
    character: Character;
    palette: Palette;
}
/** What the two in a conversation speak in: the liveliest of their own colours, and never two that look alike. */
export declare function voices(a: Palette | null, b: Palette | null): [string, string];
export declare function JournalTab({ camp, cast, talks }: {
    camp: CampView;
    cast: readonly Drawn[];
    talks: Talk[];
}): import("react").JSX.Element;
