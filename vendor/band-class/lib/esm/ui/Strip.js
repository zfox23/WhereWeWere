import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — the way round from a student's page: the classroom door,
 * everyone in a row, small, to tap and go to, and the way to Band Camp. The
 * door and the camp stay where they are while the row scrolls.
 */
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { FIG_X, FIG_Y, STILL, figureFrame } from './art/figure';
import { displayName, firstName } from './format';
import { fallbackPalette } from './palette';
import { AMBER } from './theme';
import { track } from './track';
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
/** Band Camp at nightfall: a lit tent by the lake, and a fire. The same size, in the same way. */
const CAMP = [
    [0, 0, 20, 28, '#2a2360'], [0, 5, 20, 5, '#6a3a8a'], [0, 9, 20, 4, '#c4507f'], [0, 12, 20, 2, '#f6825f'],
    [3, 2, 1, 1, '#e8e4ff'], [9, 4, 1, 1, '#e8e4ff'], [6, 6, 1, 1, '#c8b8e8'], [14, 2, 3, 3, '#efe8d2'],
    // The far shore, the lake, the grass.
    [0, 12, 4, 2, '#2f3f5a'], [4, 13, 5, 1, '#2f3f5a'], [15, 12, 5, 2, '#2f3f5a'], [0, 14, 20, 5, '#3a4a8c'], [2, 16, 4, 1, '#8a7ac0'], [14, 15, 4, 1, '#8a7ac0'], [0, 19, 20, 9, '#2f5a44'], [0, 19, 20, 1, '#4f8a55'],
    // The tent, with a lamp on in it.
    [7, 9, 2, 2, '#f2c46d'], [6, 11, 4, 2, '#e8a04a'], [5, 13, 6, 2, '#e8a04a'], [4, 15, 8, 2, '#d8803a'], [3, 17, 10, 2, '#d8803a'], [2, 19, 12, 3, '#c8653a'], [7, 14, 2, 2, '#ffeab8'], [6, 16, 4, 3, '#ffeab8'], [5, 19, 6, 3, '#ffd98a'],
    // The fire.
    [14, 24, 5, 1, '#6e4433'], [15, 22, 3, 2, '#e8582c'], [16, 20, 1, 2, '#ff944c'], [16, 22, 1, 2, '#ffd98a'], [12, 25, 8, 1, '#5a6a3c'],
];
function Picture({ of }) {
    return (_jsx("svg", { viewBox: "0 0 20 28", width: 40, height: 56, shapeRendering: "crispEdges", "aria-hidden": true, children: of.map(([x, y, w, h, fill], i) => (_jsx("rect", { x: x, y: y, width: w, height: h, fill: fill }, i))) }));
}
/** What's at either end of the row. */
const END = 'flex shrink-0 flex-col items-center justify-end border-b-2 border-b-transparent px-1.5 pb-0.5 pt-1.5 opacity-90 hover:bg-white/5 hover:opacity-100 focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-300';
export function Strip({ members, palettes, current, room, camp }) {
    const here = useRef(null);
    useEffect(() => {
        const el = here.current;
        const row = el?.parentElement?.parentElement;
        if (el && row)
            row.scrollLeft = el.offsetLeft - row.clientWidth / 2 + el.clientWidth / 2;
    }, [current]);
    const eras = members.filter((m) => m.kind === 'era');
    return (_jsxs("div", { className: "flex max-w-full rounded-lg bg-black/45", children: [_jsxs(Link, { to: "..", relative: "path", "aria-label": `Back to ${room}`, title: `Back to ${room}`, onClick: () => track('Classroom opened', { from: 'a student’s page' }), className: `${END} w-[76px] rounded-l-lg border-r border-r-white/15`, children: [_jsx(Picture, { of: DOOR }), _jsx("span", { className: "mt-px w-full truncate text-center text-[9px] text-stone-200", children: room })] }), _jsx("ul", { "aria-label": "Everyone in the class", className: "relative flex min-w-0 flex-1 overflow-x-auto px-1 [scrollbar-width:thin]", children: members.map((m) => {
                    const name = displayName(m, eras.indexOf(m));
                    const on = m.id === current;
                    return (_jsx("li", { className: "shrink-0", children: _jsxs(Link, { ref: on ? here : undefined, to: `../${m.id}`, relative: "path", "aria-label": name, "aria-current": on ? 'page' : undefined, title: name, onClick: () => !on && track('Student opened', { student: name, from: 'the row of students' }), className: `flex w-[48px] flex-col items-center border-b-2 pb-0.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-300 ${on ? '' : 'border-transparent opacity-75 hover:opacity-100'}`, style: on ? { borderColor: AMBER } : undefined, children: [_jsx(Small, { m: m, palette: palettes.get(m.id) ?? fallbackPalette(m.id) }), _jsx("span", { className: "w-full truncate text-center text-[9px] text-stone-300", children: firstName(name) })] }) }, m.id));
                }) }), camp && (_jsxs(Link, { to: camp, title: "Band Camp", onClick: () => track('Band Camp opened', { from: 'a student’s page' }), className: `${END} w-[64px] rounded-r-lg border-l border-l-white/15`, children: [_jsx(Picture, { of: CAMP }), _jsx("span", { className: "mt-px w-full truncate text-center text-[9px] text-stone-200", children: "Band Camp" })] }))] }));
}
