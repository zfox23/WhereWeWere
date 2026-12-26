/** Band Class — paints pictures off the main thread (see scene.ts, painter.ts). */
import { sceneFor } from './scene';
import { PROBE } from './stack';
const ctx = self;
let scene = null;
let latest = 0;
/** The rows of a picture with anything on them: from, and up to. */
function filled(px) {
    const d = new Uint32Array(px.data.buffer, px.data.byteOffset, px.w * px.h);
    let a = 0;
    let b = d.length;
    while (a < b && !d[a])
        a++;
    while (b > a && !d[b - 1])
        b--;
    return [Math.floor(a / px.w), Math.ceil(b / px.w)];
}
let easel = null;
/**
 * Pixels as a bitmap, by way of a canvas. (Straight from pixels, with
 * createImageBitmap, some browsers forget that a see-through colour has to be
 * thinned first: fog and glows then come out as pure light.)
 */
function bitmap(data, w, h) {
    easel ??= new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    const { canvas } = easel;
    [canvas.width, canvas.height] = [w, h];
    easel.putImageData(new ImageData(data, w, h), 0, 0);
    return canvas.transferToImageBitmap();
}
function sheet({ slot, z, x, y, slide, px, k, to: end }, bitmaps) {
    let [from, to] = filled(px);
    if (to <= from)
        return { slot, z, x, y, slide, w: 0, h: 0, image: null };
    // (A canvas that takes pixels is made afresh when its size changes: let it change seldom.)
    if (!bitmaps)
        [from, to] = [Math.floor(from / 48) * 48, Math.min(px.h, Math.ceil(to / 48) * 48)];
    const data = px.data.subarray(from * px.w * 4, to * px.w * 4);
    // (Either is a copy: the pictures are used again for the next frame.)
    return { slot, z, x, y: y + from / (k ?? 1), slide, w: px.w, h: to - from, ...(k ? { k } : {}), ...(end === undefined ? {} : { to: end }), image: bitmaps ? bitmap(data, px.w, to - from) : data.slice() };
}
/** What of these sheets is handed over, not copied. */
const given = (sheets) => sheets.flatMap((q) => (!q.image ? [] : q.image instanceof Uint8ClampedArray ? [q.image.buffer] : [q.image]));
ctx.onmessage = ({ data: e }) => {
    if (e.do === 'forget')
        return scene?.forget();
    if (e.do === 'shoot') {
        if (!scene)
            return;
        const { px, touch, secrets } = scene.shoot(e.shot);
        ctx.postMessage({ did: 'shoot', n: e.n, w: px.w, h: px.h, data: px.data, touch, secrets }, [px.data.buffer]);
        return;
    }
    if (e.do === 'probe') {
        let bmp = null;
        try {
            bmp = bitmap(new Uint8ClampedArray(PROBE), 1, 1);
        }
        catch {
            /* no canvases off the page here */
        }
        return ctx.postMessage({ did: 'probe', n: e.n, bmp }, bmp ? [bmp] : []);
    }
    if (e.do === 'layers') {
        if (!scene)
            return;
        try {
            const from = performance.now();
            const { sets, touch, secrets } = scene.layers(e.shot, e);
            const out = sets.map((s) => ({ time: s.time, still: s.still, slots: s.slots, rays: s.rays, sheets: s.pieces.map((q) => sheet(q, e.bitmaps)) }));
            ctx.postMessage({ did: 'layers', n: e.n, of: latest, sets: out, touch, secrets, ms: performance.now() - from }, given(out.flatMap((s) => s.sheets)));
        }
        catch (err) {
            console.error('Band Class: a frame couldn’t be made in layers:', err);
            ctx.postMessage({ did: 'failed', n: e.n });
        }
        return;
    }
    if (e.do === 'rays') {
        let sets = [];
        try {
            sets = (scene?.rays?.(e.shot) ?? []).map((s) => ({ time: s.time, sheets: s.pieces.map((q) => sheet(q, e.bitmaps)) }));
        }
        catch (err) {
            console.error('Band Class: the sun’s rays couldn’t be worked out:', err);
        }
        return ctx.postMessage({ did: 'rays', n: e.n, of: latest, sets }, given(sets.flatMap((s) => s.sheets)));
    }
    if (e.do === 'light') {
        const [mine, left] = [scene, [...e.times]];
        const step = () => {
            const t = left.shift();
            if (t === undefined || scene !== mine)
                return;
            mine?.light?.(t);
            setTimeout(step, 0);
        };
        return step();
    }
    latest = e.n;
    const next = sceneFor(e.setting);
    scene = next;
    // One at a time, so a newer setting needn't wait for all of an old one.
    const left = [...e.times];
    const step = () => {
        if (latest !== e.n)
            return;
        const t = left.shift();
        if (t === undefined)
            return ctx.postMessage({ did: 'set', n: e.n });
        next.ready(t);
        setTimeout(step, 0);
    };
    step();
};
