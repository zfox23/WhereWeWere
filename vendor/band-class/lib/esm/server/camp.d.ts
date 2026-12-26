/**
 * Band Class — Band Camp: hosted places where the characters of several
 * people stay and mingle. Whoever hosts it invites people; each brings up to
 * five of their characters. Everyone there sees the characters' cards; a
 * character's page opens only to those its person lets into their classroom.
 */
import { type BandMember, type CampSummary, type CampView, type Common, type Steer, type Talk, type ShareId } from '../core';
import type { BandHost } from './host';
import { CampHub } from './hub';
import { Journal } from './journal';
import { Opinions } from './opinions';
interface CampRow {
    id: string;
    host_id: string;
    name: string;
    seed: number;
}
/** A character at camp whose member is still in their person's class. */
interface Present {
    key: string;
    personId: string;
    member: BandMember;
    shares: ShareId[];
}
export declare class Camps {
    private readonly host;
    /** Where each person's own copy of what's said goes. */
    private readonly journal;
    readonly hub: CampHub;
    /** What they make of each other. */
    readonly opinions: Opinions;
    constructor(host: BandHost, 
    /** Where each person's own copy of what's said goes. */
    journal: Journal);
    private get db();
    /** The camp, for someone who has joined it. */
    at(me: string, campId: string): Promise<CampRow>;
    private asHost;
    list(me: string): Promise<CampSummary[]>;
    create(me: string, name: unknown): Promise<{
        id: string;
    }>;
    rename(me: string, campId: string, name: unknown): Promise<void>;
    close(me: string, campId: string): Promise<void>;
    invite(me: string, campId: string, handle: unknown): Promise<void>;
    answer(me: string, campId: string, accept: boolean): Promise<void>;
    /** Leave (oneself), or be sent home (by the host). Their characters and conversations go with them (each keeps their own copy of what was said: journal.ts). */
    leave(me: string, campId: string, personId: string): Promise<void>;
    bring(me: string, campId: string, raw: unknown): Promise<void>;
    present(campId: string): Promise<Present[]>;
    view(me: string, campId: string): Promise<CampView>;
    live(me: string, campId: string): Promise<void>;
    /** Whether a cover or song belongs to a character someone has brought here. */
    has(me: string, campId: string, ownerId: string, what: {
        art?: string;
        song?: string;
    }): Promise<boolean>;
    walk(me: string, campId: string, raw: Record<string, unknown>): Promise<Steer>;
    release(me: string, campId: string): Promise<void>;
    private commonOf;
    private pair;
    common(me: string, campId: string, keyA: unknown, keyB: unknown): Promise<Common>;
    talks(me: string, campId: string): Promise<Talk[]>;
    removeTalk(me: string, campId: string, id: string): Promise<void>;
    /** One of mine gets talking to someone else's, or to a classmate. Answers at once; the words come when they're written. */
    talk(me: string, campId: string, raw: Record<string, unknown>): Promise<Omit<Talk, 'removable'>>;
    private begin;
    /** Writing in progress, for tests and shutdown. */
    private writing;
    settled(): Promise<void>;
    private write;
    private compose;
    /** Characters standing together get talking now and then, at camps someone still looks in on. */
    lookRound(): Promise<void>;
    /** Mostly two people's characters; now and then (or when there's only one person's here) two classmates. */
    private standingTogether;
    /** What was being written when the server stopped is written after all, if they're both still here. */
    pickUp(): Promise<void>;
    /** Look round every so often; returns how to stop. */
    start(): () => void;
}
export {};
