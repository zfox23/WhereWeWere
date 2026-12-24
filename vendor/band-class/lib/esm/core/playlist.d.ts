/**
 * Band Class — a student's playlist (their mix): fifteen songs drawn from the
 * most played of their era. Once it's settled it's kept as it is
 * (`Character.mix`), so it stays that way as plays come in, until it's rerolled.
 * It's only what's heard: what's written of them goes by what was played most.
 */
import type { BandSong } from './types';
export declare const PLAYLIST = 15;
/** How far down their most-played songs a playlist may go. */
export declare const DRAW_FROM = 75;
/** How many of a playlist come from the very top (the first `PLAYLIST` songs), so an era's own songs are heard. */
export declare const FAVOURITES = 5;
/** Fewer plays than this and a song says little of an era, however far up it is. */
export declare const MIN_PLAYS = 3;
/** What a playlist is drawn from; just the most played, when too few were played enough. */
export declare function poolOf(top: readonly BandSong[]): BandSong[];
/**
 * A playlist drawn from `top` (most played first), in that order: the same
 * for the same seed. Songs known to have no preview come in only when there's
 * nothing else.
 */
export declare function drawMix(top: readonly BandSong[], seed: number): BandSong[];
/** `top`: their songs, most played first. Whatever was chosen and isn't among them any more makes way for the next that is. */
export declare function songsFor(top: BandSong[], chosen: readonly string[]): BandSong[];
/** What could come in for one of them: played enough if there's any such, and not on the list. */
export declare const couldPlay: (top: BandSong[], chosen: readonly string[]) => BandSong[];
