/** Band Class — a student with only what it takes to draw them. */
import { poseOf } from '../core/mood';
import { defaultCharacter } from '../core/state';
/** As much of a character as is drawn: the painters needn't be sent their stories. */
export const drawn = (c) => ({ ...defaultCharacter('drawn'), instrument: c.instrument, look: c.look, moods: c.moods, scene: c.scene });
/** One word for each way of holding oneself (mood.ts). */
const WORD = { bright: 'happy', low: 'sad', calm: 'calm' };
/** The same, to give away: nothing of what's written about them, not even their moods. */
export const costume = (c) => ({ ...drawn(c), moods: [[WORD[poseOf(c.moods)], 1]], scene: { kit: 'bedroom', modifiers: [] } });
