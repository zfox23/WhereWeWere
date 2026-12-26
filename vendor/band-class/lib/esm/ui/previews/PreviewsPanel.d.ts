/**
 * Band Class — the list of previews on a room's debug page, and what each of
 * them is. The one that's open is framed in the picture itself (DebugPage.tsx).
 */
import { type Previews } from './model';
interface Props {
    kit: string;
    value: Previews;
    onChange: (change: (v: Previews) => Previews) => void;
    /** The one that's open, and being framed. */
    open: string | null;
    onOpen: (id: string | null) => void;
    /** The hour it is in the picture. */
    hour: number;
    rooms: number;
    busy: {
        what: string;
        done: number;
    } | null;
    onTake: (all: boolean) => void;
    onCancel: () => void;
    notes: string[];
}
export declare function PreviewsPanel({ kit, value, onChange, open, onOpen, hour, rooms, busy, onTake, onCancel, notes }: Props): import("react").JSX.Element;
export {};
