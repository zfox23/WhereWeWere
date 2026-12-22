/**
 * Band Class — one student's page: them in their room, filling the window,
 * and over it their story (the LLM's draft, edited in place), the music and
 * numbers that made them, a margin note only the user writes, and play
 * buttons for their songs (the one their mix is on shows how far it's got,
 * and pauses it; another crossfades to that song). On a wide screen that's a panel on the right, the
 * student standing in the room to its left; on a narrow one it's a sheet
 * that slides up from the bottom, the student kept in view above it.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, ExternalLink, Pause, PenLine, Play, RefreshCw } from 'lucide-react';
import { usePageTitle } from '../../../../client/src/utils/pageTitle';
import { albumArtUrl } from '../api';
import { INSTRUMENTS, STORY_SECTIONS, type StorySectionId } from '../../band/catalog';
import { effectiveItems } from '../../band/state';
import type { BandMember, BandSong, CharacterField, CharacterPatch } from './api';
import { SongMix, requestSound, takeHandoff, type MixNow } from './audio';
import { SoundControl } from './SoundControl';
import { displayName, homeLink, hourLabel, longSpan, n, playlistOf } from './format';
import { JobStatusLine, WriteButton } from './ClassroomPage';
import { Pickers } from './Pickers';
import { GuestForm } from './GuestForm';
import { InlineConfirm } from './InlineConfirm';
import { bandApi } from './api';
import { PixelCanvas } from './PixelCanvas';
import { AppLink, ArtistList, albumTo, artistTo, dayTo, genreTo, songTo } from './links';
import { CORE_H, CORE_W, STAND, drawRoom, musicOf, newVisit, timeOf, touch, type Frame, type Touchable, type Visit } from './art/stage';
import { roomFor } from './art/rooms';
import { devicePixelRatio, fitArt, useBoxSize } from './fit';
import { fallbackPalette } from './palette';
import { AMBER, HAND, STORY } from './theme';
import { useBandContext } from './useBand';
import { isToyExport } from '../../../../client/src/toyExport/mode';

/** Wide enough for the side panel (CSS px), and the panel's width. */
const WIDE = 900;
const PANEL_W = 420;
/** On a narrow screen: the share of the height kept for the room above the sheet, and how much of the sheet peeks up at first (CSS px). */
const ROOM_SHARE = 0.42;
const PEEK = 148;

/** What's been switched or touched in each student's room, for as long as the app is open. */
const visits = new Map<string, Visit>();
const visitOf = (id: string) => {
  let v = visits.get(id);
  if (!v) visits.set(id, (v = newVisit()));
  return v;
};

/** A ring round a play button, filling as the song plays (drawn straight to the SVG, not through React). */
function ProgressRing({ mix, songKey }: { mix: SongMix; songKey: string }) {
  const arc = useRef<SVGCircleElement | null>(null);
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
  return (
    <svg aria-hidden viewBox="0 0 36 36" className="pointer-events-none absolute inset-0 h-full w-full -rotate-90">
      <circle cx="18" cy="18" r={RING_R} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="2" />
      <circle ref={arc} cx="18" cy="18" r={RING_R} fill="none" stroke={AMBER} strokeWidth="2" strokeLinecap="round" strokeDasharray={RING_C} strokeDashoffset={RING_C} />
    </svg>
  );
}
const RING_R = 16;
const RING_C = 2 * Math.PI * RING_R;

function SongRow({ song, state, mix, onToggle }: { song: BandSong; state: 'playing' | 'paused' | null; mix: SongMix; onToggle: () => void }) {
  return (
    <li className="flex items-center gap-3">
      <AppLink to={albumTo(song.album_ref, song.art_id)} title={song.album ? `Open ${song.album}` : undefined} className="shrink-0">
        {song.art_id ? (
          <img src={albumArtUrl(song.art_id)} alt="" className="h-9 w-9 rounded object-cover" style={{ imageRendering: 'auto' }} />
        ) : (
          <div className="h-9 w-9 rounded bg-white/5" />
        )}
      </AppLink>
      <div className="min-w-0 flex-1">
        <div className="truncate text-stone-100">
          <AppLink to={songTo(song.song_key)}>{song.title}</AppLink>
        </div>
        <div className="truncate text-stone-500">
          <ArtistList names={song.artists} /> · {n(song.plays)} plays
        </div>
      </div>
      {song.preview ? (
        <button
          type="button"
          onClick={onToggle}
          aria-label={state === 'playing' ? `Pause ${song.title}` : state === 'paused' ? `Carry on with ${song.title}` : `Play a preview of ${song.title}`}
          aria-pressed={state ? state === 'playing' : undefined}
          className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-200 hover:text-amber-200 ${state ? '' : 'border border-white/15 hover:border-amber-300'}`}
        >
          {state && <ProgressRing mix={mix} songKey={song.song_key} />}
          {state === 'playing' ? <Pause size={14} /> : <Play size={14} />}
        </button>
      ) : isToyExport() ? null : (
        <span className="text-[10px] text-stone-600">{song.looked_up ? 'no preview' : 'looking…'}</span>
      )}
    </li>
  );
}

/** Text that is read normally and edited in place in edit mode (saved on blur). */
function EditableText({
  value,
  editing,
  multiline,
  placeholder,
  onSave,
  className,
  style,
}: {
  value: string;
  editing: boolean;
  multiline?: boolean;
  placeholder: string;
  onSave: (v: string) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  if (!editing) {
    return value ? (
      <div className={className} style={style}>
        {multiline ? value.split(/\n{2,}/).map((p, i) => <p key={i} className="mb-2 last:mb-0 whitespace-pre-line">{p}</p>) : value}
      </div>
    ) : (
      <div className={`${className ?? ''} italic text-stone-600`} style={style}>
        {placeholder}
      </div>
    );
  }
  const common = {
    value: draft,
    placeholder,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value),
    onBlur: () => draft !== value && onSave(draft),
    className: `w-full rounded border border-white/10 bg-black/30 px-2 py-1 focus:border-amber-300/60 focus:outline-none ${className ?? ''}`,
    style,
  };
  return multiline ? <textarea rows={Math.max(3, Math.ceil(draft.length / 70))} {...common} /> : <input {...common} />;
}

function Facts({ m }: { m: BandMember }) {
  const s = m.stats;
  const plain: [string, string][] = [
    ['Plays', n(s.plays)],
    ['Hours', n(Math.round(s.hours))],
    ['Songs', n(s.songs)],
    ['Artists', n(s.artists)],
    ['Days with music', n(s.days)],
  ];
  const rows: [string, React.ReactNode][] = [...plain];
  if (s.busiest_day)
    rows.push([
      'Busiest day',
      <AppLink key="day" to={dayTo(s.busiest_day.date)} title="That day's summary">
        {new Date(`${s.busiest_day.date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} ({n(s.busiest_day.plays)})
      </AppLink>,
    ]);
  if (s.peak_hour !== null) rows.push(['Usually around', hourLabel(s.peak_hour)]);
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-stone-500">{k}</dt>
          <dd className="text-right tabular-nums text-stone-200">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function MoodsEditor({ moods, onSave }: { moods: [string, number][]; onSave: (m: [string, number][]) => void }) {
  const text = moods.map(([w, k]) => `${w} ${k}`).join(', ');
  const [draft, setDraft] = useState(text);
  useEffect(() => setDraft(text), [text]);
  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft === text) return;
        const parsed = draft
          .split(',')
          .map((part) => part.trim().match(/^(.+?)\s*([1-5])?$/))
          .filter((x): x is RegExpMatchArray => !!x && !!x[1])
          .map((x) => [x[1].trim(), Number(x[2] ?? 3)] as [string, number]);
        onSave(parsed);
      }}
      placeholder="wistful 4, restless 3"
      aria-label="Moods (word and strength 1–5)"
      className="w-full rounded border border-white/10 bg-black/30 px-2 py-1 text-xs focus:border-amber-300/60 focus:outline-none"
    />
  );
}

export default function StudentPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { view, error, palettes, patchCharacter, draft, job, editing, setEditing, setView, seed } = useBandContext();
  // An exported copy is for reading: no editing, writing or links into the app.
  const exported = isToyExport();
  const [editingGuest, setEditingGuest] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  // With sound on, the student's songs play one into the next; a play button
  // crossfades to its song. Come from the classroom, the song heard from
  // them there plays on.
  const mix = useMemo(() => {
    const mx = new SongMix();
    const h = takeHandoff(id);
    if (h) mx.adopt(h);
    return mx;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => mix.destroy(), [mix]);
  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, [id]);
  // Which song the mix is on, for its play button (the ring follows it on its own).
  const [now, setNow] = useState<Pick<MixNow, 'key' | 'paused'> | null>(null);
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
  const m = members[index] as BandMember | undefined;
  // This visit's running order (the classroom's, so a song carried over goes on to the same next one).
  const mixKeys = m ? playlistOf(m, seed).join('\n') : '';
  useEffect(() => mix.setSongs(mixKeys ? mixKeys.split('\n') : []), [mix, mixKeys]);
  const eras = members.filter((x) => x.kind === 'era');
  const name = m ? displayName(m, Math.max(0, eras.indexOf(m))) : 'Band Class';
  usePageTitle(name);

  const palette = (m && palettes.get(m.id)) ?? fallbackPalette(id);
  const character = m?.character;
  // The room fills the box; the student stands in the part the panel (or sheet) and the nav leave free.
  const [boxRef, box] = useBoxSize();
  const [navRef, nav] = useBoxSize();
  const wide = !!box && box.w >= WIDE;
  const roomH = box ? (wide ? box.h : Math.round(box.h * ROOM_SHARE)) : 0;
  const fit = useMemo(() => {
    if (!box) return null;
    const top = nav?.h ?? 0;
    const free = wide ? { x: 0, y: top, w: box.w - PANEL_W, h: box.h - top } : { x: 0, y: top, w: box.w, h: Math.max(40, roomH - top) };
    return fitArt(CORE_W, CORE_H, box.w, box.h, free, devicePixelRatio());
  }, [box, nav, wide, roomH]);
  const frame: Frame | undefined = useMemo(() => (fit ? { w: fit.w, h: fit.h, ox: fit.ox, oy: fit.oy } : undefined), [fit]);
  // The room, as they left it or as the visitor has: painted again when something's switched.
  const visit = visitOf(id);
  const [rev, setRev] = useState(0);
  const room = useMemo(() => {
    void rev;
    return character ? roomFor(character, palette, index, frame, visit) : null;
  }, [character, palette, index, frame, visit, rev]);
  // They dance, and the room moves, to whatever of theirs is playing (a play button's song, else their mix).
  const lookRef = useRef<-1 | 0 | 1>(0);
  const draw = useCallback(
    (_tick: number, still: boolean) =>
      drawRoom(room!, { character: character!, pal: palette, look: still ? 0 : lookRef.current }, still ? musicOf(null, 0) : musicOf(mix.hearing(), performance.now() / 1000, visit.poked, visit.flow)),
    [room, character, palette, mix, visit],
  );
  // Things in the room answer a touch: lamps, curtains, pets, the sun and moon, and the student.
  const [onThing, setOnThing] = useState(false);
  const [lively, setLively] = useState(false);
  const livelyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (livelyTimer.current && clearTimeout(livelyTimer.current)), []);
  const thingAt = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>): { thing: Touchable | null; x: number } => {
    const r = e.currentTarget.getBoundingClientRect();
    const f = frame ?? { w: CORE_W, h: CORE_H, ox: 0, oy: 0 };
    const x = ((e.clientX - r.left) / r.width) * f.w - f.ox;
    const y = ((e.clientY - r.top) / r.height) * f.h - f.oy;
    if (Math.abs(x - STAND[0]) < 26 && y > STAND[1] - 78 && y < STAND[1] + 2) return { thing: { id: 'student', kind: 'poke', x, y, w: 1, h: 1 }, x };
    const hit = room?.c.touch.filter((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h).sort((a, b) => a.w * a.h - b.w * b.h);
    return { thing: hit?.[0] ?? null, x };
  };
  const onRoomMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { thing, x } = thingAt(e);
    setOnThing(!!thing);
    lookRef.current = Math.abs(x - STAND[0]) < 40 ? 0 : x < STAND[0] ? -1 : 1;
  };
  const onRoomClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { thing } = thingAt(e);
    if (!thing || !character) return;
    touch(visit, thing, timeOf(character, visit), performance.now() / 1000);
    if (thing.kind !== 'poke') setRev((v) => v + 1);
    // Smooth for as long as what was touched is moving.
    setLively(true);
    if (livelyTimer.current) clearTimeout(livelyTimer.current);
    livelyTimer.current = setTimeout(() => setLively(false), 8000);
  };
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const sheetGap = box ? Math.max(0, box.h - roomH - PEEK) : 0;
  const [listening, setListening] = useState(false);
  const instrument = useMemo(
    () => (character ? effectiveItems('instruments', view!.state.catalog).find((i) => i.id === character.instrument)?.label ?? INSTRUMENTS[0].label : ''),
    [character, view],
  );

  if (error && !view) return <p className="p-10 text-center text-red-300">{error}</p>;
  if (!view) return <p className="p-10 text-center text-stone-500">Finding them…</p>;
  if (!m || !character)
    return (
      <div className="p-10 text-center space-y-3">
        <p>Nobody by that name in this class (the eras may have moved).</p>
        <Link to=".." relative="path" className="underline" style={{ color: AMBER }}>
          Back to the classroom
        </Link>
      </div>
    );

  const save = (patch: CharacterPatch) => patchCharacter(m.id, patch);
  const running = !!job && ['pending', 'running'].includes(job.status);
  const redraft = (fields: CharacterField[]) => draft({ ids: [m.id], fields, force: true });
  const prev = members[index - 1];
  const next = members[index + 1];
  const small = m.kind === 'interlude';
  const sections = small ? STORY_SECTIONS.filter((s) => s.id === 'who' || s.id === 'ending') : STORY_SECTIONS;
  /** The mix's song: pause or carry on. Another: crossfade to it (turning the sound on, if it's off). */
  const toggleSong = (key: string) => {
    const cur = mix.now();
    if (cur?.key === key) {
      if (cur.paused) mix.resume();
      else mix.pause();
    } else {
      mix.playNow(key);
      if (!mix.playing) requestSound();
    }
    readNow();
  };

  const panel = (
    <div className="space-y-6 px-5 py-5 sm:px-6">
      <div>
        <p className="text-[11px] uppercase tracking-[0.25em] text-stone-500">
          {m.kind === 'interlude' ? 'In the hallway' : m.kind === 'guest' ? 'Guest performer' : `Student ${eras.indexOf(m) + 1} of ${eras.length}`} ·{' '}
          {longSpan(m.from, m.to, m.kind === 'guest')}
        </p>
        <EditableText
          value={character.name}
          editing={editing}
          placeholder={running ? 'Being written…' : 'No name yet'}
          onSave={(v) => save({ name: v })}
          className="mt-1 text-2xl sm:text-3xl font-semibold text-stone-50"
        />
        <EditableText
          value={character.title}
          editing={editing}
          placeholder="A title, like “the one with the borrowed headphones”"
          onSave={(v) => save({ title: v })}
          className="mt-1 italic text-stone-400"
          style={{ fontFamily: STORY }}
        />
        {!small && <p className="mt-2 text-xs text-stone-400">Plays the {instrument.toLowerCase()}</p>}
      </div>

      {editing ? (
        <MoodsEditor moods={character.moods} onSave={(moods) => save({ moods })} />
      ) : (
        character.moods.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 text-xs">
            {character.moods.map(([w, k]) => (
              <li key={w} className="rounded-full border border-white/10 px-2 py-0.5 text-stone-300">
                {w} <span className="text-amber-200/80">{'●'.repeat(k)}</span>
              </li>
            ))}
          </ul>
        )
      )}

      {!exported && (
        <div className="flex flex-wrap items-center gap-2">
          <WriteButton ids={[m.id]} label={character.drafted_at ? 'Redraft this student' : 'Write this student'} />
          <a href={homeLink(m.from, m.to)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-stone-400 underline decoration-stone-600 hover:text-stone-100">
            These months on Home <ExternalLink size={11} />
          </a>
        </div>
      )}
      <JobStatusLine />
      {character.draft_error && <p className="text-xs text-red-300">The last draft didn’t work: {character.draft_error}</p>}

      {/* The margin note: the user's own words; the LLM only reads it. (Exported: read-only, and only when written.) */}
      {exported ? (
        character.note.trim() && (
          <div className="rotate-[-0.6deg] rounded bg-[#f3e7b9] px-4 py-3 text-[#3b3226] shadow-lg">
            <div className="text-[10px] uppercase tracking-[0.2em] text-[#8a7a55]">Margin note</div>
            <p className="mt-1 whitespace-pre-line text-xl leading-snug" style={{ fontFamily: HAND }}>
              {character.note}
            </p>
          </div>
        )
      ) : (
        <div className="rotate-[-0.6deg] rounded bg-[#f3e7b9] px-4 py-3 text-[#3b3226] shadow-lg">
          <div className="text-[10px] uppercase tracking-[0.2em] text-[#8a7a55]" style={{ fontFamily: 'inherit' }}>
            Margin note · yours
          </div>
          <NoteField value={character.note} onSave={(v) => save({ note: v })} />
        </div>
      )}
      {editing && <Pickers character={character} catalog={view.state.catalog} onPatch={save} />}
      {editing && m.kind === 'guest' && m.guest && (
        <div className="space-y-2 pt-2">
          {editingGuest ? (
            <GuestForm
              initial={m.guest}
              members={members}
              submitLabel="Save guest"
              onCancel={() => setEditingGuest(false)}
              onSubmit={async (g) => {
                setView(await bandApi.patchGuest(m.id, g));
                setEditingGuest(false);
              }}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-stone-400">
                Stands for <ArtistList names={m.guest.artists} />
              {m.guest.songs.length > 0 && `${m.guest.artists.length ? ', ' : ''}${m.guest.songs.length} song${m.guest.songs.length === 1 ? '' : 's'}`}
              </span>
              <button type="button" onClick={() => setEditingGuest(true)} className="rounded border border-white/10 px-2 py-0.5 text-stone-200 hover:border-white/30">
                Change songs or dates
              </button>
              {confirmRemove ? (
                <InlineConfirm
                  message="Remove this guest and their story?"
                  confirmLabel="Remove"
                  onConfirm={async () => {
                    setView(await bandApi.deleteGuest(m.id));
                    navigate('..', { relative: 'path' });
                  }}
                  onCancel={() => setConfirmRemove(false)}
                />
              ) : (
                <button type="button" onClick={() => setConfirmRemove(true)} className="text-red-300/80 underline decoration-red-300/30 hover:text-red-200">
                  Remove guest
                </button>
              )}
            </div>
          )}
        </div>
      )}
      <article className="space-y-5" style={{ fontFamily: STORY }}>
        {sections.map(({ id: sid, label }) => (
          <section key={sid}>
            <h2 className="mb-1 flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-stone-500" style={{ fontFamily: 'inherit' }}>
              <span className="font-sans">{label}</span>
              {editing && view.llm_configured && (
                <button
                  type="button"
                  disabled={running}
                  onClick={() => redraft([sid as StorySectionId])}
                  title="Ask the LLM for this part again (replaces it, even if you wrote it)"
                  className="flex items-center gap-1 normal-case tracking-normal text-stone-500 hover:text-amber-200 disabled:opacity-40"
                >
                  <RefreshCw size={11} /> redraft
                </button>
              )}
            </h2>
            <EditableText
              value={character.sections[sid as StorySectionId]}
              editing={editing}
              multiline
              placeholder={running ? 'Being written…' : 'Not written yet.'}
              onSave={(v) => save({ sections: { [sid]: v } })}
              className="text-[15px] leading-relaxed text-stone-200"
            />
          </section>
        ))}
      </article>
      <aside className="space-y-6 text-xs">
        <section>
          <h2 className="mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-500">Top songs</h2>
          <ul className="space-y-2">
            {m.stats.top_songs.map((song) => (
              <SongRow
                key={song.song_key}
                song={song}
                mix={mix}
                state={now?.key === song.song_key ? (now.paused ? 'paused' : 'playing') : null}
                onToggle={() => toggleSong(song.song_key)}
              />
            ))}
          </ul>
        </section>
        <section>
          <h2 className="mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-500">The numbers</h2>
          <Facts m={m} />
        </section>
        {m.stats.top_artists.length > 0 && (
          <section>
            <h2 className="mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-500">Artists</h2>
            <ol className="space-y-0.5">
              {m.stats.top_artists.map((a) => (
                <li key={a.name} className="flex justify-between gap-2">
                  <AppLink to={artistTo(a.name)} className="truncate text-stone-200">
                    {a.name}
                  </AppLink>
                  <span className="tabular-nums text-stone-500">{n(a.plays)}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
        {m.stats.top_albums.length > 0 && (
          <section>
            <h2 className="mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-500">Albums</h2>
            <ul className="grid grid-cols-3 gap-2">
              {m.stats.top_albums.map((a) => (
                <li key={`${a.title}|${a.artist}`} className="space-y-1">
                  <AppLink to={albumTo(a.album_ref, a.art_id)} title={a.title} className="block space-y-1">
                    {a.art_id ? <img src={albumArtUrl(a.art_id, 'large')} alt="" className="aspect-square w-full rounded object-cover" /> : <div className="aspect-square w-full rounded bg-white/5" />}
                    <div className="truncate text-stone-300">{a.title}</div>
                  </AppLink>
                </li>
              ))}
            </ul>
          </section>
        )}
        {(m.stats.genres.length > 0 || m.stats.new_artists.length > 0) && (
          <section className="space-y-2">
            {m.stats.genres.length > 0 && (
              <p>
                <span className="text-stone-500">Sound: </span>
                <span className="text-stone-300">
                  {m.stats.genres.map((g, i) => (
                    <span key={g.name}>
                      {i > 0 && ' · '}
                      <AppLink to={genreTo(g.name)}>{g.name}</AppLink>
                    </span>
                  ))}
                </span>
              </p>
            )}
            {m.stats.new_artists.length > 0 && (
              <p>
                <span className="text-stone-500">First heard here: </span>
                <span className="text-stone-300">
                  <ArtistList names={m.stats.new_artists.map((a) => a.name)} />
                </span>
              </p>
            )}
          </section>
        )}
      </aside>
    </div>
  );

  /** On a narrow screen: the sheet up (to just under the student), or back down. */
  const toggleSheet = () => {
    const el = sheetRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollTop < sheetGap - 4 ? sheetGap : 0, behavior: 'smooth' });
  };

  return (
    <div ref={boxRef} className="relative overflow-hidden" style={{ height: 'calc(100dvh - var(--toy-top))', background: '#1b1822' }}>
      <PixelCanvas
        width={frame?.w ?? CORE_W}
        height={frame?.h ?? CORE_H}
        draw={draw}
        fps={listening || lively ? 24 : 12}
        onPointerMove={onRoomMove}
        onPointerLeave={() => {
          lookRef.current = 0;
          setOnThing(false);
        }}
        onClick={onRoomClick}
        label={`${name} in their room`}
        className="absolute left-0 top-0"
        style={{ cursor: onThing ? 'pointer' : 'default', ...(fit ? { width: fit.w * fit.scale, height: fit.h * fit.scale } : { width: '100%', height: '100%' }) }}
      />

      <nav
        ref={navRef}
        className="pointer-events-none absolute left-0 top-0 z-20 flex flex-wrap items-center gap-x-3 [&>a]:pointer-events-auto [&>button]:pointer-events-auto [&>div]:pointer-events-auto gap-y-1.5 bg-gradient-to-b from-black/60 to-black/0 px-4 pb-4 pt-2.5 text-xs sm:px-6"
        style={{ right: wide ? PANEL_W : 0 }}
      >
        <Link to=".." relative="path" className="flex items-center gap-1 text-stone-200 hover:text-white">
          <ArrowLeft size={14} /> {view.state.title || view.default_title}
        </Link>
        <span className="flex-1" />
        <SoundControl
          engine={mix}
          onChange={(on) => {
            setListening(on);
            readNow();
          }}
          listeningLabel="Their mix · mute"
        />
        {prev && (
          <button type="button" onClick={() => navigate(`../${prev.id}`, { relative: 'path' })} className="flex items-center gap-1 text-stone-200 hover:text-white">
            <ArrowLeft size={13} /> {displayName(prev, eras.indexOf(prev))}
          </button>
        )}
        {next && (
          <button type="button" onClick={() => navigate(`../${next.id}`, { relative: 'path' })} className="flex items-center gap-1 text-stone-200 hover:text-white">
            {displayName(next, eras.indexOf(next))} <ArrowRight size={13} />
          </button>
        )}
        {!exported && (
          <button
            type="button"
            onClick={() => setEditing(!editing)}
            aria-pressed={editing}
            className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-stone-300 hover:text-white"
          >
            {editing ? <BookOpen size={14} /> : <PenLine size={14} />}
            {editing ? 'Done editing' : 'Edit'}
          </button>
        )}
      </nav>

      {wide ? (
        <aside key={m.id} className="absolute bottom-0 right-0 top-0 z-10 overflow-y-auto border-l border-white/10 bg-[#15131b]/80 backdrop-blur-md" style={{ width: PANEL_W }}>
          {panel}
        </aside>
      ) : (
        // The sheet scrolls up from the bottom until it meets the room, then scrolls its own text.
        <div key={m.id} ref={sheetRef} className="absolute inset-x-0 bottom-0 z-10 overflow-y-auto overscroll-contain" style={{ top: roomH }}>
          <div aria-hidden style={{ height: sheetGap }} />
          <div
            className="rounded-t-2xl border-t border-white/10 bg-[#15131b]/90 shadow-[0_-8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md"
            style={{ minHeight: box ? box.h - roomH : undefined }}
          >
            <button type="button" onClick={toggleSheet} aria-label="Slide the page up or down" className="flex w-full justify-center pb-1 pt-2.5">
              <span className="h-1 w-10 rounded-full bg-white/30" />
            </button>
            {panel}
          </div>
        </div>
      )}
    </div>
  );
}

function NoteField({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <textarea
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && onSave(draft)}
      rows={Math.max(2, Math.ceil(draft.length / 48))}
      placeholder="What you remember of this time. The LLM reads this when it redrafts; it never writes here."
      aria-label="Margin note"
      className="mt-1 w-full resize-none bg-transparent text-xl leading-snug placeholder:text-[#a39470] focus:outline-none"
      style={{ fontFamily: HAND }}
    />
  );
}
