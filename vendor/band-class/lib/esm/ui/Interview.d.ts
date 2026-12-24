/**
 * Band Class — being interviewed by a student: they hold up things from the
 * era, one at a time, with three wrong ideas about each; you tap one, or set
 * them straight in your own words, or both. At the end you look over what you
 * wrote, and it's taped in the margin. It fills the page's panel, so the
 * student is there in their room, and jumps when an idea is tapped.
 *
 * Answers are kept as you go: leave, and carry on later.
 */
import type { Character, Interview as Questions } from '../core';
export declare function Interview({ memberId, name, interview, shared, canRedraft, written, playing, canHear, onSong, onHear, onTap, onTop, onCharacter, onOther, onRedraft, onLeave, }: {
    memberId: string;
    name: string;
    interview: Questions;
    /** Visitors may read margin notes. */
    shared: boolean;
    canRedraft: boolean;
    /** They have a story, which a redraft would replace. */
    written: boolean;
    /** The song being heard. */
    playing: string | null;
    /** Whether there's any of a song to hear. */
    canHear: (key: string) => boolean;
    /** A song is held up: their mix turns to it. */
    onSong: (key: string) => void;
    /** Play it, or stop it. */
    onHear: (key: string) => void;
    onTap: () => void;
    /** Bring the start of the panel into view. */
    onTop: () => void;
    onCharacter: (c: Character) => void;
    /** Ask for other questions. */
    onOther: () => void;
    onRedraft: () => void;
    onLeave: () => void;
}): import("react").JSX.Element;
