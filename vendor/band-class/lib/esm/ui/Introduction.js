import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — a class introducing itself to whoever's new, as they look
 * around: one thing at a time, with quiet in between, and never in the way.
 * What comes when is decided in core/intro.ts; here it's shown, and what they
 * do is noted.
 */
import { useEffect, useRef, useState } from 'react';
import { bubbleFor, filledIn, foundLine, guideOf, introFor, momentFor, momentOf } from '../core/intro';
import { requestSound, soundLive } from './audio';
import { useBoxSize } from './fit';
import { displayName } from './format';
import { Bubble, FoldedNotes, OfTheirOwn, OpenNote, signature } from './IntroPieces';
import { campNote, introProgress, noteIntro, useIntro } from './introStore';
import { track } from './track';
import { useBandContext } from './useBand';
/** Time to take in a page before anyone says anything, and between one thing and the next (ms). */
export const SETTLE = 1600;
export const QUIET = 7000;
/** The hello waits this long for somebody to turn the sound on: it's half of what there is here (ms). */
export const PATIENT = 45_000;
/** On the screen for less than this, it hasn't been read. */
const GLIMPSE = 1500;
const TICK = 500;
/** As a student's page has it (StudentPage.tsx). */
export const WIDE = 900;
export const PANEL_W = 420;
const NOTE_LABEL = (by, fresh) => `${fresh ? 'A note' : 'The note'} from ${by || 'whoever made this'}`;
const isHello = (s) => s?.kind === 'moment' && s.id === 'hello';
const without = (list, x) => list.filter((y) => y !== x);
/** `member`: whose page it is, if it's somebody's. */
export function Introduction({ member }) {
    const { view, source, palettes, editing, seed } = useBandContext();
    const { key, intro: whole, progress } = useIntro(view, source);
    const members = view?.members ?? [];
    // (Its owner, trying it out, sees what anybody would, switched on or not.)
    const intro = whole && introFor({ ...whole, on: true }, new Set(members.map((m) => m.id)));
    const known = member !== null && members.some((m) => m.id === member);
    const on = !!intro && !editing && (member === null || known);
    const [sizeRef, size] = useBoxSize();
    const wide = (size?.w ?? 0) >= WIDE;
    const [bubble, setBubble] = useState(null);
    const [open, setOpen] = useState(null);
    const held = useRef(false);
    const since = useRef(0);
    const quiet = useRef(0);
    const at = member === null ? { page: 'class' } : { page: 'student', member };
    // They've met somebody (or gone back to the room).
    useEffect(() => {
        if (!on)
            return;
        quiet.current = Date.now() + SETTLE;
        const p = introProgress(key);
        if (member !== null && !p.met.includes(member))
            noteIntro(key, { met: [...p.met, member] });
    }, [on, key, member]);
    const done = (show) => {
        const p = introProgress(key);
        if (show.kind === 'puzzle')
            noteIntro(key, { puzzled: [...without(p.puzzled, show.member), show.member] });
        else
            noteIntro(key, { shown: [...without(p.shown, show.id), show.id] });
    };
    const over = (show) => {
        done(show);
        setBubble(null);
        held.current = false;
        quiet.current = Date.now() + QUIET;
    };
    // Somebody who was puzzled on their own page doesn't follow one to the next; and hello's over once they're off exploring.
    const showing = useRef(null);
    showing.current = bubble;
    useEffect(() => () => {
        const show = showing.current;
        if (show?.kind !== 'puzzle' && !isHello(show))
            return;
        if (Date.now() - since.current >= GLIMPSE)
            done(show);
        setBubble(null);
    }, 
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [member, key]);
    /** `asked`: they opened it themselves. */
    const unfold = (id, asked = false) => {
        track(asked ? 'Note opened' : 'Note shown', { note: id });
        setBubble(null);
        setOpen({ id, asked });
        const p = introProgress(key);
        if (!p.read.includes(id))
            noteIntro(key, { read: [...p.read, id], ...(id === 'secret' ? { told: p.spent } : {}) });
    };
    const words = (show) => (intro ? filledIn(show.kind === 'puzzle' ? (intro.puzzles[show.member] ?? '') : intro.lines[show.id], members) : '');
    /** What they're holding up as they say it. */
    const findOf = (show) => (show.kind === 'puzzle' ? intro?.finds[show.member] : undefined);
    const tick = useRef(() => { });
    tick.current = () => {
        if (!intro || document.hidden)
            return;
        const now = Date.now();
        const p = introProgress(key);
        const spent = p.spent + TICK / 1000;
        // (Written down now and then; anything else that happens writes it, too.)
        noteIntro(key, { spent }, true);
        if (bubble) {
            const find = findOf(bubble);
            if (find && bubble.kind === 'puzzle') {
                // There's more to take in: it stays till it's tapped, or till there's something else to say and it's been up for long enough.
                const enough = now - since.current >= bubbleFor(`${words(bubble)} ${find.title} ${find.detail}`) + 3000;
                if (!held.current && enough && momentFor(intro, { ...p, puzzled: [...p.puzzled, bubble.member] }, at))
                    over(bubble);
                return;
            }
            const waiting = isHello(bubble) && !soundLive() && at.page === 'class';
            if (!held.current && now - since.current >= (waiting ? PATIENT : bubbleFor(words(bubble))))
                over(bubble);
            return;
        }
        if (open || now < quiet.current)
            return;
        const next = momentFor(intro, p, at);
        if (!next)
            return;
        if (next.kind === 'moment' && momentOf(next.id).voice === 'owner') {
            // It comes open: folded in a corner, it was missed. That's where it goes once it's been read.
            done(next);
            unfold(next.id);
            return;
        }
        since.current = now;
        setBubble(next);
    };
    useEffect(() => {
        if (!on)
            return;
        const t = setInterval(() => tick.current(), TICK);
        return () => clearInterval(t);
    }, [on]);
    const measure = _jsx("div", { ref: sizeRef, "aria-hidden": true, className: "pointer-events-none invisible fixed inset-x-0 top-0 h-px" });
    if (!on || !intro || !view)
        return measure;
    const spot = { page: at.page, wide, right: at.page === 'student' && wide ? PANEL_W : 0 };
    const by = signature(view.owner?.name);
    const guide = guideOf(members);
    const who = bubble?.kind === 'puzzle' ? members.find((m) => m.id === bubble.member) : guide;
    const notes = progress.shown.filter((id) => momentOf(id).voice === 'owner' && id !== 'camp' && !progress.closed.includes(id) && intro.lines[id]);
    const hello = isHello(bubble) && !soundLive();
    return (_jsxs(_Fragment, { children: [measure, bubble && who && (_jsx(Bubble, { who: who, palette: palettes.get(who.id), present: who.id === member, text: words(bubble), found: bubble.kind === 'puzzle' && intro.finds[bubble.member] ? { how: foundLine(intro.finds[bubble.member].kind, bubble.member, seed), thing: intro.finds[bubble.member] } : undefined, spot: spot, tapLabel: hello ? 'Listen' : undefined, onTap: () => {
                    track('Bubble tapped', { said: bubble.kind === 'puzzle' ? 'puzzled' : bubble.id, by: displayName(who, 0) });
                    if (hello)
                        requestSound('bubble');
                    over(bubble);
                }, onHold: (h) => void (held.current = h) }, JSON.stringify(bubble))), open ? (_jsx(OpenNote, { focus: open.asked, label: NOTE_LABEL(by, false), text: filledIn(intro.lines[open.id], members), by: by, spot: spot, onFold: () => {
                    track('Note folded', { note: open.id });
                    setOpen(null);
                    quiet.current = Date.now() + SETTLE;
                }, onClose: () => {
                    track('Note put away', { note: open.id });
                    setOpen(null);
                    quiet.current = Date.now() + SETTLE;
                    noteIntro(key, { closed: [...without(progress.closed, open.id), open.id] });
                }, children: open.id === 'want' && _jsx(OfTheirOwn, { contact: intro.contact }) }, open.id)) : (_jsx(FoldedNotes, { notes: notes.map((id) => ({ id, label: NOTE_LABEL(by, !progress.read.includes(id)), fresh: !progress.read.includes(id) })), spot: spot, onOpen: (id) => unfold(id, true) }))] }));
}
/** At Band Camp in an exported copy: only the owner's note, since the students there are none the wiser. */
export function CampIntroduction() {
    const note = campNote();
    const key = 'copy';
    const [open, setOpen] = useState(false);
    const [here, setHere] = useState(false);
    const [sizeRef, size] = useBoxSize();
    const [, again] = useState(0);
    useEffect(() => {
        const t = setTimeout(() => {
            setHere(true);
            const p = introProgress(key);
            if (!campNote() || p.shown.includes('camp'))
                return;
            track('Note shown', { note: 'camp' });
            noteIntro(key, { shown: [...p.shown, 'camp'], read: [...p.read, 'camp'] });
            setOpen(true);
        }, SETTLE);
        return () => clearTimeout(t);
    }, []);
    const p = introProgress(key);
    const spot = { page: 'camp', wide: (size?.w ?? 0) >= WIDE };
    return (_jsxs(_Fragment, { children: [_jsx("div", { ref: sizeRef, "aria-hidden": true, className: "pointer-events-none invisible fixed inset-x-0 top-0 h-px" }), note && here && !p.closed.includes('camp') && (open ? (_jsx(OpenNote, { label: NOTE_LABEL(note.by, false), text: note.text, by: note.by, focus: false, spot: spot, onFold: () => {
                    track('Note folded', { note: 'camp' });
                    setOpen(false);
                }, onClose: () => {
                    track('Note put away', { note: 'camp' });
                    noteIntro(key, { closed: [...p.closed, 'camp'] });
                    setOpen(false);
                    again((n) => n + 1);
                } })) : (_jsx(FoldedNotes, { notes: [{ id: 'camp', label: NOTE_LABEL(note.by, !p.read.includes('camp')), fresh: !p.read.includes('camp') }], spot: spot, onOpen: () => {
                    track('Note opened', { note: 'camp' });
                    if (!p.read.includes('camp'))
                        noteIntro(key, { read: [...p.read, 'camp'] });
                    setOpen(true);
                } })))] }));
}
