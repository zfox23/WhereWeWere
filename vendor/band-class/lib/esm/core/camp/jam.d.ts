/**
 * Band Camp — what each gathering is playing at a moment. Everyone at a spot
 * takes turns: one of theirs, then one of another's, each fading into the
 * next. It follows the clock, so everyone who is listening hears the same
 * song at the same point in it.
 */
/** How long each song has before the next comes in (previews are 30 s), and how long the two overlap (ms). */
export declare const TURN_MS = 26000;
export declare const OVERLAP_MS = 3000;
export interface JamPlayer {
    key: string;
    /** Their songs with previews. */
    songs: readonly string[];
}
export interface Turn {
    /** Whose turn it is. */
    player: string;
    song: string;
    /** When their song started (ms). */
    from: number;
    /** Counts turns, to tell one from the next. */
    n: number;
}
/** When the turn at a spot at time `t` began (ms). Who was there then takes part in it. */
export declare function turnStart(seed: number, spotId: string, t: number): number;
/** The turn at a spot at time `t`, among those there who have songs; null when nobody has. */
export declare function turnAt(seed: number, spotId: string, players: readonly JamPlayer[], t: number): Turn | null;
