/**
 * Band Class art — a theme park that isn't anywhere: five roller coasters from
 * five parks on one skyline, each from photographs of the real one. From the
 * back: Kingda Ka's green top hat; Twisted Colossus, blue and green racing
 * through white timber; Takabisha, black, its drop curling back under itself;
 * Wildcat's Revenge, crimson on tan timber, and its underflip; and Mystic
 * Timbers in the trees. The trains keep their own time (rails.ts); it's the
 * lights along the tracks that play the music, and the riders who feel it.
 */
import { type Ride, type Run } from './rails';
import { type Ctx } from './stage';
export interface Coaster extends Ride {
    name: string;
    run: Run;
    /** How many trains are out, and px between their cars. */
    trains: number;
    cars: number;
    /** Which way up it is `s` px along: 1, or -1 where it runs to the left; between and beyond, rolling over. */
    up: (s: number) => number;
    /** Stretches that can't be seen: under the timber, in the station. */
    hidden: readonly [number, number][];
}
/** Kingda Ka, Six Flags Great Adventure: 0 to 128 mph, 456 feet straight up, a quarter turn over the top and straight down again. */
export declare const kingdaKa: Coaster;
export declare const colossusBlue: Coaster;
export declare const colossusGreen: Coaster;
/** Takabisha, Fuji-Q Highland: launched into its loops, then straight up a tower and down a drop of 121 degrees. */
export declare const takabisha: Coaster;
/** Wildcat's Revenge, Hersheypark: crimson rails on the old Wildcat's timber, and the first underflip there ever was. */
export declare const wildcat: Coaster;
/** Mystic Timbers, Kings Island: out into the trees, never far off the ground, never slowing down. */
export declare const mystic: Coaster;
export declare const COASTERS: Coaster[];
export declare function themepark(c: Ctx): void;
