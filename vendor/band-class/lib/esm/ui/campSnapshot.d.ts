/**
 * Band Camp, exported: the camp they're at with the most characters, going on
 * by itself. Who wanders where, whose song it is and what's in the sky come
 * from the clock, so they need no server; what's said is the last few
 * conversations, over again (useCamp.ts).
 *
 * It holds what everyone at the camp sees of each other, and less: a card and
 * one song each, never a story or a margin note, and nobody's account.
 */
import type { BandView } from '../core';
import type { SnapshotContext } from './snapshot';
/** What the camp is called in the file: its address there is <base>/camp/demo. */
export declare const EXPORTED_CAMP = "demo";
/** Where an exported page finds the camp's name, when there's a camp. */
export declare const EXPORT_CAMP_KEY = "music.band.camp";
/** Where whoever's looking at a class goes for Band Camp: their camps; in an exported copy the one that came with it, if any. Nowhere for someone with only a link. */
export declare function campFor(access: 'owner' | 'visitor' | 'link'): string | null;
declare const NOTHING: {
    keys: string[];
    done: () => void;
};
/** Saves the camp. Returns the songs that came with it, and what to call once their beats have been found. */
export declare function snapshotCamp(ctx: SnapshotContext, klass: BandView, o?: {
    others: boolean;
}): Promise<typeof NOTHING>;
export {};
