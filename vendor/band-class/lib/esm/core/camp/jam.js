/**
 * Band Camp — what the camp is playing at a moment. There's one song for all
 * of it (a song at each gathering was a din). Everyone there takes turns: one
 * of theirs, a breath of quiet, then one of another's. It follows the clock,
 * so everyone who is listening hears the same song at the same point in it.
 */
import { seededHash, shuffled } from '../hash';
/** How long a song is heard (previews are 30 s), and from the start of one to the start of the next (ms). */
export const SONG_MS = 28_000;
export const TURN_MS = 29_000;
const MOODS = ['bright', 'calm', 'low'];
const offsetOf = (seed) => seededHash('camp', seed) % TURN_MS;
/** The turn at time `t`, among those who have songs; null when nobody has. */
export function turnAt(seed, players, t) {
    const place = (p) => MOODS.indexOf(p.mood ?? 'calm');
    const able = players.filter((p) => p.songs.length > 0).sort((a, b) => place(a) - place(b) || (a.key < b.key ? -1 : 1));
    if (!able.length)
        return null;
    const off = offsetOf(seed);
    const n = Math.floor((t - off) / TURN_MS);
    const player = able[((n % able.length) + able.length) % able.length];
    // Their own songs in an order of their own, which changes once they've all been heard.
    const mine = Math.floor(n / able.length);
    const round = Math.floor(mine / player.songs.length);
    const order = shuffled(player.songs, (s) => s, seed ^ Math.imul(round, 31) ^ seededHash(player.key));
    return { player: player.key, song: order[((mine % order.length) + order.length) % order.length], from: n * TURN_MS + off, n };
}
