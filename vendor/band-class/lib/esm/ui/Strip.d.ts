/**
 * Band Class — the way round from a student's page: the classroom door,
 * everyone in a row, small, to tap and go to, and the way to Band Camp. The
 * door and the camp stay where they are while the row scrolls.
 */
import type { BandMember } from './api';
import { type Palette } from './art/figure';
interface Props {
    members: BandMember[];
    palettes: Map<string, Palette>;
    current: string;
    /** What the classroom's called. */
    room: string;
    /** Where Band Camp is, for whoever may go. */
    camp: string | null;
}
export declare function Strip({ members, palettes, current, room, camp }: Props): import("react").JSX.Element;
export {};
