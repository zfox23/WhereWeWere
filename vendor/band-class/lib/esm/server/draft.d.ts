/**
 * Band Class — the local LLM drafts each student: a name and title, an
 * instrument, a look, a room (a scene kit and its modifiers, from the
 * catalog), moods, and the four parts of their story. The stories are fan
 * fiction of a life: the students aren't the user but versions of them from a
 * parallel universe, and nobody else's class is any part of it.
 *
 *   1. The READER sees an era's private record (facts.ts, less what veil.ts
 *      takes out) and the user's margin note. It passes on what the era was
 *      like, and which landmarks the note names; never what happened.
 *   2. The WORLD: from those, one universe for the whole class (BandLore), in
 *      which each landmark is always the same invented place.
 *   3. The WRITER tells each student's story from the universe and the music.
 *      It never sees the record, the note, or a landmark's real name.
 *
 * Little is passed on, on purpose. A version that read several times as much,
 * summed it up at length, looked for the patterns of the life across the eras
 * and had an editor go over the class (Dec 2026) told stories that were about
 * the record.
 *
 * What each of them writes goes through the veil: anything real in it is sent
 * back to be written again, and in the end cut.
 *
 * A class written as a whole is saved as a whole, at the end: the new
 * universe and everyone in it, or nothing. (docs/story-pipeline.md has it all.)
 *
 * Runs as one of the host's background jobs. A field the user edited is theirs: a
 * draft leaves it alone unless they ask for that field (`force`), or for the
 * student, or the whole class, to be started over (`fresh`): then the plan their
 * story came from goes too, and only the margin note stays.
 */
import { type BandLore, type LoreEntry, type Rounds, type BandState, type BandStats, type CatalogOverrides, type Character, type CharacterField } from '../core';
import { type MemberSpan } from './class';
import { type Fact } from './facts';
import type { BandHost, BandLlm, JobContext, Sound } from './host';
import { type Veil } from './veil';
export interface DraftParams {
    /** Members to draft; all students (and interludes, guests) when absent. */
    ids?: string[];
    /** Fields to draft; all when absent. */
    fields?: CharacterField[];
    /** Overwrite the user's own edits of these fields. */
    force?: boolean;
    /** Only members never drafted. */
    onlyNew?: boolean;
    /** Start over: every field, the user's edits and the plan behind the story included. Only margin notes stay. */
    fresh?: boolean;
    /** Only the rooms they go to, from their stories as they stand. For the whole class, less those whose list was changed by hand. */
    rooms?: boolean;
    /** Only the questions they'd ask the user (interview.ts), for the one in `ids`. */
    interview?: boolean;
    /** Only what the class would ask whoever writes its introduction (introAsk.ts). */
    intro?: boolean;
}
export declare function parseDraftParams(raw: Record<string, unknown>): DraftParams;
/** The rooms a student may be given, by the sort of place they are, with what's in each and the stories it suits. */
export declare function roomsText(catalog: CatalogOverrides, taken?: ReadonlySet<string>): string;
export declare function systemPrompt(state: BandState): string;
export declare function userMessage(args: {
    span: MemberSpan;
    stats: BandStats;
    before: BandStats | null;
    character: Character;
    keep: CharacterField[];
    others: string[];
    /** Rooms the rest of the class is in. */
    taken?: string[];
    /** When only looks are asked for: what the rest of the class wears, so they come out different. */
    looks?: string[];
    neighbours: {
        before: string | null;
        after: string | null;
    };
    lore: BandLore | null;
    /** What the era was like; from the lore when there is one. */
    essence: string;
}): string;
export declare const READER_SYSTEM = "You are the only one who reads a person's private record of one era of their life. A novelist is going to invent a character with the same heart, and must never learn what is in the record. Tell the novelist what the era was LIKE. Never tell them what happened.\n\n- Write in feelings, pressures, textures and turns: what pulled, what weighed, what was new, what was being left, what was funny.\n- Name nothing: no people, places, employers, brands, titles, dates, numbers or events, and no quotes or near-quotes from what they wrote. If a sentence would let someone guess an entry in the record, make it vaguer.\n- Kinds are fine: \"a new city\", \"work that asked too much\", \"a small child in the house\", \"a long-distance habit they were proud of\".\n- If the record touches illness (of body or mind), treatment, a fight, a breakup, a death or despair, leave it out. You may say that the season was heavy, and whether it lifted, and no more.\n- What other people went through is theirs. Someone else's illness, crisis or trouble is left out altogether, even if it filled the era; you may say that the person was carrying more than their own share.\n- Say nothing about sleep.\n- Choose. Three things that made this era unlike any other are worth more than everything in it.\n\nToo close: \"Moved to Leeds, joined a climbing gym and worried about rent.\"\nRight: \"Starting again where nobody knew them. They found somewhere to put their restlessness before they found anywhere to sit down. Counting coins, and proud of it.\"\n\nTHE MARGIN NOTE, if there is one, is the person's own word on what mattered: let it lead. The places, jobs, communities and obsessions it names are their LANDMARKS. List each with its real name under \"real\" (that part is kept from the novelist), and under \"about\" what sort of thing it was and what it meant to them, with no names. Landmarks come only from the margin note; without one, the list is empty.\n\nReply with ONE JSON object and nothing else:\n{\n  \"stage\": \"where in life they were: 1-2 sentences\",\n  \"light\": \"what gave joy or energy: 1-2 sentences\",\n  \"weight\": \"what pressed on them, gently put, and whether it lifted: 1 sentence\",\n  \"company\": \"who was around, by kind only (alone, a partner, a crowd of friends, a small child): 1 sentence\",\n  \"turn\": \"what was different by the end: 1-2 sentences\",\n  \"textures\": [\"a sensory image or two that catches it, invented rather than taken from the record\", ...],\n  \"landmarks\": [{ \"real\": \"its real name\", \"about\": \"what sort of thing, and what it meant: 1 sentence\" }, ...]\n}";
export declare function readerMessage(facts: Fact[], note: string): string;
export interface Landmark {
    real: string;
    about: string;
}
/** What the reader passed on: the era as a few lines, and the note's landmarks. */
export declare function readingFrom(raw: unknown): {
    essence: string;
    landmarks: Landmark[];
};
export declare const LORE_SYSTEM = "You are inventing the universe of \"Band Class\": one school band whose students all live in the same invented world, and whose stories will be written from your plan.\n\nWHAT THIS IS\nReally good fan fiction of a life. The students are NOT the listener. They are different people, versions of the listener from a parallel universe: other names, other work, other troubles, the same heart. Someone who knows the listener should feel a tug of recognition they can't quite place. A stranger should simply get a good story.\n\n- INVENT freely: events, jobs, journeys, friends, loves, rivals, creatures, laws of nature. Nothing has to have happened. What must be true is the feeling.\n- METAPHOR, always. What an era was like becomes something in the world: a kind of work, a place, a machine, a weather. Never explain the metaphor, wink at it, or say what it stands for.\n- ONE UNIVERSE, with its own logic. A place, a rule or a person that turns up twice is the same one.\n- NOTHING REAL but the music. No real cities, countries, venues, employers, brands, films, books, games or people. No years or dates; seasons and months are fine. Nothing that sounds like a diary, a list of activities or a summary of a period.\n- WINK at life, never report it. If the real event behind a scene could be named from reading it, invent a different scene.\n- Hard times appear only as weather, distance, silence or a long repair. Never illness (of body or mind), treatment, self-harm, a fight or its cause, a breakup or a death as something that happened to them.\n- Children are welcome as child characters, with made-up names or nicknames. Nothing about a child should sound like information.\n- All characters are your own: nobody from existing books, films or games, or from anybody else's Band Class.\n- Don't make it about sleep or sleeplessness.\n\nTHE UNIVERSE. Choose ONE kind of world that suits this person's music and landmarks, and give it a logic simple enough to say in a sentence. Be surprising: a world of trades, tides, post, weather or bridges can be better than another space station or magic school. The band room is the one door that opens from every part of it.\n\nTHE LANDMARKS are the bones of it. Each gets ONE counterpart (its \"guise\") that does in the universe what the real one did in life, and feels the same to be in. Work from what it was for and what it meant, never from how it looks or a play on its name. A tax office might be the house where the tides are weighed. A landmark in two eras is the same place in both stories, seen at different times. If there are few or none, invent places that suit what the eras were like.\n\nTHE STUDENTS. Each gets work to do, a want, a secret, something that happens to them, and ties to one or two others by name. Move about the universe: no two in a row in the same place or the same mood. Let objects travel from one to the next, and let something build.\n\nReply with ONE JSON object and nothing else:\n{\n  \"premise\": \"the universe, its logic, and why the band room is in it: 3-6 sentences\",\n  \"places\": [{ \"real\": \"the landmark's real name, copied exactly (empty if invented)\", \"guise\": \"its name in the universe\", \"about\": \"what it is and what goes on there, with one odd rule: 1-2 sentences\", \"students\": [1, 4] }, ...],\n  \"threads\": [\"an object, rumour, debt or question that passes between stories, one sentence each\", ... 4 to 8],\n  \"students\": [\n    { \"n\": 1, \"name\": \"an invented first and last name\", \"setting\": \"where in the universe: 1 sentence\", \"role\": \"their work, and what everyone knows about them: 1 sentence\", \"want\": \"1 sentence\", \"secret\": \"1 sentence\", \"arc\": \"what happens, start to end: 2-3 sentences\", \"ties\": \"to one or two others, by name: 1-2 sentences\" },\n    ... one for every student listed, in the same order\n  ]\n}\nUse a landmark's real name only under \"real\".";
export interface LoreSource {
    span: MemberSpan;
    stats: BandStats;
    /** More of their music than the statistics have, and the same of the era before. */
    sound?: Sound;
    before?: {
        stats: BandStats;
        sound: Sound;
    } | null;
    essence: string;
    landmarks: Landmark[];
    character: Character;
    /** Their name is settled (the user's, or already written and not being redone). */
    keepName: boolean;
}
/**
 * An era's music for whoever invents the universe: who filled it, who was
 * only there, and what set it apart from the era before. (A plain list would
 * make a lifelong favourite look the same in every era.)
 */
export declare function soundText({ span, stats, sound, before }: Pick<LoreSource, 'span' | 'stats' | 'sound' | 'before'>): string;
/** What the universe is made from: what each era was like, the landmarks, and the music. (Not the universe it replaces, if there is one: the user may have liked it.) */
export declare function loreMessage(sources: LoreSource[]): string;
/** The model's universe, with its numbered students put back to member ids, and what their eras were like. */
export declare function loreFromReply(raw: unknown, sources: LoreSource[]): BandLore | null;
export declare const PLAN_SYSTEM = "You look after the universe of \"Band Class\": one school band whose students all live in the same invented world. One student is being started over. Their old story is gone. Invent a new person for their era, with a story nobody has told yet, in the universe as it stands.\n\nWHAT THIS IS\nReally good fan fiction of a life. The students are NOT the listener. They are different people, versions of the listener from a parallel universe: other names, other work, other troubles, the same heart. Someone who knows the listener should feel a tug of recognition they can't quite place. A stranger should simply get a good story.\n\n- INVENT freely: events, jobs, journeys, friends, loves, rivals, creatures, laws of nature. Nothing has to have happened. What must be true is the feeling.\n- METAPHOR, always. What an era was like becomes something in the world: a kind of work, a place, a machine, a weather. Never explain the metaphor, wink at it, or say what it stands for.\n- ONE UNIVERSE, with its own logic. A place, a rule or a person that turns up twice is the same one.\n- NOTHING REAL but the music. No real cities, countries, venues, employers, brands, films, books, games or people. No years or dates; seasons and months are fine. Nothing that sounds like a diary, a list of activities or a summary of a period.\n- WINK at life, never report it. If the real event behind a scene could be named from reading it, invent a different scene.\n- Hard times appear only as weather, distance, silence or a long repair. Never illness (of body or mind), treatment, self-harm, a fight or its cause, a breakup or a death as something that happened to them.\n- Children are welcome as child characters, with made-up names or nicknames. Nothing about a child should sound like information.\n- All characters are your own: nobody from existing books, films or games, or from anybody else's Band Class.\n- Don't make it about sleep or sleeplessness.\n\nTHE UNIVERSE and the other students stay exactly as they are. Tie the new student to one or two of the others, by name.\n\nTHE LANDMARKS are what mattered in this student's era. One that already has a counterpart in the universe keeps it. Every other one needs a counterpart (its \"guise\") that does in the universe what the real one did in life, and feels the same to be in. Work from what it was for and what it meant, never from how it looks or a play on its name. If there are none, you may invent a place or two that suit what the era was like.\n\nReply with ONE JSON object and nothing else:\n{\n  \"student\": { \"name\": \"an invented first and last name\", \"setting\": \"where in the universe: 1 sentence\", \"role\": \"their work, and what everyone knows about them: 1 sentence\", \"want\": \"1 sentence\", \"secret\": \"1 sentence\", \"arc\": \"what happens, start to end: 2-3 sentences\", \"ties\": \"to one or two others, by name: 1-2 sentences\" },\n  \"places\": [{ \"real\": \"the landmark's real name, copied exactly (empty if invented)\", \"guise\": \"its name in the universe\", \"about\": \"what it is and what goes on there, with one odd rule: 1-2 sentences\" }, ...]\n}\n\"places\" holds only new ones. Use a landmark's real name only under \"real\".";
/** The universe without one student: their plan goes, and so do the places only they had. */
export declare function loreWithout(lore: BandLore, id: string): BandLore;
/** What a new student is planned from. `lore` is the universe without them. */
export declare function planMessage(source: LoreSource, lore: BandLore, old: LoreEntry | undefined): string;
/** The universe with its new student in it; null when the reply has no story to tell. */
export declare function loreWithPlan(raw: unknown, source: LoreSource, lore: BandLore, old: LoreEntry | undefined): BandLore | null;
/** A reply in which the student is called what the universe calls them, whatever the writer did. */
export declare function calledRight(raw: unknown, name: string): unknown;
/** The rooms nobody's in yet, less those switched off. Every room, when the class has filled them all. */
export declare function freeRooms(catalog: CatalogOverrides, taken: ReadonlySet<string>): string[];
export declare const ROOM_SYSTEM = "Each student of a school band has a room of their own to play in, and no two share one. The room chosen for this student is taken. Read their story and choose the free room that is the nearest thing to where it happens and how it feels: the work they do and the mood they're in count for more than the scenery.\n\nReply with ONE JSON object and nothing else: { \"kit\": \"<room id>\" }";
/**
 * A story whose student has a room to themselves. When the writer has chosen
 * one that's taken (or switched off, or that isn't one), the model is asked
 * for another by itself: that's quick, and the story stands.
 */
export declare function withOwnRoom(llm: BandLlm, raw: unknown, catalog: CatalogOverrides, taken: ReadonlySet<string>): Promise<unknown>;
export declare const ROUNDS_SYSTEM = "The students of a school band each have a room of their own, and go to a few others: to work, to be alone, to wait for something, to see somebody. You're given one student's story. Choose the rooms this student goes to, and whom among the others they're tied to.\n\n- Three to five rooms. Each must follow from something in the story: their work, their want, a habit, a place it happens in, somebody in it. Take the nearest thing the list has, not the first that would do, and make them unlike each other.\n- \"why\" is what brings them there, in one short sentence in the present tense, particular to this student. The room's list entry may be a real place: never name it, or any other real place, and don't describe the room.\n- \"from\" and \"to\" are the hours they're usually there, 0 to 23, two to five hours apart. Spread them over the day and the evening, as suits what they do there; they may run past midnight. Most should not overlap.\n- OTHERS ARE TO BE FOUND lists where the rest of the class goes. Where two stories really do touch, choose the same room at about the same hours. Don't force it.\n- \"company\": the students this one's story ties them to, one to four, by the exact names in THE OTHERS. \"uneasy\" is true when there's tension between them: a rivalry, a debt, something unsaid. Nobody, if the story ties them to nobody.\n\nReply with ONE JSON object and nothing else:\n{\n  \"rooms\": [{ \"kit\": \"<room id>\", \"why\": \"one short sentence\", \"from\": 18, \"to\": 22 }, ...],\n  \"company\": [{ \"name\": \"their name\", \"uneasy\": false }, ...]\n}";
/** One of the others, for whoever chooses a student's rooms. */
export interface Neighbour {
    id: string;
    character: Character;
}
export declare function roundsMessage(c: Character, entry: LoreEntry | undefined, others: Neighbour[], catalog: CatalogOverrides): string;
/** What a reply makes of where somebody goes; null when there aren't two rooms in it. */
export declare function roundsFrom(raw: unknown, home: string, others: Neighbour[], catalog: CatalogOverrides): Pick<Rounds, 'haunts' | 'company'> | null;
/** A drafted choice the user switched off in the catalog doesn't count: the current one stays. */
export declare function respectCatalog(drafted: Character, current: Character, catalog: CatalogOverrides): Character;
/** Take the drafted fields into the character, leaving the user's (unless forced) and those not asked for. */
export declare function mergeDraft(current: Character, raw: unknown, fields: CharacterField[], force: boolean, catalog?: CatalogOverrides): Character;
/** What a reply is for, and what it lacks to be of use ('' when nothing): a piece of a reply can be good JSON too. */
export interface Wanted {
    what: string;
    lacks: (raw: any) => string;
    /** Told when it has to be asked for again: which try it is, and of how many. */
    again?: (n: number, of: number) => Promise<void> | void;
}
/** Room for replies, kept by whoever asks more than once: one that had to grow stays grown. */
export interface ReplyRoom {
    tokens: number;
}
export declare function askForJson(llm: BandLlm, system: string, user: string, tokens?: number | ReplyRoom, want?: Wanted): Promise<unknown>;
/**
 * Ask, and let nothing real through: `seen` is the part of the reply that will
 * be used. (What was found is only ever told to the user's own LLM.)
 */
export declare function askVeiled(llm: BandLlm, veil: Veil, system: string, user: string, tokens: number, want?: Wanted, seen?: (raw: any) => unknown): Promise<unknown>;
/** How many calls each step made, and how much went in and came out: for the log, and the job's result. */
export type Sizes = Record<string, {
    calls: number;
    chars_in: number;
    chars_out: number;
    tokens_in: number;
    tokens_out: number;
}>;
/**
 * The job: draft each asked-for member in class order.
 *
 * Someone written by themselves is saved when they're done. A whole class is
 * saved at the end, with its new universe, so that there's never an old story
 * in a new universe: cancelled or failed before then, nothing has changed.
 * Anyone who couldn't be written by then (they're tried twice) is left
 * unwritten in it, with the reason on their page.
 */
export declare function runDraft(host: BandHost, userId: string, ctx: JobContext): Promise<Record<string, unknown>>;
