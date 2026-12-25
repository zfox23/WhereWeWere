/**
 * Band Class — a class's data for its pages (one's own, someone else's, or
 * the one behind a link), the draft job's progress, and each student's
 * colours from their album art.
 */
import { type BandMember, type BandView, type Character, type CharacterPatch, type DraftRequest, type JobStatus } from './api';
import type { Palette } from './art/figure';
/** Whose class to show. */
export type ClassSource = {
    kind: 'mine';
} | {
    kind: 'visit';
    personId: string;
} | {
    kind: 'link';
    token: string;
};
/** Where a class's own pages start. */
export declare const homeOf: (source: ClassSource) => string;
export interface BandContextValue {
    source: ClassSource;
    /** For looking and listening only: somebody else's class, or an exported copy. */
    readOnly: boolean;
    view: BandView | null;
    error: string | null;
    setView: (v: BandView) => void;
    reload: () => Promise<void>;
    patchCharacter: (id: string, patch: CharacterPatch) => Promise<Character | null>;
    /** A student as the server has just said they are. */
    putCharacter: (id: string, c: Character) => void;
    draft: (req: DraftRequest) => Promise<void>;
    job: JobStatus | null;
    jobError: string | null;
    cancelJob: () => void;
    palettes: Map<string, Palette>;
    editing: boolean;
    setEditing: (v: boolean) => void;
    /** This visit's shuffle: the same order on the classroom and a student's page, a new one next visit. */
    seed: number;
}
export declare const BandContext: import("react").Context<BandContextValue | null>;
export declare function useBandContext(): BandContextValue;
export declare function usePalettes(members: BandMember[] | undefined): Map<string, Palette>;
/** (Mount it afresh for another class: the source doesn't change while it's there.) */
export declare function useBandState(source?: ClassSource): BandContextValue;
