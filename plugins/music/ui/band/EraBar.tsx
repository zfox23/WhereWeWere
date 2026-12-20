/**
 * Band Class — the era bar (edit mode): the whole listening history as a
 * strip of eras and interludes. Drag a boundary to move it; pick a segment to
 * split it, merge it with the next, or send it to the hallway; re-detect to
 * start over from the music.
 */

import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { bandApi, type BandSegment } from './api';
import { mergeWithNext, monthsOf, moveBoundary, splitSegment, toggleKind } from '../../band/edit';
import { monthRange } from '../../band/state';
import { displayName, shortMonth, shortSpan } from './format';
import { InlineConfirm } from './InlineConfirm';
import { toHex } from './pixel';
import { useBandContext } from './useBand';

export function EraBar() {
  const { view, setView, palettes } = useBandContext();
  const [preview, setPreview] = useState<BandSegment[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [splitAt, setSplitAt] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bar = useRef<HTMLDivElement | null>(null);

  const first = view?.first_month ?? null;
  const last = view?.last_month ?? null;
  const stored = useMemo<BandSegment[]>(
    () => (view?.members ?? []).filter((m) => m.kind !== 'guest').map((m) => ({ id: m.id, start: m.from.slice(0, 7), kind: m.kind as BandSegment['kind'] })),
    [view],
  );
  const segs = preview ?? stored;
  const months = useMemo(() => (first && last ? monthRange(first, last) : []), [first, last]);
  if (!view || !first || !last || months.length === 0) return null;

  const at = (m: string) => Math.max(0, months.indexOf(m < first ? first : m));
  const save = async (next: BandSegment[]) => {
    setSaving(true);
    setError(null);
    try {
      setView(await bandApi.setSegments(next));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
      setPreview(null);
    }
  };

  const monthAtX = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    const k = Math.round(((clientX - r.left) / r.width) * months.length);
    return months[Math.max(0, Math.min(months.length - 1, k))];
  };

  const startDrag = (index: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    let current = segs;
    const move = (ev: PointerEvent) => {
      current = moveBoundary(segs, index, monthAtX(ev.clientX), last);
      setPreview(current);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (current !== segs) save(current);
      else setPreview(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const sel = segs.findIndex((s) => s.id === selected);
  const selMonths = sel >= 0 ? monthsOf(segs, sel, last) : [];
  const member = view.members.find((m) => m.id === selected);
  const eraIndex = (id: string) => view.members.filter((m) => m.kind === 'era').findIndex((m) => m.id === id);

  return (
    <section className="space-y-3 rounded-lg border border-white/10 bg-black/20 p-4 text-xs" aria-label="Eras">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-[11px] uppercase tracking-[0.25em] text-stone-500">Eras</h2>
        <span className="text-stone-500">
          {view.custom_segments ? 'Your own boundaries.' : 'Found in your music.'} Drag a line to move it; pick an era to split or merge it.
        </span>
        {saving && <span className="text-stone-400">Saving…</span>}
        <span className="flex-1" />
        {confirmReset ? (
          <InlineConfirm
            message="Go back to the eras found in your music? Stories stay with eras that keep their first month."
            confirmLabel="Re-detect"
            onConfirm={async () => {
              setConfirmReset(false);
              setView(await bandApi.resetSegments());
            }}
            onCancel={() => setConfirmReset(false)}
          />
        ) : (
          view.custom_segments && (
            <button type="button" onClick={() => setConfirmReset(true)} className="text-stone-400 underline decoration-stone-600 hover:text-stone-100">
              Re-detect eras
            </button>
          )
        )}
      </div>

      <div ref={bar} className="relative h-12 w-full touch-none">
        {segs.map((s, i) => {
          const end = segs[i + 1]?.start;
          const from = at(s.start);
          const to = end ? at(end) : months.length;
          const pal = palettes.get(s.id);
          const era = s.kind === 'era';
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSelected(s.id === selected ? null : s.id);
                setSplitAt('');
              }}
              className={`absolute top-0 bottom-0 overflow-hidden border-r border-[#1b1822] px-1 text-left text-[10px] leading-tight ${s.id === selected ? 'ring-2 ring-amber-300 z-[1]' : ''}`}
              style={{
                left: `${(from / months.length) * 100}%`,
                width: `${((to - from) / months.length) * 100}%`,
                background: era && pal ? toHex(pal.primary) : 'repeating-linear-gradient(135deg, #3a3646 0 4px, #2b2833 4px 8px)',
                color: era ? '#fff' : '#a8a2b5',
              }}
              title={`${shortSpan(s.start, monthsOf(segs, i, last).slice(-1)[0])}${era ? '' : ' (hallway)'}`}
            >
              <span className="block truncate [text-shadow:0_1px_1px_rgba(0,0,0,0.6)]">
                {era ? displayName(view.members.find((m) => m.id === s.id) ?? view.members[0], eraIndex(s.id)) : '…'}
              </span>
              <span className="block truncate opacity-80">{shortMonth(s.start)}</span>
            </button>
          );
        })}
        {segs.slice(1).map((s, k) => (
          <div
            key={`b-${s.id}`}
            role="separator"
            aria-label={`Boundary at ${shortMonth(s.start)}`}
            onPointerDown={startDrag(k + 1)}
            className="absolute -top-1 -bottom-1 z-[2] w-3 -translate-x-1/2 cursor-ew-resize group"
            style={{ left: `${(at(s.start) / months.length) * 100}%` }}
          >
            <div className="mx-auto h-full w-0.5 bg-stone-200/70 group-hover:bg-amber-300" />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-stone-500">
        <span>{shortMonth(first)}</span>
        <span>{shortMonth(last)}</span>
      </div>

      {sel >= 0 && member && (
        <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-3">
          <span className="text-stone-200">
            {member.kind === 'era' ? displayName(member, eraIndex(member.id)) : 'Hallway'} · {shortSpan(segs[sel].start, selMonths[selMonths.length - 1])}
          </span>
          <Link to={member.id} className="text-stone-400 underline decoration-stone-600 hover:text-stone-100">
            Open page
          </Link>
          {selMonths.length > 1 && (
            <span className="flex items-center gap-1">
              <select
                value={splitAt}
                onChange={(e) => setSplitAt(e.target.value)}
                className="rounded border border-white/10 bg-black/40 px-1 py-0.5 text-stone-200"
                aria-label="Split at month"
              >
                <option value="">Split at…</option>
                {selMonths.slice(1).map((m) => (
                  <option key={m} value={m}>
                    {shortMonth(m)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!splitAt}
                onClick={() => save(splitSegment(segs, segs[sel].id, splitAt, last))}
                className="rounded border border-white/10 px-2 py-0.5 text-stone-200 disabled:opacity-40 hover:border-white/30"
              >
                Split
              </button>
            </span>
          )}
          {sel < segs.length - 1 && (
            <button type="button" onClick={() => save(mergeWithNext(segs, segs[sel].id))} className="rounded border border-white/10 px-2 py-0.5 text-stone-200 hover:border-white/30">
              Merge with next
            </button>
          )}
          {sel > 0 && (
            <button type="button" onClick={() => save(mergeWithNext(segs, segs[sel - 1].id))} className="rounded border border-white/10 px-2 py-0.5 text-stone-200 hover:border-white/30">
              Merge with previous
            </button>
          )}
          <button type="button" onClick={() => save(toggleKind(segs, segs[sel].id))} className="rounded border border-white/10 px-2 py-0.5 text-stone-200 hover:border-white/30">
            {segs[sel].kind === 'era' ? 'Send to the hallway' : 'Give a seat'}
          </button>
        </div>
      )}
      {error && <p className="text-red-300">{error}</p>}
    </section>
  );
}
