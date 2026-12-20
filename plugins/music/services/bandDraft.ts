/**
 * Band Class — the local LLM drafts each student: a name and title, an
 * instrument, a look, a room (a scene kit and its modifiers, from the
 * catalog), moods, and the four parts of their story. It reads the era's
 * music and what else was going on (places, moods, notes, calendar — never
 * who was there) and the user's margin note, which only the user writes.
 *
 * Runs as the `music-band-draft` job. A field the user edited is theirs: a
 * redraft leaves it alone unless they ask for that field (`force`).
 */

import type { PluginJobContext } from 'wwp-shared';
import { currentUserId } from '../../../server/src/auth/context';
import { callLlm, getLlmSettings, type LlmSettings } from '../../../server/src/services/llmClient';
import { extractJson } from '../../../server/src/services/future/parse';
import { MODIFIER_GROUPS, STORY_SECTIONS, type CatalogKind } from '../band/catalog';
import {
  CHARACTER_FIELDS,
  characterOf,
  effectiveItems,
  sanitizeCharacter,
  type BandState,
  type CatalogOverrides,
  type Character,
  type CharacterField,
} from '../band/state';
import type { BandStats } from '../band/types';
import { lifeContext, loadBandState, rangeStats, updateBandState, type LifeContext } from './bandData';
import { memberSpans, type MemberSpan } from './bandView';

export interface DraftParams {
  /** Members to draft; all students (and interludes, guests) when absent. */
  ids?: string[];
  /** Fields to draft; all when absent. */
  fields?: CharacterField[];
  /** Overwrite the user's own edits of these fields. */
  force?: boolean;
  /** Only members never drafted. */
  onlyNew?: boolean;
}

export function parseDraftParams(raw: Record<string, unknown>): DraftParams {
  const ids = Array.isArray(raw.ids) ? raw.ids.filter((x): x is string => typeof x === 'string').slice(0, 200) : undefined;
  const fields = Array.isArray(raw.fields) ? CHARACTER_FIELDS.filter((f) => (raw.fields as unknown[]).includes(f)) : undefined;
  return {
    ...(ids ? { ids } : {}),
    ...(fields && fields.length ? { fields } : {}),
    force: raw.force === true,
    onlyNew: raw.onlyNew === true,
  };
}

const fmtMonth = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function catalogText(state: BandState): string {
  const list = (kind: CatalogKind) =>
    effectiveItems(kind, state.catalog)
      .filter((i) => !i.off)
      .map((i) => `  ${i.id}: ${i.label}${i.hint ? ` (${i.hint})` : ''}`)
      .join('\n');
  const mods = MODIFIER_GROUPS.map((g) => {
    const on = effectiveItems('modifiers', state.catalog).filter((i) => !i.off && g.items.some((x) => x.id === i.id));
    return `  ${g.label} (pick ${g.max === 1 ? 'one' : `up to ${g.max}`}): ${on.map((i) => `${i.id}${i.hint ? ` (${i.hint})` : ''}`).join(', ')}`;
  }).join('\n');
  return [
    `Rooms ("scene.kit"):\n${list('kits')}`,
    `Room modifiers ("scene.modifiers", ids from these groups):\n${mods}`,
    `Instruments:\n${list('instruments')}`,
    `Outfits ("look.outfit"):\n${list('outfits')}`,
    `Hair ("look.hair"): ${effectiveItems('hair', state.catalog).filter((i) => !i.off).map((i) => i.id).join(', ')}`,
    `Hair colours ("look.hairColor"): ${effectiveItems('hairColors', state.catalog).filter((i) => !i.off).map((i) => i.id).join(', ')}`,
    `Accessories ("look.accessory"):\n${list('accessories')}`,
  ].join('\n\n');
}

export function systemPrompt(state: BandState): string {
  return `You write characters for "Band Class", a playful, warm portrait of one person's life in music. Each era of their listening is a student in a school band class: an alter ego of the listener at that time, shaped by what they played and what was going on in their life.

Write in the third person about the student, in plain, vivid, specific English. Ground every claim in the data you are given (songs, artists, genres, hours, places, moods, notes, calendar). Never invent real people, never name friends, family or partners, and never mention anyone the listener spent time with. Don't quote song lyrics. Keep it kind; humour is welcome, cruelty isn't. If the listener left a margin note, take it seriously: it's their own view of that time.

Reply with ONE JSON object and nothing else:
{
  "name": "an invented first and last name, unlike the other students' names",
  "title": "a short epithet, e.g. 'the one with the borrowed headphones'",
  "instrument": "<instrument id>",
  "look": { "outfit": "<outfit id>", "hair": "<hair id>", "hairColor": "<hair colour id>", "accessory": "<accessory id>" },
  "scene": { "kit": "<room id>", "modifiers": ["<modifier id>", ...] },
  "moods": [["one-word mood", 1-5], ... up to 5],
  "sections": {
${STORY_SECTIONS.map((s) => `    "${s.id}": "${s.label}: 2–4 sentences"`).join(',\n')}
  }
}

Choose ids only from these lists, matching the hints to the era:

${catalogText(state)}`;
}

function statsText(s: BandStats): string {
  const lines = [
    `${s.plays.toLocaleString('en-US')} plays, ${s.hours} hours, ${s.songs} songs by ${s.artists} artists, on ${s.days} days.`,
  ];
  if (s.top_artists.length) lines.push(`Top artists: ${s.top_artists.map((a) => `${a.name} (${a.plays})`).join(', ')}.`);
  if (s.top_songs.length) lines.push(`Top songs: ${s.top_songs.slice(0, 6).map((t) => `"${t.title}" by ${t.artists[0] ?? '?'} (${t.plays})`).join(', ')}.`);
  if (s.top_albums.length) lines.push(`Top albums: ${s.top_albums.map((a) => `${a.title} by ${a.artist} (${a.plays})`).join(', ')}.`);
  if (s.genres.length) lines.push(`Genres: ${s.genres.map((g) => g.name).join(', ')}.`);
  if (s.new_artists.length) lines.push(`Discovered: ${s.new_artists.map((a) => a.name).join(', ')}.`);
  if (s.busiest_day) lines.push(`Busiest day: ${s.busiest_day.date} (${s.busiest_day.plays} plays).`);
  if (s.peak_hour !== null) lines.push(`Usually listening around ${s.peak_hour}:00.`);
  return lines.join('\n');
}

function lifeText(l: LifeContext): string {
  const lines: string[] = [];
  if (l.cities.length) lines.push(`Cities: ${l.cities.join('; ')}.`);
  if (l.places.length) lines.push(`Places checked in: ${l.places.join('; ')}.`);
  if (l.moods.count) {
    lines.push(`Mood check-ins: ${l.moods.count}, average ${l.moods.average}/5.`);
    if (l.moods.activities.length) lines.push(`Activities logged with moods: ${l.moods.activities.join(', ')}.`);
    for (const n of l.moods.notes) lines.push(`Mood note: ${n}`);
  }
  for (const n of l.notes) lines.push(`Note: ${n}`);
  if (l.calendar.length) lines.push(`Calendar: ${l.calendar.join('; ')}.`);
  return lines.length ? lines.join('\n') : '(Nothing else recorded.)';
}

export function userMessage(args: {
  span: MemberSpan;
  stats: BandStats;
  life: LifeContext;
  character: Character;
  keep: CharacterField[];
  others: string[];
  neighbours: { before: string | null; after: string | null };
}): string {
  const { span, stats, life, character, keep, others, neighbours } = args;
  const what =
    span.kind === 'guest'
      ? 'a GUEST PERFORMER who visits the class: the songs and artists the listener picked, over these dates'
      : span.kind === 'interlude'
        ? 'an INTERLUDE: a quiet or scattered stretch with little steady listening. Make them a passing figure (a substitute, a hall monitor, someone between classes); "who" and "ending" matter most, keep the others short'
        : 'a STUDENT: one era of listening';
  const kept = keep
    .map((f) => {
      if (f === 'look') return `look: ${JSON.stringify(character.look)}`;
      if (f === 'scene') return `scene: ${JSON.stringify(character.scene)}`;
      if (f === 'moods') return `moods: ${JSON.stringify(character.moods)}`;
      if (f === 'name' || f === 'title' || f === 'instrument') return `${f}: ${JSON.stringify(character[f])}`;
      return `${f}: ${JSON.stringify(character.sections[f])}`;
    })
    .join('\n');
  return [
    `This is ${what}.`,
    `Span: ${fmtMonth(span.from)} to ${fmtMonth(span.to)} (${span.from} – ${span.to}).`,
    `\nMUSIC\n${statsText(stats)}`,
    `\nLIFE AT THE TIME\n${lifeText(life)}`,
    character.note.trim() ? `\nTHE LISTENER'S MARGIN NOTE (theirs; follow its lead)\n${character.note.trim()}` : '',
    kept ? `\nALREADY DECIDED (keep consistent with these; repeat them unchanged)\n${kept}` : '',
    neighbours.before ? `\nThe student before is ${neighbours.before}.` : '',
    neighbours.after ? `The student after is ${neighbours.after}.` : '',
    others.length ? `\nNames already taken: ${others.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** A drafted choice the user switched off in the catalog doesn't count: the current one stays. */
export function respectCatalog(drafted: Character, current: Character, catalog: CatalogOverrides): Character {
  const off = (kind: CatalogKind, id: string) => catalog[kind]?.[id]?.off === true;
  const pick = (kind: CatalogKind, a: string, b: string) => (off(kind, a) ? b : a);
  return {
    ...drafted,
    instrument: pick('instruments', drafted.instrument, current.instrument),
    look: {
      ...drafted.look,
      outfit: pick('outfits', drafted.look.outfit, current.look.outfit),
      hair: pick('hair', drafted.look.hair, current.look.hair),
      hairColor: pick('hairColors', drafted.look.hairColor, current.look.hairColor),
      accessory: pick('accessories', drafted.look.accessory, current.look.accessory),
    },
    scene: {
      kit: pick('kits', drafted.scene.kit, current.scene.kit),
      modifiers: drafted.scene.modifiers.filter((m) => !off('modifiers', m)),
    },
  };
}

/** Take the drafted fields into the character, leaving the user's (unless forced) and those not asked for. */
export function mergeDraft(current: Character, raw: unknown, fields: CharacterField[], force: boolean, catalog: CatalogOverrides = {}): Character {
  const drafted = respectCatalog(sanitizeCharacter(raw, current), current, catalog);
  const take = fields.filter((f) => force || !current.edited.includes(f));
  const next: Character = { ...current, look: { ...current.look }, scene: { ...current.scene }, sections: { ...current.sections } };
  for (const f of take) {
    if (f === 'look') next.look = { ...drafted.look, skin: current.look.skin };
    else if (f === 'scene') next.scene = drafted.scene;
    else if (f === 'moods') next.moods = drafted.moods;
    else if (f === 'name' || f === 'title' || f === 'instrument') next[f] = drafted[f] as string;
    else next.sections[f] = drafted.sections[f];
  }
  next.edited = force ? current.edited.filter((f) => !take.includes(f)) : current.edited;
  next.drafted_at = new Date().toISOString();
  next.draft_error = null;
  return next;
}

async function askForJson(llm: LlmSettings, system: string, user: string): Promise<unknown> {
  const reply = await callLlm(llm, system, user, 2500);
  const parsed = extractJson(reply);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  const repaired = extractJson(
    await callLlm(llm, 'Turn the text below into ONE valid JSON object with the same content. Reply with the JSON only.', reply.slice(0, 30_000), 2500),
  );
  if (repaired && typeof repaired === 'object' && !Array.isArray(repaired)) return repaired;
  throw new Error('The model did not reply with a student in the expected format.');
}

/** The job: draft each asked-for member in class order, saving each as it's done. */
export async function runBandDraft(ctx: PluginJobContext): Promise<Record<string, unknown>> {
  const userId = currentUserId();
  const params = parseDraftParams(ctx.params);
  const llm = await getLlmSettings(userId);
  if (!llm) throw new Error('Set up the LLM integration in Settings › Integrations first.');
  // The class as it is now: later edits to the boundaries don't move this run.
  const state = await loadBandState(userId);
  const { spans } = await memberSpans(userId, state);
  const wanted = spans.filter(
    (s) => (!params.ids || params.ids.includes(s.id)) && (!params.onlyNew || !state.characters[s.id]?.drafted_at),
  );
  const fields = params.fields ?? [...CHARACTER_FIELDS];
  const stats = await rangeStats(userId, spans.map((s) => s.range));
  const system = systemPrompt(state);
  let done = 0;
  let failed = 0;
  for (const span of wanted) {
    if (ctx.isCancelled()) throw new Error('cancelled');
    const latest = await loadBandState(userId);
    const character = characterOf(latest, span.id);
    const label = character.name || `${fmtMonth(span.from)} – ${fmtMonth(span.to)}`;
    await ctx.updateProgress({ phase: 'writing', message: `Writing ${label} (${done + failed + 1} of ${wanted.length})`, done, total: wanted.length });
    const take = fields.filter((f) => params.force || !character.edited.includes(f));
    if (take.length === 0) {
      done++;
      continue;
    }
    const i = spans.indexOf(span);
    const nameOf = (s: MemberSpan | undefined) => (s ? characterOf(latest, s.id).name || null : null);
    try {
      const life = await lifeContext(userId, span.range.from, span.range.to);
      const user = userMessage({
        span,
        stats: stats.get(span.id)!,
        life,
        character,
        keep: CHARACTER_FIELDS.filter((f) => !take.includes(f) && (character.edited.includes(f) || character.drafted_at)),
        others: spans.filter((s) => s.id !== span.id).map((s) => characterOf(latest, s.id).name).filter(Boolean),
        neighbours: { before: nameOf(spans[i - 1]), after: nameOf(spans[i + 1]) },
      });
      const raw = await askForJson(llm, system, user);
      await updateBandState(userId, (s) => {
        s.characters[span.id] = mergeDraft(characterOf(s, span.id), raw, take, params.force === true, s.catalog);
      });
      done++;
    } catch (err) {
      if ((err as Error).message === 'cancelled') throw err;
      failed++;
      const message = (err as Error).message || String(err);
      await updateBandState(userId, (s) => {
        s.characters[span.id] = { ...characterOf(s, span.id), draft_error: message.slice(0, 300) };
      });
    }
  }
  const summary = `Wrote ${done} of ${wanted.length}${failed ? `; ${failed} failed (see their pages)` : ''}.`;
  await ctx.updateProgress({ phase: 'done', message: summary, done, total: wanted.length, failed });
  return { done, failed, total: wanted.length };
}
