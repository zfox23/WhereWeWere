/**
 * Band Class — the three dots at the end of a bar, and what's under them.
 * What's in it stays there when it's shut (hidden, not taken away), so that
 * something it started, an export say, carries on.
 */
import { type ReactNode } from 'react';
/** A row of the menu. */
export declare const ROW = "flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2.5 text-left text-sm text-stone-200 hover:bg-white/10 hover:text-white disabled:opacity-50 disabled:hover:bg-transparent";
export declare function Overflow({ open, onOpen, children }: {
    open: boolean;
    onOpen: (open: boolean) => void;
    children: ReactNode;
}): import("react").JSX.Element;
