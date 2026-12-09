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
const SMOOTH = 32;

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

    const [sw, sh] = size(SMOOTH);
    const soft = document.createElement('canvas');
    soft.width = sw;
    soft.height = sh;
    const sctx = soft.getContext('2d');
    if (!sctx) return null;
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    // A real blur on top where the browser has one, to round off the blocks.
    if ('filter' in sctx) sctx.filter = 'blur(2px)';
    // Drawn a little oversized, so the blur doesn't darken the edges.
    sctx.drawImage(tiny, -2, -2, sw + 4, sh + 4);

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
