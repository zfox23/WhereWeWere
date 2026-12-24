/**
 * Band Class — telling searches apart by what they mean, from their vectors:
 * made small enough to keep, sorted into topics of much the same thing, and
 * measured against them. The long loops let everything else go on meanwhile.
 * Pure.
 */
export type Vec = Float32Array;
/** Numbers kept of each vector. */
export declare const KEPT = 256;
export declare function unit(v: Vec): Vec;
export declare function dot(a: Vec, b: Vec): number;
/**
 * Squeezes vectors of `size` numbers into KEPT of them, each a sum of the
 * others with signs drawn once and for all: angles between them stay about
 * what they were.
 */
export declare function squeezer(size: number): (v: readonly number[]) => Buffer;
export declare const unsqueezed: (b: Buffer) => Vec;
export declare function meanOf(vecs: readonly Vec[]): Vec;
/** What's special about it: without what all of them have in common. */
export declare function apart(v: Vec, mean: Vec): Vec;
/** The nearest of `centres`, and how near. */
export declare function nearestTo(v: Vec, centres: readonly Vec[]): {
    i: number;
    fit: number;
};
/** The middles of `k` topics (fewer, if there aren't as many different things). */
export declare function topicsOf(vecs: readonly Vec[], k: number, seed: number, stop?: () => void): Promise<Vec[]>;
/** Each one's topic, and how typical it is of it. */
export declare function sorted(vecs: readonly Vec[], centres: readonly Vec[], stop?: () => void): Promise<{
    i: number;
    fit: number;
}[]>;
export declare function marksOf(values: readonly number[]): number[];
/** 0 below them all, 1 above. */
export declare function along(marks: readonly number[], v: number): number;
export declare const packed: (v: Vec) => string;
export declare function unpacked(s: string): Vec;
