/**
 * Band Class art — how people get up the mountain in Tahoe (tahoe.ts), and
 * where they come from: a chairlift that's one loop, round a wheel at either
 * end; the line for it; the gondola and its two houses; and those on their way
 * down before they're on the run. Nobody comes out of nowhere: whoever's on a
 * chair stood in the line for it, whoever's on the run came over its brow, and
 * a cabin that goes into a house is behind its wall when it stops being drawn.
 * Everything goes by the clock.
 */
import { Px, type RGB } from '../pixel';
import { type Tones } from './land';
import { type At, type Rider, type Style } from './riders';
import { type Ctx, type Music, type Pt } from './stage';
/** What stands in a layer of the background, for people to go behind and in front of: where the foot of the nearest is, at each pixel. */
export declare class Stood {
    private readonly bg;
    private readonly foot;
    constructor(bg: Px);
    /** Paint something `h` tall that stands at (x, y). (Furthest first.) */
    paint(x: number, y: number, h: number, draw: () => void): void;
    /** Nothing nearer than this covers it. */
    clear(x: number, y: number): boolean;
    /** Whether somebody with their foot at `y` can be seen at these pixels, past what's nearer than they are; `keep`: and only where it says. */
    past(y: number, keep?: (x: number, y: number) => boolean): (u: number, v: number) => boolean;
}
/** Beside the run: how far across; how far either cable is from the middle; how high they are, along it and at its ends (units). */
export declare const LIFT = -1.3;
/** Where its wheels are, down the slope. The upper one's far beyond the brow of the run, up on the near peak. */
export declare const FOOT = 10.9;
export declare const HEAD = -13.3;
/** Where that is in the picture (on the near peak's layer). */
export declare const HEAD_AT: Pt;
/** Its towers: those on the run, and those on the peak. */
export declare const TOWERS: number[];
export declare const UPPER_TOWERS: number[];
export declare const CHAIRS = 28;
export declare const EVERY: number;
export declare const zoomAt: (d: number) => number;
/**
 * On the lift's way, `off` across from its middle, `up` over the snow: on the
 * run, and above its brow on the near peak's layer. That goes by more slowly, so
 * from there the brow (`shift`: how far) moves along, and what's between it and
 * the peak's first tower stretches.
 */
export declare function onLift(off: number, d: number, up: number, shift?: number): Pt;
/** How high the cables are: held up by the towers, and down at both ends for people to get on and off. */
export declare function cableAt(d: number): number;
export interface Chair {
    /** Where: across from the lift's middle, and down the slope. */
    off: number;
    d: number;
    /** Which of all the chairs there have ever been it is, counted as they come round to be got on; and whether it's between there and the top. */
    n: number;
    up: boolean;
}
/** Chair `i` of them, `clock` seconds on. */
export declare function chairAt(i: number, clock: number): Chair;
/** When chair `n` is there to be got on (s). */
export declare const boards: (n: number) => number;
export interface Passenger {
    k: number;
    style: Style;
    /** Which side of the chair. */
    side: -1 | 1;
}
/** Who gets on chair `n`: nobody, one, or two. `busy`: how many of them are taken, 0..1. */
export declare function whoTakes(n: number, busy: number): Passenger[];
/** Where whoever takes a chair is, that many chairs before it comes: px to the left of where it's got on. They wait, and move up as each one leaves. */
export declare function inLine(before: number): number;
/** Where a chair's got on. */
export declare const BOARDING: readonly [number, number];
/** The lower end: a wheel in a housing on a post, a hut for whoever minds it, and ropes for the line. Painted on the run. */
export declare function liftFoot(c: Ctx, col: (v: RGB) => RGB, snow: (v: number, x: number, y: number) => RGB, dark: boolean): void;
/** The hut at the upper end, about its foot: painted on the peak. */
export declare function liftHead(p: Px, x: number, y: number, col: (v: RGB) => RGB, dark: boolean): void;
/** The lift above the brow: on the near peak's layer, which the run hides the foot of. It ends in its hut. */
export declare function upperLift(c: Ctx, o: {
    rate: number;
    peakRate: number;
    busy: number;
    stood: Stood;
}): (p: Px, m: Music) => void;
/** The chairlift on the run, live, on its layer. `busy`: how many chairs are taken (0: it's not open yet). */
export declare function chairlift(c: Ctx, o: {
    busy: number;
    dark: boolean;
    stood: Stood;
}): void;
export declare const pisteAt: (y: number) => readonly [number, number];
/** The path from the gondola's door down to where that begins. */
export declare const PATH: readonly Pt[];
export type Coming = 
/** On the peak (its layer's coordinates). */
{
    on: 'peak';
    x: number;
    y: number;
    way: number;
    lean: number;
}
/** Coming over the brow of the run: this much of them can be seen, 0..1. */
 | {
    on: 'brow';
    at: At;
    up: number;
};
/** Where one is before they're on the run: null when they're on it, or not out. */
export declare function comingDown(r: Rider, clock: number): Coming | null;
/** Those on the peak: on its layer, so that the run hides whoever's behind its brow. */
export declare function onThePeak(who: readonly Rider[], stood: Stood, lit: (v: RGB) => RGB): (p: Px, m: Music) => void;
export declare const ARRIVE: Pt;
export declare function gondolaAt(w: number, side: number, shift?: number): {
    x: number;
    y: number;
    z: number;
};
/** Every cabin just now: how far along it is, and which cable it's on. */
export declare function cabinsAt(clock: number): {
    w: number;
    side: -1 | 1;
    k: number;
}[];
/** `front`: only what cabins go behind. */
export declare function nearHouse(p: Px, col: (v: RGB) => RGB, dark: boolean, front: boolean): void;
/** The far house, on a deck held up off the side of the mountain. */
export declare function farHouse(p: Px, dx: number, col: (v: RGB) => RGB, dark: boolean, ground: ((x: number) => number) | null): void;
/** Where each house's own walls are, for cabins to go behind: they're painted on the mountains they stand on, and never move against them. */
export declare function housefronts(): (x: number, y: number, shift: number) => boolean;
/** The cables as a picture, from where they leave the near peak to where they reach the far one, for the page to draw out between the two. */
export declare function gondolaWires(t: (v: RGB) => RGB, haze: RGB, behind: ReturnType<typeof housefronts>): {
    id: string;
    px: Px & {
        glass: boolean;
    };
    x: number;
    y: number;
};
/** All of the gondola that moves: on the near peak's layer, with the far end fast to its own. `rates`: how fast each goes by. `ringing`: how loud the voices are, for each cabin's light. `open`: there's somebody up there. */
export declare function gondola(p: Px, m: Music, o: {
    shift: number;
    t: (v: RGB) => RGB;
    behind: ReturnType<typeof housefronts>;
    wires: ReturnType<typeof gondolaWires>;
    rates: readonly [number, number];
    haze: RGB;
    dark: boolean;
    open: boolean;
    ringing: (k: number) => number;
}): void;
/** Where the snow's been cleared for a path: lit along its top edge, in the shade of itself below, with poles so that it can be found. */
export declare function footpath(bg: Px, snow: Tones, col: (v: RGB) => RGB): void;
export interface Ways {
    takes: number;
    from: number;
    k: number;
    path: Pt[];
}
/** Ways down between trees: over the top edge of the wood (`edge`), and winding on round every trunk in the way, to out of sight. */
export declare function throughTrees(trees: readonly {
    x: number;
    y: number;
}[], edge: (x: number) => number, to: number): Ways[];
export declare function inTheWood(ways: readonly Ways[], edge: (x: number) => number, stood: Stood, lit: (v: RGB) => RGB, lamps: boolean, open: () => number): (p: Px, m: Music) => void;
/** Whoever's just coming over the brow of the run, on its layer. `brow`: where its edge is. */
export declare function overTheBrow(p: Px, who: readonly Rider[], m: Music, brow: (x: number) => number, lit: (v: RGB) => RGB, stood: Stood): void;
