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
import { classHas } from './class';
import { bodyOf, ownId, param, route, sendMedia, sizeParam, songParam } from './http';
import { answerInvite, dropLink, endInvite, invite, leaveNote, linkOf, notesIn, openView, peopleView, removeNote, setLink, setSharing, visit, visitable } from './people';
export function mountPeopleRoutes(router, host) {
    const me = host.userId;
    router.get('/people', route('loading your people', (req) => peopleView(host, me(req))));
    router.put('/people/sharing', route('saving that', async (req) => {
        await setSharing(host, me(req), bodyOf(req).on === true);
        return peopleView(host, me(req));
    }));
    router.post('/people/invites', route('inviting them', async (req) => {
        await invite(host, me(req), bodyOf(req).username);
        return peopleView(host, me(req));
    }));
    router.post('/people/invites/:id/answer', route('answering the invite', async (req) => {
        await answerInvite(host, me(req), ownId(req, 'id'), bodyOf(req).accept === true);
        return peopleView(host, me(req));
    }));
    router.delete('/people/invites/:id', route('ending the invite', async (req) => {
        await endInvite(host, me(req), ownId(req, 'id'));
        return peopleView(host, me(req));
    }));
    router.put('/people/link', route('saving the link', (req) => setLink(host, me(req), bodyOf(req))));
    router.delete('/people/link', route('switching the link off', (req) => dropLink(host, me(req))));
    router.get('/visit/:person', route('visiting', (req) => visit(host, me(req), param(req, 'person'))));
    router.get('/visit/:person/art/:id', route('loading a cover', async (req, res) => {
        const owner = await visitable(host, me(req), param(req, 'person'));
        const id = ownId(req, 'id');
        sendMedia(res, (await classHas(host, owner.id, { art: id })) ? await host.media.art(owner.id, id, sizeParam(req)) : null);
    }));
    router.get('/visit/:person/preview', route('loading a song', async (req, res) => {
        const owner = await visitable(host, me(req), param(req, 'person'));
        const song = songParam(req);
        sendMedia(res, (await classHas(host, owner.id, { song })) ? await host.media.preview(owner.id, song) : null);
    }));
    router.get('/notes/:person', route('loading the guestbook', (req) => notesIn(host, me(req), param(req, 'person'))));
    router.post('/notes/:person', route('leaving a note', async (req) => {
        await leaveNote(host, me(req), param(req, 'person'), bodyOf(req));
        return notesIn(host, me(req), param(req, 'person'));
    }));
    router.delete('/notes/:person/:id', route('taking the note down', async (req) => {
        await removeNote(host, me(req), param(req, 'person'), ownId(req, 'id'));
        return notesIn(host, me(req), param(req, 'person'));
    }));
}
export function mountOpenRoutes(router, host) {
    // Nobody should find these by searching.
    router.use((_req, res, next) => {
        res.set('X-Robots-Tag', 'noindex');
        res.set('Referrer-Policy', 'no-referrer');
        next();
    });
    router.get('/:token', route('opening the classroom', async (req, res) => {
        const view = await openView(host, param(req, 'token'));
        res.set('Cache-Control', 'no-store');
        return view;
    }));
    router.get('/:token/art/:id', route('loading a cover', async (req, res) => {
        const { owner, link } = await linkOf(host, param(req, 'token'));
        const id = ownId(req, 'id');
        sendMedia(res, (await classHas(host, owner.id, { art: id }, link.members)) ? await host.media.art(owner.id, id, sizeParam(req)) : null);
    }));
    router.get('/:token/preview', route('loading a song', async (req, res) => {
        const { owner, link } = await linkOf(host, param(req, 'token'));
        const song = songParam(req);
        sendMedia(res, (await classHas(host, owner.id, { song }, link.members)) ? await host.media.preview(owner.id, song) : null);
    }));
}
