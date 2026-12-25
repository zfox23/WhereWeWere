import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — people: who may visit one's classroom, whose one may visit,
 * and the link that shows some of it to anyone.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, DoorOpen, Link2, Trash2 } from 'lucide-react';
import { bandApi } from './api';
import { displayName, shortSpan } from './format';
import { bandHost } from './host';
import { InlineConfirm } from './InlineConfirm';
import { InviteForm } from './InviteForm';
import { Block, MAIN_BUTTON, PILL, PlainPage, Switch } from './Plain';
const ROW = 'flex flex-wrap items-center gap-x-3 gap-y-2 rounded border border-white/10 bg-black/20 px-3 py-2 text-sm';
export default function PeoplePage() {
    const [view, setView] = useState(null);
    const [error, setError] = useState(null);
    const [ending, setEnding] = useState(null);
    useEffect(() => {
        bandApi.people().then(setView, (e) => setError(e.message));
    }, []);
    const attempt = async (work) => {
        setError(null);
        try {
            setView(await work());
        }
        catch (e) {
            setError(e.message);
        }
    };
    const { base } = bandHost();
    const endRow = (i, ask, label) => ending === i.id ? (_jsx(InlineConfirm, { message: ask, confirmLabel: label, onConfirm: () => {
            setEnding(null);
            void attempt(() => bandApi.endInvite(i.id));
        }, onCancel: () => setEnding(null) })) : (_jsx("button", { type: "button", onClick: () => setEnding(i.id), className: "text-xs text-stone-500 underline decoration-stone-700 hover:text-red-200", children: label }));
    return (_jsxs(PlainPage, { title: "People", children: [error && (_jsx("p", { role: "alert", className: "text-sm text-red-300", children: error })), !view ? (!error && _jsx("p", { className: "text-sm text-stone-500", children: "Looking who\u2019s about\u2026" })) : (_jsxs(_Fragment, { children: [_jsxs(Block, { title: "Your classroom", about: "People you invite can look round your classroom, listen, read your students\u2019 stories and leave notes. They can\u2019t change anything, and see your margin notes only if you say so where you set up your class (in Settings). Stories are written from your life, so invite people you\u2019d tell.", children: [_jsx(Switch, { on: view.sharing, onChange: (on) => void attempt(() => bandApi.setSharing(on)), label: "Let the people I\u2019ve invited in" }), _jsx(InviteForm, { onInvite: async (u) => setView(await bandApi.invite(u)) }), !view.sharing && view.given.length > 0 && _jsx("p", { className: "text-xs text-amber-200", children: "Your classroom is closed: nobody below can come in until you switch it on." }), _jsx("ul", { className: "space-y-2", children: view.given.map((i) => (_jsxs("li", { className: ROW, children: [_jsx("span", { className: "text-stone-100", children: i.person.name }), _jsx("span", { className: "flex-1 text-xs text-stone-500", children: i.status === 'accepted' ? (i.open ? 'can visit' : 'can visit once it’s open') : i.status === 'pending' ? 'invited' : 'said no thanks' }), endRow(i, `Stop ${i.person.name} visiting?`, 'Take back')] }, i.id))) })] }), _jsxs(Block, { title: "Classrooms you\u2019re invited to", children: [view.received.length === 0 && _jsxs("p", { className: "text-xs text-stone-500", children: ["None yet. Someone here can invite you by your username, ", view.me.handle, "."] }), _jsx("ul", { className: "space-y-2", children: view.received.map((i) => (_jsxs("li", { className: ROW, children: [_jsx("span", { className: "flex-1 text-stone-100", children: i.person.name }), i.status === 'pending' ? (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: MAIN_BUTTON, onClick: () => void attempt(() => bandApi.answerInvite(i.id, true)), children: "Accept" }), _jsx("button", { type: "button", className: PILL, onClick: () => void attempt(() => bandApi.answerInvite(i.id, false)), children: "No thanks" })] })) : (_jsxs(_Fragment, { children: [i.open ? (_jsxs(Link, { to: `${base}/visit/${encodeURIComponent(i.person.id)}`, className: MAIN_BUTTON, children: [_jsx(DoorOpen, { size: 14 }), " Visit"] })) : (_jsx("span", { className: "text-xs text-stone-500", children: "closed just now" })), !view.given.some((g) => g.person.id === i.person.id) && (_jsx("button", { type: "button", className: PILL, onClick: () => void attempt(() => bandApi.invite(i.person.handle)), children: "Invite them back" })), endRow(i, `Stop visiting ${i.person.name}’s class?`, 'Leave')] }))] }, i.id))) })] }), _jsx(LinkBlock, { view: view, onChange: setView })] }))] }));
}
/** The link anyone can open: which students it shows, and whether their stories. */
function LinkBlock({ view, onChange }) {
    const [klass, setKlass] = useState(null);
    const [chosen, setChosen] = useState(new Set(view.link?.members ?? []));
    const [stories, setStories] = useState(view.link?.stories ?? false);
    const [notes, setNotes] = useState(view.link?.notes ?? false);
    const [open, setOpen] = useState(!!view.link);
    const [error, setError] = useState(null);
    const [copied, setCopied] = useState(false);
    const [dropping, setDropping] = useState(false);
    useEffect(() => {
        if (open && !klass)
            bandApi.get().then(setKlass, (e) => setError(e.message));
    }, [open, klass]);
    const members = klass?.members ?? [];
    const eras = members.filter((m) => m.kind === 'era');
    const saved = view.link && view.link.stories === stories && (view.link.notes ?? false) === notes && view.link.members.length === chosen.size && view.link.members.every((m) => chosen.has(m));
    const address = view.link ? new URL(bandHost().openPage(view.link.token), window.location.href).toString() : '';
    const save = useCallback(async () => {
        setError(null);
        try {
            onChange({ ...view, link: await bandApi.setLink({ members: [...chosen], stories, notes }) });
        }
        catch (e) {
            setError(e.message);
        }
    }, [chosen, stories, notes, view, onChange]);
    return (_jsxs(Block, { title: "A link for anyone", about: "Shows the students you choose to whoever has the link, with their music and rooms; no account needed. Everyone else in your class is only counted (\u201C7 other musicians are here\u201D). The link works wherever this server can be reached: if that\u2019s only your home network, so is the link.", children: [!open ? (_jsxs("button", { type: "button", className: PILL, onClick: () => setOpen(true), children: [_jsx(Link2, { size: 14 }), " Make a link"] })) : !klass ? (!error && _jsx("p", { className: "text-xs text-stone-500", children: "Taking the register\u2026" })) : (_jsxs("div", { className: "space-y-3", children: [_jsxs("fieldset", { className: "space-y-1.5", children: [_jsx("legend", { className: "mb-1.5 text-xs text-stone-400", children: "Who it shows" }), _jsx("div", { className: "grid gap-1.5 sm:grid-cols-2", children: members.map((m) => (_jsxs("label", { className: "flex items-center gap-2 text-sm text-stone-200", children: [_jsx("input", { type: "checkbox", className: "accent-amber-300", checked: chosen.has(m.id), onChange: (e) => {
                                                const next = new Set(chosen);
                                                if (e.target.checked)
                                                    next.add(m.id);
                                                else
                                                    next.delete(m.id);
                                                setChosen(next);
                                            } }), _jsx("span", { className: "truncate", children: displayName(m, Math.max(0, eras.indexOf(m))) }), _jsx("span", { className: "shrink-0 text-[11px] text-stone-500", children: shortSpan(m.from, m.to) })] }, m.id))) })] }), _jsx(Switch, { on: stories, onChange: setStories, label: "Show their stories too" }), stories && _jsx("p", { className: "text-xs text-amber-200", children: "Anyone with the link can read what\u2019s written about these students. Look them over first." }), _jsx(Switch, { on: notes, onChange: setNotes, label: "Show their margin notes too" }), notes && _jsx("p", { className: "text-xs text-amber-200", children: "Anyone with the link can read what you wrote in their margins, with the names and places taped there." }), _jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("button", { type: "button", className: MAIN_BUTTON, disabled: chosen.size === 0 || !!saved, onClick: () => void save(), children: view.link ? (saved ? 'Saved' : 'Save changes') : 'Make the link' }), view.link &&
                                (dropping ? (_jsx(InlineConfirm, { message: "Switch the link off? It stops working for everyone, for good.", confirmLabel: "Switch off", onConfirm: async () => {
                                        setDropping(false);
                                        try {
                                            await bandApi.dropLink();
                                            onChange({ ...view, link: null });
                                        }
                                        catch (e) {
                                            setError(e.message);
                                        }
                                    }, onCancel: () => setDropping(false) })) : (_jsxs("button", { type: "button", className: PILL, onClick: () => setDropping(true), children: [_jsx(Trash2, { size: 14 }), " Switch off"] })))] }), view.link && (_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("input", { readOnly: true, value: address, "aria-label": "The link", onFocus: (e) => e.target.select(), className: "w-full rounded border border-white/10 bg-black/30 px-2 py-1.5 text-xs text-stone-300" }), _jsxs("button", { type: "button", className: `${PILL} shrink-0`, onClick: () => void navigator.clipboard?.writeText(address).then(() => {
                                    setCopied(true);
                                    setTimeout(() => setCopied(false), 2000);
                                }, () => { }), children: [_jsx(Copy, { size: 14 }), " ", copied ? 'Copied' : 'Copy'] })] }))] })), error && (_jsx("p", { role: "alert", className: "text-xs text-red-300", children: error }))] }));
}
