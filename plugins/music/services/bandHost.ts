/**
 * WhereWeWere as the app Band Class runs in: what the band-class package
 * (vendor/band-class, built from its own repo) needs from accounts, plays,
 * life data, the LLM, jobs and media files. Everything Band Class itself
 * does lives in the package.
 */

import { createBand, type Band, type BandLlm } from 'band-class/server';
import type { Person } from 'band-class/core';
import type { PluginJobDefinition } from 'wwp-shared';
import { currentUserId } from '../../../server/src/auth/context';
import { pool, query } from '../../../server/src/db';
import { isUuid } from '../../../server/src/services/batching';
import { startJob } from '../../../server/src/services/jobs';
import { callLlm, finalCharBudget, getLlmSettings, type LlmSettings } from '../../../server/src/services/llmClient';
import { LLM_PROVIDERS, baseUrlFor, providerInfo } from '../../../server/src/services/llmProviders';
import { aboutSearches, allSearches, deleteSearches, hasSearches, pagesOpened } from '../../google_activity/services/searches';
import { embedTexts, getEmbeddingConfig } from '../../notes/services/embeddings';
import { getAlbumArtFile } from './albums';
import { findPreview, findSongs, forgetBandStats, monthlyFeatures, musicInCommon, pickCandidates, rangeSound, rangeStats, warmPreviews } from './bandData';
import { companyIn, lifeContext } from './bandLife';
import { getPreviewAudio } from './previews';

const BAND_DRAFT_JOB = 'music-band-draft';

export const BAND_DRAFT_JOB_DEFINITION: PluginJobDefinition = {
  jobType: BAND_DRAFT_JOB,
  handler: (ctx) => band.runDraft(currentUserId(), ctx),
};

/** Draws the Search Constellation. */
export const BAND_SKY_JOB_DEFINITION: PluginJobDefinition = {
  jobType: 'music-band-sky',
  internal: true,
  handler: (ctx) => band.runSky(currentUserId(), ctx),
};

const activeJob = async (personId: string, type: string): Promise<string | null> =>
  (await query(`SELECT id FROM jobs WHERE user_id = $1 AND type = $2 AND status IN ('pending', 'running') LIMIT 1`, [personId, type])).rows[0]?.id ?? null;

/** Long replies from a model that may think first: streamed, so that the wait isn't taken for a dead server. */
const llmFrom = (settings: LlmSettings): BandLlm => ({
  ask: (system, user, maxTokens, onCut, onUsage) => callLlm(settings, system, user, Math.min(maxTokens, Math.floor(settings.context_window / 2)), { stream: true, onCut, onUsage }),
  room: (reserve) => finalCharBudget(settings, reserve),
  // Half the context window, or what the prompt leaves of it; the model's longest reply, if that's less. A cloud model
  // whose longest reply isn't known may refuse to be asked for so much, so there Band Class goes by its own guesses.
  most: (system, user) => {
    if (providerInfo(settings.provider)?.cloud && !settings.max_output_tokens) return null;
    const left = settings.context_window - Math.ceil((system.length + user.length) / 3) - 1000;
    return Math.min(Math.floor(settings.context_window / 2), left, settings.max_output_tokens ?? Infinity);
  },
});

const hostOf = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};
/** Whether an address is one of the cloud services' own, however it was set up. */
const isCloud = (url: string): boolean => LLM_PROVIDERS.some((p) => p.cloud && hostOf(baseUrlFor(p.id, null)) === hostOf(url));

const PERSON = `id, username AS handle, COALESCE(NULLIF(btrim(display_name), ''), username) AS name`;

export const band: Band = createBand({
  userId: () => currentUserId(),
  classTable: 'music_band',
  db: {
    query: (sql, values) => query(sql, values),
    transaction: async (work) => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const out = await work({ query: (sql, values) => client.query(sql, values as any[]) });
        await client.query('COMMIT');
        return out;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
  },
  people: {
    byIds: async (ids) => (await query(`SELECT ${PERSON} FROM users WHERE id = ANY($1::uuid[]) AND disabled_at IS NULL`, [ids.filter(isUuid)])).rows as Person[],
    byHandle: async (handle) => ((await query(`SELECT ${PERSON} FROM users WHERE lower(username) = lower($1) AND disabled_at IS NULL`, [handle])).rows[0] as Person | undefined) ?? null,
  },
  music: { months: monthlyFeatures, stats: rangeStats, sound: rangeSound, pick: pickCandidates, find: findSongs, preview: findPreview, warm: warmPreviews, common: musicInCommon },
  life: lifeContext,
  company: companyIn,
  llm: async (personId) => {
    const settings = await getLlmSettings(personId, 'band_class');
    return settings && llmFrom(settings);
  },
  // Google Search history (Data › Import › Google Activity), for the Search Constellation alone.
  searches: {
    any: hasSearches,
    all: allSearches,
    about: aboutSearches,
    pages: pagesOpened,
    remove: deleteSearches,
    embedder: async (personId) => {
      const config = await getEmbeddingConfig(personId);
      return config && { name: config.model, where: hostOf(config.apiUrl), cloud: isCloud(config.apiUrl), embed: (texts) => embedTexts(config, texts) };
    },
    llm: async (personId) => {
      const settings = await getLlmSettings(personId, 'search_constellation');
      return settings && {
        ...llmFrom(settings),
        name: settings.name || settings.model,
        where: hostOf(settings.api_url),
        cloud: (providerInfo(settings.provider)?.cloud ?? false) || isCloud(settings.api_url),
      };
    },
    startSky: (personId, params) => startJob(personId, BAND_SKY_JOB_DEFINITION, params),
    activeSky: (personId) => activeJob(personId, BAND_SKY_JOB_DEFINITION.jobType),
  },
  jobs: {
    startDraft: (personId, params) => startJob(personId, BAND_DRAFT_JOB_DEFINITION, params),
    activeDraft: (personId) => activeJob(personId, BAND_DRAFT_JOB),
  },
  media: {
    art: async (ownerId, artId, size) => {
      const file = await getAlbumArtFile(ownerId, artId, size);
      return file ? { type: 'image/jpeg', file } : null;
    },
    preview: async (ownerId, songKey) => {
      const audio = await getPreviewAudio(ownerId, songKey);
      return audio && { type: audio.contentType, body: audio.body };
    },
  },
});

/** Someone's music was replaced or removed: work their class out again. */
export function forgetBand(userId: string): void {
  forgetBandStats(userId);
  band.forget(userId);
}
