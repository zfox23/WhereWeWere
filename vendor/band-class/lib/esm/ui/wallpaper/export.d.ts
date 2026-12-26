/**
 * Band Class wallpapers — a room, as a project for Wallpaper Engine: one
 * folder with a page in it (a "web wallpaper"), which works with nothing else
 * and never asks for anything online. There's nothing in it of whoever's in
 * the room but what they look like.
 */
import { type Pt, type Thing } from '../art/stage';
import type { Palette } from '../art/figure';
import type { Character } from '../../core/state';
import { type Shot } from '../shot';
import { settingOf, type WallpaperScene } from './scene';
export interface WallpaperFile {
    path: string;
    bytes: Uint8Array<ArrayBuffer>;
}
export declare function wallpaperScene(o: {
    title: string;
    kit: string;
    hour: number;
    cycles?: number;
    flipped: Record<string, boolean>;
    frame: Pt;
    things: readonly Thing[];
    cast: readonly {
        character: Character;
        pal: Palette;
        at: Pt | null;
    }[];
}): WallpaperScene;
/** What Wallpaper Engine reads. Its settings are heeded in index.tsx. */
export declare function projectOf(s: WallpaperScene): {
    contentrating: string;
    description: string;
    file: string;
    general: {
        properties: {
            schemecolor: {
                order: number;
                text: string;
                type: string;
                value: string;
            };
        };
        supportsaudioprocessing: boolean;
    };
    preview: string;
    tags: string[];
    title: string;
    type: string;
    visibility: string;
};
export declare const folderOf: (s: WallpaperScene) => string;
/** `pictures`: the folder of them beside it, if there is one (film.ts). */
export declare function wallpaperFiles(s: WallpaperScene, code: Uint8Array<ArrayBuffer>, preview: Uint8Array<ArrayBuffer>, pictures?: string): WallpaperFile[];
/** The room in full swing, as the wallpaper will be. */
export declare function previewShot(s: WallpaperScene): {
    setting: ReturnType<typeof settingOf>;
    shot: Shot;
};
/** A picture for Wallpaper Engine's list, which shows them square: the middle of it, at twice its size. */
export declare function wallpaperPreview(s: WallpaperScene): Promise<Uint8Array<ArrayBuffer>>;
