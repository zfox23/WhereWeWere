/** Band Class wallpapers — a room as it was arranged (../arrange.ts), and how it fills a screen. */
import { hashString } from '../../core/state';
import { TIMES } from '../art/stage';
import { WALL_H, WALL_W, wallOutlook } from '../arrange';
import { publicRoom } from '../publicRoom';
import { fallbackPalette } from '../palette';
/** Where scene.js leaves it for wallpaper.js. */
export const SCENE = '__BAND_WALLPAPER__';
/**
 * How a screen is filled: as high as the `wall` (WALL_H, for most rooms) in art px, or a few more, at a whole
 * number of the screen's own px for each. A wider screen shows more of the
 * room at the sides, a narrower one less. `w`, `h`: CSS px.
 */
export function wallFit(w, h, dpr, [ox, oy], wall = { w: WALL_W, h: WALL_H }) {
    const k = Math.max(1, Math.floor((h * dpr) / wall.h + 0.01));
    const [cols, rows] = [Math.ceil((w * dpr) / k - 0.01), Math.ceil((h * dpr) / k - 0.01)];
    return { scale: k / dpr, out: wallOutlook(cols, rows, [ox + Math.floor((cols - wall.w) / 2), oy + Math.floor((rows - wall.h) / 2)]) };
}
export const settingOf = (s, out, flipped = s.flipped) => ({
    kind: 'room', character: publicRoom(s.kit), pal: fallbackPalette(s.kit), seed: hashString(s.kit) % 97, world: out.world, flipped: { ...flipped }, things: s.things, cast: s.cast.map(({ key, character, pal }) => ({ key, character, pal })),
});
/** By the clock here: when each time of day is at its fullest, and begins to turn into the next (hours, then as ../art counts them). */
const DAY = [[-3, -1], [4.5, -0.75], [6, 0], [7, 0.25], [9, 1], [16, 1.25], [18, 2], [19, 2.25], [21, 3], [28.5, 3.25]];
export function hoursAt(d) {
    const h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
    const i = DAY.findIndex(([to], k) => k > 0 && h < to);
    const [[h0, a], [h1, b]] = [DAY[i - 1], DAY[i]];
    return (a + ((b - a) * (h - h0)) / (h1 - h0) + TIMES.length) % TIMES.length;
}
