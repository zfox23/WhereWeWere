/**
 * Band Class routes (a Data Toy), mounted on the Music plugin's /music router:
 *
 *   GET    /band                      the class: members with stats and characters
 *   PATCH  /band                      { title?, subtitle? }
 *   PUT    /band/segments             { segments: [{ id, start: YYYY-MM, kind }] } -> the class
 *   POST   /band/segments/reset       back to detected eras -> the class
 *   PATCH  /band/characters/:id       a student's fields (the ones sent become the user's) and note
 *   POST   /band/draft                { ids?, fields?, force?, onlyNew? } -> { job }: the LLM writes them
 *   GET    /band/pick                 ?from&to&q: songs and artists played then, to make a guest from
 *   POST   /band/guests               { from, to, songs, artists } -> the class (with the new guest)
 *   PATCH  /band/guests/:id           { from?, to?, songs?, artists? } -> the class
 *   DELETE /band/guests/:id           -> the class
 *   PUT    /band/catalog              { catalog }: items off for the LLM, the user's labels and hints
 *
 * Only the signed-in user's own plays and life feed it.
 */

import type { Request, Response, Router } from 'express';
import type { PluginJobDefinition } from 'wwp-shared';
import { currentUserId } from '../../server/src/auth/context';
import { startJob } from '../../server/src/services/jobs';
import { getLlmSettings } from '../../server/src/services/llmClient';
import { randomBytes } from 'crypto';
import {
  characterOf,
  cleanText,
  editedFieldsOf,
  isDay,
  isSegmentId,
  LIMITS,
  sanitizeCatalog,
  sanitizeCharacter,
  sanitizeGuest,
  sanitizeSegments,
} from './band/state';
import { pickCandidates, updateBandState } from './services/bandData';
import { parseDraftParams, runBandDraft } from './services/bandDraft';
import { BAND_DRAFT_JOB, getBandView } from './services/bandView';

export const BAND_DRAFT_JOB_DEFINITION: PluginJobDefinition = {
  jobType: BAND_DRAFT_JOB,
  handler: (ctx) => runBandDraft(ctx),
};

function fail(res: Response, err: unknown, what: string) {
  console.error(`Error ${what}:`, err);
  res.status(500).json({ error: `Failed ${what}` });
}

const body = (req: Request) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? (req.body as Record<string, unknown>) : {});

export function mountBandRoutes(router: Router): void {
  router.get('/band', async (_req, res) => {
    try {
      res.json(await getBandView(currentUserId()));
    } catch (err) {
      fail(res, err, 'loading the band class');
    }
  });

  router.patch('/band', async (req, res) => {
    try {
      const b = body(req);
      const state = await updateBandState(currentUserId(), (s) => {
        if ('title' in b) s.title = cleanText(b.title, LIMITS.title) || null;
        if ('subtitle' in b) s.subtitle = cleanText(b.subtitle, LIMITS.subtitle) || null;
      });
      res.json({ title: state.title, subtitle: state.subtitle });
    } catch (err) {
      fail(res, err, 'saving the band class');
    }
  });

  router.put('/band/segments', async (req, res) => {
    try {
      const segments = sanitizeSegments(body(req).segments);
      if (!segments) return res.status(400).json({ error: 'segments must be a list of { id, start: YYYY-MM, kind }' });
      await updateBandState(currentUserId(), (s) => {
        s.segments = segments;
      });
      res.json(await getBandView(currentUserId()));
    } catch (err) {
      fail(res, err, 'saving the eras');
    }
  });

  router.post('/band/segments/reset', async (_req, res) => {
    try {
      await updateBandState(currentUserId(), (s) => {
        s.segments = null;
      });
      res.json(await getBandView(currentUserId()));
    } catch (err) {
      fail(res, err, 'resetting the eras');
    }
  });

  router.patch('/band/characters/:id', async (req, res) => {
    try {
      const id = req.params.id;
      if (!isSegmentId(id)) return res.status(400).json({ error: 'Unknown student' });
      const patch = body(req);
      const state = await updateBandState(currentUserId(), (s) => {
        const current = characterOf(s, id);
        const look = patch.look && typeof patch.look === 'object' ? { ...current.look, ...(patch.look as object) } : current.look;
        const scene = patch.scene && typeof patch.scene === 'object' ? { ...current.scene, ...(patch.scene as object) } : current.scene;
        const sections =
          patch.sections && typeof patch.sections === 'object' ? { ...current.sections, ...(patch.sections as object) } : current.sections;
        const next = sanitizeCharacter({ ...current, ...pick(patch), look, scene, sections, edited: current.edited }, current);
        next.edited = [...new Set([...current.edited, ...editedFieldsOf(patch)])];
        s.characters[id] = next;
      });
      res.json(state.characters[id]);
    } catch (err) {
      fail(res, err, 'saving the student');
    }
  });

  router.post('/band/draft', async (req, res) => {
    try {
      const userId = currentUserId();
      if (!(await getLlmSettings(userId))) {
        return res.status(400).json({ error: 'Set up the LLM integration in Settings › Integrations first.' });
      }
      const result = await startJob(userId, BAND_DRAFT_JOB_DEFINITION, { ...parseDraftParams(body(req)) });
      if ('conflict' in result) return res.status(409).json({ error: 'The class is already being written.', job_id: result.conflict });
      res.status(202).json({ job: result.job });
    } catch (err) {
      fail(res, err, 'starting the draft');
    }
  });

  router.get('/band/pick', async (req, res) => {
    try {
      const { from, to } = req.query;
      if (!isDay(from) || !isDay(to)) return res.status(400).json({ error: 'from and to must be YYYY-MM-DD' });
      const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : '';
      res.json(await pickCandidates(currentUserId(), from <= to ? from : to, from <= to ? to : from, q));
    } catch (err) {
      fail(res, err, 'loading songs to pick from');
    }
  });

  router.post('/band/guests', async (req, res) => {
    try {
      const id = `g-${randomBytes(5).toString('hex')}`;
      const guest = sanitizeGuest({ ...body(req), id });
      if (!guest) return res.status(400).json({ error: 'A guest needs a date span (YYYY-MM-DD) and at least one song or artist.' });
      let full = false;
      await updateBandState(currentUserId(), (s) => {
        if (s.guests.length >= LIMITS.guests) full = true;
        else s.guests.push(guest);
      });
      if (full) return res.status(400).json({ error: `At most ${LIMITS.guests} guests.` });
      res.status(201).json({ id, view: await getBandView(currentUserId()) });
    } catch (err) {
      fail(res, err, 'adding the guest');
    }
  });

  router.patch('/band/guests/:id', async (req, res) => {
    try {
      const id = req.params.id;
      let found = true;
      let valid = true;
      await updateBandState(currentUserId(), (s) => {
        const i = s.guests.findIndex((g) => g.id === id);
        if (i < 0) {
          found = false;
          return;
        }
        const next = sanitizeGuest({ ...s.guests[i], ...body(req), id });
        if (!next) valid = false;
        else s.guests[i] = next;
      });
      if (!found) return res.status(404).json({ error: 'No such guest' });
      if (!valid) return res.status(400).json({ error: 'A guest needs a date span (YYYY-MM-DD) and at least one song or artist.' });
      res.json(await getBandView(currentUserId()));
    } catch (err) {
      fail(res, err, 'saving the guest');
    }
  });

  router.delete('/band/guests/:id', async (req, res) => {
    try {
      const id = req.params.id;
      await updateBandState(currentUserId(), (s) => {
        s.guests = s.guests.filter((g) => g.id !== id);
        delete s.characters[id];
      });
      res.json(await getBandView(currentUserId()));
    } catch (err) {
      fail(res, err, 'removing the guest');
    }
  });

  router.put('/band/catalog', async (req, res) => {
    try {
      const catalog = sanitizeCatalog(body(req).catalog);
      const state = await updateBandState(currentUserId(), (s) => {
        s.catalog = catalog;
      });
      res.json({ catalog: state.catalog });
    } catch (err) {
      fail(res, err, 'saving the catalog');
    }
  });
}

/** The plain fields a PATCH may set. */
function pick(patch: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const k of ['name', 'title', 'instrument', 'moods', 'note']) if (k in patch) out[k] = patch[k];
  return out;
}
