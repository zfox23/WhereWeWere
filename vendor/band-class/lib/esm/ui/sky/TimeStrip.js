import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — which stretch of time the sky shows: a window over a little
 * graph of all of it. It's dragged along, or by either end; a click elsewhere
 * brings it there; the arrow keys move whichever part has the focus.
 */
import { useMemo, useRef } from 'react';
import { Pause, Play } from 'lucide-react';
import { AMBER } from '../theme';
import { DAY, fitSpan, pullSpan } from './view';
const LONGS = [['Week', 7], ['Month', 30], ['Year', 365]];
export const dayName = (ms) => new Date(ms).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
export function TimeStrip({ span, all, bars, shown, playing, onChange, onPlay }) {
    const strip = useRef(null);
    const long = Math.max(1, all.to - all.from);
    const pct = (t) => ((t - all.from) / long) * 100;
    const everything = span.from <= all.from && span.to >= all.to;
    const path = useMemo(() => {
        const most = Math.max(1, ...bars);
        return bars.map((v, i) => (v ? `M${i + 0.1} 24V${(24 - 22 * Math.sqrt(v / most)).toFixed(1)}H${i + 0.9}V24Z` : '')).join('');
    }, [bars]);
    const years = useMemo(() => {
        const [a, b] = [new Date(all.from).getFullYear() + 1, new Date(all.to).getFullYear()];
        const every = Math.max(1, Math.ceil((b - a + 1) / 8));
        return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i).filter((y) => (b - y) % every === 0);
    }, [all.from, all.to]);
    const grab = (part) => (e) => {
        e.preventDefault();
        e.stopPropagation();
        const w = strip.current.getBoundingClientRect().width || 1;
        const [x0, was] = [e.clientX, span];
        const move = (m) => {
            const by = ((m.clientX - x0) / w) * long;
            onChange(part === 'all' ? fitSpan({ from: was.from + by, to: was.to + by }, all) : pullSpan(was, part, was[part] + by, all));
        };
        const done = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', done);
            window.removeEventListener('pointercancel', done);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', done);
        window.addEventListener('pointercancel', done);
    };
    const keys = (part) => (e) => {
        const way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -30, PageUp: 30 }[e.key];
        if (!way)
            return;
        e.preventDefault();
        e.stopPropagation();
        // The whole window goes by its own length; an end, by a day (30 with Page Up and Down).
        const by = part === 'all' ? Math.sign(way) * (span.to - span.from) : way * DAY;
        onChange(part === 'all' ? fitSpan({ from: span.from + by, to: span.to + by }, all) : pullSpan(span, part, span[part] + by, all));
    };
    const slider = (part, label) => ({
        role: 'slider',
        tabIndex: 0,
        'aria-label': label,
        'aria-valuemin': all.from,
        'aria-valuemax': all.to,
        'aria-valuenow': Math.round(part === 'to' ? span.to : span.from),
        'aria-valuetext': part === 'all' ? `${dayName(span.from)} to ${dayName(span.to)}` : dayName(span[part]),
        onPointerDown: grab(part),
        onKeyDown: keys(part),
    });
    const middle = (span.from + span.to) / 2;
    return (_jsxs("div", { className: "space-y-1.5", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-300", children: [_jsx("button", { type: "button", onClick: onPlay, "aria-label": playing ? 'Pause' : 'Play through time', title: playing ? 'Pause' : 'Play through time', className: "flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20", children: playing ? _jsx(Pause, { size: 14 }) : _jsx(Play, { size: 14 }) }), _jsxs("p", { className: "min-w-0 flex-1 truncate", "aria-live": playing ? 'off' : 'polite', children: [_jsx("span", { className: "text-stone-100", children: everything ? 'All of it' : `${dayName(span.from)} – ${dayName(span.to)}` }), _jsxs("span", { className: "text-stone-400", children: [" \u00B7 ", shown.toLocaleString('en-US'), " ", shown === 1 ? 'star' : 'stars'] })] }), _jsxs("div", { className: "flex gap-1", role: "group", "aria-label": "How much time", children: [LONGS.map(([name, days]) => (_jsx("button", { type: "button", onClick: () => onChange(fitSpan({ from: middle - (days * DAY) / 2, to: middle + (days * DAY) / 2 }, all)), className: "rounded-full px-2 py-1 hover:bg-white/10 hover:text-white", children: name }, name))), _jsx("button", { type: "button", onClick: () => onChange(all), "aria-pressed": everything, className: `rounded-full px-2 py-1 hover:bg-white/10 ${everything ? 'text-amber-200' : 'hover:text-white'}`, children: "All" })] })] }), _jsxs("div", { ref: strip, className: "relative h-11 cursor-pointer touch-none select-none", onPointerDown: (e) => {
                    const r = strip.current.getBoundingClientRect();
                    const at = all.from + ((e.clientX - r.left) / (r.width || 1)) * long;
                    const half = (span.to - span.from) / 2;
                    if (!everything)
                        onChange(fitSpan({ from: at - half, to: at + half }, all));
                }, children: [_jsx("svg", { viewBox: `0 0 ${bars.length} 24`, preserveAspectRatio: "none", className: "absolute inset-x-0 top-0 h-7 w-full", "aria-hidden": true, children: _jsx("path", { d: path, fill: "#8d93b8", opacity: 0.75 }) }), _jsx("div", { ...slider('all', 'The time shown'), className: "absolute top-0 h-7 min-w-1 cursor-grab touch-none border-y active:cursor-grabbing", style: { left: `${pct(span.from)}%`, width: `${pct(span.to) - pct(span.from)}%`, background: 'rgba(242,196,109,0.16)', borderColor: 'rgba(242,196,109,0.5)' } }), ['from', 'to'].map((end) => (_jsx("div", { ...slider(end, end === 'from' ? 'From' : 'Until'), className: `absolute top-0 flex h-7 w-6 cursor-ew-resize touch-none ${end === 'from' ? '-translate-x-full justify-end' : 'justify-start'}`, style: { left: `clamp(${end === 'from' ? '8px' : '0px'}, ${pct(span[end])}%, calc(100% - ${end === 'from' ? '0px' : '8px'}))` }, children: _jsx("span", { className: "h-full w-2 rounded-sm", style: { background: AMBER } }) }, end))), years.map((y) => (_jsx("span", { className: "pointer-events-none absolute bottom-0 -translate-x-1/2 text-[10px] text-stone-400", style: { left: `${pct(new Date(y, 0, 1).getTime())}%` }, children: y }, y)))] })] }));
}
