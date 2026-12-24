/**
 * Google Activity — what both importers' routes share: receiving the upload
 * and answering errors.
 */

import type { NextFunction, Request, Response } from 'express';
import { createImportUpload } from '../../../server/src/plugins/uploads';
import { ACCEPTED_UPLOAD, UploadError } from './upload';

export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
export const DEFAULT_EXPORT_ZONE = 'America/New_York';

export class InputError extends Error {}

const upload = createImportUpload({
  fileFilter: (file) =>
    ACCEPTED_UPLOAD.test(file.originalname)
      ? null
      : `${file.originalname} isn’t MyActivity.html / .json, or a .zip / .tgz holding it`,
  fileSize: MAX_UPLOAD_BYTES,
}).single('file');

export function runUpload(req: Request, res: Response, next: NextFunction) {
  upload(req, res, (err?: unknown) => {
    if (!err) return next();
    const e = err as { code?: string; status?: number; message?: string };
    if (e.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: `The upload is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB. Upload just the MyActivity file for Flights or Search (in Takeout/My Activity) instead`,
      });
    }
    if (e.status && e.status >= 400 && e.status < 500) return res.status(e.status).json({ error: e.message });
    if (e.code === 'LIMIT_UNEXPECTED_FILE') return res.status(400).json({ error: 'Upload one file' });
    console.error('Failed to receive a Google Activity upload:', err);
    return res.status(500).json({ error: 'Failed to receive the file' });
  });
}

export function sendError(res: Response, err: unknown, fallback: string) {
  if (err instanceof InputError || err instanceof UploadError) return res.status(400).json({ error: err.message });
  console.error(`${fallback}:`, err);
  return res.status(500).json({ error: fallback });
}

/** The type to store an upload under when it's kept on a note. */
export function uploadMime(filename: string): string {
  if (/\.json$/i.test(filename)) return 'application/json';
  if (/\.html?$/i.test(filename)) return 'text/html';
  if (/\.zip$/i.test(filename)) return 'application/zip';
  return 'application/gzip';
}
