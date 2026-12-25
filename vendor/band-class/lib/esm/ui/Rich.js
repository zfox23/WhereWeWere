import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — a story on the page: its markup (core/markup.ts) as text, with
 * other members' names as links that show who they are, in a card over them.
 */
import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { blocks, linkNames } from '../core/markup';
import { displayName, eraOf, highlightsOf } from './format';
import { AMBER } from './theme';
import { track } from './track';
const DOTTED = 'cursor-pointer underline decoration-dotted decoration-1 underline-offset-[3px] focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-300';
/** Words with a card over them, by hover, focus or a first tap. */
function Card({ children, card, to, onGo }) {
    const [at, setAt] = useState(null);
    const id = useId();
    const tapped = useRef(false);
    const show = (el) => {
        const r = el.getClientRects()[0] ?? el.getBoundingClientRect();
        const w = Math.min(280, window.innerWidth - 16);
        setAt({ left: Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)), top: r.top < 170 ? r.bottom + 6 : r.top - 6, below: r.top < 170 });
    };
    const on = {
        onPointerEnter: (e) => e.pointerType !== 'touch' && show(e.currentTarget),
        onPointerLeave: (e) => e.pointerType !== 'touch' && setAt(null),
        onPointerDown: (e) => {
            tapped.current = e.pointerType === 'touch' && !at;
        },
        onFocus: (e) => show(e.currentTarget),
        onBlur: () => setAt(null),
        onKeyDown: (e) => e.key === 'Escape' && setAt(null),
        'aria-describedby': at ? id : undefined,
        className: DOTTED,
        style: { textDecorationColor: AMBER },
    };
    return (_jsxs(_Fragment, { children: [to ? (_jsx(Link, { to: to, relative: "path", ...on, onClick: (e) => {
                    // A finger's first tap shows who they are; the next goes to them.
                    if (tapped.current)
                        e.preventDefault();
                    else
                        onGo?.();
                    tapped.current = false;
                }, children: children })) : (_jsx("span", { tabIndex: 0, ...on, children: children })), at && (_jsx("span", { role: "tooltip", id: id, className: "pointer-events-none fixed z-50 block rounded-lg border border-white/15 bg-[#15131b] px-3 py-2 text-left font-sans text-xs not-italic leading-snug text-stone-200 shadow-xl", style: { left: at.left, top: at.top, width: 'min(280px, calc(100vw - 16px))', transform: at.below ? undefined : 'translateY(-100%)', fontWeight: 400 }, children: card }))] }));
}
/** `up`: the way from this page to the members' own. */
function Pieces({ of, members, up = '../' }) {
    return (_jsx(_Fragment, { children: of.map((x, i) => {
            if (x.kind === 'text')
                return x.text;
            if ('children' in x && x.kind === 'i')
                return _jsx("em", { children: _jsx(Pieces, { of: x.children, members: members, up: up }) }, i);
            if ('children' in x)
                return _jsx("strong", { className: "font-semibold text-stone-50", children: _jsx(Pieces, { of: x.children, members: members, up: up }) }, i);
            if (x.kind === 'tip')
                return _jsx(Card, { card: x.tip, children: x.text }, i);
            const m = members.find((y) => y.id === x.id);
            // Not in what's shown here (a link can leave people out): just the words.
            if (!m)
                return x.text;
            return (_jsx(Card, { to: `${up}${m.id}`, onGo: () => track('Student opened', { student: displayName(m, 0), from: up ? 'a story' : 'their universe' }), card: m.character.blurb || (_jsxs(_Fragment, { children: [_jsx("span", { className: "block font-semibold text-stone-50", children: displayName(m, 0) }), _jsx("span", { className: "block text-stone-400", children: [m.character.title, eraOf(m)].filter(Boolean).join(' · ') }), highlightsOf(m)[0] && _jsx("span", { className: "mt-1 block", children: highlightsOf(m)[0] })] })), children: x.text }, i));
        }) }));
}
/** `self`: whose page it is, so they aren't linked to themselves. */
export function Rich({ text, members, self, className, style }) {
    const others = members.filter((m) => m.id !== self && m.character.name).map((m) => ({ id: m.id, name: m.character.name }));
    return (_jsx("div", { className: className, style: style, children: blocks(linkNames(text, others)).map((b, i) => b.kind === 'p' ? (_jsx("p", { className: "mb-2 last:mb-0 whitespace-pre-line", children: _jsx(Pieces, { of: b.children, members: members }) }, i)) : (_jsx("ul", { className: "mb-2 list-disc space-y-1 pl-4 last:mb-0", children: b.items.map((it, k) => (_jsx("li", { children: _jsx(Pieces, { of: it, members: members }) }, k))) }, i))) }));
}
/** The same in the middle of a line. */
export const RichLine = ({ text, members, self, up }) => {
    const [b] = blocks(linkNames(text, members.filter((m) => m.id !== self && m.character.name).map((m) => ({ id: m.id, name: m.character.name }))));
    return b?.kind === 'p' ? _jsx(Pieces, { of: b.children, members: members, up: up }) : _jsx(_Fragment, { children: text });
};
