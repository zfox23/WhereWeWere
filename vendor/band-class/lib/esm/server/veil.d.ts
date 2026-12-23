/**
 * The veil between someone's life and the stories made from it.
 *
 *   gentleLife   the life with its hardest entries taken out, before any LLM reads it
 *   makeVeil     finds the real things (places, events, names, dates, phrases from
 *                notes) in what the LLM wrote, and can cut the sentences they're in
 *
 * It finds what no story says, too: illness of the mind, by any name, and
 * wanting to die. A heavy season gets through; a diagnosis doesn't, whoever's
 * it is.
 *
 * The prompts ask for all this too, but a prompt is a request. This is what
 * holds: stories are read by visitors, by link, and out loud at Band Camp.
 */
import type { BandStats } from '../core';
import type { LifeContext } from './facts';
/** Whether a text keeps off the hardest subjects. */
export declare const isGentle: (text: string) => boolean;
export declare function gentleLife(l: LifeContext): LifeContext;
export interface VeilSource {
    lives: LifeContext[];
    /** The user's own notes in the margin. */
    notes: string[];
    /** The real names of the landmarks in them, as the LLM read them. */
    reals: string[];
    /** Songs and artists may be named: they're the one real thing in a story. */
    music: BandStats[];
    /** The universe as it stands. Its names were looked at when it was made: one that's also in a note is a coincidence. */
    own?: string[];
    /** False: years and dates may be said. */
    dates?: boolean;
}
export interface Veil {
    /** The real things in every string of a reply (except under a `real` key), each once. */
    find: (v: unknown) => string[];
    /** The reply without the sentences they're in. */
    strip: <T>(v: T) => T;
}
export declare function makeVeil({ lives, notes, reals, music, own, dates }: VeilSource): Veil;
