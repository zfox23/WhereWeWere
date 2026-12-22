"use strict";
/**
 * Band Class — one person's class: the document they (and the LLM) have made
 * of it, the spans of its members, and the class as its page shows it, to
 * its owner or to somebody else.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.segmentRange = void 0;
exports.loadState = loadState;
exports.saveState = saveState;
exports.updateState = updateState;
exports.resolveSegments = resolveSegments;
exports.nextDay = nextDay;
exports.memberSpans = memberSpans;
exports.forgetMembers = forgetMembers;
exports.classOf = classOf;
exports.ownView = ownView;
exports.viewFor = viewFor;
exports.classHas = classHas;
const core_1 = require("../core");
const tableOf = (host) => {
    const t = host.classTable ?? 'band_classes';
    if (!/^[a-z_][a-z0-9_]*$/.test(t))
        throw new Error(`Not a table name: ${t}`);
    return t;
};
// --- the document ---------------------------------------------------------------
async function loadState(host, personId, db = host.db) {
    const row = (await db.query(`SELECT state FROM ${tableOf(host)} WHERE user_id = $1`, [personId])).rows[0];
    return row ? (0, core_1.sanitizeState)(row.state) : { ...core_1.EMPTY_STATE, characters: {}, guests: [], catalog: {} };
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
    const spans = resolved.segments.map((s) => ({
        id: s.id,
        kind: s.kind,
        from: `${s.start}-01`,
        to: monthEnd(s.end),
        range: (0, exports.segmentRange)(s),
    }));
    for (const g of state.guests) {
        spans.push({
            id: g.id,
            kind: 'guest',
            from: g.from,
            to: g.to,
            range: { id: g.id, from: g.from, to: nextDay(g.to), songs: g.songs, artists: g.artists },
        });
    }
    spans.sort((a, b) => a.from.localeCompare(b.from) || (a.kind === 'guest' ? 1 : 0) - (b.kind === 'guest' ? 1 : 0));
    return { spans, resolved };
}
async function gather(host, personId) {
    const state = await loadState(host, personId);
    const { spans, resolved } = await memberSpans(host, personId, state);
    const stats = await host.music.stats(personId, spans.map((s) => s.range));
    host.music.warm?.(personId, stats.values());
    const members = spans.map((s) => ({
        id: s.id,
        kind: s.kind,
        from: s.from,
        to: s.to,
        stats: stats.get(s.id),
        character: (0, core_1.characterOf)(state, s.id),
        ...(s.kind === 'guest' ? { guest: state.guests.find((g) => g.id === s.id) } : {}),
    }));
    return { state, spans, members, resolved };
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
const defaultTitle = (w) => (w.resolved.firstMonth ? `Room ${w.resolved.firstMonth.slice(0, 4)}` : 'Room');
/** The class for its owner, everything in it. */
async function ownView(host, personId) {
    forgetMembers(personId);
    const [whole, llm, job, people] = await Promise.all([
        classOf(host, personId),
        host.llm(personId),
        host.jobs.activeDraft(personId),
        host.people.byIds([personId]),
    ]);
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
    };
}
/**
 * The class for somebody else. Built up from what may be seen, never cut
 * down from everything, so something added to a class stays private until
 * it's let through here: no margin notes, no plan, no catalog, no errors.
 */
async function viewFor(host, ownerId, owner, see) {
    const whole = await classOf(host, ownerId);
    const shown = see.members ? whole.members.filter((m) => see.members.includes(m.id)) : whole.members;
    return {
        access: see.access,
        owner,
        stories: see.stories,
        others: whole.members.length - shown.length,
        state: { ...core_1.EMPTY_STATE, characters: {}, guests: [], catalog: {}, title: whole.state.title, subtitle: whole.state.subtitle },
        default_title: defaultTitle(whole),
        first_month: null,
        last_month: null,
        detected: [],
        custom_segments: false,
        members: shown.map((m) => {
            const { name, title, instrument, look, scene, moods, sections } = m.character;
            const s = m.stats;
            return {
                id: m.id,
                kind: m.kind,
                from: m.from,
                to: m.to,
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
                    moods,
                    sections: see.stories ? sections : { who: '', life: '', music: '', ending: '' },
                    note: '',
                    edited: [],
                    drafted_at: null,
                    draft_error: null,
                },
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
            ? m.stats.top_songs.some((s) => s.art_id === what.art) || m.stats.top_albums.some((a) => a.art_id === what.art)
            : m.stats.top_songs.some((s) => s.song_key === what.song)));
}
