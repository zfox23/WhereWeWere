"use strict";
/**
 * Band Class — one person's class: the document they (and the LLM) have made
 * of it, the spans of its members, and the class as its page shows it, to
 * its owner or to somebody else.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.noStats = exports.segmentRange = void 0;
exports.loadState = loadState;
exports.saveState = saveState;
exports.updateState = updateState;
exports.openClassFile = openClassFile;
exports.resolveSegments = resolveSegments;
exports.nextDay = nextDay;
exports.memberSpans = memberSpans;
exports.forgetMembers = forgetMembers;
exports.classOf = classOf;
exports.rerollSong = rerollSong;
exports.rerollAll = rerollAll;
exports.ownView = ownView;
exports.viewFor = viewFor;
exports.classHas = classHas;
const node_crypto_1 = require("node:crypto");
const core_1 = require("../core");
const http_1 = require("./http");
const tableOf = (host) => {
    const t = host.classTable ?? 'band_classes';
    if (!/^[a-z_][a-z0-9_]*$/.test(t))
        throw new Error(`Not a table name: ${t}`);
    return t;
};
// --- the document ---------------------------------------------------------------
async function loadState(host, personId, db = host.db) {
    const row = (await db.query(`SELECT state FROM ${tableOf(host)} WHERE user_id = $1`, [personId])).rows[0];
    return row ? (0, core_1.sanitizeState)(row.state) : { ...core_1.EMPTY_STATE, characters: {}, guests: [], cast: [], catalog: {} };
}
async function saveState(host, personId, state, db = host.db) {
    await db.query(`INSERT INTO ${tableOf(host)} (user_id, state, updated_at) VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (user_id) DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()`, [personId, JSON.stringify((0, core_1.sanitizeState)(state))]);
    forgetMembers(personId);
}
/**
 * Change the stored document under a row lock, so two quick edits (a typed
 * name, then a picked outfit) can't overwrite each other.
 */
async function updateState(host, personId, change) {
    const table = tableOf(host);
    const next = await host.db.transaction(async (db) => {
        await db.query(`INSERT INTO ${table} (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [personId]);
        const row = (await db.query(`SELECT state FROM ${table} WHERE user_id = $1 FOR UPDATE`, [personId])).rows[0];
        const current = (0, core_1.sanitizeState)(row?.state);
        const changed = (0, core_1.sanitizeState)(change(current) ?? current);
        await db.query(`UPDATE ${table} SET state = $2::jsonb, updated_at = NOW() WHERE user_id = $1`, [personId, JSON.stringify(changed)]);
        return changed;
    });
    forgetMembers(personId);
    return next;
}
/**
 * Make somebody's class what a class file says. Without `replace` it won't
 * write over anyone they've already written. Eras found in the listening keep
 * their stories, and step out while the class is only the file's.
 */
async function openClassFile(host, personId, file, replace = false) {
    const read = (0, core_1.readClassFile)(file);
    if ('error' in read)
        throw new http_1.Refusal(400, read.error);
    return updateState(host, personId, (s) => {
        const written = Object.keys(read.characters).filter((id) => s.characters[id]?.drafted_at || s.characters[id]?.edited.length).length;
        const guests = s.guests.filter((g) => !read.guests.some((x) => x.id === g.id)).length;
        if ((written || guests) && !replace)
            throw new http_1.Refusal(409, `That would ${[written && `write over ${written} of the characters already here`, guests && `remove ${guests} guest${guests === 1 ? '' : 's'}`].filter(Boolean).join(' and ')}.`);
        s.title = read.title;
        s.subtitle = read.subtitle;
        s.open_notes = read.open_notes;
        s.cast = read.cast;
        s.guests = read.guests;
        s.cast_only = read.cast.length > 0;
        if (read.intro && (replace || !(0, core_1.hasIntro)(s.intro)))
            s.intro = read.intro;
        Object.assign(s.characters, read.characters);
    });
}
/** The segments in use (the owner's, or detected) with their last months. */
async function resolveSegments(host, personId, state) {
    const months = await host.music.months(personId);
    const played = months.filter((m) => m.plays > 0);
    const firstMonth = played[0]?.month ?? null;
    const lastMonth = played[played.length - 1]?.month ?? null;
    const detected = (0, core_1.detectEras)(months);
    const base = state.segments ?? detected;
    const segments = base.map((s, i) => ({ ...s, end: (0, core_1.segmentSpan)(base, i, lastMonth ?? s.start).end }));
    return { segments, detected, firstMonth, lastMonth };
}
/** The stats range of a segment. */
const segmentRange = (s) => ({ id: s.id, from: `${s.start}-01`, to: `${(0, core_1.nextMonth)(s.end)}-01` });
exports.segmentRange = segmentRange;
/** The day after YYYY-MM-DD. */
function nextDay(d) {
    return new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}
/** The last day of YYYY-MM. */
const monthEnd = (m) => new Date(Date.parse(`${(0, core_1.nextMonth)(m)}-01T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
/** Every member's span, in class order (guests by their start, after the era they start in). */
async function memberSpans(host, personId, state) {
    const resolved = await resolveSegments(host, personId, state);
    const spans = (state.cast_only ? [] : resolved.segments.filter((s) => !state.cast.some((c) => c.id === s.id))).map((s) => ({
        id: s.id,
        kind: s.kind,
        from: `${s.start}-01`,
        to: monthEnd(s.end),
        range: (0, exports.segmentRange)(s),
        ranges: [(0, exports.segmentRange)(s)],
    }));
    for (const g of state.guests) {
        const range = { id: g.id, from: g.from, to: nextDay(g.to), songs: g.songs, artists: g.artists };
        spans.push({ id: g.id, kind: 'guest', from: g.from, to: g.to, range, ranges: [range] });
    }
    spans.sort((a, b) => a.from.localeCompare(b.from) || (a.kind === 'guest' ? 1 : 0) - (b.kind === 'guest' ? 1 : 0));
    // Those put in by hand come after, in the order they were put.
    for (const c of state.cast) {
        const ranges = c.spans.map((s) => ({ id: c.id, from: s.from, to: nextDay(s.to) }));
        spans.push({ id: c.id, kind: c.kind, from: c.spans[0]?.from ?? '', to: c.spans.at(-1)?.to ?? '', range: ranges[0] ?? { id: c.id, from: '1000-01-01', to: '1000-01-02' }, ranges, cast: c });
    }
    return { spans, resolved };
}
const noStats = () => ({
    plays: 0, hours: 0, songs: 0, artists: 0, days: 0, first_play: null, last_play: null, busiest_day: null, peak_hour: null,
    top_songs: [], top_artists: [], top_albums: [], genres: [], new_artists: [],
});
exports.noStats = noStats;
/** Someone's music, their own song first when they have one. */
const withSong = (s, own) => own ? { ...s, top_songs: [s.top_songs.find((t) => t.song_key === own.song_key) ?? own, ...s.top_songs.filter((t) => t.song_key !== own.song_key)] } : s;
/** Someone's playlist: the one that's kept, or until then a draw that comes out the same every time. */
const mixOf = (state, id, top) => {
    const { mix } = (0, core_1.characterOf)(state, id);
    return mix.length ? mix : (0, core_1.drawMix)(top, (0, core_1.seededHash)(id)).map((s) => s.song_key);
};
async function gather(host, personId) {
    const state = await loadState(host, personId);
    const { spans, resolved } = await memberSpans(host, personId, state);
    const stats = await host.music.stats(personId, spans.flatMap((s) => s.ranges));
    const singers = spans.flatMap((s) => (s.cast?.song ? [{ id: s.id, song: s.cast.song }] : []));
    const found = singers.length && host.music.find ? await host.music.find(personId, singers.map((x) => x.song)) : [];
    const songs = new Map(singers.map((x, i) => [x.id, found[i]]));
    const tops = new Map(spans.map((s) => [s.id, stats.get(s.id)?.top_songs ?? []]));
    const withList = (s, list) => {
        const all = stats.get(s.id) ?? (0, exports.noStats)();
        return withSong({ ...all, top_songs: (0, core_1.songsFor)(all.top_songs, list) }, songs.get(s.id));
    };
    const statsOf = new Map(spans.map((s) => [s.id, withList(s, mixOf(state, s.id, tops.get(s.id)))]));
    // (What's said of their listening is of what was played, whatever's on their playlist.)
    const played = new Map(spans.map((s) => [s.id, withList(s, [])]));
    host.music.warm?.(personId, statsOf.values());
    const eras = spans.filter((s) => s.kind === 'era');
    const members = spans.map((s) => ({
        id: s.id,
        kind: s.kind,
        from: s.from,
        to: s.to,
        stats: statsOf.get(s.id),
        character: (0, core_1.characterOf)(state, s.id),
        auto: (0, core_1.writeUp)(played.get(s.id), s.kind === 'era' ? (played.get(eras[eras.indexOf(s) - 1]?.id) ?? null) : null),
        ...(s.cast ? { cast: { era: s.cast.era } } : {}),
        ...(s.kind === 'guest' ? { guest: state.guests.find((g) => g.id === s.id) } : {}),
    }));
    return { state, spans, members, resolved, tops, played };
}
const KEEP_MS = 2 * 60_000;
const kept = new Map();
/** Which changes have happened, so work begun before one isn't kept after it. */
function forgetMembers(personId) {
    kept.delete(personId);
}
/** Someone's class, kept for a couple of minutes: a camp and its pictures and songs ask for it again and again. */
function classOf(host, personId) {
    const hit = kept.get(personId);
    if (hit && Date.now() - hit.at < KEEP_MS)
        return hit.whole;
    const whole = gather(host, personId);
    kept.set(personId, { at: Date.now(), whole });
    whole.catch(() => {
        if (kept.get(personId)?.whole === whole)
            kept.delete(personId);
    });
    if (kept.size > 100)
        kept.delete(kept.keys().next().value);
    return whole;
}
/** How many songs that nobody's looked for a preview of to look for, before one will do without. */
const LOOKED_FOR = 3;
/**
 * Swap a song on someone's list for another of their era's most played:
 * one that can be heard, if there's one to be found. The list is theirs from
 * then on.
 */
async function rerollSong(host, personId, id, songKey) {
    const { state, tops } = await classOf(host, personId);
    const top = tops.get(id);
    if (!top)
        throw new http_1.Refusal(404, 'Nobody by that name in this class');
    const chosen = mixOf(state, id, top);
    if (!(0, core_1.songsFor)(top, chosen).some((s) => s.song_key === songKey))
        throw new http_1.Refusal(400, 'That song isn’t one of theirs to change');
    const could = (0, core_1.shuffled)((0, core_1.couldPlay)(top, chosen), (s) => s.song_key, (0, node_crypto_1.randomInt)(2 ** 31));
    if (!could.length)
        throw new http_1.Refusal(409, 'There’s nothing else to pick from: every song of this era is on the list');
    let next = could.find((s) => s.preview || !s.looked_up) ?? could[0];
    let looked = 0;
    for (const s of could) {
        if (s.preview) {
            next = s;
            break;
        }
        if (s.looked_up || !host.music.preview || looked >= LOOKED_FOR)
            continue;
        looked++;
        if (await host.music.preview(personId, s).catch(() => null)) {
            next = s;
            break;
        }
    }
    await updateState(host, personId, (s) => {
        const c = (0, core_1.characterOf)(s, id);
        const list = (0, core_1.songsFor)(top, mixOf(s, id, top)).map((x) => x.song_key);
        const at = list.indexOf(songKey);
        if (at < 0 || list.includes(next.song_key))
            return;
        list[at] = next.song_key;
        s.characters[id] = { ...c, mix: list };
    });
}
/** How many songs to look for previews of while drawing a playlist afresh. */
const LOOKED_FOR_ALL = 20;
/** Draw all of someone's playlist again, of songs that can be heard as far as there's time to find out. */
async function rerollAll(host, personId, id) {
    const { state, tops } = await classOf(host, personId);
    let top = tops.get(id);
    if (!top)
        throw new http_1.Refusal(404, 'Nobody by that name in this class');
    const before = new Set((0, core_1.songsFor)(top, mixOf(state, id, top)).map((s) => s.song_key));
    const seed = (0, node_crypto_1.randomInt)(2 ** 31);
    let drawn = (0, core_1.drawMix)(top, seed);
    for (let i = 0; i < LOOKED_FOR_ALL && host.music.preview; i++) {
        const next = drawn.find((s) => !s.looked_up);
        if (!next)
            break;
        const preview = await host.music.preview(personId, next).catch(() => null);
        if (preview === null)
            break; // not just now: the rest are looked up in the background
        top = top.map((s) => (s === next ? { ...s, preview, looked_up: true } : s));
        drawn = (0, core_1.drawMix)(top, seed);
    }
    if (drawn.every((s) => before.has(s.song_key)))
        throw new http_1.Refusal(409, 'There’s nothing else to pick from: too few songs were played enough in this era');
    await updateState(host, personId, (s) => {
        s.characters[id] = { ...(0, core_1.characterOf)(s, id), mix: drawn.map((x) => x.song_key) };
    });
}
/**
 * Keep the playlists that have settled: each song on them has been looked for
 * (one with no preview has made way), and the era is over or has songs enough.
 */
async function keepMixes(host, personId, { state, spans, tops }) {
    const today = new Date().toISOString().slice(0, 10);
    const settled = new Map();
    for (const { id, to } of spans) {
        const top = tops.get(id) ?? [];
        if (!top.length || (0, core_1.characterOf)(state, id).mix.length || (to >= today && top.length < core_1.DRAW_FROM))
            continue;
        const drawn = (0, core_1.drawMix)(top, (0, core_1.seededHash)(id));
        if (drawn.every((s) => s.looked_up))
            settled.set(id, drawn.map((s) => s.song_key));
    }
    if (!settled.size)
        return;
    await updateState(host, personId, (s) => {
        for (const [id, mix] of settled) {
            const c = (0, core_1.characterOf)(s, id);
            if (!c.mix.length)
                s.characters[id] = { ...c, mix };
        }
    });
}
const defaultTitle = (w) => (w.resolved.firstMonth ? `Room ${w.resolved.firstMonth.slice(0, 4)}` : 'Room');
/** The class for its owner, everything in it. */
async function ownView(host, personId) {
    forgetMembers(personId);
    const [whole, llm, job, people, constellation] = await Promise.all([
        classOf(host, personId),
        host.llm(personId),
        host.jobs.activeDraft(personId),
        host.people.byIds([personId]),
        host.searches?.any(personId) ?? false,
    ]);
    await keepMixes(host, personId, whole);
    return {
        access: 'owner',
        owner: people[0] ?? null,
        stories: true,
        others: 0,
        state: whole.state,
        default_title: defaultTitle(whole),
        first_month: whole.resolved.firstMonth,
        last_month: whole.resolved.lastMonth,
        detected: whole.resolved.detected,
        custom_segments: whole.state.segments !== null,
        members: whole.members,
        llm_configured: llm !== null,
        draft_job_id: job,
        ...(constellation ? { constellation } : {}),
    };
}
/**
 * The class for somebody else. Built up from what may be seen, never cut
 * down from everything, so something added to a class stays private until
 * it's let through here: no plan, no catalog, no errors, and no margin notes
 * or write-up of the data unless the owner opened those to visitors (through
 * a link, only the margin notes, and only if the link says so).
 */
async function viewFor(host, ownerId, owner, see) {
    const whole = await classOf(host, ownerId);
    const shown = see.members ? whole.members.filter((m) => see.members.includes(m.id)) : whole.members;
    const notes = see.access === 'visitor' && whole.state.open_notes;
    const margins = notes || (see.access === 'link' && see.notes === true);
    const here = new Set(shown.map((m) => m.id));
    return {
        access: see.access,
        owner,
        stories: see.stories,
        others: whole.members.length - shown.length,
        state: { ...core_1.EMPTY_STATE, characters: {}, guests: [], cast: [], catalog: {}, title: whole.state.title, subtitle: whole.state.subtitle, cast_only: whole.state.cast_only, open_notes: notes, open_journal: see.access === 'visitor' && whole.state.open_journal, intro: (0, core_1.introFor)(whole.state.intro, here) },
        default_title: defaultTitle(whole),
        first_month: null,
        last_month: null,
        detected: [],
        custom_segments: false,
        members: shown.map((m) => {
            const { name, title, instrument, look, scene, rounds, moods, sections, headings, details, blurb, highlights, data, note, captions } = m.character;
            const s = m.stats;
            return {
                id: m.id,
                kind: m.kind,
                from: m.from,
                to: m.to,
                ...(m.cast ? { cast: m.cast } : {}),
                stats: {
                    plays: s.plays,
                    hours: s.hours,
                    songs: s.songs,
                    artists: s.artists,
                    days: s.days,
                    first_play: null,
                    last_play: null,
                    // Which day, and which hours, are nobody's business but a guest's.
                    busiest_day: see.access === 'visitor' ? s.busiest_day : null,
                    peak_hour: see.access === 'visitor' ? s.peak_hour : null,
                    top_songs: s.top_songs.map(({ album_ref: _ref, ...t }) => t),
                    top_artists: s.top_artists,
                    top_albums: s.top_albums.map(({ album_ref: _ref, ...t }) => t),
                    genres: s.genres,
                    new_artists: s.new_artists,
                },
                character: {
                    name,
                    title,
                    instrument,
                    look,
                    scene,
                    // Where they go, but why only with the stories; and nobody who isn't shown is so much as hinted at.
                    rounds: {
                        haunts: rounds.haunts.map((h) => ({ ...h, why: see.stories ? h.why : '' })),
                        company: rounds.company.filter((c) => here.has(c.id) && (see.stories || !c.uneasy)),
                        held: rounds.held,
                        edited: false,
                    },
                    moods,
                    sections: see.stories ? sections : { who: '', life: '', music: '', ending: '' },
                    headings: see.stories ? headings : {},
                    details: see.stories ? details : [],
                    blurb: see.stories ? blurb : '',
                    highlights: see.stories ? highlights : [],
                    data: notes ? data : '',
                    note: margins ? note : '',
                    captions: margins ? captions : [],
                    told: [],
                    interview: null,
                    mix: [],
                    edited: [],
                    drafted_at: null,
                    since: null,
                    draft_error: null,
                },
                auto: { highlights: m.auto?.highlights ?? [], data: notes ? (m.auto?.data ?? '') : '' },
            };
        }),
        llm_configured: false,
        draft_job_id: null,
    };
}
/** Whether a cover or a song belongs to one of these members (all of the class when not given). */
async function classHas(host, ownerId, what, members) {
    const whole = await classOf(host, ownerId);
    return whole.members.some((m) => (!members || members.includes(m.id)) &&
        (what.art !== undefined
            ? [...m.stats.top_songs, ...(whole.played.get(m.id)?.top_songs ?? [])].some((s) => s.art_id === what.art) || m.stats.top_albums.some((a) => a.art_id === what.art)
            : m.stats.top_songs.some((s) => s.song_key === what.song)));
}
