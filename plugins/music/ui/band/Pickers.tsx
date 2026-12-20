/**
 * Band Class — choosing a student's look and room by hand (edit mode). Lists
 * come from the catalog with the user's own labels; a choice becomes the
 * user's, so a redraft keeps it.
 */

import { MODIFIER_GROUPS, SKIN_TONES, cleanModifiers, type CatalogKind } from '../../band/catalog';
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
        <Pick label="Outfit" kind="outfits" value={character.look.outfit} catalog={catalog} onChange={(v) => onPatch({ look: { outfit: v } })} />
        <Pick label="Hair" kind="hair" value={character.look.hair} catalog={catalog} onChange={(v) => onPatch({ look: { hair: v } })} />
        <Pick label="Hair colour" kind="hairColors" value={character.look.hairColor} catalog={catalog} onChange={(v) => onPatch({ look: { hairColor: v } })} />
        <Pick label="Accessory" kind="accessories" value={character.look.accessory} catalog={catalog} onChange={(v) => onPatch({ look: { accessory: v } })} />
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
