"use strict";
/**
 * Band Class — the margin of a student's page: what the user wrote there, by
 * hand or by being interviewed.
 *
 * In an interview the student holds up real things from their era (a song, a
 * café, a trip) with three wrong ideas about each, and the user sets them
 * straight. What the user typed is taped in the margin under the thing it's
 * about: the words are only ever theirs, and the thing says what they're
 * about. What was asked, and which idea was tapped, is kept apart (`told`),
 * for whoever reads the era; it's nobody else's to see.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.heardOf = exports.kindOf = exports.marginOf = exports.MARGIN = exports.EXHIBIT_KINDS = void 0;
exports.sanitizeExhibit = sanitizeExhibit;
exports.sanitizeCaptions = sanitizeCaptions;
exports.sanitizeTold = sanitizeTold;
exports.sanitizeAnswers = sanitizeAnswers;
exports.sanitizeInterview = sanitizeInterview;
exports.closeInterview = closeInterview;
exports.editCaptions = editCaptions;
exports.marginRecord = marginRecord;
exports.marginSecrets = marginSecrets;
const state_1 = require("./state");
exports.EXHIBIT_KINDS = ['song', 'artist', 'album', 'place', 'trip', 'event', 'media', 'person', 'activity', 'quote', 'habit', 'season'];
exports.MARGIN = { captions: 40, told: 60, text: 1000, title: 200, detail: 200, ask: 400, theory: 160, reply: 240, say: 400, questions: 7 };
const obj = (v) => (v && typeof v === 'object' ? v : {});
const isId = (v) => typeof v === 'string' && /^[a-z0-9-]{1,60}$/.test(v);
function sanitizeExhibit(v) {
    const r = obj(v);
    const title = (0, state_1.cleanText)(r.title, exports.MARGIN.title);
    if (!title || !exports.EXHIBIT_KINDS.includes(r.kind))
        return null;
    const extra = (k, most) => (typeof r[k] === 'string' && r[k] && r[k].length <= most ? { [k]: r[k] } : {});
    return { kind: r.kind, title, detail: (0, state_1.cleanText)(r.detail, exports.MARGIN.detail), ...extra('song_key', 1000), ...extra('art_id', 100), ...extra('album', 500) };
}
function sanitizeCaptions(v) {
    const seen = new Set();
    return (Array.isArray(v) ? v : [])
        .flatMap((c) => {
        const r = obj(c);
        const text = (0, state_1.cleanText)(r.text, exports.MARGIN.text, true);
        if (!isId(r.id) || seen.has(r.id) || !text)
            return [];
        seen.add(r.id);
        return [{ id: r.id, exhibit: sanitizeExhibit(r.exhibit), text }];
    })
        .slice(0, exports.MARGIN.captions);
}
function sanitizeTold(v) {
    return (Array.isArray(v) ? v : [])
        .flatMap((t) => {
        const r = obj(t);
        return isId(r.id) ? [{ id: r.id, about: (0, state_1.cleanText)(r.about, exports.MARGIN.title), ask: (0, state_1.cleanText)(r.ask, exports.MARGIN.ask), picked: (0, state_1.cleanText)(r.picked, exports.MARGIN.theory) }] : [];
    })
        .slice(-exports.MARGIN.told);
}
/** One answer for each question, whatever came. */
function sanitizeAnswers(v, questions) {
    const list = Array.isArray(v) ? v : [];
    return questions.map((q, i) => {
        const r = obj(list[i]);
        const pick = r.pick;
        return { pick: typeof pick === 'number' && !!q.theories[pick] ? pick : null, text: (0, state_1.cleanText)(r.text, exports.MARGIN.text, true) };
    });
}
function sanitizeInterview(v) {
    const r = obj(v);
    if (!isId(r.id) || !Array.isArray(r.questions))
        return null;
    const questions = r.questions.slice(0, exports.MARGIN.questions).flatMap((q) => {
        const x = obj(q);
        const ask = (0, state_1.cleanText)(x.ask, exports.MARGIN.ask);
        const theories = (Array.isArray(x.theories) ? x.theories : []).map((t) => ({ text: (0, state_1.cleanText)(obj(t).text, exports.MARGIN.theory), reply: (0, state_1.cleanText)(obj(t).reply, exports.MARGIN.reply) }));
        return ask ? [{ exhibit: sanitizeExhibit(x.exhibit), ask, theories: theories.filter((t) => t.text).slice(0, 3) }] : [];
    });
    if (!questions.length)
        return null;
    return {
        id: r.id,
        made_at: typeof r.made_at === 'string' && !Number.isNaN(Date.parse(r.made_at)) ? r.made_at : new Date(0).toISOString(),
        hello: (0, state_1.cleanText)(r.hello, exports.MARGIN.say),
        bye: (0, state_1.cleanText)(r.bye, exports.MARGIN.say),
        questions,
        answers: sanitizeAnswers(r.answers, questions),
    };
}
/** What stays when a student is started over. */
const marginOf = ({ note, captions, told, interview }) => ({ note, captions, told, interview });
exports.marginOf = marginOf;
/**
 * The interview over: `lines` (question number and words, as the user left
 * them) go in the margin. Something typed and then taken out is forgotten
 * altogether; an idea tapped without a word is kept for the reader only.
 */
function closeInterview(c, answers, lines) {
    const { interview } = c;
    if (!interview)
        return c;
    const captions = [];
    const told = [];
    interview.questions.forEach(({ exhibit, ask, theories }, i) => {
        const id = `${interview.id}-${i}`;
        const text = (0, state_1.cleanText)(lines.find((l) => l.q === i)?.text, exports.MARGIN.text, true);
        const { pick, text: typed } = answers[i];
        if (!text && (typed || pick === null))
            return;
        if (text)
            captions.push({ id, exhibit, text });
        told.push({ id, about: exhibit?.title ?? '', ask, picked: pick === null ? '' : theories[pick].text });
    });
    return { note: c.note, captions: [...c.captions, ...captions], told: [...c.told, ...told].slice(-exports.MARGIN.told), interview: null };
}
/** The captions with their words changed. One that isn't there any more, or has no words, goes, and what was asked with it. */
function editCaptions(c, edits) {
    const words = new Map((Array.isArray(edits) ? edits : []).map((e) => [obj(e).id, (0, state_1.cleanText)(obj(e).text, exports.MARGIN.text, true)]));
    const captions = c.captions.flatMap((x) => (words.get(x.id) ? [{ ...x, text: words.get(x.id) }] : []));
    const gone = new Set(c.captions.map((x) => x.id).filter((id) => !captions.some((x) => x.id === id)));
    return { captions, told: c.told.filter((t) => !gone.has(t.id)) };
}
const CALLED = {
    song: 'a song', artist: 'an artist', album: 'an album', place: 'a place', trip: 'a trip', event: 'an event', media: 'a film, book, show or game',
    person: 'someone they were with', activity: 'something they did', quote: 'a line they wrote then', habit: 'how they listened', season: 'a stretch of time',
};
const kindOf = (e) => CALLED[e.kind];
exports.kindOf = kindOf;
/** Everything in the margin, for whoever reads the era ('' when there's nothing). */
function marginRecord(c) {
    const told = new Map(c.told.map((t) => [t.id, t]));
    const captioned = new Set(c.captions.map((x) => x.id));
    const lines = c.captions.map((x) => {
        const t = told.get(x.id);
        const what = x.exhibit ? `${x.exhibit.title} (${[(0, exports.kindOf)(x.exhibit), x.exhibit.detail].filter(Boolean).join('; ')})` : 'About nothing in particular';
        const context = t ? ` [Asked: "${t.ask}"${t.picked ? ` Of three joking guesses they tapped: "${t.picked}"` : ''}]` : '';
        return `- ${what}: "${x.text.replace(/\s*\n\s*/g, ' ')}"${context}`;
    });
    const tapped = c.told.filter((t) => !captioned.has(t.id) && t.picked).map((t) => `- ${t.about}: "${t.picked}"`);
    return [
        c.note.trim(),
        lines.length ? `TAPED IN THE MARGIN (part of the note. Real things from the era, and in quotes the person's own words about each. A place, job, community or obsession among them is a landmark if their words say it mattered. The questions and guesses in brackets are somebody's jokes, not facts.)\n${lines.join('\n')}` : '',
        tapped.length ? `GUESSES THEY TAPPED AND SAID NOTHING ABOUT (jokes: a mood at the most, never a fact)\n${tapped.join('\n')}` : '',
    ]
        .filter(Boolean)
        .join('\n\n');
}
/** What's in the margin that a story mustn't repeat: the user's words, and the real names of what they're about (music may be named). */
function marginSecrets(c) {
    const own = c.captions.flatMap((x) => (x.exhibit ? [x.exhibit] : []));
    return {
        words: [c.note, ...c.captions.map((x) => x.text), ...own.filter((e) => e.kind === 'quote').map((e) => e.title)].filter(Boolean),
        reals: own.filter((e) => ['place', 'trip', 'event', 'media', 'person'].includes(e.kind)).flatMap((e) => (e.kind === 'trip' ? e.title.split(',').map((p) => p.trim()) : [e.title])),
    };
}
/** What `LoreEntry.heard` says once this margin has been read: the note as it is, or, with more in it than that, a mark of it all. */
const heardOf = (c) => (c.captions.length || c.told.length ? `margin:${(0, state_1.hashString)(marginRecord(c))}` : c.note.trim());
exports.heardOf = heardOf;
