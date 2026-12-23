import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — choosing a student's look and room by hand (edit mode). Lists
 * come from the catalog with the user's own labels; a choice becomes the
 * user's, so a redraft keeps it.
 */
import { ACCESSORIES, COLOUR_PARTS, LOOK_KINDS, MAX_EXTRAS, MODIFIER_GROUPS, SKIN_TONES, cleanExtras, cleanModifiers, kitsByCategory } from '../core/catalog';
import { useEffect, useState } from 'react';
import { effectiveItems } from '../core/state';
const select = 'w-full rounded border border-white/10 bg-black/40 px-2 py-1 text-stone-100 focus:border-amber-300/60 focus:outline-none';
function Pick({ label, kind, value, catalog, onChange, }) {
    return (_jsxs("label", { className: "space-y-1", children: [_jsx("span", { className: "text-stone-400", children: label }), _jsx("select", { className: select, value: value, onChange: (e) => onChange(e.target.value), children: effectiveItems(kind, catalog).map((i) => (_jsx("option", { value: i.id, children: i.label }, i.id))) })] }));
}
/** Which room is theirs: there are dozens, so they're listed by the sort of place it is. */
function PickRoom({ value, catalog, taken, onChange }) {
    return (_jsxs("label", { className: "space-y-1", children: [_jsx("span", { className: "text-stone-400", children: "Room" }), _jsx("select", { className: select, value: value, onChange: (e) => onChange(e.target.value), children: kitsByCategory(effectiveItems('kits', catalog)).map((g) => (_jsx("optgroup", { label: g.label, children: g.kits.map((i) => (_jsx("option", { value: i.id, children: i.id !== value && taken.has(i.id) ? `${i.label} (${taken.get(i.id)}’s)` : i.label }, i.id))) }, g.id))) })] }));
}
/** A colour input that saves when it's settled on, not at every shade on the way. */
function Swatch({ value, faint, onPick }) {
    const [v, setV] = useState(value);
    useEffect(() => setV(value), [value]);
    return (_jsx("input", { type: "color", value: v, onChange: (e) => setV(e.target.value), onBlur: () => v !== value && onPick(v), className: "h-4 w-5 cursor-pointer border-0 bg-transparent p-0", style: { opacity: faint ? 0.4 : 1 } }));
}
/** Each part of a look, in the order it's picked. */
const LOOK_PARTS = [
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
/** `taken`: the rooms others in the class have, and who. (Not the time of day: that's the clock's.) */
export function Pickers({ character, catalog, taken, onPatch }) {
    const mods = character.scene.modifiers;
    const groupValue = (g) => mods.find((m) => MODIFIER_GROUPS.find((x) => x.id === g)?.items.some((i) => i.id === m)) ?? '';
    const setGroup = (g, v) => {
        const group = MODIFIER_GROUPS.find((x) => x.id === g);
        const rest = mods.filter((m) => !group.items.some((i) => i.id === m));
        onPatch({ scene: { modifiers: cleanModifiers(v ? [v, ...rest] : rest) } });
    };
    const props = MODIFIER_GROUPS.find((g) => g.id === 'props');
    const propLabels = new Map(effectiveItems('modifiers', catalog).map((i) => [i.id, i.label]));
    const accessoryLabels = new Map(effectiveItems('accessories', catalog).map((i) => [i.id, i.label]));
    const chosenProps = mods.filter((m) => props.items.some((i) => i.id === m));
    const toggleProp = (id) => {
        const others = mods.filter((m) => !props.items.some((i) => i.id === m));
        const next = chosenProps.includes(id) ? chosenProps.filter((p) => p !== id) : [...chosenProps, id].slice(-props.max);
        onPatch({ scene: { modifiers: cleanModifiers([...others, ...next]) } });
    };
    return (_jsxs("div", { className: "space-y-4 text-xs", children: [_jsxs("div", { className: "grid grid-cols-2 gap-3 sm:grid-cols-3", children: [_jsx(PickRoom, { value: character.scene.kit, catalog: catalog, taken: taken, onChange: (v) => onPatch({ scene: { kit: v } }) }), MODIFIER_GROUPS.filter((g) => g.id !== 'props' && g.id !== 'time').map((g) => (_jsxs("label", { className: "space-y-1", children: [_jsx("span", { className: "text-stone-400", children: g.label }), _jsxs("select", { className: select, value: groupValue(g.id), onChange: (e) => setGroup(g.id, e.target.value), children: [_jsx("option", { value: "", children: "\u2014" }), g.items.map((i) => (_jsx("option", { value: i.id, children: propLabels.get(i.id) ?? i.label }, i.id)))] })] }, g.id))), _jsx(Pick, { label: "Instrument", kind: "instruments", value: character.instrument, catalog: catalog, onChange: (v) => onPatch({ instrument: v }) }), LOOK_PARTS.map(([part, label]) => (_jsx(Pick, { label: label, kind: LOOK_KINDS[part], value: character.look[part], catalog: catalog, onChange: (v) => onPatch({ look: { [part]: v } }) }, part))), _jsxs("label", { className: "space-y-1", children: [_jsx("span", { className: "text-stone-400", children: "Second hair colour" }), _jsxs("select", { className: select, value: character.look.hairColor2, onChange: (e) => onPatch({ look: { hairColor2: e.target.value } }), children: [_jsx("option", { value: "none", children: "None" }), effectiveItems('hairColors', catalog).map((i) => (_jsx("option", { value: i.id, children: i.label }, i.id)))] })] }), _jsxs("fieldset", { className: "space-y-1", children: [_jsx("legend", { className: "text-stone-400", children: "Skin" }), _jsx("div", { className: "flex gap-1 pt-1", children: SKIN_TONES.map((tone, i) => (_jsx("button", { type: "button", "aria-label": `Skin tone ${i + 1}`, "aria-pressed": character.look.skin === i, onClick: () => onPatch({ look: { skin: i } }), className: `h-6 w-6 rounded-full border-2 ${character.look.skin === i ? 'border-amber-300' : 'border-transparent'}`, style: { background: tone } }, tone))) })] })] }), _jsxs("fieldset", { children: [_jsx("legend", { className: "mb-1 text-stone-400", children: "Colours of their own (the rest come from the album art)" }), _jsx("div", { className: "flex flex-wrap gap-1.5", children: COLOUR_PARTS.map(({ id, label }) => {
                            const own = character.look.colours[id];
                            const { [id]: _gone, ...rest } = character.look.colours;
                            return (_jsxs("span", { className: `flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${own ? 'border-amber-300 text-amber-100' : 'border-white/10 text-stone-400'}`, children: [_jsxs("label", { className: "flex cursor-pointer items-center gap-1.5", children: [_jsx(Swatch, { value: own ?? '#8a8090', faint: !own, onPick: (v) => onPatch({ look: { colours: { ...rest, [id]: v } } }) }), label] }), own && (_jsx("button", { type: "button", "aria-label": `${label}: back to the album’s colours`, onClick: () => onPatch({ look: { colours: rest } }), className: "text-stone-400 hover:text-white", children: "\u00D7" }))] }, id));
                        }) })] }), _jsxs("fieldset", { children: [_jsxs("legend", { className: "mb-1 text-stone-400", children: ["More accessories (up to ", MAX_EXTRAS, ")"] }), _jsx("div", { className: "flex flex-wrap gap-1.5", children: ACCESSORIES.filter((i) => i.id !== 'none' && i.id !== character.look.accessory).map((i) => {
                            const on = character.look.extras.includes(i.id);
                            // Something that shares a place with what's worn (two hats) can't be added.
                            const fits = on || cleanExtras([...character.look.extras.slice(-(MAX_EXTRAS - 1)), i.id], character.look.accessory).includes(i.id);
                            return (_jsx("button", { type: "button", "aria-pressed": on, disabled: !fits, onClick: () => onPatch({ look: { extras: on ? character.look.extras.filter((x) => x !== i.id) : [...character.look.extras.slice(-(MAX_EXTRAS - 1)), i.id] } }), className: `rounded-full border px-2 py-0.5 disabled:opacity-35 ${on ? 'border-amber-300 bg-amber-300/15 text-amber-100' : 'border-white/10 text-stone-400 hover:text-stone-200'}`, children: accessoryLabels.get(i.id) ?? i.label }, i.id));
                        }) })] }), _jsxs("fieldset", { children: [_jsxs("legend", { className: "mb-1 text-stone-400", children: ["Props (up to ", props.max, ")"] }), _jsx("div", { className: "flex flex-wrap gap-1.5", children: props.items.map((i) => (_jsx("button", { type: "button", "aria-pressed": chosenProps.includes(i.id), onClick: () => toggleProp(i.id), className: `rounded-full border px-2 py-0.5 ${chosenProps.includes(i.id) ? 'border-amber-300 bg-amber-300/15 text-amber-100' : 'border-white/10 text-stone-400 hover:text-stone-200'}`, children: propLabels.get(i.id) ?? i.label }, i.id))) })] })] }));
}
