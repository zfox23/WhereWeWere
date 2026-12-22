/**
 * Band Class — where covers and previews come from. One's own are the app's;
 * someone else's come through their classroom, a camp or a link, which is
 * noted here when their class is loaded. A song has the same key (and the
 * same sound) whoever played it, so the last class loaded says where from.
 */
import type { BandMember, BandSong } from '../core';
export declare const previewAudioUrl: (songKey: string) => string;
export declare function albumArtUrl(id: string, size?: 'thumb' | 'large'): string;
type Songs = Pick<BandSong, 'song_key' | 'art_id'>[];
/** Note where these are to be had: `null` for one's own. */
export declare function noteMedia(from: {
    art: (id: string) => string;
    preview: (songKey: string) => string;
} | null, list: Songs, covers?: (string | null)[]): void;
export declare const noteMembers: (from: Parameters<typeof noteMedia>[0], members: BandMember[]) => void;
/** Covers and previews under a path of the server's. */
export declare const mediaUnder: (at: (path: string) => string) => {
    art: (id: string) => string;
    preview: (key: string) => string;
};
export {};
