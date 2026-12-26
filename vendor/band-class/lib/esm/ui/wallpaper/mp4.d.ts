/**
 * Band Class wallpapers — an MP4 file round a video the browser has encoded
 * (H.264, which everything plays): one track, no sound, with what's needed to
 * start playing at the front. Pure.
 *
 * ISO/IEC 14496-12 and -15.
 */
export interface Sample {
    data: Uint8Array<ArrayBuffer>;
    /** It can be shown without any before it. */
    key: boolean;
    /** Which frame it is, from 0, as they're shown. (They're kept in the order they're decoded in.) */
    frame: number;
}
export interface Track {
    w: number;
    h: number;
    fps: number;
    /** The encoder's own description of it (an "avcC"). */
    about: Uint8Array;
    /** How its colours are to be read (ISO/IEC 23091-2: primaries, transfer, matrix), if it's known. */
    colour?: {
        primaries: number;
        transfer: number;
        matrix: number;
        full: boolean;
    };
    samples: readonly Sample[];
}
export declare function mp4({ w, h, fps, about, colour, samples }: Track): Uint8Array<ArrayBuffer>;
