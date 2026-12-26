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
import { bodyOf, ownId, param, route, sendMedia, sizeParam, songParam } from './http';
export function mountCampRoutes(router, host, camps) {
    const me = host.userId;
    const id = (req) => ownId(req, 'id');
    router.get('/camps', route('loading camps', (req) => camps.list(me(req))));
    router.post('/camps', route('making camp', async (req, res) => {
        res.status(201);
        return camps.create(me(req), bodyOf(req).name);
    }));
    router.get('/camps/:id', route('loading the camp', (req) => camps.view(me(req), id(req))));
    router.patch('/camps/:id', route('renaming the camp', (req) => camps.rename(me(req), id(req), bodyOf(req).name)));
    router.delete('/camps/:id', route('closing the camp', (req) => camps.close(me(req), id(req))));
    router.post('/camps/:id/people', route('inviting them', (req) => camps.invite(me(req), id(req), bodyOf(req).username)));
    router.delete('/camps/:id/people/:person', route('leaving', (req) => camps.leave(me(req), id(req), param(req, 'person'))));
    router.post('/camps/:id/answer', route('answering the invite', (req) => camps.answer(me(req), id(req), bodyOf(req).accept === true)));
    router.put('/camps/:id/characters', route('bringing them', (req) => camps.bring(me(req), id(req), bodyOf(req).characters)));
    router.get('/camps/:id/live', route('joining the camp', async (req, res) => {
        await camps.live(me(req), id(req));
        camps.hub.join(id(req), me(req), res);
    }));
    router.post('/camps/:id/walk', route('walking', (req) => camps.walk(me(req), id(req), bodyOf(req))));
    router.post('/camps/:id/release', route('letting go', (req) => camps.release(me(req), id(req))));
    router.get('/camps/:id/common', route('comparing them', (req) => camps.common(me(req), id(req), req.query.a, req.query.b)));
    router.get('/camps/:id/talks', route('loading the journal', (req) => camps.talks(me(req), id(req))));
    router.post('/camps/:id/talks', route('getting them talking', (req) => camps.talk(me(req), id(req), bodyOf(req))));
    router.delete('/camps/:id/talks/:talk', route('taking it out of the journal', (req) => camps.removeTalk(me(req), id(req), ownId(req, 'talk'))));
    router.get('/camps/:id/opinions', route('loading what they think', (req) => camps.opinions.view(me(req), id(req))));
    router.post('/camps/:id/opinions', route('asking them', (req) => camps.opinions.ask(me(req), id(req))));
    router.get('/camps/:id/opinions/history', route('looking back', (req) => camps.opinions.history(me(req), id(req), req.query.by, req.query.of)));
    router.delete('/camps/:id/opinions/:opinion', route('taking it out', (req) => camps.opinions.remove(me(req), id(req), ownId(req, 'opinion'))));
    router.get('/camps/:id/art/:person/:art', route('loading a cover', async (req, res) => {
        const [owner, art] = [param(req, 'person'), ownId(req, 'art')];
        sendMedia(res, (await camps.has(me(req), id(req), owner, { art })) ? await host.media.art(owner, art, sizeParam(req)) : null);
    }));
    router.get('/camps/:id/preview/:person', route('loading a song', async (req, res) => {
        const [owner, song] = [param(req, 'person'), songParam(req)];
        sendMedia(res, (await camps.has(me(req), id(req), owner, { song })) ? await host.media.preview(owner, song) : null);
    }));
}
