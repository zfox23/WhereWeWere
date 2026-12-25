/**
 * Band Class art — the band room, with everyone in it, at the hour it really
 * is where the viewer is. What it's about is the chalkboard; either side of
 * that a doorway goes somewhere else: out to Band Camp, by the back door, and
 * up to the roof and the stars (which are out up there whatever the time).
 *
 * Its day: at dawn the blinds are down, there's mist in the yard, and the
 * chairs are still stacked; by day there are children out there; at dusk the
 * lights are on over the field; and at night there's a fire going at the camp
 * and the telescope has its cover off.
 *
 * What's behind glass, or through a doorway, has its own light: `outside`
 * paints it, and `through` what moves in it, behind whatever's in front.
 *
 * Hidden: the metronome, the clock and the bell, in that order (it says so on
 * the board), and a band of chalk marches off the board and round the walls.
 */
import { Px, type RGB } from '../pixel';
import { type BoardSong, type ClassFrame, type ClassStudent, type Seat } from './classroom';
import { type FigureLight } from './figure';
import { type Music, type Time, type Touchable, type Visit } from './stage';
/** The room's still layers, painted once for a size, an hour, and what's been switched. */
export interface ClassRoom {
    still: Px;
    frame: ClassFrame;
    time: Time;
    lamps: {
        x: number;
        on: boolean;
    }[];
    windows: number[];
    board: {
        x: number;
        w: number;
    };
    /** Things to touch (canvas coordinates). */
    touch: Touchable[];
    secrets: (readonly string[])[];
    /** What moves on and along the wall; and what's hung in front of the garland. */
    live: ((p: Px, m: Music, hovered: string | null) => void)[];
    high: ((p: Px, m: Music) => void)[];
    /** The band of chalk, however long ago it set off. */
    marching: (m: Music) => number;
    figure: FigureLight;
}
/** @param o `camp`: whether there's a camp to go to; without, that door is shut. */
export declare function buildClassroom(f: ClassFrame, time: Time, accents: RGB[], visit?: Visit, o?: {
    camp?: boolean;
}): ClassRoom;
/** One frame of the classroom: everyone dances together to `m`, and the board shows `song`. */
export declare function drawClassroom(r: ClassRoom, title: string, song: BoardSong | null, students: ClassStudent[], seats: Seat[], m: Music, 
/** Whoever's pointed at; or a doorway, by its id. */
hovered?: string | null, 
/** Where the cursor is (canvas px): they glance at it. */
cursor?: {
    x: number;
    y: number;
} | null): Px;
