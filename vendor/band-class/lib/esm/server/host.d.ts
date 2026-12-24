/**
 * What Band Class needs from the app it runs in. The app implements this
 * once (WhereWeWere: plugins/music/services/bandHost.ts) and mounts the
 * routers; nothing here knows how the app stores its music, people or life.
 *
 * Person ids are the app's own, and opaque: strings that Postgres can
 * compare with the app's id column.
 */
import type { Request } from 'express';
import type { BandSong, BandStats, MonthFeatures, MusicInCommon, PastSearch, Person, PickCandidates } from '../core';
import type { LifeContext, LifeRange } from './facts';
import type { Company } from './interview';
/** A span to describe: days [from, to) in each play's own zone, optionally only some songs or artists. */
export interface StatsRange {
    id: string;
    from: string;
    /** Exclusive. */
    to: string;
    songs?: string[];
    artists?: string[];
}
/** A span's music, further down than its statistics go: what the universe is made from. */
export interface Sound {
    /** First artists, the most played first (15 or so). */
    artists: {
        name: string;
        plays: number;
    }[];
    /** The most played first (8 or so: they overlap, and further down they say little). */
    genres: {
        name: string;
        plays: number;
    }[];
}
export interface Queryable {
    query: (sql: string, values?: unknown[]) => Promise<{
        rows: any[];
        rowCount?: number | null;
    }>;
}
export interface Db extends Queryable {
    /** Run `work` in one transaction. */
    transaction: <T>(work: (db: Queryable) => Promise<T>) => Promise<T>;
}
/** A language model someone has set up. */
export interface BandLlm {
    /**
     * The reply. `maxTokens` has to hold the model's thinking too, if it thinks.
     * `onCut` is called when the reply (or the thinking) ran into it, and
     * `onUsage` with what each request took, thinking included, if the app knows.
     */
    ask: (system: string, user: string, maxTokens: number, onCut?: () => void, onUsage?: (u: {
        input: number;
        output: number;
    }) => void) => Promise<string>;
    /**
     * The most tokens a reply to this may take, thinking included, by how the
     * model is set up. Only what's used costs time, and a reply that's cut off
     * is thrown away, so that's what is asked for when it's known.
     */
    most?: (system: string, user: string) => number | null;
    /** How many characters of input fit, keeping `reserveTokens` back. */
    room: (reserveTokens: number) => number;
}
/** A long piece of work the app runs in the background. */
export interface JobContext {
    params: Record<string, unknown>;
    isCancelled: () => boolean;
    updateProgress: (p: {
        phase: string;
        message: string;
        done?: number;
        total?: number;
        failed?: number; /** Whose interview is being written. */
        interview?: string;
    }) => Promise<void>;
}
/** A picture or a sound to send: bytes, or a file on disk. */
export type Media = {
    type: string;
} & ({
    body: Buffer;
} | {
    file: string;
});
/** What turns texts into numbers that are close when the texts mean much the same. */
export interface Embedder {
    /** The model: vectors of different ones can't be compared. */
    name: string;
    where: string;
    /** Somebody else's servers. */
    cloud: boolean;
    embed: (texts: string[]) => Promise<number[][]>;
}
/** What someone has searched for, for their Search Constellation (core/sky.ts): never used for anything else. */
export interface Searches {
    /** Whether there are any: without, there's no such place. */
    any: (personId: string) => Promise<boolean>;
    /** All of them, oldest first. */
    all: (personId: string) => Promise<PastSearch[]>;
    /** When and where these were (in any order; none for one that's gone), and places shown with them. */
    about: (personId: string, ids: string[]) => Promise<{
        id: string;
        day: string;
        time: string;
        places: string[];
    }[]>;
    /** Pages opened from `from` until before `to` (ms), in order. */
    pages: (personId: string, from: number, to: number) => Promise<{
        id: string;
        title: string | null;
        url: string | null;
        at: number;
        ad: boolean;
    }[]>;
    /** Delete searches and pages for good: bringing the same history in again mustn't bring them back. */
    remove: (personId: string, ids: string[]) => Promise<void>;
    embedder: (personId: string) => Promise<Embedder | null>;
    /** The model that may read them, which needn't be the one that writes the class. */
    llm: (personId: string) => Promise<(BandLlm & {
        name: string;
        where: string;
        cloud: boolean;
    }) | null>;
    /** Queue the job that draws the sky (see runSky). */
    startSky: (personId: string, params: Record<string, unknown>) => Promise<{
        job: {
            id: string;
        };
    } | {
        conflict: string | null;
    }>;
    activeSky: (personId: string) => Promise<string | null>;
}
export interface BandHost {
    /** Who is asking (the app has already signed them in). */
    userId: (req: Request) => string;
    db: Db;
    /** The table one's class is kept in, when it isn't `band_classes`. */
    classTable?: string;
    people: {
        /** Active accounts among these ids. */
        byIds: (ids: string[]) => Promise<Person[]>;
        /** The active account with exactly this handle. */
        byHandle: (handle: string) => Promise<Person | null>;
    };
    music: {
        /** What each month sounded like, in order. */
        months: (personId: string) => Promise<MonthFeatures[]>;
        /** (With up to 75 top songs each, the most played first: a playlist is made from them.) */
        stats: (personId: string, ranges: StatsRange[]) => Promise<Map<string, BandStats>>;
        /** More of each span's artists and genres, for the universe. Without it, the statistics' own do. */
        sound?: (personId: string, ranges: StatsRange[]) => Promise<Map<string, Sound>>;
        pick: (personId: string, from: string, to: string, q: string) => Promise<PickCandidates>;
        /** Songs by title and artist, as they'd be in the statistics (null for one it can't place), in the same order. */
        find?: (personId: string, songs: {
            title: string;
            artist: string;
        }[]) => Promise<(BandSong | null)[]>;
        /** Look for a song's preview now: whether there is one, or null when that can't be found out just now. */
        preview?: (personId: string, song: BandSong) => Promise<boolean | null>;
        /** Look up what the songs still lack (previews, art), in the background. */
        warm?: (personId: string, stats: Iterable<BandStats>) => void;
        /** Music both played, each within a span. */
        common: (a: {
            personId: string;
            range: StatsRange;
        }, b: {
            personId: string;
            range: StatsRange;
        }) => Promise<MusicInCommon>;
    };
    /** What went on in a span, for the stories; compared with the span before. */
    life: (personId: string, span: LifeRange, before: LifeRange | null) => Promise<LifeContext>;
    /** Who they were with in a span, most often first: only for asking the person themselves about it. */
    company?: (personId: string, span: LifeRange) => Promise<Company[]>;
    llm: (personId: string) => Promise<BandLlm | null>;
    jobs: {
        /** Queue the drafting job (see runDraft) for someone. */
        startDraft: (personId: string, params: Record<string, unknown>) => Promise<{
            job: {
                id: string;
            };
        } | {
            conflict: string | null;
        }>;
        /** The drafting job they have running, if any. */
        activeDraft: (personId: string) => Promise<string | null>;
    };
    /** If the app has people's search history. */
    searches?: Searches;
    media: {
        art: (ownerId: string, artId: string, size: 'thumb' | 'large') => Promise<Media | null>;
        preview: (ownerId: string, songKey: string) => Promise<Media | null>;
    };
}
