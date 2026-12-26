/**
 * Band Camp — what the characters make of each other (core/opinions.ts): on a
 * character's card, what they and whoever one's walking think of each other;
 * and "Who's who", by whoever's looking, or by whoever's looked at. Under
 * each is when they last thought about it, and what they thought before.
 */
import type { CampCharacter, CampOpinions, CampView, Opinion } from '../core';
import { type Drawn } from './Journal';
/** One's opinion of another, with what they thought before. */
export declare function OpinionOf({ camp, o, by, of, heading }: {
    camp: CampView;
    o: Opinion;
    by: CampCharacter;
    of: CampCharacter;
    heading?: boolean;
}): import("react").JSX.Element;
/** On a card: what the two make of each other. */
export declare function BetweenThem({ camp, opinions, mine, who }: {
    camp: CampView;
    opinions: CampOpinions;
    mine: CampCharacter;
    who: CampCharacter;
}): import("react").JSX.Element | null;
/** Everybody, as one of them sees them; or one of them, as everybody does. */
export declare function WhosWho({ camp, cast, opinions, start, onAsked }: {
    camp: CampView;
    cast: readonly Drawn[];
    opinions: CampOpinions; /** Whose eyes to begin with. */
    start: string | null;
    onAsked: (o: CampOpinions) => void;
}): import("react").JSX.Element;
