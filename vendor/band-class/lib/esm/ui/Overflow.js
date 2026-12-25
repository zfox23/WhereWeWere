import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — the three dots at the end of a bar, and what's under them.
 * What's in it stays there when it's shut (hidden, not taken away), so that
 * something it started, an export say, carries on.
 */
import { useEffect, useRef } from 'react';
import { MoreHorizontal } from 'lucide-react';
/** A row of the menu. */
export const ROW = 'flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2.5 text-left text-sm text-stone-200 hover:bg-white/10 hover:text-white disabled:opacity-50 disabled:hover:bg-transparent';
export function Overflow({ open, onOpen, children }) {
    const root = useRef(null);
    const button = useRef(null);
    const shut = useRef(onOpen);
    shut.current = onOpen;
    useEffect(() => {
        if (!open)
            return;
        // (The room under it takes no notice of a click that only shuts this; nor does a dialog opened from here.)
        const away = (e) => {
            const t = e.target;
            if (!root.current?.contains(t) && !t.closest?.('[role=dialog]'))
                shut.current(false);
        };
        const onKey = (e) => {
            if (e.key !== 'Escape' || document.querySelector('[aria-modal=true]'))
                return;
            shut.current(false);
            button.current?.focus();
        };
        document.addEventListener('pointerdown', away, true);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', away, true);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);
    return (_jsxs("div", { ref: root, className: "relative", children: [_jsx("button", { ref: button, type: "button", onClick: () => onOpen(!open), "aria-label": "More", title: "More", "aria-expanded": open, className: "flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-black/30 text-stone-300 hover:text-white", children: _jsx(MoreHorizontal, { size: 17 }) }), _jsx("div", { className: "absolute right-0 top-full z-40 mt-2 w-max min-w-[220px] max-w-[min(340px,calc(100vw-24px))] rounded-xl border border-white/10 bg-[#15131b] p-1.5 shadow-xl", style: open ? undefined : { display: 'none' }, children: children })] }));
}
