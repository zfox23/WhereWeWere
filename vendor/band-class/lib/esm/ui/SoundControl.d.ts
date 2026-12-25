/**
 * Band Class — the sound control (a speaker to turn sound on and off, and a
 * volume slider beside it, in one small pill), shared by
 * the classroom and a student's page. Sound that was on last time is "armed":
 * the first click anywhere starts it. Once started in this visit, a page
 * starts it at once, so going from the classroom to a student keeps playing.
 * The M key turns it on and off. Until it's been on once, on this device, the
 * button pulses: there's a lot to hear, and nobody would know.
 *
 * While it's on it's only the speaker; the slider slides out under a mouse or
 * for the keyboard. With a finger, a tap brings the slider out, another on the
 * speaker mutes, and it goes in again by itself.
 */
export interface SoundEngine {
    start(): void;
    stop(): void;
}
interface Props {
    engine: SoundEngine;
    onChange?: (on: boolean) => void;
    listeningLabel?: string;
    /** Which way the slider comes out: away from whatever the control is up against, so that the speaker stays put. */
    grows?: 'left' | 'right';
}
export declare function SoundControl({ engine, onChange, listeningLabel, grows }: Props): import("react").JSX.Element;
export {};
