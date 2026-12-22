/**
 * Band Class — one's own class:
 *
 *   GET    /                      the class: members with stats and characters
 *   PATCH  /                      { title?, subtitle? }
 *   PUT    /segments              { segments: [{ id, start: YYYY-MM, kind }] } -> the class
 *   POST   /segments/reset        back to detected eras -> the class
 *   PATCH  /characters/:id        a student's fields (the ones sent become the user's) and note
 *   POST   /draft                 { ids?, fields?, force?, onlyNew? } -> { job }: the LLM writes them
 *   GET    /pick                  ?from&to&q: songs and artists played then, to make a guest from
 *   POST   /guests                { from, to, songs, artists } -> the class (with the new guest)
 *   PATCH  /guests/:id            { from?, to?, songs?, artists? } -> the class
 *   DELETE /guests/:id            -> the class
 *   PUT    /catalog               { catalog }: items off for the LLM, the user's labels and hints
 */
import type { Router } from 'express';
import type { BandHost } from './host';
export declare function mountClassRoutes(router: Router, host: BandHost): void;
