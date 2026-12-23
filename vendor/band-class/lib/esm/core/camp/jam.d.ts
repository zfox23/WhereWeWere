/**
 * Band Camp — what the camp is playing at a moment. There's one song for all
 * of it (a song at each gathering was a din). Everyone there takes turns: one
 * of theirs, a breath of quiet, then one of another's. It follows the clock,
 * so everyone who is listening hears the same song at the same point in it.
 */
/** How long a song is heard (previews are 30 s), and from the start of one to the start of the next (ms). */
export declare const SONG_MS = 28000;
export declare const TURN_MS = 29000;
type Mood = 'bright' | 'calm' | 'low';
export interface JamPlayer {
    key: string;
    /** Those who feel alike play one after another, so that songs don't clash so much. */
    mood?: Mood;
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
/** The turn at time `t`, among those who have songs; null when nobody has. */
export declare function turnAt(seed: number, players: readonly JamPlayer[], t: number): Turn | null;
export {};
