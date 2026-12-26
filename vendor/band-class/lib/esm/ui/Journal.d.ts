/**
 * Band Class — what's been said, to read: Band Camp's journal, and the class's
 * own (core/journal.ts), of what its students have said in their rooms and at
 * camps. Over each conversation is everyone who had it, drawn, with their
 * titles and years, and each speaks in a colour of their own. Their names
 * (there, and beside what they say) open who they are, right where one is
 * reading: their story and their margin note, as far as one may see them.
 * That's what their page would show, and it's asked for the same way, so it's
 * never more than their person shares.
 */
import { type BandView, type CampCharacter, type CampView, type Talk } from '../core';
import type { Character } from '../core/state';
import { type Palette } from './art/figure';
/** Somebody at the camp, as they're drawn. */
export interface Drawn {
    card: CampCharacter;
    character: Character;
    palette: Palette;
}
/** What those in a conversation speak in: the liveliest of their own colours, and never two that look alike. */
export declare function voices(palettes: readonly (Palette | null)[]): string[];
/** Head and shoulders. */
export declare function Face({ who, scale }: {
    who: Drawn;
    scale?: number;
}): import("react").JSX.Element;
export declare function JournalTab({ camp, cast, talks }: {
    camp: CampView;
    cast: readonly Drawn[];
    talks: Talk[];
}): import("react").JSX.Element;
/** Whether there's a journal for whoever's looking at a class: its owner; and others, if they share it. */
export declare const hasJournal: (view: BandView) => boolean;
/** The class's journal, over the page at its right: all of it, or what one of them has said and been told. */
export declare function ClassJournal({ member, onClose }: {
    member?: {
        id: string;
        name: string;
    };
    onClose: () => void;
}): import("react").JSX.Element | null;
