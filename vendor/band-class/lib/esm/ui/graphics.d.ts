/**
 * Band Class — how finely the pictures are drawn, so that they keep up. By
 * itself it starts at the best the device ought to manage, watches how long
 * frames really take, and steps down when they're late (and back up, warily,
 * when there's time to spare). What a device settled on is remembered. Once
 * someone has chosen for themselves (SettingsDialog.tsx) it's kept to that.
 *
 * In the address, for this tab: ?graphics=high, medium, low or basic holds it
 * there (auto lets go), and ?fps=1 shows how it's doing (?fps=0 hides it).
 */
export type Level = 'high' | 'medium' | 'low' | 'basic';
export declare const LEVELS: readonly Level[];
export interface Quality {
    /** Moving layers by the browser's own compositor (all but basic), so looking around is as smooth as the screen. */
    layers: boolean;
    /** How often what moves of itself is painted, at most (a second). */
    paints: number;
    /** While one time of day fades into the next, paint what moves in both (the fainter of them less often: scene.ts). */
    both: boolean;
    /** Show what's close to us at the edges. */
    close: boolean;
    /** Rays of sun through the clouds and round what's in their way. */
    rays: boolean;
    /** What stands out of doors throws a shadow. */
    shadows: boolean;
}
export declare const QUALITY: Record<Level, Quality>;
/** What there is to choose from: a level, or one's own mixture. (Basic is only for browsers that can't do the rest.) */
export type Preset = 'high' | 'medium' | 'low' | 'custom';
export type Custom = Omit<Quality, 'layers'>;
/** How often things that move may be painted, a second. */
export declare const PAINTS: readonly [15, 20, 30, 45, 60];
export interface Choice {
    preset: Preset;
    /** One's own mixture, kept while a level is chosen too. */
    custom: Custom | null;
}
/** A choice as it was kept; null when it's no use. */
export declare function cleanChoice(v: unknown): Choice | null;
/**
 * Decides the level from frames' lengths. Pure: it's told the time.
 * A screen, or a phone saving its battery, can also be held to fewer frames
 * than we're after; nothing we leave out changes that. So a step down that
 * doesn't help is taken back, and the rate there is becomes the one to keep.
 */
export declare class Governor {
    level: Level;
    private readonly best;
    private readonly worst;
    private gaps;
    private last;
    private quietUntil;
    private goodSince;
    private tryUp;
    private late;
    /** Where a step down came from, and how it was there, until it's known whether it helped. */
    private trial;
    private climbed;
    constructor(level: Level, best?: Level, worst?: Level);
    /** A frame, at `t` ms. True when the level has changed. */
    frame(t: number): boolean;
    /** Something is about to take a moment (a room being painted): don't judge by it. */
    settle(t: number): void;
    private to;
}
/** What the address asks for, kept for the tab (links inside the toy don't carry it). */
export declare function askedFor(search: string): {
    level: Level | null;
    meter: boolean;
};
/** Whether layers can be had: they're painted in a worker. */
export declare function canLayer(): boolean;
/** A first guess, before anything's been timed. */
export declare function guess(cores?: number, memory?: number): Level;
export interface Readings {
    fps: number;
    /** ms to paint what moves, and how often that's done (a second). */
    paint: number;
    paints: number;
}
export interface GraphicsNow {
    /** The level it's at. (With one's own mixture, `quality` is what counts.) */
    level: Level;
    preset: Preset;
    quality: Quality;
    /** Held there by the address, for this tab. */
    forced: boolean;
    /** Held there by a choice in the settings, on this device. */
    chosen: boolean;
    /** One's own mixture, last time there was one. */
    custom: Custom | null;
    meter: boolean;
}
declare class Graphics {
    private governor;
    private listeners;
    private snapshot;
    private started;
    readings: Readings;
    /** What moves is never painted more often than this (a second), whatever the level: a wallpaper is told how often it may be. */
    most: number;
    private frames;
    private painted;
    private since;
    /** Read the address, and what this device settled on before. */
    start(): void;
    private chose;
    private byItself;
    private tell;
    /** Keep to this from now on, on this device; `custom` to change one's own mixture. */
    choose(preset: Preset, custom?: Custom): void;
    /** Let it see for itself again what the device can manage. */
    letGo(): void;
    subscribe: (f: () => void) => () => undefined;
    get: () => GraphicsNow;
    /** A frame has been shown, at `t` ms. */
    frame(t: number): void;
    /** What moves has been painted, in `ms`. */
    paint(ms: number): void;
    settle(t: number): void;
    /** Layers can't be had after all (the workers won't start, or can't make them). */
    plain(): void;
    /** For tests: as if just opened. */
    reset(): void;
}
export declare const graphics: Graphics;
export declare const useGraphics: () => GraphicsNow;
export {};
