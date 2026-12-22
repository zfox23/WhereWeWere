/** Small, stable hashes: the same everywhere, so every browser (and the server) works out the same camp. */
/** A 32-bit hash of `s`, mixed with `seed` (FNV-1a, then a final avalanche). */
export declare function seededHash(s: string, seed?: number): number;
/** The items in an order chosen by `seed`, whatever order they came in. */
export declare function shuffled<T>(items: readonly T[], key: (t: T) => string, seed: number): T[];
