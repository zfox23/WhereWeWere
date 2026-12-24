/**
 * Band Class — which stretch of time the sky shows: a window over a little
 * graph of all of it. It's dragged along, or by either end; a click elsewhere
 * brings it there; the arrow keys move whichever part has the focus.
 */
import { type Span } from './view';
export declare const dayName: (ms: number) => string;
interface Props {
    span: Span;
    all: Span;
    /** How many stars there are along it, bar by bar. */
    bars: number[];
    shown: number;
    playing: boolean;
    onChange: (s: Span) => void;
    onPlay: () => void;
}
export declare function TimeStrip({ span, all, bars, shown, playing, onChange, onPlay }: Props): import("react").JSX.Element;
export {};
