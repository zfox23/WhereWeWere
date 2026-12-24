/**
 * Band Class — the Search Constellation: a sky in which each star is
 * something its person once searched for. Only they ever see it: it isn't
 * part of the class, so no visitor, link, camp or exported copy has it.
 *
 * Searches typed in steps are one star. Stars belong to groups, each in its
 * own part of the sky: the more a search is what its group is about, the
 * nearer it is to the middle; the least like it are out in the cloud at its
 * edge. A star's place comes from its own id, so nothing moves when others
 * come or go. Those that fit nowhere are scattered between.
 *
 * Pure: shapes, merging, and where everything is.
 */
/** The sky, in its own units: y goes down, and the hill hides what's below about 780 until one looks up. */
export declare const SKY: {
    readonly w: 1600;
    readonly h: 1000;
};
export interface PastSearch {
    id: string;
    text: string;
    /** Epoch ms. */
    at: number;
}
export interface Star {
    /** The last search's id: the star's own. */
    id: string;
    /** The search as it was in the end. */
    text: string;
    at: number;
    /** Every search it's made of, in order, the last included. */
    steps: PastSearch[];
}
/** However it was typed. */
export declare const wordsOf: (s: string) => string;
/** Whether the second is the first typed on, corrected, or put another way. (Both as `wordsOf` has them.) */
export declare function rewords(a: string, b: string): boolean;
/** How soon a search has to follow another to be the same one, still being typed. */
export declare const STEP_MS: number;
/** `searches` oldest first; so are the stars, by their last step. */
export declare function starsFrom(searches: readonly PastSearch[]): Star[];
export interface SkyGroup {
    id: string;
    name: string;
    /** A sentence about what's in it. */
    about: string;
    /** #rrggbb: its cloud. */
    colour: string;
    /** Left out of the sky, stars and all, until it's asked back. */
    hidden: boolean;
    /** Its middle and how far it reaches, in the sky's units. */
    x: number;
    y: number;
    r: number;
    /** How it leans (radians), and how flat it is (1: round). */
    tilt: number;
    flat: number;
}
/** Searches much alike: a part of a group, all in one direction from its middle. */
export interface SkyTopic {
    /** Null: fits in no group. */
    group: string | null;
    /** Its direction, and how much of the way round it takes up (radians). */
    angle: number;
    spread: number;
}
export interface Remark {
    text: string;
    /** What it's about, if it's about one of the groups. */
    group: string | null;
}
export interface Sky {
    made_at: string;
    /** What the stars were told apart with: only stars told apart with the same can join them. */
    model: string;
    groups: SkyGroup[];
    topics: SkyTopic[];
    /** What each student has to say about it, by their id. (`name`: who they were then.) */
    remarks: Record<string, {
        name: string;
        lines: Remark[];
    }>;
}
/** Colours for the clouds, told apart as well as two dozen can be; neighbours in the list are far apart. */
export declare const CLOUDS: readonly ['#e0688f', '#4fb3a9', '#d9a441', '#7a7be0', '#7fb85a', '#c267c9', '#4f97d8', '#e08a56', '#58bd86', '#a86fe0', '#c9b84c', '#e06a6a', '#53bfd1', '#d978b4', '#92a94a', '#6a8ce8', '#cf8b7a', '#45a88f', '#b48ad9', '#d8b06a', '#e57f73', '#5fa6c4', '#a9c06a', '#c4709a'];
export declare const isColour: (v: unknown) => v is string;
/** Where groups of these sizes go: spread over the sky, apart from each other, clear of its edges and the hill. */
export declare function layOut(sizes: readonly number[], seed: number): Pick<SkyGroup, 'x' | 'y' | 'r' | 'tilt' | 'flat'>[];
/** Where a star is. `near`: from 0, the least like its group, to 1, the most; `group` null for one that fits nowhere. */
export declare function starPlace(id: string, near: number, topic: SkyTopic | null, group: Pick<SkyGroup, 'x' | 'y' | 'r' | 'tilt' | 'flat'> | null): [number, number];
/** The lines of a constellation: the shortest that join every point to the others. */
export declare function joined(points: readonly (readonly [number, number])[]): [number, number][];
export declare const GROUP_NAME = 40;
/** A sky from the database, a backup or a hopeful caller; null when there's none in it. */
export declare function sanitizeSky(raw: unknown): Sky | null;
/** Whoever would read the searches. `cloud`: somebody else's servers. */
export interface SkyMaker {
    name: string;
    where: string;
    cloud: boolean;
}
/** The stars, a column for each thing about them, by time. */
export interface SkyStars {
    id: string[];
    text: string[];
    at: number[];
    /** Which topic (an index), or -1 for one that fits nowhere. */
    topic: number[];
    /** 0 to 255: how much it's what its group is about. */
    near: number[];
    /** The most typical star of each topic, as indexes in these columns: the constellations are drawn through them. */
    anchors: number[];
}
export interface SkyView {
    /** How many stars there are, or would be. */
    total: number;
    sky: Sky | null;
    stars: SkyStars | null;
    /** Stars that came since, and aren't in it yet. */
    waiting: number;
    makers: {
        llm: SkyMaker | null;
        embeddings: SkyMaker | null;
    };
    job_id: string | null;
}
export interface StarView {
    id: string;
    text: string;
    at: number;
    /** YYYY-MM-DD and the clock, where they were. */
    day: string;
    time: string;
    /** What was typed on the way, without the last. */
    steps: {
        text: string;
        at: number;
    }[];
    /** Places shown with the results. */
    places: string[];
    group: string | null;
    /** Pages opened soon after. */
    pages: {
        title: string | null;
        url: string | null;
        at: number;
        ad: boolean;
    }[];
    /** Other times it was searched for, the latest first; and how many there are. */
    others: {
        id: string;
        day: string;
    }[];
    others_total: number;
}
