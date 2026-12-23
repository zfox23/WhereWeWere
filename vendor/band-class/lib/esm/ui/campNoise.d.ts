/**
 * Band Camp — the noises of the place, made from scratch: a fire, water,
 * wind, crickets, birds, clapping, steps. Each is samples (mono, about -1 to
 * 1); those that go on for ever join their own beginning without a seam.
 * Pure (no Web Audio).
 */
/** Samples a second: plenty for these, and half the work. */
export declare const RATE = 24000;
export declare function fire(): Float32Array;
export declare function water(): Float32Array;
export declare function wind(): Float32Array;
/** Crickets: one near, others answering. `n`: which lot. */
export declare function crickets(n: number): Float32Array;
/** Songs of the birds there are. */
export declare const birds: () => Float32Array[];
export declare const owl: () => Float32Array;
/** `n` people clapping, and a cheer or two if there are enough of them; it swells, and dies away. */
export declare function applause(n: number): Float32Array;
export type Footing = 'grass' | 'sand' | 'wood';
export declare function step(on: Footing, n?: number): Float32Array;
