/** A confirm strip in place of the button that asked (never window.confirm). */
export declare function InlineConfirm({ message, confirmLabel, onConfirm, onCancel, }: {
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
    onCancel: () => void;
}): import("react").JSX.Element;
