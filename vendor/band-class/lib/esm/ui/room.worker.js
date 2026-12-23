/** Band Class — paints pictures off the main thread (see scene.ts, painter.ts). */
import { sceneFor } from './scene';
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
async function sheet({ slot, z, x, y, slide, px }) {
    const [from, to] = filled(px);
    if (to <= from)
        return { slot, z, x, y, slide, w: 0, h: 0, bmp: null };
    const image = new ImageData(px.data.subarray(from * px.w * 4, to * px.w * 4), px.w, to - from);
    return { slot, z, x, y: y + from, slide, w: px.w, h: to - from, bmp: await createImageBitmap(image) };
}
ctx.onmessage = async ({ data: e }) => {
    if (e.do === 'forget')
        return scene?.forget();
    if (e.do === 'shoot') {
        if (!scene)
            return;
        const { px, touch } = scene.shoot(e.shot);
        ctx.postMessage({ did: 'shoot', n: e.n, w: px.w, h: px.h, data: px.data, touch }, [px.data.buffer]);
        return;
    }
    if (e.do === 'layers') {
        if (!scene)
            return;
        try {
            const from = performance.now();
            const { sets, touch } = scene.layers(e.shot, e);
            // (Each bitmap is a copy: the pictures are used again for the next frame, which isn't asked for before this has gone.)
            const out = await Promise.all(sets.map(async (s) => ({ time: s.time, still: s.still, slots: s.slots, sheets: await Promise.all(s.pieces.map(sheet)) })));
            ctx.postMessage({ did: 'layers', n: e.n, sets: out, touch, ms: performance.now() - from }, out.flatMap((s) => s.sheets.flatMap((q) => (q.bmp ? [q.bmp] : []))));
        }
        catch (err) {
            console.error('Band Class: a frame couldn’t be made in layers:', err);
            ctx.postMessage({ did: 'failed', n: e.n });
        }
        return;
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
