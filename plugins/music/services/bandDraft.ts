/**
 * Band Class — the local LLM drafts each student: a name and title, an
 * instrument, a look, a room (a scene kit and its modifiers, from the
 * catalog), moods, and the four parts of their story. The stories are
 * fiction: each student is the listener's self in one era, reimagined with a
 * legend of their own, and all of them share one world (BandLore), which is
 * written first so they can be tied to each other. The raw material is the
 * era's music and what else was going on (places, moods, notes, calendar,
 * never who was there) and the user's margin note, which only the user writes.
 *
 * Runs as the `music-band-draft` job. A field the user edited is theirs: a
 * redraft leaves it alone unless they ask for that field (`force`).
 */

import type { PluginJobContext } from 'wwp-shared';
import { currentUserId } from '../../../server/src/auth/context';
import { callLlm, getLlmSettings, type LlmSettings } from '../../../server/src/services/llmClient';
import { extractJson } from '../../../server/src/services/future/parse';
import { LOOK_KINDS, MAX_EXTRAS, MODIFIER_GROUPS, STORY_SECTIONS, type CatalogKind, type LookPart, type StorySectionId } from '../band/catalog';
import {
  CHARACTER_FIELDS,
  characterOf,
  effectiveItems,
  sanitizeCharacter,
  sanitizeLore,
  type BandLore,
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
  const ids = (kind: CatalogKind) =>
    effectiveItems(kind, state.catalog)
      .filter((i) => !i.off)
      .map((i) => i.id)
      .join(', ');
  const mods = MODIFIER_GROUPS.map((g) => {
    const on = effectiveItems('modifiers', state.catalog).filter((i) => !i.off && g.items.some((x) => x.id === i.id));
    return `  ${g.label} (pick ${g.max === 1 ? 'one' : `up to ${g.max}`}): ${on.map((i) => `${i.id}${i.hint ? ` (${i.hint})` : ''}`).join(', ')}`;
  }).join('\n');
  return [
    `Rooms ("scene.kit"):\n${list('kits')}`,
    `Room modifiers ("scene.modifiers", ids from these groups):\n${mods}`,
    `Instruments:\n${list('instruments')}`,
    `Outfits ("look.outfit"):\n${list('outfits')}`,
    `Worn over the outfit ("look.layer"):\n${list('layers')}`,
    `Trousers and skirts ("look.bottom"; a dress, jumpsuit or robe hides them):\n${list('bottoms')}`,
    `Shoes ("look.shoes"):\n${list('shoes')}`,
    `Pattern on the outfit ("look.pattern"): ${ids('patterns')}`,
    `Body type ("look.build"): ${ids('builds')}. Height ("look.height"): ${ids('heights')}. Vary these across the class; every body belongs in this band.`,
    `Hair ("look.hair"): ${ids('hair')}`,
    `Hair colours ("look.hairColor"; "look.hairColor2" for tips or streaks, or "none"): ${ids('hairColors')}`,
    `Facial hair ("look.facialHair"): ${ids('facialHair')}`,
    `Accessories ("look.accessory", and up to ${MAX_EXTRAS} more in "look.extras"):\n${list('accessories')}`,
    `The instrument's design ("look.model"): ${ids('models')}. Its finish ("look.finish"): ${ids('finishes')}`,
  ].join('\n\n');
}

/** What each part of a story is for. */
const SECTION_BRIEFS: Record<StorySectionId, string> = {
  who: 'walk them into the band room: how they arrive, what they carry, the thing everyone whispers about them. 3-5 sentences',
  life: 'the adventure they lead outside it, in their own setting: a scene with stakes, not a summary. 4-6 sentences',
  music: 'what their music does in this world: a map, a password, a fuel, a curse, a way home. Name real artists or songs from the data as things they hear, hunt or play. 3-5 sentences',
  ending: 'how their chapter closes and what they leave behind for another student to find. 3-5 sentences',
};

/** The rules every piece of the fiction is written by. */
const FICTION = `This is FICTION, not biography. The listener is one soul who has lived many lives, and every student is that same person reborn: a fictional self for one era, with a name, a legend, a want, a flaw and a secret. The data about the era is raw material. Transform it; never report it:
- Turn facts into myth. A run of late nights becomes a lighthouse nobody else can see. A commute becomes a smuggling route. A move becomes an exile or an escape. A gym habit becomes training for a duel. A quiet, sad stretch becomes a winter that lasts a year on a moon with no name.
- Keep the emotional truth. What they felt then, and what the music sounds like, decide the genre: noir, space opera, folk tale, heist, ghost story, road movie, sea shanty, fairy tale, monster-of-the-week, quiet magical realism.
- Go anywhere: any city, desert, ocean, century, space station or invented world. Move from place to place across the class; no two students in a row share a setting or a genre.
- Be concrete and strange. Particular objects, weather, smells, rules of the place, things people say. Scenes over summaries. Verbs over adjectives. Jokes are welcome; cruelty isn't.
- Never sound like a log. No play counts, hours, statistics, dates, months or years. No "during this period", "listened to", "checked in", "logged" or "attended". Don't list events in order, and don't explain what in real life something stands for.
- Never name or hint at the real people in the listener's life (friends, family, partners), and don't make real musicians characters: they exist here only as the music. Don't quote lyrics.`;

export function systemPrompt(state: BandState): string {
  return `You write "Band Class": an interlinked book of tall tales, where each era of one person's life in music is a student in the same impossible school band.

${FICTION}

The students belong to ONE shared fiction, given to you as THE CLASS'S LORE. Honour it: use the student's own setting and legend from it, pick up at least one of its threads, and tie them by name to at least one other student (a debt, a rivalry, a letter, a stolen instrument, a rescue, a door they both went through). Later students can find what earlier ones left behind. If the listener left a margin note, it is canon: follow its lead before anything else.

Write in the third person, in vivid, plain English. The room ("scene") must look like the student's setting: choose the room id nearest to it in spirit (anything off this planet: space; an ocean outpost: lighthouse or harbor), then the hour, weather, light and props that fit the story. Their instrument and outfit should belong in that world too.

Reply with ONE JSON object and nothing else:
{
  "name": "their name in the lore, or an invented first and last name unlike the other students'",
  "title": "a short epithet from their legend, e.g. 'the last cartographer of the drowned disco'",
  "instrument": "<instrument id>",
  "look": { "outfit": "<outfit id>", "pattern": "<pattern id>", "layer": "<layer id>", "bottom": "<bottom id>", "shoes": "<shoes id>", "build": "<build id>", "height": "<height id>", "hair": "<hair id>", "hairColor": "<hair colour id>", "hairColor2": "<hair colour id or none>", "facialHair": "<facial hair id>", "accessory": "<accessory id>", "extras": ["<accessory id>", ...], "model": "<design id>", "finish": "<finish id>" },
  "scene": { "kit": "<room id>", "modifiers": ["<modifier id>", ...] },
  "moods": [["one-word mood", 1-5], ... up to 5],
  "sections": {
${STORY_SECTIONS.map((s) => `    "${s.id}": "<${s.label}: ${SECTION_BRIEFS[s.id]}>"`).join(',\n')}
  }
}

Choose ids only from these lists, matching the hints to the student and their world:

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
  /** When only looks are asked for: what the rest of the class wears, so they come out different. */
  looks?: string[];
  neighbours: { before: string | null; after: string | null };
  lore?: BandLore | null;
}): string {
  const { span, stats, life, character, keep, others, looks, neighbours, lore } = args;
  const what =
    span.kind === 'guest'
      ? 'a GUEST PERFORMER who visits the class: the songs and artists the listener picked, over these dates'
      : span.kind === 'interlude'
        ? 'an INTERLUDE: a quiet or scattered stretch with little steady listening. Make them a passing figure (a substitute, a ghost, a ferryman, someone between worlds) who carries something from one student to the next; "who" and "ending" matter most, keep the others short'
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
    lore ? `\nTHE CLASS'S LORE\n${loreText(lore, span.id)}` : '',
    `\nRAW MATERIAL: THE MUSIC (transform it, don't report it)\n${statsText(stats)}`,
    `\nRAW MATERIAL: LIFE AT THE TIME (transform it, don't report it)\n${lifeText(life)}`,
    character.note.trim() ? `\nTHE LISTENER'S MARGIN NOTE (theirs; follow its lead)\n${character.note.trim()}` : '',
    kept ? `\nALREADY DECIDED (keep consistent with these; repeat them unchanged)\n${kept}` : '',
    neighbours.before ? `\nThe student before is ${neighbours.before}.` : '',
    neighbours.after ? `The student after is ${neighbours.after}.` : '',
    others.length ? `\nNames already taken: ${others.join(', ')}.` : '',
    looks ? `\nONLY A NEW LOOK IS WANTED: reply with {"look": {...}} and nothing else. Use the whole wardrobe, dress them boldly and to their music, and make them unlike the rest of the class:\n${looks.join('\n') || '(They’re the first.)'}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** The shared fiction as one student's writer needs it: the premise, the threads, everyone in a line, and theirs in full. */
function loreText(lore: BandLore, id: string): string {
  const mine = lore.members[id];
  const rest = Object.entries(lore.members).filter(([k, m]) => k !== id && m.name);
  return [
    lore.premise,
    lore.threads.length ? `Threads that run through the class:\n${lore.threads.map((t) => `- ${t}`).join('\n')}` : '',
    rest.length ? `The others:\n${rest.map(([, m]) => `- ${m.name}: ${m.setting}`).join('\n')}` : '',
    mine
      ? `THIS STUDENT\nName: ${mine.name}\nSetting: ${mine.setting}\nLegend: ${mine.legend}\nTies: ${mine.ties}`
      : 'This student isn’t in the lore yet: invent their setting and legend, unlike the others’, and tie them into it.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export const LORE_SYSTEM = `You are inventing the world of "Band Class": an interlinked book of tall tales, where each era of one person's life in music is a student in the same impossible school band.

${FICTION}

Before the stories are written, plan the fiction they share. Work out one strange, simple premise for why these lives all end up in the same band room, and a handful of threads (an object that's passed on, a place several of them have seen, a rumour, a rival, an unanswered question) that let the stories talk to each other. Then place every student: a setting, a legend, and ties to at least two others BY NAME, so that nobody stands alone and, read in order, something builds.

Reply with ONE JSON object and nothing else:
{
  "premise": "3-6 sentences",
  "threads": ["one sentence each", ... 4 to 7],
  "students": [
    { "n": 1, "name": "first and last name", "setting": "where and what kind of place, one sentence", "legend": "who they are there, what they want, their secret: 2 sentences", "ties": "how they're bound to two others, by name: 1-2 sentences" },
    ... one for every student listed, in the same order
  ]
}`;

export interface LoreSource {
  span: MemberSpan;
  stats: BandStats;
  life: LifeContext;
  character: Character;
  /** Their name is settled (the user's, or already written and not being redone). */
  keepName: boolean;
}

/** What the shared fiction is made from: a few lines on each era. */
export function loreMessage(sources: LoreSource[]): string {
  const kinds = { era: '', interlude: ' (an INTERLUDE: a passing figure)', guest: ' (a GUEST PERFORMER)' };
  return `The class, in order. Everything here is raw material to transform.\n\n${sources
    .map(({ span, stats, life, character, keepName }, i) =>
      [
        `${i + 1}.${kinds[span.kind]}${keepName && character.name ? ` Name (keep it): ${character.name}.` : ''}`,
        stats.top_artists.length ? `Sound: ${stats.top_artists.slice(0, 4).map((a) => a.name).join(', ')}${stats.genres.length ? ` (${stats.genres.slice(0, 4).map((g) => g.name).join(', ')})` : ''}.` : '',
        life.cities.length ? `Cities: ${life.cities.slice(0, 4).join('; ')}.` : '',
        life.places.length ? `Places: ${life.places.slice(0, 5).join('; ')}.` : '',
        life.moods.average ? `Mood: ${life.moods.average}/5${life.moods.activities.length ? `; ${life.moods.activities.slice(0, 5).join(', ')}` : ''}.` : '',
        stats.peak_hour !== null ? `Awake with it around ${stats.peak_hour}:00.` : '',
        character.edited.includes('scene') ? `Their room (keep it): ${character.scene.kit}.` : '',
        character.note.trim() ? `The listener's own note (canon): ${character.note.trim().slice(0, 400)}` : '',
      ]
        .filter(Boolean)
        .join(' '),
    )
    .join('\n')}`;
}

/** The model's lore, with its numbered students put back to member ids. */
export function loreFromReply(raw: unknown, sources: LoreSource[]): BandLore | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { students?: unknown };
  const members: Record<string, unknown> = {};
  (Array.isArray(r.students) ? r.students : []).forEach((s, i) => {
    if (!s || typeof s !== 'object') return;
    const n = Number((s as { n?: unknown }).n);
    const source = sources[Number.isInteger(n) && n >= 1 && n <= sources.length ? n - 1 : i];
    if (!source || members[source.span.id]) return;
    members[source.span.id] = { ...s, ...(source.keepName && source.character.name ? { name: source.character.name } : {}) };
  });
  return sanitizeLore({ ...r, members });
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
      ...(Object.fromEntries(
        (Object.keys(LOOK_KINDS) as LookPart[]).map((k) => [k, pick(LOOK_KINDS[k], drafted.look[k], current.look[k])]),
      ) as Record<LookPart, string>),
      hairColor2: off('hairColors', drafted.look.hairColor2) ? current.look.hairColor2 : drafted.look.hairColor2,
      extras: drafted.look.extras.filter((a) => !off('accessories', a)),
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

async function askForJson(llm: LlmSettings, system: string, user: string, tokens = 3500): Promise<unknown> {
  const reply = await callLlm(llm, system, user, tokens);
  const parsed = extractJson(reply);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  const repaired = extractJson(
    await callLlm(llm, 'Turn the text below into ONE valid JSON object with the same content. Reply with the JSON only.', reply.slice(0, 40_000), tokens),
  );
  if (repaired && typeof repaired === 'object' && !Array.isArray(repaired)) return repaired;
  throw new Error('The model did not reply with a student in the expected format.');
}

/** The job: draft each asked-for member in class order, saving each as it's done. */
export async function runBandDraft(ctx: PluginJobContext): Promise<Record<string, unknown>> {
  const userId = currentUserId();
  const params = parseDraftParams(ctx.params);
  const llm = await getLlmSettings(userId);
  if (!llm) throw new Error('Set up the LLM in Data › LLM first.');
  // The class as it is now: later edits to the boundaries don't move this run.
  const state = await loadBandState(userId);
  const { spans } = await memberSpans(userId, state);
  const wanted = spans.filter(
    (s) => (!params.ids || params.ids.includes(s.id)) && (!params.onlyNew || !state.characters[s.id]?.drafted_at),
  );
  const fields = params.fields ?? [...CHARACTER_FIELDS];
  const stats = await rangeStats(userId, spans.map((s) => s.range));
  const system = systemPrompt(state);
  // The class's shared fiction comes first: written afresh when the whole class
  // is, and otherwise only when there's none yet.
  let lore = state.lore;
  const telling = fields.some((f) => f === 'scene' || STORY_SECTIONS.some((s) => s.id === f));
  const everyone = !params.ids && !params.onlyNew;
  if (telling && wanted.length > 0 && (everyone || !lore)) {
    await ctx.updateProgress({ phase: 'writing', message: 'Dreaming up the world they share', done: 0, total: wanted.length });
    const redone = new Set(fields.includes('name') ? wanted.map((s) => s.id) : []);
    try {
      const sources: LoreSource[] = [];
      for (const span of spans) {
        const character = characterOf(state, span.id);
        sources.push({
          span,
          stats: stats.get(span.id)!,
          life: await lifeContext(userId, span.range.from, span.range.to),
          character,
          keepName: !redone.has(span.id) || (character.edited.includes('name') && !params.force),
        });
      }
      if (ctx.isCancelled()) throw new Error('cancelled');
      const next = loreFromReply(await askForJson(llm, LORE_SYSTEM, loreMessage(sources), Math.min(8000, 1200 + 220 * sources.length)), sources);
      if (next) {
        lore = next;
        await updateBandState(userId, (s) => {
          s.lore = next;
        });
      }
    } catch (err) {
      // Without it the stories are still written, just less entwined.
      if ((err as Error).message === 'cancelled') throw err;
      console.error('Band Class: no shared fiction this time:', err);
    }
  }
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
    const nameOf = (s: MemberSpan | undefined) => (s ? (everyone && lore?.members[s.id]?.name) || characterOf(latest, s.id).name || null : null);
    try {
      const life = await lifeContext(userId, span.range.from, span.range.to);
      const user = userMessage({
        span,
        stats: stats.get(span.id)!,
        life,
        character,
        keep: CHARACTER_FIELDS.filter((f) => !take.includes(f) && (character.edited.includes(f) || character.drafted_at)),
        others: spans.filter((s) => s.id !== span.id).map((s) => (everyone && lore?.members[s.id]?.name) || characterOf(latest, s.id).name).filter(Boolean),
        ...(take.length === 1 && take[0] === 'look'
          ? {
              looks: spans
                .filter((s) => s.id !== span.id && latest.characters[s.id])
                .map((s) => {
                  const l = characterOf(latest, s.id).look;
                  return `- ${[l.build, l.height, l.hairColor, l.hair, l.pattern, l.outfit, l.layer, l.bottom, l.shoes, l.accessory, ...l.extras].filter((x) => x !== 'none' && x !== 'plain').join(', ')}`;
                }),
            }
          : {}),
        neighbours: { before: nameOf(spans[i - 1]), after: nameOf(spans[i + 1]) },
        lore: telling ? lore : null,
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
