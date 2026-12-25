/**
 * Band Class — one student's page: them in their room, filling the window,
 * and over it their story (the LLM's draft, edited in place), the music and
 * numbers that made them, a margin note only the user writes, and play
 * buttons for their songs (the one their mix is on shows how far it's got,
 * and pauses it; another crossfades to that song). They're shown wherever they
 * are just now (core/rounds.ts): at home, or in another room with whoever else
 * is there, all playing along to this one's songs. On a wide screen that's a panel on the right, the
 * student standing in the room to its left; on a narrow one it's a sheet
 * that slides up from the bottom, the student kept in view above it. The
 * room starts at the time of day it is; scrolling their page
 * moves it on (and nobody anywhere), through night and day, the sun and moon crossing the sky.
 * The room is wider than the picture: the cursor, a dragging finger or a
 * tilted phone looks around it (look.ts). The wheel, or two fingers, zoom in on
 * it; then a drag moves about in it, and past its edge looks further round.
 */
import { type Character } from '../core/state';
/** A room that's nobody's home, just as it is. */
export declare const publicRoom: (kit: string) => Character;
export default function StudentPage(): import("react").JSX.Element;
