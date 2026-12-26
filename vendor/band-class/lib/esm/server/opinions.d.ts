/**
 * Band Camp — what the characters make of each other: asked for by somebody
 * at the camp, written by its host's LLM, and there for everyone at it to
 * read. As few requests as it takes:
 *
 *   asked    one for each character who's asked, about all the others they've
 *            said nothing of yet; then one for the answers of a few at a time
 *   a talk   one for what the two think now, and one for their answers, if
 *            they guess at anything new
 *
 * Every opinion is kept (band_opinions): the latest is what they think now.
 * They stay with the two people's places at the camp, as conversations do.
 */
import { type BandMember, type CampOpinions, type Opinion, type ShareId } from '../core';
import type { BandHost } from './host';
import type { CampHub } from './hub';
export interface AtCamp {
    key: string;
    personId: string;
    member: BandMember;
    shares: ShareId[];
}
/** What it needs of the camps themselves (camp.ts). */
export interface CampDoor {
    readonly hub: CampHub;
    /** The camp, for someone who has joined it. */
    at(me: string, campId: string): Promise<{
        id: string;
        host_id: string;
    }>;
    present(campId: string): Promise<AtCamp[]>;
}
export declare class Opinions {
    private readonly host;
    private readonly camps;
    /** Camps where they're being asked, and how it went last time. (Kept in this process, like the hub: what's been written is saved as it comes, and what's missing can be asked for again.) */
    private readonly rounds;
    constructor(host: BandHost, camps: CampDoor);
    private get db();
    /** The latest of each, by whose of whom; only of who they are now. */
    private latest;
    private left;
    private toOpinion;
    view(me: string, campId: string): Promise<CampOpinions>;
    private keysOf;
    /** What one has made of another, newest first. */
    history(me: string, campId: string, byKey: unknown, ofKey: unknown): Promise<Opinion[]>;
    /** One version, taken out by the host or either of the two whose characters they are. What was thought before it is what's thought now. */
    remove(me: string, campId: string, id: string): Promise<void>;
    /** Ask everyone what they make of everyone they've said nothing of yet. Answers at once; opinions come as they're written. */
    ask(me: string, campId: string): Promise<CampOpinions>;
    private readonly writing;
    /** Everything being written is (for tests and shutdown). */
    settled(): Promise<void>;
    private track;
    private round;
    private llmOf;
    /** What they played most, not what their playlist has drawn. */
    private played;
    /** Somebody, with whatever their person ticked; and the real names that mustn't be said. */
    private speaker;
    /** Ask; once more if something real was named; then cut the sentences it's in. */
    private askVeiled;
    /** What's been said at the camp by those who are who they were then, newest first. */
    private said;
    private firstViews;
    /** (Not once either of the two people has left.) */
    private keep;
    /** What those who were guessed about say to it. `rows`: opinions nobody has answered. */
    private answers;
    /** Two have talked: what they make of each other may change, if either had been asked. */
    afterTalk(camp: {
        id: string;
        host_id: string;
    }, aKey: string, bKey: string, alone: boolean): void;
    private change;
}
