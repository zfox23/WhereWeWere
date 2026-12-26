/** Band Class wallpapers — a room as it was arranged (../arrange.ts), and how it fills a screen. */
import { type Character } from '../../core/state';
import { type Pt, type Thing } from '../art/stage';
import type { Palette } from '../art/figure';
import type { Outlook } from '../look';
import type { Setting } from '../shot';
export interface WallpaperScene {
    v: 1;
    title: string;
    kit: string;
    /** 0 dawn, 1 day, 2 dusk, 3 night; and between them. */
    hour: number;
    /** Whole days that go by in an hour, from there (0: none). */
    cycles: number;
    /** Lamps and the like that aren't as they usually are. */
    flipped: Record<string, boolean>;
    frame: Pt;
    things: Thing[];
    /** Who's there, by names of no meaning; `at`: where, for whoever isn't with the others in the middle. */
    cast: {
        key: string;
        character: Character;
        pal: Palette;
        at: Pt | null;
    }[];
}
/** Where scene.js leaves it for wallpaper.js. */
export declare const SCENE = "__BAND_WALLPAPER__";
/**
 * How a screen is filled: as high as the `wall` (WALL_H, for most rooms) in art px, or a few more, at a whole
 * number of the screen's own px for each. A wider screen shows more of the
 * room at the sides, a narrower one less. `w`, `h`: CSS px.
 */
export declare function wallFit(w: number, h: number, dpr: number, [ox, oy]: Pt, wall?: {
    w: number;
    h: number;
}): {
    scale: number;
    out: Outlook;
};
export declare const settingOf: (s: WallpaperScene, out: Outlook, flipped?: Record<string, boolean>) => Setting;
export declare function hoursAt(d: Date): number;
