/**
 * Band Class for a server. `createBand(host)` gives the host app what to
 * mount and call:
 *
 *   const band = createBand(host);
 *   app.use('/api/band', signedIn, band.router);
 *   app.use('/api/band-open', band.openRouter);   // no sign-in: the links people make
 *   band.start();                                 // characters talk by themselves now and then, at camp and in their rooms
 */
import { Router } from 'express';
import { Camps } from './camp';
import { Journal } from './journal';
import { mountJournalRoutes } from './journalRoutes';
import { mountCampRoutes } from './campRoutes';
import { forgetMembers, loadState, openClassFile, saveState } from './class';
import { mountClassRoutes } from './classRoutes';
import { runDraft } from './draft';
import { forgetSky, mountSkyRoutes, skyBackup, skyRestore } from './sky';
import { runSky } from './skyDraw';
import { mountOpenRoutes, mountPeopleRoutes } from './peopleRoutes';
export { sendBytes } from './http';
export function createBand(host) {
    const journal = new Journal(host);
    const camps = new Camps(host, journal);
    const router = Router();
    mountPeopleRoutes(router, host);
    mountCampRoutes(router, host, camps);
    mountJournalRoutes(router, host, journal);
    mountSkyRoutes(router, host);
    mountClassRoutes(router, host);
    const openRouter = Router();
    mountOpenRoutes(openRouter, host);
    return {
        router,
        openRouter,
        camps,
        journal,
        /** The drafting job's work (jobs.startDraft queued it). */
        runDraft: (personId, ctx) => runDraft(host, personId, ctx),
        /** The Search Constellation's job (searches.startSky queued it). */
        runSky: (personId, ctx) => runSky(host, personId, ctx),
        /** The sky for the app's backups, and back again. */
        skyBackup: (personId) => skyBackup(host, personId),
        skyRestore: (personId, saved, db) => skyRestore(host, personId, saved, db),
        /** Their searches were deleted: so is the sky made of them. */
        forgetSky: (personId, db) => forgetSky(personId, db ?? host.db),
        loadState: (personId, db) => loadState(host, personId, db),
        saveState: (personId, state, db) => saveState(host, personId, state, db),
        /** Make someone's class what a class file says (core/file.ts); refuses to write over anyone unless `replace`. */
        openFile: (personId, file, replace = false) => openClassFile(host, personId, file, replace),
        /** Someone's music changed (or went): work their class out afresh. */
        forget: (personId) => forgetMembers(personId),
        /** What's been said, for the app's backups, and back again. */
        journalBackup: (personId) => journal.backup(personId),
        journalRestore: (personId, saved, db) => journal.restore(personId, saved, db),
        start: () => {
            const stops = [camps.start(), journal.start()];
            return () => stops.forEach((stop) => stop());
        },
    };
}
