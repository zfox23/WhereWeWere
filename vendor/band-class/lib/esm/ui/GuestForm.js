import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — making (or changing) a guest performer: a span of days (an
 * era's, or any) and the songs and artists from it that they stand for.
 */
import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { bandApi } from './api';
import { displayName, n, shortSpan } from './format';
const input = 'rounded border border-white/10 bg-black/40 px-2 py-1 text-stone-100 focus:border-amber-300/60 focus:outline-none';
export function GuestForm({ initial, members, submitLabel, onSubmit, onCancel, }) {
    const eras = members.filter((m) => m.kind !== 'guest');
    const [from, setFrom] = useState(initial?.from ?? eras[0]?.from ?? '');
    const [to, setTo] = useState(initial?.to ?? eras[0]?.to ?? '');
    const [q, setQ] = useState('');
    const [songs, setSongs] = useState(initial?.songs ?? []);
    const [artists, setArtists] = useState(initial?.artists ?? []);
    const [found, setFound] = useState(null);
    const [labels, setLabels] = useState(new Map());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    useEffect(() => {
        if (!from || !to)
            return;
        let alive = true;
        const t = setTimeout(() => {
            bandApi
                .pick(from, to, q)
                .then((r) => {
                if (!alive)
                    return;
                setFound(r);
                setLabels((prev) => new Map([...prev, ...r.songs.map((s) => [s.song_key, `${s.title} — ${s.artist}`])]));
            })
                .catch((e) => alive && setError(e.message));
        }, 250);
        return () => {
            alive = false;
            clearTimeout(t);
        };
    }, [from, to, q]);
    const era = useMemo(() => eras.find((m) => m.from === from && m.to === to)?.id ?? '', [eras, from, to]);
    const toggle = (list, set, v) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
    const sameArtist = (a) => artists.some((x) => x.toLowerCase() === a.toLowerCase());
    const submit = async () => {
        setBusy(true);
        setError(null);
        try {
            await onSubmit({ from, to, songs, artists });
        }
        catch (e) {
            setError(e.message);
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsxs("div", { className: "space-y-3 rounded-lg border border-white/10 bg-black/25 p-4 text-xs", children: [_jsxs("div", { className: "flex flex-wrap items-end gap-3", children: [_jsxs("label", { className: "space-y-1", children: [_jsx("span", { className: "block text-stone-400", children: "During" }), _jsxs("select", { className: input, value: era, onChange: (e) => {
                                    const m = eras.find((x) => x.id === e.target.value);
                                    if (m) {
                                        setFrom(m.from);
                                        setTo(m.to);
                                    }
                                }, children: [_jsx("option", { value: "", children: "Days of your choosing" }), eras.map((m, i) => (_jsxs("option", { value: m.id, children: [displayName(m, i), " \u00B7 ", shortSpan(m.from, m.to)] }, m.id)))] })] }), _jsxs("label", { className: "space-y-1", children: [_jsx("span", { className: "block text-stone-400", children: "From" }), _jsx("input", { type: "date", className: input, value: from, onChange: (e) => setFrom(e.target.value) })] }), _jsxs("label", { className: "space-y-1", children: [_jsx("span", { className: "block text-stone-400", children: "To" }), _jsx("input", { type: "date", className: input, value: to, min: from, onChange: (e) => setTo(e.target.value) })] }), _jsxs("label", { className: "flex-1 space-y-1", children: [_jsx("span", { className: "block text-stone-400", children: "Find a song or artist" }), _jsxs("span", { className: "relative block", children: [_jsx(Search, { size: 12, className: "absolute left-2 top-1/2 -translate-y-1/2 text-stone-500" }), _jsx("input", { className: `${input} w-full pl-6`, value: q, onChange: (e) => setQ(e.target.value), placeholder: "Played in those days" })] })] })] }), (songs.length > 0 || artists.length > 0) && (_jsxs("div", { className: "flex flex-wrap gap-1.5", children: [songs.map((k) => (_jsxs("button", { type: "button", onClick: () => toggle(songs, setSongs, k), className: "rounded-full border border-amber-300/60 bg-amber-300/10 px-2 py-0.5 text-amber-100", title: "Remove", children: ["\u266A ", labels.get(k) ?? k, " \u00D7"] }, k))), artists.map((a) => (_jsxs("button", { type: "button", onClick: () => setArtists(artists.filter((x) => x !== a)), className: "rounded-full border border-amber-300/60 bg-amber-300/10 px-2 py-0.5 text-amber-100", title: "Remove", children: [a, " \u00D7"] }, a)))] })), _jsxs("div", { className: "grid gap-4 sm:grid-cols-2", children: [_jsxs("fieldset", { children: [_jsx("legend", { className: "mb-1 text-stone-400", children: "Songs" }), _jsxs("ul", { className: "max-h-56 space-y-0.5 overflow-y-auto pr-1", children: [(found?.songs ?? []).map((s) => (_jsx("li", { children: _jsxs("label", { className: "flex cursor-pointer items-center gap-2 rounded px-1 hover:bg-white/5", children: [_jsx("input", { type: "checkbox", checked: songs.includes(s.song_key), onChange: () => toggle(songs, setSongs, s.song_key) }), _jsxs("span", { className: "min-w-0 flex-1 truncate text-stone-200", children: [s.title, " ", _jsxs("span", { className: "text-stone-500", children: ["\u2014 ", s.artist] })] }), _jsx("span", { className: "tabular-nums text-stone-500", children: n(s.plays) })] }) }, s.song_key))), found && found.songs.length === 0 && _jsxs("li", { className: "text-stone-500", children: ["Nothing played then", q ? ' by that name' : '', "."] })] })] }), _jsxs("fieldset", { children: [_jsx("legend", { className: "mb-1 text-stone-400", children: "Artists (all their songs then)" }), _jsx("ul", { className: "max-h-56 space-y-0.5 overflow-y-auto pr-1", children: (found?.artists ?? []).map((a) => (_jsx("li", { children: _jsxs("label", { className: "flex cursor-pointer items-center gap-2 rounded px-1 hover:bg-white/5", children: [_jsx("input", { type: "checkbox", checked: sameArtist(a.name), onChange: () => setArtists(sameArtist(a.name) ? artists.filter((x) => x.toLowerCase() !== a.name.toLowerCase()) : [...artists, a.name]) }), _jsx("span", { className: "min-w-0 flex-1 truncate text-stone-200", children: a.name }), _jsx("span", { className: "tabular-nums text-stone-500", children: n(a.plays) })] }) }, a.name))) })] })] }), _jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("button", { type: "button", disabled: busy || !from || !to || (songs.length === 0 && artists.length === 0), onClick: submit, className: "rounded-full bg-amber-300 px-3 py-1.5 font-semibold text-stone-900 disabled:opacity-40", children: submitLabel }), _jsx("button", { type: "button", onClick: onCancel, className: "px-2 text-stone-400 hover:text-stone-100", children: "Cancel" }), error && _jsx("span", { className: "text-red-300", children: error })] })] }));
}
