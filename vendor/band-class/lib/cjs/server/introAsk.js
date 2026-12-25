"use strict";
/**
 * Band Class — readying the writer of a class's introduction (core/intro.ts):
 * the LLM decides who in the class asks the owner about each moment, what
 * each student has found in their box that would puzzle them, and how they
 * ask about it. It writes questions, and only questions: every word a
 * newcomer reads is the owner's.
 *
 * The things are worked out from the record (interview.ts), so real names are
 * in them. Nobody but the owner sees them.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.INTRO_SYSTEM = exports.AT_ONCE = exports.BOX = void 0;
exports.introMessage = introMessage;
exports.introAsksFrom = introAsksFrom;
const core_1 = require("../core");
const veil_1 = require("./veil");
/** Things each may choose from, and how many students are asked for at once. */
exports.BOX = 8;
exports.AT_ONCE = 8;
exports.INTRO_SYSTEM = `A real person has a "band class": students in an imaginary school band, each secretly made from one era of that person's life. The person is about to write a short introduction to the class for visitors, and you help by having the students ask them for it. You write ONLY THE QUESTIONS. The person writes every word the visitors will read.

What the students know: each was given a cardboard box of a stranger's things. The stranger is the person you're writing to. They don't know why they have the box, or why the things in it feel familiar. They never find out.

FOR EACH STUDENT, choose from their box, by number, the one thing most likely to have a feeling or a story behind it: something the person would smile, wince or go quiet at. Prefer places, trips, habits, people and lines they wrote over songs, unless the song says more. Then write "ask": what that student says to the person as they hold it up, wanting help with what to tell a visitor about it.
- 1 or 2 short sentences, under 180 characters, in that student's own voice.
- It ends in ONE question that is easy to understand and easy to answer: what they'd feel holding it, what puzzles them about it, or why they can't put it down.
- Say plainly what it is they're holding. No riddles.
- Never guess at the answer, and never say what it meant.

FOR EACH MOMENT you're given, choose which student should be the one to ask about it (their number: whoever would care most), and write their "ask", under 220 characters, keeping what the moment is for. The guide's moments are asked by the guide.

RULES
- Use only what you're given. No other facts, numbers or names.
- Nothing about illness, death, therapy, breakups, money or looks. A thing marked [a stretch of time] was a heavy month: leave it.
- Warm, plain and a little funny. Never mock.

Reply with ONE JSON object and nothing else:
{ "students": [{ "s": <student's number>, "n": <number in their box>, "ask": "..." }], "moments": [{ "id": "...", "s": <student's number>, "ask": "..." }] }`;
function introMessage(askers, first, moments) {
    const about = (a, i) => {
        const c = a.character;
        return [
            `STUDENT ${first + i}: ${[c.name || 'no name yet', c.title].filter(Boolean).join(', ')}`,
            c.blurb && (0, core_1.plainText)(c.blurb),
            c.moods.length ? `Moods: ${c.moods.map(([w, k]) => `${w} ${k}/5`).join(', ')}` : '',
            `Their box:\n${a.box.map((e, n) => `  ${n + 1}. [${(0, core_1.kindOf)(e.exhibit)}] ${e.exhibit.kind === 'quote' ? `"${e.exhibit.title}"` : e.exhibit.title}${e.exhibit.detail ? `, ${e.exhibit.detail}` : ''}${e.hint ? ` (${e.hint})` : ''}`).join('\n') || '  (empty: leave this student out)'}`,
        ].filter(Boolean).join('\n');
    };
    return [
        ...askers.map(about),
        moments
            ? `THE MOMENTS (the guide is ${moments.guide})\n${core_1.INTRO_MOMENTS.map((m) => `- ${m.id}: ${m.label}. ${m.when}. ${m.voice === 'guide' ? 'The guide says it to the visitor, knowing nothing of the secret.' : 'A note the person signs: they tell the visitor the truth.'} For example: "${m.ask}"`).join('\n')}`
            : 'No moments this time: "moments" is [].',
    ].join('\n\n');
}
/** The questions in a reply: whatever's about nobody, or about nothing in their box, is left out. */
function introAsksFrom(raw, askers, first, guide) {
    const r = (raw && typeof raw === 'object' ? raw : {});
    const out = { moments: {}, puzzles: {} };
    const said = (v) => {
        const t = (0, core_1.cleanText)(v, Math.min(core_1.INTRO.ask, core_1.MARGIN.ask));
        return t && (0, veil_1.isGentle)(t) ? t : '';
    };
    for (const x of Array.isArray(r.students) ? r.students : []) {
        const who = askers[Number(x?.s) - first];
        const e = who?.box[Number(x?.n) - 1];
        const ask = said(x?.ask);
        if (who && e && ask && !out.puzzles[who.id])
            out.puzzles[who.id] = { by: who.id, ask, thing: e.exhibit };
    }
    for (const x of Array.isArray(r.moments) ? r.moments : []) {
        const m = core_1.INTRO_MOMENTS.find((k) => k.id === x?.id);
        const by = m?.voice === 'guide' ? guide : (askers[Number(x?.s) - first]?.id ?? guide);
        const ask = said(x?.ask);
        if (m && by && ask)
            out.moments[m.id] = { by, ask, thing: null };
    }
    return out;
}
