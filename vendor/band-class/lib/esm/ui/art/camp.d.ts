/**
 * Band Class art — Band Camp: a lakeside camp four rooms wide, painted to
 * match where people can walk (core/camp/ground.ts). Cabins at one end, the
 * woods at the other; between them a campfire, canoes on the shore, a jetty,
 * a picnic table and a little stage under bulbs.
 *
 * The still parts are painted once for the hour; each frame shows the part
 * of it in view, with whoever is there drawn in among the things that stand
 * on the ground, nearest last. The clouds, and what else comes and goes over
 * the camp, are in campsights.ts.
 */
import type { Character } from '../../core/state';
import type { Sight } from '../../core/camp/sights';
import type { Where } from '../../core/camp/wander';
import { Px } from '../pixel';
import { type Palette } from './figure';
import { type SightCtx } from './campsights';
import { type Ctx, type Music, type Time, type Touchable, type Visit } from './stage';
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
    /** Down each column, where the sky stops and the hills begin. */
    ridge: Int16Array;
    sights: SightCtx;
}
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
/**
 * One frame of the camp: `w` art px of it from `x0`. `m`: what's heard, for
 * the place itself; each camper dances to their own gathering's.
 */
export declare function drawCamp(camp: Camp, w: number, x0: number, campers: Camper[], m: Music, o?: {
    hovered?: string | null;
    mine?: string | null;
    sights?: readonly Sight[];
}): Px;
export {};
