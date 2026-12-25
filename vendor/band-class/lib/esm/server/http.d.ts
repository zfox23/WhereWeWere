/** Small helpers for the routes. */
import type { Request, Response } from 'express';
import type { Media } from './host';
/** Something to tell the person who asked. */
export declare class Refusal extends Error {
    readonly status: number;
    constructor(status: number, message: string);
}
/** A route: what it returns is sent as JSON (nothing: 204, unless it has answered itself). */
export declare const route: (what: string, work: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => Promise<undefined>;
export declare const bodyOf: (req: Request) => Record<string, unknown>;
export declare const param: (req: Request, name: string) => string;
/** An id of ours from the address; anything else can't exist. */
export declare function ownId(req: Request, name: string): string;
export declare const songParam: (req: Request) => string;
export declare const sizeParam: (req: Request) => 'thumb' | 'large';
/** Send bytes, or the part of them that's asked for: a browser can only move about in a song it can ask for parts of. */
export declare function sendBytes(res: Response, body: Buffer): void;
/**
 * Send a cover or a preview of somebody else's. Kept by the browser only for
 * a while: it stops being theirs to see when the invite (or link) does.
 */
export declare function sendMedia(res: Response, media: Media | null): void;
