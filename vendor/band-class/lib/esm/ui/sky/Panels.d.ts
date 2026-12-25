/** Band Class — what opens beside the Search Constellation: one star, the list of groups, and how to have it drawn. */
import { type ReactNode } from 'react';
import { type SkyGroup, type SkyView, type StarView } from '../../core';
export declare function Panel({ label, onClose, children }: {
    label: string;
    onClose: () => void;
    children: ReactNode;
}): import("react").JSX.Element;
interface StarProps {
    /** Where it's looked up, when it isn't one of one's own: then it's only to be read. */
    told?: (id: string) => StarView;
    id: string;
    text: string;
    groups: readonly SkyGroup[];
    onClose: () => void;
    onOther: (id: string) => void;
    onGroup: (id: string) => void;
    onDeleted: () => void;
}
export declare function StarPanel({ told, id, text, groups, onClose, onOther, onGroup, onDeleted }: StarProps): import("react").JSX.Element;
export declare function GroupsPanel({ view, sizes, busy, onClose, onGo, onPatch, onRedraw }: {
    view: SkyView;
    sizes: ReadonlyMap<string, number>;
    busy: boolean;
    onClose: () => void;
    onGo: (id: string) => void; /** (Neither, for a sky that's only to be looked at.) */
    onPatch?: (id: string, p: Partial<SkyGroup>) => void;
    onRedraw?: () => void;
}): import("react").JSX.Element;
/** Who would read the searches: said before any of them are sent. */
export declare function Makers({ makers }: {
    makers: SkyView['makers'];
}): import("react").JSX.Element;
export declare function FirstTime({ view, busy, onDraw }: {
    view: SkyView;
    busy: boolean;
    onDraw: () => void;
}): import("react").JSX.Element;
/** What this place is, over a sky that's made up. `own`: they could have one of their own here. */
export declare function AboutDemo({ own, onClose }: {
    own: boolean;
    onClose: () => void;
}): import("react").JSX.Element;
export {};
