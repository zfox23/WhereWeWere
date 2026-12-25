/**
 * Band Class — what the user (and the LLM) have made of their class, stored
 * as one JSON document per user (`music_band.state`), and the rules that keep
 * it sound. Shared by the server (validation on write) and the client (types,
 * defaults).
 *
 * The music itself isn't stored here: eras are spans of months, and their
 * statistics are worked out from the plays whenever the class is opened.
 */
import { type Intro } from './intro';
import { type Caption, type Interview, type Told } from './margin';
import { type LookPart, type ColourPart, type Form, type CatalogItem, type CatalogKind, type StorySectionId } from './catalog';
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
    form: Form;
    /** #rrggbb for the parts that don't take the album's colours. */
    colours: Partial<Record<ColourPart, string>>;
}
export interface CharacterScene {
    kit: string;
    modifiers: string[];
}
/** A room that isn't theirs, but where they're often to be found. */
export interface Haunt {
    kit: string;
    /** What brings them, in a line. */
    why: string;
    /** Usual hours, 0–23; over midnight when `to` is the smaller. */
    from: number;
    to: number;
}
/** Kept in a room (`until` null), or sent there for now. Times in ms. */
export interface Held {
    kit: string;
    at: number;
    until: number | null;
}
/** Where they go besides their own room, and whom they look up (rounds.ts works out the rest). */
export interface Rounds {
    haunts: Haunt[];
    /** Members they're tied to. `uneasy`: they'd as soon not meet, and sometimes do. */
    company: {
        id: string;
        uneasy: boolean;
    }[];
    held: Held | null;
    /** The list of rooms was changed by hand: only asking for this student's rooms replaces it. */
    edited: boolean;
}
export declare const noRounds: () => Rounds;
/** Fields a student has; the ones in `edited` are the user's and a redraft leaves them alone. */
export declare const CHARACTER_FIELDS: readonly ['name', 'title', 'instrument', 'look', 'scene', 'moods', 'details', 'who', 'life', 'music', 'ending'];
export type CharacterField = (typeof CHARACTER_FIELDS)[number];
export interface Character {
    name: string;
    title: string;
    instrument: string;
    look: CharacterLook;
    /** The room that's theirs. */
    scene: CharacterScene;
    rounds: Rounds;
    /** Mood words with a strength 1–5. */
    moods: [string, number][];
    sections: Record<StorySectionId, string>;
    /** Titles of their own for sections ("What happened"), where they have one. */
    headings: Partial<Record<StorySectionId, string>>;
    /** Familiar, Sidekick, Alignment...: a label and a line each. */
    details: [string, string][];
    /** Who they are in a line, for the card over their name elsewhere. */
    blurb: string;
    /** What to know first, on the card in the classroom; worked out from the music when there are none. */
    highlights: string[];
    /** The listening behind them, when somebody wrote it up; worked out from the music otherwise. */
    data: string;
    /** The user's own note in the margin; the LLM may read it, never write it. */
    note: string;
    /** Real things from the era taped under the note, and the user's words about each (margin.ts). Whoever may read the note may read them. */
    captions: Caption[];
    /** What was asked for those words, for whoever reads the era; and an interview not finished yet. The owner's alone. */
    told: Told[];
    interview: Interview | null;
    /** Their songs (song_keys, in order), once the draw has settled or been rerolled. (`playlist`, before Dec 24 2026, isn't read: everyone was drawn afresh.) */
    mix: string[];
    edited: CharacterField[];
    drafted_at: string | null;
    /** When they were last written whole, from nothing: before that they were somebody else. (Null: since before this was noted.) */
    since: string | null;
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
/** One student's place in the universe. Nothing in it is true, except as an echo. */
export interface LoreEntry {
    name: string;
    /** Where in the universe their chapter happens. */
    setting: string;
    /** What they do there, and what everyone knows about them. */
    role: string;
    want: string;
    secret: string;
    /** What happens to them, start to end. */
    arc: string;
    /** How they're tied to the others. */
    ties: string;
    /** What the era behind them was like, with nothing in it that happened. */
    essence: string;
    /** The margin `essence` was made from (margin.ts, heardOf): when it changes, the era is read again. */
    heard: string;
}
/** Somewhere (or something) from the user's margin notes, and what it always is in the universe. */
export interface LorePlace {
    /** What it really is. Kept to recognise it by; never shown to whoever writes the stories. */
    real: string;
    guise: string;
    about: string;
    /** The members whose stories it belongs to. */
    members: string[];
}
/**
 * The universe one person's class lives in, invented by the LLM before the
 * stories so that they share it. Everybody's is their own.
 */
export interface BandLore {
    premise: string;
    places: LorePlace[];
    /** Objects, rumours and unfinished business that turn up in more than one story. */
    threads: string[];
    /** By member id. */
    members: Record<string, LoreEntry>;
}
/**
 * A member someone put in the class themselves: a junior, who has no era, or
 * a student or interlude whose era isn't one that detection could find.
 */
export interface CastMember {
    id: string;
    kind: 'era' | 'interlude' | 'junior';
    /** Their era in words, when dates don't say it. */
    era: string;
    /** Days, inclusive; several when they came back. None: no listening behind them. */
    spans: {
        from: string;
        to: string;
    }[];
    /** A song that's theirs whatever was played. */
    song: {
        title: string;
        artist: string;
    } | null;
}
export interface BandState {
    title: string | null;
    subtitle: string | null;
    /** Null: detected from the plays each time. Set once the user edits them. */
    segments: BandSegment[] | null;
    characters: Record<string, Character>;
    guests: BandGuest[];
    /** In class order. */
    cast: CastMember[];
    /** The class is the cast: eras found in the listening aren't in it. */
    cast_only: boolean;
    /** Visitors may read the margin notes and the data, too. */
    open_notes: boolean;
    /** And what the students have said to each other (never what other people's have). */
    open_journal: boolean;
    catalog: CatalogOverrides;
    /** Null until a class is first written. */
    lore: BandLore | null;
    /** What newcomers are told as they look around (intro.ts); null until the owner starts on it. */
    intro: Intro | null;
}
export declare const EMPTY_STATE: BandState;
export declare const LIMITS: {
    title: number;
    subtitle: number;
    name: number;
    charTitle: number;
    section: number;
    heading: number;
    details: number;
    detailLabel: number;
    detail: number;
    blurb: number;
    highlights: number;
    highlight: number;
    data: number;
    era: number;
    cast: number;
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
    essence: number;
    places: number;
    haunts: number;
    why: number;
    company: number;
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
/** A junior before anything is known of them: small, with a rattle. */
export declare function defaultJunior(id: string): Character;
/** Someone started over: nothing left of who they were but what's in the margin, and the songs picked for them. */
export declare function startedOver(current: Character, id: string, kind: string): Character;
/**
 * Whether redrafting the whole class takes this member too. Someone put in by
 * hand is written only when asked for, so not before they've been; and what
 * came whole in a class file is somebody's finished writing (each can still be
 * redrafted from their own page).
 */
export declare function inClassRedraft(m: {
    cast?: unknown;
    character: Character;
}): boolean;
/** The parts of a story each kind of member has. */
export declare const storyPartsOf: (kind: string) => StorySectionId[];
/** Rooms and hours from anywhere; what isn't said stays as in `base`. */
export declare function sanitizeRounds(raw: unknown, base: Rounds): Rounds;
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
export declare function sanitizeCastMember(v: unknown): CastMember | null;
export declare function sanitizeCatalog(v: unknown): CatalogOverrides;
/** The universe, from the LLM or the database; null when there's nothing usable in it. */
export declare function sanitizeLore(v: unknown): BandLore | null;
/** The universe with someone called something else, wherever they're mentioned: the others' ties are to them. */
export declare function renamedIn(lore: BandLore, id: string, name: string): BandLore;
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
