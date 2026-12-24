/**
 * Data Toys › Band Class, exported: the class as it is now, with album art
 * and each student's classroom song (one 30-second preview each, so the room
 * still sounds; the rest of a student's songs aren't carried). An
 * exported page is given back what's saved here in place of a server.
 * With it comes a camp, if they're at one (campSnapshot.ts).
 */
import { albumArtUrl, previewAudioUrl } from './media';
import { EMPTY_STATE } from '../core';
import { bandHost } from './host';
import { songOf } from './format';
import { hasUniverse } from './Universe';
import { snapshotCamp } from './campSnapshot';
import { EXPORT_BEATS_KEY, EXPORT_LEVELS_KEY, EXPORT_LOUDNESS_KEY, findBeats, loudnessOf, packGrid, packedLevelsOf } from './tempo';
/** Every album art a member's pages show (the margin's, too) or take colours from. */
export function artIdsOf(m) {
    return [...m.character.captions.map((c) => c.exhibit?.art_id ?? null), ...m.stats.top_songs.map((s) => s.art_id), ...m.stats.top_albums.map((a) => a.art_id)].filter((id) => !!id);
}
/**
 * As much of the universe as the classroom tells of (Universe.tsx): never what
 * a place really stands for, nor what a student wants, hides or is about to do.
 */
function universeForExport(view) {
    const { lore } = view.state;
    if (!lore || !hasUniverse(view))
        return null;
    const here = new Set(view.members.map((m) => m.id));
    return {
        premise: lore.premise,
        places: lore.places.map((p) => ({ real: '', guise: p.guise, about: p.about, members: p.members.filter((id) => here.has(id)) })),
        threads: lore.threads,
        members: Object.fromEntries(Object.entries(lore.members)
            .filter(([id, m]) => here.has(id) && m.role)
            .map(([id, m]) => [id, { name: '', setting: '', role: m.role, want: '', secret: '', arc: '', ties: '', essence: '', heard: '' }])),
    };
}
/**
 * The class as the exported file shows it: previews only for the songs that
 * are carried, no job to follow, and no draft errors (there's no LLM there).
 * Whoever has the file can read all of it, so nothing's in it that its pages
 * don't show: no account, no plans or hints, nobody left out of the class.
 */
export function viewForExport(view, carried) {
    // Not that there's a Search Constellation, either.
    const { constellation: _, ...shown } = view;
    return {
        ...shown,
        owner: view.owner && { id: '', handle: '', name: view.owner.name },
        detected: [],
        state: {
            ...EMPTY_STATE,
            lore: universeForExport(view),
            title: view.state.title,
            subtitle: view.state.subtitle,
            cast_only: view.state.cast_only,
            open_notes: view.state.open_notes,
            // What they call their instruments; not what the LLM is told about them.
            catalog: { instruments: Object.fromEntries(Object.entries(view.state.catalog.instruments ?? {}).flatMap(([id, o]) => (o.label ? [[id, { label: o.label }]] : []))) },
        },
        draft_job_id: null,
        members: view.members.map((m) => ({
            ...m,
            // Notes and the write-up of the data are the owner's, unless visitors may read them.
            character: { ...m.character, mix: [], draft_error: null, told: [], interview: null, ...(view.state.open_notes ? {} : { data: '' }) },
            ...(m.auto ? { auto: { highlights: m.auto.highlights, data: view.state.open_notes ? m.auto.data : '' } } : {}),
            stats: { ...m.stats, first_play: null, last_play: null, top_albums: m.stats.top_albums.map((a) => ({ ...a, album_ref: null })), top_songs: m.stats.top_songs.map((s) => ({ ...s, album_ref: null, preview: s.preview && carried.has(s.song_key) })) },
        })),
    };
}
export async function snapshotBand(ctx) {
    ctx.progress('the class');
    const view = await ctx.get(bandHost().url(''));
    const songs = [...new Set(view.members.map(songOf).filter((k) => !!k))];
    const arts = [...new Set(view.members.flatMap(artIdsOf))];
    const carried = new Set();
    await Promise.all([
        ...songs.map(async (key) => {
            if (await ctx.asset(previewAudioUrl(key)))
                carried.add(key);
        }),
        ...arts.map(async (id) => {
            // The pages' big album covers use the thumbnail too (~250px), to keep the file small.
            if (await ctx.asset(albumArtUrl(id)))
                ctx.alias(albumArtUrl(id, 'large'), albumArtUrl(id));
        }),
    ]);
    const campSongs = await snapshotCamp(ctx, view);
    // Their beats, so they bounce in time without working it out again.
    ctx.progress('finding the beats');
    const beats = {};
    const levels = {};
    const loud = {};
    for (const key of new Set([...carried, ...campSongs.keys])) {
        const grid = await findBeats(key);
        if (grid !== undefined)
            beats[key] = packGrid(grid);
        const l = packedLevelsOf(key);
        if (l)
            levels[key] = l;
        loud[key] = loudnessOf(key) ?? 0;
    }
    campSongs.done();
    ctx.extra(EXPORT_BEATS_KEY, beats);
    ctx.extra(EXPORT_LEVELS_KEY, levels);
    ctx.extra(EXPORT_LOUDNESS_KEY, loud);
    ctx.respond(bandHost().url(''), viewForExport(view, carried));
}
