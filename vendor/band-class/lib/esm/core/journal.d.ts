/**
 * Band Class — the class's journal: what one's students have said to each
 * other, in their rooms and at Band Camp, and to other people's characters
 * there. It's its person's own copy: what was said at a camp stays in it when
 * the camp has closed. Shapes the server sends; no server code here.
 */
import type { CampCharacter } from './people';
/** Somebody in a conversation, as they were when they had it. */
export interface JournalSpeaker extends Pick<CampCharacter, 'member_id' | 'name' | 'title' | 'from' | 'to' | 'instrument' | 'look' | 'mood' | 'art_id'> {
    /** (Of one's own, only the member: `:e-2019-01`.) */
    key: string;
    /** Of the class this is the journal of. */
    own: boolean;
    /** Whose they are, when they're somebody else's; else empty. */
    person_id: string;
    person: string;
    /** Their page can be opened by whoever asked. */
    can_open: boolean;
    /** Who they were before they were started over; or they've left the class. */
    old: boolean;
}
export interface JournalEntry {
    id: string;
    speakers: JournalSpeaker[];
    /** `by`: which of the speakers. */
    lines: {
        by: number;
        text: string;
    }[];
    status: 'writing' | 'done' | 'failed';
    error: string | null;
    /** They got talking by themselves. */
    alone: boolean;
    /** In a room (`place`: which one, see rounds.ts), or at a camp, by a spot. */
    where: {
        at: 'room';
        kit: string;
        place: string;
    } | {
        at: 'camp';
        id: string;
        name: string;
        spot: string | null;
    };
    /** When. */
    when: string;
    /** When the words were there (ms). */
    told_at: number | null;
}
export interface JournalPage {
    entries: JournalEntry[];
    /** There are older ones. */
    more: boolean;
    /** Everybody in it, and everywhere: to look for them. */
    people: {
        key: string;
        name: string;
        own: boolean;
    }[];
    places: {
        id: string;
        kit: string | null;
        name: string;
    }[];
}
/** What's being said just now, in one's own class. */
export interface JournalNow {
    entries: JournalEntry[];
}
/** How they're found in a class's own journal. */
export declare const ownKey: (memberId: string) => string;
