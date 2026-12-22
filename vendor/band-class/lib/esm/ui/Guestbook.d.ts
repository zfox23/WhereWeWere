/**
 * Band Class — the guestbook: short notes visitors leave on a student's page
 * or the chalkboard. The class's owner can take any of them down; a visitor,
 * their own.
 */
import { type BandView, type GuestNote } from '../core';
import type { ClassSource } from './useBand';
export interface Book {
    /** There's a guestbook here (not in an exported copy, nor through a link). */
    open: boolean;
    /** The one looking is the class's owner. */
    own: boolean;
    /** Newest first. */
    notes: GuestNote[];
    leave: (text: string, memberId: string | null) => Promise<void>;
    remove: (id: string) => Promise<void>;
}
export declare function useGuestbook(view: BandView | null, source: ClassSource): Book;
export declare function Guestbook({ book, memberId, title, placeholder }: {
    book: Book;
    memberId: string | null;
    title: string;
    placeholder: string;
}): import("react").JSX.Element | null;
