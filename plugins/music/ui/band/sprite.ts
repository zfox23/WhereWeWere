/**
 * Band Class — a student as a pixel sprite (24×30), drawn in code from their
 * look, instrument and moods, in colours taken from their top album's art.
 * Four-step idle animation; the pose follows the moods (bright ones bounce
 * and smile, low ones droop, calm ones sway with their eyes shut now and then).
 * While their song is heard they dance to its beat instead (see hopOf).
 */

import { HAIR_COLORS, SKIN_TONES } from '../../band/catalog';
import type { Character } from '../../band/state';
import { Px, hex, luminance, mix, shade, type RGB } from './pixel';
import type { Groove } from './tempo';

export const SPRITE_W = 24;
export const SPRITE_H = 30;

export interface Palette {
  /** Outfit. */
  primary: RGB;
  /** Trim, inner shirt, ties. */
  secondary: RGB;
  /** Instruments and small things. */
  accent: RGB;
}

export type Pose = 'bright' | 'low' | 'calm';

const BRIGHT = /happ|joy|excit|euphor|giddy|play|energ|bold|confid|free|wild|hope|carefree|ecsta|upbeat|alive|elat|thrill|proud|fierce|loud|party|restless|buzz/;
const LOW = /sad|melanch|wistful|lonel|heartbr|blue|tired|griev|anxi|lost|numb|homesick|nostalg|weary|bitter|angst|ache|gloom|moody|broken|heavy|drift/;

/** Which way the moods lean, weighted by strength. */
export function poseOf(moods: [string, number][]): Pose {
  let bright = 0;
  let low = 0;
  let calm = 0;
  for (const [word, n] of moods) {
    if (BRIGHT.test(word)) bright += n;
    else if (LOW.test(word)) low += n;
    else calm += n * 0.8;
  }
  if (bright > low && bright > calm) return 'bright';
  if (low > bright && low >= calm) return 'low';
  return 'calm';
}

const INK: RGB = [34, 28, 40];
const WOOD: RGB = hex('#b7763d');
const DARK_WOOD: RGB = hex('#7a4522');
const GOLD: RGB = hex('#e2b448');
const SILVER: RGB = hex('#c9ced6');
const DENIM: RGB = hex('#4a6fa5');
const PANTS: RGB = hex('#363d55');

interface Frame {
  /** Upper-body lift (negative = up). */
  body: number;
  /** Whole-sprite lift. */
  all: number;
  blink: boolean;
  /** 0..3, for strumming, bows and sticks. */
  beat: number;
}

const frac = (x: number) => x - Math.floor(x);
const dancing = (g?: Groove | null): g is Groove => !!g && g.amount > 0.03 && Number.isFinite(g.phase);

/**
 * How many pixels a dancing student is off the ground: a hop each beat,
 * landing on it, higher the louder they're heard. The caller lifts the
 * sprite by this (so nothing on its top edge is cut off).
 */
export function hopOf(g?: Groove | null): number {
  if (!dancing(g)) return 0;
  const height = g.amount >= 0.45 ? 2 : 1;
  return Math.round(Math.sin(Math.PI * frac(g.phase)) * height);
}

function frameOf(pose: Pose, tick: number, seed: number, groove?: Groove | null): Frame {
  const beat = tick % 4;
  const blink = (tick + seed) % 23 === 0 || (pose === 'calm' && (tick + seed) % 31 < 3);
  // Dancing: a squash as they land on the beat, and strums in eighth notes.
  if (dancing(groove)) return { body: frac(groove.phase) < 0.15 ? 1 : 0, all: 0, blink, beat: Math.floor(groove.phase * 2) & 3 };
  if (pose === 'bright') return { body: 0, all: beat === 1 || beat === 3 ? -1 : 0, blink, beat };
  if (pose === 'low') return { body: Math.floor(tick / 3) % 2, all: 0, blink, beat: Math.floor(tick / 2) % 4 };
  return { body: beat >= 2 ? 1 : 0, all: 0, blink, beat };
}

/** Draw a student. `tick` advances the idle animation; `groove`, while their song plays, makes them dance to it. */
export function drawSprite(c: Character, pal: Palette, tick = 0, seed = 0, groove?: Groove | null): Px {
  const p = new Px(SPRITE_W, SPRITE_H);
  const pose = poseOf(c.moods);
  const f = frameOf(pose, tick, seed, groove);
  const skin = hex(SKIN_TONES[c.look.skin] ?? SKIN_TONES[2]);
  const hair = hex(HAIR_COLORS.find((h) => h.id === c.look.hairColor)?.hex ?? '#4a2f22');
  const headDrop = pose === 'low' ? 1 : 0;

  // Legs and shoes don't move with the breath.
  p.oy = f.all;
  drawLegs(p, c.look.outfit, pal, skin);
  p.oy = f.all + f.body;
  drawHairBack(p, c.look.hair, hair, headDrop);
  drawTorso(p, c.look.outfit, pal, skin);
  drawHead(p, skin, headDrop);
  drawFace(p, pose, f, skin, headDrop);
  drawHairFront(p, c.look.hair, hair, pal, headDrop);
  drawAccessory(p, c.look.accessory, pal, hair, headDrop);
  drawInstrument(p, c.instrument, pal, skin, f);
  return p;
}

function drawLegs(p: Px, outfit: string, pal: Palette, skin: RGB) {
  const pants = outfit === 'jumpsuit' || outfit === 'overalls' || outfit === 'band-uniform' ? shade(pal.primary, -0.15) : PANTS;
  const bare = outfit === 'dress' || outfit === 'robe';
  const leg = bare ? skin : pants;
  p.rect(9, 20, 3, 7, leg);
  p.rect(12, 20, 3, 7, leg);
  if (!bare) p.rect(12, 21, 1, 6, shade(leg, -0.25));
  const shoe = outfit === 'band-uniform' || outfit === 'suit' ? INK : shade(pal.secondary, -0.35);
  p.rect(8, 27, 4, 2, shoe);
  p.rect(12, 27, 4, 2, shoe);
}

function drawTorso(p: Px, outfit: string, pal: Palette, skin: RGB) {
  const pr = pal.primary;
  const se = pal.secondary;
  const dark = shade(pr, -0.3);
  let body = pr;
  let sleeve: RGB | null = pr; // full sleeves; null = bare arms
  let short = false;
  switch (outfit) {
    case 'denim-jacket':
      body = DENIM;
      sleeve = DENIM;
      break;
    case 'leather-jacket':
      body = hex('#2b2a33');
      sleeve = body;
      break;
    case 'suit':
      body = shade(pr, -0.45);
      sleeve = body;
      break;
    case 'tank':
      sleeve = null;
      break;
    case 'tee':
    case 'overalls':
      short = true;
      if (outfit === 'overalls') body = se;
      sleeve = body;
      break;
    case 'dress':
      short = true;
      break;
  }
  // Neck, torso, arms, hands.
  p.rect(11, 11, 2, 1, skin);
  p.rect(8, 12, 8, 8, body);
  p.rect(8, 19, 8, 1, shade(body, -0.2));
  const arm = (x: number) => {
    if (!sleeve) p.rect(x, 12, 2, 7, skin);
    else if (short) {
      p.rect(x, 12, 2, 3, sleeve);
      p.rect(x, 15, 2, 4, skin);
    } else p.rect(x, 12, 2, 7, sleeve);
    p.rect(x, 19, 2, 1, skin);
  };
  arm(6);
  arm(16);
  // Details.
  switch (outfit) {
    case 'hoodie':
      p.rect(9, 11, 6, 1, dark);
      p.set(10, 13, se);
      p.set(10, 14, se);
      p.set(13, 13, se);
      p.set(13, 14, se);
      p.rect(9, 17, 6, 2, shade(pr, -0.12));
      break;
    case 'denim-jacket':
    case 'leather-jacket':
    case 'cardigan':
      p.rect(10, 12, 4, 8, outfit === 'cardigan' ? se : pr);
      if (outfit === 'cardigan') {
        p.rect(8, 12, 2, 8, pr);
        p.rect(14, 12, 2, 8, pr);
        p.set(9, 14, se);
        p.set(9, 16, se);
      }
      if (outfit === 'leather-jacket') p.line(13, 12, 13, 19, SILVER);
      break;
    case 'suit':
      p.rect(10, 12, 4, 4, [235, 235, 235]);
      p.rect(11, 12, 2, 6, se);
      p.set(11, 18, shade(se, -0.2));
      break;
    case 'overalls':
      p.rect(9, 15, 6, 5, pr);
      p.rect(9, 12, 1, 3, pr);
      p.rect(14, 12, 1, 3, pr);
      p.set(9, 15, GOLD);
      p.set(14, 15, GOLD);
      break;
    case 'sweater':
      p.rect(8, 15, 8, 2, se);
      p.rect(6, 15, 2, 2, se);
      p.rect(16, 15, 2, 2, se);
      break;
    case 'jumpsuit':
      p.rect(8, 18, 8, 1, se);
      p.set(12, 13, se);
      p.set(12, 15, se);
      break;
    case 'tank':
      p.rect(10, 12, 4, 1, skin);
      break;
    case 'dress':
      p.rect(7, 20, 10, 2, pr);
      p.rect(6, 22, 12, 2, pr);
      p.rect(6, 23, 12, 1, se);
      p.rect(8, 18, 8, 1, se);
      break;
    case 'raincoat':
      p.rect(8, 20, 8, 3, pr);
      p.rect(12, 12, 1, 11, dark);
      p.set(11, 14, se);
      p.set(11, 17, se);
      p.set(11, 20, se);
      break;
    case 'robe':
      p.rect(8, 20, 8, 5, pr);
      p.rect(8, 18, 8, 1, se);
      p.line(10, 12, 12, 17, dark);
      break;
    case 'band-uniform':
      p.line(8, 12, 15, 19, [240, 240, 240]);
      p.line(15, 12, 8, 19, [240, 240, 240]);
      p.rect(6, 12, 2, 1, GOLD);
      p.rect(16, 12, 2, 1, GOLD);
      p.set(12, 13, GOLD);
      p.set(12, 17, GOLD);
      break;
    case 'flannel':
      for (let y = 12; y < 20; y++) for (let x = 6; x < 18; x++) if ((x % 3 === 0 || y % 3 === 0) && p.get(x, y)) p.set(x, y, mix(pr, se, 0.6));
      break;
  }
}

function drawHead(p: Px, skin: RGB, drop: number) {
  p.rect(8, 3 + drop, 8, 8, skin);
  p.rect(8, 3 + drop, 1, 1, [0, 0, 0], 0); // keep corners square
  p.set(8, 10 + drop, shade(skin, -0.12));
  p.set(15, 10 + drop, shade(skin, -0.12));
  // Ears.
  p.set(7, 7 + drop, shade(skin, -0.08));
  p.set(16, 7 + drop, shade(skin, -0.08));
}

function drawFace(p: Px, pose: Pose, f: Frame, skin: RGB, drop: number) {
  const y = 7 + drop;
  if (f.blink) {
    p.rect(9, y, 2, 1, INK);
    p.rect(13, y, 2, 1, INK);
  } else {
    const look = pose === 'low' ? 1 : 0;
    p.set(10, y + look, INK);
    p.set(13, y + look, INK);
    // On deep skin tones the eyes need whites to read.
    if (luminance(skin) < 0.45) {
      p.set(9, y + look, [236, 230, 222]);
      p.set(14, y + look, [236, 230, 222]);
    }
  }
  const m = 9 + drop;
  if (pose === 'bright') {
    p.set(10, m, INK);
    p.rect(11, m + 1, 2, 1, INK);
    p.set(13, m, INK);
    p.set(9, m - 1, [230, 120, 120], 0.45);
    p.set(14, m - 1, [230, 120, 120], 0.45);
  } else if (pose === 'low') {
    p.rect(11, m, 2, 1, INK);
    p.set(10, m + 1, INK);
    p.set(13, m + 1, INK);
  } else {
    p.rect(11, m, 2, 1, shade(INK, 0.2));
  }
}

function drawHairBack(p: Px, style: string, hair: RGB, drop: number) {
  const d = shade(hair, -0.2);
  switch (style) {
    case 'long':
      p.rect(7, 5 + drop, 10, 12, d);
      break;
    case 'afro':
      p.circle(12, 6 + drop, 6, hair);
      break;
    case 'ponytail':
      p.rect(16, 5 + drop, 2, 8, d);
      p.set(17, 13 + drop, d);
      break;
    case 'bob':
      p.rect(7, 5 + drop, 10, 6, d);
      break;
  }
}

function drawHairFront(p: Px, style: string, hair: RGB, pal: Palette, drop: number) {
  const y = drop;
  const hi = shade(hair, 0.18);
  const top = () => {
    p.rect(8, 2 + y, 8, 2, hair);
    p.rect(8, 4 + y, 1, 2, hair);
    p.rect(15, 4 + y, 1, 2, hair);
    p.rect(9, 2 + y, 3, 1, hi);
  };
  switch (style) {
    case 'short':
      top();
      p.rect(9, 4 + y, 3, 1, hair);
      break;
    case 'buzz':
      p.rect(8, 2 + y, 8, 2, hair, 0.75);
      break;
    case 'bob':
      top();
      p.rect(7, 4 + y, 2, 7, hair);
      p.rect(15, 4 + y, 2, 7, hair);
      p.rect(9, 4 + y, 6, 1, hair);
      break;
    case 'long':
      top();
      p.rect(7, 4 + y, 1, 12, hair);
      p.rect(16, 4 + y, 1, 12, hair);
      p.rect(12, 4 + y, 3, 1, hair);
      break;
    case 'ponytail':
      top();
      p.rect(13, 4 + y, 2, 1, hair);
      p.set(16, 5 + y, pal.secondary);
      break;
    case 'bun':
      top();
      p.circle(12, 1 + y, 2, hair);
      p.set(11, 0 + y, hi);
      break;
    case 'curly':
      for (let x = 8; x <= 15; x += 2) p.circle(x + 0.5, 3 + y, 1, x % 4 === 0 ? hi : hair);
      p.rect(7, 4 + y, 2, 4, hair);
      p.rect(15, 4 + y, 2, 4, hair);
      break;
    case 'afro':
      p.rect(8, 2 + y, 8, 2, hair);
      p.set(10, 1 + y, hi);
      p.set(13, 2 + y, hi);
      break;
    case 'mohawk':
      p.rect(11, 0 + y, 2, 4, hair);
      p.set(11, 0 + y, hi);
      p.rect(8, 3 + y, 8, 1, hair, 0.4);
      break;
    case 'pigtails':
      top();
      p.rect(5, 6 + y, 2, 6, hair);
      p.rect(17, 6 + y, 2, 6, hair);
      p.set(6, 6 + y, pal.secondary);
      p.set(17, 6 + y, pal.secondary);
      break;
    case 'braids':
      top();
      for (let k = 0; k < 9; k++) {
        const c = k % 2 ? shade(hair, -0.2) : hair;
        p.set(7, 7 + y + k, c);
        p.set(16, 7 + y + k, c);
      }
      break;
    case 'spiky':
      for (let x = 8; x <= 15; x++) p.rect(x, (x % 2 ? 0 : 1) + y, 1, 3, x % 3 ? hair : hi);
      p.rect(8, 3 + y, 8, 1, hair);
      break;
    default:
      top();
  }
}

function drawAccessory(p: Px, id: string, pal: Palette, hair: RGB, drop: number) {
  const y = drop;
  const se = pal.secondary;
  switch (id) {
    case 'glasses':
      p.rect(9, 6 + y, 3, 1, INK);
      p.rect(12, 6 + y, 3, 1, INK);
      p.set(9, 7 + y, INK);
      p.set(11, 7 + y, INK);
      p.set(12, 7 + y, INK);
      p.set(14, 7 + y, INK);
      break;
    case 'sunglasses':
      p.rect(9, 6 + y, 6, 2, INK);
      p.set(10, 6 + y, [120, 120, 140]);
      break;
    case 'headphones':
      p.rect(8, 1 + y, 8, 1, INK);
      p.set(7, 2 + y, INK);
      p.set(16, 2 + y, INK);
      p.rect(6, 5 + y, 2, 4, pal.accent);
      p.rect(16, 5 + y, 2, 4, pal.accent);
      break;
    case 'beanie':
      p.rect(8, 1 + y, 8, 3, se);
      p.rect(8, 3 + y, 8, 1, shade(se, -0.25));
      p.circle(12, 0 + y, 1, shade(se, 0.3));
      break;
    case 'cap':
      p.rect(8, 1 + y, 8, 3, se);
      p.rect(14, 3 + y, 5, 1, shade(se, -0.25));
      break;
    case 'bow':
      p.rect(14, 1 + y, 4, 2, pal.accent);
      p.set(16, 1 + y, shade(pal.accent, -0.3));
      break;
    case 'flower-crown':
      for (let x = 8; x <= 15; x += 2) p.set(x, 2 + y, x % 4 ? hex('#f2a7c3') : hex('#f7e27a'));
      for (let x = 9; x <= 15; x += 2) p.set(x, 2 + y, hex('#6fb36b'));
      break;
    case 'scarf':
      p.rect(8, 11, 8, 2, se);
      p.rect(13, 13, 2, 3, se);
      p.set(13, 16, shade(se, -0.25));
      break;
    case 'bandana':
      p.rect(8, 3 + y, 8, 1, se);
      p.set(16, 4 + y, se);
      p.set(17, 5 + y, se);
      break;
    case 'earrings':
      p.set(7, 9 + y, GOLD);
      p.set(16, 9 + y, GOLD);
      break;
    case 'star-clips':
      p.set(9, 2 + y, hex('#ffe066'));
      p.set(14, 3 + y, hex('#ffe066'));
      break;
    case 'bucket-hat':
      p.rect(8, 0 + y, 8, 3, se);
      p.rect(6, 3 + y, 12, 1, shade(se, -0.2));
      break;
    case 'cowboy-hat': {
      const brown = hex('#8a5a33');
      p.rect(9, 0 + y, 6, 3, brown);
      p.rect(5, 3 + y, 14, 1, shade(brown, -0.15));
      p.rect(9, 2 + y, 6, 1, se);
      break;
    }
  }
  void hair;
}

/** Instruments are drawn over the body; hands go where they hold it. */
function drawInstrument(p: Px, id: string, pal: Palette, skin: RGB, f: Frame) {
  const hand = (x: number, y: number) => p.rect(x, y, 2, 1, skin);
  const acc = luminance(pal.accent) < 0.2 ? shade(pal.accent, 0.35) : pal.accent;
  const b = f.beat;
  switch (id) {
    case 'acoustic-guitar':
    case 'electric-guitar':
    case 'bass':
    case 'ukulele':
    case 'banjo': {
      const small = id === 'ukulele';
      const body = id === 'acoustic-guitar' ? WOOD : id === 'ukulele' ? hex('#d9a15c') : id === 'banjo' ? hex('#ece6d6') : acc;
      const r = small ? 2 : 3;
      p.line(14, 16, id === 'bass' ? 22 : small ? 19 : 21, id === 'bass' ? 8 : small ? 12 : 10, DARK_WOOD);
      p.line(14, 17, id === 'bass' ? 22 : small ? 19 : 21, id === 'bass' ? 9 : small ? 13 : 11, DARK_WOOD);
      p.ellipse(11, 17, r + 1, r, body);
      if (id === 'banjo') p.ellipse(11, 17, r + 1, r, DARK_WOOD, 0.25);
      if (id === 'electric-guitar' || id === 'bass') p.rect(10, 17, 3, 1, SILVER);
      else p.rect(11, 17, 2, 1, INK);
      hand(10, 15 + (b % 2));
      hand(id === 'bass' ? 19 : small ? 17 : 18, id === 'bass' ? 10 : small ? 13 : 12);
      break;
    }
    case 'violin':
      p.ellipse(15, 12, 2, 1, WOOD);
      p.line(17, 11, 21, 9, DARK_WOOD);
      p.line(12 + b, 16, 21 - b, 10 + b, [230, 225, 210]);
      hand(19, 10);
      hand(12 + b, 15);
      break;
    case 'cello':
      p.line(4, 10, 4, 28, DARK_WOOD);
      p.ellipse(4, 21, 3, 4, WOOD);
      p.set(4, 21, INK);
      p.line(1 + b, 19, 10 - b, 23, [230, 225, 210]);
      hand(4, 13);
      hand(8 - b, 20);
      break;
    case 'saxophone':
      p.line(12, 10, 12, 19, GOLD);
      p.line(13, 11, 13, 19, shade(GOLD, -0.15));
      p.ellipse(14, 20, 2, 1, GOLD);
      p.set(15, 18, shade(GOLD, 0.3));
      hand(10, 13);
      hand(12, 16);
      break;
    case 'trumpet':
      p.rect(13, 10, 7, 1, GOLD);
      p.rect(15, 11, 3, 1, shade(GOLD, -0.2));
      p.rect(20, 9, 1, 3, GOLD);
      p.rect(21, 8, 1, 5, shade(GOLD, 0.2));
      hand(15, 12);
      hand(17, 12);
      break;
    case 'trombone':
      p.rect(13, 10, 10, 1, GOLD);
      p.rect(14 + (b % 2), 12, 9, 1, GOLD);
      p.rect(22, 8, 2, 5, shade(GOLD, 0.2));
      hand(14, 11);
      hand(18 + (b % 2) * 2, 13);
      break;
    case 'flute':
      p.line(10, 10, 22, 8, SILVER);
      hand(15, 10);
      hand(19, 9);
      break;
    case 'clarinet':
      p.line(12, 10, 13, 20, INK);
      p.rect(12, 20, 3, 1, INK);
      hand(11, 13);
      hand(12, 17);
      break;
    case 'harp':
      p.line(18, 8, 18, 26, GOLD);
      p.line(18, 8, 23, 12, GOLD);
      p.line(23, 12, 23, 26, shade(GOLD, -0.2));
      for (let x = 19; x < 23; x++) p.line(x, 10 + (x - 18), x, 25, [245, 240, 220], 0.7);
      hand(16, 15 + (b % 2));
      hand(16, 19);
      break;
    case 'keyboard':
    case 'synth': {
      const top = id === 'synth' ? hex('#2a2a35') : INK;
      p.rect(3, 19, 18, 3, top);
      p.rect(4, 20, 16, 2, [240, 240, 240]);
      for (let x = 5; x < 20; x += 2) if (x % 7 !== 0) p.set(x, 20, INK);
      if (id === 'synth') {
        p.set(5, 19, acc);
        p.set(8, 19, hex('#76e0c0'));
        p.set(11, 19, acc);
      }
      p.line(5, 22, 4, 28, INK);
      p.line(18, 22, 19, 28, INK);
      hand(7 + (b % 2), 19);
      hand(14 - (b % 2), 19);
      break;
    }
    case 'keytar':
      for (let k = 0; k < 13; k++) {
        p.rect(6 + k, 20 - Math.round(k / 2), 1, 2, acc);
        if (k % 2 === 0) p.set(6 + k, 20 - Math.round(k / 2), [245, 245, 245]);
      }
      hand(8, 18);
      hand(16, 14 + (b % 2));
      break;
    case 'drums':
      p.circle(12, 24, 4, acc);
      p.circle(12, 24, 3, [240, 236, 226]);
      p.circle(12, 24, 1, acc);
      p.line(5, 12 - (b === 0 ? 2 : 0), 8, 18, WOOD);
      p.line(19, 12 - (b === 2 ? 2 : 0), 16, 18, WOOD);
      hand(7, 17);
      hand(15, 17);
      break;
    case 'snare':
      p.ellipse(12, 21, 5, 2, acc);
      p.rect(7, 20, 11, 1, SILVER);
      p.line(8, 14 - (b === 0 ? 2 : 0), 11, 19, WOOD);
      p.line(17, 14 - (b === 2 ? 2 : 0), 13, 19, WOOD);
      hand(9, 17);
      hand(14, 17);
      break;
    case 'tambourine':
      p.circle(19, 9 - (b % 2), 2, WOOD);
      p.circle(19, 9 - (b % 2), 1, [240, 230, 200]);
      p.set(17, 9 - (b % 2), SILVER);
      p.set(21, 9 - (b % 2), SILVER);
      hand(17, 12);
      break;
    case 'triangle':
      p.line(18, 9, 16, 13, SILVER);
      p.line(18, 9, 20, 13, SILVER);
      p.line(16, 13, 20, 13, SILVER);
      p.line(13, 12 + (b % 2), 16, 11, SILVER);
      hand(17, 8);
      hand(12, 12 + (b % 2));
      break;
    case 'xylophone':
      for (let k = 0; k < 7; k++) p.rect(4 + k * 2, 20 + (k % 2), 2, 3 - (k % 2), mix(acc, [255, 230, 120], k / 7));
      p.line(9, 16, 7 + b, 20, WOOD);
      hand(9, 17);
      hand(15, 17);
      break;
    case 'turntables':
      p.rect(2, 20, 20, 4, hex('#25232e'));
      p.circle(7, 21, 2, INK);
      p.circle(17, 21, 2, INK);
      p.set(7 + (b % 2 ? 1 : -1), 21, acc);
      p.set(17, 21 + (b % 2 ? 1 : -1), acc);
      hand(6, 19);
      hand(16, 19);
      break;
    case 'microphone':
      p.line(20, 28, 20, 12, SILVER);
      p.line(20, 12, 17, 11, SILVER);
      p.rect(15, 10, 2, 2, hex('#55545f'));
      hand(18, 16);
      break;
    case 'baton':
      p.line(18, 12, 21 + (b % 2), 7 - (b % 2), [245, 245, 245]);
      hand(17, 12);
      break;
    case 'chimes':
      p.rect(17, 8, 6, 1, WOOD);
      for (let k = 0; k < 4; k++) p.line(18 + k, 9, 18 + k, 12 + k + ((b + k) % 2), SILVER);
      hand(15, 12);
      break;
    case 'accordion': {
      const wv = b % 2;
      p.rect(7 - wv, 14, 10 + wv * 2, 6, hex('#b8323a'));
      for (let x = 9 - wv; x < 15 + wv; x += 2) p.rect(x, 14, 1, 6, hex('#2b2a33'));
      p.rect(6 - wv, 14, 2, 6, [240, 240, 240]);
      hand(5 - wv, 16);
      hand(17 + wv, 16);
      break;
    }
  }
}
