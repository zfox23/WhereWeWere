import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — where a class's introduction is written (Settings › Debug):
 * one thing at a time, where newcomers will come upon it. Somebody in the
 * class asks; what the owner types is said straight away, by whoever will be
 * saying it. The questions are the LLM's if it's been asked for some
 * (server/introAsk.ts), and otherwise from here. The words are only ever the
 * owner's: what might give the secret away is pointed out, and left alone.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Shuffle, X } from 'lucide-react';
import { hashString } from '../core/state';
import { BUBBLE_IDEAL, foundAs, foundLine, INSERTS, INTRO, cleanLink, contactLink, filledIn, givesAway, guideOf, momentOf, noIntro } from '../core/intro';
import { bandApi } from './api';
import { useBoxSize } from './fit';
import { displayName, firstName } from './format';
import { bandHost } from './host';
import { Bubble, LETS_TALK, OfTheirOwn, OpenNote, Portrait, signature } from './IntroPieces';
import { PANEL_W, WIDE } from './Introduction';
import { writeIntro } from './introStore';
import { Taped } from './Margin';
import { AMBER, STORY } from './theme';
import { useBandContext } from './useBand';
const keyOf = (s) => (s.kind === 'moment' ? `moment:${s.id}` : s.kind === 'puzzle' ? `puzzle:${s.m.id}` : 'contact');
/** What a student with nothing from the LLM asks, about the song in their box. */
const PUZZLED_BY = [
    'This was right at the top of my box. Why can’t I stop humming it?',
    'Somebody wore this one out. What do I feel when I hear it?',
    'I know every second of this, and I’ve never heard it before. What do I say about that?',
    'I keep hiding this from the others. What’s so private about it?',
    'This one makes me want to go somewhere. Where?',
];
function askOf(step, intro, guide, turn) {
    if (step.kind === 'contact')
        return null;
    if (step.kind === 'moment') {
        const made = intro.asks.moments[step.id];
        const plain = { by: made?.by ?? guide?.id ?? '', ask: momentOf(step.id).ask, thing: null };
        return made && turn % 2 === 0 ? made : plain;
    }
    const made = intro.asks.puzzles[step.m.id];
    if (made && turn === 0)
        return made;
    const song = step.m.stats.top_songs[turn % Math.max(1, Math.min(5, step.m.stats.top_songs.length))];
    return {
        by: step.m.id,
        ask: PUZZLED_BY[(hashString(step.m.id) + turn) % PUZZLED_BY.length],
        thing: song ? { kind: 'song', title: song.title, detail: [song.artists[0], song.plays ? `${song.plays} plays` : ''].filter(Boolean).join(' · '), ...(song.art_id ? { art_id: song.art_id } : {}), ...(song.album ? { album: song.album } : {}) } : null,
    };
}
const LABEL = 'text-[11px] uppercase tracking-[0.2em] text-stone-400';
const FIELD = 'mt-1 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-stone-50 placeholder:text-stone-500 focus:border-amber-300/60 focus:outline-none';
const PILL = 'flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs text-stone-200 hover:border-white/30 hover:text-white disabled:opacity-40';
export function IntroWriter({ member }) {
    const { view, setView, palettes, seed } = useBandContext();
    const navigate = useNavigate();
    const members = useMemo(() => view?.members ?? [], [view]);
    const intro = view?.state.intro ?? NOTHING;
    const guide = guideOf(members);
    const steps = useMemo(() => [
        { kind: 'moment', id: 'hello' },
        ...members.filter((m) => m.kind !== 'junior').map((m) => ({ kind: 'puzzle', m })),
        { kind: 'moment', id: 'secret' },
        { kind: 'moment', id: 'flicker' },
        { kind: 'moment', id: 'want' },
        { kind: 'contact' },
        { kind: 'moment', id: 'camp' },
    ], [members]);
    const [at, setAt] = useState('moment:hello');
    const i = Math.max(0, steps.findIndex((s) => keyOf(s) === at));
    const step = steps[i];
    /** What's been typed and not saved yet, by step (or part of the contact). */
    const [typed, setTyped] = useState({});
    /** Students whose thing was changed for another, since their line was last touched. */
    const swapped = useRef(new Set());
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [turns, setTurns] = useState({});
    const [sizeRef, size] = useBoxSize();
    const wide = (size?.w ?? 0) >= WIDE;
    const latest = useRef({ view, typed });
    latest.current = { view, typed };
    const save = useCallback(async (more) => {
        // (An address that isn't one yet waits until it is; and something to hold up, until it says something.)
        const ready = (k, v) => (typeof v !== 'string' ? !!v.title.trim() : k !== 'contact:url' || !v.trim() || !!cleanLink(v));
        const words = Object.fromEntries(Object.entries(latest.current.typed).filter(([k, v]) => ready(k, v)));
        if (!Object.keys(words).length && !more)
            return;
        const patch = { lines: {}, puzzles: {}, finds: {}, contact: {}, ...more };
        for (const [k, v] of Object.entries(words)) {
            const [kind, ...rest] = k.split(':');
            patch[kind === 'moment' ? 'lines' : kind === 'puzzle' ? 'puzzles' : kind === 'find' ? 'finds' : 'contact'][rest.join(':')] = v;
        }
        setSaving(true);
        try {
            const next = await bandApi.setIntro(patch);
            const v = latest.current.view;
            if (v)
                setView({ ...v, state: { ...v.state, intro: next } });
            // (What's been typed since is still to be saved.
            // Nor is a space at the end, with more to come, to be tidied away under their fingers.)
            setTyped((now) => {
                const left = Object.entries(now).filter(([k, x]) => words[k] !== x || !tidy(x));
                return left.length === Object.keys(now).length ? now : Object.fromEntries(left);
            });
            if (Object.entries(latest.current.typed).every(([k, x]) => words[k] === x))
                setDirty(false);
            setError(null);
        }
        catch (e) {
            setError(e.message);
        }
        finally {
            setSaving(false);
        }
    }, [setView]);
    useEffect(() => {
        if (!Object.keys(typed).length)
            return;
        const t = setTimeout(() => void save(), 900);
        return () => clearTimeout(t);
    }, [typed, save]);
    useEffect(() => () => void save(), [save]);
    // To where it'll be come upon.
    const { base } = bandHost();
    const home = step?.kind === 'puzzle' ? step.m.id : null;
    useEffect(() => {
        if (home !== member)
            navigate(home ? `${base}/${home}` : base);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [home]);
    const moved = useRef(false);
    useEffect(() => {
        // Somebody tapped on in the class: their turn, then.
        if (moved.current && member && member !== home && steps.some((s) => s.kind === 'puzzle' && s.m.id === member))
            setAt(`puzzle:${member}`);
        moved.current = true;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [member]);
    if (!view || !step)
        return null;
    const valueOf = (k) => {
        const now = typed[k];
        if (typeof now === 'string')
            return now;
        const [kind, ...rest] = k.split(':');
        const id = rest.join(':');
        return kind === 'moment' ? intro.lines[id] : kind === 'puzzle' ? (intro.puzzles[id] ?? '') : (intro.contact[id] ?? '');
    };
    const type = (k, v) => {
        setDirty(true);
        setTyped((now) => ({ ...now, [k]: v }));
    };
    const nameOf = (m) => displayName(m, Math.max(0, members.filter((x) => x.kind === 'era').indexOf(m)));
    const go = (n) => {
        void save();
        setAt(keyOf(steps[n]));
    };
    const written = (s) => (s.kind === 'contact' ? !!valueOf('contact:url') : !!valueOf(keyOf(s)).trim());
    const labelOf = (s) => (s.kind === 'moment' ? momentOf(s.id).label : s.kind === 'contact' ? 'Getting in touch' : nameOf(s.m));
    const owner = signature(view.owner?.name);
    const turn = turns[at] ?? 0;
    const ask = askOf(step, intro, guide, turn);
    const asker = ask && (members.find((m) => m.id === ask.by) ?? guide);
    const note = step.kind === 'moment' && momentOf(step.id).voice === 'owner';
    const speaker = step.kind === 'puzzle' ? step.m : step.kind === 'moment' && !note ? guide : null;
    const text = step.kind === 'contact' ? '' : valueOf(at);
    const shown = filledIn(text.trim(), members);
    /** What this student holds up: as it's been kept; or what they've just shown, which is kept once there's a line about it. */
    const findKey = step.kind === 'puzzle' ? `find:${step.m.id}` : '';
    const keptFind = step.kind === 'puzzle' ? (typed[findKey] ?? intro.finds?.[step.m.id]) : undefined;
    const offered = ask?.thing ? foundAs(ask.thing) : undefined;
    const find = keptFind ?? offered;
    const holding = keptFind ? !keptFind.hidden : !text.trim();
    const write = (v) => {
        type(at, v);
        if (step.kind !== 'puzzle' || !offered || !v.trim())
            return;
        // A line written from nothing, or about something else, is about what they're showing now.
        if (swapped.current.has(step.m.id) || (!keptFind && !text.trim()))
            type(findKey, { ...offered, hidden: keptFind?.hidden ?? false });
        swapped.current.delete(step.m.id);
    };
    const contact = { url: cleanLink(valueOf('contact:url')), label: valueOf('contact:label').trim(), message: valueOf('contact:message').trim() };
    const spot = { page: step.kind === 'puzzle' ? 'student' : 'class', wide, right: wide ? PANEL_W : 0, up: !wide };
    const badLink = !!valueOf('contact:url').trim() && !contact.url;
    return (_jsxs(_Fragment, { children: [_jsx("div", { ref: sizeRef, "aria-hidden": true, className: "pointer-events-none invisible fixed inset-x-0 top-0 h-px" }), shown && speaker && _jsx(Bubble, { who: speaker, palette: palettes.get(speaker.id), present: step.kind === 'puzzle', text: shown, spot: spot, found: step.kind === 'puzzle' && find?.title.trim() && holding ? { how: foundLine(find.kind, step.m.id, seed), thing: find } : undefined }, at), step.kind !== 'contact' && shown && note && (_jsx(OpenNote, { label: "Your note, as they\u2019ll see it", text: shown, by: owner, spot: spot, children: step.kind === 'moment' && step.id === 'want' && _jsx(OfTheirOwn, { contact: contact }) }, at)), _jsxs("section", { "aria-label": "Write the introduction", className: `fixed z-50 flex flex-col gap-4 overflow-y-auto overscroll-contain border-white/10 bg-[#15131b] p-5 text-xs text-stone-300 shadow-2xl ${wide ? 'bottom-0 right-0 border-l' : 'inset-x-0 bottom-0 max-h-[58dvh] rounded-t-2xl border-t'}`, style: wide ? { width: PANEL_W, top: 'var(--toy-top, 0px)' } : undefined, children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("button", { type: "button", className: PILL, disabled: i === 0, onClick: () => go(i - 1), "aria-label": "Back", children: _jsx(ArrowLeft, { size: 14 }) }), _jsx("select", { "aria-label": "What to write", value: at, onChange: (e) => go(steps.findIndex((s) => keyOf(s) === e.target.value)), className: "min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2 py-2 text-sm text-stone-50", children: steps.map((s) => (_jsxs("option", { value: keyOf(s), children: [written(s) ? '✓ ' : '   ', labelOf(s)] }, keyOf(s)))) }), _jsx("button", { type: "button", className: PILL, disabled: i === steps.length - 1, onClick: () => go(i + 1), "aria-label": "Next", children: _jsx(ArrowRight, { size: 14 }) }), _jsx("button", { type: "button", onClick: () => {
                                    void save();
                                    writeIntro(false);
                                }, "aria-label": "Done writing", title: "Done writing", className: "p-1 text-stone-400 hover:text-white", children: _jsx(X, { size: 18 }) })] }), step.kind === 'contact' ? (_jsxs("div", { className: "space-y-3", children: [_jsx("p", { className: "text-sm", children: "Where people go to talk to you about a class of their own. It\u2019s on your last note, and at the bottom of the classroom. Anyone who sees your class can see it." }), _jsxs("label", { className: "block", children: ["Address", _jsx("input", { className: FIELD, value: valueOf('contact:url'), onChange: (e) => type('contact:url', e.target.value), placeholder: "https://example.com/contact?m={message}", inputMode: "url", autoCapitalize: "none", autoCorrect: "off", "aria-invalid": badLink, maxLength: INTRO.url }), _jsxs("span", { className: "mt-1 block text-stone-400", children: ['{message}', " becomes the message below, if your page takes one."] })] }), badLink && (_jsx("p", { role: "alert", className: "text-red-300", children: "That isn\u2019t an address someone could go to. It starts with https:// (or mailto:)." })), _jsxs("label", { className: "block", children: ["What the link says", _jsx("input", { className: FIELD, value: valueOf('contact:label'), onChange: (e) => type('contact:label', e.target.value), placeholder: LETS_TALK, maxLength: INTRO.label })] }), _jsxs("label", { className: "block", children: ["The message that\u2019s ready for them", _jsx("textarea", { className: FIELD, rows: 3, value: valueOf('contact:message'), onChange: (e) => type('contact:message', e.target.value), maxLength: INTRO.message }), _jsxs("span", { className: "mt-1 block text-stone-400", children: ['{service}', " becomes where they listen, once they\u2019ve picked it (Spotify, say)."] })] }), contact.url && (_jsx("a", { href: contactLink(contact, 'Spotify'), target: "_blank", rel: "noopener noreferrer", className: "inline-block underline underline-offset-2", style: { color: AMBER }, children: "Try it" }))] })) : (_jsxs(_Fragment, { children: [ask && asker && (_jsxs("div", { className: "flex items-start gap-3", children: [_jsx("span", { className: "shrink-0", children: _jsx(Portrait, { m: asker, palette: palettes.get(asker.id) }) }), _jsxs("div", { className: "min-w-0 flex-1 space-y-3", children: [_jsxs("div", { children: [_jsxs("p", { className: LABEL, children: [firstName(nameOf(asker)), " asks you"] }), _jsx("p", { className: "mt-1 text-[15px] leading-snug text-stone-100", style: { fontFamily: STORY }, children: ask.ask })] }), ask.thing && _jsx(Taped, { exhibit: ask.thing }), _jsxs("button", { type: "button", className: PILL, onClick: () => {
                                                    setTurns({ ...turns, [at]: turn + 1 });
                                                    if (step.kind === 'puzzle')
                                                        swapped.current.add(step.m.id);
                                                }, children: [_jsx(Shuffle, { size: 13 }), " Ask me something else"] })] })] })), _jsxs("label", { className: "block", children: [_jsx("span", { className: "text-sm text-stone-100", children: step.kind === 'puzzle'
                                            ? `Write what ${firstName(nameOf(step.m))} says to a visitor about it.`
                                            : note
                                                ? 'Write it as yourself. It’s a note with your name on it.'
                                                : `Write what ${speaker ? firstName(nameOf(speaker)) : 'the guide'} says to them.` }), _jsx("span", { className: "mt-0.5 block text-stone-400", children: step.kind === 'puzzle'
                                            ? 'They found it in a box of a stranger’s things, and don’t know why it feels like theirs. A visitor sees the first three students’ they come across. Leave it empty, and this student says nothing.'
                                            : `${momentOf(step.id).when}.${note ? '' : ' They don’t know the secret.'}` }), _jsx("textarea", { className: `${FIELD} text-[15px]`, style: { fontFamily: STORY }, rows: note ? 6 : 3, value: text, onChange: (e) => write(e.target.value), maxLength: note ? INTRO.note : INTRO.bubble })] }), step.kind === 'puzzle' && find && (_jsxs("fieldset", { className: "space-y-2 rounded-lg border border-white/10 p-3", children: [_jsxs("label", { className: "flex cursor-pointer items-center gap-2 text-sm text-stone-100", children: [_jsx("input", { type: "checkbox", className: "accent-amber-300", checked: holding, onChange: (e) => type(findKey, { ...find, hidden: !e.target.checked }) }), "Show what they found"] }), holding && (_jsxs(_Fragment, { children: [_jsxs("label", { className: "block", children: ["What it says", _jsx("textarea", { className: FIELD, rows: find.kind === 'quote' ? 3 : 1, value: find.title, maxLength: 200, onChange: (e) => {
                                                            // (Its cover would still say what it was.)
                                                            const { art_id: _art, album: _album, ...rest } = find;
                                                            type(findKey, { ...rest, title: e.target.value });
                                                        } })] }), _jsxs("label", { className: "block", children: ["Small print", _jsx("input", { className: FIELD, value: find.detail, maxLength: 200, onChange: (e) => type(findKey, { ...find, detail: e.target.value }) })] }), _jsx("p", { className: "text-amber-200", children: "Everyone who sees your class can read this. Change any name or place you\u2019d rather keep." })] }))] })), !note && text.length > BUBBLE_IDEAL && _jsxs("p", { className: "text-amber-200", children: ["It\u2019s getting long for something that goes away by itself: ", text.length, " characters. About ", BUBBLE_IDEAL, " is easy to catch."] }), !note && givesAway(text, view.owner?.name ?? null) && _jsxs("p", { className: "text-amber-200", children: ["This may give the secret away. ", speaker ? firstName(nameOf(speaker)) : 'They', " wouldn\u2019t know it."] }), _jsxs("p", { className: "text-stone-400", children: ["Numbers that keep themselves right: ", INSERTS.map((x) => `${x} is ${filledIn(x, members)}`).join(', '), "."] })] })), error && (_jsxs("p", { role: "alert", className: "text-red-300", children: ["Not saved: ", error] })), _jsxs("div", { className: "mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3", children: [_jsxs("label", { className: "flex cursor-pointer items-center gap-2 text-stone-200", children: [_jsx("input", { type: "checkbox", className: "accent-amber-300", checked: intro.on, onChange: (e) => void save({ on: e.target.checked }) }), "Show it to people who are new"] }), _jsx("span", { className: "text-stone-500", role: "status", children: !error && !badLink && (saving || dirty) ? 'Saving…' : `${steps.filter(written).length} of ${steps.length} written` })] })] })] }));
}
const tidy = (v) => (typeof v === 'string' ? v === v.trim() : v.title === v.title.trim() && v.detail === v.detail.trim());
const NOTHING = noIntro();
