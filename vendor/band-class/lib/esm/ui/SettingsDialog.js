import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — settings, for this device: how finely the pictures are drawn
 * (graphics.ts). Until someone chooses, it's what suits the device; what they
 * choose is kept to, and shows behind the dialog straight away. And the way
 * to the debug pages (DebugPage.tsx).
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { PAINTS, graphics, useGraphics } from './graphics';
import { bandHost } from './host';
const PRESETS = [
    { id: 'high', label: 'High', about: 'Everything, painted up to 60 times a second.' },
    { id: 'medium', label: 'Medium', about: 'The same picture, painted up to 30 times a second, with a simpler change of hour. Easier on a battery.' },
    { id: 'low', label: 'Low', about: 'No sun rays, shadows or things close by; up to 20 times a second.' },
    { id: 'custom', label: 'Custom', about: 'Your own mixture.' },
];
const EFFECTS = [
    { id: 'rays', label: 'Sun rays', about: 'Light through clouds and round trees and towers.' },
    { id: 'shadows', label: 'Shadows', about: 'Outdoors, they turn with the sun and moon.' },
    { id: 'close', label: 'Things close by', about: 'Leaves, curtains and the like at the picture’s edges.' },
    { id: 'both', label: 'Smooth change of hour', about: 'What moves is painted in both lights as day turns to night.' },
];
function Section({ title, children }) {
    return (_jsxs("section", { className: "space-y-3", children: [_jsx("h3", { className: "text-[11px] uppercase tracking-[0.2em] text-stone-400", children: title }), children] }));
}
function Rate() {
    const [fps, setFps] = useState(0);
    useEffect(() => {
        const t = setInterval(() => setFps(Math.round(graphics.readings.fps)), 500);
        return () => clearInterval(t);
    }, []);
    return fps ? _jsxs("span", { className: "tabular-nums text-stone-400", children: ["Now running at ", fps, " frames a second."] }) : null;
}
function GraphicsSettings() {
    const { level, preset, quality, chosen, forced } = useGraphics();
    if (level === 'basic')
        return _jsx("p", { className: "text-stone-400", children: "This browser can only show the plain picture, so there\u2019s nothing to choose." });
    const { layers: _, ...mine } = quality;
    return (_jsxs(_Fragment, { children: [_jsx("div", { role: "radiogroup", "aria-label": "Graphics", className: "space-y-2", children: PRESETS.map((p) => {
                    const on = preset === p.id;
                    return (_jsxs("label", { className: `flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 ${on ? 'border-amber-300 bg-amber-300/10' : 'border-white/10 hover:border-white/30'}`, children: [_jsx("input", { type: "radio", name: "band-graphics", checked: on, onChange: () => graphics.choose(p.id), className: "mt-0.5 accent-amber-300" }), _jsxs("span", { className: "min-w-0 flex-1", children: [_jsxs("span", { className: "flex flex-wrap items-center gap-x-2", children: [_jsx("span", { className: "text-sm text-stone-50", children: p.label }), on && !chosen && !forced && _jsx("span", { className: "rounded-full bg-amber-300/20 px-2 py-0.5 text-[11px] text-amber-100", children: "Picked for this device" })] }), _jsx("span", { className: "block text-stone-400", children: p.about })] })] }, p.id));
                }) }), preset === 'custom' && (_jsxs("div", { className: "space-y-3 rounded-lg border border-white/10 p-3", children: [_jsxs("label", { className: "flex items-center justify-between gap-3", children: [_jsx("span", { className: "text-stone-200", children: "Paint what moves, at most" }), _jsx("select", { value: quality.paints, onChange: (e) => graphics.choose('custom', { ...mine, paints: Number(e.target.value) }), className: "rounded border border-white/10 bg-black/40 px-2 py-1 text-stone-100 focus:border-amber-300/60 focus:outline-none", children: PAINTS.map((n) => (_jsxs("option", { value: n, children: [n, " times a second"] }, n))) })] }), EFFECTS.map((f) => (_jsxs("label", { className: "flex cursor-pointer items-start gap-3", children: [_jsx("input", { type: "checkbox", checked: quality[f.id], onChange: (e) => graphics.choose('custom', { ...mine, [f.id]: e.target.checked }), className: "mt-0.5 accent-amber-300" }), _jsxs("span", { children: [_jsx("span", { className: "block text-stone-200", children: f.label }), _jsx("span", { className: "block text-stone-400", children: f.about })] })] }, f.id)))] })), _jsxs("p", { className: "flex flex-wrap items-center gap-x-3 gap-y-1 text-stone-400", children: [chosen || forced ? (_jsx("button", { type: "button", onClick: () => graphics.letGo(), className: "underline decoration-stone-600 underline-offset-2 hover:text-stone-100", children: "Pick for me" })) : (_jsx("span", { children: "It changes by itself if frames come late. Choose one and it stays." })), _jsx(Rate, {})] })] }));
}
/** `debug`: with the way to the debug pages, for whoever may go there. */
export function SettingsDialog({ debug, onClose }) {
    const box = useRef(null);
    const close = useRef(onClose);
    close.current = onClose;
    useEffect(() => {
        const before = document.activeElement;
        box.current?.focus();
        const onKey = (e) => {
            if (e.key === 'Escape')
                return close.current();
            if (e.key !== 'Tab' || !box.current)
                return;
            // Tab stays inside.
            const all = [...box.current.querySelectorAll('a[href], button, select, input:not([type=radio]), input[type=radio]:checked')];
            const [first, last] = [all[0], all[all.length - 1]];
            const at = document.activeElement;
            if (e.shiftKey ? at === first || at === box.current : at === last) {
                e.preventDefault();
                (e.shiftKey ? last : first)?.focus();
            }
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('keydown', onKey);
            before?.focus?.();
        };
    }, []);
    return createPortal(_jsx("div", { className: "fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-6", onClick: (e) => e.target === e.currentTarget && onClose(), children: _jsxs("div", { ref: box, role: "dialog", "aria-modal": "true", "aria-label": "Settings", tabIndex: -1, className: "max-h-[85dvh] w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-t-2xl border border-white/10 bg-[#15131b] p-5 text-xs text-stone-200 shadow-2xl outline-none sm:rounded-2xl", children: [_jsxs("div", { className: "flex items-center justify-between", children: [_jsx("h2", { className: "text-lg font-semibold text-stone-50", children: "Settings" }), _jsx("button", { type: "button", onClick: onClose, "aria-label": "Close", className: "p-1 text-stone-400 hover:text-white", children: _jsx(X, { size: 18 }) })] }), _jsx(Section, { title: "Graphics", children: _jsx(GraphicsSettings, {}) }), debug && (_jsx(Section, { title: "Debug", children: _jsxs(Link, { to: `${bandHost().base}/debug`, className: "flex items-center gap-3 rounded-lg border border-white/10 px-3 py-2.5 hover:border-white/30", children: [_jsx(SlidersHorizontal, { size: 16, className: "shrink-0 text-amber-200" }), _jsxs("span", { className: "min-w-0 flex-1", children: [_jsx("span", { className: "block text-sm text-stone-50", children: "All the rooms" }), _jsx("span", { className: "block text-stone-400", children: "Step into any of them, and play its music, hour and people by hand." })] }), _jsx(ChevronRight, { size: 16, className: "shrink-0 text-stone-500" })] }) }))] }) }), document.body);
}
