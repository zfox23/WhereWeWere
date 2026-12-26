/**
 * Band Camp — a camp as it's happening: who's there, their characters, who's
 * being walked where and what's being said, kept up to date by the server's
 * events, and the camp's clock, which everything there goes by.
 */
import type { Character } from '../core/state';
import { type CampCharacter, type CampView, type Talk } from '../core/people';
import { type CampOpinions } from '../core/opinions';
import { type Steer } from '../core/camp/wander';
import type { Palette } from './art/figure';
/** Enough of a character to draw them. */
export declare const drawable: (c: CampCharacter) => Character;
export declare function useCamp(id: string): {
    view: CampView | null;
    error: string | null;
    over: boolean;
    here: string[];
    talks: Talk[];
    opinions: CampOpinions;
    setOpinions: import("react").Dispatch<import("react").SetStateAction<CampOpinions>>;
    cast: {
        card: CampCharacter;
        character: Character;
        palette: Palette;
    }[];
    keys: string[];
    steers: import("react").RefObject<Map<string, Steer>>;
    now: () => number;
    reload: () => Promise<void>;
    setError: import("react").Dispatch<import("react").SetStateAction<string | null>>;
    walk: (memberId: string, x: number, y: number) => Promise<Steer>;
    release: () => Promise<void>;
};
export type LiveCamp = ReturnType<typeof useCamp>;
