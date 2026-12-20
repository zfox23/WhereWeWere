/**
 * An animated pixel-art canvas: calls `draw(tick)` a few times a second and
 * shows the buffer scaled up with crisp pixels. Still when the user asks for
 * reduced motion.
 */

import { forwardRef, useEffect, useRef } from 'react';
import type { Px } from './pixel';

interface Props {
  width: number;
  height: number;
  draw: (tick: number) => Px;
  fps?: number;
  className?: string;
  label: string;
  onPointerMove?: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerLeave?: React.PointerEventHandler<HTMLCanvasElement>;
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

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let tick = 0;
    const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const paint = () => {
      const px = drawRef.current(still ? 0 : tick++);
      ctx.putImageData(new ImageData(px.data, px.w, px.h), 0, 0);
    };
    paint();
    const timer = setInterval(paint, 1000 / fps);
    return () => clearInterval(timer);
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
