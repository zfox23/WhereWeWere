/**
 * Band Camp — where a sound is, for two ears. It gets to the further ear a
 * little later, and duller for the head being in the way, and is softer from
 * further off: through headphones it's out there, not in one's head.
 *
 * (Browsers have this built in, as an HRTF panner; but that swaps one recorded
 * pair of ears for another as things move, and crackles when they go by close.
 * Here everything glides.)
 */
/** From one's ears to a sound, in metres: right, up, and behind (so what's ahead is below 0). */
export type Place = readonly [number, number, number];
export interface AtEar {
    /** s, dB (of the top end), and how loud. */
    delay: number;
    shade: number;
    gain: number;
}
/** How it reaches each ear, left and right. */
export declare function atEars([x, , z]: Place): [AtEar, AtEar];
/** How loud it is from here: all there is up to `near` m, and falling away after that, `falls` fast. */
export declare const fromFar: ([x, y, z]: Place, near: number, falls: number) => number;
/** A sound with a place: connect it to `input`. */
export declare class Placed {
    private readonly ctx;
    private readonly near;
    private readonly falls;
    readonly input: GainNode;
    private readonly out;
    private readonly sides;
    private put;
    /** `near`, `falls`: see `fromFar`. */
    constructor(ctx: BaseAudioContext, to: AudioNode, near: number, falls?: number);
    /** It's here now: at once the first time, then gliding there (`glide`: s). */
    at(p: Place, glide?: number): void;
    end(): void;
}
