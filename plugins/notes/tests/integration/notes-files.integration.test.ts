import crypto from 'crypto';
import fs from 'fs';
import { ZipArchive } from 'archiver';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../../server/src/index';
import { pool, query } from '../../../../server/src/db';
import { noteFilePath, noteFilesDir } from '../../services/noteFiles';
import {
  DEFAULT_USER_ID,
  resetIntegrationDatabase,
  setupIntegrationDatabase,
  teardownIntegrationDatabase,
} from '../../../../server/tests/helpers/testDb';
import { createTestUser, type TestUser } from '../../../../server/tests/helpers/auth';

const app = createApp();
const sha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');

const createdUserIds = new Set<string>();
async function makeUser(name: string): Promise<TestUser> {
  const user = await createTestUser(name);
  createdUserIds.add(user.id);
  return user;
}

beforeAll(setupIntegrationDatabase);
afterAll(async () => {
  for (const id of [DEFAULT_USER_ID, ...createdUserIds]) fs.rmSync(noteFilesDir(id), { recursive: true, force: true });
  await teardownIntegrationDatabase();
});

/** Read a response body as raw bytes. */
function binary(req: request.Test): Promise<request.Response> {
  return req.buffer(true).parse((res, cb) => {
    const parts: Buffer[] = [];
    res.on('data', (c: Buffer) => parts.push(c));
    res.on('end', () => cb(null, Buffer.concat(parts)));
  });
}

function makeZip(files: Record<string, string>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const archive = new ZipArchive({ zlib: { level: 6 } });
    const parts: Buffer[] = [];
    archive.on('data', (c: Buffer) => parts.push(c));
    archive.on('end', () => resolve(Buffer.concat(parts)));
    archive.on('error', reject);
    for (const [name, content] of Object.entries(files)) archive.append(content, { name });
    archive.finalize().catch(reject);
  });
}

const fetchBackup = () => binary(request(app).get('/api/v1/backup/export')).then((r) => r.body as Buffer);

async function createNote(body: Record<string, unknown>) {
  const res = await request(app).post('/api/v1/notes/checkins')
    .send({ checked_in_at: '2024-04-04T10:00:00Z', checkin_timezone: 'UTC', ...body });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

describe('note files: attach, download, remove', () => {
  let other: TestUser;
  beforeEach(async () => {
    await resetIntegrationDatabase();
    fs.rmSync(noteFilesDir(DEFAULT_USER_ID), { recursive: true, force: true });
    other = await makeUser('other');
  });

  it('attaches files of any type, lists and serves them as downloads, and counts them on the timeline', async () => {
    const noteId = await createNote({ title: 'Trip receipts' });
    const pdf = Buffer.from('%PDF-1.4 fake');
    const html = Buffer.from('<script>alert(1)</script>');
    const up = await request(app).post(`/api/v1/notes/checkins/${noteId}/files`)
      .attach('files', pdf, { filename: 'Résumé.pdf', contentType: 'application/pdf' })
      .attach('files', html, { filename: 'page.html', contentType: 'text/html' });
    expect(up.status).toBe(201);
    expect(up.body.map((f: { filename: string; position: number; bytes: number }) => [f.filename, f.position, f.bytes]))
      .toEqual([['Résumé.pdf', 0, pdf.length], ['page.html', 1, html.length]]);
    expect(up.body[0].sha256).toBe(sha(pdf));

    const note = await request(app).get(`/api/v1/notes/checkins/${noteId}`);
    expect(note.body.files.map((f: { filename: string }) => f.filename)).toEqual(['Résumé.pdf', 'page.html']);

    const dl = await binary(request(app).get(`/api/v1/notes/files/${up.body[1].id}`));
    expect(dl.status).toBe(200);
    expect(Buffer.compare(dl.body, html)).toBe(0);
    // Never rendered as a page of this site.
    expect(dl.headers['content-disposition']).toBe(`attachment; filename="page.html"; filename*=UTF-8''page.html`);
    expect(dl.headers['x-content-type-options']).toBe('nosniff');

    const timeline = await request(app).get('/api/v1/timeline');
    const card = (timeline.body.checkins ?? timeline.body).find((c: { id: string }) => c.id === noteId);
    expect(Number(card.data.file_count)).toBe(2);
  });

  it("keeps files private to their owner", async () => {
    const noteId = await createNote({ title: 'Mine' });
    const up = await request(app).post(`/api/v1/notes/checkins/${noteId}/files`).attach('files', Buffer.from('x'), 'a.txt');
    const fileId = up.body[0].id as string;
    expect((await request(app).get(`/api/v1/notes/files/${fileId}`).set('Cookie', other.cookie)).status).toBe(404);
    expect((await request(app).delete(`/api/v1/notes/files/${fileId}`).set('Cookie', other.cookie)).status).toBe(404);
    expect((await request(app).get(`/api/v1/notes/checkins/${noteId}/files`).set('Cookie', other.cookie)).status).toBe(404);
    expect((await request(app).post(`/api/v1/notes/checkins/${noteId}/files`).set('Cookie', other.cookie)
      .attach('files', Buffer.from('y'), 'b.txt')).status).toBe(404);
    expect((await query('SELECT COUNT(*)::int AS n FROM note_files')).rows[0].n).toBe(1);
  });

  it('lets a note be just a file, but not lose its only content', async () => {
    // The form saves first (announcing the files), then uploads them.
    expect((await request(app).post('/api/v1/notes/checkins').send({ title: '', body: '' })).status).toBe(400);
    const noteId = await createNote({ title: '', body: '', pending_files: true });
    const up = await request(app).post(`/api/v1/notes/checkins/${noteId}/files`).attach('files', Buffer.from('data'), 'only.bin');
    const fileId = up.body[0].id as string;
    // Editing the empty note is fine while the file is there.
    expect((await request(app).put(`/api/v1/notes/checkins/${noteId}`).send({ title: '', body: '', checked_in_at: '2024-04-04T10:00:00Z' })).status).toBe(200);
    expect((await request(app).delete(`/api/v1/notes/files/${fileId}`)).status).toBe(409);

    // With text it can go, and the stored file goes with it.
    await request(app).put(`/api/v1/notes/checkins/${noteId}`).send({ title: 'Now titled', body: '', checked_in_at: '2024-04-04T10:00:00Z' });
    expect((await request(app).delete(`/api/v1/notes/files/${fileId}`)).status).toBe(200);
    expect(fs.existsSync(noteFilePath(DEFAULT_USER_ID, fileId))).toBe(false);
  });

  it('removes stored files when the note is deleted', async () => {
    const noteId = await createNote({ title: 'Temp' });
    const up = await request(app).post(`/api/v1/notes/checkins/${noteId}/files`).attach('files', Buffer.from('bye'), 'x.txt');
    const path = noteFilePath(DEFAULT_USER_ID, up.body[0].id);
    expect(fs.existsSync(path)).toBe(true);
    expect((await request(app).delete(`/api/v1/notes/checkins/${noteId}`)).status).toBe(200);
    await new Promise((r) => setTimeout(r, 50));
    expect(fs.existsSync(path)).toBe(false);
  });

  it('round-trips files through a real backup, idempotently and into another account', async () => {
    const data = crypto.randomBytes(4000);
    const noteId = await createNote({ title: 'Archive' });
    const up = await request(app).post(`/api/v1/notes/checkins/${noteId}/files`).attach('files', data, { filename: 'export.zip', contentType: 'application/zip' });
    const fileId = up.body[0].id as string;
    const zip = await fetchBackup();

    // Wipe the note and its file, then restore.
    await request(app).delete(`/api/v1/notes/checkins/${noteId}`);
    await new Promise((r) => setTimeout(r, 50));
    expect(fs.existsSync(noteFilePath(DEFAULT_USER_ID, fileId))).toBe(false);
    const res = await request(app).post('/api/v1/backup/import').attach('file', zip, 'backup.zip');
    expect(res.status).toBe(200);
    expect(res.body.errors).toEqual([]);
    const back = await binary(request(app).get(`/api/v1/notes/files/${fileId}`));
    expect(Buffer.compare(back.body, data)).toBe(0);
    expect((await request(app).get(`/api/v1/notes/checkins/${noteId}`)).body.files[0]).toMatchObject({ filename: 'export.zip', mime: 'application/zip' });

    // Restoring again adds nothing.
    const again = await request(app).post('/api/v1/backup/import').attach('file', zip, 'backup.zip');
    expect(again.body.errors).toEqual([]);
    expect((await query('SELECT COUNT(*)::int AS n FROM note_files')).rows[0].n).toBe(1);

    // Another account restoring the same backup doesn't get this user's file.
    await request(app).post('/api/v1/backup/import').set('Cookie', other.cookie).attach('file', zip, 'backup.zip');
    expect((await request(app).get(`/api/v1/notes/files/${fileId}`).set('Cookie', other.cookie)).status).toBe(404);
  });

  it('removes files on start-over', async () => {
    const noteId = await createNote({ title: 'Gone soon' });
    await request(app).post(`/api/v1/notes/checkins/${noteId}/files`).attach('files', Buffer.from('z'), 'z.txt');
    const { deletePluginData } = await import('../../../../server/src/plugins/backup');
    const client = await pool.connect();
    try {
      await deletePluginData(client, DEFAULT_USER_ID, ['notes']);
    } finally {
      client.release();
    }
    expect((await query('SELECT COUNT(*)::int AS n FROM note_files')).rows[0].n).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// LinkedIn export import
// ---------------------------------------------------------------------------

const SHARES = [
  'Date,ShareLink,ShareCommentary,SharedUrl,MediaUrl,Visibility',
  '2026-09-17 16:21:48,https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A1,"First para ""',
  '""""',
  '""Second para","https://example.com/a","",MEMBER_NETWORK',
  '2011-06-17 01:54:06,https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A2,"Just joined LinkedIn!","","",MEMBER_NETWORK',
  '2026-10-01 10:00:00,https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A3,"","https://example.com/repost","",MEMBER_NETWORK',
].join('\n');

const ARTICLE = `<html><head><title>On Values</title></head><body>
  <h1><a href="https://www.linkedin.com/pulse/values">On Values</a></h1>
  <p class="created">Created on 2022-05-09 14:07</p>
  <p class="published">Published on 2022-05-09 14:27</p>
  <div><p>Values matter.</p></div></body></html>`;

const RECS = [
  'First Name,Last Name,Company,Job Title,Text,Creation Date,Status',
  'Robin,Wilson,Acme,Engineer,"A joy to work with.",07/20/22 10:13 AM,VISIBLE',
].join('\n');

const exportZip = () => makeZip({
  'Complete_LinkedInDataExport_12-08-2026/Profile.csv': 'First Name,Last Name\nA,B\n',
  'Complete_LinkedInDataExport_12-08-2026/Shares.csv': SHARES,
  'Complete_LinkedInDataExport_12-08-2026/Articles/Articles/values.html': ARTICLE,
  'Complete_LinkedInDataExport_12-08-2026/Recommendations_Received.csv': RECS,
  '__MACOSX/Complete_LinkedInDataExport_12-08-2026/._Shares.csv': 'junk',
});
const ZIP_NAME = 'Complete_LinkedInDataExport_12-08-2026.zip';

describe('LinkedIn export import', () => {
  beforeEach(async () => {
    await resetIntegrationDatabase();
    fs.rmSync(noteFilesDir(DEFAULT_USER_ID), { recursive: true, force: true });
  });

  const preview = (zip: Buffer, name = ZIP_NAME) => request(app).post('/api/v1/import/notes/linkedin/preview')
    .field('fallback_timezone', 'America/Chicago').attach('file', zip, name);
  const run = (zip: Buffer, fields: Record<string, string>) => {
    let req = request(app).post('/api/v1/import/notes/linkedin').field('fallback_timezone', 'America/Chicago');
    for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
    return req.attach('file', zip, ZIP_NAME);
  };

  it('previews posts, articles and recommendations, then imports them with one tag and keeps the export', async () => {
    const zip = await exportZip();
    const p = await preview(zip);
    expect(p.status).toBe(200);
    expect(p.body).toMatchObject({
      filename: ZIP_NAME, export_date: '2026-12-08', file_count: 4, default_tag: 'Imported from LinkedIn',
      total: 4, selected: 4, duplicate_count: 0, skipped_reposts: 1, existing_archive_note_id: null,
      counts: { share: 2, article: 1, recommendation_received: 1, recommendation_given: 0 },
    });
    expect(p.body.rows.map((r: { title: string }) => r.title))
      .toEqual(['Shared on LinkedIn', 'Shared on LinkedIn', 'On Values', 'Recommendation Received']);
    expect(p.body.rows[0]).not.toHaveProperty('body');

    // Untick the 2011 post; import the rest and keep the export.
    const res = await run(zip, { selected: JSON.stringify([0, 2, 3]), tag: 'Imported from LinkedIn', keep_archive: 'true' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ imported: 3, skipped: 1 });
    expect(res.body.archive_note_id).toBeTruthy();

    const rows = (await query(
      `SELECT n.title, n.body, n.checked_in_at, n.checkin_timezone, n.source, n.source_filename, n.source_ref,
              (SELECT array_agg(t.name) FROM note_tag_links l JOIN note_tags t ON t.id = l.tag_id WHERE l.note_id = n.id) AS tags
         FROM note_checkins n ORDER BY n.checked_in_at`,
    )).rows;
    expect(rows.map((r) => r.title)).toEqual(['On Values', 'Recommendation Received', 'Shared on LinkedIn', 'LinkedIn data export (2026-12-08)']);
    for (const r of rows) expect(r.tags).toEqual(['Imported from LinkedIn']);
    const post = rows[2];
    expect(post.checked_in_at.toISOString()).toBe('2026-09-17T16:21:48.000Z');
    expect(post.body).toContain('First para\n\nSecond para');
    expect(post.body).toContain('- Shared link: <https://example.com/a>');
    expect(post).toMatchObject({ source: 'import', source_filename: 'LinkedIn export: Shares.csv', checkin_timezone: 'America/Chicago' });
    expect(rows[1].body).toContain('**From:** Robin Wilson — Engineer at Acme');
    expect(rows[1].checked_in_at.toISOString()).toBe('2022-07-20T10:13:00.000Z');

    // The archive note carries the uploaded .zip, byte for byte, and says what came of it.
    const archive = await request(app).get(`/api/v1/notes/checkins/${res.body.archive_note_id}`);
    expect(archive.body.body).toContain('- 1 post\n- 1 article\n- 1 recommendation received');
    expect(archive.body.files).toHaveLength(1);
    expect(archive.body.files[0]).toMatchObject({ filename: ZIP_NAME, mime: 'application/zip', bytes: zip.length, sha256: sha(zip) });
    const dl = await binary(request(app).get(`/api/v1/notes/files/${archive.body.files[0].id}`));
    expect(Buffer.compare(dl.body, zip)).toBe(0);

    // A fresh look at the same export: what was imported is unticked, and the archive is recognized.
    const again = await preview(zip);
    expect(again.body.rows.map((r: { duplicate: string | null }) => r.duplicate)).toEqual(['imported', null, 'imported', 'imported']);
    expect(again.body.selected).toBe(1);
    expect(again.body.existing_archive_note_id).toBe(res.body.archive_note_id);
  });

  it('can keep just the export, with nothing ticked and no tag', async () => {
    const zip = await exportZip();
    const res = await run(zip, { selected: '[]', tag: '', keep_archive: 'true' });
    expect(res.status).toBe(200);
    expect(res.body.imported).toBe(0);
    const notes = (await query('SELECT title, body FROM note_checkins')).rows;
    expect(notes).toHaveLength(1);
    expect(notes[0].body).toContain('Nothing from it was imported as notes.');
    expect((await query('SELECT COUNT(*)::int AS n FROM note_tag_links')).rows[0].n).toBe(0);
  });

  it('refuses an empty request, a non-zip, a broken zip and a zip that is not a LinkedIn export', async () => {
    const zip = await exportZip();
    expect((await run(zip, { selected: '[]', keep_archive: 'false' })).status).toBe(400);
    const txt = await request(app).post('/api/v1/import/notes/linkedin/preview').attach('file', Buffer.from('x'), 'notes.txt');
    expect(txt.status).toBe(400);
    expect(txt.body.error).toMatch(/not a \.zip/);
    const broken = await preview(Buffer.from('definitely not a zip'), 'broken.zip');
    expect(broken.status).toBe(400);
    expect(broken.body.error).toMatch(/readable \.zip/);
    const other = await preview(await makeZip({ 'photos/a.txt': 'hi' }), 'photos.zip');
    expect(other.status).toBe(400);
    expect(other.body.error).toMatch(/LinkedIn data export/);
    expect((await query('SELECT COUNT(*)::int AS n FROM note_checkins')).rows[0].n).toBe(0);
  });

  it('backs up and restores the archive note with its .zip', async () => {
    const zip = await exportZip();
    const res = await run(zip, { selected: '[]', tag: 'Imported from LinkedIn', keep_archive: 'true' });
    const archiveId = res.body.archive_note_id as string;
    const backup = await fetchBackup();
    await request(app).delete(`/api/v1/notes/checkins/${archiveId}`);
    await new Promise((r) => setTimeout(r, 50));
    const restored = await request(app).post('/api/v1/backup/import').attach('file', backup, 'backup.zip');
    expect(restored.body.errors).toEqual([]);
    const note = await request(app).get(`/api/v1/notes/checkins/${archiveId}`);
    expect(note.body.tags.map((t: { name: string }) => t.name)).toEqual(['Imported from LinkedIn']);
    const dl = await binary(request(app).get(`/api/v1/notes/files/${note.body.files[0].id}`));
    expect(Buffer.compare(dl.body, zip)).toBe(0);
  });

  it('keeps source_ref through a backup, so a restored library still recognizes imported posts', async () => {
    const zip = await exportZip();
    await run(zip, { selected: '[0]', tag: '', keep_archive: 'false' });
    const backup = await fetchBackup();
    await query('DELETE FROM note_checkins');
    await request(app).post('/api/v1/backup/import').attach('file', backup, 'backup.zip');
    const p = await preview(zip);
    expect(p.body.rows[0].duplicate).toBe('imported');
  });
});
