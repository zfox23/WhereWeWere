/**
 * Band Class — where somebody goes: the line on their page that says where
 * they are and why, their spaces under it (each to be sent to at a click), and
 * (edit mode) the same list to change, with a lock to keep them in one, and
 * sending them somewhere else for now.
 */
import { type Mover, type Whereabouts } from '../core/rounds';
import { type CatalogOverrides } from '../core/state';
import type { BandMember, CharacterPatch } from './api';
export declare const labelOf: (kit: string, catalog: CatalogOverrides) => string;
/** What everyone's comings and goings are worked out from. */
export declare const moversOf: (members: readonly BandMember[]) => Mover[];
/** Nothing, for somebody at home who never goes anywhere. (Who's with them can be seen.) */
export declare function WhereLine({ m, at, nameOf, catalog, stories }: {
    m: BandMember;
    at: Whereabouts;
    nameOf: (id: string) => string;
    catalog: CatalogOverrides;
    stories: boolean;
}): import("react").JSX.Element | null;
/** Everywhere they go, when and why, behind a button. `onGo`: have them there at once (not for somebody who's only visiting the class). */
export declare function Spaces({ m, here, movers, catalog, stories, onGo }: {
    m: BandMember; /** The room they're in. */
    here: string;
    movers: Mover[];
    catalog: CatalogOverrides;
    stories: boolean;
    onGo?: (kit: string) => void;
}): import("react").JSX.Element | null;
export declare function RoundsEditor({ m, movers, name, catalog, canDraft, onPatch, onChoose, onRedraft }: {
    m: BandMember;
    movers: Mover[];
    name: string;
    catalog: CatalogOverrides;
    /** There's an LLM, it isn't busy, and they've a story to go by. */
    canDraft: boolean;
    onPatch: (p: CharacterPatch) => void;
    /** Pick a room from pictures: to add to the list, or to send them to. */
    onChoose: (what: 'go' | 'send') => void;
    onRedraft: () => void;
}): import("react").JSX.Element;
