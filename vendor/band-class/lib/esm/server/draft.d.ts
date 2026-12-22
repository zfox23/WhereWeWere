/**
 * Band Class — the local LLM drafts each student: a name and title, an
 * instrument, a look, a room (a scene kit and its modifiers, from the
 * catalog), moods, and the four parts of their story. A story is the user's
 * real life in one era, heightened: real cities, places, trips, events and
 * thoughts, recognisable as theirs, with ONE impossible thing per student.
 *
 *   1. For each era, the LLM picks the facts that mattered most (its anchors)
 *      out of everything recorded: music, and life (facts.ts), never who
 *      was there. It picks by number, so an anchor is always a real fact.
 *   2. From the anchors and what really carried on between eras, it plans the
 *      class (BandLore): each student's arc, their one twist, and their ties.
 *   3. It writes each student from their anchors and the plan.
 *
 * The user's margin note leads all of it; only the user writes it.
 *
 * Runs as one of the host's background jobs. A field the user edited is theirs: a
 * redraft leaves it alone unless they ask for that field (`force`).
 */
import { type BandLore, type BandState, type BandStats, type CatalogOverrides, type Character, type CharacterField } from '../core';
import { type MemberSpan } from './class';
import { type Fact, type LifeContext } from './facts';
import type { BandHost, BandLlm, JobContext } from './host';
export interface DraftParams {
    /** Members to draft; all students (and interludes, guests) when absent. */
    ids?: string[];
    /** Fields to draft; all when absent. */
    fields?: CharacterField[];
    /** Overwrite the user's own edits of these fields. */
    force?: boolean;
    /** Only members never drafted. */
    onlyNew?: boolean;
}
export declare function parseDraftParams(raw: Record<string, unknown>): DraftParams;
export declare function systemPrompt(state: BandState): string;
export declare function userMessage(args: {
    span: MemberSpan;
    stats: BandStats;
    /** What's true of the era (its life; the music is in `stats`). */
    facts: Fact[];
    character: Character;
    keep: CharacterField[];
    others: string[];
    /** When only looks are asked for: what the rest of the class wears, so they come out different. */
    looks?: string[];
    neighbours: {
        before: string | null;
        after: string | null;
    };
    lore?: BandLore | null;
}): string;
export declare const ANCHOR_SYSTEM = "You are helping a biographer. You get a numbered list of true facts about one era of a person's life. Choose the 8 to 12 that this person would most want remembered: the ones that made this era different from any other.\n\n- Prefer turning points, firsts, endings, trips, events, new habits, and notes where they say what they think, want, fear or find funny.\n- Prefer facts that belong together, so that a story can be told from them.\n- Choose several kinds. Include one or two about the music. Skip routine errands, and notes that are only lists, logs or copied text.\n- Skip facts that are only about another person, and facts about sleep.\n- If the person left a note about this era, choose what bears it out.\n\nReply with ONE JSON object and nothing else: {\"picks\": [<fact number>, ...]}, the most important first.";
export declare function anchorMessage(span: MemberSpan, facts: Fact[], note: string): string;
/** The facts the model chose by number; a varied handful when it chose too few that exist. */
export declare function anchorsFromReply(raw: unknown, facts: Fact[]): Fact[];
export declare const LORE_SYSTEM = "You are planning \"Band Class\": a portrait of one person's life in music, where each era of their listening is a student in the same school band.\n\nTHE KIND OF STORY\nThis is the listener's REAL LIFE, HEIGHTENED. Each student is the listener in one era, under an invented name. Reading it, the listener must recognise their own life at once (\"yes, that was the spring I...\"), and smile at how it's told.\n\n- Build on the anchors: true facts about the era. Say them plainly enough to be recognised, with their real names: cities, venues, trips, events, films, books and games, artists. Place things in time by season and year (\"the winter of 2019\"), not by exact date.\n- What the listener wrote in their notes is the best material there is. Use the actual ideas, worries, plans and jokes in it, in your own words.\n- Give each student ONE impossible thing (the twist), and let it grow out of an anchor or their music. Everything else obeys the ordinary world. The twist makes a real thing bigger; it never replaces or hides it.\n- Invent only the twist, the student's name, life in the band room, and small touches of atmosphere. NEVER invent a trip, a move, a job, an illness, a loss, a relationship or an event. If little was recorded, write less and stay with the music.\n- Tell it, don't list it. Choose what mattered, and connect it: what led to what, what it cost, what it felt like. Leave the rest out. No play counts, visit counts, hours, ratings or averages, and no \"logged\", \"checked in\" or \"during this period\".\n- Don't build a story on sleep, sleeplessness or late nights unless the listener's own words do.\n- Never name, or invent, the real people in the listener's life (friends, family, partners, colleagues), even where a note or event names them. Real musicians appear only as the music. Don't quote lyrics.\n- Third person, plain vivid English. Particular things over adjectives. Warm; jokes are welcome, cruelty isn't.\n\nHOW FAR TO GO (made-up examples of the balance, about someone else: never reuse anything in them)\nToo dry: \"In 2016 they moved to Leeds, visited a climbing wall 41 times and mostly listened to disco.\"\nToo far: \"On a moon of glass, the last disco smuggler climbs a tower that has no top.\"\nRight: \"They moved to Leeds in the autumn of 2016 knowing nobody, and found the climbing wall behind the station before they found a supermarket. They climbed with disco in one ear. By Christmas the top hold had started to move an inch higher each time they reached it, and they took this as a compliment.\"\n\nBefore the stories are written, plan the class from the true facts below. For every student find the ARC (what really changed in that era, from the facts), one TWIST, and TIES. No two twists alike. Then find the threads: real things that carry on from one era to another. Take them from WHAT REALLY CARRIED ON and from the facts, never from imagination. Read in order, the students should add up to one person growing.\n\nReply with ONE JSON object and nothing else:\n{\n  \"premise\": \"who this person is across all the eras, and why they'd all be in one band room, 2-4 sentences\",\n  \"threads\": [\"a real thing that carries on, and through which students, one sentence each\", ... 4 to 8],\n  \"students\": [\n    { \"n\": 1, \"name\": \"an invented first and last name\", \"setting\": \"the real place or places, and the time, one sentence\", \"arc\": \"what truly changed for them, naming the facts it rests on: 2-3 sentences\", \"twist\": \"their one impossible thing, and the real thing it grows from: 1 sentence\", \"ties\": \"what really ties them to one or two others, by name: 1-2 sentences\" },\n    ... one for every student listed, in the same order\n  ]\n}";
export interface LoreSource {
    span: MemberSpan;
    stats: BandStats;
    life: LifeContext;
    anchors: string[];
    character: Character;
    /** Their name is settled (the user's, or already written and not being redone). */
    keepName: boolean;
}
/** What the plan is made from: each era's anchors, and what carried on between them. */
export declare function loreMessage(sources: LoreSource[], chars?: number): string;
/** The model's plan, with its numbered students put back to member ids, and their anchors. */
export declare function loreFromReply(raw: unknown, sources: LoreSource[]): BandLore | null;
/** A drafted choice the user switched off in the catalog doesn't count: the current one stays. */
export declare function respectCatalog(drafted: Character, current: Character, catalog: CatalogOverrides): Character;
/** Take the drafted fields into the character, leaving the user's (unless forced) and those not asked for. */
export declare function mergeDraft(current: Character, raw: unknown, fields: CharacterField[], force: boolean, catalog?: CatalogOverrides): Character;
export declare function askForJson(llm: BandLlm, system: string, user: string, tokens?: number): Promise<unknown>;
/** The job: draft each asked-for member in class order, saving each as it's done. */
export declare function runDraft(host: BandHost, userId: string, ctx: JobContext): Promise<Record<string, unknown>>;
