import type {
  CompanionSummary,
  ListeningBefore,
  TimelineItem,
  TimestampReconciliationScanResult,
} from '../types';

import type { LaneColors } from 'wwp-shared';
import { notifySettingsChanged } from '../utils/settingsEvents';
import { reportAuthFailure } from '../utils/authEvents';
import { createListsApi } from './lists';

const API_BASE = '/api/v1';

/**
 * fetch() for callers that need the raw Response (uploads, downloads). Like
 * request(), it reports an expired session or a pending password change to
 * the auth gate.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, init);
  if (res.status === 401 || res.status === 403) {
    const body = await res.clone().json().catch(() => null);
    reportAuthFailure(res.status, body?.code);
  }
  return res;
}

/** A failed API response: the server's message plus status / error code. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    /** Seconds from a Retry-After header (429), when present. */
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Parse a failed response's JSON body (falling back to statusText) and tell
 * the auth gate about expired sessions / temporary passwords.
 */
async function errorBody(res: Response): Promise<{ error?: string; message?: string; code?: string }> {
  const body = await res.json().catch(() => ({ message: res.statusText }));
  reportAuthFailure(res.status, body?.code);
  return body ?? {};
}

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  // Headers are merged explicitly and placed after the spread: the old order
  // let a caller-supplied `options.headers` replace Content-Type wholesale.
  const { headers: extraHeaders, ...rest } = options ?? {};
  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(extraHeaders as Record<string, string> | undefined),
    },
  });
  if (!res.ok) {
    const error = await errorBody(res);
    const retryAfter = Number(res.headers?.get?.('Retry-After')) || undefined;
    // Server error bodies use { error: "..." }; fall back to `message`, then status.
    throw new ApiError(
      error.error || error.message || `Request failed: ${res.status}`,
      res.status,
      error.code,
      retryAfter,
    );
  }
  // 204 No Content has no body to parse (res.json() would throw on it).
  if (res.status === 204) return undefined as T;
  return res.json();
}

// Location check-ins (location plugin)
export const checkins = {
  list: (params?: Record<string, string>) =>
    request<any[]>(`/location-checkins?${new URLSearchParams(params)}`),
  get: (id: string) => request<any>(`/location-checkins/${id}`),
  create: (data: any) =>
    request<any>('/location-checkins', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) =>
    request<any>(`/location-checkins/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) =>
    request<void>(`/location-checkins/${id}`, { method: 'DELETE' }),
};

// Daily weather (location plugin, Open-Meteo)
export const weather = {
  forDates: (dates: string[]) =>
    request<{ enabled: boolean; days: Record<string, import('../../../plugins/location/ui/weatherFormat').WeatherSummary> }>(
      `/weather?dates=${dates.join(',')}`,
    ),
  day: (date: string) =>
    request<import('../../../plugins/location/ui/weatherFormat').WeatherDay>(`/weather/${date}`),
};

// Day summaries (per-day stats across every plugin, /summary/:date)
export interface DaySummaryStrip {
  plugins: Record<string, import('wwp-shared').PluginDaySummary>;
  narrative: string | null;
}

export interface DayComparison {
  plugin_id: string;
  key: string;
  label: string;
  value: number;
  display: string;
  baseline: number;
  baseline_days: number;
}

export interface DaySummaryDetail {
  date: string;
  plugins: Record<string, import('wwp-shared').PluginDaySummary>;
  comparisons: DayComparison[];
  baseline_days: number;
  narrative: { text: string; generated_at: string } | null;
  llm_configured: boolean;
}

export interface DayPhoto {
  id: string;
  thumbhash: string | null;
  originalFileName: string;
  localDateTime: string;
}

export const daySummaries = {
  forDates: (dates: string[]) =>
    request<{ days: Record<string, DaySummaryStrip> }>(`/day-summaries?dates=${dates.join(',')}`),
  day: (date: string) => request<DaySummaryDetail>(`/day-summaries/${date}`),
  narrate: (date: string) =>
    request<{ text: string; generated_at: string }>(`/day-summaries/${date}/narrative`, { method: 'POST' }),
  photos: (date: string) => request<{ enabled: boolean; assets: DayPhoto[] }>(`/immich/day/${date}`),
  /** Each day's energy (0..1) against the previous 90 days, for the 3D timeline's turns. */
  energy: (from: string, to: string) =>
    request<{ days: Record<string, { score: number | null; parts: Record<string, number> }> }>(
      `/day-summaries/energy?from=${from}&to=${to}`,
    ),
};

// Companions (core, shared by every check-in type that implements them)
export const companions = {
  // One row per name: check-in count + most recent check-in (Profile tab).
  list: () => request<CompanionSummary[]>('/companions'),
  // Distinct companion names (across all check-in types), for the
  // "Here With…" autocomplete.
  names: (q?: string, limit = 50) => {
    const qp = new URLSearchParams();
    if (q) qp.set('q', q);
    qp.set('limit', String(limit));
    return request<string[]>(`/companions/names?${qp.toString()}`);
  },
  // Add a standalone name to the shared pool (409 when it already exists).
  add: (name: string) =>
    request<{ name: string }>('/companions/names', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  // Rename a name across every check-in it appears on.
  rename: (from: string, to: string) =>
    request<{ updated: number }>('/companions/names', {
      method: 'PUT',
      body: JSON.stringify({ from, to }),
    }),
  // Remove a name from every check-in.
  remove: (name: string) =>
    request<{ deleted: number }>('/companions/names', {
      method: 'DELETE',
      body: JSON.stringify({ name }),
    }),
  // Featured Immich photo for a name (img src; 404 when Immich is disabled
  // or no matching person exists — server caches lookups on disk).
  photoUrl: (name: string) => `${API_BASE}/immich/person-photo?name=${encodeURIComponent(name)}`,
};

// Venues
export const venues = {
  list: (params?: Record<string, string>) =>
    request<any[]>(`/venues?${new URLSearchParams(params)}`),
  get: (id: string) => request<any>(`/venues/${id}`),
  // "All Venues" library view (venues with at least one check-in), searched,
  // filtered, sorted and paged by the server.
  library: (
    from?: string,
    to?: string,
    opts: { q?: string; category?: string; list?: string; sort?: string; dir?: 'asc' | 'desc'; limit?: number; offset?: number } = {},
  ) => {
    const qp = new URLSearchParams();
    if (from) qp.set('from', from);
    if (to) qp.set('to', to);
    for (const [key, value] of Object.entries(opts)) {
      if (value !== undefined && value !== '') qp.set(key, String(value));
    }
    const qs = qp.toString();
    return request<{ rows: any[]; total: number }>(`/venues/library${qs ? `?${qs}` : ''}`);
  },
  create: (data: any) =>
    request<any>('/venues', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) =>
    request<any>(`/venues/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) =>
    request<{ message: string; id: string }>(`/venues/${id}`, { method: 'DELETE' }),
  mergeInto: (sourceId: string, targetId: string) =>
    request<any>(`/venues/${sourceId}/merge-into`, { method: 'POST', body: JSON.stringify({ target_id: targetId }) }),
  nearby: (params: Record<string, string>) =>
    request<any[]>(`/venues/nearby?${new URLSearchParams(params)}`),
  placeSearch: (params: Record<string, string>) =>
    request<any[]>(`/venues/place-search?${new URLSearchParams(params)}`),
  categories: () => request<any[]>('/venues/categories'),
  importOsm: (data: any) =>
    request<any>('/venues/import-osm', { method: 'POST', body: JSON.stringify(data) }),
  geocode: () =>
    request<{ updated: number; remaining: number }>('/venues/geocode', { method: 'POST' }),
  categorize: () =>
    request<{ updated: number; remaining: number }>('/venues/categorize', { method: 'POST' }),
  coasterpediaRefresh: (id: string) =>
    request<{ ok: boolean }>(`/venues/${id}/coasterpedia/refresh`, { method: 'POST' }),
  coasterpediaSelect: (id: string, attractionIdOrUrl: string | number) =>
    request<{ ok: boolean }>(`/venues/${id}/coasterpedia/select`, {
      method: 'POST',
      body: JSON.stringify({ attractionId: attractionIdOrUrl }),
    }),
};

// Checkin lists (location plugin) — named lists of location check-ins.
export const checkinLists = {
  ...createListsApi<any, any>('/location-checkins'),
  addCheckin: (listId: string, checkinId: string) =>
    request<{ message: string }>(`/location-checkins/lists/${listId}/items`, {
      method: 'POST',
      body: JSON.stringify({ checkin_id: checkinId }),
    }),
  removeCheckin: (listId: string, checkinId: string) =>
    request<{ message: string }>(`/location-checkins/lists/${listId}/items/${checkinId}`, { method: 'DELETE' }),
  setRank: (listId: string, checkinId: string, rank: number | null) =>
    request<{ rank: number | null }>(`/location-checkins/lists/${listId}/items/${checkinId}/rank`, {
      method: 'PUT',
      body: JSON.stringify({ rank }),
    }),
};

// Venue lists (location plugin)
export const venueLists = {
  ...createListsApi<any, any>('/venues'),
  addVenue: (listId: string, venueId: string) =>
    request<{ message: string }>(`/venues/lists/${listId}/items`, { method: 'POST', body: JSON.stringify({ venue_id: venueId }) }),
  removeVenue: (listId: string, venueId: string) =>
    request<{ message: string }>(`/venues/lists/${listId}/items/${venueId}`, { method: 'DELETE' }),
};

// Stats. Always the signed-in user's own numbers: the server scopes by session.
/** Query string with optional from/to range. */
function rangeQuery(from?: string, to?: string, extra: Record<string, string> = {}): string {
  const qp = new URLSearchParams(extra);
  if (from && to) {
    qp.set('from', from);
    qp.set('to', to);
  }
  const qs = qp.toString();
  return qs ? `?${qs}` : '';
}

export const stats = {
  summary: (from?: string, to?: string) =>
    request<any>(`/location-checkins/stats/summary${rangeQuery(from, to)}`),
  topVenues: (limit = 10, from?: string, to?: string) =>
    request<any[]>(`/location-checkins/stats/top-venues${rangeQuery(from, to, { limit: String(limit) })}`),
  categoryBreakdown: (from?: string, to?: string) =>
    request<any[]>(`/location-checkins/stats/category-breakdown${rangeQuery(from, to)}`),
  heatmap: (year: number) =>
    request<any[]>(`/location-checkins/stats/heatmap?year=${year}`),
  countries: (from?: string, to?: string) =>
    request<any[]>(`/location-checkins/stats/countries${rangeQuery(from, to)}`),
  mapData: (from?: string, to?: string) =>
    request<any[]>(`/location-checkins/stats/map-data${rangeQuery(from, to)}`),
  dayOfWeek: (from?: string, to?: string) =>
    request<any[]>(`/location-checkins/stats/day-of-week${rangeQuery(from, to)}`),
  timeOfDay: (from?: string, to?: string) =>
    request<any[]>(`/location-checkins/stats/time-of-day${rangeQuery(from, to)}`),
  busiestDays: (from?: string, to?: string) =>
    request<any[]>(`/location-checkins/stats/busiest-days${rangeQuery(from, to)}`),
  topCities: (from?: string, to?: string) =>
    request<any[]>(`/location-checkins/stats/top-cities${rangeQuery(from, to)}`),
  reflections: (targetDate?: string) =>
    request<any[]>(`/stats/reflections${targetDate ? `?target_date=${encodeURIComponent(targetDate)}` : ''}`),
  additionalStats: () =>
    request<any>('/location-checkins/stats/additional-stats'),
  earliestDates: () =>
    request<{ checkins: string | null; tracks: string | null; [typeId: string]: string | null }>('/stats/earliest-dates'),
};

// Search
export const search = {
  query: (q: string, type = 'all', limit = 20) =>
    request<any>(`/search?q=${encodeURIComponent(q)}&type=${type}&limit=${limit}`),
};

// Import
export const importApi = {
  swarm: async (files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    const res = await fetch(`${API_BASE}/import/swarm`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      const error = await errorBody(res);
      throw new Error(error.message || `Import failed: ${res.status}`);
    }
    return res.json();
  },
};

/** Drop the service worker's cached API responses (stale after a restore or wipe). */
function clearApiCache(): void {
  try {
    if (typeof caches !== 'undefined') void caches.delete('api-cache');
  } catch {
    // CacheStorage unavailable (e.g. insecure context): nothing to clear
  }
}

// Backup / Restore
export interface BackupExportProgress {
  stage: 'collecting' | 'zipping' | 'downloading';
  /** 0-1, or null when the total is not known yet. */
  fraction: number | null;
  received?: number;
  total?: number;
}

export const backupApi = {
  /**
   * Build a backup on the server and download it. `onProgress` gets the
   * current stage with a 0-1 fraction (null while the total is unknown).
   */
  export: async (onProgress?: (progress: BackupExportProgress) => void) => {
    const fail = async (res: Response, fallback: string) => {
      const error = await errorBody(res);
      return new Error(error.error || error.message || `${fallback}: ${res.status}`);
    };

    const start = await fetch(`${API_BASE}/backup/export-jobs`, { method: 'POST' });
    if (!start.ok) throw await fail(start, 'Backup export failed');
    const { id } = (await start.json()) as { id: string };

    for (;;) {
      const res = await fetch(`${API_BASE}/backup/export-jobs/${id}`);
      if (!res.ok) throw await fail(res, 'Backup export failed');
      const job = await res.json() as {
        stage: 'collecting' | 'zipping' | 'ready' | 'error';
        processed: number;
        total: number;
        error?: string;
      };
      if (job.stage === 'error') throw new Error(job.error || 'Backup export failed');
      if (job.stage === 'ready') break;
      onProgress?.({
        stage: job.stage,
        fraction: job.stage === 'zipping' && job.total > 0 ? job.processed / job.total : null,
      });
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    const res = await fetch(`${API_BASE}/backup/export-jobs/${id}/download`);
    if (!res.ok || !res.body) throw await fail(res, 'Backup download failed');

    const total = Number(res.headers.get('Content-Length')) || 0;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      onProgress?.({ stage: 'downloading', fraction: total > 0 ? received / total : null, received, total });
    }
    const blob = new Blob(chunks as BlobPart[], { type: 'application/zip' });

    const disposition = res.headers.get('Content-Disposition') || res.headers.get('content-disposition');
    const fileNameMatch = disposition?.match(/filename="?([^\"]+)"?/i);
    const fileName = fileNameMatch?.[1] || `wherewewere-backup-v2-${new Date().toISOString().slice(0, 10)}.zip`;
    return { blob, fileName };
  },
  import: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${API_BASE}/backup/import`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      const error = await errorBody(res);
      throw new Error(error.error || error.message || `Backup import failed: ${res.status}`);
    }
    clearApiCache();
    return res.json();
  },
  startOver: async (
    firstConfirmation: string,
    secondConfirmation: string,
    options: {
      delete_all_checkins: boolean;
      delete_venue_checkins: boolean;
      reset_account_settings: boolean;
      reset_integrations_settings: boolean;
      /** Per-plugin options: `delete_<pluginId>_checkins`, `reset_<pluginId>_settings`. */
      [key: string]: boolean;
    }
  ) => {
    const result = await request<{ message: string; counts: Record<string, number> }>('/backup/start-over', {
      method: 'POST',
      body: JSON.stringify({
        first_confirmation: firstConfirmation,
        second_confirmation: secondConfirmation,
        options,
      }),
    });
    clearApiCache();
    return result;
  },
};

// Jobs
export const jobs = {
  list: () => request<any[]>('/jobs'),
  get: (id: string) => request<any>(`/jobs/${id}`),
  start: (type: string) =>
    request<any>('/jobs', { method: 'POST', body: JSON.stringify({ type }) }),
  cancel: (id: string) =>
    request<any>(`/jobs/${id}/cancel`, { method: 'POST' }),
};

// Immich photos
export const immich = {
  photos: (checkinId: string) =>
    request<{ assets: { id: string; thumbhash: string | null; originalFileName: string }[] }>(
      `/immich/photos/${checkinId}`
    ),
  photosForCheckins: (checkinIds: string[]) =>
    request<Record<string, { id: string; thumbhash: string | null; originalFileName: string }[]>>(
      `/immich/photos?checkin_ids=${checkinIds.join(',')}`
    ),
  thumbnailUrl: (assetId: string, size: 'thumbnail' | 'preview' = 'thumbnail') =>
    `${API_BASE}/immich/thumbnail/${assetId}?size=${size}`,
};

// Sharing between accounts on this instance
export interface SharePerson {
  id: string;
  username: string;
  display_name: string | null;
}

/** What an owner shares: check-in types (or all of them), their Immich photos, and/or their location history. */
export interface ShareInput {
  all_types: boolean;
  checkin_types: string[];
  share_immich: boolean;
  /** Imported location history, used only to work out proximity. */
  share_location_history: boolean;
}

export interface OutgoingShare extends ShareInput {
  id: string;
  grantee: SharePerson;
  /** Whether they have switched it on for their timelines. */
  grantee_showing: boolean;
  /** False while their account is disabled. */
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface IncomingShare extends ShareInput {
  id: string;
  owner: SharePerson;
  /** Your choice: their check-ins on your timelines. */
  show_checkins: boolean;
  /** Your choice: their photos on your timelines. */
  show_photos: boolean;
  /** The owner's 3D Timeline lane colours, so their track looks as they chose. */
  lane_colors?: LaneColors;
  created_at: string;
  updated_at: string;
}

type PhotoList = { id: string; thumbhash: string | null; originalFileName: string }[];

export const sharing = {
  list: () => request<{ outgoing: OutgoingShare[]; incoming: IncomingShare[] }>('/sharing'),
  share: (username: string, input: ShareInput) =>
    request<{ id: string }>('/sharing/outgoing', { method: 'POST', body: JSON.stringify({ username, ...input }) }),
  update: (id: string, input: ShareInput) =>
    request<void>(`/sharing/outgoing/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
  revoke: (id: string) => request<void>(`/sharing/outgoing/${id}`, { method: 'DELETE' }),
  setView: (id: string, prefs: { show_checkins?: boolean; show_photos?: boolean }) =>
    request<void>(`/sharing/incoming/${id}`, { method: 'PATCH', body: JSON.stringify(prefs) }),
  remove: (id: string) => request<void>(`/sharing/incoming/${id}`, { method: 'DELETE' }),
  /** One check-in someone shared (a timeline row). */
  item: (ownerId: string, type: string, id: string) =>
    request<TimelineItem>(`/sharing/from/${ownerId}/item/${encodeURIComponent(type)}/${id}`),
  /** Photos around the owner's own (shared) check-ins. */
  photosForCheckins: (ownerId: string, checkinIds: string[]) =>
    request<Record<string, PhotoList>>(`/sharing/from/${ownerId}/immich/photos?checkin_ids=${checkinIds.join(',')}`),
  /** The owner's photos taken around your own check-ins. */
  photosAround: (ownerId: string, checkinIds: string[]) =>
    request<Record<string, PhotoList>>(`/sharing/from/${ownerId}/immich/around?checkin_ids=${checkinIds.join(',')}`),
  /** Your own photos taken around the owner's shared check-ins you were together at. */
  photosMine: (ownerId: string, checkinIds: string[]) =>
    request<Record<string, PhotoList>>(`/sharing/from/${ownerId}/immich/mine?checkin_ids=${checkinIds.join(',')}`),
  dayPhotos: (ownerId: string, date: string) =>
    request<{ enabled: boolean; assets: DayPhoto[] }>(`/sharing/from/${ownerId}/immich/day/${date}`),
  thumbnailUrl: (ownerId: string, assetId: string, size: 'thumbnail' | 'preview' = 'thumbnail') =>
    `${API_BASE}/sharing/from/${ownerId}/immich/thumbnail/${assetId}?size=${size}`,
  /** How close two people were over [from, to): each is 'me' or someone who shares with you. */
  proximity: (a: string, b: string, from: number, to: number) =>
    request<Proximity>(`/sharing/proximity?${new URLSearchParams({ a, b, from: String(from), to: String(to) })}`),
  /** People who share with you who were with you at `at` (optionally: you're at lat/lng then). */
  togetherAt: (at: number, coords?: { lat: number; lng: number } | null) =>
    request<{ people: { owner: SharePerson; place: string | null; closest: number }[] }>(
      `/sharing/together-at?${new URLSearchParams({ at: String(at), ...(coords ? { lat: String(coords.lat), lng: String(coords.lng) } : {}) })}`,
    ),
  /** People you share with (either way), and which Immich person in your library each one is. */
  faces: () => request<{ immich: boolean; people: FacePerson[] }>('/sharing/faces'),
  /** The named people in your own Immich library. */
  immichPeople: () => request<{ people: { id: string; name: string }[] }>('/sharing/faces/immich-people'),
  immichPersonThumbnailUrl: (personId: string) => `${API_BASE}/sharing/faces/immich-people/${personId}/thumbnail`,
  linkFace: (userId: string, personId: string, personName: string) =>
    request<void>(`/sharing/faces/${userId}`, { method: 'PUT', body: JSON.stringify({ person_id: personId, person_name: personName }) }),
  unlinkFace: (userId: string) => request<void>(`/sharing/faces/${userId}`, { method: 'DELETE' }),
  /** Time together with each person who shares with you (Profile). */
  together: (from?: number, to?: number) =>
    request<TogetherSummary>(
      `/sharing/together?${new URLSearchParams({ ...(from ? { from: String(from) } : {}), ...(to ? { to: String(to) } : {}) })}`,
    ),
};

/** Someone you share with (either way), and who they are in your Immich library. */
export interface FacePerson extends SharePerson {
  link: { person_id: string; person_name: string | null } | null;
}

/** A stretch of time two people spent together (ms). */
export interface TogetherSpan {
  start: number;
  end: number;
  /** A venue one of them checked in at during it. */
  place: string | null;
  /** Closest they were (metres). */
  closest: number;
}

export interface ProximitySources {
  checkins: boolean;
  photos: boolean;
  history?: boolean;
}

export interface Proximity {
  /** Distance (metres) between the two at moment t, from sightings dt apart. */
  samples: { t: number; d: number; dt: number }[];
  together: TogetherSpan[];
  sources: { a: ProximitySources; b: ProximitySources };
  /** What each side's sightings were made of (for the debug readout). */
  stats?: { a: SightingStats; b: SightingStats };
  /** Photos with the two of them in it (linked faces in Immich). */
  photosTogether?: number;
}

export interface SightingStats {
  checkins: number;
  photos: number;
  photosWithGps: number;
  photosWithoutExif: number;
  /** 'ok', 'not shared', 'not set up', or 'failed: <reason>'. */
  immich: string;
}

export interface TogetherPerson {
  owner: SharePerson;
  /** False when they share no location data (check-ins or photos) to compare with. */
  comparable: boolean;
  sources: ProximitySources;
  total_ms: number;
  span_count: number;
  day_count: number;
  longest: TogetherSpan | null;
  places: { name: string; count: number; total_ms: number }[];
  by_month: { month: string; ms: number }[];
  recent: TogetherSpan[];
}

export interface TogetherSummary {
  from: number;
  to: number;
  people: TogetherPerson[];
}

// Music listening shown on other check-ins' timeline cards
export const musicListening = {
  /** What was playing at the end of each check-in; check-ins with nothing to show are absent. */
  around: (checkinIds: string[]) =>
    request<Record<string, ListeningBefore>>(`/music/around?checkin_ids=${checkinIds.join(',')}`),
};

// Timeline
export const timeline = {
  list: (params?: Record<string, string>) =>
    request<any[]>(`/timeline?${new URLSearchParams(params)}`),
};

// Accounts & sign-in
/** The signed-in account (GET /auth/me, and returned by login / profile / password). */
export interface Account {
  id: string;
  username: string;
  display_name: string | null;
  is_admin: boolean;
  must_change_password: boolean;
  created_at: string;
}

/** One signed-in device of the current account. */
export interface AccountSession {
  id: string;
  remember: boolean;
  user_agent: string | null;
  ip: string | null;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  /** This browser's own session. */
  current: boolean;
}

export const auth = {
  me: () => request<Account>('/auth/me'),
  login: (username: string, password: string, remember: boolean) =>
    request<Account>('/auth/login', { method: 'POST', body: JSON.stringify({ username, password, remember }) }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<Account>('/auth/password', {
      method: 'PUT',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    }),
  updateProfile: (data: { username?: string; display_name?: string | null }) =>
    request<Account>('/auth/profile', { method: 'PUT', body: JSON.stringify(data) }),
  sessions: () => request<AccountSession[]>('/auth/sessions'),
  revokeSession: (id: string) => request<void>(`/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  signOutEverywhere: () => request<void>('/auth/sessions/sign-out-everywhere', { method: 'POST' }),
  webhookToken: () => request<{ token: string }>('/auth/webhook-token'),
  regenerateWebhookToken: () => request<{ token: string }>('/auth/webhook-token/regenerate', { method: 'POST' }),
};

/** An account as listed for admins (no data, just account state). */
export interface ManagedUser {
  id: string;
  username: string;
  display_name: string | null;
  is_admin: boolean;
  disabled_at: string | null;
  must_change_password: boolean;
  created_at: string;
  last_seen_at: string | null;
}

// Admin-only account management.
export const adminUsers = {
  list: () => request<ManagedUser[]>('/admin/users'),
  create: (data: { username: string; password: string; display_name?: string; is_admin: boolean }) =>
    request<ManagedUser>('/admin/users', { method: 'POST', body: JSON.stringify(data) }),
  resetPassword: (id: string, password: string) =>
    request<ManagedUser>(`/admin/users/${id}/reset-password`, { method: 'POST', body: JSON.stringify({ password }) }),
  setAdmin: (id: string, isAdmin: boolean) =>
    request<ManagedUser>(`/admin/users/${id}/admin`, { method: 'PUT', body: JSON.stringify({ is_admin: isAdmin }) }),
  disable: (id: string) => request<ManagedUser>(`/admin/users/${id}/disable`, { method: 'POST' }),
  enable: (id: string) => request<ManagedUser>(`/admin/users/${id}/enable`, { method: 'POST' }),
  delete: (id: string, confirmUsername: string) =>
    request<void>(`/admin/users/${id}`, { method: 'DELETE', body: JSON.stringify({ confirm_username: confirmUsername }) }),
};

// Settings
/** Image types the wallpaper upload accepts (the server checks the bytes). */
export const WALLPAPER_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const;
/** Server-side upload cap (MAX_WALLPAPER_BYTES). */
export const MAX_WALLPAPER_BYTES = 15 * 1024 * 1024;

export const settings = {
  get: () => request<any>('/settings'),
  /** The signed-in user's photo wallpaper (404 when there is none). */
  wallpaperUrl: `${API_BASE}/settings/wallpaper`,
  uploadWallpaper: (image: Blob) =>
    request<{ ok: true }>('/settings/wallpaper', {
      method: 'PUT',
      body: image,
      headers: { 'Content-Type': image.type },
    }),
  deleteWallpaper: () => request<{ removed: boolean }>('/settings/wallpaper', { method: 'DELETE' }),
  update: async (data: any) => {
    const result = await request<any>('/settings', { method: 'PUT', body: JSON.stringify(data) });
    // Memoized settings readers (Immich enabled, distance unit) re-read now.
    notifySettingsChanged();
    return result;
  },
  timestampReconciliationPreview: () =>
    request<TimestampReconciliationScanResult>('/settings/timestamp-reconciliation'),
  applyTimestampReconciliation: (updates: any[]) =>
    request<{ updated: number }>('/settings/timestamp-reconciliation/apply', {
      method: 'POST',
      body: JSON.stringify({ updates }),
    }),
};

// Postcard From Your Past (Profile > Reflect)
export interface PostcardImage {
  id: string;
  originalFileName: string;
  localDateTime: string;
  /** Natural pixel dimensions (EXIF, when available) for collage layout. */
  width?: number;
  height?: number;
}

export interface Postcard {
  id?: string;
  from: string;
  to: string;
  addressed_to: string;
  sender_line: string;
  stamp_city: string | null;
  images: PostcardImage[];
  message: string;
  counts: Record<string, number>;
  created_at?: string;
}

/** Row in the received-postcards history list (GET /llm/postcards). */
export interface PostcardSummary {
  id: string;
  from: string;
  to: string;
  sender_line: string;
  stamp_city: string | null;
  message_preview: string;
  image_ids: string[];
  created_at: string;
}

export interface LlmProviderInfo {
  id: 'openai_compatible' | 'anthropic' | 'google' | 'openai';
  label: string;
  /** Someone else's servers: what features send leaves the user's network. */
  cloud: boolean;
  reasoning_levels: string[];
  default_context_window: number;
  embeddings: boolean;
}

/** An LLM the user set up in Data › LLM. The API key is masked (write-only). */
export interface LlmConfig {
  id: string;
  name: string;
  provider: LlmProviderInfo['id'];
  api_url: string | null;
  api_key: string | null;
  model: string;
  reasoning_level: string | null;
  context_window: number;
  max_output_tokens: number | null;
  image_support: boolean;
  is_default: boolean;
}

export interface LlmConfigsState {
  configs: LlmConfig[];
  /** Features sent somewhere other than the default: { feature: config id }. */
  routes: Record<string, string>;
  features: { id: string; label: string }[];
  providers: LlmProviderInfo[];
}

export interface LlmModelInfo {
  id: string;
  name: string;
  context_window: number | null;
  max_output_tokens: number | null;
  image_support: boolean | null;
  reasoning_levels: string[] | null;
}

export type LlmConfigInput = Omit<LlmConfig, 'id' | 'is_default' | 'context_window'> & { context_window: number | null };

/** The configuration a feature uses, or undefined when no LLM is set up. */
export function llmConfigFor(state: LlmConfigsState, feature: string): LlmConfig | undefined {
  return state.configs.find((c) => c.id === state.routes[feature]) ?? state.configs.find((c) => c.is_default);
}

// LLM: configurations (Data › LLM), Life Summary and postcards
export const llm = {
  configs: () => request<LlmConfigsState>('/llm/configs'),
  createConfig: (data: LlmConfigInput) =>
    request<LlmConfigsState>('/llm/configs', { method: 'POST', body: JSON.stringify(data) }),
  updateConfig: (id: string, data: LlmConfigInput) =>
    request<LlmConfigsState>(`/llm/configs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteConfig: (id: string) => request<LlmConfigsState>(`/llm/configs/${id}`, { method: 'DELETE' }),
  setDefaultConfig: (id: string) => request<LlmConfigsState>(`/llm/configs/${id}/default`, { method: 'PUT' }),
  /** Send a feature to a configuration; null = the default. */
  setRoute: (feature: string, configId: string | null) =>
    request<LlmConfigsState>(`/llm/routes/${feature}`, { method: 'PUT', body: JSON.stringify({ config_id: configId }) }),
  /** The models a service offers. A masked key uses the one saved for `config_id`. */
  models: (data: { config_id?: string; provider: string; api_url: string | null; api_key: string | null }) =>
    request<{ models: LlmModelInfo[] }>('/llm/models', { method: 'POST', body: JSON.stringify(data) }),
  /** "Postcard From Your Past" — one received postcard (front + back data). */
  postcard: () =>
    request<Postcard>('/llm/postcard', { method: 'POST', body: JSON.stringify({}) }),
  /** Received postcards, newest first (history list under the button). */
  postcardHistory: () => request<PostcardSummary[]>('/llm/postcards'),
  getPostcard: (id: string) => request<Postcard>(`/llm/postcards/${id}`),
  deletePostcard: (id: string) =>
    request<{ message: string; id: string }>(`/llm/postcards/${id}`, { method: 'DELETE' }),
  candidateImages: (from: string, to: string) =>
    request<{ assets: { id: string; thumbhash: string | null; originalFileName: string; localDateTime: string }[] }>(
      `/llm/candidate-images?${new URLSearchParams({ from, to })}`
    ),
  /** Starts a summary; generation runs server-side and is polled via summarizeStatus. */
  summarize: (from: string, to: string, imageAssetIds: string[]) =>
    request<{ task_id: string }>('/llm/summarize', {
      method: 'POST',
      body: JSON.stringify({ from, to, image_asset_ids: imageAssetIds }),
    }),
  summarizeStatus: (taskId: string) =>
    request<
      | { status: 'running' }
      | { status: 'error'; error: string }
      | {
          status: 'done';
          result: {
            summary: string;
            images_included: number;
            images_skipped: number;
            /** 'single' = full data in one LLM call, 'map-reduce' = chunked + condensed. */
            mode: 'single' | 'map-reduce';
            /** Number of chunks condensed during the map phase (0 for single). */
            chunks: number;
            /** Number of recursive reduction levels applied to the digests. */
            digest_levels: number;
            /** Always empty (kept for backward compatibility). */
            skipped: { type: string; total: number; included: number }[];
          };
        }
    >(`/llm/summarize/${encodeURIComponent(taskId)}`),
};

// Notifications (Web Push)
export interface PluginNotificationsInfo {
  id: string;
  title: string;
  triggers: { key: string; label: string; description?: string }[];
  enabled: boolean;
}

export const notificationsApi = {
  vapidPublicKey: () => request<{ publicKey: string }>('/notifications/vapid-public-key'),
  subscribe: (subscription: PushSubscriptionJSON, timezone: string, opts: { refreshOnly?: boolean } = {}) =>
    request<{ subscribed: boolean; timezone?: string; owner?: 'none' | 'other' }>('/notifications/subscriptions', {
      method: 'POST',
      body: JSON.stringify({ subscription, timezone, refreshOnly: opts.refreshOnly === true }),
    }),
  unsubscribe: (endpoint: string) =>
    request<{ subscribed: false }>('/notifications/subscriptions', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint }),
    }),
  plugins: () => request<PluginNotificationsInfo[]>('/notifications/plugins'),
  setPluginEnabled: (pluginId: string, enabled: boolean) =>
    request<{ id: string; enabled: boolean }>(`/notifications/plugins/${encodeURIComponent(pluginId)}`, {
      method: 'PUT',
      body: JSON.stringify({ enabled }),
    }),
  test: (endpoint: string) =>
    request<{ result: 'sent' }>('/notifications/test', { method: 'POST', body: JSON.stringify({ endpoint }) }),
};

// ---------------------------------------------------------------------------
// Profile › My Future
// ---------------------------------------------------------------------------

export type FutureHorizon = 'week' | 'month' | 'quarter';
export type FutureTone = 'coach' | 'fortune' | 'analytical' | 'blunt';
export type FutureStatus = 'generating' | 'done' | 'failed';

export interface FutureAgendaEvent {
  kind: 'event';
  event_id: string;
  plugin: string;
  date: string;
  time: string | null;
  end_time: string | null;
  all_day: boolean;
  last_date: string | null;
  title: string;
  location: string | null;
  calendar: string | null;
  note: string | null;
  count?: number;
  dates?: string[];
  event_ids?: string[];
}

export interface FutureAgendaLikely {
  kind: 'likely';
  date: string;
  time: string | null;
  title: string;
  reason: string;
  match: { type: string; keyword: string } | null;
}

export type FutureAgendaItem = FutureAgendaEvent | FutureAgendaLikely;

export interface FutureCurvePoint {
  key: string;
  label: string;
  mood: number | null;
  energy: number | null;
  note: string | null;
  estimated: boolean;
}

export interface FutureResult {
  headline: string;
  agenda: { key: string; label: string; items: FutureAgendaItem[] }[];
  possibilities: { title: string; detail: string; likelihood: 'likely' | 'possible' | 'wildcard' }[];
  feelings: { summary: string; curve: FutureCurvePoint[] };
  mindful: { title: string; detail: string }[];
}

export type FutureEventOutcome = 'attended' | 'missed' | 'unknown' | 'pending' | 'removed';

export interface FutureLookback {
  through: string;
  final: boolean;
  computed_at: string;
  events: {
    counts: Record<FutureEventOutcome, number>;
    items: { event_id: string; title: string; date: string; outcome: FutureEventOutcome }[];
  };
  likely: { hit: number; miss: number; items: { date: string; title: string; hit: boolean; matched: string | null }[] };
  curve: { key: string; mood: number | null; energy: number | null; days: number }[];
  accuracy: { mood_error: number | null; energy_error: number | null; buckets: number };
  reflection: string | null;
  reflection_error: string | null;
}

export interface FutureForecastSummary {
  id: string;
  parent_id: string | null;
  horizon: FutureHorizon;
  tone: FutureTone;
  note: string | null;
  period_from: string;
  period_to: string;
  timezone: string;
  status: FutureStatus;
  phase: string | null;
  error: string | null;
  headline: string | null;
  model: string | null;
  lookback_status: FutureStatus | null;
  lookback_error: string | null;
  lookback_final: boolean | null;
  lookback_at: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface FutureForecast extends FutureForecastSummary {
  result: FutureResult | null;
  lookback: FutureLookback | null;
  meta: {
    events_total: number | null;
    history: { from: string; to: string; entries: number; mode: string; chunks: number } | null;
    prior: { entries: number } | null;
    routines: number | null;
  } | null;
}

export interface FutureStatusInfo {
  llm_configured: boolean;
  has_calendars: boolean;
  running_id: string | null;
  lookback_running_id: string | null;
}

export const future = {
  status: () => request<FutureStatusInfo>('/future/status'),
  list: () => request<FutureForecastSummary[]>('/future'),
  get: (id: string) => request<FutureForecast>(`/future/${encodeURIComponent(id)}`),
  create: (body: { horizon: FutureHorizon; tone: FutureTone; note?: string | null; timezone: string }) =>
    request<{ id: string }>('/future', { method: 'POST', body: JSON.stringify(body) }),
  regenerate: (id: string, body: { tone?: FutureTone; note?: string | null }) =>
    request<{ id: string }>(`/future/${encodeURIComponent(id)}/regenerate`, { method: 'POST', body: JSON.stringify(body) }),
  remove: (id: string) => request<void>(`/future/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  lookback: (id: string) =>
    request<{ id: string }>(`/future/${encodeURIComponent(id)}/lookback`, { method: 'POST', body: JSON.stringify({}) }),
};
