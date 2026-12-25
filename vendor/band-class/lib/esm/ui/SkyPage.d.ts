/**
 * Band Class — the Search Constellation: a hill at night, one of the class
 * sitting on it, and over them everything its person has ever searched for,
 * a star each. Drag to look about, scroll or pinch to look closer, and pick
 * a star to be told what it was. The strip along the bottom says which
 * stretch of time is lit.
 *
 * It's its owner's alone. Visitors, whoever has a link or an exported copy,
 * and an owner with no searches here, get one that's made up (sky/demo.ts),
 * and are told so. Theirs is never asked for, nor hinted at.
 */
import type { BandMember } from './api';
/** Somebody to sit with: not whoever it was last time. */
export declare function companionFrom(members: readonly BandMember[], last: string | null, r?: number): BandMember | null;
export default function SkyPage(): import("react").JSX.Element;
