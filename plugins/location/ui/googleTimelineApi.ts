/**
 * Client calls for the Google Timeline import (routes/googleTimeline.ts) and
 * the imported location history. The upload is staged once; reading it and
 * importing run as background jobs, polled through /api/v1/jobs/:id.
 */

import { ApiError, jobs, request } from '../../../client/src/api/client';
import { reportAuthFailure } from '../../../client/src/utils/authEvents';

export type TimelineFormat = 'takeout-records' | 'takeout-semantic' | 'device-android' | 'device-ios';

export interface StagedUpload {
  id: string;
  filename: string;
  bytes: number;
  created_at: string;
}

export interface TimelineVisitRow {
  index: number;
  checked_in_at: string;
  ended_at: string;
  timezone: string;
  local_date: string;
  name: string;
  address: string | null;
  place_id: string | null;
  venue: { id: string; name: string } | null;
  duplicate: 'imported' | 'overlap' | null;
  selected_default: boolean;
  file: string;
}

export interface TimelinePreview {
  upload: StagedUpload;
  formats: TimelineFormat[];
  files: { path: string; bytes: number }[];
  other_files: string[];
  export_date: string | null;
  first: string | null;
  last: string | null;
  raw_points: number;
  kept_points: number;
  inaccurate_points: number;
  unusable_items: number;
  visits: number;
  trips: Record<string, number>;
  existing_history: number;
  visits_home_work: number;
  visits_unnamed: number;
  rows: TimelineVisitRow[];
  existing_archive_note_id: string | null;
}

export interface TimelineImportResult {
  history_points_added: number;
  history_visits_added: number;
  history_already_there: number;
  checkins_imported: number;
  checkins_skipped: number;
  venues_created: number;
  archive_note_id: string | null;
}

export interface JobProgress {
  phase?: string;
  message?: string;
  bytes_read?: number;
  bytes_total?: number;
  done?: number;
  total?: number;
}

export interface JobStatus<T> {
  id: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress: JobProgress;
  result: T | null;
  error: string | null;
}

export interface SourceSummary {
  source: string;
  points: number;
  visits: number;
  first: string | null;
  last: string | null;
}

export interface HistorySummary {
  points: number;
  visits: number;
  first: string | null;
  last: string | null;
  /** Per source (e.g. 'google-records'), largest first. */
  sources: SourceSummary[];
}

/** Upload with progress (fetch can't report upload progress). */
function uploadForm(url: string, form: FormData, onProgress?: (fraction: number) => void): Promise<{ upload: StagedUpload; job_id: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onerror = () => reject(new Error('The upload failed; check your connection and try again'));
    xhr.onload = () => {
      let body: any = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(body);
      reportAuthFailure(xhr.status, body?.code);
      const message =
        xhr.status === 413 ? 'The export is too large for this server to receive' : body?.error || `Upload failed: ${xhr.status}`;
      reject(new ApiError(message, xhr.status, body?.code));
    };
    xhr.send(form);
  });
}

export const googleTimeline = {
  upload: (file: File, onProgress?: (fraction: number) => void) => {
    const form = new FormData();
    form.append('file', file);
    return uploadForm('/api/v1/import/google-timeline/uploads', form, onProgress);
  },
  startImport: (uploadId: string, opts: { selected: number[]; keepArchive: boolean; timezone: string }) =>
    request<{ job_id: string }>(`/import/google-timeline/uploads/${uploadId}/import`, {
      method: 'POST',
      body: JSON.stringify({ selected: opts.selected, keep_archive: opts.keepArchive, timezone: opts.timezone }),
    }),
  discard: (uploadId: string) => request<void>(`/import/google-timeline/uploads/${uploadId}`, { method: 'DELETE' }),
  job: <T,>(jobId: string) => jobs.get(jobId) as Promise<JobStatus<T>>,
  cancelJob: (jobId: string) => jobs.cancel(jobId),
  history: () => request<HistorySummary>('/location-history'),
  /** All of it, or only what came from `source`. */
  deleteHistory: (source?: string) =>
    request<{ deleted: number }>(source ? `/location-history?source=${encodeURIComponent(source)}` : '/location-history', { method: 'DELETE' }),
};

/** Poll a job until it settles; `onProgress` sees each status. Rejects when it fails or is cancelled. */
export async function waitForJob<T>(
  jobId: string,
  onProgress: (p: JobProgress) => void,
  opts: { intervalMs?: number; signal?: { cancelled: boolean }; getJob?: (id: string) => Promise<JobStatus<T>> } = {},
): Promise<T> {
  const interval = opts.intervalMs ?? 1000;
  const getJob = opts.getJob ?? ((id: string) => googleTimeline.job<T>(id));
  for (;;) {
    if (opts.signal?.cancelled) throw new Error('cancelled');
    const job = await getJob(jobId);
    if (job.status === 'completed') return job.result as T;
    if (job.status === 'failed') throw new Error(job.error || 'The job failed');
    if (job.status === 'cancelled') throw new Error('cancelled');
    onProgress(job.progress ?? {});
    await new Promise((r) => setTimeout(r, interval));
  }
}
