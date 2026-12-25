/** Band Class — the frame of its pages without a room: a heading, a way back, and what's below. */
import type { ReactNode } from 'react';
export declare const PILL = "flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white disabled:opacity-50";
export declare const INPUT = "w-full rounded border border-white/10 bg-black/30 px-2 py-1.5 text-sm text-stone-100 focus:border-amber-300/60 focus:outline-none";
export declare const MAIN_BUTTON = "flex items-center gap-1.5 rounded-full bg-[#f2c46d] px-3 py-1.5 text-xs font-semibold text-stone-900 disabled:opacity-50";
export declare function PlainPage({ title, back, wide, children }: {
    title: string;
    back?: {
        to: string;
        label: string;
    }; /** For what needs more room than text does. */
    wide?: boolean;
    children: ReactNode;
}): import("react").JSX.Element;
export declare function Block({ title, about, children }: {
    title: string;
    about?: ReactNode;
    children: ReactNode;
}): import("react").JSX.Element;
export declare function Switch({ on, onChange, label, disabled }: {
    on: boolean;
    onChange: (on: boolean) => void;
    label: string;
    disabled?: boolean;
}): import("react").JSX.Element;
