/**
 * Covers for albums that haven't one (yet): twelve designs, each in any of
 * twelve sets of colours. An album always gets the same one, on every page
 * and in every browser: its name says which design, which colours, and the
 * small things that vary within a design.
 *
 * Small SVGs, made as they're asked for. This file stands alone, so that an
 * app can use it without the rest (`band-class/covers`).
 */
/** Ground, a second ground, two colours to draw in, and the darkest (or lightest) for lines. */
export type CoverColours = readonly [ground: string, deep: string, one: string, two: string, line: string];
export declare const COVER_COLOURS: readonly CoverColours[];
type Draw = (c: CoverColours, r: () => number) => string;
export declare const COVER_DESIGNS: Record<string, Draw>;
export interface CoverPick {
    design: string;
    /** Into COVER_COLOURS. */
    colours: number;
    seed: number;
}
/** Which cover is an album's. (By its name alone: that's all every page knows of it.) */
export declare function coverOf(album: string): CoverPick;
/** A cover, as an SVG: any design in any colours. */
export declare function drawCover({ design, colours, seed }: CoverPick): string;
/** The address of an album's default cover, for an <img>. A song without an album goes by its own name. */
export declare function defaultCover(album: string | null | undefined, song?: string): string;
export {};
