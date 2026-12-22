"use strict";
/**
 * Band Class — the local LLM drafts each student: a name and title, an
 * instrument, a look, a room (a scene kit and its modifiers, from the
 * catalog), moods, and the four parts of their story. The stories are fan
 * fiction of a life: the students aren't the user but versions of them from a
 * parallel universe, and nobody else's class is any part of it.
 *
 *   1. The READER sees an era's private record (facts.ts, less what veil.ts
 *      takes out) and the user's margin note. It passes on what the era was
 *      like, and which landmarks the note names; never what happened.
 *   2. The WORLD: from those, one universe for the whole class (BandLore), in
 *      which each landmark is always the same invented place.
 *   3. The WRITER tells each student's story from the universe and the music.
 *      It never sees the record, the note, or a landmark's real name.
 *
 * What each of them writes goes through the veil: anything real in it is sent
 * back to be written again, and in the end cut.
 *
 * Runs as one of the host's background jobs. A field the user edited is theirs: a
 * draft leaves it alone unless they ask for that field (`force`), or for the
 * student, or the whole class, to be started over (`fresh`): then the plan their
 * story came from goes too, and only the margin note stays.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PLAN_SYSTEM = exports.LORE_SYSTEM = exports.READER_SYSTEM = void 0;
exports.parseDraftParams = parseDraftParams;
exports.systemPrompt = systemPrompt;
exports.userMessage = userMessage;
exports.readerMessage = readerMessage;
exports.readingFrom = readingFrom;
exports.loreMessage = loreMessage;
exports.loreFromReply = loreFromReply;
exports.loreWithout = loreWithout;
exports.planMessage = planMessage;
exports.loreWithPlan = loreWithPlan;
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
- Hard times appear only as weather, distance, silence or a long repair. Never illness (of body or mind), treatment, self-harm, a fight or its cause, a breakup or a death as something that happened to them.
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

You're given THE UNIVERSE and this student's part in it. Keep to it: use its places by the names they have there, and at least one tie to another student, by name. WHAT IT WAS LIKE is the feeling to write from. It isn't a plot: don't retell it, find a story that feels that way.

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
    const { span, stats, before, character, keep, others, looks, neighbours, lore, essence } = args;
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
- Name nothing: no people, places, employers, brands, titles, dates, numbers or events, and no quotes or near-quotes from what they wrote. If a sentence would let someone guess an entry in the record, make it vaguer.
- Kinds are fine: "a new city", "work that asked too much", "a small child in the house", "a long-distance habit they were proud of".
- If the record touches illness (of body or mind), treatment, a fight, a breakup, a death or despair, leave it out. You may say that the season was heavy, and no more.
- Say nothing about sleep.
- Choose. Three things that made this era unlike any other are worth more than everything in it.

Too close: "Moved to Leeds, joined a climbing gym and worried about rent."
Right: "Starting again where nobody knew them. They found somewhere to put their restlessness before they found anywhere to sit down. Counting coins, and proud of it."

THE MARGIN NOTE, if there is one, is the person's own word on what mattered: let it lead. The places, jobs, communities and obsessions it names are their LANDMARKS. List each with its real name under "real" (that part is kept from the novelist), and under "about" what sort of thing it was and what it meant to them, with no names. Landmarks come only from the margin note; without one, the list is empty.

Reply with ONE JSON object and nothing else:
{
  "stage": "where in life they were: 1-2 sentences",
  "light": "what gave joy or energy: 1-2 sentences",
  "weight": "what pressed on them, gently put: 1 sentence",
  "company": "who was around, by kind only (alone, a partner, a crowd of friends, a small child): 1 sentence",
  "turn": "what was different by the end: 1-2 sentences",
  "textures": ["a sensory image or two that catches it, invented rather than taken from the record", ...],
  "landmarks": [{ "real": "its real name", "about": "what sort of thing, and what it meant: 1 sentence" }, ...]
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
        const t = (0, core_1.cleanText)(Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x).join(' ') : v, 600);
        return t ? `${label}: ${t}` : '';
    };
    return {
        essence: [line('Stage', r.stage), line('Light', r.light), line('Weight', r.weight), line('Company', r.company), line('Turn', r.turn), line('Textures', r.textures)]
            .filter(Boolean)
            .join('\n'),
        landmarks: (Array.isArray(r.landmarks) ? r.landmarks : [])
            .map((l) => ({ real: (0, core_1.cleanText)(l?.real, core_1.LIMITS.title), about: (0, core_1.cleanText)(l?.about, core_1.LIMITS.lore) }))
            .filter((l) => l.real || l.about)
            .slice(0, 8),
    };
}
// --- step 2: the world ----------------------------------------------------------
exports.LORE_SYSTEM = `You are inventing the universe of "Band Class": one school band whose students all live in the same invented world, and whose stories will be written from your plan.

${FICTION}

THE UNIVERSE. Choose ONE kind of world that suits this person's music and landmarks, and give it a logic simple enough to say in a sentence. Be surprising: a world of trades, tides, post, weather or bridges can be better than another space station or magic school. The band room is the one door that opens from every part of it.

THE LANDMARKS are the bones of it. Each gets ONE counterpart (its "guise") that does in the universe what the real one did in life, and feels the same to be in. Work from what it was for and what it meant, never from how it looks or a play on its name. A tax office might be the house where the tides are weighed. A landmark in two eras is the same place in both stories, seen at different times. If there are few or none, invent places that suit what the eras were like.

THE STUDENTS. Each gets work to do, a want, a secret, something that happens to them, and ties to one or two others by name. Move about the universe: no two in a row in the same place or the same mood. Let objects travel from one to the next, and let something build.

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
function loreMessage(sources, old = null) {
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
/** Room for one reply, thinking included. Only what's used costs time. */
const MOST_TOKENS = 40_000;
const REPAIR_SYSTEM = 'Turn the text below into ONE valid JSON object with the same content. Reply with the JSON only.';
async function askForJson(llm, system, user, tokens = 3500, want = { what: 'a reply', lacks: () => '' }) {
    let room = tokens;
    let repaired = false;
    let wrong = '';
    for (let i = 1; i <= TRIES; i++) {
        let cut = false;
        const ask = async (sys, text) => {
            cut = false;
            try {
                return await llm.ask(sys, text, room, () => {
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
            wrong = cut ? `cut off at ${room} tokens` : found ? want.lacks(found) : 'not whole JSON';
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
            room = Math.min(MOST_TOKENS, room * 2);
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
    reading: { what: 'the feel of an era', lacks: (r) => (says(r, 'stage', 'light', 'weight', 'company', 'turn', 'textures') ? '' : 'nothing of the era in it') },
    universe: { what: 'the universe', lacks: (r) => (!says(r, 'premise') ? 'no premise in it' : Array.isArray(r.students) && r.students.length ? '' : 'no students in it') },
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
    for (let i = 0; i <= SEND_BACK; i++) {
        const again = found.length
            ? `\n\nYOUR LAST ANSWER USED REAL DETAILS, WHICH MAY NOT APPEAR: ${found.slice(0, 30).map((f) => `"${f}"`).join(', ')}. Answer again in full, with something invented (and not merely renamed) in place of each.`
            : '';
        raw = await askForJson(llm, system, user + again, tokens, want);
        found = veil.find(seen(raw));
        if (!found.length)
            return raw;
    }
    console.warn(`Band Class: cut ${found.length} real detail(s) the model kept using.`);
    return veil.strip(raw);
}
/** The job: draft each asked-for member in class order, saving each as it's done. */
async function runDraft(host, userId, ctx) {
    const params = parseDraftParams(ctx.params);
    const llm = await host.llm(userId);
    if (!llm)
        throw new Error('Set up the LLM first.');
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
    /** What eras were like, when there's no universe to keep it in. */
    const essences = new Map();
    // Each era is compared with the student before (guests visit; they aren't an era).
    const room = Math.max(6000, Math.min(240_000, llm.room(12_000)));
    const eraBefore = (span) => spans.filter((s) => s.kind !== 'guest' && !!s.to && s.to < span.from).at(-1) ?? null;
    const lives = new Map();
    const lifeOf = async (span) => {
        const life = lives.get(span.id) ?? (await host.life(userId, span.range, eraBefore(span)?.range ?? null));
        lives.set(span.id, life);
        return life;
    };
    // Everything real that's known of so far; it's made again as more is.
    const reals = new Set((state.lore?.places ?? []).map((p) => p.real).filter(Boolean));
    const veilOf = () => (0, veil_1.makeVeil)({ lives: [...lives.values()], notes: spans.map((s) => (0, core_1.characterOf)(state, s.id).note), reals: [...reals], music: [...stats.values()] });
    const read = async (span) => {
        // A junior has no era to read: only what's in the margin.
        const life = span.ranges.length ? await lifeOf(span) : null;
        const { note } = (0, core_1.characterOf)(state, span.id);
        const facts = life ? (0, facts_1.fitFacts)((0, facts_1.lifeFacts)((0, veil_1.gentleLife)(life)), room) : [];
        if (!facts.length && !note.trim())
            return { essence: '', landmarks: [] };
        try {
            const reading = readingFrom(await askVeiled(llm, veilOf(), exports.READER_SYSTEM, readerMessage(facts, note), 8000, WANTED.reading));
            for (const l of reading.landmarks)
                if (l.real)
                    reals.add(l.real);
            return reading;
        }
        catch (err) {
            console.error('Band Class: an era went unread; its story comes from the music:', err);
            return { essence: '', landmarks: [] };
        }
    };
    // The universe comes before the stories: made afresh when the whole class is
    // written, and otherwise only when there's none yet (one from before it was
    // a universe has nowhere in it for anyone to live).
    let lore = state.lore && Object.values(state.lore.members).some((m) => m.role) ? state.lore : null;
    const telling = fields.some((f) => f === 'scene' || core_1.STORY_SECTIONS.some((s) => s.id === f));
    const everyone = !params.ids && !params.onlyNew;
    /** One student started over in a universe that stays: they're planned again, by themselves. */
    const replan = params.fresh === true && !everyone && !!lore;
    if (telling && wanted.length > 0 && (everyone || !lore)) {
        const redone = new Set(fields.includes('name') ? wanted.map((s) => s.id) : []);
        const sources = [];
        for (const [i, span] of spans.entries()) {
            if (ctx.isCancelled())
                throw new Error('cancelled');
            await ctx.updateProgress({ phase: 'writing', message: `Getting a feel for ${fmtMonth(span.from)} – ${fmtMonth(span.to)} (${i + 1} of ${spans.length})`, done: 0, total: wanted.length });
            const now = (0, core_1.characterOf)(state, span.id);
            const character = params.fresh && redone.has(span.id) ? (0, core_1.startedOver)(now, span.id, span.kind) : now;
            sources.push({
                span,
                stats: stats.get(span.id),
                ...(await read(span)),
                character,
                keepName: !redone.has(span.id) || (character.edited.includes('name') && !params.force),
            });
        }
        if (ctx.isCancelled())
            throw new Error('cancelled');
        await ctx.updateProgress({ phase: 'writing', message: 'Inventing their universe', done: 0, total: wanted.length });
        try {
            const raw = await askVeiled(llm, veilOf(), exports.LORE_SYSTEM, loreMessage(sources, params.fresh ? state.lore : null), Math.min(MOST_TOKENS, 10_000 + 600 * sources.length), WANTED.universe);
            const next = loreFromReply(raw, sources);
            if (!next)
                throw new Error('The model’s reply had no universe in it.');
            lore = next;
            for (const p of next.places)
                if (p.real)
                    reals.add(p.real);
            await (0, class_1.updateState)(host, userId, (s) => {
                s.lore = next;
            });
        }
        catch (err) {
            // Starting over in the old universe would only tell the old stories again.
            if (params.fresh)
                throw new Error(`No new universe came of it, so nothing was changed. ${err.message || String(err)}`);
            // Without it the stories are still written, each in a corner of its own.
            console.error('Band Class: no universe this time:', err);
        }
        if (!lore)
            for (const s of sources)
                essences.set(s.span.id, s.essence);
    }
    let done = 0;
    let failed = 0;
    for (const span of wanted) {
        if (ctx.isCancelled())
            throw new Error('cancelled');
        const latest = await (0, class_1.loadState)(host, userId);
        const existing = (0, core_1.characterOf)(latest, span.id);
        const character = params.fresh ? (0, core_1.startedOver)(existing, span.id, span.kind) : existing;
        const label = existing.name || `${fmtMonth(span.from)} – ${fmtMonth(span.to)}`;
        await ctx.updateProgress({ phase: 'writing', message: `Writing ${label} (${done + failed + 1} of ${wanted.length})`, done, total: wanted.length });
        const take = fields.filter((f) => params.force || !character.edited.includes(f));
        if (take.length === 0) {
            done++;
            continue;
        }
        const i = spans.indexOf(span);
        const nameOf = (s) => (s ? (everyone && lore?.members[s.id]?.name) || (0, core_1.characterOf)(latest, s.id).name || null : null);
        const onlyLook = take.length === 1 && take[0] === 'look';
        let planned = null;
        try {
            if (replan && lore) {
                await ctx.updateProgress({ phase: 'writing', message: `Starting ${label} over`, done, total: wanted.length });
                const source = { span, stats: stats.get(span.id), ...(await read(span)), character, keepName: false };
                const old = lore.members[span.id];
                const rest = loreWithout(lore, span.id);
                const raw = await askVeiled(llm, veilOf(), exports.PLAN_SYSTEM, planMessage(source, rest, old), 10_000, WANTED.plan);
                const next = loreWithPlan(raw, source, rest, old);
                if (!next)
                    throw new Error('No new story was planned.');
                // Kept once the story is written: until then the old one stands, and its plan with it.
                planned = next;
                for (const p of next.places)
                    if (p.real)
                        reals.add(p.real);
            }
            // Someone new to the universe, or whose margin note has changed since: read their era again.
            if (!planned && lore && telling && lore.members[span.id]?.heard !== (0, core_1.characterOf)(state, span.id).note.trim()) {
                const { essence, landmarks } = await read(span);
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
            if (!onlyLook && span.ranges.length)
                await lifeOf(span);
            const veil = veilOf();
            // What an earlier draft said is kept to, less anything real; what the user wrote is theirs.
            const sections = { ...character.sections };
            for (const { id } of core_1.STORY_SECTIONS)
                if (!character.edited.includes(id))
                    sections[id] = veil.strip(sections[id]);
            const before = eraBefore(span);
            const user = userMessage({
                span,
                stats: stats.get(span.id),
                before: before ? stats.get(before.id) : null,
                character: { ...character, sections },
                keep: core_1.CHARACTER_FIELDS.filter((f) => !take.includes(f) && (character.edited.includes(f) || character.drafted_at)),
                others: spans.filter((s) => s.id !== span.id).map((s) => (everyone && lore?.members[s.id]?.name) || (0, core_1.characterOf)(latest, s.id).name).filter(Boolean),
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
                lore: planned ?? lore,
                essence: (planned ?? lore)?.members[span.id]?.essence ?? essences.get(span.id) ?? '',
            });
            const ask = (more) => askVeiled(llm, veil, system, user + more, 12_000, WANTED.story, (r) => ({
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
            await (0, class_1.updateState)(host, userId, (s) => {
                const now = (0, core_1.characterOf)(s, span.id);
                s.characters[span.id] = mergeDraft(params.fresh ? { ...(0, core_1.startedOver)(now, span.id, span.kind), name: (planned ?? lore)?.members[span.id]?.name ?? '' } : now, raw, take, params.force === true, s.catalog);
                if (planned)
                    s.lore = planned;
            });
            if (planned)
                lore = planned;
            done++;
        }
        catch (err) {
            if (err.message === 'cancelled')
                throw err;
            failed++;
            const message = `${err.message || String(err)}${params.fresh ? ' So nothing was changed.' : ''}`;
            await (0, class_1.updateState)(host, userId, (s) => {
                s.characters[span.id] = { ...(0, core_1.characterOf)(s, span.id), draft_error: message.slice(0, 300) };
            });
        }
    }
    const summary = `Wrote ${done} of ${wanted.length}${failed ? `; ${failed} failed (see their pages)` : ''}.`;
    await ctx.updateProgress({ phase: 'done', message: summary, done, total: wanted.length, failed });
    return { done, failed, total: wanted.length };
}
