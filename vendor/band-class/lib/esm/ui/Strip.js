import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — everyone in a row, small, along the top of a student's page:
 * tap one to go to them.
 */
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { FIG_X, FIG_Y, figureFrame } from './art/figure';
import { displayName, firstName } from './format';
import { fallbackPalette } from './palette';
import { AMBER } from './theme';
const W = 60;
const H = 84;
const still = { step: 2, size: 0 };
function Small({ m, palette }) {
    const ref = useRef(null);
    useEffect(() => {
        const ctx = ref.current?.getContext('2d');
        if (!ctx)
            return;
        const px = figureFrame(m.character, palette, still);
        ctx.clearRect(0, 0, W, H);
        ctx.putImageData(new ImageData(px.data, px.w, px.h), W / 2 - FIG_X, H - 2 - FIG_Y);
    }, [m.character, palette]);
    return _jsx("canvas", { ref: ref, width: W, height: H, "aria-hidden": true, style: { width: W * 0.75, height: H * 0.75 } });
}
export function Strip({ members, palettes, current }) {
    const here = useRef(null);
    useEffect(() => {
        const el = here.current;
        const row = el?.parentElement?.parentElement;
        if (el && row)
            row.scrollLeft = el.offsetLeft - row.clientWidth / 2 + el.clientWidth / 2;
    }, [current]);
    const eras = members.filter((m) => m.kind === 'era');
    return (_jsx("ul", { "aria-label": "Everyone in the class", className: "flex max-w-full overflow-x-auto rounded-lg bg-black/45 px-1 [scrollbar-width:thin]", children: members.map((m) => {
            const name = displayName(m, eras.indexOf(m));
            const on = m.id === current;
            return (_jsx("li", { className: "shrink-0", children: _jsxs(Link, { ref: on ? here : undefined, to: `../${m.id}`, relative: "path", "aria-label": name, "aria-current": on ? 'page' : undefined, title: name, className: `flex w-[48px] flex-col items-center border-b-2 pb-0.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-300 ${on ? '' : 'border-transparent opacity-75 hover:opacity-100'}`, style: on ? { borderColor: AMBER } : undefined, children: [_jsx(Small, { m: m, palette: palettes.get(m.id) ?? fallbackPalette(m.id) }), _jsx("span", { className: "w-full truncate text-center text-[9px] text-stone-300", children: firstName(name) })] }) }, m.id));
        }) }));
}
