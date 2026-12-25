import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Band Class — what opens beside the Search Constellation: one star, the list of groups, and how to have it drawn. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, ExternalLink, Loader2, MapPin, Pencil, Sparkles, Trash2, X } from 'lucide-react';
import { CLOUDS, GROUP_NAME } from '../../core';
import { InlineConfirm } from '../InlineConfirm';
import { INPUT, MAIN_BUTTON } from '../Plain';
import { bandHost } from '../host';
import { AMBER, STORY } from '../theme';
import { skyApi } from './api';
export function Panel({ label, onClose, children }) {
    return (_jsxs("aside", { "aria-label": label, className: "absolute inset-x-0 bottom-0 z-30 flex max-h-[62%] flex-col rounded-t-2xl border-t border-white/10 bg-[#0f1118]/90 text-sm text-stone-200 backdrop-blur-md sm:inset-x-auto sm:right-0 sm:top-0 sm:max-h-none sm:w-[360px] sm:rounded-none sm:border-l sm:border-t-0", onPointerDown: (e) => e.stopPropagation(), children: [_jsx("button", { type: "button", onClick: onClose, "aria-label": "Close", className: "absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20", children: _jsx(X, { size: 15 }) }), _jsx("div", { className: "space-y-4 overflow-y-auto p-5", children: children })] }));
}
const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
/** 2019-04-12 as "Friday, April 12, 2019". */
const longDay = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
const shortDay = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
const siteOf = (url) => {
    try {
        return new URL(url).hostname.replace(/^www\./, '');
    }
    catch {
        return url.slice(0, 40);
    }
};
const web = (url) => !!url && /^https?:\/\//i.test(url);
const Small = ({ children }) => _jsx("h3", { className: "text-[10px] uppercase tracking-[0.2em] text-stone-400", children: children });
export function StarPanel({ told, id, text, groups, onClose, onOther, onGroup, onDeleted }) {
    const [star, setStar] = useState(null);
    const [error, setError] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [withPages, setWithPages] = useState(false);
    useEffect(() => {
        let here = true;
        setStar(null);
        setError(null);
        setDeleting(false);
        setWithPages(false);
        (told ? Promise.resolve(told(id)) : skyApi.star(id)).then((s) => here && setStar(s), (e) => here && setError(e.message));
        return () => {
            here = false;
        };
    }, [id, told]);
    const { links } = bandHost();
    const group = star?.group ? groups.find((g) => g.id === star.group) : null;
    const steps = star ? star.steps.length : 0;
    return (_jsxs(Panel, { label: "A star", onClose: onClose, children: [_jsxs("div", { className: "space-y-1 pr-10", children: [group && (_jsxs("button", { type: "button", onClick: () => onGroup(group.id), className: "flex items-center gap-1.5 text-xs text-stone-300 hover:text-white", children: [_jsx("span", { className: "h-2.5 w-2.5 rounded-full", style: { background: group.colour } }), " ", group.name] })), star && !group && _jsx("p", { className: "text-xs text-stone-400", children: "Out on its own" }), _jsx("h2", { className: "break-words text-xl leading-snug text-stone-50", style: { fontFamily: STORY }, children: text }), star && (_jsxs("p", { className: "text-xs text-stone-300", children: [longDay(star.day), ", ", star.time] }))] }), error && _jsx("p", { className: "text-xs text-red-300", role: "alert", children: error }), !star && !error && _jsx(Loader2, { size: 16, className: "animate-spin text-stone-400", "aria-label": "Loading" }), star && (_jsxs(_Fragment, { children: [links && !told && (_jsx(Link, { to: links.span.to(star.day, star.day), className: "inline-flex items-center gap-1.5 text-xs underline underline-offset-2", style: { color: AMBER }, children: "Open this day in Home" })), steps > 0 && (_jsxs("section", { className: "space-y-1", children: [_jsx(Small, { children: "On the way to it" }), _jsx("ol", { className: "space-y-0.5 text-xs text-stone-300", children: star.steps.map((s, i) => (_jsxs("li", { className: "flex gap-2", children: [_jsx("span", { className: "shrink-0 text-stone-500", children: clock(s.at) }), _jsx("span", { className: "break-words", children: s.text })] }, i))) })] })), star.places.length > 0 && (_jsxs("section", { className: "space-y-1", children: [_jsx(Small, { children: "Places Google showed" }), _jsx("ul", { className: "space-y-0.5 text-xs text-stone-300", children: star.places.map((p) => (_jsxs("li", { className: "flex items-center gap-1.5", children: [_jsx(MapPin, { size: 12, className: "shrink-0 text-stone-500" }), " ", p] }, p))) })] })), star.pages.length > 0 && (_jsxs("section", { className: "space-y-1", children: [_jsx(Small, { children: "Opened soon after" }), _jsx("ul", { className: "space-y-1.5 text-xs", children: star.pages.map((p, i) => (_jsx("li", { children: web(p.url) ? (_jsxs("a", { href: p.url, target: "_blank", rel: "noopener noreferrer", className: "group flex items-start gap-1.5 text-stone-200 hover:text-white", children: [_jsx(ExternalLink, { size: 12, className: "mt-0.5 shrink-0 text-stone-500" }), _jsxs("span", { className: "min-w-0 break-words", children: [p.title ?? siteOf(p.url), " ", _jsxs("span", { className: "text-stone-500", children: [p.title && siteOf(p.url), p.ad && ' · an ad'] })] })] })) : (_jsx("span", { className: "text-stone-300", children: p.title })) }, i))) })] })), star.others_total > 0 && (_jsxs("section", { className: "space-y-1", children: [_jsx(Small, { children: "Also searched for" }), _jsxs("div", { className: "flex flex-wrap gap-1.5 text-xs", children: [star.others.map((o) => (_jsx("button", { type: "button", onClick: () => onOther(o.id), className: "rounded-full border border-white/15 px-2 py-0.5 text-stone-300 hover:border-amber-300/60 hover:text-white", children: shortDay(o.day) }, o.id))), star.others_total > star.others.length && _jsxs("span", { className: "py-0.5 text-stone-500", children: ["and ", star.others_total - star.others.length, " more"] })] })] })), !told && _jsx("footer", { className: "border-t border-white/10 pt-3", children: deleting ? (_jsxs("div", { className: "space-y-2", children: [star.pages.length > 0 && (_jsxs("label", { className: "flex items-center gap-2 text-xs text-stone-300", children: [_jsx("input", { type: "checkbox", checked: withPages, onChange: (e) => setWithPages(e.target.checked), className: "accent-amber-300" }), "And the ", star.pages.length === 1 ? 'page' : `${star.pages.length} pages`, " opened soon after"] })), _jsx(InlineConfirm, { message: steps ? `Delete this search and the ${steps === 1 ? 'one' : steps} on the way to it, for good?` : 'Delete this search for good?', confirmLabel: "Delete", onCancel: () => setDeleting(false), onConfirm: () => skyApi.deleteStar(id, withPages).then(onDeleted, (e) => setError(e.message)) })] })) : (_jsxs("button", { type: "button", onClick: () => setDeleting(true), className: "flex items-center gap-1.5 text-xs text-stone-400 hover:text-red-300", children: [_jsx(Trash2, { size: 13 }), " Delete this search"] })) })] }))] }));
}
function GroupRow({ group, size, onGo, onPatch }) {
    const [open, setOpen] = useState(false);
    const [name, setName] = useState(group.name);
    useEffect(() => setName(group.name), [group.name]);
    const save = () => {
        const next = name.trim();
        if (next && next !== group.name)
            onPatch?.({ name: next });
        else
            setName(group.name);
    };
    return (_jsxs("li", { className: group.hidden ? 'opacity-55' : '', children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsxs("button", { type: "button", onClick: onGo, disabled: group.hidden, className: "flex min-w-0 flex-1 items-center gap-2 rounded py-1.5 text-left hover:text-white", children: [_jsx("span", { className: "h-3 w-3 shrink-0 rounded-full", style: { background: group.colour } }), _jsx("span", { className: "truncate", children: group.name }), _jsx("span", { className: "ml-auto shrink-0 text-xs text-stone-500", children: group.hidden ? 'hidden' : size.toLocaleString('en-US') })] }), onPatch && _jsxs(_Fragment, { children: [_jsx("button", { type: "button", onClick: () => setOpen(!open), "aria-expanded": open, "aria-label": `Change ${group.name}`, className: "flex h-7 w-7 items-center justify-center rounded-full text-stone-400 hover:bg-white/10 hover:text-white", children: _jsx(Pencil, { size: 13 }) }), _jsx("button", { type: "button", onClick: () => onPatch({ hidden: !group.hidden }), "aria-label": group.hidden ? `Show ${group.name}` : `Hide ${group.name}`, title: group.hidden ? 'Show it in the sky' : 'Leave it out of the sky', className: "flex h-7 w-7 items-center justify-center rounded-full text-stone-400 hover:bg-white/10 hover:text-white", children: group.hidden ? _jsx(EyeOff, { size: 14 }) : _jsx(Eye, { size: 14 }) })] })] }), !onPatch && group.about && _jsx("p", { className: "-mt-1 pb-2 pl-5 text-xs text-stone-400", children: group.about }), open && onPatch && (_jsxs("div", { className: "space-y-2 pb-3 pl-5", children: [group.about && _jsx("p", { className: "text-xs leading-relaxed text-stone-400", children: group.about }), _jsx("input", { "aria-label": `Name of ${group.name}`, className: INPUT, value: name, maxLength: GROUP_NAME, onChange: (e) => setName(e.target.value), onBlur: save, onKeyDown: (e) => e.key === 'Enter' && e.currentTarget.blur() }), _jsx("div", { className: "flex flex-wrap gap-1.5", role: "group", "aria-label": `Colour of ${group.name}`, children: CLOUDS.map((c) => (_jsx("button", { type: "button", onClick: () => onPatch({ colour: c }), "aria-label": c, "aria-pressed": c === group.colour, className: `h-5 w-5 rounded-full border-2 ${c === group.colour ? 'border-white' : 'border-transparent hover:border-white/50'}`, style: { background: c } }, c))) })] }))] }));
}
export function GroupsPanel({ view, sizes, busy, onClose, onGo, onPatch, onRedraw }) {
    const [asking, setAsking] = useState(false);
    return (_jsxs(Panel, { label: "The constellations", onClose: onClose, children: [_jsx("h2", { className: "pr-10 text-base font-semibold text-stone-50", children: "Constellations" }), _jsx("ul", { className: "divide-y divide-white/5", children: view.sky.groups.map((g) => (_jsx(GroupRow, { group: g, size: sizes.get(g.id) ?? 0, onGo: () => onGo(g.id), onPatch: onPatch && ((p) => onPatch(g.id, p)) }, g.id))) }), onRedraw && _jsxs("footer", { className: "space-y-2 border-t border-white/10 pt-3", children: [_jsx("p", { className: "text-xs leading-relaxed text-stone-400", children: "Redrawing sorts everything into new groups, with new names. What you\u2019ve changed here goes." }), _jsx(Makers, { makers: view.makers }), asking ? (_jsx(InlineConfirm, { message: "Start the whole sky over?", confirmLabel: "Redraw it", onCancel: () => setAsking(false), onConfirm: () => {
                            setAsking(false);
                            onRedraw();
                        } })) : (_jsx("button", { type: "button", onClick: () => setAsking(true), disabled: busy, className: "text-xs text-stone-300 underline underline-offset-2 hover:text-white disabled:opacity-50", children: "Redraw the sky" }))] })] }));
}
/** Who would read the searches: said before any of them are sent. */
export function Makers({ makers }) {
    const { setUp } = bandHost();
    const line = (what, m, how, to) => (_jsxs("li", { children: [_jsx("span", { className: "text-stone-400", children: what }), ' ', m ? (_jsxs(_Fragment, { children: [_jsx("b", { className: "font-semibold text-stone-100", children: m.name }), " at ", m.where, m.cloud && _jsx("span", { className: "text-amber-200", children: " (a cloud service: what it\u2019s sent leaves your network)" })] })) : to ? (_jsxs(Link, { to: to, className: "underline", style: { color: AMBER }, children: ["Set up ", how] })) : (`needs ${how}`)] }));
    return (_jsxs("ul", { className: "space-y-1 text-xs leading-relaxed text-stone-300", children: [line('Every search is read by', makers.embeddings, 'an embedding model', setUp.embeddings), line('Examples of them are grouped and named by', makers.llm, 'an LLM', setUp.llm)] }));
}
export function FirstTime({ view, busy, onDraw }) {
    const ready = !!view.makers.embeddings && !!view.makers.llm;
    return (_jsxs("section", { className: "absolute left-1/2 top-[14%] z-20 w-[min(92%,460px)] -translate-x-1/2 space-y-3 rounded-2xl border border-white/10 bg-[#0f1118]/85 p-5 text-stone-200 backdrop-blur-md", "aria-label": "Your sky hasn\u2019t been drawn yet", children: [_jsxs("h2", { className: "text-lg text-stone-50", style: { fontFamily: STORY }, children: ["There are ", view.total.toLocaleString('en-US'), " stars waiting"] }), _jsx("p", { className: "text-xs leading-relaxed text-stone-300", children: "One for each thing you\u2019ve searched for. To find what belongs together, your searches are read by two models you\u2019ve set up. Nobody else is ever shown them: visits, links and exports have a made-up sky in place of yours." }), _jsx(Makers, { makers: view.makers }), _jsxs("button", { type: "button", onClick: onDraw, disabled: !ready || busy, className: MAIN_BUTTON, children: [_jsx(Sparkles, { size: 14 }), " Draw my sky"] })] }));
}
/** What this place is, over a sky that's made up. `own`: they could have one of their own here. */
export function AboutDemo({ own, onClose }) {
    const { setUp } = bandHost();
    const to = (where, words) => where ? (_jsx(Link, { to: where, className: "underline underline-offset-2", style: { color: AMBER }, children: words })) : (words);
    return (_jsxs("section", { "aria-label": "About the Search Constellation", className: "absolute inset-x-3 bottom-32 z-20 max-h-[52%] space-y-3 overflow-y-auto rounded-2xl border border-white/10 bg-[#0f1118]/90 p-4 text-stone-200 backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:right-5 sm:top-20 sm:max-h-[calc(100%-13rem)] sm:w-[340px] sm:p-5", onPointerDown: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-start justify-between gap-3", children: [_jsx("h2", { className: "text-lg leading-snug text-stone-50", style: { fontFamily: STORY }, children: "Every star is something someone once searched for" }), _jsx("button", { type: "button", onClick: onClose, "aria-label": "Close", className: "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20", children: _jsx(X, { size: 15 }) })] }), _jsx("p", { className: "rounded-lg bg-amber-300/10 px-3 py-2 text-xs leading-relaxed text-amber-100", children: "This one\u2019s an example: every search in it is made up. A real one is only ever shown to the person who did the searching." }), _jsxs("div", { className: "space-y-2 text-xs leading-relaxed text-stone-300", children: [_jsx("p", { children: "It\u2019s drawn from years of Google searches. A model reads them and puts the ones that mean much the same close together, and a language model gives each cluster a name. What fits nowhere is scattered in between." }), _jsxs("p", { children: [_jsx("b", { className: "font-semibold text-stone-100", children: "Tap a star" }), " to see what was asked, and when. ", _jsx("b", { className: "font-semibold text-stone-100", children: "Zoom in" }), " to read more of them. ", _jsx("b", { className: "font-semibold text-stone-100", children: "Drag the strip" }), " along the bottom to light up only some of the years, or press play and watch them go by."] })] }), own && (_jsxs("div", { className: "space-y-1.5 border-t border-white/10 pt-3 text-xs leading-relaxed text-stone-300", children: [_jsx("h3", { className: "text-sm font-semibold text-stone-100", children: "To have one of your own" }), _jsxs("ol", { className: "list-decimal space-y-1 pl-4", children: [_jsxs("li", { children: ["Ask Google Takeout for My Activity \u203A Search, and ", to(setUp.searches, 'bring it in'), "."] }), _jsxs("li", { children: ["Set up ", to(setUp.embeddings, 'an embedding model'), " to read them, and ", to(setUp.llm, 'an LLM'), " to name the groups."] }), _jsx("li", { children: "Come back here to have it drawn." })] })] }))] }));
}
