import { jsx as _jsx } from "react/jsx-runtime";
/**
 * Band Class — a moving picture, by whichever way suits the device
 * (graphics.ts): in layers the browser slides about itself, as often as the
 * screen refreshes, with what moves in them painted by a worker as often as it
 * manages; or, at the plainest, one canvas painted whole.
 */
import { useEffect, useRef } from 'react';
import { devicePixelRatio, placesFor } from './fit';
import { graphics, QUALITY, useGraphics } from './graphics';
import { PixelCanvas } from './PixelCanvas';
import { Stack, drop } from './stack';
import { UNRECORDED } from './track';
const wantsStill = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export function Picture({ scenes, ...props }) {
    const { quality } = useGraphics();
    return quality.layers ? _jsx(Layered, { scenes: scenes, ...props }) : _jsx(Whole, { scenes: scenes, ...props });
}
/** One canvas, painted whole each time. */
function Whole({ scenes, width, height, ...rest }) {
    // Frames are still timed, by the screen's own, so that it's known when there's time to spare for more.
    useEffect(() => {
        let raf = requestAnimationFrame(function next(t) {
            graphics.frame(t);
            raf = requestAnimationFrame(next);
        });
        return () => cancelAnimationFrame(raf);
    }, []);
    const draw = (_tick, still) => {
        const from = performance.now();
        if (!scenes.look(still, from / 1000))
            return null;
        const shot = scenes.shot(still);
        const got = shot && scenes.painter.current?.shoot(shot);
        if (!got)
            return null;
        const keep = (f) => {
            if (!f)
                return null;
            graphics.paint(performance.now() - from);
            scenes.touch(f.touch, f.secrets);
            return f.px;
        };
        return got instanceof Promise ? got.then(keep) : keep(got);
    };
    return _jsx(PixelCanvas, { width: width, height: height, draw: draw, fps: QUALITY.basic.paints, ...rest });
}
function Layered({ scenes, width: _w, height: _h, label, style, className = '', ...rest }) {
    const host = useRef(null);
    const now = useRef(scenes);
    now.current = scenes;
    useEffect(() => {
        const el = host.current;
        if (!el)
            return;
        const stack = new Stack(el);
        const still = wantsStill();
        let raf = 0;
        let gone = false;
        let busy = false;
        /** The sun's rays are being worked out, by the worker that isn't painting the rest. */
        let lighting = false;
        /** When to ask for the next painting (ms). */
        let due = 0;
        let turn = 0;
        /** The groups that have been filled in: nothing is shown half there. */
        const ready = new Set();
        let last = null;
        now.current.painter.current?.forget();
        graphics.settle(performance.now());
        /** How large the art's pixels are just now (CSS px). */
        let scale = 1;
        const paint = (t) => {
            const q = graphics.get().quality;
            const asIs = now.current.shot(still);
            const shot = asIs?.kind === 'room' && asIs.view ? { ...asIs, view: { ...asIs.view, fine: placesFor(scale * devicePixelRatio()) } } : asIs;
            const asked = shot && now.current.painter.current?.layers(shot, { both: q.both, close: q.close, rays: q.rays, shadows: q.shadows });
            if (!asked)
                return;
            busy = true;
            void asked.then((f) => {
                busy = false;
                if (gone)
                    return f?.sets.forEach((s) => s.sheets.forEach(drop));
                if (!f)
                    return;
                graphics.paint(f.ms);
                // As often as is wanted, so long as the worker's idle a quarter of the time: a phone kept flat out gets hot, and slows.
                due = t + Math.max(1000 / (still ? 10 : Math.min(q.paints, graphics.most)) - 3, f.ms / 0.75);
                if (f.turn !== turn) {
                    turn = f.turn;
                    graphics.settle(performance.now());
                }
                for (const s of f.sets) {
                    const key = `${f.turn}|${s.time}`;
                    if (s.still) {
                        stack.still(key, s.sheets);
                        continue;
                    }
                    // (The classroom and the camp have no still layers to come first.)
                    if (s.time === 'all')
                        stack.still(key, []);
                    if (!stack.has(key)) {
                        // What moves, without what it moves in front of: ask for all of it, and show the last picture meanwhile.
                        s.sheets.forEach(drop);
                        now.current.painter.current?.forget();
                        continue;
                    }
                    stack.live(key, s.sheets, s.slots, s.rays);
                    ready.add(key);
                }
                now.current.touch(f.touch, f.secrets);
            });
        };
        const light = (t) => {
            const painter = now.current.painter.current;
            const shot = painter?.lights ? now.current.shot(still) : null;
            const asked = shot && painter.rays(shot, t);
            if (!asked)
                return;
            lighting = true;
            void asked.then((f) => {
                lighting = false;
                for (const s of f?.sets ?? []) {
                    if (gone)
                        s.sheets.forEach(drop);
                    else
                        stack.rays(`${f.turn}|${s.time}`, s.sheets);
                }
            });
        };
        const frame = (t) => {
            raf = requestAnimationFrame(frame);
            graphics.frame(t);
            const m = now.current.look(still, t / 1000);
            if (!m)
                return;
            scale = m.camera.scale;
            if (!busy && t >= due)
                paint(t);
            if (!lighting && graphics.get().quality.rays)
                light(t);
            // The newest painting's, once it's all there; until then, whatever was showing.
            const [from, to] = [`${turn}|${m.from}`, m.to && `${turn}|${m.to}`];
            if (ready.has(from)) {
                last = to && ready.has(to) ? { from, to, k: m.k } : { from, to: null, k: 0 };
                for (const key of ready)
                    if (!key.startsWith(`${turn}|`))
                        ready.delete(key);
                stack.only((key) => key.startsWith(`${turn}|`));
            }
            if (last)
                stack.show(last, m.camera, devicePixelRatio(), graphics.get().quality);
        };
        raf = requestAnimationFrame(frame);
        return () => {
            gone = true;
            cancelAnimationFrame(raf);
            stack.clear();
        };
    }, []);
    return _jsx("div", { ref: host, role: "img", "aria-label": label, style: { overflow: 'hidden', isolation: 'isolate', ...style }, className: `${UNRECORDED} ${className}`, ...rest });
}
/** How it's doing, in a corner (?fps=1 in the address). */
export function GraphicsMeter() {
    const { level, preset, forced, meter } = useGraphics();
    const el = useRef(null);
    useEffect(() => {
        if (!meter)
            return;
        const tell = () => {
            const { fps, paint, paints } = graphics.readings;
            if (el.current)
                el.current.textContent = `${Math.round(fps)} fps · ${level === 'basic' ? level : preset}${forced ? ' (held)' : ''} · paints ${Math.round(paints)}/s, ${paint.toFixed(1)} ms`;
        };
        tell();
        const timer = setInterval(tell, 500);
        return () => clearInterval(timer);
    }, [meter, level, preset, forced]);
    if (!meter)
        return null;
    return _jsx("div", { ref: el, "aria-hidden": true, className: "pointer-events-none fixed bottom-2 left-1/2 z-50 -translate-x-1/2 rounded bg-black/70 px-2 py-1 font-mono text-[11px] text-lime-300" });
}
