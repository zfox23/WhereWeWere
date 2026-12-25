"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.mountJournalRoutes = mountJournalRoutes;
const http_1 = require("./http");
function mountJournalRoutes(router, host, journal) {
    const me = host.userId;
    router.post('/journal/seen', (0, http_1.route)('saying you’re here', (req) => journal.seen(me(req), (0, http_1.bodyOf)(req).zone)));
    router.get('/journal/now', (0, http_1.route)('listening in', (req) => journal.now(me(req))));
    router.get('/journal', (0, http_1.route)('loading the journal', (req) => {
        const shared = req.query.shared === '1';
        return journal.page(me(req), me(req), { who: req.query.who, where: req.query.where, before: req.query.before, shared, all: shared });
    }));
    router.post('/journal', (0, http_1.route)('getting them talking', (req) => journal.talk(me(req), (0, http_1.bodyOf)(req))));
    router.delete('/journal/:id', (0, http_1.route)('tearing the page out', (req) => journal.remove(me(req), (0, http_1.ownId)(req, 'id'))));
    router.get('/visit/:person/journal', (0, http_1.route)('loading their journal', (req) => journal.page(me(req), (0, http_1.param)(req, 'person'), { who: req.query.who, where: req.query.where, before: req.query.before })));
}
