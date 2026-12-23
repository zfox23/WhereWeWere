/**
 * Band Class — the way round from a student's page: the classroom door, and
 * everyone in a row, small, to tap and go to. The door stays where it is
 * while the row scrolls.
 */
import type { BandMember } from './api';
import { type Palette } from './art/figure';
export declare function Strip({ members, palettes, current, room }: {
    members: BandMember[];
    palettes: Map<string, Palette>;
    current: string; /** What the classroom's called. */
    room: string;
}): import("react").JSX.Element;
