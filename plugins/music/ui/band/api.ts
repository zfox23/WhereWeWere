/**
 * Band Class API (`/api/v1/music/band*`).
 */

import { jobs, request } from '../../../../client/src/api/client';
import type { BandSegment, Character, CharacterField } from '../../band/state';
import type { BandView } from '../../band/types';

export type { BandView, BandMember, BandStats, BandSong } from '../../band/types';
export type { BandSegment, Character, CharacterField } from '../../band/state';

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
  job: (id: string) => jobs.get(id) as Promise<JobStatus>,
  cancelJob: (id: string) => jobs.cancel(id),
};
