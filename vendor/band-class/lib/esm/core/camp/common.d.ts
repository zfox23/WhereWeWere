/**
 * Band Camp — what two characters have in common: the music both played, and
 * whether it was at the same time in their people's lives.
 */
export interface SharedMusic {
    name: string;
    /** For a song. */
    artist?: string;
    /** Plays by each. */
    a: number;
    b: number;
    /** The first month (YYYY-MM) each played it, in their own era. */
    a_first: string;
    b_first: string;
}
/** What the host app finds both played. */
export interface MusicInCommon {
    songs: SharedMusic[];
    artists: SharedMusic[];
}
export interface Common extends MusicInCommon {
    /** How their eras lie: months they overlap by (0: they don't), and months between them if not. */
    overlap: number;
    apart: number;
    /** The first of the two eras: 'a', 'b', or null when they overlap. */
    earlier: 'a' | 'b' | null;
}
export declare function commonGround(a: {
    from: string;
    to: string;
}, b: {
    from: string;
    to: string;
}, music: MusicInCommon): Common;
/** When the two eras were, in a few words. */
export declare function whenLine(c: Common): string;
/** Who got to it first, when it wasn't at about the same time. `names`: a's and b's people. */
export declare function firstLine(s: SharedMusic, names: {
    a: string;
    b: string;
}): string;
