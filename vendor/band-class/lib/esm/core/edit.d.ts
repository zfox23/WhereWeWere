/**
 * Band Class — edits to the era boundaries (pure; the era bar uses them).
 * Segments are in order; each runs to the next one's start.
 */
import { type BandSegment } from './state';
/** Split a segment so a new one starts at `month` (inside it, not its first month). */
export declare function splitSegment(segs: BandSegment[], id: string, month: string, lastMonth: string): BandSegment[];
/** Fold the next segment into this one (this one keeps its id and story). */
export declare function mergeWithNext(segs: BandSegment[], id: string): BandSegment[];
/** Student ↔ interlude. */
export declare function toggleKind(segs: BandSegment[], id: string): BandSegment[];
/** Move the boundary before segment `index` to `month`, keeping every segment at least a month long. */
export declare function moveBoundary(segs: BandSegment[], index: number, month: string, lastMonth: string): BandSegment[];
/** The months of segment `i`, first to last. */
export declare function monthsOf(segs: BandSegment[], i: number, lastMonth: string): string[];
