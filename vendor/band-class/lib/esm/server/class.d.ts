/**
 * Band Class — one person's class: the document they (and the LLM) have made
 * of it, the spans of its members, and the class as its page shows it, to
 * its owner or to somebody else.
 */
import { type BandMember, type BandSegment, type BandState, type BandView, type Person } from '../core';
import type { BandHost, Queryable, StatsRange } from './host';
export declare function loadState(host: BandHost, personId: string, db?: Queryable): Promise<BandState>;
export declare function saveState(host: BandHost, personId: string, state: BandState, db?: Queryable): Promise<void>;
/**
 * Change the stored document under a row lock, so two quick edits (a typed
 * name, then a picked outfit) can't overwrite each other.
 */
export declare function updateState(host: BandHost, personId: string, change: (s: BandState) => BandState | void): Promise<BandState>;
export interface ResolvedSegment extends BandSegment {
    /** YYYY-MM, inclusive. */
    end: string;
}
/** The segments in use (the owner's, or detected) with their last months. */
export declare function resolveSegments(host: BandHost, personId: string, state: BandState): Promise<{
    segments: ResolvedSegment[];
    detected: BandSegment[];
    firstMonth: string;
    lastMonth: string;
}>;
/** The stats range of a segment. */
export declare const segmentRange: (s: ResolvedSegment) => StatsRange;
/** The day after YYYY-MM-DD. */
export declare function nextDay(d: string): string;
export interface MemberSpan {
    id: string;
    kind: BandMember['kind'];
    from: string;
    to: string;
    range: StatsRange;
}
/** Every member's span, in class order (guests by their start, after the era they start in). */
export declare function memberSpans(host: BandHost, personId: string, state: BandState): Promise<{
    spans: MemberSpan[];
    resolved: {
        segments: ResolvedSegment[];
        detected: BandSegment[];
        firstMonth: string;
        lastMonth: string;
    };
}>;
interface Whole {
    state: BandState;
    spans: MemberSpan[];
    members: BandMember[];
    resolved: Awaited<ReturnType<typeof resolveSegments>>;
}
/** Which changes have happened, so work begun before one isn't kept after it. */
export declare function forgetMembers(personId: string): void;
/** Someone's class, kept for a couple of minutes: a camp and its pictures and songs ask for it again and again. */
export declare function classOf(host: BandHost, personId: string): Promise<Whole>;
/** The class for its owner, everything in it. */
export declare function ownView(host: BandHost, personId: string): Promise<BandView>;
/**
 * The class for somebody else. Built up from what may be seen, never cut
 * down from everything, so something added to a class stays private until
 * it's let through here: no margin notes, no plan, no catalog, no errors.
 */
export declare function viewFor(host: BandHost, ownerId: string, owner: Person | null, see: {
    access: 'visitor' | 'link';
    stories: boolean;
    members?: string[];
}): Promise<BandView>;
/** Whether a cover or a song belongs to one of these members (all of the class when not given). */
export declare function classHas(host: BandHost, ownerId: string, what: {
    art?: string;
    song?: string;
}, members?: string[]): Promise<boolean>;
export {};
