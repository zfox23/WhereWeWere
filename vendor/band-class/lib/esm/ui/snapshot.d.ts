/**
 * Data Toys › Band Class, exported: the class as it is now, with album art
 * and each student's classroom song (one 30-second preview each, so the room
 * still sounds; the rest of a student's songs aren't carried). An
 * exported page is given back what's saved here in place of a server.
 * With it comes a camp, if they're at one (campSnapshot.ts).
 */
import type { BandMember, BandView } from './api';
/** Every album art a member's pages show (the margin's, too) or take colours from. */
export declare function artIdsOf(m: BandMember): string[];
/**
 * The class as the exported file shows it: previews only for the songs that
 * are carried, no job to follow, and no draft errors (there's no LLM there).
 * Whoever has the file can read all of it, so nothing's in it that its pages
 * don't show: no account, no plans or hints, nobody left out of the class.
 */
export declare function viewForExport(view: BandView, carried: Set<string>): BandView;
/** Where the host app keeps what an exported page will need. */
export interface SnapshotContext {
    /** Load JSON from an address, and keep it. */
    get: <T>(address: string) => Promise<T>;
    /** Keep a file, to be found at `as` (its own address, if not said); false when it can't be had. */
    asset: (address: string, as?: string) => Promise<boolean>;
    /** Answer one address with another's file. */
    alias: (address: string, as: string) => void;
    /** Answer an address with this. */
    respond: (address: string, body: unknown) => void;
    extra: (key: string, value: unknown) => void;
    progress: (what: string) => void;
}
export declare function snapshotBand(ctx: SnapshotContext): Promise<void>;
