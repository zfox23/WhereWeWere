/**
 * Band Class — choosing a student's look and room by hand (edit mode). Lists
 * come from the catalog with the user's own labels; a choice becomes the
 * user's, so a redraft keeps it.
 */

import { ACCESSORIES, LOOK_KINDS, MAX_EXTRAS, MODIFIER_GROUPS, SKIN_TONES, cleanExtras, cleanModifiers, type CatalogKind, type LookPart } from '../../band/catalog';
import { effectiveItems, type CatalogOverrides } from '../../band/state';
import type { Character, CharacterPatch } from './api';

const select = 'w-full rounded border border-white/10 bg-black/40 px-2 py-1 text-stone-100 focus:border-amber-300/60 focus:outline-none';

function Pick({
  label,
  kind,
  value,
  catalog,
  onChange,
}: {
  label: string;
  kind: CatalogKind;
  value: string;
  catalog: CatalogOverrides;
  onChange: (v: string) => void;
}) {
  return (
    <label className="space-y-1">
      <span className="text-stone-400">{label}</span>
      <select className={select} value={value} onChange={(e) => onChange(e.target.value)}>
        {effectiveItems(kind, catalog).map((i) => (
          <option key={i.id} value={i.id}>
            {i.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Each part of a look, in the order it's picked. */
const LOOK_PARTS: [LookPart, string][] = [
  ['model', 'Design'],
  ['finish', 'Finish'],
  ['build', 'Body type'],
  ['height', 'Height'],
  ['outfit', 'Outfit'],
  ['pattern', 'Pattern'],
  ['layer', 'Worn over it'],
  ['bottom', 'Trousers or skirt'],
  ['shoes', 'Shoes'],
  ['hair', 'Hair'],
  ['hairColor', 'Hair colour'],
  ['facialHair', 'Facial hair'],
  ['accessory', 'Accessory'],
];

export function Pickers({ character, catalog, onPatch }: { character: Character; catalog: CatalogOverrides; onPatch: (p: CharacterPatch) => void }) {
  const mods = character.scene.modifiers;
  const groupValue = (g: string) => mods.find((m) => MODIFIER_GROUPS.find((x) => x.id === g)?.items.some((i) => i.id === m)) ?? '';
  const setGroup = (g: string, v: string) => {
    const group = MODIFIER_GROUPS.find((x) => x.id === g)!;
    const rest = mods.filter((m) => !group.items.some((i) => i.id === m));
    onPatch({ scene: { modifiers: cleanModifiers(v ? [v, ...rest] : rest) } });
  };
  const props = MODIFIER_GROUPS.find((g) => g.id === 'props')!;
  const propLabels = new Map(effectiveItems('modifiers', catalog).map((i) => [i.id, i.label]));
  const accessoryLabels = new Map(effectiveItems('accessories', catalog).map((i) => [i.id, i.label]));
  const chosenProps = mods.filter((m) => props.items.some((i) => i.id === m));
  const toggleProp = (id: string) => {
    const others = mods.filter((m) => !props.items.some((i) => i.id === m));
    const next = chosenProps.includes(id) ? chosenProps.filter((p) => p !== id) : [...chosenProps, id].slice(-props.max);
    onPatch({ scene: { modifiers: cleanModifiers([...others, ...next]) } });
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Pick label="Room" kind="kits" value={character.scene.kit} catalog={catalog} onChange={(v) => onPatch({ scene: { kit: v } })} />
        {MODIFIER_GROUPS.filter((g) => g.id !== 'props').map((g) => (
          <label key={g.id} className="space-y-1">
            <span className="text-stone-400">{g.label}</span>
            <select className={select} value={groupValue(g.id)} onChange={(e) => setGroup(g.id, e.target.value)}>
              <option value="">—</option>
              {g.items.map((i) => (
                <option key={i.id} value={i.id}>
                  {propLabels.get(i.id) ?? i.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        <Pick label="Instrument" kind="instruments" value={character.instrument} catalog={catalog} onChange={(v) => onPatch({ instrument: v })} />
        {LOOK_PARTS.map(([part, label]) => (
          <Pick key={part} label={label} kind={LOOK_KINDS[part]} value={character.look[part]} catalog={catalog} onChange={(v) => onPatch({ look: { [part]: v } })} />
        ))}
        <label className="space-y-1">
          <span className="text-stone-400">Second hair colour</span>
          <select className={select} value={character.look.hairColor2} onChange={(e) => onPatch({ look: { hairColor2: e.target.value } })}>
            <option value="none">None</option>
            {effectiveItems('hairColors', catalog).map((i) => (
              <option key={i.id} value={i.id}>
                {i.label}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="space-y-1">
          <legend className="text-stone-400">Skin</legend>
          <div className="flex gap-1 pt-1">
            {SKIN_TONES.map((tone, i) => (
              <button
                key={tone}
                type="button"
                aria-label={`Skin tone ${i + 1}`}
                aria-pressed={character.look.skin === i}
                onClick={() => onPatch({ look: { skin: i } })}
                className={`h-6 w-6 rounded-full border-2 ${character.look.skin === i ? 'border-amber-300' : 'border-transparent'}`}
                style={{ background: tone }}
              />
            ))}
          </div>
        </fieldset>
      </div>
      <fieldset>
        <legend className="mb-1 text-stone-400">More accessories (up to {MAX_EXTRAS})</legend>
        <div className="flex flex-wrap gap-1.5">
          {ACCESSORIES.filter((i) => i.id !== 'none' && i.id !== character.look.accessory).map((i) => {
            const on = character.look.extras.includes(i.id);
            // Something that shares a place with what's worn (two hats) can't be added.
            const fits = on || cleanExtras([...character.look.extras.slice(-(MAX_EXTRAS - 1)), i.id], character.look.accessory).includes(i.id);
            return (
              <button
                key={i.id}
                type="button"
                aria-pressed={on}
                disabled={!fits}
                onClick={() => onPatch({ look: { extras: on ? character.look.extras.filter((x) => x !== i.id) : [...character.look.extras.slice(-(MAX_EXTRAS - 1)), i.id] } })}
                className={`rounded-full border px-2 py-0.5 disabled:opacity-35 ${on ? 'border-amber-300 bg-amber-300/15 text-amber-100' : 'border-white/10 text-stone-400 hover:text-stone-200'}`}
              >
                {accessoryLabels.get(i.id) ?? i.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1 text-stone-400">Props (up to {props.max})</legend>
        <div className="flex flex-wrap gap-1.5">
          {props.items.map((i) => (
            <button
              key={i.id}
              type="button"
              aria-pressed={chosenProps.includes(i.id)}
              onClick={() => toggleProp(i.id)}
              className={`rounded-full border px-2 py-0.5 ${chosenProps.includes(i.id) ? 'border-amber-300 bg-amber-300/15 text-amber-100' : 'border-white/10 text-stone-400 hover:text-stone-200'}`}
            >
              {propLabels.get(i.id) ?? i.label}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
