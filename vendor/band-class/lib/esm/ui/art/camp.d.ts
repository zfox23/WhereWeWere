/**
 * Band Class art — Band Camp: a lakeside camp four rooms wide, painted to
 * match where people can walk (core/camp/ground.ts). Cabins at one end, the
 * woods at the other; between them a campfire, canoes on the shore, a jetty,
 * a picnic table and a little stage under bulbs.
 *
 * The still parts are painted once for the hour; each frame shows the part
 * of it in view, with whoever is there drawn in among the things that stand
 * on the ground, nearest last. What's far off hardly moves as one looks along
 * the camp: the sky, the hills and the far shore are layers of their own, and
 * the lake goes by faster the nearer it is. The clouds, and what else comes and goes over
 * the camp, are in campsights.ts.
 */
import type { Character } from '../../core/state';
import type { Sight } from '../../core/camp/sights';
import type { Where } from '../../core/camp/wander';
import { Px, type RGB } from '../pixel';
import { type Palette } from './figure';
import { type SightCtx } from './campsights';
import { type Airspace } from './rays';
import { type Piece, type Ctx, type Music, type Time, type Touchable, type Visit } from './stage';
/** Something standing on the ground: whoever is nearer is drawn over it. */
interface Thing {
    /** Where it meets the ground. */
    y: number;
    /** Its middle and half its width, to skip it out of view. */
    x: number;
    r: number;
    draw: (p: Px, m: Music) => void;
}
export interface Camp {
    time: Time;
    /** The sky added over the picture, in art pixels. */
    top: number;
    ctx: Ctx;
    things: Thing[];
    touch: Touchable[];
    /** The sky, the hills and the far shore's trees, furthest first. */
    far: {
        slot: string;
        px: Px;
        rate: number;
    }[];
    look: Look;
    sights: SightCtx;
    /** What's in the light's way, once it's been asked, and the sun's rays as last worked out. */
    air: Airspace | null;
    rays: Rays | null;
}
/** The rays, for a view: a picture for what's in front of each layer of `far`, and one for the lake, the ground and what's on it. */
interface Rays {
    key: string;
    w: number;
    far: {
        px: Px;
        left: number;
    }[];
    ground: Px;
}
/** Where one's looking from: the middle of the view, along the camp, and how wide it is. */
export interface Look {
    mid: number;
    w: number;
}
/** The little waves at the water's edge. */
export declare const FOAM: RGB;
export declare function buildCamp(time: Time, h: number, visit?: Visit): Camp;
export interface Camper {
    key: string;
    character: Character;
    palette: Palette;
    where: Where;
    /** What they're dancing to. */
    music: Music;
    /** Which way they're looking, standing. */
    look?: -1 | 0 | 1;
    /** It's their song. */
    playing?: boolean;
}
interface Extras {
    hovered?: string | null;
    mine?: string | null;
    sights?: readonly Sight[];
    /** The sun's rays may stay as they were, if there are any: they've only just been worked out. */
    hold?: boolean;
    /** Where one's looking from, when more is drawn than is in view. */
    look?: Look;
}
/**
 * One frame of the camp: `w` art px of it from `x0`. `m`: what's heard, for
 * the place itself; each camper dances to their own gathering's.
 */
export declare function drawCamp(camp: Camp, w: number, x0: number, campers: Camper[], m: Music, o?: Extras): Px;
/** What never moves of itself, in pieces to be slid along (stage.ts, `Piece`). */
export declare const farPieces: (camp: Camp, w: number) => Piece[];
/** What moves: the sky's, and all that's near, each on a see-through picture with `spare` px at its sides. */
export declare function campPieces(camp: Camp, w: number, x0: number, spare: number, campers: Camper[], m: Music, o: Extras): Piece[];
/** What can be touched, where it is from here. */
export declare const campTouch: (camp: Camp) => Touchable[];
export {};
