/**
 * Band Class — who may come into a classroom: invites (accepted by whoever
 * is invited, and only while the owner lets visitors in), the guestbook they
 * may sign, and the link that shows a class to anyone who has it.
 */
import { type BandView, type GuestNote, type OpenLink, type PeopleView, type Person } from '../core';
import type { BandHost } from './host';
export declare const peopleById: (host: BandHost, ids: string[]) => Promise<Map<string, Person>>;
/** The person with this handle, who isn't `me`. */
export declare function findOther(host: BandHost, me: string, handle: unknown): Promise<Person>;
export declare function peopleView(host: BandHost, me: string): Promise<PeopleView>;
export declare function setSharing(host: BandHost, me: string, on: boolean): Promise<void>;
export declare function invite(host: BandHost, me: string, handle: unknown): Promise<void>;
export declare function answerInvite(host: BandHost, me: string, id: string, accept: boolean): Promise<void>;
/** Take an invite back, or stop visiting. */
export declare function endInvite(host: BandHost, me: string, id: string): Promise<void>;
/** Whose classrooms `me` may walk into now, among `owners`. */
export declare function mayVisit(host: BandHost, me: string, owners: string[]): Promise<Set<string>>;
/** The owner of a classroom `me` may visit; refuses otherwise, without saying why. */
export declare function visitable(host: BandHost, me: string, ownerId: string): Promise<Person>;
export declare function visit(host: BandHost, me: string, ownerId: string): Promise<BandView>;
export declare function notesIn(host: BandHost, me: string, ownerId: string): Promise<GuestNote[]>;
export declare function leaveNote(host: BandHost, me: string, ownerId: string, raw: Record<string, unknown>): Promise<void>;
export declare function removeNote(host: BandHost, me: string, ownerId: string, id: string): Promise<void>;
/** Make the link, or change what it shows. The address stays the same until it's switched off. */
export declare function setLink(host: BandHost, me: string, raw: Record<string, unknown>): Promise<OpenLink>;
export declare function dropLink(host: BandHost, me: string): Promise<void>;
/** Whose class a link opens, and what of it. */
export declare function linkOf(host: BandHost, token: string): Promise<{
    owner: Person;
    link: OpenLink;
}>;
export declare function openView(host: BandHost, token: string): Promise<BandView>;
