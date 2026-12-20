/**
 * Band Class — the classroom: every student at a desk, their names and
 * months under them. Hover for highlights (and, with sound on, their song);
 * click for their page. Edit mode adds the title fields and the era bar.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, PenLine, BookOpen, Sparkles, UserPlus, Volume2, VolumeX } from 'lucide-react';
import { usePageTitle } from '../../../../client/src/utils/pageTitle';
import { bandApi } from './api';
import { ClassAudio, mixWeights, rememberSound, soundWanted } from './audio';
import { ROOM_H, ROOM_W, drawClassroom, layoutGuests, layoutSeats, type Seat } from './classroom';
import { EraBar } from './EraBar';
import { GuestForm } from './GuestForm';
import { KitsPanel } from './KitsPanel';
import { displayName, highlights, n, shortSpan, songOf } from './format';
import { InlineConfirm } from './InlineConfirm';
import { PixelCanvas } from './PixelCanvas';
import { AMBER, STORY } from './theme';
import { useBandContext } from './useBand';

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

function SoundButton({ audio }: { audio: ClassAudio }) {
  const [on, setOn] = useState(false);
  const [armed, setArmed] = useState(soundWanted());

  // Sound was on last time: the first click anywhere starts it again.
  useEffect(() => {
    if (!armed) return;
    const start = () => {
      audio.start();
      setOn(true);
      setArmed(false);
    };
    document.addEventListener('pointerdown', start, { once: true });
    return () => document.removeEventListener('pointerdown', start);
  }, [armed, audio]);

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (on || armed) {
      audio.stop();
      setOn(false);
      setArmed(false);
      rememberSound(false);
    } else {
      audio.start();
      setOn(true);
      rememberSound(true);
    }
  };
  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={toggle}
      className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white"
      aria-pressed={on}
    >
      {on ? <Volume2 size={14} /> : <VolumeX size={14} />}
      {on ? 'Listening · mute' : armed ? 'Click anywhere to listen' : 'Click to listen'}
    </button>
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
  // Guests stand at the front (drawn first, behind the desks).
  const seats = useMemo(() => [...layoutGuests(guests.map((g) => g.id)), ...layoutSeats(students.map((s) => s.id))], [students, guests]);
  const seatById = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);
  const inRoom = useMemo(() => [...guests, ...students], [guests, students]);
  const [addingGuest, setAddingGuest] = useState(false);

  useEffect(() => {
    const songs = new Map<string, string>();
    for (const m of inRoom) {
      const key = songOf(m);
      if (key) songs.set(m.id, key);
    }
    audio.setSongs(songs);
  }, [inRoom, audio]);

  const classStudents = useMemo(
    () => inRoom.map((m) => ({ id: m.id, character: m.character, palette: palettes.get(m.id)! })).filter((s) => s.palette),
    [inRoom, palettes],
  );
  const draw = useCallback((tick: number) => drawClassroom(title, classStudents, seats, tick, hoveredRef.current), [title, classStudents, seats]);

  const seatAt = (x: number, y: number): Seat | null => seats.find((s) => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) ?? null;
  const toCanvas = (e: React.PointerEvent | React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * ROOM_W, y: ((e.clientY - r.top) / r.height) * ROOM_H };
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvas(e);
    const seat = seatAt(pt.x, pt.y);
    setHovered(seat?.id ?? null);
    audio.setTargets(mixWeights(seats.map((s) => ({ id: s.id, x: s.cx, y: s.cy })), pt, seat?.id ?? null, 55));
  };
  const onLeave = () => {
    setHovered(null);
    audio.setTargets(new Map());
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

  const hoveredMember = inRoom.find((m) => m.id === hovered) ?? null;
  const hoveredSeat = hovered ? seatById.get(hovered) : null;
  const hoveredIndex = hoveredMember ? students.indexOf(hoveredMember) : -1;
  const { draft: startDraft, setView } = band;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-8 py-6 space-y-5">
      <header className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-[0.25em] text-stone-500">Data Toys · Band Class</p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-stone-50">{title}</h1>
          {view.state.subtitle && <p className="mt-1 text-sm text-stone-400" style={{ fontFamily: STORY }}>{view.state.subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SoundButton audio={audio} />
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
        </div>
      </header>
      <JobStatusLine />
      {editing && <TitleFields />}

      <div className="relative select-none">
        <PixelCanvas
          width={ROOM_W}
          height={ROOM_H}
          draw={draw}
          label={`A classroom of ${students.length} students, one for each era of your listening${guests.length ? `, with ${guests.length} guest${guests.length === 1 ? '' : 's'} at the front` : ''}`}
          className="block w-full rounded-lg border border-white/10"
          style={{ cursor: hovered ? 'pointer' : 'default' }}
          onPointerMove={onMove}
          onPointerLeave={onLeave}
          onClick={(e) => {
            const seat = seatAt(toCanvas(e).x, toCanvas(e).y);
            if (seat) navigate(seat.id);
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
                onPointerEnter={() => setHovered(seat.id)}
                className="absolute -translate-x-1/2 -translate-y-full rounded bg-black/60 px-1.5 py-0.5 text-center leading-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                style={{ left: `${(seat.cx / ROOM_W) * 100}%`, top: `${(seat.labelY / ROOM_H) * 100}%`, maxWidth: `${(56 / ROOM_W) * 100}%` }}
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
              onPointerEnter={() => setHovered(seat.id)}
              className="absolute -translate-x-1/2 text-center leading-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded"
              style={{ left: `${(seat.cx / ROOM_W) * 100}%`, top: `${(seat.labelY / ROOM_H) * 100}%`, width: `${(44 / ROOM_W) * 100}%` }}
            >
              <span className="block truncate text-[10px] sm:text-xs font-semibold text-stone-900 [text-shadow:0_1px_0_rgba(255,255,255,0.35)]">
                {displayName(m, students.indexOf(m))}
              </span>
              <span className="block truncate text-[9px] sm:text-[10px] text-stone-800/80">{shortSpan(m.from, m.to)}</span>
            </Link>
          );
        })}
        {hoveredMember && hoveredSeat && (
          <div
            className="pointer-events-none absolute z-10 w-64 -translate-x-1/2 -translate-y-full rounded-lg border border-white/15 bg-[#16141c]/95 p-3 text-xs shadow-xl"
            style={{
              left: `${Math.min(84, Math.max(16, (hoveredSeat.cx / ROOM_W) * 100))}%`,
              top: `${((hoveredSeat.standing ? hoveredSeat.y + hoveredSeat.h + 34 : hoveredSeat.y - 2) / ROOM_H) * 100}%`,
            }}
          >
            <div className="text-sm font-semibold text-stone-50">
              {hoveredMember.kind === 'guest' && <span className="mr-1 text-amber-200">★</span>}
              {displayName(hoveredMember, hoveredIndex)}
            </div>
            {hoveredMember.character.title && <div className="italic text-stone-400" style={{ fontFamily: STORY }}>{hoveredMember.character.title}</div>}
            <div className="mt-1 text-stone-400">
              {shortSpan(hoveredMember.from, hoveredMember.to)} · {n(hoveredMember.stats.plays)} plays · {n(Math.round(hoveredMember.stats.hours))} h
            </div>
            <ul className="mt-2 space-y-0.5 text-stone-300">
              {highlights(hoveredMember.stats).map((h) => (
                <li key={h} className="truncate">
                  {h}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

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

      <footer className="pt-6 text-[11px] text-stone-600" style={{ fontFamily: STORY }}>
        Each student is an era of your listening, found where your top artists and genres shifted; quiet stretches wait in the hallway.
        Inspired by misslivirose’s{' '}
        <a href="https://github.com/misslivirose/band" target="_blank" rel="noopener noreferrer" className="underline decoration-stone-700 hover:text-stone-400">
          band
        </a>
        . {error && <span className="text-red-300">{error}</span>}
      </footer>
    </div>
  );
}
