import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — every room there is, with a picture of each, to choose a
 * student's from. It's shown where their room was (edit mode: the pencil on
 * it), by the sort of place it is, like the list of rooms in the pickers.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { kitsByCategory } from '../core/catalog';
import { effectiveItems } from '../core/state';
import { RoomThumb } from './Thumbs';
/** `taken`: whose home each room is. `shut`: rooms that can't be chosen, and why. */
export function RoomPicker({ value, catalog, taken, shut, title, onPick, onClose, style }) {
    const [find, setFind] = useState('');
    const box = useRef(null);
    const lists = useMemo(() => {
        const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const all = effectiveItems('kits', catalog);
        return kitsByCategory(all.filter((k) => words.every((w) => `${k.label} ${k.hint}`.toLowerCase().includes(w))));
    }, [catalog, find]);
    const close = useRef(onClose);
    close.current = onClose;
    useEffect(() => {
        const now = box.current?.querySelector('[aria-pressed="true"]') ?? box.current;
        now?.focus({ preventScroll: true });
        now?.scrollIntoView?.({ block: 'center' });
        const onKey = (e) => e.key === 'Escape' && close.current();
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);
    return (_jsxs("section", { ref: box, "aria-label": title, tabIndex: -1, className: "@container absolute z-30 flex flex-col bg-[#15131b] text-stone-200 outline-none", style: style, children: [_jsxs("header", { className: "flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-white/10 px-4 py-3 sm:px-6", children: [_jsx("h2", { className: "min-w-0 flex-1 text-lg font-semibold text-stone-50", children: title }), _jsx("button", { type: "button", onClick: onClose, "aria-label": "Close", className: "order-2 p-1 text-stone-400 hover:text-white @md:order-3", children: _jsx(X, { size: 18 }) }), _jsxs("label", { className: "order-3 flex w-full items-center gap-2 rounded border border-white/10 bg-black/40 px-2 py-1.5 text-sm focus-within:border-amber-300/60 @md:order-2 @md:w-64", children: [_jsx(Search, { size: 14, className: "shrink-0 text-stone-500" }), _jsx("input", { value: find, onChange: (e) => setFind(e.target.value), placeholder: "Snow, neon, lullabies\u2026", "aria-label": "Find a room", className: "w-full bg-transparent text-stone-100 placeholder:text-stone-500 focus:outline-none" })] })] }), _jsxs("div", { className: "min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6", children: [lists.length === 0 && _jsx("p", { className: "py-8 text-center text-sm text-stone-400", children: "No room like that." }), lists.map((g) => (_jsxs("section", { "aria-label": g.label, children: [_jsx("h3", { className: "mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-400", children: g.label }), _jsx("ul", { className: "grid grid-cols-2 gap-3 @lg:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5", children: g.kits.map((k) => {
                                    const on = k.id === value;
                                    const there = on ? undefined : taken.get(k.id);
                                    const no = shut?.get(k.id);
                                    const note = no ?? (on ? 'Their room now' : there && `${there}’s room`);
                                    return (_jsx("li", { children: _jsxs("button", { type: "button", "aria-pressed": on, disabled: !!no, title: k.hint, onClick: () => onPick(k.id), className: `w-full rounded-lg border p-1.5 text-left hover:border-amber-300/60 disabled:opacity-45 disabled:hover:border-white/10 ${on ? 'border-amber-300 bg-amber-300/10' : 'border-white/10'}`, children: [_jsx(RoomThumb, { kit: k.id, className: "block w-full" }), _jsx("span", { className: `mt-1.5 block text-sm leading-tight ${on ? 'text-amber-100' : 'text-stone-100'}`, children: k.label }), note && _jsx("span", { className: "block text-xs text-stone-400", children: note })] }) }, k.id));
                                }) })] }, g.id)))] })] }));
}
