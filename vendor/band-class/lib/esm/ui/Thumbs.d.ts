/**
 * Band Class — a small picture of each room, for lists of them. A room takes a
 * moment to paint and there are dozens, so they're painted off the page, one
 * at a time, those on the screen first; and each only once.
 */
export declare function RoomThumb({ kit, className }: {
    kit: string;
    className?: string;
}): import("react").JSX.Element;
