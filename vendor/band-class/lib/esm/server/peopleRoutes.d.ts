/**
 * Band Class — other people:
 *
 *   GET    /people                       invites both ways, whether visitors are let in, the open link
 *   PUT    /people/sharing               { on }
 *   POST   /people/invites               { username }
 *   POST   /people/invites/:id/answer    { accept }
 *   DELETE /people/invites/:id           take back an invite given; stop visiting on one received
 *   PUT    /people/link                  { members: [id], stories, notes } -> the link
 *   DELETE /people/link
 *   GET    /visit/:person                their class, read-only
 *   GET    /visit/:person/art/:id        ?size: a cover in it
 *   GET    /visit/:person/preview        ?song_key: a song in it
 *   GET    /notes/:person                a class's guestbook (one's own, or one that can be visited)
 *   POST   /notes/:person                { member_id | null, text } -> the guestbook
 *   DELETE /notes/:person/:id            -> the guestbook
 *
 * And, for anyone at all (mountOpenRoutes, outside the host's sign-in):
 *
 *   GET    /:token                       the class a link shows
 *   GET    /:token/art/:id, /:token/preview
 */
import type { Router } from 'express';
import type { BandHost } from './host';
export declare function mountPeopleRoutes(router: Router, host: BandHost): void;
export declare function mountOpenRoutes(router: Router, host: BandHost): void;
