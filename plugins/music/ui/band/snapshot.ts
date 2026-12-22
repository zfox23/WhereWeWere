/**
 * Data Toys › Band Class, exported: the class as it is now, with album art
 * and each student's classroom song (one 30-second preview each, so the room
 * still sounds; the rest of a student's songs aren't carried). See
 * PluginToy.snapshot.
 */

import type { ToySnapshotContext } from 'wwp-shared';
import { albumArtUrl, previewAudioUrl } from '../api';
import type { BandMember, BandView } from './api';
import { songOf } from './format';
import { EXPORT_BEATS_KEY, EXPORT_LEVELS_KEY, findBeats, packGrid, packedLevelsOf, type StoredGrids, type StoredLevels } from './tempo';

/** Every album art a member's pages show or take colours from. */
export function artIdsOf(m: BandMember): string[] {
  return [...m.stats.top_songs.map((s) => s.art_id), ...m.stats.top_albums.map((a) => a.art_id)].filter((id): id is string => !!id);
}

/**
 * The class as the exported file shows it: previews only for the songs that
 * are carried, no job to follow, and no draft errors (there's no LLM there).
 */
export function viewForExport(view: BandView, carried: Set<string>): BandView {
  return {
    ...view,
    state: { ...view.state, lore: null },
    draft_job_id: null,
    members: view.members.map((m) => ({
      ...m,
      character: { ...m.character, draft_error: null },
      stats: { ...m.stats, top_songs: m.stats.top_songs.map((s) => ({ ...s, preview: s.preview && carried.has(s.song_key) })) },
    })),
  };
}

export async function snapshotBand(ctx: ToySnapshotContext): Promise<void> {
  ctx.progress('the class');
  const view = await ctx.get<BandView>('/music/band');

  const songs = [...new Set(view.members.map(songOf).filter((k): k is string => !!k))];
  const arts = [...new Set(view.members.flatMap(artIdsOf))];
  const carried = new Set<string>();
  await Promise.all([
    ...songs.map(async (key) => {
      if (await ctx.asset(previewAudioUrl(key))) carried.add(key);
    }),
    ...arts.map(async (id) => {
      // The pages' big album covers use the thumbnail too (~250px), to keep the file small.
      if (await ctx.asset(albumArtUrl(id))) ctx.alias(albumArtUrl(id, 'large'), albumArtUrl(id));
    }),
  ]);

  // Their beats, so they bounce in time without working it out again.
  ctx.progress('finding the beats');
  const beats: StoredGrids = {};
  const levels: StoredLevels = {};
  for (const key of carried) {
    const grid = await findBeats(key);
    if (grid !== undefined) beats[key] = packGrid(grid);
    const l = packedLevelsOf(key);
    if (l) levels[key] = l;
  }
  ctx.extra(EXPORT_BEATS_KEY, beats);
  ctx.extra(EXPORT_LEVELS_KEY, levels);

  ctx.respond('/music/band', viewForExport(view, carried));
}
