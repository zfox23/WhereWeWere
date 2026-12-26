/** Band Class — a student with only what it takes to draw them. */
import { type Character } from '../core/state';
/** As much of a character as is drawn: the painters needn't be sent their stories. */
export declare const drawn: (c: Character) => Character;
/** The same, to give away: nothing of what's written about them, not even their moods. */
export declare const costume: (c: Character) => Character;
