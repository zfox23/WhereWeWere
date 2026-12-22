/**
 * Band Class — making (or changing) a guest performer: a span of days (an
 * era's, or any) and the songs and artists from it that they stand for.
 */
import { type BandMember, type GuestInput } from './api';
export declare function GuestForm({ initial, members, submitLabel, onSubmit, onCancel, }: {
    initial?: GuestInput;
    members: BandMember[];
    submitLabel: string;
    onSubmit: (g: GuestInput) => Promise<void> | void;
    onCancel: () => void;
}): import("react").JSX.Element;
