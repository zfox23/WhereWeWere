/**
 * Band Camp — what the characters at a camp make of each other. Always one's
 * of another: how Wren sees Otis isn't how Otis sees Wren. They guess at what
 * the other likes, from what anyone at camp can see and hear of them, and the
 * other says how near that is. Opinions change when two have talked; what they
 * were before is kept. Shapes the server sends; no server code here.
 */
/** What somebody makes of somebody. */
export interface View {
    /** Who they are to them, in a sentence. */
    who: string;
    /** What they think of them. */
    think: string;
    /** What they'd guess the other likes, and can't stand. */
    likes: string[];
    dislikes: string[];
}
export interface Opinion extends View {
    id: string;
    /** Character keys: whose opinion, and of whom. */
    by: string;
    of: string;
    /** What the other has to say to the guesses; empty until they've said it. */
    answer: string;
    /** What it came from: being asked, or a talk they'd just had. */
    why: 'asked' | 'talk';
    at: string;
    /** How many there have been, this one included. */
    versions: number;
    /** From before one of them was started over. */
    old: boolean;
    removable: boolean;
}
export interface CampOpinions {
    /** The latest of each, of those who are at the camp. */
    opinions: Opinion[];
    /** Pairs (each way round) with nothing written, and guesses nobody has answered. */
    missing: number;
    unanswered: number;
    /** Requests to the host's LLM it would take to write what's missing. */
    calls: number;
    /** They're being asked just now: requests done, of how many. */
    asking: {
        done: number;
        total: number;
    } | null;
    /** What went wrong the last time they were asked. */
    error: string | null;
}
export declare const NO_OPINIONS: CampOpinions;
/** How many others somebody is asked about at once, and how many answer at once. */
export declare const OTHERS_AT_ONCE = 10;
export declare const ANSWER_AT_ONCE = 5;
/** The requests it takes: `missing` and `unanswered`, as pairs of character keys. */
export declare function callsFor(missing: readonly {
    by: string;
    of: string;
}[], unanswered: readonly {
    of: string;
}[]): number;
