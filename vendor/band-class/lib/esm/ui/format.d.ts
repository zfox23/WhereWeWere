/**
 * Band Class — words and numbers for the page.
 */
import type { BandMember } from './api';
/** "Mar ’14" from YYYY-MM or YYYY-MM-DD. */
export declare function shortMonth(d: string): string;
/** "Jan ’14 – Mar ’15"; one month alone when it starts and ends in it. */
export declare function shortSpan(from: string, to: string): string;
/** "01/14 - 03/15" (month/year); one month alone when it starts and ends in it. */
export declare function numSpan(from: string, to: string): string;
/** A student's first name ("Wren" for "Wren Hollis"); "The Navigator's Watch" is no first name, so it keeps all but the "The". */
export declare const firstName: (name: string) => string;
/** "March 2014 – June 2015" (or a day span for a guest). */
export declare function longSpan(from: string, to: string, days?: boolean): string;
export declare const n: (v: number) => string;
export declare function hourLabel(h: number): string;
/** Someone's era: in the words it was given, or its months. */
export declare const eraOf: (m: BandMember) => string;
/** What to know about them first. */
export declare const highlightsOf: (m: BandMember) => string[];
export declare const displayName: (m: BandMember, index: number) => string;
/** The art the student's colours come from. */
export declare const artIdOf: (m: BandMember) => string | null;
/** A student's top song with a preview: the one an exported page carries for them. */
export declare const songOf: (m: BandMember) => string | null;
/** A fresh shuffle for this visit: pass it to playlistOf. */
export declare const newVisitSeed: () => number;
/**
 * The student's songs with previews, in this visit's shuffled order (every
 * song equally likely anywhere). A song whose preview turns up mid-visit
 * slots into its place without reshuffling the rest.
 */
export declare const playlistOf: (m: BandMember, seed: number) => string[];
