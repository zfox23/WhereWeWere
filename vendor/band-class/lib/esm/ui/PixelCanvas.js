import { jsx as _jsx } from "react/jsx-runtime";
/**
 * An animated pixel-art canvas: calls `draw(tick, still)` `fps` times a second
 * and shows the buffer scaled up with crisp pixels. `tick` counts eighths of a
 * second whatever the frame rate, so a page can paint faster (for dancing)
 * without speeding up the idling. Still (tick 0, `still` true) when the user
 * asks for reduced motion. A picture may also come later (from a worker), or
 * not at all (null: what's there stays).
 */
import { forwardRef, useEffect, useRef } from 'react';
const TICKS_PER_SECOND = 8;
export const PixelCanvas = forwardRef(function PixelCanvas({ width, height, draw, fps = 8, className, label, style, ...handlers }, outer) {
    const ref = useRef(null);
    const drawRef = useRef(draw);
    drawRef.current = draw;
    const born = useRef(null);
    useEffect(() => {
        const canvas = ref.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx)
            return;
        born.current ??= performance.now();
        const still = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const paint = () => {
            const tick = still ? 0 : Math.floor(((performance.now() - born.current) / 1000) * TICKS_PER_SECOND);
            return drawRef.current(tick, still);
        };
        const show = (px) => {
            // (One painted for a size the canvas no longer is, isn't wanted.)
            if (px && px.w === canvas.width)
                ctx.putImageData(new ImageData(px.data, px.w, px.h), 0, 0);
        };
        // As often as asked, but on a slower device never more than half the time
        // spent painting: the page stays responsive and the picture just steps.
        let timer;
        let cost = 0;
        let gone = false;
        const next = () => {
            const from = performance.now();
            const got = document.hidden ? null : paint();
            if (got instanceof Promise) {
                // Somebody else's time: straight on to the next, once it's here.
                void got.then((px) => {
                    if (gone)
                        return;
                    show(px);
                    timer = setTimeout(next, Math.max(1000 / fps - (performance.now() - from), 2));
                });
                return;
            }
            show(got);
            cost = cost * 0.8 + (performance.now() - from) * 0.2;
            timer = setTimeout(next, Math.max(1000 / fps - (performance.now() - from), cost));
        };
        next();
        return () => {
            gone = true;
            clearTimeout(timer);
        };
    }, [fps]);
    return (_jsx("canvas", { ref: (el) => {
            ref.current = el;
            if (typeof outer === 'function')
                outer(el);
            else if (outer)
                outer.current = el;
        }, width: width, height: height, role: "img", "aria-label": label, className: className, style: { imageRendering: 'pixelated', ...style }, ...handlers }));
});
