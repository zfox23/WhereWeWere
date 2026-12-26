import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — for trying the rooms out, from Settings: all of them on one
 * page; and any one by itself, as a student's page shows it (the same painter,
 * layers and people), but with its song, hour and people worked by hand.
 * What's set stays set from one room to the next. People and objects can be
 * put anywhere in it (arrange.ts), which this browser keeps for each room; a
 * room can be saved as a wallpaper (wallpaper/), and photos and videos of it
 * framed and taken (previews/). Nothing here touches
 * anybody's class.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, Maximize2, ChevronRight, Download, Loader2, Pause, Play, Plus, RotateCcw, Search, Sparkles, X } from 'lucide-react';
import { KITS, kitsByCategory, riseIn, sizeIn } from '../core/catalog';
import { defaultCharacter, hashString } from '../core/state';
import { bandApi } from './api';
import { MOST_CYCLES, MOST_THINGS, OBJECTS, USUAL_CYCLES, boxOf, cycled, frameRange, inside, keepArranged, loadArranged, newThing, personBox, plainRoom, presentIn, spell, wallOf, wallOutlook } from './arrange';
import { PLAIN, isBoard } from './art/boards';
import { CORE_H, CORE_W, STAND, TIMES, easeHours, lightAt, musicOf, newVisit, touch } from './art/stage';
import { BoardEditor } from './BoardEditor';
import { Block, Choices, HEADING, PILL, Slider, Tick } from './controls';
import { Crowd } from './crowd';
import { drawn } from './drawn';
import { devicePixelRatio, fitArt, useBoxSize } from './fit';
import { graphics } from './graphics';
import { bandHost } from './host';
import { cursorLooks, cursorRises, glide, outlook, viewOf, wholeOf, wholeOutlook } from './look';
import { noteMembers } from './media';
import { Painter } from './painter';
import { fallbackPalette } from './palette';
import { Picture } from './Picture';
import { folderFor, stageLook, takePreviews } from './previews/film';
import { PreviewsPanel } from './previews/PreviewsPanel';
import { cropOf, framedIn, keepPreviews, loadPreviews, stepOf, wantedOf, zoomsOf } from './previews/model';
import { publicRoom } from './publicRoom';
import { heardOf } from './shot';
import { RoomThumb } from './Thumbs';
import { AMBER, BAND_BG } from './theme';
import { usePalettes } from './useBand';
import { dragBy, pinch, zoomAt } from './zoom';
import { folderOf, wallpaperFiles, wallpaperPreview, wallpaperScene } from './wallpaper/export';
const LISTS = kitsByCategory(KITS);
/** As they're listed, one after another. */
const ORDER = LISTS.flatMap((g) => g.kits);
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
const FRESH = { song: 'beat', bpm: 112, bass: 0.6, mids: 0.6, highs: 0.6, energy: 0.6, sways: false, hour: 1, runs: false, people: ['stand-in:e-2014-03'], zones: false, framed: false };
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
const CAST = ['e-2014-03', 'e-2016-09', 'e-2019-01', 'e-2021-06'].map((key, i) => ({ key: `stand-in:${key}`, name: `Stand-in ${i + 1}`, character: defaultCharacter(key), pal: fallbackPalette(key) }));
/** More than this is a crush. */
const MOST_PEOPLE = 16;
/** One's own students, to put in a room; nobody, until they're here or if they can't be had. */
function useStudents() {
    const [members, setMembers] = useState();
    useEffect(() => {
        let gone = false;
        bandApi.get().then((v) => {
            if (gone)
                return;
            noteMembers(null, v.members);
            setMembers(v.members);
        }, () => { });
        return () => void (gone = true);
    }, []);
    const palettes = usePalettes(members);
    return useMemo(() => (members ?? []).map((x) => ({ key: x.id, name: x.character.name || x.character.title || x.from.slice(0, 7), character: drawn(x.character), pal: palettes.get(x.id) ?? fallbackPalette(x.id) })), [members, palettes]);
}
const same = (a, b) => a?.kind === b?.kind && a?.key === b?.key;
/** Not zoomed in. */
const WHOLE = { z: 1, x: 0, y: 0 };
const WIDE = 900;
const PANEL_W = 340;
const ROOM_SHARE = 0.42;
/** How long an hour of the day takes, going by itself (s). */
const HOUR = 8;
/** What's been put in the room: click one to find it, or take it out. */
function There({ list, kind, held, onHold, onRemove }) {
    if (!list.length)
        return null;
    return (_jsx("ul", { className: "flex flex-wrap gap-1.5", children: list.map(({ key, label }) => (_jsxs("li", { className: `flex items-center rounded border ${same(held, { kind, key }) ? 'border-white/60 text-white' : 'border-white/10 text-stone-200'}`, children: [_jsx("button", { type: "button", "aria-pressed": same(held, { kind, key }), onClick: () => onHold({ kind, key }), className: "max-w-44 truncate py-1 pl-2 pr-1", children: label }), _jsx("button", { type: "button", "aria-label": `Take out ${label}`, onClick: () => onRemove({ kind, key }), className: "px-1.5 py-1 text-stone-400 hover:text-white", children: _jsx(X, { size: 12 }) })] }, key))) }));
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
    // --- who and what's been put where ---
    const students = useStudents();
    const cast = useMemo(() => [...CAST, ...students], [students]);
    const [rooms, setRooms] = useState(loadArranged);
    const arr = useMemo(() => rooms[kit] ?? plainRoom(kit), [rooms, kit]);
    const arranged = useRef(arr);
    arranged.current = arr;
    const arrange = (change) => setRooms((was) => {
        const a = was[kit] ?? plainRoom(kit);
        return { ...was, [kit]: { ...a, ...change(a) } };
    });
    useEffect(() => keepArranged(rooms), [rooms]);
    // The day goes by: quickly, to see all of it, or as it will in the wallpaper.
    const { cycles } = arr;
    useEffect(() => {
        if (!knobs.runs && !cycles)
            return;
        let was = performance.now();
        const t = setInterval(() => {
            const s = (performance.now() - was) / 1000;
            was += s * 1000;
            setKnobs((k) => ({ ...k, hour: (k.hour + (k.runs ? s / HOUR : cycled(cycles, s))) % TIMES.length }));
        }, 100);
        return () => clearInterval(t);
    }, [knobs.runs, cycles]);
    /** As many as there last were, for switching them on again. */
    const usual = useRef(USUAL_CYCLES);
    if (cycles)
        usual.current = cycles;
    const setCycles = (n) => arrange(() => ({ cycles: n }));
    const [held, setHeld] = useState(null);
    useEffect(() => setHeld(null), [kit]);
    /** (Whoever's class can't be had isn't there.) */
    const people = useMemo(() => knobs.people.filter((k) => cast.some((c) => c.key === k)), [knobs.people, cast]);
    const pinned = useMemo(() => people.flatMap((k) => (arr.pins[k] ? [[k, arr.pins[k]]] : [])), [people, arr.pins]);
    const pinnedNow = useRef(pinned);
    pinnedNow.current = pinned;
    /** Who was touched last: they hop. */
    const star = useRef(null);
    // --- the picture: as on a student's page (StudentPage.tsx), or as a wallpaper is ---
    const [boxRef, box] = useBoxSize();
    const wide = !!box && box.w >= WIDE;
    const size = useMemo(() => box && (wide ? { w: box.w - PANEL_W, h: box.h } : { w: box.w, h: Math.round(box.h * ROOM_SHARE) }), [box, wide]);
    const [fx, fy] = arr.frame;
    // --- the preview that's being framed: the picture's then a piece of the room round it ---
    const [previews, setPreviews] = useState(loadPreviews);
    useEffect(() => {
        // (Once it's come to rest: it changes with every move of a drag.)
        const t = setTimeout(() => keepPreviews(previews), 200);
        return () => {
            clearTimeout(t);
            keepPreviews(previews);
        };
    }, [previews]);
    const [framingId, setFramingId] = useState(null);
    const framing = previews.list.find((p) => p.id === framingId) ?? null;
    const inFrame = useMemo(() => framing && framedIn(framing, kit, previews.crops[kit]?.[framing.id]), [framing, kit, previews.crops]);
    const frameNow = useRef(inFrame);
    frameNow.current = inFrame;
    /** Frame it here instead: its left and top in the room, and how closely. */
    const reframe = useCallback((to) => {
        const f = frameNow.current;
        if (!f || !framingId)
            return;
        const c = cropOf(f);
        const crop = { x: to.x === undefined ? c.x : to.x + f.cols / 2, y: to.y === undefined ? c.y : to.y + f.rows / 2, px: to.px ?? c.px };
        setPreviews((v) => ({ ...v, crops: { ...v.crops, [kit]: { ...v.crops[kit], [framingId]: crop } } }));
    }, [framingId, kit]);
    const farOut = !!inFrame?.far;
    const stageRoom = useMemo(() => stageLook(kit, farOut), [kit, farOut]);
    const wall = useMemo(() => wallOf(kit), [kit]);
    const range = useMemo(() => frameRange(kit), [kit]);
    /** Zoomed out to all of a room that goes on over the top of the picture. */
    const taller = knobs.framed || framing ? null : wholeOf(riseIn(kit));
    const [whole, setWhole] = useState(false);
    useLayoutEffect(() => setWhole(false), [kit, knobs.framed, framingId]);
    const entire = useMemo(() => {
        const w = whole && !knobs.framed ? wholeOf(riseIn(kit)) : null;
        return w && size ? wholeOutlook(w, size.w, size.h, undefined, devicePixelRatio()) : null;
    }, [whole, knobs.framed, kit, size]);
    const framedFit = useMemo(() => {
        if (!size || !inFrame || !framing)
            return null;
        // As large as there's room for, with some of what's round it.
        const { px } = inFrame;
        const scale = Math.min((size.w * 0.88) / (framing.w / px), (size.h * 0.84) / (framing.h / px));
        const [w, h] = [Math.ceil(size.w / scale), Math.ceil(size.h / scale)];
        // Of the room, what there is: past its edges there'd only be nothing to paint.
        const { world: all } = stageRoom;
        const [x, y] = [inFrame.x - Math.round((w - inFrame.cols) / 2), inFrame.y - Math.round((h - inFrame.rows) / 2)];
        const [x0, y0] = [Math.max(x, -all.ox), Math.max(y, -all.oy)];
        return { w: Math.max(1, Math.min(x + w, all.w - all.ox) - x0), h: Math.max(1, Math.min(y + h, all.h - all.oy) - y0), ox: -x0, oy: -y0, scale, left: (x0 - x) * scale, top: (y0 - y) * scale };
    }, [size, inFrame, framing, stageRoom]);
    const fit = useMemo(() => framedFit ?? (size && (knobs.framed ? { w: wall.w, h: wall.h, ox: fx, oy: fy, scale: Math.max(0.1, Math.min(size.w / wall.w, size.h / wall.h)) } : (entire?.fit ?? fitArt(CORE_W, CORE_H, size.w, size.h, undefined, devicePixelRatio())))), [framedFit, size, knobs.framed, fx, fy, wall, entire]);
    const out = useMemo(() => (framedFit ? { ...stageRoom, view: { w: framedFit.w, h: framedFit.h, ox: framedFit.ox, oy: framedFit.oy } } : fit && size && (knobs.framed ? wallOutlook(fit.w, fit.h, [fit.ox, fit.oy]) : (entire?.out ?? outlook(fit, size.w, riseIn(kit))))), [framedFit, stageRoom, fit, size, knobs.framed, entire, kit]);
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
        const what = `${kit}|${knobs.framed}|${!!framing}|${size?.w}|${size?.h}`;
        const things = arr.things.map(({ key: _, ...t }) => t);
        void painter.current?.set({ kind: 'room', character: publicRoom(kit), pal: fallbackPalette(kit), seed: hashString(kit) % 97, cast: cast.map(({ key, character, pal }) => ({ key, character, pal })), world, flipped: { ...visit.flipped }, things }, shown.current?.hour ?? now.current.hour, paintedFor.current !== what);
        paintedFor.current = what;
    }, [room, kit, world, visit, rev, cast, arr.things]);
    // Zoomed in, as on a student's page: how far, and where the picture's corner is (CSS px).
    const [sceneEl, setSceneEl] = useState(null);
    const zoomRef = useRef(WHOLE);
    const wheeled = useRef(0);
    const [zoomed, setZoomed] = useState(false);
    const stage = useMemo(() => (fit && size ? { w: fit.w * fit.scale, h: fit.h * fit.scale, boxW: size.w, boxH: size.h } : null), [fit, size]);
    const zoomTo = useCallback((v) => {
        if (!stage || !sceneEl)
            return;
        // (The whole of it sits in the middle, if it doesn't fill the box.)
        const to = v.z > 1.001 ? v : framedFit ? { z: 1, x: framedFit.left, y: framedFit.top } : { z: 1, x: Math.max(0, (stage.boxW - stage.w) / 2), y: Math.max(0, (stage.boxH - stage.h) / 2) };
        const l = looking.current;
        if (to.z > 1 && zoomRef.current.z === 1 && out) {
            // From here on the cursor doesn't look around, or nothing would keep still under it.
            l.drag = l.pan / Math.max(1, out.reach);
            l.cursor = 0;
            l.raised = l.lift / Math.max(1, out.rise ?? 0);
            l.up = 0;
        }
        zoomRef.current = to;
        Object.assign(sceneEl.style, { left: `${to.x}px`, top: `${to.y}px`, width: `${stage.w * to.z}px`, height: `${stage.h * to.z}px` });
        setZoomed(to.z > 1);
    }, [stage, sceneEl, out, framedFit]);
    useLayoutEffect(() => zoomTo(WHOLE), [zoomTo, kit]);
    useEffect(() => {
        const box = sceneEl?.parentElement;
        if (!box || !stage)
            return;
        const onWheel = (e) => {
            e.preventDefault();
            const f = frameNow.current;
            if (f && framing) {
                // Closer or further by whole steps, a notch of the wheel or a little of a trackpad at a time.
                wheeled.current += e.deltaY * (e.deltaMode === 1 ? 30 : e.ctrlKey ? 8 : 1);
                const steps = Math.trunc(wheeled.current / 60);
                if (!steps)
                    return;
                wheeled.current = 0;
                const z = zoomsOf(framing, kit);
                const px = z.steps[z.steps.indexOf(f.px) - Math.sign(steps)];
                if (px)
                    reframe({ px });
                return;
            }
            const r = box.getBoundingClientRect();
            const v = zoomRef.current;
            if (taller && v.z === 1 && (whole ? e.deltaY < 0 : e.deltaY > 0))
                return setWhole(!whole);
            if (whole)
                return;
            // (A trackpad's pinch comes as a wheel with ctrl held, in small steps.)
            const by = e.deltaY * (e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.01 : 0.002);
            zoomTo(zoomAt(v, v.z * Math.exp(-by), e.clientX - r.left, e.clientY - r.top, stage));
        };
        box.addEventListener('wheel', onWheel, { passive: false });
        return () => box.removeEventListener('wheel', onWheel);
    }, [sceneEl, stage, zoomTo, taller, whole, framing, kit, reframe]);
    const crowd = useRef(new Crowd());
    const loose = people.filter((k) => !arr.pins[k]).join('\n');
    useLayoutEffect(() => crowd.current.be(kit, loose ? loose.split('\n') : [], null, sizeIn(kit)), [kit, loose]);
    const looking = useRef({ cursor: 0, drag: 0, pan: 0, held: false, up: 0, raised: 0, lift: 0 });
    const beats = useRef(0);
    /** What's being moved: where it was taken hold of, against its foot, and where it is now. */
    const carrying = useRef(null);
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
        // (Nobody looks about with something in their hand.)
        if (!carrying.current)
            l.pan = still ? aim : glide(l.pan, aim, dt, l.held ? 0.05 : 0.16);
        const raise = Math.max(0, Math.min(1, l.up + l.raised)) * (out.rise ?? 0);
        if (!carrying.current)
            l.lift = still ? raise : glide(l.lift, raise, dt, l.held ? 0.05 : 0.22);
        crowd.current.step(out, l.pan, dt, still);
        const { from, to, k: far } = lightAt(TIMES[0], hour);
        return { camera: { ox: out.view.ox, oy: out.view.oy, pan: l.pan, lift: l.lift, scale: fit.scale * zoomRef.current.z }, from, to: far > 0 ? to : null, k: far };
    }, [out, fit]);
    const shot = useCallback(() => {
        if (!out)
            return null;
        const m = musicOf(hearingOf(now.current, beats.current), performance.now() / 1000, visit.poked, visit.flow);
        return { kind: 'room', hour: shown.current?.hour ?? now.current.hour, music: heardOf(m), poked: { ...visit.poked }, who: presentIn(crowd.current.here, pinnedNow.current, star.current), view: viewOf(out, looking.current.pan, looking.current.lift) };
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
    /** Where in the room that is. */
    const spot = (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const v = out.view;
        return [((e.clientX - r.left) / r.width) * v.w - v.ox + looking.current.pan, ((e.clientY - r.top) / r.height) * v.h - v.oy - looking.current.lift];
    };
    /** Somebody or something that was put there, and where its foot is: of several, the one in front. */
    const movable = (x, y) => {
        const found = [];
        for (const t of arranged.current.things)
            if (inside(boxOf(t, kit), x, y))
                found.push({ kind: 'thing', key: t.key, at: [t.x, t.y] });
        for (const [key, at] of pinnedNow.current)
            if (inside(personBox(at, kit), x, y))
                found.push({ kind: 'person', key, at });
        const who = crowd.current.at(x, y);
        if (who && !who.leaving)
            found.push({ kind: 'person', key: who.id, at: [STAND[0] + who.along, STAND[1] - who.back] });
        return found.sort((a, b) => b.at[1] - a.at[1])[0] ?? null;
    };
    const thingAt = (e) => {
        if (!out)
            return null;
        const [x, y] = spot(e);
        const them = movable(x, y);
        if (them?.kind === 'person')
            return { id: 'student', kind: 'poke', x, y, w: 1, h: 1 };
        return zones.current.filter((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h).sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? null;
    };
    const dragging = useRef(null);
    const fingers = useRef(new Map());
    const pinching = useRef(null);
    const inBox = (e) => {
        const r = sceneEl?.parentElement?.getBoundingClientRect();
        return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
    };
    const twoFingers = () => {
        const [a, b] = [...fingers.current.values()];
        return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, spread: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    const dragged = useRef(false);
    const [grabbable, setGrabbable] = useState(false);
    const onMove = (e) => {
        if (fingers.current.has(e.pointerId))
            fingers.current.set(e.pointerId, inBox(e));
        if (pinching.current && fingers.current.size >= 2 && stage) {
            const { mid, spread } = twoFingers();
            const k = spread / Math.max(1, pinching.current.spread);
            if (framing && inFrame) {
                const z = zoomsOf(framing, kit);
                const px = stepOf(z, inFrame.px * k);
                if (px !== inFrame.px) {
                    reframe({ px });
                    pinching.current = { view: WHOLE, mid, spread };
                }
                return;
            }
            if (taller && pinching.current.view.z === 1 && (whole ? k > 1.25 : k < 0.8)) {
                setWhole(!whole);
                pinching.current = { view: WHOLE, mid, spread };
                return;
            }
            if (whole)
                return;
            return zoomTo(pinch(pinching.current, mid, spread, stage));
        }
        const c = carrying.current;
        if (c && out) {
            if (c.id !== e.pointerId)
                return;
            const [x, y] = spot(e);
            const at = [Math.round(x - c.dx), Math.round(y - c.dy)];
            if (!c.moved && Math.hypot(at[0] - c.from[0], at[1] - c.from[1]) < 3)
                return;
            // (Never out of the picture, where they couldn't be got hold of again.)
            const v = out.view;
            c.at = [Math.max(looking.current.pan - v.ox + 6, Math.min(looking.current.pan + v.w - v.ox - 6, at[0])), Math.max(16 - v.oy - looking.current.lift, Math.min(v.h - v.oy - looking.current.lift, at[1]))];
            c.moved = true;
            // People go along with the cursor; an object is only painted in once it's let go of (its outline shows where it'll be).
            if (c.kind === 'person')
                arrange((a) => ({ pins: { ...a.pins, [c.key]: c.at } }));
            return;
        }
        setOnThing(thingAt(e)?.id ?? null);
        if (!out || !fit || !size)
            return;
        setGrabbable(!!movable(...spot(e)));
        const l = looking.current;
        const d = dragging.current;
        if (d?.id === e.pointerId) {
            if (Math.hypot(d.x - e.clientX, d.y - e.clientY) > 6)
                d.moved = true;
            if (!d.moved)
                return;
            if (framing)
                reframe({ x: Math.round(d.frame[0] + (d.x - e.clientX) / fit.scale), y: Math.round(d.frame[1] + (d.y - e.clientY) / fit.scale) });
            else if (zoomRef.current.z > 1 && stage) {
                const { view: to, over, overY } = dragBy(zoomRef.current, e.clientX - d.at.x, e.clientY - d.at.y, stage);
                d.at = { x: e.clientX, y: e.clientY };
                zoomTo(to);
                // As far as the picture goes: there's more of the room to either side.
                if (out.reach)
                    l.drag = Math.max(-1, Math.min(1, l.drag - over / (fit.scale * to.z * out.reach)));
                if (out.rise)
                    l.raised = Math.max(0, Math.min(1, l.raised + overY / (fit.scale * to.z * out.rise)));
            }
            else {
                if (out.reach)
                    l.drag = Math.max(-1, Math.min(1, d.from + (d.x - e.clientX) / (fit.scale * out.reach)));
                if (out.rise)
                    l.raised = Math.max(0, Math.min(1, d.up + (e.clientY - d.y) / (fit.scale * out.rise)));
            }
        }
        else if (e.pointerType === 'mouse' && zoomRef.current.z === 1) {
            const r = e.currentTarget.getBoundingClientRect();
            l.drag = l.raised = 0;
            l.cursor = cursorLooks((e.clientX - r.left) / size.w, 1);
            l.up = cursorRises((e.clientY - r.top) / r.height);
        }
    };
    const onDown = (e) => {
        if (e.pointerType !== 'mouse') {
            fingers.current.set(e.pointerId, inBox(e));
            if (fingers.current.size === 2) {
                // Zooming: whatever the first finger was at, it isn't a tap, and it's put nothing anywhere.
                carrying.current = dragging.current = null;
                dragged.current = true;
                pinching.current = { view: zoomRef.current, ...twoFingers() };
                return;
            }
        }
        dragged.current = false;
        if (carrying.current || dragging.current || (e.pointerType === 'mouse' && e.button !== 0))
            return;
        const [x, y] = out ? spot(e) : [0, 0];
        const them = out && movable(x, y);
        setHeld(them && { kind: them.kind, key: them.key });
        if (them) {
            carrying.current = { kind: them.kind, key: them.key, id: e.pointerId, dx: x - them.at[0], dy: y - them.at[1], from: them.at, at: them.at, moved: false };
            e.currentTarget.setPointerCapture?.(e.pointerId);
            return;
        }
        // (The mouse looks around by itself, unless we're zoomed in.)
        if (e.pointerType === 'mouse' && zoomRef.current.z === 1 && !framing)
            return;
        dragging.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: { x: e.clientX, y: e.clientY }, from: looking.current.drag, up: looking.current.raised, frame: [inFrame?.x ?? 0, inFrame?.y ?? 0], moved: false };
        looking.current.held = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
    };
    const onUp = (e) => {
        if (fingers.current.delete(e.pointerId) && pinching.current) {
            if (fingers.current.size < 2)
                pinching.current = null;
            return;
        }
        const c = carrying.current;
        if (c?.id === e.pointerId) {
            carrying.current = null;
            dragged.current = c.moved;
            if (c.moved && c.kind === 'thing')
                arrange((a) => ({ things: a.things.map((t) => (t.key === c.key ? { ...t, x: c.at[0], y: c.at[1] } : t)) }));
            return;
        }
        if (dragging.current?.id !== e.pointerId)
            return;
        dragged.current = dragging.current.moved;
        dragging.current = null;
        looking.current.held = false;
    };
    const onClick = (e) => {
        const z = dragged.current ? null : thingAt(e);
        if (z?.id === 'student')
            star.current = movable(z.x, z.y)?.key ?? null;
        if (z)
            poke(z);
    };
    // --- putting people and objects in, and taking them out ---
    const putIn = (key) => set({ people: [...now.current.people.filter((k) => k !== key), key] });
    const takeOut = (h) => {
        if (h.kind === 'thing')
            arrange((a) => ({ things: a.things.filter((t) => t.key !== h.key) }));
        else {
            set({ people: now.current.people.filter((k) => k !== h.key) });
            arrange(({ pins: { [h.key]: _, ...pins } }) => ({ pins }));
        }
        setHeld((was) => (same(was, h) ? null : was));
    };
    /** This many: whoever's there already, then whoever's next. */
    const howMany = (n) => set({ people: [...people, ...cast.map((c) => c.key).filter((k) => !people.includes(k))].slice(0, n) });
    const putThing = (id) => {
        const t = newThing(id, kit, arr.things, STAND[0] + Math.round(looking.current.pan));
        arrange((a) => ({ things: [...a.things, t] }));
        setHeld({ kind: 'thing', key: t.key });
    };
    /** The skis or the snowboard that's been picked. */
    const board = held?.kind === 'thing' ? arr.things.find((t) => t.key === held.key && isBoard(t.id)) : undefined;
    const takingOut = useRef(takeOut);
    takingOut.current = takeOut;
    useEffect(() => {
        if (!held)
            return;
        const onKey = (e) => {
            if (carrying.current || e.target?.closest?.('input:not([type=range]):not([type=checkbox]), textarea, select'))
                return;
            if (e.key === 'Escape')
                setHeld(null);
            if (e.key !== 'Delete' && e.key !== 'Backspace')
                return;
            e.preventDefault();
            takingOut.current(held);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [held]);
    // --- as a wallpaper ---
    const { wallpaper } = bandHost();
    const [saving, setSaving] = useState(false);
    const [wrong, setWrong] = useState(null);
    /** A room as it's been arranged; as it is on this page, if it's this one. */
    const sceneOf = (id) => {
        const a = rooms[id] ?? plainRoom(id);
        return wallpaperScene({ title: ORDER.find((k) => k.id === id).label, kit: id, hour: now.current.hour, cycles: a.cycles, flipped: id === kit ? visit.flipped : {}, frame: a.frame, things: a.things, cast: people.map((k) => ({ ...cast.find((c) => c.key === k), at: a.pins[k] ?? null })) });
    };
    const saveWallpaper = async () => {
        if (!wallpaper || !room)
            return;
        setSaving(true);
        setWrong(null);
        try {
            const scene = sceneOf(kit);
            const [code, preview] = await Promise.all([wallpaper.code(), wallpaperPreview(scene)]);
            wallpaper.save(wallpaperFiles(scene, code, preview), `${folderOf(scene)}.zip`);
        }
        catch (e) {
            setWrong(e instanceof Error ? e.message : 'It couldn’t be saved');
        }
        finally {
            setSaving(false);
        }
    };
    // --- the previews ---
    const [taking, setTaking] = useState(null);
    const [notes, setNotes] = useState([]);
    const stopTaking = useRef(null);
    useEffect(() => () => stopTaking.current?.abort(), []);
    const takeThem = async (all) => {
        if (!wallpaper)
            return;
        const list = wantedOf(previews);
        const stop = (stopTaking.current = new AbortController());
        const said = [];
        setNotes([]);
        setTaking({ what: 'Painting the room', done: 0 });
        // (As they are now, whatever's changed meanwhile.)
        const scenes = (all ? ORDER.map((k) => k.id) : [kit]).map(sceneOf);
        let last = '';
        try {
            for (const [i, scene] of scenes.entries()) {
                const progress = (done, what) => {
                    const now = { what: all ? `${i + 1} of ${scenes.length}, ${scene.title}: ${what}` : what, done: (i + done) / scenes.length };
                    // (Said as it changes, not for every frame.)
                    const key = `${Math.floor(now.done * 100)}|${now.what}`;
                    if (key !== last)
                        setTaking(now);
                    last = key;
                };
                try {
                    const { files, notes } = await takePreviews(scene, list.map((preview) => ({ preview, crop: previews.crops[scene.kit]?.[preview.id] })), { bpm: previews.bpm, lively: previews.lively }, { signal: stop.signal, progress });
                    for (const n of notes)
                        if (!said.includes(n))
                            said.push(n);
                    if (files.length)
                        wallpaper.save(files, `${folderFor(scene.kit)}.zip`);
                }
                catch (e) {
                    stop.signal.throwIfAborted();
                    // One room that can't be done mustn't stop the rest.
                    said.push(`${scene.title}: ${e instanceof Error ? e.message : 'they couldn’t be made'}`);
                }
            }
        }
        catch {
            /* stopped */
        }
        finally {
            setTaking(null);
            setNotes(said);
        }
    };
    // Outlines of all that can be touched, and of what's been taken hold of, drawn over the picture, moving with it.
    const over = useRef(null);
    useEffect(() => {
        const el = over.current;
        const ctx = el?.getContext('2d');
        if (!(knobs.zones || held) || !el || !ctx || !out || !fit || !size)
            return;
        const dpr = devicePixelRatio();
        const { w, h } = size;
        [el.width, el.height] = [Math.round(w * dpr), Math.round(h * dpr)];
        let raf = requestAnimationFrame(function draw() {
            raf = requestAnimationFrame(draw);
            const zoom = zoomRef.current;
            const s = fit.scale * zoom.z;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, h);
            ctx.translate(zoom.x, zoom.y);
            ctx.font = '11px monospace';
            if (held) {
                const c = carrying.current;
                const t = held.kind === 'thing' && arranged.current.things.find((q) => q.key === held.key);
                const moved = c && same(c, held) && c.moved ? c.at : null;
                const them = crowd.current.here.find((q) => q.id === held.key);
                const foot = moved ?? pinnedNow.current.find(([k]) => k === held.key)?.[1] ?? (them && [STAND[0] + them.along, STAND[1] - them.back]);
                const b = t ? boxOf(moved ? { ...t, x: moved[0], y: moved[1] } : t, kit) : held.kind === 'person' && foot ? personBox(foot, kit) : null;
                if (b) {
                    ctx.strokeStyle = '#ffffff';
                    ctx.setLineDash([4, 3]);
                    ctx.strokeRect((b.x - looking.current.pan + out.view.ox) * s + 0.5, (b.y + out.view.oy + looking.current.lift) * s + 0.5, b.w * s, b.h * s);
                    ctx.setLineDash([]);
                }
            }
            if (knobs.zones)
                for (const z of zones.current) {
                    const [x, y] = [(z.x - looking.current.pan + out.view.ox) * s, (z.y + out.view.oy + looking.current.lift) * s];
                    ctx.strokeStyle = z.kind === 'flip' ? '#f2c46d' : z.kind === 'sky' ? '#7ecbff' : '#ff6ad5';
                    ctx.strokeRect(x + 0.5, y + 0.5, z.w * s, z.h * s);
                    ctx.fillStyle = 'rgba(0,0,0,0.7)';
                    ctx.fillRect(x, y, ctx.measureText(z.id).width + 6, 14);
                    ctx.fillStyle = ctx.strokeStyle;
                    ctx.fillText(z.id, x + 3, y + 11);
                }
        });
        return () => cancelAnimationFrame(raf);
    }, [knobs.zones, held, kit, out, fit, size]);
    if (!room)
        return (_jsxs("div", { className: "space-y-3 p-10 text-center", children: [_jsxs("p", { children: ["There\u2019s no room called \u201C", kit, "\u201D."] }), _jsx(Link, { to: `${base}/debug`, className: "underline", style: { color: AMBER }, children: "All the rooms" })] }));
    const go = (by) => navigate(`${base}/debug/${ORDER[(at + by + ORDER.length) % ORDER.length].id}`, { replace: true });
    const only = (p) => set({ song: knobs.song === 'off' ? 'beat' : knobs.song, bass: 0, mids: 0, highs: 0, energy: 0, [p]: 0.9 });
    const all = (v) => set({ song: knobs.song === 'off' ? 'beat' : knobs.song, bass: v, mids: v, highs: v, energy: v });
    const near = Math.round(knobs.hour) % TIMES.length;
    const here = things.kit === kit ? things : { list: [], secrets: [] };
    return (_jsxs("div", { ref: boxRef, className: `flex overflow-hidden text-xs text-stone-300 ${wide ? 'flex-row' : 'flex-col'}`, style: { height: 'calc(100dvh - var(--toy-top))', background: BAND_BG }, children: [_jsxs("div", { className: "relative shrink-0 overflow-hidden", style: size ? { width: size.w, height: size.h } : { width: '100%', height: '42%' }, children: [_jsx("div", { ref: setSceneEl, className: "absolute left-0 top-0 h-full w-full", children: _jsx(Picture, { width: out?.view.w ?? CORE_W, height: out?.view.h ?? CORE_H, scenes: scenes, label: room.label, onPointerMove: onMove, onPointerLeave: () => {
                                setOnThing(null);
                                looking.current.cursor = looking.current.up = 0;
                            }, onPointerDown: onDown, onPointerUp: onUp, onPointerCancel: onUp, onClick: onClick, className: "absolute left-0 top-0", style: { touchAction: 'none', cursor: grabbable ? 'grab' : onThing ? 'pointer' : zoomed || framing ? 'move' : 'default', width: '100%', height: '100%' } }) }), framing && inFrame && framedFit && (_jsxs("div", { "aria-hidden": true, className: "pointer-events-none absolute inset-0 overflow-hidden", children: [_jsx("div", { className: "absolute outline outline-1 outline-white/80", style: { left: framedFit.left + (inFrame.x + framedFit.ox) * framedFit.scale, top: framedFit.top + (inFrame.y + framedFit.oy) * framedFit.scale, width: (framing.w / inFrame.px) * framedFit.scale, height: (framing.h / inFrame.px) * framedFit.scale, boxShadow: '0 0 0 9999px rgba(0,0,0,0.62)' }, children: _jsxs("span", { className: "absolute left-0 top-0 max-w-full truncate bg-black/70 px-1.5 py-0.5 font-mono text-[11px] text-stone-100", children: [framing.name, " \u00B7 ", framing.w, "\u00D7", framing.h] }) }), (inFrame.panX > 0 || inFrame.panY > 0) && [-0.5, 0.5].map((k) => (_jsx("div", { className: "absolute outline-dashed outline-1 outline-amber-200/80", style: { left: framedFit.left + (inFrame.x + framedFit.ox + k * inFrame.panX) * framedFit.scale, top: framedFit.top + (inFrame.y + framedFit.oy + k * inFrame.panY) * framedFit.scale, width: (framing.w / inFrame.px) * framedFit.scale, height: (framing.h / inFrame.px) * framedFit.scale } }, k)))] })), (knobs.zones || held) && _jsx("canvas", { ref: over, "aria-hidden": true, className: "pointer-events-none absolute inset-0 h-full w-full" }), zoomed && (_jsxs("button", { type: "button", onClick: () => zoomTo(WHOLE), className: `${PILL} absolute bottom-3 left-3 z-10 bg-black/70`, children: [_jsx(Maximize2, { size: 14 }), " The whole room"] }))] }), _jsxs("aside", { "aria-label": "Controls", className: `min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain border-white/10 bg-[#15131b] p-4 ${wide ? 'border-l' : 'border-t'}`, children: [_jsxs("div", { className: "space-y-3", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsxs(Link, { to: `${base}/debug`, className: PILL, children: [_jsx(ArrowLeft, { size: 14 }), " All the rooms"] }), _jsx("span", { className: "flex-1" }), _jsx("button", { type: "button", onClick: () => go(-1), "aria-label": "The room before", className: PILL, children: _jsx(ChevronLeft, { size: 14 }) }), _jsx("button", { type: "button", onClick: () => go(1), "aria-label": "The next room", className: PILL, children: _jsx(ChevronRight, { size: 14 }) })] }), _jsx("select", { value: kit, "aria-label": "Room", onChange: (e) => navigate(`${base}/debug/${e.target.value}`, { replace: true }), className: "w-full rounded border border-white/10 bg-black/40 px-2 py-2 text-sm text-stone-50 focus:border-amber-300/60 focus:outline-none", children: LISTS.map((g) => (_jsx("optgroup", { label: g.label, children: g.kits.map((k) => (_jsx("option", { value: k.id, children: k.label }, k.id))) }, g.id))) })] }), _jsxs(Block, { title: "Music", children: [_jsx(Choices, { label: "Song", value: knobs.song, of: SONGS, onPick: (song) => set({ song }) }), _jsxs("fieldset", { disabled: knobs.song === 'off', className: "space-y-1.5 disabled:opacity-40", children: [PARTS.map((p) => (_jsx(Slider, { label: p.label, value: knobs[p.id], show: `${Math.round(knobs[p.id] * 100)}%`, onChange: (v) => set({ [p.id]: v }), children: _jsx("button", { type: "button", onClick: () => only(p.id), "aria-label": `Only the ${p.label.toLowerCase()}`, className: "rounded border border-white/10 px-1.5 py-0.5 text-[11px] text-stone-400 hover:border-white/30 hover:text-stone-100", children: "only" }) }, p.id))), knobs.song === 'beat' && _jsx(Slider, { label: "Tempo", value: knobs.bpm, min: 50, max: 200, step: 1, show: String(knobs.bpm), onChange: (bpm) => set({ bpm }) })] }), _jsx("div", { className: "flex flex-wrap gap-2", children: [['Zero', 0], ['Quiet', 0.2], ['Middling', 0.6], ['Loud', 0.95]].map(([label, v]) => (_jsx("button", { type: "button", onClick: () => all(v), className: PILL, children: label }, label))) }), _jsx(Tick, { on: knobs.sways, label: "Rise and fall, as a song\u2019s do", onChange: (sways) => set({ sways }) })] }), _jsxs(Block, { title: "Hour", children: [_jsx(Slider, { label: ['Dawn', 'Day', 'Dusk', 'Night'][near], value: knobs.hour, max: 3.99, show: knobs.hour.toFixed(1), onChange: (hour) => set({ hour, runs: false }), children: _jsx("button", { type: "button", onClick: () => set({ runs: !knobs.runs }), "aria-label": knobs.runs ? 'Stop the day' : 'Let the day go by', className: PILL, children: knobs.runs ? _jsx(Pause, { size: 12 }) : _jsx(Play, { size: 12 }) }) }), _jsx(Choices, { label: "Go to", value: Number.isInteger(knobs.hour) ? knobs.hour : -1, of: ['Dawn', 'Day', 'Dusk', 'Night'].map((label, id) => ({ id, label })), onPick: (hour) => set({ hour, runs: false }) })] }), _jsxs(Block, { title: "People", children: [_jsx(Choices, { label: "How many", value: people.length, of: [0, 1, 2, 3, 4].map((id) => ({ id, label: String(id) })), onPick: howMany }), _jsx(There, { list: people.map((key) => ({ key, label: cast.find((c) => c.key === key).name })), kind: "person", held: held, onHold: setHeld, onRemove: takeOut }), people.length < Math.min(MOST_PEOPLE, cast.length) && (_jsxs("select", { value: "", "aria-label": "Put somebody in", onChange: (e) => putIn(e.target.value), className: "w-full rounded border border-white/10 bg-black/40 px-2 py-1.5 text-stone-200 focus:border-amber-300/60 focus:outline-none", children: [_jsx("option", { value: "", disabled: true, children: "Put somebody in\u2026" }), [['Your class', students], ['Stand-ins', CAST]].map(([label, who]) => {
                                        const rest = who.filter((c) => !people.includes(c.key));
                                        return rest.length ? (_jsx("optgroup", { label: label, children: rest.map((c) => (_jsx("option", { value: c.key, children: c.name }, c.key))) }, label)) : null;
                                    })] })), people.length > 0 && _jsx("p", { className: "text-stone-400", children: "Drag somebody in the picture to stand them anywhere." }), pinned.length > 0 && (_jsxs("button", { type: "button", onClick: () => arrange(() => ({ pins: {} })), className: PILL, children: [_jsx(RotateCcw, { size: 14 }), " Back to the middle"] }))] }), _jsxs(Block, { title: "Objects", children: [_jsx(There, { list: arr.things.map((t) => ({ key: t.key, label: OBJECTS.find((o) => o.id === t.id).label })), kind: "thing", held: held, onHold: setHeld, onRemove: takeOut }), board && _jsx(BoardEditor, { kind: board.id, finish: board.finish ?? PLAIN, onChange: (finish) => arrange((a) => ({ things: a.things.map((q) => (q.key === board.key ? { ...q, finish } : q)) })) }, board.key), _jsx("div", { role: "group", "aria-label": "Put an object in", className: "flex flex-wrap gap-1.5", children: OBJECTS.map((o) => (_jsxs("button", { type: "button", disabled: arr.things.length >= MOST_THINGS || (o.id === 'string-lights' && arr.things.some((t) => t.id === o.id)), onClick: () => putThing(o.id), className: "flex items-center gap-1 rounded border border-white/10 px-2 py-1 text-stone-300 hover:border-white/30 disabled:opacity-40", children: [_jsx(Plus, { size: 11 }), " ", o.label] }, o.id))) }), _jsx("p", { className: "text-stone-400", children: "Drag them where you want them. Click skis or a snowboard to change how they look. Delete takes out the one you last clicked. What\u2019s part of the room itself stays." }), arr.things.length > 1 && (_jsxs("button", { type: "button", onClick: () => arrange(() => ({ things: [] })), className: PILL, children: [_jsx(X, { size: 14 }), " Take them all out"] }))] }), wallpaper && (_jsx(PreviewsPanel, { kit: kit, value: previews, onChange: setPreviews, open: framing?.id ?? null, onOpen: (id) => {
                            setFramingId(id);
                            if (id)
                                set({ framed: false });
                        }, hour: knobs.hour, rooms: ORDER.length, busy: taking, onTake: (all) => void takeThem(all), onCancel: () => stopTaking.current?.abort(), notes: notes })), wallpaper && (_jsxs(Block, { title: "Wallpaper", children: [_jsx(Tick, { on: knobs.framed, label: "Show what will be in it", onChange: (framed) => {
                                    setFramingId(null);
                                    set({ framed });
                                } }), knobs.framed && (_jsxs(_Fragment, { children: [_jsx(Slider, { label: "Across", value: range.at[0] - fx, min: range.at[0] - range.x[1], max: range.at[0] - range.x[0], step: 1, show: String(range.at[0] - fx), onChange: (v) => arrange((a) => ({ frame: [range.at[0] - v, a.frame[1]] })) }), _jsx(Slider, { label: "Up", value: fy - range.at[1], min: range.y[0] - range.at[1], max: range.y[1] - range.at[1], step: 1, show: String(fy - range.at[1]), onChange: (v) => arrange((a) => ({ frame: [a.frame[0], range.at[1] + v] })) })] })), _jsx(Tick, { on: cycles > 0, label: "Day and night go by", onChange: (on) => setCycles(on ? usual.current : 0) }), _jsx(Slider, { label: "Per hour", value: cycles, max: MOST_CYCLES, step: 1, show: cycles ? String(cycles) : 'Off', onChange: setCycles }), cycles > 0 && (_jsx("p", { className: "tabular-nums text-stone-400", children: knobs.runs ? 'Sped up just now: stop the day, under Hour, to see it at this pace.' : `A whole day takes ${spell(3600 / cycles)}, as it’s going by here. ${['Dawn', 'Day', 'Dusk', 'Night'][(Math.floor(knobs.hour) + 1) % TIMES.length]} in ${spell((Math.floor(knobs.hour) + 1 - knobs.hour) / cycled(cycles, 1))}.` })), _jsxs("button", { type: "button", onClick: () => void saveWallpaper(), disabled: saving, className: `${PILL} border-amber-300/60 text-amber-100`, children: [saving ? _jsx(Loader2, { size: 14, className: "animate-spin" }) : _jsx(Download, { size: 14 }), " ", saving ? 'Exporting…' : 'Export to Wallpaper Engine'] }), wrong && (_jsx("p", { role: "alert", className: "text-red-300", children: wrong })), _jsx("p", { className: "text-stone-400", children: "The room as it is now: its hour (where the days begin, if they go by), people, objects, and what\u2019s switched on. It moves to whatever your computer\u2019s playing. How to add it is in the ZIP." })] })), _jsxs(Block, { title: "Things to touch", children: [_jsx(Tick, { on: knobs.zones, label: "Outline them in the room", onChange: (z) => set({ zones: z }) }), _jsx("div", { className: "flex flex-wrap gap-1.5", children: here.list.map((z) => (_jsx("button", { type: "button", "aria-pressed": z.kind === 'flip' ? !!visit.flipped[z.id] : undefined, title: z.kind === 'flip' ? 'Stays switched' : z.kind === 'sky' ? 'Moves the hour on' : 'Just moves', onClick: () => poke(zones.current.find((q) => q.id === z.id) ?? z), className: `rounded border px-2 py-1 ${visit.flipped[z.id] ? 'border-amber-300 bg-amber-300/10 text-amber-100' : onThing === z.id ? 'border-white/50 text-white' : 'border-white/10 text-stone-300 hover:border-white/30'}`, children: z.id }, z.id))) }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [here.secrets.map((ids) => (_jsxs("button", { type: "button", onClick: () => reveal(ids), title: ids.join(', then '), className: PILL, children: [_jsx(Sparkles, { size: 14, className: "text-amber-200" }), " Show what\u2019s hidden"] }, ids.join()))), _jsxs("button", { type: "button", onClick: () => setAgain((v) => v + 1), className: PILL, children: [_jsx(RotateCcw, { size: 14 }), " Put it all back"] })] })] }), _jsx(Meter, {})] })] }));
}
/** For tests: as if just opened. */
export const forgetKnobs = () => void (kept = FRESH);
