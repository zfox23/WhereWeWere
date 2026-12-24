/**
 * Band Class — drawing the Search Constellation (the job behind
 * `POST /sky/draw`):
 *
 *   1. what was searched for gets its vectors (kept, so a run that's cut
 *      short, or a sky drawn afresh, needn't ask for them again)
 *   2. a couple of hundred topics are found among them
 *   3. the LLM makes 16 to 24 groups of the topics, from examples of each
 *   4. everything gets its place
 *   5. the students get something to say about it
 *
 * When there's a sky already, only what's new is put in it, by what it was
 * drawn with: nothing else moves. Until the last step has something to save,
 * the old sky stays as it was.
 */
import { type BandMember, type Sky } from '../core';
import type { BandHost, JobContext } from './host';
import { type Frame, type Placed } from './sky';
import { type Vec } from './skyMath';
/** With fewer things searched for than this there's nothing to tell apart. */
export declare const LEAST = 40;
/** How many groups there may be, for this many different searches. */
export declare function groupsFor(texts: number): {
    least: number;
    most: number;
};
export declare const topicsFor: (texts: number) => number;
export declare const GROUPS_SYSTEM = "You are sorting one person's own search history into the constellations of a night sky that only they will see.\nYou get numbered topics: searches that mean much the same, with a few examples of each. Put the topics together into groups a person would recognise as parts of their life and curiosity.\n\n- Every group is about ONE thing that can be said in one to three words (\"Cooking\", \"Trains & Travel\", \"Home Repair\"). Specific beats vague: never \"Miscellaneous\", \"General\", \"Various\" or \"Other\".\n- Groups should be of roughly similar weight. Split what would be huge; join what would be tiny.\n- Put a topic with whatever it's mostly about. A topic with nothing in common with any group, or whose examples have nothing in common with each other, goes in \"stray\" (few should).\n- Every topic number is used exactly once.\n- Name sensitive things (health, money, relationships) plainly and kindly, as they would themselves. No names of private people.\n- \"about\": one sentence, to them (\"you\"), on what's in the group.\n\nReply with JSON only: {\"groups\":[{\"name\":\"\",\"about\":\"\",\"topics\":[1,2]}],\"stray\":[3]}";
export interface TopicCard {
    n: number;
    searches: number;
    from: number;
    to: number;
    examples: string[];
}
/** The topics with as many examples each as there's room for. */
export declare function groupsMessage(topics: readonly TopicCard[], least: number, most: number, room: number): string;
/** The groups in a reply: each topic in the first that has it. Null when it's of no use. */
export declare function groupsFrom(raw: unknown, topics: number): {
    groups: {
        name: string;
        about: string;
        topics: number[];
    }[];
    left: number[];
    stray: number[];
} | null;
export declare const REMARKS_SYSTEM = "Students of a band class take turns sitting on a hill at night with the person they know best, looking up. Every star is something that person once searched for, and the stars make constellations. Write what each student might say about it, half to themselves.\n\n- Six remarks for each student, each one or two short sentences, at most 140 characters, in their own voice, coloured by who they are.\n- Four or five are about one constellation each (different ones; \"group\" is its number); the rest about the sky as a whole (\"group\": null).\n- They notice, wonder, tease gently, or are quietly struck by something. They never quote long searches, list things, explain, give advice or judge. About health, money, love or loss they are tender, or say nothing.\n- They speak to \"you\". They never mention searching, Google, data, clusters or being made up: they see stars, and know what they're about.\n\nReply with JSON only: {\"students\":[{\"n\":1,\"remarks\":[{\"text\":\"\",\"group\":2}]}]}";
export declare function remarksMessage(members: readonly BandMember[], groups: readonly {
    name: string;
    about: string;
    stars: number;
    years: string;
    examples: string[];
}[]): string;
export declare function remarksFrom(raw: unknown, members: readonly BandMember[], groups: readonly {
    id: string;
}[]): Sky['remarks'];
/** The place of each, by what the sky was drawn with. */
export declare function placing(sky: Pick<Sky, 'topics'>, frame: Frame): (hash: string, v: Vec, topic: number, fit: number) => Placed;
export declare function runSky(host: BandHost, personId: string, ctx: JobContext): Promise<Record<string, unknown>>;
