"use strict";
/**
 * Band Class — a student's playlist (their mix): fifteen songs drawn from the
 * most played of their era. Once it's settled it's kept as it is
 * (`Character.mix`), so it stays that way as plays come in, until it's rerolled.
 * It's only what's heard: what's written of them goes by what was played most.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.couldPlay = exports.MIN_PLAYS = exports.FAVOURITES = exports.DRAW_FROM = exports.PLAYLIST = void 0;
exports.poolOf = poolOf;
exports.drawMix = drawMix;
exports.songsFor = songsFor;
const hash_1 = require("./hash");
exports.PLAYLIST = 15;
/** How far down their most-played songs a playlist may go. */
exports.DRAW_FROM = 75;
/** How many of a playlist come from the very top (the first `PLAYLIST` songs), so an era's own songs are heard. */
exports.FAVOURITES = 5;
/** Fewer plays than this and a song says little of an era, however far up it is. */
exports.MIN_PLAYS = 3;
/** What a playlist is drawn from; just the most played, when too few were played enough. */
function poolOf(top) {
    const pool = top.slice(0, exports.DRAW_FROM).filter((s) => s.plays >= exports.MIN_PLAYS);
    return pool.length >= exports.PLAYLIST ? pool : top.slice(0, exports.PLAYLIST);
}
/**
 * A playlist drawn from `top` (most played first), in that order: the same
 * for the same seed. Songs known to have no preview come in only when there's
 * nothing else.
 */
function drawMix(top, seed) {
    const pool = poolOf(top);
    const silent = (s) => s.looked_up && !s.preview;
    const all = (0, hash_1.shuffled)(pool, (s) => s.song_key, seed);
    const heard = all.filter((s) => !silent(s));
    const best = new Set(pool.slice(0, exports.PLAYLIST));
    const picked = new Set(heard.filter((s) => best.has(s)).slice(0, exports.FAVOURITES));
    // The rest from further down; then, when that runs out, from anywhere.
    for (const s of [...heard.filter((x) => !best.has(x)), ...heard, ...all])
        if (picked.size < exports.PLAYLIST)
            picked.add(s);
    return pool.filter((s) => picked.has(s));
}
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
/** What could come in for one of them: played enough if there's any such, and not on the list. */
const couldPlay = (top, chosen) => {
    const on = new Set(songsFor(top, chosen).map((s) => s.song_key));
    const off = (from) => from.filter((s) => !on.has(s.song_key));
    const could = off(poolOf(top));
    return could.length ? could : off(top.slice(0, exports.DRAW_FROM));
};
exports.couldPlay = couldPlay;
