/**
 * Band Class — the life behind each student, for the LLM.
 *
 *   LifeContext   what happened in a span, and what changed since the era before (from the host)
 *   lifeFacts     the same as short, true lines ("[trip] Lisbon, Portugal, April 2019...")
 *   musicFacts    the span's music as lines of the same kind
 *   fitFacts      as many of them as a context window has room for
 *   pickFacts     a varied handful of them, when the LLM hasn't chosen
 *   continuities  what really carries on from one era to another
 *
 * Never who was there, and nothing about sleep: the LLM makes too much of it.
 */
import type { BandStats } from '../core';
export interface LifeRange {
    /** YYYY-MM-DD. */
    from: string;
    /** Exclusive. */
    to: string;
}
export interface LifeContext {
    /** Where most of their days were. */
    home: string | null;
    /** Where most of their days were in the era before, when that's somewhere else. */
    movedFrom: string | null;
    trips: {
        place: string;
        days: number;
        months: string[];
        first: boolean;
        venues: string[];
    }[];
    regulars: {
        name: string;
        category: string | null;
        visits: number;
        began: boolean;
    }[];
    /** Regular places of the era before that they stopped going to. */
    stopped: string[];
    events: {
        title: string;
        month: string;
        location: string | null;
    }[];
    routines: {
        title: string;
        times: number;
    }[];
    notes: {
        month: string;
        text: string;
    }[];
    moods: {
        average: number | null;
        before: number | null;
        /** Activities logged with moods. `more`: a lot more than in the era before. */
        activities: {
            name: string;
            times: number;
            more: boolean;
        }[];
        notes: {
            month: string;
            mood: number;
            text: string;
        }[];
    };
    checkinNotes: {
        month: string;
        place: string;
        text: string;
    }[];
    media: {
        title: string;
        type: string;
        by: string | null;
        month: string;
        finished: boolean;
        rating: number | null;
    }[];
    movement: {
        activity: string;
        times: number;
        km: number;
        before: number;
        longest: {
            name: string;
            km: number;
            month: string;
        } | null;
    }[];
}
/** One true thing about an era. */
export interface Fact {
    kind: string;
    text: string;
}
export declare function lifeFacts(l: LifeContext): Fact[];
/** The era's music as facts, with what stayed and what went since the era before. */
export declare function musicFacts(s: BandStats, before: BandStats | null): Fact[];
/** The first of each kind, then the second of each...: `n` facts of as many kinds as there are. */
export declare function pickFacts(facts: Fact[], n: number): Fact[];
/** The facts that fit in `chars`, in their order: every kind gives up its last ones first. */
export declare function fitFacts(facts: Fact[], chars: number): Fact[];
/** Artists, places and habits found in two or more eras, with the numbers of the students they belong to. */
export declare function continuities(eras: {
    stats: BandStats;
    life: LifeContext;
}[]): string[];
