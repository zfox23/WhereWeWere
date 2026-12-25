"use strict";
/**
 * Band Class for a server. `createBand(host)` gives the host app what to
 * mount and call:
 *
 *   const band = createBand(host);
 *   app.use('/api/band', signedIn, band.router);
 *   app.use('/api/band-open', band.openRouter);   // no sign-in: the links people make
 *   band.start();                                 // characters talk by themselves now and then, at camp and in their rooms
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendBytes = void 0;
exports.createBand = createBand;
const express_1 = require("express");
const camp_1 = require("./camp");
const journal_1 = require("./journal");
const journalRoutes_1 = require("./journalRoutes");
const campRoutes_1 = require("./campRoutes");
const class_1 = require("./class");
const classRoutes_1 = require("./classRoutes");
const draft_1 = require("./draft");
const sky_1 = require("./sky");
const skyDraw_1 = require("./skyDraw");
const peopleRoutes_1 = require("./peopleRoutes");
var http_1 = require("./http");
Object.defineProperty(exports, "sendBytes", { enumerable: true, get: function () { return http_1.sendBytes; } });
function createBand(host) {
    const journal = new journal_1.Journal(host);
    const camps = new camp_1.Camps(host, journal);
    const router = (0, express_1.Router)();
    (0, peopleRoutes_1.mountPeopleRoutes)(router, host);
    (0, campRoutes_1.mountCampRoutes)(router, host, camps);
    (0, journalRoutes_1.mountJournalRoutes)(router, host, journal);
    (0, sky_1.mountSkyRoutes)(router, host);
    (0, classRoutes_1.mountClassRoutes)(router, host);
    const openRouter = (0, express_1.Router)();
    (0, peopleRoutes_1.mountOpenRoutes)(openRouter, host);
    return {
        router,
        openRouter,
        camps,
        journal,
        /** The drafting job's work (jobs.startDraft queued it). */
        runDraft: (personId, ctx) => (0, draft_1.runDraft)(host, personId, ctx),
        /** The Search Constellation's job (searches.startSky queued it). */
        runSky: (personId, ctx) => (0, skyDraw_1.runSky)(host, personId, ctx),
        /** The sky for the app's backups, and back again. */
        skyBackup: (personId) => (0, sky_1.skyBackup)(host, personId),
        skyRestore: (personId, saved, db) => (0, sky_1.skyRestore)(host, personId, saved, db),
        /** Their searches were deleted: so is the sky made of them. */
        forgetSky: (personId, db) => (0, sky_1.forgetSky)(personId, db ?? host.db),
        loadState: (personId, db) => (0, class_1.loadState)(host, personId, db),
        saveState: (personId, state, db) => (0, class_1.saveState)(host, personId, state, db),
        /** Make someone's class what a class file says (core/file.ts); refuses to write over anyone unless `replace`. */
        openFile: (personId, file, replace = false) => (0, class_1.openClassFile)(host, personId, file, replace),
        /** Someone's music changed (or went): work their class out afresh. */
        forget: (personId) => (0, class_1.forgetMembers)(personId),
        /** What's been said, for the app's backups, and back again. */
        journalBackup: (personId) => journal.backup(personId),
        journalRestore: (personId, saved, db) => journal.restore(personId, saved, db),
        start: () => {
            const stops = [camps.start(), journal.start()];
            return () => stops.forEach((stop) => stop());
        },
    };
}
