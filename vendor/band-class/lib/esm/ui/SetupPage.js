import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — how one's own class is put together: what it's called, its
 * eras, guests and juniors, how everyone looks, what the LLM may choose from,
 * and the class as a file. Reached from Settings.
 */
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { bandApi } from './api';
import { JobStatusLine, RestyleButton } from './ClassroomPage';
import { ClassTools } from './ClassTools';
import { EraBar } from './EraBar';
import { GuestForm } from './GuestForm';
import { bandHost } from './host';
import { KitsPanel } from './KitsPanel';
import { Block, PILL, PlainPage } from './Plain';
import { STORY } from './theme';
import { useBandContext } from './useBand';
function TitleFields() {
    const { view, setView } = useBandContext();
    const [title, setTitle] = useState(view?.state.title ?? '');
    const [subtitle, setSubtitle] = useState(view?.state.subtitle ?? '');
    if (!view)
        return null;
    const save = async (body) => {
        const r = await bandApi.setTitle(body);
        setView({ ...view, state: { ...view.state, ...r } });
    };
    const input = 'w-full rounded border border-white/10 bg-black/30 px-2 py-1 text-stone-100 focus:border-amber-300/60 focus:outline-none';
    return (_jsxs("div", { className: "grid gap-2 text-xs sm:grid-cols-2", children: [_jsxs("label", { className: "space-y-1", children: [_jsx("span", { className: "text-stone-400", children: "Room name" }), _jsx("input", { className: input, value: title, placeholder: view.default_title, maxLength: 80, onChange: (e) => setTitle(e.target.value), onBlur: () => save({ title }) })] }), _jsxs("label", { className: "space-y-1", children: [_jsx("span", { className: "text-stone-400", children: "Under it" }), _jsx("input", { className: input, value: subtitle, placeholder: "The Alter Egos of \u2026", maxLength: 140, onChange: (e) => setSubtitle(e.target.value), onBlur: () => save({ subtitle }) })] })] }));
}
function AddGuest() {
    const { view, setView, draft } = useBandContext();
    const [adding, setAdding] = useState(false);
    if (!view)
        return null;
    if (!adding)
        return (_jsxs("button", { type: "button", onClick: () => setAdding(true), className: PILL, children: [_jsx(UserPlus, { size: 14 }), " Add a guest performer"] }));
    return (_jsxs("section", { className: "space-y-2", "aria-label": "Add a guest performer", children: [_jsxs("p", { className: "text-xs text-stone-500", style: { fontFamily: STORY }, children: ["Pick the songs or artists they stand for, and when. They get a page, a look and a room of their own", view.llm_configured ? ', and the LLM writes them' : '', "."] }), _jsx(GuestForm, { members: view.members, submitLabel: "Add guest", onCancel: () => setAdding(false), onSubmit: async (g) => {
                    const r = await bandApi.addGuest(g);
                    setView(r.view);
                    setAdding(false);
                    if (view.llm_configured)
                        await draft({ ids: [r.id] });
                } })] }));
}
export default function SetupPage() {
    const { view, error, readOnly } = useBandContext();
    if (readOnly)
        return _jsx(Navigate, { to: bandHost().base, replace: true });
    if (!view)
        return _jsx("p", { className: "p-10 text-center text-stone-500", children: error ?? 'Taking the register…' });
    return (_jsxs(PlainPage, { title: "Set up your class", wide: true, children: [_jsx(JobStatusLine, {}), error && _jsx("p", { role: "alert", className: "text-xs text-red-300", children: error }), _jsx(Block, { title: "What it\u2019s called", children: _jsx(TitleFields, {}) }), _jsx(Block, { title: "Who\u2019s in it", about: "Juniors, visitors\u2019 view of your margin notes, and the whole class as a file.", children: _jsx(ClassTools, {}) }), !view.state.cast_only && (_jsx(Block, { title: "Eras", about: "Where one student ends and the next begins.", children: _jsx(EraBar, {}) })), _jsx(Block, { title: "Guest performers", children: _jsx(AddGuest, {}) }), view.llm_configured && view.members.length > 0 && (_jsx(Block, { title: "How they look", children: _jsx(RestyleButton, {}) })), _jsx(Block, { title: "What they\u2019re made from", about: "The rooms, instruments and clothes there are, and which of them the LLM may choose.", children: _jsx(KitsPanel, {}) })] }));
}
