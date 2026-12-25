"use strict";
/**
 * Band Class — classmates who are in the same room get talking, and the
 * journal of it. Where everyone is, is worked out just as their page does
 * (core/rounds.ts), by the clock on their person's own wall: so the browser
 * says which that is when the class is looked at. The words are written by
 * their person's own LLM, and are theirs alone unless they share them.
 *
 * The journal also keeps a copy of every conversation their characters have
 * at Band Camp (camp.ts), which is there when the camp no longer is. Torn out
 * at the camp, it's torn out here too; torn out here, only here.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.Journal = void 0;
exports.wallDate = wallDate;
exports.whereInZone = whereInZone;
const crypto_1 = require("crypto");
const core_1 = require("../core");
const class_1 = require("./class");
const draft_1 = require("./draft");
const http_1 = require("./http");
const people_1 = require("./people");
const talk_1 = require("./talk");
const tells_1 = require("./tells");
const veil_1 = require("./veil");
/** Conversations a class has by itself in a day, and how far apart; and those its person may ask for. */
const ALONE_A_DAY = 6;
const ALONE_APART_H = 1;
const ASKED_A_DAY = 24;
/** A class nobody has looked at for this long goes quiet. */
const QUIET_AFTER_DAYS = 3;
const LOOK_ROUND_MS = 15 * 60_000;
/** Nobody starts talking who's about to go (minutes). */
const ABOUT_TO_GO = 8;
/** One in about this many talks has one of them wonder where they know another from (as at camp). */
const FLICKER_ONE_IN = 8;
/** Entries at a time. */
const PAGE = 30;
/** All of what's shared, for a copy to take away. */
const ALL = 300;
/** How far back they remember, in conversations of their class. */
const LOOK_BACK = 60;
/** Just said: a page that's open may still show it (seconds). */
const JUST_NOW_S = 120;
/** All of it: it's their own LLM, and their own to read. (Trips would have to be disguised first.) */
const ALL_BUT_TRIPS = ['story', 'universe', 'essence', 'listening', 'media', 'activities'];
/** The time on a wall in `zone`, as a Date whose own hours say it. */
function wallDate(now, zone) {
    let parts;
    try {
        parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(now);
    }
    catch {
        return now;
    }
    const n = (type) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return new Date(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
}
const isZone = (zone) => {
    if (typeof zone !== 'string' || zone.length > 64)
        return false;
    try {
        return !!new Intl.DateTimeFormat('en-US', { timeZone: zone });
    }
    catch {
        return false;
    }
};
/** Where everyone in a class is, by the clock in `zone`. */
function whereInZone(members, now, zone) {
    const wall = wallDate(now, zone);
    const by = wall.getTime() - now.getTime();
    const movers = members.map((m) => {
        const { held } = m.character.rounds;
        return {
            id: m.id,
            home: m.character.scene.kit,
            rounds: { ...m.character.rounds, held: held && { ...held, at: held.at + by, until: held.until === null ? null : held.until + by } },
        };
    });
    return { where: (0, core_1.whereEveryoneIs)(movers, wall), wall };
}
const COLUMNS = `id, person_id::text AS person_id, talk_id, camp_id, camp_name, kit, place, speakers, scene, status, lines, alone, error, created_at, told_at`;
const nameOf = (m) => m.character.name || 'A student with no name yet';
function keptOf(m, own, person, name = nameOf(m)) {
    const { character: c, stats } = m;
    return {
        key: own ? (0, core_1.ownKey)(m.id) : (0, core_1.charKey)(person?.id ?? '', m.id),
        own,
        person_id: own ? '' : (person?.id ?? ''),
        person: own ? '' : (person?.name.trim().split(/\s+/)[0] ?? 'someone'),
        member_id: m.id,
        name,
        title: c.title,
        from: m.from,
        to: m.to,
        instrument: c.instrument,
        look: c.look,
        mood: (0, core_1.poseOf)(c.moods),
        art_id: stats.top_albums.find((a) => a.art_id)?.art_id ?? stats.top_songs.find((t) => t.art_id)?.art_id ?? null,
        // (Said by another name than they have now: by somebody they were.)
        since: name === nameOf(m) ? c.since : 'before',
    };
}
class Journal {
    host;
    constructor(host) {
        this.host = host;
    }
    get db() {
        return this.host.db;
    }
    /** Somebody's looking at their class, and this is the clock they go by. */
    async seen(me, zone) {
        await this.db.query(`INSERT INTO band_people (person_id, zone, seen_at) VALUES ($1, $2, NOW())
       ON CONFLICT (person_id) DO UPDATE SET zone = COALESCE(EXCLUDED.zone, band_people.zone), seen_at = NOW()`, [me, isZone(zone) ? zone : null]);
    }
    // --- reading it ------------------------------------------------------------------------
    async entries(ownerId, rows, me) {
        if (!rows.length)
            return [];
        const { members } = await (0, class_1.classOf)(this.host, ownerId);
        const others = [...new Set(rows.flatMap((r) => r.speakers.filter((s) => !s.own).map((s) => s.person_id)))];
        const open = me === ownerId ? await (0, people_1.mayVisit)(this.host, me, others) : new Set();
        return rows.map((r) => ({
            id: r.id,
            speakers: r.speakers.map(({ since, ...s }) => {
                const now = s.own ? members.find((m) => m.id === s.member_id) : null;
                const old = s.own && (!now || (now.character.since ?? null) !== (since ?? null));
                return { ...s, old, can_open: s.own ? !old : open.has(s.person_id) };
            }),
            lines: r.lines ?? [],
            status: r.status,
            error: r.error,
            alone: r.alone === true,
            where: r.kit ? { at: 'room', kit: r.kit, place: r.place ?? r.kit } : { at: 'camp', id: r.camp_id, name: r.camp_name ?? 'Band Camp', spot: (0, core_1.spotById)(r.place ?? '')?.id ?? null },
            when: new Date(r.created_at).toISOString(),
            told_at: r.told_at ? new Date(r.told_at).getTime() : null,
        }));
    }
    /**
     * A page of someone's journal, newest first. `shared`: only what they share
     * with others, which is what was said among their own: another person's
     * character is never theirs to show.
     */
    async page(me, ownerId, ask = {}) {
        const shared = ask.shared || me !== ownerId;
        if (me !== ownerId)
            await (0, people_1.visitable)(this.host, me, ownerId);
        if (shared && !(await (0, class_1.classOf)(this.host, ownerId)).state.open_journal)
            throw new http_1.Refusal(404, 'Their journal isn’t shared');
        const whose = shared ? `person_id = $1 AND status = 'done' AND NOT speakers @> '[{"own": false}]'` : `person_id = $1 AND (status <> 'failed' OR created_at > NOW() - INTERVAL '1 day')`;
        const text = (v) => (typeof v === 'string' && v && v.length <= 200 ? v : null);
        const before = text(ask.before) && !Number.isNaN(Date.parse(ask.before)) ? ask.before : null;
        const most = ask.all ? ALL : PAGE;
        const [rows, people, places] = await Promise.all([
            this.db.query(`SELECT ${COLUMNS} FROM band_journal
          WHERE ${whose} AND ($2::text IS NULL OR speakers @> jsonb_build_array(jsonb_build_object('key', $2::text)))
            AND ($3::text IS NULL OR COALESCE(kit, camp_id::text) = $3) AND ($4::timestamptz IS NULL OR created_at < $4)
          ORDER BY created_at DESC, id LIMIT ${most + 1}`, [ownerId, text(ask.who), text(ask.where), before]),
            this.db.query(`SELECT DISTINCT ON (s->>'key') s->>'key' AS key, s->>'name' AS name, (s->>'own')::boolean AS own
           FROM band_journal, jsonb_array_elements(speakers) s WHERE ${whose} ORDER BY s->>'key', created_at DESC`, [ownerId]),
            this.db.query(`SELECT DISTINCT ON (COALESCE(kit, camp_id::text)) COALESCE(kit, camp_id::text) AS id, kit, camp_name
           FROM band_journal WHERE ${whose} ORDER BY COALESCE(kit, camp_id::text), created_at DESC`, [ownerId]),
        ]);
        return {
            entries: await this.entries(ownerId, rows.rows.slice(0, most), me),
            more: rows.rows.length > most,
            people: people.rows.map((r) => ({ key: r.key, name: r.name, own: r.own === true })).sort((a, b) => Number(b.own) - Number(a.own) || a.name.localeCompare(b.name)),
            places: places.rows.map((r) => ({ id: r.id, kit: r.kit, name: r.kit ? '' : (r.camp_name ?? 'Band Camp') })),
        };
    }
    /** What's being said in one's rooms just now, or has just been. */
    async now(me) {
        const rows = (await this.db.query(`SELECT ${COLUMNS} FROM band_journal
          WHERE person_id = $1 AND kit IS NOT NULL
            AND (status = 'writing' OR (status = 'done' AND told_at > NOW() - make_interval(secs => $2)) OR (status = 'failed' AND NOT alone AND created_at > NOW() - INTERVAL '15 minutes'))
          ORDER BY created_at DESC LIMIT 5`, [me, JUST_NOW_S])).rows;
        return { entries: await this.entries(me, rows, me) };
    }
    async remove(me, id) {
        const r = await this.db.query('DELETE FROM band_journal WHERE id = $1 AND person_id = $2', [id, me]);
        if (!r.rowCount)
            throw new http_1.Refusal(404, 'That conversation is gone');
    }
    // --- what's said at a camp ----------------------------------------------------------------
    /** Keep a copy of what was said at a camp, for each person who had somebody in it. `row`: a done one, of band_talks. */
    async keep(camp, row, present) {
        const owners = [...new Set([row.a_person, row.b_person])];
        const people = await (0, people_1.peopleById)(this.host, owners);
        /** Them; or only their name, when they've left their class since. */
        const speaker = async (side, owner) => {
            const [personId, memberId, name] = [row[`${side}_person`], row[`${side}_member`], row[`${side}_name`]];
            const member = present[side]?.member ?? (await (0, class_1.classOf)(this.host, personId)).members.find((m) => m.id === memberId);
            const person = { id: personId, name: people.get(personId)?.name ?? 'someone' };
            const own = personId === owner;
            if (member)
                return keptOf(member, own, person, name);
            const { look, instrument } = (0, core_1.defaultCharacter)(memberId);
            return { key: own ? (0, core_1.ownKey)(memberId) : (0, core_1.charKey)(personId, memberId), own, person_id: own ? '' : personId, person: own ? '' : person.name.trim().split(/\s+/)[0], member_id: memberId, name, title: '', from: '', to: '', instrument, look, mood: 'calm', art_id: null, since: 'before' };
        };
        const lines = row.lines.map((l) => ({ by: l.by === 'a' ? 0 : 1, text: l.text }));
        for (const owner of owners) {
            await this.db.query(`INSERT INTO band_journal (person_id, talk_id, camp_id, camp_name, place, speakers, status, lines, alone, created_at, told_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'done', $7::jsonb, $8, $9, $10)
         ON CONFLICT (person_id, talk_id) DO NOTHING`, [owner, row.id, camp.id, camp.name, row.spot, JSON.stringify([await speaker('a', owner), await speaker('b', owner)]), JSON.stringify(lines), row.alone === true, row.created_at, row.told_at]);
        }
        await this.db.query('UPDATE band_talks SET kept = TRUE WHERE id = $1', [row.id]);
    }
    /** Those said before there was a journal, or as the server stopped. */
    async catchUp() {
        const rows = (await this.db.query(`SELECT t.id, t.camp_id, c.name AS camp_name, t.a_person::text AS a_person, t.a_member, t.a_name, t.b_person::text AS b_person, t.b_member, t.b_name, t.lines, t.alone, t.spot, t.created_at, t.told_at
           FROM band_talks t JOIN band_camps c ON c.id = t.camp_id WHERE t.status = 'done' AND NOT t.kept`)).rows;
        for (const r of rows)
            await this.keep({ id: r.camp_id, name: r.camp_name }, r, { a: null, b: null });
    }
    /** Torn out at the camp, for everyone. */
    async tornOut(talkId) {
        await this.db.query('DELETE FROM band_journal WHERE talk_id = $1', [talkId]);
    }
    // --- getting them talking --------------------------------------------------------------------
    /** Who's together in which room now: those with a name, in the order they came. */
    async together(me, zone) {
        const { members } = await (0, class_1.classOf)(this.host, me);
        const { where, wall } = whereInZone(members, new Date(Date.now()), zone);
        return [...new Set([...where.values()].map((w) => w.place))].flatMap((place) => {
            const there = (0, core_1.whoIsIn)(where, place).map((id) => members.find((m) => m.id === id)).filter((m) => m.character.name);
            return there.length > 1 ? [{ place, there, where, wall }] : [];
        });
    }
    /** Get everybody in a room talking. Answers at once; the words come when they're written. */
    async talk(me, raw) {
        const zone = isZone(raw.zone) ? raw.zone : 'UTC';
        if (await this.host.jobs.activeDraft(me))
            throw new http_1.Refusal(409, 'The class is being written: they’ll have more to say after that');
        const today = (await this.db.query(`SELECT COUNT(*)::int AS n FROM band_journal WHERE person_id = $1 AND kit IS NOT NULL AND NOT alone AND created_at > NOW() - INTERVAL '1 day'`, [me])).rows[0].n;
        if (today >= ASKED_A_DAY)
            throw new http_1.Refusal(429, 'They’ve talked themselves out for today: try again tomorrow');
        const room = (await this.together(me, zone)).find((r) => r.place === raw.place);
        if (!room)
            throw new http_1.Refusal(409, 'There aren’t two of them in there now');
        return this.begin(me, room, false);
    }
    async begin(me, { place, there, where, wall }, alone) {
        if (!(await this.host.llm(me)))
            throw new http_1.Refusal(400, 'Set up the LLM first.');
        const kit = where.get(there[0].id).kit;
        const scene = {
            kit,
            hour: wall.getHours(),
            home: (0, core_1.residentOf)(place),
            here: there.map((m) => {
                const w = where.get(m.id);
                return { id: m.id, how: w.how, why: w.why, host: w.host ?? null };
            }),
        };
        const row = (await this.db.query(`INSERT INTO band_journal (person_id, kit, place, speakers, scene, alone) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6)
         ON CONFLICT DO NOTHING RETURNING ${COLUMNS}`, [me, kit, place, JSON.stringify(there.map((m) => keptOf(m, true, null))), JSON.stringify(scene), alone])).rows[0];
        // One at a time: the LLM is likely a machine at home.
        if (!row)
            throw new http_1.Refusal(409, 'Some of them are talking: wait for them to finish');
        void this.write(row, there);
        return (await this.entries(me, [row], me))[0];
    }
    writing = new Set();
    /** Everything being written is (for tests and shutdown). */
    async settled() {
        await Promise.all(this.writing);
    }
    write(row, there) {
        const work = this.compose(row, there)
            .catch((err) => console.error('Band Class: a conversation was lost:', err))
            .finally(() => this.writing.delete(work));
        this.writing.add(work);
    }
    async compose(row, there) {
        const me = row.person_id;
        try {
            const llm = await this.host.llm(me);
            if (!llm)
                throw new Error('No LLM is set up.');
            const { spans, played } = await (0, class_1.classOf)(this.host, me);
            const speakers = [];
            for (const m of there)
                speakers.push({ person: '', member: { ...m, stats: played.get(m.id) ?? m.stats }, story: true, tells: (await (0, tells_1.tellsOf)(this.host, me, m.id, ALL_BUT_TRIPS)).tells });
            // What each two of them have both played.
            const common = [];
            for (let a = 0; a < there.length; a++)
                for (let b = a + 1; b < there.length; b++) {
                    const [ra, rb] = [there[a], there[b]].map((m) => spans.find((s) => s.id === m.id)?.range);
                    if (!ra || !rb)
                        continue;
                    common.push({ a, b, common: (0, core_1.commonGround)(there[a], there[b], await this.host.music.common({ personId: me, range: ra }, { personId: me, range: rb })) });
                }
            const message = (0, talk_1.roomTalkMessage)(speakers, common, row.scene, { flicker: (0, crypto_1.randomInt)(FLICKER_ONE_IN) === 0, ...(await this.memories(me, row.id, there)) });
            const kit = core_1.KITS.find((k) => k.id === row.kit);
            const veil = (0, veil_1.makeVeil)({ lives: [], notes: [], reals: kit?.category === 'cities' ? [kit.label] : [], music: speakers.map((s) => s.member.stats), dates: false });
            const tags = talk_1.TAGS.slice(0, there.length);
            let lines = [];
            let again = '';
            for (let i = 0; i < 2; i++) {
                lines = (0, talk_1.spokenIn)(await (0, draft_1.askForJson)(llm, talk_1.ROOM_TALK_SYSTEM, message + again, 8000, { what: 'a conversation', lacks: (r) => (Array.isArray(r.lines) && r.lines.length ? '' : 'no lines in it') }), tags);
                if (!veil.find(lines).length)
                    break;
                again = '\n\nONE MORE TIME\nYour last try named a real place, or an illness. Name none.';
            }
            lines = veil.strip(lines).filter((l) => l.text);
            if (new Set(lines.map((l) => l.by)).size < 2)
                throw new Error('Nothing was left of the conversation.');
            await this.db.query(`UPDATE band_journal SET status = 'done', lines = $2::jsonb, told_at = NOW() WHERE id = $1`, [row.id, JSON.stringify(lines)]);
        }
        catch (err) {
            console.error('Band Class: a conversation wasn’t written:', err);
            await this.db.query(`UPDATE band_journal SET status = 'failed', error = 'The words didn’t come this time.' WHERE id = $1`, [row.id]);
        }
    }
    /**
     * What they'd remember: the last two times two or more of them talked, here
     * or at a camp; and for each, what they last said to somebody else's
     * character. (Only their own words: what the other said was for that camp.)
     * Who they were before they were started over is somebody they never met.
     */
    async memories(me, now, there) {
        const rows = (await this.db.query(`SELECT kit, speakers, lines FROM band_journal WHERE person_id = $1 AND status = 'done' AND id <> $2 ORDER BY created_at DESC LIMIT ${LOOK_BACK}`, [me, now])).rows;
        const same = (s) => s.own && there.some((m) => m.id === s.member_id && (m.character.since ?? null) === (s.since ?? null));
        const before = rows
            .filter((r) => r.speakers.filter(same).length > 1 && r.speakers.every((s) => s.own && (same(s) || !there.some((m) => m.id === s.member_id))))
            .slice(0, 2)
            .reverse()
            .map((r) => ({ at: r.kit ? 'room' : 'camp', lines: r.lines.map((l) => ({ name: r.speakers[l.by]?.name ?? 'Somebody', text: l.text })) }));
        const lately = there.flatMap((m) => {
            const r = rows.find((x) => x.speakers.some((s) => !s.own) && x.speakers.some((s) => s.member_id === m.id && same(s)));
            const by = r?.speakers.findIndex((s) => s.own && s.member_id === m.id) ?? -1;
            return r ? [{ name: nameOf(m), lines: r.lines.filter((l) => l.by === by).slice(-4).map((l) => l.text) }] : [];
        });
        return { before, lately };
    }
    // --- by themselves ----------------------------------------------------------------------------
    /** Classmates who are in the same room get talking now and then, in classes someone still looks in on. */
    async lookRound() {
        const classes = (await this.db.query(`SELECT p.person_id::text AS id, p.zone FROM band_people p
          WHERE p.seen_at > NOW() - make_interval(days => $1)
            AND (SELECT COUNT(*) FROM band_journal j WHERE j.person_id = p.person_id AND j.kit IS NOT NULL AND j.alone AND j.created_at > NOW() - INTERVAL '1 day') < $2
            AND NOT EXISTS (SELECT 1 FROM band_journal j WHERE j.person_id = p.person_id AND j.kit IS NOT NULL AND j.created_at > NOW() - make_interval(hours => $3))`, [QUIET_AFTER_DAYS, ALONE_A_DAY, ALONE_APART_H])).rows;
        const active = await (0, people_1.peopleById)(this.host, classes.map((c) => c.id));
        for (const { id, zone } of classes) {
            if (!active.has(id))
                continue;
            try {
                // While the class is being written, the LLM is busy for a long time.
                if ((await this.host.jobs.activeDraft(id)) || !(await this.host.llm(id)))
                    continue;
                const rooms = (await this.together(id, zone ?? 'UTC')).filter((r) => r.there.every((m) => r.where.get(m.id).to - (0, core_1.wallMinutes)(r.wall) >= ABOUT_TO_GO));
                if (!rooms.length)
                    continue;
                // Those who've talked least, first.
                const said = (await this.db.query(`SELECT speakers FROM band_journal WHERE person_id = $1 AND kit IS NOT NULL ORDER BY created_at DESC LIMIT 200`, [id])).rows.map((r) => new Set(r.speakers.map((s) => s.member_id)));
                const met = rooms.map((r) => said.filter((s) => r.there.filter((m) => s.has(m.id)).length > 1).length);
                const least = rooms.filter((_, i) => met[i] === Math.min(...met));
                await this.begin(id, least[(0, crypto_1.randomInt)(least.length)], true);
            }
            catch (err) {
                if (!(err instanceof http_1.Refusal))
                    console.error('Band Class: looking round a class failed:', err);
            }
        }
    }
    /** What was being written when the server stopped is written after all, if they're all still in the class. */
    async pickUp() {
        for (const r of (await this.db.query(`SELECT ${COLUMNS} FROM band_journal WHERE status = 'writing'`)).rows) {
            const { members } = await (0, class_1.classOf)(this.host, r.person_id);
            const there = r.speakers.map((s) => members.find((m) => m.id === s.member_id));
            if (there.every((m) => !!m))
                this.write(r, there);
            else
                await this.db.query(`UPDATE band_journal SET status = 'failed', error = 'One of them had gone before the words came.' WHERE id = $1`, [r.id]);
        }
    }
    /** Look round every so often; returns how to stop. */
    start() {
        const say = (what) => (err) => console.error(`Band Class: ${what} failed:`, err);
        void this.catchUp().catch(say('bringing the journals up to date'));
        void this.pickUp().catch(say('picking conversations up again'));
        const timer = setInterval(() => void this.lookRound().catch(say('looking round the classes')), LOOK_ROUND_MS);
        timer.unref?.();
        return () => clearInterval(timer);
    }
    // --- in backups ---------------------------------------------------------------------------------
    async backup(personId) {
        return (await this.db.query(`SELECT talk_id, camp_id, camp_name, kit, place, speakers, lines, alone, created_at, told_at FROM band_journal WHERE person_id = $1 AND status = 'done' ORDER BY created_at`, [personId])).rows;
    }
    /** What isn't here yet, back again. */
    async restore(personId, raw, db = this.db) {
        if (!Array.isArray(raw))
            return;
        const uuid = (v) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
        const text = (v, max = 200) => (typeof v === 'string' && v ? v.slice(0, max) : null);
        const day = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
        for (const r of raw) {
            const speakers = (Array.isArray(r?.speakers) ? r.speakers : []).filter((s) => s && typeof s.key === 'string' && typeof s.name === 'string' && typeof s.member_id === 'string' && s.look && typeof s.look === 'object');
            const lines = (Array.isArray(r?.lines) ? r.lines : []).filter((l) => l && Number.isInteger(l.by) && l.by >= 0 && l.by < speakers.length && typeof l.text === 'string').map((l) => ({ by: l.by, text: l.text.slice(0, 1000) }));
            const [kit, camp, at] = [text(r?.kit, 60), uuid(r?.camp_id), day(r?.created_at)];
            if (speakers.length < 2 || !lines.length || !at || (!kit && !camp))
                continue;
            // (A backup's times are to the millisecond.)
            const there = await db.query(`SELECT 1 FROM band_journal WHERE person_id = $1 AND date_trunc('milliseconds', created_at) = $2 AND COALESCE(kit, camp_id::text) = $3`, [personId, at, kit ?? camp]);
            if (there.rows.length)
                continue;
            await db.query(`INSERT INTO band_journal (person_id, talk_id, camp_id, camp_name, kit, place, speakers, status, lines, alone, created_at, told_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'done', $8::jsonb, $9, $10, $11)
         ON CONFLICT DO NOTHING`, [personId, uuid(r.talk_id), kit ? null : camp, kit ? null : text(r.camp_name), kit, text(r.place), JSON.stringify(speakers), JSON.stringify(lines), r.alone === true, at, day(r.told_at)]);
        }
    }
}
exports.Journal = Journal;
