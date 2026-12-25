/**
 * Band Camp, exported: the camp they're at with the most characters, going on
 * by itself. Who wanders where, whose song it is and what's in the sky come
 * from the clock, so they need no server; what's said is the last few
 * conversations, over again (useCamp.ts).
 *
 * It holds what everyone at the camp sees of each other, and less: a card and
 * one song each, never a story or a margin note, and nobody's account.
 */
import { bandHost } from './host';
import { albumArtUrl, mediaUnder, noteMedia, previewAudioUrl } from './media';
/** What the camp is called in the file: its address there is <base>/camp/demo. */
export const EXPORTED_CAMP = 'demo';
/** Where an exported page finds the camp's name, when there's a camp. */
export const EXPORT_CAMP_KEY = 'music.band.camp';
/** Where whoever's looking at a class goes for Band Camp: their camps; in an exported copy the one that came with it, if any. Nowhere for someone with only a link. */
export function campFor(access) {
    const { base, exported } = bandHost();
    const copy = exported();
    if (copy)
        return copy.extra(EXPORT_CAMP_KEY) ? `${base}/camp/${EXPORTED_CAMP}` : null;
    return access === 'link' ? null : `${base}/camp`;
}
const TALKS = 3;
/** The songs a card shows. */
const SHOWN = 5;
const AT_ONCE = 6;
const e = encodeURIComponent;
const NOTHING = { keys: [], done: () => { } };
/** Saves the camp. Returns the songs that came with it, and what to call once their beats have been found. */
export async function snapshotCamp(ctx, klass, o = { others: true }) {
    const url = (path) => bandHost().url(path);
    let view;
    let talks;
    try {
        const camps = (await ctx.get(url('/camps'))).filter((c) => c.status === 'joined' && c.characters > 0);
        const camp = camps.sort((a, b) => b.characters - a.characters || Number(b.mine) - Number(a.mine))[0];
        if (!camp)
            return NOTHING;
        ctx.progress('the camp');
        [view, talks] = await Promise.all([ctx.get(url(`/camps/${e(camp.id)}`)), ctx.get(url(`/camps/${e(camp.id)}/talks`))]);
    }
    catch {
        // The class is worth having without it.
        return NOTHING;
    }
    if (!o.others) {
        // As if nobody else had come.
        const mine = new Set(view.characters.filter((c) => c.person_id === view.me).map((c) => c.key));
        if (!mine.size)
            return NOTHING;
        view = { ...view, characters: view.characters.filter((c) => mine.has(c.key)), people: view.people.filter((p) => p.id === view.me) };
        talks = talks.filter((t) => mine.has(t.a.key) && mine.has(t.b.key));
    }
    // Everyone by a number, in place of their account.
    const ids = new Map([view.me, ...view.people.map((p) => p.id).filter((id) => id !== view.me)].map((id, i) => [id, `p${i}`]));
    const keyOf = (c) => `${ids.get(c.person_id)}:${c.member_id}`;
    const keys = new Map(view.characters.map((c) => [c.key, keyOf(c)]));
    const own = view.characters.filter((c) => c.person_id === view.me);
    const others = view.characters.filter((c) => c.person_id !== view.me);
    const songs = new Set();
    const characters = await Promise.all(view.characters.map(async (c) => {
        const mine = c.person_id === view.me;
        const from = mediaUnder((path) => url(`/camps/${e(view.id)}${path.replace(/^\/(art|preview)/, `/$1/${e(c.person_id)}`)}`));
        const to = mediaUnder((path) => url(`/camps/${EXPORTED_CAMP}${path.replace(/^\/(art|preview)/, `/$1/${ids.get(c.person_id)}`)}`));
        const song = c.songs.find((s) => s.preview);
        const has = !!song && (await (mine ? ctx.asset(previewAudioUrl(song.song_key)) : ctx.asset(from.preview(song.song_key), to.preview(song.song_key))));
        if (has) {
            songs.add(song.song_key);
            // (So that its beat can be found: it's fetched from there.)
            if (!mine)
                noteMedia(from, [{ song_key: song.song_key, art_id: null }]);
        }
        const shown = c.songs.filter((s, i) => i < SHOWN || (has && s === song));
        const arts = [...new Set([c.art_id, ...shown.map((s) => s.art_id)].filter((a) => !!a))];
        await Promise.all(arts.map((a) => (mine ? ctx.asset(albumArtUrl(a)) : ctx.asset(from.art(a), to.art(a)))));
        const { name, title, instrument, look, mood, art_id } = c;
        return {
            key: keyOf(c), person_id: ids.get(c.person_id), member_id: c.member_id, from: c.from, to: c.to, name, title, instrument, look, mood, art_id,
            songs: shown.map((s) => ({ song_key: s.song_key, title: s.title, artists: s.artists, album: s.album, art_id: s.art_id, preview: has && s === song })),
            can_open: mine && klass.members.some((m) => m.id === c.member_id),
        };
    }));
    // What each of theirs has in common with each of the others'.
    const pairs = own.flatMap((a) => others.map((b) => [a, b]));
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
        for (let p = pairs.pop(); p; p = pairs.pop()) {
            const [a, b] = p;
            const at = (id, x, y) => url(`/camps/${e(id)}/common?${new URLSearchParams({ a: x, b: y })}`);
            try {
                ctx.respond(at(EXPORTED_CAMP, keyOf(a), keyOf(b)), await ctx.get(at(view.id, a.key, b.key)));
            }
            catch {
                /* their card does without */
            }
        }
    }));
    const said = talks.filter((t) => t.status === 'done' && keys.has(t.a.key) && keys.has(t.b.key)).slice(0, TALKS);
    const about = new Set(view.characters.map((c) => c.person_id));
    ctx.respond(url(`/camps/${EXPORTED_CAMP}`), {
        id: EXPORTED_CAMP, name: view.name, seed: view.seed, mine: false, me: 'p0', characters, can_talk: false, now: 0,
        people: view.people.filter((p) => about.has(p.id) || p.id === view.me).map((p) => ({ id: ids.get(p.id), handle: '', name: p.name, status: p.status, host: p.host })),
    });
    ctx.respond(url(`/camps/${EXPORTED_CAMP}/talks`), said.map((t, i) => ({
        id: `t${i}`, a: { key: keys.get(t.a.key), name: t.a.name }, b: { key: keys.get(t.b.key), name: t.b.name },
        status: 'done', lines: t.lines, alone: t.alone, spot: t.spot, at: t.at, told_at: null, removable: false,
    })));
    ctx.extra(EXPORT_CAMP_KEY, view.name);
    return { keys: [...songs], done: () => noteMedia(null, others.flatMap((c) => c.songs)) };
}
