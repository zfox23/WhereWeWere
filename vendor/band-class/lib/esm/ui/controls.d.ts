/** Band Class — what the panel on a room's debug page is made of. */
import { type ReactNode } from 'react';
export declare const HEADING = "text-[11px] uppercase tracking-[0.2em] text-stone-400";
export declare const PILL = "flex items-center gap-1.5 rounded-full border border-white/15 bg-black/30 px-3 py-1.5 text-xs text-stone-200 hover:border-white/30 hover:text-white disabled:opacity-40";
export declare const FIELD = "rounded border border-white/10 bg-black/40 px-2 py-1.5 text-stone-50 focus:border-amber-300/60 focus:outline-none disabled:opacity-40";
export declare function Slider({ label, value, max, min, step, show, onChange, children }: {
    label: string;
    value: number;
    min?: number;
    max?: number;
    step?: number;
    show: string;
    onChange: (v: number) => void;
    children?: ReactNode;
}): import("react").JSX.Element;
export declare function Tick({ on, label, disabled, onChange }: {
    on: boolean;
    label: string;
    disabled?: boolean;
    onChange: (v: boolean) => void;
}): import("react").JSX.Element;
export declare function Choices<T extends string | number>({ label, value, of, onPick }: {
    label: string;
    value: T;
    of: readonly {
        id: T;
        label: string;
        title?: string;
    }[];
    onPick: (v: T) => void;
}): import("react").JSX.Element;
export declare function Block({ title, children }: {
    title: string;
    children: ReactNode;
}): import("react").JSX.Element;
/** A number to type in: it's taken once it's finished with, and kept within what makes sense. */
export declare function NumberBox({ label, value, min, max, step, disabled, onChange, className }: {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    disabled?: boolean;
    onChange: (v: number) => void;
    className?: string;
}): import("react").JSX.Element;
