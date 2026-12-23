/**
 * Band Class — where covers and previews come from. One's own are the app's;
 * someone else's come through their classroom, a camp or a link, which is
 * noted here when their class is loaded. A song has the same key (and the
 * same sound) whoever played it, so the last class loaded says where from.
 */
import { bandHost } from './host';
const songs = new Map();
const arts = new Map();
const file = (address) => bandHost().fileUrl?.(address) ?? address;
export function previewAudioUrl(songKey) {
    const theirs = songs.get(songKey);
    return theirs ? file(theirs) : bandHost().previewUrl(songKey);
}
export function albumArtUrl(id, size = 'thumb') {
    const theirs = arts.get(id);
    return theirs ? file(`${theirs}${size === 'large' ? '?size=large' : ''}`) : bandHost().artUrl(id, size);
}
/** Note where these are to be had: `null` for one's own. */
export function noteMedia(from, list, covers = []) {
    for (const s of list) {
        if (from)
            songs.set(s.song_key, from.preview(s.song_key));
        else
            songs.delete(s.song_key);
    }
    for (const id of [...list.map((s) => s.art_id), ...covers]) {
        if (!id)
            continue;
        if (from)
            arts.set(id, from.art(id));
        else
            arts.delete(id);
    }
}
export const noteMembers = (from, members) => noteMedia(from, members.flatMap((m) => m.stats.top_songs), members.flatMap((m) => m.stats.top_albums.map((a) => a.art_id)));
/** Covers and previews under a path of the server's. */
export const mediaUnder = (at) => ({
    art: (id) => at(`/art/${encodeURIComponent(id)}`),
    preview: (key) => at(`/preview?song_key=${encodeURIComponent(key)}`),
});
