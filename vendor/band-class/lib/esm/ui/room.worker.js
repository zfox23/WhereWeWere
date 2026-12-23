/** Band Class — paints a student's room off the main thread (see scene.ts, painter.ts). */
import { Scene } from './scene';
const ctx = self;
let scene = null;
let latest = 0;
ctx.onmessage = ({ data: e }) => {
    if (e.do === 'shoot') {
        if (!scene)
            return;
        const { px, touch } = scene.shoot(e.shot);
        ctx.postMessage({ did: 'shoot', n: e.n, w: px.w, h: px.h, data: px.data, touch }, [px.data.buffer]);
        return;
    }
    latest = e.n;
    const next = new Scene(e.setting);
    scene = next;
    // One at a time, so a newer setting needn't wait for all of an old one.
    const left = [...e.times];
    const step = () => {
        if (latest !== e.n)
            return;
        const t = left.shift();
        if (t === undefined)
            return ctx.postMessage({ did: 'set', n: e.n });
        next.room(t);
        setTimeout(step, 0);
    };
    step();
};
