/**
 * Band Camp — its sound: one song at a time for the whole camp, by the camp's
 * clock (core/camp/jam.ts), so everyone listening hears the same thing at the
 * same moment. It comes from the two speakers on the stage (speakers.ts), so
 * it sounds like where one is standing. Each fades out before the next comes
 * in; loud recordings are turned down to the quiet ones; and it all drops
 * while two characters are heard talking. What else there is to hear at the
 * camp is in campAround.ts.
 */
import { type Turn } from '../core/camp/jam';
import { type Around } from './campAround';
import { type Ear } from './speakers';
import { type Hearing } from './tempo';
/** How long a song takes to come in, and to go (ms). */
export declare const FADE_MS = 1500;
/** What's left of the music under a conversation. */
export declare const UNDER_TALK = 0.33;
/** How loud a turn's song is at time `t`, 0–1: up as it comes in, and gone before the next. */
export declare const turnLevel: (turn: Pick<Turn, 'from'>, t: number) => number;
/** What to turn a recording this loud down to (one that isn't known yet: somewhere between). */
export declare const evenGain: (rms: number | null) => number;
export declare class CampAudio {
    private readonly clock;
    /** The song now, and the next once it's being fetched; by turn. */
    private voices;
    private now;
    private next;
    private level;
    private duck;
    private talking;
    private timer;
    private on;
    /** Undefined: not tried yet. */
    private speakers;
    private ear;
    private scape;
    private around;
    /** The last song that was clapped for. */
    private clapped;
    private woke;
    /** `clock`: the camp's time now (ms). */
    constructor(clock: () => number);
    get playing(): boolean;
    start(): void;
    stop(): void;
    destroy(): void;
    /** What the camp is playing, what's next, whether a conversation is being heard, and where one listens from. */
    set(now: Turn | null, next: Turn | null, talking: boolean, ear?: Ear | null): void;
    /** What else is going on that can be heard. */
    setAround(around: Around): void;
    /** The music matters most: if the rest can't be had here, do without. */
    private tried;
    private surround;
    /** The song as it sounds now; null when it isn't being heard. */
    hearing(): Hearing | null;
    private drop;
    private fetch;
    private plugged;
    private step;
    /** Put a song where the camp's clock says it is. */
    private align;
}
/**
 * With the sound off, the camp still plays: to its song's beat when that's
 * known, or a steady one of its own.
 */
export declare function unheard(turn: Turn, now: number): Hearing;
