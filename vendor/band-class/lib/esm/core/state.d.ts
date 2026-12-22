/**
 * Band Class — what the user (and the LLM) have made of their class, stored
 * as one JSON document per user (`music_band.state`), and the rules that keep
 * it sound. Shared by the server (validation on write) and the client (types,
 * defaults).
 *
 * The music itself isn't stored here: eras are spans of months, and their
 * statistics are worked out from the plays whenever the class is opened.
 */
import { type LookPart, type CatalogItem, type CatalogKind, type StorySectionId } from './catalog';
/** A span of listening, from its first month to the next segment's (the last runs to now). */
export interface BandSegment {
    /** Stable: a student's story stays with it when its boundaries move. */
    id: string;
    /** First month, YYYY-MM. */
    start: string;
    kind: 'era' | 'interlude';
}
export interface CharacterLook extends Record<LookPart, string> {
    /** A second hair colour (tips, streaks or the sides), or 'none'. */
    hairColor2: string;
    /** More accessories, at most MAX_EXTRAS. */
    extras: string[];
    /** Index into SKIN_TONES. */
    skin: number;
}
export interface CharacterScene {
    kit: string;
    modifiers: string[];
}
/** Fields a student has; the ones in `edited` are the user's and a redraft leaves them alone. */
export declare const CHARACTER_FIELDS: readonly ['name', 'title', 'instrument', 'look', 'scene', 'moods', 'who', 'life', 'music', 'ending'];
export type CharacterField = (typeof CHARACTER_FIELDS)[number];
export interface Character {
    name: string;
    title: string;
    instrument: string;
    look: CharacterLook;
    scene: CharacterScene;
    /** Mood words with a strength 1–5. */
    moods: [string, number][];
    sections: Record<StorySectionId, string>;
    /** The user's own note in the margin; the LLM may read it, never write it. */
    note: string;
    edited: CharacterField[];
    drafted_at: string | null;
    draft_error: string | null;
}
/** A guest performer: songs or artists the user picked, over a span of days. */
export interface BandGuest {
    id: string;
    /** YYYY-MM-DD, inclusive. */
    from: string;
    to: string;
    /** song_keys picked from the plays. */
    songs: string[];
    /** Artist names (matched case-insensitively against a play's first artist). */
    artists: string[];
}
/** The user's changes to the catalog: items switched off for the LLM, and their own labels and hints. */
export interface CatalogOverride {
    off?: boolean;
    label?: string;
    hint?: string;
}
export type CatalogOverrides = Partial<Record<CatalogKind, Record<string, CatalogOverride>>>;
/** One student's place in the plan for the class. */
export interface LoreEntry {
    name: string;
    /** Where their chapter really happens. */
    setting: string;
    /** What truly changed for them in this era. */
    arc: string;
    /** The one impossible thing about them, grown from something real. */
    twist: string;
    /** What really ties them to the others. */
    ties: string;
    /** The true things their story is built on, word for word from the user's data. */
    anchors: string[];
}
/**
 * The plan the LLM makes for the whole class before their stories, from what
 * really happened and what really carried on from era to era, so each can be
 * told on its own and still belong with the rest.
 */
export interface BandLore {
    premise: string;
    /** Real places, artists, habits and unfinished business that turn up in more than one era. */
    threads: string[];
    /** By member id. */
    members: Record<string, LoreEntry>;
}
export interface BandState {
    title: string | null;
    subtitle: string | null;
    /** Null: detected from the plays each time. Set once the user edits them. */
    segments: BandSegment[] | null;
    characters: Record<string, Character>;
    guests: BandGuest[];
    catalog: CatalogOverrides;
    /** Null until a class is first written. */
    lore: BandLore | null;
}
export declare const EMPTY_STATE: BandState;
export declare const LIMITS: {
    title: number;
    subtitle: number;
    name: number;
    charTitle: number;
    section: number;
    note: number;
    moods: number;
    moodWord: number;
    segments: number;
    guests: number;
    guestSongs: number;
    guestArtists: number;
    label: number;
    hint: number;
    premise: number;
    threads: number;
    thread: number;
    lore: number;
    anchors: number;
    anchor: number;
};
export declare const isMonth: (v: unknown) => v is string;
export declare const isDay: (v: unknown) => v is string;
export declare const isSegmentId: (v: unknown) => v is string;
/** Text from the user: trimmed, control characters gone, at most `max` characters. */
export declare function cleanText(v: unknown, max: number, multiline?: boolean): string;
/** A small, stable hash of a string (FNV-1a). */
export declare function hashString(s: string): number;
/** Before the LLM (or the user) has said otherwise: a look and room chosen from the id. */
export declare function defaultCharacter(id: string): Character;
/**
 * A character from anywhere (the database, a backup, a PATCH merged over
 * the stored one, the LLM): every field present and valid, falling back to
 * `base` field by field.
 */
export declare function sanitizeCharacter(raw: unknown, base: Character): Character;
/** Which fields a PATCH from the user changes (and so become theirs). */
export declare function editedFieldsOf(patch: Record<string, unknown>): CharacterField[];
/**
 * Segments as the user left them: sorted, unique months, unique ids, and
 * never two interludes in a row (they merge). Null when there are none.
 */
export declare function sanitizeSegments(v: unknown): BandSegment[] | null;
export declare function sanitizeGuest(v: unknown): BandGuest | null;
export declare function sanitizeCatalog(v: unknown): CatalogOverrides;
/** The plan for the class, from the LLM or the database; null when there's nothing usable in it. */
export declare function sanitizeLore(v: unknown): BandLore | null;
/** The whole document, from the database or a backup. */
export declare function sanitizeState(v: unknown): BandState;
/** A character's stored state, or its defaults. */
export declare const characterOf: (state: BandState, id: string) => Character;
/** The month after YYYY-MM. */
export declare function nextMonth(m: string): string;
/** Months from a to b, inclusive (empty when b < a). */
export declare function monthRange(a: string, b: string): string[];
/** A fresh segment id not in `taken`, based on its month. */
export declare function segmentIdFor(start: string, taken: Set<string>): string;
/** A catalog list with the user's labels and hints, and whether each is switched off for the LLM. */
export declare function effectiveItems(kind: CatalogKind, overrides: CatalogOverrides): (CatalogItem & {
    off: boolean;
})[];
