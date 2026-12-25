import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — the era bar (SetupPage.tsx): the whole listening history as a
 * strip of eras and interludes. Drag a boundary to move it; pick a segment to
 * split it, merge it with the next, or send it to the hallway; re-detect to
 * start over from the music.
 */
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { bandApi } from './api';
import { mergeWithNext, monthsOf, moveBoundary, splitSegment, toggleKind } from '../core/edit';
import { monthRange } from '../core/state';
import { displayName, shortMonth, shortSpan } from './format';
import { InlineConfirm } from './InlineConfirm';
import { toHex } from './pixel';
import { useBandContext } from './useBand';
export function EraBar() {
    const { view, setView, palettes } = useBandContext();
    const [preview, setPreview] = useState(null);
    const [selected, setSelected] = useState(null);
    const [splitAt, setSplitAt] = useState('');
    const [confirmReset, setConfirmReset] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const bar = useRef(null);
    const first = view?.first_month ?? null;
    const last = view?.last_month ?? null;
    const stored = useMemo(() => (view?.members ?? []).filter((m) => m.kind !== 'guest').map((m) => ({ id: m.id, start: m.from.slice(0, 7), kind: m.kind })), [view]);
    const segs = preview ?? stored;
    const months = useMemo(() => (first && last ? monthRange(first, last) : []), [first, last]);
    if (!view || !first || !last || months.length === 0)
        return null;
    const at = (m) => Math.max(0, months.indexOf(m < first ? first : m));
    const save = async (next) => {
        setSaving(true);
        setError(null);
        try {
            setView(await bandApi.setSegments(next));
        }
        catch (e) {
            setError(e.message);
        }
        finally {
            setSaving(false);
            setPreview(null);
        }
    };
    const monthAtX = (clientX) => {
        const r = bar.current.getBoundingClientRect();
        const k = Math.round(((clientX - r.left) / r.width) * months.length);
        return months[Math.max(0, Math.min(months.length - 1, k))];
    };
    const startDrag = (index) => (e) => {
        e.preventDefault();
        e.target.setPointerCapture(e.pointerId);
        let current = segs;
        const move = (ev) => {
            current = moveBoundary(segs, index, monthAtX(ev.clientX), last);
            setPreview(current);
        };
        const up = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            if (current !== segs)
                save(current);
            else
                setPreview(null);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
    };
    const sel = segs.findIndex((s) => s.id === selected);
    const selMonths = sel >= 0 ? monthsOf(segs, sel, last) : [];
    const member = view.members.find((m) => m.id === selected);
    const eraIndex = (id) => view.members.filter((m) => m.kind === 'era').findIndex((m) => m.id === id);
    return (_jsxs("section", { className: "space-y-3 rounded-lg border border-white/10 bg-black/20 p-4 text-xs", "aria-label": "Eras", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-3", children: [_jsx("h2", { className: "text-[11px] uppercase tracking-[0.25em] text-stone-500", children: "Eras" }), _jsxs("span", { className: "text-stone-500", children: [view.custom_segments ? 'Your own boundaries.' : 'Found in your music.', " Drag a line to move it; pick an era to split or merge it."] }), saving && _jsx("span", { className: "text-stone-400", children: "Saving\u2026" }), _jsx("span", { className: "flex-1" }), confirmReset ? (_jsx(InlineConfirm, { message: "Go back to the eras found in your music? Stories stay with eras that keep their first month.", confirmLabel: "Re-detect", onConfirm: async () => {
                            setConfirmReset(false);
                            setView(await bandApi.resetSegments());
                        }, onCancel: () => setConfirmReset(false) })) : (view.custom_segments && (_jsx("button", { type: "button", onClick: () => setConfirmReset(true), className: "text-stone-400 underline decoration-stone-600 hover:text-stone-100", children: "Re-detect eras" })))] }), _jsxs("div", { ref: bar, className: "relative h-12 w-full touch-none", children: [segs.map((s, i) => {
                        const end = segs[i + 1]?.start;
                        const from = at(s.start);
                        const to = end ? at(end) : months.length;
                        const pal = palettes.get(s.id);
                        const era = s.kind === 'era';
                        return (_jsxs("button", { type: "button", onClick: () => {
                                setSelected(s.id === selected ? null : s.id);
                                setSplitAt('');
                            }, className: `absolute top-0 bottom-0 overflow-hidden border-r border-[#1b1822] px-1 text-left text-[10px] leading-tight ${s.id === selected ? 'ring-2 ring-amber-300 z-[1]' : ''}`, style: {
                                left: `${(from / months.length) * 100}%`,
                                width: `${((to - from) / months.length) * 100}%`,
                                background: era && pal ? toHex(pal.primary) : 'repeating-linear-gradient(135deg, #3a3646 0 4px, #2b2833 4px 8px)',
                                color: era ? '#fff' : '#a8a2b5',
                            }, title: `${shortSpan(s.start, monthsOf(segs, i, last).slice(-1)[0])}${era ? '' : ' (hallway)'}`, children: [_jsx("span", { className: "block truncate [text-shadow:0_1px_1px_rgba(0,0,0,0.6)]", children: era ? displayName(view.members.find((m) => m.id === s.id) ?? view.members[0], eraIndex(s.id)) : '…' }), _jsx("span", { className: "block truncate opacity-80", children: shortMonth(s.start) })] }, s.id));
                    }), segs.slice(1).map((s, k) => (_jsx("div", { role: "separator", "aria-label": `Boundary at ${shortMonth(s.start)}`, onPointerDown: startDrag(k + 1), className: "absolute -top-1 -bottom-1 z-[2] w-3 -translate-x-1/2 cursor-ew-resize group", style: { left: `${(at(s.start) / months.length) * 100}%` }, children: _jsx("div", { className: "mx-auto h-full w-0.5 bg-stone-200/70 group-hover:bg-amber-300" }) }, `b-${s.id}`)))] }), _jsxs("div", { className: "flex justify-between text-[10px] text-stone-500", children: [_jsx("span", { children: shortMonth(first) }), _jsx("span", { children: shortMonth(last) })] }), sel >= 0 && member && (_jsxs("div", { className: "flex flex-wrap items-center gap-3 border-t border-white/10 pt-3", children: [_jsxs("span", { className: "text-stone-200", children: [member.kind === 'era' ? displayName(member, eraIndex(member.id)) : 'Hallway', " \u00B7 ", shortSpan(segs[sel].start, selMonths[selMonths.length - 1])] }), _jsx(Link, { to: member.id, className: "text-stone-400 underline decoration-stone-600 hover:text-stone-100", children: "Open page" }), selMonths.length > 1 && (_jsxs("span", { className: "flex items-center gap-1", children: [_jsxs("select", { value: splitAt, onChange: (e) => setSplitAt(e.target.value), className: "rounded border border-white/10 bg-black/40 px-1 py-0.5 text-stone-200", "aria-label": "Split at month", children: [_jsx("option", { value: "", children: "Split at\u2026" }), selMonths.slice(1).map((m) => (_jsx("option", { value: m, children: shortMonth(m) }, m)))] }), _jsx("button", { type: "button", disabled: !splitAt, onClick: () => save(splitSegment(segs, segs[sel].id, splitAt, last)), className: "rounded border border-white/10 px-2 py-0.5 text-stone-200 disabled:opacity-40 hover:border-white/30", children: "Split" })] })), sel < segs.length - 1 && (_jsx("button", { type: "button", onClick: () => save(mergeWithNext(segs, segs[sel].id)), className: "rounded border border-white/10 px-2 py-0.5 text-stone-200 hover:border-white/30", children: "Merge with next" })), sel > 0 && (_jsx("button", { type: "button", onClick: () => save(mergeWithNext(segs, segs[sel - 1].id)), className: "rounded border border-white/10 px-2 py-0.5 text-stone-200 hover:border-white/30", children: "Merge with previous" })), _jsx("button", { type: "button", onClick: () => save(toggleKind(segs, segs[sel].id)), className: "rounded border border-white/10 px-2 py-0.5 text-stone-200 hover:border-white/30", children: segs[sel].kind === 'era' ? 'Send to the hallway' : 'Give a seat' })] })), error && _jsx("p", { className: "text-red-300", children: error })] }));
}
