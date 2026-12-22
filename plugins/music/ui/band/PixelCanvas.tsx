/**
 * An animated pixel-art canvas: calls `draw(tick, still)` `fps` times a second
 * and shows the buffer scaled up with crisp pixels. `tick` counts eighths of a
 * second whatever the frame rate, so a page can paint faster (for dancing)
 * without speeding up the idling. Still (tick 0, `still` true) when the user
 * asks for reduced motion.
 */

import { forwardRef, useEffect, useRef } from 'react';

const TICKS_PER_SECOND = 8;
import type { Px } from './pixel';

interface Props {
  width: number;
  height: number;
  draw: (tick: number, still: boolean) => Px;
  fps?: number;
  className?: string;
  label: string;
  onPointerMove?: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerLeave?: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerDown?: React.PointerEventHandler<HTMLCanvasElement>;
  onClick?: React.MouseEventHandler<HTMLCanvasElement>;
  style?: React.CSSProperties;
}

export const PixelCanvas = forwardRef<HTMLCanvasElement, Props>(function PixelCanvas(
  { width, height, draw, fps = 8, className, label, style, ...handlers },
  outer,
) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const born = useRef<number | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    born.current ??= performance.now();
    const still = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const paint = () => {
      const tick = still ? 0 : Math.floor(((performance.now() - born.current!) / 1000) * TICKS_PER_SECOND);
      const px = drawRef.current(tick, still);
      ctx.putImageData(new ImageData(px.data, px.w, px.h), 0, 0);
    };
    // As often as asked, but on a slower device never more than half the time
    // spent painting: the page stays responsive and the picture just steps.
    let timer: ReturnType<typeof setTimeout>;
    let cost = 0;
    const next = () => {
      const from = performance.now();
      if (!document.hidden) paint();
      cost = cost * 0.8 + (performance.now() - from) * 0.2;
      timer = setTimeout(next, Math.max(1000 / fps - (performance.now() - from), cost));
    };
    next();
    return () => clearTimeout(timer);
  }, [fps]);

  return (
    <canvas
      ref={(el) => {
        ref.current = el;
        if (typeof outer === 'function') outer(el);
        else if (outer) outer.current = el;
      }}
      width={width}
      height={height}
      role="img"
      aria-label={label}
      className={className}
      style={{ imageRendering: 'pixelated', ...style }}
      {...handlers}
    />
  );
});
