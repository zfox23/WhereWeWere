/**
 * Band Class — what the user (and the LLM) have made of their class, stored
 * as one JSON document per user (`music_band.state`), and the rules that keep
 * it sound. Shared by the server (validation on write) and the client (types,
 * defaults).
 *
 * The music itself isn't stored here: eras are spans of months, and their
 * statistics are worked out from the plays whenever the class is opened.
 */

import {
  ACCESSORIES,
  HAIR_COLORS,
  HAIR_STYLES,
  INSTRUMENTS,
  KITS,
  MODIFIER_GROUPS,
  OUTFITS,
  SKIN_TONES,
  LOOK_KINDS,
  BUILDS,
  HEIGHTS,
  BOTTOMS,
  SHOES,
  cleanExtras,
  type LookPart,
  STORY_SECTIONS,
  CATALOG,
  cleanModifiers,
  inCatalog,
  type CatalogItem,
  type CatalogKind,
  type StorySectionId,
} from './catalog';

/** A span of listening, from its first month to the next segment's (the last runs to now). */
export interface BandSegment {
  /** Stable: a student's story stays with it when its boundaries move. */
  id: string;
  /** First month, YYYY-MM. */
  start: string;
  kind: 'era' | 'interlude';
}

export interface CharacterLook extends Record<LookPart, string> {
  /** A second hair colour (tips, streaks or the sides), or 'none'. */
  hairColor2: string;
  /** More accessories, at most MAX_EXTRAS. */
  extras: string[];
  /** Index into SKIN_TONES. */
  skin: number;
}

export interface CharacterScene {
  kit: string;
  modifiers: string[];
}

/** Fields a student has; the ones in `edited` are the user's and a redraft leaves them alone. */
export const CHARACTER_FIELDS = ['name', 'title', 'instrument', 'look', 'scene', 'moods', 'who', 'life', 'music', 'ending'] as const;
export type CharacterField = (typeof CHARACTER_FIELDS)[number];

export interface Character {
  name: string;
  title: string;
  instrument: string;
  look: CharacterLook;
  scene: CharacterScene;
  /** Mood words with a strength 1–5. */
  moods: [string, number][];
  sections: Record<StorySectionId, string>;
  /** The user's own note in the margin; the LLM may read it, never write it. */
  note: string;
  edited: CharacterField[];
  drafted_at: string | null;
  draft_error: string | null;
}

/** A guest performer: songs or artists the user picked, over a span of days. */
export interface BandGuest {
  id: string;
  /** YYYY-MM-DD, inclusive. */
  from: string;
  to: string;
  /** song_keys picked from the plays. */
  songs: string[];
  /** Artist names (matched case-insensitively against a play's first artist). */
  artists: string[];
}

/** The user's changes to the catalog: items switched off for the LLM, and their own labels and hints. */
export interface CatalogOverride {
  off?: boolean;
  label?: string;
  hint?: string;
}
export type CatalogOverrides = Partial<Record<CatalogKind, Record<string, CatalogOverride>>>;

/** One student's place in the plan for the class. */
export interface LoreEntry {
  name: string;
  /** Where their chapter really happens. */
  setting: string;
  /** What truly changed for them in this era. */
  arc: string;
  /** The one impossible thing about them, grown from something real. */
  twist: string;
  /** What really ties them to the others. */
  ties: string;
  /** The true things their story is built on, word for word from the user's data. */
  anchors: string[];
}

/**
 * The plan the LLM makes for the whole class before their stories, from what
 * really happened and what really carried on from era to era, so each can be
 * told on its own and still belong with the rest.
 */
export interface BandLore {
  premise: string;
  /** Real places, artists, habits and unfinished business that turn up in more than one era. */
  threads: string[];
  /** By member id. */
  members: Record<string, LoreEntry>;
}

export interface BandState {
  title: string | null;
  subtitle: string | null;
  /** Null: detected from the plays each time. Set once the user edits them. */
  segments: BandSegment[] | null;
  characters: Record<string, Character>;
  guests: BandGuest[];
  catalog: CatalogOverrides;
  /** Null until a class is first written. */
  lore: BandLore | null;
}

export const EMPTY_STATE: BandState = { title: null, subtitle: null, segments: null, characters: {}, guests: [], catalog: {}, lore: null };

export const LIMITS = {
  title: 80,
  subtitle: 140,
  name: 60,
  charTitle: 80,
  section: 4000,
  note: 4000,
  moods: 6,
  moodWord: 24,
  segments: 80,
  guests: 40,
  guestSongs: 25,
  guestArtists: 10,
  label: 60,
  hint: 200,
  premise: 2000,
  threads: 8,
  thread: 400,
  lore: 700,
  anchors: 14,
  anchor: 700,
};

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ID_RE = /^[a-z0-9-]{1,40}$/;

export const isMonth = (v: unknown): v is string => typeof v === 'string' && MONTH_RE.test(v);
export const isDay = (v: unknown): v is string =>
  typeof v === 'string' && DAY_RE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
export const isSegmentId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v);

/** Text from the user: trimmed, control characters gone, at most `max` characters. */
export function cleanText(v: unknown, max: number, multiline = false): string {
  if (typeof v !== 'string') return '';
  const t = multiline ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '') : v.replace(/[\u0000-\u001f\u007f]+/g, ' ');
  return t.trim().slice(0, max);
}

/** A small, stable hash of a string (FNV-1a). */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Before the LLM (or the user) has said otherwise: a look and room chosen from the id. */
export function defaultCharacter(id: string): Character {
  const h = hashString(id);
  const r = (salt: number, n: number) => ((h ^ Math.imul(salt + 1, 2654435761)) >>> 0) % n;
  return {
    name: '',
    title: '',
    instrument: INSTRUMENTS[r(1, INSTRUMENTS.length)].id,
    look: {
      outfit: OUTFITS[r(2, OUTFITS.length)].id,
      hair: HAIR_STYLES[r(3, HAIR_STYLES.length)].id,
      hairColor: HAIR_COLORS[r(4, 8)].id, // natural colours first
      accessory: r(5, 3) === 0 ? 'none' : ACCESSORIES[r(6, ACCESSORIES.length)].id,
      skin: r(7, SKIN_TONES.length),
      build: BUILDS[r(15, BUILDS.length)].id,
      height: HEIGHTS[r(16, HEIGHTS.length)].id,
      bottom: BOTTOMS[r(17, BOTTOMS.length)].id,
      shoes: SHOES[r(18, SHOES.length)].id,
      layer: 'none',
      pattern: 'plain',
      facialHair: 'none',
      hairColor2: 'none',
      model: 'classic',
      finish: 'album',
      extras: [],
    },
    scene: {
      kit: KITS[r(8, KITS.length)].id,
      modifiers: cleanModifiers([
        MODIFIER_GROUPS[0].items[r(9, 4)].id,
        MODIFIER_GROUPS[1].items[r(10, 3) === 0 ? r(11, MODIFIER_GROUPS[1].items.length) : 0].id,
        MODIFIER_GROUPS[2].items[r(12, MODIFIER_GROUPS[2].items.length)].id,
        MODIFIER_GROUPS[3].items[r(13, MODIFIER_GROUPS[3].items.length)].id,
        MODIFIER_GROUPS[3].items[r(14, MODIFIER_GROUPS[3].items.length)].id,
      ]),
    },
    moods: [],
    sections: { who: '', life: '', music: '', ending: '' },
    note: '',
    edited: [],
    drafted_at: null,
    draft_error: null,
  };
}

function cleanMoods(v: unknown): [string, number][] {
  if (!Array.isArray(v)) return [];
  const out: [string, number][] = [];
  for (const m of v) {
    const word = cleanText(Array.isArray(m) ? m[0] : (m as { word?: unknown })?.word, LIMITS.moodWord).toLowerCase();
    const n = Math.round(Number(Array.isArray(m) ? m[1] : (m as { level?: unknown })?.level));
    if (!word || out.some(([w]) => w === word)) continue;
    out.push([word, Number.isFinite(n) ? Math.min(5, Math.max(1, n)) : 3]);
    if (out.length >= LIMITS.moods) break;
  }
  return out;
}

/**
 * A character from anywhere (the database, a backup, a PATCH merged over
 * the stored one, the LLM): every field present and valid, falling back to
 * `base` field by field.
 */
export function sanitizeCharacter(raw: unknown, base: Character): Character {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const look = (r.look && typeof r.look === 'object' ? r.look : {}) as Record<string, unknown>;
  const scene = (r.scene && typeof r.scene === 'object' ? r.scene : {}) as Record<string, unknown>;
  const sections = (r.sections && typeof r.sections === 'object' ? r.sections : {}) as Record<string, unknown>;
  const text = (v: unknown, max: number, fallback: string, multiline = false) => (typeof v === 'string' ? cleanText(v, max, multiline) : fallback);
  const skin = Number(look.skin);
  const parts = Object.fromEntries(
    (Object.keys(LOOK_KINDS) as LookPart[]).map((k) => [k, inCatalog(LOOK_KINDS[k], look[k]) ? look[k] : base.look[k]]),
  ) as Record<LookPart, string>;
  return {
    name: text(r.name, LIMITS.name, base.name),
    title: text(r.title, LIMITS.charTitle, base.title),
    instrument: inCatalog('instruments', r.instrument) ? r.instrument : base.instrument,
    look: {
      ...parts,
      hairColor2: look.hairColor2 === 'none' || inCatalog('hairColors', look.hairColor2) ? look.hairColor2 : base.look.hairColor2,
      extras: cleanExtras(Array.isArray(look.extras) ? look.extras : base.look.extras, parts.accessory),
      skin: Number.isInteger(skin) && skin >= 0 && skin < SKIN_TONES.length ? skin : base.look.skin,
    },
    scene: {
      kit: inCatalog('kits', scene.kit) ? scene.kit : base.scene.kit,
      modifiers: Array.isArray(scene.modifiers) ? cleanModifiers(scene.modifiers) : base.scene.modifiers,
    },
    moods: Array.isArray(r.moods) ? cleanMoods(r.moods) : base.moods,
    sections: Object.fromEntries(
      STORY_SECTIONS.map(({ id }) => [id, text(sections[id], LIMITS.section, base.sections[id], true)]),
    ) as Record<StorySectionId, string>,
    note: text(r.note, LIMITS.note, base.note, true),
    edited: Array.isArray(r.edited)
      ? CHARACTER_FIELDS.filter((f) => (r.edited as unknown[]).includes(f))
      : base.edited,
    drafted_at: typeof r.drafted_at === 'string' && !Number.isNaN(Date.parse(r.drafted_at)) ? r.drafted_at : r.drafted_at === null ? null : base.drafted_at,
    draft_error: typeof r.draft_error === 'string' ? r.draft_error.slice(0, 300) : r.draft_error === null ? null : base.draft_error,
  };
}

/** Which fields a PATCH from the user changes (and so become theirs). */
export function editedFieldsOf(patch: Record<string, unknown>): CharacterField[] {
  const out: CharacterField[] = [];
  for (const f of ['name', 'title', 'instrument', 'look', 'scene', 'moods'] as const) if (f in patch) out.push(f);
  const sections = patch.sections && typeof patch.sections === 'object' ? (patch.sections as Record<string, unknown>) : {};
  for (const { id } of STORY_SECTIONS) if (id in sections) out.push(id);
  return out;
}

/**
 * Segments as the user left them: sorted, unique months, unique ids, and
 * never two interludes in a row (they merge). Null when there are none.
 */
export function sanitizeSegments(v: unknown): BandSegment[] | null {
  if (!Array.isArray(v)) return null;
  const seen = new Set<string>();
  const months = new Set<string>();
  const out: BandSegment[] = [];
  for (const s of v.slice(0, LIMITS.segments * 2)) {
    const r = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
    if (!isSegmentId(r.id) || !isMonth(r.start) || seen.has(r.id) || months.has(r.start)) continue;
    seen.add(r.id);
    months.add(r.start);
    out.push({ id: r.id, start: r.start, kind: r.kind === 'interlude' ? 'interlude' : 'era' });
  }
  out.sort((a, b) => a.start.localeCompare(b.start));
  const merged = out.filter((s, i) => !(s.kind === 'interlude' && out[i - 1]?.kind === 'interlude'));
  return merged.length ? merged.slice(0, LIMITS.segments) : null;
}

export function sanitizeGuest(v: unknown): BandGuest | null {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  if (!isSegmentId(r.id) || !isDay(r.from) || !isDay(r.to)) return null;
  const [from, to] = r.from <= r.to ? [r.from, r.to] : [r.to, r.from];
  const songs = Array.isArray(r.songs)
    ? [...new Set(r.songs.filter((s): s is string => typeof s === 'string' && s.length > 0 && s.length <= 500))].slice(0, LIMITS.guestSongs)
    : [];
  const artists = Array.isArray(r.artists)
    ? [...new Set(r.artists.map((a) => cleanText(a, 200)).filter(Boolean))].slice(0, LIMITS.guestArtists)
    : [];
  if (songs.length === 0 && artists.length === 0) return null;
  return { id: r.id, from, to, songs, artists };
}

export function sanitizeCatalog(v: unknown): CatalogOverrides {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const out: CatalogOverrides = {};
  for (const kind of Object.keys(CATALOG) as CatalogKind[]) {
    const items = (r[kind] && typeof r[kind] === 'object' ? r[kind] : {}) as Record<string, unknown>;
    const kept: Record<string, CatalogOverride> = {};
    for (const [id, o] of Object.entries(items)) {
      if (!inCatalog(kind, id) || !o || typeof o !== 'object') continue;
      const oo = o as Record<string, unknown>;
      const entry: CatalogOverride = {};
      if (oo.off === true) entry.off = true;
      const label = cleanText(oo.label, LIMITS.label);
      if (label) entry.label = label;
      const hint = cleanText(oo.hint, LIMITS.hint);
      if (hint) entry.hint = hint;
      if (Object.keys(entry).length) kept[id] = entry;
    }
    if (Object.keys(kept).length) out[kind] = kept;
  }
  return out;
}

/** The plan for the class, from the LLM or the database; null when there's nothing usable in it. */
export function sanitizeLore(v: unknown): BandLore | null {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const premise = cleanText(r.premise, LIMITS.premise, true);
  if (!premise) return null;
  const threads = (Array.isArray(r.threads) ? r.threads : []).map((t) => cleanText(t, LIMITS.thread)).filter(Boolean).slice(0, LIMITS.threads);
  const members: Record<string, LoreEntry> = {};
  const raw = (r.members && typeof r.members === 'object' ? r.members : {}) as Record<string, unknown>;
  for (const [id, m] of Object.entries(raw).slice(0, LIMITS.segments + LIMITS.guests)) {
    if (!isSegmentId(id) || !m || typeof m !== 'object') continue;
    const e = m as Record<string, unknown>;
    members[id] = {
      name: cleanText(e.name, LIMITS.name),
      setting: cleanText(e.setting, LIMITS.lore),
      arc: cleanText(e.arc, LIMITS.lore),
      twist: cleanText(e.twist, LIMITS.lore),
      ties: cleanText(e.ties, LIMITS.lore),
      anchors: (Array.isArray(e.anchors) ? e.anchors : []).map((a) => cleanText(a, LIMITS.anchor)).filter(Boolean).slice(0, LIMITS.anchors),
    };
  }
  return { premise, threads, members };
}

/** The whole document, from the database or a backup. */
export function sanitizeState(v: unknown): BandState {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const characters: Record<string, Character> = {};
  const raw = (r.characters && typeof r.characters === 'object' ? r.characters : {}) as Record<string, unknown>;
  for (const [id, c] of Object.entries(raw).slice(0, LIMITS.segments + LIMITS.guests + 40)) {
    if (isSegmentId(id)) characters[id] = sanitizeCharacter(c, defaultCharacter(id));
  }
  const guests: BandGuest[] = [];
  for (const g of Array.isArray(r.guests) ? r.guests.slice(0, LIMITS.guests) : []) {
    const clean = sanitizeGuest(g);
    if (clean && !guests.some((x) => x.id === clean.id)) guests.push(clean);
  }
  return {
    title: cleanText(r.title, LIMITS.title) || null,
    subtitle: cleanText(r.subtitle, LIMITS.subtitle) || null,
    segments: sanitizeSegments(r.segments),
    characters,
    guests,
    catalog: sanitizeCatalog(r.catalog),
    lore: sanitizeLore(r.lore),
  };
}

/** A character's stored state, or its defaults. */
export const characterOf = (state: BandState, id: string): Character => state.characters[id] ?? defaultCharacter(id);

/** The month after YYYY-MM. */
export function nextMonth(m: string): string {
  const [y, mo] = m.split('-').map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
}

/** Months from a to b, inclusive (empty when b < a). */
export function monthRange(a: string, b: string): string[] {
  const out: string[] = [];
  for (let m = a; m <= b && out.length < 2400; m = nextMonth(m)) out.push(m);
  return out;
}

/** A fresh segment id not in `taken`, based on its month. */
export function segmentIdFor(start: string, taken: Set<string>): string {
  const base = `e-${start}`;
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

/** A catalog list with the user's labels and hints, and whether each is switched off for the LLM. */
export function effectiveItems(kind: CatalogKind, overrides: CatalogOverrides): (CatalogItem & { off: boolean })[] {
  const o = overrides[kind] ?? {};
  return CATALOG[kind].map((item) => ({
    ...item,
    label: o[item.id]?.label ?? item.label,
    hint: o[item.id]?.hint ?? item.hint,
    off: o[item.id]?.off === true,
  }));
}
