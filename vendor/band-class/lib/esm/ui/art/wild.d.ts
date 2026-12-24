/** Band Class art — out of town: a river in autumn, a ridge under the Milky Way, pink fields below Fuji, falls in Iceland, olive hills, old stones in the clouds, a cave of blue ice. */
import { Px, type RGB } from '../pixel';
import { type Ctx, type Music } from './stage';
interface Patch {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    /** The part of the room in the picture (`c.from`, `c.to`). */
    from: number;
    to: number;
    n: number;
    seed: number;
    col: RGB;
    a?: number;
    at?: (x: number, y: number) => boolean;
    /** Only where this room's ground is bare. */
    on?: Ctx;
}
/** Glints on small waves, on leaves, on glass a long way off: the highs, each coming and going at its own pace, wider the nearer it is. */
export declare function glitter(p: Px, m: Music, o: Patch): void;
/** Long low swells coming in, crest and trough: the bass lifts them. */
export declare function swells(p: Px, m: Music, o: {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    rows: number;
    from: number;
    to: number;
    crest: RGB;
    trough: RGB;
    seed: number;
    a?: number;
    at?: (x: number, y: number) => boolean;
}): void;
/** Grass that the wind gets into: the middle of the song leans it over and back, a bank of it at a time. `foot(x)`: where the ground is; it grows `deep` px on down from there. */
export declare function blades(p: Px, m: Music, o: {
    x0: number;
    x1: number;
    foot: (x: number) => number;
    deep: number;
    n: number;
    tall: number;
    cols: readonly RGB[];
    seed: number;
    from: number;
    to: number;
    not?: (x: number, y: number) => boolean;
    on?: Ctx;
}): void;
/** A height along x, worked out once for each px from `L` to `R`: for asking of every pixel of every frame. */
export declare function known(L: number, R: number, f: (x: number) => number): (x: number) => number;
/** Cloud shadow, or sun, going over the land in great slow patches, as strong as `v`. */
export declare function passingOver(p: Px, m: Music, o: {
    y0: number;
    y1: number;
    x0?: number;
    x1?: number;
    from: number;
    to: number;
    seed: number;
    col: RGB;
    v: number;
    a?: number;
    size?: number;
    at: (x: number, y: number) => boolean;
}): void;
/** Seeds, midges, grit with the sun on it: specks on the air, that show with the highs. */
export declare function chaff(p: Px, m: Music, o: Patch): void;
/** Grit on the ground, that a heavy bass has off it between the beats. */
export declare function grit(p: Px, m: Music, o: Patch): void;
export declare function forest(c: Ctx): void;
export declare function observatory(c: Ctx): void;
export declare function garden(c: Ctx): void;
export declare function icefalls(c: Ctx): void;
export declare function hills(c: Ctx): void;
export declare function ruins(c: Ctx): void;
export declare function icecave(c: Ctx): void;
export {};
