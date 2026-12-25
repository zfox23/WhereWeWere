/**
 * Band Class — a class as a file: the one shape for a class written here, by
 * hand, or anywhere else. Everything somebody reads on a student's page is in
 * it; the plays themselves aren't.
 */
import { type BandGuest, type CastMember, type Character } from './state';
import { type Intro } from './intro';
import type { BandMember, BandView } from './types';
export declare const CLASS_FORMAT = "band-class";
export type ClassFileMember = Omit<Character, 'edited' | 'drafted_at' | 'since' | 'draft_error' | 'told' | 'interview'> & Pick<CastMember, 'id' | 'era' | 'spans' | 'song'> & {
    kind: BandMember['kind'];
    /** For a guest performer: what they stand for. */
    guest?: Pick<BandGuest, 'songs' | 'artists'>;
};
export interface ClassFile {
    format: typeof CLASS_FORMAT;
    version: 1;
    title: string;
    subtitle: string;
    /** Whether visitors may read the notes and the data. */
    open_notes: boolean;
    members: ClassFileMember[];
    /** What newcomers are told (intro.ts), if it's been written. */
    intro?: Omit<Intro, 'asks' | 'asked_at'>;
}
/** One's own class as a file. What the page works out for itself is written in. */
export declare function toClassFile(view: BandView): ClassFile;
export interface ReadClass {
    title: string | null;
    subtitle: string | null;
    open_notes: boolean;
    cast: CastMember[];
    guests: BandGuest[];
    characters: Record<string, Character>;
    intro: Intro | null;
}
/** A class from a file, or why it isn't one. Nobody is left out quietly. */
export declare function readClassFile(raw: unknown): ReadClass | {
    error: string;
};
