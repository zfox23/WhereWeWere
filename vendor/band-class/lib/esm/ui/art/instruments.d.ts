/**
 * Band Class art — the instruments, in few, bold shapes like the students.
 * Each says where the hands go in this pose, so playing is a simple two-way
 * move on the beat. Every one comes in three designs (`look.model`) and any
 * finish.
 */
import { Px } from '../pixel';
import { type Pt } from './canvas';
import type { Dress, Pose } from './figure';
export interface Placed {
    back?: (p: Px) => void;
    front: (p: Px) => void;
    /** Drawn over the hands (sticks, bows, a mic). */
    over?: (p: Px) => void;
    /** The viewer's left hand, then the right. */
    hands: [Pt, Pt];
}
export declare function drawInstrument(id: string, q: Pose, d: Dress): Placed;
