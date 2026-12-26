import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — one student's page: them in their room, filling the window,
 * and over it their story (the LLM's draft, edited in place), the music and
 * numbers that made them, a margin note only the user writes, and play
 * buttons for their songs (the one their mix is on shows how far it's got,
 * and pauses it; another crossfades to that song). They're shown wherever they
 * are just now (core/rounds.ts): at home, or in another room with whoever else
 * is there, all playing along to this one's songs. On a wide screen that's a panel on the right, the
 * student standing in the room to its left; on a narrow one it's a sheet
 * that slides up from the bottom, the student kept in view above it. The
 * room starts at the time of day it is; scrolling their page
 * moves it on (and nobody anywhere), through night and day, the sun and moon crossing the sky.
 * The room is wider than the picture: the cursor, a dragging finger or a
 * tilted phone looks around it (look.ts). The wheel, or two fingers, zoom in on
 * it; then a drag moves about in it, and past its edge looks further round.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BookOpen, BookText, ChevronUp, Dices, Maximize, MessageCircle, MessageCircleQuestion, Pause, PenLine, Pencil, Play, RefreshCw, Search, Settings } from 'lucide-react';
import { Cover } from './Cover';
import { INSTRUMENTS, STORY_SECTIONS, riseIn, sizeIn } from '../core/catalog';
import { effectiveItems, hashString } from '../core/state';
import { isFull, residentOf, sentUntil, whereEveryoneIs, whoIsIn } from '../core/rounds';
import { SongMix, requestSound, takeHandoff } from './audio';
import { SettingsDialog } from './SettingsDialog';
import { noteIntro, useIntro } from './introStore';
import { SoundControl } from './SoundControl';
import { displayName, eraOf, firstName, hourLabel, n, playlistOf } from './format';
import { Rich, RichLine } from './Rich';
import { Strip } from './Strip';
import { JobStatusLine, WriteButton } from './ClassroomPage';
import { Pickers } from './Pickers';
import { RoomPicker } from './RoomPicker';
import { GuestForm } from './GuestForm';
import { Interview } from './Interview';
import { MarginEditor, MarginNote, hasMargin } from './Margin';
import { InlineConfirm } from './InlineConfirm';
import { bandApi } from './api';
import { Picture } from './Picture';
import { AppLink, ArtistList, albumTo, artistTo, dayTo, genreTo, songTo } from './links';
import { hourOf } from './art/classroom';
import { CORE_H, CORE_W, STAND, TIMES, easeHours, hoursScrolled, lightAt, musicOf, newVisit, touch } from './art/stage';
import { Painter } from './painter';
import { heardOf } from './shot';
import { devicePixelRatio, fitArt, useBoxSize } from './fit';
import { Crowd } from './crowd';
import { drawn } from './drawn';
import { dragBy, pinch, zoomAt } from './zoom';
import { RoundsEditor, Spaces, WhereLine, moversOf } from './Rounds';
import { cursorLooks, cursorRises, glide, outlook, tiltLooks, useTilt, viewOf, wholeOf, wholeOutlook } from './look';
import { fallbackPalette } from './palette';
import { publicRoom } from './publicRoom';
import { AMBER, STORY } from './theme';
import { ReadToHere, UNRECORDED, track, useTrackOnce } from './track';
import { useBandContext } from './useBand';
import { campFor } from './campSnapshot';
import { bandHost, isExported } from './host';
import { Guestbook, useGuestbook } from './Guestbook';
import { ClassJournal, hasJournal } from './Journal';
import { useRoomTalk } from './useRoomTalk';
/** Wide enough for the side panel (CSS px), and the panel's width. */
const WIDE = 900;
const PANEL_W = 420;
const ICON = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-black/30 hover:border-white/30 hover:text-white';
const SMALL_PILL = 'flex items-center gap-1.5 rounded-full border border-white/15 bg-black/20 px-2.5 py-1 text-xs text-stone-200 hover:border-white/30 hover:text-white disabled:opacity-60';
/** On a narrow screen: the share of the height kept for the room above the sheet. */
const ROOM_SHARE = 0.42;
/** Not zoomed in. */
const WHOLE = { z: 1, x: 0, y: 0 };
/** How much of the sheet is up at first, of a screen this high (CSS px): everyone in the class, and enough of the student's page to see that there's more. */
const peekOf = (h) => Math.round(Math.max(210, Math.min(290, h * 0.34)));
/** And put away, for the room to be seen: a few lines of it (CSS px). */
const LOW = 124;
/** What's been switched or touched in each room, for as long as the app is open. */
const visits = new Map();
const visitOf = (id) => {
    let v = visits.get(id);
    if (!v)
        visits.set(id, (v = newVisit()));
    return v;
};
/** How often it's asked where everyone is (ms); and how long to wait for somebody to have walked out of the picture, at most. */
const CHECK = 10_000;
const WALK_OUT = 9000;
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
    return (_jsxs("svg", { "aria-hidden": true, viewBox: "0 0 36 36", className: `${UNRECORDED} pointer-events-none absolute inset-0 h-full w-full -rotate-90`, children: [_jsx("circle", { cx: "18", cy: "18", r: RING_R, fill: "none", stroke: "rgba(255,255,255,0.12)", strokeWidth: "2" }), _jsx("circle", { ref: arc, cx: "18", cy: "18", r: RING_R, fill: "none", stroke: AMBER, strokeWidth: "2", strokeLinecap: "round", strokeDasharray: RING_C, strokeDashoffset: RING_C })] }));
}
const RING_R = 16;
const RING_C = 2 * Math.PI * RING_R;
function SongRow({ song, state, mix, onToggle, onReroll }) {
    const [rolling, setRolling] = useState(false);
    return (_jsxs("li", { className: "flex items-center gap-3", children: [_jsx(AppLink, { to: albumTo(song.album_ref, song.art_id), title: song.album ? `Open ${song.album}` : undefined, className: "shrink-0", children: _jsx(Cover, { artId: song.art_id, album: song.album, song: `${song.artists[0] ?? ''} ${song.title}`, className: "h-9 w-9 rounded" }) }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("div", { className: "truncate text-stone-100", children: _jsx(AppLink, { to: songTo(song.song_key), children: song.title }) }), _jsxs("div", { className: "truncate text-stone-500", children: [_jsx(ArtistList, { names: song.artists }), song.plays > 0 && ` · ${n(song.plays)} plays`] })] }), onReroll && (_jsx("button", { type: "button", disabled: rolling, onClick: () => {
                    setRolling(true);
                    void onReroll().finally(() => setRolling(false));
                }, "aria-label": `Swap ${song.title} for another song`, title: "Another of their most-played songs, picked at random", className: "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 text-stone-300 hover:border-amber-300 hover:text-amber-200 disabled:opacity-50", children: _jsx(Dices, { size: 16, className: rolling ? 'animate-spin' : '' }) })), song.preview ? (_jsxs("button", { type: "button", onClick: onToggle, "aria-label": state === 'playing' ? `Pause ${song.title}` : state === 'paused' ? `Carry on with ${song.title}` : `Play a preview of ${song.title}`, "aria-pressed": state ? state === 'playing' : undefined, className: `relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-200 hover:text-amber-200 ${state ? '' : 'border border-white/15 hover:border-amber-300'}`, children: [state && _jsx(ProgressRing, { mix: mix, songKey: song.song_key }), state === 'playing' ? _jsx(Pause, { size: 14 }) : _jsx(Play, { size: 14 })] })) : isExported() ? null : (_jsx("span", { className: "text-[10px] text-stone-600", children: song.looked_up ? 'no preview' : 'looking…' }))] }));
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
/** What the write-up of their listening (core/writeup.ts) says that isn't to be seen elsewhere on the page. */
const ONLY_THERE = /^- \*\*(One album dominates|Carried over|Left behind):/;
/** The numbers behind them, and where their music came from and went. */
function Numbers({ m, members }) {
    const { genres, new_artists } = m.stats;
    const more = (m.auto?.data ?? '').split('\n').filter((l) => ONLY_THERE.test(l)).join('\n');
    return (_jsxs("div", { className: "space-y-3 text-xs", children: [_jsx(Facts, { m: m }), genres.length > 0 && (_jsxs("p", { children: [_jsx("span", { className: "text-stone-500", children: "Sound: " }), _jsx("span", { className: "text-stone-300", children: genres.map((g, i) => (_jsxs("span", { children: [i > 0 && ' · ', _jsx(AppLink, { to: genreTo(g.name), children: g.name })] }, g.name))) })] })), new_artists.length > 0 && (_jsxs("p", { children: [_jsx("span", { className: "text-stone-500", children: "First heard here: " }), _jsx("span", { className: "text-stone-300", children: _jsx(ArtistList, { names: new_artists.map((a) => a.name) }) })] })), more && _jsx(Rich, { text: more, members: members, self: m.id, className: "leading-relaxed text-stone-300" })] }));
}
/** "The data that made it fit", behind a button: as somebody wrote it up, or the numbers; and the margin note, where it's somebody else's to read. */
function Reveal({ m, note, members, mine, onReveal }) {
    const [open, setOpen] = useState(false);
    const { data } = m.character;
    if (!data && !note && !m.stats.plays)
        return null;
    return (_jsxs("section", { className: "space-y-3", children: [_jsxs("button", { type: "button", "aria-expanded": open, onClick: () => {
                    if (!open)
                        onReveal();
                    setOpen(!open);
                }, className: "flex w-full items-center justify-center gap-2 rounded px-3 py-2 text-xs font-semibold text-stone-900", style: { background: AMBER }, children: [open ? _jsx(ChevronUp, { size: 14 }) : _jsx(Search, { size: 14 }), open ? 'Hide the data' : 'Reveal the data that made it fit'] }), open && (data || m.stats.plays > 0) && (_jsxs("div", { children: [_jsxs("h2", { className: "mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-500", children: ["The data that made it fit", mine && data ? ' · only you see this' : ''] }), data ? _jsx(Rich, { text: data, members: members, self: m.id, className: "text-xs leading-relaxed text-stone-300" }) : _jsx(Numbers, { m: m, members: members })] })), open && note && _jsx(MarginNote, { note: m.character.note, captions: m.character.captions })] }));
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
    const { source, readOnly, view, error, palettes, patchCharacter, putCharacter, draft, job, setEditing, setView, seed, ...band } = useBandContext();
    // An exported copy, and somebody else's class, are for reading: no editing, writing or links into the app.
    const editing = band.editing && !readOnly;
    const book = useGuestbook(view, source);
    const { links } = bandHost();
    const introduction = useIntro(view, source);
    const [editingGuest, setEditingGuest] = useState(false);
    const [confirmRemove, setConfirmRemove] = useState(false);
    const [rollError, setRollError] = useState(null);
    const [rollingAll, setRollingAll] = useState(false);
    /** The interview going on in the panel (as it was when it was opened: it keeps its own answers). */
    const [asking, setAsking] = useState(null);
    useEffect(() => setAsking(null), [id, editing]);
    const onCharacter = useCallback((c) => putCharacter(id, c), [putCharacter, id]);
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
    const trackOnce = useTrackOnce(id);
    const character = m?.character;
    // --- where they are ---
    const [clock, setClock] = useState(() => new Date());
    useEffect(() => {
        const t = setInterval(() => setClock(new Date()), CHECK);
        return () => clearInterval(t);
    }, []);
    const movers = useMemo(() => moversOf(view?.members ?? []), [view?.members]);
    const where = useMemo(() => whereEveryoneIs(movers, clock), [movers, clock]);
    const actual = where.get(id);
    // The room that's shown is the one they were in, until they've walked out of it.
    const [shown, setShown] = useState(null);
    const crowd = useRef(new Crowd());
    /** They've just been sent somewhere: they're there at once, with no walking out first. */
    const sent = useRef(false);
    const at = shown && shown.id === id && actual && shown.at.place !== actual.place ? shown.at : actual;
    const leaving = !!at && !!actual && at.place !== actual.place;
    const walked = shown?.id === id && shown.walked && shown.at.place === at?.place;
    useEffect(() => {
        if (!actual)
            return;
        const atOnce = sent.current;
        sent.current = false;
        const go = (onFoot) => setShown((s) => (s && s.id === id && s.at.place === actual.place ? s : { id, at: actual, walked: onFoot }));
        const still = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        // (Given another room of their own, they haven't gone anywhere.)
        const moved = shown && shown.id === id && shown.at.place !== actual.place && !(residentOf(shown.at.place) === id && residentOf(actual.place) === id);
        if (!moved || still || atOnce || document.hidden)
            return go(false);
        const from = Date.now();
        const t = setInterval(() => {
            if (crowd.current.has(id) && !document.hidden && Date.now() - from < WALK_OUT)
                return;
            clearInterval(t);
            go(true);
        }, 100);
        return () => clearInterval(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, actual?.place, shown?.id, shown?.at.place]);
    const place = at?.place ?? '';
    const present = at ? whoIsIn(where, place, id) : [];
    const presentKey = present.join('\n');
    useLayoutEffect(() => {
        if (place)
            crowd.current.be(place, presentKey ? presentKey.split('\n') : [], walked ? id : null, sizeIn(at.kit));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [place, presentKey]);
    // What's said among them, when there are two or more: over their heads.
    const talk = useRoomTalk(!readOnly && !leaving, place, present);
    const bubble = useRef(null);
    const speaking = useRef(null);
    speaking.current = talk.speech?.member ?? null;
    const [journal, setJournal] = useState(false);
    useEffect(() => setJournal(false), [id]);
    // The room as whoever lives there has it, whosever page this is: the same room for all who are in it.
    const host = members.find((x) => x.id === residentOf(place));
    const kit = at?.kit;
    const roomKey = JSON.stringify(host ? [host.character.scene, host.character.instrument] : kit);
    const hostPalette = host && palettes.get(host.id);
    const room = useMemo(() => {
        if (!kit)
            return null;
        if (host)
            return { character: drawn(host.character), pal: hostPalette ?? fallbackPalette(host.id), seed: members.indexOf(host) };
        return { character: publicRoom(kit), pal: fallbackPalette(kit), seed: hashString(kit) % 97 };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [place, roomKey, hostPalette]);
    const castKey = JSON.stringify(members.map((x) => [x.id, x.character.look, x.character.instrument, x.character.moods]));
    const cast = useMemo(() => members.map((x) => ({ key: x.id, character: drawn(x.character), pal: palettes.get(x.id) ?? fallbackPalette(x.id) })), 
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [castKey, palettes]);
    // The room fills the box; the student stands in the part the panel (or sheet) and the nav leave free.
    const [boxRef, box] = useBoxSize();
    const [navRef, nav] = useBoxSize();
    const wide = !!box && box.w >= WIDE;
    const roomH = box ? (wide ? box.h : Math.round(box.h * ROOM_SHARE)) : 0;
    const free = useMemo(() => {
        if (!box)
            return null;
        const top = nav?.h ?? 0;
        return wide ? { x: 0, y: top, w: box.w - PANEL_W, h: box.h - top } : { x: 0, y: top, w: box.w, h: Math.max(40, roomH - top) };
    }, [box, nav, wide, roomH]);
    // Some rooms go on over the top of the picture: they're looked up at, or all of one shows, zoomed out.
    const rise = riseIn(kit ?? '');
    const taller = rise > 0;
    const [whole, setWhole] = useState(false);
    useLayoutEffect(() => setWhole(false), [place]);
    const all = useMemo(() => {
        const w = whole ? wholeOf(rise) : null;
        return w && box && free ? wholeOutlook(w, box.w, box.h, free, devicePixelRatio()) : null;
    }, [whole, rise, box, free]);
    const fit = useMemo(() => all?.fit ?? (box && free ? fitArt(CORE_W, CORE_H, box.w, box.h, free, devicePixelRatio()) : null), [box, free, all]);
    // The room goes on past the picture, to either side.
    const out = useMemo(() => all?.out ?? (fit && box ? outlook(fit, wide ? box.w - PANEL_W : box.w, rise) : null), [fit, box, wide, all, rise]);
    const frame = out?.world;
    // The room, as they left it or as the visitor has: painted again when something's switched.
    // Only the time of day starts over each time their page is opened.
    const visit = useMemo(() => {
        const v = visitOf(place);
        v.time = null;
        return v;
    }, [place]);
    /** The time of day the page starts from: the clock's, unless the sun or moon's been touched. */
    const started = hourOf(clock);
    const [rev, setRev] = useState(0);
    // Times of day gone by, for how far their page is scrolled.
    const hoursRef = useRef(0);
    // The hour as it's shown (0 dawn, 1 day, 2 dusk, 3 night), gliding after it, so the sun never jumps.
    const shownRef = useRef(null);
    useLayoutEffect(() => void (shownRef.current = null), [place]);
    // Painting it is done off the page; what's switched in it, or a new look, is painted in when it's ready.
    const painter = useRef(null);
    useEffect(() => {
        const p = (painter.current = new Painter());
        return () => p.end();
    }, []);
    const paintedFor = useRef('');
    useEffect(() => {
        if (!room || !frame)
            return;
        const hour = shownRef.current?.hour ?? TIMES.indexOf(visit.time ?? hourOf(new Date()));
        // (Zoomed out to all of it, what there is of it already does until the rest is painted.)
        const what = `${place}|${box?.w}|${box?.h}`;
        void painter.current?.set({ kind: 'room', ...room, cast, world: frame, flipped: { ...visit.flipped } }, hour, paintedFor.current !== what);
        paintedFor.current = what;
    }, [place, room, cast, frame, visit, rev]);
    const [settings, setSettings] = useState(false);
    /** Choosing a room from pictures: their own; one more they go to; or one to send them to. */
    const [choosing, setChoosing] = useState(null);
    useEffect(() => setChoosing(null), [id, editing]);
    // What the last frame showed that can be touched, and how much of the picture isn't under the sheet (CSS px).
    const touchRef = useRef([]);
    const clearRef = useRef(Infinity);
    // Looking around: how far each way of doing it says to (-1..1 of what there is), and where the view has got to (px).
    // `lean`: how much of that is the phone's tilt, which the student needn't walk after.
    const looking = useRef({ cursor: 0, drag: 0, tilt: 0, lean: 0, aimed: 0, pan: 0, held: false, up: 0, raised: 0, lift: 0 });
    useLayoutEffect(() => void (looking.current = { cursor: 0, drag: 0, tilt: looking.current.tilt, lean: looking.current.lean, aimed: 0, pan: 0, held: false, up: 0, raised: 0, lift: 0 }), [place]);
    useTilt((degrees) => {
        looking.current.tilt = tiltLooks(degrees, 1);
    });
    // They dance, and the room moves, to whatever of theirs is playing (a play button's song, else their mix).
    const lookRef = useRef(0);
    // Zoomed in: `zoomRef` says how far and where (CSS px); it's set straight on the picture's box, not through React.
    const [sceneEl, setSceneEl] = useState(null);
    const zoomRef = useRef(WHOLE);
    const [zoomed, setZoomed] = useState(false);
    const stage = useMemo(() => (fit && box ? { w: fit.w * fit.scale, h: fit.h * fit.scale, boxW: box.w, boxH: box.h } : null), [fit, box]);
    const zoomTo = useCallback((v) => {
        if (!stage || !sceneEl)
            return;
        const to = v.z > 1.001 ? v : WHOLE;
        const l = looking.current;
        if (to.z > 1 && zoomRef.current.z === 1 && out) {
            // From here on the cursor doesn't look around, or nothing would keep still under it.
            l.drag = l.aimed / Math.max(1, out.reach);
            l.cursor = 0;
            l.raised = l.lift / Math.max(1, out.rise ?? 0);
            l.up = 0;
        }
        zoomRef.current = to;
        Object.assign(sceneEl.style, { left: `${to.x}px`, top: `${to.y}px`, width: `${stage.w * to.z}px`, height: `${stage.h * to.z}px` });
        setZoomed(to.z > 1);
    }, [stage, sceneEl, out]);
    // The whole room to begin with, and whenever it's another or the window changes shape.
    useLayoutEffect(() => zoomTo(WHOLE), [zoomTo, place]);
    useEffect(() => {
        if (!sceneEl || !stage)
            return;
        const onWheel = (e) => {
            e.preventDefault();
            const r = sceneEl.parentElement.getBoundingClientRect();
            const v = zoomRef.current;
            // Further out than the picture, there's all of a room that goes on over the top of it.
            if (taller && v.z === 1 && (whole ? e.deltaY < 0 : e.deltaY > 0))
                return setWhole(!whole);
            if (whole)
                return;
            trackOnce('Zoomed in on the room', { student: name, by: 'wheel' });
            // (A trackpad's pinch comes as a wheel with ctrl held, in small steps.)
            const by = e.deltaY * (e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.01 : 0.002);
            zoomTo(zoomAt(v, v.z * Math.exp(-by), e.clientX - r.left, e.clientY - r.top, stage));
        };
        sceneEl.addEventListener('wheel', onWheel, { passive: false });
        return () => sceneEl.removeEventListener('wheel', onWheel);
    }, [sceneEl, stage, zoomTo, trackOnce, name, taller, whole]);
    /** The moment being shown, for what's painted next. */
    const moment = useRef({ hour: 0, people: [] });
    /** Where we're looking, and what time it is there: gliding after the cursor and the page, however often it's asked. */
    const look = useCallback((still, at) => {
        if (!place || !out || !fit)
            return null;
        const target = TIMES.indexOf(visit.time ?? started) + hoursRef.current;
        const was = shownRef.current;
        const dt = was ? Math.min(0.25, at - was.at) : 0;
        const hour = still || !was ? target % TIMES.length : easeHours(was.hour, target, dt);
        shownRef.current = { hour, at };
        // Where we're looking, and everyone coming along.
        const l = looking.current;
        const aim = Math.max(-1, Math.min(1, l.cursor + l.drag));
        l.aimed = still ? aim * out.reach : glide(l.aimed, aim * out.reach, dt, l.held ? 0.05 : 0.16);
        l.lean = still ? 0 : l.lean + ((l.tilt * out.reach) / zoomRef.current.z - l.lean) * (1 - Math.exp(-dt / 0.3));
        l.pan = Math.max(-out.reach, Math.min(out.reach, l.aimed + l.lean));
        const rise = out.rise ?? 0;
        const raise = Math.max(0, Math.min(1, l.up + l.raised)) * rise;
        l.lift = still ? raise : glide(l.lift, raise, dt, l.held ? 0.05 : 0.22);
        crowd.current.step(out, l.aimed, dt, still);
        moment.current = { hour, people: crowd.current.here };
        const said = speaking.current && crowd.current.here.find((p) => p.id === speaking.current);
        if (bubble.current) {
            // Over whoever's saying it, and never off the part of the picture that's clear.
            const [z, s] = [zoomRef.current, fit.scale * zoomRef.current.z];
            const clear = (out.free.to - out.free.from) * fit.scale;
            const half = Math.min(130, clear / 2 - 8);
            const x = said ? z.x + (STAND[0] + said.along - l.pan + out.view.ox) * s : 0;
            const y = said ? z.y + (STAND[1] - said.back - 80 * sizeIn(kit ?? '') + out.view.oy + l.lift) * s : 0;
            bubble.current.style.transform = said ? `translate(-50%, -100%) translate(${Math.max(half + 8, Math.min(clear - half - 8, x))}px, ${Math.max(150, y)}px)` : 'translate(-9999px, 0)';
        }
        const { from, to, k } = lightAt(TIMES[0], hour);
        return { camera: { ox: out.view.ox, oy: out.view.oy, pan: l.pan, lift: l.lift, scale: fit.scale * zoomRef.current.z }, from, to: k > 0 ? to : null, k };
    }, [place, started, visit, out, fit, kit]);
    const shot = useCallback((still) => {
        if (!out || !fit)
            return null;
        const m = still ? musicOf(null, 0) : musicOf(mix.hearing(), performance.now() / 1000, visit.poked, visit.flow);
        const { hour, people } = moment.current;
        const view = viewOf(out, looking.current.pan, looking.current.lift);
        view.h = Math.max(1, Math.min(view.h, Math.ceil((clearRef.current - zoomRef.current.y) / (fit.scale * zoomRef.current.z))));
        return { kind: 'room', hour, music: heardOf(m), poked: { ...visit.poked }, who: people.map(({ id: key, along, back, walk, stride }) => ({ key, along, back, walk, stride, ...(key === id ? { look: still ? 0 : lookRef.current } : { other: true }) })), view };
    }, [mix, visit, out, fit, id]);
    const scenes = useMemo(() => ({ painter, look, shot, touch: (z) => void (touchRef.current = z) }), [look, shot]);
    // Things in the room answer a touch: lamps, curtains, pets, the sun and moon, and the student.
    const [onThing, setOnThing] = useState(false);
    const thingAt = (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const f = out?.view ?? { w: CORE_W, h: CORE_H, ox: 0, oy: 0 };
        const { pan, lift } = looking.current;
        const x = ((e.clientX - r.left) / r.width) * f.w - f.ox + pan;
        const y = ((e.clientY - r.top) / r.height) * f.h - f.oy - lift;
        const them = crowd.current.at(x, y);
        if (them)
            return { thing: { id: 'student', kind: 'poke', x, y, w: 1, h: 1 }, x, ...(them.id === id ? {} : { other: them.id }) };
        const hit = touchRef.current.filter((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h).sort((a, b) => a.w * a.h - b.w * b.h);
        return { thing: hit[0] ?? null, x };
    };
    const onRoomMove = (e) => {
        const { thing, x } = thingAt(e);
        setOnThing(!!thing);
        const mine = STAND[0] + (crowd.current.here.find((p) => p.id === id)?.along ?? 0);
        lookRef.current = Math.abs(x - mine) < 40 ? 0 : x < mine ? -1 : 1;
        if (!out)
            return;
        const l = looking.current;
        const d = dragging.current;
        if (fingers.current.has(e.pointerId))
            fingers.current.set(e.pointerId, inBox(e));
        if (pinching.current && fingers.current.size >= 2 && stage) {
            const { mid, spread } = twoFingers();
            trackOnce('Zoomed in on the room', { student: name, by: 'fingers' });
            const k = spread / Math.max(1, pinching.current.spread);
            if (taller && pinching.current.view.z === 1 && (whole ? k > 1.25 : k < 0.8)) {
                setWhole(!whole);
                pinching.current = { view: WHOLE, mid, spread };
            }
            else if (!whole)
                zoomTo(pinch(pinching.current, mid, spread, stage));
        }
        else if (d?.id === e.pointerId && zoomRef.current.z > 1 && stage) {
            if (Math.hypot(d.x - e.clientX, d.y - e.clientY) > 6)
                d.moved = true;
            if (!d.moved)
                return;
            const { view: to, over, overY } = dragBy(zoomRef.current, e.clientX - d.at.x, e.clientY - d.at.y, stage);
            d.at = { x: e.clientX, y: e.clientY };
            zoomTo(to);
            // As far as the picture goes: there's more of the room to either side.
            l.drag = Math.max(-1, Math.min(1, l.drag - over / (fit.scale * to.z * Math.max(1, out.reach))));
            if (out.rise)
                l.raised = Math.max(0, Math.min(1, l.raised + overY / (fit.scale * to.z * out.rise)));
        }
        else if (d?.id === e.pointerId) {
            // The room comes with the finger, and stays where it's let go.
            const by = (d.x - e.clientX) / (fit.scale * Math.max(1, out.reach));
            if (Math.abs(d.x - e.clientX) > 6 || (out.rise && Math.abs(d.y - e.clientY) > 6))
                d.moved = true;
            if (d.moved)
                trackOnce('Looked around', { student: name, by: 'finger' });
            if (d.moved)
                l.drag = Math.max(-1, Math.min(1, d.from + by));
            if (d.moved && out.rise)
                l.raised = Math.max(0, Math.min(1, d.up + (e.clientY - d.y) / (fit.scale * out.rise)));
        }
        else if (e.pointerType === 'mouse' && zoomRef.current.z === 1) {
            const r = e.currentTarget.getBoundingClientRect();
            // (A drag before it, on a screen with both, is let go of.)
            l.drag = l.raised = 0;
            l.up = cursorRises((e.clientY - r.top) / r.height);
            l.cursor = cursorLooks((e.clientX - r.left) / ((out.free.to - out.free.from) * fit.scale), 1);
            // (Any mouse that moves looks around a little.)
            if (Math.abs(l.cursor) > 0.9)
                trackOnce('Looked around', { student: name, by: 'mouse' });
        }
        else
            return;
    };
    /** `at`: where it's got to, zoomed in. */
    const dragging = useRef(null);
    const dragged = useRef(false);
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
    const beginDrag = (pointerId, x, y, moved) => {
        dragging.current = { id: pointerId, x, y, at: { x, y }, from: looking.current.drag, up: looking.current.raised, moved };
        looking.current.held = true;
    };
    const onRoomDown = (e) => {
        const mouse = e.pointerType === 'mouse';
        if (mouse) {
            dragged.current = false;
            // (The mouse looks around by itself, unless we're zoomed in.)
            if (zoomRef.current.z === 1 || e.button !== 0)
                return;
        }
        else {
            fingers.current.set(e.pointerId, inBox(e));
            if (fingers.current.size === 1)
                dragged.current = false;
            if (fingers.current.size === 2) {
                // Zooming: whatever the first finger was at, it isn't a tap.
                dragging.current = null;
                dragged.current = true;
                looking.current.held = false;
                pinching.current = { view: zoomRef.current, ...twoFingers() };
            }
        }
        if (fingers.current.size < 2 && !dragging.current)
            beginDrag(e.pointerId, e.clientX, e.clientY, false);
        e.currentTarget.setPointerCapture?.(e.pointerId);
    };
    const onRoomUp = (e) => {
        fingers.current.delete(e.pointerId);
        if (pinching.current && fingers.current.size < 2) {
            pinching.current = null;
            // The finger that's left carries on moving about.
            const r = sceneEl?.parentElement?.getBoundingClientRect();
            for (const [key, p] of fingers.current)
                beginDrag(key, p.x + (r?.left ?? 0), p.y + (r?.top ?? 0), true);
            return;
        }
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
        const { thing, other } = thingAt(e);
        // Somebody else who's here: to their page, in the same room.
        if (other) {
            const i = members.findIndex((x) => x.id === other);
            if (i >= 0)
                track('Student opened', { student: displayName(members[i], Math.max(0, eras.indexOf(members[i]))), from: 'the same room' });
            return void navigate(`../${other}`, { relative: 'path' });
        }
        if (!thing)
            return;
        if (thing.id === 'student')
            track('Student tapped', { student: name });
        else
            track('Object touched', { object: thing.id, room: at?.kit, student: name });
        touch(visit, thing, visit.time ?? started, performance.now() / 1000);
        if (thing.kind !== 'poke')
            setRev((v) => v + 1);
    };
    /** A finger on the sheet's handle: where it began, and where the sheet was. */
    const swiping = useRef(null);
    const swiped = useRef(false);
    /** What scrolls: the panel, or the sheet. */
    const scrollRef = useRef(null);
    const sheetGap = box ? Math.max(0, box.h - roomH - peekOf(box.h)) : 0;
    // The sheet stops in three places: put away, up a little, and up to just under the student. Where it is, `p`:
    // -away, 0 and sheetGap. (Below 0 the gap over it grows; above, it's scrolled.)
    const away = box ? Math.max(0, peekOf(box.h) - LOW) : 0;
    const [low, setLow] = useState(false);
    const gapRef = useRef(null);
    /** How much further down it is than at 0 (px). */
    const downRef = useRef(0);
    downRef.current = Math.min(downRef.current, away);
    // Sliding the sheet up isn't reading yet: the hours start once it's up.
    const readHours = useCallback(() => {
        const el = scrollRef.current;
        const gap = wide ? 0 : sheetGap + downRef.current;
        hoursRef.current = el ? hoursScrolled(el.scrollTop - gap, el.scrollHeight - el.clientHeight - gap) : 0;
        // What the sheet covers needn't be painted.
        clearRef.current = wide || !box ? Infinity : Math.max(roomH, box.h - peekOf(box.h) + downRef.current - (el?.scrollTop ?? 0)) + 24;
    }, [wide, sheetGap, box, roomH]);
    const putSheet = useCallback((p, smooth) => {
        const [el, gap] = [scrollRef.current, gapRef.current];
        if (!el || !gap)
            return;
        downRef.current = Math.max(0, -p);
        gap.style.transition = smooth ? 'height 220ms ease-out' : 'none';
        gap.style.height = `${sheetGap + downRef.current}px`;
        if (smooth)
            el.scrollTo?.({ top: Math.max(0, p), behavior: 'smooth' });
        else
            el.scrollTop = Math.max(0, p);
        readHours();
    }, [sheetGap, readHours]);
    // As it was left, on another student's page or in another shape of window; but up again for whatever needs reading.
    useLayoutEffect(() => {
        if (!wide && low)
            putSheet(-away, false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [wide, away, id, putSheet]);
    const needed = editing || !!asking;
    useEffect(() => {
        if (!needed || !low)
            return;
        setLow(false);
        putSheet(0, true);
        // (Only as it's opened: it can be put away again.)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [needed]);
    useLayoutEffect(readHours, [readHours, id]);
    const onScroll = (e) => {
        // (A text box scrolling inside the page isn't the page.)
        if (e.target !== e.currentTarget)
            return;
        readHours();
        if (!wide && e.currentTarget.scrollTop > sheetGap / 2)
            trackOnce('Sheet slid up', { student: name });
    };
    const instrument = useMemo(() => (character ? effectiveItems('instruments', view.state.catalog).find((i) => i.id === character.instrument)?.label ?? INSTRUMENTS[0].label : ''), [character, view]);
    if (error && !view)
        return _jsx("p", { className: "p-10 text-center text-red-300", children: error });
    if (!view)
        return _jsx("p", { className: "p-10 text-center text-stone-500", children: "Finding them\u2026" });
    if (!m || !character)
        return (_jsxs("div", { className: "p-10 text-center space-y-3", children: [_jsx("p", { children: "Nobody by that name in this class (the eras may have moved)." }), _jsx(Link, { to: "..", relative: "path", className: "underline", style: { color: AMBER }, children: "Back to the classroom" })] }));
    const save = (patch) => patchCharacter(m.id, patch);
    /** The rooms are listed where theirs was. */
    const picking = editing && choosing;
    /** The rooms that are the others', and whose. */
    const taken = new Map(members.filter((x) => x.id !== m.id && x.character.name).map((x) => [x.character.scene.kit, x.character.name]));
    const running = !!job && ['pending', 'running'].includes(job.status);
    const redraft = (fields) => draft({ ids: [m.id], fields, force: true });
    const reroll = async (key) => {
        setRollError(null);
        try {
            setView(await (key === undefined ? bandApi.rerollAll(m.id) : bandApi.reroll(m.id, key)));
        }
        catch (e) {
            setRollError(e.message);
        }
    };
    const nameOf = (x) => {
        const them = members.find((y) => y.id === x);
        return them ? displayName(them, Math.max(0, eras.indexOf(them))) : 'someone';
    };
    const { haunts } = character.rounds;
    /** Rooms that can't be chosen just now, and why. */
    const shut = new Map(choosing === 'go'
        ? [[character.scene.kit, 'Their own room'], ...haunts.map((h) => [h.kit, 'On their list'])]
        : choosing === 'send'
            ? effectiveItems('kits', view.state.catalog).flatMap((k) => (where.get(id)?.kit === k.id ? [[k.id, 'They’re here now']] : isFull(movers, id, k.id, clock) ? [[k.id, 'Full just now']] : []))
            : []);
    /** Off to another room, now: until they'd next have moved anyway; or, when they're locked in, to stay there. */
    const sendTo = (kit) => {
        const now = new Date();
        sent.current = true;
        void save({ rounds: { held: { kit, at: now.getTime(), until: character.rounds.held?.until === null ? null : sentUntil(movers, id, now) } } });
    };
    const choose = (kit) => {
        setChoosing(null);
        if (choosing === 'go')
            return void save({ rounds: { haunts: [...haunts, { kit, why: '', from: 18, to: 21 }] } });
        if (choosing === 'send')
            return sendTo(kit);
        if (kit !== character.scene.kit)
            void save({ scene: { kit } });
    };
    const small = m.kind === 'interlude';
    const part = small ? (m.cast ? 'Interlude' : 'In the hallway') : m.kind === 'guest' ? 'Guest performer' : m.kind === 'junior' ? 'Junior member' : '';
    // Someone put in by hand has the parts they were given; the rest of the class has the usual four.
    const has = (s) => !!character.sections[s];
    const sections = STORY_SECTIONS.filter((s) => (m.kind === 'junior' ? s.id === 'who' : small ? s.id === 'who' || s.id === 'ending' : true) && (editing || !m.cast || s.id === 'who' || has(s.id)));
    const heading = (s) => character.headings[s.id] ?? (small && m.cast ? 'What happened' : s.label);
    /** The mix's song: pause or carry on. Another: crossfade to it (turning the sound on, if it's off). */
    const toggleSong = (key) => {
        const cur = mix.now();
        const song = m.stats.top_songs.find((s) => s.song_key === key);
        track(cur?.key !== key ? 'Song played' : cur.paused ? 'Song carried on' : 'Song paused', { song: song?.title, artist: song?.artists.join(', '), student: name });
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
    const writingQuestions = running && job?.progress?.interview === m.id;
    const begun = character.interview?.answers.filter((a) => a.pick !== null || a.text).length ?? 0;
    const askForQuestions = () => draft({ ids: [m.id], interview: true });
    /** (A junior has no era to be asked about.) */
    const interviewButton = m.kind !== 'junior' && m.from && (character.interview || view.llm_configured) && (_jsxs("div", { className: "mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#d9c68c] pt-3", children: [_jsxs("button", { type: "button", disabled: !character.interview && running, onClick: () => (character.interview ? setAsking(character.interview) : askForQuestions()), className: "flex items-center gap-1.5 rounded-full bg-[#3b3226] px-3.5 py-2 text-xs font-semibold text-[#f3e7b9] hover:bg-[#54472f] disabled:opacity-60", children: [_jsx(MessageCircleQuestion, { size: 14 }), writingQuestions ? 'They’re going through your box…' : !character.interview ? (character.captions.length ? 'Interview me again' : 'Interview me') : begun ? `Carry on: ${begun} of ${character.interview.questions.length} answered` : 'They’re ready for you'] }), !character.interview && !writingQuestions && _jsx("span", { className: "text-[11px] text-[#7a6a48]", children: character.drafted_at ? `${name} has a few theories about you.` : 'Someone new has a few questions.' }), writingQuestions && _jsx("span", { className: "text-[11px] text-[#7a6a48]", children: "This can take a few minutes. You needn\u2019t wait here." })] }));
    const strip = _jsx(Strip, { members: members, palettes: palettes, current: m.id, room: view.state.title || view.default_title, camp: campFor(view.access) });
    /** Floating in their room. */
    const sound = _jsx(SoundControl, { engine: mix, onChange: readNow, listeningLabel: "Their mix \u00B7 mute" });
    const wholeRoom = (_jsx("button", { type: "button", onClick: () => zoomTo(WHOLE), "aria-label": "The whole room", title: "The whole room", className: `${ICON} border-white/15 bg-black/60 text-stone-200`, children: _jsx(Maximize, { size: 15 }) }));
    const panel = asking ? (_jsx(Interview, { memberId: m.id, name: character.drafted_at ? name : 'the new kid', interview: asking, shared: view.state.open_notes, canRedraft: view.llm_configured && !running, written: !!character.drafted_at, playing: now && !now.paused ? now.key : null, canHear: (key) => mixKeys.split('\n').includes(key), onSong: (key) => {
            if (mix.playing)
                mix.playNow(key);
        }, onHear: toggleSong, onTap: () => touch(visit, { id: 'student', kind: 'poke', x: 0, y: 0, w: 1, h: 1 }, visit.time ?? started, performance.now() / 1000), onTop: () => {
            if (scrollRef.current)
                scrollRef.current.scrollTop = wide ? 0 : sheetGap;
        }, onCharacter: onCharacter, onOther: () => {
            setAsking(null);
            void askForQuestions();
        }, onRedraft: () => {
            setAsking(null);
            void draft({ ids: [m.id], ...(character.drafted_at ? { fresh: true } : {}) });
        }, onLeave: () => setAsking(null) }, asking.id)) : (_jsxs("div", { className: "space-y-6 px-5 py-5 sm:px-6", children: [_jsx(JobStatusLine, {}), _jsxs("div", { children: [_jsxs("div", { className: "float-right mb-2 ml-3 flex max-w-full flex-col items-end gap-2", children: [_jsxs("div", { className: "flex gap-2", children: [!readOnly && (_jsx("button", { type: "button", onClick: () => setEditing(!editing), "aria-label": "Edit", "aria-pressed": editing, title: editing ? 'Done editing' : 'Edit', className: `${ICON} ${editing ? 'border-amber-300 text-amber-200' : 'border-white/15 text-stone-300'}`, children: _jsx(PenLine, { size: 16 }) })), _jsx("button", { type: "button", onClick: () => {
                                            track('Settings opened');
                                            setSettings(true);
                                        }, "aria-label": "Settings", title: "Settings", className: `${ICON} border-white/15 text-stone-300`, children: _jsx(Settings, { size: 16 }) })] }), !readOnly && (editing || !character.drafted_at) && _jsx(WriteButton, { ids: [m.id], label: character.drafted_at ? 'Redraft this student' : 'Write this student' })] }), _jsxs("p", { className: "text-[13px] tracking-wide text-stone-300", children: [part, part && eraOf(m) && ' · ', links && !readOnly && m.from && m.to && eraOf(m) ? (_jsx("a", { href: links.span.to(m.from, m.to), target: "_blank", rel: "noopener noreferrer", title: `${links.span.label} (a new tab)`, className: "underline decoration-stone-600 decoration-dotted underline-offset-4 hover:text-amber-100 hover:decoration-amber-200", children: eraOf(m) })) : (eraOf(m))] }), _jsx(EditableText, { value: character.name, editing: editing, placeholder: running ? 'Being written…' : 'No name yet', onSave: (v) => save({ name: v }), className: "mt-1 text-2xl font-semibold leading-tight text-stone-50 sm:text-3xl sm:leading-tight" }), _jsx(EditableText, { value: character.title, editing: editing, placeholder: "A title, like \u201Cthe one with the borrowed headphones\u201D", onSave: (v) => save({ title: v }), className: `${editing ? 'mt-1' : '-mt-0.5'} italic leading-snug text-stone-400`, style: { fontFamily: STORY } }), !small && !character.details.some(([k]) => k === 'Instrument') && _jsxs("p", { className: "mt-2 text-xs text-stone-400", children: ["Plays the ", instrument.toLowerCase()] }), at && !leaving && _jsx(WhereLine, { m: m, at: at, nameOf: nameOf, catalog: view.state.catalog, stories: view.stories }), actual && !editing && _jsx(Spaces, { m: m, here: actual.kit, movers: movers, catalog: view.state.catalog, stories: view.stories, onGo: readOnly ? undefined : sendTo }), !editing && (hasJournal(view) || (!readOnly && present.length > 1)) && (_jsxs("div", { className: "mt-2 flex flex-wrap items-center gap-2 pl-[22px]", children: [!readOnly && present.length > 1 && view.llm_configured && (_jsxs("button", { type: "button", disabled: talk.talking || talk.asking || running, onClick: () => void talk.start(), className: SMALL_PILL, children: [_jsx(MessageCircle, { size: 13 }), " ", talk.writing ? 'Finding the words…' : talk.talking ? 'They’re talking' : 'Get them talking'] })), hasJournal(view) && (_jsxs("button", { type: "button", onClick: () => {
                                    track('Journal opened', { student: name });
                                    setJournal(true);
                                }, className: SMALL_PILL, children: [_jsx(BookText, { size: 13 }), " Their journal"] })), talk.error && (_jsx("p", { role: "alert", className: "basis-full text-xs text-amber-200", children: talk.error }))] })), character.details.length > 0 && !editing && (_jsx("dl", { className: "mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs leading-snug", children: character.details.map(([k, v]) => (_jsxs("div", { className: "contents", children: [_jsx("dt", { className: "text-stone-500", children: k }), _jsx("dd", { className: "text-stone-200", children: _jsx(RichLine, { text: v, members: members, self: m.id }) })] }, k))) })), editing && (_jsxs("div", { className: "mt-3 space-y-2", children: [_jsx(LinesField, { label: "Details, one to a line", hint: 'Familiar: a phone with opinions\nAlignment: Restless, brave', value: character.details.map(([k, v]) => `${k}: ${v}`).join('\n'), onSave: (v) => save({ details: lines(v).map((l) => l.match(/^([^:]{1,40}):\s*(.+)$/)).filter((x) => !!x).map((x) => [x[1].trim(), x[2].trim()]) }) }), _jsx(LinesField, { label: "In a line, for the card over their name elsewhere", hint: "Mends bells, and rings them for a light across the water.", value: character.blurb, onSave: (v) => save({ blurb: v.replace(/\s*\n\s*/g, ' ') }) }), _jsx(LinesField, { label: "Highlights, one to a line: the first is on that card when there\u2019s no line for it (empty: from the music)", hint: m.auto?.highlights.join('\n') ?? '', value: character.highlights.join('\n'), onSave: (v) => save({ highlights: lines(v) }) }), _jsx(LinesField, { label: "The data that made it fit (empty: written from the music)", hint: m.auto?.data ?? '', value: character.data, onSave: (v) => save({ data: v }) })] })), editing && m.kind === 'junior' && (_jsx("div", { className: "mt-2 flex flex-wrap items-center gap-3 text-xs", children: confirmRemove ? (_jsx(InlineConfirm, { message: "Remove them and their story?", confirmLabel: "Remove", onConfirm: async () => {
                                setView(await bandApi.removeCast(m.id));
                                navigate('..', { relative: 'path' });
                            }, onCancel: () => setConfirmRemove(false) })) : (_jsx("button", { type: "button", onClick: () => setConfirmRemove(true), className: "text-red-300/80 underline decoration-red-300/30 hover:text-red-200", children: "Remove this junior" })) })), editing && m.cast && _jsx(LinesField, { label: "Their era, in words", hint: "born one spring", value: m.cast.era, onSave: async (v) => setView(await bandApi.setEra(m.id, v.replace(/\s*\n\s*/g, ' '))) })] }), editing ? (_jsx(MoodsEditor, { moods: character.moods, onSave: (moods) => save({ moods }) })) : (character.moods.length > 0 && (_jsx("ul", { className: "flex flex-wrap gap-1.5 text-xs", children: character.moods.map(([w, k]) => (_jsxs("li", { className: "rounded-full border border-white/10 px-2 py-0.5 text-stone-300 first-letter:uppercase", children: [w, " ", _jsx("span", { className: "text-amber-200/80", children: '●'.repeat(k) })] }, w))) }))), character.draft_error && _jsx("p", { className: "text-xs text-red-300", children: character.draft_error }), readOnly ? (!view.state.open_notes && hasMargin(character) && _jsx(MarginNote, { note: character.note, captions: character.captions })) : (_jsx(MarginEditor, { character: character, onPatch: save, children: interviewButton })), editing && (_jsx(RoundsEditor, { m: m, movers: movers, name: name, catalog: view.state.catalog, canDraft: view.llm_configured && !running && !!character.drafted_at, onPatch: save, onChoose: setChoosing, onRedraft: () => draft({ ids: [m.id], rooms: true }) })), editing && _jsx(Pickers, { character: character, catalog: view.state.catalog, taken: taken, onPatch: save }), editing && m.kind === 'guest' && m.guest && (_jsx("div", { className: "space-y-2 pt-2", children: editingGuest ? (_jsx(GuestForm, { initial: m.guest, members: members, submitLabel: "Save guest", onCancel: () => setEditingGuest(false), onSubmit: async (g) => {
                        setView(await bandApi.patchGuest(m.id, g));
                        setEditingGuest(false);
                    } })) : (_jsxs("div", { className: "flex flex-wrap items-center gap-3 text-xs", children: [_jsxs("span", { className: "text-stone-400", children: ["Stands for ", _jsx(ArtistList, { names: m.guest.artists }), m.guest.songs.length > 0 && `${m.guest.artists.length ? ', ' : ''}${m.guest.songs.length} song${m.guest.songs.length === 1 ? '' : 's'}`] }), _jsx("button", { type: "button", onClick: () => setEditingGuest(true), className: "rounded border border-white/10 px-2 py-0.5 text-stone-200 hover:border-white/30", children: "Change songs or dates" }), confirmRemove ? (_jsx(InlineConfirm, { message: "Remove this guest and their story?", confirmLabel: "Remove", onConfirm: async () => {
                                setView(await bandApi.deleteGuest(m.id));
                                navigate('..', { relative: 'path' });
                            }, onCancel: () => setConfirmRemove(false) })) : (_jsx("button", { type: "button", onClick: () => setConfirmRemove(true), className: "text-red-300/80 underline decoration-red-300/30 hover:text-red-200", children: "Remove guest" }))] })) })), !view.stories && _jsx("p", { className: "text-xs text-stone-500", children: "Their story isn\u2019t shared here." }), _jsx("article", { className: "space-y-5", style: { fontFamily: STORY }, children: (view.stories ? sections : []).map((part) => {
                    const sid = part.id;
                    return (_jsxs("section", { children: [_jsxs("h2", { className: "mb-1 flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-stone-500", style: { fontFamily: 'inherit' }, children: [_jsx("span", { className: "font-sans", children: heading(part) }), editing && view.llm_configured && (_jsxs("button", { type: "button", disabled: running, onClick: () => redraft([sid]), title: "Ask the LLM for this part again (replaces it, even if you wrote it)", className: "flex items-center gap-1 normal-case tracking-normal text-stone-500 hover:text-amber-200 disabled:opacity-40", children: [_jsx(RefreshCw, { size: 11 }), " redraft"] }))] }), _jsx(EditableText, { value: character.sections[sid], editing: editing, multiline: true, placeholder: running ? 'Being written…' : 'Not written yet.', onSave: (v) => save({ sections: { [sid]: v } }), read: _jsx(Rich, { text: character.sections[sid], members: members, self: m.id, className: "text-[15px] leading-relaxed text-stone-200" }), className: "text-[15px] leading-relaxed text-stone-200" })] }, sid));
                }) }), view.stories && !editing && _jsx(ReadToHere, { letters: sections.reduce((sum, s) => sum + character.sections[s.id].length, 0), onRead: (seconds) => track('Story read to the end', { student: name, seconds }) }, `read-${m.id}`), _jsx(Reveal, { m: m, note: readOnly && view.state.open_notes && hasMargin(character), members: members, mine: !readOnly && !view.state.open_notes, onReveal: () => {
                    track('Data revealed', { student: name });
                    if (introduction.intro)
                        noteIntro(introduction.key, { revealed: true });
                } }, m.id), _jsx(Guestbook, { book: book, memberId: m.id, title: "Guestbook", placeholder: `Leave a note for ${displayName(m, Math.max(0, eras.indexOf(m)))}` }), _jsxs("aside", { className: "space-y-6 text-xs", children: [m.stats.top_songs.length > 0 && _jsxs("section", { children: [_jsxs("div", { className: "mb-2 flex items-center justify-between gap-3", children: [_jsx("h2", { className: "text-[11px] uppercase tracking-[0.2em] text-stone-500", children: m.stats.plays ? `${name}’s playlist` : 'Their song' }), editing && m.stats.songs > m.stats.top_songs.length && (_jsxs("button", { type: "button", disabled: rollingAll, onClick: () => {
                                            setRollingAll(true);
                                            void reroll().finally(() => setRollingAll(false));
                                        }, title: "Draw a whole new playlist from their most-played songs", className: "flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-stone-300 hover:border-amber-300 hover:text-amber-200 disabled:opacity-50", children: [_jsx(Dices, { size: 14, className: rollingAll ? 'animate-spin' : '' }), " Reroll all"] }))] }), editing && rollError && (_jsx("p", { role: "alert", className: "mb-2 text-red-300", children: rollError })), _jsx("ul", { className: "space-y-2", children: m.stats.top_songs.map((song) => (_jsx(SongRow, { song: song, mix: mix, state: now?.key === song.song_key ? (now.paused ? 'paused' : 'playing') : null, onToggle: () => toggleSong(song.song_key), onReroll: editing && song.plays > 0 && m.stats.songs > m.stats.top_songs.length ? () => reroll(song.song_key) : undefined }, song.song_key))) })] }), m.stats.top_artists.length > 0 && (_jsxs("section", { children: [_jsx("h2", { className: "mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-500", children: "Artists" }), _jsx("ol", { className: "space-y-0.5", children: m.stats.top_artists.map((a) => (_jsxs("li", { className: "flex justify-between gap-2", children: [_jsx(AppLink, { to: artistTo(a.name), className: "truncate text-stone-200", children: a.name }), _jsx("span", { className: "tabular-nums text-stone-500", children: n(a.plays) })] }, a.name))) })] })), m.stats.top_albums.length > 0 && (_jsxs("section", { children: [_jsx("h2", { className: "mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-500", children: "Albums" }), _jsx("ul", { className: "grid grid-cols-3 gap-2", children: m.stats.top_albums.map((a) => (_jsx("li", { className: "space-y-1", children: _jsxs(AppLink, { to: albumTo(a.album_ref, a.art_id), title: a.title, className: "block space-y-1", children: [_jsx(Cover, { artId: a.art_id, album: a.title, size: "large", className: "aspect-square w-full rounded" }), _jsx("div", { className: "truncate text-stone-300", children: a.title })] }) }, `${a.title}|${a.artist}`))) })] }))] }), settings && _jsx(SettingsDialog, { debug: source.kind !== 'link' && !isExported(), onClose: () => setSettings(false) }), editing && (_jsx("div", { className: "sticky bottom-3 z-10 flex justify-center", children: _jsxs("button", { type: "button", onClick: () => setEditing(false), className: "flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-semibold text-stone-900 shadow-[0_4px_18px_rgba(0,0,0,0.55)]", style: { background: AMBER }, children: [_jsx(BookOpen, { size: 14 }), " Done editing"] }) }))] }));
    /** On a narrow screen: the sheet up (to just under the student), or back down. */
    const sheetAt = () => Math.min(sheetGap, (scrollRef.current?.scrollTop ?? 0) - downRef.current);
    const settleSheet = (p) => {
        setLow(p < 0);
        putSheet(p, true);
    };
    const toggleSheet = () => {
        // (That was the end of a swipe.)
        if (swiped.current)
            return void (swiped.current = false);
        const p = sheetAt();
        settleSheet(p < -4 ? 0 : p < sheetGap - 4 ? sheetGap : 0);
    };
    const swipe = {
        onPointerDown: (e) => {
            swiped.current = false;
            // (Put away, all that shows of it is its handle.)
            if (!low && !e.target.closest('[data-handle]'))
                return;
            if (e.isPrimary !== false && e.button <= 0)
                swiping.current = { id: e.pointerId, y: e.clientY, from: sheetAt(), moved: false };
        },
        onPointerMove: (e) => {
            const s = swiping.current;
            if (s?.id !== e.pointerId)
                return;
            const by = s.y - e.clientY;
            if (!s.moved && Math.abs(by) <= 6)
                return;
            if (!s.moved) {
                s.moved = true;
                // (Not before: it would take a tap away from whatever it's on.)
                e.currentTarget.setPointerCapture?.(e.pointerId);
                if (by > 0)
                    setLow(false);
            }
            putSheet(Math.max(-away, Math.min(sheetGap, s.from + by)), false);
        },
        onPointerUp: (e) => {
            const s = swiping.current;
            if (s?.id !== e.pointerId)
                return;
            swiping.current = null;
            if (!s.moved)
                return;
            swiped.current = true;
            // On to the next place it stops, the way it was going; barely moved, back to where it was.
            const p = sheetAt();
            const by = p - s.from;
            const stops = [-away, 0, sheetGap];
            const near = (q) => stops.reduce((a, b) => (Math.abs(b - q) < Math.abs(a - q) ? b : a));
            settleSheet(Math.abs(by) < 16 ? near(s.from) : by > 0 ? (stops.find((x) => x >= p - 1) ?? sheetGap) : ([...stops].reverse().find((x) => x <= p + 1) ?? -away));
        },
        onPointerCancel: (e) => {
            const s = swiping.current;
            if (s?.id !== e.pointerId)
                return;
            swiping.current = null;
            if (s.moved)
                settleSheet(sheetAt() < -away / 2 ? -away : 0);
        },
    };
    return (_jsxs("div", { ref: boxRef, className: "relative overflow-hidden", style: { height: 'calc(100dvh - var(--toy-top))', background: '#1b1822' }, children: [picking ? (_jsx(RoomPicker, { value: choosing === 'home' ? character.scene.kit : null, catalog: view.state.catalog, taken: taken, shut: shut, title: choosing === 'go' ? `Somewhere ${name} goes` : choosing === 'send' ? `Send ${name} somewhere` : `A room for ${name}`, 
                // Where the room was; on a phone, that's too little of the screen for a list.
                style: { top: wide ? (nav?.h ?? 0) : 0, left: 0, bottom: 0, right: wide ? PANEL_W : 0 }, onClose: () => setChoosing(null), onPick: choose })) : (_jsx("div", { ref: setSceneEl, className: "absolute left-0 top-0", style: fit ? { width: fit.w * fit.scale, height: fit.h * fit.scale } : { width: '100%', height: '100%' }, children: _jsx(Picture, { width: out?.view.w ?? CORE_W, height: out?.view.h ?? CORE_H, scenes: scenes, onPointerMove: onRoomMove, onPointerLeave: () => {
                        lookRef.current = 0;
                        setOnThing(false);
                        looking.current.cursor = looking.current.up = 0;
                    }, onPointerDown: onRoomDown, onPointerUp: onRoomUp, onPointerCancel: onRoomUp, onClick: onRoomClick, label: at && at.kit !== character.scene.kit ? `${name}, out: ${effectiveItems('kits', view.state.catalog).find((k) => k.id === at.kit)?.label}` : `${name} in their room`, className: "block h-full w-full", 
                    // (Fingers are ours here: one looks around, two zoom.)
                    style: { touchAction: 'none', cursor: onThing ? 'pointer' : zoomed ? 'grab' : 'default' } }) })), talk.speech && !picking && (_jsxs("div", { ref: bubble, "aria-hidden": true, className: "pointer-events-none absolute left-0 top-0 z-10 w-max max-w-[min(260px,calc(100vw-16px))] rounded-xl bg-[#fbf3df] px-3 py-2 text-[13px] leading-snug text-[#3b3226] shadow-lg", style: { fontFamily: STORY, transform: 'translate(-9999px, 0)' }, children: [present.length > 2 && talk.speech.text !== '…' && _jsx("span", { className: "block font-sans text-[10px] font-semibold text-[#8a6a2c]", children: firstName(talk.speech.name) }), talk.speech.text] })), _jsx("p", { className: "sr-only", "aria-live": "polite", children: talk.speech && talk.speech.text !== '…' ? `${firstName(talk.speech.name)}: ${talk.speech.text}` : '' }), journal && _jsx(ClassJournal, { member: { id: m.id, name }, onClose: () => setJournal(false) }), _jsx("nav", { ref: navRef, className: "pointer-events-none absolute left-0 top-0 z-20 flex flex-wrap items-center gap-x-3 [&>a]:pointer-events-auto [&>button]:pointer-events-auto [&>div]:pointer-events-auto gap-y-1.5 bg-gradient-to-b from-black/60 to-black/0 px-4 pb-4 pt-2.5 text-xs sm:px-6", style: { right: wide ? PANEL_W : 0 }, children: wide ? _jsx("div", { className: "min-w-0 basis-full", children: strip }) : _jsxs(_Fragment, { children: [sound, zoomed && !picking && wholeRoom] }) }), wide && !picking && (_jsxs("div", { className: "pointer-events-none absolute bottom-0 left-0 z-20 flex items-center gap-2 p-4 text-xs sm:p-6 [&>*]:pointer-events-auto", children: [sound, zoomed && wholeRoom] })), editing && !choosing && (_jsx("button", { type: "button", onClick: () => setChoosing('home'), "aria-label": "Choose their room", title: "Choose their room", className: "absolute z-20 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/60 text-stone-50 shadow-lg backdrop-blur-sm hover:border-amber-300 hover:text-amber-200", style: { left: box ? (wide ? box.w - PANEL_W : box.w) / 2 : '50%', top: box ? (nav?.h ?? 0) + (roomH - (nav?.h ?? 0)) * 0.3 : '30%' }, children: _jsx(Pencil, { size: 20 }) })), wide ? (_jsx("aside", { ref: scrollRef, onScroll: onScroll, className: "absolute bottom-0 right-0 top-0 z-10 overflow-y-auto border-l border-white/10 bg-[#15131b]/80 backdrop-blur-md", style: { width: PANEL_W }, children: panel }, m.id)) : (_jsxs("div", { ref: scrollRef, onScroll: onScroll, className: "pointer-events-none absolute inset-x-0 bottom-0 z-10 overflow-y-auto overscroll-contain", style: { top: roomH, ...(low ? { overflowY: 'hidden' } : {}) }, children: [_jsx("div", { ref: gapRef, "aria-hidden": true, style: { height: sheetGap } }), _jsxs("div", { className: "pointer-events-auto rounded-t-2xl border-t border-white/10 bg-[#15131b]/90 shadow-[0_-8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md", style: { minHeight: box ? box.h - roomH : undefined, ...(low ? { touchAction: 'none' } : {}) }, ...swipe, children: [_jsxs("div", { className: "sticky top-0 z-10 rounded-t-2xl bg-[#15131b]", children: [_jsx("button", { type: "button", onClick: toggleSheet, "data-handle": true, "aria-label": "Slide the page up or down", className: "flex w-full cursor-grab justify-center pb-3 pt-3", style: { touchAction: 'none' }, children: _jsx("span", { className: "h-1 w-10 rounded-full bg-white/30" }) }), !low && _jsx("div", { className: "px-3 pb-2", children: strip })] }), panel] })] }, m.id))] }));
}
