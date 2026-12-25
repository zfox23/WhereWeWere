"use strict";
/**
 * Band Class — one's own class:
 *
 *   GET    /                      the class: members with stats and characters
 *   PATCH  /                      { title?, subtitle?, cast_only?, open_notes?, open_journal? }
 *   GET    /file                  the class as a file (core/file.ts)
 *   POST   /file                  { file, replace? } -> the class, now the file's; 409 when it would write over somebody
 *   POST   /cast                  { era? } -> the class, with a new junior
 *   PATCH  /cast/:id              { era } -> the class
 *   DELETE /cast/:id              -> the class
 *   PATCH  /intro                 { on?, lines?, puzzles?, contact? } -> the introduction (core/intro.ts), with what's said changed
 *   PUT    /segments              { segments: [{ id, start: YYYY-MM, kind }] } -> the class
 *   POST   /segments/reset        back to detected eras -> the class
 *   PATCH  /characters/:id        a student's fields (the ones sent become the user's) and note; the rooms they
 *                                 go to, and one they're kept in or sent to: { rounds: { haunts?, held? } }
 *                                 and { captions: [{ id, text }] }: those left in the margin, and their words
 *   POST   /characters/:id/reroll { song_key } -> the class, with another of their songs in its place
 *                                 { all: true } -> the class, with their whole playlist drawn again
 *   PUT    /characters/:id/interview        { id, answers: [{ pick, text }] } -> the student: answers so far
 *   POST   /characters/:id/interview/close  { id, answers, lines: [{ q, text }] } -> the student, with the lines in the margin
 *   DELETE /characters/:id/interview        -> the student, with nothing to ask
 *   POST   /draft                 { ids?, fields?, force?, onlyNew? } -> { job }: the LLM writes them
 *                                 { rooms: true, ids? }: only the rooms they go to
 *                                 { interview: true, ids: [id] }: only the questions they'd ask
 *                                 { intro: true }: only what the class would ask of whoever writes its introduction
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
            if (typeof b.cast_only === 'boolean')
                s.cast_only = b.cast_only;
            if (typeof b.open_notes === 'boolean')
                s.open_notes = b.open_notes;
            if (typeof b.open_journal === 'boolean')
                s.open_journal = b.open_journal;
        });
        return { title: state.title, subtitle: state.subtitle, cast_only: state.cast_only, open_notes: state.open_notes, open_journal: state.open_journal };
    }));
    router.patch('/intro', (0, http_1.route)('saving the introduction', async (req) => {
        const { contact } = (0, http_1.bodyOf)(req);
        const url = contact && typeof contact === 'object' ? contact.url : undefined;
        if (typeof url === 'string' && url.trim() && !(0, core_1.cleanLink)(url))
            throw new http_1.Refusal(400, 'That isn’t an address someone could go to. It starts with https:// (or mailto:).');
        return (await (0, class_1.updateState)(host, host.userId(req), (s) => {
            s.intro = (0, core_1.changedIntro)(s.intro, (0, http_1.bodyOf)(req));
        })).intro;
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
            const asked = (patch.rounds && typeof patch.rounds === 'object' ? patch.rounds : {});
            const rounds = {
                ...current.rounds,
                ...('haunts' in asked ? { haunts: asked.haunts, edited: true } : {}),
                ...('held' in asked ? { held: asked.held } : {}),
            };
            const margin = 'captions' in patch ? (0, core_1.editCaptions)(current, patch.captions) : {};
            const next = (0, core_1.sanitizeCharacter)({ ...current, ...pick(patch), ...margin, look, scene, rounds, sections, edited: current.edited }, current);
            next.edited = [...new Set([...current.edited, ...(0, core_1.editedFieldsOf)(patch)])];
            s.characters[id] = next;
            // The universe calls them what their page does.
            if (s.lore)
                s.lore = (0, core_1.renamedIn)(s.lore, id, next.name);
        });
        return state.characters[id];
    }));
    /** Change a student whose interview this is about; the student as they are then. */
    const interviewed = async (req, change) => {
        const id = (0, http_1.param)(req, 'id');
        if (!(0, core_1.isSegmentId)(id))
            throw new http_1.Refusal(400, 'Unknown student');
        const state = await (0, class_1.updateState)(host, host.userId(req), (s) => {
            const c = (0, core_1.characterOf)(s, id);
            if (!c.interview || (req.method !== 'DELETE' && c.interview.id !== (0, http_1.bodyOf)(req).id))
                throw new http_1.Refusal(409, 'That interview is over. Open the page again to see where it got to.');
            s.characters[id] = { ...c, ...change(c) };
        });
        return state.characters[id];
    };
    router.put('/characters/:id/interview', (0, http_1.route)('keeping your answers', (req) => interviewed(req, ({ interview }) => ({ interview: { ...interview, answers: (0, core_1.sanitizeAnswers)((0, http_1.bodyOf)(req).answers, interview.questions) } }))));
    router.post('/characters/:id/interview/close', (0, http_1.route)('taping it in the margin', (req) => interviewed(req, (c) => {
        const { answers, lines } = (0, http_1.bodyOf)(req);
        const next = (0, core_1.closeInterview)(c, (0, core_1.sanitizeAnswers)(answers, c.interview.questions), (Array.isArray(lines) ? lines : []).filter((l) => l && typeof l === 'object'));
        if (next.captions.length > core_1.MARGIN.captions)
            throw new http_1.Refusal(400, `At most ${core_1.MARGIN.captions} things fit in one margin. Take some out first.`);
        return next;
    })));
    router.delete('/characters/:id/interview', (0, http_1.route)('putting the questions away', (req) => interviewed(req, () => ({ interview: null }))));
    router.post('/characters/:id/reroll', (0, http_1.route)('picking another song', async (req) => {
        const id = (0, http_1.param)(req, 'id');
        const { song_key, all } = (0, http_1.bodyOf)(req);
        if (!(0, core_1.isSegmentId)(id) || (all !== true && typeof song_key !== 'string'))
            throw new http_1.Refusal(400, 'Which song, and whose?');
        if (all === true)
            await (0, class_1.rerollAll)(host, host.userId(req), id);
        else
            await (0, class_1.rerollSong)(host, host.userId(req), id, song_key);
        return (0, class_1.ownView)(host, host.userId(req));
    }));
    router.post('/draft', (0, http_1.route)('starting the draft', async (req, res) => {
        const me = host.userId(req);
        if (!(await host.llm(me)))
            throw new http_1.Refusal(400, 'Set up the LLM first.');
        const params = (0, draft_1.parseDraftParams)((0, http_1.bodyOf)(req));
        if (params.interview && !params.ids?.length)
            throw new http_1.Refusal(400, 'Who’s asking?');
        const result = await host.jobs.startDraft(me, { ...params });
        if ('conflict' in result)
            return void res.status(409).json({ error: 'The class is already being written, or somebody’s questions are. Try again when that’s done.', job_id: result.conflict });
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
    router.get('/file', (0, http_1.route)('saving the class as a file', async (req) => (0, core_1.toClassFile)(await (0, class_1.ownView)(host, host.userId(req)))));
    router.post('/file', (0, http_1.route)('opening the class file', async (req) => {
        const b = (0, http_1.bodyOf)(req);
        await (0, class_1.openClassFile)(host, host.userId(req), b.file, b.replace === true);
        return (0, class_1.ownView)(host, host.userId(req));
    }));
    router.post('/cast', (0, http_1.route)('adding the junior', async (req, res) => {
        const id = `j-${(0, crypto_1.randomBytes)(5).toString('hex')}`;
        const era = (0, core_1.cleanText)((0, http_1.bodyOf)(req).era, core_1.LIMITS.era);
        let full = false;
        await (0, class_1.updateState)(host, host.userId(req), (s) => {
            if (s.cast.length >= core_1.LIMITS.cast)
                return void (full = true);
            s.cast.push({ id, kind: 'junior', era, spans: [], song: null });
            s.characters[id] = (0, core_1.defaultJunior)(id);
        });
        if (full)
            throw new http_1.Refusal(400, `At most ${core_1.LIMITS.cast} of them.`);
        res.status(201).json({ id, view: await (0, class_1.ownView)(host, host.userId(req)) });
    }));
    router.patch('/cast/:id', (0, http_1.route)('saving them', async (req) => {
        const id = (0, http_1.param)(req, 'id');
        await (0, class_1.updateState)(host, host.userId(req), (s) => {
            const c = s.cast.find((x) => x.id === id);
            if (!c)
                throw new http_1.Refusal(404, 'Nobody by that name');
            c.era = (0, core_1.cleanText)((0, http_1.bodyOf)(req).era, core_1.LIMITS.era);
        });
        return (0, class_1.ownView)(host, host.userId(req));
    }));
    router.delete('/cast/:id', (0, http_1.route)('removing them', async (req) => {
        const id = (0, http_1.param)(req, 'id');
        await (0, class_1.updateState)(host, host.userId(req), (s) => {
            s.cast = s.cast.filter((x) => x.id !== id);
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
    for (const k of ['name', 'title', 'instrument', 'moods', 'note', 'details', 'blurb', 'highlights', 'data', 'headings'])
        if (k in patch)
            out[k] = patch[k];
    return out;
}
