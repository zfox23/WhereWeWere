/**
 * Band Class — a student's colours, from their top album's art: the most
 * common distinct colours of the thumbnail (outfit, trim, accent). Without
 * art, colours chosen from the id.
 */
import { hex, type RGB } from './pixel';
import type { Palette } from './art/figure';
/** Colours from the id, for a student without album art. */
export declare function fallbackPalette(id: string): Palette;
/** The palette from an image's RGBA pixels (pure, for tests). */
export declare function paletteFromPixels(data: Uint8ClampedArray | number[], id: string): Palette;
/** What the classroom's posters and books are coloured with: the class's own colours, once there are enough of them. */
export declare function accentsOf(palettes: readonly Palette[]): RGB[];
/** The palette of album art at `url` (cached), or the id's colours if it can't load. */
export declare function paletteFromArt(url: string | null, id: string): Promise<Palette>;
export { hex };
