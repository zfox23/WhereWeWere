/**
 * An animated pixel-art canvas: calls `draw(tick, still)` `fps` times a second
 * and shows the buffer scaled up with crisp pixels. `tick` counts eighths of a
 * second whatever the frame rate, so a page can paint faster (for dancing)
 * without speeding up the idling. Still (tick 0, `still` true) when the user
 * asks for reduced motion.
 */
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
export declare const PixelCanvas: import("react").ForwardRefExoticComponent<Props & import("react").RefAttributes<HTMLCanvasElement>>;
export {};
