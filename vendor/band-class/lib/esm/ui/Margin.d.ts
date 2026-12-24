/**
 * Band Class — the margin of a student's page: the user's note, and under it
 * the things from the era they were interviewed about, each taped in with
 * their own words. For its owner to write in, or for reading.
 */
import type { Character, Exhibit } from '../core';
import type { CharacterPatch } from './api';
/** A thing from the era, as if it were stuck there with a bit of tape. `big`: held up to be asked about. */
export declare function Taped({ exhibit: e, big }: {
    exhibit: Exhibit;
    big?: boolean;
}): import("react").JSX.Element;
export declare const hasMargin: (c: Pick<Character, 'note' | 'captions'>) => boolean;
/** The margin to read. */
export declare function MarginNote({ note, captions }: Pick<Character, 'note' | 'captions'>): import("react").JSX.Element;
/** Handwriting to type in, as tall as what's in it. */
export declare function Handwriting({ value, onChange, onBlur, label, placeholder, rows }: {
    value: string;
    onChange: (v: string) => void;
    onBlur?: () => void;
    label: string;
    placeholder?: string;
    rows?: number;
}): import("react").JSX.Element;
/** One's own margin: the note, and what's taped under it. */
export declare function MarginEditor({ character, onPatch, children }: {
    character: Character;
    onPatch: (p: CharacterPatch) => void;
    children?: React.ReactNode;
}): import("react").JSX.Element;
