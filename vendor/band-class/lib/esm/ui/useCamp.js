/**
 * Band Camp — a camp as it's happening: who's there, their characters, who's
 * being walked where and what's being said, kept up to date by the server's
 * events, and the camp's clock, which everything there goes by.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { defaultCharacter } from '../core/state';
import { LINE_MS } from '../core/people';
import { NO_OPINIONS } from '../core/opinions';
import { nearestStanding, wayBetween, wayLength } from '../core/camp/ground';
import { SPEED, besides, charKey, whereIs } from '../core/camp/wander';
import { campApi } from './api';
import { bandHost, isExported } from './host';
import { albumArtUrl, noteMedia } from './media';
import { fallbackPalette, paletteFromArt } from './palette';
const RETRY_MS = 4000;
/** In an exported copy: how soon the first of its conversations is had again, and how long between them (ms). */
const FIRST_TALK_MS = 12_000;
const BETWEEN_TALKS_MS = 75_000;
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
    const [opinions, setOpinions] = useState(NO_OPINIONS);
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
            // (An exported copy has no server to be ahead of.)
            ahead.current = isExported() ? 0 : v.now - (asked + Date.now()) / 2;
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
    // (An exported copy goes without: they were said among those at the camp.)
    const reloadOpinions = useCallback(async () => {
        if (isExported())
            return;
        try {
            setOpinions(await campApi.opinions(id));
        }
        catch {
            /* the camp's own error says it */
        }
    }, [id]);
    useEffect(() => {
        void reload();
        void reloadTalks();
        void reloadOpinions();
    }, [reload, reloadTalks, reloadOpinions]);
    const loaded = !!view;
    useEffect(() => {
        if (!loaded || over || isExported() || typeof EventSource === 'undefined')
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
                        // (Again after a dropped connection: something may have been missed.)
                        void reloadOpinions();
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
                        void reloadOpinions();
                        break;
                    case 'talk':
                        // (Whether it's mine to take down comes with the journal.)
                        setTalks((list) => [{ ...e.talk, removable: list.find((t) => t.id === e.talk.id)?.removable ?? false }, ...list.filter((t) => t.id !== e.talk.id)]);
                        void reloadTalks();
                        break;
                    case 'untalk':
                        setTalks((list) => list.filter((t) => t.id !== e.id));
                        break;
                    case 'opinions':
                        void reloadOpinions();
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
    }, [id, loaded, over, reload, reloadTalks, reloadOpinions]);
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
    /** Walk one of mine there. In an exported copy it's between them and whoever's looking. */
    const walk = useCallback(async (memberId, x, y) => {
        if (!isExported() || !view)
            return campApi.walk(id, memberId, x, y);
        const key = charKey(view.me, memberId);
        const t = now();
        const from = whereIs(view.seed, keys, key, t, steers.current.get(key));
        for (const [k, s] of steers.current)
            if (k !== key && s.until === null)
                steers.current.set(k, { ...s, until: t });
        const steer = { way: wayBetween([from.x, from.y], nearestStanding(x, y)), at: t, until: null };
        steers.current.set(key, steer);
        return steer;
    }, [id, view, keys, now]);
    const release = useCallback(async () => {
        if (!isExported())
            return campApi.release(id);
        for (const [k, s] of steers.current)
            if (s.until === null)
                steers.current.set(k, { ...s, until: now() });
    }, [id, now]);
    // An exported copy's conversations, had again one after another: one walks up to the other, and they talk.
    const told = useRef(talks);
    told.current = talks;
    const some = talks.length > 0;
    useEffect(() => {
        if (!isExported() || !view || !some)
            return;
        let n = 0;
        let timer;
        const wait = (ms, then) => void (timer = setTimeout(then, ms));
        const begin = () => {
            const list = told.current;
            const free = (k) => keys.includes(k) && steers.current.get(k)?.until !== null;
            // Not someone who's being walked.
            const i = list.findIndex((_, j) => free(list[(n + j) % list.length].a.key) && free(list[(n + j) % list.length].b.key));
            if (i < 0)
                return wait(BETWEEN_TALKS_MS / 5, begin);
            const talk = list[(n + i) % list.length];
            n += i + 1;
            const t = now();
            const at = (k) => whereIs(view.seed, keys, k, t, steers.current.get(k));
            const [a, b] = [at(talk.a.key), at(talk.b.key)];
            const [x, y] = nearestStanding(b.x, b.y);
            const way = wayBetween([a.x, a.y], nearestStanding(...besides({ x, y, dir: 0 }, a)));
            const there = (wayLength(way) / SPEED) * 1000 + 600;
            const until = t + there + talk.lines.length * LINE_MS + 2000;
            steers.current.set(talk.b.key, { way: [[x, y]], at: t, until });
            steers.current.set(talk.a.key, { way, at: t, until });
            wait(there, () => {
                setTalks((all) => all.map((q) => ({ ...q, told_at: q.id === talk.id ? now() : null })));
                wait(until - now() + BETWEEN_TALKS_MS, begin);
            });
        };
        wait(FIRST_TALK_MS, begin);
        return () => clearTimeout(timer);
    }, [view, keys, some, now]);
    return { view, error, over, here, talks, opinions, setOpinions, cast, keys, steers, now, reload, setError, walk, release };
}
