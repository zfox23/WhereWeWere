/**
 * Band Class — settings, for this device: how finely the pictures are drawn
 * (graphics.ts). Until someone chooses, it's what suits the device; what they
 * choose is kept to, and shows behind the dialog straight away. And the way
 * to the debug pages (DebugPage.tsx).
 */
/** `debug`: with the way to the debug pages, for whoever may go there. */
export declare function SettingsDialog({ debug, onClose }: {
    debug?: boolean;
    onClose: () => void;
}): import("react").ReactPortal;
