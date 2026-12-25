/**
 * Band Class — what an introduction looks like: somebody leaning in from the
 * edge with a few words, and the owner's notes, folded and unfolded. Used
 * where newcomers see them (Introduction.tsx) and where they're written
 * (IntroWriter.tsx).
 */
import { type ReactNode } from 'react';
import { type Intro, type IntroFind } from '../core/intro';
import type { BandMember } from './api';
import { type Palette } from './art/figure';
export declare const LETS_TALK = "Let\u2019s talk.";
export declare const signature: (owner: string | null | undefined) => string;
/** Where on the page these go: clear of what's there to be used. */
export interface Spot {
    page: 'class' | 'student' | 'camp';
    wide: boolean;
    /** Something takes up the right of the page (a student's panel, or the writer), this wide. */
    right?: number;
    /** The bottom of the page is taken (the writer, on a phone). */
    up?: boolean;
}
/** Someone, small and still. */
export declare function Portrait({ m, palette, scale }: {
    m: BandMember;
    palette?: Palette;
    scale?: number;
}): import("react").JSX.Element;
/** Somebody says something, leaning in from the left (`present`: they're in the picture already). Only the bubble itself takes a touch. */
export declare function Bubble({ who, palette, present, text, spot, onTap, tapLabel, onHold, found }: {
    who: BandMember;
    palette?: Palette;
    present?: boolean;
    text: string;
    spot: Spot;
    onTap?: () => void;
    tapLabel?: string;
    onHold?: (held: boolean) => void; /** What they're holding up, and how they came by it. */
    found?: {
        how: string;
        thing: IntroFind;
    };
}): import("react").JSX.Element;
/** Notes waiting to be read, or folded up again. `fresh`: not opened yet. */
export declare function FoldedNotes({ notes, spot, onOpen }: {
    notes: {
        id: string;
        label: string;
        fresh: boolean;
    }[];
    spot: Spot;
    onOpen: (id: string) => void;
}): import("react").JSX.Element;
/** One of the owner's notes, open. It's over the page, not in the way of it. */
export declare function OpenNote({ label, text, by, spot, onFold, onClose, focus, children }: {
    label: string;
    text: string;
    by: string;
    spot: Spot;
    onFold?: () => void;
    onClose?: () => void; /** Whether the keyboard goes to it: not when it came by itself. */
    focus?: boolean;
    children?: ReactNode;
}): import("react").JSX.Element;
/** How to get one's own listening history, and the way to talk to whoever's class this is. */
export declare function OfTheirOwn({ contact }: {
    contact: Intro['contact'];
}): import("react").JSX.Element;
