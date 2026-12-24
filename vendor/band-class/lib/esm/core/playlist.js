/**
 * Band Class — a student's playlist (their mix): fifteen songs drawn from the
 * most played of their era. Once it's settled it's kept as it is
 * (`Character.mix`), so it stays that way as plays come in, until it's rerolled.
 * It's only what's heard: what's written of them goes by what was played most.
 */
import { shuffled } from './hash';
export const PLAYLIST = 15;
/** How far down their most-played songs a playlist may go. */
export const DRAW_FROM = 75;
/** How many of a playlist come from the very top (the first `PLAYLIST` songs), so an era's own songs are heard. */
export const FAVOURITES = 5;
/** Fewer plays than this and a song says little of an era, however far up it is. */
export const MIN_PLAYS = 3;
/** What a playlist is drawn from; just the most played, when too few were played enough. */
export function poolOf(top) {
    const pool = top.slice(0, DRAW_FROM).filter((s) => s.plays >= MIN_PLAYS);
    return pool.length >= PLAYLIST ? pool : top.slice(0, PLAYLIST);
}
/**
 * A playlist drawn from `top` (most played first), in that order: the same
 * for the same seed. Songs known to have no preview come in only when there's
 * nothing else.
 */
export function drawMix(top, seed) {
    const pool = poolOf(top);
    const silent = (s) => s.looked_up && !s.preview;
    const all = shuffled(pool, (s) => s.song_key, seed);
    const heard = all.filter((s) => !silent(s));
    const best = new Set(pool.slice(0, PLAYLIST));
    const picked = new Set(heard.filter((s) => best.has(s)).slice(0, FAVOURITES));
    // The rest from further down; then, when that runs out, from anywhere.
    for (const s of [...heard.filter((x) => !best.has(x)), ...heard, ...all])
        if (picked.size < PLAYLIST)
            picked.add(s);
    return pool.filter((s) => picked.has(s));
}
/** `top`: their songs, most played first. Whatever was chosen and isn't among them any more makes way for the next that is. */
export function songsFor(top, chosen) {
    if (!chosen.length)
        return top.slice(0, PLAYLIST);
    const by = new Map(top.map((s) => [s.song_key, s]));
    const kept = chosen.map((k) => by.get(k));
    const rest = top.filter((s) => !chosen.includes(s.song_key));
    while (kept.length < Math.min(PLAYLIST, top.length))
        kept.push(undefined);
    return kept.map((s) => s ?? rest.shift()).filter((s) => !!s).slice(0, PLAYLIST);
}
/** What could come in for one of them: played enough if there's any such, and not on the list. */
export const couldPlay = (top, chosen) => {
    const on = new Set(songsFor(top, chosen).map((s) => s.song_key));
    const off = (from) => from.filter((s) => !on.has(s.song_key));
    const could = off(poolOf(top));
    return could.length ? could : off(top.slice(0, DRAW_FROM));
};
