/**
 * Band Class — a student's colours, from their top album's art: the most
 * common distinct colours of the thumbnail (outfit, trim, accent). Without
 * art, colours chosen from the id.
 */
import { hashString } from '../core/state';
import { hex, luminance, mix } from './pixel';
function hsl(h, s, l) {
    const a = s * Math.min(l, 1 - l);
    const f = (n) => {
        const k = (n + h / 30) % 12;
        return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    };
    return [f(0), f(8), f(4)];
}
/** Colours from the id, for a student without album art. */
export function fallbackPalette(id) {
    const h = hashString(id) % 360;
    return { primary: hsl(h, 0.5, 0.48), secondary: hsl((h + 150) % 360, 0.55, 0.62), accent: hsl((h + 60) % 360, 0.65, 0.55) };
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const chroma = (c) => Math.max(...c) - Math.min(...c);
/** The palette from an image's RGBA pixels (pure, for tests). */
export function paletteFromPixels(data, id) {
    const buckets = new Map();
    for (let i = 0; i + 3 < data.length; i += 4) {
        if (data[i + 3] < 128)
            continue;
        const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
        const b = buckets.get(key) ?? { n: 0, sum: [0, 0, 0] };
        b.n++;
        b.sum[0] += data[i];
        b.sum[1] += data[i + 1];
        b.sum[2] += data[i + 2];
        buckets.set(key, b);
    }
    const colours = [...buckets.values()]
        .map((b) => ({ c: [b.sum[0] / b.n, b.sum[1] / b.n, b.sum[2] / b.n], n: b.n }))
        // Colourful ones count for more; near-white and near-black for less.
        .map((x) => ({ ...x, score: x.n * (0.35 + chroma(x.c) / 255) * (luminance(x.c) > 0.92 || luminance(x.c) < 0.07 ? 0.3 : 1) }))
        .sort((a, b) => b.score - a.score);
    const picked = [];
    for (const { c } of colours) {
        if (picked.every((p) => dist(p, c) > 60))
            picked.push(c);
        if (picked.length === 3)
            break;
    }
    const fb = fallbackPalette(id);
    // Keep an outfit readable: not pure black or white.
    const tame = (c, fallback) => (c ? (luminance(c) < 0.08 ? mix(c, [90, 90, 110], 0.5) : luminance(c) > 0.93 ? mix(c, [160, 160, 170], 0.3) : c) : fallback);
    return { primary: tame(picked[0], fb.primary), secondary: tame(picked[1], fb.secondary), accent: tame(picked[2], fb.accent) };
}
/** Colours for the classroom's posters and books until any album art has loaded. */
const POSTER_COLOURS = ['#d8344e', '#39c6c0', '#f0c14a', '#7a4fd0', '#3fae7a', '#e2653a', '#5a9ad0'].map(hex);
/** What the classroom's posters and books are coloured with: the class's own colours, once there are enough of them. */
export function accentsOf(palettes) {
    const cols = palettes.flatMap((p) => [p.primary, p.accent]).slice(0, 14);
    return cols.length >= 5 ? cols : POSTER_COLOURS;
}
const cache = new Map();
/** The palette of album art at `url` (cached), or the id's colours if it can't load. */
export function paletteFromArt(url, id) {
    if (!url || typeof document === 'undefined')
        return Promise.resolve(fallbackPalette(id));
    const key = `${url}|${id}`;
    let p = cache.get(key);
    if (!p) {
        p = new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = 32;
                    canvas.height = 32;
                    const ctx = canvas.getContext('2d');
                    if (!ctx)
                        return resolve(fallbackPalette(id));
                    ctx.drawImage(img, 0, 0, 32, 32);
                    resolve(paletteFromPixels(ctx.getImageData(0, 0, 32, 32).data, id));
                }
                catch {
                    resolve(fallbackPalette(id));
                }
            };
            img.onerror = () => resolve(fallbackPalette(id));
            img.src = url;
        });
        cache.set(key, p);
    }
    return p;
}
export { hex };
