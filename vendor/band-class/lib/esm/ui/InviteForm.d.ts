/** Band Class — invite someone by their username. */
export declare function InviteForm({ onInvite, label }: {
    onInvite: (username: string) => Promise<unknown>;
    label?: string;
}): import("react").JSX.Element;
