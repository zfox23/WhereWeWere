/**
 * Band Class — the classroom: every student at a desk, their names and
 * months under them. With sound on, where the cursor (or a finger) is sets
 * whose songs are heard; click (on a touch screen, tap twice) for a page. Edit mode adds the title fields and the era bar.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, PenLine, BookOpen, Headphones, Sparkles, UserPlus, ChevronDown } from 'lucide-react';
import { usePageTitle } from '../../../../client/src/utils/pageTitle';
import { bandApi } from './api';
import { ClassAudio, mixWeights } from './audio';
import { SoundControl } from './SoundControl';
import { CORE_FRAME, ROOM_H, ROOM_W, drawClassroom, layoutGuests, layoutSeats, type BoardSong, type ClassFrame, type Seat } from './classroom';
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
  // floats over a ceiling band at the top.
  const [boxRef, box] = useBoxSize();
  const [headRef, head] = useBoxSize();
  const fit = useMemo(() => {
    if (!box) return null;
    const headH = head?.h ?? 0;
    return fitArt(ROOM_W, ROOM_H, box.w, box.h, { x: 0, y: headH, w: box.w, h: Math.max(ROOM_H, box.h - headH) }, devicePixelRatio(), 0);
  }, [box, head]);
  const frame: ClassFrame = useMemo(() => (fit ? { w: fit.w, h: fit.h, top: fit.oy } : CORE_FRAME), [fit]);
  // Guests stand at the front (drawn first, behind the desks).
  const seats = useMemo(
    () => [...layoutGuests(guests.map((g) => g.id), frame), ...layoutSeats(students.map((s) => s.id), frame)],
    [students, guests, frame],
  );
  const seatById = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);
  const inRoom = useMemo(() => [...guests, ...students], [guests, students]);
  const [addingGuest, setAddingGuest] = useState(false);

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

  const seatAt = (x: number, y: number): Seat | null => seats.find((s) => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) ?? null;
  const roomRef = useRef<HTMLDivElement | null>(null);
  const toRoom = (e: { clientX: number; clientY: number }) => {
    const r = roomRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * frame.w, y: ((e.clientY - r.top) / r.height) * frame.h };
  };
  const points = useMemo(() => seats.map((s) => ({ id: s.id, x: s.cx, y: s.cy })), [seats]);
  // A bigger room spreads the desks out: a student carries further.
  const reach = 55 * Math.min(1.6, Math.max(1, Math.max(frame.w / ROOM_W, (frame.h - frame.top) / ROOM_H)));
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

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    touch.current = { before: hoveredRef.current, x: e.clientX, y: e.clientY, moved: false };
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
    if (seat) {
      setEar({ x: seat.cx, y: seat.cy });
      listenAt({ x: seat.cx, y: seat.cy }, id);
    }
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
  return (
    <div>
      {/* The room fills the window; the header floats over its ceiling. */}
      <div ref={boxRef} className="relative overflow-hidden" style={{ height: 'calc(100dvh - var(--toy-top))', background: '#e9dcc3' }}>
        <div
          ref={roomRef}
          className="absolute top-0 select-none"
          style={{
            width: fit ? fit.w * fit.scale : '100%',
            height: fit ? fit.h * fit.scale : '100%',
            // Centred, so the art's spare part-pixel is split between the edges.
            left: box && fit ? Math.round((box.w - fit.w * fit.scale) / 2) : 0,
            touchAction: listening ? 'none' : undefined,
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
              if (seat && opens(seat.id)) navigate(seat.id);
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
                  <span className="block truncate text-[10px] sm:text-xs font-semibold text-amber-100">★ {displayName(m, 0)}</span>
                  <span className="block truncate text-[9px] sm:text-[10px] text-stone-300">guest · {shortSpan(m.from, m.to)}</span>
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
                <span className="block truncate text-[10px] sm:text-xs font-semibold text-stone-900 [text-shadow:0_1px_0_rgba(255,255,255,0.35)]">
                  {displayName(m, students.indexOf(m))}
                </span>
                <span className="block truncate text-[9px] sm:text-[10px] text-stone-800/80">{shortSpan(m.from, m.to)}</span>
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

        <header ref={headRef} className="absolute inset-x-0 top-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 bg-black/55 px-4 py-2.5 backdrop-blur-sm sm:px-8">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-[0.25em] text-stone-400">Data Toys · Band Class</p>
            <h1 className="truncate text-lg sm:text-2xl font-semibold text-stone-50">{title}</h1>
            {view.state.subtitle && <p className="truncate text-xs sm:text-sm text-stone-300" style={{ fontFamily: STORY }}>{view.state.subtitle}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SoundControl engine={audio} onChange={setListening} />
            {!isToyExport() && (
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
                <ToyExportButton className="rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white disabled:opacity-70" />
              </>
            )}
          </div>
          <div className="basis-full empty:hidden">
            <JobStatusLine />
          </div>
        </header>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1 pb-2">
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
