"use strict";
/**
 * Band Camp — what the characters make of each other: asked for by somebody
 * at the camp, written by its host's LLM, and there for everyone at it to
 * read. As few requests as it takes:
 *
 *   asked    one for each character who's asked, about all the others they've
 *            said nothing of yet; then one for the answers of a few at a time
 *   a talk   one for what the two think now, and one for their answers, if
 *            they guess at anything new
 *
 * Every opinion is kept (band_opinions): the latest is what they think now.
 * They stay with the two people's places at the camp, as conversations do.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.Opinions = void 0;
const core_1 = require("../core");
const class_1 = require("./class");
const draft_1 = require("./draft");
const http_1 = require("./http");
const opinionWords_1 = require("./opinionWords");
const people_1 = require("./people");
const tells_1 = require("./tells");
const veil_1 = require("./veil");
/** Times in a day that talks nobody asked for change what two think. (Those somebody asked for always do.) */
const CHANGES_A_DAY = 6;
/** Room for a reply, thinking included. */
const TOKENS = 12_000;
/** Conversations looked back over, for what's been heard of somebody. */
const LOOK_BACK = 100;
const MOST_TALKS = 2;
const MOST_HEARD = 4;
/** Versions of one opinion to look back over. */
const MOST_VERSIONS = 50;
/** After this many requests in a row that came to nothing, nobody else is asked. */
const GIVE_UP = 2;
const SOME_DIDNT = 'The words didn’t all come this time. Ask again, and only what’s missing gets written.';
const COLUMNS = `id, by_person::text AS by_person, by_member, by_since, of_person::text AS of_person, of_member, of_since, who, think, likes, dislikes, answer, why, created_at`;
const named = (all) => all.filter((p) => p.member.character.name);
const sinceOf = (p) => p.member.character.since ?? null;
const pairKey = (by, of) => `${by}>${of}`;
const viewOf = (r) => ({ who: r.who, think: r.think, likes: r.likes ?? [], dislikes: r.dislikes ?? [] });
const isNow = (r, by, of) => (r.by_since ?? null) === sinceOf(by) && (r.of_since ?? null) === sinceOf(of);
const sameGuesses = (a, b) => JSON.stringify([a.likes, a.dislikes]) === JSON.stringify([b.likes, b.dislikes]);
const chunks = (all, n) => Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, (i + 1) * n));
class Opinions {
    host;
    camps;
    /** Camps where they're being asked, and how it went last time. (Kept in this process, like the hub: what's been written is saved as it comes, and what's missing can be asked for again.) */
    rounds = new Map();
    constructor(host, camps) {
        this.host = host;
        this.camps = camps;
    }
    get db() {
        return this.host.db;
    }
    // --- reading them ----------------------------------------------------------------------------
    /** The latest of each, by whose of whom; only of who they are now. */
    async latest(campId, there) {
        const by = new Map(there.map((p) => [p.key, p]));
        const rows = (await this.db.query(`SELECT DISTINCT ON (by_person, by_member, of_person, of_member) ${COLUMNS},
                (COUNT(*) OVER (PARTITION BY by_person, by_member, of_person, of_member))::int AS versions
           FROM band_opinions WHERE camp_id = $1
          ORDER BY by_person, by_member, of_person, of_member, created_at DESC`, [campId])).rows;
        return new Map(rows.flatMap((r) => {
            const [x, y] = [by.get((0, core_1.charKey)(r.by_person, r.by_member)), by.get((0, core_1.charKey)(r.of_person, r.of_member))];
            return x && y && isNow(r, x, y) ? [[pairKey(x.key, y.key), r]] : [];
        }));
    }
    left(there, latest) {
        const who = named(there);
        const missing = who.flatMap((by) => who.filter((of) => of !== by && !latest.has(pairKey(by.key, of.key))).map((of) => ({ by, of })));
        return { missing, unanswered: [...latest.values()].filter((r) => !r.answer) };
    }
    toOpinion(r, me, hostId, now) {
        return {
            id: r.id,
            by: now.by.key,
            of: now.of.key,
            ...viewOf(r),
            answer: r.answer,
            why: r.why,
            at: new Date(r.created_at).toISOString(),
            versions: r.versions ?? 1,
            old: !isNow(r, now.by, now.of),
            removable: [hostId, r.by_person, r.of_person].includes(me),
        };
    }
    async view(me, campId) {
        const camp = await this.camps.at(me, campId);
        const there = await this.camps.present(campId);
        const latest = await this.latest(campId, there);
        const { missing, unanswered } = this.left(there, latest);
        const at = new Map(there.map((p) => [p.key, p]));
        const round = this.rounds.get(campId);
        return {
            opinions: [...latest].map(([k, r]) => {
                const [by, of] = k.split('>');
                return this.toOpinion(r, me, camp.host_id, { by: at.get(by), of: at.get(of) });
            }),
            missing: missing.length,
            unanswered: unanswered.length,
            calls: (0, core_1.callsFor)(...this.keysOf(missing, unanswered)),
            asking: round?.asking ?? null,
            error: round?.error ?? null,
        };
    }
    keysOf(missing, unanswered) {
        return [missing.map((p) => ({ by: p.by.key, of: p.of.key })), unanswered.map((r) => ({ of: (0, core_1.charKey)(r.of_person, r.of_member) }))];
    }
    /** What one has made of another, newest first. */
    async history(me, campId, byKey, ofKey) {
        const camp = await this.camps.at(me, campId);
        const there = await this.camps.present(campId);
        const [by, of] = [byKey, ofKey].map((k) => there.find((p) => p.key === k));
        if (!by || !of || by === of)
            throw new http_1.Refusal(404, 'They’re not both at this camp');
        const rows = (await this.db.query(`SELECT ${COLUMNS} FROM band_opinions
          WHERE camp_id = $1 AND by_person::text = $2 AND by_member = $3 AND of_person::text = $4 AND of_member = $5
          ORDER BY created_at DESC LIMIT ${MOST_VERSIONS}`, [campId, by.personId, by.member.id, of.personId, of.member.id])).rows;
        return rows.map((r) => ({ ...this.toOpinion(r, me, camp.host_id, { by, of }), versions: rows.length }));
    }
    /** One version, taken out by the host or either of the two whose characters they are. What was thought before it is what's thought now. */
    async remove(me, campId, id) {
        const camp = await this.camps.at(me, campId);
        const r = await this.db.query('DELETE FROM band_opinions WHERE id = $1 AND camp_id = $2 AND ($3 OR by_person::text = $4 OR of_person::text = $4)', [id, campId, camp.host_id === me, me]);
        if (!r.rowCount)
            throw new http_1.Refusal(404, 'That opinion is gone');
        this.camps.hub.send(campId, { type: 'opinions' });
    }
    // --- asking everyone ---------------------------------------------------------------------------
    /** Ask everyone what they make of everyone they've said nothing of yet. Answers at once; opinions come as they're written. */
    async ask(me, campId) {
        const camp = await this.camps.at(me, campId);
        if (!(await this.host.llm(camp.host_id)))
            throw new http_1.Refusal(400, 'The camp’s host hasn’t set up an LLM, so nobody can find the words');
        if (await this.host.jobs.activeDraft(camp.host_id))
            throw new http_1.Refusal(409, 'The host’s class is being written: ask them after that');
        const there = await this.camps.present(campId);
        const { missing, unanswered } = this.left(there, await this.latest(campId, there));
        if (this.rounds.get(campId)?.asking)
            throw new http_1.Refusal(409, 'They’re being asked already');
        if (!missing.length && !unanswered.length)
            throw new http_1.Refusal(409, named(there).length < 2 ? 'It takes two characters with names' : 'Everyone has said what they make of everyone');
        this.rounds.set(campId, { asking: { done: 0, total: (0, core_1.callsFor)(...this.keysOf(missing, unanswered)) }, error: null });
        this.track(this.round(camp, [...new Set(missing.map((p) => p.by.key))]), 'asking everyone');
        this.camps.hub.send(campId, { type: 'opinions' });
        return this.view(me, campId);
    }
    writing = new Set();
    /** Everything being written is (for tests and shutdown). */
    async settled() {
        await Promise.all(this.writing);
    }
    track(work, what) {
        const kept = work.catch((err) => console.error(`Band Camp: ${what} failed:`, err)).finally(() => this.writing.delete(kept));
        this.writing.add(kept);
    }
    async round(camp, askers) {
        const state = this.rounds.get(camp.id);
        let failures = 0;
        const attempt = async (work) => {
            if (failures >= GIVE_UP)
                return;
            try {
                await work();
                failures = 0;
            }
            catch (err) {
                failures++;
                state.error = SOME_DIDNT;
                console.error('Band Camp: what somebody thinks wasn’t written:', err);
            }
            if (state.asking)
                state.asking.done = Math.min(state.asking.total, state.asking.done + 1);
            this.camps.hub.send(camp.id, { type: 'opinions' });
        };
        /** As things are now: somebody may have left, or been started over, since the last one. */
        const now = async () => {
            const there = await this.camps.present(camp.id);
            return this.left(there, await this.latest(camp.id, there)).missing;
        };
        try {
            for (const key of askers) {
                const about = (await now()).filter((p) => p.by.key === key);
                for (const some of chunks(about, core_1.OTHERS_AT_ONCE))
                    await attempt(() => this.firstViews(camp, some[0].by, some.map((p) => p.of)));
            }
            const there = await this.camps.present(camp.id);
            const { unanswered } = this.left(there, await this.latest(camp.id, there));
            const subjects = [...new Set(unanswered.map((r) => (0, core_1.charKey)(r.of_person, r.of_member)))];
            for (const some of chunks(subjects, core_1.ANSWER_AT_ONCE))
                await attempt(() => this.answers(camp, there, unanswered.filter((r) => some.includes((0, core_1.charKey)(r.of_person, r.of_member)))));
        }
        catch (err) {
            state.error = SOME_DIDNT;
            throw err;
        }
        finally {
            state.asking = null;
            this.camps.hub.send(camp.id, { type: 'opinions' });
        }
    }
    // --- the words -----------------------------------------------------------------------------------
    async llmOf(camp) {
        const llm = await this.host.llm(camp.host_id);
        if (!llm)
            throw new Error('No LLM is set up.');
        return llm;
    }
    /** What they played most, not what their playlist has drawn. */
    async played(p) {
        return { ...p.member, stats: (await (0, class_1.classOf)(this.host, p.personId)).played.get(p.member.id) ?? p.member.stats };
    }
    /** Somebody, with whatever their person ticked; and the real names that mustn't be said. */
    async speaker(p, people) {
        const { tells, reals } = await (0, tells_1.tellsOf)(this.host, p.personId, p.member.id, p.shares);
        return { who: { person: firstOf(people.get(p.personId)?.name), member: await this.played(p), story: p.shares.includes('story'), tells }, reals };
    }
    /** Ask; once more if something real was named; then cut the sentences it's in. */
    async askVeiled(llm, veil, system, message, what, key) {
        let raw;
        let again = '';
        for (let i = 0; i < 2; i++) {
            raw = await (0, draft_1.askForJson)(llm, system, message + again, TOKENS, { what, lacks: (r) => (r[key] && typeof r[key] === 'object' && Object.keys(r[key]).length ? '' : `no ${key} in it`) });
            // (Never which: it may be somebody else's LLM than the one that knows.)
            if (!veil.find(raw).length)
                break;
            again = '\n\nONE MORE TIME\nYour last try named a real place, or an illness. Name none.';
        }
        return veil.strip(raw);
    }
    /** What's been said at the camp by those who are who they were then, newest first. */
    async said(campId, there) {
        const names = new Map(there.map((p) => [p.key, p.member.character.name]));
        const rows = (await this.db.query(`SELECT a_person::text AS a_person, a_member, a_name, b_person::text AS b_person, b_member, b_name, lines, told_at
           FROM band_talks WHERE camp_id = $1 AND status = 'done' ORDER BY created_at DESC LIMIT ${LOOK_BACK}`, [campId])).rows;
        return rows
            .map((r) => ({ a: { key: (0, core_1.charKey)(r.a_person, r.a_member), name: r.a_name }, b: { key: (0, core_1.charKey)(r.b_person, r.b_member), name: r.b_name }, lines: r.lines ?? [], told: r.told_at ? new Date(r.told_at).getTime() : 0 }))
            .filter((t) => names.get(t.a.key) === t.a.name && names.get(t.b.key) === t.b.name);
    }
    async firstViews(camp, by, others) {
        const llm = await this.llmOf(camp);
        const there = await this.camps.present(camp.id);
        const [people, said] = await Promise.all([(0, people_1.peopleById)(this.host, [by, ...others].map((p) => p.personId)), this.said(camp.id, there)]);
        const { who, reals } = await this.speaker(by, people);
        const seen = [];
        for (const o of others) {
            const theirs = said.filter((t) => [t.a.key, t.b.key].includes(o.key));
            const between = theirs.filter((t) => [t.a.key, t.b.key].includes(by.key));
            seen.push({
                person: firstOf(people.get(o.personId)?.name),
                member: await this.played(o),
                classmate: o.personId === by.personId,
                talks: between.slice(0, MOST_TALKS).reverse().map(plainTalk),
                heard: theirs.filter((t) => !between.includes(t)).flatMap((t) => t.lines.filter((l) => t[l.by].key === o.key).slice(0, 2).map((l) => l.text)).slice(0, MOST_HEARD),
            });
        }
        const veil = (0, veil_1.makeVeil)({ lives: [], notes: [], reals, music: [who.member.stats, ...seen.map((s) => s.member.stats)], dates: false });
        const found = (0, opinionWords_1.viewsFrom)(await this.askVeiled(llm, veil, opinionWords_1.VIEWS_SYSTEM, (0, opinionWords_1.viewsMessage)(who, seen), 'what somebody thinks of the others', 'opinions'), others.map((o) => o.member.character.name));
        if (!found.size)
            throw new Error('There was no opinion in it.');
        for (const [i, view] of found)
            await this.keep(camp.id, by, others[i], view, 'asked');
    }
    /** (Not once either of the two people has left.) */
    async keep(campId, by, of, v, why, answer = '') {
        await this.db.query(`INSERT INTO band_opinions (camp_id, by_person, by_member, by_since, of_person, of_member, of_since, who, think, likes, dislikes, answer, why)
       SELECT p.camp_id, p.person_id, $3, $4, q.person_id, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13
         FROM band_camp_people p JOIN band_camp_people q ON q.camp_id = p.camp_id AND q.person_id::text = $5
        WHERE p.camp_id = $1 AND p.person_id::text = $2`, [campId, by.personId, by.member.id, sinceOf(by), of.personId, of.member.id, sinceOf(of), v.who, v.think, JSON.stringify(v.likes), JSON.stringify(v.dislikes), answer, why]);
    }
    /** What those who were guessed about say to it. `rows`: opinions nobody has answered. */
    async answers(camp, there, rows) {
        const llm = await this.llmOf(camp);
        const at = new Map(there.map((p) => [p.key, p]));
        const people = await (0, people_1.peopleById)(this.host, there.map((p) => p.personId));
        const subjects = [];
        const reals = [];
        const tagged = new Map();
        for (const key of new Set(rows.map((r) => (0, core_1.charKey)(r.of_person, r.of_member)))) {
            const who = at.get(key);
            if (!who)
                continue;
            const s = await this.speaker(who, people);
            reals.push(...s.reals);
            const guesses = rows.filter((r) => (0, core_1.charKey)(r.of_person, r.of_member) === key).map((r) => {
                const tag = `g${tagged.size + 1}`;
                tagged.set(tag, r);
                return { tag, by: at.get((0, core_1.charKey)(r.by_person, r.by_member))?.member.character.name ?? 'somebody', likes: r.likes ?? [], dislikes: r.dislikes ?? [] };
            });
            subjects.push({ who: s.who, guesses });
        }
        if (!subjects.length)
            return;
        const veil = (0, veil_1.makeVeil)({ lives: [], notes: [], reals, music: subjects.map((s) => s.who.member.stats), dates: false });
        const found = (0, opinionWords_1.answersFrom)(await this.askVeiled(llm, veil, opinionWords_1.ANSWER_SYSTEM, (0, opinionWords_1.answerMessage)(subjects), 'what they say to the guesses', 'answers'));
        if (![...found.keys()].some((tag) => tagged.has(tag)))
            throw new Error('There was no answer in it.');
        for (const [tag, says] of found)
            if (tagged.has(tag))
                await this.db.query('UPDATE band_opinions SET answer = $2 WHERE id = $1', [tagged.get(tag).id, says]);
    }
    // --- after a talk ---------------------------------------------------------------------------------
    /** Two have talked: what they make of each other may change, if either had been asked. */
    afterTalk(camp, aKey, bKey, alone) {
        this.track(this.change(camp, aKey, bKey, alone), 'changing two minds');
    }
    async change(camp, aKey, bKey, alone) {
        const there = await this.camps.present(camp.id);
        const [a, b] = [aKey, bKey].map((k) => there.find((p) => p.key === k));
        if (!a || !b)
            return;
        const latest = await this.latest(camp.id, there);
        const [ab, ba] = [latest.get(pairKey(a.key, b.key)), latest.get(pairKey(b.key, a.key))];
        if (!ab || !ba)
            return;
        if (alone) {
            const { n } = (await this.db.query(`SELECT COUNT(*)::int AS n FROM band_opinions WHERE camp_id = $1 AND why = 'talk' AND created_at > NOW() - INTERVAL '1 day'`, [camp.id])).rows[0];
            if (n >= CHANGES_A_DAY * 2)
                return;
        }
        if (await this.host.jobs.activeDraft(camp.host_id))
            return;
        const llm = await this.llmOf(camp);
        // Everything they've said since they last thought about it.
        const since = Math.min(...[ab, ba].map((r) => new Date(r.created_at).getTime()));
        const talks = (await this.said(camp.id, there)).filter((t) => t.told >= since && [a.key, b.key].every((k) => [t.a.key, t.b.key].includes(k))).slice(0, MOST_TALKS).reverse();
        if (!talks.length)
            return;
        const [ma, mb] = [await this.played(a), await this.played(b)];
        const message = (0, opinionWords_1.afterMessage)({ member: ma, view: viewOf(ab) }, { member: mb, view: viewOf(ba) }, a.personId === b.personId, talks.map(plainTalk));
        // (What was said has been through the veil already, and nothing else real is in it.)
        const veil = (0, veil_1.makeVeil)({ lives: [], notes: [], reals: [], music: [ma.stats, mb.stats], dates: false });
        const raw = (await this.askVeiled(llm, veil, opinionWords_1.AFTER_SYSTEM, message, 'what two think after a talk', 'a_of_b'));
        let changed = false;
        for (const [by, of, was, now] of [[a, b, ab, (0, opinionWords_1.viewFrom)(raw.a_of_b)], [b, a, ba, (0, opinionWords_1.viewFrom)(raw.b_of_a)]]) {
            if (!now)
                continue;
            changed = true;
            // Nothing new to answer: what they said to it still goes.
            await this.keep(camp.id, by, of, now, 'talk', sameGuesses(now, viewOf(was)) ? was.answer : '');
        }
        if (!changed)
            throw new Error('There was no opinion in it.');
        this.camps.hub.send(camp.id, { type: 'opinions' });
        const after = await this.latest(camp.id, there);
        const open = [after.get(pairKey(a.key, b.key)), after.get(pairKey(b.key, a.key))].filter((r) => r && !r.answer);
        if (!open.length)
            return;
        await this.answers(camp, there, open);
        this.camps.hub.send(camp.id, { type: 'opinions' });
    }
}
exports.Opinions = Opinions;
const firstOf = (name) => (name ?? 'someone').trim().split(/\s+/)[0];
const plainTalk = (t) => ({ a: t.a.name, b: t.b.name, lines: t.lines });
