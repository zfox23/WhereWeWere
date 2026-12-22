/**
 * Band Camp — its sound. Each gathering plays through its people's songs by
 * the camp's clock (core/camp/jam.ts), so everyone listening hears the same
 * thing at the same moment. One hears the nearest gathering or two, louder
 * the closer one is.
 */
import { type Turn } from '../core/camp/jam';
import { type Hearing } from './tempo';
/** How loud a turn's song is at time `t`, 0–1: up as it comes in, down as the next does. */
export declare const turnLevel: (turn: Pick<Turn, 'from'>, t: number) => number;
export declare class CampAudio {
    private readonly clock;
    private voices;
    private levels;
    private wanted;
    private timer;
    private on;
    /** `clock`: the camp's time now (ms). */
    constructor(clock: () => number);
    get playing(): boolean;
    start(): void;
    stop(): void;
    destroy(): void;
    /** What each spot in earshot is playing, and how loud it is from here. */
    setSpots(spots: Map<string, {
        turn: Turn;
        level: number;
    }>): void;
    /** The song at a spot as it sounds now; null when it isn't being heard. */
    hearing(spot: string): Hearing | null;
    /** The spot heard most. */
    loudest(): string | null;
    private drop;
    private step;
    /** Put a song where the camp's clock says it is. */
    private align;
}
/**
 * A gathering out of earshot (or with the sound off) still plays: to its
 * song's beat when that's known, or a steady one of its own.
 */
export declare function unheard(turn: Turn, now: number): Hearing;
