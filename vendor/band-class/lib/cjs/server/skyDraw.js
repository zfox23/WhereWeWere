"use strict";
/**
 * Band Class — drawing the Search Constellation (the job behind
 * `POST /sky/draw`):
 *
 *   1. what was searched for gets its vectors (kept, so a run that's cut
 *      short, or a sky drawn afresh, needn't ask for them again)
 *   2. a couple of hundred topics are found among them
 *   3. the LLM makes 16 to 24 groups of the topics, from examples of each
 *   4. everything gets its place
 *   5. the students get something to say about it
 *
 * When there's a sky already, only what's new is put in it, by what it was
 * drawn with: nothing else moves. Until the last step has something to save,
 * the old sky stays as it was.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.REMARKS_SYSTEM = exports.GROUPS_SYSTEM = exports.topicsFor = exports.LEAST = void 0;
exports.groupsFor = groupsFor;
exports.groupsMessage = groupsMessage;
exports.groupsFrom = groupsFrom;
exports.remarksMessage = remarksMessage;
exports.remarksFrom = remarksFrom;
exports.placing = placing;
exports.runSky = runSky;
const core_1 = require("../core");
const class_1 = require("./class");
const draft_1 = require("./draft");
const random_1 = require("./random");
const sky_1 = require("./sky");
const skyMath_1 = require("./skyMath");
/** With fewer things searched for than this there's nothing to tell apart. */
exports.LEAST = 40;
/** This share of them, the least like any topic, fit nowhere. */
const STRAY = 0.04;
const AT_ONCE = 64;
/**
 * Room for the LLM's answers, thinking included. It thinks for far longer than
 * it writes, and an answer that's cut off is minutes thrown away.
 */
const GROUPS_TOKENS = 40_000;
const REMARKS_TOKENS = 30_000;
/** How many groups there may be, for this many different searches. */
function groupsFor(texts) {
    return { least: Math.max(3, Math.min(16, Math.round(texts / 60))), most: Math.max(5, Math.min(24, Math.round(texts / 30))) };
}
const topicsFor = (texts) => Math.max(8, Math.min(240, Math.round(Math.sqrt(texts) * 1.05)));
exports.topicsFor = topicsFor;
// --- the LLM's part --------------------------------------------------------------------------
exports.GROUPS_SYSTEM = `You are sorting one person's own search history into the constellations of a night sky that only they will see.
You get numbered topics: searches that mean much the same, with a few examples of each. Put the topics together into groups a person would recognise as parts of their life and curiosity.

- Every group is about ONE thing that can be said in one to three words ("Cooking", "Trains & Travel", "Home Repair"). Specific beats vague: never "Miscellaneous", "General", "Various" or "Other".
- Groups should be of roughly similar weight. Split what would be huge; join what would be tiny.
- Put a topic with whatever it's mostly about. A topic with nothing in common with any group, or whose examples have nothing in common with each other, goes in "stray" (few should).
- Every topic number is used exactly once.
- Name sensitive things (health, money, relationships) plainly and kindly, as they would themselves. No names of private people.
- "about": one sentence, to them ("you"), on what's in the group.

Reply with JSON only: {"groups":[{"name":"","about":"","topics":[1,2]}],"stray":[3]}`;
/** The topics with as many examples each as there's room for. */
function groupsMessage(topics, least, most, room) {
    const head = `Make between ${least} and ${most} groups of these ${topics.length} topics.\n\n`;
    const write = (examples, letters) => head + topics.map((t) => `${t.n}. (${t.searches} searches, ${t.from === t.to ? t.from : `${t.from}–${t.to}`}) ${t.examples.slice(0, examples).map((e) => JSON.stringify(e.slice(0, letters))).join(', ')}`).join('\n');
    for (const [examples, letters] of [[10, 70], [8, 60], [6, 50], [4, 45], [3, 35]]) {
        const text = write(examples, letters);
        if (text.length <= room)
            return text;
    }
    return write(2, 30);
}
const listOf = (v) => (Array.isArray(v) ? v.map(Number).filter(Number.isInteger) : []);
/** The groups in a reply: each topic in the first that has it. Null when it's of no use. */
function groupsFrom(raw, topics) {
    const r = raw;
    if (!r || !Array.isArray(r.groups))
        return null;
    const free = new Set(Array.from({ length: topics }, (_, i) => i + 1));
    const take = (v) => listOf(v).filter((n) => free.delete(n)).map((n) => n - 1);
    const groups = r.groups
        .map((g) => ({ name: (0, core_1.cleanText)(g?.name, 40), about: (0, core_1.cleanText)(g?.about, 240), topics: take(g?.topics) }))
        .filter((g) => g.name && g.topics.length);
    const stray = take(r.stray);
    return { groups, stray, left: [...free].map((n) => n - 1) };
}
const wantGroups = (topics, least, most, again) => ({
    again,
    what: 'the groups of a sky',
    lacks: (raw) => {
        const found = groupsFrom(raw, topics);
        if (!found)
            return 'no groups in it';
        if (found.groups.length < Math.max(2, least - 4))
            return `only ${found.groups.length} groups in it`;
        if (found.groups.length > most + 10)
            return `${found.groups.length} groups in it`;
        return found.left.length > topics * 0.35 || found.stray.length > topics * 0.35 ? 'too many topics left out' : '';
    },
});
exports.REMARKS_SYSTEM = `Students of a band class take turns sitting on a hill at night with the person they know best, looking up. Every star is something that person once searched for, and the stars make constellations. Write what each student might say about it, half to themselves.

- Six remarks for each student, each one or two short sentences, at most 140 characters, in their own voice, coloured by who they are.
- Four or five are about one constellation each (different ones; "group" is its number); the rest about the sky as a whole ("group": null).
- They notice, wonder, tease gently, or are quietly struck by something. They never quote long searches, list things, explain, give advice or judge. About health, money, love or loss they are tender, or say nothing.
- They speak to "you". They never mention searching, Google, data, clusters or being made up: they see stars, and know what they're about.

Reply with JSON only: {"students":[{"n":1,"remarks":[{"text":"","group":2}]}]}`;
function remarksMessage(members, groups) {
    const sky = groups.map((g, i) => `${i + 1}. ${g.name}: ${g.about} (${g.stars} stars, ${g.years}) e.g. ${g.examples.slice(0, 5).map((e) => JSON.stringify(e.slice(0, 50))).join(', ')}`);
    const who = members.map((m, i) => {
        const c = m.character;
        return [`${i + 1}. ${c.name}${c.title ? `, ${c.title}` : ''}. Plays the ${c.instrument}. ${c.moods.length ? `Moods: ${c.moods.map(([mood]) => mood).join(', ')}.` : ''}`, c.blurb, c.sections.who?.slice(0, 500)].filter(Boolean).join(' ');
    });
    return `THE CONSTELLATIONS\n${sky.join('\n')}\n\nTHE STUDENTS\n${who.join('\n')}`;
}
function remarksFrom(raw, members, groups) {
    const out = {};
    const students = raw?.students;
    for (const s of Array.isArray(students) ? students : []) {
        const m = members[Number(s?.n) - 1];
        if (!m || !Array.isArray(s.remarks))
            continue;
        const lines = s.remarks.slice(0, 8).flatMap((r) => {
            const text = (0, core_1.cleanText)(r?.text, 200);
            return text ? [{ text, group: r.group == null ? null : (groups[Number(r.group) - 1]?.id ?? null) }] : [];
        });
        if (lines.length)
            out[m.id] = { name: m.character.name, lines };
    }
    return out;
}
/** Everyone's vectors, asking for those there aren't yet. */
async function vectors(host, personId, texts, embedder, stop, tell) {
    const { rows } = await host.db.query('SELECT hash, vec FROM band_sky_texts WHERE person_id = $1 AND model = $2 AND vec IS NOT NULL AND hash = ANY($3::text[])', [
        personId,
        embedder.name,
        texts.map((t) => t.hash),
    ]);
    const out = new Map(rows.map((r) => [r.hash, (0, skyMath_1.unsqueezed)(r.vec)]));
    const missing = texts.filter((t) => !out.has(t.hash));
    let squeeze = null;
    let size = 0;
    for (let i = 0; i < missing.length; i += AT_ONCE) {
        stop();
        await tell('reading', `Reading what each one means (${i + 1} of ${missing.length})`, i, missing.length);
        const some = missing.slice(i, i + AT_ONCE);
        const got = await embedder.embed(some.map((t) => t.text.slice(0, 500)));
        if (got.length !== some.length || got.some((v) => !Array.isArray(v) || !v.length || (size && v.length !== size) || !v.every(Number.isFinite)))
            throw new Error('The embedding model’s answer couldn’t be used.');
        size = got[0].length;
        squeeze ??= (0, skyMath_1.squeezer)(size);
        const small = got.map(squeeze);
        await host.db.query(`INSERT INTO band_sky_texts (person_id, hash, model, vec)
       SELECT $1, h, $2, decode(v, 'base64') FROM unnest($3::text[], $4::text[]) AS x(h, v)
       ON CONFLICT (person_id, hash) DO UPDATE SET model = EXCLUDED.model, vec = EXCLUDED.vec`, [personId, embedder.name, some.map((t) => t.hash), small.map((b) => b.toString('base64'))]);
        some.forEach((t, k) => out.set(t.hash, (0, skyMath_1.unsqueezed)(small[k])));
    }
    return out;
}
/** The place of each, by what the sky was drawn with. */
function placing(sky, frame) {
    const groups = new Map(Object.entries(frame.groups).map(([id, g]) => [id, { centre: (0, skyMath_1.unpacked)(g.centre), marks: g.marks }]));
    return (hash, v, topic, fit) => {
        const g = sky.topics[topic]?.group;
        const group = g ? groups.get(g) : undefined;
        if (!group || fit < frame.loose)
            return { hash, topic: -1, near: 0, fit };
        return { hash, topic, near: (0, skyMath_1.along)(group.marks, (0, skyMath_1.dot)(v, group.centre)), fit };
    };
}
async function runSky(host, personId, ctx) {
    const searches = (0, sky_1.searchesOf)(host);
    const stop = () => {
        if (ctx.isCancelled())
            throw new Error('cancelled');
    };
    const tell = (phase, message, done, total) => ctx.updateProgress({ phase, message, ...(total ? { done, total } : {}) });
    await tell('gathering', 'Gathering your searches');
    const texts = new Map();
    for (const s of (0, core_1.starsFrom)(await searches.all(personId))) {
        const hash = (0, sky_1.textHash)(s.text);
        const t = texts.get(hash);
        if (t)
            Object.assign(t, { count: t.count + 1, last: s.at, text: s.text });
        else
            texts.set(hash, { hash, text: s.text, count: 1, first: s.at, last: s.at });
    }
    const all = [...texts.values()];
    if (all.length < exports.LEAST)
        throw new Error(`There’s too little sky for that yet: it takes at least ${exports.LEAST} different searches, and there are ${all.length}.`);
    const [embedder, llm] = await Promise.all([searches.embedder(personId), searches.llm(personId)]);
    if (!embedder)
        throw new Error('Set up an embedding model first.');
    const kept = ctx.params.fresh === true ? null : await (0, sky_1.loadSky)(host, personId);
    if (kept && kept.sky.model !== embedder.name)
        throw new Error(`The sky was drawn with another embedding model (${kept.sky.model}), so new stars can’t be told apart the same way. Redraw it, or go back to that model.`);
    if (!kept && !llm)
        throw new Error('Set up the LLM first.');
    const result = kept ? await joinIn(host, personId, all, kept, embedder, stop, tell) : await drawAfresh(host, personId, all, embedder, llm, stop, tell);
    (0, sky_1.forgetStars)(personId);
    // Something to say for those who have nothing yet. The sky's there, whatever comes of it.
    let silent = 0;
    if (llm)
        silent = await findWords(host, personId, all, llm, stop, tell).catch((err) => {
            if (err instanceof Error && err.message === 'cancelled')
                throw err;
            console.warn('Band Class: no remarks for the sky:', err instanceof Error ? err.message : err);
            return 1;
        });
    const message = `${result}${silent ? ' Some of the class had nothing to say about it this time.' : ''}`;
    await tell('done', message);
    return { message, texts: all.length };
}
async function joinIn(host, personId, all, { sky, frame }, embedder, stop, tell) {
    const { rows } = await host.db.query('SELECT hash FROM band_sky_texts WHERE person_id = $1 AND topic IS NOT NULL', [personId]);
    const there = new Set(rows.map((r) => r.hash));
    const fresh = all.filter((t) => !there.has(t.hash));
    if (!fresh.length)
        return 'Every star was in the sky already.';
    const found = await vectors(host, personId, fresh, embedder, stop, tell);
    await tell('placing', 'Putting them in the sky');
    const mean = (0, skyMath_1.unpacked)(frame.mean);
    const vecs = fresh.map((t) => (0, skyMath_1.apart)(found.get(t.hash), mean));
    const whose = await (0, skyMath_1.sorted)(vecs, frame.centres.map(skyMath_1.unpacked), stop);
    const place = placing(sky, frame);
    await (0, sky_1.savePlaces)(personId, whose.map((w, i) => place(fresh[i].hash, vecs[i], w.i, w.fit)), host.db);
    return `${fresh.length} new ${fresh.length === 1 ? 'star is' : 'stars are'} in the sky.`;
}
async function drawAfresh(host, personId, all, embedder, llm, stop, tell) {
    const found = await vectors(host, personId, all, embedder, stop, tell);
    await tell('sorting', 'Finding what belongs together');
    const raw = all.map((t) => found.get(t.hash));
    const mean = (0, skyMath_1.meanOf)(raw);
    const vecs = raw.map((v) => (0, skyMath_1.apart)(v, mean));
    const seed = (0, core_1.seededHash)(personId);
    const centres = await (0, skyMath_1.topicsOf)(vecs, (0, exports.topicsFor)(all.length), seed, stop);
    const whose = await (0, skyMath_1.sorted)(vecs, centres, stop);
    const members = centres.map(() => []);
    whose.forEach((w, i) => members[w.i].push(i));
    for (const m of members)
        m.sort((a, b) => whose[b].fit - whose[a].fit);
    const searchesIn = (is) => is.reduce((n, i) => n + all[i].count, 0);
    await tell('naming', 'Naming the constellations');
    const r = (0, random_1.rng)(seed);
    const yearOf = (ms) => new Date(ms).getUTCFullYear();
    const cards = members.map((is, k) => {
        // The most typical, and some from further out, so that a mixed bag is seen to be one.
        const typical = is.slice(0, 6);
        const further = Array.from({ length: Math.min(4, Math.max(0, is.length - 6)) }, () => is[6 + Math.floor(r() * (is.length - 6))]);
        return {
            n: k + 1,
            searches: searchesIn(is),
            from: yearOf(is.reduce((t, i) => Math.min(t, all[i].first), Infinity)),
            to: yearOf(is.reduce((t, i) => Math.max(t, all[i].last), 0)),
            examples: [...new Set([...typical, ...further])].map((i) => all[i].text),
        };
    });
    // (A topic nothing is nearest to in the end has nothing to show.)
    const shown = cards.filter((_, k) => members[k].length > 0).map((c, i) => ({ ...c, n: i + 1 }));
    const topicOf = cards.flatMap((_, k) => (members[k].length > 0 ? [k] : []));
    const { least, most } = groupsFor(all.length);
    stop();
    const reply = await (0, draft_1.askForJson)(llm, exports.GROUPS_SYSTEM, groupsMessage(shown, least, most, Math.min(llm.room(GROUPS_TOKENS), 120_000)), GROUPS_TOKENS, wantGroups(shown.length, least, most, (n, of) => tell('naming', `Naming the constellations: the last answer couldn’t be used, so it’s being asked again (try ${n} of ${of})`)));
    stop();
    const sortedOut = groupsFrom(reply, shown.length);
    const back = (ns) => ns.map((n) => topicOf[n]);
    let groups = sortedOut.groups.map((g) => ({ ...g, topics: back(g.topics) }));
    const middle = (topics) => {
        const out = new Float32Array(mean.length);
        for (const k of topics)
            for (let d = 0; d < out.length; d++)
                out[d] += centres[k][d] * Math.sqrt(members[k].length);
        return (0, skyMath_1.unit)(out);
    };
    const closest = (v, among) => among.reduce((best, g) => ((0, skyMath_1.dot)(v, middle(g.topics)) > (0, skyMath_1.dot)(v, middle(best.topics)) ? g : best));
    // Too many: the smallest go in with whatever's most like them.
    while (groups.length > most) {
        const small = groups.reduce((a, b) => (searchesIn(a.topics.flatMap((k) => members[k])) <= searchesIn(b.topics.flatMap((k) => members[k])) ? a : b));
        groups = groups.filter((g) => g !== small);
        closest(middle(small.topics), groups).topics.push(...small.topics);
    }
    // And topics it forgot.
    for (const k of back(sortedOut.left))
        closest(centres[k], groups).topics.push(k);
    await tell('placing', 'Hanging the stars');
    const weight = (topics) => searchesIn(topics.flatMap((k) => members[k]));
    groups.sort((a, b) => weight(b.topics) - weight(a.topics));
    const spots = (0, core_1.layOut)(groups.map((g) => weight(g.topics)), seed);
    const made = groups.map((g, i) => ({ id: `s${i + 1}`, name: g.name, about: g.about, colour: core_1.CLOUDS[i % core_1.CLOUDS.length], hidden: false, ...spots[i] }));
    const topics = centres.map(() => ({ group: null, angle: 0, spread: 1 }));
    const frame = { mean: (0, skyMath_1.packed)(mean), centres: centres.map(skyMath_1.packed), groups: {}, loose: 0, anchors: members.map((is) => (is.length ? all[is[0]].hash : null)) };
    groups.forEach((g, i) => {
        // Each topic has a share of the way round; the bigger, the more.
        const shares = g.topics.map((k) => Math.sqrt(members[k].length + 1));
        const whole = shares.reduce((a, b) => a + b, 0);
        let at = 0;
        g.topics.forEach((k, j) => {
            const spread = (shares[j] / whole) * Math.PI * 2;
            topics[k] = { group: made[i].id, angle: at + spread / 2, spread };
            at += spread;
        });
        const centre = middle(g.topics);
        frame.groups[made[i].id] = { centre: (0, skyMath_1.packed)(centre), marks: (0, skyMath_1.marksOf)(g.topics.flatMap((k) => members[k].map((m) => (0, skyMath_1.dot)(vecs[m], centre)))) };
    });
    const fits = whose.map((w) => w.fit).sort((a, b) => a - b);
    frame.loose = fits[Math.floor(fits.length * STRAY)] ?? 0;
    const sky = { made_at: new Date().toISOString(), model: embedder.name, groups: made, topics, remarks: {} };
    const place = placing(sky, frame);
    const placed = whose.map((w, i) => place(all[i].hash, vecs[i], w.i, w.fit));
    stop();
    await host.db.transaction(async (db) => {
        const here = all.map((t) => t.hash);
        // What's no longer searched for (deleted since) goes; anything left of the old sky does, too.
        await db.query('DELETE FROM band_sky_texts WHERE person_id = $1 AND NOT (hash = ANY($2::text[]))', [personId, here]);
        await (0, sky_1.savePlaces)(personId, placed, db);
        await (0, sky_1.saveSky)(personId, sky, frame, db);
    });
    return `Your sky has ${made.length} constellations.`;
}
/** How many students are written for at once. */
const TOGETHER = 5;
/** Remarks for the students who have none, or have become somebody else; how many still have none. */
async function findWords(host, personId, all, llm, stop, tell) {
    const kept = await (0, sky_1.loadSky)(host, personId);
    if (!kept)
        return 0;
    const { sky } = kept;
    const students = (await (0, class_1.classOf)(host, personId)).members.filter((m) => m.character.name.trim());
    const silent = students.filter((m) => sky.remarks[m.id]?.name !== m.character.name);
    if (!silent.length)
        return 0;
    const { rows } = await host.db.query('SELECT hash, topic, near FROM band_sky_texts WHERE person_id = $1 AND topic >= 0', [personId]);
    const text = new Map(all.map((t) => [t.hash, t]));
    const groups = sky.groups.filter((g) => !g.hidden).map((g) => {
        const mine = rows.filter((x) => sky.topics[x.topic]?.group === g.id && text.has(x.hash)).sort((a, b) => b.near - a.near);
        const of = mine.map((x) => text.get(x.hash));
        const years = [of.reduce((t, x) => Math.min(t, x.first), Infinity), of.reduce((t, x) => Math.max(t, x.last), 0)].map((t) => (Number.isFinite(t) && t ? new Date(t).getUTCFullYear() : '?'));
        return { id: g.id, name: g.name, about: g.about, stars: of.reduce((n, x) => n + x.count, 0), years: years.join('–'), examples: of.slice(0, 5).map((x) => x.text) };
    });
    let left = 0;
    /** (Once it has had to grow, it stays grown.) */
    const room = { tokens: REMARKS_TOKENS };
    for (let i = 0; i < silent.length; i += TOGETHER) {
        stop();
        await tell('remarks', 'Letting the class have a look at it', i, silent.length);
        const some = silent.slice(i, i + TOGETHER);
        try {
            const raw = await (0, draft_1.askForJson)(llm, exports.REMARKS_SYSTEM, remarksMessage(some, groups), room, { what: 'remarks about the sky', again: (n, of) => tell('remarks', `Letting the class have a look at it (try ${n} of ${of})`, i, silent.length), lacks: (x) => (Object.keys(remarksFrom(x, some, groups)).length ? '' : 'nobody says anything in it') });
            const said = remarksFrom(raw, some, groups);
            left += some.filter((m) => !said[m.id]).length;
            await (0, sky_1.updateSky)(host, personId, (s) => void Object.assign(s.remarks, said));
        }
        catch (err) {
            stop();
            console.warn('Band Class: no remarks from some of the class:', err instanceof Error ? err.message : err);
            left += some.length;
        }
    }
    return left;
}
