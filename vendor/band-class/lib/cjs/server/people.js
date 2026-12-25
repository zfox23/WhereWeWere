"use strict";
/**
 * Band Class — who may come into a classroom: invites (accepted by whoever
 * is invited, and only while the owner lets visitors in), the guestbook they
 * may sign, and the link that shows a class to anyone who has it.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.peopleById = void 0;
exports.findOther = findOther;
exports.peopleView = peopleView;
exports.setSharing = setSharing;
exports.invite = invite;
exports.answerInvite = answerInvite;
exports.endInvite = endInvite;
exports.mayVisit = mayVisit;
exports.visitable = visitable;
exports.visit = visit;
exports.notesIn = notesIn;
exports.leaveNote = leaveNote;
exports.removeNote = removeNote;
exports.setLink = setLink;
exports.dropLink = dropLink;
exports.linkOf = linkOf;
exports.openView = openView;
const crypto_1 = require("crypto");
const core_1 = require("../core");
const class_1 = require("./class");
const http_1 = require("./http");
const NOBODY = 'Nobody here by that name';
const peopleById = async (host, ids) => {
    const wanted = [...new Set(ids)];
    return new Map((wanted.length ? await host.people.byIds(wanted) : []).map((p) => [p.id, p]));
};
exports.peopleById = peopleById;
/** The person with this handle, who isn't `me`. */
async function findOther(host, me, handle) {
    const h = typeof handle === 'string' ? handle.trim() : '';
    if (!h)
        throw new http_1.Refusal(400, 'Type their username');
    const person = await host.people.byHandle(h);
    if (!person)
        throw new http_1.Refusal(404, `${NOBODY} (check the username with them)`);
    if (person.id === me)
        throw new http_1.Refusal(400, 'That’s you');
    return person;
}
async function rowOf(host, id) {
    const r = (await host.db.query('SELECT sharing, link_token, link_members, link_stories, link_notes FROM band_people WHERE person_id = $1', [id])).rows[0];
    return {
        sharing: r?.sharing === true,
        link: r?.link_token ? { token: r.link_token, members: r.link_members ?? [], stories: r.link_stories === true, notes: r.link_notes === true } : null,
    };
}
async function peopleView(host, me) {
    const [mine, rows] = await Promise.all([
        rowOf(host, me),
        host.db.query(`SELECT i.id, i.from_id::text AS from_id, i.to_id::text AS to_id, i.status, i.created_at, COALESCE(p.sharing, FALSE) AS sharing
         FROM band_invites i LEFT JOIN band_people p ON p.person_id = i.from_id
        WHERE i.from_id = $1 OR i.to_id = $1
        ORDER BY i.created_at`, [me]),
    ]);
    const people = await (0, exports.peopleById)(host, [me, ...rows.rows.flatMap((r) => [r.from_id, r.to_id])]);
    const invite = (r, other) => {
        const person = people.get(other);
        return person ? [{ id: r.id, person, status: r.status, at: new Date(r.created_at).toISOString(), open: r.status === 'accepted' && r.sharing === true }] : [];
    };
    const self = people.get(me);
    if (!self)
        throw new http_1.Refusal(403, 'This account isn’t active');
    return {
        me: self,
        sharing: mine.sharing,
        given: rows.rows.filter((r) => r.from_id === me).flatMap((r) => invite(r, r.to_id)),
        // One they turned down is gone, for them.
        received: rows.rows.filter((r) => r.to_id === me && r.status !== 'declined').flatMap((r) => invite(r, r.from_id)),
        link: mine.link,
    };
}
async function setSharing(host, me, on) {
    await host.db.query(`INSERT INTO band_people (person_id, sharing) VALUES ($1, $2)
     ON CONFLICT (person_id) DO UPDATE SET sharing = EXCLUDED.sharing`, [me, on]);
}
async function invite(host, me, handle) {
    const person = await findOther(host, me, handle);
    // Asking again after a no is allowed; one they've said yes to stays.
    await host.db.query(`INSERT INTO band_invites (from_id, to_id) VALUES ($1, $2)
     ON CONFLICT (from_id, to_id) DO UPDATE
       SET status = CASE WHEN band_invites.status = 'accepted' THEN 'accepted' ELSE 'pending' END`, [me, person.id]);
}
async function answerInvite(host, me, id, accept) {
    const r = await host.db.query(`UPDATE band_invites SET status = $3 WHERE id = $1 AND to_id = $2 AND status <> 'declined'`, [id, me, accept ? 'accepted' : 'declined']);
    if (!r.rowCount)
        throw new http_1.Refusal(404, 'That invite is gone');
}
/** Take an invite back, or stop visiting. */
async function endInvite(host, me, id) {
    const r = await host.db.query('DELETE FROM band_invites WHERE id = $1 AND (from_id = $2 OR to_id = $2)', [id, me]);
    if (!r.rowCount)
        throw new http_1.Refusal(404, 'That invite is gone');
}
/** Whose classrooms `me` may walk into now, among `owners`. */
async function mayVisit(host, me, owners) {
    if (!owners.length)
        return new Set();
    const r = await host.db.query(`SELECT i.from_id::text AS id FROM band_invites i JOIN band_people p ON p.person_id = i.from_id AND p.sharing
      WHERE i.to_id = $1 AND i.status = 'accepted' AND i.from_id::text = ANY($2::text[])`, [me, owners]);
    return new Set(r.rows.map((x) => x.id));
}
/** The owner of a classroom `me` may visit; refuses otherwise, without saying why. */
async function visitable(host, me, ownerId) {
    if ((await mayVisit(host, me, [ownerId])).has(ownerId)) {
        const owner = (await host.people.byIds([ownerId]))[0];
        if (owner)
            return owner;
    }
    throw new http_1.Refusal(404, 'That classroom isn’t open to you');
}
async function visit(host, me, ownerId) {
    return (0, class_1.viewFor)(host, ownerId, await visitable(host, me, ownerId), { access: 'visitor', stories: true });
}
// --- the guestbook -------------------------------------------------------------------
/** Notes one person may have in one class, and a class in all. */
const NOTES_EACH = 100;
const NOTES_SHOWN = 300;
async function mayRead(host, me, ownerId) {
    if (me !== ownerId)
        await visitable(host, me, ownerId);
}
async function notesIn(host, me, ownerId) {
    await mayRead(host, me, ownerId);
    const rows = (await host.db.query(`SELECT id, author_id::text AS author_id, member_id, body, created_at FROM band_notes WHERE owner_id = $1 ORDER BY created_at DESC LIMIT ${NOTES_SHOWN}`, [ownerId])).rows;
    const people = await (0, exports.peopleById)(host, rows.map((r) => r.author_id));
    return rows.flatMap((r) => {
        const author = people.get(r.author_id);
        return author ? [{ id: r.id, member_id: r.member_id, author, text: r.body, at: new Date(r.created_at).toISOString(), removable: me === ownerId || me === r.author_id }] : [];
    });
}
async function leaveNote(host, me, ownerId, raw) {
    await mayRead(host, me, ownerId);
    const text = (0, core_1.cleanText)(raw.text, core_1.MAX_NOTE, true);
    if (!text)
        throw new http_1.Refusal(400, 'Write something first');
    const member = raw.member_id ?? null;
    if (member !== null && !((0, core_1.isSegmentId)(member) && (await (0, class_1.classOf)(host, ownerId)).members.some((m) => m.id === member)))
        throw new http_1.Refusal(404, 'They’re not in this class');
    const { n } = (await host.db.query('SELECT COUNT(*)::int AS n FROM band_notes WHERE owner_id = $1 AND author_id = $2', [ownerId, me])).rows[0];
    if (n >= NOTES_EACH)
        throw new http_1.Refusal(400, 'The guestbook is full of your notes: take one down first');
    await host.db.query('INSERT INTO band_notes (owner_id, author_id, member_id, body) VALUES ($1, $2, $3, $4)', [ownerId, me, member, text]);
}
async function removeNote(host, me, ownerId, id) {
    const r = await host.db.query('DELETE FROM band_notes WHERE id = $1 AND owner_id = $2 AND (owner_id = $3 OR author_id = $3)', [id, ownerId, me]);
    if (!r.rowCount)
        throw new http_1.Refusal(404, 'That note is gone');
}
// --- the open link ---------------------------------------------------------------------
/** Make the link, or change what it shows. The address stays the same until it's switched off. */
async function setLink(host, me, raw) {
    const ids = new Set((await (0, class_1.classOf)(host, me)).members.map((m) => m.id));
    const members = (Array.isArray(raw.members) ? raw.members : []).filter((m) => typeof m === 'string' && ids.has(m));
    const r = await host.db.query(`INSERT INTO band_people (person_id, link_token, link_members, link_stories, link_notes) VALUES ($1, $2, $3::jsonb, $4, $5)
     ON CONFLICT (person_id) DO UPDATE
       SET link_token = COALESCE(band_people.link_token, EXCLUDED.link_token), link_members = EXCLUDED.link_members, link_stories = EXCLUDED.link_stories, link_notes = EXCLUDED.link_notes
     RETURNING link_token, link_members, link_stories, link_notes`, [me, (0, crypto_1.randomBytes)(18).toString('base64url'), JSON.stringify([...new Set(members)]), raw.stories === true, raw.notes === true]);
    const row = r.rows[0];
    return { token: row.link_token, members: row.link_members, stories: row.link_stories, notes: row.link_notes };
}
async function dropLink(host, me) {
    await host.db.query(`UPDATE band_people SET link_token = NULL, link_members = '[]'::jsonb, link_stories = FALSE, link_notes = FALSE WHERE person_id = $1`, [me]);
}
/** Whose class a link opens, and what of it. */
async function linkOf(host, token) {
    const gone = new http_1.Refusal(404, 'This link doesn’t open a classroom any more');
    if (!/^[\w-]{20,40}$/.test(token))
        throw gone;
    const r = (await host.db.query('SELECT person_id::text AS id, link_members, link_stories, link_notes FROM band_people WHERE link_token = $1', [token])).rows[0];
    const owner = r && (await host.people.byIds([r.id]))[0];
    if (!owner)
        throw gone;
    return { owner, link: { token, members: r.link_members ?? [], stories: r.link_stories === true, notes: r.link_notes === true } };
}
async function openView(host, token) {
    const { owner, link } = await linkOf(host, token);
    // Their first name at most: ids, usernames and full names stay inside.
    return (0, class_1.viewFor)(host, owner.id, { id: '', handle: '', name: owner.name.trim().split(/\s+/)[0] }, { access: 'link', stories: link.stories, notes: link.notes, members: link.members });
}
