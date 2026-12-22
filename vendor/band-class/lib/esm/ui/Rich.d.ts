/**
 * Band Class — a story on the page: its markup (core/markup.ts) as text, with
 * other members' names as links that show who they are, in a card over them.
 */
import type { BandMember } from './api';
/** `self`: whose page it is, so they aren't linked to themselves. */
export declare function Rich({ text, members, self, className, style }: {
    text: string;
    members: BandMember[];
    self?: string;
    className?: string;
    style?: React.CSSProperties;
}): import("react").JSX.Element;
/** The same in the middle of a line. */
export declare const RichLine: ({ text, members, self, up }: {
    text: string;
    members: BandMember[];
    self?: string;
    up?: string;
}) => import("react").JSX.Element;
