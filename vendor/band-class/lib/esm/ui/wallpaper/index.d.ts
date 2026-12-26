/**
 * Band Class wallpapers — where one starts, in Wallpaper Engine (or any
 * browser: it's only quiet there). The app that saves them builds this into a
 * single script (BandUiHost.wallpaper), since it's opened off a disk, where
 * pages can't load modules, fetch files, or start a worker from one: `worker`
 * makes one from inside the script.
 *
 * https://docs.wallpaperengine.io/en/web/overview.html
 */
import { DesktopEar } from './ear';
import { type Wishes } from './Wallpaper';
type Asked = Record<string, {
    value: unknown;
} | undefined>;
/** What's been set in Wallpaper Engine (export.ts says what there is); only what has changed is told. */
export declare function heed(p: Asked, ear: DesktopEar, wishes: Wishes): Wishes;
export declare function startWallpaper(worker: () => Worker, host?: HTMLElement): void;
export {};
