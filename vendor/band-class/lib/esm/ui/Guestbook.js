import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — the guestbook: short notes visitors leave on a student's page
 * or the chalkboard. The class's owner can take any of them down; a visitor,
 * their own.
 */
import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { MAX_NOTE } from '../core';
import { bandApi } from './api';
import { isExported } from './host';
import { InlineConfirm } from './InlineConfirm';
import { HAND } from './theme';
export function useGuestbook(view, source) {
    const [notes, setNotes] = useState([]);
    const own = view?.access === 'owner';
    const ownerId = isExported() || source.kind === 'link' ? null : source.kind === 'visit' ? source.personId : (view?.owner?.id ?? null);
    useEffect(() => {
        if (!ownerId)
            return;
        let alive = true;
        bandApi.notes(ownerId).then((list) => alive && setNotes(list), () => { });
        return () => {
            alive = false;
        };
    }, [ownerId]);
    const leave = useCallback(async (text, memberId) => setNotes(await bandApi.leaveNote(ownerId, text, memberId)), [ownerId]);
    const remove = useCallback(async (id) => setNotes(await bandApi.removeNote(ownerId, id)), [ownerId]);
    // One's own book opens once somebody has signed it.
    return { open: !!ownerId && (!own || notes.length > 0), own, notes, leave, remove };
}
const when = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export function Guestbook({ book, memberId, title, placeholder }) {
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [removing, setRemoving] = useState(null);
    const notes = book.notes.filter((n) => n.member_id === memberId);
    if (!book.open || (book.own && notes.length === 0))
        return null;
    const attempt = async (work) => {
        setBusy(true);
        setError(null);
        try {
            await work();
        }
        catch (e) {
            setError(e.message);
        }
        setBusy(false);
    };
    return (_jsxs("section", { className: "space-y-2", "aria-label": title, children: [_jsx("h2", { className: "text-[11px] uppercase tracking-[0.2em] text-stone-500", children: title }), _jsx("ul", { className: "space-y-2", children: notes.map((n) => (_jsxs("li", { className: "rounded border border-white/10 bg-black/20 px-3 py-2", children: [_jsx("p", { className: "whitespace-pre-line break-words text-lg leading-snug text-stone-100", style: { fontFamily: HAND }, children: n.text }), _jsxs("div", { className: "flex items-center gap-2 text-[11px] text-stone-500", children: [_jsxs("span", { children: [n.author.name, " \u00B7 ", when(n.at)] }), n.removable &&
                                    (removing === n.id ? (_jsx(InlineConfirm, { message: "Take this note down?", confirmLabel: "Take down", onConfirm: () => {
                                            setRemoving(null);
                                            void attempt(() => book.remove(n.id));
                                        }, onCancel: () => setRemoving(null) })) : (_jsx("button", { type: "button", onClick: () => setRemoving(n.id), "aria-label": `Take down ${n.author.name}’s note`, className: "hover:text-red-200", children: _jsx(Trash2, { size: 12 }) })))] })] }, n.id))) }), !book.own && (_jsxs("form", { className: "space-y-2", onSubmit: (e) => {
                    e.preventDefault();
                    void attempt(async () => {
                        await book.leave(text, memberId);
                        setText('');
                    });
                }, children: [_jsx("textarea", { value: text, onChange: (e) => setText(e.target.value), maxLength: MAX_NOTE, rows: 2, placeholder: placeholder, "aria-label": placeholder, className: "w-full resize-none rounded border border-white/10 bg-black/30 px-2 py-1 text-lg leading-snug text-stone-100 focus:border-amber-300/60 focus:outline-none", style: { fontFamily: HAND } }), _jsx("button", { type: "submit", disabled: busy || !text.trim(), className: "rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white disabled:opacity-50", children: "Leave the note" })] })), error && _jsx("p", { className: "text-xs text-red-300", children: error })] }));
}
