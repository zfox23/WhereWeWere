/**
 * The code of a Band Class room saved as a wallpaper: one script, opened off a
 * disk by Wallpaper Engine, with its worker inside it (a page off a disk can't
 * start one from a file). Built by client/vite.wallpaper.config.ts; what's in
 * the wallpaper is decided in the Band Class repo (src/ui/wallpaper).
 */

import RoomWorker from '../../../../vendor/band-class/lib/esm/ui/room.worker.js?worker&inline';
import { startWallpaper } from 'band-class/wallpaper';

startWallpaper(() => new RoomWorker());
