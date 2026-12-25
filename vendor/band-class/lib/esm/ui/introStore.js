/**
 * Band Class — how far each newcomer has got with a class's introduction
 * (core/intro.ts), kept on their device, one record for each class; and
 * whether its owner is writing it just now.
 */
import { useSyncExternalStore } from 'react';
import { hasIntro, newcomer, sanitizeProgress } from '../core/intro';
import { bandHost, isExported } from './host';
const KEY = 'wwp.band.intro.';
/** Where an exported copy keeps what's said at Band Camp, which has no class to ask. */
export const EXPORT_CAMP_NOTE_KEY = 'music.band.campNote';
/** Which class it is, as far as this device is concerned. */
export const introKey = (source) => (isExported() ? 'copy' : source.kind === 'visit' ? `visit:${source.personId}` : source.kind === 'link' ? `link:${source.token}` : 'mine');
const kept = new Map();
const listeners = new Set();
const tell = () => listeners.forEach((f) => f());
const listen = (f) => {
    listeners.add(f);
    return () => void listeners.delete(f);
};
/** Null: never begun here. */
function read(key) {
    if (!kept.has(key)) {
        let was = null;
        try {
            const raw = localStorage.getItem(KEY + key);
            if (raw)
                was = sanitizeProgress(JSON.parse(raw));
        }
        catch {
            /* private mode, or not one of ours */
        }
        kept.set(key, was);
    }
    return kept.get(key);
}
export const introProgress = (key) => read(key) ?? newcomer();
/** (`quietly`: nothing that's showing depends on it.) */
export function noteIntro(key, change, quietly = false) {
    const next = { ...introProgress(key), ...change };
    kept.set(key, next);
    try {
        localStorage.setItem(KEY + key, JSON.stringify(next));
    }
    catch {
        /* private mode: it lasts as long as the page */
    }
    if (!quietly)
        tell();
}
/** As if they'd never been here. For the owner, whose own class says nothing to them otherwise, this is also what begins it. */
export const beginIntro = (key) => noteIntro(key, newcomer());
/** For tests: as if just opened. */
export const forgetIntro = () => kept.clear();
/** This class's introduction, when it's to be shown to whoever's looking; and how far they've got. */
export function useIntro(view, source) {
    const key = introKey(source);
    const progress = useSyncExternalStore(listen, () => read(key));
    const i = view?.state.intro ?? null;
    return { key, intro: hasIntro(i) && (key !== 'mine' || progress !== null) ? i : null, progress: progress ?? NOBODY };
}
const NOBODY = newcomer();
/** In an exported copy: what its owner says at Band Camp, and who they are. */
export function campNote() {
    const v = bandHost().exported()?.extra(EXPORT_CAMP_NOTE_KEY);
    return typeof v?.text === 'string' && v.text ? { text: v.text, by: typeof v.by === 'string' ? v.by : '' } : null;
}
// --- writing it ---------------------------------------------------------------------------
let writing = false;
export const writeIntro = (on) => {
    writing = on;
    tell();
};
export const useWritingIntro = () => useSyncExternalStore(listen, () => writing);
