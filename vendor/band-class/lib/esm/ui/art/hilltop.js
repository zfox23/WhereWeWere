/**
 * Band Class art — the hill the Search Constellation is seen from: a dark
 * ridge with trees, a rock somebody's sitting on, and them, all against the
 * light of the sky. Pure (no DOM).
 */
import { Px, mix, rng } from '../pixel';
import { noise } from './canvas';
import { GAZE_X, GAZE_Y, gazingFigure, instrumentAlone } from './figure';
const FAR = [15, 17, 20];
const ROCK = [9, 8, 14];
const DARK = [7, 6, 12];
/** The last of the light along whatever's against the sky. */
const RIM = [98, 102, 80];
/** `seat`: how far along, and how high above the bottom, they sit. */
export function paintHill(w, h, seat) {
    const px = new Px(w, h);
    const sx = Math.round(seat.x);
    const sy = h - Math.round(seat.up);
    const top = new Int16Array(w).fill(h);
    // The far ridge, with its trees.
    const r = rng(77);
    // (It goes on to either end: one can look all the way along it.)
    const far = (x) => sy + 17 - Math.min(9, Math.max(0, (sx - x) * 0.05)) + noise(x / 26, 3, 5) * 9 + noise(x / 90, 8, 5) * 8 + Math.min(7, Math.max(0, x - sx) * 0.1);
    for (let x = 0; x < w; x++)
        for (let y = Math.max(0, Math.round(far(x))); y < h; y++)
            px.set(x, y, FAR);
    for (let x = -3; x < w + 3; x += 4 + Math.floor(r() * r() * 22)) {
        // Round crowns, mostly; a fir here and there.
        const foot = far(Math.min(w - 1, Math.max(0, x))) + 2;
        const tall = 4 + r() * r() * 12;
        if (r() < 0.25)
            for (let j = 0; j < tall + 5; j++)
                px.rect(Math.round(x - (j * 0.32)), foot - tall - 5 + j, 1 + Math.round(j * 0.64), 1, FAR);
        else {
            const [rx, ry] = [Math.round(2 + r() * 4), Math.round(tall / 2)];
            px.ellipse(x, foot - tall / 2, rx, ry, FAR);
            for (let k = 0; k < 4; k++)
                px.circle(x + (r() - 0.5) * rx * 2, foot - tall * (0.3 + r() * 0.6), 1, FAR);
        }
    }
    // The rock: flat where they sit, broken steps either side, and a long slope away to the right.
    const crag = (x) => Math.round((noise(x / 9, 9, 2) - 0.5) * 7 + (noise(x / 3.5, 4, 8) - 0.5) * 3);
    const near = (x) => {
        const dx = x - sx;
        if (dx < -34)
            return sy + 1 + (-34 - dx) * 0.42 + ((-34 - dx) > 22 ? 5 : 0) + crag(x);
        if (dx > 46)
            return sy + 1 + (dx - 46) * 0.62 + (dx > 78 ? 6 : 0) + crag(x);
        return sy + (Math.abs(dx - 6) > 34 ? 1 : 0);
    };
    for (let x = 0; x < w; x++) {
        const y0 = Math.round(near(x));
        top[x] = y0;
        for (let y = Math.max(0, y0); y < h; y++) {
            // Hardly lighter where the stone turns up to the sky.
            const v = noise(x / 7 + y / 11, y / 4, 6);
            px.set(x, y, v > 0.72 ? mix(ROCK, FAR, 0.3) : ROCK);
        }
        if (y0 < h)
            px.set(x, y0, mix(ROCK, RIM, 0.3));
    }
    return { px, seat: [sx, sy], beside: [sx - 47, Math.max(sy, Math.round(near(sx - 47)))] };
}
/** Black against the sky, with a little of their colours left, and a line of light where it catches them. */
export function silhouette(p) {
    const out = new Px(p.w, p.h);
    out.ox = p.ox;
    out.oy = p.oy;
    const full = (x, y) => x >= 0 && y >= 0 && x < p.w && y < p.h && p.data[(y * p.w + x) * 4 + 3] > 100;
    for (let y = 0; y < p.h; y++)
        for (let x = 0; x < p.w; x++) {
            if (!full(x, y))
                continue;
            const k = (y * p.w + x) * 4;
            const own = [p.data[k], p.data[k + 1], p.data[k + 2]];
            const lit = !full(x, y - 1) ? 0.42 : !full(x + 1, y) ? 0.3 : 0;
            const c = lit ? mix(mix(DARK, own, 0.22), RIM, lit) : DARK;
            out.data.set([c[0], c[1], c[2], 255], k);
        }
    return out;
}
function stamp(to, from, x, y) {
    for (let j = 0; j < from.h; j++)
        for (let i = 0; i < from.w; i++) {
            const k = (j * from.w + i) * 4;
            if (from.data[k + 3])
                to.set(x + i, y + j, [from.data[k], from.data[k + 1], from.data[k + 2]]);
        }
}
/** What's left of the picture when the empty rows and columns round it are gone. */
function trimmed(p) {
    let [x0, y0, x1, y1] = [p.w, p.h, -1, -1];
    for (let y = 0; y < p.h; y++)
        for (let x = 0; x < p.w; x++)
            if (p.data[(y * p.w + x) * 4 + 3]) {
                x0 = Math.min(x0, x);
                x1 = Math.max(x1, x);
                y0 = Math.min(y0, y);
                y1 = Math.max(y1, y);
            }
    if (x1 < 0)
        return null;
    const out = new Px(x1 - x0 + 1, y1 - y0 + 1);
    for (let y = 0; y < out.h; y++)
        out.data.set(p.data.subarray(((y + y0) * p.w + x0) * 4, ((y + y0) * p.w + x1 + 1) * 4), y * out.w * 4);
    return out;
}
/** Somebody on the hill: their dark shape in any pose, and what they play beside them. */
export class Gazer {
    who;
    palette;
    poses = new Map();
    instrument;
    constructor(who, palette) {
        this.who = who;
        this.palette = palette;
        const alone = trimmed(instrumentAlone(who, palette));
        // (Grand pianos stay at home.)
        this.instrument = alone && who.look.form !== 'baby' ? silhouette(alone) : null;
    }
    shape(g) {
        // A dozen directions to point in are plenty.
        const at = g.point && Math.round((Math.atan2(g.point[1], g.point[0]) / Math.PI) * 12);
        const key = `${g.breath}|${g.turn}|${at}`;
        let p = this.poses.get(key);
        if (!p) {
            const point = at === null ? null : [Math.cos((at / 12) * Math.PI) * 200, Math.sin((at / 12) * Math.PI) * 200 - 30];
            this.poses.set(key, (p = silhouette(gazingFigure(this.who, this.palette, { ...g, point }))));
        }
        return p;
    }
    /** The hill with them on it. */
    on(hill, g) {
        const out = new Px(hill.px.w, hill.px.h);
        out.data.set(hill.px.data);
        const i = this.instrument;
        if (i)
            stamp(out, i, hill.beside[0] - Math.round(i.w / 2), hill.beside[1] - i.h + 2);
        const p = this.shape(g);
        stamp(out, p, hill.seat[0] - GAZE_X, hill.seat[1] - GAZE_Y);
        return out;
    }
}
/** How far above where they sit the top of their head is, about. */
export const HEAD_UP = 52;
