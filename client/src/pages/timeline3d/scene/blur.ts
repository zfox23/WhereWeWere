/**
 * A cheap, heavy blur for privacy mode: the image shrunk to a few pixels
 * (so no face or text survives), then smoothed up to a small canvas that
 * the GPU stretches over the photo. Colours and rough shapes stay. Made once
 * per photo, on the CPU, in well under a millisecond.
 */

import * as THREE from 'three';

/** Pixels along the long side of the shrunken copy: all the detail that survives. */
const DETAIL = 6;
/** Size of the smoothed canvas the texture is made from (long side). */
const SMOOTH = 48;

type Drawable = CanvasImageSource & { width: number; height: number };

/**
 * A blurred texture of `image`, or null when it can't be made (no 2D
 * canvas, or the image isn't loaded): the caller then shows a plain tile,
 * never the photo.
 */
export function blurredTexture(image: unknown): THREE.Texture | null {
  const img = image as Drawable | null | undefined;
  if (!img?.width || !img.height || typeof document === 'undefined') return null;
  const aspect = img.width / img.height;
  const size = (long: number) =>
    aspect >= 1 ? [long, Math.max(1, Math.round(long / aspect))] : [Math.max(1, Math.round(long * aspect)), long];
  try {
    const [tw, th] = size(DETAIL);
    const tiny = document.createElement('canvas');
    tiny.width = tw;
    tiny.height = th;
    const tctx = tiny.getContext('2d');
    if (!tctx) return null;
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(img, 0, 0, tw, th);

    // Smoothed back up in doubling steps: each bilinear step softens the
    // blocks a little more, and (unlike a canvas blur filter, which fades
    // the edges and corners to transparent) every pixel stays opaque.
    let soft: HTMLCanvasElement = tiny;
    for (let long = DETAIL * 2; ; long = Math.min(SMOOTH, long * 2)) {
      const [w, h] = size(long);
      const next = document.createElement('canvas');
      next.width = w;
      next.height = h;
      const ctx = next.getContext('2d');
      if (!ctx) return null;
      // An opaque base, so nothing behind the photo ever shows through.
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(soft, 0, 0, w, h);
      soft = next;
      if (long >= SMOOTH) break;
    }

    const texture = new THREE.CanvasTexture(soft);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return texture;
  } catch {
    return null;
  }
}
