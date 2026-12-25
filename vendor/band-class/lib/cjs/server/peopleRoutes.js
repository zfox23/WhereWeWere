"use strict";
/**
 * Band Class — other people:
 *
 *   GET    /people                       invites both ways, whether visitors are let in, the open link
 *   PUT    /people/sharing               { on }
 *   POST   /people/invites               { username }
 *   POST   /people/invites/:id/answer    { accept }
 *   DELETE /people/invites/:id           take back an invite given; stop visiting on one received
 *   PUT    /people/link                  { members: [id], stories, notes } -> the link
 *   DELETE /people/link
 *   GET    /visit/:person                their class, read-only
 *   GET    /visit/:person/art/:id        ?size: a cover in it
 *   GET    /visit/:person/preview        ?song_key: a song in it
 *   GET    /notes/:person                a class's guestbook (one's own, or one that can be visited)
 *   POST   /notes/:person                { member_id | null, text } -> the guestbook
 *   DELETE /notes/:person/:id            -> the guestbook
 *
 * And, for anyone at all (mountOpenRoutes, outside the host's sign-in):
 *
 *   GET    /:token                       the class a link shows
 *   GET    /:token/art/:id, /:token/preview
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.mountPeopleRoutes = mountPeopleRoutes;
exports.mountOpenRoutes = mountOpenRoutes;
const class_1 = require("./class");
const http_1 = require("./http");
const people_1 = require("./people");
function mountPeopleRoutes(router, host) {
    const me = host.userId;
    router.get('/people', (0, http_1.route)('loading your people', (req) => (0, people_1.peopleView)(host, me(req))));
    router.put('/people/sharing', (0, http_1.route)('saving that', async (req) => {
        await (0, people_1.setSharing)(host, me(req), (0, http_1.bodyOf)(req).on === true);
        return (0, people_1.peopleView)(host, me(req));
    }));
    router.post('/people/invites', (0, http_1.route)('inviting them', async (req) => {
        await (0, people_1.invite)(host, me(req), (0, http_1.bodyOf)(req).username);
        return (0, people_1.peopleView)(host, me(req));
    }));
    router.post('/people/invites/:id/answer', (0, http_1.route)('answering the invite', async (req) => {
        await (0, people_1.answerInvite)(host, me(req), (0, http_1.ownId)(req, 'id'), (0, http_1.bodyOf)(req).accept === true);
        return (0, people_1.peopleView)(host, me(req));
    }));
    router.delete('/people/invites/:id', (0, http_1.route)('ending the invite', async (req) => {
        await (0, people_1.endInvite)(host, me(req), (0, http_1.ownId)(req, 'id'));
        return (0, people_1.peopleView)(host, me(req));
    }));
    router.put('/people/link', (0, http_1.route)('saving the link', (req) => (0, people_1.setLink)(host, me(req), (0, http_1.bodyOf)(req))));
    router.delete('/people/link', (0, http_1.route)('switching the link off', (req) => (0, people_1.dropLink)(host, me(req))));
    router.get('/visit/:person', (0, http_1.route)('visiting', (req) => (0, people_1.visit)(host, me(req), (0, http_1.param)(req, 'person'))));
    router.get('/visit/:person/art/:id', (0, http_1.route)('loading a cover', async (req, res) => {
        const owner = await (0, people_1.visitable)(host, me(req), (0, http_1.param)(req, 'person'));
        const id = (0, http_1.ownId)(req, 'id');
        (0, http_1.sendMedia)(res, (await (0, class_1.classHas)(host, owner.id, { art: id })) ? await host.media.art(owner.id, id, (0, http_1.sizeParam)(req)) : null);
    }));
    router.get('/visit/:person/preview', (0, http_1.route)('loading a song', async (req, res) => {
        const owner = await (0, people_1.visitable)(host, me(req), (0, http_1.param)(req, 'person'));
        const song = (0, http_1.songParam)(req);
        (0, http_1.sendMedia)(res, (await (0, class_1.classHas)(host, owner.id, { song })) ? await host.media.preview(owner.id, song) : null);
    }));
    router.get('/notes/:person', (0, http_1.route)('loading the guestbook', (req) => (0, people_1.notesIn)(host, me(req), (0, http_1.param)(req, 'person'))));
    router.post('/notes/:person', (0, http_1.route)('leaving a note', async (req) => {
        await (0, people_1.leaveNote)(host, me(req), (0, http_1.param)(req, 'person'), (0, http_1.bodyOf)(req));
        return (0, people_1.notesIn)(host, me(req), (0, http_1.param)(req, 'person'));
    }));
    router.delete('/notes/:person/:id', (0, http_1.route)('taking the note down', async (req) => {
        await (0, people_1.removeNote)(host, me(req), (0, http_1.param)(req, 'person'), (0, http_1.ownId)(req, 'id'));
        return (0, people_1.notesIn)(host, me(req), (0, http_1.param)(req, 'person'));
    }));
}
function mountOpenRoutes(router, host) {
    // Nobody should find these by searching.
    router.use((_req, res, next) => {
        res.set('X-Robots-Tag', 'noindex');
        res.set('Referrer-Policy', 'no-referrer');
        next();
    });
    router.get('/:token', (0, http_1.route)('opening the classroom', async (req, res) => {
        const view = await (0, people_1.openView)(host, (0, http_1.param)(req, 'token'));
        res.set('Cache-Control', 'no-store');
        return view;
    }));
    router.get('/:token/art/:id', (0, http_1.route)('loading a cover', async (req, res) => {
        const { owner, link } = await (0, people_1.linkOf)(host, (0, http_1.param)(req, 'token'));
        const id = (0, http_1.ownId)(req, 'id');
        (0, http_1.sendMedia)(res, (await (0, class_1.classHas)(host, owner.id, { art: id }, link.members)) ? await host.media.art(owner.id, id, (0, http_1.sizeParam)(req)) : null);
    }));
    router.get('/:token/preview', (0, http_1.route)('loading a song', async (req, res) => {
        const { owner, link } = await (0, people_1.linkOf)(host, (0, http_1.param)(req, 'token'));
        const song = (0, http_1.songParam)(req);
        (0, http_1.sendMedia)(res, (await (0, class_1.classHas)(host, owner.id, { song }, link.members)) ? await host.media.preview(owner.id, song) : null);
    }));
}
