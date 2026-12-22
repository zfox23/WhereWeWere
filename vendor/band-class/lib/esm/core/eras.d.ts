/**
 * Band Class — where one era of listening ends and the next begins.
 *
 * Each month is a direction in "what was played" space: its first artists'
 * shares of the plays, with genres at half weight, each square-rooted so one
 * artist's binge can't swing the month on its own (a broad change in what
 * was played still does). A run of months whose
 * directions agree is an era. An era's cost is how much its months disagree:
 * Σw − |Σ w·v| (w = √plays, v the month's unit vector), which is 0 when every
 * month points the same way. The cheapest cut into eras, paying `lambda` for
 * each one, is found by dynamic programming; `lambda` is searched so the class
 * has 8–20 students (fewer when there are few months).
 *
 * Quiet stretches (3+ months with next to no plays) become interludes that
 * split the timeline; an era whose months barely agree, or that has few plays,
 * becomes an interlude too. Interludes get a page but no seat.
 */
import { nextMonth, type BandSegment } from './state';
export interface MonthFeatures {
    /** YYYY-MM. */
    month: string;
    plays: number;
    /** Feature → weight (e.g. "a:artist" → plays, "g:genre" → plays × 0.5). */
    features: Record<string, number>;
}
export declare const MIN_ERA_MONTHS = 2;
/**
 * Eras and interludes from monthly features. Months must be in order;
 * gaps are filled with empty months. Returns segments with ids `e-YYYY-MM`.
 */
export declare function detectEras(input: MonthFeatures[], opts?: {
    minEras?: number;
    maxEras?: number;
}): BandSegment[];
/** A segment's months: from its start to the month before the next one (the last runs to `lastMonth`). */
export declare function segmentSpan(segments: BandSegment[], i: number, lastMonth: string): {
    start: string;
    end: string;
};
export { nextMonth };
