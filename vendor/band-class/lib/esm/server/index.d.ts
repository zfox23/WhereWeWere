/**
 * Band Class for a server. `createBand(host)` gives the host app what to
 * mount and call:
 *
 *   const band = createBand(host);
 *   app.use('/api/band', signedIn, band.router);
 *   app.use('/api/band-open', band.openRouter);   // no sign-in: the links people make
 *   band.start();                                 // characters talk by themselves now and then, at camp and in their rooms
 */
import { Camps } from './camp';
import { Journal } from './journal';
import type { BandHost, JobContext, Queryable } from './host';
import type { BandState } from '../core';
export { sendBytes } from './http';
export declare function createBand(host: BandHost): {
    router: import("express-serve-static-core").Router;
    openRouter: import("express-serve-static-core").Router;
    camps: Camps;
    journal: Journal;
    /** The drafting job's work (jobs.startDraft queued it). */
    runDraft: (personId: string, ctx: JobContext) => Promise<Record<string, unknown>>;
    /** The Search Constellation's job (searches.startSky queued it). */
    runSky: (personId: string, ctx: JobContext) => Promise<Record<string, unknown>>;
    /** The sky for the app's backups, and back again. */
    skyBackup: (personId: string) => Promise<unknown>;
    skyRestore: (personId: string, saved: unknown, db?: Queryable) => Promise<void>;
    /** Their searches were deleted: so is the sky made of them. */
    forgetSky: (personId: string, db?: Queryable) => Promise<void>;
    loadState: (personId: string, db?: Queryable) => Promise<BandState>;
    saveState: (personId: string, state: BandState, db?: Queryable) => Promise<void>;
    /** Make someone's class what a class file says (core/file.ts); refuses to write over anyone unless `replace`. */
    openFile: (personId: string, file: unknown, replace?: boolean) => Promise<BandState>;
    /** Someone's music changed (or went): work their class out afresh. */
    forget: (personId: string) => void;
    /** What's been said, for the app's backups, and back again. */
    journalBackup: (personId: string) => Promise<unknown[]>;
    journalRestore: (personId: string, saved: unknown, db?: Queryable) => Promise<void>;
    start: () => () => void;
};
export type Band = ReturnType<typeof createBand>;
export type * from './host';
export type { LifeContext, LifeRange } from './facts';
export type { Company } from './interview';
