/** Band Class — an album's cover: its own when there is one, and until it has come (or if it never does) a default one (core/covers.ts). */
export declare function Cover({ artId, album, song, size, className }: {
    artId: string | null;
    album?: string | null; /** For one without an album: whose cover it is. */
    song?: string;
    size?: 'thumb' | 'large';
    className: string;
}): import("react").JSX.Element;
