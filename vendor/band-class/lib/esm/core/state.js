/**
 * Band Class — what the user (and the LLM) have made of their class, stored
 * as one JSON document per user (`music_band.state`), and the rules that keep
 * it sound. Shared by the server (validation on write) and the client (types,
 * defaults).
 *
 * The music itself isn't stored here: eras are spans of months, and their
 * statistics are worked out from the plays whenever the class is opened.
 */
import { sanitizeIntro } from './intro';
import { marginOf, sanitizeCaptions, sanitizeInterview, sanitizeTold } from './margin';
import { PLAYLIST } from './playlist';
import { ACCESSORIES, HAIR_COLORS, HAIR_STYLES, INSTRUMENTS, KITS, MODIFIER_GROUPS, OUTFITS, SKIN_TONES, LOOK_KINDS, BUILDS, HEIGHTS, BOTTOMS, SHOES, cleanExtras, STORY_SECTIONS, CATALOG, COLOUR_PARTS, FORMS, cleanModifiers, inCatalog, } from './catalog';
export const noRounds = () => ({ haunts: [], company: [], held: null, edited: false });
/** Fields a student has; the ones in `edited` are the user's and a redraft leaves them alone. */
export const CHARACTER_FIELDS = ['name', 'title', 'instrument', 'look', 'scene', 'moods', 'details', 'who', 'life', 'music', 'ending'];
export const EMPTY_STATE = { title: null, subtitle: null, segments: null, characters: {}, guests: [], cast: [], cast_only: false, open_notes: false, open_journal: false, catalog: {}, lore: null, intro: null };
export const LIMITS = {
    title: 80,
    subtitle: 140,
    name: 60,
    charTitle: 80,
    section: 8000,
    heading: 60,
    details: 8,
    detailLabel: 40,
    detail: 500,
    blurb: 300,
    highlights: 5,
    highlight: 300,
    data: 6000,
    era: 120,
    cast: 60,
    note: 4000,
    moods: 6,
    moodWord: 24,
    segments: 80,
    guests: 40,
    guestSongs: 25,
    guestArtists: 10,
    label: 60,
    hint: 200,
    premise: 2000,
    threads: 8,
    thread: 400,
    lore: 700,
    essence: 6000,
    places: 30,
    haunts: 5,
    why: 200,
    company: 12,
};
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ID_RE = /^[a-z0-9-]{1,40}$/;
export const isMonth = (v) => typeof v === 'string' && MONTH_RE.test(v);
export const isDay = (v) => typeof v === 'string' && DAY_RE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
export const isSegmentId = (v) => typeof v === 'string' && ID_RE.test(v);
/** Text from the user: trimmed, control characters gone, at most `max` characters. */
export function cleanText(v, max, multiline = false) {
    if (typeof v !== 'string')
        return '';
    const t = multiline ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '') : v.replace(/[\u0000-\u001f\u007f]+/g, ' ');
    return t.trim().slice(0, max);
}
/** A small, stable hash of a string (FNV-1a). */
export function hashString(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
}
/** Whoever isn't written yet gets one of the first so many rooms. Never more as rooms are added (at the end of the list), or everyone would move. */
const DEALT = 36;
/** Before the LLM (or the user) has said otherwise: a look and room chosen from the id. */
export function defaultCharacter(id) {
    const h = hashString(id);
    const r = (salt, n) => ((h ^ Math.imul(salt + 1, 2654435761)) >>> 0) % n;
    return {
        name: '',
        title: '',
        instrument: INSTRUMENTS[r(1, INSTRUMENTS.length)].id,
        look: {
            outfit: OUTFITS[r(2, OUTFITS.length)].id,
            hair: HAIR_STYLES[r(3, HAIR_STYLES.length)].id,
            hairColor: HAIR_COLORS[r(4, 8)].id, // natural colours first
            accessory: r(5, 3) === 0 ? 'none' : ACCESSORIES[r(6, ACCESSORIES.length)].id,
            skin: r(7, SKIN_TONES.length),
            build: BUILDS[r(15, BUILDS.length)].id,
            height: HEIGHTS[r(16, HEIGHTS.length)].id,
            bottom: BOTTOMS[r(17, BOTTOMS.length)].id,
            shoes: SHOES[r(18, SHOES.length)].id,
            layer: 'none',
            pattern: 'plain',
            facialHair: 'none',
            hairColor2: 'none',
            model: 'classic',
            finish: 'album',
            extras: [],
            form: 'person',
            colours: {},
        },
        scene: {
            kit: KITS[r(8, DEALT)].id,
            modifiers: cleanModifiers([
                MODIFIER_GROUPS[0].items[r(9, 4)].id,
                MODIFIER_GROUPS[1].items[r(10, 3) === 0 ? r(11, MODIFIER_GROUPS[1].items.length) : 0].id,
                MODIFIER_GROUPS[2].items[r(12, MODIFIER_GROUPS[2].items.length)].id,
                MODIFIER_GROUPS[3].items[r(13, MODIFIER_GROUPS[3].items.length)].id,
                MODIFIER_GROUPS[3].items[r(14, MODIFIER_GROUPS[3].items.length)].id,
            ]),
        },
        rounds: noRounds(),
        moods: [],
        sections: { who: '', life: '', music: '', ending: '' },
        headings: {},
        details: [],
        blurb: '',
        highlights: [],
        data: '',
        note: '',
        captions: [],
        told: [],
        interview: null,
        mix: [],
        edited: [],
        drafted_at: null,
        since: null,
        draft_error: null,
    };
}
/** A junior before anything is known of them: small, with a rattle. */
export function defaultJunior(id) {
    const c = defaultCharacter(id);
    return { ...c, instrument: 'rattle', look: { ...c.look, form: 'child', facialHair: 'none', layer: 'none', accessory: 'none' } };
}
/** Someone started over: nothing left of who they were but what's in the margin, and the songs picked for them. */
export function startedOver(current, id, kind) {
    return { ...(kind === 'junior' ? defaultJunior(id) : defaultCharacter(id)), ...marginOf(current), mix: current.mix };
}
/**
 * Whether redrafting the whole class takes this member too. Someone put in by
 * hand is written only when asked for, so not before they've been; and what
 * came whole in a class file is somebody's finished writing (each can still be
 * redrafted from their own page).
 */
export function inClassRedraft(m) {
    return !m.cast || (!!m.character.drafted_at && !CHARACTER_FIELDS.every((f) => m.character.edited.includes(f)));
}
/** The parts of a story each kind of member has. */
export const storyPartsOf = (kind) => kind === 'junior' ? ['who'] : kind === 'interlude' ? ['who', 'ending'] : STORY_SECTIONS.map((s) => s.id);
function cleanMoods(v) {
    if (!Array.isArray(v))
        return [];
    const out = [];
    for (const m of v) {
        const word = cleanText(Array.isArray(m) ? m[0] : m?.word, LIMITS.moodWord).toLowerCase();
        const n = Math.round(Number(Array.isArray(m) ? m[1] : m?.level));
        if (!word || out.some(([w]) => w === word))
            continue;
        out.push([word, Number.isFinite(n) ? Math.min(5, Math.max(1, n)) : 3]);
        if (out.length >= LIMITS.moods)
            break;
    }
    return out;
}
function cleanColours(v) {
    const r = v;
    return Object.fromEntries(COLOUR_PARTS.map(({ id }) => [id, r[id]]).filter(([, c]) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)));
}
/** Pairs, or an object (as the LLM replies). */
function cleanDetails(v) {
    const out = [];
    for (const pair of Array.isArray(v) ? v : Object.entries(v)) {
        if (!Array.isArray(pair))
            continue;
        const label = cleanText(pair[0], LIMITS.detailLabel);
        const line = cleanText(pair[1], LIMITS.detail);
        if (label && line && !out.some(([l]) => l === label))
            out.push([label, line]);
        if (out.length >= LIMITS.details)
            break;
    }
    return out;
}
const DAY_MS = 86_400_000;
/** Rooms and hours from anywhere; what isn't said stays as in `base`. */
export function sanitizeRounds(raw, base) {
    const r = (raw && typeof raw === 'object' ? raw : {});
    const hour = (v) => (typeof v === 'number' && Number.isFinite(v) ? ((Math.round(v) % 24) + 24) % 24 : null);
    const haunts = [];
    for (const x of Array.isArray(r.haunts) ? r.haunts : base.haunts) {
        const { kit, why, from, to } = (x && typeof x === 'object' ? x : {});
        const [a, b] = [hour(from), hour(to)];
        if (!inCatalog('kits', kit) || a === null || b === null || haunts.some((h) => h.kit === kit))
            continue;
        haunts.push({ kit, why: cleanText(why, LIMITS.why), from: a, to: b });
        if (haunts.length >= LIMITS.haunts)
            break;
    }
    const company = [];
    for (const x of Array.isArray(r.company) ? r.company : base.company) {
        const { id, uneasy } = (x && typeof x === 'object' ? x : {});
        if (!isSegmentId(id) || company.some((c) => c.id === id))
            continue;
        company.push({ id, uneasy: uneasy === true });
        if (company.length >= LIMITS.company)
            break;
    }
    let held = base.held;
    if ('held' in r) {
        const { kit, at, until } = (r.held && typeof r.held === 'object' ? r.held : {});
        const since = typeof at === 'number' && Number.isFinite(at) ? at : null;
        const good = until === null || (typeof until === 'number' && since !== null && until > since && until <= since + DAY_MS);
        held = inCatalog('kits', kit) && since !== null && good ? { kit, at: since, until: until } : null;
    }
    return { haunts, company, held, edited: typeof r.edited === 'boolean' ? r.edited : base.edited };
}
/**
 * A character from anywhere (the database, a backup, a PATCH merged over
 * the stored one, the LLM): every field present and valid, falling back to
 * `base` field by field.
 */
export function sanitizeCharacter(raw, base) {
    const r = (raw && typeof raw === 'object' ? raw : {});
    const look = (r.look && typeof r.look === 'object' ? r.look : {});
    const scene = (r.scene && typeof r.scene === 'object' ? r.scene : {});
    const sections = (r.sections && typeof r.sections === 'object' ? r.sections : {});
    const text = (v, max, fallback, multiline = false) => (typeof v === 'string' ? cleanText(v, max, multiline) : fallback);
    const skin = Number(look.skin);
    const parts = Object.fromEntries(Object.keys(LOOK_KINDS).map((k) => [k, inCatalog(LOOK_KINDS[k], look[k]) ? look[k] : base.look[k]]));
    return {
        name: text(r.name, LIMITS.name, base.name),
        title: text(r.title, LIMITS.charTitle, base.title),
        instrument: inCatalog('instruments', r.instrument) ? r.instrument : base.instrument,
        look: {
            ...parts,
            hairColor2: look.hairColor2 === 'none' || inCatalog('hairColors', look.hairColor2) ? look.hairColor2 : base.look.hairColor2,
            extras: cleanExtras(Array.isArray(look.extras) ? look.extras : base.look.extras, parts.accessory),
            skin: Number.isInteger(skin) && skin >= 0 && skin < SKIN_TONES.length ? skin : base.look.skin,
            form: FORMS.includes(look.form) ? look.form : base.look.form,
            colours: look.colours && typeof look.colours === 'object' ? cleanColours(look.colours) : base.look.colours,
        },
        scene: {
            kit: inCatalog('kits', scene.kit) ? scene.kit : base.scene.kit,
            modifiers: Array.isArray(scene.modifiers) ? cleanModifiers(scene.modifiers) : base.scene.modifiers,
        },
        rounds: sanitizeRounds(r.rounds, base.rounds),
        moods: Array.isArray(r.moods) ? cleanMoods(r.moods) : base.moods,
        sections: Object.fromEntries(STORY_SECTIONS.map(({ id }) => [id, text(sections[id], LIMITS.section, base.sections[id], true)])),
        headings: r.headings && typeof r.headings === 'object'
            ? Object.fromEntries(STORY_SECTIONS.map(({ id }) => [id, cleanText(r.headings[id], LIMITS.heading)]).filter(([, h]) => h))
            : base.headings,
        details: r.details && typeof r.details === 'object' ? cleanDetails(r.details) : base.details,
        blurb: text(r.blurb, LIMITS.blurb, base.blurb),
        highlights: Array.isArray(r.highlights) ? r.highlights.map((h) => cleanText(h, LIMITS.highlight)).filter(Boolean).slice(0, LIMITS.highlights) : base.highlights,
        data: text(r.data, LIMITS.data, base.data, true),
        note: text(r.note, LIMITS.note, base.note, true),
        captions: Array.isArray(r.captions) ? sanitizeCaptions(r.captions) : base.captions,
        told: Array.isArray(r.told) ? sanitizeTold(r.told) : base.told,
        interview: r.interview === undefined ? base.interview : sanitizeInterview(r.interview),
        mix: Array.isArray(r.mix) ? [...new Set(r.mix.filter((k) => typeof k === 'string' && k.length > 0 && k.length <= 1000))].slice(0, PLAYLIST) : base.mix,
        edited: Array.isArray(r.edited)
            ? CHARACTER_FIELDS.filter((f) => r.edited.includes(f))
            : base.edited,
        drafted_at: typeof r.drafted_at === 'string' && !Number.isNaN(Date.parse(r.drafted_at)) ? r.drafted_at : r.drafted_at === null ? null : base.drafted_at,
        since: typeof r.since === 'string' && !Number.isNaN(Date.parse(r.since)) ? r.since : r.since === null ? null : base.since,
        draft_error: typeof r.draft_error === 'string' ? r.draft_error.slice(0, 300) : r.draft_error === null ? null : base.draft_error,
    };
}
/** Which fields a PATCH from the user changes (and so become theirs). */
export function editedFieldsOf(patch) {
    const out = [];
    if ('blurb' in patch)
        out.push('details');
    for (const f of ['name', 'title', 'instrument', 'look', 'scene', 'moods', 'details'])
        if (f in patch)
            out.push(f);
    const sections = patch.sections && typeof patch.sections === 'object' ? patch.sections : {};
    for (const { id } of STORY_SECTIONS)
        if (id in sections)
            out.push(id);
    return [...new Set(out)];
}
/**
 * Segments as the user left them: sorted, unique months, unique ids, and
 * never two interludes in a row (they merge). Null when there are none.
 */
export function sanitizeSegments(v) {
    if (!Array.isArray(v))
        return null;
    const seen = new Set();
    const months = new Set();
    const out = [];
    for (const s of v.slice(0, LIMITS.segments * 2)) {
        const r = (s && typeof s === 'object' ? s : {});
        if (!isSegmentId(r.id) || !isMonth(r.start) || seen.has(r.id) || months.has(r.start))
            continue;
        seen.add(r.id);
        months.add(r.start);
        out.push({ id: r.id, start: r.start, kind: r.kind === 'interlude' ? 'interlude' : 'era' });
    }
    out.sort((a, b) => a.start.localeCompare(b.start));
    const merged = out.filter((s, i) => !(s.kind === 'interlude' && out[i - 1]?.kind === 'interlude'));
    return merged.length ? merged.slice(0, LIMITS.segments) : null;
}
export function sanitizeGuest(v) {
    const r = (v && typeof v === 'object' ? v : {});
    if (!isSegmentId(r.id) || !isDay(r.from) || !isDay(r.to))
        return null;
    const [from, to] = r.from <= r.to ? [r.from, r.to] : [r.to, r.from];
    const songs = Array.isArray(r.songs)
        ? [...new Set(r.songs.filter((s) => typeof s === 'string' && s.length > 0 && s.length <= 500))].slice(0, LIMITS.guestSongs)
        : [];
    const artists = Array.isArray(r.artists)
        ? [...new Set(r.artists.map((a) => cleanText(a, 200)).filter(Boolean))].slice(0, LIMITS.guestArtists)
        : [];
    if (songs.length === 0 && artists.length === 0)
        return null;
    return { id: r.id, from, to, songs, artists };
}
export function sanitizeCastMember(v) {
    const r = (v && typeof v === 'object' ? v : {});
    if (!isSegmentId(r.id) || !['era', 'interlude', 'junior'].includes(r.kind))
        return null;
    const spans = (Array.isArray(r.spans) ? r.spans : [])
        .filter((s) => !!s && typeof s === 'object' && isDay(s.from) && isDay(s.to) && s.from <= s.to)
        .slice(0, 6)
        .map(({ from, to }) => ({ from, to }));
    // Only a junior can do without an era.
    if (!spans.length && r.kind !== 'junior')
        return null;
    const song = (r.song && typeof r.song === 'object' ? r.song : {});
    const title = cleanText(song.title, 200);
    return {
        id: r.id,
        kind: r.kind,
        era: cleanText(r.era, LIMITS.era),
        spans,
        song: title ? { title, artist: cleanText(song.artist, 200) } : null,
    };
}
export function sanitizeCatalog(v) {
    const r = (v && typeof v === 'object' ? v : {});
    const out = {};
    for (const kind of Object.keys(CATALOG)) {
        const items = (r[kind] && typeof r[kind] === 'object' ? r[kind] : {});
        const kept = {};
        for (const [id, o] of Object.entries(items)) {
            if (!inCatalog(kind, id) || !o || typeof o !== 'object')
                continue;
            const oo = o;
            const entry = {};
            if (oo.off === true)
                entry.off = true;
            const label = cleanText(oo.label, LIMITS.label);
            if (label)
                entry.label = label;
            const hint = cleanText(oo.hint, LIMITS.hint);
            if (hint)
                entry.hint = hint;
            if (Object.keys(entry).length)
                kept[id] = entry;
        }
        if (Object.keys(kept).length)
            out[kind] = kept;
    }
    return out;
}
/** The universe, from the LLM or the database; null when there's nothing usable in it. */
export function sanitizeLore(v) {
    const r = (v && typeof v === 'object' ? v : {});
    const premise = cleanText(r.premise, LIMITS.premise, true);
    if (!premise)
        return null;
    const threads = (Array.isArray(r.threads) ? r.threads : []).map((t) => cleanText(t, LIMITS.thread)).filter(Boolean).slice(0, LIMITS.threads);
    const places = [];
    for (const p of Array.isArray(r.places) ? r.places.slice(0, LIMITS.places) : []) {
        if (!p || typeof p !== 'object')
            continue;
        const guise = cleanText(p.guise, LIMITS.name);
        if (!guise)
            continue;
        places.push({
            real: cleanText(p.real, LIMITS.title),
            guise,
            about: cleanText(p.about, LIMITS.lore),
            members: (Array.isArray(p.members) ? p.members : []).filter(isSegmentId),
        });
    }
    const members = {};
    const raw = (r.members && typeof r.members === 'object' ? r.members : {});
    for (const [id, m] of Object.entries(raw).slice(0, LIMITS.segments + LIMITS.guests)) {
        if (!isSegmentId(id) || !m || typeof m !== 'object')
            continue;
        const e = m;
        members[id] = {
            name: cleanText(e.name, LIMITS.name),
            setting: cleanText(e.setting, LIMITS.lore),
            role: cleanText(e.role, LIMITS.lore),
            want: cleanText(e.want, LIMITS.lore),
            secret: cleanText(e.secret, LIMITS.lore),
            arc: cleanText(e.arc, LIMITS.lore),
            ties: cleanText(e.ties, LIMITS.lore),
            essence: cleanText(e.essence, LIMITS.essence, true),
            heard: cleanText(e.heard, LIMITS.note, true),
        };
    }
    return { premise, places, threads, members };
}
/** The universe with someone called something else, wherever they're mentioned: the others' ties are to them. */
export function renamedIn(lore, id, name) {
    const mine = lore.members[id];
    if (!mine || !name || mine.name === name)
        return lore;
    const was = mine.name;
    const swap = (v) => was ? JSON.parse(JSON.stringify(v), (k, x) => (typeof x === 'string' && k !== 'real' && k !== 'heard' ? x.split(was).join(name) : x)) : v;
    const next = swap(lore);
    return { ...next, members: { ...next.members, [id]: { ...next.members[id], name } } };
}
/** The whole document, from the database or a backup. */
export function sanitizeState(v) {
    const r = (v && typeof v === 'object' ? v : {});
    const characters = {};
    const raw = (r.characters && typeof r.characters === 'object' ? r.characters : {});
    for (const [id, c] of Object.entries(raw).slice(0, LIMITS.segments + LIMITS.guests + LIMITS.cast + 40)) {
        if (isSegmentId(id))
            characters[id] = sanitizeCharacter(c, defaultCharacter(id));
    }
    const guests = [];
    for (const g of Array.isArray(r.guests) ? r.guests.slice(0, LIMITS.guests) : []) {
        const clean = sanitizeGuest(g);
        if (clean && !guests.some((x) => x.id === clean.id))
            guests.push(clean);
    }
    const cast = [];
    for (const m of Array.isArray(r.cast) ? r.cast.slice(0, LIMITS.cast) : []) {
        const clean = sanitizeCastMember(m);
        if (clean && ![...cast, ...guests].some((x) => x.id === clean.id))
            cast.push(clean);
    }
    return {
        title: cleanText(r.title, LIMITS.title) || null,
        subtitle: cleanText(r.subtitle, LIMITS.subtitle) || null,
        segments: sanitizeSegments(r.segments),
        characters,
        guests,
        cast,
        cast_only: r.cast_only === true && cast.length > 0,
        open_notes: r.open_notes === true,
        open_journal: r.open_journal === true,
        catalog: sanitizeCatalog(r.catalog),
        lore: sanitizeLore(r.lore),
        intro: sanitizeIntro(r.intro),
    };
}
/** A character's stored state, or its defaults. */
export const characterOf = (state, id) => state.characters[id] ?? defaultCharacter(id);
/** The month after YYYY-MM. */
export function nextMonth(m) {
    const [y, mo] = m.split('-').map(Number);
    return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
}
/** Months from a to b, inclusive (empty when b < a). */
export function monthRange(a, b) {
    const out = [];
    for (let m = a; m <= b && out.length < 2400; m = nextMonth(m))
        out.push(m);
    return out;
}
/** A fresh segment id not in `taken`, based on its month. */
export function segmentIdFor(start, taken) {
    const base = `e-${start}`;
    if (!taken.has(base))
        return base;
    for (let i = 2;; i++)
        if (!taken.has(`${base}-${i}`))
            return `${base}-${i}`;
}
/** A catalog list with the user's labels and hints, and whether each is switched off for the LLM. */
export function effectiveItems(kind, overrides) {
    const o = overrides[kind] ?? {};
    return CATALOG[kind].map((item) => ({
        ...item,
        label: o[item.id]?.label ?? item.label,
        hint: o[item.id]?.hint ?? item.hint,
        off: o[item.id]?.off === true,
    }));
}
