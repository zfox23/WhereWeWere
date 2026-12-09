/**
 * Google Timeline import (mounted at /api/v1/import/google-timeline) and the
 * imported history (mounted at /api/v1/location-history).
 *
 *   POST   /import/google-timeline/uploads              stage the export (multipart `file`,
 *                                                       .zip or .json) and start the scan job
 *   POST   /import/google-timeline/uploads/:id/import   { selected, keep_archive, timezone }:
 *                                                       start the import job
 *   DELETE /import/google-timeline/uploads/:id          discard the staged upload
 *   GET    /location-history                            how much history you have, in all and per source
 *   DELETE /location-history[?source=google-records]    delete all of it, or one source's
 *
 * Both jobs are polled through /api/v1/jobs/:id; their results are the
 * preview and the import summary.
 */

import { Router, type NextFunction, type Request, type Response } from 'express';
import { currentUserId } from '../../../server/src/auth/context';
import { createImportUpload, removeImportFile } from '../../../server/src/plugins/uploads';
import { findPluginJob, startJob } from '../../../server/src/services/jobs';
import { IMPORT_JOB, MAX_UPLOAD_BYTES, SCAN_JOB, discardStaged, loadStaged, stageUpload } from '../services/googleTimelineImport';
import { deleteHistory, historySummary } from '../services/locationHistory';

export const googleTimelineImportRouter = Router();
export const locationHistoryRouter = Router();

const upload = createImportUpload({
  fileFilter: (file) => (/\.(zip|json)$/i.test(file.originalname) ? null : `${file.originalname} is not a .zip or .json file`),
  fileSize: MAX_UPLOAD_BYTES,
}).single('file');

function runUpload(req: Request, res: Response, next: NextFunction) {
  upload(req, res, (err?: unknown) => {
    if (!err) return next();
    const e = err as { code?: string; status?: number; message?: string };
    if (e.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: `The export is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB` });
    }
    if (e.status && e.status >= 400 && e.status < 500) return res.status(e.status).json({ error: e.message });
    if (e.code === 'LIMIT_UNEXPECTED_FILE') return res.status(400).json({ error: 'Upload one .zip or .json file' });
    console.error('Failed to receive a Google Timeline export:', err);
    return res.status(500).json({ error: 'Failed to receive the file' });
  });
}

googleTimelineImportRouter.post('/uploads', runUpload, async (req: Request, res: Response) => {
  const file = req.file;
  try {
    if (!file) return res.status(400).json({ error: 'No file provided' });
    const userId = currentUserId();
    const definition = findPluginJob(SCAN_JOB)!;
    const staged = await stageUpload(userId, file);
    const started = await startJob(userId, definition, { upload_id: staged.id });
    if ('conflict' in started) {
      await discardStaged(userId, staged.id);
      return res.status(409).json({ error: 'A Google Timeline export is already being read', job_id: started.conflict });
    }
    res.status(202).json({ upload: staged, job_id: started.job.id });
  } catch (err) {
    console.error('Failed to stage a Google Timeline export:', err);
    res.status(500).json({ error: 'Failed to receive the export' });
  } finally {
    // Gone already when staged (moved); removes it otherwise.
    if (file) removeImportFile(file.path);
  }
});

googleTimelineImportRouter.post('/uploads/:id/import', async (req: Request, res: Response) => {
  try {
    const userId = currentUserId();
    const staged = await loadStaged(userId, req.params.id);
    if (!staged) return res.status(404).json({ error: 'That upload is gone; upload the export again' });
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (body.selected !== undefined && !(Array.isArray(body.selected) && body.selected.every((n) => Number.isInteger(n)))) {
      return res.status(400).json({ error: 'selected must be a list of row indexes' });
    }
    const params = {
      upload_id: staged.meta.id,
      selected: (body.selected as number[] | undefined) ?? [],
      keep_archive: body.keep_archive === true,
      timezone: typeof body.timezone === 'string' ? body.timezone.slice(0, 64) : null,
    };
    const definition = findPluginJob(IMPORT_JOB)!;
    const started = await startJob(userId, definition, params);
    if ('conflict' in started) {
      return res.status(409).json({ error: 'A Google Timeline import is already running', job_id: started.conflict });
    }
    res.status(202).json({ job_id: started.job.id });
  } catch (err) {
    console.error('Failed to start a Google Timeline import:', err);
    res.status(500).json({ error: 'Failed to start the import' });
  }
});

googleTimelineImportRouter.delete('/uploads/:id', async (req: Request, res: Response) => {
  try {
    await discardStaged(currentUserId(), String(req.params.id));
    res.status(204).end();
  } catch (err) {
    console.error('Failed to discard a Google Timeline upload:', err);
    res.status(500).json({ error: 'Failed to discard the upload' });
  }
});

locationHistoryRouter.get('/', async (_req: Request, res: Response) => {
  try {
    res.json(await historySummary(currentUserId()));
  } catch (err) {
    console.error('Failed to summarize location history:', err);
    res.status(500).json({ error: 'Failed to load location history' });
  }
});

locationHistoryRouter.delete('/', async (req: Request, res: Response) => {
  const source = req.query.source;
  if (source !== undefined && (typeof source !== 'string' || !source)) {
    return res.status(400).json({ error: 'source must be a single, non-empty value' });
  }
  try {
    res.json({ deleted: await deleteHistory(currentUserId(), source) });
  } catch (err) {
    console.error('Failed to delete location history:', err);
    res.status(500).json({ error: 'Failed to delete location history' });
  }
});
