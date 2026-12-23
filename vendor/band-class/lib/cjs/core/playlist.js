"use strict";
/**
 * Band Class — a student's playlist: their most-played songs, or the ones
 * chosen for them by rerolling. Once a song's been rerolled the whole list is
 * kept as it is (`Character.playlist`), so it stays that way as plays come in.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.couldPlay = exports.REROLL_FROM = exports.PLAYLIST = void 0;
exports.songsFor = songsFor;
exports.PLAYLIST = 15;
/** How far down their most-played songs a reroll may go. */
exports.REROLL_FROM = 50;
/** `top`: their songs, most played first. Whatever was chosen and isn't among them any more makes way for the next that is. */
function songsFor(top, chosen) {
    if (!chosen.length)
        return top.slice(0, exports.PLAYLIST);
    const by = new Map(top.map((s) => [s.song_key, s]));
    const kept = chosen.map((k) => by.get(k));
    const rest = top.filter((s) => !chosen.includes(s.song_key));
    while (kept.length < Math.min(exports.PLAYLIST, top.length))
        kept.push(undefined);
    return kept.map((s) => s ?? rest.shift()).filter((s) => !!s).slice(0, exports.PLAYLIST);
}
/** What could come in: played enough, and not on the list. */
const couldPlay = (top, chosen) => {
    const on = new Set(songsFor(top, chosen).map((s) => s.song_key));
    return top.slice(0, exports.REROLL_FROM).filter((s) => !on.has(s.song_key));
};
exports.couldPlay = couldPlay;
