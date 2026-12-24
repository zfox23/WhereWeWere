/**
 * Band Class — the Search Constellation: a hill at night, one of the class
 * sitting on it, and over them everything its person has ever searched for,
 * a star each. Drag to look about, scroll or pinch to look closer, and pick
 * a star to be told what it was. The strip along the bottom says which
 * stretch of time is lit.
 *
 * It's its owner's alone. The page isn't there for visitors, behind a link
 * or in an exported copy (BandToy.tsx), and nothing of it is in what those are given.
 */
import type { BandMember } from './api';
/** Somebody to sit with: not whoever it was last time. */
export declare function companionFrom(members: readonly BandMember[], last: string | null, r?: number): BandMember | null;
export default function SkyPage(): import("react").JSX.Element;
