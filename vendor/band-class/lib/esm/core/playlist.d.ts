/**
 * Band Class — a student's playlist: their most-played songs, or the ones
 * chosen for them by rerolling. Once a song's been rerolled the whole list is
 * kept as it is (`Character.playlist`), so it stays that way as plays come in.
 */
import type { BandSong } from './types';
export declare const PLAYLIST = 15;
/** How far down their most-played songs a reroll may go. */
export declare const REROLL_FROM = 50;
/** `top`: their songs, most played first. Whatever was chosen and isn't among them any more makes way for the next that is. */
export declare function songsFor(top: BandSong[], chosen: readonly string[]): BandSong[];
/** What could come in: played enough, and not on the list. */
export declare const couldPlay: (top: BandSong[], chosen: readonly string[]) => BandSong[];
