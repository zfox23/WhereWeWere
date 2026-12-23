import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — the way round from a student's page: the classroom door, and
 * everyone in a row, small, to tap and go to. The door stays where it is
 * while the row scrolls.
 */
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { FIG_X, FIG_Y, STILL, figureFrame } from './art/figure';
import { displayName, firstName } from './format';
import { fallbackPalette } from './palette';
import { AMBER } from './theme';
const W = 60;
const H = 84;
const still = STILL;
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
/** The classroom's door, ajar: lamplight, and a bit of the chalkboard. [x, y, w, h, colour] */
const DOOR = [
    [0, 0, 20, 28, '#3a2620'], [1, 1, 18, 27, '#7a4f38'], [1, 1, 18, 1, '#a8754f'], [3, 3, 14, 25, '#ffd98a'], [3, 3, 14, 2, '#ffeab8'],
    // The room, through the gap.
    [3, 7, 6, 7, '#8a5a3c'], [3, 8, 5, 5, '#2f6a57'], [4, 9, 3, 1, '#d8efe2'], [4, 11, 2, 1, '#d8efe2'], [3, 21, 6, 7, '#c98f52'], [4, 19, 4, 1, '#7a4a34'], [4, 20, 1, 4, '#7a4a34'], [7, 20, 1, 4, '#7a4a34'],
    // The door itself, swung in.
    [8, 3, 9, 25, '#8f3f34'], [9, 3, 8, 25, '#c8553d'], [16, 3, 1, 25, '#a8432f'], [11, 6, 4, 8, '#5a2a24'], [11, 6, 4, 7, '#bfe6f2'], [11, 6, 2, 3, '#f0fbff'], [11, 17, 4, 7, '#a8432f'], [10, 16, 1, 2, '#f2c46d'],
];
function Door() {
    return (_jsx("svg", { viewBox: "0 0 20 28", width: 40, height: 56, shapeRendering: "crispEdges", "aria-hidden": true, children: DOOR.map(([x, y, w, h, fill], i) => (_jsx("rect", { x: x, y: y, width: w, height: h, fill: fill }, i))) }));
}
export function Strip({ members, palettes, current, room }) {
    const here = useRef(null);
    useEffect(() => {
        const el = here.current;
        const row = el?.parentElement?.parentElement;
        if (el && row)
            row.scrollLeft = el.offsetLeft - row.clientWidth / 2 + el.clientWidth / 2;
    }, [current]);
    const eras = members.filter((m) => m.kind === 'era');
    return (_jsxs("div", { className: "flex max-w-full rounded-lg bg-black/45", children: [_jsxs(Link, { to: "..", relative: "path", "aria-label": `Back to ${room}`, title: `Back to ${room}`, className: "flex w-[76px] shrink-0 flex-col items-center justify-end rounded-l-lg border-b-2 border-r border-b-transparent border-r-white/15 px-1.5 pb-0.5 pt-1.5 opacity-90 hover:bg-white/5 hover:opacity-100 focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-300", children: [_jsx(Door, {}), _jsx("span", { className: "mt-px w-full truncate text-center text-[9px] text-stone-200", children: room })] }), _jsx("ul", { "aria-label": "Everyone in the class", className: "relative flex min-w-0 flex-1 overflow-x-auto px-1 [scrollbar-width:thin]", children: members.map((m) => {
                    const name = displayName(m, eras.indexOf(m));
                    const on = m.id === current;
                    return (_jsx("li", { className: "shrink-0", children: _jsxs(Link, { ref: on ? here : undefined, to: `../${m.id}`, relative: "path", "aria-label": name, "aria-current": on ? 'page' : undefined, title: name, className: `flex w-[48px] flex-col items-center border-b-2 pb-0.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-300 ${on ? '' : 'border-transparent opacity-75 hover:opacity-100'}`, style: on ? { borderColor: AMBER } : undefined, children: [_jsx(Small, { m: m, palette: palettes.get(m.id) ?? fallbackPalette(m.id) }), _jsx("span", { className: "w-full truncate text-center text-[9px] text-stone-300", children: firstName(name) })] }) }, m.id));
                }) })] }));
}
