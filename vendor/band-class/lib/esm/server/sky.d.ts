/**
 * Band Class — someone's Search Constellation: what's kept of it, what its
 * page is given, and what they change. For its owner alone: nothing that
 * builds a view for anybody else (class.ts, camp.ts) may read any of this.
 */
import type { Router } from 'express';
import { type Sky, type SkyStars, type SkyView, type Star, type StarView } from '../core';
import type { BandHost, Queryable, Searches } from './host';
/** What new stars are told apart with, as it was when the sky was drawn. Vectors are packed (skyMath.ts). */
export interface Frame {
    mean: string;
    /** The middle of each topic, as in `Sky.topics`. */
    centres: string[];
    /** Of each group: its middle, and marks for how near to it a star is. */
    groups: Record<string, {
        centre: string;
        marks: number[];
    }>;
    /** Less typical than this of any topic, a star fits nowhere. */
    loose: number;
    /** The most typical text of each topic, by its hash. */
    anchors: (string | null)[];
}
export interface Placed {
    hash: string;
    topic: number;
    near: number;
    fit: number;
}
/** What a star is told apart by: the same words are the same thing, however they were typed. */
export declare const textHash: (text: string) => string;
export declare function searchesOf(host: BandHost): Searches;
export declare function loadSky(host: BandHost, personId: string, db?: Queryable, lock?: boolean): Promise<{
    sky: Sky;
    frame: Frame;
} | null>;
export declare function saveSky(personId: string, sky: Sky, frame: Frame, db: Queryable): Promise<void>;
/** Change the sky under a row lock. */
export declare function updateSky(host: BandHost, personId: string, change: (s: Sky) => void): Promise<Sky>;
export declare function savePlaces(personId: string, placed: readonly Placed[], db: Queryable): Promise<void>;
export declare function placesOf(personId: string, db: Queryable): Promise<Map<string, Placed>>;
export declare function forgetSky(personId: string, db: Queryable): Promise<void>;
/** The sky as it is, without what can be made again; null when there's none. */
export declare function skyBackup(host: BandHost, personId: string): Promise<unknown>;
export declare function skyRestore(host: BandHost, personId: string, raw: unknown, db?: Queryable): Promise<void>;
export declare const forgetStars: (personId: string) => undefined;
/** The columns the page draws from. */
export declare function columns(stars: readonly Star[], places: ReadonlyMap<string, Placed>, sky: Sky, anchors: Frame['anchors']): {
    stars: SkyStars;
    waiting: number;
};
export declare function skyView(host: BandHost, personId: string): Promise<SkyView>;
export declare function starView(host: BandHost, personId: string, id: string): Promise<StarView>;
/** Delete what a star is made of for good: every step of it and, if asked, the pages opened from it. */
export declare function deleteStar(host: BandHost, personId: string, id: string, pages: boolean): Promise<void>;
/**
 *   GET    /sky               the sky (SkyView)
 *   POST   /sky/draw          { fresh? } -> { job }: draw it, or put new stars in it; `fresh`: start over
 *   PATCH  /sky/groups/:id    { name?, colour?, hidden? } -> the group
 *   GET    /sky/stars/:id     one star (StarView)
 *   DELETE /sky/stars/:id     ?pages=1: with the pages opened from it. For good.
 */
export declare function mountSkyRoutes(router: Router, host: BandHost): void;
