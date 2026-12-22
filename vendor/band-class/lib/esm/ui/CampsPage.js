import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Band Camp — the camps one is at, those one's invited to, and starting another. */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Tent } from 'lucide-react';
import { MAX_CAMP_NAME } from '../core';
import { campApi } from './api';
import { bandHost } from './host';
import { Block, INPUT, MAIN_BUTTON, PILL, PlainPage } from './Plain';
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export default function CampsPage() {
    const navigate = useNavigate();
    const { base } = bandHost();
    const [camps, setCamps] = useState(null);
    const [name, setName] = useState('');
    const [error, setError] = useState(null);
    const load = () => campApi.list().then(setCamps, (e) => setError(e.message));
    useEffect(() => {
        void load();
    }, []);
    const attempt = async (work) => {
        setError(null);
        try {
            await work();
        }
        catch (e) {
            setError(e.message);
        }
    };
    const invited = camps?.filter((c) => c.status === 'invited') ?? [];
    const joined = camps?.filter((c) => c.status === 'joined') ?? [];
    return (_jsxs(PlainPage, { title: "Band Camp", children: [_jsx("p", { className: "text-sm leading-relaxed text-stone-300", children: "A camp by a lake where your characters meet other people\u2019s. They wander, play each other their songs and get talking, whether or not anyone\u2019s watching." }), error && (_jsx("p", { role: "alert", className: "text-sm text-red-300", children: error })), invited.length > 0 && (_jsx(Block, { title: "You\u2019re invited", about: "Everyone at a camp sees a short card for each character you bring: their name, title, years and top songs. Others there may be people you don\u2019t know. The host\u2019s LLM writes the conversations; a character\u2019s story only comes up if you say so.", children: _jsx("ul", { className: "space-y-2", children: invited.map((c) => (_jsxs("li", { className: "flex flex-wrap items-center gap-3 rounded border border-amber-300/25 bg-black/20 px-3 py-2 text-sm", children: [_jsxs("span", { className: "flex-1 text-stone-100", children: [c.name, " ", _jsxs("span", { className: "text-xs text-stone-500", children: ["\u00B7 ", c.host.name, "\u2019s, ", count(c.people, 'person', 'people'), " there"] })] }), _jsx("button", { type: "button", className: MAIN_BUTTON, onClick: () => void attempt(async () => {
                                    await campApi.answer(c.id, true);
                                    navigate(`${base}/camp/${c.id}`);
                                }), children: "Join" }), _jsx("button", { type: "button", className: PILL, onClick: () => void attempt(async () => {
                                    await campApi.answer(c.id, false);
                                    await load();
                                }), children: "No thanks" })] }, c.id))) }) })), joined.length > 0 && (_jsx(Block, { title: "Your camps", children: _jsx("ul", { className: "space-y-2", children: joined.map((c) => (_jsx("li", { children: _jsxs(Link, { to: `${base}/camp/${c.id}`, className: "flex items-center gap-3 rounded border border-white/10 bg-black/20 px-3 py-3 text-sm hover:border-amber-300/50", children: [_jsx(Tent, { size: 18, className: "shrink-0 text-amber-200" }), _jsx("span", { className: "flex-1 text-stone-100", children: c.name }), _jsxs("span", { className: "text-xs text-stone-500", children: [c.mine ? 'yours' : `${c.host.name}’s`, " \u00B7 ", count(c.people, 'person', 'people'), " \u00B7 ", count(c.characters, 'character', 'characters')] })] }) }, c.id))) }) })), camps && (_jsx(Block, { title: joined.length || invited.length ? 'Start another' : 'Start a camp', about: "It\u2019s yours to run: you choose who comes, and your LLM writes what the characters say to each other.", children: _jsxs("form", { className: "flex gap-2", onSubmit: (e) => {
                        e.preventDefault();
                        void attempt(async () => navigate(`${base}/camp/${(await campApi.create(name)).id}`));
                    }, children: [_jsx("input", { className: INPUT, value: name, maxLength: MAX_CAMP_NAME, onChange: (e) => setName(e.target.value), placeholder: "Band Camp", "aria-label": "The camp\u2019s name" }), _jsx("button", { type: "submit", className: `${MAIN_BUTTON} shrink-0`, children: "Pitch the tents" })] }) }))] }));
}
