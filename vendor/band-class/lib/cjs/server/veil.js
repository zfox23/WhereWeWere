"use strict";
/**
 * The veil between someone's life and the stories made from it.
 *
 *   gentleLife   the life with its hardest entries taken out, before any LLM reads it
 *   makeVeil     finds the real things (places, events, names, dates, phrases from
 *                notes) in what the LLM wrote, and can cut the sentences they're in
 *
 * It finds what no story says, too: illness of the mind, by any name, and
 * wanting to die. A heavy season gets through; a diagnosis doesn't, whoever's
 * it is.
 *
 * The prompts ask for all this too, but a prompt is a request. This is what
 * holds: stories are read by visitors, by link, and out loud at Band Camp.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isGentle = void 0;
exports.gentleLife = gentleLife;
exports.makeVeil = makeVeil;
/** Entries about these are never sent, whatever else they say. */
const HARD = /\b(depress\w*|anxi\w*|panic\w*|therap\w*|psychi\w*|psycholog\w*|suicid\w*|self[- ]?harm\w*|medicat\w*|antidepress\w*|bipolar|ptsd|trauma\w*|diagnos\w*|mental\w*|rehab|overdos\w*|addict\w*|alcoholi\w*|abus\w*|assault\w*|divorc\w*|funerals?|died|dying|deaths?|miscarr\w*|cancer|hospital\w*|argu(?:ed|ing|ments?)|fights?|fighting|fought|screamed|yelled|hopeless\w*|worthless\w*|hate myself)\b/i;
/** What has no place in a story, though it may be meant kindly. */
const CLINICAL = new RegExp([
    String.raw `\b(?:depression|depressed|depressive|anxiety|therapists?|(?:in|to|of|with|from|started|her|his|their) therapy|psychiatr\w*|psychos[ei]s|psychotic|schizo\w*|panic (?:attack|disorder)s?`,
    String.raw `medications?|antidepressants?|bipolar|ptsd|diagnos\w*|(?:anorexi|bulimi)\w*|(?:eating|personality) disorders?|(?:mental|nervous) (?:illness|health|breakdown|hospital)s?|overdos\w*`,
    String.raw `suicid\w*|self[- ]?harm\w*|(?:kill|hurt|harm)(?:s|ed|ing)? (?:himself|herself|themsel(?:f|ves)|myself|yourself)`,
    String.raw `(?:takes?|taking|took) (?:his|her|their|my) own li(?:fe|ves)|end(?:s|ed|ing)? (?:his|her|their|my) (?:own )?li(?:fe|ves)`,
    String.raw `(?:want|wish|long)(?:s|es|ed|ing)? (?:(?:he|she|they|I) (?:was|were) dead|to (?:die|be dead|stop existing|not exist|never wake up)))\b`,
].join('|'), 'i');
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
const DATE = new RegExp(`\\b(?:19|20)\\d\\d\\b|\\b(?:${MONTHS}) \\d{1,2}(?:st|nd|rd|th)?\\b`);
/** Whether a text keeps off the hardest subjects. */
const isGentle = (text) => !HARD.test(text);
exports.isGentle = isGentle;
function gentleLife(l) {
    const ok = (...texts) => !texts.some((t) => t && HARD.test(t));
    return {
        ...l,
        trips: l.trips.map((t) => ({ ...t, venues: t.venues.filter((v) => ok(v)) })),
        regulars: l.regulars.filter((r) => ok(r.name, r.category)),
        stopped: l.stopped.filter((s) => ok(s)),
        events: l.events.filter((e) => ok(e.title, e.location)),
        routines: l.routines.filter((r) => ok(r.title)),
        notes: l.notes.filter((n) => ok(n.text)),
        moods: {
            ...l.moods,
            activities: l.moods.activities.filter((a) => ok(a.name)),
            // What was written on the worst days stays there.
            notes: l.moods.notes.filter((n) => n.mood > 2 && ok(n.text)),
        },
        checkinNotes: l.checkinNotes.filter((n) => ok(n.text, n.place)),
    };
}
// --- finding what's real --------------------------------------------------------
/** Names made only of these could be anywhere's. */
const GENERIC = new Set(`a an and at by for from in my of on our the to with new old big little north south east west
  home house work office gym park library cafe café coffee tea shop store market restaurant bar pub hotel airport station school
  university college church museum theater theatre cinema beach lake river street road garden city town village center centre club
  studio kitchen pool bank pharmacy grocery food pizza bakery farm hall room field bridge tower trail run ride walk hike morning
  afternoon evening night lunch dinner breakfast party meeting call day weekend trip`.split(/\s+/));
/** Capitalised in anybody's notes, and nobody's secret. */
const COMMON = new Set(`monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october
  november december christmas halloween thanksgiving easter english french spanish italian german japanese chinese american british
  european internet god mom dad mum the this that they there then when what where which while with and but for not you your she his her
  our its it's i'm i've i'll i'd how why who yes`.split(/\s+/));
const plain = (s) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
const wordsOf = (s) => plain(s).toLowerCase().match(/[\p{L}\p{N}]+(?:'[\p{L}]+)?/gu) ?? [];
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PHRASE = 6;
/** Every run of six words in a text that says something ("and so on and so forth" doesn't). */
function* phrasesOf(text) {
    const w = wordsOf(text);
    for (let i = 0; i + PHRASE <= w.length; i++) {
        const run = w.slice(i, i + PHRASE);
        if (run.filter((x) => x.length >= 5).length >= 2)
            yield run.join(' ');
    }
}
function makeVeil({ lives, notes, reals, music, own = [], dates = true }) {
    const titles = music.flatMap((s) => [
        ...s.top_songs.flatMap((t) => [t.title, ...t.artists]),
        ...s.top_artists.map((a) => a.name),
        ...s.new_artists.map((a) => a.name),
        ...s.top_albums.flatMap((a) => [a.title, a.artist]),
    ]).map(plain);
    const musicWords = new Set(titles.flatMap(wordsOf));
    // A title of one plain word would hide too much else.
    const masks = [...new Set(titles.filter((t) => /\s|\d/.test(t) && t.length >= 4))].sort((a, b) => b.length - a.length);
    const mask = masks.length ? new RegExp(masks.map(escape).join('|'), 'gi') : null;
    const names = new Set();
    const add = (raw, minWords = 1) => {
        for (const part of plain(raw ?? '').split(/\s*[,;:|/()–—]\s*|\s+-\s+/)) {
            const name = part.replace(/^the\s+/i, '').trim();
            const w = wordsOf(name);
            if (w.length < minWords || w.length > 7 || name.length < 2 || w.every((x) => GENERIC.has(x) || /^\d+$/.test(x)))
                continue;
            names.add(name);
        }
    };
    for (const l of lives) {
        add(l.home);
        add(l.movedFrom);
        for (const t of l.trips)
            [t.place, ...t.venues].forEach((x) => add(x));
        for (const r of l.regulars)
            add(r.name);
        for (const s of l.stopped)
            add(s);
        for (const n of l.checkinNotes)
            add(n.place);
        // One-word titles ("Lunch", "Her") are ordinary words.
        for (const e of l.events) {
            add(e.title, 2);
            add(e.location);
        }
        for (const r of l.routines)
            add(r.title, 2);
        for (const m of l.media)
            add(m.title, 2);
        for (const m of l.movement)
            add(m.longest?.name, 2);
    }
    const written = [...notes, ...lives.flatMap((l) => [...l.notes, ...l.moods.notes, ...l.checkinNotes].map((n) => n.text))].map(plain);
    // People, employers, products: whatever is capitalised mid-sentence, and never otherwise.
    const lower = new Set(written.flatMap((t) => t.match(/(?<![\p{L}\p{N}'])\p{Ll}[\p{L}'-]*/gu) ?? []));
    // A landmark can be an ordinary word ("running"), which a story may need.
    for (const r of reals)
        if (wordsOf(r).length > 2 || (/\p{Lu}/u.test(r) && !(wordsOf(r).length === 1 && lower.has(r.toLowerCase()))))
            add(r);
    for (const t of written) {
        for (const [, run] of t.matchAll(/(?<=[\p{Ll}\p{N},] )(\p{Lu}[\p{L}\p{N}'-]+(?: \p{Lu}[\p{L}\p{N}'-]+)*)/gu)) {
            for (const w of run.split(' ').map((x) => x.replace(/'s$/, ''))) {
                const k = w.toLowerCase();
                if (w.length >= 3 && !COMMON.has(k) && !GENERIC.has(k) && !lower.has(k) && !musicWords.has(k))
                    names.add(w);
            }
        }
    }
    const ours = new Set(own.flatMap((t) => plain(t).match(/[\p{L}\p{N}'-]+/gu) ?? []).map((w) => w.replace(/'s$/, '')));
    for (const n of names)
        if (ours.has(n))
            names.delete(n);
    const phrases = new Set(written.flatMap((t) => [...phrasesOf(t)]));
    const edge = (s) => `(?<![\\p{L}\\p{N}])(?:${s})(?![\\p{L}\\p{N}])`;
    // Short names count only as written ("the wall" isn't Wall); long ones however they're written.
    const all = [...names].sort((a, b) => b.length - a.length);
    const short = all.filter((n) => wordsOf(n).length <= 2).map(escape);
    const long = all.filter((n) => wordsOf(n).length > 2).map(escape);
    const patterns = [
        ...(short.length ? [new RegExp(edge(short.join('|')), 'gu')] : []),
        ...(long.length ? [new RegExp(edge(long.join('|')), 'giu')] : []),
        ...(dates ? [new RegExp(DATE.source, 'g')] : []),
        new RegExp(CLINICAL.source, 'gi'),
    ];
    const inText = (text) => {
        const t = mask ? plain(text).replace(mask, ' … ') : plain(text);
        const found = patterns.flatMap((p) => t.match(p) ?? []);
        if (phrases.size)
            for (const p of phrasesOf(t))
                if (phrases.has(p))
                    found.push(p);
        return found;
    };
    const walk = (v, see) => {
        if (typeof v === 'string')
            return see(v);
        if (Array.isArray(v))
            return v.map((x) => walk(x, see));
        if (v && typeof v === 'object')
            return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'real' ? x : walk(x, see)]));
        return v;
    };
    return {
        find: (v) => {
            const found = new Set();
            walk(v, (s) => {
                for (const f of inText(s))
                    found.add(f);
                return s;
            });
            return [...found];
        },
        strip: (v) => walk(v, (s) => {
            if (!inText(s).length)
                return s;
            const kept = (s.match(/[^.!?]+(?:[.!?]+["”’')]*\s*|$)/g) ?? []).filter((x) => !inText(x).length).join('').trim();
            // A phrase can run over the end of a sentence.
            return inText(kept).length ? '' : kept;
        }),
    };
}
