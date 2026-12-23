"use strict";
/**
 * Band Class — the local LLM drafts each student: a name and title, an
 * instrument, a look, a room (a scene kit and its modifiers, from the
 * catalog), moods, and the four parts of their story. The stories are fan
 * fiction of a life: the students aren't the user but versions of them from a
 * parallel universe, and nobody else's class is any part of it.
 *
 *   1. The READER sees an era's private record (facts.ts), its music and the
 *      user's margin note. It passes on what the era was like, its hard times
 *      included, and its landmarks (from the note, or from the record when
 *      there's no note); never what happened.
 *   2. The ARCS: one look across all the readings, for what fades, returns
 *      and builds over a life.
 *   3. The WORLD: from those, one universe for the whole class (BandLore), in
 *      which each landmark is always the same invented place.
 *   4. The WRITER tells each student's story from the universe, the music and
 *      the stories already told. It never sees the record, the note, or a
 *      landmark's real name.
 *   5. The EDITOR reads the finished class, and has the stories that don't
 *      fit it written once more.
 *
 * What each of them writes goes through the veil: anything real in it is sent
 * back to be written again, and in the end cut.
 *
 * A class written as a whole is saved as a whole, at the end: the new
 * universe and everyone in it, or nothing. (docs/story-pipeline.md has it all.)
 *
 * Runs as one of the host's background jobs. A field the user edited is theirs: a
 * draft leaves it alone unless they ask for that field (`force`), or for the
 * student, or the whole class, to be started over (`fresh`): then the plan their
 * story came from goes too, and only the margin note stays.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.EDITOR_SYSTEM = exports.PLAN_SYSTEM = exports.LORE_SYSTEM = exports.ARCS_SYSTEM = exports.READER_SYSTEM = void 0;
exports.parseDraftParams = parseDraftParams;
exports.systemPrompt = systemPrompt;
exports.userMessage = userMessage;
exports.readerMessage = readerMessage;
exports.readingFrom = readingFrom;
exports.arcsMessage = arcsMessage;
exports.arcsText = arcsText;
exports.loreMessage = loreMessage;
exports.loreFromReply = loreFromReply;
exports.loreWithout = loreWithout;
exports.planMessage = planMessage;
exports.loreWithPlan = loreWithPlan;
exports.storiesText = storiesText;
exports.editorMessage = editorMessage;
exports.fixesFrom = fixesFrom;
exports.calledRight = calledRight;
exports.respectCatalog = respectCatalog;
exports.mergeDraft = mergeDraft;
exports.askForJson = askForJson;
exports.askVeiled = askVeiled;
exports.runDraft = runDraft;
const core_1 = require("../core");
const class_1 = require("./class");
const facts_1 = require("./facts");
const json_1 = require("./json");
const veil_1 = require("./veil");
function parseDraftParams(raw) {
    const ids = Array.isArray(raw.ids) ? raw.ids.filter((x) => typeof x === 'string').slice(0, 200) : undefined;
    const fields = Array.isArray(raw.fields) ? core_1.CHARACTER_FIELDS.filter((f) => raw.fields.includes(f)) : undefined;
    if (raw.fresh === true)
        return { ...(ids ? { ids } : {}), force: true, onlyNew: false, fresh: true };
    return {
        ...(ids ? { ids } : {}),
        ...(fields && fields.length ? { fields } : {}),
        force: raw.force === true,
        onlyNew: raw.onlyNew === true,
    };
}
const fmtMonth = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
function catalogText(state) {
    const list = (kind) => (0, core_1.effectiveItems)(kind, state.catalog)
        .filter((i) => !i.off && !i.own)
        .map((i) => `  ${i.id}: ${i.label}${i.hint ? ` (${i.hint})` : ''}`)
        .join('\n');
    const ids = (kind) => (0, core_1.effectiveItems)(kind, state.catalog)
        .filter((i) => !i.off && !i.own)
        .map((i) => i.id)
        .join(', ');
    const mods = core_1.MODIFIER_GROUPS.map((g) => {
        const on = (0, core_1.effectiveItems)('modifiers', state.catalog).filter((i) => !i.off && g.items.some((x) => x.id === i.id));
        return `  ${g.label} (pick ${g.max === 1 ? 'one' : `up to ${g.max}`}): ${on.map((i) => `${i.id}${i.hint ? ` (${i.hint})` : ''}`).join(', ')}`;
    }).join('\n');
    return [
        `Rooms ("scene.kit"):\n${list('kits')}`,
        `Room modifiers ("scene.modifiers", ids from these groups):\n${mods}`,
        `Instruments:\n${list('instruments')}`,
        `Outfits ("look.outfit"):\n${list('outfits')}`,
        `Worn over the outfit ("look.layer"):\n${list('layers')}`,
        `Trousers and skirts ("look.bottom"; a dress, jumpsuit or robe hides them):\n${list('bottoms')}`,
        `Shoes ("look.shoes"):\n${list('shoes')}`,
        `Pattern on the outfit ("look.pattern"): ${ids('patterns')}`,
        `Body type ("look.build"): ${ids('builds')}. Height ("look.height"): ${ids('heights')}. Vary these across the class; every body belongs in this band.`,
        `Hair ("look.hair"): ${ids('hair')}`,
        `Hair colours ("look.hairColor"; "look.hairColor2" for tips or streaks, or "none"): ${ids('hairColors')}`,
        `Facial hair ("look.facialHair"): ${ids('facialHair')}`,
        `Accessories ("look.accessory", and up to ${core_1.MAX_EXTRAS} more in "look.extras"):\n${list('accessories')}`,
        `The instrument's design ("look.model"): ${ids('models')}. Its finish ("look.finish"): ${ids('finishes')}`,
    ].join('\n\n');
}
/** What each part of a story is for. */
const SECTION_BRIEFS = {
    who: 'how they are in the band room: how they play, what they carry, one habit everyone has noticed, one thing they would never admit. 3-5 sentences',
    life: 'their life in the universe: the work they do, the thing they want, what is in the way, and ONE scene where something happens and they have to act. The heart of the story. 8-12 sentences in 2-4 short paragraphs',
    music: 'what this music does for this person, seen in something they do, with one or two real artists or songs. 3-4 sentences',
    ending: 'the choice or change that closes their chapter, and one object they leave where another student will find it. 3-5 sentences',
};
/** What the students are, for whoever invents or writes them. */
const FICTION = `WHAT THIS IS
Really good fan fiction of a life. The students are NOT the listener. They are different people, versions of the listener from a parallel universe: other names, other work, other troubles, the same heart. Someone who knows the listener should feel a tug of recognition they can't quite place. A stranger should simply get a good story.

- INVENT freely: events, jobs, journeys, friends, loves, rivals, creatures, laws of nature. Nothing has to have happened. What must be true is the feeling.
- METAPHOR, always. What an era was like becomes something in the world: a kind of work, a place, a machine, a weather. Never explain the metaphor, wink at it, or say what it stands for.
- ONE UNIVERSE, with its own logic. A place, a rule or a person that turns up twice is the same one.
- NOTHING REAL but the music. No real cities, countries, venues, employers, brands, films, books, games or people. No years or dates; seasons and months are fine. Nothing that sounds like a diary, a list of activities or a summary of a period.
- WINK at life, never report it. If the real event behind a scene could be named from reading it, invent a different scene.
- LOW MOMENTS BELONG HERE, at their full weight. A student may be lost, ashamed, lonely, furious, grieving, or stuck for a whole season, and the story may stay there a while before anything helps. Tell it in the universe's own terms (a tide that won't come back in, a lamp nobody has the heart to light) and through what they do. Don't hurry to cheer it up.
- NEVER, in anyone, in any disguise: illness of the mind or treatment for it, self-harm, or wanting to die. Never somebody else's illness or suffering used as a story. Never a real fight, breakup, illness or death retold.
- Children are welcome as child characters, with made-up names or nicknames. Nothing about a child should sound like information.
- All characters are your own: nobody from existing books, films or games, or from anybody else's Band Class.
- Don't make it about sleep or sleeplessness.`;
/** How the stories are told. */
const CRAFT = `HOW TO TELL IT
- Third person, present tense, plain words, mostly short sentences. A dry sense of humour and a soft heart.
- Particular things: a job with a snag in it, a tool, a price, a rule somebody ignores. One strange fact stated as if it were ordinary beats three pretty ones.
- Show feelings by what people do, and by what they avoid saying. Let something go wrong. Let someone want something badly and be a bit ridiculous about it.
- Songs and artists by their real names, as things in this world: a route, a signal, a password, a tool of the trade. Two to five in the whole story. Never quote lyrics.
- End on an action or an object, not a moral.
- Avoid: "a testament to", "tapestry", "echoes of", "whispers of", "little did they know", "in a world where", strings of adjectives, and sentences that say what something isn't before saying what it is.

THE SOUND OF IT (a made-up example from another universe; never reuse anything in it)
"Ottoline mends bells for the ferry company, which owns eleven ferries and, through an error nobody will own up to, forty bells. She took the job for a season. Every evening she rows the day's bell out to the middle of the strait and rings it once, to check. For a month she has been telling herself that the light that comes on across the water just afterwards is a coincidence. On Thursday she rings it twice. The light goes off, and on, and off, and on."`;
function systemPrompt(state) {
    return `You write "Band Class": stories about the students of one school band, who all live in the same invented universe.

${FICTION}

${CRAFT}

You're given THE UNIVERSE and this student's part in it. Keep to it: use its places by the names they have there, and at least one tie to another student, by name. Their name is settled: use it exactly.

THE STORIES SO FAR are finished. Agree with them: an object, a debt or a meeting they mention is the same one here, seen from the other side. Don't retell them, and don't reuse their images, jokes, turns of phrase or way of ending. WHAT IT WAS LIKE is the feeling to write from. It isn't a plot: don't retell it, find a story that feels that way, its low places included.

The room ("scene") is the nearest thing the band room has to their setting: choose the room id, then the hour, weather, light and props. The lists below may mention real places; your story may not. Instrument and outfit should suit the music and their work.

Reply with ONE JSON object and nothing else:
{
  "name": "their name in the universe, or an invented first and last name unlike the other students'",
  "title": "a short epithet from their life in the universe, e.g. 'the Bell Mender'",
  "instrument": "<instrument id>",
  "look": { "outfit": "<outfit id>", "pattern": "<pattern id>", "layer": "<layer id>", "bottom": "<bottom id>", "shoes": "<shoes id>", "build": "<build id>", "height": "<height id>", "hair": "<hair id>", "hairColor": "<hair colour id>", "hairColor2": "<hair colour id or none>", "facialHair": "<facial hair id>", "accessory": "<accessory id>", "extras": ["<accessory id>", ...], "model": "<design id>", "finish": "<finish id>" },
  "scene": { "kit": "<room id>", "modifiers": ["<modifier id>", ...] },
  "moods": [["one-word mood", 1-5], ... up to 5],
  "details": {
    "Instrument": "what they play and how, with a joke in it: 1 sentence",
    "Familiar": "the thing that goes everywhere with them (a gadget, a creature, an object with opinions), with its name if it has one: 1 sentence",
    "Sidekick": "a companion, by a made-up name: 1 sentence. Leave this out unless the story has one",
    "Alignment": "who they are in three short phrases, e.g. 'Restless, brave, terrible at goodbyes'"
  },
  "blurb": "their story in one sentence, for someone who meets their name in another student's story",
  "sections": {
${core_1.STORY_SECTIONS.map((s) => `    "${s.id}": "<${s.label}: ${SECTION_BRIEFS[s.id]}>"`).join(',\n')}
  }
}

Choose ids only from these lists, matching the hints to the student:

${catalogText(state)}`;
}
/** The music, by name: no counts, days or hours for a story to repeat. */
function musicText(s, before) {
    const key = (n) => n.trim().toLowerCase();
    const was = new Set((before?.top_artists ?? []).map((a) => key(a.name)));
    const stayed = s.top_artists.filter((a) => was.has(key(a.name)));
    const list = (label, items) => (items.length ? `${label}: ${items.join(', ')}.` : '');
    return [
        list('Artists, most loved first', s.top_artists.map((a) => a.name)),
        list('Songs', s.top_songs.slice(0, 12).map((t) => `"${t.title}" by ${t.artists[0] ?? 'someone'}`)),
        list('Albums', s.top_albums.map((a) => `${a.title} by ${a.artist}`)),
        list('Genres', s.genres.map((g) => g.name)),
        list('New to them', s.new_artists.map((a) => a.name)),
        list('Kept from the student before', stayed.map((a) => a.name)),
    ]
        .filter(Boolean)
        .join('\n');
}
function userMessage(args) {
    const { span, stats, before, character, keep, others, looks, neighbours, lore, essence, written } = args;
    const what = span.kind === 'guest'
        ? 'a GUEST PERFORMER who visits the class, with a repertoire of their own'
        : span.kind === 'interlude'
            ? 'an INTERLUDE: a quiet stretch between students. Make them a passing figure (a substitute, a caretaker, someone between two trains) who carries something from the student before to the one after; "who" and "ending" matter most, keep the others short'
            : span.kind === 'junior'
                ? 'a JUNIOR: a very small member of the band, a child with a made-up name or nickname. Keep it to "who", 2-3 sentences, funny and tender, and leave the other sections empty'
                : 'a STUDENT';
    const kept = keep
        .map((f) => {
        if (f === 'look')
            return `look: ${JSON.stringify(character.look)}`;
        if (f === 'scene')
            return `scene: ${JSON.stringify(character.scene)}`;
        if (f === 'moods')
            return `moods: ${JSON.stringify(character.moods)}`;
        if (f === 'name' || f === 'title' || f === 'instrument')
            return `${f}: ${JSON.stringify(character[f])}`;
        if (f === 'details')
            return `details: ${JSON.stringify(Object.fromEntries(character.details))}`;
        return `${f}: ${JSON.stringify((0, core_1.plainText)(character.sections[f]))}`;
    })
        .join('\n');
    return [
        `This is ${what}.`,
        lore ? `\nTHE UNIVERSE\n${loreText(lore, span.id)}` : '\nThere’s no universe written down yet: invent a corner of one.',
        written ? `\nTHE STORIES SO FAR (finished; agree with them, don't repeat them)\n${written}` : '',
        essence ? `\nWHAT IT WAS LIKE (a feeling to write from, not a plot)\n${essence}` : '',
        `\nTHE MUSIC (real)\n${musicText(stats, before)}`,
        kept ? `\nALREADY DECIDED (keep consistent with these; repeat them unchanged)\n${kept}` : '',
        neighbours.before ? `\nThe student before is ${neighbours.before}.` : '',
        neighbours.after ? `The student after is ${neighbours.after}.` : '',
        others.length ? `\nNames already taken: ${others.join(', ')}.` : '',
        looks ? `\nONLY A NEW LOOK IS WANTED: reply with {"look": {...}} and nothing else. Use the whole wardrobe, dress them boldly and to their music, and make them unlike the rest of the class:\n${looks.join('\n') || '(They’re the first.)'}` : '',
    ]
        .filter(Boolean)
        .join('\n');
}
/** The universe as one student's writer needs it. The landmarks' real names stay behind. */
function loreText(lore, id) {
    const mine = lore.members[id];
    const place = (p) => `- ${p.guise}: ${p.about}`;
    const theirs = lore.places.filter((p) => p.members.includes(id));
    const elsewhere = lore.places.filter((p) => !p.members.includes(id));
    const rest = Object.entries(lore.members).filter(([k, m]) => k !== id && m.name);
    return [
        lore.premise,
        theirs.length ? `Places in this student’s life:\n${theirs.map(place).join('\n')}` : '',
        elsewhere.length ? `Elsewhere in the universe:\n${elsewhere.map(place).join('\n')}` : '',
        lore.threads.length ? `What passes from story to story:\n${lore.threads.map((t) => `- ${t}`).join('\n')}` : '',
        rest.length ? `The others:\n${rest.map(([, m]) => `- ${m.name}: ${m.role || m.setting}`).join('\n')}` : '',
        mine?.setting
            ? `THIS STUDENT\nName: ${mine.name}\nWhere: ${mine.setting}\nWho: ${mine.role}\nWants: ${mine.want}\nSecret: ${mine.secret}\nWhat happens: ${mine.arc}\nTies: ${mine.ties}`
            : 'This student is new to the universe: give them a place in it, work to do, a want and a secret, and tie them to someone.',
    ]
        .filter(Boolean)
        .join('\n\n');
}
// --- step 1: the reader -------------------------------------------------------
exports.READER_SYSTEM = `You are the only one who reads a person's private record of one era of their life. A novelist is going to invent a character with the same heart, and must never learn what is in the record. Tell the novelist what the era was LIKE. Never tell them what happened.

- Write in feelings, pressures, textures and turns: what pulled, what weighed, what was new, what was being left, what was funny.
- Name nothing: no people, places, employers, brands, artists, titles, dates, numbers or events, and no quotes or near-quotes from what they wrote. If a sentence would let someone guess an entry in the record, make it vaguer.
- Kinds are fine: "a new city", "work that asked too much", "a small child in the house", "a long-distance habit they were proud of".
- HARD TIMES MATTER. If the era had a low stretch, say so plainly and give it its real weight: roughly when it came, what it was like from the inside, whether and how it lifted. Say it as weight, weather, distance, silence, effort. Not its cause, and not its name: never write the words for an illness, a treatment, a fight, a breakup or a death.
- If the record speaks of wanting to die or of self-harm, say only that this was as heavy as it got, and what still held. Nothing more.
- What other people went through is theirs. Someone else's illness, crisis or trouble is left out altogether, even if it filled the era; you may say that the person was carrying more than their own share.
- Say nothing about sleep.
- The [music] lines are what they listened to and how. Hear them with the rest: a song on repeat, a sound given up, hours that changed.
- Choose. A few things that made this era unlike any other are worth more than everything in it.

Too close: "Moved to Leeds, joined a climbing gym and worried about rent."
Right: "Starting again where nobody knew them. They found somewhere to put their restlessness before they found anywhere to sit down. Counting coins, and proud of it."

THE LANDMARKS are the places, jobs, communities and obsessions the era stood on. List each with its real name under "real" (that part is kept from the novelist), and under "about" what sort of thing it was and what it meant to them, with no names.
- If there is a MARGIN NOTE, it is the person's own word on what mattered: let it lead everything you write, and take the landmarks only from it.
- If there is none, choose one to three from the record yourself: what they kept going back to, made, or wrote about with the most feeling. Never a person, an illness, or somewhere they went to be treated. If nothing stands out, the list is empty.

Reply with ONE JSON object and nothing else:
{
  "stage": "where in life they were: 1-2 sentences",
  "light": "what gave joy or energy: 2-3 sentences",
  "weight": "what pressed on them: 1-2 sentences",
  "low": "the lowest stretch, as it felt from the inside, and what held: 2-4 sentences. Leave this out if there was none",
  "company": "who was around, by kind only (alone, a partner, a crowd of friends, a small child): 1 sentence",
  "sound": "what the music was doing for them: 1-2 sentences",
  "voice": "how they talk when nobody is listening: what they joke about, what they circle, how long their sentences run. No quotes: 1-2 sentences",
  "turn": "what was different by the end: 1-2 sentences",
  "textures": ["three to five sensory images that catch it, invented rather than taken from the record", ...],
  "landmarks": [{ "real": "its real name", "about": "what sort of thing, and what it meant: 1-2 sentences" }, ...]
}`;
function readerMessage(facts, note) {
    return [
        `THE MARGIN NOTE\n${note.trim() || '(None.)'}`,
        `\nTHE RECORD\n${facts.map((f) => `- [${f.kind}] ${f.text}`).join('\n') || '(Nothing was recorded.)'}`,
    ].join('\n');
}
/** What the reader passed on: the era as a few lines, and the note's landmarks. */
function readingFrom(raw) {
    const r = (raw && typeof raw === 'object' ? raw : {});
    const line = (label, v) => {
        const t = (0, core_1.cleanText)(Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x).join(' ') : v, 900);
        return t ? `${label}: ${t}` : '';
    };
    return {
        essence: [
            line('Stage', r.stage),
            line('Light', r.light),
            line('Weight', r.weight),
            line('Low', r.low),
            line('Company', r.company),
            line('Music', r.sound),
            line('Voice', r.voice),
            line('Turn', r.turn),
            line('Textures', r.textures),
        ]
            .filter(Boolean)
            .join('\n'),
        landmarks: (Array.isArray(r.landmarks) ? r.landmarks : [])
            .map((l) => ({ real: (0, core_1.cleanText)(l?.real, core_1.LIMITS.title), about: (0, core_1.cleanText)(l?.about, core_1.LIMITS.lore) }))
            .filter((l) => l.real || l.about)
            .slice(0, 8),
    };
}
// --- step 2: the arcs -----------------------------------------------------------
exports.ARCS_SYSTEM = `You are given what each era of one person's life was like, in order, as told by someone who read their private record and named nothing. A novelist will invent a universe from them, with one student for each era. Find what runs ACROSS the eras, which nobody has yet looked for.

- Look for what fades and comes back, what is carried too long, what is slowly learned, a question asked in one era and answered in another, a low stretch and its echo, a joy that changes its shape.
- An arc joins two eras or more. Say what it does in each, and where it is left.
- Two or three true ones are better than eight clever ones. Don't make a life tidier than it was: something may stay unfinished.
- Name nothing real, and add no facts. Never name an illness, a treatment, a fight, a breakup or a death.

Reply with ONE JSON object and nothing else:
{
  "shape": "the whole of it, first era to last: 2-3 sentences",
  "arcs": [{ "arc": "what runs through, and what it does in each era: 2-3 sentences", "eras": [1, 4, 9] }, ... 2 to 6]
}`;
/** What the eras were like, one after another. */
function arcsMessage(sources) {
    return [
        'THE ERAS, IN ORDER',
        ...sources.map(({ essence, landmarks }, i) => [`\n${i + 1}.`, essence || '(Nothing is known of it but its music.)', landmarks.length ? `What it stood on:\n${landmarks.map((l) => `- ${l.about}`).join('\n')}` : ''].filter(Boolean).join('\n')),
    ].join('\n');
}
/** The arcs as the world's maker is given them ('' when there's nothing in the reply). */
function arcsText(raw) {
    const r = (raw && typeof raw === 'object' ? raw : {});
    const arcs = (Array.isArray(r.arcs) ? r.arcs : [])
        .map((a) => ({ text: (0, core_1.cleanText)(a?.arc, core_1.LIMITS.lore), eras: (Array.isArray(a?.eras) ? a.eras : []).filter((n) => Number.isInteger(n)) }))
        .filter((a) => a.text)
        .slice(0, 8);
    return [(0, core_1.cleanText)(r.shape, core_1.LIMITS.lore), ...arcs.map((a) => `- ${a.text}${a.eras.length ? ` (Students ${a.eras.join(', ')}.)` : ''}`)].filter(Boolean).join('\n');
}
// --- step 3: the world ----------------------------------------------------------
exports.LORE_SYSTEM = `You are inventing the universe of "Band Class": one school band whose students all live in the same invented world, and whose stories will be written from your plan.

${FICTION}

THE UNIVERSE. Choose ONE kind of world that suits this person's music and landmarks, and give it a logic simple enough to say in a sentence. Be surprising: a world of trades, tides, post, weather or bridges can be better than another space station or magic school. The band room is the one door that opens from every part of it.

THE LANDMARKS are the bones of it. Each gets ONE counterpart (its "guise") that does in the universe what the real one did in life, and feels the same to be in. Work from what it was for and what it meant, never from how it looks or a play on its name. A tax office might be the house where the tides are weighed. A landmark in two eras is the same place in both stories, seen at different times. If there are few or none, invent places that suit what the eras were like.

WHAT RUNS THROUGH is the shape of the life behind the class. Give each of its arcs something in the universe that carries it from student to student, and let your threads grow out of them.

THE STUDENTS. Each gets work to do, a want, a secret, something that happens to them, and ties to one or two others by name. Where an era was heavy, so is its student's chapter: let it cost them something, and don't mend it by the last line unless it mended. Move about the universe: no two in a row in the same place or the same mood. Let objects travel from one to the next, and let something build.

Reply with ONE JSON object and nothing else:
{
  "premise": "the universe, its logic, and why the band room is in it: 3-6 sentences",
  "places": [{ "real": "the landmark's real name, copied exactly (empty if invented)", "guise": "its name in the universe", "about": "what it is and what goes on there, with one odd rule: 1-2 sentences", "students": [1, 4] }, ...],
  "threads": ["an object, rumour, debt or question that passes between stories, one sentence each", ... 4 to 8],
  "students": [
    { "n": 1, "name": "an invented first and last name", "setting": "where in the universe: 1 sentence", "role": "their work, and what everyone knows about them: 1 sentence", "want": "1 sentence", "secret": "1 sentence", "arc": "what happens, start to end: 2-3 sentences", "ties": "to one or two others, by name: 1-2 sentences" },
    ... one for every student listed, in the same order
  ]
}
Use a landmark's real name only under "real".`;
/** What a story started over must not come back to. */
function notAgain(lines) {
    const said = lines.filter(Boolean);
    return said.length ? `\nTHROWN AWAY (invent something else: not these names, this work, or anything like them)\n${said.map((l) => `- ${l}`).join('\n')}` : '';
}
/** What the universe is made from: what each era was like, the landmarks, and the music. (`old`: the one it replaces.) */
function loreMessage(sources, old = null, arcs = '') {
    const kinds = { era: '', interlude: ' (an INTERLUDE: a passing figure)', guest: ' (a GUEST PERFORMER)', junior: ' (a JUNIOR: a small child)' };
    const shared = (0, facts_1.sharedArtists)(sources);
    return [
        'THE CLASS, IN ORDER',
        ...sources.map(({ span, stats, essence, landmarks, character, keepName }, i) => [
            `\n${i + 1}.${kinds[span.kind]}${keepName && character.name ? ` Name (keep it): ${character.name}.` : ''}`,
            stats.top_artists.length ? `Sound: ${stats.top_artists.map((a) => a.name).join(', ')}${stats.genres.length ? ` (${stats.genres.map((g) => g.name).join(', ')})` : ''}.` : '',
            character.edited.includes('scene') ? `Their room (keep it): ${character.scene.kit}.` : '',
            essence,
            landmarks.length ? `Landmarks:\n${landmarks.map((l) => `- ${l.real}: ${l.about}`).join('\n')}` : '',
        ]
            .filter(Boolean)
            .join('\n')),
        arcs ? `\nWHAT RUNS THROUGH\n${arcs}` : '',
        shared.length ? `\nARTISTS WHO STAY\n${shared.map((c) => `- ${c}`).join('\n')}` : '',
        old ? notAgain([old.premise, ...sources.filter((s) => !s.keepName).map((s) => old.members[s.span.id]).filter((m) => m?.name).map((m) => `${m.name}: ${m.role}`)]) : '',
    ]
        .filter(Boolean)
        .join('\n');
}
/** The model's universe, with its numbered students put back to member ids, and what their eras were like. */
function loreFromReply(raw, sources) {
    const r = (raw && typeof raw === 'object' ? raw : {});
    const members = {};
    (Array.isArray(r.students) ? r.students : []).forEach((s, i) => {
        if (!s || typeof s !== 'object')
            return;
        const n = Number(s.n);
        const source = sources[Number.isInteger(n) && n >= 1 && n <= sources.length ? n - 1 : i];
        if (!source || members[source.span.id])
            return;
        members[source.span.id] = { ...s, ...(source.keepName && source.character.name ? { name: source.character.name } : {}) };
    });
    // One the model left out still has its era.
    for (const s of sources)
        members[s.span.id] = { ...members[s.span.id], essence: s.essence, heard: s.character.note };
    const places = (Array.isArray(r.places) ? r.places : []).map((p) => ({
        ...p,
        members: (Array.isArray(p?.students) ? p.students : []).map((n) => sources[Number(n) - 1]?.span.id).filter(Boolean),
    }));
    return (0, core_1.sanitizeLore)({ ...r, places, members });
}
// --- one student started over -----------------------------------------------------
exports.PLAN_SYSTEM = `You look after the universe of "Band Class": one school band whose students all live in the same invented world. One student is being started over. Their old story is gone. Invent a new person for their era, with a story nobody has told yet, in the universe as it stands.

${FICTION}

THE UNIVERSE and the other students stay exactly as they are. Tie the new student to one or two of the others, by name.

THE LANDMARKS are what mattered in this student's era. One that already has a counterpart in the universe keeps it. Every other one needs a counterpart (its "guise") that does in the universe what the real one did in life, and feels the same to be in. Work from what it was for and what it meant, never from how it looks or a play on its name. If there are none, you may invent a place or two that suit what the era was like.

Reply with ONE JSON object and nothing else:
{
  "student": { "name": "an invented first and last name", "setting": "where in the universe: 1 sentence", "role": "their work, and what everyone knows about them: 1 sentence", "want": "1 sentence", "secret": "1 sentence", "arc": "what happens, start to end: 2-3 sentences", "ties": "to one or two others, by name: 1-2 sentences" },
  "places": [{ "real": "the landmark's real name, copied exactly (empty if invented)", "guise": "its name in the universe", "about": "what it is and what goes on there, with one odd rule: 1-2 sentences" }, ...]
}
"places" holds only new ones. Use a landmark's real name only under "real".`;
/** The universe without one student: their plan goes, and so do the places only they had. */
function loreWithout(lore, id) {
    const { [id]: _gone, ...members } = lore.members;
    return {
        ...lore,
        places: lore.places.filter((p) => p.members.some((m) => m !== id)).map((p) => ({ ...p, members: p.members.filter((m) => m !== id) })),
        members,
    };
}
/** What a new student is planned from. `lore` is the universe without them. */
function planMessage(source, lore, old) {
    const { span, stats, essence, landmarks } = source;
    const kinds = { era: 'a STUDENT', interlude: 'an INTERLUDE: a passing figure', guest: 'a GUEST PERFORMER', junior: 'a JUNIOR: a small child' };
    const guiseOf = (real) => (real ? lore.places.find((p) => p.real.toLowerCase() === real.toLowerCase())?.guise : undefined);
    const others = Object.values(lore.members).filter((m) => m.name);
    return [
        `THE UNIVERSE\n${lore.premise}`,
        lore.places.length ? `\nIts places:\n${lore.places.map((p) => `- ${p.guise}: ${p.about}`).join('\n')}` : '',
        lore.threads.length ? `\nWhat passes from story to story:\n${lore.threads.map((t) => `- ${t}`).join('\n')}` : '',
        others.length ? `\nThe other students:\n${others.map((m) => `- ${m.name}: ${m.role || m.setting}`).join('\n')}` : '',
        `\nTHE NEW ONE is ${kinds[span.kind]}.`,
        stats.top_artists.length ? `Sound: ${stats.top_artists.map((a) => a.name).join(', ')}${stats.genres.length ? ` (${stats.genres.map((g) => g.name).join(', ')})` : ''}.` : '',
        essence,
        landmarks.length
            ? `Landmarks:\n${landmarks.map((l) => `- ${l.real}: ${l.about}${guiseOf(l.real) ? ` (Already in the universe: ${guiseOf(l.real)}.)` : ''}`).join('\n')}`
            : '',
        old?.name ? notAgain([[`${old.name}: ${old.role}`, old.setting, old.want, old.arc].filter(Boolean).join(' ')]) : '',
    ]
        .filter(Boolean)
        .join('\n');
}
/** The universe with its new student in it; null when the reply has no story to tell. */
function loreWithPlan(raw, source, lore, old) {
    const r = (raw && typeof raw === 'object' ? raw : {});
    const id = source.span.id;
    const text = (k) => (0, core_1.cleanText)(r.student?.[k], core_1.LIMITS.lore);
    const name = (0, core_1.cleanText)(r.student?.name, core_1.LIMITS.name);
    if (!name || !text('role') || !text('arc'))
        return null;
    const here = new Set(source.landmarks.map((l) => l.real.toLowerCase()).filter(Boolean));
    const known = new Set(lore.places.map((p) => p.real.toLowerCase()).filter(Boolean));
    const added = (Array.isArray(r.places) ? r.places : [])
        .filter((p) => p && typeof p === 'object' && !known.has((0, core_1.cleanText)(p.real, core_1.LIMITS.title).toLowerCase()))
        .map((p) => ({ ...p, members: [id] }));
    // The others' ties are to whoever sits there now.
    const renamed = (v) => old?.name ? JSON.parse(JSON.stringify(v), (_k, x) => (typeof x === 'string' ? x.split(old.name).join(name) : x)) : v;
    return (0, core_1.sanitizeLore)({
        premise: lore.premise,
        threads: renamed(lore.threads),
        // The new ones first: there's a limit, and the landmarks of this era are among them.
        places: [...added, ...lore.places.map((p) => (here.has(p.real.toLowerCase()) ? { ...p, members: [...p.members, id] } : p))],
        members: { [id]: { ...r.student, essence: source.essence, heard: source.character.note }, ...renamed(lore.members) },
    });
}
/** The most stories the editor may send back. */
const MOST_FIXES = 6;
// --- the stories together ----------------------------------------------------------
/** One finished story, as another writer or the editor reads it. */
const storyText = (c) => [`${c.name}${c.title ? `, ${c.title}` : ''}`, ...core_1.STORY_SECTIONS.map((s) => (0, core_1.plainText)(c.sections[s.id]).trim()).filter(Boolean)].join('\n');
/** The others' stories, in class order; those farthest from `at` go first when they don't all fit. */
function storiesText(stories, at, chars) {
    const told = stories.filter((s) => s.character.name && core_1.STORY_SECTIONS.some((x) => s.character.sections[x.id].trim())).map((s) => ({ at: s.at, text: storyText(s.character) }));
    const kept = new Set();
    let used = 0;
    for (const s of [...told].sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))) {
        if (used + s.text.length > chars)
            break;
        used += s.text.length + 2;
        kept.add(s.at);
    }
    return told.filter((s) => kept.has(s.at)).sort((a, b) => a.at - b.at).map((s) => s.text).join('\n\n');
}
exports.EDITOR_SYSTEM = `You are the editor of "Band Class": stories about the students of one school band, who all live in the same invented universe. They were written one after another. You are the first to read them all together.

Find what only shows when they're read together:
- Stories that contradict each other or the universe: an object in two places, a meeting only one of them had, a name that changed, a rule of the world that was forgotten.
- Things set up and dropped: an object left for somebody who never finds it, a debt nobody mentions again.
- The same image, joke, sentence shape or kind of ending in several stories. Keep the best one; change the others.
- A chapter that should be heavy, by its plan, told as if nothing much were the matter.
- Anything that reads like a real person's diary, or names an illness of the mind, a treatment, self-harm or wanting to die, however it's put.

Ask for as little as will mend it. A good story with a small flaw is better left alone, and an empty list is a fine answer. At most ${MOST_FIXES} students. When two stories disagree, change one of them.

Reply with ONE JSON object and nothing else:
{ "fixes": [{ "n": 3, "ask": "what to change in this student's story, and what to keep: 1-3 sentences" }, ...] }`;
function editorMessage(lore, finished) {
    return [
        `THE UNIVERSE\n${lore.premise}`,
        lore.places.length ? `\nIts places:\n${lore.places.map((p) => `- ${p.guise}: ${p.about}`).join('\n')}` : '',
        lore.threads.length ? `\nWhat should pass from story to story:\n${lore.threads.map((t) => `- ${t}`).join('\n')}` : '',
        '\nTHE STORIES, IN ORDER',
        ...finished.map(({ span, character }, i) => {
            const plan = lore.members[span.id];
            return `\n${i + 1}. ${storyText(character)}${plan?.arc ? `\n(The plan: ${plan.arc} ${plan.ties})` : ''}`;
        }),
    ]
        .filter(Boolean)
        .join('\n');
}
/** What the editor asks of whom, by member id. */
function fixesFrom(raw, finished) {
    const out = new Map();
    const list = raw?.fixes;
    for (const f of Array.isArray(list) ? list : []) {
        const id = finished[Number(f?.n) - 1]?.span.id;
        const ask = (0, core_1.cleanText)(f?.ask, 1000);
        if (!id || !ask || (!out.has(id) && out.size >= MOST_FIXES))
            continue;
        out.set(id, [out.get(id), ask].filter(Boolean).join(' '));
    }
    return out;
}
/** A reply in which the student is called what the universe calls them, whatever the writer did. */
function calledRight(raw, name) {
    const wrote = (0, core_1.cleanText)(raw?.name, core_1.LIMITS.name);
    if (!name || !raw || typeof raw !== 'object')
        return raw;
    if (!wrote || wrote === name)
        return { ...raw, name };
    const first = (n) => n.split(' ')[0];
    const edge = (n) => new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');
    const swap = (t) => {
        const whole = t.replace(edge(wrote), () => name);
        // A first name of its own ("Ivo"), not a word that starts a nickname ("the", "Old").
        return wrote.includes(' ') && first(wrote).length >= 3 && !/^(?:the|old|big|little|miss|mrs|captain|doctor)$/i.test(first(wrote)) ? whole.replace(edge(first(wrote)), () => first(name)) : whole;
    };
    const walk = (v) => typeof v === 'string' ? swap(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
    const { sections, details, blurb } = raw;
    return { ...raw, name, sections: walk(sections), details: walk(details), blurb: walk(blurb) };
}
/** A drafted choice the user switched off in the catalog doesn't count: the current one stays. */
function respectCatalog(drafted, current, catalog) {
    const off = (kind, id) => catalog[kind]?.[id]?.off === true;
    const pick = (kind, a, b) => (off(kind, a) ? b : a);
    return {
        ...drafted,
        instrument: pick('instruments', drafted.instrument, current.instrument),
        look: {
            ...drafted.look,
            ...Object.fromEntries(Object.keys(core_1.LOOK_KINDS).map((k) => [k, pick(core_1.LOOK_KINDS[k], drafted.look[k], current.look[k])])),
            hairColor2: off('hairColors', drafted.look.hairColor2) ? current.look.hairColor2 : drafted.look.hairColor2,
            extras: drafted.look.extras.filter((a) => !off('accessories', a)),
        },
        scene: {
            kit: pick('kits', drafted.scene.kit, current.scene.kit),
            modifiers: drafted.scene.modifiers.filter((m) => !off('modifiers', m)),
        },
    };
}
/** Take the drafted fields into the character, leaving the user's (unless forced) and those not asked for. */
function mergeDraft(current, raw, fields, force, catalog = {}) {
    const drafted = respectCatalog((0, core_1.sanitizeCharacter)(raw, current), current, catalog);
    const take = fields.filter((f) => force || !current.edited.includes(f));
    const next = { ...current, look: { ...current.look }, scene: { ...current.scene }, sections: { ...current.sections } };
    for (const f of take) {
        if (f === 'look')
            next.look = { ...drafted.look, skin: current.look.skin };
        else if (f === 'scene')
            next.scene = drafted.scene;
        else if (f === 'moods')
            next.moods = drafted.moods;
        else if (f === 'details') {
            next.details = drafted.details;
            next.blurb = drafted.blurb;
        }
        else if (f === 'name' || f === 'title' || f === 'instrument')
            next[f] = drafted[f];
        else
            next.sections[f] = drafted.sections[f];
    }
    next.edited = force ? current.edited.filter((f) => !take.includes(f)) : current.edited;
    next.drafted_at = new Date().toISOString();
    next.draft_error = null;
    return next;
}
/** A reply is asked for this often, with more room each time it was cut off. */
const TRIES = 3;
/** The most room for one reply, thinking included. Only what's used costs time. */
const MOST_TOKENS = 60_000;
/**
 * Room for the universe. The model thinks about it for longer than it writes
 * (15,000 tokens and more, for a class of 16), and a reply that's cut off is
 * minutes thrown away: so, plenty from the start.
 */
const UNIVERSE_TOKENS = 40_000;
const REPAIR_SYSTEM = 'Turn the text below into ONE valid JSON object with the same content. Reply with the JSON only.';
async function askForJson(llm, system, user, tokens = 3500, want = { what: 'a reply', lacks: () => '' }) {
    const room = typeof tokens === 'number' ? { tokens } : tokens;
    let repaired = false;
    let wrong = '';
    for (let i = 1; i <= TRIES; i++) {
        let cut = false;
        const ask = async (sys, text) => {
            cut = false;
            try {
                return await llm.ask(sys, text, room.tokens, () => {
                    cut = true;
                });
            }
            catch (err) {
                // All of it went on thinking: more room may do.
                if (cut)
                    return '';
                throw err;
            }
        };
        const check = (reply) => {
            const found = cut ? null : (0, json_1.extractJson)(reply);
            wrong = cut ? `cut off at ${room.tokens} tokens` : found ? want.lacks(found) : 'not whole JSON';
            // What was wrong, for whoever runs this; never what it said.
            if (wrong)
                console.warn(`Band Class: ${want.what} couldn’t be used (try ${i} of ${TRIES}): ${wrong}; ${reply.length} characters.`);
            return wrong ? null : found;
        };
        const reply = await ask(system, user);
        const found = check(reply);
        if (found)
            return found;
        if (cut)
            room.tokens = Math.min(MOST_TOKENS, room.tokens * 2);
        else if (!repaired && !(0, json_1.extractJson)(reply)) {
            repaired = true;
            const mended = check(await ask(REPAIR_SYSTEM, reply.slice(0, 80_000)));
            if (mended)
                return mended;
        }
    }
    throw new Error(`The model did not reply in the expected format (${wrong}).`);
}
/** Whether there's any text under one of these keys. */
const says = (raw, ...keys) => keys.some((k) => (Array.isArray(raw?.[k]) ? raw[k].length > 0 : typeof raw?.[k] === 'string' && raw[k].trim() !== ''));
const WANTED = {
    reading: { what: 'the feel of an era', lacks: (r) => (says(r, 'stage', 'light', 'weight', 'low', 'company', 'turn', 'textures') ? '' : 'nothing of the era in it') },
    universe: { what: 'the universe', lacks: (r) => (!says(r, 'premise') ? 'no premise in it' : Array.isArray(r.students) && r.students.length ? '' : 'no students in it') },
    arcs: { what: 'what runs through the eras', lacks: (r) => (says(r, 'shape', 'arcs') ? '' : 'no arcs in it') },
    editor: { what: 'the editor’s list', lacks: (r) => (Array.isArray(r.fixes) ? '' : 'no list in it') },
    plan: { what: 'a new student’s plan', lacks: (r) => (says(r.student, 'name') && says(r.student, 'role') && says(r.student, 'arc') ? '' : 'no new student in it') },
    story: { what: 'a story', lacks: (r) => (['name', 'title', 'instrument', 'look', 'scene', 'moods', 'details', 'blurb', 'sections'].some((k) => k in r) ? '' : 'nothing of a student in it') },
};
/** How often a reply with something real in it is sent back before the sentences are cut. */
const SEND_BACK = 2;
/**
 * Ask, and let nothing real through: `seen` is the part of the reply that will
 * be used. (What was found is only ever told to the user's own LLM.)
 */
async function askVeiled(llm, veil, system, user, tokens, want, seen = (raw) => raw) {
    let raw;
    let found = [];
    // Sent back, a reply needs as much room as it did the first time.
    const room = { tokens };
    for (let i = 0; i <= SEND_BACK; i++) {
        const again = found.length
            ? `\n\nYOUR LAST ANSWER USED REAL DETAILS, WHICH MAY NOT APPEAR: ${found.slice(0, 30).map((f) => `"${f}"`).join(', ')}. Answer again in full, with something invented (and not merely renamed) in place of each.`
            : '';
        raw = await askForJson(llm, system, user + again, room, want);
        found = veil.find(seen(raw));
        if (!found.length)
            return raw;
    }
    console.warn(`Band Class: cut ${found.length} real detail(s) the model kept using.`);
    return veil.strip(raw);
}
/** The LLM, counting what each step sends and gets. (Tokens stay 0 when the app doesn't know them; only they have the thinking in them.) */
function counted(llm, sizes) {
    return (step) => ({
        room: llm.room,
        ask: async (system, user, maxTokens, onCut) => {
            const s = (sizes[step] ??= { calls: 0, chars_in: 0, chars_out: 0, tokens_in: 0, tokens_out: 0 });
            s.calls++;
            s.chars_in += system.length + user.length;
            const reply = await llm.ask(system, user, maxTokens, onCut, (u) => {
                s.tokens_in += u.input;
                s.tokens_out += u.output;
            });
            s.chars_out += reply.length;
            return reply;
        },
    });
}
/** The most of one era's record to send, in characters: about 120,000 tokens. */
const MOST_RECORD = 480_000;
/** The most of the others' stories to send. */
const MOST_STORIES = 160_000;
const NOT_READ = (why) => `Written from the music alone: their era couldn’t be read (${why}) Redraft them to try again.`;
const reason = (err) => err?.message || String(err);
/**
 * The job: draft each asked-for member in class order.
 *
 * Someone written by themselves is saved when they're done. A whole class is
 * saved at the end, with its new universe, so that there's never an old story
 * in a new universe: cancelled or failed before then, nothing has changed.
 * Anyone who couldn't be written by then (they're tried twice) is left
 * unwritten in it, with the reason on their page.
 */
async function runDraft(host, userId, ctx) {
    const params = parseDraftParams(ctx.params);
    const model = await host.llm(userId);
    if (!model)
        throw new Error('Set up the LLM first.');
    const sizes = {};
    const llm = counted(model, sizes);
    // The class as it is now: later edits to the boundaries don't move this run.
    const state = await (0, class_1.loadState)(host, userId);
    const { spans } = await (0, class_1.memberSpans)(host, userId, state);
    const wanted = spans.filter(
    // Someone put in by hand is written only when asked for by name.
    (s) => (params.ids ? params.ids.includes(s.id) : params.fresh ? (0, core_1.inClassRedraft)({ cast: s.cast, character: (0, core_1.characterOf)(state, s.id) }) : !s.cast) &&
        (!params.onlyNew || !state.characters[s.id]?.drafted_at));
    const fields = params.fields ?? [...core_1.CHARACTER_FIELDS];
    const stats = await host.music.stats(userId, spans.flatMap((s) => s.ranges));
    for (const s of spans)
        if (!stats.has(s.id))
            stats.set(s.id, (0, class_1.noStats)());
    const system = systemPrompt(state);
    const stop = () => {
        if (ctx.isCancelled())
            throw new Error('cancelled');
    };
    /** What eras were like, when there's no universe to keep it in. */
    const essences = new Map();
    const recordRoom = Math.max(6000, Math.min(MOST_RECORD, model.room(12_000)));
    // Each era is compared with the student before (guests visit; they aren't an era).
    const eraBefore = (span) => spans.filter((s) => s.kind !== 'guest' && !!s.to && s.to < span.from).at(-1) ?? null;
    const statsBefore = (span) => {
        const before = eraBefore(span);
        return before ? stats.get(before.id) : null;
    };
    const lives = new Map();
    const lifeOf = async (span) => {
        const life = lives.get(span.id) ?? (await host.life(userId, span.range, eraBefore(span)?.range ?? null));
        lives.set(span.id, life);
        return life;
    };
    // Everything real that's known of so far; it's made again as more is.
    const reals = new Set((state.lore?.places ?? []).map((p) => p.real).filter(Boolean));
    let veil = null;
    const veilOf = () => {
        // (An old universe has no say in the one that replaces it.)
        const world = whole ? invented : lore;
        const own = world ? [world.premise, ...world.threads, ...world.places.map((p) => p.guise), ...Object.values(world.members).map((m) => m.name)] : [];
        const knows = `${lives.size}|${reals.size}|${own.join('|')}`;
        if (veil?.knows !== knows)
            veil = { knows, is: (0, veil_1.makeVeil)({ lives: [...lives.values()], notes: spans.map((s) => (0, core_1.characterOf)(state, s.id).note), reals: [...reals], music: [...stats.values()], own }) };
        return veil.is;
    };
    const read = async (span) => {
        try {
            // A junior has no era to read: only what's in the margin.
            const life = span.ranges.length ? await lifeOf(span) : null;
            const { note } = (0, core_1.characterOf)(state, span.id);
            const lived = life ? (0, facts_1.lifeFacts)(life) : [];
            // (The writer has the music anyway.)
            if (!lived.length && !note.trim())
                return { essence: '', landmarks: [] };
            const facts = (0, facts_1.fitFacts)([...lived, ...(0, facts_1.musicFacts)(stats.get(span.id), statsBefore(span))], recordRoom);
            const reading = readingFrom(await askVeiled(llm('reader'), veilOf(), exports.READER_SYSTEM, readerMessage(facts, note), 10_000, WANTED.reading));
            for (const l of reading.landmarks)
                if (l.real)
                    reals.add(l.real);
            return reading;
        }
        catch (err) {
            console.error('Band Class: an era went unread:', reason(err));
            return { essence: '', landmarks: [], unread: reason(err) };
        }
    };
    /** Whose story is told from the music alone, and why. */
    const unread = new Map();
    // The universe comes before the stories: made afresh when the whole class is
    // written, and otherwise only when there's none yet (one from before it was
    // a universe has nowhere in it for anyone to live).
    let lore = state.lore && Object.values(state.lore.members).some((m) => m.role) ? state.lore : null;
    const telling = fields.some((f) => f === 'scene' || core_1.STORY_SECTIONS.some((s) => s.id === f));
    const everyone = !params.ids && !params.onlyNew;
    /** Saved together at the end, or not at all. */
    const whole = everyone && telling;
    let invented = null;
    /** One student started over in a universe that stays: they're planned again, by themselves. */
    const replan = params.fresh === true && !everyone && !!lore;
    if (telling && wanted.length > 0 && (everyone || !lore)) {
        const redone = new Set(fields.includes('name') ? wanted.map((s) => s.id) : []);
        const sources = [];
        for (const [i, span] of spans.entries()) {
            stop();
            await ctx.updateProgress({ phase: 'writing', message: `Getting a feel for ${fmtMonth(span.from)} – ${fmtMonth(span.to)} (${i + 1} of ${spans.length})`, done: 0, total: wanted.length });
            let reading = await read(span);
            if (reading.unread) {
                stop();
                reading = await read(span);
            }
            if (reading.unread)
                unread.set(span.id, reading.unread);
            const now = (0, core_1.characterOf)(state, span.id);
            const character = params.fresh && redone.has(span.id) ? (0, core_1.startedOver)(now, span.id, span.kind) : now;
            sources.push({
                span,
                stats: stats.get(span.id),
                essence: reading.essence,
                landmarks: reading.landmarks,
                character,
                keepName: !redone.has(span.id) || (character.edited.includes('name') && !params.force),
            });
        }
        let arcs = '';
        if (sources.filter((s) => s.essence).length >= 3) {
            stop();
            await ctx.updateProgress({ phase: 'writing', message: 'Looking for what runs through them all', done: 0, total: wanted.length });
            try {
                arcs = arcsText(await askVeiled(llm('arcs'), veilOf(), exports.ARCS_SYSTEM, arcsMessage(sources), 10_000, WANTED.arcs));
            }
            catch (err) {
                console.error('Band Class: no arcs this time:', reason(err));
            }
        }
        stop();
        await ctx.updateProgress({ phase: 'writing', message: 'Inventing their universe', done: 0, total: wanted.length });
        try {
            const raw = await askVeiled(llm('world'), veilOf(), exports.LORE_SYSTEM, loreMessage(sources, params.fresh ? state.lore : null, arcs), UNIVERSE_TOKENS, WANTED.universe);
            const next = loreFromReply(raw, sources);
            if (!next)
                throw new Error('The model’s reply had no universe in it.');
            lore = invented = next;
            for (const p of next.places)
                if (p.real)
                    reals.add(p.real);
            if (!whole)
                await (0, class_1.updateState)(host, userId, (s) => {
                    s.lore = next;
                });
        }
        catch (err) {
            // Starting over in the old universe would only tell the old stories again.
            if (params.fresh)
                throw new Error(`No new universe came of it, so nothing was changed. ${reason(err)}`);
            // Without it the stories are still written, each in a corner of its own.
            console.error('Band Class: no universe this time:', reason(err));
        }
        if (!lore)
            for (const s of sources)
                essences.set(s.span.id, s.essence);
    }
    /** What a reply makes of someone. */
    const draftOf = (now, span, raw, name) => {
        const next = mergeDraft(params.fresh ? { ...(0, core_1.startedOver)(now, span.id, span.kind), name } : now, raw, fields, params.force === true, state.catalog);
        const why = unread.get(span.id);
        return why ? { ...next, draft_error: NOT_READ(why).slice(0, 300) } : next;
    };
    /** Of a class saved at the end: what everybody's reply was, and who that makes them. */
    const replies = new Map();
    const finished = new Map();
    let latest = state;
    let done = 0;
    /** Ask for one member's story (or whatever part of them is wanted). `edit`: their first version, and what to change in it. */
    const compose = async (span, edit) => {
        const existing = (0, core_1.characterOf)(latest, span.id);
        const character = params.fresh ? (0, core_1.startedOver)(existing, span.id, span.kind) : existing;
        const take = fields.filter((f) => params.force || !character.edited.includes(f));
        if (take.length === 0)
            return null;
        const i = spans.indexOf(span);
        const onlyLook = take.length === 1 && take[0] === 'look';
        let planned = null;
        if (replan && lore) {
            await ctx.updateProgress({ phase: 'writing', message: `Starting ${existing.name || 'them'} over`, done, total: wanted.length });
            const reading = await read(span);
            if (reading.unread)
                throw new Error(`Their era couldn’t be read. ${reading.unread}`);
            const source = { span, stats: stats.get(span.id), essence: reading.essence, landmarks: reading.landmarks, character, keepName: false };
            const old = lore.members[span.id];
            const rest = loreWithout(lore, span.id);
            const raw = await askVeiled(llm('planner'), veilOf(), exports.PLAN_SYSTEM, planMessage(source, rest, old), 10_000, WANTED.plan);
            // Kept once the story is written: until then the old one stands, and its plan with it.
            planned = loreWithPlan(raw, source, rest, old);
            if (!planned)
                throw new Error('No new story was planned.');
            for (const p of planned.places)
                if (p.real)
                    reals.add(p.real);
        }
        // Someone new to the universe, or whose margin note has changed since: read their era again.
        if (!planned && !whole && lore && telling && lore.members[span.id]?.heard !== (0, core_1.characterOf)(state, span.id).note.trim()) {
            const { essence, landmarks, unread: why } = await read(span);
            // What's known of them already is better than nothing.
            if (why && lore.members[span.id]?.essence)
                throw new Error(`Their era couldn’t be read again. ${why}`);
            if (why)
                unread.set(span.id, why);
            else {
                unread.delete(span.id);
                // Landmarks it has no place for yet still count for something.
                const known = new Set(lore.places.map((p) => p.real.toLowerCase()));
                const fresh = landmarks.filter((l) => l.about && !known.has(l.real.toLowerCase())).map((l) => l.about);
                const here = new Set(landmarks.map((l) => l.real.toLowerCase()));
                const entry = {
                    ...lore.members[span.id],
                    essence: [essence, fresh.length ? `Also mattered (give each a counterpart in the universe): ${fresh.join(' ')}` : ''].filter(Boolean).join('\n'),
                    heard: (0, core_1.characterOf)(state, span.id).note,
                };
                lore =
                    (0, core_1.sanitizeLore)({
                        ...lore,
                        places: lore.places.map((p) => (p.real && here.has(p.real.toLowerCase()) && !p.members.includes(span.id) ? { ...p, members: [...p.members, span.id] } : p)),
                        members: { ...lore.members, [span.id]: entry },
                    }) ?? lore;
                const next = lore;
                await (0, class_1.updateState)(host, userId, (s) => {
                    s.lore = next;
                });
            }
        }
        if (!onlyLook && span.ranges.length)
            await lifeOf(span);
        const veil = veilOf();
        const world = planned ?? lore;
        // Their name was settled with the universe: the others' stories have it. (Asked for another by itself, the writer finds one.)
        const settled = world?.members[span.id]?.name ?? '';
        const name = !take.includes('name') ? character.name : whole || planned || !character.drafted_at ? settled : '';
        // What an earlier draft said is kept to, less anything real; what the user wrote is theirs.
        const sections = { ...character.sections };
        for (const { id } of core_1.STORY_SECTIONS)
            if (!character.edited.includes(id))
                sections[id] = veil.strip(sections[id]);
        const nameOf = (s) => (s ? (everyone && lore?.members[s.id]?.name) || (0, core_1.characterOf)(latest, s.id).name || null : null);
        // The others as they now are: in a class being written, those already written.
        const others = spans.flatMap((s, at) => {
            const c = s.id === span.id ? undefined : whole && wanted.includes(s) ? finished.get(s.id) : latest.characters[s.id];
            return c ? [{ at, character: { ...c, sections: veil.strip(c.sections) } }] : [];
        });
        const user = userMessage({
            span,
            stats: stats.get(span.id),
            before: statsBefore(span),
            character: { ...character, sections },
            keep: core_1.CHARACTER_FIELDS.filter((f) => !take.includes(f) && (character.edited.includes(f) || character.drafted_at)),
            others: spans.filter((s) => s.id !== span.id).map((s) => (everyone && lore?.members[s.id]?.name) || (0, core_1.characterOf)(latest, s.id).name).filter(Boolean),
            written: take.some((f) => f === 'details' || core_1.STORY_SECTIONS.some((s) => s.id === f)) ? storiesText(others, i, Math.max(0, Math.min(MOST_STORIES, model.room(12_000) - system.length - 13_000))) : '',
            ...(onlyLook
                ? {
                    looks: spans
                        .filter((s) => s.id !== span.id && latest.characters[s.id])
                        .map((s) => {
                        const l = (0, core_1.characterOf)(latest, s.id).look;
                        return `- ${[l.build, l.height, l.hairColor, l.hair, l.pattern, l.outfit, l.layer, l.bottom, l.shoes, l.accessory, ...l.extras].filter((x) => x !== 'none' && x !== 'plain').join(', ')}`;
                    }),
                }
                : {}),
            neighbours: { before: nameOf(spans[i - 1]), after: nameOf(spans[i + 1]) },
            lore: world,
            essence: world?.members[span.id]?.essence ?? essences.get(span.id) ?? '',
        });
        const again = edit
            ? `\n\nYOU WROTE THIS STUDENT ONCE ALREADY:\n${JSON.stringify({ title: edit.was.title, details: Object.fromEntries(edit.was.details), blurb: edit.was.blurb, sections: edit.was.sections })}\n\nTHE EDITOR ASKS: ${edit.ask}\nWrite it again in full, changing what was asked and keeping what was good.`
            : '';
        const ask = (more) => askVeiled(llm(edit ? 'rewrites' : 'writer'), veil, system, user + again + more, 12_000, WANTED.story, (r) => ({
            ...(take.includes('name') ? { name: r.name } : {}),
            ...(take.includes('title') ? { title: r.title } : {}),
            ...(take.includes('moods') ? { moods: r.moods } : {}),
            ...(take.includes('details') ? { details: r.details, blurb: r.blurb } : {}),
            sections: Object.fromEntries(core_1.STORY_SECTIONS.filter((x) => take.includes(x.id)).map((x) => [x.id, r.sections?.[x.id]])),
        }));
        // A part left out would leave the old one standing, and nobody told.
        const parts = (0, core_1.storyPartsOf)(span.kind).filter((x) => take.includes(x));
        const missing = (r) => parts.filter((x) => !(0, core_1.cleanText)(r.sections?.[x], core_1.LIMITS.section, true));
        let raw = await ask('');
        if (missing(raw).length)
            raw = await ask(`\n\nYOUR LAST ANSWER LEFT OUT ${missing(raw).map((x) => `"sections.${x}"`).join(', ')}. Answer again in full.`);
        if (missing(raw).length) {
            const labels = core_1.STORY_SECTIONS.filter((x) => missing(raw).includes(x.id)).map((x) => `“${x.label}”`);
            throw new Error(`The model left out ${labels.join(', ')}.`);
        }
        return { raw: calledRight(raw, name), name: name || settled, planned };
    };
    const labelOf = (span) => (whole && lore?.members[span.id]?.name) || (0, core_1.characterOf)(latest, span.id).name || `${fmtMonth(span.from)} – ${fmtMonth(span.to)}`;
    const failed = new Map();
    const finish = async (span) => {
        try {
            const reply = await compose(span);
            if (reply && whole) {
                replies.set(span.id, reply);
                finished.set(span.id, draftOf((0, core_1.characterOf)(latest, span.id), span, reply.raw, reply.name));
            }
            else if (reply) {
                const next = await (0, class_1.updateState)(host, userId, (s) => {
                    s.characters[span.id] = draftOf((0, core_1.characterOf)(s, span.id), span, reply.raw, reply.name);
                    if (reply.planned)
                        s.lore = reply.planned;
                    // Given another name, they have it in the universe too.
                    if (s.lore)
                        s.lore = (0, core_1.renamedIn)(s.lore, span.id, s.characters[span.id].name);
                });
                if (lore)
                    lore = next.lore ?? lore;
            }
            failed.delete(span.id);
            done++;
        }
        catch (err) {
            if (reason(err) === 'cancelled')
                throw err;
            failed.set(span.id, reason(err));
        }
    };
    for (const span of wanted) {
        stop();
        latest = await (0, class_1.loadState)(host, userId);
        await ctx.updateProgress({ phase: 'writing', message: `Writing ${labelOf(span)} (${done + failed.size + 1} of ${wanted.length})`, done, total: wanted.length });
        await finish(span);
        const why = failed.get(span.id);
        if (why && !whole)
            await (0, class_1.updateState)(host, userId, (s) => {
                s.characters[span.id] = { ...(0, core_1.characterOf)(s, span.id), draft_error: `The last draft didn’t work: ${why}${params.fresh ? ' So nothing was changed.' : ''}`.slice(0, 300) };
            });
    }
    if (whole && wanted.length > 0) {
        for (const span of wanted.filter((s) => failed.has(s.id))) {
            stop();
            await ctx.updateProgress({ phase: 'writing', message: `Trying ${labelOf(span)} again`, done, total: wanted.length });
            await finish(span);
        }
        if (done === 0)
            throw new Error(`No story came of it, so nothing was changed. ${[...failed.values()][0]}`);
        // The class read as one, and mended where it doesn't hold together. What the editor can't do is left as it was.
        if (lore && replies.size > 1) {
            stop();
            await ctx.updateProgress({ phase: 'writing', message: 'Reading the class through', done, total: wanted.length });
            const all = spans.flatMap((span) => (finished.has(span.id) ? [{ span, character: finished.get(span.id) }] : []));
            let fixes = new Map();
            try {
                fixes = fixesFrom(await askVeiled(llm('editor'), veilOf(), exports.EDITOR_SYSTEM, editorMessage(lore, all), 12_000, WANTED.editor), all);
            }
            catch (err) {
                console.error('Band Class: no editing this time:', reason(err));
            }
            let n = 0;
            for (const [id, ask] of fixes) {
                stop();
                const span = spans.find((s) => s.id === id);
                await ctx.updateProgress({ phase: 'writing', message: `Mending ${labelOf(span)} (${++n} of ${fixes.size})`, done, total: wanted.length });
                try {
                    const first = replies.get(id);
                    const better = await compose(span, { was: finished.get(id), ask });
                    if (!better)
                        continue;
                    // The words only: they keep the look and the room they were given.
                    const { sections, details, blurb } = better.raw;
                    const reply = { ...first, raw: { ...first.raw, sections, ...(details ? { details } : {}), ...(blurb ? { blurb } : {}) } };
                    replies.set(id, reply);
                    finished.set(id, draftOf((0, core_1.characterOf)(latest, id), span, reply.raw, reply.name));
                }
                catch (err) {
                    console.error('Band Class: a story is left as it was before the editor:', reason(err));
                }
            }
        }
        stop();
        // All of it at once. (Margin notes, and edits made meanwhile that aren't being replaced, are taken as they are now.)
        await (0, class_1.updateState)(host, userId, (s) => {
            if (invented)
                s.lore = invented;
            for (const span of wanted) {
                const now = (0, core_1.characterOf)(s, span.id);
                const reply = replies.get(span.id);
                if (reply)
                    s.characters[span.id] = draftOf(now, span, reply.raw, reply.name);
                const why = failed.get(span.id);
                if (!why)
                    continue;
                // Their old story belongs to a universe that's gone.
                const blank = invented ? mergeDraft(now, { ...(0, core_1.startedOver)(now, span.id, span.kind), name: invented.members[span.id]?.name ?? '' }, fields, params.force === true) : now;
                s.characters[span.id] = { ...blank, drafted_at: invented ? null : now.drafted_at, draft_error: `They couldn’t be written: ${why}`.slice(0, 300) };
            }
        });
    }
    const fromMusic = wanted.filter((s) => unread.has(s.id) && !failed.has(s.id)).length;
    console.info(`Band Class: ${Object.entries(sizes).map(([step, x]) => `${step} ${x.calls} calls, ${x.chars_in} characters in, ${x.chars_out} out${x.tokens_in ? ` (${x.tokens_in} tokens in, ${x.tokens_out} out with thinking)` : ''}`).join('; ') || 'nothing asked'}.`);
    const notes = [failed.size ? `${failed.size} failed` : '', fromMusic ? `${fromMusic} from the music alone, because their era couldn’t be read` : ''].filter(Boolean);
    const summary = `Wrote ${done} of ${wanted.length}${notes.length ? `; ${notes.join('; ')} (see their pages)` : ''}.`;
    await ctx.updateProgress({ phase: 'done', message: summary, done, total: wanted.length, failed: failed.size + fromMusic });
    return { done, failed: failed.size, unread: fromMusic, total: wanted.length, sizes };
}
