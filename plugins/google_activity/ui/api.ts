/**
 * Google Activity — client API (/api/v1/google-activity) and the types of
 * what it returns.
 */

import { apiFetch, request } from '../../../client/src/api/client';
import { plugins } from '../../../client/src/plugins/api';
import { readFlightsToySettings, type FlightsToySettings } from '../services/toySettings';
// Types only from ../types: the client build can't see server code.
import type { FlightLeg, FlightsModel, TakenTrip, TripVerdict } from '../types';

export type { FlightsModel, ToyDay, ToyPlace, ToyRoute, ToyThread, TripCandidate, TakenTrip, TripVerdict } from '../types';
export type { FlightsToySettings } from '../services/toySettings';

export interface ImportPreviewRow {
  index: number;
  kind: 'search' | 'view';
  title: string;
  summary: string;
  checked_in_at: string;
  timezone: string;
  local_date: string;
  tz_source: 'history' | 'fallback';
  duplicate: 'imported' | 'batch' | null;
  selected_default: boolean;
  error: string | null;
}

export interface ImportPreview {
  filename: string;
  bytes: number;
  files: string[];
  time_label: string | null;
  export_timezone: string;
  existing_archive_note_id: string | null;
  total: number;
  selected: number;
  duplicate_count: number;
  fallback_count: number;
  error_count: number;
  counts: { searches: number; views: number };
  rows: ImportPreviewRow[];
}

export interface ImportResult {
  imported: number;
  skipped: number;
  archive_note_id: string | null;
}

export interface ActivitySummary {
  products: { product: string; searches: number; views: number; visits?: number; first: string | null; last: string | null }[];
}

export interface ActivityEntry {
  id: string;
  product: string;
  kind: 'search' | 'view';
  title: string;
  url: string | null;
  occurred_at: string;
  timezone: string;
  details: {
    summary?: string;
    trip?: string | null;
    from_name?: string | null;
    to_name?: string | null;
    airline?: string | null;
    legs?: FlightLeg[];
    passengers?: number;
    cabin?: string | null;
  };
  source_filename: string | null;
  created_at: string;
}

export interface FlightsToyData {
  model: FlightsModel;
  views: number;
}

export interface FlightsToyTrips {
  trips: TakenTrip[];
  verdicts: TripVerdict[];
  sources: { sightings: number; calendar_events: number };
  checked_at: string;
}

async function postForm<T>(url: string, form: FormData): Promise<T> {
  const res = await apiFetch(url, { method: 'POST', body: form });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.error || error.message || `Request failed: ${res.status}`);
  }
  return res.json();
}

function uploadForm(file: File, fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append('file', file, file.name);
  return form;
}

export const googleActivityImport = {
  preview: (file: File, exportTimezone?: string) =>
    postForm<ImportPreview>(
      '/api/v1/google-activity/import/preview',
      uploadForm(file, exportTimezone ? { export_timezone: exportTimezone } : {}),
    ),
  run: (file: File, opts: { exportTimezone: string; selected: number[]; keepArchive: boolean }) =>
    postForm<ImportResult>(
      '/api/v1/google-activity/import',
      uploadForm(file, {
        export_timezone: opts.exportTimezone,
        selected: JSON.stringify(opts.selected),
        keep_archive: String(opts.keepArchive),
      }),
    ),
};

export interface SearchPreviewSample {
  kind: 'search' | 'visit';
  text: string;
  places: string[];
  ad: boolean;
  checked_in_at: string;
  timezone: string;
}

export interface SearchImportPreview {
  filename: string;
  bytes: number;
  files: string[];
  /** The zone label the file's times carry (HTML); null for JSON, whose times are exact. */
  time_label: string | null;
  export_timezone: string;
  existing_archive_note_id: string | null;
  total: number;
  /** What Import would add. */
  new_count: number;
  already_imported: number;
  /** Imported before and deleted since: left out. */
  deleted_before?: number;
  repeats: number;
  unreadable: number;
  fallback_count: number;
  counts: { searches: number; visits: number; ads: number; places: number; located: number };
  /** Entries of kinds that aren't imported, by the words they start with. */
  left_out: { label: string; count: number }[];
  years: { year: number; searches: number; visits: number }[];
  samples: SearchPreviewSample[];
}

export interface SearchImportResult {
  imported: { searches: number; visits: number };
  archive_note_id: string | null;
}

export const googleSearchImport = {
  preview: (file: File, exportTimezone?: string) =>
    postForm<SearchImportPreview>(
      '/api/v1/google-activity/search/import/preview',
      uploadForm(file, exportTimezone ? { export_timezone: exportTimezone } : {}),
    ),
  run: (file: File, opts: { exportTimezone: string; keepArchive: boolean }) =>
    postForm<SearchImportResult>(
      '/api/v1/google-activity/search/import',
      uploadForm(file, { export_timezone: opts.exportTimezone, keep_archive: String(opts.keepArchive) }),
    ),
};

export const googleActivity = {
  summary: () => request<ActivitySummary>('/google-activity/summary'),
  entry: (id: string) => request<ActivityEntry>(`/google-activity/entries/${encodeURIComponent(id)}`),
  remove: (id: string) => request<void>(`/google-activity/entries/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  flights: () => request<FlightsToyData>('/google-activity/flights'),
  trips: (refresh = false) => request<FlightsToyTrips>(`/google-activity/flights/trips${refresh ? '?refresh=1' : ''}`),
  toySettings: async (): Promise<FlightsToySettings> =>
    readFlightsToySettings((await plugins.settings.get('google_activity')).flights_toy),
  saveToySettings: async (value: FlightsToySettings): Promise<FlightsToySettings> =>
    readFlightsToySettings((await plugins.settings.set('google_activity', { flights_toy: value })).flights_toy),
};
