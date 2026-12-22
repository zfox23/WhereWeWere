/**
 * Band Class (a Data Toy) — everything a student can be made of: the scene
 * kits their room is built from, the modifiers on top, instruments, outfits,
 * hair and accessories. Pure data, shared by the server (the LLM chooses
 * from these ids) and the client (the pixel renderer draws them; pickers list
 * them).
 *
 * Each item has a `hint`, the LLM's guide for when it fits. The user can
 * switch items off (so the LLM won't pick them) and rewrite labels and hints
 * (see CatalogOverrides in state.ts).
 */

export interface CatalogItem {
  id: string;
  label: string;
  /** When it fits: read by the LLM. */
  hint: string;
}

export interface KitItem extends CatalogItem {
  indoor: boolean;
}

export const KITS: KitItem[] = [
  { id: 'bedroom', label: 'Bedroom studio', indoor: true, hint: 'a small room with a bed and a desk; staying in, making things, teenage or early-twenties feelings' },
  { id: 'rooftop', label: 'City rooftop', indoor: false, hint: 'a rooftop over a skyline; big-city life, nights out, ambition' },
  { id: 'beach', label: 'Beach', indoor: false, hint: 'sand, sea and sky; summers, holidays, coastal towns, ease' },
  { id: 'forest', label: 'Forest clearing', indoor: false, hint: 'tall trees; retreat, hiking, quiet, folk' },
  { id: 'cafe', label: 'Café', indoor: true, hint: 'a corner café with a counter; work, study, conversation, routine' },
  { id: 'train', label: 'Train carriage', indoor: true, hint: 'seats and windows on the move; commuting, travel, in-between times' },
  { id: 'stage', label: 'Concert stage', indoor: true, hint: 'a stage with lights; gigs, performing, confidence, loud music' },
  { id: 'observatory', label: 'Hilltop at night', indoor: false, hint: 'a hill under a huge sky with a telescope; wonder, ambient, space, solitude' },
  { id: 'cabin', label: 'Snowy cabin', indoor: true, hint: 'a log cabin with a fire; winters, cosiness, hibernating' },
  { id: 'desert', label: 'Desert road', indoor: false, hint: 'an open road through dry hills; road trips, freedom, restlessness' },
  { id: 'library', label: 'Library', indoor: true, hint: 'tall bookshelves; studying, archives, history, thinking' },
  { id: 'garden', label: 'Garden', indoor: false, hint: 'flowers and a fence; home, growing things, family, calm' },
  { id: 'subway', label: 'Subway platform', indoor: true, hint: 'a tiled platform; city routine, anonymity, rush' },
  { id: 'lighthouse', label: 'Lighthouse', indoor: false, hint: 'a lighthouse on rocks by the sea; guiding, waiting, weathering storms' },
  { id: 'diner', label: 'Diner', indoor: true, hint: 'booths and a neon sign; late nights, Americana, friends' },
  { id: 'harbor', label: 'Harbor', indoor: false, hint: 'boats at a quay; leaving, arriving, port cities, change' },
  { id: 'club', label: 'Dance club', indoor: true, hint: 'a light-up dance floor, a mirror ball and lasers; dance, EDM, house, trance, nights out' },
  { id: 'arcade', label: 'Arcade', indoor: true, hint: 'rows of game cabinets; games, chiptune, being a kid, friends, high scores' },
  { id: 'festival', label: 'Festival field', indoor: false, hint: 'a big stage across a field, a crowd and flags; festivals, summers, huge anthems, being part of a crowd' },
  { id: 'studio', label: 'Recording studio', indoor: true, hint: 'a mixing desk and a vocal booth; making music, producing, perfectionism, a breakthrough' },
  { id: 'carnival', label: 'Fairground', indoor: false, hint: 'a big wheel, striped tents and bulbs; fun, fairs, childhood, family days, nostalgia' },
  { id: 'space', label: 'Space station', indoor: true, hint: 'portholes onto stars and a planet; sci-fi, synths, escape, distance, big dreams' },
];

export interface ModifierGroup {
  id: 'time' | 'weather' | 'light' | 'props';
  label: string;
  /** How many of the group a scene may have. */
  max: number;
  items: CatalogItem[];
}

export const MODIFIER_GROUPS: ModifierGroup[] = [
  {
    id: 'time',
    label: 'Time of day',
    max: 1,
    items: [
      { id: 'dawn', label: 'Dawn', hint: 'beginnings, early starts, hope' },
      { id: 'day', label: 'Day', hint: 'ordinary, bright, busy' },
      { id: 'dusk', label: 'Dusk', hint: 'endings, nostalgia, golden hour' },
      { id: 'night', label: 'Night', hint: 'late listening, solitude, nightlife' },
    ],
  },
  {
    id: 'weather',
    label: 'Weather',
    max: 1,
    items: [
      { id: 'clear', label: 'Clear', hint: 'nothing in the air' },
      { id: 'rain', label: 'Rain', hint: 'melancholy, rainy cities, staying in' },
      { id: 'snow', label: 'Snow', hint: 'winter, stillness' },
      { id: 'fog', label: 'Fog', hint: 'uncertainty, dreaminess' },
      { id: 'fireflies', label: 'Fireflies', hint: 'summer nights, magic' },
      { id: 'petals', label: 'Falling petals', hint: 'spring, romance, new love' },
      { id: 'leaves', label: 'Falling leaves', hint: 'autumn, change, letting go' },
      { id: 'shooting-stars', label: 'Shooting stars', hint: 'wishes, big dreams' },
    ],
  },
  {
    id: 'light',
    label: 'Lighting',
    max: 1,
    items: [
      { id: 'natural', label: 'Natural', hint: 'plain light' },
      { id: 'warm', label: 'Warm lamplight', hint: 'cosy, safe, home' },
      { id: 'neon', label: 'Neon glow', hint: 'electronic, nightlife, synth' },
      { id: 'candle', label: 'Candlelight', hint: 'intimate, quiet, romantic' },
      { id: 'cool', label: 'Cool moonlight', hint: 'lonely, calm, blue' },
    ],
  },
  {
    id: 'props',
    label: 'Props',
    max: 4,
    items: [
      { id: 'plant', label: 'Potted plant', hint: 'growing, care' },
      { id: 'records', label: 'Record crate', hint: 'collecting music' },
      { id: 'poster', label: 'Band poster', hint: 'fandom' },
      { id: 'string-lights', label: 'String lights', hint: 'festive, dreamy' },
      { id: 'cat', label: 'Cat', hint: 'company, home' },
      { id: 'dog', label: 'Dog', hint: 'loyalty, walks, family' },
      { id: 'lamp', label: 'Floor lamp', hint: 'evenings in' },
      { id: 'neon-sign', label: 'Neon sign', hint: 'nightlife' },
      { id: 'telescope', label: 'Telescope', hint: 'curiosity, space' },
      { id: 'books', label: 'Stack of books', hint: 'study, reading' },
      { id: 'coffee', label: 'Coffee cup', hint: 'work, mornings' },
      { id: 'suitcase', label: 'Suitcase', hint: 'travel, moving' },
      { id: 'bicycle', label: 'Bicycle', hint: 'getting around, freedom' },
      { id: 'skateboard', label: 'Skateboard', hint: 'youth, rebellion' },
      { id: 'candles', label: 'Candles', hint: 'ritual, calm' },
      { id: 'radio', label: 'Radio', hint: 'old songs, background music' },
      { id: 'camera', label: 'Camera', hint: 'memories, travel' },
      { id: 'map', label: 'Map', hint: 'plans, journeys' },
      { id: 'cassettes', label: 'Cassette tapes', hint: 'mixtapes, nostalgia' },
      { id: 'turntable', label: 'Turntable', hint: 'DJing, vinyl' },
      { id: 'flowers', label: 'Flowers', hint: 'love, celebration' },
      { id: 'balloons', label: 'Balloons', hint: 'parties, joy, birthdays' },
    ],
  },
];

export const MODIFIERS: (CatalogItem & { group: ModifierGroup['id'] })[] = MODIFIER_GROUPS.flatMap((g) =>
  g.items.map((i) => ({ ...i, group: g.id })),
);

export const INSTRUMENTS: CatalogItem[] = [
  { id: 'acoustic-guitar', label: 'Acoustic guitar', hint: 'folk, singer-songwriter, indie' },
  { id: 'electric-guitar', label: 'Electric guitar', hint: 'rock, punk, indie' },
  { id: 'bass', label: 'Bass guitar', hint: 'groove, funk, steady' },
  { id: 'drums', label: 'Drum kit', hint: 'big rhythms, anthems' },
  { id: 'snare', label: 'Marching snare', hint: 'energy, momentum, exercise' },
  { id: 'keyboard', label: 'Keyboard', hint: 'pop, piano songs' },
  { id: 'keytar', label: 'Keytar', hint: 'synth-pop, electronic, 80s' },
  { id: 'synth', label: 'Synthesizer', hint: 'electronic, ambient' },
  { id: 'saxophone', label: 'Saxophone', hint: 'jazz, romance, late nights' },
  { id: 'trumpet', label: 'Trumpet', hint: 'brass, jazz, triumph' },
  { id: 'trombone', label: 'Trombone', hint: 'ska, brass bands, humour' },
  { id: 'violin', label: 'Violin', hint: 'classical, strings, drama' },
  { id: 'cello', label: 'Cello', hint: 'classical, soundtrack, depth' },
  { id: 'flute', label: 'Flute', hint: 'light, airy, nature' },
  { id: 'clarinet', label: 'Clarinet', hint: 'classical, klezmer, playful' },
  { id: 'harp', label: 'Harp', hint: 'dreamy, gentle, night' },
  { id: 'ukulele', label: 'Ukulele', hint: 'sunny, light-hearted' },
  { id: 'banjo', label: 'Banjo', hint: 'country, bluegrass' },
  { id: 'accordion', label: 'Accordion', hint: 'folk, European, wistful' },
  { id: 'tambourine', label: 'Tambourine', hint: 'joy, backup, gospel' },
  { id: 'triangle', label: 'Triangle', hint: 'small part, humble, tender' },
  { id: 'xylophone', label: 'Xylophone', hint: 'children, playful' },
  { id: 'turntables', label: 'Turntables', hint: 'hip-hop, DJ, dance' },
  { id: 'microphone', label: 'Microphone', hint: 'vocals, pop, rap, the lead' },
  { id: 'baton', label: 'Conductor’s baton', hint: 'classical, control, leading' },
  { id: 'chimes', label: 'Chimes', hint: 'meditation, calm, spa' },
];

export const OUTFITS: CatalogItem[] = [
  { id: 'tee', label: 'T-shirt', hint: 'casual' },
  { id: 'hoodie', label: 'Hoodie', hint: 'comfort, youth, staying in' },
  { id: 'denim-jacket', label: 'Denim jacket', hint: 'indie, road trips' },
  { id: 'leather-jacket', label: 'Leather jacket', hint: 'rock, rebellion' },
  { id: 'dress', label: 'Dress', hint: 'romance, occasions' },
  { id: 'overalls', label: 'Overalls', hint: 'work, crafts, gardening' },
  { id: 'suit', label: 'Suit', hint: 'career, formality, ambition' },
  { id: 'sweater', label: 'Sweater', hint: 'cosy, autumn' },
  { id: 'jumpsuit', label: 'Jumpsuit', hint: 'pilots, mechanics, space' },
  { id: 'cardigan', label: 'Cardigan', hint: 'gentle, bookish' },
  { id: 'tank', label: 'Tank top', hint: 'summer, gym' },
  { id: 'raincoat', label: 'Raincoat', hint: 'rainy places, explorers' },
  { id: 'robe', label: 'Robe', hint: 'rest, spa, night' },
  { id: 'band-uniform', label: 'Band uniform', hint: 'marching, discipline' },
  { id: 'flannel', label: 'Flannel shirt', hint: 'grunge, outdoors' },
];

export const HAIR_STYLES: CatalogItem[] = [
  { id: 'short', label: 'Short', hint: '' },
  { id: 'buzz', label: 'Buzz cut', hint: '' },
  { id: 'bob', label: 'Bob', hint: '' },
  { id: 'long', label: 'Long', hint: '' },
  { id: 'ponytail', label: 'Ponytail', hint: '' },
  { id: 'bun', label: 'Bun', hint: '' },
  { id: 'curly', label: 'Curly', hint: '' },
  { id: 'afro', label: 'Afro', hint: '' },
  { id: 'mohawk', label: 'Mohawk', hint: '' },
  { id: 'pigtails', label: 'Pigtails', hint: '' },
  { id: 'braids', label: 'Braids', hint: '' },
  { id: 'spiky', label: 'Spiky', hint: '' },
];

export const HAIR_COLORS: (CatalogItem & { hex: string })[] = [
  { id: 'black', label: 'Black', hex: '#231f24', hint: '' },
  { id: 'dark-brown', label: 'Dark brown', hex: '#4a2f22', hint: '' },
  { id: 'brown', label: 'Brown', hex: '#7a4b2c', hint: '' },
  { id: 'auburn', label: 'Auburn', hex: '#8f3b23', hint: '' },
  { id: 'ginger', label: 'Ginger', hex: '#c8662c', hint: '' },
  { id: 'blonde', label: 'Blonde', hex: '#e0bd6a', hint: '' },
  { id: 'platinum', label: 'Platinum', hex: '#efe6cf', hint: '' },
  { id: 'grey', label: 'Grey', hex: '#a3a3ab', hint: '' },
  { id: 'pink', label: 'Pink', hex: '#ec7fb2', hint: '' },
  { id: 'blue', label: 'Blue', hex: '#4f7fe0', hint: '' },
  { id: 'green', label: 'Green', hex: '#4fae6e', hint: '' },
  { id: 'purple', label: 'Purple', hex: '#8a5ad6', hint: '' },
];

export const ACCESSORIES: CatalogItem[] = [
  { id: 'none', label: 'None', hint: '' },
  { id: 'glasses', label: 'Glasses', hint: 'studious' },
  { id: 'sunglasses', label: 'Sunglasses', hint: 'cool, summer' },
  { id: 'headphones', label: 'Headphones', hint: 'always listening' },
  { id: 'beanie', label: 'Beanie', hint: 'cold, indie' },
  { id: 'cap', label: 'Cap', hint: 'sporty, casual' },
  { id: 'bow', label: 'Hair bow', hint: 'cute, pop' },
  { id: 'flower-crown', label: 'Flower crown', hint: 'festivals, spring' },
  { id: 'scarf', label: 'Scarf', hint: 'winter, travel' },
  { id: 'bandana', label: 'Bandana', hint: 'rebel, outdoors' },
  { id: 'earrings', label: 'Earrings', hint: 'style' },
  { id: 'star-clips', label: 'Star hair clips', hint: 'dreamy, playful' },
  { id: 'bucket-hat', label: 'Bucket hat', hint: 'festivals, 90s' },
  { id: 'cowboy-hat', label: 'Cowboy hat', hint: 'country, the West' },
];

/** Skin tones, light to deep. */
export const SKIN_TONES = ['#f6d7c3', '#eec1a0', '#d9a07a', '#b97a52', '#8d5636', '#5e3a26'];

/** The sections of a student's story, in page order. */
export const STORY_SECTIONS = [
  { id: 'who', label: 'Who they are in class' },
  { id: 'life', label: 'Their life outside class' },
  { id: 'music', label: 'Why this music' },
  { id: 'ending', label: 'How their chapter ends' },
] as const;
export type StorySectionId = (typeof STORY_SECTIONS)[number]['id'];

export type CatalogKind = 'kits' | 'modifiers' | 'instruments' | 'outfits' | 'hair' | 'hairColors' | 'accessories';

export const CATALOG: Record<CatalogKind, CatalogItem[]> = {
  kits: KITS,
  modifiers: MODIFIERS,
  instruments: INSTRUMENTS,
  outfits: OUTFITS,
  hair: HAIR_STYLES,
  hairColors: HAIR_COLORS,
  accessories: ACCESSORIES,
};

const idSets = Object.fromEntries(Object.entries(CATALOG).map(([k, items]) => [k, new Set(items.map((i) => i.id))])) as Record<
  CatalogKind,
  Set<string>
>;

export function inCatalog(kind: CatalogKind, id: unknown): id is string {
  return typeof id === 'string' && idSets[kind].has(id);
}

export function modifierGroupOf(id: string): ModifierGroup['id'] | null {
  return MODIFIERS.find((m) => m.id === id)?.group ?? null;
}

/** Keep the modifiers that exist, at most `max` per group (first wins). */
export function cleanModifiers(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const counts = new Map<string, number>();
  const out: string[] = [];
  for (const id of ids) {
    const group = typeof id === 'string' ? modifierGroupOf(id) : null;
    if (!group || out.includes(id as string)) continue;
    const max = MODIFIER_GROUPS.find((g) => g.id === group)!.max;
    if ((counts.get(group) ?? 0) >= max) continue;
    counts.set(group, (counts.get(group) ?? 0) + 1);
    out.push(id as string);
  }
  return out;
}
