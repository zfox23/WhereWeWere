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
import { randomBytes } from 'crypto';
import { LIMITS, MARGIN, changedIntro, characterOf, cleanLink, cleanText, closeInterview, editCaptions, defaultJunior, editedFieldsOf, isDay, isSegmentId, renamedIn, toClassFile, sanitizeAnswers, sanitizeCatalog, sanitizeCharacter, sanitizeGuest, sanitizeSegments, } from '../core';
import { openClassFile, ownView, rerollAll, rerollSong, updateState } from './class';
import { parseDraftParams } from './draft';
import { Refusal, bodyOf, param, route } from './http';
const BAD_GUEST = 'A guest needs a date span (YYYY-MM-DD) and at least one song or artist.';
export function mountClassRoutes(router, host) {
    router.get('/', route('loading the band class', (req) => ownView(host, host.userId(req))));
    router.patch('/', route('saving the band class', async (req) => {
        const b = bodyOf(req);
        const state = await updateState(host, host.userId(req), (s) => {
            if ('title' in b)
                s.title = cleanText(b.title, LIMITS.title) || null;
            if ('subtitle' in b)
                s.subtitle = cleanText(b.subtitle, LIMITS.subtitle) || null;
            if (typeof b.cast_only === 'boolean')
                s.cast_only = b.cast_only;
            if (typeof b.open_notes === 'boolean')
                s.open_notes = b.open_notes;
            if (typeof b.open_journal === 'boolean')
                s.open_journal = b.open_journal;
        });
        return { title: state.title, subtitle: state.subtitle, cast_only: state.cast_only, open_notes: state.open_notes, open_journal: state.open_journal };
    }));
    router.patch('/intro', route('saving the introduction', async (req) => {
        const { contact } = bodyOf(req);
        const url = contact && typeof contact === 'object' ? contact.url : undefined;
        if (typeof url === 'string' && url.trim() && !cleanLink(url))
            throw new Refusal(400, 'That isn’t an address someone could go to. It starts with https:// (or mailto:).');
        return (await updateState(host, host.userId(req), (s) => {
            s.intro = changedIntro(s.intro, bodyOf(req));
        })).intro;
    }));
    router.put('/segments', route('saving the eras', async (req) => {
        const segments = sanitizeSegments(bodyOf(req).segments);
        if (!segments)
            throw new Refusal(400, 'segments must be a list of { id, start: YYYY-MM, kind }');
        await updateState(host, host.userId(req), (s) => {
            s.segments = segments;
        });
        return ownView(host, host.userId(req));
    }));
    router.post('/segments/reset', route('resetting the eras', async (req) => {
        await updateState(host, host.userId(req), (s) => {
            s.segments = null;
        });
        return ownView(host, host.userId(req));
    }));
    router.patch('/characters/:id', route('saving the student', async (req) => {
        const id = param(req, 'id');
        if (!isSegmentId(id))
            throw new Refusal(400, 'Unknown student');
        const patch = bodyOf(req);
        const state = await updateState(host, host.userId(req), (s) => {
            const current = characterOf(s, id);
            const look = patch.look && typeof patch.look === 'object' ? { ...current.look, ...patch.look } : current.look;
            const scene = patch.scene && typeof patch.scene === 'object' ? { ...current.scene, ...patch.scene } : current.scene;
            const sections = patch.sections && typeof patch.sections === 'object' ? { ...current.sections, ...patch.sections } : current.sections;
            const asked = (patch.rounds && typeof patch.rounds === 'object' ? patch.rounds : {});
            const rounds = {
                ...current.rounds,
                ...('haunts' in asked ? { haunts: asked.haunts, edited: true } : {}),
                ...('held' in asked ? { held: asked.held } : {}),
            };
            const margin = 'captions' in patch ? editCaptions(current, patch.captions) : {};
            const next = sanitizeCharacter({ ...current, ...pick(patch), ...margin, look, scene, rounds, sections, edited: current.edited }, current);
            next.edited = [...new Set([...current.edited, ...editedFieldsOf(patch)])];
            s.characters[id] = next;
            // The universe calls them what their page does.
            if (s.lore)
                s.lore = renamedIn(s.lore, id, next.name);
        });
        return state.characters[id];
    }));
    /** Change a student whose interview this is about; the student as they are then. */
    const interviewed = async (req, change) => {
        const id = param(req, 'id');
        if (!isSegmentId(id))
            throw new Refusal(400, 'Unknown student');
        const state = await updateState(host, host.userId(req), (s) => {
            const c = characterOf(s, id);
            if (!c.interview || (req.method !== 'DELETE' && c.interview.id !== bodyOf(req).id))
                throw new Refusal(409, 'That interview is over. Open the page again to see where it got to.');
            s.characters[id] = { ...c, ...change(c) };
        });
        return state.characters[id];
    };
    router.put('/characters/:id/interview', route('keeping your answers', (req) => interviewed(req, ({ interview }) => ({ interview: { ...interview, answers: sanitizeAnswers(bodyOf(req).answers, interview.questions) } }))));
    router.post('/characters/:id/interview/close', route('taping it in the margin', (req) => interviewed(req, (c) => {
        const { answers, lines } = bodyOf(req);
        const next = closeInterview(c, sanitizeAnswers(answers, c.interview.questions), (Array.isArray(lines) ? lines : []).filter((l) => l && typeof l === 'object'));
        if (next.captions.length > MARGIN.captions)
            throw new Refusal(400, `At most ${MARGIN.captions} things fit in one margin. Take some out first.`);
        return next;
    })));
    router.delete('/characters/:id/interview', route('putting the questions away', (req) => interviewed(req, () => ({ interview: null }))));
    router.post('/characters/:id/reroll', route('picking another song', async (req) => {
        const id = param(req, 'id');
        const { song_key, all } = bodyOf(req);
        if (!isSegmentId(id) || (all !== true && typeof song_key !== 'string'))
            throw new Refusal(400, 'Which song, and whose?');
        if (all === true)
            await rerollAll(host, host.userId(req), id);
        else
            await rerollSong(host, host.userId(req), id, song_key);
        return ownView(host, host.userId(req));
    }));
    router.post('/draft', route('starting the draft', async (req, res) => {
        const me = host.userId(req);
        if (!(await host.llm(me)))
            throw new Refusal(400, 'Set up the LLM first.');
        const params = parseDraftParams(bodyOf(req));
        if (params.interview && !params.ids?.length)
            throw new Refusal(400, 'Who’s asking?');
        const result = await host.jobs.startDraft(me, { ...params });
        if ('conflict' in result)
            return void res.status(409).json({ error: 'The class is already being written, or somebody’s questions are. Try again when that’s done.', job_id: result.conflict });
        res.status(202).json({ job: result.job });
    }));
    router.get('/pick', route('loading songs to pick from', async (req) => {
        const { from, to } = req.query;
        if (!isDay(from) || !isDay(to))
            throw new Refusal(400, 'from and to must be YYYY-MM-DD');
        const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : '';
        return host.music.pick(host.userId(req), from <= to ? from : to, from <= to ? to : from, q);
    }));
    router.post('/guests', route('adding the guest', async (req, res) => {
        const id = `g-${randomBytes(5).toString('hex')}`;
        const guest = sanitizeGuest({ ...bodyOf(req), id });
        if (!guest)
            throw new Refusal(400, BAD_GUEST);
        let full = false;
        await updateState(host, host.userId(req), (s) => {
            if (s.guests.length >= LIMITS.guests)
                full = true;
            else
                s.guests.push(guest);
        });
        if (full)
            throw new Refusal(400, `At most ${LIMITS.guests} guests.`);
        res.status(201).json({ id, view: await ownView(host, host.userId(req)) });
    }));
    router.patch('/guests/:id', route('saving the guest', async (req) => {
        const id = param(req, 'id');
        await updateState(host, host.userId(req), (s) => {
            const i = s.guests.findIndex((g) => g.id === id);
            if (i < 0)
                throw new Refusal(404, 'No such guest');
            const next = sanitizeGuest({ ...s.guests[i], ...bodyOf(req), id });
            if (!next)
                throw new Refusal(400, BAD_GUEST);
            s.guests[i] = next;
        });
        return ownView(host, host.userId(req));
    }));
    router.delete('/guests/:id', route('removing the guest', async (req) => {
        const id = param(req, 'id');
        await updateState(host, host.userId(req), (s) => {
            s.guests = s.guests.filter((g) => g.id !== id);
            delete s.characters[id];
        });
        return ownView(host, host.userId(req));
    }));
    router.get('/file', route('saving the class as a file', async (req) => toClassFile(await ownView(host, host.userId(req)))));
    router.post('/file', route('opening the class file', async (req) => {
        const b = bodyOf(req);
        await openClassFile(host, host.userId(req), b.file, b.replace === true);
        return ownView(host, host.userId(req));
    }));
    router.post('/cast', route('adding the junior', async (req, res) => {
        const id = `j-${randomBytes(5).toString('hex')}`;
        const era = cleanText(bodyOf(req).era, LIMITS.era);
        let full = false;
        await updateState(host, host.userId(req), (s) => {
            if (s.cast.length >= LIMITS.cast)
                return void (full = true);
            s.cast.push({ id, kind: 'junior', era, spans: [], song: null });
            s.characters[id] = defaultJunior(id);
        });
        if (full)
            throw new Refusal(400, `At most ${LIMITS.cast} of them.`);
        res.status(201).json({ id, view: await ownView(host, host.userId(req)) });
    }));
    router.patch('/cast/:id', route('saving them', async (req) => {
        const id = param(req, 'id');
        await updateState(host, host.userId(req), (s) => {
            const c = s.cast.find((x) => x.id === id);
            if (!c)
                throw new Refusal(404, 'Nobody by that name');
            c.era = cleanText(bodyOf(req).era, LIMITS.era);
        });
        return ownView(host, host.userId(req));
    }));
    router.delete('/cast/:id', route('removing them', async (req) => {
        const id = param(req, 'id');
        await updateState(host, host.userId(req), (s) => {
            s.cast = s.cast.filter((x) => x.id !== id);
            delete s.characters[id];
        });
        return ownView(host, host.userId(req));
    }));
    router.put('/catalog', route('saving the catalog', async (req) => {
        const catalog = sanitizeCatalog(bodyOf(req).catalog);
        const state = await updateState(host, host.userId(req), (s) => {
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
