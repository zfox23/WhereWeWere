"use strict";
/**
 * Band Class — a class as a file: the one shape for a class written here, by
 * hand, or anywhere else. Everything somebody reads on a student's page is in
 * it; the plays themselves aren't.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLASS_FORMAT = void 0;
exports.toClassFile = toClassFile;
exports.readClassFile = readClassFile;
const state_1 = require("./state");
const intro_1 = require("./intro");
exports.CLASS_FORMAT = 'band-class';
/** One's own class as a file. What the page works out for itself is written in. */
function toClassFile(view) {
    const cast = new Map(view.state.cast.map((c) => [c.id, c]));
    return {
        format: exports.CLASS_FORMAT,
        version: 1,
        title: view.state.title ?? view.default_title,
        subtitle: view.state.subtitle ?? '',
        open_notes: view.state.open_notes,
        ...((0, intro_1.hasIntro)(view.state.intro) ? { intro: introOnly(view.state.intro) } : {}),
        members: view.members.map((m) => {
            const { edited: _e, drafted_at: _d, since: _s, draft_error: _x, told: _t, interview: _i, ...character } = m.character;
            const c = cast.get(m.id);
            return {
                id: m.id,
                kind: m.kind,
                era: c?.era ?? '',
                spans: c?.spans ?? (m.from ? [{ from: m.from, to: m.to }] : []),
                song: c?.song ?? null,
                ...character,
                highlights: character.highlights.length ? character.highlights : (m.auto?.highlights ?? []),
                data: character.data || (m.auto?.data ?? ''),
                ...(m.guest ? { guest: { songs: m.guest.songs, artists: m.guest.artists } } : {}),
            };
        }),
    };
}
/** Without what was asked for it, which has real things in it. */
const introOnly = ({ asks: _a, asked_at: _t, ...rest }) => ({ ...rest, finds: (0, intro_1.shownFinds)({ ...rest }) });
/** A class from a file, or why it isn't one. Nobody is left out quietly. */
function readClassFile(raw) {
    const r = (raw && typeof raw === 'object' ? raw : {});
    if (r.format !== exports.CLASS_FORMAT || !Array.isArray(r.members))
        return { error: 'That isn’t a Band Class file.' };
    if (r.version !== 1)
        return { error: 'That file is from a newer Band Class.' };
    if (!r.members.length)
        return { error: 'There’s nobody in that class.' };
    if (r.members.length > state_1.LIMITS.cast)
        return { error: `At most ${state_1.LIMITS.cast} members.` };
    const out = {
        title: (0, state_1.cleanText)(r.title, state_1.LIMITS.title) || null,
        subtitle: (0, state_1.cleanText)(r.subtitle, state_1.LIMITS.subtitle) || null,
        open_notes: r.open_notes === true,
        cast: [],
        guests: [],
        characters: {},
        intro: (0, intro_1.sanitizeIntro)(r.intro),
    };
    const now = new Date().toISOString();
    for (const [i, m] of r.members.entries()) {
        const x = (m && typeof m === 'object' ? m : {});
        const who = (0, state_1.cleanText)(x.name, state_1.LIMITS.name) || `Member ${i + 1}`;
        if (!(0, state_1.isSegmentId)(x.id))
            return { error: `${who} has no usable id (small letters, digits and dashes).` };
        if (out.characters[x.id])
            return { error: `Two members have the id ${x.id}.` };
        if (x.kind === 'guest') {
            const span = (Array.isArray(x.spans) ? x.spans[0] : null);
            const guest = (0, state_1.sanitizeGuest)({ id: x.id, from: span?.from, to: span?.to, ...(x.guest && typeof x.guest === 'object' ? x.guest : {}) });
            if (!guest)
                return { error: `${who} is a guest without dates, or songs or artists.` };
            out.guests.push(guest);
        }
        else {
            const c = (0, state_1.sanitizeCastMember)(x);
            if (!c)
                return { error: `${who} needs a kind (era, interlude or junior) and, unless a junior, dates.` };
            out.cast.push(c);
        }
        // What came in a file was chosen by somebody: a redraft leaves it alone.
        out.characters[x.id] = { ...(0, state_1.sanitizeCharacter)(x, (0, state_1.defaultCharacter)(x.id)), told: [], interview: null, edited: [...state_1.CHARACTER_FIELDS], drafted_at: now, since: now, draft_error: null };
    }
    return out;
}
