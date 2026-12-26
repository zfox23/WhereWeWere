/**
 * Band Camp:
 *
 *   GET    /camps                        the camps one is at or invited to
 *   POST   /camps                        { name } -> { id }
 *   GET    /camps/:id                    who's there, people and characters
 *   PATCH  /camps/:id                    { name } (host)
 *   DELETE /camps/:id                    close it (host)
 *   POST   /camps/:id/people             { username } (host)
 *   DELETE /camps/:id/people/:person     leave, or send someone home (host)
 *   POST   /camps/:id/answer             { accept }: join, or turn it down
 *   PUT    /camps/:id/characters         { characters: [{ member_id, story }] }: whom one brings
 *   GET    /camps/:id/live               what happens there, as it happens (server-sent events; core/camp/live.ts)
 *   POST   /camps/:id/walk               { member_id, x, y }
 *   POST   /camps/:id/release            back to wandering
 *   GET    /camps/:id/common             ?a&b: what two characters have in common
 *   GET    /camps/:id/talks              the journal
 *   POST   /camps/:id/talks              { mine, other } -> the conversation, not written yet
 *   DELETE /camps/:id/talks/:talk
 *   GET    /camps/:id/opinions           what they make of each other, and what's missing
 *   POST   /camps/:id/opinions           ask everyone who hasn't said
 *   GET    /camps/:id/opinions/history   ?by&of: what one has made of another, newest first
 *   DELETE /camps/:id/opinions/:opinion
 *   GET    /camps/:id/art/:person/:art, /camps/:id/preview/:person?song_key
 */
import type { Router } from 'express';
import type { Camps } from './camp';
import type { BandHost } from './host';
export declare function mountCampRoutes(router: Router, host: BandHost, camps: Camps): void;
