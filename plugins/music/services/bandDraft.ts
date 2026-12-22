/**
 * Band Class — the local LLM drafts each student: a name and title, an
 * instrument, a look, a room (a scene kit and its modifiers, from the
 * catalog), moods, and the four parts of their story. A story is the user's
 * real life in one era, heightened: real cities, places, trips, events and
 * thoughts, recognisable as theirs, with ONE impossible thing per student.
 *
 *   1. For each era, the LLM picks the facts that mattered most (its anchors)
 *      out of everything recorded: music, and life (bandLife.ts), never who
 *      was there. It picks by number, so an anchor is always a real fact.
 *   2. From the anchors and what really carried on between eras, it plans the
 *      class (BandLore): each student's arc, their one twist, and their ties.
 *   3. It writes each student from their anchors and the plan.
 *
 * The user's margin note leads all of it; only the user writes it.
 *
 * Runs as the `music-band-draft` job. A field the user edited is theirs: a
 * redraft leaves it alone unless they ask for that field (`force`).
 */

import type { PluginJobContext } from 'wwp-shared';
import { currentUserId } from '../../../server/src/auth/context';
import { callLlm, finalCharBudget, getLlmSettings, type LlmSettings } from '../../../server/src/services/llmClient';
import { extractJson } from '../../../server/src/services/future/parse';
import { LOOK_KINDS, MAX_EXTRAS, MODIFIER_GROUPS, STORY_SECTIONS, type CatalogKind, type LookPart, type StorySectionId } from '../band/catalog';
import {
  CHARACTER_FIELDS,
  LIMITS,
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
import { loadBandState, rangeStats, updateBandState } from './bandData';
import { continuities, fitFacts, lifeContext, lifeFacts, musicFacts, pickFacts, type Fact, type LifeContext } from './bandLife';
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
  who: 'introduce them in the band room as the person the listener was then: where in life they had got to, what they carry in with them, and the odd thing about them (the twist). Use at least one anchor. 3-5 sentences',
  life: 'what really happened to them in this era: the places, trips, events and worries, as scenes with cause and effect. The heart of the story; use at least three anchors. 5-8 sentences',
  music: 'why this music, for this person, right then: tie real artists and songs from the data to real moments of the era. 3-5 sentences',
  ending: 'what had truly changed by the end, and what carries on into a later era. 3-5 sentences',
};

/** The rules every piece of the writing follows. */
const RULES = `THE KIND OF STORY
This is the listener's REAL LIFE, HEIGHTENED. Each student is the listener in one era, under an invented name. Reading it, the listener must recognise their own life at once ("yes, that was the spring I..."), and smile at how it's told.

- Build on the anchors: true facts about the era. Say them plainly enough to be recognised, with their real names: cities, venues, trips, events, films, books and games, artists. Place things in time by season and year ("the winter of 2019"), not by exact date.
- What the listener wrote in their notes is the best material there is. Use the actual ideas, worries, plans and jokes in it, in your own words.
- Give each student ONE impossible thing (the twist), and let it grow out of an anchor or their music. Everything else obeys the ordinary world. The twist makes a real thing bigger; it never replaces or hides it.
- Invent only the twist, the student's name, life in the band room, and small touches of atmosphere. NEVER invent a trip, a move, a job, an illness, a loss, a relationship or an event. If little was recorded, write less and stay with the music.
- Tell it, don't list it. Choose what mattered, and connect it: what led to what, what it cost, what it felt like. Leave the rest out. No play counts, visit counts, hours, ratings or averages, and no "logged", "checked in" or "during this period".
- Don't build a story on sleep, sleeplessness or late nights unless the listener's own words do.
- Never name, or invent, the real people in the listener's life (friends, family, partners, colleagues), even where a note or event names them. Real musicians appear only as the music. Don't quote lyrics.
- Third person, plain vivid English. Particular things over adjectives. Warm; jokes are welcome, cruelty isn't.

HOW FAR TO GO (made-up examples of the balance, about someone else: never reuse anything in them)
Too dry: "In 2016 they moved to Leeds, visited a climbing wall 41 times and mostly listened to disco."
Too far: "On a moon of glass, the last disco smuggler climbs a tower that has no top."
Right: "They moved to Leeds in the autumn of 2016 knowing nobody, and found the climbing wall behind the station before they found a supermarket. They climbed with disco in one ear. By Christmas the top hold had started to move an inch higher each time they reached it, and they took this as a compliment."`;

export function systemPrompt(state: BandState): string {
  return `You write "Band Class": a portrait of one person's life in music, where each era of their listening is a student in the same school band.

${RULES}

THE PLAN gives this student's arc, twist and ties; follow it. The ties are real things that carried on from one era to another (a place, an artist, a habit, unfinished business): mention at least one, naming the other student it belongs to. If the listener left a margin note, it's the truth about that time: follow its lead before anything else.

The room ("scene") should look like where this era really happened, or what it was most about: choose the nearest room id, then the hour, weather, light and props that fit. Instrument and outfit should suit the music and the life.

Reply with ONE JSON object and nothing else:
{
  "name": "their name in the plan, or an invented first and last name unlike the other students'",
  "title": "a short epithet from something real in this era, with a wink",
  "instrument": "<instrument id>",
  "look": { "outfit": "<outfit id>", "pattern": "<pattern id>", "layer": "<layer id>", "bottom": "<bottom id>", "shoes": "<shoes id>", "build": "<build id>", "height": "<height id>", "hair": "<hair id>", "hairColor": "<hair colour id>", "hairColor2": "<hair colour id or none>", "facialHair": "<facial hair id>", "accessory": "<accessory id>", "extras": ["<accessory id>", ...], "model": "<design id>", "finish": "<finish id>" },
  "scene": { "kit": "<room id>", "modifiers": ["<modifier id>", ...] },
  "moods": [["one-word mood", 1-5], ... up to 5],
  "sections": {
${STORY_SECTIONS.map((s) => `    "${s.id}": "<${s.label}: ${SECTION_BRIEFS[s.id]}>"`).join(',\n')}
  }
}

Choose ids only from these lists, matching the hints to the student and their era:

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

const factLines = (facts: Fact[]) => facts.map((f) => `- [${f.kind}] ${f.text}`).join('\n');

export function userMessage(args: {
  span: MemberSpan;
  stats: BandStats;
  /** What's true of the era (its life; the music is in `stats`). */
  facts: Fact[];
  character: Character;
  keep: CharacterField[];
  others: string[];
  /** When only looks are asked for: what the rest of the class wears, so they come out different. */
  looks?: string[];
  neighbours: { before: string | null; after: string | null };
  lore?: BandLore | null;
}): string {
  const { span, stats, facts, character, keep, others, looks, neighbours, lore } = args;
  const anchors = lore?.members[span.id]?.anchors ?? [];
  const rest = facts.filter((f) => !anchors.includes(anchorText(f)));
  const what =
    span.kind === 'guest'
      ? 'a GUEST PERFORMER who visits the class: the songs and artists the listener picked, over these dates'
      : span.kind === 'interlude'
        ? 'an INTERLUDE: a quiet or scattered stretch with little steady listening. Make them a passing figure (a substitute, a hall monitor, someone between classes) who carries something real from the era before to the one after; "who" and "ending" matter most, keep the others short'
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
    lore ? `\nTHE PLAN\n${loreText(lore, span.id)}` : '',
    anchors.length ? `\nANCHORS (true, and what mattered most: the story must recognisably use at least ${Math.min(5, anchors.length)} of them)\n${anchors.map((a) => `- ${a}`).join('\n')}` : '',
    `\nTHE MUSIC (true; the numbers are only for you)\n${statsText(stats)}`,
    `\n${anchors.length ? 'ALSO TRUE OF THE ERA (for detail and accuracy; use what helps, leave the rest)' : 'LIFE AT THE TIME (true; choose what mattered most and build on it)'}\n${factLines(rest) || '(Nothing else recorded.)'}`,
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

/** The plan as one student's writer needs it: the premise, the threads, everyone in a line, and theirs in full. */
function loreText(lore: BandLore, id: string): string {
  const mine = lore.members[id];
  const rest = Object.entries(lore.members).filter(([k, m]) => k !== id && m.name);
  return [
    lore.premise,
    lore.threads.length ? `What carries on through the class:\n${lore.threads.map((t) => `- ${t}`).join('\n')}` : '',
    rest.length ? `The others:\n${rest.map(([, m]) => `- ${m.name}: ${m.setting}`).join('\n')}` : '',
    mine
      ? `THIS STUDENT\nName: ${mine.name}\nWhere: ${mine.setting}\nArc: ${mine.arc}\nTwist: ${mine.twist}\nTies: ${mine.ties}`
      : 'This student isn’t in the plan yet: find their arc in the facts below, give them one twist unlike the others’, and tie them in by something real.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

// --- step 1: what mattered ----------------------------------------------------

/** How many anchors an era has at most; with no more facts than this, all of them are. */
const ANCHORS = 12;

/** A fact as it's kept in the plan (which is stored, so it's not endless). */
const anchorText = (f: Fact) => (f.text.length > LIMITS.anchor ? `${f.text.slice(0, LIMITS.anchor - 1).trimEnd()}…` : f.text).trim();

export const ANCHOR_SYSTEM = `You are helping a biographer. You get a numbered list of true facts about one era of a person's life. Choose the 8 to ${ANCHORS} that this person would most want remembered: the ones that made this era different from any other.

- Prefer turning points, firsts, endings, trips, events, new habits, and notes where they say what they think, want, fear or find funny.
- Prefer facts that belong together, so that a story can be told from them.
- Choose several kinds. Include one or two about the music. Skip routine errands, and notes that are only lists, logs or copied text.
- Skip facts that are only about another person, and facts about sleep.
- If the person left a note about this era, choose what bears it out.

Reply with ONE JSON object and nothing else: {"picks": [<fact number>, ...]}, the most important first.`;

export function anchorMessage(span: MemberSpan, facts: Fact[], note: string): string {
  return [
    `The era: ${fmtMonth(span.from)} to ${fmtMonth(span.to)}.`,
    note.trim() ? `\nThe person's own note about it: ${note.trim()}` : '',
    `\nFACTS\n${facts.map((f, i) => `${i + 1}. [${f.kind}] ${f.text}`).join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** The facts the model chose by number; a varied handful when it chose too few that exist. */
export function anchorsFromReply(raw: unknown, facts: Fact[]): Fact[] {
  const picks = (raw as { picks?: unknown } | null)?.picks;
  const chosen = [...new Set((Array.isArray(picks) ? picks : []).map(Number))].map((n) => facts[n - 1]).filter(Boolean).slice(0, ANCHORS);
  return chosen.length >= 3 ? chosen : pickFacts(facts, ANCHORS);
}

// --- step 2: the plan ---------------------------------------------------------

export const LORE_SYSTEM = `You are planning "Band Class": a portrait of one person's life in music, where each era of their listening is a student in the same school band.

${RULES}

Before the stories are written, plan the class from the true facts below. For every student find the ARC (what really changed in that era, from the facts), one TWIST, and TIES. No two twists alike. Then find the threads: real things that carry on from one era to another. Take them from WHAT REALLY CARRIED ON and from the facts, never from imagination. Read in order, the students should add up to one person growing.

Reply with ONE JSON object and nothing else:
{
  "premise": "who this person is across all the eras, and why they'd all be in one band room, 2-4 sentences",
  "threads": ["a real thing that carries on, and through which students, one sentence each", ... 4 to 8],
  "students": [
    { "n": 1, "name": "an invented first and last name", "setting": "the real place or places, and the time, one sentence", "arc": "what truly changed for them, naming the facts it rests on: 2-3 sentences", "twist": "their one impossible thing, and the real thing it grows from: 1 sentence", "ties": "what really ties them to one or two others, by name: 1-2 sentences" },
    ... one for every student listed, in the same order
  ]
}`;

export interface LoreSource {
  span: MemberSpan;
  stats: BandStats;
  life: LifeContext;
  anchors: string[];
  character: Character;
  /** Their name is settled (the user's, or already written and not being redone). */
  keepName: boolean;
}

/** What the plan is made from: each era's anchors, and what carried on between them. */
export function loreMessage(sources: LoreSource[], chars = Infinity): string {
  const kinds = { era: '', interlude: ' (an INTERLUDE: a passing figure)', guest: ' (a GUEST PERFORMER)' };
  // Everyone gets the same room; the least important anchors go first.
  const each = chars / Math.max(1, sources.length);
  const carried = continuities(sources);
  return [
    'THE CLASS, IN ORDER',
    ...sources.map(({ span, stats, anchors, character, keepName }, i) => {
      let used = 0;
      const lines = anchors.filter((a) => (used += a.length + 5) <= each);
      return [
        `\n${i + 1}.${kinds[span.kind]} ${fmtMonth(span.from)} to ${fmtMonth(span.to)}.${keepName && character.name ? ` Name (keep it): ${character.name}.` : ''}`,
        stats.top_artists.length ? `Sound: ${stats.top_artists.map((a) => a.name).join(', ')}${stats.genres.length ? ` (${stats.genres.map((g) => g.name).join(', ')})` : ''}.` : '',
        character.edited.includes('scene') ? `Their room (keep it): ${character.scene.kit}.` : '',
        character.note.trim() ? `The listener's own note (follow it first): ${character.note.trim()}` : '',
        lines.map((a) => `- ${a}`).join('\n'),
      ]
        .filter(Boolean)
        .join('\n');
    }),
    carried.length ? `\nWHAT REALLY CARRIED ON\n${carried.map((c) => `- ${c}`).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** The model's plan, with its numbered students put back to member ids, and their anchors. */
export function loreFromReply(raw: unknown, sources: LoreSource[]): BandLore | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { students?: unknown };
  const members: Record<string, unknown> = {};
  (Array.isArray(r.students) ? r.students : []).forEach((s, i) => {
    if (!s || typeof s !== 'object') return;
    const n = Number((s as { n?: unknown }).n);
    const source = sources[Number.isInteger(n) && n >= 1 && n <= sources.length ? n - 1 : i];
    if (!source || members[source.span.id]) return;
    members[source.span.id] = { ...s, anchors: source.anchors, ...(source.keepName && source.character.name ? { name: source.character.name } : {}) };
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
  // What's true of each era, compared with the student before (guests visit; they aren't an era).
  const room = Math.max(6000, Math.min(240_000, finalCharBudget(llm, 6000)));
  const eraBefore = (span: MemberSpan) => spans.filter((s) => s.kind !== 'guest' && s.to < span.from).at(-1) ?? null;
  const lives = new Map<string, LifeContext>();
  const lifeOf = async (span: MemberSpan) => {
    const life = lives.get(span.id) ?? (await lifeContext(userId, span.range, eraBefore(span)?.range ?? null));
    lives.set(span.id, life);
    return life;
  };
  // The plan comes before the stories: made afresh when the whole class is
  // written, and otherwise only when there's none yet (or one from before
  // plans were made from the user's life, which has no anchors).
  let lore = state.lore && Object.values(state.lore.members).some((m) => m.anchors.length) ? state.lore : null;
  const telling = fields.some((f) => f === 'scene' || STORY_SECTIONS.some((s) => s.id === f));
  const everyone = !params.ids && !params.onlyNew;
  if (telling && wanted.length > 0 && (everyone || !lore)) {
    const redone = new Set(fields.includes('name') ? wanted.map((s) => s.id) : []);
    try {
      const sources: LoreSource[] = [];
      for (const [i, span] of spans.entries()) {
        if (ctx.isCancelled()) throw new Error('cancelled');
        await ctx.updateProgress({ phase: 'writing', message: `Finding what mattered, ${fmtMonth(span.from)} – ${fmtMonth(span.to)} (${i + 1} of ${spans.length})`, done: 0, total: wanted.length });
        const character = characterOf(state, span.id);
        const before = eraBefore(span);
        const life = await lifeOf(span);
        const facts = fitFacts([...lifeFacts(life), ...musicFacts(stats.get(span.id)!, before ? stats.get(before.id)! : null)], room);
        let anchors = facts;
        if (facts.length > ANCHORS) {
          const raw = await askForJson(llm, ANCHOR_SYSTEM, anchorMessage(span, facts, character.note), 1000).catch((err) => {
            console.error('Band Class: choosing the facts ourselves:', err);
            return null;
          });
          anchors = anchorsFromReply(raw, facts);
        }
        sources.push({
          span,
          stats: stats.get(span.id)!,
          life,
          anchors: anchors.map(anchorText),
          character,
          keepName: !redone.has(span.id) || (character.edited.includes('name') && !params.force),
        });
      }
      if (ctx.isCancelled()) throw new Error('cancelled');
      await ctx.updateProgress({ phase: 'writing', message: 'Planning the class', done: 0, total: wanted.length });
      const next = loreFromReply(await askForJson(llm, LORE_SYSTEM, loreMessage(sources, room), Math.min(12_000, 1200 + 350 * sources.length)), sources);
      if (next) {
        lore = next;
        await updateBandState(userId, (s) => {
          s.lore = next;
        });
      }
    } catch (err) {
      // Without it the stories are still written, just less connected.
      if ((err as Error).message === 'cancelled') throw err;
      console.error('Band Class: no plan for the class this time:', err);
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
      const user = userMessage({
        span,
        stats: stats.get(span.id)!,
        // A look needs only the gist of the era.
        facts: fitFacts(lifeFacts(await lifeOf(span)), telling ? room : 8000),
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
