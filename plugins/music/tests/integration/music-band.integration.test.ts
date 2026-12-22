import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// No network: song previews find nothing, and the LLM is a stand-in.
vi.mock('../../../../server/src/services/publicFetch', async (actual) => ({
  ...(await actual<object>()),
  fetchPublic: vi.fn(async () => ({ contentType: 'application/json', body: Buffer.from('{"results":[]}') })),
}));
const llm = vi.hoisted(() => ({ configured: true, replies: [] as string[], prompts: [] as string[], systems: [] as string[] }));
vi.mock('../../../../server/src/services/llmClient', async (actual) => ({
  ...(await actual<object>()),
  getLlmSettings: vi.fn(async () =>
    llm.configured ? { api_url: 'http://llm.invalid', model: 'm', reasoning_level: 'none', context_window: 32000, image_support: false } : null,
  ),
  callLlm: vi.fn(async (_l: unknown, system: string, user: string) => {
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
import { forgetBandStats } from '../../services/bandData';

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

const studentReply = (name: string) =>
  JSON.stringify({
    name,
    title: 'the quiet one',
    instrument: 'cello',
    look: { outfit: 'cardigan', hair: 'bun', hairColor: 'auburn', accessory: 'glasses' },
    scene: { kit: 'library', modifiers: ['night', 'rain', 'warm', 'books', 'cat'] },
    moods: [['wistful', 4]],
    sections: { who: 'Sits by the window.', life: 'Long walks.', music: 'Strings.', ending: 'Moves on.' },
  });

/** The shared fiction, written before any stories. */
const loreReply = (...names: string[]) =>
  JSON.stringify({
    premise: 'The band room is the only door left open after the city floated away.',
    threads: ['A cracked tuning fork, passed hand to hand.'],
    students: names.map((name, i) => ({ n: i + 1, name, setting: `Moon ${i + 1}`, legend: 'Looking for the last door.', ties: 'Owes the others a song.' })),
  });

describe('music: band class', () => {
  beforeAll(setupIntegrationDatabase);
  beforeEach(async () => {
    await resetIntegrationDatabase();
    forgetBandStats(DEFAULT_USER_ID);
    llm.configured = true;
    llm.replies = [];
    llm.prompts = [];
    llm.systems = [];
    await plays('2020-01', '2020-06', 'Folk Duo', 'River Song');
    await plays('2020-07', '2020-12', 'Synth Club', 'Neon Hour');
  });
  afterAll(teardownIntegrationDatabase);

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
    await request(app).patch('/api/v1/music/band/characters/e-2020-01').send({ name: 'Mine', note: 'The year I moved.' });
    llm.replies = [loreReply('Ignored', 'Ash Vale'), studentReply('Drafted One'), studentReply('Drafted Two')];
    const res = await request(app).post('/api/v1/music/band/draft').send({});
    expect(res.status).toBe(202);
    expect((await waitForJob(res.body.job.id)).status).toBe('completed');
    // The note steers the draft; people are never asked for.
    expect(llm.prompts[0]).toContain('The year I moved.');
    expect(llm.prompts[0]).toContain('Name (keep it): Mine.');
    expect(llm.prompts[1]).toContain('The year I moved.');
    expect(llm.prompts[1]).toContain('Folk Duo');
    // Every story is told inside the fiction the class shares, knowing the others in it.
    expect(llm.prompts[1]).toContain('A cracked tuning fork');
    expect(llm.prompts[1]).toContain('Setting: Moon 1');
    expect(llm.prompts[1]).toContain('Ash Vale: Moon 2');
    expect(llm.prompts[2]).toContain('Mine: Moon 1');
    let view = (await request(app).get('/api/v1/music/band')).body;
    const [a, b] = view.members;
    expect(a.character.name).toBe('Mine');
    expect(a.character.instrument).toBe('cello');
    expect(a.character.scene).toEqual({ kit: 'library', modifiers: ['night', 'rain', 'warm', 'books', 'cat'] });
    expect(a.character.sections.who).toBe('Sits by the window.');
    expect(b.character.name).toBe('Drafted Two');

    // Redraft one section, forced: the name the user wrote is replaced only when asked.
    llm.replies = [studentReply('Forced')];
    const again = await request(app).post('/api/v1/music/band/draft').send({ ids: ['e-2020-01'], fields: ['name'], force: true });
    await waitForJob(again.body.job.id);
    view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.members[0].character.name).toBe('Forced');
    expect(view.members[0].character.edited).not.toContain('name');
  });

  it('dreams the fiction up once, and again only when the whole class is rewritten', async () => {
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
    expect(llm.prompts[0]).toContain('One: Moon 1');
    // Everyone again: a new one.
    llm.prompts = [];
    llm.replies = [loreReply('Ada Reef', 'Bo Tarn'), studentReply('Ada Reef'), studentReply('Bo Tarn')];
    await draft({});
    expect(llm.prompts).toHaveLength(3);
    view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.state.lore.members['e-2020-01'].name).toBe('Ada Reef');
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

  it('records a bad reply on the student and refuses without an LLM', async () => {
    // The shared fiction doesn't come out either: the stories are written without it.
    llm.replies = ['no', 'no', 'not json', 'still not json', studentReply('Fine')];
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
    expect(view.members.find((m: any) => m.id === res.body.id).character.name).toBe('Guest Star');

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
