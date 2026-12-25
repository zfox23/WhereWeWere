/**
 * Band Class — what's said in one's rooms, and the journal of it:
 *
 *   POST   /journal/seen                 { zone }: one's class is being looked at, by this clock
 *   GET    /journal                      ?who&where&before: a page of it, newest first
 *                                        ?shared=1: all that's shared with visitors, as they'd have it
 *   GET    /journal/now                  what's being said just now
 *   POST   /journal                      { place, zone } -> the conversation, not written yet
 *   DELETE /journal/:id
 *   GET    /visit/:person/journal        ?who&where&before: somebody else's, if they share it
 */
import type { Router } from 'express';
import type { BandHost } from './host';
import type { Journal } from './journal';
export declare function mountJournalRoutes(router: Router, host: BandHost, journal: Journal): void;
