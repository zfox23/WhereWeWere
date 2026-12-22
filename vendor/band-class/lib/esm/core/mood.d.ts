/** Which way a character's mood words lean: how they hold themselves. */
export type Mood = 'bright' | 'low' | 'calm';
/** Which way the moods lean, weighted by strength. */
export declare function poseOf(moods: [string, number][]): Mood;
