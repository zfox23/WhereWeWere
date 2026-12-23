/**
 * Band Class — where somebody goes: the line on their page that says where
 * they are and who with, and (edit mode) their list of rooms, with a lock to
 * keep them in one, and sending them somewhere for now.
 */
import { type Mover, type Whereabouts } from '../core/rounds';
import { type CatalogOverrides } from '../core/state';
import type { BandMember, CharacterPatch } from './api';
/** What everyone's comings and goings are worked out from. */
export declare const moversOf: (members: readonly BandMember[]) => Mover[];
/** `others`: who else is there. Nothing, for somebody alone at home who never goes anywhere. */
export declare function WhereLine({ m, at, others, nameOf, catalog, stories }: {
    m: BandMember;
    at: Whereabouts;
    others: string[];
    nameOf: (id: string) => string;
    catalog: CatalogOverrides;
    stories: boolean;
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
