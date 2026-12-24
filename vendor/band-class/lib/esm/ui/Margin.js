import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — the margin of a student's page: the user's note, and under it
 * the things from the era they were interviewed about, each taped in with
 * their own words. For its owner to write in, or for reading.
 */
import { useEffect, useState } from 'react';
import { Activity, CalendarDays, Clapperboard, Clock, MapPin, Mic, Plane, Quote, Sun, Users, X } from 'lucide-react';
import { Cover } from './Cover';
import { InlineConfirm } from './InlineConfirm';
import { HAND } from './theme';
const ICONS = {
    artist: Mic, place: MapPin, trip: Plane, event: CalendarDays, media: Clapperboard, person: Users, activity: Activity, quote: Quote, habit: Clock, season: Sun,
};
/** A thing from the era, as if it were stuck there with a bit of tape. `big`: held up to be asked about. */
export function Taped({ exhibit: e, big = false }) {
    const Icon = ICONS[e.kind];
    return (_jsxs("div", { className: `relative flex max-w-full items-center gap-2.5 bg-[#fffaf0] text-[#3b3226] shadow-[0_2px_6px_rgba(0,0,0,0.28)] ${big ? 'px-4 pb-3 pt-4' : 'w-fit px-2.5 pb-1.5 pt-2'}`, style: { rotate: big ? '-1.2deg' : '-0.5deg' }, children: [_jsx("span", { "aria-hidden": true, className: "absolute -top-1.5 left-1/2 h-3 w-12 -translate-x-1/2 -rotate-2 bg-[#d9c68c]/70" }), Icon ? _jsx(Icon, { "aria-hidden": true, size: big ? 26 : 15, className: "shrink-0 text-[#9a7b3c]" }) : _jsx(Cover, { artId: e.art_id ?? null, album: e.album ?? null, song: e.title, className: `${big ? 'h-14 w-14' : 'h-8 w-8'} shrink-0` }), _jsxs("span", { className: "min-w-0", children: [_jsx("span", { className: `block break-words font-semibold leading-snug ${big ? 'text-base' : 'text-xs'}`, children: e.kind === 'quote' ? `“${e.title}”` : e.title }), e.detail && _jsx("span", { className: `block leading-snug text-[#7a6a48] ${big ? 'text-xs' : 'text-[11px]'}`, children: e.detail })] })] }));
}
const PAPER = 'rotate-[-0.6deg] rounded bg-[#f3e7b9] px-4 py-3 text-[#3b3226] shadow-lg';
const LABEL = 'text-[10px] uppercase tracking-[0.2em] text-[#8a7a55]';
export const hasMargin = (c) => !!c.note.trim() || c.captions.length > 0;
/** The margin to read. */
export function MarginNote({ note, captions }) {
    return (_jsxs("div", { className: PAPER, children: [_jsx("div", { className: LABEL, children: "Margin note" }), note.trim() && (_jsx("p", { className: "mt-1 whitespace-pre-line text-xl leading-snug", style: { fontFamily: HAND }, children: note.trim() })), captions.length > 0 && (_jsx("ul", { className: "mt-3 space-y-3.5", children: captions.map((c) => (_jsxs("li", { children: [c.exhibit && _jsx(Taped, { exhibit: c.exhibit }), _jsx("p", { className: "mt-1 whitespace-pre-line text-xl leading-snug", style: { fontFamily: HAND }, children: c.text })] }, c.id))) }))] }));
}
/** Handwriting to type in, as tall as what's in it. */
export function Handwriting({ value, onChange, onBlur, label, placeholder, rows = 1 }) {
    return (_jsx("textarea", { value: value, onChange: (e) => onChange(e.target.value), onBlur: onBlur, rows: Math.max(rows, value.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 40)), 0)), placeholder: placeholder, "aria-label": label, className: "mt-1 w-full resize-none bg-transparent text-xl leading-snug placeholder:text-[#a39470] focus:outline-none", style: { fontFamily: HAND } }));
}
function CaptionField({ caption, onSave, onRemove }) {
    const [draft, setDraft] = useState(caption.text);
    const [asking, setAsking] = useState(false);
    useEffect(() => setDraft(caption.text), [caption.text]);
    const about = caption.exhibit?.title ?? 'the rest';
    return (_jsxs("li", { children: [_jsxs("div", { className: "flex items-start justify-between gap-2", children: [caption.exhibit ? _jsx(Taped, { exhibit: caption.exhibit }) : _jsx("span", {}), _jsx("button", { type: "button", onClick: () => setAsking(true), "aria-label": `Take out what you wrote about ${about}`, title: "Take this out", className: "rounded p-1 text-[#8a7a55] hover:bg-black/5 hover:text-[#3b3226]", children: _jsx(X, { size: 14 }) })] }), asking ? (_jsx("div", { className: "mt-2 rounded bg-[#2a2530]", children: _jsx(InlineConfirm, { message: "Take this out of the margin?", confirmLabel: "Take it out", onConfirm: onRemove, onCancel: () => setAsking(false) }) })) : (_jsx(Handwriting, { value: draft, onChange: setDraft, 
                // (Emptied by accident, it comes back: taking it out is the button's to do.)
                onBlur: () => (draft.trim() ? draft !== caption.text && onSave(draft) : setDraft(caption.text)), label: `What you wrote about ${about}` }))] }));
}
/** One's own margin: the note, and what's taped under it. */
export function MarginEditor({ character, onPatch, children }) {
    const { note, captions } = character;
    const [draft, setDraft] = useState(note);
    useEffect(() => setDraft(note), [note]);
    const put = (list) => onPatch({ captions: list.map(({ id, text }) => ({ id, text })) });
    return (_jsxs("div", { className: PAPER, children: [_jsx("div", { className: LABEL, children: "Margin note \u00B7 yours" }), _jsx(Handwriting, { value: draft, onChange: setDraft, onBlur: () => draft !== note && onPatch({ note: draft }), rows: captions.length ? 1 : 2, label: "Margin note", placeholder: captions.length ? 'Anything else…' : 'The places, jobs and obsessions of this time, and how they felt. They become landmarks in your class’s universe, disguised; their real names never reach a story.' }), captions.length > 0 && (_jsx("ul", { className: "mt-3 space-y-3.5", children: captions.map((c) => (_jsx(CaptionField, { caption: c, onSave: (text) => put(captions.map((x) => (x.id === c.id ? { ...x, text } : x))), onRemove: () => put(captions.filter((x) => x.id !== c.id)) }, c.id))) })), children] }));
}
