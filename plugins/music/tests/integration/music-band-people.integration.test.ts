/** Band Class with other people: who gets in where, and what they can see there. */
import http from 'http';
import type { AddressInfo } from 'net';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../../server/src/services/publicFetch', async (actual) => ({
  ...(await actual<object>()),
  fetchPublic: vi.fn(async () => ({ contentType: 'application/json', body: Buffer.from('{"results":[]}') })),
}));
const llm = vi.hoisted(() => ({ owners: new Set<string>(), replies: [] as string[], prompts: [] as string[] }));
vi.mock('../../../../server/src/services/llmClient', async (actual) => ({
  ...(await actual<object>()),
  getLlmSettings: vi.fn(async (id: string) =>
    llm.owners.has(id) ? { api_url: `http://${id}.invalid`, model: 'm', reasoning_level: 'none', context_window: 32000, image_support: false } : null,
  ),
  callLlm: vi.fn(async (_l: unknown, _system: string, user: string) => {
    llm.prompts.push(user);
    return llm.replies.shift() ?? '{}';
  }),
}));

import app from '../../../../server/src/index';
import { query } from '../../../../server/src/db';
import { DEFAULT_USER_ID, resetIntegrationDatabase, setupIntegrationDatabase, teardownIntegrationDatabase } from '../../../../server/tests/helpers/testDb';
import { createTestUser, DEFAULT_SESSION_COOKIE, type TestUser } from '../../../../server/tests/helpers/auth';
import { band, forgetBand } from '../../services/bandHost';

const B = '/api/v1/music/band';
const OPEN = '/api/v1/music/band-open';

async function plays(userId: string, from: number, months: number, artist: string, title: string, n = 6) {
  for (let m = 0; m < months; m++) for (let i = 0; i < n; i++) {
    await query(`INSERT INTO music_scrobbles (user_id, played_at, title, artists, timezone, listened_for) VALUES ($1, $2, $3, $4, 'UTC', 180)`, [userId, new Date(Date.UTC(2020, from + m, 10, 12, i)).toISOString(), title, [artist]]);
  }
}

let zach: string;
let liv: TestUser;
let sam: TestUser;
/** A request as someone. */
const as = (who: TestUser | null) => {
  const cookie = who?.cookie ?? DEFAULT_SESSION_COOKIE;
  return {
    get: (p: string) => request(app).get(p).set('Cookie', cookie),
    post: (p: string, b: object = {}) => request(app).post(p).set('Cookie', cookie).send(b),
    put: (p: string, b: object = {}) => request(app).put(p).set('Cookie', cookie).send(b),
    patch: (p: string, b: object = {}) => request(app).patch(p).set('Cookie', cookie).send(b),
    del: (p: string) => request(app).delete(p).set('Cookie', cookie),
  };
};
const ME = null;
const ids = async (who: TestUser | null) => (await as(who).get(B)).body.members.map((m: any) => m.id) as string[];

/** Zach lets Liv visit. */
async function letIn(owner: TestUser | null, guest: TestUser) {
  await as(owner).put(`${B}/people/sharing`, { on: true });
  await as(owner).post(`${B}/people/invites`, { username: guest.username });
  const { received } = (await as(guest).get(`${B}/people`)).body;
  await as(guest).post(`${B}/people/invites/${received[0].id}/answer`, { accept: true });
}

describe('music: band class with other people', () => {
  beforeAll(setupIntegrationDatabase);
  beforeEach(async () => {
    await band.camps.settled();
    await band.journal.settled();
    await resetIntegrationDatabase();
    zach = DEFAULT_USER_ID;
    liv = await createTestUser('liv');
    sam = await createTestUser('sam');
    for (const id of [zach, liv.id, sam.id]) forgetBand(id);
    llm.owners = new Set([zach]);
    llm.replies = [];
    llm.prompts = [];
    await plays(zach, 0, 6, 'Folk Duo', 'River Song');
    await plays(zach, 6, 6, 'Synth Club', 'Neon Hour');
    await plays(liv.id, 3, 6, 'Synth Club', 'Neon Hour', 4);
  });
  afterAll(async () => {
    await band.camps.settled();
    await teardownIntegrationDatabase();
  });

  describe('visiting', () => {
    it('opens a classroom only once it’s switched on, invited and accepted; and shuts it again', async () => {
      const visit = `${B}/visit/${zach}`;
      expect((await as(liv).get(visit)).status).toBe(404);
      await as(ME).post(`${B}/people/invites`, { username: 'LIV' }).expect(200);
      expect((await as(liv).get(visit)).status).toBe(404);
      const { received } = (await as(liv).get(`${B}/people`)).body;
      expect(received).toMatchObject([{ status: 'pending', open: false, person: { id: zach } }]);
      // Only she can answer.
      await as(sam).post(`${B}/people/invites/${received[0].id}/answer`, { accept: true }).expect(404);
      await as(ME).post(`${B}/people/invites/${received[0].id}/answer`, { accept: true }).expect(404);
      await as(liv).post(`${B}/people/invites/${received[0].id}/answer`, { accept: true }).expect(200);
      expect((await as(liv).get(visit)).status).toBe(404); // not switched on
      await as(ME).put(`${B}/people/sharing`, { on: true }).expect(200);
      expect((await as(liv).get(visit)).status).toBe(200);
      // One way, and hers alone.
      expect((await as(ME).get(`${B}/visit/${liv.id}`)).status).toBe(404);
      expect((await as(sam).get(visit)).status).toBe(404);
      await as(ME).put(`${B}/people/sharing`, { on: false }).expect(200);
      expect((await as(liv).get(visit)).status).toBe(404);
      await as(ME).put(`${B}/people/sharing`, { on: true });
      await as(ME).del(`${B}/people/invites/${received[0].id}`).expect(200);
      expect((await as(liv).get(visit)).status).toBe(404);
    });

    it('never sends what’s the owner’s alone, and changes nothing', async () => {
      const [first] = await ids(ME);
      await as(ME).patch(`${B}/characters/${first}`, { name: 'Wren Hollis', note: 'PRIVATE NOTE', sections: { who: 'Hums.' } }).expect(200);
      await letIn(ME, liv);
      const res = await as(liv).get(`${B}/visit/${zach}`);
      expect(res.body.access).toBe('visitor');
      expect(res.body.members[0].character).toMatchObject({ name: 'Wren Hollis', note: '', sections: { who: 'Hums.' } });
      expect(JSON.stringify(res.body)).not.toContain('PRIVATE NOTE');
      // Editing always means one's own class.
      await as(liv).patch(`${B}/characters/${first}`, { name: 'Mine now' });
      expect((await as(ME).get(B)).body.members[0].character.name).toBe('Wren Hollis');
    });

    it('lets visitors read the notes and the data once their owner says so, but never a link', async () => {
      const [first] = await ids(ME);
      await as(ME).patch(`${B}/characters/${first}`, { note: 'MY-NOTE', data: '- MY-DATA' });
      await letIn(ME, liv);
      const seen = async () => JSON.stringify((await as(liv).get(`${B}/visit/${zach}`)).body);
      expect(await seen()).not.toMatch(/MY-NOTE|MY-DATA|Longest day/);
      await as(ME).patch(B, { open_notes: true });
      expect(await seen()).toMatch(/MY-NOTE/);
      expect(await seen()).toMatch(/MY-DATA/);
      const { token } = (await as(ME).put(`${B}/people/link`, { members: [first], stories: true })).body;
      expect(JSON.stringify((await request(app).get(`${OPEN}/${token}`)).body)).not.toMatch(/MY-NOTE|MY-DATA|Longest day/);
    });

    it('plays only songs that are in the class', async () => {
      await letIn(ME, liv);
      const key = (await as(ME).get(B)).body.members[0].stats.top_songs[0].song_key;
      await query(`INSERT INTO music_scrobbles (user_id, played_at, title, artists, timezone) VALUES ($1, '2020-01-11T12:00:00Z', 'x', '{"y"}', 'UTC')`, [sam.id]);
      const at = (who: TestUser | null, k: string) => as(who).get(`${B}/visit/${zach}/preview?${new URLSearchParams({ song_key: k })}`);
      expect((await at(liv, 'not in it')).status).toBe(404);
      // (In the class, but there's no preview for it.)
      expect((await at(liv, key)).status).toBe(404);
      expect((await at(sam, key)).status).toBe(404);
      expect((await as(liv).get(`${B}/visit/${zach}/preview`)).status).toBe(400);
    });

    it('stops with a disabled account', async () => {
      await letIn(ME, liv);
      await query('UPDATE users SET disabled_at = NOW() WHERE id = $1', [zach]);
      expect((await as(liv).get(`${B}/visit/${zach}`)).status).toBe(404);
      expect((await as(liv).get(`${B}/people`)).body.received).toEqual([]);
    });

    it('says who can’t be invited, and lets a no be asked again', async () => {
      expect((await as(ME).post(`${B}/people/invites`, { username: 'nobody' })).status).toBe(404);
      expect((await as(liv).post(`${B}/people/invites`, { username: 'liv' })).body.error).toBe('That’s you');
      await as(ME).post(`${B}/people/invites`, { username: 'liv' });
      const { id } = (await as(liv).get(`${B}/people`)).body.received[0];
      await as(liv).post(`${B}/people/invites/${id}/answer`, { accept: false }).expect(200);
      expect((await as(liv).get(`${B}/people`)).body.received).toEqual([]);
      await as(ME).post(`${B}/people/invites`, { username: 'liv' });
      expect((await as(liv).get(`${B}/people`)).body.received).toMatchObject([{ status: 'pending' }]);
    });
  });

  it('keeps a guestbook: visitors sign it, and only they and its owner take a note down', async () => {
    const [first] = await ids(ME);
    expect((await as(liv).post(`${B}/notes/${zach}`, { text: 'hi' })).status).toBe(404);
    await letIn(ME, liv);
    await letIn(ME, sam);
    expect((await as(liv).post(`${B}/notes/${zach}`, { text: '  ' })).status).toBe(400);
    expect((await as(liv).post(`${B}/notes/${zach}`, { text: 'hi', member_id: 'e-1999-01' })).status).toBe(404);
    const notes = (await as(liv).post(`${B}/notes/${zach}`, { text: 'Loved this one', member_id: first })).body;
    expect(notes).toMatchObject([{ member_id: first, text: 'Loved this one', removable: true, author: { name: 'liv' } }]);
    expect((await as(sam).get(`${B}/notes/${zach}`)).body[0].removable).toBe(false);
    await as(sam).del(`${B}/notes/${zach}/${notes[0].id}`).expect(404);
    expect((await as(ME).del(`${B}/notes/${zach}/${notes[0].id}`)).body).toEqual([]);
  });

  describe('the open link', () => {
    const open = (path: string) => request(app).get(`${OPEN}${path}`).unset('Cookie');

    it('shows anyone the students chosen, and stops when it’s switched off', async () => {
      const [first, second] = await ids(ME);
      await as(ME).patch(`${B}/characters/${second}`, { name: 'Otis Vane', sections: { who: 'STORY' } });
      const { token } = (await as(ME).put(`${B}/people/link`, { members: [second, 'e-1999-01'], stories: false })).body;
      const res = await open(`/${token}`);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ access: 'link', others: 1, stories: false });
      expect(res.body.members.map((m: any) => m.id)).toEqual([second]);
      expect(JSON.stringify(res.body)).not.toContain('STORY');
      // Nothing that says whose account it is.
      expect(JSON.stringify(res.body)).not.toContain(zach);
      const songOf = async (id: string) => (await as(ME).get(B)).body.members.find((m: any) => m.id === id).stats.top_songs[0].song_key;
      expect((await open(`/${token}/preview?${new URLSearchParams({ song_key: await songOf(first) })}`)).status).toBe(404);

      // The same address after a change; another once it's been off.
      expect((await as(ME).put(`${B}/people/link`, { members: [second], stories: true })).body.token).toBe(token);
      expect((await open(`/${token}`)).body.members[0].character.sections.who).toBe('STORY');
      // Margin notes, too, only once they're ticked; and the introduction, for the students shown.
      await as(ME).patch(`${B}/characters/${second}`, { note: 'MARGIN' });
      await as(ME).patch(`${B}/intro`, { lines: { hello: 'HELLO' }, puzzles: { [first]: 'PUZZLE-1', [second]: 'PUZZLE-2' } });
      const before = JSON.stringify((await open(`/${token}`)).body);
      expect(before).toMatch(/HELLO/);
      expect(before).toMatch(/PUZZLE-2/);
      expect(before).not.toMatch(/MARGIN|PUZZLE-1/);
      expect((await as(ME).put(`${B}/people/link`, { members: [second], stories: true, notes: true })).body).toMatchObject({ token, notes: true });
      expect((await open(`/${token}`)).body.members[0].character.note).toBe('MARGIN');
      await as(ME).del(`${B}/people/link`).expect(204);
      expect((await open(`/${token}`)).status).toBe(404);
      expect((await as(ME).put(`${B}/people/link`, { members: [second] })).body.token).not.toBe(token);
    });

    it('is the only thing open to someone who isn’t signed in', async () => {
      for (const p of ['', '/people', `/visit/${zach}`, '/camps', `/notes/${zach}`]) expect((await request(app).get(`${B}${p}`).unset('Cookie')).status, p).toBe(401);
      expect((await open('/not-a-real-token-at-all')).status).toBe(404);
    });
  });

  describe('Band Camp', () => {
    /** A camp of Zach's with Liv at it; each has brought everyone they have. */
    async function camp(story = { zach: true, liv: false }) {
      const { id } = (await as(ME).post(`${B}/camps`, { name: 'Lakeside' }).expect(201)).body;
      await as(ME).post(`${B}/camps/${id}/people`, { username: 'liv' }).expect(204);
      await as(liv).post(`${B}/camps/${id}/answer`, { accept: true }).expect(204);
      const mine = (await ids(ME)).slice(0, 2);
      const hers = (await ids(liv)).slice(0, 1);
      await as(ME).put(`${B}/camps/${id}/characters`, { characters: mine.map((m) => ({ member_id: m, shares: story.zach ? ['story'] : [] })) }).expect(204);
      await as(liv).put(`${B}/camps/${id}/characters`, { characters: hers.map((m) => ({ member_id: m, shares: story.liv ? ['story'] : [] })) }).expect(204);
      return { id, at: `${B}/camps/${id}`, mine: mine.map((m) => `${zach}:${m}`), hers: hers.map((m) => `${liv.id}:${m}`) };
    }
    const conversation = JSON.stringify({ lines: [{ by: 'a', text: 'You again.' }, { by: 'b', text: 'Me again.' }] });

    it('is for those invited who’ve joined; its host runs it', async () => {
      const { id } = (await as(ME).post(`${B}/camps`, { name: 'Lakeside' })).body;
      const at = `${B}/camps/${id}`;
      await as(ME).post(`${at}/people`, { username: 'liv' });
      expect((await as(liv).get(`${B}/camps`)).body).toMatchObject([{ id, status: 'invited', mine: false }]);
      for (const p of ['', '/talks', '/live']) expect((await as(liv).get(`${at}${p}`)).status, p).toBe(404);
      await as(liv).post(`${at}/answer`, { accept: true });
      expect((await as(liv).get(at)).body.people).toHaveLength(2);
      expect((await as(sam).get(at)).status).toBe(404);
      expect((await as(sam).post(`${at}/answer`, { accept: true })).status).toBe(404);
      expect((await as(liv).post(`${at}/people`, { username: 'sam' })).status).toBe(403);
      expect((await as(liv).del(at)).status).toBe(403);
      expect((await as(liv).del(`${at}/people/${zach}`)).status).toBe(403);
      expect((await as(ME).del(`${at}/people/${zach}`)).status).toBe(400);
      await as(ME).del(at).expect(204);
      expect((await as(liv).get(`${B}/camps`)).body).toEqual([]);
    });

    it('shows a card for each character, and opens pages only with a classroom invite', async () => {
      const c = await camp();
      await as(ME).patch(`${B}/characters/${c.mine[0].split(':')[1]}`, { name: 'Wren', note: 'PRIVATE', moods: [['homesick', 5]], sections: { who: 'STORY' } });
      const view = (await as(liv).get(c.at)).body;
      const wren = view.characters.find((x: any) => x.key === c.mine[0]);
      expect(wren).toMatchObject({ name: 'Wren', mood: 'low', can_open: false });
      expect(wren).not.toHaveProperty('shares');
      expect(view.characters.find((x: any) => x.key === c.hers[0])).toMatchObject({ can_open: true, shares: [] });
      expect(JSON.stringify(view)).not.toMatch(/PRIVATE|STORY|homesick/);
      await letIn(ME, liv);
      expect((await as(liv).get(c.at)).body.characters.find((x: any) => x.key === c.mine[0]).can_open).toBe(true);
    });

    it('takes at most five, only one’s own', async () => {
      const c = await camp();
      const mine = c.mine[0].split(':')[1];
      await as(liv).put(`${c.at}/characters`, { characters: [{ member_id: 'e-1999-01' }, { member_id: mine }] }).expect(204);
      const hers = (await as(liv).get(c.at)).body.characters.filter((x: any) => x.person_id === liv.id);
      expect(hers.every((x: any) => c.hers.includes(x.key) || x.member_id === mine)).toBe(true);
      expect(hers.find((x: any) => x.member_id === 'e-1999-01')).toBeUndefined();
    });

    it('finds what two characters have in common, and when', async () => {
      const c = await camp();
      const synth = c.mine[1];
      const res = await as(liv).get(`${c.at}/common?${new URLSearchParams({ a: c.hers[0], b: synth })}`);
      expect(res.status).toBe(200);
      expect(res.body.artists).toEqual([{ name: 'Synth Club', a: 24, b: 36, a_first: '2020-04', b_first: '2020-07' }]);
      expect(res.body.songs).toMatchObject([{ name: 'Neon Hour', artist: 'Synth Club' }]);
      expect(res.body.overlap).toBeGreaterThan(0);
      // Two of somebody else's: not hers to ask.
      expect((await as(liv).get(`${c.at}/common?${new URLSearchParams({ a: c.mine[0], b: synth })}`)).status).toBe(403);
      expect((await as(sam).get(`${c.at}/common?${new URLSearchParams({ a: c.hers[0], b: synth })}`)).status).toBe(404);
    });

    it('walks only one’s own', async () => {
      const c = await camp();
      const steer = (await as(ME).post(`${c.at}/walk`, { member_id: c.mine[0].split(':')[1], x: 700, y: 90 })).body;
      expect(steer.until).toBeNull();
      expect(steer.way.at(-1)[1]).toBeGreaterThan(190); // the shore, not the lake
      expect((await as(liv).post(`${c.at}/walk`, { member_id: 'e-1999-01', x: 1, y: 1 })).status).toBe(404);
      expect((await as(ME).post(`${c.at}/walk`, { member_id: c.mine[0].split(':')[1], x: 'over there' })).status).toBe(400);
    });

    it('has the host’s LLM write a conversation, told only the stories it may use', async () => {
      const c = await camp({ zach: true, liv: false });
      await as(ME).patch(`${B}/characters/${c.mine[0].split(':')[1]}`, { name: 'Wren', note: 'PRIVATE', sections: { who: 'ZACH-STORY' } });
      await as(liv).patch(`${B}/characters/${c.hers[0].split(':')[1]}`, { name: 'Otis', note: 'PRIVATE', sections: { who: 'LIV-STORY' } });
      llm.replies = [conversation];
      const t = await as(liv).post(`${c.at}/talks`, { mine: c.hers[0], other: c.mine[0] });
      expect(t.body).toMatchObject({ status: 'writing', a: { name: 'Otis' }, b: { name: 'Wren' }, alone: false });
      await band.camps.settled();
      expect((await as(ME).get(`${c.at}/talks`)).body).toMatchObject([{ status: 'done', lines: [{ by: 'a', text: 'You again.' }, { by: 'b', text: 'Me again.' }], removable: true }]);
      expect(llm.prompts[0]).toContain('ZACH-STORY');
      expect(llm.prompts[0]).not.toMatch(/LIV-STORY|PRIVATE/);
      // The next carries on from it.
      llm.replies = [conversation];
      await as(ME).post(`${c.at}/talks`, { mine: c.mine[0], other: c.hers[0] }).expect(200);
      await band.camps.settled();
      expect(llm.prompts[1]).toContain('Otis: You again.');
    });

    it('lets classmates talk about their lives, as each other’s classmates', async () => {
      const c = await camp();
      await as(ME).patch(`${B}/characters/${c.mine[0].split(':')[1]}`, { name: 'Wren', sections: { who: 'WREN-STORY' } });
      llm.replies = [conversation];
      await as(ME).post(`${c.at}/talks`, { mine: c.mine[0], other: c.mine[1] }).expect(200);
      await band.camps.settled();
      expect((await as(liv).get(`${c.at}/talks`)).body).toMatchObject([{ status: 'done', a: { key: c.mine[0] }, b: { key: c.mine[1] } }]);
      expect(llm.prompts[0]).toContain('They’re CLASSMATES');
      expect(llm.prompts[0]).toContain('WREN-STORY');
      // Alone at camp, they get talking by themselves.
      await query('DELETE FROM band_talks');
      await as(liv).del(`${c.at}/people/${liv.id}`).expect(204);
      llm.replies = Array(4).fill(conversation);
      const spy = vi.spyOn(Date, 'now');
      const real = Date.now();
      for (let i = 0; i < 40; i++) {
        spy.mockReturnValue(real + i * 200_000);
        await band.camps.lookRound();
        if ((await query('SELECT 1 FROM band_talks')).rowCount) break;
      }
      spy.mockRestore();
      await band.camps.settled();
      expect((await as(ME).get(`${c.at}/talks`)).body).toMatchObject([{ alone: true, status: 'done' }]);
    });

    it('has one’s own LLM disguise a trip, and never tells the host’s where it was', async () => {
      const c = await camp({ zach: false, liv: false });
      llm.owners.add(liv.id);
      const at = (n: number) => new Date(Date.UTC(2020, 4, n, 12)).toISOString();
      const venue = async (name: string, city: string, lat: number) =>
        (await query(`INSERT INTO venues (name, city, country, latitude, longitude) VALUES ($1, $2, 'Freedonia', $3, 10) RETURNING id`, [name, city, lat])).rows[0].id;
      const [home, away] = [await venue('Corner Shop', 'Sampleville', 10), await venue('Example Crater', 'Port Sample', 30)];
      for (const [v, days] of [[home, [1, 2, 3, 4, 5]], [away, [10, 11, 12]]] as const)
        for (const d of days) await query(`INSERT INTO checkins (user_id, venue_id, checked_in_at, checkin_timezone) VALUES ($1, $2, $3, 'UTC')`, [liv.id, v, at(d)]);
      const member = c.hers[0].split(':')[1];
      await as(liv).put(`${c.at}/characters`, { characters: [{ member_id: member, shares: ['travels', 'nonsense'] }] }).expect(204);
      expect((await as(liv).get(c.at)).body.characters.find((x: any) => x.key === c.hers[0]).shares).toEqual(['travels']);
      llm.replies = [JSON.stringify({ places: [{ real: ['Port Sample'], tale: 'An island that glows at night.' }] }), conversation];
      await as(ME).post(`${c.at}/talks`, { mine: c.mine[0], other: c.hers[0] }).expect(200);
      await band.camps.settled();
      expect(llm.prompts).toHaveLength(2);
      expect(llm.prompts[0]).toContain('Port Sample');
      expect(llm.prompts[1]).toContain('An island that glows at night.');
      expect(llm.prompts[1]).not.toMatch(/Port Sample|Sampleville|Freedonia|Crater/);
      // Kept for the next one; a line that names it anyway is asked for again, then cut.
      const slip = JSON.stringify({ lines: [{ by: 'a', text: 'You again.' }, { by: 'b', text: 'Me again.' }, { by: 'a', text: 'Was it Port Sample?' }] });
      llm.replies = [slip, slip];
      await as(ME).post(`${c.at}/talks`, { mine: c.mine[0], other: c.hers[0] }).expect(200);
      await band.camps.settled();
      expect(llm.prompts).toHaveLength(4);
      expect((await as(ME).get(`${c.at}/talks`)).body[0].lines).toHaveLength(2);
      // Unticked, it's forgotten.
      await as(liv).put(`${c.at}/characters`, { characters: [{ member_id: member, shares: [] }] }).expect(204);
      expect((await query('SELECT 1 FROM band_disguises')).rowCount).toBe(0);
    });

    it('keeps to one conversation at a time, one’s own characters, and a host with an LLM', async () => {
      const c = await camp();
      expect((await as(liv).post(`${c.at}/talks`, { mine: c.mine[0], other: c.hers[0] })).status).toBe(403);
      await query(`INSERT INTO band_talks (camp_id, a_person, a_member, a_name, b_person, b_member, b_name) VALUES ($1, $2, 'x', 'x', $3, 'y', 'y')`, [c.id, zach, liv.id]);
      expect((await as(liv).post(`${c.at}/talks`, { mine: c.hers[0], other: c.mine[0] })).status).toBe(409);
      await query('DELETE FROM band_talks');
      llm.replies = ['nonsense', 'more nonsense'];
      await as(liv).post(`${c.at}/talks`, { mine: c.hers[0], other: c.mine[0] }).expect(200);
      await band.camps.settled();
      expect((await as(liv).get(`${c.at}/talks`)).body[0]).toMatchObject({ status: 'failed', error: 'The words didn’t come this time.' });
      llm.owners.clear();
      expect((await as(liv).post(`${c.at}/talks`, { mine: c.hers[0], other: c.mine[0] })).status).toBe(400);
    });

    it('lets characters standing together talk by themselves, a few times a day', async () => {
      const c = await camp();
      llm.replies = Array(4).fill(conversation);
      const spy = vi.spyOn(Date, 'now');
      const real = Date.now();
      // Until two of theirs are at the same spot.
      for (let i = 0; i < 40; i++) {
        spy.mockReturnValue(real + i * 200_000);
        await band.camps.lookRound();
        if ((await query('SELECT 1 FROM band_talks')).rowCount) break;
      }
      spy.mockRestore();
      await band.camps.settled();
      expect((await as(ME).get(`${c.at}/talks`)).body).toMatchObject([{ alone: true, status: 'done' }]);
      await band.camps.lookRound(); // too soon for another
      expect((await query('SELECT 1 FROM band_talks')).rowCount).toBe(1);
      await query(`UPDATE band_camps SET seen_at = NOW() - INTERVAL '10 days'`);
      await query('DELETE FROM band_talks');
      await band.camps.lookRound(); // nobody's looking any more
      expect((await query('SELECT 1 FROM band_talks')).rowCount).toBe(0);
    });

    it('writes a conversation after all when the server stopped partway through it', async () => {
      const c = await camp();
      llm.replies = [conversation];
      await as(liv).post(`${c.at}/talks`, { mine: c.hers[0], other: c.mine[0] });
      await band.camps.settled();
      await query(`UPDATE band_talks SET status = 'writing', lines = '[]'::jsonb, told_at = NULL`);
      llm.replies = [conversation];
      await band.camps.pickUp();
      await band.camps.settled();
      expect((await as(ME).get(`${c.at}/talks`)).body).toMatchObject([{ status: 'done', lines: [{ text: 'You again.' }, { text: 'Me again.' }] }]);
      // One of them has left the class since: it's said so, not left hanging.
      await query(`UPDATE band_talks SET status = 'writing', a_member = 'e-gone'`);
      await band.camps.pickUp();
      expect((await as(ME).get(`${c.at}/talks`)).body).toMatchObject([{ status: 'failed' }]);
    });

    it('leaves them quiet while the host’s class is being written', async () => {
      await camp();
      llm.replies = Array(4).fill(conversation);
      await query(`INSERT INTO jobs (user_id, type, status) VALUES ($1, 'music-band-draft', 'running')`, [zach]);
      const spy = vi.spyOn(Date, 'now');
      const real = Date.now();
      for (let i = 0; i < 40; i++) {
        spy.mockReturnValue(real + i * 200_000);
        await band.camps.lookRound();
      }
      spy.mockRestore();
      expect((await query('SELECT 1 FROM band_talks')).rowCount).toBe(0);
    });

    it('takes someone’s characters and conversations with them when they go', async () => {
      const c = await camp();
      llm.replies = [conversation];
      await as(liv).post(`${c.at}/talks`, { mine: c.hers[0], other: c.mine[0] });
      await band.camps.settled();
      await as(liv).del(`${c.at}/people/${liv.id}`).expect(204);
      const view = (await as(ME).get(c.at)).body;
      expect(view.characters.some((x: any) => x.person_id === liv.id)).toBe(false);
      expect((await as(ME).get(`${c.at}/talks`)).body).toEqual([]);
      expect((await as(liv).get(c.at)).status).toBe(404);
    });

    describe('what they make of each other', () => {
      const view = (x: string, likes = ['early starts']) => ({ who: `${x} to me.`, think: `I think ${x}.`, likes, dislikes: ['hums'] });
      /** What the LLM says of the first `n` others. */
      const views = (n: number, x: string) => JSON.stringify({ opinions: Array.from({ length: n }, (_, i) => ({ of: `p${i + 1}`, ...view(`${x}${i + 1}`) })) });
      const answers = (n: number, x = 'Answer') => JSON.stringify({ answers: Array.from({ length: n }, (_, i) => ({ to: `g${i + 1}`, says: `${x} ${i + 1}.` })) });
      const opinions = async (c: { at: string }, who: TestUser | null = ME) => (await as(who).get(`${c.at}/opinions`).expect(200)).body;
      const history = async (c: { at: string }, by: string, of: string, who: TestUser | null = ME) => as(who).get(`${c.at}/opinions/history?${new URLSearchParams({ by, of })}`);
      /** Wren and Ash are Zach's; Otis is Liv's. */
      async function named(story = { zach: true, liv: true }) {
        const c = await camp(story);
        for (const [who, key, name] of [[ME, c.mine[0], 'Wren'], [ME, c.mine[1], 'Ash'], [liv, c.hers[0], 'Otis']] as const)
          await as(who).patch(`${B}/characters/${key.split(':')[1]}`, { name, note: 'PRIVATE', sections: { who: `${name.toUpperCase()}-STORY` } }).expect(200);
        return c;
      }
      async function asked() {
        const c = await named();
        llm.replies = [views(2, 'A'), views(2, 'B'), views(2, 'C'), answers(6)];
        await as(liv).post(`${c.at}/opinions`).expect(200);
        await band.camps.settled();
        llm.prompts = [];
        return c;
      }
      async function talk(c: { at: string; mine: string[]; hers: string[] }, after: string[]) {
        llm.replies = [conversation, ...after];
        await as(ME).post(`${c.at}/talks`, { mine: c.mine[0], other: c.hers[0] }).expect(200);
        await band.camps.settled();
      }

      it('asks each once about all the others, who are told of only as they’re seen; then has them answer', async () => {
        const c = await named({ zach: true, liv: false });
        expect(await opinions(c)).toMatchObject({ opinions: [], missing: 6, calls: 4, asking: null });
        llm.replies = [views(2, 'A'), views(2, 'B'), views(2, 'C'), answers(6)];
        const began = await as(liv).post(`${c.at}/opinions`).expect(200);
        expect(began.body.asking).toMatchObject({ total: 4 });
        await band.camps.settled();
        expect(llm.prompts).toHaveLength(4);
        for (const p of llm.prompts.slice(0, 3)) {
          const [self, ...others] = p.split(/\n\nP\d: /);
          expect(others).toHaveLength(2);
          expect(others.join()).not.toContain('-STORY');
          expect(self).toMatch(self.includes('Otis') ? /story is private/ : /(WREN|ASH)-STORY/);
        }
        expect(llm.prompts[3]).toMatch(/WREN-STORY/);
        expect(llm.prompts.join()).not.toMatch(/PRIVATE|OTIS-STORY/);
        const all = await opinions(c);
        expect(all).toMatchObject({ missing: 0, unanswered: 0, calls: 0, asking: null, error: null });
        expect(all.opinions).toHaveLength(6);
        for (const o of all.opinions) expect(o).toMatchObject({ why: 'asked', versions: 1, old: false, removable: true, likes: ['early starts'], answer: expect.stringMatching(/^Answer \d\.$/) });
        expect((await opinions(c, liv)).opinions.filter((o: any) => !o.removable)).toHaveLength(2); // Wren and Ash's of each other
        // Nothing's left to ask; and it's for those at the camp.
        expect((await as(ME).post(`${c.at}/opinions`)).status).toBe(409);
        for (const p of ['', `/history?${new URLSearchParams({ by: c.mine[0], of: c.hers[0] })}`]) expect((await as(sam).get(`${c.at}/opinions${p}`)).status).toBe(404);
      });

      it('changes two minds when they’ve talked, without their stories, and keeps what they thought before', async () => {
        const c = await asked();
        await talk(c, [JSON.stringify({ a_of_b: view('Changed', ['late starts']), b_of_a: view('Still') }), answers(1, 'New')]);
        expect(llm.prompts).toHaveLength(3);
        expect(llm.prompts[1]).toContain('Wren: You again.');
        expect(llm.prompts[1]).not.toMatch(/-STORY|PRIVATE/);
        const { opinions: all } = await opinions(c);
        expect(all).toHaveLength(6);
        expect(all.find((o: any) => o.by === c.mine[0] && o.of === c.hers[0])).toMatchObject({ who: 'Changed to me.', why: 'talk', versions: 2, answer: 'New 1.' });
        // The same guesses: what was said to them still goes.
        expect(all.find((o: any) => o.by === c.hers[0] && o.of === c.mine[0])).toMatchObject({ who: 'Still to me.', versions: 2, answer: expect.stringMatching(/^Answer/) });
        const past = (await history(c, c.mine[0], c.hers[0], liv)).body;
        expect(past.map((o: any) => [o.who, o.why])).toEqual([['Changed to me.', 'talk'], [expect.stringMatching(/^[ABC]\d to me\.$/), 'asked']]);
        expect(new Date(past[0].at) > new Date(past[1].at)).toBe(true);
        // Taken out, what they thought before is what they think now.
        await as(sam).del(`${c.at}/opinions/${past[0].id}`).expect(404);
        await as(liv).del(`${c.at}/opinions/${past[0].id}`).expect(204);
        expect((await opinions(c)).opinions.find((o: any) => o.by === c.mine[0] && o.of === c.hers[0])).toMatchObject({ why: 'asked', versions: 1 });
      });

      it('takes no more requests than it needs', async () => {
        const c = await named();
        // Nobody's been asked: a talk is only a talk.
        await talk(c, []);
        expect(llm.prompts).toHaveLength(1);
        // Talks they have by themselves change minds only so often.
        await query('DELETE FROM band_talks');
        llm.replies = [views(2, 'A'), views(2, 'B'), views(2, 'C'), answers(6)];
        await as(ME).post(`${c.at}/opinions`).expect(200);
        await band.camps.settled();
        await query(`INSERT INTO band_opinions (camp_id, by_person, by_member, of_person, of_member, who, think, why) SELECT $1, $2, 'x', $2, 'y', 'x', 'x', 'talk' FROM generate_series(1, 12)`, [c.id, zach]);
        llm.prompts = [];
        band.camps.opinions.afterTalk({ id: c.id, host_id: zach }, c.mine[0], c.hers[0], true);
        await band.camps.settled();
        expect(llm.prompts).toEqual([]);
      });

      it('writes the rest when asked again after something went wrong, and stops when nothing comes', async () => {
        const c = await named();
        llm.replies = [views(2, 'A'), ...Array(12).fill('nonsense')];
        await as(ME).post(`${c.at}/opinions`).expect(200);
        await band.camps.settled();
        const some = await opinions(c);
        expect(some).toMatchObject({ missing: 4, unanswered: 2, asking: null, error: expect.stringContaining('Ask again') });
        llm.replies = [views(2, 'B'), views(2, 'C'), answers(6)];
        await as(ME).post(`${c.at}/opinions`).expect(200);
        await band.camps.settled();
        expect(await opinions(c)).toMatchObject({ missing: 0, unanswered: 0, error: null });
        llm.owners.clear();
        expect((await as(ME).post(`${c.at}/opinions`)).status).toBe(400);
      });

      it('has somebody who’s been started over asked anew, and goes when their person does', async () => {
        const c = await asked();
        const id = c.mine[0].split(':')[1];
        await query(`UPDATE music_band SET state = jsonb_set(state, ARRAY['characters', $2, 'since'], '"2026-12-25T00:00:00.000Z"') WHERE user_id = $1`, [zach, id]);
        forgetBand(zach);
        expect(await opinions(c)).toMatchObject({ missing: 4 });
        expect((await history(c, c.mine[0], c.hers[0])).body).toMatchObject([{ old: true }]);
        await as(liv).del(`${c.at}/people/${liv.id}`).expect(204);
        expect((await query('SELECT 1 FROM band_opinions')).rowCount).toBe(2);
        expect((await history(c, c.mine[0], c.hers[0])).status).toBe(404);
      });
    });

    it('tells everyone there what happens, as it happens', async () => {
      const c = await camp();
      const server = http.createServer(app).listen(0);
      const events: any[] = [];
      let ended = false;
      const req = http.get({ port: (server.address() as AddressInfo).port, path: `${c.at}/live`, headers: { cookie: liv.cookie } }, (res) => {
        expect(res.headers['content-type']).toContain('text/event-stream');
        expect(res.headers['x-accel-buffering']).toBe('no');
        res.on('data', (d) => String(d).split('\n\n').filter((x) => x.startsWith('data: ')).forEach((x) => events.push(JSON.parse(x.slice(6)))));
        res.on('end', () => (ended = true));
      });
      try {
        await vi.waitFor(() => expect(events[0]).toMatchObject({ type: 'hello', here: [liv.id] }));
        await as(ME).post(`${c.at}/walk`, { member_id: c.mine[0].split(':')[1], x: 900, y: 260 });
        await vi.waitFor(() => expect(events.at(-1)).toMatchObject({ type: 'steer', key: c.mine[0], steer: { until: null } }));
        await as(ME).patch(c.at, { name: 'By the water' });
        await vi.waitFor(() => expect(events.at(-1)).toEqual({ type: 'changed' }));
        // Sent home: told so, and cut off.
        await as(ME).del(`${c.at}/people/${liv.id}`);
        await vi.waitFor(() => expect(ended).toBe(true));
        expect(events.some((e) => e.type === 'bye')).toBe(true);
      } finally {
        req.destroy();
        server.close();
      }
    });
  });

  describe('the journal', () => {
    const J = `${B}/journal`;
    const words = JSON.stringify({ lines: [{ by: 'a', text: 'You came.' }, { by: 'b', text: 'The kettle was on.' }] });
    const journal = async (who: TestUser | null = ME, q = '') => (await as(who).get(`${J}${q}`).expect(200)).body;
    /** Two of Zach's, by name, sent to the diner for the next while. */
    async function together(minutes: number | null = 120) {
      const [a, b] = await ids(ME);
      const at = Date.now();
      for (const [id, name] of [[a, 'Wren Hollis'], [b, 'Ash Vale']]) await as(ME).patch(`${B}/characters/${id}`, { name, note: 'PRIVATE', sections: { who: `${name} STORY` }, rounds: { held: { kit: 'diner', at, until: minutes === null ? null : at + minutes * 60_000 } } }).expect(200);
      return [a, b];
    }
    async function campTalk() {
      const { id } = (await as(ME).post(`${B}/camps`, { name: 'Fox Cove' }).expect(201)).body;
      await as(ME).post(`${B}/camps/${id}/people`, { username: 'liv' });
      await as(liv).post(`${B}/camps/${id}/answer`, { accept: true });
      const [mine, hers] = [(await ids(ME))[0], (await ids(liv))[0]];
      await as(liv).patch(`${B}/characters/${hers}`, { name: 'Otis Vane' });
      await as(ME).put(`${B}/camps/${id}/characters`, { characters: [{ member_id: mine }] });
      await as(liv).put(`${B}/camps/${id}/characters`, { characters: [{ member_id: hers }] });
      llm.replies = [JSON.stringify({ lines: [{ by: 'a', text: 'Is that a banjo?' }, { by: 'b', text: 'It was, once.' }] })];
      await as(ME).post(`${B}/camps/${id}/talks`, { mine: `${zach}:${mine}`, other: `${liv.id}:${hers}` }).expect(200);
      await band.camps.settled();
      return id as string;
    }

    it('has classmates in the same room talk, told all of their stories but never a margin note', async () => {
      const [a, b] = await together();
      llm.replies = [words];
      const t = await as(ME).post(J, { place: 'diner', zone: 'America/New_York' });
      expect(t.body).toMatchObject({ status: 'writing', where: { at: 'room', kit: 'diner' }, alone: false });
      // One at a time.
      expect((await as(ME).post(J, { place: 'diner', zone: 'UTC' })).status).toBe(409);
      expect((await as(ME).get(`${J}/now`)).body.entries).toHaveLength(1);
      await band.journal.settled();
      const page = await journal();
      expect(page.entries).toMatchObject([{ status: 'done', speakers: [{ key: `:${a}`, name: 'Wren Hollis', own: true, person_id: '', old: false }, { key: `:${b}`, name: 'Ash Vale' }], lines: [{ by: 0, text: 'You came.' }, { by: 1, text: 'The kettle was on.' }] }]);
      expect(page.places).toEqual([{ id: 'diner', kit: 'diner', name: '' }]);
      expect(llm.prompts[0]).toMatch(/Wren Hollis STORY[\s\S]*Ash Vale STORY/);
      expect(llm.prompts[0]).not.toContain('PRIVATE');
      // They remember it.
      llm.replies = [words];
      await as(ME).post(J, { place: 'diner', zone: 'UTC' }).expect(200);
      await band.journal.settled();
      expect(llm.prompts[1]).toContain('Wren: You came.');
      // Not in a room they aren't in, nor without an LLM.
      expect((await as(ME).post(J, { place: 'library', zone: 'UTC' })).status).toBe(409);
      llm.owners.clear();
      expect((await as(ME).post(J, { place: 'diner', zone: 'UTC' })).status).toBe(400);
    });

    it('has them talk by themselves, an hour apart, six times a day, while somebody looks in', async () => {
      await together(null);
      llm.replies = Array(12).fill(words);
      const n = async () => (await query('SELECT 1 FROM band_journal')).rowCount;
      await band.journal.lookRound();
      expect(await n()).toBe(0); // nobody has looked yet
      await as(ME).post(`${J}/seen`, { zone: 'Asia/Tokyo' }).expect(204);
      expect((await query('SELECT zone FROM band_people WHERE person_id = $1', [zach])).rows[0].zone).toBe('Asia/Tokyo');
      await query(`INSERT INTO jobs (user_id, type, status) VALUES ($1, 'music-band-draft', 'running')`, [zach]);
      await band.journal.lookRound();
      expect(await n()).toBe(0); // the class is being written
      await query('DELETE FROM jobs');
      for (let i = 0; i < 9; i++) {
        await band.journal.lookRound();
        await band.journal.settled();
        await band.journal.lookRound(); // too soon for another
        await query(`UPDATE band_journal SET created_at = created_at - INTERVAL '61 minutes'`);
      }
      expect(await n()).toBe(6);
      await query('DELETE FROM band_journal');
      await query(`UPDATE band_people SET seen_at = NOW() - INTERVAL '4 days'`);
      await band.journal.lookRound();
      expect(await n()).toBe(0);
    });

    it('keeps each person’s own copy of what’s said at camp, when the camp and the other are gone', async () => {
      const camp = await campTalk();
      const [mine, hers] = [await journal(), await journal(liv)];
      expect(mine.entries).toMatchObject([{ where: { at: 'camp', name: 'Fox Cove' }, speakers: [{ own: true }, { own: false, name: 'Otis Vane', person_id: liv.id, person: 'liv', can_open: false }], lines: [{ by: 0, text: 'Is that a banjo?' }, { by: 1 }] }]);
      expect(hers.entries).toMatchObject([{ speakers: [{ own: false }, { own: true, name: 'Otis Vane' }] }]);
      expect(mine.people.map((p: any) => p.own)).toEqual([true, false]);
      expect((await journal(ME, `?who=${encodeURIComponent(`${liv.id}:x`)}`)).entries).toEqual([]);
      expect((await journal(ME, `?where=${camp}`)).entries).toHaveLength(1);
      await as(liv).del(`${B}/camps/${camp}/people/${liv.id}`).expect(204);
      await as(ME).del(`${B}/camps/${camp}`).expect(204);
      expect((await journal()).entries).toHaveLength(1);
      // Torn out of mine, it's still in hers; and it isn't mine to tear out of hers.
      expect((await as(ME).del(`${J}/${hers.entries[0].id}`)).status).toBe(404);
      await as(ME).del(`${J}/${mine.entries[0].id}`).expect(204);
      expect((await journal()).entries).toEqual([]);
      expect((await journal(liv)).entries).toHaveLength(1);
    });

    it('tears it out of everyone’s when it’s torn out at the camp; and copies those from before there was a journal, once', async () => {
      const camp = await campTalk();
      await query('DELETE FROM band_journal');
      await query('UPDATE band_talks SET kept = FALSE');
      await band.journal.catchUp();
      expect((await journal()).entries).toHaveLength(1);
      await as(ME).del(`${J}/${(await journal()).entries[0].id}`).expect(204);
      await band.journal.catchUp();
      expect((await journal()).entries).toEqual([]); // not back again
      const [talk] = (await as(ME).get(`${B}/camps/${camp}/talks`)).body;
      await as(ME).del(`${B}/camps/${camp}/talks/${talk.id}`).expect(204);
      expect((await journal(liv)).entries).toEqual([]);
    });

    it('brings up at home only their own words from camp', async () => {
      await campTalk();
      await together();
      llm.replies = [words];
      llm.prompts = [];
      await as(ME).post(J, { place: 'diner', zone: 'UTC' }).expect(200);
      await band.journal.settled();
      expect(llm.prompts.at(-1)).toContain('- Is that a banjo?');
      expect(llm.prompts.join()).not.toContain('It was, once.');
    });

    it('marks what was said by who they were before they were started over, and doesn’t have them remember it', async () => {
      const [a] = await together();
      llm.replies = [words];
      await as(ME).post(J, { place: 'diner', zone: 'UTC' });
      await band.journal.settled();
      await query(`UPDATE music_band SET state = jsonb_set(jsonb_set(state, $2::text[], '"2026-12-25T00:00:00.000Z"'), $3::text[], '"New Wren"') WHERE user_id = $1`, [zach, ['characters', a, 'since'], ['characters', a, 'name']]);
      forgetBand(zach);
      const [entry] = (await journal()).entries;
      expect(entry.speakers).toMatchObject([{ name: 'Wren Hollis', old: true, can_open: false }, { name: 'Ash Vale', old: false }]);
      llm.replies = [words];
      llm.prompts = [];
      await as(ME).post(J, { place: 'diner', zone: 'UTC' }).expect(200);
      await band.journal.settled();
      expect(llm.prompts[0]).not.toContain('You came.');
    });

    it('is its person’s alone until they share it: then only what was said among their own', async () => {
      await campTalk();
      await together();
      llm.replies = [words];
      await as(ME).post(J, { place: 'diner', zone: 'UTC' });
      await band.journal.settled();
      const theirs = `${B}/visit/${zach}/journal`;
      expect((await as(liv).get(theirs)).status).toBe(404);
      await letIn(ME, liv);
      expect((await as(liv).get(theirs)).status).toBe(404);
      expect((await as(liv).get(`${B}/visit/${zach}`)).body.state.open_journal).toBe(false);
      await as(ME).patch(B, { open_journal: true }).expect(200);
      const seen = (await as(liv).get(theirs).expect(200)).body;
      expect(seen.entries).toMatchObject([{ where: { at: 'room' }, lines: [{ text: 'You came.' }, {}] }]);
      expect(JSON.stringify(seen)).not.toMatch(/banjo|Otis|Fox Cove/);
      expect((await as(sam).get(theirs)).status).toBe(404);
      // The same goes for a copy to take away. A link never has it.
      expect(JSON.stringify(await journal(ME, '?shared=1'))).not.toMatch(/banjo|Otis|Fox Cove/);
      const { token } = (await as(ME).put(`${B}/people/link`, { members: await ids(ME), stories: true, notes: true })).body;
      expect((await request(app).get(`${OPEN}/${token}`)).body.state.open_journal).toBe(false);
      expect((await request(app).get(`${OPEN}/${token}/journal`)).status).toBe(404);
    });

    it('is written after all when the server stopped partway; and is in backups', async () => {
      await together();
      llm.replies = [words];
      await as(ME).post(J, { place: 'diner', zone: 'UTC' });
      await band.journal.settled();
      await query(`UPDATE band_journal SET status = 'writing', lines = '[]'::jsonb, told_at = NULL`);
      llm.replies = [words];
      await band.journal.pickUp();
      await band.journal.settled();
      expect((await journal()).entries[0]).toMatchObject({ status: 'done', lines: [{ text: 'You came.' }, {}] });
      const saved = JSON.parse(JSON.stringify(await band.journalBackup(zach)));
      await band.journalRestore(zach, saved); // it's all here already
      expect((await journal()).entries).toHaveLength(1);
      await query('DELETE FROM band_journal');
      await band.journalRestore(zach, [...saved, { nonsense: true }, null]);
      await band.journalRestore(zach, saved); // twice is once
      expect((await journal()).entries).toMatchObject([{ where: { at: 'room', kit: 'diner' }, lines: [{ text: 'You came.' }, {}] }]);
    });
  });

  it('forgets one’s characters and link with one’s music', async () => {
    const { id } = (await as(ME).post(`${B}/camps`, { name: 'x' })).body;
    const [first] = await ids(ME);
    await as(ME).put(`${B}/camps/${id}/characters`, { characters: [{ member_id: first }] });
    const { token } = (await as(ME).put(`${B}/people/link`, { members: [first] })).body;
    const { server } = await import('../../server');
    await query(`INSERT INTO band_journal (person_id, kit, speakers, status) VALUES ($1, 'diner', '[]', 'done')`, [zach]);
    await server.deleteUserData!({ user_id: zach } as any);
    expect((await query('SELECT 1 FROM band_journal')).rowCount).toBe(0);
    expect((await as(ME).get(`${B}/camps/${id}`)).body.characters).toEqual([]);
    expect((await request(app).get(`${OPEN}/${token}`).unset('Cookie')).status).toBe(404);
  });
});
