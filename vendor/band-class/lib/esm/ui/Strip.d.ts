/**
 * Band Class — everyone in a row, small, along the top of a student's page:
 * tap one to go to them.
 */
import type { BandMember } from './api';
import { type Palette } from './art/figure';
export declare function Strip({ members, palettes, current }: {
    members: BandMember[];
    palettes: Map<string, Palette>;
    current: string;
}): import("react").JSX.Element;
