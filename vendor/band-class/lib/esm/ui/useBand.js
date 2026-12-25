/**
 * Band Class — a class's data for its pages (one's own, someone else's, or
 * the one behind a link), the draft job's progress, and each student's
 * colours from their album art.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { albumArtUrl } from './media';
import { bandApi, journalApi } from './api';
import { artIdOf, newVisitSeed } from './format';
import { bandHost, isExported } from './host';
import { mediaUnder, noteMembers } from './media';
import { fallbackPalette, paletteFromArt } from './palette';
/** Where a class's own pages start. */
export const homeOf = (source) => {
    const { base, openPage } = bandHost();
    return source.kind === 'visit' ? `${base}/visit/${encodeURIComponent(source.personId)}` : source.kind === 'link' ? openPage(source.token) : base;
};
async function load(source) {
    const host = bandHost();
    if (source.kind === 'mine') {
        const view = await bandApi.get();
        noteMembers(null, view.members);
        return view;
    }
    const under = source.kind === 'visit'
        ? mediaUnder((path) => host.url(`/visit/${encodeURIComponent(source.personId)}${path}`))
        : mediaUnder((path) => host.openUrl(`/${encodeURIComponent(source.token)}${path}`));
    const view = await (source.kind === 'visit' ? bandApi.visit(source.personId) : bandApi.open(source.token));
    noteMembers(under, view.members);
    return view;
}
export const BandContext = createContext(null);
export function useBandContext() {
    const v = useContext(BandContext);
    if (!v)
        throw new Error('Band Class context missing');
    return v;
}
export function usePalettes(members) {
    const [palettes, setPalettes] = useState(new Map());
    useEffect(() => {
        if (!members)
            return;
        let alive = true;
        const initial = new Map(members.map((m) => [m.id, fallbackPalette(m.id)]));
        setPalettes((prev) => new Map([...initial, ...[...prev].filter(([id]) => initial.has(id))]));
        Promise.all(members.map(async (m) => {
            const art = artIdOf(m);
            return [m.id, await paletteFromArt(art ? albumArtUrl(art) : null, m.id)];
        })).then((list) => {
            if (alive)
                setPalettes(new Map(list));
        });
        return () => {
            alive = false;
        };
    }, [members]);
    return palettes;
}
const MINE = { kind: 'mine' };
/** (Mount it afresh for another class: the source doesn't change while it's there.) */
export function useBandState(source = MINE) {
    const [view, setView] = useState(null);
    const [error, setError] = useState(null);
    const [job, setJob] = useState(null);
    const [jobError, setJobError] = useState(null);
    const [editing, setEditing] = useState(false);
    const [seed] = useState(newVisitSeed);
    const [from] = useState(source);
    const readOnly = from.kind !== 'mine' || isExported();
    const jobId = useRef(null);
    const lastDone = useRef(undefined);
    const reload = useCallback(async () => {
        try {
            const v = await load(from);
            setView(v);
            setError(null);
            if (v.draft_job_id && !jobId.current)
                jobId.current = v.draft_job_id;
        }
        catch (e) {
            setError(e.message);
        }
    }, [from]);
    useEffect(() => {
        reload();
    }, [reload]);
    // It's being looked at: its students go on talking, by the clock here.
    useEffect(() => {
        if (!readOnly)
            journalApi.seen().catch(() => { });
    }, [readOnly]);
    // Follow the draft job: new students show up as they're written.
    useEffect(() => {
        if (readOnly)
            return;
        const timer = setInterval(async () => {
            const id = jobId.current ?? view?.draft_job_id ?? null;
            if (!id)
                return;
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
                    if (j.status === 'failed')
                        setJobError(j.error ?? 'Writing the class failed.');
                    // Somebody couldn't be written, or only from their music: say so.
                    else if (j.progress?.failed)
                        setJobError(j.progress.message ?? 'Some of them couldn’t be written.');
                    reload();
                }
            }
            catch {
                /* try again */
            }
        }, 2000);
        return () => clearInterval(timer);
    }, [reload, readOnly, view?.draft_job_id]);
    const putCharacter = useCallback((id, c) => setView((v) => (v ? { ...v, members: v.members.map((m) => (m.id === id ? { ...m, character: c } : m)) } : v)), []);
    const patchCharacter = useCallback(async (id, patch) => {
        try {
            const c = await bandApi.patchCharacter(id, patch);
            putCharacter(id, c);
            return c;
        }
        catch (e) {
            setError(e.message);
            return null;
        }
    }, [putCharacter]);
    const draft = useCallback(async (req) => {
        setJobError(null);
        try {
            const { job: started } = await bandApi.draft(req);
            jobId.current = started.id;
            setJob({ id: started.id, status: 'pending', progress: { message: 'Starting…', ...(req.interview ? { interview: req.ids?.[0] } : {}) } });
        }
        catch (e) {
            const err = e;
            setJobError(err.message);
        }
    }, []);
    const cancelJob = useCallback(() => {
        const id = jobId.current ?? job?.id;
        if (id)
            bandApi.cancelJob(id).catch(() => { });
    }, [job?.id]);
    const palettes = usePalettes(view?.members);
    return { source: from, readOnly, view, error, setView, reload, putCharacter, patchCharacter, draft, job, jobError, cancelJob, palettes, editing, setEditing, seed };
}
