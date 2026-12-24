/**
 * Band Class — what's heard on the hill: a companion's song, quietly, and
 * the night: crickets, a little wind, an owl now and then.
 */
import { SongMix } from '../audio';
export declare class HillSound {
    readonly song: SongMix;
    private ctx;
    private out;
    private hoot;
    private nextHoot;
    private timer;
    start(): void;
    stop(): void;
    destroy(): void;
    private night;
    private step;
}
