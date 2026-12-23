/**
 * Band Camp — the two speakers on the stage, as they sound from where one
 * stands. A song's left side comes from the left speaker and its right side
 * from the right one, each placed in 3D (HRTF: through headphones they're out
 * there, not in one's head), with the distance and a little of the lake's
 * echo in it. One is always facing the lake, as the picture is.
 *
 * What's near stays put: the listener is the middle of the world, and the
 * speakers are moved around them (not every browser can move a listener
 * smoothly).
 */
export interface Ear {
    x: number;
    y: number;
}
/** Where a speaker is from someone at `ear`, in metres: right, up, and behind them. */
export declare const fromEar: (speaker: {
    x: number;
    y: number;
}, ear: Ear) => [number, number, number];
/**
 * How music sounds `m` metres from the stage: the air and the trees take the
 * top off it (`cut`: what's above this, Hz), so the bass seems to carry
 * (`bass`: how much is given to it, dB), and more of it comes by way of the
 * far shore (`echo`).
 */
export declare function fromAfar(m: number): {
    cut: number;
    bass: number;
    echo: number;
};
/** One song's way in. */
export interface Channel {
    volume: (v: number) => void;
    end: () => void;
}
export declare class Speakers {
    readonly ctx: AudioContext;
    private readonly bus;
    private readonly air;
    private readonly bass;
    private readonly wet;
    private readonly panners;
    private placed;
    /** Null where the browser can't do it: songs then play as they are. */
    static make(): Speakers | null;
    private constructor();
    /** Browsers hold sound back until something's been pressed. */
    wake(): void;
    rest(): void;
    close(): void;
    /** Someone listens from here. */
    hear(ear: Ear): void;
    /** Play this through them, quiet until it's told otherwise. */
    plug(el: HTMLMediaElement): Channel;
}
