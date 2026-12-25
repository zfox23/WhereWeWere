import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { bandHost } from './host';
export const PILL = 'flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white disabled:opacity-50';
export const INPUT = 'w-full rounded border border-white/10 bg-black/30 px-2 py-1.5 text-sm text-stone-100 focus:border-amber-300/60 focus:outline-none';
export const MAIN_BUTTON = 'flex items-center gap-1.5 rounded-full bg-[#f2c46d] px-3 py-1.5 text-xs font-semibold text-stone-900 disabled:opacity-50';
export function PlainPage({ title, back = { to: '', label: 'Classroom' }, wide, children }) {
    bandHost().usePageTitle(title);
    return (_jsxs("div", { className: `mx-auto ${wide ? 'max-w-5xl' : 'max-w-2xl'} space-y-8 px-4 py-6 sm:px-8 sm:py-10`, children: [_jsxs("header", { className: "space-y-2", children: [_jsxs(Link, { to: `${bandHost().base}${back.to}`, className: "inline-flex items-center gap-1 text-xs text-stone-400 hover:text-white", children: [_jsx(ArrowLeft, { size: 13 }), " ", back.label] }), _jsx("h1", { className: "text-2xl font-semibold text-stone-50", children: title })] }), children] }));
}
export function Block({ title, about, children }) {
    return (_jsxs("section", { className: "space-y-3", children: [_jsxs("div", { className: "space-y-1", children: [_jsx("h2", { className: "text-sm font-semibold text-stone-100", children: title }), about && _jsx("p", { className: "text-xs leading-relaxed text-stone-400", children: about })] }), children] }));
}
export function Switch({ on, onChange, label, disabled }) {
    return (_jsxs("button", { type: "button", role: "switch", "aria-checked": on, disabled: disabled, onClick: () => onChange(!on), className: "flex items-center gap-3 text-left text-sm text-stone-200 disabled:opacity-50", children: [_jsx("span", { className: `relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? 'bg-amber-300' : 'bg-white/15'}`, children: _jsx("span", { className: `absolute top-0.5 h-4 w-4 rounded-full bg-stone-900 transition-all ${on ? 'left-[18px]' : 'left-0.5'}` }) }), label] }));
}
