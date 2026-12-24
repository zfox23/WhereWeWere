/**
 * Band Class — the margin of a student's page: what the user wrote there, by
 * hand or by being interviewed.
 *
 * In an interview the student holds up real things from their era (a song, a
 * café, a trip) with three wrong ideas about each, and the user sets them
 * straight. What the user typed is taped in the margin under the thing it's
 * about: the words are only ever theirs, and the thing says what they're
 * about. What was asked, and which idea was tapped, is kept apart (`told`),
 * for whoever reads the era; it's nobody else's to see.
 */
import { type Character } from './state';
export declare const EXHIBIT_KINDS: readonly ['song', 'artist', 'album', 'place', 'trip', 'event', 'media', 'person', 'activity', 'quote', 'habit', 'season'];
export type ExhibitKind = (typeof EXHIBIT_KINDS)[number];
/** A real thing from an era. Worked out from the record, never by the LLM. */
export interface Exhibit {
    kind: ExhibitKind;
    title: string;
    /** "14 visits", "3 days, September 2020". */
    detail: string;
    song_key?: string;
    art_id?: string;
    album?: string;
}
/** The user's words, under what they're about (null: about nothing in particular). */
export interface Caption {
    id: string;
    exhibit: Exhibit | null;
    text: string;
}
export interface Theory {
    text: string;
    /** What the student says when it's tapped. */
    reply: string;
}
export interface Question {
    /** Null: the last question, which is about whatever's missing. */
    exhibit: Exhibit | null;
    ask: string;
    /** Three, or none where a joke has no place. */
    theories: Theory[];
}
export interface Answer {
    pick: number | null;
    text: string;
}
export interface Interview {
    id: string;
    made_at: string;
    hello: string;
    bye: string;
    questions: Question[];
    /** One for each question. */
    answers: Answer[];
}
/** What a caption answered (the same id), or an idea that was tapped and not explained. */
export interface Told {
    id: string;
    about: string;
    ask: string;
    picked: string;
}
export declare const MARGIN: {
    captions: number;
    told: number;
    text: number;
    title: number;
    detail: number;
    ask: number;
    theory: number;
    reply: number;
    say: number;
    questions: number;
};
export declare function sanitizeExhibit(v: unknown): Exhibit | null;
export declare function sanitizeCaptions(v: unknown): Caption[];
export declare function sanitizeTold(v: unknown): Told[];
/** One answer for each question, whatever came. */
export declare function sanitizeAnswers(v: unknown, questions: Question[]): Answer[];
export declare function sanitizeInterview(v: unknown): Interview | null;
type Margin = Pick<Character, 'note' | 'captions' | 'told' | 'interview'>;
/** What stays when a student is started over. */
export declare const marginOf: ({ note, captions, told, interview }: Margin) => Margin;
/**
 * The interview over: `lines` (question number and words, as the user left
 * them) go in the margin. Something typed and then taken out is forgotten
 * altogether; an idea tapped without a word is kept for the reader only.
 */
export declare function closeInterview(c: Margin, answers: Answer[], lines: {
    q: number;
    text: string;
}[]): Margin;
/** The captions with their words changed. One that isn't there any more, or has no words, goes, and what was asked with it. */
export declare function editCaptions(c: Margin, edits: unknown): Pick<Margin, 'captions' | 'told'>;
export declare const kindOf: (e: Exhibit) => string;
/** Everything in the margin, for whoever reads the era ('' when there's nothing). */
export declare function marginRecord(c: Margin): string;
/** What's in the margin that a story mustn't repeat: the user's words, and the real names of what they're about (music may be named). */
export declare function marginSecrets(c: Margin): {
    words: string[];
    reals: string[];
};
/** What `LoreEntry.heard` says once this margin has been read: the note as it is, or, with more in it than that, a mark of it all. */
export declare const heardOf: (c: Margin) => string;
export {};
