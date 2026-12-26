import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Band Class — how skis or a snowboard look: one of the designs, and its colours (art/boards.ts). */
import { useEffect, useMemo, useRef } from 'react';
import { Shuffle } from 'lucide-react';
import { BOARD_SIZE, PARTS, SKINS, anotherPalette, anotherSkin, standBoard } from './art/boards';
import { Px } from './pixel';
/** Each is shown a little apart from its edges. */
const [W, H] = [30, 82];
function Sample({ kind, finish }) {
    const el = useRef(null);
    const px = useMemo(() => {
        const p = new Px(W, H);
        standBoard(p, kind, W / 2 - 2, (H + BOARD_SIZE[kind][1]) / 2, 1, finish);
        return p;
    }, [kind, finish]);
    useEffect(() => el.current?.getContext('2d')?.putImageData(new ImageData(px.data, W, H), 0, 0), [px]);
    return _jsx("canvas", { ref: el, width: W, height: H, "aria-hidden": true, className: "block h-[82px] w-[30px]", style: { imageRendering: 'pixelated' } });
}
const BUTTON = 'flex items-center gap-1.5 rounded border border-white/15 px-2 py-1 text-stone-200 hover:border-white/40 hover:text-white';
export function BoardEditor({ kind, finish, onChange }) {
    const { skin, colours } = finish;
    const paint = (i, c) => onChange({ skin, colours: colours.map((q, k) => (k === i ? c : q)) });
    // (One object for each, or they'd all be drawn again whenever anything here is.)
    const samples = useMemo(() => SKINS.map((s) => ({ ...s, finish: { skin: s.id, colours } })), [colours]);
    return (_jsxs("section", { "aria-label": kind === 'skis' ? 'These skis' : 'This snowboard', className: "space-y-2.5 rounded-lg border border-white/15 bg-black/25 p-3", children: [_jsxs("div", { className: "flex items-center justify-between gap-2", children: [_jsx("h3", { className: "text-stone-100", children: "Skin" }), _jsxs("button", { type: "button", onClick: () => onChange({ skin: anotherSkin(skin), colours }), className: BUTTON, children: [_jsx(Shuffle, { size: 12 }), " Reroll skin"] })] }), _jsx("div", { role: "group", "aria-label": "Skin", className: "flex flex-wrap gap-1.5", children: samples.map((s) => (_jsx("button", { type: "button", "aria-label": s.label, title: s.label, "aria-pressed": s.id === skin, onClick: () => onChange({ skin: s.id, colours }), className: `rounded border p-1 ${s.id === skin ? 'border-amber-300 bg-amber-300/15' : 'border-white/10 hover:border-white/40'}`, children: _jsx(Sample, { kind: kind, finish: s.finish }) }, s.id))) }), _jsxs("div", { className: "flex items-center justify-between gap-2 pt-1", children: [_jsx("h3", { className: "text-stone-100", children: "Colors" }), _jsxs("button", { type: "button", onClick: () => onChange({ skin, colours: anotherPalette() }), className: BUTTON, children: [_jsx(Shuffle, { size: 12 }), " Reroll colors"] })] }), _jsx("div", { className: "grid grid-cols-4 gap-2", children: PARTS.map((part, i) => (_jsxs("label", { className: "flex cursor-pointer flex-col items-center gap-1 text-stone-300", children: [_jsx("input", { type: "color", value: colours[i], onChange: (e) => paint(i, e.target.value), className: "h-7 w-full cursor-pointer rounded border border-white/15 bg-transparent" }), part] }, part))) })] }));
}
