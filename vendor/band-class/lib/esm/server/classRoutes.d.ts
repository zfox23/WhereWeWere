/**
 * Band Class — one's own class:
 *
 *   GET    /                      the class: members with stats and characters
 *   PATCH  /                      { title?, subtitle?, cast_only?, open_notes?, open_journal? }
 *   GET    /file                  the class as a file (core/file.ts)
 *   POST   /file                  { file, replace? } -> the class, now the file's; 409 when it would write over somebody
 *   POST   /cast                  { era? } -> the class, with a new junior
 *   PATCH  /cast/:id              { era } -> the class
 *   DELETE /cast/:id              -> the class
 *   PATCH  /intro                 { on?, lines?, puzzles?, contact? } -> the introduction (core/intro.ts), with what's said changed
 *   PUT    /segments              { segments: [{ id, start: YYYY-MM, kind }] } -> the class
 *   POST   /segments/reset        back to detected eras -> the class
 *   PATCH  /characters/:id        a student's fields (the ones sent become the user's) and note; the rooms they
 *                                 go to, and one they're kept in or sent to: { rounds: { haunts?, held? } }
 *                                 and { captions: [{ id, text }] }: those left in the margin, and their words
 *   POST   /characters/:id/reroll { song_key } -> the class, with another of their songs in its place
 *                                 { all: true } -> the class, with their whole playlist drawn again
 *   PUT    /characters/:id/interview        { id, answers: [{ pick, text }] } -> the student: answers so far
 *   POST   /characters/:id/interview/close  { id, answers, lines: [{ q, text }] } -> the student, with the lines in the margin
 *   DELETE /characters/:id/interview        -> the student, with nothing to ask
 *   POST   /draft                 { ids?, fields?, force?, onlyNew? } -> { job }: the LLM writes them
 *                                 { rooms: true, ids? }: only the rooms they go to
 *                                 { interview: true, ids: [id] }: only the questions they'd ask
 *                                 { intro: true }: only what the class would ask of whoever writes its introduction
 *   GET    /pick                  ?from&to&q: songs and artists played then, to make a guest from
 *   POST   /guests                { from, to, songs, artists } -> the class (with the new guest)
 *   PATCH  /guests/:id            { from?, to?, songs?, artists? } -> the class
 *   DELETE /guests/:id            -> the class
 *   PUT    /catalog               { catalog }: items off for the LLM, the user's labels and hints
 */
import type { Router } from 'express';
import type { BandHost } from './host';
export declare function mountClassRoutes(router: Router, host: BandHost): void;
