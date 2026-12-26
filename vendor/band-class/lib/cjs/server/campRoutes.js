"use strict";
/**
 * Band Camp:
 *
 *   GET    /camps                        the camps one is at or invited to
 *   POST   /camps                        { name } -> { id }
 *   GET    /camps/:id                    who's there, people and characters
 *   PATCH  /camps/:id                    { name } (host)
 *   DELETE /camps/:id                    close it (host)
 *   POST   /camps/:id/people             { username } (host)
 *   DELETE /camps/:id/people/:person     leave, or send someone home (host)
 *   POST   /camps/:id/answer             { accept }: join, or turn it down
 *   PUT    /camps/:id/characters         { characters: [{ member_id, story }] }: whom one brings
 *   GET    /camps/:id/live               what happens there, as it happens (server-sent events; core/camp/live.ts)
 *   POST   /camps/:id/walk               { member_id, x, y }
 *   POST   /camps/:id/release            back to wandering
 *   GET    /camps/:id/common             ?a&b: what two characters have in common
 *   GET    /camps/:id/talks              the journal
 *   POST   /camps/:id/talks              { mine, other } -> the conversation, not written yet
 *   DELETE /camps/:id/talks/:talk
 *   GET    /camps/:id/opinions           what they make of each other, and what's missing
 *   POST   /camps/:id/opinions           ask everyone who hasn't said
 *   GET    /camps/:id/opinions/history   ?by&of: what one has made of another, newest first
 *   DELETE /camps/:id/opinions/:opinion
 *   GET    /camps/:id/art/:person/:art, /camps/:id/preview/:person?song_key
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.mountCampRoutes = mountCampRoutes;
const http_1 = require("./http");
function mountCampRoutes(router, host, camps) {
    const me = host.userId;
    const id = (req) => (0, http_1.ownId)(req, 'id');
    router.get('/camps', (0, http_1.route)('loading camps', (req) => camps.list(me(req))));
    router.post('/camps', (0, http_1.route)('making camp', async (req, res) => {
        res.status(201);
        return camps.create(me(req), (0, http_1.bodyOf)(req).name);
    }));
    router.get('/camps/:id', (0, http_1.route)('loading the camp', (req) => camps.view(me(req), id(req))));
    router.patch('/camps/:id', (0, http_1.route)('renaming the camp', (req) => camps.rename(me(req), id(req), (0, http_1.bodyOf)(req).name)));
    router.delete('/camps/:id', (0, http_1.route)('closing the camp', (req) => camps.close(me(req), id(req))));
    router.post('/camps/:id/people', (0, http_1.route)('inviting them', (req) => camps.invite(me(req), id(req), (0, http_1.bodyOf)(req).username)));
    router.delete('/camps/:id/people/:person', (0, http_1.route)('leaving', (req) => camps.leave(me(req), id(req), (0, http_1.param)(req, 'person'))));
    router.post('/camps/:id/answer', (0, http_1.route)('answering the invite', (req) => camps.answer(me(req), id(req), (0, http_1.bodyOf)(req).accept === true)));
    router.put('/camps/:id/characters', (0, http_1.route)('bringing them', (req) => camps.bring(me(req), id(req), (0, http_1.bodyOf)(req).characters)));
    router.get('/camps/:id/live', (0, http_1.route)('joining the camp', async (req, res) => {
        await camps.live(me(req), id(req));
        camps.hub.join(id(req), me(req), res);
    }));
    router.post('/camps/:id/walk', (0, http_1.route)('walking', (req) => camps.walk(me(req), id(req), (0, http_1.bodyOf)(req))));
    router.post('/camps/:id/release', (0, http_1.route)('letting go', (req) => camps.release(me(req), id(req))));
    router.get('/camps/:id/common', (0, http_1.route)('comparing them', (req) => camps.common(me(req), id(req), req.query.a, req.query.b)));
    router.get('/camps/:id/talks', (0, http_1.route)('loading the journal', (req) => camps.talks(me(req), id(req))));
    router.post('/camps/:id/talks', (0, http_1.route)('getting them talking', (req) => camps.talk(me(req), id(req), (0, http_1.bodyOf)(req))));
    router.delete('/camps/:id/talks/:talk', (0, http_1.route)('taking it out of the journal', (req) => camps.removeTalk(me(req), id(req), (0, http_1.ownId)(req, 'talk'))));
    router.get('/camps/:id/opinions', (0, http_1.route)('loading what they think', (req) => camps.opinions.view(me(req), id(req))));
    router.post('/camps/:id/opinions', (0, http_1.route)('asking them', (req) => camps.opinions.ask(me(req), id(req))));
    router.get('/camps/:id/opinions/history', (0, http_1.route)('looking back', (req) => camps.opinions.history(me(req), id(req), req.query.by, req.query.of)));
    router.delete('/camps/:id/opinions/:opinion', (0, http_1.route)('taking it out', (req) => camps.opinions.remove(me(req), id(req), (0, http_1.ownId)(req, 'opinion'))));
    router.get('/camps/:id/art/:person/:art', (0, http_1.route)('loading a cover', async (req, res) => {
        const [owner, art] = [(0, http_1.param)(req, 'person'), (0, http_1.ownId)(req, 'art')];
        (0, http_1.sendMedia)(res, (await camps.has(me(req), id(req), owner, { art })) ? await host.media.art(owner, art, (0, http_1.sizeParam)(req)) : null);
    }));
    router.get('/camps/:id/preview/:person', (0, http_1.route)('loading a song', async (req, res) => {
        const [owner, song] = [(0, http_1.param)(req, 'person'), (0, http_1.songParam)(req)];
        (0, http_1.sendMedia)(res, (await camps.has(me(req), id(req), owner, { song })) ? await host.media.preview(owner, song) : null);
    }));
}
