import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Camp's journal: what's been said there. Over each conversation are the
 * two who had it, drawn, with their titles and years, and each speaks in a
 * colour of their own. Their names (there, and beside what they say) open who
 * they are, right where one is reading: their story and their margin note, as
 * far as one may see them. That's what their page would show, and it's asked
 * for the same way, so it's never more than their person shares.
 */
import { Fragment, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Trash2, X } from 'lucide-react';
import { INSTRUMENTS, STORY_SECTIONS, spotById } from '../core';
import { FIG_X, FIG_Y, STILL, figureFrame } from './art/figure';
import { bandApi, campApi } from './api';
import { firstName, longSpan, shortSpan } from './format';
import { bandHost, isExported } from './host';
import { InlineConfirm } from './InlineConfirm';
import { MarginNote, hasMargin } from './Margin';
import { luminance, mix, toHex } from './pixel';
import { PILL } from './Plain';
import { Rich } from './Rich';
import { STORY } from './theme';
import { SOMEONE_ELSES, track } from './track';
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
/** What the two in a conversation speak in: the liveliest of their own colours, and never two that look alike. */
export function voices(a, b) {
    const of = (p) => (p ? [p.primary, p.accent, p.secondary].sort((x, y) => vividness(y) - vividness(x)) : []).map(readable);
    const first = of(a)[0] ?? SPARE[0];
    const second = [...of(b), ...SPARE].find((c) => apart(c, first) >= ALIKE) ?? SPARE[1];
    return [toHex(first), toHex(second)];
}
const FACE = { w: 52, h: 50 };
/** Head and shoulders. */
function Face({ who, scale = 1 }) {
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
function Who({ camp, who, classes, onClose }) {
    const { card } = who;
    const own = card.person_id === camp.me;
    const [found, setFound] = useState(null);
    const [all, setAll] = useState(false);
    useEffect(() => {
        if (!card.can_open)
            return;
        let alive = true;
        const asked = classes.get(card.person_id) ?? (own ? bandApi.get() : bandApi.visit(card.person_id));
        classes.set(card.person_id, asked);
        asked.then((v) => alive && setFound({ member: v.members.find((m) => m.id === card.member_id) ?? null, stories: v.stories, open: v.state.open_notes }), () => {
            // (Asked again next time.)
            classes.delete(card.person_id);
            if (alive)
                setFound({ member: null, stories: false, open: false });
        });
        return () => {
            alive = false;
        };
    }, [card, own, classes]);
    const person = camp.people.find((p) => p.id === card.person_id);
    const theirs = person ? firstName(person.name) : 'Their person';
    const c = found?.member?.character;
    const parts = c && found.stories ? STORY_SECTIONS.filter((s) => c.sections[s.id]?.trim()) : [];
    const { base } = bandHost();
    return (_jsxs("section", { "aria-label": `Who ${card.name || 'this'} is`, className: "my-2 space-y-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 font-sans text-xs text-stone-300", children: [_jsxs("div", { className: "flex items-start gap-3", children: [_jsx(Face, { who: who, scale: 1.4 }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("h4", { className: "text-base font-semibold leading-tight text-stone-50", children: card.name || 'No name yet' }), card.title && (_jsx("p", { className: "italic leading-snug text-stone-400", style: { fontFamily: STORY }, children: card.title })), _jsxs("p", { className: "mt-1 text-stone-400", children: [longSpan(card.from, card.to), " \u00B7 ", own ? 'yours' : `${theirs}’s`, " \u00B7 ", (INSTRUMENTS.find((i) => i.id === card.instrument)?.label ?? '').toLowerCase()] })] }), _jsx("button", { type: "button", onClick: onClose, "aria-label": "Close who this is", className: "-mr-1 -mt-1 p-1.5 text-stone-400 hover:text-white", children: _jsx(X, { size: 15 }) })] }), card.can_open && !found && _jsx("p", { className: "text-stone-500", children: "Looking them up\u2026" }), parts.length > 0 && (_jsxs("div", { className: "space-y-3 text-[14px] leading-relaxed text-stone-200", style: { fontFamily: STORY }, children: [(all ? parts : parts.slice(0, 1)).map((s) => (_jsxs("div", { children: [all && _jsx("h5", { className: `mb-1 ${SMALL_HEAD}`, children: c.headings[s.id] ?? s.label }), _jsx("div", { className: all ? '' : 'line-clamp-5', children: _jsx(Rich, { text: c.sections[s.id], members: [], self: card.member_id }) })] }, s.id))), _jsx("button", { type: "button", "aria-expanded": all, onClick: () => setAll(!all), className: "font-sans text-xs text-amber-200 underline decoration-dotted underline-offset-4", children: all ? 'Less' : 'All of their story' })] })), c && hasMargin(c) && (_jsxs("div", { children: [_jsx(MarginNote, { note: c.note, captions: c.captions }), own && !found.open && !isExported() && _jsx("p", { className: "mt-1 text-[11px] text-stone-500", children: "Only you see this note." })] })), (!card.can_open || (found && !parts.length)) && (_jsxs(_Fragment, { children: [card.songs.length > 0 && (_jsxs("p", { children: [_jsx("span", { className: "text-stone-500", children: "Top songs: " }), card.songs.slice(0, 3).map((s) => `${s.title} by ${s.artists.join(', ')}`).join('; ')] })), !own && !isExported() && _jsxs("p", { className: "text-stone-500", children: [theirs, " hasn\u2019t shared their story with you."] })] })), card.can_open && (_jsxs(Link, { to: own ? `${base}/${card.member_id}` : `${base}/visit/${encodeURIComponent(card.person_id)}/${card.member_id}`, onClick: () => track('Student opened', { student: own ? card.name || 'No name yet' : SOMEONE_ELSES, from: 'the journal' }), className: `${PILL} w-max`, children: ["Their page ", _jsx(ExternalLink, { size: 12 })] }))] }));
}
const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export function JournalTab({ camp, cast, talks }) {
    const [error, setError] = useState(null);
    const [removing, setRemoving] = useState(null);
    const [asked, setAsked] = useState(null);
    const [classes] = useState(() => new Map());
    const byKey = new Map(cast.map((c) => [c.card.key, c]));
    const ask = (talk, line, key) => {
        if (asked?.talk === talk && asked.line === line && asked.key === key)
            return setAsked(null);
        const card = byKey.get(key).card;
        track('Looked somebody up in the journal', { character: card.person_id === camp.me ? card.name || 'No name yet' : SOMEONE_ELSES });
        setAsked({ talk, line, key });
    };
    /** Who they are, if it was asked just here. */
    const answer = (talk, line) => {
        const who = asked?.talk === talk && asked.line === line ? byKey.get(asked.key) : undefined;
        return who && _jsx(Who, { camp: camp, who: who, classes: classes, onClose: () => setAsked(null) }, who.card.key);
    };
    const remove = async (id) => {
        setRemoving(null);
        setError(null);
        try {
            await campApi.removeTalk(camp.id, id);
        }
        catch (e) {
            setError(e.message);
        }
    };
    return (_jsxs("div", { className: "space-y-6", children: [!camp.can_talk && !isExported() && _jsx("p", { className: "text-xs text-amber-200", children: camp.mine ? 'Set up an LLM and your camp’s characters can talk to each other.' : 'The host hasn’t set up an LLM, so nobody here can find the words yet.' }), error && (_jsx("p", { role: "alert", className: "text-xs text-red-300", children: error })), talks.length === 0 && (_jsx("p", { className: "text-sm text-stone-400", style: { fontFamily: STORY }, children: "Nothing written yet. Walk one of yours up to somebody and get them talking." })), talks.map((t) => {
                const two = { a: byKey.get(t.a.key), b: byKey.get(t.b.key) };
                const [a, b] = voices(two.a?.palette ?? null, two.b?.palette ?? null);
                const colour = { a, b };
                return (_jsxs("article", { "aria-label": `${firstName(t.a.name)} & ${firstName(t.b.name)}`, className: "space-y-2 border-b border-white/5 pb-5 last:border-0", children: [_jsxs("header", { className: "space-y-2", children: [_jsxs("div", { className: "flex items-start gap-2", children: [_jsx("p", { className: "min-w-0 flex-1 text-[11px] text-stone-500", children: [when(t.at), spotById(t.spot ?? '') && `by ${spotById(t.spot).label}`, t.alone && 'by themselves'].filter(Boolean).join(' · ') }), t.removable && t.status !== 'writing' && (_jsx("button", { type: "button", onClick: () => setRemoving(t.id), "aria-label": "Tear this page out", className: "-my-1 p-1 text-stone-500 hover:text-red-200", children: _jsx(Trash2, { size: 13 }) }))] }), _jsx("div", { className: "grid grid-cols-2 gap-2", children: ['a', 'b'].map((side) => {
                                        const who = two[side];
                                        const name = firstName(t[side].name);
                                        if (!who)
                                            return (_jsxs("div", { className: "p-1.5 text-xs", children: [_jsx("span", { className: "block font-semibold", style: { color: colour[side] }, children: name }), _jsx("span", { className: "text-stone-500", children: "No longer at camp" })] }, side));
                                        return (_jsxs("button", { type: "button", "aria-expanded": asked?.talk === t.id && asked.line === -1 && asked.key === who.card.key, onClick: () => ask(t.id, -1, who.card.key), "aria-label": [name, who.card.title, shortSpan(who.card.from, who.card.to)].filter(Boolean).join(', '), title: `Who ${name} is`, className: "flex min-w-0 items-start gap-2 rounded-lg p-1.5 text-left text-xs leading-snug hover:bg-white/5", children: [_jsx(Face, { who: who, scale: 0.8 }), _jsxs("span", { className: "min-w-0", children: [_jsx("span", { className: "block truncate text-sm font-semibold", style: { color: colour[side] }, children: name }), who.card.title && _jsx("span", { className: "line-clamp-2 italic text-stone-400", style: { fontFamily: STORY }, children: who.card.title }), _jsx("span", { className: "block text-[11px] text-stone-500", children: shortSpan(who.card.from, who.card.to) })] })] }, side));
                                    }) })] }), answer(t.id, -1), removing === t.id && _jsx(InlineConfirm, { message: "Tear this page out, for everyone?", confirmLabel: "Tear it out", onConfirm: () => void remove(t.id), onCancel: () => setRemoving(null) }), t.status === 'writing' && _jsx("p", { className: "text-xs text-stone-500", children: "They\u2019re finding the words\u2026" }), t.status === 'failed' && _jsx("p", { className: "text-xs text-stone-500", children: t.error ?? 'The words didn’t come.' }), _jsx("div", { className: "space-y-1.5 text-[14px] leading-relaxed text-stone-200", style: { fontFamily: STORY }, children: t.lines.map((l, i) => {
                                const name = firstName(t[l.by].name);
                                const look = 'font-sans text-[11px] font-semibold';
                                return (_jsxs(Fragment, { children: [_jsxs("p", { children: [two[l.by] ? (_jsx("button", { type: "button", onClick: () => ask(t.id, i, t[l.by].key), title: `Who ${name} is`, className: `${look} -my-1 py-1 hover:underline`, style: { color: colour[l.by] }, children: name })) : (_jsx("span", { className: look, style: { color: colour[l.by] }, children: name })), ' ', l.text] }), answer(t.id, i)] }, i));
                            }) })] }, t.id));
            })] }));
}
