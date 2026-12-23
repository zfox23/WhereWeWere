import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — one student's page: them in their room, filling the window,
 * and over it their story (the LLM's draft, edited in place), the music and
 * numbers that made them, a margin note only the user writes, and play
 * buttons for their songs (the one their mix is on shows how far it's got,
 * and pauses it; another crossfades to that song). On a wide screen that's a panel on the right, the
 * student standing in the room to its left; on a narrow one it's a sheet
 * that slides up from the bottom, the student kept in view above it. The
 * room starts at the time of day they were drafted with; scrolling their page
 * moves it on, through night and day, the sun and moon crossing the sky.
 * The room is wider than the picture: the cursor, a dragging finger or a
 * tilted phone looks around it (look.ts).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, ChevronUp, ExternalLink, Pause, PenLine, Play, RefreshCw, Search, Smartphone } from 'lucide-react';
import { albumArtUrl } from './media';
import { INSTRUMENTS, STORY_SECTIONS } from '../core/catalog';
import { effectiveItems } from '../core/state';
import { SongMix, requestSound, takeHandoff } from './audio';
import { SoundControl } from './SoundControl';
import { displayName, eraOf, hourLabel, n, playlistOf } from './format';
import { Rich, RichLine } from './Rich';
import { Strip } from './Strip';
import { JobStatusLine, WriteButton } from './ClassroomPage';
import { Pickers } from './Pickers';
import { GuestForm } from './GuestForm';
import { InlineConfirm } from './InlineConfirm';
import { bandApi } from './api';
import { PixelCanvas } from './PixelCanvas';
import { AppLink, ArtistList, albumTo, artistTo, dayTo, genreTo, songTo } from './links';
import { CORE_H, CORE_W, STAND, TIMES, easeHours, hoursScrolled, musicOf, newVisit, timeOf, touch } from './art/stage';
import { Painter } from './painter';
import { devicePixelRatio, fitArt, useBoxSize } from './fit';
import { cursorLooks, glide, outlook, strollTo, tiltLooks, useTilt, viewOf } from './look';
import { fallbackPalette } from './palette';
import { AMBER, HAND, STORY } from './theme';
import { useBandContext } from './useBand';
import { bandHost, isExported } from './host';
import { Guestbook, useGuestbook } from './Guestbook';
/** Wide enough for the side panel (CSS px), and the panel's width. */
const WIDE = 900;
const PANEL_W = 420;
/** On a narrow screen: the share of the height kept for the room above the sheet, and how much of the sheet peeks up at first (CSS px). */
const ROOM_SHARE = 0.42;
const PEEK = 148;
/** What's been switched or touched in each student's room, for as long as the app is open. */
const visits = new Map();
const visitOf = (id) => {
    let v = visits.get(id);
    if (!v)
        visits.set(id, (v = newVisit()));
    return v;
};
/** A ring round a play button, filling as the song plays (drawn straight to the SVG, not through React). */
function ProgressRing({ mix, songKey }) {
    const arc = useRef(null);
    useEffect(() => {
        let raf = 0;
        const tick = () => {
            const now = mix.now();
            const frac = now && now.key === songKey && Number.isFinite(now.duration) && now.duration > 0 ? Math.min(1, now.t / now.duration) : 0;
            arc.current?.setAttribute('stroke-dashoffset', String(RING_C * (1 - frac)));
            raf = requestAnimationFrame(tick);
        };
        tick();
        return () => cancelAnimationFrame(raf);
    }, [mix, songKey]);
    return (_jsxs("svg", { "aria-hidden": true, viewBox: "0 0 36 36", className: "pointer-events-none absolute inset-0 h-full w-full -rotate-90", children: [_jsx("circle", { cx: "18", cy: "18", r: RING_R, fill: "none", stroke: "rgba(255,255,255,0.12)", strokeWidth: "2" }), _jsx("circle", { ref: arc, cx: "18", cy: "18", r: RING_R, fill: "none", stroke: AMBER, strokeWidth: "2", strokeLinecap: "round", strokeDasharray: RING_C, strokeDashoffset: RING_C })] }));
}
const RING_R = 16;
const RING_C = 2 * Math.PI * RING_R;
function SongRow({ song, state, mix, onToggle }) {
    return (_jsxs("li", { className: "flex items-center gap-3", children: [_jsx(AppLink, { to: albumTo(song.album_ref, song.art_id), title: song.album ? `Open ${song.album}` : undefined, className: "shrink-0", children: song.art_id ? (_jsx("img", { src: albumArtUrl(song.art_id), alt: "", className: "h-9 w-9 rounded object-cover", style: { imageRendering: 'auto' } })) : (_jsx("div", { className: "h-9 w-9 rounded bg-white/5" })) }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("div", { className: "truncate text-stone-100", children: _jsx(AppLink, { to: songTo(song.song_key), children: song.title }) }), _jsxs("div", { className: "truncate text-stone-500", children: [_jsx(ArtistList, { names: song.artists }), song.plays > 0 && ` · ${n(song.plays)} plays`] })] }), song.preview ? (_jsxs("button", { type: "button", onClick: onToggle, "aria-label": state === 'playing' ? `Pause ${song.title}` : state === 'paused' ? `Carry on with ${song.title}` : `Play a preview of ${song.title}`, "aria-pressed": state ? state === 'playing' : undefined, className: `relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-200 hover:text-amber-200 ${state ? '' : 'border border-white/15 hover:border-amber-300'}`, children: [state && _jsx(ProgressRing, { mix: mix, songKey: song.song_key }), state === 'playing' ? _jsx(Pause, { size: 14 }) : _jsx(Play, { size: 14 })] })) : isExported() ? null : (_jsx("span", { className: "text-[10px] text-stone-600", children: song.looked_up ? 'no preview' : 'looking…' }))] }));
}
/** Text that is read normally and edited in place in edit mode (saved on blur). */
function EditableText({ value, editing, multiline, placeholder, onSave, className, style, read, }) {
    const [draft, setDraft] = useState(value);
    useEffect(() => setDraft(value), [value]);
    if (!editing) {
        if (value && read)
            return _jsx(_Fragment, { children: read });
        return value ? (_jsx("div", { className: className, style: style, children: multiline ? value.split(/\n{2,}/).map((p, i) => _jsx("p", { className: "mb-2 last:mb-0 whitespace-pre-line", children: p }, i)) : value })) : (_jsx("div", { className: `${className ?? ''} italic text-stone-600`, style: style, children: placeholder }));
    }
    const common = {
        value: draft,
        placeholder,
        onChange: (e) => setDraft(e.target.value),
        onBlur: () => draft !== value && onSave(draft),
        className: `w-full rounded border border-white/10 bg-black/30 px-2 py-1 focus:border-amber-300/60 focus:outline-none ${className ?? ''}`,
        style,
    };
    return multiline ? _jsx("textarea", { rows: Math.max(3, Math.ceil(draft.length / 70)), ...common }) : _jsx("input", { ...common });
}
function Facts({ m }) {
    const s = m.stats;
    const plain = [
        ['Plays', n(s.plays)],
        ['Hours', n(Math.round(s.hours))],
        ['Songs', n(s.songs)],
        ['Artists', n(s.artists)],
        ['Days with music', n(s.days)],
    ];
    const rows = [...plain];
    if (s.busiest_day)
        rows.push([
            'Busiest day',
            _jsxs(AppLink, { to: dayTo(s.busiest_day.date), title: "That day's summary", children: [new Date(`${s.busiest_day.date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }), " (", n(s.busiest_day.plays), ")"] }, "day"),
        ]);
    if (s.peak_hour !== null)
        rows.push(['Usually around', hourLabel(s.peak_hour)]);
    return (_jsx("dl", { className: "grid grid-cols-2 gap-x-4 gap-y-1", children: rows.map(([k, v]) => (_jsxs("div", { className: "contents", children: [_jsx("dt", { className: "text-stone-500", children: k }), _jsx("dd", { className: "text-right tabular-nums text-stone-200", children: v })] }, k))) }));
}
const lines = (v) => v.split('\n').map((l) => l.trim()).filter(Boolean);
const field = 'w-full rounded border border-white/10 bg-black/30 px-2 py-1 text-xs text-stone-200 focus:border-amber-300/60 focus:outline-none';
/** Several lines edited as one text, saved when it's left. */
function LinesField({ label, hint, value, onSave }) {
    const [draft, setDraft] = useState(value);
    useEffect(() => setDraft(value), [value]);
    return (_jsxs("label", { className: "block space-y-1 text-xs", children: [_jsx("span", { className: "text-stone-400", children: label }), _jsx("textarea", { className: field, rows: Math.max(2, Math.min(12, draft.split('\n').length + 1)), value: draft, placeholder: hint, onChange: (e) => setDraft(e.target.value), onBlur: () => draft !== value && onSave(draft) })] }));
}
/** "The data that made it fit", behind a button; the margin note beside it, where it's somebody else's to read. */
function Reveal({ data, note, members, self, mine }) {
    const [open, setOpen] = useState(false);
    if (!data && !note)
        return null;
    return (_jsxs("section", { className: "space-y-3", children: [_jsxs("button", { type: "button", "aria-expanded": open, onClick: () => setOpen(!open), className: "flex w-full items-center justify-center gap-2 rounded px-3 py-2 text-xs font-semibold text-stone-900", style: { background: AMBER }, children: [open ? _jsx(ChevronUp, { size: 14 }) : _jsx(Search, { size: 14 }), open ? 'Hide the data' : 'Reveal the data that made it fit'] }), open && data && (_jsxs("div", { children: [_jsxs("h2", { className: "mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-500", children: ["The data that made it fit", mine ? ' · only you see this' : ''] }), _jsx(Rich, { text: data, members: members, self: self, className: "text-xs leading-relaxed text-stone-300" })] })), open && note && (_jsxs("div", { className: "rotate-[-0.6deg] rounded bg-[#f3e7b9] px-4 py-3 text-[#3b3226] shadow-lg", children: [_jsx("div", { className: "text-[10px] uppercase tracking-[0.2em] text-[#8a7a55]", children: "Margin note" }), _jsx("p", { className: "mt-1 whitespace-pre-line text-xl leading-snug", style: { fontFamily: HAND }, children: note })] }))] }));
}
function MoodsEditor({ moods, onSave }) {
    const text = moods.map(([w, k]) => `${w} ${k}`).join(', ');
    const [draft, setDraft] = useState(text);
    useEffect(() => setDraft(text), [text]);
    return (_jsx("input", { value: draft, onChange: (e) => setDraft(e.target.value), onBlur: () => {
            if (draft === text)
                return;
            const parsed = draft
                .split(',')
                .map((part) => part.trim().match(/^(.+?)\s*([1-5])?$/))
                .filter((x) => !!x && !!x[1])
                .map((x) => [x[1].trim(), Number(x[2] ?? 3)]);
            onSave(parsed);
        }, placeholder: "wistful 4, restless 3", "aria-label": "Moods (word and strength 1\u20135)", className: "w-full rounded border border-white/10 bg-black/30 px-2 py-1 text-xs focus:border-amber-300/60 focus:outline-none" }));
}
export default function StudentPage() {
    const { id = '' } = useParams();
    const navigate = useNavigate();
    const { source, readOnly, view, error, palettes, patchCharacter, draft, job, setEditing, setView, seed, ...band } = useBandContext();
    // An exported copy, and somebody else's class, are for reading: no editing, writing or links into the app.
    const editing = band.editing && !readOnly;
    const book = useGuestbook(view, source);
    const { links } = bandHost();
    const [editingGuest, setEditingGuest] = useState(false);
    const [confirmRemove, setConfirmRemove] = useState(false);
    // With sound on, the student's songs play one into the next; a play button
    // crossfades to its song. Come from the classroom, the song heard from
    // them there plays on.
    const mix = useMemo(() => {
        const mx = new SongMix();
        const h = takeHandoff(id);
        if (h)
            mx.adopt(h);
        return mx;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => () => mix.destroy(), [mix]);
    useEffect(() => {
        window.scrollTo?.(0, 0);
    }, [id]);
    // Which song the mix is on, for its play button (the ring follows it on its own).
    const [now, setNow] = useState(null);
    const readNow = useCallback(() => {
        const cur = mix.now();
        setNow((p) => (cur ? (p && p.key === cur.key && p.paused === cur.paused ? p : { key: cur.key, paused: cur.paused }) : null));
    }, [mix]);
    useEffect(() => {
        const t = setInterval(readNow, 250);
        return () => clearInterval(t);
    }, [readNow]);
    const members = view?.members ?? [];
    const index = members.findIndex((m) => m.id === id);
    const m = members[index];
    // This visit's running order (the classroom's, so a song carried over goes on to the same next one).
    const mixKeys = m ? playlistOf(m, seed).join('\n') : '';
    useEffect(() => mix.setSongs(mixKeys ? mixKeys.split('\n') : []), [mix, mixKeys]);
    const eras = members.filter((x) => x.kind === 'era');
    const name = m ? displayName(m, Math.max(0, eras.indexOf(m))) : 'Band Class';
    bandHost().usePageTitle(name);
    const palette = (m && palettes.get(m.id)) ?? fallbackPalette(id);
    const character = m?.character;
    // The room fills the box; the student stands in the part the panel (or sheet) and the nav leave free.
    const [boxRef, box] = useBoxSize();
    const [navRef, nav] = useBoxSize();
    const wide = !!box && box.w >= WIDE;
    const roomH = box ? (wide ? box.h : Math.round(box.h * ROOM_SHARE)) : 0;
    const fit = useMemo(() => {
        if (!box)
            return null;
        const top = nav?.h ?? 0;
        const free = wide ? { x: 0, y: top, w: box.w - PANEL_W, h: box.h - top } : { x: 0, y: top, w: box.w, h: Math.max(40, roomH - top) };
        return fitArt(CORE_W, CORE_H, box.w, box.h, free, devicePixelRatio());
    }, [box, nav, wide, roomH]);
    // The room goes on past the picture, to either side.
    const out = useMemo(() => (fit && box ? outlook(fit, wide ? box.w - PANEL_W : box.w) : null), [fit, box, wide]);
    const frame = out?.world;
    // The room, as they left it or as the visitor has: painted again when something's switched.
    // Only the time of day starts over each time their page is opened.
    const visit = useMemo(() => {
        const v = visitOf(id);
        v.time = null;
        return v;
    }, [id]);
    const [rev, setRev] = useState(0);
    // Times of day gone by, for how far their page is scrolled.
    const hoursRef = useRef(0);
    // The hour as it's shown (0 dawn, 1 day, 2 dusk, 3 night), gliding after it, so the sun never jumps.
    const shownRef = useRef(null);
    useLayoutEffect(() => void (shownRef.current = null), [id]);
    // Painting it is done off the page; what's switched in it, or a new look, is painted in when it's ready.
    const painter = useRef(null);
    useEffect(() => {
        const p = (painter.current = new Painter());
        return () => p.end();
    }, []);
    const paintedFor = useRef('');
    useEffect(() => {
        if (!character || !frame)
            return;
        const hour = shownRef.current?.hour ?? TIMES.indexOf(timeOf(character, visit));
        const what = `${id}|${frame.w}|${frame.h}`;
        void painter.current?.set({ character, pal: palette, seed: index, world: frame, flipped: { ...visit.flipped } }, hour, paintedFor.current !== what);
        paintedFor.current = what;
    }, [id, character, palette, index, frame, visit, rev]);
    // What the last frame showed that can be touched, and how much of the picture isn't under the sheet (CSS px).
    const touchRef = useRef([]);
    const clearRef = useRef(Infinity);
    // Looking around: how far each way of doing it says to (-1..1 of what there is), and where the view has got to (px).
    const looking = useRef({ cursor: 0, drag: 0, tilt: 0, pan: 0, along: 0, held: false });
    useLayoutEffect(() => void (looking.current = { cursor: 0, drag: 0, tilt: looking.current.tilt, pan: 0, along: 0, held: false }), [id]);
    const tilt = useTilt((degrees) => {
        looking.current.tilt = tiltLooks(degrees, 1);
        livelyFor(500);
    });
    // They dance, and the room moves, to whatever of theirs is playing (a play button's song, else their mix).
    const lookRef = useRef(0);
    const draw = useCallback((_tick, still) => {
        const m = still ? musicOf(null, 0) : musicOf(mix.hearing(), performance.now() / 1000, visit.poked, visit.flow);
        const target = TIMES.indexOf(timeOf(character, visit)) + hoursRef.current;
        const at = performance.now() / 1000;
        const was = shownRef.current;
        const hour = still || !was ? target % TIMES.length : easeHours(was.hour, target, Math.min(0.25, at - was.at));
        shownRef.current = { hour, at };
        // Where we're looking, and the student coming along.
        const l = looking.current;
        const dt = was ? Math.min(0.25, at - was.at) : 0;
        const aim = Math.max(-1, Math.min(1, l.cursor + l.drag + l.tilt));
        if (out)
            l.pan = still ? aim * out.reach : glide(l.pan, aim * out.reach, dt, l.held ? 0.05 : 0.16);
        const stroll = out ? strollTo(out, l.pan, l.along) : { along: 0, walk: 0, stride: 0 };
        l.along = stroll.along;
        const who = { ...stroll, look: still ? 0 : lookRef.current, walk: still ? 0 : stroll.walk };
        const seen = out ? viewOf(out, l.pan) : undefined;
        if (seen)
            seen.h = Math.max(1, Math.min(seen.h, Math.ceil(clearRef.current / fit.scale)));
        const { since: _, ...music } = m;
        const keep = (f) => {
            if (f)
                touchRef.current = f.touch;
            return f && f.px;
        };
        const got = painter.current?.shoot({ hour, music, poked: { ...visit.poked }, who, view: seen }) ?? null;
        return got instanceof Promise ? got.then(keep) : keep(got);
    }, [character, mix, visit, out, fit]);
    // Things in the room answer a touch: lamps, curtains, pets, the sun and moon, and the student.
    const [onThing, setOnThing] = useState(false);
    const [lively, setLively] = useState(false);
    const livelyTimer = useRef(null);
    const livelyUntil = useRef(0);
    useEffect(() => () => void (livelyTimer.current && clearTimeout(livelyTimer.current)), []);
    /** Paint more often for `ms` (or for longer, if already asked to). */
    const livelyFor = (ms) => {
        livelyUntil.current = Math.max(livelyUntil.current, performance.now() + ms);
        setLively(true);
        if (livelyTimer.current)
            clearTimeout(livelyTimer.current);
        livelyTimer.current = setTimeout(() => setLively(false), livelyUntil.current - performance.now());
    };
    const thingAt = (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const f = out?.view ?? { w: CORE_W, h: CORE_H, ox: 0, oy: 0 };
        const { pan, along } = looking.current;
        const x = ((e.clientX - r.left) / r.width) * f.w - f.ox + pan;
        const y = ((e.clientY - r.top) / r.height) * f.h - f.oy;
        if (Math.abs(x - STAND[0] - along) < 26 && y > STAND[1] - 78 && y < STAND[1] + 2)
            return { thing: { id: 'student', kind: 'poke', x, y, w: 1, h: 1 }, x };
        const hit = touchRef.current.filter((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h).sort((a, b) => a.w * a.h - b.w * b.h);
        return { thing: hit[0] ?? null, x };
    };
    const onRoomMove = (e) => {
        const { thing, x } = thingAt(e);
        setOnThing(!!thing);
        const at = STAND[0] + looking.current.along;
        lookRef.current = Math.abs(x - at) < 40 ? 0 : x < at ? -1 : 1;
        if (!out)
            return;
        const l = looking.current;
        const d = dragging.current;
        if (d?.id === e.pointerId) {
            // The room comes with the finger, and stays where it's let go.
            const by = (d.x - e.clientX) / (fit.scale * out.reach);
            if (Math.abs(d.x - e.clientX) > 6)
                d.moved = true;
            if (d.moved)
                l.drag = Math.max(-1 - l.tilt, Math.min(1 - l.tilt, d.from + by));
        }
        else if (e.pointerType === 'mouse') {
            const r = e.currentTarget.getBoundingClientRect();
            // (A drag before it, on a screen with both, is let go of.)
            l.drag = 0;
            l.cursor = cursorLooks((e.clientX - r.left) / ((out.free.to - out.free.from) * fit.scale), 1);
        }
        else
            return;
        livelyFor(900);
    };
    const dragging = useRef(null);
    const dragged = useRef(false);
    const onRoomDown = (e) => {
        dragged.current = false;
        if (e.pointerType === 'mouse' || dragging.current)
            return;
        dragging.current = { id: e.pointerId, x: e.clientX, from: looking.current.drag, moved: false };
        looking.current.held = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
    };
    const onRoomUp = (e) => {
        if (dragging.current?.id !== e.pointerId)
            return;
        dragged.current = dragging.current.moved;
        dragging.current = null;
        looking.current.held = false;
    };
    const onRoomClick = (e) => {
        // (A drag that ends on a lamp isn't a touch of it.)
        if (dragged.current)
            return;
        const { thing } = thingAt(e);
        if (!thing || !character)
            return;
        touch(visit, thing, timeOf(character, visit), performance.now() / 1000);
        if (thing.kind !== 'poke')
            setRev((v) => v + 1);
        // Smooth for as long as what was touched is moving.
        livelyFor(8000);
    };
    /** What scrolls: the panel, or the sheet. */
    const scrollRef = useRef(null);
    const sheetGap = box ? Math.max(0, box.h - roomH - PEEK) : 0;
    // Sliding the sheet up isn't reading yet: the hours start once it's up.
    const readHours = useCallback(() => {
        const el = scrollRef.current;
        const gap = wide ? 0 : sheetGap;
        hoursRef.current = el ? hoursScrolled(el.scrollTop - gap, el.scrollHeight - el.clientHeight - gap) : 0;
        // What the sheet covers needn't be painted.
        clearRef.current = wide || !box ? Infinity : Math.max(roomH, box.h - PEEK - (el?.scrollTop ?? 0)) + 24;
    }, [wide, sheetGap, box, roomH]);
    useLayoutEffect(readHours, [readHours, id]);
    const onScroll = (e) => {
        // (A text box scrolling inside the page isn't the page.)
        if (e.target !== e.currentTarget)
            return;
        readHours();
        livelyFor(1200);
    };
    const [listening, setListening] = useState(false);
    const instrument = useMemo(() => (character ? effectiveItems('instruments', view.state.catalog).find((i) => i.id === character.instrument)?.label ?? INSTRUMENTS[0].label : ''), [character, view]);
    if (error && !view)
        return _jsx("p", { className: "p-10 text-center text-red-300", children: error });
    if (!view)
        return _jsx("p", { className: "p-10 text-center text-stone-500", children: "Finding them\u2026" });
    if (!m || !character)
        return (_jsxs("div", { className: "p-10 text-center space-y-3", children: [_jsx("p", { children: "Nobody by that name in this class (the eras may have moved)." }), _jsx(Link, { to: "..", relative: "path", className: "underline", style: { color: AMBER }, children: "Back to the classroom" })] }));
    const save = (patch) => patchCharacter(m.id, patch);
    const running = !!job && ['pending', 'running'].includes(job.status);
    const redraft = (fields) => draft({ ids: [m.id], fields, force: true });
    const prev = members[index - 1];
    const next = members[index + 1];
    const small = m.kind === 'interlude';
    // Someone put in by hand has the parts they were given; the rest of the class has the usual four.
    const has = (s) => !!character.sections[s];
    const sections = STORY_SECTIONS.filter((s) => (m.kind === 'junior' ? s.id === 'who' : small ? s.id === 'who' || s.id === 'ending' : true) && (editing || !m.cast || s.id === 'who' || has(s.id)));
    const heading = (s) => character.headings[s.id] ?? (small && m.cast ? 'What happened' : s.label);
    /** The mix's song: pause or carry on. Another: crossfade to it (turning the sound on, if it's off). */
    const toggleSong = (key) => {
        const cur = mix.now();
        if (cur?.key === key) {
            if (cur.paused)
                mix.resume();
            else
                mix.pause();
        }
        else {
            mix.playNow(key);
            if (!mix.playing)
                requestSound();
        }
        readNow();
    };
    const strip = members.length > 1 ? _jsx(Strip, { members: members, palettes: palettes, current: m.id }) : null;
    const panel = (_jsxs("div", { className: "space-y-6 px-5 py-5 sm:px-6", children: [!wide && strip, _jsxs("div", { children: [_jsx("p", { className: "text-[11px] uppercase tracking-[0.25em] text-stone-500", children: [
                            m.kind === 'interlude' ? (m.cast ? 'Interlude' : 'In the hallway') : m.kind === 'guest' ? 'Guest performer' : m.kind === 'junior' ? 'Junior member' : `Student ${eras.indexOf(m) + 1} of ${eras.length}`,
                            eraOf(m),
                        ].filter(Boolean).join(' · ') }), _jsx(EditableText, { value: character.name, editing: editing, placeholder: running ? 'Being written…' : 'No name yet', onSave: (v) => save({ name: v }), className: "mt-1 text-2xl sm:text-3xl font-semibold text-stone-50" }), _jsx(EditableText, { value: character.title, editing: editing, placeholder: "A title, like \u201Cthe one with the borrowed headphones\u201D", onSave: (v) => save({ title: v }), className: "mt-1 italic text-stone-400", style: { fontFamily: STORY } }), !small && !character.details.some(([k]) => k === 'Instrument') && _jsxs("p", { className: "mt-2 text-xs text-stone-400", children: ["Plays the ", instrument.toLowerCase()] }), character.details.length > 0 && !editing && (_jsx("dl", { className: "mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs leading-snug", children: character.details.map(([k, v]) => (_jsxs("div", { className: "contents", children: [_jsx("dt", { className: "text-stone-500", children: k }), _jsx("dd", { className: "text-stone-200", children: _jsx(RichLine, { text: v, members: members, self: m.id }) })] }, k))) })), editing && (_jsxs("div", { className: "mt-3 space-y-2", children: [_jsx(LinesField, { label: "Details, one to a line", hint: 'Familiar: a phone with opinions\nAlignment: Restless, brave', value: character.details.map(([k, v]) => `${k}: ${v}`).join('\n'), onSave: (v) => save({ details: lines(v).map((l) => l.match(/^([^:]{1,40}):\s*(.+)$/)).filter((x) => !!x).map((x) => [x[1].trim(), x[2].trim()]) }) }), _jsx(LinesField, { label: "In a line, for the card over their name elsewhere", hint: "Mends bells, and rings them for a light across the water.", value: character.blurb, onSave: (v) => save({ blurb: v.replace(/\s*\n\s*/g, ' ') }) }), _jsx(LinesField, { label: "Highlights for their card in the classroom, one to a line (empty: from the music)", hint: m.auto?.highlights.join('\n') ?? '', value: character.highlights.join('\n'), onSave: (v) => save({ highlights: lines(v) }) }), _jsx(LinesField, { label: "The data that made it fit (empty: written from the music)", hint: m.auto?.data ?? '', value: character.data, onSave: (v) => save({ data: v }) })] })), editing && m.kind === 'junior' && (_jsx("div", { className: "mt-2 flex flex-wrap items-center gap-3 text-xs", children: confirmRemove ? (_jsx(InlineConfirm, { message: "Remove them and their story?", confirmLabel: "Remove", onConfirm: async () => {
                                setView(await bandApi.removeCast(m.id));
                                navigate('..', { relative: 'path' });
                            }, onCancel: () => setConfirmRemove(false) })) : (_jsx("button", { type: "button", onClick: () => setConfirmRemove(true), className: "text-red-300/80 underline decoration-red-300/30 hover:text-red-200", children: "Remove this junior" })) })), editing && m.cast && _jsx(LinesField, { label: "Their era, in words", hint: "born one spring", value: m.cast.era, onSave: async (v) => setView(await bandApi.setEra(m.id, v.replace(/\s*\n\s*/g, ' '))) })] }), editing ? (_jsx(MoodsEditor, { moods: character.moods, onSave: (moods) => save({ moods }) })) : (character.moods.length > 0 && (_jsx("ul", { className: "flex flex-wrap gap-1.5 text-xs", children: character.moods.map(([w, k]) => (_jsxs("li", { className: "rounded-full border border-white/10 px-2 py-0.5 text-stone-300 first-letter:uppercase", children: [w, " ", _jsx("span", { className: "text-amber-200/80", children: '●'.repeat(k) })] }, w))) }))), !readOnly && (_jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx(WriteButton, { ids: [m.id], label: character.drafted_at ? 'Redraft this student' : 'Write this student' }), links && (_jsxs("a", { href: links.span.to(m.from, m.to), target: "_blank", rel: "noopener noreferrer", className: "flex items-center gap-1 text-xs text-stone-400 underline decoration-stone-600 hover:text-stone-100", children: [links.span.label, " ", _jsx(ExternalLink, { size: 11 })] }))] })), _jsx(JobStatusLine, {}), character.draft_error && _jsx("p", { className: "text-xs text-red-300", children: character.draft_error }), readOnly ? (!view.state.open_notes && character.note.trim() && (_jsxs("div", { className: "rotate-[-0.6deg] rounded bg-[#f3e7b9] px-4 py-3 text-[#3b3226] shadow-lg", children: [_jsx("div", { className: "text-[10px] uppercase tracking-[0.2em] text-[#8a7a55]", children: "Margin note" }), _jsx("p", { className: "mt-1 whitespace-pre-line text-xl leading-snug", style: { fontFamily: HAND }, children: character.note })] }))) : (_jsxs("div", { className: "rotate-[-0.6deg] rounded bg-[#f3e7b9] px-4 py-3 text-[#3b3226] shadow-lg", children: [_jsx("div", { className: "text-[10px] uppercase tracking-[0.2em] text-[#8a7a55]", style: { fontFamily: 'inherit' }, children: "Margin note \u00B7 yours" }), _jsx(NoteField, { value: character.note, onSave: (v) => save({ note: v }) })] })), editing && _jsx(Pickers, { character: character, catalog: view.state.catalog, onPatch: save }), editing && m.kind === 'guest' && m.guest && (_jsx("div", { className: "space-y-2 pt-2", children: editingGuest ? (_jsx(GuestForm, { initial: m.guest, members: members, submitLabel: "Save guest", onCancel: () => setEditingGuest(false), onSubmit: async (g) => {
                        setView(await bandApi.patchGuest(m.id, g));
                        setEditingGuest(false);
                    } })) : (_jsxs("div", { className: "flex flex-wrap items-center gap-3 text-xs", children: [_jsxs("span", { className: "text-stone-400", children: ["Stands for ", _jsx(ArtistList, { names: m.guest.artists }), m.guest.songs.length > 0 && `${m.guest.artists.length ? ', ' : ''}${m.guest.songs.length} song${m.guest.songs.length === 1 ? '' : 's'}`] }), _jsx("button", { type: "button", onClick: () => setEditingGuest(true), className: "rounded border border-white/10 px-2 py-0.5 text-stone-200 hover:border-white/30", children: "Change songs or dates" }), confirmRemove ? (_jsx(InlineConfirm, { message: "Remove this guest and their story?", confirmLabel: "Remove", onConfirm: async () => {
                                setView(await bandApi.deleteGuest(m.id));
                                navigate('..', { relative: 'path' });
                            }, onCancel: () => setConfirmRemove(false) })) : (_jsx("button", { type: "button", onClick: () => setConfirmRemove(true), className: "text-red-300/80 underline decoration-red-300/30 hover:text-red-200", children: "Remove guest" }))] })) })), !view.stories && _jsx("p", { className: "text-xs text-stone-500", children: "Their story isn\u2019t shared here." }), _jsx("article", { className: "space-y-5", style: { fontFamily: STORY }, children: (view.stories ? sections : []).map((part) => {
                    const sid = part.id;
                    return (_jsxs("section", { children: [_jsxs("h2", { className: "mb-1 flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-stone-500", style: { fontFamily: 'inherit' }, children: [_jsx("span", { className: "font-sans", children: heading(part) }), editing && view.llm_configured && (_jsxs("button", { type: "button", disabled: running, onClick: () => redraft([sid]), title: "Ask the LLM for this part again (replaces it, even if you wrote it)", className: "flex items-center gap-1 normal-case tracking-normal text-stone-500 hover:text-amber-200 disabled:opacity-40", children: [_jsx(RefreshCw, { size: 11 }), " redraft"] }))] }), _jsx(EditableText, { value: character.sections[sid], editing: editing, multiline: true, placeholder: running ? 'Being written…' : 'Not written yet.', onSave: (v) => save({ sections: { [sid]: v } }), read: _jsx(Rich, { text: character.sections[sid], members: members, self: m.id, className: "text-[15px] leading-relaxed text-stone-200" }), className: "text-[15px] leading-relaxed text-stone-200" })] }, sid));
                }) }), _jsx(Reveal, { data: character.data || (m.auto?.data ?? ''), note: readOnly && view.state.open_notes ? character.note.trim() : '', members: members, self: m.id, mine: !readOnly && !view.state.open_notes }, m.id), _jsx(Guestbook, { book: book, memberId: m.id, title: "Guestbook", placeholder: `Leave a note for ${displayName(m, Math.max(0, eras.indexOf(m)))}` }), _jsxs("aside", { className: "space-y-6 text-xs", children: [m.stats.top_songs.length > 0 && _jsxs("section", { children: [_jsx("h2", { className: "mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-500", children: m.stats.plays ? 'Top songs' : 'Their song' }), _jsx("ul", { className: "space-y-2", children: m.stats.top_songs.map((song) => (_jsx(SongRow, { song: song, mix: mix, state: now?.key === song.song_key ? (now.paused ? 'paused' : 'playing') : null, onToggle: () => toggleSong(song.song_key) }, song.song_key))) })] }), m.stats.plays > 0 && _jsxs("section", { children: [_jsx("h2", { className: "mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-500", children: "The numbers" }), _jsx(Facts, { m: m })] }), m.stats.top_artists.length > 0 && (_jsxs("section", { children: [_jsx("h2", { className: "mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-500", children: "Artists" }), _jsx("ol", { className: "space-y-0.5", children: m.stats.top_artists.map((a) => (_jsxs("li", { className: "flex justify-between gap-2", children: [_jsx(AppLink, { to: artistTo(a.name), className: "truncate text-stone-200", children: a.name }), _jsx("span", { className: "tabular-nums text-stone-500", children: n(a.plays) })] }, a.name))) })] })), m.stats.top_albums.length > 0 && (_jsxs("section", { children: [_jsx("h2", { className: "mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-500", children: "Albums" }), _jsx("ul", { className: "grid grid-cols-3 gap-2", children: m.stats.top_albums.map((a) => (_jsx("li", { className: "space-y-1", children: _jsxs(AppLink, { to: albumTo(a.album_ref, a.art_id), title: a.title, className: "block space-y-1", children: [a.art_id ? _jsx("img", { src: albumArtUrl(a.art_id, 'large'), alt: "", className: "aspect-square w-full rounded object-cover" }) : _jsx("div", { className: "aspect-square w-full rounded bg-white/5" }), _jsx("div", { className: "truncate text-stone-300", children: a.title })] }) }, `${a.title}|${a.artist}`))) })] })), (m.stats.genres.length > 0 || m.stats.new_artists.length > 0) && (_jsxs("section", { className: "space-y-2", children: [m.stats.genres.length > 0 && (_jsxs("p", { children: [_jsx("span", { className: "text-stone-500", children: "Sound: " }), _jsx("span", { className: "text-stone-300", children: m.stats.genres.map((g, i) => (_jsxs("span", { children: [i > 0 && ' · ', _jsx(AppLink, { to: genreTo(g.name), children: g.name })] }, g.name))) })] })), m.stats.new_artists.length > 0 && (_jsxs("p", { children: [_jsx("span", { className: "text-stone-500", children: "First heard here: " }), _jsx("span", { className: "text-stone-300", children: _jsx(ArtistList, { names: m.stats.new_artists.map((a) => a.name) }) })] }))] }))] })] }));
    /** On a narrow screen: the sheet up (to just under the student), or back down. */
    const toggleSheet = () => {
        const el = scrollRef.current;
        if (!el)
            return;
        el.scrollTo({ top: el.scrollTop < sheetGap - 4 ? sheetGap : 0, behavior: 'smooth' });
    };
    return (_jsxs("div", { ref: boxRef, className: "relative overflow-hidden", style: { height: 'calc(100dvh - var(--toy-top))', background: '#1b1822' }, children: [_jsx(PixelCanvas, { width: out?.view.w ?? CORE_W, height: out?.view.h ?? CORE_H, draw: draw, fps: lively ? 30 : listening ? 24 : 12, onPointerMove: onRoomMove, onPointerLeave: () => {
                    lookRef.current = 0;
                    setOnThing(false);
                    looking.current.cursor = 0;
                    livelyFor(900);
                }, onPointerDown: onRoomDown, onPointerUp: onRoomUp, onPointerCancel: onRoomUp, onClick: onRoomClick, label: `${name} in their room`, className: "absolute left-0 top-0", style: { touchAction: 'pan-y', cursor: onThing ? 'pointer' : 'default', ...(fit ? { width: fit.w * fit.scale, height: fit.h * fit.scale } : { width: '100%', height: '100%' }) } }), _jsxs("nav", { ref: navRef, className: "pointer-events-none absolute left-0 top-0 z-20 flex flex-wrap items-center gap-x-3 [&>a]:pointer-events-auto [&>button]:pointer-events-auto [&>div]:pointer-events-auto gap-y-1.5 bg-gradient-to-b from-black/60 to-black/0 px-4 pb-4 pt-2.5 text-xs sm:px-6", style: { right: wide ? PANEL_W : 0 }, children: [_jsxs(Link, { to: "..", relative: "path", className: "flex items-center gap-1 text-stone-200 hover:text-white", children: [_jsx(ArrowLeft, { size: 14 }), " ", view.state.title || view.default_title] }), _jsx("span", { className: "flex-1" }), _jsx(SoundControl, { engine: mix, onChange: (on) => {
                            setListening(on);
                            readNow();
                        }, listeningLabel: "Their mix \u00B7 mute" }), tilt.can && (_jsxs("button", { type: "button", onClick: () => void tilt.toggle(), "aria-pressed": tilt.on, "aria-label": "Look around by tilting the phone", className: `flex items-center gap-1 rounded-full border px-2.5 py-1.5 ${tilt.on ? 'border-amber-300 text-amber-200' : 'border-white/10 bg-black/30 text-stone-300'}`, children: [_jsx(Smartphone, { size: 13 }), " Tilt"] })), prev && (_jsxs("button", { type: "button", onClick: () => navigate(`../${prev.id}`, { relative: 'path' }), className: "flex items-center gap-1 text-stone-200 hover:text-white", children: [_jsx(ArrowLeft, { size: 13 }), " ", displayName(prev, eras.indexOf(prev))] })), next && (_jsxs("button", { type: "button", onClick: () => navigate(`../${next.id}`, { relative: 'path' }), className: "flex items-center gap-1 text-stone-200 hover:text-white", children: [displayName(next, eras.indexOf(next)), " ", _jsx(ArrowRight, { size: 13 })] })), !readOnly && (_jsxs("button", { type: "button", onClick: () => setEditing(!editing), "aria-pressed": editing, className: "flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-stone-300 hover:text-white", children: [editing ? _jsx(BookOpen, { size: 14 }) : _jsx(PenLine, { size: 14 }), editing ? 'Done editing' : 'Edit'] })), wide && strip && _jsx("div", { className: "min-w-0 basis-full", children: strip })] }), wide ? (_jsx("aside", { ref: scrollRef, onScroll: onScroll, className: "absolute bottom-0 right-0 top-0 z-10 overflow-y-auto border-l border-white/10 bg-[#15131b]/80 backdrop-blur-md", style: { width: PANEL_W }, children: panel }, m.id)) : (_jsxs("div", { ref: scrollRef, onScroll: onScroll, className: "absolute inset-x-0 bottom-0 z-10 overflow-y-auto overscroll-contain", style: { top: roomH }, children: [_jsx("div", { "aria-hidden": true, style: { height: sheetGap } }), _jsxs("div", { className: "rounded-t-2xl border-t border-white/10 bg-[#15131b]/90 shadow-[0_-8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md", style: { minHeight: box ? box.h - roomH : undefined }, children: [_jsx("button", { type: "button", onClick: toggleSheet, "aria-label": "Slide the page up or down", className: "flex w-full justify-center pb-1 pt-2.5", children: _jsx("span", { className: "h-1 w-10 rounded-full bg-white/30" }) }), panel] })] }, m.id))] }));
}
function NoteField({ value, onSave }) {
    const [draft, setDraft] = useState(value);
    useEffect(() => setDraft(value), [value]);
    return (_jsx("textarea", { value: draft, onChange: (e) => setDraft(e.target.value), onBlur: () => draft !== value && onSave(draft), rows: Math.max(2, Math.ceil(draft.length / 48)), placeholder: "The places, jobs and obsessions of this time, and how they felt. They become landmarks in your class\u2019s universe, disguised; their real names never reach a story.", "aria-label": "Margin note", className: "mt-1 w-full resize-none bg-transparent text-xl leading-snug placeholder:text-[#a39470] focus:outline-none", style: { fontFamily: HAND } }));
}
