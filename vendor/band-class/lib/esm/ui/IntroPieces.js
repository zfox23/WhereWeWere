import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — what an introduction looks like: somebody leaning in from the
 * edge with a few words, and the owner's notes, folded and unfolded. Used
 * where newcomers see them (Introduction.tsx) and where they're written
 * (IntroWriter.tsx).
 */
import { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { MUSIC_SERVICES, contactLink } from '../core/intro';
import { FIG_X, FIG_Y, STILL, figureFrame } from './art/figure';
import { firstName } from './format';
import { Taped } from './Margin';
import { fallbackPalette } from './palette';
import { AMBER, HAND, STORY } from './theme';
import { track } from './track';
export const LETS_TALK = 'Let’s talk.';
export const signature = (owner) => owner?.trim().split(/\s+/)[0] ?? '';
const UNDER_TOP = 'calc(var(--toy-top, 0px) + 60px)';
const bubbleAt = ({ page, wide, up }) => (up || (page === 'student' && !wide) ? { left: 0, top: UNDER_TOP } : { left: 0, bottom: page === 'student' ? 92 : 56 });
const foldedAt = ({ page, wide, right = 0 }) => page === 'student' && !wide ? { right: 10, top: UNDER_TOP } : { right: right + 14, bottom: page === 'camp' ? 76 : page === 'class' ? 56 : 24 };
const W = 60;
const H = 84;
/** Someone, small and still. */
export function Portrait({ m, palette, scale = 1 }) {
    const ref = useRef(null);
    const pal = palette ?? fallbackPalette(m.id);
    useEffect(() => {
        const ctx = ref.current?.getContext('2d');
        if (!ctx)
            return;
        const px = figureFrame(m.character, pal, STILL);
        ctx.clearRect(0, 0, W, H);
        ctx.putImageData(new ImageData(px.data, px.w, px.h), W / 2 - FIG_X, H - 2 - FIG_Y);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [m.character, palette]);
    return _jsx("canvas", { ref: ref, width: W, height: H, "aria-hidden": true, style: { width: W * scale, height: H * scale, imageRendering: 'pixelated' } });
}
/** On its way in, then in: for a transition. */
function useArrival() {
    const [here, setHere] = useState(false);
    useEffect(() => {
        const t = setTimeout(() => setHere(true), 30);
        return () => clearTimeout(t);
    }, []);
    return here;
}
const GLIDE = 'transition duration-500 ease-out motion-reduce:transition-none';
/** Somebody says something, leaning in from the left (`present`: they're in the picture already). Only the bubble itself takes a touch. */
export function Bubble({ who, palette, present, text, spot, onTap, tapLabel, onHold, found }) {
    const here = useArrival();
    const name = who.character.name ? firstName(who.character.name) : '';
    const words = (_jsxs(_Fragment, { children: [(name || found) && (_jsxs("span", { className: "flex items-start justify-between gap-3 text-[11px] leading-snug text-[#7a5a1c]", children: [_jsxs("span", { children: [_jsx("span", { className: "font-semibold", children: name || 'They' }), found && ` ${found.how}`] }), found && onTap && _jsx(X, { size: 13, "aria-hidden": true, className: "mt-px shrink-0 opacity-60" })] })), found && (_jsx("span", { className: "mb-2.5 mt-3 block", children: _jsx(Taped, { exhibit: found.thing }) })), _jsx("span", { className: "block text-[15px] leading-snug", style: { fontFamily: STORY }, children: text }), tapLabel && (_jsx("span", { className: "mt-1.5 inline-block rounded-full px-3 py-1 text-xs font-semibold text-stone-900", style: { background: AMBER }, children: tapLabel }))] }));
    const box = `pointer-events-auto ${present ? 'max-w-[min(330px,calc(100vw-88px))]' : 'max-w-[min(300px,calc(100vw-150px))]'} rounded-2xl bg-[#fbf3df] px-3.5 py-2.5 text-left text-[#3b3226] shadow-[0_4px_18px_rgba(0,0,0,0.45)] ${present ? 'ml-3' : ''}`;
    return (_jsxs("div", { className: `pointer-events-none fixed z-40 flex items-end ${GLIDE} ${here ? 'translate-x-0 opacity-100' : '-translate-x-10 opacity-0'}`, style: bubbleAt(spot), role: "status", "aria-live": "polite", children: [!present && (_jsx("span", { "aria-hidden": true, className: "-ml-5 -mr-1 block rotate-[9deg]", children: _jsx(Portrait, { m: who, palette: palette }) })), onTap ? (_jsx("button", { type: "button", onClick: onTap, onPointerEnter: () => onHold?.(true), onPointerLeave: () => onHold?.(false), onFocus: () => onHold?.(true), onBlur: () => onHold?.(false), className: `${box} focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300`, children: words })) : (_jsx("div", { className: box, children: words }))] }));
}
/** Notes waiting to be read, or folded up again. `fresh`: not opened yet. */
export function FoldedNotes({ notes, spot, onOpen }) {
    return (_jsx("div", { className: `pointer-events-none fixed flex flex-col items-end gap-2 ${spot.page === 'camp' ? 'z-20' : 'z-30'}`, style: foldedAt(spot), children: notes.map((n, i) => (_jsx(Folded, { ...n, tilt: [-5, 4, -2][i % 3], onOpen: () => onOpen(n.id) }, n.id))) }));
}
function Folded({ label, fresh, tilt, onOpen }) {
    const here = useArrival();
    return (_jsxs("button", { type: "button", onClick: onOpen, "aria-label": label, title: label, className: `pointer-events-auto relative flex h-11 w-14 items-center justify-center rounded-sm text-[#3b3226] shadow-[0_3px_10px_rgba(0,0,0,0.5)] hover:brightness-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${GLIDE} ${here ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'}`, 
        // A sheet folded in three.
        style: { rotate: `${tilt}deg`, background: 'linear-gradient(180deg, #f3e7b9 0 33%, #dfcf98 33% 35%, #f8eec9 35% 66%, #dfcf98 66% 68%, #efe1ae 68%)' }, children: [_jsx("span", { "aria-hidden": true, className: "text-2xl leading-none", style: { fontFamily: HAND }, children: fresh ? '!' : '…' }), fresh && _jsx("span", { "aria-hidden": true, className: "absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-[#1b1822]", style: { background: AMBER } })] }));
}
const SMALL = 'rounded-full border border-[#b9a56a] px-2.5 py-1 text-xs text-[#3b3226] hover:bg-[#e6d79f]';
/** One of the owner's notes, open. It's over the page, not in the way of it. */
export function OpenNote({ label, text, by, spot, onFold, onClose, focus = true, children }) {
    const here = useArrival();
    const box = useRef(null);
    const fold = useRef(onFold);
    fold.current = onFold;
    useEffect(() => {
        if (!fold.current)
            return;
        if (focus)
            box.current?.focus({ preventScroll: true });
        const onKey = (e) => e.key === 'Escape' && fold.current?.();
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const place = spot.up
        ? { left: 12, right: 12, top: UNDER_TOP, maxHeight: '30dvh' }
        : spot.wide
            ? { right: (spot.right ?? 0) + 20, bottom: 28, width: 380, maxHeight: 'calc(100dvh - var(--toy-top, 0px) - 120px)' }
            : { left: 12, right: 12, bottom: 16, maxHeight: '70dvh' };
    return (_jsxs("div", { ref: box, role: "dialog", "aria-label": label, tabIndex: -1, className: `fixed z-40 overflow-y-auto overscroll-contain rounded bg-[#f3e7b9] px-5 pb-4 pt-4 text-[#3b3226] shadow-[0_10px_40px_rgba(0,0,0,0.6)] outline-none ${GLIDE} ${here ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'}`, style: place, children: [_jsx("p", { className: "whitespace-pre-line text-[23px] leading-snug", style: { fontFamily: HAND }, children: text }), by && (_jsxs("p", { className: "mt-2 text-right text-2xl", style: { fontFamily: HAND }, children: ["\u2013 ", by] })), children, onFold && (_jsxs("div", { className: "mt-4 flex flex-wrap justify-end gap-2", children: [_jsx("button", { type: "button", onClick: onFold, className: SMALL, children: "Fold it up" }), _jsxs("button", { type: "button", onClick: onClose, className: `${SMALL} flex items-center gap-1`, title: "It won\u2019t be in the corner any more", children: [_jsx(X, { size: 13 }), " Put it away"] })] }))] }));
}
/** How to get one's own listening history, and the way to talk to whoever's class this is. */
export function OfTheirOwn({ contact }) {
    const [picked, setPicked] = useState(null);
    const service = MUSIC_SERVICES.find((s) => s.id === picked);
    const to = contactLink(contact, service?.name);
    return (_jsxs("div", { className: "mt-3 space-y-3 font-sans text-[13px] leading-snug", children: [_jsxs("div", { children: [_jsx("p", { className: "mb-1.5 font-semibold", children: "Where do you listen to music?" }), _jsx("div", { className: "flex flex-wrap gap-1.5", children: MUSIC_SERVICES.map((s) => (_jsx("button", { type: "button", "aria-pressed": picked === s.id, onClick: () => {
                                if (picked !== s.id)
                                    track('Music service picked', { service: s.name });
                                setPicked(picked === s.id ? null : s.id);
                            }, className: `rounded-full border px-2.5 py-1 text-xs ${picked === s.id ? 'border-[#3b3226] bg-[#3b3226] text-[#f3e7b9]' : 'border-[#b9a56a] hover:bg-[#e6d79f]'}`, children: s.name }, s.id))) })] }), service && (_jsxs("p", { children: [service.how, ' ', service.url && (_jsxs("a", { href: service.url, onClick: () => track('Music service’s page opened', { service: service.name }), target: "_blank", rel: "noopener noreferrer", className: "inline-flex items-center gap-0.5 whitespace-nowrap font-semibold underline underline-offset-2", children: ["Go there ", _jsx(ExternalLink, { size: 11 })] }))] })), to && (_jsx("a", { href: to, onClick: () => track('Let’s talk clicked', { from: 'a note', service: service?.name }), target: "_blank", rel: "noopener noreferrer", className: "inline-block rounded-full bg-[#3b3226] px-4 py-2 text-sm font-semibold text-[#f3e7b9] hover:bg-[#54472f]", children: contact.label || LETS_TALK }))] }));
}
