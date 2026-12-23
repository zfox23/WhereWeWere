/**
 * Band Class art — roller coasters that run as real ones do. A track is a
 * line through some points; a train is let go along it, pulled by gravity
 * down whatever slope lies under the whole of its length, slowed by friction
 * and the air, and helped only where a coaster is: by a chain, a launch or
 * brakes. The run is worked out once, a frame at a time, and played back by
 * the clock, so trains keep their own time whatever the music does.
 *
 * Everything's in px and seconds; `scale` is a ride's px to the metre, from
 * its real height, so a taller one falls for longer, as it should.
 */
import type { Pt } from './canvas';
export interface Track {
    /** Points one px apart along it. */
    x: Float32Array;
    y: Float32Array;
    /** Px long. */
    length: number;
    /** How far along each of the points it was drawn through is. */
    marks: number[];
}
/** A smooth line through `pts`. */
export declare function trackThrough(pts: readonly Pt[]): Track;
/** Round a loop from its foot at (x, y) and back to `on` px further along. `dir`: 1 going into it to the right. */
export declare function loopOf(x: number, y: number, r: number, dir: 1 | -1, on?: number): Pt[];
/** Somewhere `s` px along (between points, smoothly), and which way it goes there. */
export declare function along(t: Track, s: number): {
    x: number;
    y: number;
    dx: number;
    dy: number;
};
/** What a stretch of track does to a train, besides being a slope. `from`, `to`: px along. */
export type Zone = 
/** Pulls it along at `v`. */
{
    kind: 'chain';
    from: number;
    to: number;
    v: number;
}
/** Pushes it on by `a` until it's going at `v`. */
 | {
    kind: 'launch';
    from: number;
    to: number;
    a: number;
    v: number;
}
/** Slows it to `v`. */
 | {
    kind: 'brake';
    from: number;
    to: number;
    v: number;
    a?: number;
};
export interface Ride {
    track: Track;
    /** Px to the metre. */
    scale: number;
    zones: readonly Zone[];
    /** Px from its nose to its tail. */
    train: number;
    /** Seconds it stands in the station. */
    wait: number;
}
export interface Run {
    /** Where the middle of the train is, px along, `KEPT` times a second. */
    s: Float32Array;
    /** And how fast it's going, px/s. */
    v: Float32Array;
    /** Seconds for all of it, the wait included. */
    time: number;
    /** Whether it got round without ever nearly stopping where nothing would have moved it on. */
    whole: boolean;
}
/** Let a train go. */
export declare function runOf({ track, scale, zones, train, wait }: Ride): Run;
/** Where a train is `clock` seconds on, `after` seconds behind the first. */
export declare function trainAt(r: Run, clock: number, after?: number): {
    s: number;
    v: number;
};
