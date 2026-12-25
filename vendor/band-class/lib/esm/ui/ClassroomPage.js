import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — the classroom: every student in the band room, their names and
 * months under them. Things on its walls answer a touch (art/classroom.ts). With sound on, where the cursor (or a finger) is sets
 * whose songs are heard; click (on a touch screen, tap twice) for a page. Edit mode adds the title fields and the era bar.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, ChevronDown, Headphones, Loader2, MapPin, Maximize, Minus, MoreHorizontal, PenLine, Plus, Settings, Shirt, Sparkles, Tent, UserPlus, Users } from 'lucide-react';
import { clampView, homeView, pinch, shownFraction, zoomAt, MAX_ZOOM } from './zoom';
import { bandApi } from './api';
import { EXPORTED_CAMP, EXPORT_CAMP_KEY } from './campSnapshot';
import { ClassAudio, mixWeights } from './audio';
import { SoundControl } from './SoundControl';
import { SettingsDialog } from './SettingsDialog';
import { LETS_TALK } from './IntroPieces';
import { contactLink, hasIntro } from '../core/intro';
import { CORE_FRAME, STRIP_H, boardRect, drawSongStrip, fitClass, hourOf, layoutClass, } from './art/classroom';
import { musicOf, newVisit, touch as touchThing } from './art/stage';
import { accentsOf } from './palette';
import { devicePixelRatio, useBoxSize } from './fit';
import { EraBar } from './EraBar';
import { GuestForm } from './GuestForm';
import { KitsPanel } from './KitsPanel';
import { displayName, eraOf, firstName, highlightsOf, n, numSpan, playlistOf, shortSpan } from './format';
import { ClassTools } from './ClassTools';
import { INSTRUMENTS } from '../core/catalog';
import { inClassRedraft } from '../core/state';
import { RichLine } from './Rich';
import { InlineConfirm } from './InlineConfirm';
import { Picture } from './Picture';
import { Painter } from './painter';
import { PixelCanvas } from './PixelCanvas';
import { heardOf } from './shot';
import { AMBER, STORY } from './theme';
import { track, useTrackOnce } from './track';
import { Universe, hasUniverse } from './Universe';
import { useBandContext } from './useBand';
import { bandHost, isExported } from './host';
import { Guestbook, useGuestbook } from './Guestbook';
export function JobStatusLine() {
    const { job, jobError, cancelJob } = useBandContext();
    const running = job && ['pending', 'running'].includes(job.status);
    if (jobError)
        return _jsx("p", { className: "text-xs text-red-300", children: jobError });
    if (!running)
        return null;
    return (_jsxs("p", { className: "flex items-center gap-2 text-xs text-stone-400", role: "status", children: [_jsx(Loader2, { size: 13, className: "animate-spin" }), job.progress?.message ?? 'Writing…', _jsx("button", { type: "button", onClick: cancelJob, className: "underline decoration-stone-600 hover:text-stone-200", children: "Stop" })] }));
}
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
    return (_jsxs("div", { className: "grid gap-2 sm:grid-cols-2 text-xs", children: [_jsxs("label", { className: "space-y-1", children: [_jsx("span", { className: "text-stone-400", children: "Room name" }), _jsx("input", { className: input, value: title, placeholder: view.default_title, maxLength: 80, onChange: (e) => setTitle(e.target.value), onBlur: () => save({ title }) })] }), _jsxs("label", { className: "space-y-1", children: [_jsx("span", { className: "text-stone-400", children: "Under it" }), _jsx("input", { className: input, value: subtitle, placeholder: "The Alter Egos of \u2026", maxLength: 140, onChange: (e) => setSubtitle(e.target.value), onBlur: () => save({ subtitle }) })] })] }));
}
/** The rooms everybody goes to, from their stories as they are: for a class written before there were any, or (edit mode) again. */
function RoomsButton() {
    const { view, draft, job, editing } = useBandContext();
    const [confirm, setConfirm] = useState(false);
    if (!view?.llm_configured)
        return null;
    const written = view.members.filter((m) => m.character.drafted_at);
    const pool = written.filter((m) => !m.character.rounds.edited);
    const none = pool.every((m) => !m.character.rounds.haunts.length);
    if (!pool.length || (!none && !editing))
        return null;
    const start = () => {
        setConfirm(false);
        void draft({ rooms: true });
    };
    if (confirm) {
        const own = written.length - pool.length;
        return _jsx(InlineConfirm, { message: `Choose the rooms ${pool.length} of them go to again? Stories, looks and homes stay as they are.${own ? ` The ${own} whose list you changed by hand ${own === 1 ? 'isn’t' : 'aren’t'} touched.` : ''}`, confirmLabel: "Redraft rooms", onConfirm: start, onCancel: () => setConfirm(false) });
    }
    return (_jsxs("button", { type: "button", disabled: !!job && ['pending', 'running'].includes(job.status), onClick: () => (none ? start() : setConfirm(true)), title: "The LLM gives each of them a few rooms to go to, from their story. Nothing else changes.", className: "flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white disabled:opacity-50", children: [_jsx(MapPin, { size: 14 }), none ? 'Draft everyone’s rooms' : 'Redraft everyone’s rooms'] }));
}
export function WriteButton({ ids, label }) {
    const { view, draft, job } = useBandContext();
    const [confirm, setConfirm] = useState(false);
    if (!view)
        return null;
    const running = !!job && ['pending', 'running'].includes(job.status);
    if (!view.llm_configured) {
        return (_jsx(Link, { to: bandHost().setUp.llm, className: "text-xs text-stone-400 underline decoration-stone-600 hover:text-stone-200", children: "Set up the LLM to write the class" }));
    }
    const pool = view.members.filter((m) => (ids ? ids.includes(m.id) : inClassRedraft(m)));
    const unwritten = pool.filter((m) => !m.character.drafted_at).length;
    const fromFile = ids ? 0 : view.members.filter((m) => m.character.drafted_at && !inClassRedraft(m)).length;
    if (confirm) {
        return (_jsx(InlineConfirm, { message: ids
                ? 'Start this student over? Everything about them is replaced, name and your own edits included. Only your margin note stays.'
                : `Start ${fromFile ? pool.length : `all ${pool.length}`} over, in a new universe? Everything about them is replaced, names and your own edits included. Only your margin notes stay. Nothing changes until the whole class is written.${fromFile ? ` The ${fromFile} from a class file aren’t touched.` : ''}`, confirmLabel: "Start over", onConfirm: () => {
                setConfirm(false);
                draft({ ...(ids ? { ids } : {}), fresh: true });
            }, onCancel: () => setConfirm(false) }));
    }
    return (_jsxs("button", { type: "button", disabled: running || pool.length === 0, onClick: () => (unwritten > 0 ? draft({ ids, onlyNew: !ids }) : setConfirm(true)), className: "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-stone-900 disabled:opacity-50", style: { background: AMBER }, children: [_jsx(Sparkles, { size: 14 }), label ?? (unwritten > 0 ? (unwritten === pool.length ? 'Write the class' : `Write ${unwritten} new`) : 'Redraft the class')] }));
}
/** Asks the LLM for everyone's look again, from the whole wardrobe. Stories stay as they are, and so do looks the user chose. */
export function RestyleButton() {
    const { view, draft, job } = useBandContext();
    const [confirm, setConfirm] = useState(false);
    if (!view?.llm_configured || view.members.length === 0)
        return null;
    const running = !!job && ['pending', 'running'].includes(job.status);
    const theirs = view.members.filter((m) => !m.character.edited.includes('look')).length;
    if (confirm) {
        return (_jsx(InlineConfirm, { message: `New looks for ${theirs === view.members.length ? 'everyone' : `${theirs} of ${view.members.length} (looks you chose stay)`}? Stories don’t change.`, confirmLabel: "Restyle", onConfirm: () => {
                setConfirm(false);
                draft({ fields: ['look'] });
            }, onCancel: () => setConfirm(false) }));
    }
    return (_jsxs("button", { type: "button", disabled: running || theirs === 0, title: theirs === 0 ? 'You’ve chosen every look yourself' : undefined, onClick: () => setConfirm(true), className: "flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white disabled:opacity-50", children: [_jsx(Shirt, { size: 14 }), " Restyle the class"] }));
}
/** Through a link: how many more there are, and how to meet them. */
function OthersLine({ others }) {
    if (others <= 0)
        return null;
    const { signIn } = bandHost();
    return (_jsxs("p", { className: "text-center text-xs text-stone-200", children: [others, " other musician", others === 1 ? ' is' : 's are', " here.", ' ', _jsx(Link, { to: signIn.to, className: "underline underline-offset-2", style: { color: AMBER }, children: signIn.label }), ' ', "to meet them."] }));
}
/** What's been touched in the classroom, for as long as the app is open. */
const classVisit = newVisit();
/** Somebody's been listened in on once they've been heard by themselves this long (ms). */
const LISTENED = 500;
/** Narrower than this (CSS px) is a phone: a compact header. */
const NARROW_PX = 640;
/** The room each name label needs under a character (CSS px): a first name over "01/26 - 08/26". */
const LABEL = { w: 80, h: 27 };
export default function ClassroomPage() {
    const band = useBandContext();
    const { view, error, palettes, readOnly, source } = band;
    const [settings, setSettings] = useState(false);
    const contact = view?.state.intro?.contact;
    const editing = band.editing && !readOnly;
    const { setEditing } = band;
    const theirs = !!view && view.access !== 'owner';
    const book = useGuestbook(view, band.source);
    const navigate = useNavigate();
    const title = view ? view.state.title || view.default_title : 'Band Class';
    bandHost().usePageTitle(title);
    const trackOnce = useTrackOnce('classroom');
    const [hovered, setHovered] = useState(null);
    const hoveredRef = useRef(null);
    hoveredRef.current = hovered;
    const audio = useMemo(() => new ClassAudio(), []);
    useEffect(() => () => audio.destroy(), [audio]);
    const students = useMemo(() => (view?.members ?? []).filter((m) => m.kind === 'era'), [view]);
    const guests = useMemo(() => (view?.members ?? []).filter((m) => m.kind === 'guest'), [view]);
    const hallway = useMemo(() => (view?.members ?? []).filter((m) => m.kind === 'interlude' && !m.cast), [view]);
    const nameOf = (m) => displayName(m, Math.max(0, students.indexOf(m)));
    const opened = (id, from) => {
        const m = view?.members.find((x) => x.id === id);
        if (m)
            track('Student opened', { student: nameOf(m), from });
    };
    /** Everyone with a place in the room but the guests: students, and whoever was put there by hand. */
    const seated = useMemo(() => (view?.members ?? []).filter((m) => m.kind === 'era' || m.kind === 'junior' || (m.kind === 'interlude' && !!m.cast)), [view]);
    // The room fills the window under the app's header; the page's own header
    // floats over a ceiling band at the top. It zooms and pans (pinch and two
    // fingers; ctrl/⌘ + wheel, space- or right-drag, or the buttons in the bar below).
    const [boxRef, box] = useBoxSize();
    const [headRef, head] = useBoxSize();
    const narrow = !!box && box.w > 0 && box.w < NARROW_PX;
    const headH = head?.h ?? 0;
    const { fit, frame, seats } = useMemo(() => {
        const studentIds = seated.map((s) => s.id);
        const guestIds = guests.map((g) => g.id);
        // Everyone whole and playing, as big as fits with their names under them; guests at the front.
        const f = box ? fitClass(box.w, box.h, headH, studentIds.length + guestIds.length, devicePixelRatio(), LABEL) : null;
        const frame = f?.frame ?? CORE_FRAME;
        const seats = layoutClass(studentIds, guestIds, frame, f?.label, f?.maxK);
        return { fit: f ? { w: frame.w, h: frame.h, scale: f.scale } : null, frame, seats };
    }, [seated, guests, box, headH]);
    // Keyed on the sizes alone, so new class data (a write job finishing) doesn't reset the view.
    const [stageW, stageH, boxW, boxH] = fit && box ? [fit.w * fit.scale, fit.h * fit.scale, box.w, box.h] : [0, 0, 0, 0];
    const stage = useMemo(() => (stageW ? { w: stageW, h: stageH, boxW, boxH } : null), [stageW, stageH, boxW, boxH]);
    const [zoom, setZoomState] = useState({ z: 1, x: 0, y: 0 });
    const zoomRef = useRef(zoom);
    const setZoom = (v) => {
        zoomRef.current = v;
        setZoomState(v);
    };
    // The whole room to begin with (and again whenever the window changes shape).
    useEffect(() => {
        if (stage)
            setZoom(homeView(stage));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stage]);
    // How far apart neighbouring desks are on screen, for what the labels can hold.
    const deskGapArt = useMemo(() => {
        let gap = Infinity;
        for (const a of seats)
            for (const b of seats)
                if (a !== b && Math.abs(a.labelY - b.labelY) < 12)
                    gap = Math.min(gap, Math.abs(a.cx - b.cx));
        return Number.isFinite(gap) ? gap : 80;
    }, [seats]);
    const deskGap = deskGapArt * (fit?.scale ?? 1) * zoom.z;
    const labelW = Math.max(LABEL.w, Math.min(168, deskGap - 6));
    // Once the board is out of view, a strip under the header says what's playing.
    const boardGone = !!stage && !!fit && shownFraction(boardRect(frame), fit.scale, zoom, stage, headH) < 0.5;
    const seatById = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);
    const inRoom = useMemo(() => [...guests, ...seated], [guests, seated]);
    const [addingGuest, setAddingGuest] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    // Every visit shuffles each student's songs afresh, so the room sounds different each time.
    const { seed } = band;
    useEffect(() => {
        const songs = new Map();
        for (const m of inRoom) {
            const list = playlistOf(m, seed);
            if (list.length)
                songs.set(m.id, list);
        }
        audio.setSongs(songs);
    }, [inRoom, audio, seed]);
    const classStudents = useMemo(() => inRoom.map((m) => ({ id: m.id, character: m.character, palette: palettes.get(m.id) })).filter((s) => s.palette), [inRoom, palettes]);
    // Every song in the room, for the chalkboard.
    const songInfo = useMemo(() => {
        const out = new Map();
        for (const m of inRoom)
            for (const t of m.stats.top_songs)
                out.set(t.song_key, { title: t.title, artist: t.artists.join(', ') });
        return out;
    }, [inRoom]);
    // The whole class dances to the loudest song heard, and the board says what it is.
    // The room is lit by the hour it is here; posters and books take the class's album colours.
    const [hour, setHour] = useState(() => hourOf(new Date()));
    useEffect(() => {
        const t = setInterval(() => setHour(hourOf(new Date())), 60_000);
        return () => clearInterval(t);
    }, []);
    const [rev, setRev] = useState(classVisit.rev);
    const accents = useMemo(() => accentsOf(classStudents.map((s) => s.palette)), [classStudents]);
    // It's painted off the page, and again when something's been switched, or anyone changes.
    const painter = useRef(null);
    useEffect(() => {
        const p = (painter.current = new Painter());
        return () => p.end();
    }, []);
    const paintedFor = useRef('');
    useEffect(() => {
        void rev;
        const size = `${frame.w}|${frame.h}|${frame.top}`;
        void painter.current?.set({ kind: 'class', frame, hour, accents, flipped: { ...classVisit.flipped }, title, students: classStudents, seats }, 0, paintedFor.current !== size);
        paintedFor.current = size;
    }, [frame, hour, accents, rev, title, classStudents, seats]);
    const lastChalk = book.notes.find((x) => x.member_id === null);
    const chalked = useMemo(() => (lastChalk ? { title: lastChalk.text.replace(/\s+/g, ' '), artist: `- ${firstName(lastChalk.author.name)}` } : null), [lastChalk]);
    const cursorRef = useRef(null);
    const [onThing, setOnThing] = useState(false);
    const things = useRef([]);
    const thingAt = (x, y) => things.current.filter((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h).sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? null;
    const touchRoom = (x, y) => {
        const z = thingAt(x, y);
        if (!z)
            return;
        track('Object touched', { object: z.id, room: 'the classroom' });
        touchThing(classVisit, z, hour, performance.now() / 1000);
        setRev(classVisit.rev);
    };
    const shot = useCallback((still) => {
        const now = audio.nowPlaying();
        const m = still ? musicOf(null, 0) : musicOf(audio.hearing(), performance.now() / 1000, classVisit.poked, classVisit.flow);
        // With nothing playing, the board shows what a visitor last chalked on it.
        return { kind: 'class', music: heardOf(m), poked: { ...classVisit.poked }, song: now ? (songInfo.get(now.key) ?? null) : chalked, hovered: hoveredRef.current, cursor: cursorRef.current };
    }, [audio, songInfo, chalked]);
    const scale = fit?.scale ?? 1;
    const scenes = useMemo(() => ({
        painter,
        look: () => ({ camera: { ox: 0, oy: 0, pan: 0, scale: scale * zoomRef.current.z }, from: 'all', to: null, k: 0 }),
        shot,
        touch: (z) => void (things.current = z),
    }), [shot, scale]);
    // The strip is drawn at three CSS px per art pixel, whatever the room's zoom.
    const stripW = Math.max(40, Math.ceil((box?.w ?? 300) / 3));
    const drawStrip = useCallback((tick) => {
        const now = audio.nowPlaying();
        return drawSongStrip(now ? (songInfo.get(now.key) ?? null) : null, stripW, tick);
    }, [audio, songInfo, stripW]);
    const seatAt = (x, y) => seats.find((s) => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) ?? null;
    const roomRef = useRef(null);
    const toRoom = (e) => {
        const r = roomRef.current.getBoundingClientRect();
        return { x: ((e.clientX - r.left) / r.width) * frame.w, y: ((e.clientY - r.top) / r.height) * frame.h };
    };
    const points = useMemo(() => seats.map((s) => ({ id: s.id, x: s.cx, y: s.cy })), [seats]);
    // Bigger characters stand further apart: each carries further.
    const reach = 130 * (seats[0]?.k ?? 1);
    /** Listen from `pt` (the student there alone, when on one). */
    const listenAt = (pt, solo) => {
        setSolo(solo);
        audio.setTargets(mixWeights(points, pt, solo, reach));
    };
    /** The student somebody's listening to by themselves, for having gone to them. */
    const [solo, setSolo] = useState(null);
    const belowRef = useRef(null);
    // A touch screen has no hover: a finger moves the listening spot (it stays
    // where it's lifted), the first tap on a student plays them alone and shows
    // their card, and a second tap opens their page.
    const [listening, setListening] = useState(false);
    const [ear, setEar] = useState(null);
    const touch = useRef(null);
    useEffect(() => {
        const m = listening && solo ? inRoom.find((x) => x.id === solo) : null;
        if (!m)
            return;
        const t = setTimeout(() => {
            const now = audio.nowPlaying();
            const song = now?.id === m.id ? songInfo.get(now.key) : undefined;
            track('Listened in', { student: nameOf(m), song: song?.title, artist: song?.artist });
        }, LISTENED);
        return () => clearTimeout(t);
        // (New class data isn't listening in again.)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [listening, solo]);
    const soloOn = (seat) => {
        setEar({ x: seat.cx, y: seat.cy });
        listenAt({ x: seat.cx, y: seat.cy }, seat.id);
    };
    // Sound starts with the first student alone (not a crowd at once).
    useEffect(() => {
        if (!listening)
            return;
        const first = seatById.get(seated[0]?.id ?? '') ?? seats[0];
        if (!first)
            return;
        const spot = { x: first.cx, y: first.cy };
        setEar(spot);
        listenAt(spot, first.id);
        setSolo(null); // (nobody chose them)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [listening]);
    // Zooming and panning. Fingers: one moves the listening spot, two pinch
    // and pan. Mouse: ctrl/⌘ + wheel zooms at the cursor, the wheel pans once
    // zoomed in, and space- or right-drag pans.
    const outerRef = useRef(null);
    const hoveringRoom = useRef(false);
    const fingers = useRef(new Map());
    const pinching = useRef(null);
    /** Fingers stay off the listening spot after a pinch until they've all lifted. */
    const afterPinch = useRef(false);
    const panning = useRef(null);
    const spaceHeld = useRef(false);
    const [grab, setGrab] = useState(false);
    const inBox = (e) => {
        const r = outerRef.current.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const twoFingers = () => {
        const [a, b] = [...fingers.current.values()];
        return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, spread: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    const zoomBy = (factor, at) => {
        if (!stage)
            return;
        trackOnce('Zoomed', { by: 'button' });
        const v = zoomRef.current;
        setZoom(zoomAt(v, v.z * factor, at?.x ?? stage.boxW / 2, at?.y ?? stage.boxH / 2, stage));
    };
    useEffect(() => {
        const el = outerRef.current;
        if (!el || !stage)
            return;
        const onWheel = (e) => {
            const v = zoomRef.current;
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                const r = el.getBoundingClientRect();
                trackOnce('Zoomed', { by: 'wheel' });
                setZoom(zoomAt(v, v.z * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.002)), e.clientX - r.left, e.clientY - r.top, stage));
            }
            else if (v.z > 1.001) {
                // Zoomed in, the wheel pans; at the room's edge it scrolls the page again.
                const next = clampView({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }, stage);
                if (next.x === v.x && next.y === v.y)
                    return;
                e.preventDefault();
                setZoom(next);
            }
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, [stage, trackOnce]);
    useEffect(() => {
        const typing = (t) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName));
        const down = (e) => {
            if (e.code !== 'Space' || typing(e.target) || !hoveringRoom.current)
                return;
            e.preventDefault();
            spaceHeld.current = true;
            setGrab(true);
        };
        const up = (e) => {
            if (e.code !== 'Space')
                return;
            spaceHeld.current = false;
            setGrab(false);
        };
        document.addEventListener('keydown', down);
        document.addEventListener('keyup', up);
        return () => {
            document.removeEventListener('keydown', down);
            document.removeEventListener('keyup', up);
        };
    }, []);
    const onDown = (e) => {
        if (e.pointerType === 'touch') {
            fingers.current.set(e.pointerId, inBox(e));
            if (fingers.current.size >= 2) {
                // A second finger: pinch and pan; no tap, and the listening spot stays put.
                if (touch.current)
                    touch.current.moved = true;
                afterPinch.current = true;
                pinching.current = { view: zoomRef.current, ...twoFingers() };
                return;
            }
            afterPinch.current = false;
            touch.current = { before: hoveredRef.current, x: e.clientX, y: e.clientY, moved: false };
            const pt = toRoom(e);
            const seat = seatAt(pt.x, pt.y);
            setEar(pt);
            listenAt(pt, seat?.id ?? null);
            return;
        }
        if (e.button === 2 || (e.button === 0 && spaceHeld.current)) {
            e.preventDefault();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            panning.current = { x: e.clientX, y: e.clientY, view: zoomRef.current };
            setGrab(true);
        }
    };
    const onUp = (e) => {
        if (e.pointerType === 'touch') {
            fingers.current.delete(e.pointerId);
            if (fingers.current.size < 2)
                pinching.current = null;
            if (fingers.current.size === 0)
                afterPinch.current = false;
            return;
        }
        if (panning.current) {
            panning.current = null;
            setGrab(spaceHeld.current);
        }
    };
    const onMove = (e) => {
        hoveringRoom.current = true;
        if (e.pointerType === 'touch' && fingers.current.has(e.pointerId))
            fingers.current.set(e.pointerId, inBox(e));
        if (pinching.current && fingers.current.size >= 2 && stage) {
            const { mid, spread } = twoFingers();
            trackOnce('Zoomed', { by: 'fingers' });
            setZoom(pinch(pinching.current, mid, spread, stage));
            return;
        }
        if (panning.current && stage) {
            const p = panning.current;
            setZoom(clampView({ ...p.view, x: p.view.x + e.clientX - p.x, y: p.view.y + e.clientY - p.y }, stage));
            return;
        }
        const pt = toRoom(e);
        const seat = seatAt(pt.x, pt.y);
        if (e.pointerType === 'touch') {
            const t = touch.current;
            if (!t || afterPinch.current)
                return;
            if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10)
                t.moved = true;
            setEar(pt);
            setHovered(seat?.id ?? null);
            listenAt(pt, seat?.id ?? null);
            return;
        }
        if (spaceHeld.current)
            return;
        setEar(null); // the cursor is the listener now
        cursorRef.current = pt;
        setOnThing(!seat && !!thingAt(pt.x, pt.y));
        setHovered(seat?.id ?? null);
        listenAt(pt, seat?.id ?? null);
    };
    const onLeave = (e) => {
        hoveringRoom.current = false;
        if (e.pointerType === 'touch')
            return; // the finger's spot stays
        setHovered(null);
        cursorRef.current = null;
        setOnThing(false);
        setSolo(null);
        audio.setTargets(new Map());
    };
    /** Whether a click on student `id` should open them (on touch: only a second tap, never a drag). */
    const opens = (id) => {
        const t = touch.current;
        if (!t)
            return true;
        touch.current = null;
        if (t.moved)
            return false;
        if (t.before === id)
            return true;
        setHovered(id);
        return false;
    };
    const hoverIfMouse = (id) => (e) => e.pointerType !== 'touch' && setHovered(id);
    const labelClick = (id) => (e) => {
        if (opens(id)) {
            opened(id, 'their name');
            return audio.handOff(id);
        }
        e.preventDefault();
        const seat = seatById.get(id);
        if (seat)
            soloOn(seat);
    };
    if (error && !view)
        return _jsx("p", { className: "p-10 text-center text-red-300", children: error });
    if (!view)
        return _jsx("p", { className: "p-10 text-center text-stone-500", children: "Taking the register\u2026" });
    if (theirs && view.members.length === 0)
        return (_jsxs("div", { className: "mx-auto max-w-lg px-6 py-24 text-center space-y-4", children: [_jsx("h1", { className: "text-2xl text-stone-100", children: title }), _jsx("p", { style: { fontFamily: STORY }, children: view.others > 0 ? 'Nobody’s out in front today.' : 'Nobody has enrolled yet.' }), _jsx(OthersLine, { others: view.others })] }));
    if (view.members.length === 0)
        return (_jsxs("div", { className: "mx-auto max-w-lg px-6 py-24 text-center space-y-4", children: [_jsx("h1", { className: "text-2xl text-stone-100", children: "Band Class" }), _jsx("p", { style: { fontFamily: STORY }, children: "No music yet, so nobody has enrolled." }), _jsxs("p", { className: "text-sm text-stone-400", children: ["Connect a scrobbler or import your plays in", ' ', _jsx(Link, { to: bandHost().setUp.music, className: "underline", style: { color: AMBER }, children: bandHost().setUp.musicLabel }), "."] }), _jsxs("p", { className: "text-sm text-stone-400", children: ["Meanwhile, you can", ' ', _jsx(Link, { to: `${bandHost().base}/people`, className: "underline", style: { color: AMBER }, children: "visit someone else\u2019s class" }), "."] })] }));
    const { draft: startDraft, setView } = band;
    /** What there is under the room. */
    const below = editing ? 'Eras, guests & kits' : hasUniverse(view) ? 'Their universe' : hallway.length ? 'Guests & the hallway' : guests.length ? 'Guest performers' : 'Guestbook';
    const pct = (v, of) => `${(v / of) * 100}%`;
    const writeAndEdit = (_jsxs(_Fragment, { children: [_jsx(WriteButton, {}), _jsx(RoomsButton, {}), _jsxs("button", { type: "button", onClick: () => setEditing(!editing), className: "flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white", "aria-pressed": editing, children: [editing ? _jsx(BookOpen, { size: 14 }) : _jsx(PenLine, { size: 14 }), editing ? 'Done editing' : 'Edit'] })] }));
    // Over whoever the cursor (or a first tap) is on: who they are, and three things to know.
    const shown = inRoom.find((m) => m.id === hovered);
    const seat = shown && seatById.get(shown.id);
    let card = null;
    if (shown && seat && fit && box) {
        const w = Math.min(290, box.w - 16);
        const k = fit.scale * zoom.z;
        const left = Math.max(8, Math.min(box.w - w - 8, zoom.x + seat.cx * k - w / 2));
        const head = zoom.y + seat.y * k;
        const above = head - headH > 190;
        const c = shown.character;
        const plays = c.details.find(([l]) => l === 'Instrument')?.[1] ?? INSTRUMENTS.find((i) => i.id === c.instrument)?.label ?? '';
        card = (_jsxs("div", { role: "tooltip", className: "pointer-events-none absolute z-20 rounded-lg border border-white/15 bg-[#15131b]/95 px-3 py-2 text-xs leading-snug text-stone-200 shadow-xl", style: { left, width: w, ...(above ? { bottom: box.h - head + 6 } : { top: Math.min(zoom.y + seat.labelY * k + 34, box.h - 170) }) }, children: [_jsx("p", { className: "text-sm font-semibold text-stone-50", children: displayName(shown, students.indexOf(shown)) }), c.title && _jsx("p", { className: "italic text-amber-200/90", children: c.title }), _jsxs("p", { className: "mt-0.5 text-stone-400", children: [eraOf(shown), eraOf(shown) && plays && ' · ', _jsx(RichLine, { text: plays, members: [] })] }), highlightsOf(shown).length > 0 && (_jsx("ul", { className: "mt-1.5 list-disc space-y-0.5 pl-4", children: highlightsOf(shown).slice(0, 3).map((h) => (_jsx("li", { children: h }, h))) }))] }));
    }
    const { ExportButton } = bandHost();
    /** The camp that came with an exported copy. */
    const camp = bandHost().exported()?.extra(EXPORT_CAMP_KEY);
    const pill = 'flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white';
    /** (Their own class only: nobody else hears of it.) */
    const toSky = !readOnly && view.constellation && (_jsxs(Link, { to: `${bandHost().base}/sky`, className: pill, children: [_jsx(Sparkles, { size: 14 }), " Search Constellation"] }));
    const goElsewhere = (_jsxs(_Fragment, { children: [_jsxs(Link, { to: `${bandHost().base}/camp`, className: pill, children: [_jsx(Tent, { size: 14 }), " Band Camp"] }), toSky, _jsxs(Link, { to: `${bandHost().base}/people`, className: pill, children: [_jsx(Users, { size: 14 }), " People"] })] }));
    const exportButton = ExportButton && _jsx(ExportButton, { className: "rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white disabled:opacity-70" });
    const header = (_jsxs("header", { ref: headRef, className: `absolute inset-x-0 top-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 bg-black/55 px-4 backdrop-blur-sm sm:px-8 ${narrow ? 'py-2' : 'py-2.5'}`, children: [_jsxs("div", { className: "min-w-0 flex-1", children: [!narrow && _jsx("p", { className: "text-[10px] uppercase tracking-[0.25em] text-stone-400", children: theirs ? (view.owner?.name ? `${view.owner.name}’s class` : 'A band class') : bandHost().eyebrow }), _jsx("h1", { className: `truncate font-semibold text-stone-50 ${narrow ? 'text-base' : 'text-lg sm:text-2xl'}`, children: title }), !narrow && view.state.subtitle && (_jsx("p", { className: "truncate text-xs sm:text-sm text-stone-300", style: { fontFamily: STORY }, children: view.state.subtitle }))] }), _jsxs("div", { className: "flex items-center gap-2", children: [_jsx(SoundControl, { engine: audio, onChange: setListening, grows: "left" }), camp && (_jsxs(Link, { to: `${bandHost().base}/camp/${EXPORTED_CAMP}`, className: pill, title: camp, "aria-label": "Band Camp", onClick: () => track('Band Camp opened', { from: 'the classroom' }), children: [_jsx(Tent, { size: 14 }), " ", _jsx("span", { className: "hidden sm:inline", children: "Band Camp" })] })), theirs && view.access === 'visitor' && (_jsxs(_Fragment, { children: [_jsx(Link, { to: bandHost().base, className: pill, children: "My class" }), goElsewhere] })), !readOnly &&
                        (narrow ? (_jsxs("div", { className: "relative", children: [_jsx("button", { type: "button", onClick: () => setMenuOpen(!menuOpen), "aria-label": "More: camp, people, write, edit, export", "aria-expanded": menuOpen, className: "flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/30 text-stone-300 hover:text-white", children: _jsx(MoreHorizontal, { size: 16 }) }), menuOpen && _jsx("button", { type: "button", "aria-hidden": true, tabIndex: -1, className: "fixed inset-0 z-30 cursor-default", onClick: () => setMenuOpen(false) }), _jsxs("div", { className: "absolute right-0 top-full z-40 mt-2 flex flex-col items-stretch gap-2 rounded-xl border border-white/10 bg-[#15131b]/95 p-2 shadow-lg", style: menuOpen ? undefined : { display: 'none' }, children: [_jsxs("div", { className: "flex flex-col items-stretch gap-2", onClickCapture: () => setTimeout(() => setMenuOpen(false), 0), children: [goElsewhere, writeAndEdit] }), exportButton] })] })) : (_jsxs(_Fragment, { children: [goElsewhere, writeAndEdit, exportButton] })))] }), isExported() && !hasIntro(view.state.intro ?? null) && (_jsxs("p", { className: "basis-full text-xs leading-snug text-stone-300 sm:text-sm", style: { fontFamily: STORY }, children: ["Everyone here is a chapter of ", view.owner?.name ? `${view.owner.name}’s` : 'one person’s', " life in music, reimagined as a student in a band class. Turn the sound on, listen in on them, and open one to read their story."] })), _jsx("div", { className: "basis-full empty:hidden", children: _jsx(JobStatusLine, {}) })] }));
    return (_jsxs("div", { children: [_jsxs("div", { className: "flex flex-col", style: { height: 'calc(100dvh - var(--toy-top))' }, children: [_jsxs("div", { ref: outerRef, className: "relative min-h-0 flex-1", style: { overflow: 'hidden', background: '#3a2f3f' }, children: [_jsx("div", { ref: boxRef, "aria-hidden": true, className: "pointer-events-none invisible absolute inset-0" }), header, listening && boardGone && (_jsx("div", { className: "pointer-events-none absolute inset-x-0 z-20", style: { top: headH }, children: _jsx(PixelCanvas, { width: stripW, height: STRIP_H, draw: drawStrip, fps: 24, label: "The song playing", className: "block w-full", style: { height: STRIP_H * ((box?.w ?? stripW * 3) / stripW) } }) })), _jsxs("div", { ref: roomRef, className: "absolute select-none", style: {
                                    width: stage ? stage.w * zoom.z : '100%',
                                    height: stage ? stage.h * zoom.z : '100%',
                                    left: stage ? zoom.x : 0,
                                    top: stage ? zoom.y : 0,
                                    // Fingers are ours here: one listens, two zoom and pan.
                                    touchAction: 'none',
                                    cursor: grab ? 'grab' : undefined,
                                }, onPointerDown: onDown, onPointerMove: onMove, onPointerUp: onUp, onPointerCancel: onUp, onPointerLeave: onLeave, onContextMenu: (e) => e.preventDefault(), children: [_jsx(Picture, { width: frame.w, height: frame.h, scenes: scenes, label: `A classroom of ${students.length} students, one for each era of ${theirs ? 'their' : 'your'} listening${guests.length ? `, with ${guests.length} guest${guests.length === 1 ? '' : 's'} at the front` : ''}`, className: "block h-full w-full", style: { cursor: grab ? 'grab' : hovered || onThing ? 'pointer' : 'default' }, onClick: (e) => {
                                            const pt = toRoom(e);
                                            const seat = seatAt(pt.x, pt.y);
                                            const tap = touch.current;
                                            if (seat && opens(seat.id)) {
                                                opened(seat.id, 'the classroom');
                                                audio.handOff(seat.id); // their song plays on, on their page
                                                navigate(seat.id);
                                            }
                                            else if (seat && tap && !tap.moved)
                                                soloOn(seat); // first tap: hear them alone
                                            else if (!seat) {
                                                touch.current = null;
                                                setHovered(null);
                                                if (!tap?.moved)
                                                    touchRoom(pt.x, pt.y); // a lamp, the globe, the sky...
                                            }
                                        } }), seats.map((seat) => {
                                        const m = inRoom.find((s) => s.id === seat.id);
                                        const full = displayName(m, seat.guest ? 0 : students.indexOf(m));
                                        return (_jsxs(Link, { to: seat.id, onFocus: () => setHovered(seat.id), onBlur: () => setHovered(null), onPointerEnter: hoverIfMouse(seat.id), onClick: labelClick(seat.id), "aria-label": [`${full}${seat.guest ? ' (guest)' : ''}`, m.cast?.era || shortSpan(m.from, m.to)].filter(Boolean).join(', '), className: `absolute -translate-x-1/2 rounded text-center leading-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${seat.guest ? 'bg-black/60 px-1.5 py-0.5' : ''}`, style: { left: pct(seat.cx, frame.w), top: pct(seat.labelY, frame.h), width: seat.guest ? undefined : labelW, maxWidth: labelW }, children: [_jsxs("span", { className: `block truncate text-[11px] font-semibold ${seat.guest ? 'text-amber-100' : 'text-white [text-shadow:0_1px_2px_rgba(20,8,16,0.95),0_0_4px_rgba(20,8,16,0.7)]'}`, children: [seat.guest && '★ ', firstName(full)] }), _jsx("span", { className: `block truncate text-[10px] tabular-nums ${seat.guest ? 'text-stone-300' : 'text-stone-100 [text-shadow:0_1px_2px_rgba(20,8,16,0.95)]'}`, children: numSpan(m.from, m.to) })] }, seat.id));
                                    }), listening && ear && (_jsx("span", { "aria-hidden": true, className: "pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-200/70 bg-black/60 p-1 text-amber-200 shadow", style: { left: pct(ear.x, frame.w), top: pct(ear.y, frame.h) }, children: _jsx(Headphones, { size: 14 }) }))] }), card] }), _jsxs("div", { className: "shrink-0 space-y-1 bg-[#15131b] px-2 py-1", children: [_jsx(OthersLine, { others: view.others }), _jsxs("div", { className: "flex items-center", children: [_jsx("div", { className: "flex w-24 shrink-0 text-stone-200", children: _jsxs("button", { type: "button", onClick: () => {
                                                track('Settings opened');
                                                setSettings(true);
                                            }, "aria-label": "Settings", title: "Settings", className: "flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11px] hover:bg-white/10 hover:text-white", children: [_jsx(Settings, { size: 15 }), " ", _jsx("span", { className: "hidden sm:inline", children: "Settings" })] }) }), _jsx("div", { className: "flex min-w-0 flex-1 justify-center", children: (editing || guests.length > 0 || hallway.length > 0 || book.open || hasUniverse(view)) && (_jsxs("button", { type: "button", onClick: () => {
                                                track(`${below} opened`);
                                                belowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                            }, className: "flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] text-stone-200 hover:bg-white/10 hover:text-white", children: [below, " ", _jsx(ChevronDown, { size: 13 })] })) }), _jsx("div", { className: "flex w-24 shrink-0 text-stone-200", children: [
                                            { label: 'Zoom out', icon: _jsx(Minus, { size: 15 }), on: () => zoomBy(1 / 1.5), off: zoom.z <= 1.001 },
                                            { label: 'Zoom in', icon: _jsx(Plus, { size: 15 }), on: () => zoomBy(1.5), off: zoom.z >= MAX_ZOOM - 0.01 },
                                            { label: 'The whole room', icon: _jsx(Maximize, { size: 14 }), on: () => stage && setZoom(homeView(stage)), off: zoom.z <= 1.001 },
                                        ].map((b) => (_jsx("button", { type: "button", onClick: b.on, disabled: b.off, "aria-label": b.label, title: b.label, className: "flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white disabled:opacity-35", children: b.icon }, b.label))) })] })] })] }), _jsxs("div", { ref: belowRef, className: "mx-auto max-w-6xl px-4 sm:px-8 py-6 space-y-5", children: [editing && _jsx(TitleFields, {}), editing && _jsx(RestyleButton, {}), editing && _jsx(ClassTools, {}), editing && !view.state.cast_only && _jsx(EraBar, {}), editing &&
                        (addingGuest ? (_jsxs("section", { className: "space-y-2", "aria-label": "Add a guest performer", children: [_jsx("h2", { className: "text-[11px] uppercase tracking-[0.25em] text-stone-500", children: "A guest performer" }), _jsxs("p", { className: "text-xs text-stone-500", style: { fontFamily: STORY }, children: ["Pick the songs or artists they stand for, and when. They get a page, a look and a room of their own", view.llm_configured ? ', and the LLM writes them' : '', "."] }), _jsx(GuestForm, { members: view.members, submitLabel: "Add guest", onCancel: () => setAddingGuest(false), onSubmit: async (g) => {
                                        const r = await bandApi.addGuest(g);
                                        setView(r.view);
                                        setAddingGuest(false);
                                        if (view.llm_configured)
                                            await startDraft({ ids: [r.id] });
                                    } })] })) : (_jsxs("button", { type: "button", onClick: () => setAddingGuest(true), className: "flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white", children: [_jsx(UserPlus, { size: 14 }), " Add a guest performer"] }))), editing && _jsx(KitsPanel, {}), _jsx(Universe, { view: view }), guests.length > 0 && (_jsxs("section", { className: "space-y-2", children: [_jsx("h2", { className: "text-[11px] uppercase tracking-[0.25em] text-stone-500", children: "Guest performers" }), _jsx("ul", { className: "flex flex-wrap gap-2", children: guests.map((m) => (_jsx("li", { children: _jsxs(Link, { to: m.id, onClick: () => opened(m.id, 'the guests'), className: "block rounded border border-amber-300/20 bg-black/20 px-3 py-2 text-xs hover:border-amber-300/50", children: [_jsxs("span", { className: "text-amber-100", children: ["\u2605 ", displayName(m, 0)] }), _jsxs("span", { className: "ml-2 text-stone-500", children: [shortSpan(m.from, m.to), " \u00B7 ", n(m.stats.plays), " plays"] })] }) }, m.id))) })] })), hallway.length > 0 && (_jsxs("section", { className: "space-y-2", children: [_jsx("h2", { className: "text-[11px] uppercase tracking-[0.25em] text-stone-500", children: "In the hallway" }), _jsx("ul", { className: "flex flex-wrap gap-2", children: hallway.map((m) => (_jsx("li", { children: _jsxs(Link, { to: m.id, onClick: () => opened(m.id, 'the hallway'), className: "block rounded border border-white/10 bg-black/20 px-3 py-2 text-xs hover:border-white/30", children: [_jsx("span", { className: "text-stone-200", children: displayName(m, 0) }), _jsxs("span", { className: "ml-2 text-stone-500", children: [shortSpan(m.from, m.to), " \u00B7 ", n(m.stats.plays), " plays"] })] }) }, m.id))) })] })), _jsx(Guestbook, { book: book, memberId: null, title: "On the chalkboard", placeholder: "Chalk something on the board" }), readOnly && contact?.url && (_jsx("a", { href: contactLink(contact), onClick: () => track('Let’s talk clicked', { from: 'the classroom' }), target: "_blank", rel: "noopener noreferrer", className: "inline-block text-sm underline underline-offset-4", style: { color: AMBER, fontFamily: STORY }, children: contact.label || LETS_TALK })), settings && _jsx(SettingsDialog, { debug: source.kind !== 'link' && !isExported(), onClose: () => setSettings(false) }), error && _jsx("p", { className: "pt-6 text-[11px] text-red-300", children: error })] })] }));
}
