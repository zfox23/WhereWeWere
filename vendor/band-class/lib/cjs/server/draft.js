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
 * Little is passed on, on purpose. A version that read several times as much,
 * summed it up at length, looked for the patterns of the life across the eras
 * and had an editor go over the class (Dec 2026) told stories that were about
 * the record.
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
exports.ROUNDS_SYSTEM = exports.ROOM_SYSTEM = exports.PLAN_SYSTEM = exports.LORE_SYSTEM = exports.READER_SYSTEM = void 0;
exports.parseDraftParams = parseDraftParams;
exports.roomsText = roomsText;
exports.systemPrompt = systemPrompt;
exports.userMessage = userMessage;
exports.readerMessage = readerMessage;
exports.readingFrom = readingFrom;
exports.soundText = soundText;
exports.loreMessage = loreMessage;
exports.loreFromReply = loreFromReply;
exports.loreWithout = loreWithout;
exports.planMessage = planMessage;
exports.loreWithPlan = loreWithPlan;
exports.calledRight = calledRight;
exports.freeRooms = freeRooms;
exports.withOwnRoom = withOwnRoom;
exports.roundsMessage = roundsMessage;
exports.roundsFrom = roundsFrom;
exports.respectCatalog = respectCatalog;
exports.mergeDraft = mergeDraft;
exports.askForJson = askForJson;
exports.askVeiled = askVeiled;
exports.runDraft = runDraft;
const core_1 = require("../core");
const class_1 = require("./class");
const facts_1 = require("./facts");
const introAsk_1 = require("./introAsk");
const interview_1 = require("./interview");
const json_1 = require("./json");
const veil_1 = require("./veil");
function parseDraftParams(raw) {
    const ids = Array.isArray(raw.ids) ? raw.ids.filter((x) => typeof x === 'string').slice(0, 200) : undefined;
    const fields = Array.isArray(raw.fields) ? core_1.CHARACTER_FIELDS.filter((f) => raw.fields.includes(f)) : undefined;
    if (raw.intro === true)
        return { intro: true };
    if (raw.interview === true)
        return { ids: (ids ?? []).slice(0, 1), interview: true };
    if (raw.rooms === true)
        return { ...(ids ? { ids } : {}), rooms: true };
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
/** The rooms a student may be given, by the sort of place they are, with what's in each and the stories it suits. */
function roomsText(catalog, taken = new Set()) {
    const indoor = new Map(core_1.KITS.map((k) => [k.id, k.indoor]));
    return (0, core_1.kitsByCategory)((0, core_1.effectiveItems)('kits', catalog).filter((i) => !i.off && !taken.has(i.id)))
        .map((g) => `  ${g.label}:\n${g.kits.map((i) => `    ${i.id}: ${i.label}, ${indoor.get(i.id) ? 'indoors' : 'outdoors'}${i.hint ? ` (${i.hint})` : ''}`).join('\n')}`)
        .join('\n');
}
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
        `Rooms ("scene.kit"):\n${roomsText(state.catalog)}`,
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

You're given THE UNIVERSE and this student's part in it. Keep to it: use its places by the names they have there, and at least one tie to another student, by name. Their name is settled: use it exactly. WHAT IT WAS LIKE is the feeling to write from. It isn't a plot: don't retell it, find a story that feels that way.

The room ("scene") is the nearest thing the band room has to their setting: choose the room id, then the hour, weather, light and props. Each room below says what is in it, then the kinds of story it suits: hold them all against this student's work, want and mood, and take the one that fits best, not the first that would do. No two students share a room, so never choose one that's taken. The lists below may mention real places; your story may not. Instrument and outfit should suit the music and their work.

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
    const { span, stats, before, character, keep, others, taken = [], looks, neighbours, lore, essence } = args;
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
        taken.length && !looks && !keep.includes('scene') ? `\nRooms already taken (choose another): ${taken.join(', ')}.` : '',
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
- If the record touches illness (of body or mind), treatment, a fight, a breakup, a death or despair, leave it out. You may say that the season was heavy, and whether it lifted, and no more.
- What other people went through is theirs. Someone else's illness, crisis or trouble is left out altogether, even if it filled the era; you may say that the person was carrying more than their own share.
- Say nothing about sleep.
- Choose. Three things that made this era unlike any other are worth more than everything in it.

Too close: "Moved to Leeds, joined a climbing gym and worried about rent."
Right: "Starting again where nobody knew them. They found somewhere to put their restlessness before they found anywhere to sit down. Counting coins, and proud of it."

THE MARGIN NOTE, if there is one, is the person's own word on what mattered: let it lead. The places, jobs, communities and obsessions it names are their LANDMARKS. List each with its real name under "real" (that part is kept from the novelist), and under "about" what sort of thing it was and what it meant to them, with no names. Landmarks come only from the margin note; without one, the list is empty.

Reply with ONE JSON object and nothing else:
{
  "stage": "where in life they were: 1-2 sentences",
  "light": "what gave joy or energy: 1-2 sentences",
  "weight": "what pressed on them, gently put, and whether it lifted: 1 sentence",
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
/** What a student started over must not come back to. */
function notAgain(lines) {
    const said = lines.filter(Boolean);
    return said.length ? `\nTHROWN AWAY (invent something else: not these names, this work, or anything like them)\n${said.map((l) => `- ${l}`).join('\n')}` : '';
}
/** Roughly how much of the listening, in words. */
function shareText(share) {
    if (share >= 0.6)
        return 'most of all plays';
    if (share >= 0.45)
        return 'about half of all plays';
    if (share >= 0.29)
        return 'about a third of all plays';
    if (share >= 0.225)
        return 'about a quarter of all plays';
    return 'about a fifth of all plays';
}
const DOMINANT = 0.18;
const OFTEN = 0.05;
/**
 * An era's music for whoever invents the universe: who filled it, who was
 * only there, and what set it apart from the era before. (A plain list would
 * make a lifelong favourite look the same in every era.)
 */
function soundText({ span, stats, sound, before }) {
    if (!sound?.artists.length || !stats.plays)
        return stats.top_artists.length ? `Sound: ${stats.top_artists.map((a) => a.name).join(', ')}${stats.genres.length ? ` (${stats.genres.map((g) => g.name).join(', ')})` : ''}.` : '';
    const key = (n) => n.trim().toLowerCase();
    const share = (a) => a.plays / stats.plays;
    const names = (list) => list.map((a) => a.name).join(', ');
    const line = (label, text) => (text ? `${label}: ${text}.` : '');
    // A guest is a choice of songs, not a time: nothing came before it.
    const past = before && before.stats.plays > 0 && (span.kind === 'era' || span.kind === 'interlude') ? before : null;
    const fresh = past ? stats.new_artists : [];
    const isNew = new Set(fresh.map((a) => key(a.name)));
    const was = new Map((past?.sound.artists ?? []).map((a) => [key(a.name), a.plays / past.stats.plays]));
    // One who isn't on the list of the era before had, at most, what the last on it had.
    const atMost = Math.min(...was.values());
    const more = past && was.size ? sound.artists.filter((a) => !isNew.has(key(a.name)) && share(a) >= OFTEN && share(a) >= 2 * (was.get(key(a.name)) ?? atMost)) : [];
    return [
        line('Dominant', sound.artists.filter((a) => share(a) >= DOMINANT).map((a) => `${a.name} (${shareText(share(a))})`).join(', ')),
        line('Often', names(sound.artists.filter((a) => share(a) < DOMINANT && share(a) >= OFTEN))),
        line('Also', names(sound.artists.filter((a) => share(a) < OFTEN))),
        line('First heard in this era', names(fresh)),
        line('Much more than in the era before', names(more)),
        line('Most played songs', stats.top_songs.slice(0, 3).map((t) => `"${t.title}" by ${t.artists[0] ?? 'someone'}`).join(', ')),
        line('Genres', names(sound.genres)),
    ]
        .filter(Boolean)
        .join('\n');
}
/** What the universe is made from: what each era was like, the landmarks, and the music. (Not the universe it replaces, if there is one: the user may have liked it.) */
function loreMessage(sources) {
    const kinds = { era: '', interlude: ' (an INTERLUDE: a passing figure)', guest: ' (a GUEST PERFORMER)', junior: ' (a JUNIOR: a small child)' };
    const shared = (0, facts_1.sharedArtists)(sources);
    return [
        'THE CLASS, IN ORDER',
        ...sources.map((source, i) => {
            const { span, essence, landmarks, character, keepName } = source;
            return [
                `\n${i + 1}.${kinds[span.kind]}${keepName && character.name ? ` Name (keep it): ${character.name}.` : ''}`,
                soundText(source),
                character.edited.includes('scene') ? `Their room (keep it): ${character.scene.kit}.` : '',
                essence,
                landmarks.length ? `Landmarks:\n${landmarks.map((l) => `- ${l.real}: ${l.about}`).join('\n')}` : '',
            ]
                .filter(Boolean)
                .join('\n');
        }),
        shared.length ? `\nARTISTS WHO STAY\n${shared.map((c) => `- ${c}`).join('\n')}` : '',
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
        members[s.span.id] = { ...members[s.span.id], essence: s.essence, heard: (0, core_1.heardOf)(s.character) };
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
        members: { [id]: { ...r.student, essence: source.essence, heard: (0, core_1.heardOf)(source.character) }, ...renamed(lore.members) },
    });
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
// --- a room of their own ------------------------------------------------------------
/** The rooms nobody's in yet, less those switched off. Every room, when the class has filled them all. */
function freeRooms(catalog, taken) {
    const on = (0, core_1.effectiveItems)('kits', catalog).filter((i) => !i.off).map((i) => i.id);
    const free = on.filter((id) => !taken.has(id));
    return free.length ? free : on;
}
exports.ROOM_SYSTEM = `Each student of a school band has a room of their own to play in, and no two share one. The room chosen for this student is taken. Read their story and choose the free room that is the nearest thing to where it happens and how it feels: the work they do and the mood they're in count for more than the scenery.

Reply with ONE JSON object and nothing else: { "kit": "<room id>" }`;
/**
 * A story whose student has a room to themselves. When the writer has chosen
 * one that's taken (or switched off, or that isn't one), the model is asked
 * for another by itself: that's quick, and the story stands.
 */
async function withOwnRoom(llm, raw, catalog, taken) {
    const story = (raw && typeof raw === 'object' ? raw : {});
    const scene = (story.scene && typeof story.scene === 'object' ? story.scene : {});
    const free = freeRooms(catalog, taken);
    if (!free.length || free.includes(scene.kit))
        return raw;
    const within = (kit) => ({ ...story, scene: { ...scene, kit } });
    const about = JSON.stringify({ name: story.name, title: story.title, moods: story.moods, details: story.details, blurb: story.blurb, sections: story.sections });
    const only = new Set(core_1.CATALOG.kits.map((k) => k.id).filter((id) => !free.includes(id)));
    try {
        const reply = (await askForJson(llm, exports.ROOM_SYSTEM, `THE STUDENT\n${about}\n\nTHE FREE ROOMS\n${roomsText(catalog, only)}`, 3000, WANTED.room));
        if (free.includes(reply.kit))
            return within(reply.kit);
    }
    catch (err) {
        console.warn('Band Class: no room was chosen, so one was found:', reason(err));
    }
    // Somewhere like the one they wanted, if there is one.
    const like = core_1.KITS.find((k) => k.id === scene.kit)?.category;
    return within(free.find((id) => core_1.KITS.find((k) => k.id === id)?.category === like) ?? free[0]);
}
// --- the rooms they go to --------------------------------------------------------------
exports.ROUNDS_SYSTEM = `The students of a school band each have a room of their own, and go to a few others: to work, to be alone, to wait for something, to see somebody. You're given one student's story. Choose the rooms this student goes to, and whom among the others they're tied to.

- Three to five rooms. Each must follow from something in the story: their work, their want, a habit, a place it happens in, somebody in it. Take the nearest thing the list has, not the first that would do, and make them unlike each other.
- "why" is what brings them there, in one short sentence in the present tense, particular to this student. The room's list entry may be a real place: never name it, or any other real place, and don't describe the room.
- "from" and "to" are the hours they're usually there, 0 to 23, two to five hours apart. Spread them over the day and the evening, as suits what they do there; they may run past midnight. Most should not overlap.
- OTHERS ARE TO BE FOUND lists where the rest of the class goes. Where two stories really do touch, choose the same room at about the same hours. Don't force it.
- "company": the students this one's story ties them to, one to four, by the exact names in THE OTHERS. "uneasy" is true when there's tension between them: a rivalry, a debt, something unsaid. Nobody, if the story ties them to nobody.

Reply with ONE JSON object and nothing else:
{
  "rooms": [{ "kit": "<room id>", "why": "one short sentence", "from": 18, "to": 22 }, ...],
  "company": [{ "name": "their name", "uneasy": false }, ...]
}`;
function roundsMessage(c, entry, others, catalog) {
    const labels = new Map((0, core_1.effectiveItems)('kits', catalog).map((k) => [k.id, k]));
    const own = labels.get(c.scene.kit);
    const named = others.filter((o) => o.character.name);
    const found = named.flatMap((o) => o.character.rounds.haunts.map((h) => `- ${h.kit}, ${h.from} to ${h.to}: ${o.character.name}`));
    const told = core_1.STORY_SECTIONS.map((s) => c.sections[s.id] && (0, core_1.plainText)(c.sections[s.id])).filter(Boolean);
    return [
        `THE STUDENT\n${[c.name, c.title].filter(Boolean).join(', ')}`,
        c.blurb && (0, core_1.plainText)(c.blurb),
        c.moods.length ? `Moods: ${c.moods.map(([w, n]) => `${w} ${n}/5`).join(', ')}` : '',
        c.details.map(([k, v]) => `${k}: ${(0, core_1.plainText)(v)}`).join('\n'),
        entry ? [entry.setting && `Where they live: ${entry.setting}`, entry.role && `Work: ${entry.role}`, entry.want && `Want: ${entry.want}`, entry.ties && `Ties: ${entry.ties}`].filter(Boolean).join('\n') : '',
        `THEIR STORY\n${told.join('\n\n')}`,
        `THEIR OWN ROOM (they live there: don't choose it)\n${c.scene.kit}: ${own?.hint || own?.label || ''}`,
        named.length ? `THE OTHERS\n${named.map((o) => `- ${o.character.name}${o.character.blurb ? `: ${(0, core_1.plainText)(o.character.blurb)}` : ''}`).join('\n')}` : '',
        found.length ? `OTHERS ARE TO BE FOUND\n${found.join('\n')}` : '',
        `THE ROOMS\n${roomsText(catalog, new Set([c.scene.kit]))}`,
    ].filter(Boolean).join('\n\n');
}
/** What a reply makes of where somebody goes; null when there aren't two rooms in it. */
function roundsFrom(raw, home, others, catalog) {
    const r = (raw && typeof raw === 'object' ? raw : {});
    const off = new Set((0, core_1.effectiveItems)('kits', catalog).filter((k) => k.off).map((k) => k.id));
    const rooms = (Array.isArray(r.rooms) ? r.rooms : [])
        .filter((x) => x && typeof x === 'object' && x.kit !== home && !off.has(x.kit))
        .map((x) => ({ ...x, from: Number(x.from), to: Number(x.to) }));
    const key = (v) => (0, core_1.cleanText)(v, core_1.LIMITS.name).toLowerCase();
    const first = (v) => v.split(' ')[0];
    const company = (Array.isArray(r.company) ? r.company : []).flatMap((x) => {
        const name = key(x?.name);
        if (!name)
            return [];
        const same = others.filter((o) => key(o.character.name) === name);
        // (A first name will do, when only one of them has it.)
        const like = same.length ? same : others.filter((o) => o.character.name && first(key(o.character.name)) === first(name));
        return like.length === 1 ? [{ id: like[0].id, uneasy: x.uneasy === true }] : [];
    });
    const { haunts, company: ties } = (0, core_1.sanitizeRounds)({ haunts: rooms, company }, (0, core_1.noRounds)());
    return haunts.length >= 2 ? { haunts, company: ties } : null;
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
/** The most room for one reply, thinking included, when the app doesn't say what the model can take (`BandLlm.most`). */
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
    let cuts = 0;
    /** What was asked for last: as much as the model can give, if that's known. */
    let given = room.tokens;
    for (let i = 1; i <= TRIES; i++) {
        if (i > 1)
            await want.again?.(i, TRIES);
        let cut = false;
        const ask = async (sys, text) => {
            cut = false;
            given = Math.max(room.tokens, llm.most?.(sys, text) ?? 0);
            try {
                return await llm.ask(sys, text, given, () => {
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
            wrong = cut ? `cut off at ${given} tokens` : found ? want.lacks(found) : 'not whole JSON';
            // What was wrong, for whoever runs this; never what it said.
            if (wrong)
                console.warn(`Band Class: ${want.what} couldn’t be used (try ${i} of ${TRIES}): ${wrong}; ${reply.length} characters.`);
            return wrong ? null : found;
        };
        const reply = await ask(system, user);
        const found = check(reply);
        if (found)
            return found;
        if (cut) {
            // With all the room there is, once more may do; more often than that, it's going round in circles.
            if (++cuts > 1 && given > room.tokens)
                break;
            room.tokens = Math.min(MOST_TOKENS, room.tokens * 2);
        }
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
    rounds: { what: 'the rooms somebody goes to', lacks: (r) => (Array.isArray(r.rooms) && r.rooms.length > 1 ? '' : 'no rooms in it') },
    room: { what: 'a room', lacks: (r) => (says(r, 'kit') ? '' : 'no room in it') },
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
        most: llm.most,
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
/** The most of one era's record to send, in characters: about 60,000 tokens. */
const MOST_RECORD = 240_000;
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
    // (The songs further down are only for playlists.)
    const stats = new Map([...(await host.music.stats(userId, spans.flatMap((s) => s.ranges)))].map(([id, s]) => [id, { ...s, top_songs: s.top_songs.slice(0, 50) }]));
    for (const s of spans)
        if (!stats.has(s.id))
            stats.set(s.id, (0, class_1.noStats)());
    const system = systemPrompt(state);
    const stop = () => {
        if (ctx.isCancelled())
            throw new Error('cancelled');
    };
    /** More of everyone's music, once there's a universe to make from it. */
    let sounds = new Map();
    /** What eras were like, when there's no universe to keep it in. */
    const essences = new Map();
    const recordRoom = Math.max(6000, Math.min(MOST_RECORD, model.room(12_000)));
    // Each era is compared with the student before (guests visit; they aren't an era).
    const eraBefore = (span) => spans.filter((s) => s.kind !== 'guest' && !!s.to && s.to < span.from).at(-1) ?? null;
    const statsBefore = (span) => {
        const before = eraBefore(span);
        return before ? stats.get(before.id) : null;
    };
    const soundBefore = (span) => {
        const before = eraBefore(span);
        const sound = before && sounds.get(before.id);
        return sound ? { stats: stats.get(before.id), sound } : null;
    };
    const lives = new Map();
    const lifeOf = async (span) => {
        const life = lives.get(span.id) ?? (await host.life(userId, span.range, eraBefore(span)?.range ?? null));
        lives.set(span.id, life);
        return life;
    };
    // Everything real that's known of so far; it's made again as more is.
    const reals = new Set((state.lore?.places ?? []).map((p) => p.real).filter(Boolean));
    const margins = spans.map((s) => (0, core_1.marginSecrets)((0, core_1.characterOf)(state, s.id)));
    let veil = null;
    const veilOf = () => {
        // (An old universe has no say in the one that replaces it.)
        const world = whole ? invented : lore;
        const own = world ? [world.premise, ...world.threads, ...world.places.map((p) => p.guise), ...Object.values(world.members).map((m) => m.name)] : [];
        const knows = `${lives.size}|${reals.size}|${own.join('|')}`;
        if (veil?.knows !== knows)
            veil = { knows, is: (0, veil_1.makeVeil)({ lives: [...lives.values()], notes: margins.flatMap((x) => x.words), reals: [...reals, ...margins.flatMap((x) => x.reals)], music: [...stats.values(), ...[...sounds.values()].map((x) => ({ ...(0, class_1.noStats)(), top_artists: x.artists }))], own }) };
        return veil.is;
    };
    const read = async (span) => {
        try {
            // A junior has no era to read: only what's in the margin.
            const life = span.ranges.length ? await lifeOf(span) : null;
            const note = (0, core_1.marginRecord)((0, core_1.characterOf)(state, span.id));
            const facts = life ? (0, facts_1.fitFacts)((0, facts_1.lifeFacts)((0, veil_1.gentleLife)(life)), recordRoom) : [];
            if (!facts.length && !note.trim())
                return { essence: '', landmarks: [] };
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
    /** Choose the rooms these go to, one after another: each is told where the last ones went. `after`: how many were written first. */
    const findRooms = async (who, after) => {
        const failed = new Map();
        let found = 0;
        for (const [i, span] of who.entries()) {
            stop();
            const now = await (0, class_1.loadState)(host, userId);
            const c = (0, core_1.characterOf)(now, span.id);
            await ctx.updateProgress({ phase: 'writing', message: `Finding where ${c.name || 'they'} would go (${i + 1} of ${who.length})`, done: after ?? found, total: after ?? who.length });
            try {
                if (!c.drafted_at)
                    throw new Error('They have no story yet.');
                const others = spans.filter((s) => s.id !== span.id).map((s) => ({ id: s.id, character: (0, core_1.characterOf)(now, s.id) }));
                const raw = await askVeiled(llm('rooms'), veilOf(), exports.ROUNDS_SYSTEM, roundsMessage(c, now.lore?.members[span.id], others, now.catalog), 8000, WANTED.rounds, (r) => (Array.isArray(r.rooms) ? r.rooms.map((x) => x?.why) : []));
                const next = roundsFrom(raw, c.scene.kit, others, now.catalog);
                if (!next)
                    throw new Error('The model chose no rooms there are.');
                await (0, class_1.updateState)(host, userId, (s) => {
                    const them = (0, core_1.characterOf)(s, span.id);
                    s.characters[span.id] = { ...them, rounds: { ...them.rounds, ...next, edited: false } };
                });
                found++;
            }
            catch (err) {
                if (reason(err) === 'cancelled')
                    throw err;
                console.error('Band Class: no rooms were found for someone:', reason(err));
                failed.set(span.id, reason(err));
            }
        }
        return { found, failed };
    };
    if (params.rooms) {
        const who = spans.filter((s) => {
            const c = (0, core_1.characterOf)(state, s.id);
            return params.ids ? params.ids.includes(s.id) : !!c.drafted_at && !c.rounds.edited;
        });
        const { found, failed } = await findRooms(who);
        if (who.length && !found)
            throw new Error(`No rooms were found, so nothing was changed. ${[...failed.values()][0]}`);
        const left = [...failed.keys()].map((id) => (0, core_1.characterOf)(state, id).name || 'someone');
        const message = `Found rooms for ${found} of ${who.length}.${left.length ? ` None for ${left.join(', ')}.` : ''}`;
        await ctx.updateProgress({ phase: 'done', message, done: found, total: who.length, failed: failed.size });
        return { done: found, failed: failed.size, total: who.length, sizes };
    }
    if (params.intro) {
        // Whoever's in the class, and what each might have found.
        const askers = [];
        const students = spans.filter((s) => s.ranges.length);
        for (const [i, span] of students.entries()) {
            stop();
            const character = (0, core_1.characterOf)(state, span.id);
            await ctx.updateProgress({ phase: 'writing', message: `${character.name || 'Someone new'} is looking in the box (${i + 1} of ${students.length})`, done: 0, total: students.length });
            const life = await lifeOf(span).catch((err) => {
                console.error('Band Class: a box was packed from the music alone:', reason(err));
                return null;
            });
            // (A heavy month is no way to be introduced.)
            const box = (0, interview_1.evidenceOf)({ stats: stats.get(span.id), life, company: (await host.company?.(userId, span.range)) ?? [] }).filter((e) => e.exhibit.kind !== 'season');
            askers.push({ id: span.id, character, box: box.slice(0, introAsk_1.BOX) });
        }
        const guide = (0, core_1.guideOf)(students.map((s) => ({ id: s.id, kind: s.kind, to: s.to, character: (0, core_1.characterOf)(state, s.id) })));
        const asks = { moments: {}, puzzles: {} };
        let failed = '';
        for (let from = 0; from < askers.length; from += introAsk_1.AT_ONCE) {
            stop();
            const some = askers.slice(from, from + introAsk_1.AT_ONCE);
            await ctx.updateProgress({ phase: 'writing', message: `Thinking of what to ask you (${Math.min(from + introAsk_1.AT_ONCE, askers.length)} of ${askers.length} students)`, done: from, total: askers.length });
            try {
                const raw = await askForJson(llm('intro'), introAsk_1.INTRO_SYSTEM, (0, introAsk_1.introMessage)(some, from + 1, from === 0 && guide ? { guide: `STUDENT ${askers.findIndex((a) => a.id === guide.id) + 1}, ${guide.character.name || 'no name yet'}` } : null), 10_000, {
                    what: 'questions',
                    lacks: (r) => (Object.keys((0, introAsk_1.introAsksFrom)(r, some, from + 1, guide?.id ?? null).puzzles).length ? '' : 'no question for any of the students'),
                });
                const got = (0, introAsk_1.introAsksFrom)(raw, some, from + 1, guide?.id ?? null);
                Object.assign(asks.moments, got.moments);
                Object.assign(asks.puzzles, got.puzzles);
            }
            catch (err) {
                if (reason(err) === 'cancelled')
                    throw err;
                console.error('Band Class: some of the introduction’s questions weren’t written:', reason(err));
                failed = reason(err);
            }
        }
        stop();
        const ready = Object.keys(asks.puzzles).length;
        if (!ready)
            throw new Error(`Nobody could think of a question. ${failed}`);
        await (0, class_1.updateState)(host, userId, (s) => {
            const now = s.intro ?? (0, core_1.noIntro)();
            s.intro = { ...now, asks: { moments: { ...now.asks.moments, ...asks.moments }, puzzles: { ...now.asks.puzzles, ...asks.puzzles } }, asked_at: new Date().toISOString() };
        });
        await ctx.updateProgress({ phase: 'done', message: `${ready} of the class have something to ask you.`, done: askers.length, total: askers.length });
        return { done: ready, total: askers.length, sizes };
    }
    if (params.interview) {
        const span = spans.find((s) => s.id === params.ids?.[0]);
        if (!span?.ranges.length)
            throw new Error('There’s no era behind them to ask about.');
        const c = (0, core_1.characterOf)(state, span.id);
        const name = c.name || 'The new kid';
        await ctx.updateProgress({ phase: 'writing', message: `${name} is going through the box`, done: 0, total: 1, interview: span.id });
        const box = (0, interview_1.evidenceOf)({
            stats: stats.get(span.id),
            life: await lifeOf(span),
            company: (await host.company?.(userId, span.range)) ?? [],
            asked: new Set(c.captions.flatMap((x) => (x.exhibit ? [(0, interview_1.exhibitKey)(x.exhibit)] : []))),
        });
        if (box.length < interview_1.LEAST)
            throw new Error('There isn’t enough from this time left to ask about.');
        stop();
        const id = `i${Date.now().toString(36)}`;
        const raw = await askForJson(llm('interview'), interview_1.INTERVIEW_SYSTEM, (0, interview_1.interviewMessage)(c, box), 10_000, {
            what: 'an interview',
            lacks: (r) => ((0, interview_1.interviewFrom)(r, box, id) ? '' : 'too few good questions in it'),
        });
        stop();
        await (0, class_1.updateState)(host, userId, (s) => {
            s.characters[span.id] = { ...(0, core_1.characterOf)(s, span.id), interview: (0, interview_1.interviewFrom)(raw, box, id) };
        });
        await ctx.updateProgress({ phase: 'done', message: `${name} is ready for you.`, done: 1, total: 1, interview: span.id });
        return { done: 1, total: 1, sizes };
    }
    /** One student started over in a universe that stays: they're planned again, by themselves. */
    const replan = params.fresh === true && !everyone && !!lore;
    if (telling && wanted.length > 0 && (everyone || !lore)) {
        const redone = new Set(fields.includes('name') ? wanted.map((s) => s.id) : []);
        const sources = [];
        sounds = (await host.music.sound?.(userId, spans.flatMap((s) => s.ranges))) ?? sounds;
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
                sound: sounds.get(span.id),
                before: soundBefore(span),
                essence: reading.essence,
                landmarks: reading.landmarks,
                character,
                keepName: !redone.has(span.id) || (character.edited.includes('name') && !params.force),
            });
        }
        stop();
        await ctx.updateProgress({ phase: 'writing', message: 'Inventing their universe', done: 0, total: wanted.length });
        try {
            const raw = await askVeiled(llm('world'), veilOf(), exports.LORE_SYSTEM, loreMessage(sources), UNIVERSE_TOKENS, WANTED.universe);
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
        // Started over, or written for the first time: somebody new.
        if (params.fresh || !now.drafted_at)
            next.since = next.drafted_at;
        const why = unread.get(span.id);
        return why ? { ...next, draft_error: NOT_READ(why).slice(0, 300) } : next;
    };
    /** Of a class saved at the end: what everybody's reply was. */
    const replies = new Map();
    let latest = state;
    let done = 0;
    /** The rooms the others are in. Whoever is still to be written again in a class saved at the end gives theirs up. */
    const roomsTaken = (span) => {
        const rooms = new Set();
        for (const s of spans) {
            if (s.id === span.id)
                continue;
            const them = (0, core_1.characterOf)(latest, s.id);
            const moving = whole && wanted.includes(s) && fields.includes('scene') && (params.fresh || params.force || !them.edited.includes('scene'));
            const kit = moving ? replies.get(s.id)?.raw?.scene?.kit : them.drafted_at || them.edited.includes('scene') ? them.scene.kit : undefined;
            if (kit)
                rooms.add(kit);
        }
        return rooms;
    };
    /** Ask for one member's story (or whatever part of them is wanted). */
    const compose = async (span) => {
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
        if (!planned && !whole && lore && telling && lore.members[span.id]?.heard !== (0, core_1.heardOf)((0, core_1.characterOf)(state, span.id))) {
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
                    heard: (0, core_1.heardOf)((0, core_1.characterOf)(state, span.id)),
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
        const taken = roomsTaken(span);
        const user = userMessage({
            span,
            taken: [...taken],
            stats: stats.get(span.id),
            before: statsBefore(span),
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
            lore: world,
            essence: world?.members[span.id]?.essence ?? essences.get(span.id) ?? '',
        });
        const ask = (more) => askVeiled(llm('writer'), veil, system, user + more, 12_000, WANTED.story, (r) => ({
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
        if (take.includes('scene'))
            raw = await withOwnRoom(llm('room'), raw, state.catalog, taken);
        return { raw: calledRight(raw, name), name: name || settled, planned };
    };
    const labelOf = (span) => (whole && lore?.members[span.id]?.name) || (0, core_1.characterOf)(latest, span.id).name || `${fmtMonth(span.from)} – ${fmtMonth(span.to)}`;
    const failed = new Map();
    const finish = async (span) => {
        try {
            const reply = await compose(span);
            if (reply && whole)
                replies.set(span.id, reply);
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
                s.characters[span.id] = { ...blank, drafted_at: invented ? null : now.drafted_at, since: invented ? new Date().toISOString() : now.since, draft_error: `They couldn’t be written: ${why}`.slice(0, 300) };
            }
        });
    }
    // Whoever was written whole has somewhere to go, too. (Without, they stay at home: their story stands.)
    const written = params.fields ? [] : wanted.filter((s) => !failed.has(s.id));
    const homebound = written.length ? (await findRooms(written, done)).failed.size : 0;
    const fromMusic = wanted.filter((s) => unread.has(s.id) && !failed.has(s.id)).length;
    console.info(`Band Class: ${Object.entries(sizes).map(([step, x]) => `${step} ${x.calls} calls, ${x.chars_in} characters in, ${x.chars_out} out${x.tokens_in ? ` (${x.tokens_in} tokens in, ${x.tokens_out} out with thinking)` : ''}`).join('; ') || 'nothing asked'}.`);
    const notes = [failed.size ? `${failed.size} failed` : '', fromMusic ? `${fromMusic} from the music alone, because their era couldn’t be read` : '', homebound ? `${homebound} without other rooms to go to: ask for those on their pages` : ''].filter(Boolean);
    const summary = `Wrote ${done} of ${wanted.length}${notes.length ? `; ${notes.join('; ')} (see their pages)` : ''}.`;
    await ctx.updateProgress({ phase: 'done', message: summary, done, total: wanted.length, failed: failed.size + fromMusic + homebound });
    return { done, failed: failed.size, unread: fromMusic, total: wanted.length, sizes };
}
