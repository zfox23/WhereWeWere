/**
 * Band Class — classmates who are in the same room get talking, and the
 * journal of it. Where everyone is, is worked out just as their page does
 * (core/rounds.ts), by the clock on their person's own wall: so the browser
 * says which that is when the class is looked at. The words are written by
 * their person's own LLM, and are theirs alone unless they share them.
 *
 * The journal also keeps a copy of every conversation their characters have
 * at Band Camp (camp.ts), which is there when the camp no longer is. Torn out
 * at the camp, it's torn out here too; torn out here, only here.
 */
import { type BandMember, type JournalEntry, type JournalPage, type Whereabouts } from '../core';
import type { BandHost, Queryable } from './host';
/** A character at a camp, as camp.ts has them. */
export interface AtCamp {
    personId: string;
    member: BandMember;
}
/** The time on a wall in `zone`, as a Date whose own hours say it. */
export declare function wallDate(now: Date, zone: string): Date;
/** Where everyone in a class is, by the clock in `zone`. */
export declare function whereInZone(members: readonly BandMember[], now: Date, zone: string): {
    where: Map<string, Whereabouts>;
    wall: Date;
};
export declare class Journal {
    private readonly host;
    constructor(host: BandHost);
    private get db();
    /** Somebody's looking at their class, and this is the clock they go by. */
    seen(me: string, zone: unknown): Promise<void>;
    private entries;
    /**
     * A page of someone's journal, newest first. `shared`: only what they share
     * with others, which is what was said among their own: another person's
     * character is never theirs to show.
     */
    page(me: string, ownerId: string, ask?: {
        who?: unknown;
        where?: unknown;
        before?: unknown;
        shared?: boolean;
        all?: boolean;
    }): Promise<JournalPage>;
    /** What's being said in one's rooms just now, or has just been. */
    now(me: string): Promise<{
        entries: JournalEntry[];
    }>;
    remove(me: string, id: string): Promise<void>;
    /** Keep a copy of what was said at a camp, for each person who had somebody in it. `row`: a done one, of band_talks. */
    keep(camp: {
        id: string;
        name: string;
    }, row: any, present: {
        a: AtCamp | null;
        b: AtCamp | null;
    }): Promise<void>;
    /** Those said before there was a journal, or as the server stopped. */
    catchUp(): Promise<void>;
    /** Torn out at the camp, for everyone. */
    tornOut(talkId: string): Promise<void>;
    /** Who's together in which room now: those with a name, in the order they came. */
    private together;
    /** Get everybody in a room talking. Answers at once; the words come when they're written. */
    talk(me: string, raw: Record<string, unknown>): Promise<JournalEntry>;
    private begin;
    private writing;
    /** Everything being written is (for tests and shutdown). */
    settled(): Promise<void>;
    private write;
    private compose;
    /**
     * What they'd remember: the last two times two or more of them talked, here
     * or at a camp; and for each, what they last said to somebody else's
     * character. (Only their own words: what the other said was for that camp.)
     * Who they were before they were started over is somebody they never met.
     */
    private memories;
    /** Classmates who are in the same room get talking now and then, in classes someone still looks in on. */
    lookRound(): Promise<void>;
    /** What was being written when the server stopped is written after all, if they're all still in the class. */
    pickUp(): Promise<void>;
    /** Look round every so often; returns how to stop. */
    start(): () => void;
    backup(personId: string): Promise<unknown[]>;
    /** What isn't here yet, back again. */
    restore(personId: string, raw: unknown, db?: Queryable): Promise<void>;
}
