"use strict";
/**
 * Band Class — one's own class:
 *
 *   GET    /                      the class: members with stats and characters
 *   PATCH  /                      { title?, subtitle? }
 *   PUT    /segments              { segments: [{ id, start: YYYY-MM, kind }] } -> the class
 *   POST   /segments/reset        back to detected eras -> the class
 *   PATCH  /characters/:id        a student's fields (the ones sent become the user's) and note
 *   POST   /draft                 { ids?, fields?, force?, onlyNew? } -> { job }: the LLM writes them
 *   GET    /pick                  ?from&to&q: songs and artists played then, to make a guest from
 *   POST   /guests                { from, to, songs, artists } -> the class (with the new guest)
 *   PATCH  /guests/:id            { from?, to?, songs?, artists? } -> the class
 *   DELETE /guests/:id            -> the class
 *   PUT    /catalog               { catalog }: items off for the LLM, the user's labels and hints
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.mountClassRoutes = mountClassRoutes;
const crypto_1 = require("crypto");
const core_1 = require("../core");
const class_1 = require("./class");
const draft_1 = require("./draft");
const http_1 = require("./http");
const BAD_GUEST = 'A guest needs a date span (YYYY-MM-DD) and at least one song or artist.';
function mountClassRoutes(router, host) {
    router.get('/', (0, http_1.route)('loading the band class', (req) => (0, class_1.ownView)(host, host.userId(req))));
    router.patch('/', (0, http_1.route)('saving the band class', async (req) => {
        const b = (0, http_1.bodyOf)(req);
        const state = await (0, class_1.updateState)(host, host.userId(req), (s) => {
            if ('title' in b)
                s.title = (0, core_1.cleanText)(b.title, core_1.LIMITS.title) || null;
            if ('subtitle' in b)
                s.subtitle = (0, core_1.cleanText)(b.subtitle, core_1.LIMITS.subtitle) || null;
        });
        return { title: state.title, subtitle: state.subtitle };
    }));
    router.put('/segments', (0, http_1.route)('saving the eras', async (req) => {
        const segments = (0, core_1.sanitizeSegments)((0, http_1.bodyOf)(req).segments);
        if (!segments)
            throw new http_1.Refusal(400, 'segments must be a list of { id, start: YYYY-MM, kind }');
        await (0, class_1.updateState)(host, host.userId(req), (s) => {
            s.segments = segments;
        });
        return (0, class_1.ownView)(host, host.userId(req));
    }));
    router.post('/segments/reset', (0, http_1.route)('resetting the eras', async (req) => {
        await (0, class_1.updateState)(host, host.userId(req), (s) => {
            s.segments = null;
        });
        return (0, class_1.ownView)(host, host.userId(req));
    }));
    router.patch('/characters/:id', (0, http_1.route)('saving the student', async (req) => {
        const id = (0, http_1.param)(req, 'id');
        if (!(0, core_1.isSegmentId)(id))
            throw new http_1.Refusal(400, 'Unknown student');
        const patch = (0, http_1.bodyOf)(req);
        const state = await (0, class_1.updateState)(host, host.userId(req), (s) => {
            const current = (0, core_1.characterOf)(s, id);
            const look = patch.look && typeof patch.look === 'object' ? { ...current.look, ...patch.look } : current.look;
            const scene = patch.scene && typeof patch.scene === 'object' ? { ...current.scene, ...patch.scene } : current.scene;
            const sections = patch.sections && typeof patch.sections === 'object' ? { ...current.sections, ...patch.sections } : current.sections;
            const next = (0, core_1.sanitizeCharacter)({ ...current, ...pick(patch), look, scene, sections, edited: current.edited }, current);
            next.edited = [...new Set([...current.edited, ...(0, core_1.editedFieldsOf)(patch)])];
            s.characters[id] = next;
        });
        return state.characters[id];
    }));
    router.post('/draft', (0, http_1.route)('starting the draft', async (req, res) => {
        const me = host.userId(req);
        if (!(await host.llm(me)))
            throw new http_1.Refusal(400, 'Set up the LLM first.');
        const result = await host.jobs.startDraft(me, { ...(0, draft_1.parseDraftParams)((0, http_1.bodyOf)(req)) });
        if ('conflict' in result)
            return void res.status(409).json({ error: 'The class is already being written.', job_id: result.conflict });
        res.status(202).json({ job: result.job });
    }));
    router.get('/pick', (0, http_1.route)('loading songs to pick from', async (req) => {
        const { from, to } = req.query;
        if (!(0, core_1.isDay)(from) || !(0, core_1.isDay)(to))
            throw new http_1.Refusal(400, 'from and to must be YYYY-MM-DD');
        const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : '';
        return host.music.pick(host.userId(req), from <= to ? from : to, from <= to ? to : from, q);
    }));
    router.post('/guests', (0, http_1.route)('adding the guest', async (req, res) => {
        const id = `g-${(0, crypto_1.randomBytes)(5).toString('hex')}`;
        const guest = (0, core_1.sanitizeGuest)({ ...(0, http_1.bodyOf)(req), id });
        if (!guest)
            throw new http_1.Refusal(400, BAD_GUEST);
        let full = false;
        await (0, class_1.updateState)(host, host.userId(req), (s) => {
            if (s.guests.length >= core_1.LIMITS.guests)
                full = true;
            else
                s.guests.push(guest);
        });
        if (full)
            throw new http_1.Refusal(400, `At most ${core_1.LIMITS.guests} guests.`);
        res.status(201).json({ id, view: await (0, class_1.ownView)(host, host.userId(req)) });
    }));
    router.patch('/guests/:id', (0, http_1.route)('saving the guest', async (req) => {
        const id = (0, http_1.param)(req, 'id');
        await (0, class_1.updateState)(host, host.userId(req), (s) => {
            const i = s.guests.findIndex((g) => g.id === id);
            if (i < 0)
                throw new http_1.Refusal(404, 'No such guest');
            const next = (0, core_1.sanitizeGuest)({ ...s.guests[i], ...(0, http_1.bodyOf)(req), id });
            if (!next)
                throw new http_1.Refusal(400, BAD_GUEST);
            s.guests[i] = next;
        });
        return (0, class_1.ownView)(host, host.userId(req));
    }));
    router.delete('/guests/:id', (0, http_1.route)('removing the guest', async (req) => {
        const id = (0, http_1.param)(req, 'id');
        await (0, class_1.updateState)(host, host.userId(req), (s) => {
            s.guests = s.guests.filter((g) => g.id !== id);
            delete s.characters[id];
        });
        return (0, class_1.ownView)(host, host.userId(req));
    }));
    router.put('/catalog', (0, http_1.route)('saving the catalog', async (req) => {
        const catalog = (0, core_1.sanitizeCatalog)((0, http_1.bodyOf)(req).catalog);
        const state = await (0, class_1.updateState)(host, host.userId(req), (s) => {
            s.catalog = catalog;
        });
        return { catalog: state.catalog };
    }));
}
/** The plain fields a PATCH may set. */
function pick(patch) {
    const out = {};
    for (const k of ['name', 'title', 'instrument', 'moods', 'note'])
        if (k in patch)
            out[k] = patch[k];
    return out;
}
