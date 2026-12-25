import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — for the whole class (SetupPage.tsx): who's in it, what visitors
 * may read, juniors, and the class as a file.
 */
import { useRef, useState } from 'react';
import { Baby, Download, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { bandApi } from './api';
import { bandHost } from './host';
import { InlineConfirm } from './InlineConfirm';
import { useBandContext } from './useBand';
const pill = 'flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white disabled:opacity-50';
export function ClassTools() {
    const { view, setView, setEditing } = useBandContext();
    const navigate = useNavigate();
    const input = useRef(null);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [asking, setAsking] = useState(null);
    if (!view)
        return null;
    const { cast, cast_only, open_notes, open_journal } = view.state;
    const run = async (work) => {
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
    const open = (file, replace) => run(async () => {
        try {
            setView(await bandApi.openFile(file, replace));
            setAsking(null);
        }
        catch (e) {
            if (e.status === 409 && !replace)
                setAsking({ file, message: e.message });
            else
                throw e;
        }
    });
    const save = () => run(async () => {
        const file = await bandApi.file();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
        a.download = `${file.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'band-class'}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    });
    return (_jsxs("section", { className: "space-y-3 text-xs text-stone-300", "aria-label": "The class", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsxs("button", { type: "button", disabled: busy, className: pill, onClick: () => run(async () => {
                            const r = await bandApi.addJunior('');
                            setView(r.view);
                            setEditing(true);
                            navigate(`${bandHost().base}/${r.id}`);
                        }), children: [_jsx(Baby, { size: 14 }), " Add a junior member"] }), _jsxs("button", { type: "button", disabled: busy || !view.members.length, className: pill, onClick: save, children: [_jsx(Download, { size: 14 }), " Save the class as a file"] }), _jsxs("button", { type: "button", disabled: busy, className: pill, onClick: () => input.current?.click(), children: [_jsx(Upload, { size: 14 }), " Open a class file"] }), _jsx("input", { ref: input, type: "file", accept: "application/json,.json", "aria-label": "Class file", className: "hidden", onChange: (e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f)
                                run(async () => {
                                    let file;
                                    try {
                                        file = JSON.parse(await f.text());
                                    }
                                    catch {
                                        throw new Error('That isn’t a Band Class file.');
                                    }
                                    await open(file, false);
                                });
                        } })] }), asking && _jsx(InlineConfirm, { message: `${asking.message} Go ahead?`, confirmLabel: "Replace them", onConfirm: () => open(asking.file, true), onCancel: () => setAsking(null) }), error && _jsx("p", { className: "text-red-300", children: error }), cast.length > 0 && (_jsxs("label", { className: "flex items-start gap-2", children: [_jsx("input", { type: "checkbox", checked: !cast_only, onChange: (e) => run(async () => { await bandApi.setTitle({ cast_only: !e.target.checked }); setView(await bandApi.get()); }) }), _jsxs("span", { children: ["Also seat the eras found in the listening history, beside the ", cast.length, " put in by hand."] })] })), _jsxs("label", { className: "flex items-start gap-2", children: [_jsx("input", { type: "checkbox", checked: open_notes, onChange: (e) => run(async () => { const r = await bandApi.setTitle({ open_notes: e.target.checked }); setView({ ...view, state: { ...view.state, ...r } }); }) }), _jsx("span", { children: "Classroom visitors may read the margin notes and the data behind each student. (Never through an open link.)" })] }), _jsxs("label", { className: "flex items-start gap-2", children: [_jsx("input", { type: "checkbox", checked: open_journal, onChange: (e) => run(async () => { const r = await bandApi.setTitle({ open_journal: e.target.checked }); setView({ ...view, state: { ...view.state, ...r } }); }) }), _jsx("span", { children: "Classroom visitors may read what your students have said to each other, and it goes into exports. (Never through an open link, and never what other people\u2019s characters said.)" })] })] }));
}
