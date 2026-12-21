/**
 * Tracks check-in type — client API helpers.
 *
 * All endpoints live under the tracks plugin's own API router (mounted at
 * `/tracks` by the framework). Previously these helpers lived in the core
 * client (`client/src/api/client.ts`) and pointed at the removed core
 * `/api/v1/tracks` route; they now hit the plugin's real endpoint so the
 * Tracks plugin is fully self-contained.
 */

import { apiFetch, request } from '../../../client/src/api/client';
import type { TrackEntry, TrackMapEntry } from './types';

const API_BASE = '/api/v1';
const BASE = '/tracks';

export const tracks = {
  list: (params?: Record<string, string>) =>
    request<any[]>(`${BASE}?${new URLSearchParams(params)}`),
  mapData: (params?: Record<string, string>) =>
    request<TrackMapEntry[]>(`${BASE}/map-data?${new URLSearchParams(params)}`),
  get: (id: string) => request<TrackEntry>(`${BASE}/${id}`),
  update: (id: string, data: {
    name?: string;
    activity_type?: string | null;
    /** Full replacement of the track's companion names. */
    companions?: string[];
  }) =>
    request<TrackEntry>(`${BASE}/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  trim: (id: string, start_index: number, end_index: number) =>
    request<TrackEntry>(`${BASE}/${id}/trim`, {
      method: 'POST',
      body: JSON.stringify({ start_index, end_index }),
    }),
  // Earliest track date of the signed-in user (profile period selector).
  earliest: () => request<{ date: string | null }>(`${BASE}/stats/earliest`),
  activityTypes: () => request<string[]>(`${BASE}/activity-types`),
  // Activity types with per-type track counts (Settings pane).
  activityTypeSummary: () =>
    request<{ name: string; count: number }[]>(`${BASE}/activity-types/summary`),
  // Rename an activity type across all of the user's tracks. `merge` folds the old type's
  // tracks into an existing type of the same name (server 409s without it).
  renameActivityType: (from: string, to: string, merge = false) =>
    request<{ updated: number; merged: boolean }>(`${BASE}/activity-types`, {
      method: 'PUT',
      body: JSON.stringify({ from, to, merge }),
    }),
  delete: (id: string) =>
    request<{ message: string; id: string }>(`${BASE}/${id}`, { method: 'DELETE' }),
  download: async (id: string): Promise<{ blob: Blob; filename: string }> => {
    const res = await apiFetch(`${API_BASE}${BASE}/${id}/download`, {
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({} as Record<string, unknown>));
      throw new Error(
        (error.message as string) || (error.error as string) || `Track download failed: ${res.status}`
      );
    }
    let filename = `track-${id}.gpx`;
    const disposition = res.headers.get('Content-Disposition') || '';
    // Prefer the RFC 5987 `filename*` (exact name); the plain `filename` is an
    // ASCII fallback and must not be percent-decoded.
    const extended = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    const plain = disposition.match(/filename="([^"]+)"/) || disposition.match(/filename=([^;]+)/);
    if (extended) {
      try {
        filename = decodeURIComponent(extended[1].trim());
      } catch {
        // keep fallback
      }
    } else if (plain) {
      filename = plain[1].trim();
    }
    return { blob: await res.blob(), filename };
  },
  /** What a .gpx/.tcx holds, and whether it's already imported, without saving it. */
  preview: async (file: File): Promise<TrackFilePreview> => {
    const form = new FormData();
    form.append('file', file);
    const res = await apiFetch(`${API_BASE}${BASE}/preview`, { method: 'POST', body: form });
    if (!res.ok) {
      const error = await res.json().catch(() => ({} as Record<string, unknown>));
      throw new Error((error.error as string) || `Could not read ${file.name}`);
    }
    return res.json();
  },
  upload: async (file: File, timezone?: string) => {
    const form = new FormData();
    form.append('file', file);
    if (timezone) form.append('timezone', timezone);
    const res = await apiFetch(`${API_BASE}${BASE}`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({} as Record<string, unknown>));
      if (res.status === 409 && error.duplicate) {
        const dup = error.duplicate as { id: string; name: string };
        const dupError = new Error(
          (error.message as string) || (error.error as string) || 'This track is a duplicate'
        );
        dupError.name = 'DuplicateTrackError';
        (dupError as any).duplicate = dup;
        throw dupError;
      }
      throw new Error(
        (error.message as string) || (error.error as string) || `Track upload failed: ${res.status}`
      );
    }
    return res.json();
  },
};

export interface DuplicateTrackError extends Error {
  duplicate: { id: string; name: string };
}

export interface StravaStatus {
  configured: boolean;
  connected: boolean;
  client_id: string | null;
  athlete_name: string | null;
  last_synced_at: string | null;
  last_attempt_at: string | null;
  last_error: string | null;
  last_summary: { imported: number; duplicate: number; no_gps: number; failed: number; pending: number } | null;
  rate_limited_until: string | null;
  counts: { imported: number; pending: number; no_gps: number; duplicate: number; failed: number };
  callback_path: string;
}

export const strava = {
  status: () => request<StravaStatus>(`${BASE}/strava/status`),
  saveCredentials: (client_id: string, client_secret: string) =>
    request<StravaStatus>(`${BASE}/strava/credentials`, {
      method: 'PUT',
      body: JSON.stringify({ client_id, client_secret }),
    }),
  remove: () => request<{ ok: true }>(`${BASE}/strava`, { method: 'DELETE' }),
  authorize: () =>
    request<{ url: string }>(`${BASE}/strava/authorize`, {
      method: 'POST',
      body: JSON.stringify({ origin: window.location.origin }),
    }),
  disconnect: () => request<{ ok: true }>(`${BASE}/strava/disconnect`, { method: 'POST' }),
};

export interface TrackFilePreview {
  name: string;
  activity_type: string | null;
  started_at: string;
  ended_at: string;
  distance_m: number;
  elapsed_time_s: number;
  point_count: number;
  duplicate: { id: string; name: string } | null;
}
