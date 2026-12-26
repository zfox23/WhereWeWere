import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Camp — what the characters make of each other (core/opinions.ts): on a
 * character's card, what they and whoever one's walking think of each other;
 * and "Who's who", by whoever's looking, or by whoever's looked at. Under
 * each is when they last thought about it, and what they thought before.
 */
import { useState } from 'react';
import { ChevronDown, Trash2 } from 'lucide-react';
import { campApi } from './api';
import { firstName, shortSpan } from './format';
import { InlineConfirm } from './InlineConfirm';
import { Face } from './Journal';
import { MAIN_BUTTON, PILL } from './Plain';
import { STORY } from './theme';
const SMALL = 'text-[11px] text-stone-500';
const nameOf = (c) => (c.name ? firstName(c.name) : 'No name yet');
const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
/** What it says, whichever version. */
function Words({ o, of }) {
    return (_jsxs("div", { className: "space-y-1.5", children: [_jsx("p", { className: "text-[14px] leading-relaxed text-stone-200", style: { fontFamily: STORY }, children: o.think }), o.likes.length > 0 && (_jsxs("p", { className: "leading-relaxed text-stone-300", children: [_jsx("span", { className: "text-stone-500", children: "Likes, they\u2019d guess: " }), o.likes.join('; ')] })), o.dislikes.length > 0 && (_jsxs("p", { className: "leading-relaxed text-stone-300", children: [_jsx("span", { className: "text-stone-500", children: "Can\u2019t stand, they\u2019d guess: " }), o.dislikes.join('; ')] })), o.answer && (_jsxs("p", { className: "border-l-2 border-amber-300/30 pl-2 text-[13px] leading-relaxed text-stone-300", style: { fontFamily: STORY }, children: [_jsx("span", { className: "font-sans text-[11px] font-semibold text-amber-200", children: of }), " ", o.answer] }))] }));
}
/** One's opinion of another, with what they thought before. */
export function OpinionOf({ camp, o, by, of, heading = true }) {
    const [past, setPast] = useState(null);
    const [removing, setRemoving] = useState(null);
    const [error, setError] = useState(null);
    const [them, other] = [nameOf(by), nameOf(of)];
    // (Looked up for the opinion as it was then: when that changes, there's another before it.)
    const before = past?.of === o.id ? past.list.filter((x) => x.id !== o.id) : null;
    const attempt = async (work) => {
        setError(null);
        try {
            await work();
        }
        catch (e) {
            setError(e.message);
        }
    };
    const look = () => (before ? setPast(null) : void attempt(async () => setPast({ of: o.id, list: await campApi.opinionHistory(camp.id, o.by, o.of) })));
    const line = (x) => `${when(x.at)}, ${x.why === 'talk' ? 'after they talked' : 'when asked'}${x.old ? ', before the redraft' : ''}`;
    const bin = (x) => x.removable && (_jsx("button", { type: "button", onClick: () => setRemoving(x.id), "aria-label": `Take out what ${them} thought of ${other}, ${when(x.at)}`, className: "-my-1 p-1 text-stone-500 hover:text-red-200", children: _jsx(Trash2, { size: 12 }) }));
    const sure = (x) => removing === x.id && (_jsx(InlineConfirm, { message: "Take this out, for everyone?", confirmLabel: "Take it out", onConfirm: () => {
            setRemoving(null);
            void attempt(async () => {
                await campApi.removeOpinion(camp.id, x.id);
                setPast((p) => p && { ...p, list: p.list.filter((y) => y.id !== x.id) });
            });
        }, onCancel: () => setRemoving(null) }));
    return (_jsxs("article", { "aria-label": `${them} on ${other}`, className: "space-y-2 text-xs", children: [heading && (_jsxs("h4", { className: "text-stone-400", children: [_jsx("span", { className: "font-semibold text-stone-100", children: them }), " on ", other] })), _jsx("p", { className: "text-[15px] italic leading-snug text-stone-50", style: { fontFamily: STORY }, children: o.who }), _jsx(Words, { o: o, of: other }), _jsxs("div", { className: "flex flex-wrap items-center gap-x-2", children: [_jsx("p", { className: SMALL, children: line(o) }), bin(o), o.versions > 1 && (_jsx("button", { type: "button", "aria-expanded": !!before, onClick: look, className: "text-[11px] text-amber-200 underline decoration-dotted underline-offset-4", children: before ? 'Put away what they thought before' : `${o.versions - 1} earlier` }))] }), sure(o), error && (_jsx("p", { role: "alert", className: "text-red-300", children: error })), before && (_jsx("ol", { "aria-label": `What ${them} thought of ${other} before`, className: "space-y-4 border-l border-white/10 pl-3", children: before.map((x) => (_jsxs("li", { className: "space-y-1.5 opacity-80", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("p", { className: SMALL, children: line(x) }), bin(x)] }), sure(x), _jsx("p", { className: "text-[14px] italic leading-snug text-stone-100", style: { fontFamily: STORY }, children: x.who }), _jsx(Words, { o: x, of: other })] }, x.id))) }))] }));
}
const find = (all, by, of) => all.opinions.find((o) => o.by === by && o.of === of);
/** On a card: what the two make of each other. */
export function BetweenThem({ camp, opinions, mine, who }) {
    const pairs = [[mine, who], [who, mine]].flatMap(([by, of]) => {
        const o = find(opinions, by.key, of.key);
        return o ? [{ o, by, of }] : [];
    });
    if (!pairs.length)
        return null;
    return (_jsxs("div", { className: "space-y-4 rounded-lg border border-white/10 bg-white/[0.03] p-3", children: [_jsx("h3", { className: "text-[11px] uppercase tracking-[0.2em] text-stone-500", children: "What they make of each other" }), pairs.map((p) => (_jsx(OpinionOf, { camp: camp, ...p }, `${p.by.key}>${p.of.key}`)))] }));
}
const PICK = 'min-w-0 flex-1 rounded border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-stone-100 focus:border-amber-300/60 focus:outline-none';
/** Everybody, as one of them sees them; or one of them, as everybody does. */
export function WhosWho({ camp, cast, opinions, start, onAsked }) {
    const [picked, setPicked] = useState(start);
    const [seen, setSeen] = useState(false);
    const [open, setOpen] = useState(null);
    const [sure, setSure] = useState(false);
    const [error, setError] = useState(null);
    const known = cast.filter((c) => c.card.name);
    const one = known.find((c) => c.card.key === picked) ?? known[0];
    if (!one || known.length < 2)
        return (_jsx("p", { className: "text-sm text-stone-400", style: { fontFamily: STORY }, children: "It takes two characters with names to have an opinion of each other." }));
    const name = nameOf(one.card);
    const { asking, missing, unanswered, calls } = opinions;
    const host = camp.people.find((p) => p.host);
    const ask = async () => {
        setSure(false);
        setError(null);
        try {
            onAsked(await campApi.askOpinions(camp.id));
        }
        catch (e) {
            setError(e.message);
        }
    };
    const none = opinions.opinions.length === 0;
    return (_jsxs("div", { className: "space-y-5 text-xs", children: [none && (_jsx("p", { className: "text-sm leading-relaxed text-stone-400", style: { fontFamily: STORY }, children: "Who is everybody here to everybody else? Ask, and each says what they make of the others and guesses at what they like. The others say how near that is." })), camp.can_talk ? (_jsxs("div", { className: "space-y-2", children: [asking ? (_jsxs("p", { role: "status", className: "text-stone-300", children: ["Asking them: ", asking.done, " of ", asking.total, " done. You needn\u2019t wait here."] })) : sure ? (_jsx(InlineConfirm, { message: `That’s ${calls} request${calls === 1 ? '' : 's'} to ${camp.mine ? 'your' : `${host ? firstName(host.name) : 'the host'}’s`} LLM.`, confirmLabel: "Ask them", onConfirm: () => void ask(), onCancel: () => setSure(false) })) : ((missing > 0 || unanswered > 0) && (_jsx("button", { type: "button", className: none ? MAIN_BUTTON : PILL, onClick: () => setSure(true), children: none ? 'Ask what they make of each other' : missing > 0 ? `Ask about the ${missing} opinion${missing === 1 ? '' : 's'} still missing` : `Ask for the ${unanswered} answer${unanswered === 1 ? '' : 's'} still missing` }))), !none && _jsx("p", { className: "leading-relaxed text-stone-500", children: "When two of them talk, what they think of each other may change." })] })) : (_jsx("p", { className: "text-amber-200", children: camp.mine ? 'Set up an LLM and your camp’s characters can say what they think.' : 'The host hasn’t set up an LLM, so nobody here can find the words yet.' })), (error || opinions.error) && (_jsx("p", { role: "alert", className: "text-red-300", children: error ?? opinions.error })), !none && (_jsxs(_Fragment, { children: [_jsxs("div", { className: "flex gap-2", children: [_jsx("select", { className: PICK, "aria-label": "Who", value: one.card.key, onChange: (e) => setPicked(e.target.value), children: camp.people.map((p) => {
                                    const theirs = known.filter((c) => c.card.person_id === p.id);
                                    return theirs.length ? (_jsx("optgroup", { label: p.id === camp.me ? 'Yours' : `${firstName(p.name)}’s`, children: theirs.map(({ card }) => (_jsxs("option", { value: card.key, children: [card.name, card.from ? ` (${shortSpan(card.from, card.to)})` : ''] }, card.key))) }, p.id)) : null;
                                }) }), _jsxs("select", { className: PICK, "aria-label": "Which way round", value: seen ? 'seen' : 'sees', onChange: (e) => setSeen(e.target.value === 'seen'), children: [_jsxs("option", { value: "sees", children: ["How ", name, " sees them"] }), _jsxs("option", { value: "seen", children: ["How they see ", name] })] })] }), _jsx("ul", { className: "space-y-1", children: known
                            .filter((c) => c !== one)
                            .map((c) => {
                            const [by, of] = seen ? [c.card, one.card] : [one.card, c.card];
                            const o = find(opinions, by.key, of.key);
                            const key = `${by.key}>${of.key}`;
                            const person = camp.people.find((p) => p.id === c.card.person_id);
                            return (_jsxs("li", { className: "border-b border-white/5 pb-2 last:border-0", children: [_jsxs("button", { type: "button", disabled: !o, "aria-expanded": open === key, onClick: () => setOpen(open === key ? null : key), className: "flex w-full items-start gap-3 rounded-lg p-1.5 text-left hover:bg-white/5 disabled:hover:bg-transparent", children: [_jsx(Face, { who: c }), _jsxs("span", { className: "min-w-0 flex-1", children: [_jsx("span", { className: "block truncate text-sm font-semibold text-stone-100", children: nameOf(c.card) }), _jsx("span", { className: `block ${SMALL}`, children: [person && (person.id === camp.me ? 'yours' : `${firstName(person.name)}’s`), c.card.from && shortSpan(c.card.from, c.card.to)].filter(Boolean).join(' · ') }), open !== key && (_jsx("span", { className: `mt-0.5 block text-[13px] leading-snug ${o ? 'text-stone-300' : 'text-stone-500'}`, style: { fontFamily: STORY }, children: o ? o.who : 'Hasn’t been asked.' }))] }), o && _jsx(ChevronDown, { size: 14, "aria-hidden": true, className: `mt-1 shrink-0 text-stone-500 ${open === key ? 'rotate-180' : ''}` })] }), o && open === key && (_jsx("div", { className: "px-1.5 pt-1", children: _jsx(OpinionOf, { camp: camp, o: o, by: by, of: of, heading: false }) }))] }, c.card.key));
                        }) })] }))] }));
}
