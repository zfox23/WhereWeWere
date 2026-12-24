"use strict";
/**
 * Band Class — the interview: a student asks the user about the era behind
 * them, so that what goes in the margin is worth reading.
 *
 *   evidenceOf        real things from the era to ask about, worked out here from the record
 *   interviewMessage  who's asking, and what's in their box
 *   interviewFrom     the interview in a reply: whatever it says of a thing that isn't in the box is dropped
 *
 * The LLM chooses among the things and writes the questions; it never names a
 * thing itself. Only the class's owner is asked, so real names are said here.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.INTERVIEW_SYSTEM = exports.exhibitKey = exports.LEAST = void 0;
exports.lineOf = lineOf;
exports.evidenceOf = evidenceOf;
exports.interviewMessage = interviewMessage;
exports.interviewFrom = interviewFrom;
const core_1 = require("../core");
const facts_1 = require("./facts");
const veil_1 = require("./veil");
/** The fewest things there must be to ask about, and the most to choose from. */
exports.LEAST = 3;
const MOST = 24;
/** Questions about things, at most; one more follows them. */
const ASKED = 5;
const exhibitKey = (e) => `${e.kind}|${e.title.toLowerCase()}`;
exports.exhibitKey = exhibitKey;
const times = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
const MEDIA = { movie: 'film', tv_show: 'TV show', game: 'video game', book: 'book', board_game: 'board game' };
/** The line of a note most worth asking about, as it was written. */
function lineOf(text) {
    const score = (s) => (/\b(?:I|me|my|we|us)\b/.test(s) ? 2 : 0) + (/[!?]$/.test(s) ? 2 : 0) + (/\b(?:never|always|finally|still|again|first|last|wish|want|love|miss)\b/i.test(s) ? 2 : 0);
    const good = (text.match(/[^.!?…]+[.!?]+(?=\s|$)/g) ?? []).map((s) => s.trim()).filter((s) => s.length >= 25 && s.length <= 140 && !/https?:|www\./.test(s) && (0, veil_1.isGentle)(s));
    return good.sort((a, b) => score(b) - score(a))[0] ?? '';
}
/** `n` of a list, from all over it. */
const spread = (list, n) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]));
const HOUR = (h) => `${h % 12 || 12} ${h < 12 ? 'a.m.' : 'p.m.'}`;
function evidenceOf({ stats, life, company, asked = new Set() }) {
    const l = life && (0, veil_1.gentleLife)(life);
    const kinds = [];
    const kind = (list) => kinds.push(list.filter((x) => !!x));
    const thing = (k, title, detail = '', hint = '', more = {}) => {
        const e = { kind: k, title: (0, core_1.cleanText)(title, core_1.MARGIN.title), detail: (0, core_1.cleanText)(detail, core_1.MARGIN.detail), ...more };
        return e.title && (0, veil_1.isGentle)(`${e.title} ${e.detail}`) ? { exhibit: e, hint } : null;
    };
    const art = (id) => (id ? { art_id: id } : {});
    kind(stats.top_songs.filter((s) => s.plays > 1).slice(0, 5).map((s, i) => thing('song', s.title, `${s.artists[0] ?? 'Someone'} · ${times(s.plays, 'play')}`, i === 0 ? 'the most played song of the era' : '', { song_key: s.song_key, ...art(s.art_id), ...(s.album ? { album: s.album } : {}) })));
    if (l) {
        const words = [
            ...spread(l.notes, 12).map((n) => ({ line: lineOf(n.text), detail: `You wrote, ${(0, facts_1.monthName)(n.month)}`, hint: 'from a note' })),
            ...spread(l.checkinNotes, 6).map((n) => ({ line: lineOf(n.text), detail: `You wrote at ${n.place}, ${(0, facts_1.monthName)(n.month)}`, hint: '' })),
            ...spread(l.moods.notes, 6).map((n) => ({ line: lineOf(n.text), detail: `You wrote, ${(0, facts_1.monthName)(n.month)}`, hint: `on a day they gave ${n.mood} out of 5` })),
        ];
        kind(l.regulars.slice(0, 5).map((r) => thing('place', r.name, times(r.visits, 'visit'), [r.category, r.began ? 'new to them in this era' : ''].filter(Boolean).join('; '))));
        kind(spread(words.filter((w) => w.line), 5).map((w) => thing('quote', w.line, w.detail, w.hint)));
        kind(l.trips.slice(0, 4).map((t) => thing('trip', t.place, `${times(t.days, 'day')}, ${t.months.slice(0, 2).map(facts_1.monthName).join(' and ')}`, [t.first ? 'their first time there' : '', t.venues.length ? `went to ${t.venues.slice(0, 4).join(', ')}` : ''].filter(Boolean).join('; '))));
    }
    kind(company.slice(0, 4).map((c) => thing('person', c.name, `together ${times(c.times, 'time')}`, c.first === c.last ? `in ${(0, facts_1.monthName)(c.first)}` : `from ${(0, facts_1.monthName)(c.first)} to ${(0, facts_1.monthName)(c.last)}`)));
    if (l) {
        kind(spread(l.events, 3).map((e) => thing('event', e.title, (0, facts_1.monthName)(e.month), e.location ? `at ${e.location}` : '')));
        kind(l.media.slice(0, 3).map((m) => thing('media', m.title, `${MEDIA[m.type] ?? m.type}, ${(0, facts_1.monthName)(m.month)}`, [m.finished ? 'finished it' : '', m.rating !== null && m.rating >= 4 ? 'loved it' : m.rating !== null && m.rating <= 1 ? 'disliked it' : ''].filter(Boolean).join('; '))));
        kind([
            ...l.movement.slice(0, 2).map((m) => thing('activity', m.activity, [times(m.times, 'time'), m.km ? `${m.km} km` : ''].filter(Boolean).join(', '), m.before === 0 && m.times >= 5 ? 'new since the era before' : '')),
            ...l.moods.activities.filter((a) => a.more).slice(0, 2).map((a) => thing('activity', a.name, times(a.times, 'time'), 'much more than in the era before')),
        ]);
        kind(l.stopped.slice(0, 2).map((s) => thing('place', s, 'You stopped going', 'a regular place of the era before, and never in this one')));
    }
    kind(stats.new_artists.slice(0, 2).map((a) => thing('artist', a.name, `${times(a.plays, 'play')}, from never before`, 'first heard in this era')));
    kind(stats.top_albums.slice(0, 1).map((a) => thing('album', a.title, `${a.artist} · ${times(a.plays, 'play')}`, '', { album: a.title, ...art(a.art_id) })));
    const { busiest_day: day, peak_hour: hour } = stats;
    kind([
        day && day.plays >= 20
            ? thing('habit', `${times(day.plays, 'song')} in one day`, new Date(`${day.date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }), 'the most music of any day in the era')
            : null,
        hour !== null && (hour >= 22 || hour < 5) ? thing('habit', `Music at ${HOUR(hour)}`, 'More then than at any other hour') : null,
    ]);
    // One month that weighed more than the rest: asked about gently, and never what it was.
    const heavy = l && l.moods.average !== null ? [...l.moods.months].sort((a, b) => a.average - b.average)[0] : null;
    const season = heavy && (heavy.average <= 2.4 || heavy.average <= l.moods.average - 0.8) ? thing('season', (0, facts_1.monthName)(heavy.month), '', 'a heavier month than the rest; nobody says why') : null;
    // The first of each kind, then the second of each...
    const out = [];
    const seen = new Set(asked);
    for (let i = 0; out.length < MOST && kinds.some((k) => k.length > i); i++)
        for (const k of kinds) {
            const e = k[i];
            if (!e || out.length >= MOST || seen.has((0, exports.exhibitKey)(e.exhibit)))
                continue;
            seen.add((0, exports.exhibitKey)(e.exhibit));
            out.push(e);
        }
    if (season && !seen.has((0, exports.exhibitKey)(season.exhibit)))
        out.push(season);
    return out;
}
exports.INTERVIEW_SYSTEM = `You write the questions one student of an imaginary school band asks a real person.

The student is a version of that person from a parallel universe, made from one era of their life. They've been given a cardboard box of real things from that era, and they're trying to work out who this person was. They have got everything wrong. For each thing they have three theories, and the person sets them straight. It's a game: it should make the person laugh, and then make them want to tell the true story behind the thing.

CHOOSE from THE BOX, by number, the ${ASKED + 1} things most likely to have a story behind them. Mix the kinds: no more than two of one kind, at least one song if there is one. Put them in this order: something silly first, then closer and closer to the heart.

FOR EACH THING
- "ask": what the student says as they hold it up. 1-2 short sentences, under 200 characters, ending in a question or a baffled remark that can't be answered with yes or no. The person sees the thing itself and its numbers beside it, so don't read them out in full. Say what puzzles the student about it.
- "theories": three wrong explanations, each under 80 characters, spoken to "you". Each should be specific, plausible for half a second, and funny in its own way: one nearly sensible, one grand, one absurd. They must be ABOUT this thing, not jokes that would fit anything.
- "reply" to each: what the student says if the person taps it, under 140 characters. They're delighted, or alarmed, to be right, and then they ask for the detail that would make somebody write down what really happened ("I KNEW it. How many geese?").

THE LAST QUESTION, "last": the box is empty, and the student asks for what wasn't in it: something the person would want them to know about that time. One or two sentences, sincere, still in their voice. No theories.

THE VOICE is this student's own. A shy one apologises for each theory; a grand one announces them as findings; a tired one has them written on a receipt. Keep it up from "hello" to "bye". Plain words. The humour is dry, warm, and at the student's expense, never the person's.

RULES
- Use only what THE BOX says. Never add a fact, a number, a date or a name to it.
- Never explain what the thing "really" meant, or guess right on purpose. The person tells you.
- About a person: theories are about what the two of them were up to together. Nothing about looks, love, money, health or quarrels.
- About a line they wrote: be curious about it. Never mock it.
- Nothing about illness, death, therapy, breakups, or sleep.
- A thing marked [a stretch of time] is a month that looked heavy. If you choose it, "ask" is quiet and kind, leaves them room to say nothing, doesn't say how anything looked or guess why, and "theories" is [].

AN EXAMPLE of the tone, for a made-up thing (never reuse it): "Café Uno, 14 visits"
{ "ask": "Fourteen times. Nobody needs fourteen coffees. What was going on in there?", "theories": [{ "text": "You worked there, badly.", "reply": "I knew it. What did you drop, and on whom?" }, { "text": "You were its rightful king.", "reply": "Your Majesty. Why did you leave the throne?" }, { "text": "Your home had been taken by geese.", "reply": "How many geese? Or was it something else you were staying away from?" }] }

Reply with ONE JSON object and nothing else:
{
  "hello": "who they are and what's in the box, in their voice: 1-2 sentences, under 220 characters",
  "questions": [{ "n": <number in the box>, "ask": "...", "theories": [{ "text": "...", "reply": "..." }, ... three] }, ... ${ASKED + 1}],
  "last": "...",
  "bye": "what they say as they close the box, before the person looks over what they wrote: 1 sentence"
}`;
function interviewMessage(c, box) {
    const about = [
        [c.name, c.title].filter(Boolean).join(', '),
        c.blurb && (0, core_1.plainText)(c.blurb),
        c.moods.length ? `Moods: ${c.moods.map(([w, k]) => `${w} ${k}/5`).join(', ')}` : '',
        ...c.details.map(([k, v]) => `${k}: ${(0, core_1.plainText)(v)}`),
        ...core_1.STORY_SECTIONS.filter((s) => s.id === 'who' || s.id === 'life').map((s) => (0, core_1.plainText)(c.sections[s.id])),
    ].filter(Boolean);
    const who = c.name && c.drafted_at
        ? about.join('\n')
        : 'A new kid who has only just been imagined: no name, no instrument, no story yet. They don’t know who they are, and hope this person can tell them. Polite, over-prepared, a little too keen.';
    return [
        `THE STUDENT\n${who}`,
        `THE BOX\n${box.map((e, i) => `${i + 1}. [${(0, core_1.kindOf)(e.exhibit)}] ${e.exhibit.kind === 'quote' ? `"${e.exhibit.title}"` : e.exhibit.title}${e.exhibit.detail ? `, ${e.exhibit.detail}` : ''}${e.hint ? ` (${e.hint})` : ''}`).join('\n')}`,
    ].join('\n\n');
}
const LAST = 'That’s the whole box. What should I know about that time that isn’t in it?';
/** The interview in a reply; null when there are too few good questions in it. */
function interviewFrom(raw, box, id) {
    const r = (raw && typeof raw === 'object' ? raw : {});
    const used = new Set();
    const questions = [];
    let quiet = null;
    for (const q of Array.isArray(r.questions) ? r.questions : []) {
        const n = Number(q?.n);
        const e = box[n - 1];
        const ask = (0, core_1.cleanText)(q?.ask, core_1.MARGIN.ask);
        if (!e || used.has(n) || !ask || !(0, veil_1.isGentle)(ask))
            continue;
        // A number that isn't the thing's own was made up.
        const known = new Set(`${e.exhibit.title} ${e.exhibit.detail} ${e.hint}`.match(/\d+/g) ?? []);
        if ((ask.match(/\d+/g) ?? []).some((x) => !known.has(x)))
            continue;
        if (e.exhibit.kind === 'season') {
            used.add(n);
            quiet = { exhibit: e.exhibit, ask, theories: [] };
            continue;
        }
        const theories = (Array.isArray(q?.theories) ? q.theories : [])
            .map((t) => ({ text: (0, core_1.cleanText)(t?.text, core_1.MARGIN.theory), reply: (0, core_1.cleanText)(t?.reply, core_1.MARGIN.reply) }))
            .filter((t) => t.text && (0, veil_1.isGentle)(`${t.text} ${t.reply}`))
            .slice(0, 3);
        if (theories.length < 3)
            continue;
        used.add(n);
        questions.push({ exhibit: e.exhibit, ask, theories });
    }
    if (questions.length < Math.min(exports.LEAST, box.filter((e) => e.exhibit.kind !== 'season').length))
        return null;
    const all = [...questions.slice(0, ASKED - (quiet ? 1 : 0)), ...(quiet ? [quiet] : []), { exhibit: null, ask: (0, core_1.cleanText)(r.last, core_1.MARGIN.ask) || LAST, theories: [] }];
    return {
        id,
        made_at: new Date().toISOString(),
        hello: (0, core_1.cleanText)(r.hello, core_1.MARGIN.say) || 'They gave me a box of your things. I have some theories.',
        bye: (0, core_1.cleanText)(r.bye, core_1.MARGIN.say) || 'That’s everything in the box.',
        questions: all,
        answers: all.map(() => ({ pick: null, text: '' })),
    };
}
