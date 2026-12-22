/**
 * Band Class — the Kits panel (edit mode): every room, room modifier,
 * instrument, and every part of a look (outfits, layers, shoes, body types,
 * hair, accessories...) the class is drawn from. Switch one off and the LLM won't choose it; rename it, or
 * rewrite its "when to use" hint, and the LLM reads your words instead.
 * (The pixel art behind each stays as it is.)
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import { CATALOG, LOOK_KINDS, MODIFIER_GROUPS, type CatalogKind } from '../../band/catalog';
import { defaultCharacter, type CatalogOverride, type CatalogOverrides } from '../../band/state';
import { bandApi } from './api';
import { hex, type Px } from './pixel';
import { FIG_H, FIG_W, drawFigure } from './art/figure';
import { CORE_H, CORE_W, drawRoom, musicOf } from './art/stage';
import { roomFor } from './art/rooms';
import { useBandContext } from './useBand';

const TABS: { id: string; label: string; kind: CatalogKind; group?: string }[] = [
  { id: 'kits', label: 'Rooms', kind: 'kits' },
  ...MODIFIER_GROUPS.map((g) => ({ id: `mod-${g.id}`, label: g.label, kind: 'modifiers' as CatalogKind, group: g.id })),
  { id: 'instruments', label: 'Instruments', kind: 'instruments' },
  { id: 'models', label: 'Instrument designs', kind: 'models' },
  { id: 'finishes', label: 'Finishes', kind: 'finishes' },
  { id: 'outfits', label: 'Outfits', kind: 'outfits' },
  { id: 'patterns', label: 'Patterns', kind: 'patterns' },
  { id: 'layers', label: 'Layers', kind: 'layers' },
  { id: 'bottoms', label: 'Trousers & skirts', kind: 'bottoms' },
  { id: 'shoes', label: 'Shoes', kind: 'shoes' },
  { id: 'builds', label: 'Body types', kind: 'builds' },
  { id: 'heights', label: 'Heights', kind: 'heights' },
  { id: 'hair', label: 'Hair', kind: 'hair' },
  { id: 'hairColors', label: 'Hair colours', kind: 'hairColors' },
  { id: 'facialHair', label: 'Facial hair', kind: 'facialHair' },
  { id: 'accessories', label: 'Accessories', kind: 'accessories' },
];

const PREVIEW_PAL = { primary: hex('#5b7fbf'), secondary: hex('#e8c547'), accent: hex('#d94f70') };

// A room takes a moment to paint, and there are dozens: one at a time, with a breath between.
const toDraw: (() => void)[] = [];
let drawing = false;
function whenFree(f: () => void): () => void {
  toDraw.push(f);
  const next = () => {
    const job = toDraw.shift();
    if (!job) return void (drawing = false);
    job();
    setTimeout(next, 0);
  };
  if (!drawing) {
    drawing = true;
    setTimeout(next, 0);
  }
  return () => {
    const i = toDraw.indexOf(f);
    if (i >= 0) toDraw.splice(i, 1);
  };
}

/** A still pixel picture. */
function Still({ draw, w, h, scale }: { draw: () => Px; w: number; h: number; scale: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    return whenFree(() => {
      const px = draw();
      ctx.putImageData(new ImageData(px.data, px.w, px.h), 0, 0);
    });
  }, [draw]);
  return <canvas ref={ref} width={w} height={h} aria-hidden style={{ width: w * scale, height: h * scale, imageRendering: 'pixelated' }} className="rounded" />;
}

function preview(kind: CatalogKind, id: string): (() => Px) | null {
  const c = { ...defaultCharacter('kits-preview'), moods: [['calm', 3]] as [string, number][] };
  c.look = { ...c.look, outfit: 'tee', hair: 'short', hairColor: 'brown', accessory: 'none', skin: 2, build: 'average', height: 'medium', bottom: 'jeans', shoes: 'trainers' };
  c.instrument = 'microphone';
  if (kind === 'modifiers') return null;
  if (kind === 'kits') return () => drawRoom(roomFor({ ...c, scene: { kit: id, modifiers: ['day', 'natural'] } }, PREVIEW_PAL, 0), { character: c, pal: PREVIEW_PAL }, musicOf(null, 0));
  const who =
    kind === 'instruments'
      ? { ...c, instrument: id }
      : kind === 'models' || kind === 'finishes'
        ? { ...c, instrument: 'electric-guitar', look: { ...c.look, [kind === 'models' ? 'model' : 'finish']: id } }
        : { ...c, instrument: 'none', look: { ...c.look, ...(kind === 'hairColors' ? { hair: 'long' } : {}), [PART_OF[kind]!]: id } };
  return () => drawFigure(who, PREVIEW_PAL, { step: 2, size: 0 });
}

/** Which part of a look each list is for. */
const PART_OF = Object.fromEntries(Object.entries(LOOK_KINDS).map(([part, kind]) => [kind, part])) as Partial<Record<CatalogKind, string>>;

function Row({
  kind,
  item,
  override,
  lastOn,
  onChange,
}: {
  kind: CatalogKind;
  item: { id: string; label: string; hint: string };
  override: CatalogOverride;
  lastOn: boolean;
  onChange: (o: CatalogOverride) => void;
}) {
  const [label, setLabel] = useState(override.label ?? '');
  const [hint, setHint] = useState(override.hint ?? '');
  useEffect(() => {
    setLabel(override.label ?? '');
    setHint(override.hint ?? '');
  }, [override.label, override.hint]);
  const draw = useMemo(() => preview(kind, item.id), [kind, item.id]);
  const on = !override.off;
  const field = 'w-full rounded border border-white/10 bg-black/40 px-2 py-1 text-stone-100 placeholder:text-stone-500 focus:border-amber-300/60 focus:outline-none';
  return (
    <li className={`flex items-center gap-3 py-1.5 ${on ? '' : 'opacity-50'}`}>
      <input
        type="checkbox"
        checked={on}
        disabled={on && lastOn}
        onChange={() => onChange({ ...override, off: on ? true : undefined })}
        aria-label={`Let the LLM choose ${item.label}`}
        title={on && lastOn ? 'Keep at least one' : on ? 'The LLM may choose this' : 'The LLM won’t choose this'}
      />
      {draw && (kind === 'kits' ? <Still draw={draw} w={CORE_W} h={CORE_H} scale={0.25} /> : <Still draw={draw} w={FIG_W} h={FIG_H} scale={0.6} />)}
      <input
        className={`${field} max-w-[11rem]`}
        value={label}
        placeholder={item.label}
        onChange={(e) => setLabel(e.target.value)}
        onBlur={() => label !== (override.label ?? '') && onChange({ ...override, label: label || undefined })}
        aria-label={`Name for ${item.label}`}
      />
      <input
        className={field}
        value={hint}
        placeholder={item.hint || 'When it fits'}
        onChange={(e) => setHint(e.target.value)}
        onBlur={() => hint !== (override.hint ?? '') && onChange({ ...override, hint: hint || undefined })}
        aria-label={`When to use ${item.label}`}
      />
      {(override.label || override.hint || override.off) && (
        <button type="button" onClick={() => onChange({})} title="Back to the original" aria-label={`Reset ${item.label}`} className="text-stone-500 hover:text-stone-200">
          <RotateCcw size={13} />
        </button>
      )}
    </li>
  );
}

export function KitsPanel() {
  const { view, setView } = useBandContext();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(TABS[0].id);
  const [error, setError] = useState<string | null>(null);
  if (!view) return null;
  const catalog = view.state.catalog;
  const current = TABS.find((t) => t.id === tab)!;
  const items = CATALOG[current.kind].filter((i) => !current.group || MODIFIER_GROUPS.find((g) => g.id === current.group)!.items.some((x) => x.id === i.id));
  const onCount = items.filter((i) => !catalog[current.kind]?.[i.id]?.off).length;

  const save = async (kind: CatalogKind, id: string, o: CatalogOverride) => {
    const clean = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as CatalogOverride;
    const next: CatalogOverrides = { ...catalog, [kind]: { ...(catalog[kind] ?? {}), [id]: clean } };
    if (Object.keys(clean).length === 0) delete next[kind]![id];
    setView({ ...view, state: { ...view.state, catalog: next } });
    try {
      const r = await bandApi.setCatalog(next);
      setView({ ...view, state: { ...view.state, catalog: r.catalog } });
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="rounded-lg border border-white/10 bg-black/20 text-xs" aria-label="Kits">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-4 py-3 text-left" aria-expanded={open}>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="text-[11px] uppercase tracking-[0.25em] text-stone-400">Kits</span>
        <span className="text-stone-500">What the class is made of: switch things off, rename them, tell the LLM when they fit.</span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-white/10 px-4 py-3">
          <div role="tablist" className="flex flex-wrap gap-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={t.id === tab}
                onClick={() => setTab(t.id)}
                className={`rounded-full px-2.5 py-1 ${t.id === tab ? 'bg-amber-300 text-stone-900' : 'text-stone-400 hover:text-stone-100'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="text-stone-500">
            {onCount} of {items.length} on for the LLM. You can still pick any of them by hand on a student’s page.
          </p>
          <ul className="divide-y divide-white/5" role="tabpanel">
            {items.map((item) => (
              <Row
                key={`${current.kind}-${item.id}`}
                kind={current.kind}
                item={item}
                override={catalog[current.kind]?.[item.id] ?? {}}
                lastOn={onCount <= 1}
                onChange={(o) => save(current.kind, item.id, o)}
              />
            ))}
          </ul>
          {error && <p className="text-red-300">{error}</p>}
        </div>
      )}
    </section>
  );
}
