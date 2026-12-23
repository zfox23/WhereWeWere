/**
 * Band Class — every room there is, with a picture of each, to choose a
 * student's from. It's shown where their room was (edit mode: the pencil on
 * it), by the sort of place it is, like the list of rooms in the pickers.
 */
import { type CatalogOverrides } from '../core/state';
/** `taken`: whose home each room is. `shut`: rooms that can't be chosen, and why. */
export declare function RoomPicker({ value, catalog, taken, shut, title, onPick, onClose, style }: {
    value: string | null;
    catalog: CatalogOverrides;
    taken: ReadonlyMap<string, string>;
    shut?: ReadonlyMap<string, string>;
    title: string;
    onPick: (kit: string) => void;
    onClose: () => void;
    style?: React.CSSProperties;
}): import("react").JSX.Element;
