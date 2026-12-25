/**
 * Band Class — what's being said in the room on a student's page. The words
 * are written by the server (server/journal.ts), whoever's looking; when some
 * come while one's there, they're said, a line at a time.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { LINE_MS } from '../core';
import { journalApi } from './api';
/** How often it's asked whether they've got talking; and while they're finding the words (ms). */
const LISTEN = 20_000;
const SOON = 3_000;
/** Conversations that have been heard, or that were over before one came by. */
const heard = new Set();
/** `there`: who's in the room `place`, by member. `on`: it's one's own class. */
export function useRoomTalk(on, place, there) {
    const [entry, setEntry] = useState(null);
    const [speech, setSpeech] = useState(null);
    const [asking, setAsking] = useState(false);
    const [error, setError] = useState(null);
    /** Somebody asked for this one: if it doesn't come, it's said. */
    const wanted = useRef(null);
    const company = there.length > 1;
    const who = there.join('\n');
    const here = useCallback((e) => e.where.at === 'room' && e.where.place === place && e.speakers.every((s) => who.split('\n').includes(s.member_id)), [place, who]);
    const listen = useCallback(async () => {
        const { entries } = await journalApi.now();
        const lost = entries.find((e) => e.id === wanted.current && e.status === 'failed');
        if (lost) {
            wanted.current = null;
            setError(lost.error);
        }
        setEntry((had) => {
            const next = entries.find((e) => here(e) && (e.status === 'writing' || (e.status === 'done' && !heard.has(e.id)))) ?? null;
            // (One that's being said goes on to its end.)
            if (had?.status === 'done' && !heard.has(had.id) && here(had))
                return had;
            return had && next && had.id === next.id && had.status === next.status ? had : next;
        });
    }, [here]);
    const writing = entry?.status === 'writing';
    useEffect(() => {
        if (!on || !company)
            return void setEntry(null);
        const ask = () => void (document.hidden || listen().catch(() => { }));
        ask();
        const timer = setInterval(ask, writing ? SOON : LISTEN);
        return () => clearInterval(timer);
    }, [on, company, writing, listen]);
    useEffect(() => setError(null), [place]);
    useEffect(() => {
        if (!entry)
            return void setSpeech(null);
        const from = Date.now();
        const say = () => {
            if (entry.status === 'writing') {
                const s = entry.speakers[Math.floor(Date.now() / 1600) % entry.speakers.length];
                return setSpeech({ member: s.member_id, name: s.name, text: '…' });
            }
            const line = entry.lines[Math.floor((Date.now() - from) / LINE_MS)];
            if (!line) {
                heard.add(entry.id);
                return setEntry(null);
            }
            const s = entry.speakers[line.by];
            setSpeech((had) => (had?.member === s.member_id && had.text === line.text ? had : { member: s.member_id, name: s.name, text: line.text }));
        };
        say();
        const timer = setInterval(say, 250);
        return () => clearInterval(timer);
    }, [entry]);
    const start = async () => {
        setAsking(true);
        setError(null);
        try {
            const e = await journalApi.talk(place);
            wanted.current = e.id;
            setEntry(e);
        }
        catch (e) {
            setError(e.message);
        }
        finally {
            setAsking(false);
        }
    };
    return { speech, writing, talking: !!entry, asking, error, start };
}
