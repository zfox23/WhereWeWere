/**
 * Band Class — the classroom: every student in the band room, their names and
 * months under them. Things on its walls answer a touch (art/classroom.ts). With sound on, where the cursor (or a finger) is sets
 * whose songs are heard; click (on a touch screen, tap twice) for a page. Edit mode adds the title fields and the era bar.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, PenLine, BookOpen, Headphones, Shirt, Sparkles, UserPlus, ChevronDown, MoreHorizontal, Plus, Minus, Maximize } from 'lucide-react';
import { clampView, homeView, pinch, shownFraction, zoomAt, MAX_ZOOM, type Stage, type View } from './zoom';
import { usePageTitle } from '../../../../client/src/utils/pageTitle';
import { bandApi } from './api';
import { ClassAudio, mixWeights } from './audio';
import { SoundControl } from './SoundControl';
import {
  CORE_FRAME,
  STRIP_H,
  boardRect,
  buildClassroom,
  drawClassroom,
  drawSongStrip,
  fitClass,
  hourOf,
  layoutClass,
  type BoardSong,
  type Seat,
} from './art/classroom';
import { musicOf, newVisit, touch as touchThing, type Touchable, type Visit } from './art/stage';
import { hex } from './pixel';
import { devicePixelRatio, useBoxSize } from './fit';
import { EraBar } from './EraBar';
import { GuestForm } from './GuestForm';
import { KitsPanel } from './KitsPanel';
import { displayName, firstName, n, numSpan, playlistOf, shortSpan } from './format';
import { InlineConfirm } from './InlineConfirm';
import { PixelCanvas } from './PixelCanvas';
import { AMBER, STORY } from './theme';
import { useBandContext } from './useBand';
import { ToyExportButton } from '../../../../client/src/toyExport/ToyExportButton';
import { isToyExport } from '../../../../client/src/toyExport/mode';

export function JobStatusLine() {
  const { job, jobError, cancelJob } = useBandContext();
  const running = job && ['pending', 'running'].includes(job.status);
  if (jobError) return <p className="text-xs text-red-300">{jobError}</p>;
  if (!running) return null;
  return (
    <p className="flex items-center gap-2 text-xs text-stone-400" role="status">
      <Loader2 size={13} className="animate-spin" />
      {job.progress?.message ?? 'Writing…'}
      <button type="button" onClick={cancelJob} className="underline decoration-stone-600 hover:text-stone-200">
        Stop
      </button>
    </p>
  );
}

function TitleFields() {
  const { view, setView } = useBandContext();
  const [title, setTitle] = useState(view?.state.title ?? '');
  const [subtitle, setSubtitle] = useState(view?.state.subtitle ?? '');
  if (!view) return null;
  const save = async (body: { title?: string; subtitle?: string }) => {
    const r = await bandApi.setTitle(body);
    setView({ ...view, state: { ...view.state, ...r } });
  };
  const input = 'w-full rounded border border-white/10 bg-black/30 px-2 py-1 text-stone-100 focus:border-amber-300/60 focus:outline-none';
  return (
    <div className="grid gap-2 sm:grid-cols-2 text-xs">
      <label className="space-y-1">
        <span className="text-stone-400">Room name</span>
        <input className={input} value={title} placeholder={view.default_title} maxLength={80} onChange={(e) => setTitle(e.target.value)} onBlur={() => save({ title })} />
      </label>
      <label className="space-y-1">
        <span className="text-stone-400">Under it</span>
        <input className={input} value={subtitle} placeholder="The Alter Egos of …" maxLength={140} onChange={(e) => setSubtitle(e.target.value)} onBlur={() => save({ subtitle })} />
      </label>
    </div>
  );
}

export function WriteButton({ ids, label }: { ids?: string[]; label?: string }) {
  const { view, draft, job } = useBandContext();
  const [confirm, setConfirm] = useState(false);
  if (!view) return null;
  const running = !!job && ['pending', 'running'].includes(job.status);
  if (!view.llm_configured) {
    return (
      <Link to="/data?tab=connection:llm" className="text-xs text-stone-400 underline decoration-stone-600 hover:text-stone-200">
        Set up the LLM to write the class
      </Link>
    );
  }
  const pool = view.members.filter((m) => !ids || ids.includes(m.id));
  const unwritten = pool.filter((m) => !m.character.drafted_at).length;
  if (confirm) {
    return (
      <InlineConfirm
        message={`Redraft ${ids ? 'this student' : `all ${pool.length}`}? Anything you wrote yourself stays.`}
        confirmLabel="Redraft"
        onConfirm={() => {
          setConfirm(false);
          draft({ ids });
        }}
        onCancel={() => setConfirm(false)}
      />
    );
  }
  return (
    <button
      type="button"
      disabled={running || pool.length === 0}
      onClick={() => (unwritten > 0 ? draft({ ids, onlyNew: !ids }) : setConfirm(true))}
      className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-stone-900 disabled:opacity-50"
      style={{ background: AMBER }}
    >
      <Sparkles size={14} />
      {label ?? (unwritten > 0 ? (unwritten === pool.length ? 'Write the class' : `Write ${unwritten} new`) : 'Redraft the class')}
    </button>
  );
}

/** Asks the LLM for everyone's look again, from the whole wardrobe. Stories stay as they are, and so do looks the user chose. */
export function RestyleButton() {
  const { view, draft, job } = useBandContext();
  const [confirm, setConfirm] = useState(false);
  if (!view?.llm_configured || view.members.length === 0) return null;
  const running = !!job && ['pending', 'running'].includes(job.status);
  const theirs = view.members.filter((m) => !m.character.edited.includes('look')).length;
  if (confirm) {
    return (
      <InlineConfirm
        message={`New looks for ${theirs === view.members.length ? 'everyone' : `${theirs} of ${view.members.length} (looks you chose stay)`}? Stories don’t change.`}
        confirmLabel="Restyle"
        onConfirm={() => {
          setConfirm(false);
          draft({ fields: ['look'] });
        }}
        onCancel={() => setConfirm(false)}
      />
    );
  }
  return (
    <button
      type="button"
      disabled={running || theirs === 0}
      title={theirs === 0 ? 'You’ve chosen every look yourself' : undefined}
      onClick={() => setConfirm(true)}
      className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white disabled:opacity-50"
    >
      <Shirt size={14} /> Restyle the class
    </button>
  );
}

/** Colours for the room's posters and books until any album art has loaded. */
const POSTER_COLOURS = ['#d8344e', '#39c6c0', '#f0c14a', '#7a4fd0', '#3fae7a', '#e2653a', '#5a9ad0'].map(hex);
/** What's been touched in the classroom, for as long as the app is open. */
const classVisit: Visit = newVisit();

/** Narrower than this (CSS px) is a phone: a compact header. */
const NARROW_PX = 640;
/** The room each name label needs under a character (CSS px): a first name over "01/26 - 08/26". */
const LABEL = { w: 80, h: 27 };

export default function ClassroomPage() {
  const band = useBandContext();
  const { view, error, palettes, editing, setEditing } = band;
  const navigate = useNavigate();
  const title = view ? view.state.title || view.default_title : 'Band Class';
  usePageTitle(title);
  const [hovered, setHovered] = useState<string | null>(null);
  const hoveredRef = useRef<string | null>(null);
  hoveredRef.current = hovered;
  const audio = useMemo(() => new ClassAudio(), []);
  useEffect(() => () => audio.destroy(), [audio]);

  const students = useMemo(() => (view?.members ?? []).filter((m) => m.kind === 'era'), [view]);
  const guests = useMemo(() => (view?.members ?? []).filter((m) => m.kind === 'guest'), [view]);
  const hallway = useMemo(() => (view?.members ?? []).filter((m) => m.kind === 'interlude'), [view]);
  // The room fills the window under the app's header; the page's own header
  // floats over a ceiling band at the top. It zooms and pans (pinch and two
  // fingers; ctrl/⌘ + wheel, space- or right-drag, or the corner buttons).
  const [boxRef, box] = useBoxSize();
  const [headRef, head] = useBoxSize();
  const narrow = !!box && box.w > 0 && box.w < NARROW_PX;
  const headH = head?.h ?? 0;
  const { fit, frame, seats } = useMemo(() => {
    const studentIds = students.map((s) => s.id);
    const guestIds = guests.map((g) => g.id);
    // Everyone whole and playing, as big as fits with their names under them; guests at the front.
    const f = box ? fitClass(box.w, box.h, headH, studentIds.length + guestIds.length, devicePixelRatio(), LABEL) : null;
    const frame = f?.frame ?? CORE_FRAME;
    const seats = layoutClass(studentIds, guestIds, frame, f?.label, f?.maxK);
    return { fit: f ? { w: frame.w, h: frame.h, scale: f.scale } : null, frame, seats };
  }, [students, guests, box, headH]);
  // Keyed on the sizes alone, so new class data (a write job finishing) doesn't reset the view.
  const [stageW, stageH, boxW, boxH] = fit && box ? [fit.w * fit.scale, fit.h * fit.scale, box.w, box.h] : [0, 0, 0, 0];
  const stage: Stage | null = useMemo(() => (stageW ? { w: stageW, h: stageH, boxW, boxH } : null), [stageW, stageH, boxW, boxH]);
  const [zoom, setZoomState] = useState<View>({ z: 1, x: 0, y: 0 });
  const zoomRef = useRef(zoom);
  const setZoom = (v: View) => {
    zoomRef.current = v;
    setZoomState(v);
  };
  // The whole room to begin with (and again whenever the window changes shape).
  useEffect(() => {
    if (stage) setZoom(homeView(stage));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);
  // How far apart neighbouring desks are on screen, for what the labels can hold.
  const deskGapArt = useMemo(() => {
    let gap = Infinity;
    for (const a of seats) for (const b of seats) if (a !== b && Math.abs(a.labelY - b.labelY) < 12) gap = Math.min(gap, Math.abs(a.cx - b.cx));
    return Number.isFinite(gap) ? gap : 80;
  }, [seats]);
  const deskGap = deskGapArt * (fit?.scale ?? 1) * zoom.z;
  const labelW = Math.max(LABEL.w, Math.min(168, deskGap - 6));
  // Once the board is out of view, a strip under the header says what's playing.
  const boardGone = !!stage && !!fit && shownFraction(boardRect(frame), fit.scale, zoom, stage, headH) < 0.5;
  const seatById = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);
  const inRoom = useMemo(() => [...guests, ...students], [guests, students]);
  const [addingGuest, setAddingGuest] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Every visit shuffles each student's songs afresh, so the room sounds different each time.
  const { seed } = band;
  useEffect(() => {
    const songs = new Map<string, string[]>();
    for (const m of inRoom) {
      const list = playlistOf(m, seed);
      if (list.length) songs.set(m.id, list);
    }
    audio.setSongs(songs);
  }, [inRoom, audio, seed]);

  const classStudents = useMemo(
    () => inRoom.map((m) => ({ id: m.id, character: m.character, palette: palettes.get(m.id)! })).filter((s) => s.palette),
    [inRoom, palettes],
  );
  // Every song in the room, for the chalkboard.
  const songInfo = useMemo(() => {
    const out = new Map<string, BoardSong>();
    for (const m of inRoom) for (const t of m.stats.top_songs) out.set(t.song_key, { title: t.title, artist: t.artists.join(', ') });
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
  const accents = useMemo(() => {
    const cols = classStudents.flatMap((s) => [s.palette.primary, s.palette.accent]).slice(0, 14);
    return cols.length >= 5 ? cols : POSTER_COLOURS;
  }, [classStudents]);
  const room = useMemo(() => {
    void rev; // painted again when something's been switched
    return buildClassroom(frame, hour, accents, classVisit);
  }, [frame, hour, accents, rev]);
  const cursorRef = useRef<{ x: number; y: number } | null>(null);
  const [onThing, setOnThing] = useState(false);
  const thingAt = (x: number, y: number): Touchable | null =>
    room.touch.filter((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h).sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? null;
  const touchRoom = (x: number, y: number) => {
    const z = thingAt(x, y);
    if (!z) return;
    touchThing(classVisit, z, room.time, performance.now() / 1000);
    setRev(classVisit.rev);
  };
  const draw = useCallback(
    (_tick: number, still: boolean) => {
      const now = audio.nowPlaying();
      const m = still ? musicOf(null, 0) : musicOf(audio.hearing(), performance.now() / 1000, classVisit.poked, classVisit.flow);
      return drawClassroom(room, title, now ? (songInfo.get(now.key) ?? null) : null, classStudents, seats, m, hoveredRef.current, cursorRef.current);
    },
    [title, classStudents, seats, audio, songInfo, room],
  );
  // The strip is drawn at three CSS px per art pixel, whatever the room's zoom.
  const stripW = Math.max(40, Math.ceil((box?.w ?? 300) / 3));
  const drawStrip = useCallback(
    (tick: number) => {
      const now = audio.nowPlaying();
      return drawSongStrip(now ? (songInfo.get(now.key) ?? null) : null, stripW, tick);
    },
    [audio, songInfo, stripW],
  );

  const seatAt = (x: number, y: number): Seat | null => seats.find((s) => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) ?? null;
  const roomRef = useRef<HTMLDivElement | null>(null);
  const toRoom = (e: { clientX: number; clientY: number }) => {
    const r = roomRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * frame.w, y: ((e.clientY - r.top) / r.height) * frame.h };
  };
  const points = useMemo(() => seats.map((s) => ({ id: s.id, x: s.cx, y: s.cy })), [seats]);
  // Bigger characters stand further apart: each carries further.
  const reach = 130 * (seats[0]?.k ?? 1);
  /** Listen from `pt` (the student there alone, when on one). */
  const listenAt = (pt: { x: number; y: number }, solo: string | null) => audio.setTargets(mixWeights(points, pt, solo, reach));
  const belowRef = useRef<HTMLDivElement | null>(null);

  // A touch screen has no hover: a finger moves the listening spot (it stays
  // where it's lifted), the first tap on a student plays them alone and shows
  // their card, and a second tap opens their page.
  const [listening, setListening] = useState(false);
  const [ear, setEar] = useState<{ x: number; y: number } | null>(null);
  const touch = useRef<{ before: string | null; x: number; y: number; moved: boolean } | null>(null);
  const coarse = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches, []);
  const soloOn = (seat: Seat) => {
    setEar({ x: seat.cx, y: seat.cy });
    listenAt({ x: seat.cx, y: seat.cy }, seat.id);
  };

  // Sound starts with the first student alone (not a crowd at once).
  useEffect(() => {
    if (!listening) return;
    const first = seatById.get(students[0]?.id ?? '') ?? seats[0];
    if (!first) return;
    const spot = { x: first.cx, y: first.cy };
    setEar(spot);
    listenAt(spot, first.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening]);

  // Zooming and panning. Fingers: one moves the listening spot, two pinch
  // and pan. Mouse: ctrl/⌘ + wheel zooms at the cursor, the wheel pans once
  // zoomed in, and space- or right-drag pans.
  const outerRef = useRef<HTMLDivElement | null>(null);
  const hoveringRoom = useRef(false);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinching = useRef<{ view: View; mid: { x: number; y: number }; spread: number } | null>(null);
  /** Fingers stay off the listening spot after a pinch until they've all lifted. */
  const afterPinch = useRef(false);
  const panning = useRef<{ x: number; y: number; view: View } | null>(null);
  const spaceHeld = useRef(false);
  const [grab, setGrab] = useState(false);
  const inBox = (e: { clientX: number; clientY: number }) => {
    const r = outerRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const twoFingers = () => {
    const [a, b] = [...fingers.current.values()];
    return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, spread: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const zoomBy = (factor: number, at?: { x: number; y: number }) => {
    if (!stage) return;
    const v = zoomRef.current;
    setZoom(zoomAt(v, v.z * factor, at?.x ?? stage.boxW / 2, at?.y ?? stage.boxH / 2, stage));
  };
  useEffect(() => {
    const el = outerRef.current;
    if (!el || !stage) return;
    const onWheel = (e: WheelEvent) => {
      const v = zoomRef.current;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const r = el.getBoundingClientRect();
        setZoom(zoomAt(v, v.z * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.002)), e.clientX - r.left, e.clientY - r.top, stage));
      } else if (v.z > 1.001) {
        // Zoomed in, the wheel pans; at the room's edge it scrolls the page again.
        const next = clampView({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }, stage);
        if (next.x === v.x && next.y === v.y) return;
        e.preventDefault();
        setZoom(next);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [stage]);
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName));
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || typing(e.target) || !hoveringRoom.current) return;
      e.preventDefault();
      spaceHeld.current = true;
      setGrab(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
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

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      fingers.current.set(e.pointerId, inBox(e));
      if (fingers.current.size >= 2) {
        // A second finger: pinch and pan; no tap, and the listening spot stays put.
        if (touch.current) touch.current.moved = true;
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
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      panning.current = { x: e.clientX, y: e.clientY, view: zoomRef.current };
      setGrab(true);
    }
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      fingers.current.delete(e.pointerId);
      if (fingers.current.size < 2) pinching.current = null;
      if (fingers.current.size === 0) afterPinch.current = false;
      return;
    }
    if (panning.current) {
      panning.current = null;
      setGrab(spaceHeld.current);
    }
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    hoveringRoom.current = true;
    if (e.pointerType === 'touch' && fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, inBox(e));
    if (pinching.current && fingers.current.size >= 2 && stage) {
      const { mid, spread } = twoFingers();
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
      if (!t || afterPinch.current) return;
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10) t.moved = true;
      setEar(pt);
      setHovered(seat?.id ?? null);
      listenAt(pt, seat?.id ?? null);
      return;
    }
    if (spaceHeld.current) return;
    setEar(null); // the cursor is the listener now
    cursorRef.current = pt;
    setOnThing(!seat && !!thingAt(pt.x, pt.y));
    setHovered(seat?.id ?? null);
    listenAt(pt, seat?.id ?? null);
  };
  const onLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    hoveringRoom.current = false;
    if (e.pointerType === 'touch') return; // the finger's spot stays
    setHovered(null);
    cursorRef.current = null;
    setOnThing(false);
    audio.setTargets(new Map());
  };
  /** Whether a click on student `id` should open them (on touch: only a second tap, never a drag). */
  const opens = (id: string) => {
    const t = touch.current;
    if (!t) return true;
    touch.current = null;
    if (t.moved) return false;
    if (t.before === id) return true;
    setHovered(id);
    return false;
  };
  const hoverIfMouse = (id: string) => (e: React.PointerEvent) => e.pointerType !== 'touch' && setHovered(id);
  const labelClick = (id: string) => (e: React.MouseEvent) => {
    if (opens(id)) return audio.handOff(id);
    e.preventDefault();
    const seat = seatById.get(id);
    if (seat) soloOn(seat);
  };

  if (error && !view) return <p className="p-10 text-center text-red-300">{error}</p>;
  if (!view) return <p className="p-10 text-center text-stone-500">Taking the register…</p>;
  if (view.members.length === 0)
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center space-y-4">
        <h1 className="text-2xl text-stone-100">Band Class</h1>
        <p style={{ fontFamily: STORY }}>No music yet, so nobody has enrolled.</p>
        <p className="text-sm text-stone-400">
          Connect a scrobbler or import your plays in{' '}
          <Link to="/settings?tab=plugin:music" className="underline" style={{ color: AMBER }}>
            Settings › Music
          </Link>
          .
        </p>
      </div>
    );

  const { draft: startDraft, setView } = band;

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const writeAndEdit = (
    <>
      <WriteButton />
      <button
        type="button"
        onClick={() => setEditing(!editing)}
        className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white"
        aria-pressed={editing}
      >
        {editing ? <BookOpen size={14} /> : <PenLine size={14} />}
        {editing ? 'Done editing' : 'Edit'}
      </button>
    </>
  );
  const exportButton = <ToyExportButton className="rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white disabled:opacity-70" />;
  const header = (
    <header
      ref={headRef}
      className={`absolute inset-x-0 top-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 bg-black/55 px-4 backdrop-blur-sm sm:px-8 ${narrow ? 'py-2' : 'py-2.5'}`}
    >
      <div className="min-w-0 flex-1">
        {!narrow && <p className="text-[10px] uppercase tracking-[0.25em] text-stone-400">Data Toys · Band Class</p>}
        <h1 className={`truncate font-semibold text-stone-50 ${narrow ? 'text-base' : 'text-lg sm:text-2xl'}`}>{title}</h1>
        {!narrow && view.state.subtitle && (
          <p className="truncate text-xs sm:text-sm text-stone-300" style={{ fontFamily: STORY }}>
            {view.state.subtitle}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <SoundControl engine={audio} onChange={setListening} />
        {!isToyExport() &&
          (narrow ? (
            // On a phone: Write, Edit and Export in a menu. (Hidden, not unmounted, so an export carries on.)
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label="More: write, edit, export"
                aria-expanded={menuOpen}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/30 text-stone-300 hover:text-white"
              >
                <MoreHorizontal size={16} />
              </button>
              {menuOpen && <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-30 cursor-default" onClick={() => setMenuOpen(false)} />}
              <div
                className="absolute right-0 top-full z-40 mt-2 flex flex-col items-stretch gap-2 rounded-xl border border-white/10 bg-[#15131b]/95 p-2 shadow-lg"
                style={menuOpen ? undefined : { display: 'none' }}
              >
                <div className="flex flex-col items-stretch gap-2" onClickCapture={() => setTimeout(() => setMenuOpen(false), 0)}>
                  {writeAndEdit}
                </div>
                {exportButton}
              </div>
            </div>
          ) : (
            <>
              {writeAndEdit}
              {exportButton}
            </>
          ))}
      </div>
      <div className="basis-full empty:hidden">
        <JobStatusLine />
      </div>
    </header>
  );
  return (
    <div>
      {/* The room fills the window, the header floating over its ceiling; it zooms and pans inside. */}
      <div ref={outerRef} className="relative" style={{ height: 'calc(100dvh - var(--toy-top))', overflow: 'hidden', background: '#3a2f3f' }}>
        {/* Measures the window's share for the room. */}
        <div ref={boxRef} aria-hidden className="pointer-events-none invisible absolute inset-0" />
        {header}
        {listening && boardGone && (
          <div className="pointer-events-none absolute inset-x-0 z-20" style={{ top: headH }}>
            <PixelCanvas width={stripW} height={STRIP_H} draw={drawStrip} fps={24} label="The song playing" className="block w-full" style={{ height: STRIP_H * ((box?.w ?? stripW * 3) / stripW) }} />
          </div>
        )}
        <div
          ref={roomRef}
          className="absolute select-none"
          style={{
            width: stage ? stage.w * zoom.z : '100%',
            height: stage ? stage.h * zoom.z : '100%',
            left: stage ? zoom.x : 0,
            top: stage ? zoom.y : 0,
            // Fingers are ours here: one listens, two zoom and pan.
            touchAction: 'none',
            cursor: grab ? 'grab' : undefined,
          }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onPointerLeave={onLeave}
          onContextMenu={(e) => e.preventDefault()}
        >
          <PixelCanvas
            width={frame.w}
            height={frame.h}
            draw={draw}
            fps={listening ? 24 : 12}
            label={`A classroom of ${students.length} students, one for each era of your listening${guests.length ? `, with ${guests.length} guest${guests.length === 1 ? '' : 's'} at the front` : ''}`}
            className="block h-full w-full"
            style={{ cursor: grab ? 'grab' : hovered || onThing ? 'pointer' : 'default' }}
            onClick={(e) => {
              const pt = toRoom(e);
              const seat = seatAt(pt.x, pt.y);
              const tap = touch.current;
              if (seat && opens(seat.id)) {
                audio.handOff(seat.id); // their song plays on, on their page
                navigate(seat.id);
              }
              else if (seat && tap && !tap.moved) soloOn(seat); // first tap: hear them alone
              else if (!seat) {
                touch.current = null;
                setHovered(null);
                if (!tap?.moved) touchRoom(pt.x, pt.y); // a lamp, the globe, the sky...
              }
            }}
          />
          {/* First names and months under everyone; they're the keyboard's way in, too. */}
          {seats.map((seat) => {
            const m = inRoom.find((s) => s.id === seat.id)!;
            const full = displayName(m, seat.guest ? 0 : students.indexOf(m));
            return (
              <Link
                key={seat.id}
                to={seat.id}
                onFocus={() => setHovered(seat.id)}
                onBlur={() => setHovered(null)}
                onPointerEnter={hoverIfMouse(seat.id)}
                onClick={labelClick(seat.id)}
                aria-label={`${full}${seat.guest ? ' (guest)' : ''}, ${shortSpan(m.from, m.to)}`}
                className={`absolute -translate-x-1/2 rounded text-center leading-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${seat.guest ? 'bg-black/60 px-1.5 py-0.5' : ''}`}
                style={{ left: pct(seat.cx, frame.w), top: pct(seat.labelY, frame.h), width: seat.guest ? undefined : labelW, maxWidth: labelW }}
              >
                <span
                  className={`block truncate text-[11px] font-semibold ${seat.guest ? 'text-amber-100' : 'text-white [text-shadow:0_1px_2px_rgba(20,8,16,0.95),0_0_4px_rgba(20,8,16,0.7)]'}`}
                >
                  {seat.guest && '★ '}
                  {firstName(full)}
                </span>
                <span className={`block truncate text-[10px] tabular-nums ${seat.guest ? 'text-stone-300' : 'text-stone-100 [text-shadow:0_1px_2px_rgba(20,8,16,0.95)]'}`}>{numSpan(m.from, m.to)}</span>
              </Link>
            );
          })}
          {listening && ear && (
            <span
              aria-hidden
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-200/70 bg-black/60 p-1 text-amber-200 shadow"
              style={{ left: pct(ear.x, frame.w), top: pct(ear.y, frame.h) }}
            >
              <Headphones size={14} />
            </span>
          )}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1 pb-2">
          {listening && coarse && (
            <p className="mx-14 rounded bg-black/55 px-2 py-1 text-center text-[11px] text-stone-200">
              Drag to move where you listen · pinch to zoom, two fingers to pan · tap a student to hear only them, again to open.
            </p>
          )}
          {(editing || guests.length > 0 || hallway.length > 0) && (
            <button
              type="button"
              onClick={() => belowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/55 px-3 py-1 text-[11px] text-stone-200 hover:text-white"
            >
              {editing ? 'Eras, guests & kits' : hallway.length ? 'Guests & the hallway' : 'Guest performers'} <ChevronDown size={13} />
            </button>
          )}
        </div>
        <div className="absolute bottom-2 right-2 z-20 flex flex-col overflow-hidden rounded-xl border border-white/10 bg-black/55 text-stone-200">
          {[
            { label: 'Zoom in', icon: <Plus size={15} />, on: () => zoomBy(1.5), off: zoom.z >= MAX_ZOOM - 0.01 },
            { label: 'Zoom out', icon: <Minus size={15} />, on: () => zoomBy(1 / 1.5), off: zoom.z <= 1.001 },
            { label: 'The whole room', icon: <Maximize size={14} />, on: () => stage && setZoom(homeView(stage)), off: zoom.z <= 1.001 },
          ].map((b) => (
            <button key={b.label} type="button" onClick={b.on} disabled={b.off} aria-label={b.label} title={b.label} className="flex h-8 w-8 items-center justify-center hover:bg-white/10 hover:text-white disabled:opacity-35">
              {b.icon}
            </button>
          ))}
        </div>
      </div>

      <div ref={belowRef} className="mx-auto max-w-6xl px-4 sm:px-8 py-6 space-y-5">
        {editing && <TitleFields />}
        {editing && !isToyExport() && <RestyleButton />}

        {editing && <EraBar />}

        {editing &&
          (addingGuest ? (
            <section className="space-y-2" aria-label="Add a guest performer">
              <h2 className="text-[11px] uppercase tracking-[0.25em] text-stone-500">A guest performer</h2>
              <p className="text-xs text-stone-500" style={{ fontFamily: STORY }}>
                Pick the songs or artists they stand for, and when. They get a page, a look and a room of their own
                {view.llm_configured ? ', and the LLM writes them' : ''}.
              </p>
              <GuestForm
                members={view.members}
                submitLabel="Add guest"
                onCancel={() => setAddingGuest(false)}
                onSubmit={async (g) => {
                  const r = await bandApi.addGuest(g);
                  setView(r.view);
                  setAddingGuest(false);
                  if (view.llm_configured) await startDraft({ ids: [r.id] });
                }}
              />
            </section>
          ) : (
            <button
              type="button"
              onClick={() => setAddingGuest(true)}
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white"
            >
              <UserPlus size={14} /> Add a guest performer
            </button>
          ))}

        {editing && <KitsPanel />}

        {guests.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-[11px] uppercase tracking-[0.25em] text-stone-500">Guest performers</h2>
            <ul className="flex flex-wrap gap-2">
              {guests.map((m) => (
                <li key={m.id}>
                  <Link to={m.id} className="block rounded border border-amber-300/20 bg-black/20 px-3 py-2 text-xs hover:border-amber-300/50">
                    <span className="text-amber-100">★ {displayName(m, 0)}</span>
                    <span className="ml-2 text-stone-500">
                      {shortSpan(m.from, m.to)} · {n(m.stats.plays)} plays
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {hallway.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-[11px] uppercase tracking-[0.25em] text-stone-500">In the hallway</h2>
            <ul className="flex flex-wrap gap-2">
              {hallway.map((m) => (
                <li key={m.id}>
                  <Link to={m.id} className="block rounded border border-white/10 bg-black/20 px-3 py-2 text-xs hover:border-white/30">
                    <span className="text-stone-200">{displayName(m, 0)}</span>
                    <span className="ml-2 text-stone-500">
                      {shortSpan(m.from, m.to)} · {n(m.stats.plays)} plays
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {error && <p className="pt-6 text-[11px] text-red-300">{error}</p>}
      </div>
    </div>
  );
}
