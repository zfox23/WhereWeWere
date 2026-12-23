import { jsx as _jsx } from "react/jsx-runtime";
/**
 * Band Class — a small picture of each room, for lists of them. A room takes a
 * moment to paint and there are dozens, so they're painted off the page, one
 * at a time, those on the screen first; and each only once.
 */
import { useEffect, useRef, useState } from 'react';
import { defaultCharacter } from '../core/state';
import { CORE_H, CORE_W, musicOf } from './art/stage';
import { Stills } from './painter';
import { hex } from './pixel';
import { heardOf } from './scene';
const PAL = { primary: hex('#5b7fbf'), secondary: hex('#e8c547'), accent: hex('#d94f70') };
/** Kept at half its size: they're never shown larger. */
const [W, H] = [CORE_W / 2, CORE_H / 2];
function halved(px) {
    const out = new ImageData(W, H);
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
            for (let k = 0; k < 4; k++) {
                const i = (y * 2 * px.w + x * 2) * 4 + k;
                out.data[(y * W + x) * 4 + k] = (px.data[i] + px.data[i + 4] + px.data[i + px.w * 4] + px.data[i + px.w * 4 + 4]) / 4;
            }
    return out;
}
const done = new Map();
/** Rooms waited for, and by whom; the last to ask is seen to first, being what's just been scrolled to. */
const waiting = new Map();
let stills = null;
let busy = false;
async function work() {
    if (busy)
        return;
    busy = true;
    stills ??= new Stills();
    while (waiting.size) {
        const kit = [...waiting.keys()].at(-1);
        const character = { ...defaultCharacter('kits-preview'), scene: { kit, modifiers: ['day', 'natural'] } };
        // (Nobody's in it: whoever it is stands well out of the picture.)
        const px = await stills.paint({ kind: 'room', character, pal: PAL, seed: 0, flipped: {} }, { kind: 'room', hour: 1, music: heardOf(musicOf(null, 0)), poked: {}, who: { along: -9999 } });
        const asked = waiting.get(kit);
        waiting.delete(kit);
        if (!px)
            continue;
        const small = halved(px);
        done.set(kit, small);
        asked?.forEach((f) => f(small));
    }
    // Nobody's looking at a list any more, or they have all they need.
    stills.end();
    stills = null;
    busy = false;
}
function ask(kit, f) {
    const them = waiting.get(kit) ?? new Set();
    them.add(f);
    waiting.delete(kit);
    waiting.set(kit, them);
    void work();
    return () => {
        them.delete(f);
        if (!them.size && waiting.get(kit) === them)
            waiting.delete(kit);
    };
}
export function RoomThumb({ kit, className = '' }) {
    const ref = useRef(null);
    const [near, setNear] = useState(false);
    useEffect(() => {
        if (!ref.current || typeof IntersectionObserver === 'undefined')
            return setNear(true);
        const o = new IntersectionObserver((es) => setNear(es.some((e) => e.isIntersecting)), { rootMargin: '150px' });
        o.observe(ref.current);
        return () => o.disconnect();
    }, []);
    useEffect(() => {
        const ctx = ref.current?.getContext('2d');
        if (!ctx || !near)
            return;
        const show = (d) => ctx.putImageData(d, 0, 0);
        const now = done.get(kit);
        if (now)
            return show(now);
        return ask(kit, show);
    }, [kit, near]);
    return _jsx("canvas", { ref: ref, width: W, height: H, "aria-hidden": true, className: `rounded bg-white/5 ${className}`, style: { aspectRatio: `${W} / ${H}` } });
}
