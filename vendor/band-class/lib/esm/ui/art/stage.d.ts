/**
 * Band Class art — a room as layers. The background (sky, city, what's
 * outside a window) is painted in its final colours; the foreground is
 * painted in plain colours and then lit by the room's own lights; things that
 * move are drawn each frame, behind the foreground, on it, or in front of
 * the student. The still layers are painted once and kept.
 *
 * Rooms are composed round a 480×300 core and run on to a larger frame's
 * edges. The page shows a part of the frame and looks around it: what's
 * further off is on layers of its own (`distance`), which slide past slower,
 * and what's close to us (`c.close`) quicker.
 */
import { Crisp, Px, type RGB } from '../pixel';
import { blob, box, ell, flat, limb, paint, poly, ramp, screen, type Light, type Pt, type Shape } from './canvas';
import type { Character } from '../../core/state';
import type { Hearing } from '../tempo';
import { type Ground, type Heaven, type Now } from './heavens';
import type { Finish } from './boards';
import { type Airspace, type Beam, type Depths, type Flyer } from './rays';
import { type FigureLight, type Palette } from './figure';
export declare const CORE_W = 480;
export declare const CORE_H = 300;
/** Where the student stands. */
export declare const STAND: Pt;
export type Time = 'dawn' | 'day' | 'dusk' | 'night';
/** What the music is doing now; everything 0..1 but `t` and `clock`. */
export interface Music {
    on: boolean;
    /** Beats so far (drifting slowly when nothing plays). */
    t: number;
    /** Strong on the beat, gone by half way through it: for lights, speakers and drums, which answer the beat. */
    pulse: number;
    /** As strong, but on its way there before the beat (dance.ts): for whoever and whatever moves in time. 0 with no beat. */
    dip: number;
    /** The number of the beat it's nearest to: whose turn it is to move (for lights, `Math.floor(t)`). */
    near: number;
    /** Beats a dancer takes from side to side: two when the song's fast. */
    pace: 1 | 2;
    bass: number;
    mids: number;
    highs: number;
    /** How intense the song is just now, over a few seconds. */
    energy: number;
    /** Seconds, for things that don't follow the music. */
    clock: number;
    /** Seconds since something in the room was touched (Infinity: never). */
    since: (id: string) => number;
    /**
     * Beats gone by, on and on: unlike `t` it never jumps when a song starts,
     * stops or changes, but soon falls in with the new song's beats. For
     * wheels, water, and whatever travels with the beat.
     */
    roll: number;
    /**
     * How much energy, bass and mids there has been, added up (1 for each
     * second at full strength). Something that speeds up with the song goes
     * `clock * a + ran.energy * b`, never `clock * (a + b * energy)`: that
     * moves everything already travelled each time the energy changes.
     */
    ran: {
        energy: number;
        bass: number;
        mids: number;
    };
}
/** What a room carries from frame to frame, so what travels in it never jumps. */
export interface Flow {
    clock: number | null;
    /** The beat it was at, when there was one. */
    t: number | null;
    roll: number;
    energy: number;
    bass: number;
    mids: number;
}
export declare const newFlow: () => Flow;
/** What's heard, as the room feels it. `poked`: when each thing was last touched (clock seconds). `flow`: what the room carries from its last frame. */
export declare function musicOf(h: Hearing | null, clock: number, poked?: Record<string, number>, flow?: Flow): Music;
/** What someone has changed in a room during their visit. */
export interface Visit {
    /** Things switched from how they were. */
    flipped: Record<string, boolean>;
    poked: Record<string, number>;
    flow: Flow;
    time: Time | null;
    /** Counts changes that need the room painted again. */
    rev: number;
}
export declare const newVisit: () => Visit;
export declare const TIMES: Time[];
/** Something that answers a touch. `sky`: moves the time on; `flip`: stays changed; `poke`: just moves. */
export interface Touchable {
    id: string;
    kind: 'sky' | 'flip' | 'poke';
    x: number;
    y: number;
    w: number;
    h: number;
    /** It's out in the distance, on the layer being painted when it was added: it moves with that. */
    far?: boolean;
}
/** Touch something: what it does to the visit. */
export declare function touch(v: Visit, z: Touchable, time: Time, clock: number): void;
export interface Frame {
    w: number;
    h: number;
    ox: number;
    oy: number;
    /** How far there is to look, to either side (none, if not said). */
    reach?: number;
    /** How far there is to look up: it's that much taller than the picture, over the top of it (none, if not said). */
    rise?: number;
}
/** An object put in a room by hand: which (a prop's id, in the catalog), and where its foot is; the top middle of what hangs on a wall. */
export interface Thing {
    id: string;
    x: number;
    y: number;
    /** What skis and snowboards look like (boards.ts). */
    finish?: Finish;
}
/** One that's been put there: its picture, once it's lit; what moves on it; and where its foot is, for who's in front of whom. */
export interface Placed {
    foot: number;
    px: Px;
    live: ((p: Px, m: Music) => void)[];
    emit: ((p: Px) => void)[];
}
export interface Ctx {
    time: Time;
    pal: Palette;
    seed: number;
    L: number;
    R: number;
    T: number;
    B: number;
    bg: Px;
    fg: Px;
    /** What stands about the student (props, their gear): lit like the foreground, but over what moves there. */
    near: Px;
    /** Lights on the foreground (core coordinates). */
    lights: Light[];
    ambient: RGB;
    /** Painted on the foreground after it's lit (screens, bulbs, flames). */
    emit: ((p: Px) => void)[];
    emitNear: ((p: Px) => void)[];
    liveBg: ((p: Px, m: Music) => void)[];
    /** Those of `liveBg` that nearer layers hide (see `within`). */
    inside: Set<(p: Px, m: Music) => void>;
    live: ((p: Px, m: Music) => void)[];
    front: ((p: Px, m: Music) => void)[];
    /** What's been put there by hand, among whoever's there. */
    placed: Placed[];
    figure: FigureLight;
    /** Is a thing that can be switched on? `usual`: how it is before anyone touches it. */
    is: (id: string, usual?: boolean) => boolean;
    touch: Touchable[];
    /** What's hidden in it: things to touch one after another (see `secret`). */
    secrets: (readonly string[])[];
    /** Free floor and wall, for props (where they stand; the top middle of what hangs). */
    floor: Pt[];
    wall: Pt[];
    /** Where what goes with their instrument stands. */
    gear: Pt;
    /** How big people and what they bring are here: `sizeIn(kit)`, for a room that has one (see the catalog). */
    size: number;
    /** Out in the weather, or seeing it through windows. */
    outdoors: boolean;
    /** No daylight reaches this room. */
    dark: boolean;
    /** The sun and moon stay where `sky` paints them, and throw no shadows (the camp, which has its own way of drawing). */
    fixed: boolean;
    /** Its sky, for the sun and moon to cross. */
    heaven: Heaven | null;
    /** What's in the air, drawn live, for the sun to be behind. */
    flyers: ((m: Music) => Flyer[])[];
    /** Its ground, for shadows to fall on. */
    ground: Ground | null;
    /** Indoors, the floor and what's on it: no shadows fall there, but beams come in at the windows. */
    floorboards: Ground | null;
    /** How far off everything indoors is, once a beam has asked. */
    depths: Depths | null;
    /** The sun or moon in the frame being drawn. */
    now: Now;
    /** Close to us, in front of everybody: it slides past quicker than the ground. It's lit darker. Keep to the first or last 110 px inside `edge`, and low. */
    close: Px;
    /** Just outside the picture's left and right edges on the close layer, when looking as far as there is. */
    edge: {
        l: number;
        r: number;
    };
    /** The background's layers so far, furthest first (see `distance`). */
    layers: {
        rate: number;
        snap: Uint32Array;
        live: number;
        touch: number;
    }[];
    /** How the rest of the background moves, once the room is painted. */
    rate: number;
    /** How far there is to look, either way (px). */
    reach: number;
    /** How far up there is to look (px): what's painted starts that much over the picture. */
    rise: number;
    /** Something that stands on the ground, painted finer than the rest (see `sharpen`). */
    sharp: Px | null;
    /** Indoors: how far (px) what's outside is painted past the edges of the windows, so it can slide behind them. */
    beyond: number;
    /** The part of the room in the picture, for what's drawn live all the way across it: `x` from `from` to `to`. */
    from: number;
    to: number;
    /** How far what's being drawn has slid by, for our looking along (px). */
    past: number;
}
export type RoomArt = (c: Ctx) => void;
export interface Room {
    c: Ctx;
    /** What's behind the foreground, furthest first; how fast each goes by; which `distance()` ended it (the sky: -1). */
    layers: {
        px: Px;
        rate: number;
        cut: number;
    }[];
    /** The light on the student, by where the sun is. */
    rims: Map<number, FigureLight>;
    /** What's in the light's way, once it's been asked; and its rays as last worked out. */
    air: Airspace | null;
    rays: {
        key: string;
        pieces: Piece[];
    };
    /** Its sharp layer, in the px of the rest of it, for a frame that's all one picture. */
    blunt?: Px;
}
/**
 * A layer that stands on the ground and is painted SHARP times as finely as the
 * rest: from (x, y) of the room, `w`×`h` of its px. What's drawn on it goes by its
 * own px, SHARP to each of the room's, from the same corner of the core. It's lit
 * by whoever paints it. What moves there is drawn with `sharply` (pixel.ts).
 */
export declare function sharpen(c: Ctx, x: number, y: number, w: number, h: number): Px;
/** The ground is painted (from `y0` down, its lines meeting at `hz`): what's painted on the foreground after this stands on it. */
export declare function laid(c: Ctx, hz: number, y0: number | ((x: number) => number)): void;
export declare const CORE: Frame;
/** The room's own time of day: what the visitor last set, else the student's. */
export declare function timeOf(c: Character, visit?: Visit): Time;
/**
 * How many times of day have gone by, `top` px down something that scrolls
 * `max` px: one every STEP, or sooner on a short page, so that reading any
 * page through is at least a whole day and night.
 */
export declare function hoursScrolled(top: number, max: number): number;
/** The light `steps` times of day on from `start`: it holds a while, then fades (`k`, 0..1) into the next. */
export declare function lightAt(start: Time, steps: number): {
    from: Time;
    to: Time;
    k: number;
};
/** Fade `p` into `q` (same size) by `k`, in place. */
export declare function fade(p: Px, q: Px, k: number): Px;
/**
 * Something hidden: it happens when these are touched one after another, in
 * this order, all of them `within` so many seconds. Gives the seconds since
 * the last of them was (Infinity: it hasn't happened), like `m.since` does.
 */
export declare function secret(c: Ctx, ids: readonly string[], within?: number): (m: Music) => number;
/** Paint a room's still layers. `dress` adds the student's props, weather and lighting before the light is worked out. */
export declare function buildRoom(art: RoomArt, time: Time, pal: Palette, seed: number, f?: Frame, visit?: Visit, dress?: (c: Ctx) => void): Room;
/** `src` onto `p`, each where its own `ox`, `oy` say it is. */
export declare function over(p: Px, src: Px): void;
/** Note which rows of a finished layer are clear (0) and which are solid (2), so they're quick to lay down. */
export declare function byRows(p: Px): Px;
/** What a page shows of a room: this much of it, with the core at `ox`, `oy` when looking straight ahead, and looking `pan` px to the right. */
export interface View extends Frame {
    pan: number;
    /** How far up we look (px), in a room with a `rise`. */
    lift?: number;
    /** How many places there are to put what glides for each pixel, each way: as many as the screen shows it with (`Crisp`). */
    fine?: number;
}
/**
 * Everything painted on the background since the last call (or since the sky)
 * is this far away: it goes by at `rate` (0.02, the sky; 1, the ground) as we
 * look around, with what was pushed onto `liveBg` meanwhile. What's painted
 * after it is nearer. The last layer needs no call: it goes by at `c.rate`.
 */
export declare function distance(c: Ctx, rate: number): void;
/**
 * Something that moves on the layer of the background being painted, and is
 * hidden by whatever nearer layers have in front of it: an aurora behind a
 * mountain, lights on a building behind trees. (What's only pushed onto
 * `liveBg` is drawn over all of the background, which does for what's in
 * front of it anyway.)
 */
export declare function within(c: Ctx, draw: (p: Px, m: Music) => void): void;
/**
 * Paint something `dx` px along from where it's drawn: all of it, its lights,
 * what moves, and where it's touched. For spreading a room out. (Things in
 * `draw` that run the whole width of the room belong outside it.)
 */
export declare function moved(c: Ctx, dx: number, draw: () => void): void;
/** Grass and the like: what `draw` paints on the ground is part of it, for shadows to fall on, not something standing there. */
export declare function growing(c: Ctx, draw: () => void): void;
/** Something that's drawn live stands on the ground too, its foot at `foot`: throw this shape's shadow. */
export declare function stands(c: Ctx, s: Shape, foot: number): void;
/** Paint something, with its foot at (x, y), as big as people are in this room: what it's made of, its lights, what moves and where it's touched. */
export declare function asBigAs(c: Ctx, x: number, y: number, draw: () => void): void;
export interface Who {
    character: Character;
    pal: Palette;
    look?: -1 | 0 | 1;
    /** Where they stand, along from their usual place; and how far behind it. */
    along?: number;
    back?: number;
    /** Not whose page it is, but there too: a touch of the student isn't of them. */
    other?: boolean;
    /** Walking there: which way, and where they are in their stride. */
    walk?: -1 | 0 | 1;
    stride?: number;
}
/**
 * One frame of a room. `hours`: how far round the day it is (0 dawn, 1 day,
 * 2 dusk, 3 night), for the sun, the moon and shadows; its own time of day if
 * not said. `view`: the part of it to show; all of it if not said. `hold`: the
 * sun's rays may stay as they are, if there are any.
 */
export declare function drawRoom(room: Room, who: Who | Who[] | null, m: Music, hours?: number, view?: View, hold?: boolean): Px;
/**
 * A piece of a frame, for a page to lay over the others itself. (x, y): where
 * its top-left is in the room; `slide`: how much of our looking along it goes
 * by; `z`: what's in front of what.
 */
export interface Piece {
    slot: string;
    z: number;
    x: number;
    y: number;
    slide: number;
    px: Px;
    /** It's this many times finer than the rest: so many of its pixels to one of theirs (1, if not said). */
    k?: number;
    /** Its right edge slides by this much, and its left by `slide`: it's drawn out between two things that go by at different speeds. */
    to?: number;
}
/** The pieces that never move of themselves: each layer, the ground, what's close. */
export declare function stillPieces({ c, layers }: Room): Piece[];
/** That, to show in place of the sharp one where the screen's too coarse for it (stack.ts). */
export declare function bluntPiece(room: Room): Piece | null;
/** How far past the picture's edges what moves is painted, so that there's some to spare while the next frame is on its way (px). */
export declare const SPARE = 40;
/** A slot whose picture hasn't been painted again: what it had stays. */
export type Kept = {
    slot: string;
    kept: true;
};
/**
 * What's remembered of a room from frame to frame: its pictures, used again,
 * and how long each moving thing takes to draw. Whatever takes long gets a
 * picture of its own, painted less often than the rest, so that a bank of fog
 * never holds up the dancing. What's long depends on the device: it's timed.
 */
export declare class Pace {
    private readonly clock;
    private readonly most;
    readonly pictures: Map<string, Px>;
    private spent;
    private slow;
    /** What draws things that glide: it's never put off, however long it takes, or they'd go in jerks. */
    private readonly always;
    readonly crisps: Map<string, Crisp>;
    /** Which slow thing's turn it is in this frame. */
    private next;
    private frames;
    /** `most`: longer than this to draw (ms) is long. */
    constructor(clock?: () => number, most?: number);
    begin(): void;
    picture(slot: string, w: number, h: number): Px;
    isSlow: (id: string) => boolean;
    never(id: string): void;
    /** Whether a slow thing's turn has come: it has waited long enough for what it costs, and no other has gone this frame; or we've looked too far along for what there is of it. */
    due(id: string, pan: number, lift?: number): boolean;
    time(id: string, pan: number, draw: () => void, lift?: number): void;
}
/**
 * What moves in a frame, in see-through pieces to lay between the still ones.
 * Every slot there is comes back each time, if only to say it's `kept`; one
 * that doesn't is gone. `close`: whether the close layer is being shown (what's
 * in the air has to go in front of it). `shadows`: whether what's out of doors throws any.
 */
export declare function livePieces(room: Room, who: Who | Who[] | null, m: Music, hours: number, v: View, pace: Pace, close?: boolean, shadows?: boolean): (Piece | Kept)[];
/** The shadows of what stands still, by themselves: they only change with the hour. Null where there are none. */
export declare function shadePiece({ c }: Room): Piece | null;
/** The sun or moon in its sky, by itself: it only changes with the hour. */
export declare function sunPiece({ c, layers }: Room, hours: number): Piece | null;
/** How strongly rays show just now, 0..1: the haze drifts, and the middle of the song stirs it. */
export declare const glimmer: (m: Music) => number;
/** See-through `src` onto `p`, as much of it as `a`. */
export declare function through(p: Px, src: Px, a: number): void;
/** How far past the picture's edges rays are painted (px). */
export declare const RAY_SPARE = 64;
/** They're worked out again each time we've looked this much further along (px), and as often round the day as this. */
export declare const RAY_PAN = 6;
/** Which rays there are to see from here just now: the same for the same. */
export declare const raysKey: ({ c }: Room, hours: number, v: View, m: Music) => string;
/** Find what's in the light's way in a room, if any gets there: it takes a while, once. (Under the sea, and in a cave, it's another matter; indoors, what comes in at the window has beams of its own.) */
export declare function airOf(room: Room): Airspace | null;
/** For one who only works out rays: let go of a room's pictures, once it's known what's in the light's way. False if there are never any rays in it. */
export declare function onlyAir(room: Room): boolean;
/**
 * The sun's rays, in see-through pieces: one before each layer of the
 * background, for the air between it and the next, and one on the ground and
 * what stands there. They change with the hour, and as things pass in front of
 * the sun when we look along.
 */
export declare function rayPieces(room: Room, hours: number, v: View, m: Music): Piece[];
/** Where a room's sun or moon is at an hour. */
export declare const nowOf: ({ c }: Room, hours: number) => Now;
export declare const mod: (a: number, n: number) => number;
export declare const INK: RGB;
/**
 * Something that comes through by itself `every` so many seconds, or when `id`
 * is touched: seconds into its pass, or Infinity when it isn't there. One that
 * would already be half way when the touched one has gone waits its next turn.
 */
export declare function passing(m: Music, id: string, every: number, lasts: number, offset?: number): number;
export declare function shadow(p: Px, x: number, y: number, r: number, a?: number): void;
/**
 * The shadow something throws along the ground: its pixels, laid over from
 * its foot at `y`. Every px of height falls `dx` across and `dy` down.
 */
export declare function cast(p: Px, pts: Iterable<Pt>, y: number, dx: number, dy: number, a?: number): void;
/** What can be touched in a room, looking `pan` px along and `lift` up, each where it is against the ground: the sun or moon is where it was last drawn. */
export declare function touchable({ c }: Room, pan?: number, lift?: number): Touchable[];
/** From `shown` hours toward `target`, the short way round the day, `dt` seconds on. */
export declare function easeHours(shown: number, target: number, dt: number): number;
/** How the light from the window leans now, on this side of it: `most` at sunrise, across to -`most` at sunset. */
export declare const leaning: (c: Ctx, most: number) => number;
/**
 * A sunbeam (or a moonbeam) in at a window, for a room to draw live: `at` says
 * where it goes just now. It goes behind furniture and onto it, the window's
 * bars and curtains (`curtain`: their id) are in its way, and it's gone when the
 * sun is behind something outside.
 */
export declare function sunbeam(c: Ctx, at: () => Omit<Beam, 'drawn'>, col: RGB, o?: {
    curtain?: string;
    moon?: number;
}): (p: Px, a: number) => void;
/** The sun's (or moon's) track on water, for `ripples`: strongest when it's low. */
export declare const glint: (c: Ctx, col: RGB) => {
    x: number;
    col: RGB;
    a: number;
};
/** A floor in perspective: `f(u, v)` gives the colour at a point on it. */
export declare function floor3d(c: Ctx, p: Px, y0: number, vanish: number, f: (u: number, v: number, x: number, y: number) => RGB): void;
/** Boards running away from the viewer. */
export declare function boards(c: Ctx, y0: number, vanish: number, base: RGB, width?: number): void;
export declare function bricks(p: Px, x: number, y: number, w: number, h: number, base: RGB, bw?: number, bh?: number): void;
/** A sagging wire with bulbs; returns where the bulbs are. */
export declare function wire(p: Px, a: Pt, b: Pt, sag: number, every: number): Pt[];
/** A leafy plant in a pot. */
export declare function plant(p: Px, x: number, y: number, size: number, pot: RGB, leaf?: RGB, seed?: number): void;
export interface ExtraLook {
    skin?: string;
    hair?: string;
    top: string;
    bottom?: string;
    arms?: 'up' | 'one' | 'down' | 'fold' | 'mop' | 'glass';
    hairStyle?: 'short' | 'long' | 'bun' | 'cap';
    /** Drawn as a dark shape with a lit edge. */
    shade?: {
        ambient: RGB;
        rim: RGB;
        a: number;
        side: -1 | 1;
    };
}
/** Someone in the background, about 44 px tall (`big` times that), dancing at `amp` (kept pose by pose, like the students). */
export declare function extra(p: Px, x: number, y: number, l: ExtraLook, t: number, amp: number, pace?: 1 | 2, big?: number): void;
/** Dust or sparks drifting in a box. */
export declare function motes(p: Px, x: number, y: number, w: number, h: number, n: number, clock: number, col: RGB, a: number, rise?: number): void;
export declare const glowAt: (p: Px, x: number, y: number, rx: number, ry: number, col: RGB, a: number) => void;
export { blob, box, ell, flat, limb, paint, poly, ramp, screen };
export type { Pt };
