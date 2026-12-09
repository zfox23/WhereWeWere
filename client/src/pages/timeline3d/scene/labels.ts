/**
 * Text in the 3D scene: canvas-drawn sprites (no font files needed), and
 * CSS colors turned into three.js colors.
 */

import * as THREE from 'three';

export interface LabelStyle {
  color?: string;
  /** Font size in canvas pixels (the sprite is scaled to `height` anyway). */
  fontPx?: number;
  weight?: number;
  /** Pill background behind the text. */
  background?: string | null;
  /** A soft outline round the letters in this colour, for legibility without a box. */
  halo?: string | null;
  /** Height of the sprite in world units. */
  height?: number;
  /** Horizontal anchor: 0 = text starts at the position, 0.5 = centred, 1 = ends there. */
  anchorX?: number;
}

/**
 * Render layer for text (and pictures). The scene draws it after the bloom
 * pass, so text stays crisp instead of glowing. Not 1 or 2: WebXR uses
 * those for the left and right eye only.
 */
export const LABEL_LAYER = 3;

const FONT_FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** A drawn label, shared by every sprite showing the same text in the same style. */
interface LabelTexture {
  texture: THREE.CanvasTexture;
  /** Canvas width over height. */
  aspect: number;
  users: number;
}

const textures = new Map<string, LabelTexture>();
/** Drawn labels no sprite uses any more, oldest first: kept a while, as they often come straight back. */
const idle = new Set<string>();
const MAX_IDLE = 96;

function labelKey(text: string, style: LabelStyle): string {
  return [text, style.color, style.fontPx, style.weight, style.background, style.halo].join('\u0000');
}

/** Draw a label's text on a canvas, as a texture. */
function drawLabel(text: string, style: LabelStyle): { texture: THREE.CanvasTexture; aspect: number } {
  // Drawn large and scaled down, so text stays crisp on high-density screens.
  const fontPx = style.fontPx ?? 64;
  const weight = style.weight ?? 500;
  // Room for the halo, which spreads a little beyond the letters.
  const haloPx = style.halo ? fontPx * 0.16 : 0;
  const padX = (style.background ? fontPx * 0.45 : fontPx * 0.1) + haloPx;
  const padY = fontPx * 0.25 + haloPx;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = `${weight} ${fontPx}px ${FONT_FAMILY}`;
  let width = fontPx * text.length * 0.6;
  if (ctx) {
    ctx.font = font;
    width = ctx.measureText(text).width;
  }
  canvas.width = Math.ceil(width + padX * 2);
  canvas.height = Math.ceil(fontPx + padY * 2);
  if (ctx) {
    ctx.font = font;
    if (style.background) {
      ctx.fillStyle = style.background;
      const r = canvas.height / 2;
      ctx.beginPath();
      ctx.roundRect(0, 0, canvas.width, canvas.height, r);
      ctx.fill();
    }
    ctx.textBaseline = 'middle';
    const y = canvas.height / 2 + fontPx * 0.04;
    if (style.halo) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = haloPx * 1.4;
      ctx.strokeStyle = style.halo;
      ctx.shadowColor = style.halo;
      ctx.shadowBlur = haloPx;
      ctx.strokeText(text, padX, y);
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
    }
    ctx.fillStyle = style.color ?? '#e5e7eb';
    ctx.fillText(text, padX, y);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Mipmaps (and some anisotropy) keep small, thin text sharp as it shrinks
  // with distance, instead of shimmering.
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  return { texture, aspect: canvas.width / canvas.height };
}

/**
 * A text sprite that always faces the camera. Dispose with disposeLabel.
 * Labels with the same text and style share one drawn texture (drawing
 * and uploading one is the slow part), each sprite with its own material
 * so it can fade on its own.
 */
export function makeLabel(text: string, style: LabelStyle = {}): THREE.Sprite {
  const key = labelKey(text, style);
  let entry = textures.get(key);
  if (!entry) {
    entry = { ...drawLabel(text, style), users: 0 };
    textures.set(key, entry);
  }
  entry.users++;
  idle.delete(key);
  const material = new THREE.SpriteMaterial({ map: entry.texture, transparent: true, depthWrite: false, fog: true });
  const sprite = new THREE.Sprite(material);
  const height = style.height ?? 0.5;
  sprite.scale.set(height * entry.aspect, height, 1);
  sprite.center.set(style.anchorX ?? 0.5, 0.5);
  sprite.layers.set(LABEL_LAYER);
  sprite.userData.labelTexture = key;
  return sprite;
}

export function disposeLabel(sprite: THREE.Sprite) {
  // Disposed already: nothing more to release (the texture may be shared).
  if (sprite.userData.labelDisposed) return;
  sprite.userData.labelDisposed = true;
  sprite.material.dispose();
  const key = sprite.userData.labelTexture as string | undefined;
  const entry = key === undefined ? undefined : textures.get(key);
  if (!key || !entry) return;
  entry.users--;
  if (entry.users > 0) return;
  idle.add(key);
  while (idle.size > MAX_IDLE) {
    const oldest = idle.values().next().value as string;
    idle.delete(oldest);
    textures.get(oldest)?.texture.dispose();
    textures.delete(oldest);
  }
}

/** Free the drawn labels no sprite uses (the scene is going away). */
export function clearIdleLabels() {
  for (const key of idle) {
    textures.get(key)?.texture.dispose();
    textures.delete(key);
  }
  idle.clear();
}

/** How many label textures are drawn (in use or kept idle), for tests. */
export function labelTextureCount(): number {
  return textures.size;
}

let probe: CanvasRenderingContext2D | null | undefined;

/**
 * A CSS color (including oklch(), which Tailwind 4 uses and three.js can't
 * parse) as a three.js color, by painting it on a 1×1 canvas.
 */
export function cssToColor(css: string, fallback = '#9ca3af'): THREE.Color {
  if (/^#[0-9a-f]{3,8}$/i.test(css) || /^rgba?\(/i.test(css)) {
    const c = new THREE.Color();
    try {
      c.setStyle(css.replace(/^rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/i, 'rgb($1,$2,$3)'));
      return c;
    } catch {
      return new THREE.Color(fallback);
    }
  }
  if (probe === undefined) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      probe = canvas.getContext('2d', { willReadFrequently: true });
    } catch {
      probe = null;
    }
  }
  if (!probe) return new THREE.Color(fallback);
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = fallback;
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}
