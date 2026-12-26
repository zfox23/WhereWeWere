import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — what's been said, to read: Band Camp's journal, and the class's
 * own (core/journal.ts), of what its students have said in their rooms and at
 * camps. Over each conversation is everyone who had it, drawn, with their
 * titles and years, and each speaks in a colour of their own. Their names
 * (there, and beside what they say) open who they are, right where one is
 * reading: their story and their margin note, as far as one may see them.
 * That's what their page would show, and it's asked for the same way, so it's
 * never more than their person shares.
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookText, ExternalLink, Trash2, X } from 'lucide-react';
import { INSTRUMENTS, STORY_SECTIONS, spotById } from '../core';
import { FIG_X, FIG_Y, STILL, figureFrame } from './art/figure';
import { bandApi, campApi, journalApi } from './api';
import { firstName, longSpan, shortSpan } from './format';
import { bandHost, isExported } from './host';
import { InlineConfirm } from './InlineConfirm';
import { MarginNote, hasMargin } from './Margin';
import { albumArtUrl } from './media';
import { fallbackPalette, paletteFromArt } from './palette';
import { luminance, mix, toHex } from './pixel';
import { PILL } from './Plain';
import { Rich } from './Rich';
import { labelOf } from './Rounds';
import { STORY } from './theme';
import { SOMEONE_ELSES, UNRECORDED, track } from './track';
import { homeOf, useBandContext } from './useBand';
import { drawable } from './useCamp';
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const vividness = (c) => Math.max(...c) - Math.min(...c);
/** Light enough to read on the journal's dark paper. */
const readable = (c) => {
    let out = c;
    for (let k = 0; k < 12 && luminance(out) < 0.58; k++)
        out = mix(out, [255, 255, 255], 0.14);
    return out;
};
/** Nearer than this, two colours are hard to tell apart at a glance. */
const ALIKE = 75;
const SPARE = [[242, 196, 109], [130, 206, 232], [240, 150, 180], [158, 214, 150]];
/** What those in a conversation speak in: the liveliest of their own colours, and never two that look alike. */
export function voices(palettes) {
    const taken = [];
    for (const p of palettes) {
        const own = (p ? [p.primary, p.accent, p.secondary] : []).sort((x, y) => vividness(y) - vividness(x)).map(readable);
        const all = [...own, ...SPARE];
        // (With four of them it can come to the one that's furthest from the rest.)
        const far = (c) => Math.min(Infinity, ...taken.map((t) => apart(c, t)));
        taken.push(all.find((c) => far(c) >= ALIKE) ?? all.reduce((a, b) => (far(b) > far(a) ? b : a)));
    }
    return taken.map(toHex);
}
const FACE = { w: 52, h: 50 };
/** Head and shoulders. */
export function Face({ who, scale = 1 }) {
    const ref = useRef(null);
    const { character, palette } = who;
    useEffect(() => {
        const ctx = ref.current?.getContext('2d');
        if (!ctx)
            return;
        const px = figureFrame(character, palette, STILL);
        ctx.clearRect(0, 0, FACE.w, FACE.h);
        ctx.putImageData(new ImageData(px.data, px.w, px.h), FACE.w / 2 - FIG_X, 68 - FIG_Y);
    }, [character, palette]);
    return _jsx("canvas", { ref: ref, width: FACE.w, height: FACE.h, "aria-hidden": true, className: "shrink-0 rounded-lg bg-white/5", style: { width: FACE.w * scale, height: FACE.h * scale, imageRendering: 'pixelated' } });
}
const SMALL_HEAD = 'font-sans text-[11px] uppercase tracking-[0.2em] text-stone-500';
function Who({ voice, sources, onClose }) {
    const { who, own, theirs, old } = voice;
    const { card } = who;
    const [found, setFound] = useState(null);
    const [all, setAll] = useState(false);
    const asked = useRef(sources);
    asked.current = sources;
    const latest = useRef(voice);
    latest.current = voice;
    useEffect(() => {
        if (!card.can_open)
            return;
        let alive = true;
        asked.current.classOf(latest.current).then((v) => alive && setFound({ member: v.members.find((m) => m.id === card.member_id) ?? null, stories: v.stories, open: v.state.open_notes }), () => alive && setFound({ member: null, stories: false, open: false }));
        return () => {
            alive = false;
        };
    }, [card.key, card.member_id, card.can_open]);
    const c = found?.member?.character;
    const parts = c && found.stories ? STORY_SECTIONS.filter((s) => c.sections[s.id]?.trim()) : [];
    return (_jsxs("section", { "aria-label": `Who ${card.name || 'this'} is`, className: "my-2 space-y-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 font-sans text-xs text-stone-300", children: [_jsxs("div", { className: "flex items-start gap-3", children: [_jsx(Face, { who: who, scale: 1.4 }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("h4", { className: "text-base font-semibold leading-tight text-stone-50", children: card.name || 'No name yet' }), card.title && (_jsx("p", { className: "italic leading-snug text-stone-400", style: { fontFamily: STORY }, children: card.title })), _jsx("p", { className: "mt-1 text-stone-400", children: [card.from && longSpan(card.from, card.to), own ? sources.mine && 'yours' : `${theirs}’s`, (INSTRUMENTS.find((i) => i.id === card.instrument)?.label ?? '').toLowerCase()].filter(Boolean).join(' · ') })] }), _jsx("button", { type: "button", onClick: onClose, "aria-label": "Close who this is", className: "-mr-1 -mt-1 p-1.5 text-stone-400 hover:text-white", children: _jsx(X, { size: 15 }) })] }), card.can_open && !found && _jsx("p", { className: "text-stone-500", children: "Looking them up\u2026" }), parts.length > 0 && (_jsxs("div", { className: "space-y-3 text-[14px] leading-relaxed text-stone-200", style: { fontFamily: STORY }, children: [(all ? parts : parts.slice(0, 1)).map((s) => (_jsxs("div", { children: [all && _jsx("h5", { className: `mb-1 ${SMALL_HEAD}`, children: c.headings[s.id] ?? s.label }), _jsx("div", { className: all ? '' : 'line-clamp-5', children: _jsx(Rich, { text: c.sections[s.id], members: [], self: card.member_id }) })] }, s.id))), _jsx("button", { type: "button", "aria-expanded": all, onClick: () => setAll(!all), className: "font-sans text-xs text-amber-200 underline decoration-dotted underline-offset-4", children: all ? 'Less' : 'All of their story' })] })), c && hasMargin(c) && (_jsxs("div", { children: [_jsx(MarginNote, { note: c.note, captions: c.captions }), own && sources.mine && !found.open && !isExported() && _jsx("p", { className: "mt-1 text-[11px] text-stone-500", children: "Only you see this note." })] })), (!card.can_open || (found && !parts.length)) && (_jsxs(_Fragment, { children: [card.songs.length > 0 && (_jsxs("p", { children: [_jsx("span", { className: "text-stone-500", children: "Top songs: " }), card.songs.slice(0, 3).map((s) => `${s.title} by ${s.artists.join(', ')}`).join('; ')] })), old ? (_jsx("p", { className: "text-stone-500", children: "Who they were before the redraft. Their story from then isn\u2019t kept." })) : (!own && !isExported() && _jsxs("p", { className: "text-stone-500", children: [theirs, " hasn\u2019t shared their story with you."] }))] })), card.can_open && (_jsxs(Link, { to: sources.pageOf(voice), onClick: () => track('Student opened', { student: own ? card.name || 'No name yet' : SOMEONE_ELSES, from: 'the journal' }), className: `${PILL} w-max`, children: ["Their page ", _jsx(ExternalLink, { size: 12 })] }))] }));
}
function Conversations({ list, sources, onRemove, removal }) {
    const [error, setError] = useState(null);
    const [removing, setRemoving] = useState(null);
    const [asked, setAsked] = useState(null);
    const ask = (talk, line, v) => {
        if (asked?.talk === talk && asked.line === line && asked.key === v.key)
            return setAsked(null);
        track('Looked somebody up in the journal', { character: v.own ? v.name : SOMEONE_ELSES });
        setAsked({ talk, line, key: v.key });
    };
    /** Who they are, if it was asked just here. */
    const answer = (t, line) => {
        const v = asked?.talk === t.id && asked.line === line ? t.voices.find((x) => x.key === asked.key) : undefined;
        return v?.who && _jsx(Who, { voice: v, sources: sources, onClose: () => setAsked(null) }, v.key);
    };
    const remove = async (id) => {
        setRemoving(null);
        setError(null);
        try {
            await onRemove(id);
        }
        catch (e) {
            setError(e.message);
        }
    };
    return (_jsxs(_Fragment, { children: [error && (_jsx("p", { role: "alert", className: "text-xs text-red-300", children: error })), list.map((t) => {
                const colours = voices(t.voices.map((v) => v.who?.palette ?? null));
                return (_jsxs("article", { "aria-label": t.voices.map((v) => firstName(v.name)).join(' & '), className: "space-y-2 border-b border-white/5 pb-5 last:border-0", children: [_jsxs("header", { className: "space-y-2", children: [_jsxs("div", { className: "flex items-start gap-2", children: [_jsx("p", { className: "min-w-0 flex-1 text-[11px] text-stone-400", children: [t.where, when(t.at), t.alone && 'by themselves'].filter(Boolean).join(' · ') }), t.removable && t.status !== 'writing' && (_jsx("button", { type: "button", onClick: () => setRemoving(t.id), "aria-label": "Tear this page out", className: "-my-1 p-1 text-stone-500 hover:text-red-200", children: _jsx(Trash2, { size: 13 }) }))] }), _jsx("div", { className: "grid grid-cols-2 gap-2", children: t.voices.map((v, i) => {
                                        const name = firstName(v.name);
                                        if (!v.who)
                                            return (_jsxs("div", { className: "p-1.5 text-xs", children: [_jsx("span", { className: "block font-semibold", style: { color: colours[i] }, children: name }), _jsx("span", { className: "text-stone-500", children: "No longer at camp" })] }, v.key));
                                        const { card } = v.who;
                                        const years = card.from ? shortSpan(card.from, card.to) : '';
                                        return (_jsxs("button", { type: "button", "aria-expanded": asked?.talk === t.id && asked.line === -1 && asked.key === v.key, onClick: () => ask(t.id, -1, v), "aria-label": [name, card.title, years, v.old && 'before the redraft'].filter(Boolean).join(', '), title: `Who ${name} is`, className: "flex min-w-0 items-start gap-2 rounded-lg p-1.5 text-left text-xs leading-snug hover:bg-white/5", children: [_jsx(Face, { who: v.who, scale: 0.8 }), _jsxs("span", { className: "min-w-0", children: [_jsx("span", { className: "block truncate text-sm font-semibold", style: { color: colours[i] }, children: name }), card.title && _jsx("span", { className: "line-clamp-2 italic text-stone-400", style: { fontFamily: STORY }, children: card.title }), _jsx("span", { className: "block text-[11px] text-stone-500", children: years }), v.old && _jsx("span", { className: "block text-[11px] text-amber-200/70", children: "before the redraft" })] })] }, v.key));
                                    }) })] }), answer(t, -1), removing === t.id && _jsx(InlineConfirm, { message: removal, confirmLabel: "Tear it out", onConfirm: () => void remove(t.id), onCancel: () => setRemoving(null) }), t.status === 'writing' && _jsx("p", { className: "text-xs text-stone-500", children: "They\u2019re finding the words\u2026" }), t.status === 'failed' && _jsx("p", { className: "text-xs text-stone-500", children: t.error ?? 'The words didn’t come.' }), _jsx("div", { className: "space-y-1.5 text-[14px] leading-relaxed text-stone-200", style: { fontFamily: STORY }, children: t.lines.map((l, i) => {
                                const v = t.voices[l.by];
                                const name = firstName(v.name);
                                const look = 'font-sans text-[11px] font-semibold';
                                return (_jsxs(Fragment, { children: [_jsxs("p", { children: [v.who ? (_jsx("button", { type: "button", onClick: () => ask(t.id, i, v), title: `Who ${name} is`, className: `${look} -my-1 py-1 hover:underline`, style: { color: colours[l.by] }, children: name })) : (_jsx("span", { className: look, style: { color: colours[l.by] }, children: name })), ' ', l.text] }), answer(t, i)] }, i));
                            }) })] }, t.id));
            })] }));
}
const when = (iso) => new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
/** Ask for something once, and again only if it couldn't be had. */
function useOnce() {
    const [had] = useState(() => new Map());
    return useCallback((key, get) => {
        const p = had.get(key) ?? get();
        had.set(key, p);
        p.catch(() => had.delete(key));
        return p;
    }, [had]);
}
// --- a camp's ----------------------------------------------------------------------------
export function JournalTab({ camp, cast, talks }) {
    const once = useOnce();
    const { base } = bandHost();
    const byKey = new Map(cast.map((c) => [c.card.key, c]));
    const voiceOf = ({ key, name }) => {
        const who = byKey.get(key) ?? null;
        const person = camp.people.find((p) => p.id === who?.card.person_id);
        return { key, name, who, own: who?.card.person_id === camp.me, theirs: person ? firstName(person.name) : 'Their person', old: false };
    };
    const list = talks.map((t) => {
        const spot = spotById(t.spot ?? '');
        return { id: t.id, at: t.at, where: spot ? `By ${spot.label}` : '', alone: t.alone, voices: [voiceOf(t.a), voiceOf(t.b)], lines: t.lines.map((l) => ({ by: l.by === 'a' ? 0 : 1, text: l.text })), status: t.status, error: t.error ?? null, removable: t.removable };
    });
    const sources = {
        mine: true,
        classOf: ({ own, who }) => once(who.card.person_id, () => (own ? bandApi.get() : bandApi.visit(who.card.person_id))),
        pageOf: ({ own, who }) => (own ? `${base}/${who.card.member_id}` : `${base}/visit/${encodeURIComponent(who.card.person_id)}/${who.card.member_id}`),
    };
    return (_jsxs("div", { className: "space-y-6", children: [!camp.can_talk && !isExported() && _jsx("p", { className: "text-xs text-amber-200", children: camp.mine ? 'Set up an LLM and your camp’s characters can talk to each other.' : 'The host hasn’t set up an LLM, so nobody here can find the words yet.' }), talks.length === 0 && (_jsx("p", { className: "text-sm text-stone-400", style: { fontFamily: STORY }, children: "Nothing written yet. Walk one of yours up to somebody and get them talking." })), _jsx(Conversations, { list: list, sources: sources, onRemove: (id) => campApi.removeTalk(camp.id, id), removal: "Tear this page out, for everyone? It goes from their own journals, too." })] }));
}
// --- the class's own ------------------------------------------------------------------------
/** Whether there's a journal for whoever's looking at a class: its owner; and others, if they share it. */
export const hasJournal = (view) => (view.access === 'owner' && !isExported()) || view.state.open_journal;
/** Colours for those who aren't as the class has them now: from their cover, if it's still to be had. */
function useOldPalettes(entries, live) {
    const [palettes, setPalettes] = useState(new Map());
    const wanted = entries.flatMap((e) => e.speakers.filter((s) => !live(s)).map((s) => ({ key: `${s.key}|${s.art_id}`, id: s.key, url: !s.art_id ? null : s.own ? albumArtUrl(s.art_id) : e.where.at === 'camp' && !isExported() ? bandHost().url(`/camps/${encodeURIComponent(e.where.id)}/art/${encodeURIComponent(s.person_id)}/${encodeURIComponent(s.art_id)}`) : null })));
    const all = [...new Set(wanted.map((w) => w.key))].join('\n');
    const latest = useRef(wanted);
    latest.current = wanted;
    useEffect(() => {
        let alive = true;
        void Promise.all(latest.current.map(async (w) => [w.key, await paletteFromArt(w.url, w.id)])).then((got) => alive && setPalettes(new Map(got)));
        return () => {
            alive = false;
        };
    }, [all]);
    return palettes;
}
const PICK = 'min-w-0 flex-1 rounded border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-stone-100 focus:border-amber-300/60 focus:outline-none';
/** How soon to look again while somebody's finding the words (ms). */
const AGAIN = 5000;
function placeName(where, catalog) {
    if (where.at === 'room')
        return labelOf(where.kit, catalog);
    const spot = spotById(where.spot ?? '');
    return spot ? `${where.name}, by ${spot.label}` : where.name;
}
/** The class's journal, over the page at its right: all of it, or what one of them has said and been told. */
export function ClassJournal({ member, onClose }) {
    const { view, source, palettes: now } = useBandContext();
    const [page, setPage] = useState(null);
    const [error, setError] = useState(null);
    const [who, setWho] = useState(member ? `:${member.id}` : '');
    const [where, setWhere] = useState('');
    const [busy, setBusy] = useState(false);
    const once = useOnce();
    const person = source.kind === 'visit' ? source.personId : undefined;
    const mine = source.kind === 'mine' && !isExported();
    const load = useCallback(async (before) => {
        // (An exported copy has the whole of it, and nobody to ask for a part.)
        const got = isExported() ? await journalApi.page() : await journalApi.page({ person, who, where, before });
        const entries = isExported() ? got.entries.filter((e) => (!who || e.speakers.some((s) => s.key === who)) && (!where || (e.where.at === 'room' ? e.where.kit : e.where.id) === where)) : got.entries;
        setPage((p) => ({ ...got, entries: before && p ? [...p.entries, ...entries] : entries }));
        setError(null);
    }, [person, who, where]);
    const failed = (e) => setError(e.message);
    useEffect(() => {
        let alive = true;
        load().catch((e) => alive && failed(e));
        return () => {
            alive = false;
        };
    }, [load]);
    const writing = !!page?.entries.some((e) => e.status === 'writing');
    useEffect(() => {
        if (!writing)
            return;
        const timer = setInterval(() => load().catch(() => { }), AGAIN);
        return () => clearInterval(timer);
    }, [writing, load]);
    useEffect(() => {
        const onKey = (e) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);
    const members = useMemo(() => new Map((view?.members ?? []).map((m) => [m.id, m])), [view]);
    const isNow = (s) => s.own && !s.old && members.has(s.member_id);
    const before = useOldPalettes(page?.entries ?? [], isNow);
    // (The same people, as long as nothing's changed about them: their pictures aren't drawn again each time.)
    const drawn = useRef(new Map());
    const drawnOf = (s, of) => {
        const m = isNow(s) ? members.get(s.member_id) : null;
        const palette = (m ? now.get(m.id) : before.get(`${s.key}|${s.art_id}`)) ?? fallbackPalette(m ? m.id : s.key);
        const card = { key: s.key, person_id: s.person_id, member_id: s.member_id, name: m?.character.name || s.name, title: m ? m.character.title : s.title, from: s.from, to: s.to, instrument: m ? m.character.instrument : s.instrument, look: m ? m.character.look : s.look, mood: s.mood, songs: [], art_id: s.art_id, can_open: s.can_open };
        const key = m ? s.key : `${of}|${s.key}`;
        const had = drawn.current.get(key);
        if (had && had.palette === palette && (!m || had.character === m.character))
            return had;
        const d = { card, palette, character: m ? m.character : drawable(card) };
        drawn.current.set(key, d);
        return d;
    };
    if (!view)
        return null;
    const { catalog } = view.state;
    const home = homeOf(source);
    const { base } = bandHost();
    const list = (page?.entries ?? []).map((e) => ({
        id: e.id,
        at: e.when,
        where: placeName(e.where, catalog),
        alone: false,
        voices: e.speakers.map((s) => ({ key: s.key, name: isNow(s) ? members.get(s.member_id).character.name || s.name : s.name, who: drawnOf(s, e.id), own: s.own, theirs: s.person, old: s.old })),
        lines: e.lines,
        status: e.status,
        error: e.error,
        removable: mine,
    }));
    const sources = {
        mine,
        classOf: ({ own, who: w }) => (own ? Promise.resolve(view) : once(w.card.person_id, () => bandApi.visit(w.card.person_id))),
        pageOf: ({ own, who: w }) => (own ? `${home}/${w.card.member_id}` : `${base}/visit/${encodeURIComponent(w.card.person_id)}/${w.card.member_id}`),
    };
    const title = member ? `${firstName(member.name)}’s journal` : 'The class’s journal';
    const narrowed = who !== (member ? `:${member.id}` : '') || !!where;
    return (_jsxs("aside", { role: "dialog", "aria-label": title, className: `${UNRECORDED} fixed bottom-0 right-0 top-0 z-40 flex w-full max-w-[420px] flex-col border-l border-white/10 bg-[#15131b]/95 backdrop-blur-md`, children: [_jsxs("div", { className: "flex items-center gap-2 border-b border-white/10 px-4 py-2.5", children: [_jsx(BookText, { size: 15, className: "text-amber-200" }), _jsx("h2", { className: "min-w-0 flex-1 truncate text-sm font-semibold text-stone-50", children: title }), _jsx("button", { type: "button", onClick: onClose, "aria-label": "Close the journal", className: "-mr-1 p-1.5 text-stone-400 hover:text-white", children: _jsx(X, { size: 17 }) })] }), _jsxs("div", { className: "flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-4", children: [page && (page.people.length > 0 || narrowed) && (_jsxs("div", { className: "flex gap-2", children: [!member && (_jsxs("select", { className: PICK, "aria-label": "Who", value: who, onChange: (e) => setWho(e.target.value), children: [_jsx("option", { value: "", children: "Everyone" }), page.people.map((p) => (_jsx("option", { value: p.key, children: (p.own && members.get(p.key.slice(1))?.character.name) || p.name }, p.key)))] })), _jsxs("select", { className: PICK, "aria-label": "Where", value: where, onChange: (e) => setWhere(e.target.value), children: [_jsx("option", { value: "", children: "Anywhere" }), page.places.map((p) => (_jsx("option", { value: p.id, children: p.kit ? labelOf(p.kit, catalog) : p.name }, p.id)))] })] })), error && (_jsx("p", { role: "alert", className: "text-xs text-red-300", children: error })), !page && !error && _jsx("p", { className: "text-xs text-stone-500", children: "Finding the page\u2026" }), page && !list.length && (_jsx("p", { className: "text-sm leading-relaxed text-stone-400", style: { fontFamily: STORY }, children: narrowed ? 'Nothing like that has been said.' : mine ? 'Nothing written yet. When two or more of them are in the same room, they get talking now and then.' : 'Nothing written yet.' })), _jsx(Conversations, { list: list, sources: sources, onRemove: async (id) => {
                            await journalApi.remove(id);
                            setPage((p) => p && { ...p, entries: p.entries.filter((e) => e.id !== id) });
                        }, removal: "Tear this page out of your journal?" }), page?.more && (_jsx("button", { type: "button", disabled: busy, className: PILL, onClick: () => {
                            setBusy(true);
                            load(page.entries.at(-1).when).catch(failed).finally(() => setBusy(false));
                        }, children: busy ? 'Turning back…' : 'Older pages' }))] })] }));
}
