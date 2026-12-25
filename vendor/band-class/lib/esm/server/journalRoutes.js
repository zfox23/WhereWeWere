/**
 * Band Class — what's said in one's rooms, and the journal of it:
 *
 *   POST   /journal/seen                 { zone }: one's class is being looked at, by this clock
 *   GET    /journal                      ?who&where&before: a page of it, newest first
 *                                        ?shared=1: all that's shared with visitors, as they'd have it
 *   GET    /journal/now                  what's being said just now
 *   POST   /journal                      { place, zone } -> the conversation, not written yet
 *   DELETE /journal/:id
 *   GET    /visit/:person/journal        ?who&where&before: somebody else's, if they share it
 */
import { bodyOf, ownId, param, route } from './http';
export function mountJournalRoutes(router, host, journal) {
    const me = host.userId;
    router.post('/journal/seen', route('saying you’re here', (req) => journal.seen(me(req), bodyOf(req).zone)));
    router.get('/journal/now', route('listening in', (req) => journal.now(me(req))));
    router.get('/journal', route('loading the journal', (req) => {
        const shared = req.query.shared === '1';
        return journal.page(me(req), me(req), { who: req.query.who, where: req.query.where, before: req.query.before, shared, all: shared });
    }));
    router.post('/journal', route('getting them talking', (req) => journal.talk(me(req), bodyOf(req))));
    router.delete('/journal/:id', route('tearing the page out', (req) => journal.remove(me(req), ownId(req, 'id'))));
    router.get('/visit/:person/journal', route('loading their journal', (req) => journal.page(me(req), param(req, 'person'), { who: req.query.who, where: req.query.where, before: req.query.before })));
}
