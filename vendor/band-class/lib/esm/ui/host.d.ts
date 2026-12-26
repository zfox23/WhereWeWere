/**
 * What Band Class's pages need from the app they're in. The app calls
 * `configureBand` once, before showing any of them (WhereWeWere:
 * plugins/music/ui/bandHost.tsx).
 */
import type { ComponentType, CSSProperties, ReactNode } from 'react';
export interface ShellProps {
    className?: string;
    style?: CSSProperties;
    /** For the end of an exported page. */
    credit?: ReactNode;
    /** No app around it: a page anyone can open. */
    bare?: boolean;
    children: ReactNode;
}
export interface JobStatus {
    id: string;
    status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
    progress?: {
        message?: string;
        done?: number;
        total?: number;
        failed?: number;
        interview?: string;
    } | null;
    error?: string | null;
}
/** Pages of the app a student's music and days have, if it has them. */
export interface AppLinks {
    song: (songKey: string) => string;
    artist: (name: string) => string;
    genre: (name: string) => string;
    album: (albumRef: string | null | undefined, artId: string | null | undefined) => string | null;
    day: (date: string) => string;
    /** Everything that happened between two days, and what opening it is called. */
    span: {
        to: (from: string, to: string) => string;
        label: string;
    };
}
export interface BandUiHost {
    /** Where the pages live in the app, e.g. "/toys/band". */
    base: string;
    /** The page that shows a class to anyone with its link. */
    openPage: (token: string) => string;
    /** The address of a path on the server's band router, and on its open one. */
    url: (path: string) => string;
    openUrl: (path: string) => string;
    /** Ask the server for JSON: `address` is one of the above. Throws an Error with something to show. */
    request: <T>(address: string, init?: {
        method?: string;
        body?: string;
    }) => Promise<T>;
    /** One's own covers and song previews. */
    artUrl: (id: string, size?: 'thumb' | 'large') => string;
    previewUrl: (songKey: string) => string;
    /**
     * Where a picture or a sound at one of `url`'s addresses is really to be had:
     * in an exported copy, inside the file. (artUrl and previewUrl see to it themselves.)
     */
    fileUrl?: (address: string) => string;
    job: (id: string) => Promise<JobStatus>;
    cancelJob: (id: string) => Promise<unknown>;
    /** The frame round a page. It sets --toy-top to the height of whatever is above it. */
    Shell: ComponentType<ShellProps>;
    /** Saves the class as a file, if the app can. */
    /** (`onBusy`: what it's doing, while it's at it.) */
    ExportButton?: ComponentType<{
        className?: string;
        onBusy?: (what: string | null) => void;
    }>;
    usePageTitle: (title: string) => void;
    /**
     * For saving a room as a wallpaper (wallpaper/export.ts), if the app can:
     * the code it runs on (wallpaper/index.tsx, all in one script), and a way
     * to give someone files, in a ZIP of this name.
     */
    wallpaper?: {
        code: () => Promise<Uint8Array<ArrayBuffer>>;
        save: (files: {
            path: string;
            bytes: Uint8Array<ArrayBuffer>;
        }[], name: string) => void;
    };
    links: AppLinks | null;
    /** Small print over the class's name, e.g. "Data Toys · Band Class". */
    eyebrow: string;
    /** Where to set up the LLM, and bring in music (and searches, if the app can have those). */
    setUp: {
        llm: string;
        music: string;
        musicLabel: string;
        embeddings?: string;
        searches?: string;
    };
    /** For whoever came by a link: how to get in. */
    signIn: {
        to: string;
        label: string;
    };
    /**
     * Set in an exported copy: a page on its own, with what it was saved with.
     * `workers`: its scripts are files beside it, so workers can be started from
     * them (a page that's all one file has none).
     */
    exported: () => {
        extra: (key: string) => unknown;
        workers?: boolean;
    } | null;
}
export declare function configureBand(host: BandUiHost): void;
export declare function bandHost(): BandUiHost;
/** An exported copy: a page on its own, for reading. (False before there's a host.) */
export declare const isExported: () => boolean;
/** Whether there are workers to be had here. */
export declare const hasWorkers: () => boolean;
