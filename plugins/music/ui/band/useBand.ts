/**
 * Band Class — the class's data for both pages, the draft job's progress,
 * and each student's colours from their album art.
 */

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { albumArtUrl } from '../api';
import { bandApi, type BandMember, type BandView, type Character, type CharacterPatch, type DraftRequest, type JobStatus } from './api';
import { artIdOf, newVisitSeed } from './format';
import { fallbackPalette, paletteFromArt } from './palette';
import type { Palette } from './art/figure';

export interface BandContextValue {
  view: BandView | null;
  error: string | null;
  setView: (v: BandView) => void;
  reload: () => Promise<void>;
  patchCharacter: (id: string, patch: CharacterPatch) => Promise<Character | null>;
  draft: (req: DraftRequest) => Promise<void>;
  job: JobStatus | null;
  jobError: string | null;
  cancelJob: () => void;
  palettes: Map<string, Palette>;
  editing: boolean;
  setEditing: (v: boolean) => void;
  /** This visit's shuffle: the same order on the classroom and a student's page, a new one next visit. */
  seed: number;
}

export const BandContext = createContext<BandContextValue | null>(null);

export function useBandContext(): BandContextValue {
  const v = useContext(BandContext);
  if (!v) throw new Error('Band Class context missing');
  return v;
}

export function usePalettes(members: BandMember[] | undefined): Map<string, Palette> {
  const [palettes, setPalettes] = useState<Map<string, Palette>>(new Map());
  useEffect(() => {
    if (!members) return;
    let alive = true;
    const initial = new Map(members.map((m) => [m.id, fallbackPalette(m.id)]));
    setPalettes((prev) => new Map([...initial, ...[...prev].filter(([id]) => initial.has(id))]));
    Promise.all(
      members.map(async (m) => {
        const art = artIdOf(m);
        return [m.id, await paletteFromArt(art ? albumArtUrl(art) : null, m.id)] as const;
      }),
    ).then((list) => {
      if (alive) setPalettes(new Map(list));
    });
    return () => {
      alive = false;
    };
  }, [members]);
  return palettes;
}

export function useBandState(): BandContextValue {
  const [view, setView] = useState<BandView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<JobStatus | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [seed] = useState(newVisitSeed);
  const jobId = useRef<string | null>(null);
  const lastDone = useRef<number | undefined>(undefined);

  const reload = useCallback(async () => {
    try {
      const v = await bandApi.get();
      setView(v);
      setError(null);
      if (v.draft_job_id && !jobId.current) jobId.current = v.draft_job_id;
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Follow the draft job: new students show up as they're written.
  useEffect(() => {
    const timer = setInterval(async () => {
      const id = jobId.current ?? view?.draft_job_id ?? null;
      if (!id) return;
      jobId.current = id;
      try {
        const j = await bandApi.job(id);
        setJob(j);
        const done = j.progress?.done;
        if (done !== lastDone.current) {
          lastDone.current = done;
          reload();
        }
        if (!['pending', 'running'].includes(j.status)) {
          jobId.current = null;
          if (j.status === 'failed') setJobError(j.error ?? 'Writing the class failed.');
          reload();
        }
      } catch {
        /* try again */
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [reload, view?.draft_job_id]);

  const patchCharacter = useCallback(async (id: string, patch: CharacterPatch) => {
    try {
      const c = await bandApi.patchCharacter(id, patch);
      setView((v) => (v ? { ...v, members: v.members.map((m) => (m.id === id ? { ...m, character: c } : m)) } : v));
      return c;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  }, []);

  const draft = useCallback(async (req: DraftRequest) => {
    setJobError(null);
    try {
      const { job: started } = await bandApi.draft(req);
      jobId.current = started.id;
      setJob({ id: started.id, status: 'pending', progress: { message: 'Starting…' } });
    } catch (e) {
      const err = e as Error & { status?: number };
      setJobError(err.message);
    }
  }, []);

  const cancelJob = useCallback(() => {
    const id = jobId.current ?? job?.id;
    if (id) bandApi.cancelJob(id).catch(() => {});
  }, [job?.id]);

  const palettes = usePalettes(view?.members);
  return { view, error, setView, reload, patchCharacter, draft, job, jobError, cancelJob, palettes, editing, setEditing, seed };
}
