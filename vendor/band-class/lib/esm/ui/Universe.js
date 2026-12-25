import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — the universe the stories happen in, for whoever's class it is:
 * how it works, its places and who's found there, and what passes from story
 * to story. What a place really stands for, and what each student hides or is
 * about to do, stay out of it.
 */
import { Link } from 'react-router-dom';
import { displayName } from './format';
import { RichLine } from './Rich';
import { STORY } from './theme';
import { track } from './track';
/** Whether there's a universe to read about (only its owner is sent one, and an exported copy has what's shown here). */
export const hasUniverse = (view) => !!view.state.lore && Object.values(view.state.lore.members).some((m) => m.role);
const opened = (m) => () => track('Student opened', { student: displayName(m, 0), from: 'their universe' });
const HEAD = 'text-[11px] uppercase tracking-[0.25em] text-stone-500';
export function Universe({ view }) {
    const { lore } = view.state;
    if (!lore || !hasUniverse(view))
        return null;
    const { members } = view;
    const found = (ids) => members.filter((m) => ids.includes(m.id));
    const cast = members.filter((m) => lore.members[m.id]?.role);
    return (_jsxs("section", { className: "space-y-5", "aria-labelledby": "band-universe", children: [_jsxs("div", { className: "space-y-2", children: [_jsx("h2", { id: "band-universe", className: HEAD, children: "Their universe" }), _jsx("p", { className: "max-w-3xl whitespace-pre-line text-base leading-relaxed text-stone-200", style: { fontFamily: STORY }, children: lore.premise })] }), lore.places.length > 0 && (_jsxs("div", { className: "space-y-2", children: [_jsx("h3", { className: HEAD, children: "Places" }), _jsx("ul", { className: "grid gap-3 sm:grid-cols-2 lg:grid-cols-3", children: lore.places.map((p, i) => (_jsxs("li", { className: "rounded border border-white/10 bg-black/20 px-3 py-2", children: [_jsx("h4", { className: "font-semibold text-stone-100", children: p.guise }), _jsx("p", { className: "mt-1 text-sm leading-snug text-stone-300", style: { fontFamily: STORY }, children: _jsx(RichLine, { text: p.about, members: members, up: "" }) }), found(p.members).length > 0 && (_jsx("p", { className: "mt-2 flex flex-wrap gap-x-2 gap-y-1 text-xs text-stone-500", children: found(p.members).map((m) => (_jsx(Link, { to: m.id, onClick: opened(m), className: "underline decoration-dotted underline-offset-2 hover:text-stone-200", children: displayName(m, 0) }, m.id))) }))] }, i))) })] })), lore.threads.length > 0 && (_jsxs("div", { className: "space-y-2", children: [_jsx("h3", { className: HEAD, children: "What passes between them" }), _jsx("ul", { className: "max-w-3xl list-disc space-y-1 pl-4 text-sm leading-snug text-stone-300", style: { fontFamily: STORY }, children: lore.threads.map((t, i) => (_jsx("li", { children: _jsx(RichLine, { text: t, members: members, up: "" }) }, i))) })] })), _jsxs("div", { className: "space-y-2", children: [_jsx("h3", { className: HEAD, children: "Who\u2019s who" }), _jsx("ul", { className: "grid gap-x-6 gap-y-2 text-sm leading-snug text-stone-300 sm:grid-cols-2", children: cast.map((m) => (_jsxs("li", { children: [_jsx(Link, { to: m.id, onClick: opened(m), className: "font-semibold text-stone-100 hover:underline", children: displayName(m, 0) }), _jsx("span", { className: "block", style: { fontFamily: STORY }, children: lore.members[m.id].role })] }, m.id))) })] })] }));
}
