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

/** The plan for the class, made before any stories. */
const loreReply = (...names: string[]) =>
  JSON.stringify({
    premise: 'Someone who keeps moving and keeps the same songs.',
    threads: ['A cracked tuning fork, passed hand to hand.'],
    students: names.map((name, i) => ({ n: i + 1, name, setting: `Town ${i + 1}`, arc: 'Learned to leave.', twist: 'Their shadow keeps time.', ties: 'Owes the others a song.' })),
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
    // Every story follows the plan for the class, knowing the others in it, from true facts.
    expect(llm.prompts[1]).toContain('A cracked tuning fork');
    expect(llm.prompts[1]).toContain('Where: Town 1');
    expect(llm.prompts[1]).toContain('Ash Vale: Town 2');
    expect(llm.prompts[2]).toContain('Mine: Town 1');
    expect(llm.prompts[1]).toContain('ANCHORS');
    expect(llm.prompts[1]).toContain('Played Folk Duo more than anyone');
    expect(llm.prompts[2]).toContain('No longer among their favourites: Folk Duo');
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

  it('plans the class once, and again only when the whole class is rewritten', async () => {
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
    expect(llm.prompts[0]).toContain('One: Town 1');
    // Everyone again: a new one.
    llm.prompts = [];
    llm.replies = [loreReply('Ada Reef', 'Bo Tarn'), studentReply('Ada Reef'), studentReply('Bo Tarn')];
    await draft({});
    expect(llm.prompts).toHaveLength(3);
    view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.state.lore.members['e-2020-01'].name).toBe('Ada Reef');
  });

  it('builds the stories on what really happened, and on what changed', async () => {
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

    // The second era has more facts than anchors, so the model chooses: by number, and only ones that exist.
    llm.replies = [JSON.stringify({ picks: [2, 999, 1, 3] }), loreReply('One', 'Two'), studentReply('One'), studentReply('Two')];
    await waitForJob((await request(app).post('/api/v1/music/band/draft').send({})).body.job.id);
    expect(llm.prompts).toHaveLength(4);
    const [choosing, planning, first, second] = llm.prompts;
    expect(choosing).toContain('Lisbon, Portugal, September 2020 (for the first time): 1 day; went to Belem Tower.');
    expect(choosing).toContain('At Belem Tower, September 2020: Climbed it in the rain');
    expect(choosing).toContain('A new regular place: Climbing Wall');
    expect(choosing).toContain('Stopped going to Old Cafe');
    expect(choosing).toContain('Finished the film "The Long Swim" and loved it, November 2020.');
    expect(choosing).toContain('running: 6 times, 30 km in all; new since the era before.');
    expect(choosing).toContain('painting');
    for (let i = 1; i <= 9; i++) expect(choosing).toContain(`Thought number ${i}:`);
    // The next town over isn't a trip, and sleep is left out.
    expect(choosing).not.toContain('Bradford');
    expect(choosing).not.toMatch(/sleep early/);
    expect(planning).toContain('Lisbon, Portugal');
    expect(planning).toContain('Living around Leeds, UK: students 1, 2');
    // Nothing was recorded before the first era, so nothing in it is "new".
    expect(first).toContain('Regular places: Old Cafe');
    expect(first).not.toContain('A new regular place');
    expect(second).toMatch(/ANCHORS[\s\S]*Lisbon[\s\S]*THE MUSIC/);
    expect(second.match(/Lisbon, Portugal, September/g)).toHaveLength(1);
    const view = (await request(app).get('/api/v1/music/band')).body;
    expect(view.state.lore.members['e-2020-07'].anchors).toHaveLength(3);

    // A plan from before plans had anchors is made again, even for one student.
    await query(`UPDATE music_band SET state = jsonb_set(state, '{lore}', '{"premise":"A moon.","threads":[],"members":{"e-2020-01":{"name":"One","setting":"Moon"}}}')`);
    llm.prompts = [];
    llm.replies = ['{"picks":[1,2,3]}', loreReply('One', 'Two'), studentReply('One')];
    await waitForJob((await request(app).post('/api/v1/music/band/draft').send({ ids: ['e-2020-01'] })).body.job.id);
    expect(llm.prompts).toHaveLength(3);
    expect(llm.prompts.join()).not.toContain('Moon');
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
    // The plan doesn't come out either: the stories are written without it.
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
