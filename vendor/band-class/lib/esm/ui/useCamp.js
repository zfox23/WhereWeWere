/**
 * Band Camp — a camp as it's happening: who's there, their characters, who's
 * being walked where and what's being said, kept up to date by the server's
 * events, and the camp's clock, which everything there goes by.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { defaultCharacter } from '../core/state';
import { campApi } from './api';
import { bandHost } from './host';
import { albumArtUrl, noteMedia } from './media';
import { fallbackPalette, paletteFromArt } from './palette';
const RETRY_MS = 4000;
/** Mood words for how a card says they hold themselves. */
const MOODS = { bright: [['happy', 3]], low: [['sad', 3]], calm: [] };
/** Enough of a character to draw them. */
export const drawable = (c) => ({ ...defaultCharacter(c.member_id), name: c.name, title: c.title, instrument: c.instrument, look: c.look, moods: MOODS[c.mood] });
export function useCamp(id) {
    const [view, setView] = useState(null);
    const [error, setError] = useState(null);
    /** Left, sent home, or the camp has closed. */
    const [over, setOver] = useState(false);
    const [here, setHere] = useState([]);
    const [talks, setTalks] = useState([]);
    const [palettes, setPalettes] = useState(new Map());
    const steers = useRef(new Map());
    const ahead = useRef(0);
    const now = useCallback(() => Date.now() + ahead.current, []);
    const reload = useCallback(async () => {
        try {
            const asked = Date.now();
            const v = await campApi.get(id);
            const host = bandHost();
            for (const c of v.characters) {
                const under = `/camps/${encodeURIComponent(id)}`;
                const whose = encodeURIComponent(c.person_id);
                noteMedia(c.person_id === v.me
                    ? null
                    : { art: (a) => host.url(`${under}/art/${whose}/${encodeURIComponent(a)}`), preview: (k) => host.url(`${under}/preview/${whose}?song_key=${encodeURIComponent(k)}`) }, c.songs.map((s) => ({ song_key: s.song_key, art_id: s.art_id })), [c.art_id]);
            }
            // Half the way there and back.
            ahead.current = v.now - (asked + Date.now()) / 2;
            setView(v);
            setError(null);
        }
        catch (e) {
            setError(e.message);
        }
    }, [id]);
    const reloadTalks = useCallback(async () => {
        try {
            setTalks(await campApi.talks(id));
        }
        catch {
            /* the camp's own error says it */
        }
    }, [id]);
    useEffect(() => {
        void reload();
        void reloadTalks();
    }, [reload, reloadTalks]);
    const loaded = !!view;
    useEffect(() => {
        if (!loaded || over || typeof EventSource === 'undefined')
            return;
        let source;
        let timer = null;
        let done = false;
        const listen = () => {
            source = new EventSource(bandHost().url(`/camps/${encodeURIComponent(id)}/live`));
            source.onmessage = (m) => {
                const e = JSON.parse(m.data);
                switch (e.type) {
                    case 'hello':
                        steers.current = new Map(Object.entries(e.steers));
                        setHere(e.here);
                        break;
                    case 'here':
                        setHere(e.here);
                        break;
                    case 'steer':
                        steers.current.set(e.key, e.steer);
                        break;
                    case 'changed':
                        void reload();
                        break;
                    case 'talk':
                        // (Whether it's mine to take down comes with the journal.)
                        setTalks((list) => [{ ...e.talk, removable: list.find((t) => t.id === e.talk.id)?.removable ?? false }, ...list.filter((t) => t.id !== e.talk.id)]);
                        void reloadTalks();
                        break;
                    case 'untalk':
                        setTalks((list) => list.filter((t) => t.id !== e.id));
                        break;
                    case 'bye':
                        done = true;
                        source.close();
                        setOver(true);
                }
            };
            source.onerror = () => {
                // The browser tries again by itself unless it was refused; then see how things stand.
                if (done || source.readyState !== EventSource.CLOSED)
                    return;
                timer = setTimeout(() => {
                    void reload();
                    listen();
                }, RETRY_MS);
            };
        };
        listen();
        return () => {
            done = true;
            if (timer)
                clearTimeout(timer);
            source.close();
        };
    }, [id, loaded, over, reload, reloadTalks]);
    const characters = view?.characters;
    useEffect(() => {
        if (!characters)
            return;
        let alive = true;
        void Promise.all(characters.map(async (c) => [c.key, await paletteFromArt(c.art_id ? albumArtUrl(c.art_id) : null, c.key)])).then((list) => alive && setPalettes(new Map(list)));
        return () => {
            alive = false;
        };
    }, [characters]);
    const cast = useMemo(() => (characters ?? []).map((c) => ({ card: c, character: drawable(c), palette: palettes.get(c.key) ?? fallbackPalette(c.key) })), [characters, palettes]);
    const keys = useMemo(() => (characters ?? []).map((c) => c.key), [characters]);
    return { view, error, over, here, talks, cast, keys, steers, now, reload, setError };
}
