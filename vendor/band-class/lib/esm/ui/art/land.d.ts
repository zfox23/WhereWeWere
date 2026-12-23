/**
 * Band Class art — what the big outdoor rooms are made of: broken cloud,
 * mountains with the weather in them, trees leaf by leaf, boulders, open
 * water and what it reflects, city skylines, great bridges, balloons, and
 * people a long way off.
 *
 * Tones run dark to light. Things painted on the background are in their
 * final colours: `dye` gives a set of colours the hour's light first.
 */
import { type Px, type RGB } from '../pixel';
import { type Shape } from './canvas';
import { type Ctx, type Music, type Pt } from './stage';
export type Tones = readonly RGB[];
export declare const tones: (...h: string[]) => RGB[];
/** The hour's light on something drawn live. */
export declare const tinter: (c: Ctx) => (v: RGB) => RGB;
/** Colours as the hour lights them, and as `far` away as the haze between. */
export declare const dye: (cols: Tones, amb: RGB, haze?: RGB, far?: number) => RGB[];
/** A height along x through these points. */
export declare const along: (pts: readonly Pt[]) => (x: number) => number;
export declare function inside(s: Shape): Generator<Pt>;
/** A deck of broken cloud, seen from under it: big overhead, thin streaks toward the horizon at `to`. */
export declare function clouds(c: Ctx, o: {
    cols: readonly [string, string, string];
    cover: number;
    to: number;
    low?: boolean;
    hole?: {
        x: number;
        y: number;
        r: number;
    };
    seed?: number;
    size?: number;
}): void;
/** The Milky Way from (x0, top) to (x1, `to`): a glow with dark lanes through it, thick with stars. */
export declare function milkyWay(c: Ctx, x0: number, x1: number, to: number, wide?: number): void;
export interface Range {
    top: (x: number) => number;
    to: number | ((x: number) => number);
    cols: Tones;
    side: number;
    seed: number;
    /** What it sinks into at its foot, and how much. */
    haze?: RGB;
    mist?: number;
    /** How big its spurs are, across and down, and how strongly they stand out. */
    sx?: number;
    sy?: number;
    relief?: number;
    /** Snow above this height. */
    snow?: (x: number) => number;
    snowCols?: Tones;
    from?: number;
    till?: number;
}
/** A mountain, a hill or a cliff, with the relief the weather has given it. */
export declare function range(p: Px, c: Ctx, o: Range): void;
/** Ground in perspective from `y0(x)` down: drifts and grit, wider the nearer. */
export declare function soil(p: Px, c: Ctx, o: {
    y0: (x: number) => number;
    cols: Tones;
    horizon: number;
    seed?: number;
    grit?: number;
    from?: number;
    till?: number;
    to?: number;
}): void;
/** Open water between two heights, wave on wave, from `far` at the horizon to `near`. `at` says where there is any. */
export declare function sea(p: Px, c: Ctx, o: {
    y0: number;
    y1: number;
    near: RGB;
    far: RGB;
    seed?: number;
    at?: (x: number, y: number) => boolean;
    rough?: number;
}): void;
/** Still water: what stands above `y0`, upside down and broken a little, down to `y1`. */
export declare function mirror(p: Px, c: Ctx, o: {
    y0: number;
    y1: number;
    tint: RGB;
    a: number;
    squash?: number;
    wob?: number;
    at?: (x: number, y: number) => boolean;
}): void;
/** A stone with a lit crown and a dark foot, sitting at (x, y): `w` either side, `h` tall. */
export declare function boulder(p: Px, x: number, y: number, w: number, h: number, cols: Tones, side: number, seed: number): void;
/** A conifer, bough over bough. */
export declare function fir(p: Px, x: number, y: number, h: number, cols: Tones, side: number, seed: number, snow?: boolean): void;
/** A broadleaf tree in full leaf, clump on clump, with sky through it. */
export declare function leafy(p: Px, x: number, y: number, s: number, cols: Tones, side: number, seed: number, o?: {
    trunk?: RGB;
    full?: number;
    tall?: number;
}): void;
/** Grass in a clump, bright in front of dark, some of it gone to seed. */
export declare function tuft(p: Px, x: number, y: number, s: number, cols: Tones, q: () => number, n?: number): void;
/** A waterfall down from (x, y0) to y1, `w` wide, always falling. */
export declare function falls(p: Px, x: number, y0: number, y1: number, w: number, clock: number, dim: (v: RGB) => RGB, spread?: number): void;
export interface CityLook {
    /** Walls, shaded side to lit side. */
    wall: Tones;
    /** Windows with a light on, and without. */
    on: RGB;
    off: RGB;
    /** How many are on, 0..1. */
    lit: number;
    haze: RGB;
    mist: number;
}
export type Top = 'flat' | 'step' | 'spire' | 'slant' | 'point' | 'tank';
/** One building, windows and all, standing on `base`. Returns windows that are dark, to be lit later. */
export declare function block(p: Px, base: number, x: number, w: number, h: number, top: Top, l: CityLook, side: number, seed: number): Pt[];
/** A row of them, no two alike. */
export declare function skyline(p: Px, c: Ctx, o: {
    base: number;
    look: CityLook;
    side: number;
    seed: number;
    low: number;
    high: number;
    from?: number;
    till?: number;
    wide?: number;
}): Pt[];
/** The Empire State Building, from its setbacks to its mast. Its crown is at y = base - h * 0.78. */
export declare function empire(p: Px, x: number, base: number, h: number, l: CityLook, side: number): void;
export interface Bridge {
    x0: number;
    x1: number;
    deck: (x: number) => number;
    towers: {
        x: number;
        top: number;
        foot: number;
        w: number;
    }[];
    cols: Tones;
    /** Px between the hangers. */
    every: number;
    /** Fades into this toward the far end. */
    fade?: {
        to: RGB;
        at: (x: number, y: number) => number;
    };
}
/** A suspension bridge: laced towers, cables slung between them, a deck hung from those. */
export declare function suspension(p: Px, b: Bridge): void;
/** How high a bridge's cable hangs at `x` (see `suspension`). */
export declare function cableOf(b: Bridge): (x: number) => number;
/** Lights along a bridge's cables, down its towers and its deck: each beat sends a wave of them out from the towers. */
export declare function bridgeLights(p: Px, m: Music, b: Bridge, cols: readonly RGB[], every?: number): void;
/** A hot air balloon: `r` its radius, (x, y) the middle of it. `fire` 0..1: how far its burner lights it. */
export declare function balloon(p: Px, x: number, y: number, r: number, cols: Tones, fire: number, light: (v: RGB) => RGB, side: number, zig?: boolean): void;
/** A fire of sticks. */
export declare function campfire(p: Px, x: number, y: number, m: Music, s: number): void;
export declare const COATS: RGB[];
export declare const SKINS: RGB[];
export declare const HAIRS: RGB[];
/** Someone far off: `s` px tall, in a coat or a wide skirt. */
export declare function walker(p: Px, x: number, y: number, s: number, coat: RGB, skin: RGB, step: number, skirt: RGB | null): void;
/** Anyone: the `k`th person, walking or standing. */
export declare function folk(p: Px, x: number, y: number, s: number, k: number, step: number, light: (v: RGB) => RGB): void;
export interface Onlooker {
    coat: RGB;
    legs: RGB;
    hair: RGB;
    hat?: RGB;
    fur?: boolean;
    tutu?: RGB;
    pack?: RGB;
}
/** Someone with their back to us, `s` px tall, shifting from foot to foot. */
export declare function onlooker(p: Px, x: number, y: number, s: number, l: Onlooker, sway: number, rim: RGB): void;
