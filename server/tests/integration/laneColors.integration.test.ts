/**
 * 3D Timeline lane colours: saved per account, validated, sent with every
 * share the owner gives (so a partner's track shows in their colours), and
 * carried by backups.
 */

import request from 'supertest';
import { describe, expect, beforeAll, beforeEach, afterAll, it } from 'vitest';
import { createApp } from '../../src/index';
import { resetIntegrationDatabase, setupIntegrationDatabase, teardownIntegrationDatabase } from '../helpers/testDb';
import { createTestUser, type TestUser } from '../helpers/auth';

const app = createApp();

function binaryParser(res: any, callback: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

const CUSTOM = { theme: 'custom', custom: { photos: '#112233', food: '#abcdef' } };

describe('3D Timeline lane colours', () => {
  let b: TestUser;

  beforeAll(async () => {
    await setupIntegrationDatabase();
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    b = await createTestUser('bee');
  });

  afterAll(async () => {
    await teardownIntegrationDatabase();
  });

  it('defaults to by-type, saves a choice, and leaves it alone on unrelated updates', async () => {
    expect((await request(app).get('/api/v1/settings')).body.lane_colors).toEqual({ theme: 'default' });

    const put = await request(app).put('/api/v1/settings').send({ lane_colors: { theme: 'pastel' } });
    expect(put.status).toBe(200);
    expect(put.body.lane_colors).toEqual({ theme: 'pastel' });

    await request(app).put('/api/v1/settings').send({ distance_unit: 'imperial' });
    expect((await request(app).get('/api/v1/settings')).body.lane_colors).toEqual({ theme: 'pastel' });

    await request(app).put('/api/v1/settings').send({ lane_colors: CUSTOM });
    expect((await request(app).get('/api/v1/settings')).body.lane_colors).toEqual(CUSTOM);
  });

  it('rejects unknown themes, bad hex colours and bad lane ids', async () => {
    for (const lane_colors of [
      { theme: 'neon-dreams' },
      { theme: 'custom', custom: { food: 'orange' } },
      { theme: 'custom', custom: { food: '#abc' } },
      { theme: 'custom', custom: { 'Bad Lane!': '#aabbcc' } },
      'pastel',
    ]) {
      const res = await request(app).put('/api/v1/settings').send({ lane_colors });
      expect(res.status, JSON.stringify(lane_colors)).toBe(400);
    }
    expect((await request(app).get('/api/v1/settings')).body.lane_colors).toEqual({ theme: 'default' });
  });

  it("sends the owner's colours with each share, and updates them when the owner changes them", async () => {
    await request(app).put('/api/v1/settings').send({ lane_colors: CUSTOM });
    expect((await request(app).post('/api/v1/sharing/outgoing').send({ username: 'bee', all_types: true })).status).toBe(201);

    const theirs = await request(app).get('/api/v1/sharing').set('Cookie', b.cookie);
    expect(theirs.body.incoming[0].lane_colors).toEqual(CUSTOM);

    await request(app).put('/api/v1/settings').send({ lane_colors: { theme: 'sunset' } });
    const again = await request(app).get('/api/v1/sharing').set('Cookie', b.cookie);
    expect(again.body.incoming[0].lane_colors).toEqual({ theme: 'sunset' });

    // The grantee's own choice doesn't leak the other way.
    await request(app).put('/api/v1/settings').set('Cookie', b.cookie).send({ lane_colors: { theme: 'vivid' } });
    expect((await request(app).get('/api/v1/sharing')).body.incoming).toEqual([]);
    expect((await request(app).get('/api/v1/settings')).body.lane_colors).toEqual({ theme: 'sunset' });
  });

  it('shows an owner who never chose as the default', async () => {
    await request(app).post('/api/v1/sharing/outgoing').send({ username: 'bee', all_types: true });
    const theirs = await request(app).get('/api/v1/sharing').set('Cookie', b.cookie);
    expect(theirs.body.incoming[0].lane_colors).toEqual({ theme: 'default' });
  });

  it('round-trips through a backup', async () => {
    await request(app).put('/api/v1/settings').send({ lane_colors: CUSTOM });
    const exported = await request(app).get('/api/v1/backup/export').buffer(true).parse(binaryParser);
    expect(exported.status).toBe(200);

    const restore = await request(app)
      .post('/api/v1/backup/import')
      .set('Cookie', b.cookie)
      .attach('file', exported.body as Buffer, { filename: 'backup.zip', contentType: 'application/zip' });
    expect(restore.status).toBe(200);
    expect((await request(app).get('/api/v1/settings').set('Cookie', b.cookie)).body.lane_colors).toEqual(CUSTOM);
  });
});
