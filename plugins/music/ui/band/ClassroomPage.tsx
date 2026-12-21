/**
 * Band Class — the classroom: every student at a desk, their names and
 * months under them. With sound on, where the cursor (or a finger) is sets
 * whose songs are heard; click (on a touch screen, tap twice) for a page. Edit mode adds the title fields and the era bar.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, PenLine, BookOpen, Headphones, Sparkles, UserPlus, ChevronDown, MoreHorizontal } from 'lucide-react';
import { usePageTitle } from '../../../../client/src/utils/pageTitle';
import { bandApi } from './api';
import { ClassAudio, mixWeights } from './audio';
import { SoundControl } from './SoundControl';
import {
  CORE_FRAME,
  ROOM_H,
  ROOM_W,
  STRIP_H,
  drawClassroom,
  drawSongStrip,
  layoutGuests,
  layoutNarrow,
  layoutSeats,
  seatNearestY,
  type BoardSong,
  type ClassFrame,
  type Seat,
} from './classroom';
import { devicePixelRatio, fitArt, useBoxSize } from './fit';
import { EraBar } from './EraBar';
import { GuestForm } from './GuestForm';
import { KitsPanel } from './KitsPanel';
import { displayName, n, newVisitSeed, playlistOf, shortSpan } from './format';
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
      <Link to="/settings?tab=integrations" className="text-xs text-stone-400 underline decoration-stone-600 hover:text-stone-200">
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

/** Narrower than this (CSS px) is a phone: the tall room, drawn big. */
const NARROW_PX = 640;
/** CSS px per art pixel in the tall room (a student about 96 px wide). */
const NARROW_SCALE = 4;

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
  // floats over a ceiling band at the top. On a phone the room is drawn big
  // and tall instead, a few desks across, and the page scrolls down it.
  const [boxRef, box] = useBoxSize();
  const [headRef, head] = useBoxSize();
  const narrow = !!box && box.w > 0 && box.w < NARROW_PX;
  const headH = head?.h ?? 0;
  const { fit, frame, seats } = useMemo(() => {
    const studentIds = students.map((s) => s.id);
    const guestIds = guests.map((g) => g.id);
    if (box && narrow) {
      const dpr = devicePixelRatio();
      const scale = Math.floor(NARROW_SCALE * dpr) / dpr;
      const w = Math.ceil(box.w / scale);
      const top = Math.ceil(headH / scale);
      const laid = layoutNarrow(studentIds, guestIds, w, top);
      const frame: ClassFrame = { w, h: Math.max(laid.h, Math.ceil(box.h / scale)), top };
      return { fit: { w: frame.w, h: frame.h, scale, ox: 0, oy: top }, frame, seats: laid.seats };
    }
    const fit = box ? fitArt(ROOM_W, ROOM_H, box.w, box.h, { x: 0, y: headH, w: box.w, h: Math.max(ROOM_H, box.h - headH) }, devicePixelRatio(), 0) : null;
    const frame: ClassFrame = fit ? { w: fit.w, h: fit.h, top: fit.oy } : CORE_FRAME;
    // Guests stand at the front (drawn first, behind the desks).
    return { fit, frame, seats: [...layoutGuests(guestIds, frame), ...layoutSeats(studentIds, frame)] };
  }, [students, guests, box, narrow, headH]);
  const seatById = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);
  const inRoom = useMemo(() => [...guests, ...students], [guests, students]);
  const [addingGuest, setAddingGuest] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Every visit shuffles each student's songs afresh, so the room sounds different each time.
  const seed = useMemo(() => newVisitSeed(), []);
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
  const draw = useCallback(
    (tick: number, still: boolean) => {
      const groove = still ? null : audio.groove();
      const now = audio.nowPlaying();
      return drawClassroom(title, now ? (songInfo.get(now.key) ?? null) : null, classStudents, seats, tick, hoveredRef.current, groove, frame);
    },
    [title, classStudents, seats, audio, songInfo, frame],
  );
  // On a phone, once the board has scrolled away, a strip under the header says what's playing.
  const drawStrip = useCallback(
    (tick: number) => {
      const now = audio.nowPlaying();
      return drawSongStrip(now ? (songInfo.get(now.key) ?? null) : null, frame.w, tick);
    },
    [audio, songInfo, frame.w],
  );

  const seatAt = (x: number, y: number): Seat | null => seats.find((s) => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) ?? null;
  const roomRef = useRef<HTMLDivElement | null>(null);
  const toRoom = (e: { clientX: number; clientY: number }) => {
    const r = roomRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * frame.w, y: ((e.clientY - r.top) / r.height) * frame.h };
  };
  const points = useMemo(() => seats.map((s) => ({ id: s.id, x: s.cx, y: s.cy })), [seats]);
  // A bigger room spreads the desks out: a student carries further.
  const reach = narrow ? 22 : 55 * Math.min(1.6, Math.max(1, Math.max(frame.w / ROOM_W, (frame.h - frame.top) / ROOM_H)));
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
  // On a phone, scrolling is the ear: whoever is nearest the middle of the
  // screen is heard loudest. A tap plays one student alone until the page
  // scrolls on a little.
  const solo = useRef<{ id: string; at: number } | null>(null);
  const [boardGone, setBoardGone] = useState(false);
  const [hint, setHint] = useState(false);
  const scroller = useRef<HTMLElement | null>(null);
  const followScroll = useCallback(() => {
    const room = roomRef.current;
    const sc = scroller.current;
    if (!room || !sc || !fit) return;
    const r = room.getBoundingClientRect();
    const view = sc.getBoundingClientRect();
    const headBottom = view.top + headH;
    setBoardGone(r.top + (frame.top + 53) * fit.scale < headBottom);
    if (!listening) return;
    if (solo.current && Math.abs(sc.scrollTop - solo.current.at) <= 40) return;
    solo.current = null;
    // The student nearest the middle of the screen leads; the next one up or down only just carries.
    const mid = ((headBottom + view.bottom) / 2 - r.top) / fit.scale;
    const near = seatNearestY(seats, mid);
    if (!near) return;
    const spot = { x: near.cx, y: mid };
    setEar(spot);
    setHovered(near.id);
    audio.setTargets(mixWeights(points, spot, null, reach));
  }, [fit, frame, headH, listening, audio, points, reach, seats]);
  useEffect(() => {
    if (!narrow) {
      setBoardGone(false);
      return;
    }
    let el: HTMLElement | null = roomRef.current?.parentElement ?? null;
    while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
    scroller.current = el;
    const target: HTMLElement | Window = el ?? window;
    target.addEventListener('scroll', followScroll, { passive: true });
    followScroll();
    return () => target.removeEventListener('scroll', followScroll);
  }, [narrow, followScroll]);
  const soloOn = (seat: Seat) => {
    solo.current = { id: seat.id, at: scroller.current?.scrollTop ?? 0 };
    setEar({ x: seat.cx, y: seat.cy });
    listenAt({ x: seat.cx, y: seat.cy }, seat.id);
  };
  // The phone's how-to, for a few seconds after sound starts.
  useEffect(() => {
    if (!listening || !narrow || !coarse) return;
    setHint(true);
    const t = setTimeout(() => setHint(false), 6000);
    return () => clearTimeout(t);
  }, [listening, narrow, coarse]);

  // Sound starts with the first student alone (not a crowd at once); on a phone, with whoever's in view.
  useEffect(() => {
    if (!listening) return;
    if (narrow) return followScroll();
    const first = seatById.get(students[0]?.id ?? '') ?? seats[0];
    if (!first) return;
    const spot = { x: first.cx, y: first.cy };
    setEar(spot);
    listenAt(spot, first.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening]);

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    touch.current = { before: hoveredRef.current, x: e.clientX, y: e.clientY, moved: false };
    if (narrow) return; // a finger scrolls; taps are handled on click
    const pt = toRoom(e);
    const seat = seatAt(pt.x, pt.y);
    setEar(pt);
    listenAt(pt, seat?.id ?? null);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = toRoom(e);
    const seat = seatAt(pt.x, pt.y);
    if (e.pointerType === 'touch') {
      const t = touch.current;
      if (!t) return;
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10) t.moved = true;
      if (narrow) return;
      setEar(pt);
      setHovered(seat?.id ?? null);
      listenAt(pt, seat?.id ?? null);
      return;
    }
    setEar(null); // the cursor is the listener now
    setHovered(seat?.id ?? null);
    listenAt(pt, seat?.id ?? null);
  };
  const onLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return; // the finger's spot stays
    setHovered(null);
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
    if (opens(id)) return;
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
      className={`${narrow ? 'sticky' : 'absolute inset-x-0'} top-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 bg-black/55 px-4 backdrop-blur-sm sm:px-8 ${narrow ? 'py-2' : 'py-2.5'}`}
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
      {/* The room fills the window, the header floating over its ceiling; on a phone it's a tall room the page scrolls down. */}
      <div
        className="relative"
        style={narrow ? { overflowX: 'clip', background: '#e9dcc3' } : { height: 'calc(100dvh - var(--toy-top))', overflow: 'hidden', background: '#e9dcc3' }}
      >
        {/* Measures the window's share for the room. */}
        <div ref={boxRef} aria-hidden className="pointer-events-none invisible absolute inset-x-0 top-0" style={{ height: 'calc(100dvh - var(--toy-top))' }} />
        {header}
        {narrow && fit && (
          <div className="sticky z-20 h-0" style={{ top: headH }}>
            {listening && boardGone && (
              <PixelCanvas
                width={frame.w}
                height={STRIP_H}
                draw={drawStrip}
                fps={24}
                label="The song playing"
                className="block"
                style={{ width: frame.w * fit.scale, height: STRIP_H * fit.scale }}
              />
            )}
          </div>
        )}
        <div
          ref={roomRef}
          className={`${narrow ? 'relative' : 'absolute top-0'} select-none`}
          style={{
            width: fit ? fit.w * fit.scale : '100%',
            height: fit ? fit.h * fit.scale : '100%',
            // Centred, so the art's spare part-pixel is split between the edges.
            left: box && fit && !narrow ? Math.round((box.w - fit.w * fit.scale) / 2) : 0,
            // On a phone it starts under the (sticky) header, which covers its ceiling.
            marginTop: narrow ? -headH : undefined,
            touchAction: listening && !narrow ? 'none' : undefined,
          }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerLeave={onLeave}
        >
          <PixelCanvas
            width={frame.w}
            height={frame.h}
            draw={draw}
            fps={listening ? 24 : 8}
            label={`A classroom of ${students.length} students, one for each era of your listening${guests.length ? `, with ${guests.length} guest${guests.length === 1 ? '' : 's'} at the front` : ''}`}
            className="block h-full w-full"
            style={{ cursor: hovered ? 'pointer' : 'default' }}
            onClick={(e) => {
              const pt = toRoom(e);
              const seat = seatAt(pt.x, pt.y);
              const tap = touch.current;
              if (seat && opens(seat.id)) navigate(seat.id);
              else if (seat && narrow && tap && !tap.moved) soloOn(seat); // first tap: hear them alone
              else if (!seat) {
                touch.current = null;
                setHovered(null);
              }
            }}
          />
          {/* Names and months under the desks; they're the keyboard's way in, too. */}
          {seats.map((seat) => {
            const m = inRoom.find((s) => s.id === seat.id)!;
            if (seat.standing) {
              return (
                <Link
                  key={seat.id}
                  to={seat.id}
                  onFocus={() => setHovered(seat.id)}
                  onBlur={() => setHovered(null)}
                  onPointerEnter={hoverIfMouse(seat.id)}
                  onClick={labelClick(seat.id)}
                  className="absolute -translate-x-1/2 -translate-y-full rounded bg-black/60 px-1.5 py-0.5 text-center leading-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                  style={{ left: pct(seat.cx, frame.w), top: pct(seat.labelY, frame.h), maxWidth: pct(56, frame.w) }}
                >
                  <span className={`block truncate font-semibold text-amber-100 ${narrow ? 'text-sm' : 'text-[10px] sm:text-xs'}`}>★ {displayName(m, 0)}</span>
                  <span className={`block truncate text-stone-300 ${narrow ? 'text-xs' : 'text-[9px] sm:text-[10px]'}`}>guest · {shortSpan(m.from, m.to)}</span>
                </Link>
              );
            }
            return (
              <Link
                key={seat.id}
                to={seat.id}
                onFocus={() => setHovered(seat.id)}
                onBlur={() => setHovered(null)}
                onPointerEnter={hoverIfMouse(seat.id)}
                onClick={labelClick(seat.id)}
                className="absolute -translate-x-1/2 text-center leading-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded"
                style={{ left: pct(seat.cx, frame.w), top: pct(seat.labelY, frame.h), width: pct(44, frame.w) }}
              >
                <span className={`block truncate font-semibold text-stone-900 [text-shadow:0_1px_0_rgba(255,255,255,0.35)] ${narrow ? 'text-sm' : 'text-[10px] sm:text-xs'}`}>
                  {displayName(m, students.indexOf(m))}
                </span>
                <span className={`block truncate text-stone-800/80 ${narrow ? 'text-xs' : 'text-[9px] sm:text-[10px]'}`}>{shortSpan(m.from, m.to)}</span>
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


        {narrow && hint && (
          <div className="pointer-events-none sticky bottom-3 z-20 -mt-10 flex justify-center px-4">
            <p className="rounded bg-black/65 px-2 py-1 text-center text-[11px] text-stone-200">
              Scroll to move through the class; tap a student to hear only them, tap again to open.
            </p>
          </div>
        )}
        <div className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex-col items-center gap-1 pb-2 ${narrow ? 'hidden' : 'flex'}`}>
          {listening && coarse && (
            <p className="rounded bg-black/55 px-2 py-1 text-center text-[11px] text-stone-200">
              Drag across the room to move around it; tap a student to hear only them, tap again to open.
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
      </div>

      <div ref={belowRef} className="mx-auto max-w-6xl px-4 sm:px-8 py-6 space-y-5">
        {editing && <TitleFields />}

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
