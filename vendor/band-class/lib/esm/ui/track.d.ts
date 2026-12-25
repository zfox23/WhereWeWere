/**
 * Band Class — telling whoever's page this is what its visitors do, if the
 * page has Umami on it (an exported copy can: its owner puts the code in when
 * exporting). Without it, everything here does nothing.
 *
 * What's sent: what was done, and to which of the class's own students, songs
 * and things. Other people's characters at Band Camp are never named.
 */
type Data = Record<string, string | number | boolean | undefined>;
/** In place of the name of a character who's somebody else's. */
export declare const SOMEONE_ELSES = "someone else\u2019s";
/**
 * A class for what Umami's session recorder leaves out: what moves with every
 * frame (each move would be recorded, and slow the page down), and other
 * people's characters.
 */
export declare const UNRECORDED = "rr-block";
/** Something a visitor did. `event`: at most 50 characters. */
export declare function track(event: string, data?: Data): void;
/** The same, for what's done over and over: each event only once for each `visit` (whose page it is, say). */
export declare function useTrackOnce(visit: string): typeof track;
/** Put after a text, says when it's been read: its end is on the screen, and there's been time to get there. */
export declare function ReadToHere({ letters, onRead }: {
    letters: number;
    onRead: (seconds: number) => void;
}): import("react").JSX.Element;
export {};
