import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — where somebody goes: the line on their page that says where
 * they are and why, their spaces under it (each to be sent to at a click), and
 * (edit mode) the same list to change, with a lock to keep them in one, and
 * sending them somewhere else for now.
 */
import { useEffect, useState } from 'react';
import { ChevronDown, Lock, LockOpen, MapPin, Plus, RefreshCw, Send, X } from 'lucide-react';
import { ROOMFUL, isFull } from '../core/rounds';
import { LIMITS, effectiveItems } from '../core/state';
import { hourLabel } from './format';
export const labelOf = (kit, catalog) => effectiveItems('kits', catalog).find((k) => k.id === kit)?.label ?? 'somewhere';
/** What everyone's comings and goings are worked out from. */
export const moversOf = (members) => members.map((m) => ({ id: m.id, home: m.character.scene.kit, rounds: m.character.rounds }));
/** Nothing, for somebody at home who never goes anywhere. (Who's with them can be seen.) */
export function WhereLine({ m, at, nameOf, catalog, stories }) {
    const { haunts, held } = m.character.rounds;
    const home = at.kit === m.character.scene.kit;
    if (home && !haunts.length && !held)
        return null;
    const why = !stories ? '' : at.how === 'visit' && at.host ? `Came to see ${nameOf(at.host)}.` : at.why;
    return (_jsxs("div", { className: "mt-3 flex gap-2 text-xs leading-snug", children: [_jsx(MapPin, { size: 14, "aria-hidden": true, className: "mt-px shrink-0 text-amber-200/80" }), _jsxs("p", { className: "text-stone-200", children: [_jsx("span", { className: "text-stone-400", children: home ? 'At home: ' : 'Out: ' }), labelOf(at.kit, catalog), why && _jsx("span", { className: "mt-0.5 block italic text-stone-400", children: why })] })] }));
}
/** Everywhere they go, when and why, behind a button. `onGo`: have them there at once (not for somebody who's only visiting the class). */
export function Spaces({ m, here, movers, catalog, stories, onGo }) {
    const [open, setOpen] = useState(false);
    const { haunts } = m.character.rounds;
    const home = m.character.scene.kit;
    if (!haunts.length)
        return null;
    const now = new Date();
    const rows = [{ kit: home, when: 'home, whenever they’re not out', why: '' }, ...haunts.filter((h) => h.kit !== home).map((h) => ({ kit: h.kit, when: `${hourLabel(h.from)} – ${hourLabel(h.to)}`, why: stories ? h.why : '' }))];
    return (_jsxs("div", { className: "mt-1.5 pl-[22px] text-xs leading-snug", children: [_jsxs("button", { type: "button", "aria-expanded": open, onClick: () => setOpen(!open), className: "-ml-1 flex items-center gap-1 rounded px-1 py-1 text-stone-400 hover:text-stone-100", children: [_jsx(ChevronDown, { size: 13, className: `transition-transform ${open ? 'rotate-180' : ''}` }), " ", open ? 'Hide their spaces' : 'Show their spaces'] }), open && (_jsx("ul", { "aria-label": "Their spaces", className: "mt-1 space-y-2.5", children: rows.map(({ kit, when, why }) => {
                    const label = labelOf(kit, catalog);
                    const there = kit === here;
                    const full = !there && !!onGo && isFull(movers, m.id, kit, now);
                    return (_jsxs("li", { children: [onGo && !there && !full ? (_jsx("button", { type: "button", onClick: () => onGo(kit), title: "Have them go there now", className: "text-left text-stone-100 underline decoration-stone-500 decoration-dotted underline-offset-4 hover:text-amber-100 hover:decoration-amber-200", children: label })) : (_jsx("span", { className: "text-stone-100", children: label })), _jsxs("span", { className: "text-stone-400", children: [" \u00B7 ", when] }), there && _jsx("span", { className: "text-amber-200/90", children: " \u00B7 here now" }), full && _jsx("span", { className: "text-stone-500", children: " \u00B7 full just now" }), why && _jsx("span", { className: "mt-0.5 block italic text-stone-400", children: why })] }, kit));
                }) }))] }));
}
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const field = 'rounded border border-white/10 bg-black/40 px-1.5 py-1 text-stone-100 focus:border-amber-300/60 focus:outline-none';
const SMALL = 'flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-stone-200 hover:border-white/30 hover:text-white disabled:opacity-40';
function Why({ value, label, onSave }) {
    const [draft, setDraft] = useState(value);
    useEffect(() => setDraft(value), [value]);
    return _jsx("input", { className: `${field} w-full`, value: draft, maxLength: LIMITS.why, placeholder: "What brings them here", "aria-label": label, onChange: (e) => setDraft(e.target.value), onBlur: () => draft !== value && onSave(draft) });
}
export function RoundsEditor({ m, movers, name, catalog, canDraft, onPatch, onChoose, onRedraft }) {
    const { haunts, held } = m.character.rounds;
    const home = m.character.scene.kit;
    const now = new Date();
    const locked = held?.until === null ? held.kit : null;
    const sent = held && held.until !== null && held.until > now.getTime() ? held : null;
    const save = (next) => onPatch({ rounds: { haunts: next } });
    const change = (kit, to) => save(haunts.map((h) => (h.kit === kit ? { ...h, ...to } : h)));
    const lock = (kit) => onPatch({ rounds: { held: locked === kit ? null : { kit, at: Date.now(), until: null } } });
    const lockButton = (kit) => {
        const on = locked === kit;
        const full = !on && isFull(movers, m.id, kit, now);
        const label = labelOf(kit, catalog);
        return (_jsx("button", { type: "button", "aria-pressed": on, disabled: full, onClick: () => lock(kit), "aria-label": on ? `Unlock ${label}` : `Lock in ${label}`, title: full ? `${ROOMFUL} are in there already` : on ? 'Let them go about again' : 'Keep them here until you unlock it. Others can still come by.', className: `shrink-0 rounded-full border p-1.5 disabled:opacity-35 ${on ? 'border-amber-300 bg-amber-300/15 text-amber-100' : 'border-white/15 text-stone-300 hover:text-white'}`, children: on ? _jsx(Lock, { size: 13 }) : _jsx(LockOpen, { size: 13 }) }));
    };
    // Locked in a room that has since left the list.
    const stray = locked && locked !== home && !haunts.some((h) => h.kit === locked) ? locked : null;
    return (_jsxs("section", { "aria-label": "Where they go", className: "space-y-3 text-xs", children: [_jsx("h2", { className: "text-[11px] uppercase tracking-[0.2em] text-stone-400", children: "Where they go" }), _jsxs("ul", { className: "space-y-2", children: [_jsxs("li", { className: "flex items-center gap-2 rounded border border-white/10 px-2.5 py-2", children: [_jsxs("span", { className: "min-w-0 flex-1", children: [_jsx("span", { className: "text-stone-100", children: labelOf(home, catalog) }), " ", _jsx("span", { className: "text-stone-400", children: "\u00B7 home, whenever they\u2019re not out" })] }), lockButton(home)] }), haunts.map((h) => {
                        const label = labelOf(h.kit, catalog);
                        return (_jsxs("li", { className: "space-y-2 rounded border border-white/10 px-2.5 py-2", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("span", { className: "min-w-0 flex-1 text-stone-100", children: label }), _jsx("span", { className: "flex items-center gap-1 text-stone-400", children: ['from', 'to'].map((end) => (_jsxs("span", { className: "flex items-center gap-1", children: [end === 'to' && '–', _jsx("select", { className: field, value: h[end], "aria-label": `${label}: ${end}`, onChange: (e) => change(h.kit, { [end]: Number(e.target.value) }), children: HOURS.map((x) => (_jsx("option", { value: x, children: hourLabel(x) }, x))) })] }, end))) }), lockButton(h.kit), _jsx("button", { type: "button", onClick: () => save(haunts.filter((x) => x.kit !== h.kit)), "aria-label": `Take ${label} off the list`, className: "shrink-0 rounded-full border border-white/15 p-1.5 text-stone-300 hover:text-white", children: _jsx(X, { size: 13 }) })] }), _jsx(Why, { value: h.why, label: `${label}: what brings them`, onSave: (why) => change(h.kit, { why }) })] }, h.kit));
                    }), stray && (_jsxs("li", { className: "flex items-center gap-2 rounded border border-white/10 px-2.5 py-2", children: [_jsx("span", { className: "min-w-0 flex-1 text-stone-100", children: labelOf(stray, catalog) }), lockButton(stray)] }))] }), sent && (_jsxs("p", { className: "flex flex-wrap items-center gap-2 text-stone-300", children: ["Sent to ", labelOf(sent.kit, catalog), ", until about ", new Date(sent.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), ".", _jsx("button", { type: "button", className: "underline decoration-stone-500 hover:text-white", onClick: () => onPatch({ rounds: { held: null } }), children: "Let them go" })] })), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsxs("button", { type: "button", className: SMALL, disabled: haunts.length >= LIMITS.haunts, onClick: () => onChoose('go'), children: [_jsx(Plus, { size: 13 }), " Add a room"] }), _jsxs("button", { type: "button", className: SMALL, disabled: !!locked, title: locked ? `${name} is locked in a room` : undefined, onClick: () => onChoose('send'), children: [_jsx(Send, { size: 13 }), " Send somewhere for now"] }), _jsxs("button", { type: "button", className: SMALL, disabled: !canDraft, title: "Have the LLM choose these from their story. Their story, look and home stay as they are; this list is replaced.", onClick: onRedraft, children: [_jsx(RefreshCw, { size: 13 }), " ", haunts.length ? 'Redraft these rooms' : 'Draft rooms from their story'] })] })] }));
}
