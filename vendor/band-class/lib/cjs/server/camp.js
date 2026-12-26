"use strict";
/**
 * Band Class — Band Camp: hosted places where the characters of several
 * people stay and mingle. Whoever hosts it invites people; each brings up to
 * five of their characters. Everyone there sees the characters' cards; a
 * character's page opens only to those its person lets into their classroom.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.Camps = void 0;
const crypto_1 = require("crypto");
const core_1 = require("../core");
const class_1 = require("./class");
const draft_1 = require("./draft");
const http_1 = require("./http");
const hub_1 = require("./hub");
const opinions_1 = require("./opinions");
const people_1 = require("./people");
const talk_1 = require("./talk");
const tells_1 = require("./tells");
const veil_1 = require("./veil");
/** Camps one person may run. */
const MAX_CAMPS = 10;
/** Conversations people may ask for at one camp in a day. */
const TALKS_A_DAY = 40;
/** Conversations characters have by themselves in a day, and how far apart. */
const ALONE_A_DAY = 12;
const ALONE_APART_H = 1;
/** One in this many of them is between classmates, where other people's characters are about. */
const CLASSMATES_ONE_IN = 4;
/** One in about this many talks between classmates has one of them wonder where they know the other from. (Left to the LLM, it's all of them.) */
const FLICKER_ONE_IN = 8;
/** A camp nobody has looked at for this long goes quiet. */
const QUIET_AFTER_DAYS = 3;
const LOOK_ROUND_MS = 15 * 60_000;
/** How long the two stand together while it's being written, at most. */
const WAIT_MS = 5 * 60_000;
const GONE = 'That camp isn’t there (or you’re not at it)';
class Camps {
    host;
    journal;
    hub = new hub_1.CampHub();
    /** What they make of each other. */
    opinions;
    constructor(host, 
    /** Where each person's own copy of what's said goes. */
    journal) {
        this.host = host;
        this.journal = journal;
        this.opinions = new opinions_1.Opinions(host, this);
    }
    get db() {
        return this.host.db;
    }
    /** The camp, for someone who has joined it. */
    async at(me, campId) {
        const r = (await this.db.query(`SELECT c.id, c.host_id::text AS host_id, c.name, c.seed FROM band_camps c
           JOIN band_camp_people p ON p.camp_id = c.id AND p.person_id = $2 AND p.status = 'joined'
          WHERE c.id = $1`, [campId, me])).rows[0];
        if (!r)
            throw new http_1.Refusal(404, GONE);
        return r;
    }
    async asHost(me, campId) {
        const camp = await this.at(me, campId);
        if (camp.host_id !== me)
            throw new http_1.Refusal(403, 'Only the camp’s host can do that');
        return camp;
    }
    // --- camps and who's at them -------------------------------------------------------
    async list(me) {
        const rows = (await this.db.query(`SELECT c.id, c.name, c.host_id::text AS host_id, p.status,
                (SELECT COUNT(*)::int FROM band_camp_people x WHERE x.camp_id = c.id AND x.status = 'joined') AS people,
                (SELECT COUNT(*)::int FROM band_camp_characters x WHERE x.camp_id = c.id) AS characters
           FROM band_camp_people p JOIN band_camps c ON c.id = p.camp_id
          WHERE p.person_id = $1 ORDER BY c.created_at`, [me])).rows;
        const people = await (0, people_1.peopleById)(this.host, rows.map((r) => r.host_id));
        return rows.flatMap((r) => {
            const host = people.get(r.host_id);
            return host ? [{ id: r.id, name: r.name, host, mine: r.host_id === me, status: r.status, people: r.people, characters: r.characters }] : [];
        });
    }
    async create(me, name) {
        const clean = (0, core_1.cleanText)(name, core_1.MAX_CAMP_NAME) || 'Band Camp';
        const { n } = (await this.db.query('SELECT COUNT(*)::int AS n FROM band_camps WHERE host_id = $1', [me])).rows[0];
        if (n >= MAX_CAMPS)
            throw new http_1.Refusal(400, `At most ${MAX_CAMPS} camps: close one first`);
        return this.db.transaction(async (db) => {
            const { id } = (await db.query('INSERT INTO band_camps (host_id, name, seed) VALUES ($1, $2, $3) RETURNING id', [me, clean, (0, crypto_1.randomInt)(1, 2 ** 31 - 1)])).rows[0];
            await db.query(`INSERT INTO band_camp_people (camp_id, person_id, status) VALUES ($1, $2, 'joined')`, [id, me]);
            return { id };
        });
    }
    async rename(me, campId, name) {
        await this.asHost(me, campId);
        const clean = (0, core_1.cleanText)(name, core_1.MAX_CAMP_NAME);
        if (!clean)
            throw new http_1.Refusal(400, 'A camp needs a name');
        await this.db.query('UPDATE band_camps SET name = $2 WHERE id = $1', [campId, clean]);
        this.hub.send(campId, { type: 'changed' });
    }
    async close(me, campId) {
        await this.asHost(me, campId);
        await this.db.query('DELETE FROM band_camps WHERE id = $1', [campId]);
        this.hub.dismiss(campId);
    }
    async invite(me, campId, handle) {
        await this.asHost(me, campId);
        const person = await (0, people_1.findOther)(this.host, me, handle);
        const { n } = (await this.db.query('SELECT COUNT(*)::int AS n FROM band_camp_people WHERE camp_id = $1 AND person_id <> $2', [campId, person.id])).rows[0];
        if (n >= core_1.MAX_CAMP_PEOPLE)
            throw new http_1.Refusal(400, `A camp holds ${core_1.MAX_CAMP_PEOPLE} people`);
        await this.db.query('INSERT INTO band_camp_people (camp_id, person_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [campId, person.id]);
        this.hub.send(campId, { type: 'changed' });
    }
    async answer(me, campId, accept) {
        const r = accept
            ? await this.db.query(`UPDATE band_camp_people SET status = 'joined' WHERE camp_id = $1 AND person_id = $2`, [campId, me])
            : await this.db.query(`DELETE FROM band_camp_people WHERE camp_id = $1 AND person_id = $2 AND status = 'invited'`, [campId, me]);
        if (!r.rowCount)
            throw new http_1.Refusal(404, 'That invite is gone');
        this.hub.send(campId, { type: 'changed' });
    }
    /** Leave (oneself), or be sent home (by the host). Their characters and conversations go with them (each keeps their own copy of what was said: journal.ts). */
    async leave(me, campId, personId) {
        const camp = personId === me ? await this.at(me, campId) : await this.asHost(me, campId);
        if (personId === camp.host_id)
            throw new http_1.Refusal(400, 'The host can’t leave: close the camp instead');
        await this.db.query('DELETE FROM band_camp_people WHERE camp_id = $1 AND person_id::text = $2', [campId, personId]);
        await (0, tells_1.forgetDisguises)(this.db, personId);
        this.hub.dismiss(campId, personId);
        this.hub.send(campId, { type: 'changed' });
    }
    async bring(me, campId, raw) {
        await this.at(me, campId);
        const mine = new Set((await (0, class_1.classOf)(this.host, me)).members.map((m) => m.id));
        const chosen = new Map();
        for (const c of Array.isArray(raw) ? raw : []) {
            const r = (c && typeof c === 'object' ? c : {});
            if (typeof r.member_id === 'string' && mine.has(r.member_id))
                chosen.set(r.member_id, (0, core_1.cleanShares)(r.shares));
        }
        if (chosen.size > core_1.MAX_BROUGHT)
            throw new http_1.Refusal(400, `Up to ${core_1.MAX_BROUGHT} characters each`);
        await this.db.transaction(async (db) => {
            await db.query('DELETE FROM band_camp_characters WHERE camp_id = $1 AND person_id = $2', [campId, me]);
            for (const [id, shares] of chosen)
                await db.query('INSERT INTO band_camp_characters (camp_id, person_id, member_id, story, shares) VALUES ($1, $2, $3, $4, $5::text[])', [campId, me, id, shares.includes('story'), shares.filter((s) => s !== 'story')]);
            await (0, tells_1.forgetDisguises)(db, me);
        });
        this.hub.send(campId, { type: 'changed' });
    }
    // --- the camp as it is -----------------------------------------------------------
    async present(campId) {
        const rows = (await this.db.query(`SELECT c.person_id::text AS person_id, c.member_id, c.story, c.shares FROM band_camp_characters c
           JOIN band_camp_people p ON p.camp_id = c.camp_id AND p.person_id = c.person_id AND p.status = 'joined'
          WHERE c.camp_id = $1 ORDER BY 1, 2`, [campId])).rows;
        const active = await (0, people_1.peopleById)(this.host, rows.map((r) => r.person_id));
        const classes = new Map(await Promise.all([...active.keys()].map(async (id) => [id, await (0, class_1.classOf)(this.host, id)])));
        return rows.flatMap((r) => {
            const member = classes.get(r.person_id)?.members.find((m) => m.id === r.member_id);
            return member ? [{ key: (0, core_1.charKey)(r.person_id, r.member_id), personId: r.person_id, member, shares: (0, core_1.cleanShares)([...(r.story === true ? ['story'] : []), ...(r.shares ?? [])]) }] : [];
        });
    }
    async view(me, campId) {
        const camp = await this.at(me, campId);
        await this.db.query('UPDATE band_camps SET seen_at = NOW() WHERE id = $1', [campId]);
        const [rows, present, llm] = await Promise.all([
            this.db.query('SELECT person_id::text AS id, status FROM band_camp_people WHERE camp_id = $1 ORDER BY created_at', [campId]),
            this.present(campId),
            this.host.llm(camp.host_id),
        ]);
        const people = await (0, people_1.peopleById)(this.host, rows.rows.map((r) => r.id));
        const open = await (0, people_1.mayVisit)(this.host, me, [...people.keys()]);
        return {
            id: camp.id,
            name: camp.name,
            seed: camp.seed,
            mine: camp.host_id === me,
            me,
            people: rows.rows.flatMap((r) => {
                const p = people.get(r.id);
                return p ? [{ ...p, status: r.status, host: r.id === camp.host_id }] : [];
            }),
            characters: present.map((p) => cardOf(p, me, open)),
            can_talk: llm !== null,
            now: Date.now(),
        };
    }
    async live(me, campId) {
        await this.at(me, campId);
    }
    /** Whether a cover or song belongs to a character someone has brought here. */
    async has(me, campId, ownerId, what) {
        await this.at(me, campId);
        const members = (await this.db.query('SELECT member_id FROM band_camp_characters WHERE camp_id = $1 AND person_id::text = $2', [campId, ownerId])).rows.map((r) => r.member_id);
        return members.length > 0 && (0, class_1.classHas)(this.host, ownerId, what, members);
    }
    // --- walking -------------------------------------------------------------------------
    async walk(me, campId, raw) {
        const camp = await this.at(me, campId);
        const x = Number(raw.x);
        const y = Number(raw.y);
        if (!Number.isFinite(x) || !Number.isFinite(y))
            throw new http_1.Refusal(400, 'x and y are required');
        const present = await this.present(campId);
        const key = (0, core_1.charKey)(me, String(raw.member_id ?? ''));
        const keys = present.map((p) => p.key);
        if (!keys.includes(key))
            throw new http_1.Refusal(404, 'They’re not at this camp');
        const now = Date.now();
        const from = (0, core_1.whereIs)(camp.seed, keys, key, now, this.hub.steers(campId).get(key));
        const steer = { way: (0, core_1.wayBetween)([from.x, from.y], (0, core_1.nearestStanding)(x, y)), at: now, until: null };
        this.hub.letGo(campId, me, key);
        this.hub.steer(campId, key, steer);
        return steer;
    }
    async release(me, campId) {
        await this.at(me, campId);
        this.hub.letGo(campId, me);
    }
    // --- what two have in common ------------------------------------------------------------
    async commonOf(a, b) {
        const range = async (p) => (await (0, class_1.classOf)(this.host, p.personId)).spans.find((s) => s.id === p.member.id).range;
        const [ra, rb] = await Promise.all([range(a), range(b)]);
        return (0, core_1.commonGround)(a.member, b.member, await this.host.music.common({ personId: a.personId, range: ra }, { personId: b.personId, range: rb }));
    }
    async pair(campId, keyA, keyB) {
        const present = await this.present(campId);
        const a = present.find((p) => p.key === keyA);
        const b = present.find((p) => p.key === keyB);
        if (!a || !b || a === b)
            throw new http_1.Refusal(404, 'They’re not both at this camp');
        return { present, a, b };
    }
    async common(me, campId, keyA, keyB) {
        await this.at(me, campId);
        const { a, b } = await this.pair(campId, keyA, keyB);
        // What two others share is between them.
        if (a.personId !== me && b.personId !== me)
            throw new http_1.Refusal(403, 'One of them has to be yours');
        return this.commonOf(a, b);
    }
    // --- conversations -----------------------------------------------------------------------
    async talks(me, campId) {
        const camp = await this.at(me, campId);
        const rows = (await this.db.query(`SELECT ${TALK_COLUMNS} FROM band_talks WHERE camp_id = $1 AND (status <> 'failed' OR created_at > NOW() - INTERVAL '1 day') ORDER BY created_at DESC LIMIT 100`, [campId])).rows;
        return rows.map((r) => ({ ...toTalk(r), removable: camp.host_id === me || r.a_person === me || r.b_person === me }));
    }
    async removeTalk(me, campId, id) {
        const camp = await this.at(me, campId);
        const r = await this.db.query('DELETE FROM band_talks WHERE id = $1 AND camp_id = $2 AND ($3 OR a_person::text = $4 OR b_person::text = $4)', [id, campId, camp.host_id === me, me]);
        if (!r.rowCount)
            throw new http_1.Refusal(404, 'That conversation is gone');
        await this.journal.tornOut(id);
        this.hub.send(campId, { type: 'untalk', id });
    }
    /** One of mine gets talking to someone else's, or to a classmate. Answers at once; the words come when they're written. */
    async talk(me, campId, raw) {
        const camp = await this.at(me, campId);
        const { present, a, b } = await this.pair(campId, raw.mine, raw.other);
        if (a.personId !== me)
            throw new http_1.Refusal(403, 'Only your own characters talk for you');
        const today = (await this.db.query(`SELECT COUNT(*)::int AS n FROM band_talks WHERE camp_id = $1 AND NOT alone AND created_at > NOW() - INTERVAL '1 day'`, [campId])).rows[0].n;
        if (today >= TALKS_A_DAY)
            throw new http_1.Refusal(429, 'They’ve talked themselves out for today: try again tomorrow');
        return this.begin(camp, present, a, b, false);
    }
    async begin(camp, present, a, b, alone) {
        if (!(await this.host.llm(camp.host_id)))
            throw new http_1.Refusal(400, 'The camp’s host hasn’t set up an LLM, so nobody can find the words');
        const now = Date.now();
        const keys = present.map((p) => p.key);
        const steers = this.hub.steers(camp.id);
        const where = (0, core_1.whereIs)(camp.seed, keys, a.key, now, steers.get(a.key));
        const spot = (0, core_1.spotAt)(where.x, where.y);
        // One at a time: the host's LLM is likely a machine at home.
        const row = (await this.db.query(`INSERT INTO band_talks (camp_id, a_person, a_member, a_name, b_person, b_member, b_name, alone, spot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT DO NOTHING
         RETURNING ${TALK_COLUMNS}`, [camp.id, a.personId, a.member.id, nameOf(a), b.personId, b.member.id, nameOf(b), alone, spot?.id ?? null])).rows[0];
        if (!row)
            throw new http_1.Refusal(409, 'Two others are talking: wait for them to finish');
        // They stay where they are until it's said (someone being walked is left to whoever is walking them).
        if (!alone)
            for (const p of [a, b]) {
                const s = steers.get(p.key);
                const at = (0, core_1.whereIs)(camp.seed, keys, p.key, now, s);
                if (!s || s.until !== null)
                    this.hub.steer(camp.id, p.key, { way: [(0, core_1.nearestStanding)(at.x, at.y)], at: now, until: now + WAIT_MS });
            }
        const talk = toTalk(row);
        this.hub.send(camp.id, { type: 'talk', talk });
        void this.write(camp, talk, a, b);
        return talk;
    }
    /** Writing in progress, for tests and shutdown. */
    writing = new Set();
    async settled() {
        await Promise.all(this.writing);
        await this.opinions.settled();
    }
    write(camp, talk, a, b) {
        const work = this.compose(camp, talk, a, b)
            .catch((err) => console.error('Band Camp: a conversation was lost:', err))
            .finally(() => this.writing.delete(work));
        this.writing.add(work);
        return work;
    }
    async compose(camp, talk, a, b) {
        let row;
        try {
            const llm = await this.host.llm(camp.host_id);
            if (!llm)
                throw new Error('No LLM is set up.');
            const [common, people, before] = await Promise.all([
                this.commonOf(a, b),
                (0, people_1.peopleById)(this.host, [a.personId, b.personId]),
                this.db.query(`SELECT ${TALK_COLUMNS} FROM band_talks
            WHERE camp_id = $1 AND status = 'done'
              AND ((a_person::text = $2 AND a_member = $3 AND b_person::text = $4 AND b_member = $5)
                OR (a_person::text = $4 AND a_member = $5 AND b_person::text = $2 AND b_member = $3))
            ORDER BY created_at DESC LIMIT 6`, [camp.id, a.personId, a.member.id, b.personId, b.member.id]),
            ]);
            // One after the other: either may need an LLM, likely the same one.
            const [ta, tb] = [await (0, tells_1.tellsOf)(this.host, a.personId, a.member.id, a.shares), await (0, tells_1.tellsOf)(this.host, b.personId, b.member.id, b.shares)];
            // What they played most, not what their playlist has drawn.
            const played = async (p) => ({ ...p.member, stats: (await (0, class_1.classOf)(this.host, p.personId)).played.get(p.member.id) ?? p.member.stats });
            const [ma, mb] = [await played(a), await played(b)];
            const speaker = (p, member, tells) => ({ person: (people.get(p.personId)?.name ?? 'someone').split(/\s+/)[0], member, story: p.shares.includes('story'), tells: tells.tells });
            const classmates = a.personId === b.personId;
            const message = (0, talk_1.talkMessage)(speaker(a, ma, ta), speaker(b, mb, tb), common, {
                classmates,
                flicker: classmates && (0, crypto_1.randomInt)(FLICKER_ONE_IN) === 0,
                spot: (0, core_1.spotById)(talk.spot ?? '')?.label ?? null,
                // (Not what was said by whoever they were before they were started over.)
                before: before.rows.filter((r) => [[r.a_person, r.a_member, r.a_name], [r.b_person, r.b_member, r.b_name]].every(([p, m, n]) => n === nameOf(p === a.personId && m === a.member.id ? a : b))).slice(0, 2).reverse().map((r) => ({ a: r.a_name, b: r.b_name, lines: r.lines })),
            });
            const veil = (0, veil_1.makeVeil)({ lives: [], notes: [], reals: [...ta.reals, ...tb.reals], music: [ma.stats, mb.stats], dates: false });
            let lines = [];
            let again = '';
            for (let i = 0; i < 2; i++) {
                lines = (0, talk_1.linesFromReply)(await (0, draft_1.askForJson)(llm, talk_1.TALK_SYSTEM, message + again, 8000, { what: 'a conversation', lacks: (r) => (Array.isArray(r.lines) && r.lines.length ? '' : 'no lines in it') }));
                // (Never which: it may be somebody else's LLM than the one that knows.)
                if (!veil.find(lines).length)
                    break;
                again = '\n\nONE MORE TIME\nYour last try named a real place, or an illness. Name none.';
            }
            lines = (0, talk_1.linesFromReply)({ lines: veil.strip(lines) });
            row = (await this.db.query(`UPDATE band_talks SET status = 'done', lines = $2::jsonb, told_at = NOW() WHERE id = $1 RETURNING ${TALK_COLUMNS}`, [talk.id, JSON.stringify(lines)])).rows[0];
        }
        catch (err) {
            console.error('Band Camp: a conversation wasn’t written:', err);
            // The host's LLM's own words about what went wrong stay in the log.
            row = (await this.db.query(`UPDATE band_talks SET status = 'failed', error = $2 WHERE id = $1 RETURNING ${TALK_COLUMNS}`, [talk.id, 'The words didn’t come this time.'])).rows[0];
        }
        // Taken down, or someone left, while it was being written.
        if (!row)
            return this.hub.send(camp.id, { type: 'untalk', id: talk.id });
        if (row.status === 'done')
            await this.journal.keep(camp, row, { a, b }).catch((err) => console.error('Band Camp: a conversation isn’t in the journals yet:', err));
        // Hold them until the last line has been up a while, then off they go.
        const until = Date.now() + (row.status === 'done' ? row.lines.length * core_1.LINE_MS + 2000 : 0);
        const steers = this.hub.steers(camp.id);
        for (const p of [a, b]) {
            const s = steers.get(p.key);
            if (s && s.until !== null && s.until > Date.now())
                this.hub.steer(camp.id, p.key, { ...s, until });
        }
        this.hub.send(camp.id, { type: 'talk', talk: toTalk(row) });
        if (row.status === 'done')
            this.opinions.afterTalk(camp, a.key, b.key, row.alone === true);
    }
    // --- by themselves ------------------------------------------------------------------------
    /** Characters standing together get talking now and then, at camps someone still looks in on. */
    async lookRound() {
        const camps = (await this.db.query(`SELECT c.id, c.host_id::text AS host_id, c.name, c.seed FROM band_camps c
          WHERE c.seen_at > NOW() - make_interval(days => $1)
            AND (SELECT COUNT(*) FROM band_talks t WHERE t.camp_id = c.id AND t.alone AND t.created_at > NOW() - INTERVAL '1 day') < $2
            AND NOT EXISTS (SELECT 1 FROM band_talks t WHERE t.camp_id = c.id AND t.alone AND t.created_at > NOW() - make_interval(hours => $3))`, [QUIET_AFTER_DAYS, ALONE_A_DAY, ALONE_APART_H])).rows;
        for (const camp of camps) {
            try {
                // While their class is being written, the LLM is busy for a long time: nobody starts anything of their own accord.
                if (await this.host.jobs.activeDraft(camp.host_id))
                    continue;
                const present = await this.present(camp.id);
                if (present.length < 2 || !(await this.host.llm(camp.host_id)))
                    continue;
                const pair = await this.standingTogether(camp, present);
                if (pair)
                    await this.begin(camp, present, ...pair, true);
            }
            catch (err) {
                if (!(err instanceof http_1.Refusal))
                    console.error('Band Camp: looking round a camp failed:', err);
            }
        }
    }
    /** Mostly two people's characters; now and then (or when there's only one person's here) two classmates. */
    async standingTogether(camp, present) {
        const by = new Map(present.map((p) => [p.key, p]));
        const groups = [...(0, core_1.gatherings)((0, core_1.everyoneAt)(camp.seed, [...by.keys()], Date.now(), this.hub.steers(camp.id))).values()];
        const all = groups.flatMap((keys) => keys.flatMap((x, i) => keys.slice(i + 1).map((y) => [by.get(x), by.get(y)])));
        const across = all.filter(([x, y]) => x.personId !== y.personId);
        const classmates = all.filter(([x, y]) => x.personId === y.personId);
        let pairs = classmates;
        if (new Set(present.map((p) => p.personId)).size > 1) {
            const day = (await this.db.query(`SELECT COUNT(*)::int AS n, (COUNT(*) FILTER (WHERE a_person = b_person))::int AS same FROM band_talks WHERE camp_id = $1 AND alone AND created_at > NOW() - INTERVAL '1 day'`, [camp.id])).rows[0];
            const theirTurn = (day.same + 1) * CLASSMATES_ONE_IN <= day.n + 1;
            pairs = theirTurn && classmates.length ? classmates : across;
        }
        if (!pairs.length)
            return null;
        const rows = (await this.db.query(`SELECT a_person::text AS ap, a_member AS am, b_person::text AS bp, b_member AS bm, COUNT(*)::int AS n FROM band_talks WHERE camp_id = $1 GROUP BY 1, 2, 3, 4`, [camp.id])).rows;
        const met = (x, y) => rows.reduce((s, r) => {
            const [p, q] = [(0, core_1.charKey)(r.ap, r.am), (0, core_1.charKey)(r.bp, r.bm)];
            return s + ((p === x.key && q === y.key) || (p === y.key && q === x.key) ? r.n : 0);
        }, 0);
        // Those who've talked least, first.
        const least = Math.min(...pairs.map(([x, y]) => met(x, y)));
        const fresh = pairs.filter(([x, y]) => met(x, y) === least);
        return fresh[(0, crypto_1.randomInt)(fresh.length)];
    }
    /** What was being written when the server stopped is written after all, if they're both still here. */
    async pickUp() {
        const rows = (await this.db.query(`SELECT ${TALK_COLUMNS.split(', ').map((c) => `t.${c}`).join(', ')}, t.camp_id, c.host_id::text AS host_id, c.name AS camp_name, c.seed
           FROM band_talks t JOIN band_camps c ON c.id = t.camp_id WHERE t.status = 'writing'`)).rows;
        for (const r of rows) {
            const camp = { id: r.camp_id, host_id: r.host_id, name: r.camp_name, seed: r.seed };
            const present = await this.present(camp.id);
            const a = present.find((p) => p.key === (0, core_1.charKey)(r.a_person, r.a_member));
            const b = present.find((p) => p.key === (0, core_1.charKey)(r.b_person, r.b_member));
            if (a && b)
                void this.write(camp, toTalk(r), a, b);
            else
                await this.db.query(`UPDATE band_talks SET status = 'failed', error = 'One of them had gone before the words came.' WHERE id = $1`, [r.id]);
        }
    }
    /** Look round every so often; returns how to stop. */
    start() {
        void this.pickUp().catch((err) => console.error('Band Camp: picking conversations up again failed:', err));
        const timer = setInterval(() => void this.lookRound().catch((err) => console.error('Band Camp: looking round failed:', err)), LOOK_ROUND_MS);
        timer.unref?.();
        return () => clearInterval(timer);
    }
}
exports.Camps = Camps;
const TALK_COLUMNS = `id, a_person::text AS a_person, a_member, a_name, b_person::text AS b_person, b_member, b_name, status, lines, alone, spot, error, created_at, told_at`;
const nameOf = (p) => p.member.character.name || 'A student with no name yet';
function toTalk(r) {
    return {
        id: r.id,
        a: { key: (0, core_1.charKey)(r.a_person, r.a_member), name: r.a_name },
        b: { key: (0, core_1.charKey)(r.b_person, r.b_member), name: r.b_name },
        status: r.status,
        lines: r.lines ?? [],
        alone: r.alone === true,
        spot: r.spot,
        at: new Date(r.created_at).toISOString(),
        told_at: r.told_at ? new Date(r.told_at).getTime() : null,
        error: r.error,
    };
}
/** What everyone at camp sees of a character. (Built up, like viewFor: a new field stays private until it's here.) */
function cardOf(p, me, open) {
    const { character: c, stats } = p.member;
    const mine = p.personId === me;
    return {
        key: p.key,
        person_id: p.personId,
        member_id: p.member.id,
        name: c.name,
        title: c.title,
        from: p.member.from,
        to: p.member.to,
        instrument: c.instrument,
        look: c.look,
        mood: (0, core_1.poseOf)(c.moods),
        songs: stats.top_songs.map(({ song_key, title, artists, album, preview, art_id }) => ({ song_key, title, artists, album, preview, art_id })),
        art_id: stats.top_albums.find((a) => a.art_id)?.art_id ?? stats.top_songs.find((t) => t.art_id)?.art_id ?? null,
        can_open: mine || open.has(p.personId),
        ...(mine ? { shares: p.shares } : {}),
    };
}
