/**
 * Band Class — links from a student's page into the rest of the app: songs,
 * artists, albums, genres and days open their own pages there. In a copy with
 * no app behind it, and in somebody else's class (whose music isn't in one's
 * own app), they're plain text.
 */
import { type ReactNode } from 'react';
/** A link to `to` in the app (plain when there's nothing of one's own there). */
export declare function AppLink({ to, children, className, title }: {
    to: string | null;
    children: ReactNode;
    className?: string;
    title?: string;
}): import("react").JSX.Element;
export declare const songTo: (songKey: string) => string | null;
export declare const artistTo: (name: string) => string | null;
export declare const genreTo: (name: string) => string | null;
export declare const dayTo: (date: string) => string | null;
/** An album's page, by its identity or its cover; null when there's neither. */
export declare const albumTo: (albumRef: string | null | undefined, artId: string | null | undefined) => string | null;
/** Artists as separate links, comma separated. */
export declare function ArtistList({ names, className }: {
    names: string[];
    className?: string;
}): import("react").JSX.Element;
