/**
 * Band Class wallpapers — a room by itself, all over the screen, painted as it
 * is on the pages (Picture.tsx) and moving to whatever the desktop's playing.
 * What's in it can be touched there too.
 */
import type { DesktopEar } from './ear';
import { type WallpaperScene } from './scene';
/** What's been asked for in Wallpaper Engine's own settings. */
export interface Wishes {
    /** The hour to show: as it was arranged, as it is here, or always this one. */
    time: 'arranged' | 'clock' | number;
    /** Whole days that go by in an hour, beginning at that hour (but by the clock, it's the hour it is). */
    cycles: number;
}
export declare function Wallpaper({ scene, ear, wishes }: {
    scene: WallpaperScene;
    ear: Pick<DesktopEar, 'now'>;
    wishes: Wishes;
}): import("react").JSX.Element;
