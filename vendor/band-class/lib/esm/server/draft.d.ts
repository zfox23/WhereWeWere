/**
 * Band Class — the local LLM drafts each student: a name and title, an
 * instrument, a look, a room (a scene kit and its modifiers, from the
 * catalog), moods, and the four parts of their story. The stories are fan
 * fiction of a life: the students aren't the user but versions of them from a
 * parallel universe, and nobody else's class is any part of it.
 *
 *   1. The READER sees an era's private record (facts.ts), its music and the
 *      user's margin note. It passes on what the era was like, its hard times
 *      included, and its landmarks (from the note, or from the record when
 *      there's no note); never what happened.
 *   2. The ARCS: one look across all the readings, for what fades, returns
 *      and builds over a life.
 *   3. The WORLD: from those, one universe for the whole class (BandLore), in
 *      which each landmark is always the same invented place.
 *   4. The WRITER tells each student's story from the universe, the music and
 *      the stories already told. It never sees the record, the note, or a
 *      landmark's real name.
 *   5. The EDITOR reads the finished class, and has the stories that don't
 *      fit it written once more.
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
import { type BandLore, type LoreEntry, type BandState, type BandStats, type CatalogOverrides, type Character, type CharacterField } from '../core';
import { type MemberSpan } from './class';
import { type Fact } from './facts';
import type { BandHost, BandLlm, JobContext } from './host';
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
}
export declare function parseDraftParams(raw: Record<string, unknown>): DraftParams;
export declare function systemPrompt(state: BandState): string;
export declare function userMessage(args: {
    span: MemberSpan;
    stats: BandStats;
    before: BandStats | null;
    character: Character;
    keep: CharacterField[];
    others: string[];
    /** When only looks are asked for: what the rest of the class wears, so they come out different. */
    looks?: string[];
    neighbours: {
        before: string | null;
        after: string | null;
    };
    lore: BandLore | null;
    /** What the era was like; from the lore when there is one. */
    essence: string;
    /** The others' finished stories (storiesText). */
    written?: string;
}): string;
export declare const READER_SYSTEM = "You are the only one who reads a person's private record of one era of their life. A novelist is going to invent a character with the same heart, and must never learn what is in the record. Tell the novelist what the era was LIKE. Never tell them what happened.\n\n- Write in feelings, pressures, textures and turns: what pulled, what weighed, what was new, what was being left, what was funny.\n- Name nothing: no people, places, employers, brands, artists, titles, dates, numbers or events, and no quotes or near-quotes from what they wrote. If a sentence would let someone guess an entry in the record, make it vaguer.\n- Kinds are fine: \"a new city\", \"work that asked too much\", \"a small child in the house\", \"a long-distance habit they were proud of\".\n- HARD TIMES MATTER. If the era had a low stretch, say so plainly and give it its real weight: roughly when it came, what it was like from the inside, whether and how it lifted. Say it as weight, weather, distance, silence, effort. Not its cause, and not its name: never write the words for an illness, a treatment, a fight, a breakup or a death.\n- If the record speaks of wanting to die or of self-harm, say only that this was as heavy as it got, and what still held. Nothing more.\n- What other people went through is theirs. Someone else's illness, crisis or trouble is left out altogether, even if it filled the era; you may say that the person was carrying more than their own share.\n- Say nothing about sleep.\n- The [music] lines are what they listened to and how. Hear them with the rest: a song on repeat, a sound given up, hours that changed.\n- Choose. A few things that made this era unlike any other are worth more than everything in it.\n\nToo close: \"Moved to Leeds, joined a climbing gym and worried about rent.\"\nRight: \"Starting again where nobody knew them. They found somewhere to put their restlessness before they found anywhere to sit down. Counting coins, and proud of it.\"\n\nTHE LANDMARKS are the places, jobs, communities and obsessions the era stood on. List each with its real name under \"real\" (that part is kept from the novelist), and under \"about\" what sort of thing it was and what it meant to them, with no names.\n- If there is a MARGIN NOTE, it is the person's own word on what mattered: let it lead everything you write, and take the landmarks only from it.\n- If there is none, choose one to three from the record yourself: what they kept going back to, made, or wrote about with the most feeling. Never a person, an illness, or somewhere they went to be treated. If nothing stands out, the list is empty.\n\nReply with ONE JSON object and nothing else:\n{\n  \"stage\": \"where in life they were: 1-2 sentences\",\n  \"light\": \"what gave joy or energy: 2-3 sentences\",\n  \"weight\": \"what pressed on them: 1-2 sentences\",\n  \"low\": \"the lowest stretch, as it felt from the inside, and what held: 2-4 sentences. Leave this out if there was none\",\n  \"company\": \"who was around, by kind only (alone, a partner, a crowd of friends, a small child): 1 sentence\",\n  \"sound\": \"what the music was doing for them: 1-2 sentences\",\n  \"voice\": \"how they talk when nobody is listening: what they joke about, what they circle, how long their sentences run. No quotes: 1-2 sentences\",\n  \"turn\": \"what was different by the end: 1-2 sentences\",\n  \"textures\": [\"three to five sensory images that catch it, invented rather than taken from the record\", ...],\n  \"landmarks\": [{ \"real\": \"its real name\", \"about\": \"what sort of thing, and what it meant: 1-2 sentences\" }, ...]\n}";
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
export declare const ARCS_SYSTEM = "You are given what each era of one person's life was like, in order, as told by someone who read their private record and named nothing. A novelist will invent a universe from them, with one student for each era. Find what runs ACROSS the eras, which nobody has yet looked for.\n\n- Look for what fades and comes back, what is carried too long, what is slowly learned, a question asked in one era and answered in another, a low stretch and its echo, a joy that changes its shape.\n- An arc joins two eras or more. Say what it does in each, and where it is left.\n- Two or three true ones are better than eight clever ones. Don't make a life tidier than it was: something may stay unfinished.\n- Name nothing real, and add no facts. Never name an illness, a treatment, a fight, a breakup or a death.\n\nReply with ONE JSON object and nothing else:\n{\n  \"shape\": \"the whole of it, first era to last: 2-3 sentences\",\n  \"arcs\": [{ \"arc\": \"what runs through, and what it does in each era: 2-3 sentences\", \"eras\": [1, 4, 9] }, ... 2 to 6]\n}";
/** What the eras were like, one after another. */
export declare function arcsMessage(sources: LoreSource[]): string;
/** The arcs as the world's maker is given them ('' when there's nothing in the reply). */
export declare function arcsText(raw: unknown): string;
export declare const LORE_SYSTEM = "You are inventing the universe of \"Band Class\": one school band whose students all live in the same invented world, and whose stories will be written from your plan.\n\nWHAT THIS IS\nReally good fan fiction of a life. The students are NOT the listener. They are different people, versions of the listener from a parallel universe: other names, other work, other troubles, the same heart. Someone who knows the listener should feel a tug of recognition they can't quite place. A stranger should simply get a good story.\n\n- INVENT freely: events, jobs, journeys, friends, loves, rivals, creatures, laws of nature. Nothing has to have happened. What must be true is the feeling.\n- METAPHOR, always. What an era was like becomes something in the world: a kind of work, a place, a machine, a weather. Never explain the metaphor, wink at it, or say what it stands for.\n- ONE UNIVERSE, with its own logic. A place, a rule or a person that turns up twice is the same one.\n- NOTHING REAL but the music. No real cities, countries, venues, employers, brands, films, books, games or people. No years or dates; seasons and months are fine. Nothing that sounds like a diary, a list of activities or a summary of a period.\n- WINK at life, never report it. If the real event behind a scene could be named from reading it, invent a different scene.\n- LOW MOMENTS BELONG HERE, at their full weight. A student may be lost, ashamed, lonely, furious, grieving, or stuck for a whole season, and the story may stay there a while before anything helps. Tell it in the universe's own terms (a tide that won't come back in, a lamp nobody has the heart to light) and through what they do. Don't hurry to cheer it up.\n- NEVER, in anyone, in any disguise: illness of the mind or treatment for it, self-harm, or wanting to die. Never somebody else's illness or suffering used as a story. Never a real fight, breakup, illness or death retold.\n- Children are welcome as child characters, with made-up names or nicknames. Nothing about a child should sound like information.\n- All characters are your own: nobody from existing books, films or games, or from anybody else's Band Class.\n- Don't make it about sleep or sleeplessness.\n\nTHE UNIVERSE. Choose ONE kind of world that suits this person's music and landmarks, and give it a logic simple enough to say in a sentence. Be surprising: a world of trades, tides, post, weather or bridges can be better than another space station or magic school. The band room is the one door that opens from every part of it.\n\nTHE LANDMARKS are the bones of it. Each gets ONE counterpart (its \"guise\") that does in the universe what the real one did in life, and feels the same to be in. Work from what it was for and what it meant, never from how it looks or a play on its name. A tax office might be the house where the tides are weighed. A landmark in two eras is the same place in both stories, seen at different times. If there are few or none, invent places that suit what the eras were like.\n\nWHAT RUNS THROUGH is the shape of the life behind the class. Give each of its arcs something in the universe that carries it from student to student, and let your threads grow out of them.\n\nTHE STUDENTS. Each gets work to do, a want, a secret, something that happens to them, and ties to one or two others by name. Where an era was heavy, so is its student's chapter: let it cost them something, and don't mend it by the last line unless it mended. Move about the universe: no two in a row in the same place or the same mood. Let objects travel from one to the next, and let something build.\n\nReply with ONE JSON object and nothing else:\n{\n  \"premise\": \"the universe, its logic, and why the band room is in it: 3-6 sentences\",\n  \"places\": [{ \"real\": \"the landmark's real name, copied exactly (empty if invented)\", \"guise\": \"its name in the universe\", \"about\": \"what it is and what goes on there, with one odd rule: 1-2 sentences\", \"students\": [1, 4] }, ...],\n  \"threads\": [\"an object, rumour, debt or question that passes between stories, one sentence each\", ... 4 to 8],\n  \"students\": [\n    { \"n\": 1, \"name\": \"an invented first and last name\", \"setting\": \"where in the universe: 1 sentence\", \"role\": \"their work, and what everyone knows about them: 1 sentence\", \"want\": \"1 sentence\", \"secret\": \"1 sentence\", \"arc\": \"what happens, start to end: 2-3 sentences\", \"ties\": \"to one or two others, by name: 1-2 sentences\" },\n    ... one for every student listed, in the same order\n  ]\n}\nUse a landmark's real name only under \"real\".";
export interface LoreSource {
    span: MemberSpan;
    stats: BandStats;
    essence: string;
    landmarks: Landmark[];
    character: Character;
    /** Their name is settled (the user's, or already written and not being redone). */
    keepName: boolean;
}
/** What the universe is made from: what each era was like, the landmarks, and the music. (`old`: the one it replaces.) */
export declare function loreMessage(sources: LoreSource[], old?: BandLore | null, arcs?: string): string;
/** The model's universe, with its numbered students put back to member ids, and what their eras were like. */
export declare function loreFromReply(raw: unknown, sources: LoreSource[]): BandLore | null;
export declare const PLAN_SYSTEM = "You look after the universe of \"Band Class\": one school band whose students all live in the same invented world. One student is being started over. Their old story is gone. Invent a new person for their era, with a story nobody has told yet, in the universe as it stands.\n\nWHAT THIS IS\nReally good fan fiction of a life. The students are NOT the listener. They are different people, versions of the listener from a parallel universe: other names, other work, other troubles, the same heart. Someone who knows the listener should feel a tug of recognition they can't quite place. A stranger should simply get a good story.\n\n- INVENT freely: events, jobs, journeys, friends, loves, rivals, creatures, laws of nature. Nothing has to have happened. What must be true is the feeling.\n- METAPHOR, always. What an era was like becomes something in the world: a kind of work, a place, a machine, a weather. Never explain the metaphor, wink at it, or say what it stands for.\n- ONE UNIVERSE, with its own logic. A place, a rule or a person that turns up twice is the same one.\n- NOTHING REAL but the music. No real cities, countries, venues, employers, brands, films, books, games or people. No years or dates; seasons and months are fine. Nothing that sounds like a diary, a list of activities or a summary of a period.\n- WINK at life, never report it. If the real event behind a scene could be named from reading it, invent a different scene.\n- LOW MOMENTS BELONG HERE, at their full weight. A student may be lost, ashamed, lonely, furious, grieving, or stuck for a whole season, and the story may stay there a while before anything helps. Tell it in the universe's own terms (a tide that won't come back in, a lamp nobody has the heart to light) and through what they do. Don't hurry to cheer it up.\n- NEVER, in anyone, in any disguise: illness of the mind or treatment for it, self-harm, or wanting to die. Never somebody else's illness or suffering used as a story. Never a real fight, breakup, illness or death retold.\n- Children are welcome as child characters, with made-up names or nicknames. Nothing about a child should sound like information.\n- All characters are your own: nobody from existing books, films or games, or from anybody else's Band Class.\n- Don't make it about sleep or sleeplessness.\n\nTHE UNIVERSE and the other students stay exactly as they are. Tie the new student to one or two of the others, by name.\n\nTHE LANDMARKS are what mattered in this student's era. One that already has a counterpart in the universe keeps it. Every other one needs a counterpart (its \"guise\") that does in the universe what the real one did in life, and feels the same to be in. Work from what it was for and what it meant, never from how it looks or a play on its name. If there are none, you may invent a place or two that suit what the era was like.\n\nReply with ONE JSON object and nothing else:\n{\n  \"student\": { \"name\": \"an invented first and last name\", \"setting\": \"where in the universe: 1 sentence\", \"role\": \"their work, and what everyone knows about them: 1 sentence\", \"want\": \"1 sentence\", \"secret\": \"1 sentence\", \"arc\": \"what happens, start to end: 2-3 sentences\", \"ties\": \"to one or two others, by name: 1-2 sentences\" },\n  \"places\": [{ \"real\": \"the landmark's real name, copied exactly (empty if invented)\", \"guise\": \"its name in the universe\", \"about\": \"what it is and what goes on there, with one odd rule: 1-2 sentences\" }, ...]\n}\n\"places\" holds only new ones. Use a landmark's real name only under \"real\".";
/** The universe without one student: their plan goes, and so do the places only they had. */
export declare function loreWithout(lore: BandLore, id: string): BandLore;
/** What a new student is planned from. `lore` is the universe without them. */
export declare function planMessage(source: LoreSource, lore: BandLore, old: LoreEntry | undefined): string;
/** The universe with its new student in it; null when the reply has no story to tell. */
export declare function loreWithPlan(raw: unknown, source: LoreSource, lore: BandLore, old: LoreEntry | undefined): BandLore | null;
/** The others' stories, in class order; those farthest from `at` go first when they don't all fit. */
export declare function storiesText(stories: {
    at: number;
    character: Character;
}[], at: number, chars: number): string;
export declare const EDITOR_SYSTEM = "You are the editor of \"Band Class\": stories about the students of one school band, who all live in the same invented universe. They were written one after another. You are the first to read them all together.\n\nFind what only shows when they're read together:\n- Stories that contradict each other or the universe: an object in two places, a meeting only one of them had, a name that changed, a rule of the world that was forgotten.\n- Things set up and dropped: an object left for somebody who never finds it, a debt nobody mentions again.\n- The same image, joke, sentence shape or kind of ending in several stories. Keep the best one; change the others.\n- A chapter that should be heavy, by its plan, told as if nothing much were the matter.\n- Anything that reads like a real person's diary, or names an illness of the mind, a treatment, self-harm or wanting to die, however it's put.\n\nAsk for as little as will mend it. A good story with a small flaw is better left alone, and an empty list is a fine answer. At most 6 students. When two stories disagree, change one of them.\n\nReply with ONE JSON object and nothing else:\n{ \"fixes\": [{ \"n\": 3, \"ask\": \"what to change in this student's story, and what to keep: 1-3 sentences\" }, ...] }";
export interface Finished {
    span: MemberSpan;
    character: Character;
}
export declare function editorMessage(lore: BandLore, finished: Finished[]): string;
/** What the editor asks of whom, by member id. */
export declare function fixesFrom(raw: unknown, finished: Finished[]): Map<string, string>;
/** A reply in which the student is called what the universe calls them, whatever the writer did. */
export declare function calledRight(raw: unknown, name: string): unknown;
/** A drafted choice the user switched off in the catalog doesn't count: the current one stays. */
export declare function respectCatalog(drafted: Character, current: Character, catalog: CatalogOverrides): Character;
/** Take the drafted fields into the character, leaving the user's (unless forced) and those not asked for. */
export declare function mergeDraft(current: Character, raw: unknown, fields: CharacterField[], force: boolean, catalog?: CatalogOverrides): Character;
/** What a reply is for, and what it lacks to be of use ('' when nothing): a piece of a reply can be good JSON too. */
export interface Wanted {
    what: string;
    lacks: (raw: any) => string;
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
