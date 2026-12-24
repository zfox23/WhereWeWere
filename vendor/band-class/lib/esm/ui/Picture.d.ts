/**
 * Band Class — a moving picture, by whichever way suits the device
 * (graphics.ts): in layers the browser slides about itself, as often as the
 * screen refreshes, with what moves in them painted by a worker as often as it
 * manages; or, at the plainest, one canvas painted whole.
 */
import type { Painter } from './painter';
import { type Camera } from './stack';
import type { Shot } from './scene';
import type { Touchable } from './art/stage';
export interface Moment {
    camera: Camera;
    /** The groups this moment is made of: one, or one fading into another. */
    from: string;
    to: string | null;
    k: number;
}
/** What a page says about its picture. */
export interface Scenes {
    painter: {
        readonly current: Painter | null;
    };
    /** Each time the screen refreshes: where we're looking, and at what (null: nothing to show yet). `t`: seconds. */
    look: (still: boolean, t: number) => Moment | null;
    /** What to paint next, as things are now. */
    shot: (still: boolean) => Shot | null;
    /** What can be touched, as last painted; and what's hidden in a room. */
    touch: (z: Touchable[], secrets?: (readonly string[])[]) => void;
}
interface Props {
    /** The whole picture's size, in art px. */
    width: number;
    height: number;
    scenes: Scenes;
    label: string;
    className?: string;
    style?: React.CSSProperties;
    onPointerMove?: React.PointerEventHandler<HTMLElement>;
    onPointerLeave?: React.PointerEventHandler<HTMLElement>;
    onPointerDown?: React.PointerEventHandler<HTMLElement>;
    onPointerUp?: React.PointerEventHandler<HTMLElement>;
    onPointerCancel?: React.PointerEventHandler<HTMLElement>;
    onClick?: React.MouseEventHandler<HTMLElement>;
}
export declare function Picture({ scenes, ...props }: Props): import("react").JSX.Element;
/** How it's doing, in a corner (?fps=1 in the address). */
export declare function GraphicsMeter(): import("react").JSX.Element | null;
export {};
