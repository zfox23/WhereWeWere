import { jsx as _jsx } from "react/jsx-runtime";
/**
 * Band Class — telling whoever's page this is what its visitors do, if the
 * page has Umami on it (an exported copy can: its owner puts the code in when
 * exporting). Without it, everything here does nothing.
 *
 * What's sent: what was done, and to which of the class's own students, songs
 * and things. Other people's characters at Band Camp are never named.
 */
import { useEffect, useMemo, useRef } from 'react';
const umami = () => window.umami;
/** In place of the name of a character who's somebody else's. */
export const SOMEONE_ELSES = 'someone else’s';
/**
 * A class for what Umami's session recorder leaves out: what moves with every
 * frame (each move would be recorded, and slow the page down), and other
 * people's characters.
 */
export const UNRECORDED = 'rr-block';
/** Something a visitor did. `event`: at most 50 characters. */
export function track(event, data) {
    const send = () => {
        try {
            void Promise.resolve(umami()?.track(event, data)).catch(() => { });
        }
        catch {
            /* it's never in the way of the page */
        }
    };
    // Its script may still be on its way.
    if (!umami() && document.readyState !== 'complete' && document.querySelector('script[data-website-id]'))
        window.addEventListener('load', send, { once: true });
    else
        send();
}
/** The same, for what's done over and over: each event only once for each `visit` (whose page it is, say). */
export function useTrackOnce(visit) {
    return useMemo(() => {
        void visit;
        const sent = new Set();
        return (event, data) => {
            if (sent.has(event))
                return;
            sent.add(event);
            track(event, data);
        };
    }, [visit]);
}
/** Letters a second no reader gets through: about 700 words a minute. */
const SKIMMING = 65;
/** Put after a text, says when it's been read: its end is on the screen, and there's been time to get there. */
export function ReadToHere({ letters, onRead }) {
    const ref = useRef(null);
    const read = useRef(onRead);
    read.current = onRead;
    useEffect(() => {
        const el = ref.current;
        if (!el || !letters || typeof IntersectionObserver === 'undefined')
            return;
        const from = Date.now();
        let timer;
        const seen = new IntersectionObserver((entries) => {
            clearTimeout(timer);
            if (!entries.at(-1)?.isIntersecting)
                return;
            timer = setTimeout(() => {
                seen.disconnect();
                read.current(Math.round((Date.now() - from) / 1000));
            }, Math.max(500, (letters / SKIMMING) * 1000 - (Date.now() - from)));
        });
        seen.observe(el);
        return () => {
            clearTimeout(timer);
            seen.disconnect();
        };
    }, [letters]);
    return _jsx("div", { ref: ref, "aria-hidden": true, style: { height: 1, margin: 0 } });
}
