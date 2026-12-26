/**
 * Band Class — the people in it: invites into a classroom, its guestbook,
 * the link anyone can open, and camps. Shapes the server sends; no server
 * code here.
 */
import type { CharacterLook } from './state';
import type { BandSong } from './types';
/** Someone with an account in the host app. `id` means something only to it. */
export interface Person {
    id: string;
    /** What they're found by. */
    handle: string;
    name: string;
}
export type InviteStatus = 'pending' | 'accepted' | 'declined';
/** An invite into a classroom, as either side sees it. */
export interface Invite {
    id: string;
    /** The other person. */
    person: Person;
    status: InviteStatus;
    at: string;
    /** Whether the classroom can be visited now (accepted, and its owner lets visitors in). */
    open: boolean;
}
/** The link that shows a class to anyone who has it. */
export interface OpenLink {
    token: string;
    /** The members it shows. */
    members: string[];
    /** Whether their stories are shown too. */
    stories: boolean;
    /** And what's written in their margins. */
    notes: boolean;
}
export interface PeopleView {
    me: Person;
    /** Whether the people invited can visit: off until switched on. */
    sharing: boolean;
    /** Invites given: who may visit mine. */
    given: Invite[];
    /** Invites received: whose I may visit. */
    received: Invite[];
    link: OpenLink | null;
}
/** A note left in a class: on a member's page, or on the chalkboard (no member). */
export interface GuestNote {
    id: string;
    member_id: string | null;
    author: Person;
    text: string;
    at: string;
    /** Whether whoever asked may take it down. */
    removable: boolean;
}
/**
 * What a character may draw on in conversation, and in what they make of
 * others (core/opinions.ts), beyond their card. Each is
 * ticked by their person, for each character at each camp; all off at first.
 * Hard subjects and margin notes are left out whatever is ticked.
 */
export declare const SHARES: readonly [{
    readonly id: 'story';
    readonly label: 'Their story may come up';
    readonly hint: 'With their familiar, sidekick, room and the line that sums them up.';
}, {
    readonly id: 'universe';
    readonly label: 'Their place in your universe';
    readonly hint: 'Where they live, what they do, and how they’re tied to their classmates. Never their secret.';
}, {
    readonly id: 'essence';
    readonly label: 'What the era felt like';
    readonly hint: 'As the LLM summed it up for their story, with nothing real named.';
}, {
    readonly id: 'listening';
    readonly label: 'Listening habits';
    readonly hint: 'New favourites, who they stopped playing, and the hour they play most.';
}, {
    readonly id: 'media';
    readonly label: 'Books, films and games';
    readonly hint: 'Real titles from the era: finished, or liked.';
}, {
    readonly id: 'activities';
    readonly label: 'Activities';
    readonly hint: 'Running, swimming and so on: how much, and whether it was new. Never where.';
}, {
    readonly id: 'travels';
    readonly label: 'Trips and cities, in disguise';
    readonly hint: 'Your own LLM first turns each into a place in an invented world. Only that is passed on.';
}];
export type ShareId = (typeof SHARES)[number]['id'];
export declare const cleanShares: (raw: unknown) => ShareId[];
/** A character brought to camp, as everyone there sees them: a short card, never their story. */
export interface CampCharacter {
    key: string;
    person_id: string;
    member_id: string;
    name: string;
    title: string;
    from: string;
    to: string;
    instrument: string;
    look: CharacterLook;
    /** How they hold themselves. */
    mood: 'bright' | 'low' | 'calm';
    songs: (Pick<BandSong, 'song_key' | 'title' | 'artists' | 'preview' | 'art_id'> & {
        album?: string | null;
    })[];
    art_id: string | null;
    /** Whether their page can be opened by whoever asked. */
    can_open: boolean;
    /** What of theirs may come up in conversation: told only to their own person. */
    shares?: ShareId[];
}
export interface CampPerson extends Person {
    status: 'invited' | 'joined';
    host: boolean;
}
export interface CampSummary {
    id: string;
    name: string;
    host: Person;
    /** Mine to run. */
    mine: boolean;
    status: 'invited' | 'joined';
    people: number;
    characters: number;
}
export interface CampView {
    id: string;
    name: string;
    seed: number;
    mine: boolean;
    me: string;
    people: CampPerson[];
    characters: CampCharacter[];
    /** The host's LLM can write conversations. */
    can_talk: boolean;
    /** The server's clock when it answered (ms). */
    now: number;
}
export interface TalkLine {
    by: 'a' | 'b';
    text: string;
}
export interface Talk {
    id: string;
    /** Character keys, and what they were called then. */
    a: {
        key: string;
        name: string;
    };
    b: {
        key: string;
        name: string;
    };
    status: 'writing' | 'done' | 'failed';
    lines: TalkLine[];
    /** They got talking by themselves. */
    alone: boolean;
    /** Where they stood (a spot's name), if at one. */
    spot: string | null;
    at: string;
    /** When it was finished, for playing it out over their heads (ms). */
    told_at: number | null;
    error?: string | null;
    removable: boolean;
}
/** How long each line of a conversation stays up (ms). */
export declare const LINE_MS = 5000;
/** The most characters one person brings to a camp. */
export declare const MAX_BROUGHT = 5;
export declare const MAX_CAMP_PEOPLE = 8;
export declare const MAX_NOTE = 280;
export declare const MAX_CAMP_NAME = 60;
