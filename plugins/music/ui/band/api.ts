/**
 * Band Class API (`/api/v1/music/band*`).
 */

import { jobs, request } from '../../../../client/src/api/client';
import type { BandGuest, BandSegment, CatalogOverrides, Character, CharacterField } from '../../band/state';
import type { BandView, PickCandidates } from '../../band/types';

export type { BandView, BandMember, BandStats, BandSong, PickCandidates } from '../../band/types';
export type { BandGuest, BandSegment, CatalogOverrides, Character, CharacterField } from '../../band/state';

export type GuestInput = Pick<BandGuest, 'from' | 'to' | 'songs' | 'artists'>;

export interface CharacterPatch {
  name?: string;
  title?: string;
  instrument?: string;
  look?: Partial<Character['look']>;
  scene?: Partial<Character['scene']>;
  moods?: [string, number][];
  sections?: Partial<Character['sections']>;
  note?: string;
}

export interface DraftRequest {
  ids?: string[];
  fields?: CharacterField[];
  force?: boolean;
  onlyNew?: boolean;
}

export interface JobStatus {
  id: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress?: { message?: string; done?: number; total?: number } | null;
  error?: string | null;
}

export const bandApi = {
  get: () => request<BandView>('/music/band'),
  setTitle: (body: { title?: string | null; subtitle?: string | null }) =>
    request<{ title: string | null; subtitle: string | null }>('/music/band', { method: 'PATCH', body: JSON.stringify(body) }),
  setSegments: (segments: BandSegment[]) =>
    request<BandView>('/music/band/segments', { method: 'PUT', body: JSON.stringify({ segments }) }),
  resetSegments: () => request<BandView>('/music/band/segments/reset', { method: 'POST' }),
  patchCharacter: (id: string, patch: CharacterPatch) =>
    request<Character>(`/music/band/characters/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  draft: (body: DraftRequest) => request<{ job: { id: string } }>('/music/band/draft', { method: 'POST', body: JSON.stringify(body) }),
  pick: (from: string, to: string, q = '') =>
    request<PickCandidates>(`/music/band/pick?${new URLSearchParams({ from, to, ...(q ? { q } : {}) })}`),
  addGuest: (guest: GuestInput) => request<{ id: string; view: BandView }>('/music/band/guests', { method: 'POST', body: JSON.stringify(guest) }),
  patchGuest: (id: string, guest: Partial<GuestInput>) =>
    request<BandView>(`/music/band/guests/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(guest) }),
  deleteGuest: (id: string) => request<BandView>(`/music/band/guests/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  setCatalog: (catalog: CatalogOverrides) =>
    request<{ catalog: CatalogOverrides }>('/music/band/catalog', { method: 'PUT', body: JSON.stringify({ catalog }) }),
  job: (id: string) => jobs.get(id) as Promise<JobStatus>,
  cancelJob: (id: string) => jobs.cancel(id),
};
