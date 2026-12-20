/**
 * Band Class — making (or changing) a guest performer: a span of days (an
 * era's, or any) and the songs and artists from it that they stand for.
 */

import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { bandApi, type BandMember, type GuestInput, type PickCandidates } from './api';
import { displayName, n, shortSpan } from './format';

const input = 'rounded border border-white/10 bg-black/40 px-2 py-1 text-stone-100 focus:border-amber-300/60 focus:outline-none';

export function GuestForm({
  initial,
  members,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: GuestInput;
  members: BandMember[];
  submitLabel: string;
  onSubmit: (g: GuestInput) => Promise<void> | void;
  onCancel: () => void;
}) {
  const eras = members.filter((m) => m.kind !== 'guest');
  const [from, setFrom] = useState(initial?.from ?? eras[0]?.from ?? '');
  const [to, setTo] = useState(initial?.to ?? eras[0]?.to ?? '');
  const [q, setQ] = useState('');
  const [songs, setSongs] = useState<string[]>(initial?.songs ?? []);
  const [artists, setArtists] = useState<string[]>(initial?.artists ?? []);
  const [found, setFound] = useState<PickCandidates | null>(null);
  const [labels, setLabels] = useState<Map<string, string>>(new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!from || !to) return;
    let alive = true;
    const t = setTimeout(() => {
      bandApi
        .pick(from, to, q)
        .then((r) => {
          if (!alive) return;
          setFound(r);
          setLabels((prev) => new Map([...prev, ...r.songs.map((s) => [s.song_key, `${s.title} — ${s.artist}`] as [string, string])]));
        })
        .catch((e) => alive && setError((e as Error).message));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [from, to, q]);

  const era = useMemo(() => eras.find((m) => m.from === from && m.to === to)?.id ?? '', [eras, from, to]);
  const toggle = (list: string[], set: (l: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const sameArtist = (a: string) => artists.some((x) => x.toLowerCase() === a.toLowerCase());

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ from, to, songs, artists });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-white/10 bg-black/25 p-4 text-xs">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-stone-400">During</span>
          <select
            className={input}
            value={era}
            onChange={(e) => {
              const m = eras.find((x) => x.id === e.target.value);
              if (m) {
                setFrom(m.from);
                setTo(m.to);
              }
            }}
          >
            <option value="">Days of your choosing</option>
            {eras.map((m, i) => (
              <option key={m.id} value={m.id}>
                {displayName(m, i)} · {shortSpan(m.from, m.to)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-stone-400">From</span>
          <input type="date" className={input} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="block text-stone-400">To</span>
          <input type="date" className={input} value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="flex-1 space-y-1">
          <span className="block text-stone-400">Find a song or artist</span>
          <span className="relative block">
            <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-stone-500" />
            <input className={`${input} w-full pl-6`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Played in those days" />
          </span>
        </label>
      </div>

      {(songs.length > 0 || artists.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {songs.map((k) => (
            <button key={k} type="button" onClick={() => toggle(songs, setSongs, k)} className="rounded-full border border-amber-300/60 bg-amber-300/10 px-2 py-0.5 text-amber-100" title="Remove">
              ♪ {labels.get(k) ?? k} ×
            </button>
          ))}
          {artists.map((a) => (
            <button key={a} type="button" onClick={() => setArtists(artists.filter((x) => x !== a))} className="rounded-full border border-amber-300/60 bg-amber-300/10 px-2 py-0.5 text-amber-100" title="Remove">
              {a} ×
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset>
          <legend className="mb-1 text-stone-400">Songs</legend>
          <ul className="max-h-56 space-y-0.5 overflow-y-auto pr-1">
            {(found?.songs ?? []).map((s) => (
              <li key={s.song_key}>
                <label className="flex cursor-pointer items-center gap-2 rounded px-1 hover:bg-white/5">
                  <input type="checkbox" checked={songs.includes(s.song_key)} onChange={() => toggle(songs, setSongs, s.song_key)} />
                  <span className="min-w-0 flex-1 truncate text-stone-200">
                    {s.title} <span className="text-stone-500">— {s.artist}</span>
                  </span>
                  <span className="tabular-nums text-stone-500">{n(s.plays)}</span>
                </label>
              </li>
            ))}
            {found && found.songs.length === 0 && <li className="text-stone-500">Nothing played then{q ? ' by that name' : ''}.</li>}
          </ul>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-stone-400">Artists (all their songs then)</legend>
          <ul className="max-h-56 space-y-0.5 overflow-y-auto pr-1">
            {(found?.artists ?? []).map((a) => (
              <li key={a.name}>
                <label className="flex cursor-pointer items-center gap-2 rounded px-1 hover:bg-white/5">
                  <input type="checkbox" checked={sameArtist(a.name)} onChange={() => setArtists(sameArtist(a.name) ? artists.filter((x) => x.toLowerCase() !== a.name.toLowerCase()) : [...artists, a.name])} />
                  <span className="min-w-0 flex-1 truncate text-stone-200">{a.name}</span>
                  <span className="tabular-nums text-stone-500">{n(a.plays)}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy || !from || !to || (songs.length === 0 && artists.length === 0)}
          onClick={submit}
          className="rounded-full bg-amber-300 px-3 py-1.5 font-semibold text-stone-900 disabled:opacity-40"
        >
          {submitLabel}
        </button>
        <button type="button" onClick={onCancel} className="px-2 text-stone-400 hover:text-stone-100">
          Cancel
        </button>
        {error && <span className="text-red-300">{error}</span>}
      </div>
    </div>
  );
}
