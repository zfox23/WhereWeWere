import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Band Class — what the panel on a room's debug page is made of. */
import { useEffect, useState } from 'react';
export const HEADING = 'text-[11px] uppercase tracking-[0.2em] text-stone-400';
export const PILL = 'flex items-center gap-1.5 rounded-full border border-white/15 bg-black/30 px-3 py-1.5 text-xs text-stone-200 hover:border-white/30 hover:text-white disabled:opacity-40';
export const FIELD = 'rounded border border-white/10 bg-black/40 px-2 py-1.5 text-stone-50 focus:border-amber-300/60 focus:outline-none disabled:opacity-40';
export function Slider({ label, value, max = 1, min = 0, step = 0.01, show, onChange, children }) {
    return (_jsxs("div", { className: "flex items-center gap-3", children: [_jsxs("label", { className: "flex min-w-0 flex-1 items-center gap-3", children: [_jsx("span", { className: "w-14 shrink-0 text-stone-200", children: label }), _jsx("input", { type: "range", min: min, max: max, step: step, value: value, "aria-label": label, "aria-valuetext": show, onChange: (e) => onChange(Number(e.target.value)), className: "h-6 min-w-0 flex-1 accent-amber-300" }), _jsx("span", { className: "w-9 shrink-0 text-right tabular-nums text-stone-400", children: show })] }), children] }));
}
export function Tick({ on, label, disabled, onChange }) {
    return (_jsxs("label", { className: "flex cursor-pointer items-center gap-2.5 text-stone-200", children: [_jsx("input", { type: "checkbox", checked: on, disabled: disabled, onChange: (e) => onChange(e.target.checked), className: "accent-amber-300" }), label] }));
}
export function Choices({ label, value, of, onPick }) {
    return (_jsx("div", { role: "group", "aria-label": label, className: "flex overflow-hidden rounded-lg border border-white/10", children: of.map((o) => (_jsx("button", { type: "button", title: o.title, "aria-pressed": value === o.id, onClick: () => onPick(o.id), className: `flex-1 px-2 py-1.5 ${value === o.id ? 'bg-amber-300/20 text-amber-100' : 'text-stone-300 hover:bg-white/5'}`, children: o.label }, o.id))) }));
}
export function Block({ title, children }) {
    return (_jsxs("section", { "aria-label": title, className: "space-y-2.5", children: [_jsx("h2", { className: HEADING, children: title }), children] }));
}
/** A number to type in: it's taken once it's finished with, and kept within what makes sense. */
export function NumberBox({ label, value, min, max, step = 1, disabled, onChange, className = 'w-20' }) {
    const [typed, setTyped] = useState(String(value));
    useEffect(() => setTyped(String(value)), [value]);
    const take = () => {
        const v = typed.trim() === '' ? NaN : Number(typed);
        const to = Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : value;
        if (to !== value)
            onChange(to);
        setTyped(String(to));
    };
    return _jsx("input", { type: "number", inputMode: "decimal", "aria-label": label, value: typed, min: min, max: max, step: step, disabled: disabled, onChange: (e) => setTyped(e.target.value), onBlur: take, onKeyDown: (e) => e.key === 'Enter' && take(), className: `${FIELD} ${className} tabular-nums` });
}
