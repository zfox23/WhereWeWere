import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// No network: song previews find nothing, and the LLM is a stand-in.
vi.mock('../../../../server/src/services/publicFetch', async (actual) => ({
  ...(await actual<object>()),
  fetchPublic: vi.fn(async () => ({ contentType: 'application/json', body: Buffer.from('{"results":[]}') })),
}));
const llm = vi.hoisted(() => ({ configured: true, replies: [] as string[], prompts: [] as string[], systems: [] as string[], rooms: [] as string[] }));
vi.mock('../../../../server/src/services/llmClient', async (actual) => ({
  ...(await actual<object>()),
  getLlmSettings: vi.fn(async () =>
    llm.configured ? { api_url: 'http://llm.invalid', model: 'm', reasoning_level: 'none', context_window: 32000, image_support: false } : null,
  ),
  callLlm: vi.fn(async (_l: unknown, system: string, user: string) => {
    // The rooms somebody goes to are asked for after each story: answered by themselves, so that the replies below are the stories'.
    if (system.includes('OTHERS ARE TO BE FOUND lists')) {
      llm.rooms.push(user);
      return JSON.stringify({ rooms: [{ kit: 'diner', why: 'The kettle is always on.', from: 18, to: 22 }, { kit: 'train', why: 'It goes past the sea.', from: 8, to: 10 }], company: [{ name: 'Ada Reef', uneasy: true }] });
    }
    llm.prompts.push(user);
    llm.systems.push(system);
    return llm.replies.shift() ?? '{}';
  }),
}));

import app from '../../../../server/src/index';
import { query } from '../../../../server/src/db';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';
import { createTestUser } from '../../../../server/tests/helpers/auth';
import { forgetBand } from '../../services/bandHost';

/** `n` plays of `title` by `artist` on the 10th of each month from..to. */
async function plays(from: string, to: string, artist: string, title: string, n = 10, userId = DEFAULT_USER_ID) {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? (y++, (m = 1)) : m++) {
    for (let i = 0; i < n; i++) {
      const at = new Date(Date.UTC(y, m - 1, 10, 12, i)).toISOString();
      await query(`INSERT INTO music_scrobbles (user_id, played_at, title, artists, timezone, listened_for) VALUES ($1, $2, $3, $4, 'UTC', 180)`, [
        userId,
        at,
        title,
        [artist],
      ]);
    }
  }
}

async function waitForJob(id: string) {
  for (let i = 0; i < 100; i++) {
    const row = (await query(`SELECT status, error FROM jobs WHERE id = $1`, [id])).rows[0];
    if (row && !['pending', 'running'].includes(row.status)) return row;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('job did not finish');
}

/** (No two students share a room: the second of a pair asks for another.) */
const studentReply = (name: string, kit = /(Two|Tarn|Holm)$/.test(name) ? 'lighthouse' : 'library') =>
  JSON.stringify({
    name,
    title: 'the quiet one',
    instrument: 'cello',
    look: { outfit: 'cardigan', hair: 'bun', hairColor: 'auburn', accessory: 'glasses' },
    scene: { kit, modifiers: ['night', 'rain', 'warm', 'books', 'cat'] },
    moods: [['wistful', 4]],
    sections: { who: 'Sits by the window.', life: 'Long walks.', music: 'Strings.', ending: 'Moves on.' },
  });

/** What the one pass that sees the record hands on. */
const readerReply = (stage: string, landmarks: object[] = []) => JSON.stringify({ stage, landmarks });

/** The class's universe, invented before any stories. */
const loreReply = (...names: string[]) =>
  JSON.stringify({
    premise: 'A chain of islands that trade in weather.',
    places: [{ real: 'Farpoint Labs', guise: 'the Tide House', about: 'Where tides are weighed.', students: [1] }],
    threads: ['A cracked tuning fork, passed hand to hand.'],
    students: names.map((name, i) => ({ n: i + 1, name, setting: `Island ${i + 1}`, role: `Keeper of bell ${i + 1}.`, want: 'A boat.', secret: 'Hates bells.', arc: 'Learns to row.', ties: 'Owes the others a song.' })),
  });

describe('music: band class', () => {
  beforeAll(setupIntegrationDatabase);
  beforeEach(async () => {
    await resetIntegrationDatabase();
    forgetBand(DEFAULT_USER_ID);
    llm.configured = true;
    llm.replies = [];
    llm.prompts = [];
    llm.systems = [];
    llm.rooms = [];
    await plays('2020-01', '2020-06', 'Folk Duo', 'River Song');
    await plays('2020-07', '2020-12', 'Synth Club', 'Neon Hour');
  });
  afterAll(teardownIntegrationDatabase);

  it('drafts the rooms a class goes to by themselves, keeps a lock, and has both in backups', async () => {
    const B = '/api/v1/music/band';
    const job = async (body: object) => {
      const res = await request(app).post(`${B}/draft`).send(body);
      expect(res.status).toBe(202);
      expect((await waitForJob(res.body.job.id)).status).toBe('completed');
      return (await request(app).get(B)).body.members.map((m: any) => m.character);
    };
    llm.replies = [loreReply('Ada Reef', 'Bo Tarn'), studentReply('Ada Reef'), studentReply('Bo Tarn')];
    const [, bo] = await job({});
    expect(llm.rooms).toHaveLength(2);
    expect(bo.rounds).toMatchObject({ haunts: [{ kit: 'diner', from: 18, to: 22 }, { kit: 'train' }], company: [{ id: 'e-2020-01', uneasy: true }], held: null, edited: false });
    // A list of one's own, and a lock.
    const held = { kit: 'diner', at: Date.now(), until: null };
    const res = await request(app).patch(`${B}/characters/e-2020-07`).send({ rounds: { haunts: [{ kit: 'cafe', why: '', from: 9, to: 12 }], held, company: [] } });
    expect(res.body.rounds).toEqual({ haunts: [{ kit: 'cafe', why: '', from: 9, to: 12 }], company: bo.rounds.company, held, edited: true });
    const [, kept] = await job({ rooms: true });
    expect(llm.rooms).toHaveLength(3);
    expect(kept).toEqual(res.body);
    const [, asked] = await job({ rooms: true, ids: ['e-2020-07'] });
    expect(asked.rounds).toMatchObject({ haunts: [{ kit: 'diner' }, { kit: 'train' }], held, edited: false });
    expect(asked.sections).toEqual(bo.sections);
    const { server } = await import('../../server');
    const saved = JSON.parse(JSON.stringify(await server.backupExport!({ user_id: DEFAULT_USER_ID } as any)));
    await server.deleteUserData!({ user_id: DEFAULT_USER_ID } as any);
    await server.backupImport!({ user_id: DEFAULT_USER_ID } as any, saved);
    forgetBand(DEFAULT_USER_ID);
    expect((await request(app).get(B)).body.members[1].character.rounds).toEqual(asked.rounds);
  });

  it('swaps a song for another of the era’s most played, and keeps it: in backups, too', async () => {
    const B = '/api/v1/music/band';
    for (let i = 0; i < 20; i++) await plays('2020-02', '2020-02', 'Folk Duo', `Extra ${String(i).padStart(2, '0')}`, 1);
    forgetBand(DEFAULT_USER_ID);
    const list = (v: any) => v.members[0].stats.top_songs.map((s: any) => s.song_key) as string[];
    const before = (await request(app).get(B)).body;
    expect(list(before)).toHaveLength(15);
    const res = await request(app).post(`${B}/characters/e-2020-01/reroll`).send({ song_key: list(before)[2] });
    expect(res.status).toBe(200);
    const after = list(res.body);
    expect(after.filter((k, i) => k !== list(before)[i])).toHaveLength(1);
    expect(list(before)).not.toContain(after[2]);
    // It stays: with new plays, when asked again, and through a backup.
    await plays('2020-03', '2020-03', 'Folk Duo', 'Sudden Favourite', 9);
    forgetBand(DEFAULT_USER_ID);
    expect(list((await request(app).get(B)).body)).toEqual(after);
    const { server } = await import('../../server');
    const saved = JSON.parse(JSON.stringify(await server.backupExport!({ user_id: DEFAULT_USER_ID } as any)));
    await server.deleteUserData!({ user_id: DEFAULT_USER_ID } as any);
    await server.backupImport!({ user_id: DEFAULT_USER_ID } as any, saved);
    expect(list((await request(app).get(B)).body)).toEqual(after);
    expect((await request(app).post(`${B}/characters/e-2020-01/reroll`).send({ song_key: 'not|theirs' })).status).toBe(400);
    // Nothing else was played in the second era.
    const only = before.members[1].stats.top_songs[0].song_key;
    expect((await request(app).post(`${B}/characters/e-2020-07/reroll`).send({ song_key: only })).status).toBe(409);
  });

  it('draws a playlist from the era’s 75 most played, and all of it again on request; stories go by what was played most', async () => {
    const B = '/api/v1/music/band';
    for (let i = 0; i < 40; i++) await plays('2020-02', '2020-02', 'Folk Duo', `Extra ${String(i).padStart(2, '0')}`, 3 + i);
    // Every song's been looked for, so the draw settles.
    await query(`INSERT INTO music_previews (user_id, song_key, preview_url, looked_up_at) SELECT DISTINCT user_id, song_key, 'https://example.com/a.m4a', NOW() FROM music_scrobbles`);
    forgetBand(DEFAULT_USER_ID);
    const get = async () => (await request(app).get(B)).body;
    const list = (v: any) => v.members[0].stats.top_songs.map((s: any) => s.song_key) as string[];
    const before = list(await get());
    expect(before).toHaveLength(15);
    // Kept, whatever's played next.
    expect((await get()).members[0].character.mix).toEqual(before);
    await plays('2020-03', '2020-03', 'Folk Duo', 'Sudden Favourite', 90);
    forgetBand(DEFAULT_USER_ID);
    expect(list(await get())).toEqual(before);
    const res = await request(app).post(`${B}/characters/e-2020-01/reroll`).send({ all: true });
    expect(res.status).toBe(200);
    expect(list(res.body)).toHaveLength(15);
    expect(list(res.body)).not.toEqual(before);
    expect(list(await get())).toEqual(list(res.body));
    expect((await request(app).post(`${B}/characters/e-2020-07/reroll`).send({ all: true })).status).toBe(409);
    expect((await request(app).post(`${B}/characters/e-2020-01/reroll`).send({})).status).toBe(400);
  });

  it('detects eras from the plays and describes each', async () => {
    const res = await request(app).get('/api/v1/music/band');
    expect(res.status).toBe(200);
    expect(res.body.default_title).toBe('Room 2020');
    expect(res.body.custom_segments).toBe(false);
    const eras = res.body.members.filter((m: any) => m.kind === 'era');
    expect(eras.map((m: any) => [m.from, m.to])).toEqual([
      ['2020-01-01', '2020-06-30'],
      ['2020-07-01', '2020-12-31'],
    ]);
    expect(eras[0].stats).toMatchObject({ plays: 60, songs: 1, artists: 1, days: 6, hours: 3 });
    expect(eras[0].stats.top_artists).toEqual([{ name: 'Folk Duo', plays: 60 }]);
    expect(eras[1].stats.new_artists).toEqual([{ name: 'Synth Club', plays: 60 }]);
    expect(eras[0].character.name).toBe('');
    expect(res.body.llm_configured).toBe(true);
  });

  it('keeps the user’s eras, edits and title, and resets to detected', async () => {
    let res = await request(app)
      .put('/api/v1/music/band/segments')
      .send({ segments: [{ id: 'e-2020-01', start: '2020-01', kind: 'era' }, { id: 'mine', start: '2020-03', kind: 'interlude' }, { id: 'e-2020-07', start: '2020-07', kind: 'era' }] });
    expect(res.status).toBe(200);
    expect(res.body.custom_segments).toBe(true);
    expect(res.body.members.map((m: any) => [m.id, m.kind, m.stats.plays])).toEqual([
      ['e-2020-01', 'era', 20],
      ['mine', 'interlude', 40],
      ['e-2020-07', 'era', 60],
    ]);
    expect((await request(app).put('/api/v1/music/band/segments').send({ segments: 'nope' })).status).toBe(400);

    res = await request(app).patch('/api/v1/music/band/characters/e-2020-01').send({ name: 'Wren Hollis', look: { outfit: 'raincoat' }, note: 'First flat.' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Wren Hollis', note: 'First flat.' });
    expect(res.body.look.outfit).toBe('raincoat');
    expect(res.body.edited.sort()).toEqual(['look', 'name']);
    expect((await request(app).patch('/api/v1/music/band/characters/Bad%20Id').send({ name: 'x' })).status).toBe(400);

    res = await request(app).patch('/api/v1/music/band').send({ title: '  Room 101 ' });
    expect(res.body.title).toBe('Room 101');

    res = await request(app).post('/api/v1/music/band/segments/reset');
    expect(res.body.custom_segments).toBe(false);
    // The student keeps their story: same id as the detected era.
    expect(res.body.members[0].character.name).toBe('Wren Hollis');
  });

  it('drafts with the LLM, leaving the user’s edits alone unless asked', async () => {
    await request(app).patch('/api/v1/music/band/characters/e-2020-01').send({ name: 'Mine', note: 'The year I started at Farpoint Labs.' });
    llm.replies = [
      readerReply('Starting again.', [{ real: 'Farpoint Labs', about: 'Work that felt like play.' }]),
      loreReply('Ignored', 'Ash Vale'),
      studentReply('Drafted One'),
      studentReply('Drafted Two'),
    ];
    const res = await request(app).post('/api/v1/music/band/draft').send({});
    expect(res.status).toBe(202);
    expect((await waitForJob(res.body.job.id)).status).toBe('completed');
    // The note is read once; from there on it's a landmark, then a place that never was.
    const [reading, world, first, second] = llm.prompts;
    expect(llm.prompts).toHaveLength(4);
    expect(reading).toContain('The year I started at Farpoint Labs.');
    expect(world).toContain('Name (keep it): Mine.');
    expect(world).toContain('Farpoint Labs: Work that felt like play.');
    expect(world).not.toContain('The year I');
    for (const p of [first, second]) {
      expect(p).not.toMatch(/Farpoint|2020/);
      expect(p).toContain('the Tide House: Where tides are weighed.');
      expect(p).toContain('A cracked tuning fork');
    }
    expect(first).toContain('Starting again.');
    expect(first).toContain('Folk Duo');
    expect(first).toContain('Where: Island 1');
    expect(first).toContain('Ash Vale: Keeper of bell 2.');
    expect(second).toContain('Mine: Keeper of bell 1.');
    // Nobody's writer reads the others' stories.
    expect(second).not.toContain('Long walks.');
    let view = (await request(app).get('/api/v1/music/band')).body;
    const [a, b] = view.members;
    expect(a.character.name).toBe('Mine');
    expect(a.character.instrument).toBe('cello');
    expect(a.character.scene).toEqual({ kit: 'library', modifiers: ['night', 'rain', 'warm', 'books', 'cat'] });
    expect(a.character.sections.who).toBe('Sits by the window.');
    // The universe's name for them wins: the others' ties are to it.
    expect(b.character.name).toBe('Ash Vale');

    // Redraft one section, forced: the name the user wrote is replaced only when asked.
    llm.replies = [studentReply('Forced')];
    const again = await request(app).post('/api/v1/music/band/draft').send({ ids: ['e-2020-01'], fields: ['name'], force: true });
    await waitForJob(again.body.job.id);
    view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.members[0].character.name).toBe('Forced');
    expect(view.members[0].character.edited).not.toContain('name');
    expect(view.state.lore.members['e-2020-01'].name).toBe('Forced');
    // A name typed by hand is theirs in the universe, too.
    await request(app).patch('/api/v1/music/band/characters/e-2020-01').send({ name: 'Typed' });
    expect((await request(app).get('/api/v1/music/band')).body.state.lore.members['e-2020-01'].name).toBe('Typed');
  });

  it('never gives two students the same room', async () => {
    llm.replies = [loreReply('Ada Reef', 'Bo Tarn'), studentReply('Ada Reef', 'harbor'), studentReply('Bo Tarn', 'harbor'), JSON.stringify({ kit: 'observatory' })];
    await waitForJob((await request(app).post('/api/v1/music/band/draft').send({})).body.job.id);
    const [, first, second, room] = llm.prompts;
    expect(first).not.toContain('Rooms already taken');
    expect(second).toContain('Rooms already taken (choose another): harbor.');
    expect(room).toContain('observatory: ');
    expect(room).not.toContain('harbor: ');
    const { members } = (await request(app).get('/api/v1/music/band')).body;
    expect(members.map((m: any) => m.character.scene.kit)).toEqual(['harbor', 'observatory']);
    expect(members[1].character.scene.modifiers).toContain('rain');
  });

  it('tells the universe more of the music than the page shows: fifteen artists, and what changed', async () => {
    await plays('2020-07', '2020-07', 'Folk Duo', 'River Song', 5);
    for (let i = 1; i <= 16; i++) await plays('2020-08', '2020-08', `Extra ${String(i).padStart(2, '0')}`, 'Song', 1);
    llm.replies = [loreReply('One', 'Two'), studentReply('One'), studentReply('Two')];
    const { body } = await request(app).post('/api/v1/music/band/draft').send({});
    expect((await waitForJob(body.job.id)).status).toBe('completed');
    const [first, second] = llm.prompts[0].split('\n2.');
    expect(first).toContain('Dominant: Folk Duo (most of all plays).');
    expect(first).not.toContain('First heard');
    expect(second).toContain('Dominant: Synth Club (most of all plays).');
    expect(second).toMatch(/Often: Folk Duo\.\nAlso: Extra 01, .*Extra 13\./);
    expect(second).not.toContain('Extra 14');
    expect(second).toMatch(/First heard in this era: Synth Club, /);
    const view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.members[1].stats.top_artists).toHaveLength(5);
  });

  it('invents the universe once, and again only when the whole class is rewritten', async () => {
    const draft = async (body: object) => waitForJob((await request(app).post('/api/v1/music/band/draft').send(body)).body.job.id);
    llm.replies = [loreReply('One', 'Two'), studentReply('One')];
    await draft({ ids: ['e-2020-01'] });
    let view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.state.lore.members['e-2020-07'].name).toBe('Two');
    // Another student, or one part of a story: the same world.
    llm.prompts = [];
    llm.replies = [studentReply('Two')];
    await draft({ ids: ['e-2020-07'] });
    expect(llm.prompts).toHaveLength(1);
    expect(llm.prompts[0]).toContain('One: Keeper of bell 1.');
    // A new margin note: that student's era is read again, and the universe kept.
    await request(app).patch('/api/v1/music/band/characters/e-2020-07').send({ note: 'Farpoint Labs again.' });
    llm.prompts = [];
    llm.replies = [readerReply('Going back.', [{ real: 'Farpoint Labs', about: 'Play.' }]), studentReply('Two')];
    await draft({ ids: ['e-2020-07'], fields: ['life'] });
    expect(llm.prompts).toHaveLength(2);
    expect(llm.prompts[1]).toContain('Going back.');
    expect(llm.prompts[1]).toMatch(/Places in this student’s life:\n- the Tide House/);
    await request(app).patch('/api/v1/music/band/characters/e-2020-07').send({ note: '' });
    // Everyone again: a new one.
    llm.prompts = [];
    llm.replies = [loreReply('Ada Reef', 'Bo Tarn'), studentReply('Ada Reef'), studentReply('Bo Tarn')];
    await draft({});
    expect(llm.prompts).toHaveLength(3);
    view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.state.lore.members['e-2020-01'].name).toBe('Ada Reef');
  });

  it('starts a student over: a new plan and every field, with only the margin note kept', async () => {
    const B = '/api/v1/music/band';
    const draft = async (body: object) => waitForJob((await request(app).post(`${B}/draft`).send(body)).body.job.id);
    const planReply = (name: string) => JSON.stringify({ student: { name, setting: 'The pier.', role: 'Sells echoes.', want: 'Quiet.', secret: 'Hums.', arc: 'Runs out of echoes.', ties: 'Two lends a ladder.' }, places: [] });
    llm.replies = [loreReply('One', 'Two'), studentReply('One'), studentReply('Two')];
    await draft({});
    await request(app).patch(`${B}/characters/e-2020-01`).send({ note: 'Farpoint Labs.', sections: { who: 'My own words.' }, highlights: ['Mine'], look: { colours: { hair: '#112233' } } });
    const before = (await request(app).get(B)).body;

    // No plan: nothing changes, and it says so.
    llm.replies = [readerReply('Going back.'), '{"student":{}}', '{"student":{}}', '{"student":{}}'];
    await draft({ ids: ['e-2020-01'], fresh: true });
    let view = (await request(app).get(B)).body;
    expect(view.members[0].character).toMatchObject({ name: 'One', draft_error: expect.stringMatching(/no new student in it.*nothing was changed/), sections: { who: 'My own words.' } });
    expect(view.state.lore).toEqual(before.state.lore);

    // A story with a part left out, twice: the same.
    const part = JSON.stringify({ ...JSON.parse(studentReply('Three')), sections: { who: 'New.', music: 'New.', ending: 'New.' } });
    llm.prompts = [];
    llm.replies = [readerReply('Going back.'), planReply('Three'), part, part];
    await draft({ ids: ['e-2020-01'], fresh: true });
    expect(llm.prompts[3]).toContain('LEFT OUT "sections.life"');
    view = (await request(app).get(B)).body;
    expect(view.members[0].character.draft_error).toContain('left out');
    expect(view.members[0].character.sections.who).toBe('My own words.');
    expect(view.state.lore).toEqual(before.state.lore);

    llm.prompts = [];
    llm.replies = [readerReply('Going back.'), planReply('Three'), studentReply('Three')];
    await draft({ ids: ['e-2020-01'], fresh: true });
    expect(llm.prompts).toHaveLength(3);
    // The writer hears nothing of who they were.
    expect(llm.prompts[2]).toContain('What happens: Runs out of echoes.');
    expect(llm.prompts[2]).not.toMatch(/My own words|ALREADY DECIDED|Keeper of bell 1|Learns to row/);
    view = (await request(app).get(B)).body;
    expect(view.members[0].character).toMatchObject({ name: 'Three', note: 'Farpoint Labs.', edited: [], highlights: [], draft_error: null, look: { colours: {} }, sections: { who: 'Sits by the window.' } });
    expect(view.members[1].character).toEqual(before.members[1].character);
    expect(view.state.lore.members['e-2020-01'].name).toBe('Three');
    expect(view.state.lore.members['e-2020-07']).toEqual(before.state.lore.members['e-2020-07']);
  });

  it('starts the whole class over: a new universe and nobody’s edits', async () => {
    const B = '/api/v1/music/band';
    const draft = async (body: object) => waitForJob((await request(app).post(`${B}/draft`).send(body)).body.job.id);
    llm.replies = [loreReply('One', 'Two'), studentReply('One'), studentReply('Two')];
    await draft({});
    await request(app).patch(`${B}/characters/e-2020-01`).send({ name: 'Mine', note: 'The Farpoint year.', sections: { life: 'My own words.' }, scene: { kit: 'lighthouse' } });
    const before = (await request(app).get(B)).body;
    // No universe: the old one isn't used again.
    // (A piece of one, as when a reply is cut off, isn't one.)
    const piece = loreReply('Ada Reef', 'Bo Tarn').slice(0, -20);
    llm.replies = [readerReply('Going back.'), piece, piece, piece, piece];
    expect(await draft({ fresh: true })).toMatchObject({ status: 'failed', error: expect.stringContaining('nothing was changed') });
    expect((await request(app).get(B)).body.members).toEqual(before.members);
    // A universe, but not one story: the same.
    llm.replies = [readerReply('Going back.'), loreReply('Ada Reef', 'Bo Tarn')];
    expect(await draft({ fresh: true })).toMatchObject({ status: 'failed', error: expect.stringContaining('nothing was changed') });
    let now = (await request(app).get(B)).body;
    expect([now.members, now.state.lore]).toEqual([before.members, before.state.lore]);

    // One who can't be written, twice, isn't left with a story from the universe before.
    llm.replies = [readerReply('Going back.'), loreReply('Cy Fen', 'Di Holm'), studentReply('Cy Fen')];
    await draft({ fresh: true });
    now = (await request(app).get(B)).body;
    expect(now.members[0].character).toMatchObject({ name: 'Cy Fen', draft_error: null });
    expect(now.members[1].character).toMatchObject({ name: 'Di Holm', drafted_at: null, sections: { life: '' }, draft_error: expect.stringContaining('couldn’t be written') });
    // "Write 1 new" writes them into the same universe.
    llm.replies = [studentReply('Somebody Else')];
    await draft({ onlyNew: true });
    now = (await request(app).get(B)).body;
    expect(now.members[1].character).toMatchObject({ name: 'Di Holm', sections: { life: 'Long walks.' }, draft_error: null });
    expect(now.state.lore.members['e-2020-01'].name).toBe('Cy Fen');

    // An era that can't be read: tried twice, and said so on their page.
    llm.replies = [...Array(6).fill('{}'), loreReply('Ada Reef', 'Bo Tarn'), studentReply('Ada Reef'), studentReply('Bo Tarn')];
    await draft({ fresh: true });
    now = (await request(app).get(B)).body;
    expect(now.members[0].character).toMatchObject({ name: 'Ada Reef', sections: { life: 'Long walks.' }, draft_error: expect.stringContaining('Written from the music alone') });
    expect(now.members[1].character.draft_error).toBeNull();

    llm.prompts = [];
    llm.replies = [readerReply('Going back.'), loreReply('Ada Reef', 'Bo Tarn'), studentReply('Ada Reef'), studentReply('Bo Tarn')];
    await draft({ fresh: true });
    // Nor is the old universe held against the new one.
    expect(llm.prompts[1]).not.toMatch(/keep it|THROWN AWAY/);
    for (const p of llm.prompts.slice(2)) expect(p).not.toMatch(/Mine|My own words|ALREADY DECIDED/);
    const { members } = (await request(app).get(B)).body;
    expect(members.map((m: any) => m.character.name)).toEqual(['Ada Reef', 'Bo Tarn']);
    expect(members[0].character).toMatchObject({ note: 'The Farpoint year.', edited: [], scene: { kit: 'library' }, sections: { life: 'Long walks.' } });
  });

  it('reads what really happened, and lets none of it reach a story', async () => {
    const venue = async (name: string, city: string, country: string, lat: number, lon: number) =>
      (await query(`INSERT INTO venues (name, city, country, latitude, longitude) VALUES ($1, $2, $3, $4, $5) RETURNING id`, [name, city, country, lat, lon])).rows[0].id;
    const go = (id: string, at: string, notes: string | null = null) =>
      query(`INSERT INTO checkins (user_id, venue_id, checked_in_at, notes, checkin_timezone) VALUES ($1, $2, $3, $4, 'UTC')`, [DEFAULT_USER_ID, id, at, notes]);
    const oldCafe = await venue('Old Cafe', 'Leeds', 'UK', 53.8, -1.55);
    const wall = await venue('Climbing Wall', 'Leeds', 'UK', 53.81, -1.55);
    const suburb = await venue('Garden Centre', 'Bradford', 'UK', 53.79, -1.75);
    const tower = await venue('Belem Tower', 'Lisbon', 'Portugal', 38.69, -9.21);
    for (let d = 1; d <= 6; d++) await go(oldCafe, `2020-02-0${d}T10:00:00Z`);
    for (let d = 1; d <= 6; d++) await go(wall, `2020-08-0${d}T10:00:00Z`);
    await go(suburb, '2020-08-09T10:00:00Z');
    await go(tower, '2020-09-12T10:00:00Z', 'Climbed it in the rain and laughed the whole way.');
    const note = (at: string, body: string) => query(`INSERT INTO note_checkins (user_id, body, checked_in_at) VALUES ($1, $2, $3)`, [DEFAULT_USER_ID, body, at]);
    for (let i = 1; i <= 9; i++) await note(`2020-10-0${i}T10:00:00Z`, `Thought number ${i}: I should build the boat before I am old.`);
    const film = (await query(`INSERT INTO media_items (user_id, media_type, title, rating) VALUES ($1, 'movie', 'The Long Swim', 4) RETURNING id`, [DEFAULT_USER_ID])).rows[0].id;
    await query(`INSERT INTO media_checkins (user_id, media_item_id, checkin_type, checked_in_at, checkin_timezone) VALUES ($1, $2, 'completed', '2020-11-02', 'UTC')`, [DEFAULT_USER_ID, film]);
    for (let d = 1; d <= 6; d++)
      await query(`INSERT INTO health_workouts (user_id, record_uuid, name, started_at, ended_at, meters) VALUES ($1, $2, 'running', $3, $4, 5000)`, [DEFAULT_USER_ID, `w${d}`, `2020-08-0${d}T07:00:00Z`, `2020-08-0${d}T07:30:00Z`]);
    for (const [name, n] of [['sleep early', 3], ['painting', 6]] as const) {
      const a = (await query(`SELECT id FROM mood_activity_groups WHERE user_id = $1 LIMIT 1`, [DEFAULT_USER_ID])).rows[0]?.id
        ?? (await query(`INSERT INTO mood_activity_groups (user_id, name) VALUES ($1, 'G') RETURNING id`, [DEFAULT_USER_ID])).rows[0].id;
      const act = (await query(`INSERT INTO mood_activities (group_id, name) VALUES ($1, $2) RETURNING id`, [a, name])).rows[0].id;
      for (let i = 1; i <= n; i++) {
        const mood = (await query(`INSERT INTO mood_checkins (user_id, mood, checked_in_at) VALUES ($1, 4, $2) RETURNING id`, [DEFAULT_USER_ID, `2020-08-1${i}T10:00:00Z`])).rows[0].id;
        await query(`INSERT INTO mood_checkin_activities VALUES ($1, $2)`, [mood, act]);
      }
    }

    await query(`INSERT INTO mood_checkins (user_id, mood, note, checked_in_at) VALUES ($1, 1, 'The worst of it, in full.', '2020-08-20')`, [DEFAULT_USER_ID]);
    await query(`INSERT INTO mood_checkins (user_id, mood, checked_in_at) SELECT $1, 2, d FROM generate_series('2020-09-01T10:00:00Z'::timestamptz, '2020-09-03T10:00:00Z', '1 day') d`, [DEFAULT_USER_ID]);
    // More than it takes to get the feel of an era: none of this is sent.

    const spoken = (await query(`INSERT INTO note_checkins (user_id, title, checked_in_at) VALUES ($1, 'Voice memo', '2020-10-20') RETURNING id`, [DEFAULT_USER_ID])).rows[0].id;
    await query(`INSERT INTO note_audio (user_id, note_id, filename, mime, bytes, sha256, status, transcript_text) VALUES ($1, $2, 'a.m4a', 'audio/mp4', 1, repeat('a', 64), 'done', 'I miss the pier. I miss all of it, really.')`, [DEFAULT_USER_ID, spoken]);
    await query(`UPDATE media_checkins SET notes = 'Watched it twice.' WHERE media_item_id = $1`, [film]);
    const films = (await query(`INSERT INTO media_lists (user_id, name) VALUES ($1, 'Comfort films') RETURNING id`, [DEFAULT_USER_ID])).rows[0].id;
    await query(`INSERT INTO media_list_items (list_id, media_item_id, rank) VALUES ($1, $2, 2)`, [films, film]);
    await query(`INSERT INTO venue_ratings (user_id, venue_id, rating) VALUES ($1, $2, 4)`, [DEFAULT_USER_ID, wall]);
    const best = (await query(`INSERT INTO music_lists (user_id, name) VALUES ($1, 'Best') RETURNING id`, [DEFAULT_USER_ID])).rows[0].id;
    await query(`INSERT INTO music_list_items (list_id, item_key, kind, title, artists, rank) SELECT $1, 'song:' || song_key, 'song', title, artists, 1 FROM music_scrobbles WHERE title = 'Neon Hour' LIMIT 1`, [best]);
    await query(`INSERT INTO plugin_checkins (user_id, plugin_id, checked_in_at, data) VALUES ($1, 'scuba', '2020-09-13', $2)`, [DEFAULT_USER_ID, JSON.stringify({ place: 'Pinnacle Reef', depth: 18, bottom_time: 40, buddy: 'Buddy Person', comments: 'saw an octopus' })]);
    await query(`INSERT INTO food_checkins (user_id, meal_type, recipe_name, notes, checked_in_at) VALUES ($1, 'dinner', 'Soup', 'far too much garlic', '2020-08-21')`, [DEFAULT_USER_ID]);
    await query(`INSERT INTO health_daily_totals (user_id, date, steps) SELECT $1, d::date, 9000 FROM generate_series('2020-08-01'::date, '2020-08-20', '1 day') d`, [DEFAULT_USER_ID]);

    const leaky = JSON.parse(studentReply('Two'));
    leaky.sections.life = 'She mends bells. She thinks: I should build the boat before I am old. She rows to Lisbon.';
    llm.replies = [readerReply('Settled.'), readerReply('Restless.'), loreReply('One', 'Two'), studentReply('One'), ...Array(3).fill(JSON.stringify(leaky))];
    await waitForJob((await request(app).post('/api/v1/music/band/draft').send({})).body.job.id);
    const [early, late, world, ...stories] = llm.prompts;
    expect(late).toContain('Lisbon, Portugal, September 2020 (for the first time): 1 day; went to Belem Tower.');
    expect(late).toContain('At Belem Tower, September 2020: Climbed it in the rain');
    expect(late).toContain('A new regular place: Climbing Wall');
    expect(late).toContain('Stopped going to Old Cafe');
    expect(late).toContain('Finished the film "The Long Swim" and loved it, November 2020.');
    expect(late).toContain('running: 6 times, 30 km in all; new since the era before.');
    expect(late).toContain('painting');
    for (let i = 1; i <= 9; i++) expect(late).toContain(`Thought number ${i}:`);
    // The next town over isn't a trip; sleep, and the worst days, are left out, but not the shape of the months.
    expect(late).not.toMatch(/Bradford|sleep early|The worst of it/);
    expect(late).toContain('Month by month: August 2020 3.7, September 2020 2.');
    expect(late).not.toMatch(/\[music\]|Voice memo|the pier|Comfort films|Watched it twice|rated 4|on their lists|Pinnacle Reef|Buddy Person|garlic|steps a day/);
    // Nothing was recorded before the first era, so nothing in it is "new".
    expect(early).toContain('Regular places: Old Cafe');
    expect(early).not.toContain('A new regular place');
    // From here on, only what it was like.
    expect(world).toContain('Restless.');
    expect(world).not.toMatch(/Lisbon|Leeds|Climbing Wall|Thought number|Long Swim/);
    expect(stories[0]).not.toMatch(/Leeds|Old Cafe|2020/);
    expect(stories[1]).not.toMatch(/Lisbon|Leeds|Climbing Wall|Thought number|Long Swim|2020/);
    // A story with something real in it is sent back twice, then cut.
    expect(stories).toHaveLength(4);
    expect(stories[2]).toContain('"Lisbon"');
    const view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.members[1].character.sections.life).toBe('She mends bells.');

    // A plan from before there was a universe is made again, even for one student, and its facts are forgotten.
    await query(`UPDATE music_band SET state = jsonb_set(state, '{lore}', '{"premise":"A real year.","threads":[],"members":{"e-2020-01":{"name":"One","setting":"Leeds","anchors":["Moved to Leeds."]}}}')`);
    llm.prompts = [];
    llm.replies = [readerReply('Settled.'), readerReply('Restless.'), loreReply('One', 'Two'), studentReply('One')];
    await waitForJob((await request(app).post('/api/v1/music/band/draft').send({ ids: ['e-2020-01'] })).body.job.id);
    expect(llm.prompts).toHaveLength(4);
    expect(llm.prompts[3]).not.toContain('A real year');
    expect(JSON.stringify((await query('SELECT state FROM music_band')).rows[0].state.lore)).not.toContain('Leeds');
  });

  it('gets the introduction ready, and keeps what the user writes of it', async () => {
    const B = '/api/v1/music/band';
    const cafe = (await query(`INSERT INTO venues (name, city, country, latitude, longitude) VALUES ('Harbour Cafe', 'Leeds', 'UK', 53.8, -1.55) RETURNING id`)).rows[0].id;
    for (let d = 1; d <= 4; d++) await query(`INSERT INTO checkins (user_id, venue_id, checked_in_at, checkin_timezone) VALUES ($1, $2, $3, 'UTC')`, [DEFAULT_USER_ID, cafe, `2020-08-0${d}T10:00:00Z`]);
    await request(app).patch(`${B}/intro`).send({ lines: { hello: 'Come in!' } }).expect(200);
    llm.prompts = [];
    llm.replies = [JSON.stringify({ students: [{ s: 1, n: 1, ask: 'Why this one?' }, { s: 2, n: 1, ask: 'And this?' }], moments: [{ id: 'hello', s: 1, ask: 'What do I say?' }, { id: 'secret', s: 1, ask: 'What are we?' }] })];
    const job = await waitForJob((await request(app).post(`${B}/draft`).send({ intro: true })).body.job.id);
    expect(job.status).toBe('completed');
    expect(llm.prompts).toHaveLength(1);
    expect(llm.prompts[0]).toContain('[a place] Harbour Cafe, 4 visits');
    const { intro } = (await request(app).get(B)).body.state;
    // The words were written before, and are as they were.
    expect(intro.lines).toMatchObject({ hello: 'Come in!', secret: '' });
    expect(intro.asks.puzzles['e-2020-07']).toMatchObject({ by: 'e-2020-07', ask: 'And this?' });
    // The guide's the newest, whoever the LLM said.
    expect(intro.asks.moments).toMatchObject({ hello: { by: 'e-2020-07' }, secret: { by: 'e-2020-01' } });
    expect((await request(app).patch(`${B}/intro`).send({ contact: { url: 'javascript:alert(1)' } })).status).toBe(400);
    const saved = (await request(app).patch(`${B}/intro`).send({ puzzles: { 'e-2020-07': 'Whose café is this?' } })).body;
    expect([saved.lines.hello, saved.puzzles]).toEqual(['Come in!', { 'e-2020-07': 'Whose café is this?' }]);
  });

  it('interviews the user about an era, tapes their words in the margin, and reads them for the next draft', async () => {
    const B = '/api/v1/music/band';
    const S = `${B}/characters/e-2020-07`;
    const cafe = (await query(`INSERT INTO venues (name, city, country, latitude, longitude) VALUES ('Harbour Cafe', 'Leeds', 'UK', 53.8, -1.55) RETURNING id`)).rows[0].id;
    for (let d = 1; d <= 4; d++) {
      const c = (await query(`INSERT INTO checkins (user_id, venue_id, checked_in_at, checkin_timezone) VALUES ($1, $2, $3, 'UTC') RETURNING id`, [DEFAULT_USER_ID, cafe, `2020-08-0${d}T10:00:00Z`])).rows[0].id;
      if (d < 3) await query(`INSERT INTO companions (user_id, checkin_type, checkin_id, name) VALUES ($1, 'location', $2, 'Sam Vale')`, [DEFAULT_USER_ID, c]);
    }
    await query(`INSERT INTO checkins (user_id, venue_id, checked_in_at, checkin_timezone) VALUES ($1, $2, '2020-02-01', 'UTC')`, [DEFAULT_USER_ID, cafe]);
    const theories = [1, 2, 3].map((i) => ({ text: `Theory ${i}`, reply: `Oh ${i}?` }));
    const reply = { hello: 'A box!', questions: [1, 2, 3, 4].map((n) => ({ n, ask: `What about this one?`, theories })), last: 'And?', bye: 'Bye.' };
    expect((await request(app).post(`${B}/draft`).send({ interview: true })).status).toBe(400);
    llm.replies = [JSON.stringify(reply)];
    expect((await waitForJob((await request(app).post(`${B}/draft`).send({ interview: true, ids: ['e-2020-07'] })).body.job.id)).status).toBe('completed');
    expect(llm.prompts[0]).toContain('A new kid');
    expect(llm.prompts[0]).toContain('[a song] Neon Hour, Synth Club · 60 plays');
    expect(llm.prompts[0]).toContain('[a place] Harbour Cafe, 4 visits');
    expect(llm.prompts[0]).toContain('[someone they were with] Sam Vale, together 2 times (in August 2020)');

    const { interview } = (await request(app).get(B)).body.members[1].character;
    const at = (title: string) => interview.questions.findIndex((q: any) => q.exhibit?.title === title);
    const answers = interview.questions.map(() => ({ pick: null, text: '' }));
    answers[at('Harbour Cafe')] = { pick: 2, text: 'We planned the boat there.' };
    expect((await request(app).put(`${S}/interview`).send({ id: 'other', answers })).status).toBe(409);
    expect((await request(app).put(`${S}/interview`).send({ id: interview.id, answers })).body.interview.answers).toEqual(answers);
    const closed = (await request(app).post(`${S}/interview/close`).send({ id: interview.id, answers, lines: [{ q: at('Harbour Cafe'), text: 'We planned the boat there.' }] })).body;
    expect(closed.captions).toMatchObject([{ exhibit: { kind: 'place', title: 'Harbour Cafe' }, text: 'We planned the boat there.' }]);
    expect(closed).toMatchObject({ note: '', interview: null });
    // Editing something else leaves it be.
    expect((await request(app).patch(S).send({ note: 'Good year.' })).body.captions).toHaveLength(1);

    // The reader has it all; the stories, none of it.
    llm.prompts = [];
    llm.replies = [readerReply('Settled.'), readerReply('Afloat.', [{ real: 'Harbour Cafe', about: 'Where plans were made.' }]), loreReply('One', 'Two'), studentReply('One'), studentReply('Two')];
    await waitForJob((await request(app).post(`${B}/draft`).send({})).body.job.id);
    expect(llm.prompts[1]).toContain('Good year.');
    expect(llm.prompts[1]).toContain('- Harbour Cafe (a place; 4 visits): "We planned the boat there." [Asked: "What about this one?" Of three joking guesses they tapped: "Theory 3"]');
    expect(llm.prompts.slice(3).join()).not.toMatch(/Harbour Cafe|planned the boat|Sam Vale/);
    const { character } = (await request(app).get(B)).body.members[1];
    expect(character.name).toBe('Two');
    expect(character.captions).toHaveLength(1);
    // Read already: redrafting a part doesn't read the era again.
    llm.prompts = [];
    llm.replies = [studentReply('Two')];
    await waitForJob((await request(app).post(`${B}/draft`).send({ ids: ['e-2020-07'], fields: ['life'] })).body.job.id);
    expect(llm.prompts).toHaveLength(1);
  });

  it('restyles everyone without touching their stories, or the looks the user chose', async () => {
    const wait = async (body: object) => waitForJob((await request(app).post('/api/v1/music/band/draft').send(body)).body.job.id);
    llm.replies = [loreReply('One', 'Two'), studentReply('One'), studentReply('Two')];
    await wait({});
    await request(app).patch('/api/v1/music/band/characters/e-2020-01').send({ look: { hair: 'locs', extras: ['chain', 'freckles', 'nope'] } });
    const look = { outfit: 'kimono', hair: 'wavy', build: 'round', height: 'tall', shoes: 'platforms', layer: 'none', pattern: 'dots', accessory: 'beret', extras: ['beanie', 'choker'], model: 'custom', finish: 'gold', hairColor2: 'pink' };
    llm.prompts = [];
    llm.replies = [JSON.stringify({ look, sections: { who: 'Changed.' } })];
    await wait({ fields: ['look'] });
    // One call: the first student's look is the user's, and no new world is needed.
    expect(llm.prompts).toHaveLength(1);
    expect(llm.prompts[0]).toContain('ONLY A NEW LOOK IS WANTED');
    const [a, b] = (await request(app).get('/api/v1/music/band')).body.members;
    expect(a.character.look).toMatchObject({ hair: 'locs', extras: ['chain', 'freckles'] });
    // (Two hats don't fit: the beanie goes.)
    expect(b.character.look).toMatchObject({ ...look, extras: ['choker'] });
    expect(b.character.sections.who).toBe('Sits by the window.');
  });

  it('opens a class file as the whole class, and saves one', async () => {
    const seat = (id: string, name: string, over: object = {}) => ({ id, kind: 'era', era: '', spans: [{ from: '2020-02-01', to: '2020-03-31' }, { from: '2020-08-01', to: '2020-08-31' }], song: { title: 'Elsewhere Song', artist: 'Nobody Played' }, name, sections: { who: `${name} hums.` }, ...over });
    const file = { format: 'band-class', version: 1, title: 'Room 9', subtitle: '', open_notes: false, members: [seat('seat-2', 'Bo'), seat('seat-1', 'Ada', { song: { title: 'river song', artist: 'folk duo' } }), seat('j-1', 'Pip', { kind: 'junior', spans: [], song: null })] };
    const B = '/api/v1/music/band';
    expect((await request(app).post(`${B}/file`).send({ file: { nope: 1 } })).status).toBe(400);
    const opened = (await request(app).post(`${B}/file`).send({ file })).body;
    // Only the file's own, in its order; the eras found in the plays step out.
    expect(opened.members.map((m: any) => m.character.name)).toEqual(['Bo', 'Ada', 'Pip']);
    // An era in two parts counts both, and not what's between.
    expect(opened.members[0].stats.plays).toBe(30);
    expect(opened.members[0].stats.top_songs[0]).toMatchObject({ title: 'Elsewhere Song', plays: 0 });
    expect(opened.members[1].stats.top_songs[0]).toMatchObject({ title: 'River Song', plays: 20 });
    expect(opened.members[0].auto.data).toContain('**Most played:** Folk Duo (20)');
    expect(opened.members[2].stats.plays).toBe(0);
    // Again would write over them.
    expect((await request(app).post(`${B}/file`).send({ file })).status).toBe(409);
    expect((await request(app).post(`${B}/file`).send({ file, replace: true })).status).toBe(200);
    // "Write the class" leaves what came in a file alone.
    await waitForJob((await request(app).post(`${B}/draft`).send({})).body.job.id);
    expect(llm.prompts).toHaveLength(0);
    // Nor does redrafting it.
    await waitForJob((await request(app).post(`${B}/draft`).send({ fresh: true })).body.job.id);
    expect(llm.prompts).toHaveLength(0);
    const saved = (await request(app).get(`${B}/file`)).body;
    expect(saved.members.map((m: any) => [m.id, m.kind, m.spans.length])).toEqual([['seat-2', 'era', 2], ['seat-1', 'era', 2], ['j-1', 'junior', 0]]);
    expect(saved.members[0].highlights).toHaveLength(3);
    // The eras are still there, for whoever wants them back.
    await request(app).patch(B).send({ cast_only: false });
    expect((await request(app).get(B)).body.members).toHaveLength(5);
  });

  it('adds a junior, written from their margin note when asked', async () => {
    const B = '/api/v1/music/band';
    const { id, view } = (await request(app).post(`${B}/cast`).send({ era: 'born one spring' })).body;
    expect(view.members.at(-1)).toMatchObject({ id, kind: 'junior', cast: { era: 'born one spring' }, character: { look: { form: 'child' } } });
    llm.replies = [loreReply('One', 'Two', 'Pip'), JSON.stringify({ ...JSON.parse(studentReply('Pip')), details: { Familiar: 'a spoon' }, blurb: 'Bangs things.' })];
    await waitForJob((await request(app).post(`${B}/draft`).send({ ids: [id] })).body.job.id);
    expect(llm.prompts[1]).toContain('a JUNIOR');
    const v = (await request(app).get(B)).body;
    expect(v.members.at(-1).character).toMatchObject({ name: 'Pip', details: [['Familiar', 'a spoon']], blurb: 'Bangs things.', look: { form: 'child' } });
    expect((await request(app).delete(`${B}/cast/${id}`)).body.members).toHaveLength(2);
  });

  it('records a bad reply on the student and refuses without an LLM', async () => {
    // The plan doesn't come out either: the stories are written without it.
    llm.replies = ['no', 'no', 'no', 'no', 'not json', 'still not json', 'nor this', 'nor this', studentReply('Fine')];
    const res = await request(app).post('/api/v1/music/band/draft').send({});
    const job = await waitForJob(res.body.job.id);
    expect(job.status).toBe('completed');
    const view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.members[0].character.draft_error).toMatch(/expected format/);
    expect(view.members[1].character.name).toBe('Fine');

    llm.configured = false;
    expect((await request(app).post('/api/v1/music/band/draft').send({})).status).toBe(400);
  });

  it('is only ever the signed-in user’s music', async () => {
    const other = await createTestUser('band-other');
    await plays('2015-01', '2015-03', 'Elsewhere', 'Not Mine', 5, other.id);
    const mine = (await request(app).get('/api/v1/music/band')).body;
    expect(mine.default_title).toBe('Room 2020');
    expect(JSON.stringify(mine)).not.toContain('Elsewhere');
    const theirs = (await request(app).get('/api/v1/music/band').set('Cookie', other.cookie)).body;
    expect(theirs.members.every((m: any) => !JSON.stringify(m).includes('Folk Duo'))).toBe(true);
  });

  it('survives backup and goes with Start Over', async () => {
    const { server } = await import('../../server');
    await request(app).patch('/api/v1/music/band/characters/e-2020-07').send({ name: 'Kept', note: 'n' });
    await request(app).patch('/api/v1/music/band').send({ title: 'Room X' });
    const payload = (await server.backupExport!({ user_id: DEFAULT_USER_ID } as any)) as any;
    expect(payload.band.characters['e-2020-07'].name).toBe('Kept');

    await server.deleteUserData!({ user_id: DEFAULT_USER_ID } as any);
    expect((await query(`SELECT 1 FROM music_band`)).rowCount).toBe(0);
    expect((await request(app).get('/api/v1/music/band')).body.members).toEqual([]);

    await server.backupImport!({ user_id: DEFAULT_USER_ID } as any, payload);
    const view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.state.title).toBe('Room X');
    expect(view.members.find((m: any) => m.id === 'e-2020-07').character.name).toBe('Kept');
  });

  it('backs up preview lookups (Apple URLs and "no match" only), and Start Over removes them', async () => {
    const { server } = await import('../../server');
    await query(
      `INSERT INTO music_previews (user_id, song_key, preview_url) VALUES
         ($1, 'a', 'https://audio-ssl.itunes.apple.com/p/a.m4a'), ($1, 'b', NULL)`,
      [DEFAULT_USER_ID],
    );
    const payload = (await server.backupExport!({ user_id: DEFAULT_USER_ID } as any)) as any;
    expect(payload.previews.map((p: any) => [p.song_key, p.preview_url])).toEqual([
      ['a', 'https://audio-ssl.itunes.apple.com/p/a.m4a'],
      ['b', null],
    ]);
    await server.deleteUserData!({ user_id: DEFAULT_USER_ID } as any);
    expect((await query('SELECT 1 FROM music_previews')).rowCount).toBe(0);

    payload.previews.push({ song_key: 'c', preview_url: 'https://evil.example/c.m4a', looked_up_at: null });
    await server.backupImport!({ user_id: DEFAULT_USER_ID } as any, payload);
    expect((await query('SELECT song_key, preview_url FROM music_previews ORDER BY song_key')).rows).toEqual([
      { song_key: 'a', preview_url: 'https://audio-ssl.itunes.apple.com/p/a.m4a' },
      { song_key: 'b', preview_url: null },
    ]);
  });

  it('adds a guest from picked songs, with stats of only those plays, and removes them', async () => {
    const pick = await request(app).get('/api/v1/music/band/pick').query({ from: '2020-01-01', to: '2020-12-31', q: 'neon' });
    expect(pick.status).toBe(200);
    expect(pick.body.songs.map((s: any) => s.title)).toEqual(['Neon Hour']);
    expect(pick.body.artists).toEqual([]);
    const all = await request(app).get('/api/v1/music/band/pick').query({ from: '2020-07-01', to: '2020-12-31' });
    expect(all.body.artists).toEqual([{ name: 'Synth Club', plays: 60 }]);
    expect((await request(app).get('/api/v1/music/band/pick').query({ from: 'x', to: '2020-01-01' })).status).toBe(400);

    const songKey = pick.body.songs[0].song_key;
    const res = await request(app).post('/api/v1/music/band/guests').send({ from: '2020-08-01', to: '2020-09-30', songs: [songKey], artists: [] });
    expect(res.status).toBe(201);
    const guest = res.body.view.members.find((m: any) => m.id === res.body.id);
    expect(guest).toMatchObject({ kind: 'guest', from: '2020-08-01', to: '2020-09-30' });
    expect(guest.stats.plays).toBe(20);
    expect(guest.stats.top_songs.map((s: any) => s.title)).toEqual(['Neon Hour']);
    expect((await request(app).post('/api/v1/music/band/guests').send({ from: '2020-08-01', to: '2020-09-30' })).status).toBe(400);

    // The LLM writes them like a student.
    llm.replies = [loreReply('A', 'B', 'C'), studentReply('Guest Star')];
    const job = await request(app).post('/api/v1/music/band/draft').send({ ids: [res.body.id] });
    await waitForJob(job.body.job.id);
    expect(llm.prompts[0]).toContain('GUEST PERFORMER');
    let view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.members.find((m: any) => m.id === res.body.id).character.name).toBe('C');

    // Widen them to the artist, all year.
    view = (await request(app).patch(`/api/v1/music/band/guests/${res.body.id}`).send({ from: '2020-01-01', to: '2020-12-31', songs: [], artists: ['synth club'] })).body;
    expect(view.members.find((m: any) => m.id === res.body.id).stats.plays).toBe(60);
    expect((await request(app).patch('/api/v1/music/band/guests/g-nope').send({ from: '2020-01-01' })).status).toBe(404);

    view = (await request(app).delete(`/api/v1/music/band/guests/${res.body.id}`)).body;
    expect(view.members.some((m: any) => m.kind === 'guest')).toBe(false);
    expect(view.state.characters[res.body.id]).toBeUndefined();
  });

  it('keeps the user’s catalog: switched-off choices leave the prompt and the drafts', async () => {
    const res = await request(app)
      .put('/api/v1/music/band/catalog')
      .send({ catalog: { instruments: { cello: { off: true }, flute: { label: 'Recorder', hint: 'school days' } }, kits: { nope: { off: true } } } });
    expect(res.body.catalog).toEqual({ instruments: { cello: { off: true }, flute: { label: 'Recorder', hint: 'school days' } } });
    llm.replies = [loreReply('One', 'Two'), studentReply('One'), studentReply('Two')];
    const job = await request(app).post('/api/v1/music/band/draft').send({});
    await waitForJob(job.body.job.id);
    expect(llm.systems[1]).not.toContain('cello');
    expect(llm.systems[1]).toContain('flute: Recorder (school days)');
    const view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.members[0].character.instrument).not.toBe('cello');
    expect(view.state.catalog.instruments.flute.label).toBe('Recorder');
  });
});
