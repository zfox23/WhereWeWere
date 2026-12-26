/**
 * Band Class art — the ball machine's balls: where each of them is at any
 * beat, for ever.
 *
 * Nothing's decided as it goes along. The machine is two nets of ways, each
 * with a lift that brings the balls back to the top of it. One ball sets off
 * from the top of a net every so many beats; which way it takes, switch after
 * switch, goes by its turn (one of 12 in the upper net, one of 4 in the lower).
 * Every stretch of the way takes a whole number of beats, so whatever a ball
 * strikes at the end of one it strikes on the beat; and they're chosen so that
 * all the balls that set off come back one to a beat, each to another turn than
 * it had. So nobody's ever lost or made, no two want the same place, and any
 * ball one follows goes every way there is in the end. `tests/rolling.test.ts`
 * checks all that.
 *
 * Places are in half px: the machine is painted twice as finely as the room
 * (`sharpen` in stage.ts). Times are in beats.
 */
import { type Pt } from './canvas';
import { type Track } from './rails';
export declare const smooth: (v: number) => number;
export interface Spot {
    x: number;
    y: number;
    /** On the far side of what it goes round. */
    back?: boolean;
    /** Inside something. */
    hid?: boolean;
}
export interface Leg {
    id: string;
    beats: number;
    /** Where a ball is, `u` (0..1) of the way through; `n`: which departure it was. */
    at: (u: number, n: number) => Spot;
}
export interface Rail {
    id: string;
    t: Track;
    /** Two wires, or a glass pipe. */
    kind: 'wires' | 'pipe';
}
/** Every rail and pipe there is, to paint. */
export declare const RAILS: Rail[];
/** Up or down round a post: from the right of it, `turns` times. `wide`: how far out it is at the top and at the foot. */
export interface Coil {
    x: number;
    top: number;
    foot: number;
    wide: readonly [number, number];
    turns: number;
    /** How far round it's open to us: how much nearer things are lower. */
    tilt: number;
}
export declare function coilAt(c: Coil, v: number): Spot;
/** (It gets quicker as it goes.) */
export declare const coiled: (u: number) => number;
export interface Bowl {
    x: number;
    y: number;
    rx: number;
    /** How far down the hole is from the rim. */
    deep: number;
    /** How far under the rim it comes out at the bottom. */
    under: number;
}
/** The chain that takes them up: where it is, from its foot to its head. */
export declare const LIFT: {
    x: number;
    foot: number;
    top: number;
    beats: number;
};
/** The first switch. */
export declare const SWITCH: Pt;
export declare const SCREW: Coil;
/** The wheel that's pushed round by the balls: a paddle every eighth of a turn. */
export declare const PADDLES: {
    x: number;
    y: number;
    r: number;
    blades: number;
};
/** What the balls hit going by: seven hanging tubes, high to low. */
export declare const CHIMES: {
    x: number;
    y: number;
}[];
/** The board of pegs: its first peg, how far down to the next row and across, and how many rows; the box under it; its way out. */
export declare const PEGS: {
    x: number;
    y: number;
    down: number;
    over: number;
    rows: number;
    box: number;
    out: Pt;
};
export declare const WOK: Bowl;
export declare const KICKER: Pt;
/** Eight ramps, one a beat, each the other way. */
export declare const RAMPS: [Pt, Pt][];
/** The basket that tips when there are three in it. */
export declare const BASKET: {
    x: number;
    y: number;
    pivot: Pt;
    full: number;
};
/** The helter-skelter. */
export declare const HELTER: Coil;
/** The stairs that are a xylophone: where a ball is when it lands on each. */
export declare const BARS: {
    x: number;
    y: number;
}[];
/** Where everything meets again. */
export declare const MEET: Pt;
export declare const CYMBALS: readonly Pt[];
export declare const DRUM: {
    x: number;
    y: number;
};
/** How far over (in pegs) the `n`th ball is at a row. */
export declare const pegAt: (n: number, row: number) => number;
/** The great wooden wheel: how far out it carries them, its rim, how many pockets it has, how far it turns in a beat, and where they get in. */
export declare const WHEEL: {
    x: number;
    y: number;
    r: number;
    rim: number;
    pockets: number;
    turn: number;
    from: number;
    beats: number;
};
/** Archimedes' own: a screw in a slanting pipe, that lifts them. */
export declare const ARCHIMEDES: {
    a: Pt;
    b: Pt;
    beats: number;
    r: number;
};
export declare const BELLS: readonly Pt[];
export declare const BOWLS: readonly Bowl[];
export declare const GONG: {
    x: number;
    y: number;
    r: number;
};
/** The harp: where its strings are, from the left; and where a ball is at each beat. */
export declare const HARP: {
    strings: number[];
    top: number;
    foot: number;
};
/** The other switch, at the top of the wheel. */
export declare const SECOND: Pt;
export interface Net {
    /** Beats from one setting off to the next. */
    every: number;
    /** The way each turn goes, the lift and all; and with the switch thrown over. */
    ways: readonly (readonly Leg[])[];
    over: readonly (readonly Leg[])[];
}
export declare const HIGH: Net;
export declare const LOW: Net;
export declare const lengthOf: (w: readonly Leg[]) => number;
export interface Ball extends Spot {
    /** Whose it is: the same ball all the way round, however often. */
    id: number;
    /** Which departure from the top this is of, and which leg it's on. */
    n: number;
    leg: string;
}
/** How many balls there are. */
export declare const countOf: (net: Net) => number;
/** Every ball there is, at a beat. `over`: whether the switch was thrown over at that beat. */
export declare function ballsAt(net: Net, beat: number, over?: (beat: number) => boolean): Ball[];
/** Only one of them, by its name. */
export declare function oneAt(net: Net, id: number, beat: number, over?: (beat: number) => boolean): Spot | null;
/** Where one of them was, a little before: `by` beats. (On this way down, or up from the last.) */
export declare function before(net: Net, b: Ball, beat: number, by: number, over?: (beat: number) => boolean): Spot | null;
/** Beats since a leg was last begun by any ball (whatever it strikes there, it's just struck). `off`: that far into it. */
export declare function struck(net: Net, leg: string, beat: number, off?: number, over?: boolean): number;
/** Which of the holes under the pegs balls have just gone in at, and how long ago. */
export declare function dropped(beat: number, over?: boolean): {
    hole: number;
    ago: number;
}[];
/** Beats since each of the pegs in reach was hit: row and place, as `pegAt` counts them. */
export declare function rung(beat: number, over?: boolean): {
    row: number;
    at: number;
    ago: number;
}[];
/** How far the basket's tipped, 0..1. */
export declare function tipped(beat: number): number;
/** How far round the paddles are (radians), so that there's always one under the ball. */
export declare const paddlesAt: (beat: number) => number;
/** Balls by the look of them: one's blue, some have the student's colours, the rest are orange, red, yellow or steel. */
export declare const lookOf: (id: number) => 'blue' | 'theirs' | 'orange' | 'steel' | 'red' | 'yellow';
