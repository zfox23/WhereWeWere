import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — for trying the rooms out, from Settings: all of them on one
 * page; and any one by itself, as a student's page shows it (the same painter,
 * layers and people), but with its song, hour and people worked by hand.
 * What's set stays set from one room to the next. Nothing here is kept, or
 * touches anybody's class.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Search, Sparkles } from 'lucide-react';
import { KITS, kitsByCategory, sizeIn } from '../core/catalog';
import { defaultCharacter, hashString } from '../core/state';
import { CORE_H, CORE_W, TIMES, easeHours, lightAt, musicOf, newVisit, touch } from './art/stage';
import { Crowd } from './crowd';
import { devicePixelRatio, fitArt, useBoxSize } from './fit';
import { graphics } from './graphics';
import { bandHost } from './host';
import { cursorLooks, glide, outlook, viewOf } from './look';
import { Painter } from './painter';
import { fallbackPalette } from './palette';
import { Picture } from './Picture';
import { heardOf } from './shot';
import { publicRoom } from './StudentPage';
import { RoomThumb } from './Thumbs';
import { AMBER, BAND_BG } from './theme';
const LISTS = kitsByCategory(KITS);
/** As they're listed, one after another. */
const ORDER = LISTS.flatMap((g) => g.kits);
const HEADING = 'text-[11px] uppercase tracking-[0.2em] text-stone-400';
const PILL = 'flex items-center gap-1.5 rounded-full border border-white/15 bg-black/30 px-3 py-1.5 text-xs text-stone-200 hover:border-white/30 hover:text-white disabled:opacity-40';
// --- all of them ------------------------------------------------------------------------
export function DebugRooms() {
    const { base, usePageTitle } = bandHost();
    usePageTitle('Band Class: all the rooms');
    const [find, setFind] = useState('');
    const lists = useMemo(() => {
        const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean);
        return kitsByCategory(KITS.filter((k) => words.every((w) => `${k.id} ${k.label} ${k.hint}`.toLowerCase().includes(w))));
    }, [find]);
    return (_jsxs("main", { className: "mx-auto max-w-7xl space-y-6 px-4 py-6 text-stone-200 sm:px-6", children: [_jsxs("header", { className: "flex flex-wrap items-center gap-x-4 gap-y-3", children: [_jsxs(Link, { to: base, className: PILL, children: [_jsx(ArrowLeft, { size: 14 }), " Classroom"] }), _jsxs("h1", { className: "min-w-0 flex-1 text-xl font-semibold text-stone-50", children: ["All the rooms ", _jsx("span", { className: "text-sm font-normal text-stone-400", children: KITS.length })] }), _jsxs("label", { className: "flex w-full items-center gap-2 rounded border border-white/10 bg-black/40 px-2 py-1.5 text-sm focus-within:border-amber-300/60 sm:w-64", children: [_jsx(Search, { size: 14, className: "shrink-0 text-stone-500" }), _jsx("input", { value: find, onChange: (e) => setFind(e.target.value), placeholder: "Snow, neon, orsay\u2026", "aria-label": "Find a room", className: "w-full bg-transparent text-stone-100 placeholder:text-stone-500 focus:outline-none" })] })] }), lists.length === 0 && _jsx("p", { className: "py-8 text-center text-sm text-stone-400", children: "No room like that." }), lists.map((g) => (_jsxs("section", { "aria-label": g.label, children: [_jsxs("h2", { className: `mb-2 ${HEADING}`, children: [g.label, " \u00B7 ", g.kits.length] }), _jsx("ul", { className: "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5", children: g.kits.map((k) => (_jsx("li", { children: _jsxs(Link, { to: `${base}/debug/${k.id}`, title: k.hint, className: "block rounded-lg border border-white/10 p-1.5 hover:border-amber-300/60", children: [_jsx(RoomThumb, { kit: k.id, className: "block w-full" }), _jsxs("span", { className: "mt-1.5 flex items-baseline justify-between gap-2", children: [_jsx("span", { className: "min-w-0 truncate text-sm text-stone-100", children: k.label }), _jsx("span", { className: "shrink-0 text-[11px] text-stone-500", children: k.id })] })] }) }, k.id))) })] }, g.id)))] }));
}
const PARTS = [
    { id: 'bass', label: 'Bass' },
    { id: 'mids', label: 'Mids' },
    { id: 'highs', label: 'Highs' },
    { id: 'energy', label: 'Energy' },
];
const SONGS = [
    { id: 'beat', label: 'With a beat' },
    { id: 'loose', label: 'No steady beat' },
    { id: 'off', label: 'Silence' },
];
const FRESH = { song: 'beat', bpm: 112, bass: 0.6, mids: 0.6, highs: 0.6, energy: 0.6, sways: false, hour: 1, runs: false, people: 1, zones: false };
/** As they were last set, for the next room. */
let kept = FRESH;
/** What a song set like this sounds like, `beats` into it. */
export function hearingOf(k, beats) {
    if (k.song === 'off')
        return null;
    const f = beats - Math.floor(beats);
    // The bass kicks on the beat, the highs between beats too; the middle comes and goes over a bar or two.
    const sway = { bass: 0.25 + 0.75 * (1 - f) ** 2, mids: 0.6 + 0.4 * Math.sin(beats * 0.8), highs: 0.35 + 0.65 * (1 - ((beats * 2) % 1)) ** 2, energy: 0.8 + 0.2 * Math.sin(beats * 0.2) };
    const at = (p) => k[p] * (k.sways ? sway[p] : 1);
    return { phase: k.song === 'beat' ? beats : null, bpm: k.bpm, amount: 1, bass: at('bass'), mids: at('mids'), highs: at('highs'), energy: at('energy') };
}
const PEOPLE = ['e-2014-03', 'e-2016-09', 'e-2019-01', 'e-2021-06'];
const CAST = PEOPLE.map((key) => ({ key, character: defaultCharacter(key), pal: fallbackPalette(key) }));
const WIDE = 900;
const PANEL_W = 340;
const ROOM_SHARE = 0.42;
/** How long an hour of the day takes, going by itself (s). */
const HOUR = 8;
function Slider({ label, value, max = 1, min = 0, step = 0.01, show, onChange, children }) {
    return (_jsxs("div", { className: "flex items-center gap-3", children: [_jsxs("label", { className: "flex min-w-0 flex-1 items-center gap-3", children: [_jsx("span", { className: "w-14 shrink-0 text-stone-200", children: label }), _jsx("input", { type: "range", min: min, max: max, step: step, value: value, "aria-label": label, "aria-valuetext": show, onChange: (e) => onChange(Number(e.target.value)), className: "h-6 min-w-0 flex-1 accent-amber-300" }), _jsx("span", { className: "w-9 shrink-0 text-right tabular-nums text-stone-400", children: show })] }), children] }));
}
function Tick({ on, label, onChange }) {
    return (_jsxs("label", { className: "flex cursor-pointer items-center gap-2.5 text-stone-200", children: [_jsx("input", { type: "checkbox", checked: on, onChange: (e) => onChange(e.target.checked), className: "accent-amber-300" }), label] }));
}
function Choices({ label, value, of, onPick }) {
    return (_jsx("div", { role: "group", "aria-label": label, className: "flex overflow-hidden rounded-lg border border-white/10", children: of.map((o) => (_jsx("button", { type: "button", "aria-pressed": value === o.id, onClick: () => onPick(o.id), className: `flex-1 px-2 py-1.5 ${value === o.id ? 'bg-amber-300/20 text-amber-100' : 'text-stone-300 hover:bg-white/5'}`, children: o.label }, o.id))) }));
}
function Block({ title, children }) {
    return (_jsxs("section", { "aria-label": title, className: "space-y-2.5", children: [_jsx("h2", { className: HEADING, children: title }), children] }));
}
function Meter() {
    const [said, setSaid] = useState('');
    useEffect(() => {
        const t = setInterval(() => {
            const { fps, paint, paints } = graphics.readings;
            setSaid(fps ? `${Math.round(fps)} fps · paints ${Math.round(paints)} a second, ${paint.toFixed(1)} ms each` : '');
        }, 500);
        return () => clearInterval(t);
    }, []);
    return _jsx("p", { className: "min-h-4 tabular-nums text-stone-500", children: said });
}
export function DebugRoom() {
    const { base, usePageTitle } = bandHost();
    const { kit = '' } = useParams();
    const navigate = useNavigate();
    const at = ORDER.findIndex((k) => k.id === kit);
    const room = ORDER[at];
    usePageTitle(`Band Class: ${room?.label ?? 'no such room'}`);
    const [knobs, setKnobs] = useState(kept);
    const now = useRef(knobs);
    now.current = kept = knobs;
    const set = (some) => setKnobs((k) => ({ ...k, ...some }));
    useEffect(() => {
        if (!knobs.runs)
            return;
        const t = setInterval(() => setKnobs((k) => ({ ...k, hour: (k.hour + 0.1 / HOUR) % TIMES.length })), 100);
        return () => clearInterval(t);
    }, [knobs.runs]);
    // --- the picture: as on a student's page (StudentPage.tsx) ---
    const [boxRef, box] = useBoxSize();
    const wide = !!box && box.w >= WIDE;
    const size = useMemo(() => box && (wide ? { w: box.w - PANEL_W, h: box.h } : { w: box.w, h: Math.round(box.h * ROOM_SHARE) }), [box, wide]);
    const fit = useMemo(() => size && fitArt(CORE_W, CORE_H, size.w, size.h, undefined, devicePixelRatio()), [size]);
    const out = useMemo(() => fit && size && outlook(fit, size.w), [fit, size]);
    const world = out?.world;
    /** Goes up when the room's put back as it was. */
    const [again, setAgain] = useState(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const visit = useMemo(() => newVisit(), [kit, again]);
    const [rev, setRev] = useState(0);
    const painter = useRef(null);
    useEffect(() => {
        const p = (painter.current = new Painter());
        return () => p.end();
    }, []);
    const shown = useRef(null);
    const paintedFor = useRef('');
    useEffect(() => {
        if (!room || !world)
            return;
        const what = `${kit}|${world.w}|${world.h}`;
        void painter.current?.set({ kind: 'room', character: publicRoom(kit), pal: fallbackPalette(kit), seed: hashString(kit) % 97, cast: CAST, world, flipped: { ...visit.flipped } }, shown.current?.hour ?? now.current.hour, paintedFor.current !== what);
        paintedFor.current = what;
    }, [room, kit, world, visit, rev]);
    const crowd = useRef(new Crowd());
    useLayoutEffect(() => crowd.current.be(kit, PEOPLE.slice(0, knobs.people), null, sizeIn(kit)), [kit, knobs.people]);
    const looking = useRef({ cursor: 0, drag: 0, pan: 0, held: false });
    const beats = useRef(0);
    const look = useCallback((still, t) => {
        if (!out || !fit)
            return null;
        const k = now.current;
        const was = shown.current;
        const dt = was ? Math.min(0.25, Math.max(0, t - was.at)) : 0;
        const hour = still || !was ? k.hour % TIMES.length : easeHours(was.hour, k.hour, dt);
        shown.current = { hour, at: t };
        // (Counted up, so that another tempo doesn't jump.)
        beats.current += (dt * k.bpm) / 60;
        const l = looking.current;
        const aim = Math.max(-1, Math.min(1, l.cursor + l.drag)) * out.reach;
        l.pan = still ? aim : glide(l.pan, aim, dt, l.held ? 0.05 : 0.16);
        crowd.current.step(out, l.pan, dt, still);
        const { from, to, k: far } = lightAt(TIMES[0], hour);
        return { camera: { ox: out.view.ox, oy: out.view.oy, pan: l.pan, scale: fit.scale }, from, to: far > 0 ? to : null, k: far };
    }, [out, fit]);
    const shot = useCallback(() => {
        if (!out)
            return null;
        const m = musicOf(hearingOf(now.current, beats.current), performance.now() / 1000, visit.poked, visit.flow);
        return { kind: 'room', hour: shown.current?.hour ?? now.current.hour, music: heardOf(m), poked: { ...visit.poked }, who: crowd.current.here.map(({ id, along, back, walk, stride }) => ({ key: id, along, back, walk, stride, look: 0, ...(id === PEOPLE[0] ? {} : { other: true }) })), view: viewOf(out, looking.current.pan) };
    }, [out, visit]);
    // --- what can be touched ---
    const zones = useRef([]);
    const [things, setThings] = useState({ kit: '', list: [], secrets: [] });
    const said = useRef('');
    const scenes = useMemo(() => ({
        painter,
        look,
        shot,
        touch: (z, secrets = []) => {
            zones.current = z;
            const list = [...new Map(z.map((q) => [q.id, q])).values()];
            const key = JSON.stringify([kit, list.map((q) => [q.id, q.kind, q.far]), secrets]);
            if (key === said.current)
                return;
            said.current = key;
            setThings({ kit, list, secrets });
        },
    }), [look, shot, kit]);
    const poke = (z, when = performance.now() / 1000) => {
        // The sun, or a clock's hands: on to the next hour, and the slider with it.
        if (z.kind === 'sky') {
            visit.poked[z.id] = when;
            return set({ hour: (Math.floor(now.current.hour + 0.001) + 1) % TIMES.length });
        }
        touch(visit, z, 'day', when);
        if (z.kind === 'flip')
            setRev((v) => v + 1);
    };
    const reveal = (ids) => {
        const t = performance.now() / 1000;
        ids.forEach((id, i) => {
            // (In a narrow window, one of them may be out of the picture.)
            poke(zones.current.find((q) => q.id === id) ?? { id, kind: 'poke', x: 0, y: 0, w: 0, h: 0 }, t - (ids.length - 1 - i) * 0.01);
        });
    };
    const [onThing, setOnThing] = useState(null);
    const thingAt = (e) => {
        if (!out)
            return null;
        const r = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * out.view.w - out.view.ox + looking.current.pan;
        const y = ((e.clientY - r.top) / r.height) * out.view.h - out.view.oy;
        if (crowd.current.at(x, y))
            return { id: 'student', kind: 'poke', x, y, w: 1, h: 1 };
        return zones.current.filter((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h).sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? null;
    };
    const dragging = useRef(null);
    const dragged = useRef(false);
    const onMove = (e) => {
        setOnThing(thingAt(e)?.id ?? null);
        if (!out || !fit || !size)
            return;
        const l = looking.current;
        const d = dragging.current;
        if (d?.id === e.pointerId) {
            if (Math.abs(d.x - e.clientX) > 6)
                d.moved = true;
            if (d.moved)
                l.drag = Math.max(-1, Math.min(1, d.from + (d.x - e.clientX) / (fit.scale * out.reach)));
        }
        else if (e.pointerType === 'mouse') {
            l.drag = 0;
            l.cursor = cursorLooks((e.clientX - e.currentTarget.getBoundingClientRect().left) / size.w, 1);
        }
    };
    const onDown = (e) => {
        dragged.current = false;
        if (e.pointerType === 'mouse' || dragging.current)
            return;
        dragging.current = { id: e.pointerId, x: e.clientX, from: looking.current.drag, moved: false };
        looking.current.held = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
    };
    const onUp = (e) => {
        if (dragging.current?.id !== e.pointerId)
            return;
        dragged.current = dragging.current.moved;
        dragging.current = null;
        looking.current.held = false;
    };
    const onClick = (e) => {
        const z = dragged.current ? null : thingAt(e);
        if (z)
            poke(z);
    };
    // Outlines of all that can be touched, drawn over the picture, moving with it.
    const over = useRef(null);
    useEffect(() => {
        const el = over.current;
        const ctx = el?.getContext('2d');
        if (!knobs.zones || !el || !ctx || !out || !fit || !size)
            return;
        const dpr = devicePixelRatio();
        [el.width, el.height] = [Math.round(size.w * dpr), Math.round(size.h * dpr)];
        let raf = requestAnimationFrame(function draw() {
            raf = requestAnimationFrame(draw);
            const s = fit.scale;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, size.w, size.h);
            ctx.font = '11px monospace';
            for (const z of zones.current) {
                const [x, y] = [(z.x - looking.current.pan + out.view.ox) * s, (z.y + out.view.oy) * s];
                ctx.strokeStyle = z.kind === 'flip' ? '#f2c46d' : z.kind === 'sky' ? '#7ecbff' : '#ff6ad5';
                ctx.strokeRect(x + 0.5, y + 0.5, z.w * s, z.h * s);
                ctx.fillStyle = 'rgba(0,0,0,0.7)';
                ctx.fillRect(x, y, ctx.measureText(z.id).width + 6, 14);
                ctx.fillStyle = ctx.strokeStyle;
                ctx.fillText(z.id, x + 3, y + 11);
            }
        });
        return () => cancelAnimationFrame(raf);
    }, [knobs.zones, out, fit, size]);
    if (!room)
        return (_jsxs("div", { className: "space-y-3 p-10 text-center", children: [_jsxs("p", { children: ["There\u2019s no room called \u201C", kit, "\u201D."] }), _jsx(Link, { to: `${base}/debug`, className: "underline", style: { color: AMBER }, children: "All the rooms" })] }));
    const go = (by) => navigate(`${base}/debug/${ORDER[(at + by + ORDER.length) % ORDER.length].id}`, { replace: true });
    const only = (p) => set({ song: knobs.song === 'off' ? 'beat' : knobs.song, bass: 0, mids: 0, highs: 0, energy: 0, [p]: 0.9 });
    const all = (v) => set({ song: knobs.song === 'off' ? 'beat' : knobs.song, bass: v, mids: v, highs: v, energy: v });
    const near = Math.round(knobs.hour) % TIMES.length;
    const here = things.kit === kit ? things : { list: [], secrets: [] };
    return (_jsxs("div", { ref: boxRef, className: `flex overflow-hidden text-xs text-stone-300 ${wide ? 'flex-row' : 'flex-col'}`, style: { height: 'calc(100dvh - var(--toy-top))', background: BAND_BG }, children: [_jsxs("div", { className: "relative shrink-0 overflow-hidden", style: size ? { width: size.w, height: size.h } : { width: '100%', height: '42%' }, children: [_jsx(Picture, { width: out?.view.w ?? CORE_W, height: out?.view.h ?? CORE_H, scenes: scenes, label: room.label, onPointerMove: onMove, onPointerLeave: () => {
                            setOnThing(null);
                            looking.current.cursor = 0;
                        }, onPointerDown: onDown, onPointerUp: onUp, onPointerCancel: onUp, onClick: onClick, className: "absolute left-0 top-0", style: { touchAction: 'pan-y', cursor: onThing ? 'pointer' : 'default', ...(fit ? { width: fit.w * fit.scale, height: fit.h * fit.scale } : { width: '100%', height: '100%' }) } }), knobs.zones && _jsx("canvas", { ref: over, "aria-hidden": true, className: "pointer-events-none absolute inset-0 h-full w-full" })] }), _jsxs("aside", { "aria-label": "Controls", className: `min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain border-white/10 bg-[#15131b] p-4 ${wide ? 'border-l' : 'border-t'}`, children: [_jsxs("div", { className: "space-y-3", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsxs(Link, { to: `${base}/debug`, className: PILL, children: [_jsx(ArrowLeft, { size: 14 }), " All the rooms"] }), _jsx("span", { className: "flex-1" }), _jsx("button", { type: "button", onClick: () => go(-1), "aria-label": "The room before", className: PILL, children: _jsx(ChevronLeft, { size: 14 }) }), _jsx("button", { type: "button", onClick: () => go(1), "aria-label": "The next room", className: PILL, children: _jsx(ChevronRight, { size: 14 }) })] }), _jsx("select", { value: kit, "aria-label": "Room", onChange: (e) => navigate(`${base}/debug/${e.target.value}`, { replace: true }), className: "w-full rounded border border-white/10 bg-black/40 px-2 py-2 text-sm text-stone-50 focus:border-amber-300/60 focus:outline-none", children: LISTS.map((g) => (_jsx("optgroup", { label: g.label, children: g.kits.map((k) => (_jsx("option", { value: k.id, children: k.label }, k.id))) }, g.id))) })] }), _jsxs(Block, { title: "Music", children: [_jsx(Choices, { label: "Song", value: knobs.song, of: SONGS, onPick: (song) => set({ song }) }), _jsxs("fieldset", { disabled: knobs.song === 'off', className: "space-y-1.5 disabled:opacity-40", children: [PARTS.map((p) => (_jsx(Slider, { label: p.label, value: knobs[p.id], show: `${Math.round(knobs[p.id] * 100)}%`, onChange: (v) => set({ [p.id]: v }), children: _jsx("button", { type: "button", onClick: () => only(p.id), "aria-label": `Only the ${p.label.toLowerCase()}`, className: "rounded border border-white/10 px-1.5 py-0.5 text-[11px] text-stone-400 hover:border-white/30 hover:text-stone-100", children: "only" }) }, p.id))), knobs.song === 'beat' && _jsx(Slider, { label: "Tempo", value: knobs.bpm, min: 50, max: 200, step: 1, show: String(knobs.bpm), onChange: (bpm) => set({ bpm }) })] }), _jsx("div", { className: "flex flex-wrap gap-2", children: [['Zero', 0], ['Quiet', 0.2], ['Middling', 0.6], ['Loud', 0.95]].map(([label, v]) => (_jsx("button", { type: "button", onClick: () => all(v), className: PILL, children: label }, label))) }), _jsx(Tick, { on: knobs.sways, label: "Rise and fall, as a song\u2019s do", onChange: (sways) => set({ sways }) })] }), _jsxs(Block, { title: "Hour", children: [_jsx(Slider, { label: ['Dawn', 'Day', 'Dusk', 'Night'][near], value: knobs.hour, max: 3.99, show: knobs.hour.toFixed(1), onChange: (hour) => set({ hour, runs: false }), children: _jsx("button", { type: "button", onClick: () => set({ runs: !knobs.runs }), "aria-label": knobs.runs ? 'Stop the day' : 'Let the day go by', className: PILL, children: knobs.runs ? _jsx(Pause, { size: 12 }) : _jsx(Play, { size: 12 }) }) }), _jsx(Choices, { label: "Go to", value: Number.isInteger(knobs.hour) ? knobs.hour : -1, of: ['Dawn', 'Day', 'Dusk', 'Night'].map((label, id) => ({ id, label })), onPick: (hour) => set({ hour, runs: false }) })] }), _jsx(Block, { title: "People", children: _jsx(Choices, { label: "How many", value: knobs.people, of: [0, 1, 2, 3, 4].map((id) => ({ id, label: String(id) })), onPick: (people) => set({ people }) }) }), _jsxs(Block, { title: "Things to touch", children: [_jsx(Tick, { on: knobs.zones, label: "Outline them in the room", onChange: (z) => set({ zones: z }) }), _jsx("div", { className: "flex flex-wrap gap-1.5", children: here.list.map((z) => (_jsx("button", { type: "button", "aria-pressed": z.kind === 'flip' ? !!visit.flipped[z.id] : undefined, title: z.kind === 'flip' ? 'Stays switched' : z.kind === 'sky' ? 'Moves the hour on' : 'Just moves', onClick: () => poke(zones.current.find((q) => q.id === z.id) ?? z), className: `rounded border px-2 py-1 ${visit.flipped[z.id] ? 'border-amber-300 bg-amber-300/10 text-amber-100' : onThing === z.id ? 'border-white/50 text-white' : 'border-white/10 text-stone-300 hover:border-white/30'}`, children: z.id }, z.id))) }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [here.secrets.map((ids) => (_jsxs("button", { type: "button", onClick: () => reveal(ids), title: ids.join(', then '), className: PILL, children: [_jsx(Sparkles, { size: 14, className: "text-amber-200" }), " Show what\u2019s hidden"] }, ids.join()))), _jsxs("button", { type: "button", onClick: () => setAgain((v) => v + 1), className: PILL, children: [_jsx(RotateCcw, { size: 14 }), " Put it all back"] })] })] }), _jsx(Meter, {})] })] }));
}
/** For tests: as if just opened. */
export const forgetKnobs = () => void (kept = FRESH);
