/**
 * Band Class — readying the writer of a class's introduction (core/intro.ts):
 * the LLM decides who in the class asks the owner about each moment, what
 * each student has found in their box that would puzzle them, and how they
 * ask about it. It writes questions, and only questions: every word a
 * newcomer reads is the owner's.
 *
 * The things are worked out from the record (interview.ts), so real names are
 * in them. Nobody but the owner sees them.
 */
import { type Character, type Intro } from '../core';
import type { Evidence } from './interview';
export interface Asker {
    id: string;
    character: Character;
    /** What they might have found. */
    box: Evidence[];
}
/** Things each may choose from, and how many students are asked for at once. */
export declare const BOX = 8;
export declare const AT_ONCE = 8;
export declare const INTRO_SYSTEM = "A real person has a \"band class\": students in an imaginary school band, each secretly made from one era of that person's life. The person is about to write a short introduction to the class for visitors, and you help by having the students ask them for it. You write ONLY THE QUESTIONS. The person writes every word the visitors will read.\n\nWhat the students know: each was given a cardboard box of a stranger's things. The stranger is the person you're writing to. They don't know why they have the box, or why the things in it feel familiar. They never find out.\n\nFOR EACH STUDENT, choose from their box, by number, the one thing most likely to have a feeling or a story behind it: something the person would smile, wince or go quiet at. Prefer places, trips, habits, people and lines they wrote over songs, unless the song says more. Then write \"ask\": what that student says to the person as they hold it up, wanting help with what to tell a visitor about it.\n- 1 or 2 short sentences, under 180 characters, in that student's own voice.\n- It ends in ONE question that is easy to understand and easy to answer: what they'd feel holding it, what puzzles them about it, or why they can't put it down.\n- Say plainly what it is they're holding. No riddles.\n- Never guess at the answer, and never say what it meant.\n\nFOR EACH MOMENT you're given, choose which student should be the one to ask about it (their number: whoever would care most), and write their \"ask\", under 220 characters, keeping what the moment is for. The guide's moments are asked by the guide.\n\nRULES\n- Use only what you're given. No other facts, numbers or names.\n- Nothing about illness, death, therapy, breakups, money or looks. A thing marked [a stretch of time] was a heavy month: leave it.\n- Warm, plain and a little funny. Never mock.\n\nReply with ONE JSON object and nothing else:\n{ \"students\": [{ \"s\": <student's number>, \"n\": <number in their box>, \"ask\": \"...\" }], \"moments\": [{ \"id\": \"...\", \"s\": <student's number>, \"ask\": \"...\" }] }";
export declare function introMessage(askers: Asker[], first: number, moments: {
    guide: string;
} | null): string;
/** The questions in a reply: whatever's about nobody, or about nothing in their box, is left out. */
export declare function introAsksFrom(raw: unknown, askers: Asker[], first: number, guide: string | null): Intro['asks'];
