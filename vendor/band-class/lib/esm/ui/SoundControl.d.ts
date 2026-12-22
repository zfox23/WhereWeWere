/**
 * Band Class — the sound control (a speaker to turn sound on and off, and a
 * volume slider beside it, in one small pill), shared by
 * the classroom and a student's page. Sound that was on last time is "armed":
 * the first click anywhere starts it. Once started in this visit, a page
 * starts it at once, so going from the classroom to a student keeps playing.
 * The M key turns it on and off.
 */
export interface SoundEngine {
    start(): void;
    stop(): void;
}
export declare function SoundControl({ engine, onChange, listeningLabel }: {
    engine: SoundEngine;
    onChange?: (on: boolean) => void;
    listeningLabel?: string;
}): import("react").JSX.Element;
