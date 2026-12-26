/**
 * Band Class — looking around a student's room: where the cursor is, how far
 * a finger has dragged, or how the phone is tilted says how far along to
 * look, and the view glides there. The student strolls after it, so they're
 * always in the picture. All in art px; pure, but for `useTilt`.
 */
import { type Frame, type View } from './art/stage';
import { type ArtFrame, type Free } from './fit';
/** What the page shows of the room, and the whole room that's painted for it. */
export interface Outlook {
    view: Frame;
    world: Frame;
    /** The part of the picture nothing covers (the panel does), in core coordinates when looking ahead. */
    free: {
        from: number;
        to: number;
    };
    /** How far there is to look, either way. */
    reach: number;
    /** And how far up (none, in most rooms). */
    rise?: number;
}
/** `freeW`: how much of the picture's width (CSS px, from its left) is clear. */
export declare function outlook(fit: ArtFrame, freeW: number, rise?: number): Outlook;
/** How much of a room with something to look up at there is to see, all at once: as wide to its height as a screen, a whole number of times into a 4K one. Null: it's no taller than the rest. */
export declare const wholeOf: (rise: number) => Frame | null;
/** All of it in a box, with nowhere to look but there. */
export declare function wholeOutlook(whole: Frame, boxW: number, boxH: number, free: Free | undefined, dpr: number): {
    fit: ArtFrame;
    out: Outlook;
};
/** Where the cursor looks to: `x` across the clear part (0..1). Near the middle, straight ahead; at its edges, as far as there is. */
export declare function cursorLooks(x: number, reach: number): number;
/** How far up it looks (0..1), with the cursor `y` down the picture (0..1): not at all from the middle down, and all the way near the top. */
export declare const cursorRises: (y: number) => number;
/** How far a phone turned by `degrees` from how it's being held moves the view: hardly, and less and less. */
export declare const tiltLooks: (degrees: number, reach: number) => number;
/** From `now` toward `to`, `dt` seconds on. */
export declare const glide: (now: number, to: number, dt: number, slow?: number) => number;
/** Room for them at the picture's edge. */
export declare const ELBOW = 44;
export interface Stroll {
    along: number;
    walk: -1 | 0 | 1;
    stride: number;
}
/** Where the student is, with the view `pan` px along: at home if that's in the picture, else as near to it as is. */
export declare function strollTo(o: Outlook, pan: number, was: number): Stroll;
export declare const viewOf: (o: Outlook, pan: number, lift?: number) => View;
/**
 * The view leans a little as the phone is tilted: by itself, wherever there's
 * a touch screen and the browser trusts the address with its sensors, unless
 * they've asked for less motion. `onTilt` is told how far it's turned, left or
 * right, from how it's being held. An iPhone wants to be asked, and only from
 * a tap, so there it starts with the first one on the page.
 */
export declare function useTilt(onTilt: (degrees: number) => void): void;
