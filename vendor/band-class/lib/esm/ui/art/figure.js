/**
 * Band Class art — a student: a big head on a small body, drawn with few,
 * bold shapes so they read at a glance against the detailed rooms. They move
 * simply: bob, lean, step or nod, each student in their own way, some leading
 * with the left and some with the right, all landing on the same beat (see
 * dance.ts). A move goes in a couple of dozen poses, each drawn once and kept
 * (figureFrame).
 *
 * Coordinates are from the point between the feet: x to the viewer's right,
 * y down (so up is negative).
 */
import { HAIR_COLORS, INSTRUMENT_FINISHES, SKIN_TONES } from '../../core/catalog';
import { poseOf } from '../../core/mood';
import { Px, hex, luminance, mix } from '../pixel';
import { blob, box, dots, ell, flat, lightFigure, limb, paint, poly, ramp, stroke } from './canvas';
import { dip, stepping, steps, sway } from './dance';
import { drawInstrument } from './instruments';
export const FIG_W = 104;
export const FIG_H = 100;
/** The point between the feet, in the figure's canvas. */
export const FIG_X = 50;
export const FIG_Y = 95;
/** How much of the canvas a student usually fills, for spacing and hit boxes. */
export const BODY_W = 58;
export const BODY_H = 76;
export { poseOf };
/** How a student dances: from what they play, and their mood. */
export function moveOf(c) {
    const mood = poseOf(c.moods);
    if (['drums', 'snare', 'floor-tom', 'electric-guitar', 'turntables'].includes(c.instrument))
        return 'nod';
    if (['bass', 'saxophone', 'trombone', 'keytar', 'accordion'].includes(c.instrument))
        return 'twist';
    if (['violin', 'cello', 'harp', 'flute', 'wooden-flute', 'clarinet', 'chimes', 'singing-bowl', 'rainstick'].includes(c.instrument) || mood === 'low')
        return 'lean';
    if (['microphone', 'tambourine', 'ukulele', 'banjo', 'baton'].includes(c.instrument))
        return 'step';
    return mood === 'bright' ? 'bob' : c.look.height === 'tall' ? 'lean' : 'bob';
}
/** Standing still. */
export const STILL = { dip: 0, sway: 0, stroke: 0, lift: 0, size: 0 };
/**
 * Where a figure is in its dance. `t`: beats so far; `energy`: 0..1, or null
 * when nothing (with a beat) plays; `seed`: whose dance it is (always the same
 * for one student); `pace`: beats from side to side.
 */
export function feelOf(t, energy, clock, seed, look = 0, pace = 1) {
    const blink = (clock * 1.1 + (seed % 97) * 0.37) % 4 < 0.16;
    if (energy === null)
        return { ...STILL, dip: (clock * 0.9 + (seed % 97) * 0.3) % 2 < 1 ? 0 : 1, blink, look };
    // Some lead with one side, some with the other.
    const lead = leadOf(seed);
    return {
        dip: steps(dip(t)),
        sway: steps(sway(t, pace) * lead),
        // (When it's not in step with the sway, fewer poses of it, or there'd be too many of both.)
        stroke: steps(sway(t) * lead, pace > 1 ? 2 : 4),
        lift: (stepping(t, pace) * lead || 0),
        size: energy > 0.5 ? 2 : 1,
        blink,
        look,
    };
}
/** Which side someone leads with: about half each way, and not simply turn about along a row. */
const leadOf = (seed) => (Math.imul(Math.floor(seed) + 1, 0x9e3779b1) >>> 30) & 1 ? 1 : -1;
const seeds = new WeakMap();
/** A student's own number for `feelOf`: the same in the classroom, their room and the camp, so they lead with the same side. */
export function seedOf(c) {
    let h = seeds.get(c);
    if (h === undefined) {
        h = 7;
        for (const ch of c.instrument + JSON.stringify(c.look))
            h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
        seeds.set(c, h);
    }
    return h;
}
/** Outfits that are their own trousers. */
const WHOLE = new Set(['jumpsuit', 'overalls', 'band-uniform', 'tracksuit', 'suit', 'spacesuit', 'flight-suit']);
const BUILDS = {
    slim: { sh: 7.5, wa: 6, hi: 6.5, arm: 2.4, leg: 3 },
    average: { sh: 9, wa: 7.5, hi: 8, arm: 2.8, leg: 3.5 },
    broad: { sh: 12, wa: 9.5, hi: 9, arm: 3.5, leg: 4 },
    round: { sh: 11, wa: 14, hi: 12.5, arm: 3.4, leg: 4.4 },
    curvy: { sh: 8.5, wa: 7.5, hi: 11, arm: 2.9, leg: 4.4 },
    expecting: { sh: 9, wa: 9.5, hi: 9.5, arm: 2.9, leg: 3.8 },
};
const HEIGHTS = {
    short: { leg: 5, torso: 14 },
    medium: { leg: 9, torso: 16 },
    tall: { leg: 13, torso: 18 },
};
const { round, abs, max } = Math;
function pose(c, f) {
    const small = c.look.form === 'child';
    const b = small ? { sh: 6.5, wa: 6, hi: 6.5, arm: 2.2, leg: 2.8 } : (BUILDS[c.look.build] ?? BUILDS.average);
    const { leg, torso } = small ? { leg: 3, torso: 9 } : (HEIGHTS[c.look.height] ?? HEIGHTS.medium);
    const down = f.dip;
    const k = f.size;
    const side = k ? (f.stroke >= 0 ? 1 : -1) : 0;
    let drop = 0;
    let lean = 0;
    let nod = 0;
    const w = b.hi * 0.5 + 0.5;
    const feet = [[-w - 1, 0], [w + 1, 0]];
    if (f.walk) {
        // Leaning into it, one foot swinging through while the other's down.
        const stride = f.stride ?? 0;
        const beat = stride & 3;
        const swinging = stride < 4 ? 0 : 1;
        const reach = [-3, -1, 2, 3][beat];
        feet[swinging] = [feet[swinging][0] + reach * f.walk, beat === 1 || beat === 2 ? -4 : -1];
        feet[1 - swinging] = [feet[1 - swinging][0] - reach * f.walk, 0];
        lean = f.walk * 2;
        drop = beat === 0 || beat === 3 ? 1 : 0;
    }
    else if (k === 0)
        drop = down;
    else {
        drop = round(down * (k + 0.5));
        switch (moveOf(c)) {
            case 'lean':
                lean = f.sway * (k + 1);
                drop = round(down * k * 0.6);
                break;
            case 'nod':
                nod = round(down * (k + 1));
                break;
            case 'step':
                lean = f.sway * k;
                if (f.lift)
                    feet[f.lift > 0 ? 1 : 0] = [feet[f.lift > 0 ? 1 : 0][0], -1 - k];
                break;
            case 'twist':
                lean = f.sway * k;
                nod = round(down * k * 0.5);
                break;
        }
    }
    const hip = [lean * 0.4, -(3 + leg) + drop];
    const sh = [lean, hip[1] - torso];
    const low = poseOf(c.moods) === 'low' ? 1 : 0;
    const head = [round(lean * 1.5), round(sh[1] - 14 + nod + low)];
    const at = (u, v) => [sh[0] + (hip[0] - sh[0]) * v + u, sh[1] + (hip[1] - sh[1]) * v];
    return { hip, sh, head, feet, b, hit: side > 0 ? down : 0, off: side < 0 ? down : 0, side, stroke: k ? f.stroke : 0, sway: k ? f.sway : 0, size: k, at };
}
const INK = [36, 26, 44];
const WHITE = [250, 246, 240];
const GOLD = ramp('#e3ab3a');
const DENIM = hex('#4f74ad');
const BLACK = hex('#393446');
/** Not so dark or light that its own shading is lost. */
const wearable = (c) => (luminance(c) < 0.14 ? mix(c, [110, 104, 130], 0.4) : luminance(c) > 0.9 ? mix(c, [200, 190, 190], 0.4) : c);
function dressOf(c, pal) {
    const { look } = c;
    const hairHex = (id) => hex(HAIR_COLORS.find((h) => h.id === id)?.hex ?? '#4a2f22');
    const pr = wearable(pal.primary);
    const se = wearable(pal.secondary);
    const ac = wearable(pal.accent);
    const top = look.outfit === 'denim-jacket' ? DENIM : look.outfit === 'leather-jacket' ? BLACK : look.outfit === 'suit' ? mix(pr, [40, 40, 66], 0.55) : pr;
    const layer = { denim: DENIM, leather: BLACK, cardigan: mix(se, [190, 150, 110], 0.4), varsity: ac, 'long-coat': mix(se, [120, 110, 120], 0.55), 'open-shirt': se, 'waist-tie': ac, vest: mix(ac, [70, 50, 50], 0.5) };
    const whole = WHOLE.has(look.outfit);
    const bottoms = { jeans: hex('#475f94'), ripped: hex('#5b6a94'), baggy: hex('#b3946a'), slacks: hex('#4a475e'), flares: mix(se, [120, 80, 60], 0.35), shorts: mix(se, [90, 90, 110], 0.3), skirt: ac, cargo: hex('#6c7a5a'), joggers: hex('#77738c') };
    const shoes = { trainers: se, 'high-tops': ac, boots: hex('#5a3f38'), platforms: ac, smart: hex('#4a332f'), sandals: hex('#a9744a'), wellies: mix(ac, [230, 190, 60], 0.4), slippers: mix(se, [230, 220, 225], 0.4) };
    const fin = INSTRUMENT_FINISHES.find((x) => x.id === look.finish)?.hex;
    const worn = [look.accessory, ...look.extras];
    const own = (part, else_) => ramp(look.colours[part] ? hex(look.colours[part]) : else_);
    return {
        look,
        skin: ramp(SKIN_TONES[look.skin] ?? SKIN_TONES[2]),
        hair: own('hair', hairHex(look.hairColor)),
        hair2: look.colours.hair2 ? ramp(look.colours.hair2) : look.hairColor2 !== 'none' && look.hairColor2 !== look.hairColor ? ramp(hairHex(look.hairColor2)) : null,
        top: own('top', top),
        trim: own('trim', se),
        layer: own('layer', layer[look.layer] ?? se),
        bottom: whole && look.outfit !== 'overalls' ? own('top', top) : own('bottom', whole ? DENIM : (bottoms[look.bottom] ?? DENIM)),
        shoes: own('shoes', shoes[look.shoes] ?? se),
        accent: own('accent', ac),
        finish: own('instrument', fin ? hex(fin) : ac),
        has: (id) => worn.includes(id),
    };
}
/** Draw a student in one pose. */
export function drawFigure(c, pal, f) {
    const p = new Px(FIG_W, FIG_H);
    p.ox = FIG_X;
    p.oy = FIG_Y;
    if (c.look.form === 'baby')
        return drawBaby(p, c, dressOf(c, pal), f);
    // Nobody's in the chair, so nothing about it dances.
    const q = pose(c, c.look.form === 'chair' ? STILL : f);
    const d = dressOf(c, pal);
    const inst = drawInstrument(c.instrument, q, d);
    if (c.look.form === 'chair') {
        chair(p, d);
        inst.back?.(p);
        inst.front(p);
        return p;
    }
    behind(p, q, d);
    hairBack(p, q, d);
    inst.back?.(p);
    legs(p, q, d);
    torso(p, q, d);
    head(p, q, d, f, poseOf(c.moods), c.instrument);
    inst.front(p);
    arms(p, q, d, inst.hands);
    inst.over?.(p);
    held(p, q, d, inst.hands);
    return p;
}
// --- not quite people ------------------------------------------------------------------
/** An empty seat, with whatever they play left on it. */
function chair(p, d) {
    const wood = d.look.colours.accent ? d.accent : ramp('#6b4c34');
    for (const x of [-11, 10])
        paint(p, box(x - 1, -16, 4, 17), wood, { sh: 1, hi: 0 });
    for (const x of [-8, 7])
        paint(p, box(x, -14, 3, 11), ramp(wood[1]), { sh: 1, hi: 0 });
    paint(p, box(-12, -48, 25, 33), wood, { sh: 3, hi: 1 });
    for (const y of [-43, -35, -27])
        p.rect(-8, y, 17, 2, wood[1]);
    paint(p, box(-14, -19, 29, 5), ramp(wood[3]), { sh: 1, hi: 1 });
}
/** Somebody very new, in a bassinet, with a rattle. */
function drawBaby(p, c, d, f) {
    const down = f.size ? round(f.dip) : 0;
    const side = f.size ? f.stroke : 1 - 2 * f.dip;
    for (const s of [-1, 1]) {
        paint(p, limb([[s * 12, -9], [s * 15, -1]], [1.6, 1.6]), ramp('#8a6a4a'), { sh: 1, hi: 0 });
        p.rect(s * 15 - 3, 0, 7, 1, INK);
    }
    const hx = -3;
    const hy = -32 + down;
    paint(p, ell(hx, hy, 11, 10), d.skin, { sh: 2, hi: 0 });
    for (const s of [-1, 1])
        flat(p, ell(hx + s * 7, hy + 4, 2, 1), mix(d.skin[2], [230, 84, 96], 0.34));
    for (const s of [-1, 1]) {
        if (f.blink || d.has('closed-eyes'))
            p.rect(hx + s * 4 - 1, hy + 2, 3, 1, INK);
        else {
            p.rect(hx + s * 4 - 1, hy, 2, 3, INK);
            p.set(hx + s * 4 - 1, hy, WHITE);
        }
    }
    p.rect(hx - 1, hy + 6, 3, 1, [120, 34, 52]);
    paint(p, blob([[hx - 6, hy - 7], [hx - 2, hy - 12], [hx + 3, hy - 14], [hx + 2, hy - 10], [hx + 7, hy - 7]]), d.hair, { sh: 1, hi: 1 });
    // An arm up out of the blankets.
    const hand = [15 + side, -34 + down * 2 - (side > 0 ? 2 : 0)];
    paint(p, limb([[9, -20], [13, -26], hand], [2.6, 2.4, 2.2]), d.skin, { sh: 1, hi: 0 });
    if (c.instrument === 'rattle')
        rattle(p, hand, d);
    paint(p, blob([[-22, -20], [-10, -23], [8, -23], [22, -20], [19, -8], [12, -5], [-12, -5], [-19, -8]]), d.top, { sh: 3, hi: 1 });
    paint(p, box(-22, -21, 45, 5), d.trim, { sh: 1, hi: 1 });
    for (let x = -17; x < 20; x += 6)
        p.rect(x, -12, 2, 2, d.top[1]);
    return p;
}
export function rattle(p, at, d) {
    p.line(at[0], at[1], at[0] + 3, at[1] - 7, WHITE);
    paint(p, ell(round(at[0] + 4), round(at[1] - 10), 4), d.finish, { sh: 1, hi: 1 });
    p.rect(at[0] + 3, at[1] - 11, 2, 2, d.accent[3]);
}
/** What's in the viewer's left hand, over it. */
function held(p, q, d, hands) {
    const [x, y] = hands[0].map(round);
    if (d.has('mug')) {
        paint(p, box(x - 5, y - 6, 7, 8), ramp('#efe4c8'), { sh: 1, hi: 0 });
        p.rect(x - 4, y - 6, 5, 1, hex('#8a5a3a'));
        p.rect(x - 8, y - 4, 2, 4, hex('#cdbf9a'));
        for (const k of [0, 1])
            p.set(x - 3 + k * 2, y - 9 - ((q.side + 1 + k) % 2), WHITE);
    }
    if (d.has('aux-cable')) {
        const [a, b] = hands[1].map(round);
        stroke(p, [[a, b], [a + 7, b + 4], [a + 5, b + 11], [a + 9, -4], [a + 3, -1]], hex('#3a3a4a'));
        p.rect(a, -2, 4, 2, GOLD[3]);
        p.rect(a - 2, -2, 2, 1, GOLD[4]);
    }
}
// --- body --------------------------------------------------------------------------
const LONG = new Set(['dress', 'robe', 'raincoat', 'kimono', 'gown']);
function behind(p, q, d) {
    if (d.has('cape')) {
        const s = q.sway * 2;
        paint(p, blob([q.at(-6, 0), q.at(6, 0), [q.b.sh + 6 - s, q.hip[1] + 3], [q.b.sh + 4 - s * 2, -2], [-q.b.sh - 4 - s * 2, -2], [-q.b.sh - 6 - s, q.hip[1] + 3]]), d.accent, { sh: 3 });
    }
    if (d.has('backpack'))
        paint(p, blob([q.at(-q.b.sh - 3, 0.1), q.at(q.b.sh + 3, 0.1), q.at(q.b.sh + 4, 0.8), q.at(-q.b.sh - 4, 0.8)]), d.trim, { sh: 2 });
    if (d.look.outfit === 'tailcoat')
        for (const s of [-1, 1])
            paint(p, poly([q.at(s * 1, 0.8), q.at(s * (q.b.hi + 1), 0.8), [q.hip[0] + s * (q.b.hi + 4) - q.sway, -5], [q.hip[0] + s * 3 - q.sway, -4]]), d.top, { sh: 2, hi: 0 });
    if (d.look.layer === 'long-coat')
        paint(p, poly([q.at(-q.b.sh, 0.2), q.at(q.b.sh, 0.2), [q.hip[0] + q.b.hi + 4, -4], [q.hip[0] - q.b.hi - 4, -4]]), [d.layer[0], d.layer[0], d.layer[1], d.layer[1], d.layer[2]], { sh: 0, hi: 0 });
}
function legs(p, q, d) {
    const { hip, feet, b } = q;
    const kind = d.look.outfit;
    const whole = WHOLE.has(kind);
    const style = LONG.has(kind) ? 'bare' : whole ? 'slacks' : d.look.bottom;
    const bare = ['bare', 'skirt', 'shorts'].includes(style);
    for (const k of [0, 1]) {
        const [fx, fy] = feet[k];
        const top = [hip[0] + (k ? 1 : -1) * b.hi * 0.45, hip[1]];
        const w = b.leg + (style === 'baggy' || style === 'cargo' ? 0.9 : 0);
        shoe(p, d, fx, fy, k ? 1 : -1);
        const ankle = [fx, fy - 4];
        const s = style === 'flares'
            ? poly([[top[0] - w, top[1]], [top[0] + w, top[1]], [ankle[0] + w + 2.5, ankle[1] + 2], [ankle[0] - w - 2.5, ankle[1] + 2]])
            : limb([top, ankle], bare ? [w * 0.8, w * 0.7] : [w, w * 0.9]);
        paint(p, s, bare ? d.skin : d.bottom, { sh: 2, hi: 0 });
        if (style === 'shorts')
            paint(p, limb([top, [(top[0] + ankle[0]) / 2, top[1] + (ankle[1] - top[1]) * 0.45]], [w + 0.6, w + 0.8]), d.bottom, { sh: 2, hi: 0 });
        if (style === 'ripped')
            p.rect(ankle[0] - 1, (top[1] + ankle[1]) / 2 + 1, 4, 1, d.skin[2]);
        if (style === 'jeans' || style === 'joggers')
            p.rect(ankle[0] - w * 0.8, ankle[1] + 1, round(w * 1.6), 1, d.bottom[3]);
        if (kind === 'spacesuit')
            p.rect(ankle[0] - w, ankle[1] - 1, round(w * 2), 2, d.trim[2]);
        if (style === 'cargo')
            p.rect(top[0] + (k ? 1 : -3), top[1] + 4, 3, 3, d.bottom[1]);
        if (kind === 'tracksuit' || kind === 'band-uniform')
            stroke(p, [[top[0] + (k ? w - 1 : 1 - w), top[1] + 1], [ankle[0] + (k ? w - 2 : 2 - w), ankle[1]]], WHITE, s);
    }
}
function shoe(p, d, x, y, s) {
    const r = d.shoes;
    const x0 = round(x - 4 + (s < 0 ? -2 : 0));
    const kind = d.look.shoes;
    if (kind === 'boots' || kind === 'wellies' || kind === 'high-tops')
        paint(p, box(round(x) - 3, y - (kind === 'high-tops' ? 6 : 8), 7, 6), r, { sh: 1, hi: 0 });
    if (kind === 'platforms') {
        paint(p, box(x0, y - 6, 10, 4), r, { sh: 1, hi: 1 });
        paint(p, box(x0, y - 3, 10, 4), ramp(mix(r[3], WHITE, 0.5)), { sh: 1, hi: 0 });
        return;
    }
    paint(p, blob([[x0, y], [x0, y - 3], [x0 + 3, y - 5], [x0 + 7, y - 5], [x0 + 10, y - 3], [x0 + 10, y]]), kind === 'sandals' ? d.skin : r, { sh: 1, hi: 0 });
    if (kind === 'slippers')
        paint(p, box(x0 + 1, y - 5, 8, 2), ramp(mix(r[3], WHITE, 0.4)), { sh: 0, hi: 0 });
    if (kind === 'sandals')
        p.rect(x0 + 3, y - 3, 5, 1, r[2]);
    if (kind === 'trainers' || kind === 'high-tops')
        p.rect(x0, y, 11, 1, WHITE);
}
function torsoShape(q, grow, len = 1.08) {
    const { b, at } = q;
    const side = (s) => [at(s * 3.5, -0.02), at(s * (b.sh - 1.5 + grow), 0.02), at(s * (b.sh + grow), 0.2), at(s * (b.wa + grow), 0.66), at(s * (b.hi + grow), len)];
    return poly([...side(1), ...side(-1).reverse()]);
}
function torso(p, q, d) {
    const { b, at, hip } = q;
    const { top, trim, look } = d;
    const kind = look.outfit;
    const sway = -q.sway * 1.5;
    // Hips, for short tops; a skirt.
    if (!LONG.has(kind)) {
        if (look.bottom === 'skirt' && !WHOLE.has(kind)) {
            const s = poly([at(-b.wa, 0.8), at(b.wa, 0.8), [hip[0] + b.hi + 4 + sway, hip[1] + 6], [hip[0] - b.hi - 4 + sway, hip[1] + 6]]);
            paint(p, s, d.bottom, { sh: 2 });
            for (const u of [-1, 0, 1])
                stroke(p, [at(u * 3, 0.95), [hip[0] + u * 5 + sway, hip[1] + 5]], d.bottom[1], s);
        }
        else
            paint(p, box(round(hip[0] - b.hi), round(hip[1] - 3), round(b.hi * 2), 5), d.bottom, { sh: 2, hi: 0 });
    }
    const puffy = ['puffer', 'hoodie', 'sweater', 'spacesuit', 'shearling'].includes(kind) ? 1 : 0;
    const body = torsoShape(q, puffy, kind === 'crop-top' ? 0.7 : 1.08);
    if (kind === 'crop-top')
        paint(p, torsoShape(q, -1), d.skin, { sh: 2, hi: 0 });
    if (kind === 'off-shoulder') {
        paint(p, torsoShape(q, -0.5), d.skin, { sh: 2, hi: 0 });
        const s = poly([at(-b.sh - 0.5, 0.2), at(b.sh + 0.5, 0.2), at(b.wa, 0.78), at(-b.wa, 0.78)]);
        paint(p, s, top, { sh: 3 });
        pattern(p, q, d, s);
    }
    else if (kind === 'overalls') {
        paint(p, body, trim, { sh: 3 });
        paint(p, poly([at(-b.sh * 0.6, 0.35), at(b.sh * 0.6, 0.35), at(b.hi, 1.1), at(-b.hi, 1.1)]), d.bottom, { sh: 2 });
        for (const s of [-1, 1]) {
            stroke(p, [at(s * b.sh * 0.5, 0), at(s * b.sh * 0.5, 0.4)], d.bottom[2]);
            p.set(...at(s * b.sh * 0.5, 0.4), GOLD[3]);
        }
    }
    else {
        paint(p, body, top, { sh: 3 });
        pattern(p, q, d, body);
    }
    const neckline = (c, w = 3) => flat(p, blob([at(-w, -0.03), at(w, -0.03), at(w - 1, 0.12), at(1 - w, 0.12)]), c);
    const line = (u, c) => stroke(p, [at(u, 0.05), at(u, 1)], c, body);
    switch (kind) {
        case 'hoodie':
            paint(p, blob([at(-6, 0.05), at(-4, -0.08), at(4, -0.08), at(6, 0.05), at(0, 0.18)]), trim, { sh: 1 });
            p.line(...at(-2, 0.18), ...at(-2, 0.4), WHITE);
            p.line(...at(2, 0.18), ...at(2, 0.34), WHITE);
            break;
        case 'tee':
        case 'band-tee':
        case 'crop-top':
            neckline(d.skin[2]);
            if (kind === 'band-tee')
                dots(p, ...at(-3, 0.34).map(round), ['.a...a.', 'aaa.aaa', 'aabbbaa', '.aabaa.', '..aaa..', '...a...'], { a: trim[3], b: trim[1] });
            break;
        case 'tank':
            for (const s of [-1, 1])
                flat(p, poly([at(s * (b.sh - 3), -0.02), at(s * (b.sh + 1), 0), at(s * (b.sh + 1), 0.28), at(s * (b.sh - 2), 0.28)]).and((x, y) => body.has(x, y)), d.skin[2]);
            neckline(d.skin[2], 4);
            break;
        case 'polo':
            for (const s of [-1, 1])
                paint(p, poly([at(0, 0.02), at(s * 5, -0.03), at(s * 3, 0.16)]), trim, { sh: 0, hi: 0 });
            break;
        case 'denim-jacket':
        case 'leather-jacket':
            flat(p, poly([at(-3, 0), at(3, 0), at(3, 1.05), at(-3, 1.05)]), trim[2]);
            for (const s of [-1, 1])
                paint(p, poly([at(s * 2.5, 0), at(s * 7, 0.05), at(s * 3.5, 0.34)]), [top[0], top[2], top[3], top[3], top[4]], { sh: 0, hi: 0 });
            break;
        case 'suit':
            flat(p, poly([at(-3, 0), at(3, 0), at(0, 0.6)]), WHITE);
            p.line(...at(0, 0.06), ...at(0, 0.5), trim[2]);
            p.line(...at(1, 0.06), ...at(1, 0.42), trim[1]);
            p.set(...at(0, 0.76), GOLD[3]);
            break;
        case 'cardigan':
            flat(p, poly([at(-3, 0), at(3, 0), at(0, 0.55)]), trim[3]);
            line(0, top[1]);
            for (const v of [0.6, 0.78, 0.96])
                p.set(...at(1, v), trim[4]);
            break;
        case 'sweater':
            paint(p, blob([at(-4, 0), at(4, 0), at(3, 0.12), at(-3, 0.12)]), trim, { sh: 0, hi: 0 });
            p.line(...at(-b.wa, 1), ...at(b.wa, 1), top[1]);
            break;
        case 'turtleneck':
            paint(p, box(round(q.sh[0] - 4), round(q.sh[1] - 3), 9, 4), top, { sh: 1, hi: 0 });
            break;
        case 'jumpsuit':
        case 'tracksuit':
            line(0, trim[3]);
            if (kind === 'jumpsuit')
                p.rect(...at(-b.wa, 0.8).map(round), round(b.wa * 2), 2, trim[2]);
            else
                for (const s of [-1, 1])
                    line(s * (b.sh - 2), WHITE);
            break;
        case 'puffer':
            for (const v of [0.3, 0.55, 0.8])
                p.line(...at(-b.wa - 1, v), ...at(b.wa + 1, v), top[1]);
            line(0, trim[2]);
            break;
        case 'dress':
        case 'raincoat':
        case 'robe':
        case 'kimono': {
            const flare = kind === 'dress' ? 5 : 2;
            const s = poly([at(-b.wa, 0.72), at(b.wa, 0.72), [hip[0] + b.hi + flare + sway, -5], [hip[0] - b.hi - flare + sway, -5]]);
            paint(p, s, top, { sh: 3 });
            if (kind === 'raincoat') {
                for (const v of [0.25, 0.6, 0.95])
                    p.rect(...at(1, v).map(round), 2, 1, trim[3]);
                stroke(p, [at(0, 0), [hip[0] + sway, -6]], top[1]);
            }
            else {
                p.rect(...at(-b.wa, 0.7).map(round), round(b.wa * 2) + 1, kind === 'kimono' ? 4 : 2, trim[2]);
                if (kind === 'dress')
                    neckline(d.skin[2]);
                else {
                    p.line(...at(-3, 0), ...at(3, 0.66), trim[3]);
                    p.line(...at(4, 0), ...at(-1, 0.4), trim[3]);
                }
                p.line(hip[0] - b.hi - flare + sway + 1, -6, hip[0] + b.hi + flare + sway - 1, -6, trim[2]);
            }
            break;
        }
        case 'field-shirt':
            line(0, top[1]);
            for (const s of [-1, 1]) {
                paint(p, poly([at(0, 0.04), at(s * 6, -0.05), at(s * 5, 0.2)]), trim, { sh: 0, hi: 0 });
                p.rect(...at(s > 0 ? 3 : -b.sh + 2, 0.34).map(round), 4, 4, top[1]);
            }
            break;
        case 'off-shoulder':
            for (let u = -b.sh; u <= b.sh; u += 3)
                paint(p, ell(...at(u, 0.24).map(round), 2), top, { sh: 1, hi: 0, line: false });
            p.line(...at(-b.sh, 0.32), ...at(b.sh, 0.32), top[1]);
            break;
        case 'spacesuit':
            paint(p, box(round(q.sh[0]) - 7, round(q.sh[1]) - 2, 15, 4), trim, { sh: 1, hi: 1 });
            p.rect(...at(-b.wa - 1, 0.86).map(round), round(b.wa * 2) + 3, 2, trim[2]);
            p.rect(...at(-b.sh + 2, 0.24).map(round), 5, 3, d.accent[3]);
            p.rect(...at(-b.sh + 3, 0.44).map(round), 2, 2, [57, 224, 255]);
            break;
        case 'flight-suit':
            p.line(...at(3, 0.02), ...at(-2, 0.95), trim[3]);
            for (const s of [-1, 1])
                paint(p, poly([at(0, 0.02), at(s * 6, -0.05), at(s * 4, 0.16)]), ramp(top[3]), { sh: 0, hi: 0 });
            p.rect(...at(-b.sh + 2, 0.22).map(round), 2, 2, GOLD[4]);
            p.rect(...at(b.sh - 4, 0.22).map(round), 2, 2, [57, 224, 255]);
            break;
        case 'tailcoat':
            flat(p, poly([at(-2.5, 0), at(2.5, 0), at(2, 1.05), at(-2, 1.05)]), trim[2]);
            for (const s of [-1, 1]) {
                paint(p, poly([at(s * 2.5, 0), at(s * 7, 0.03), at(s * 3, 0.42)]), [top[0], trim[1], trim[3], trim[3], trim[4]], { sh: 0, hi: 0 });
                p.rect(...at(s > 0 ? b.sh - 3 : -b.sh, 0.02).map(round), 4, 2, trim[3]);
            }
            for (const v of [0.5, 0.7])
                for (const s of [-1, 1])
                    p.set(...at(s * 4, v), trim[4]);
            break;
        case 'shearling':
            line(0, top[1]);
            paint(p, blob([at(-7, 0.02), at(-5, -0.1), at(5, -0.1), at(7, 0.02), at(3, 0.16), at(-3, 0.16)]), ramp(mix(trim[3], WHITE, 0.3)), { sh: 1, hi: 1 });
            p.rect(...at(-b.wa - 1, 0.96).map(round), round(b.wa * 2) + 3, 3, mix(trim[3], WHITE, 0.3));
            break;
        case 'gown': {
            const s = poly([at(-b.wa, 0.72), at(b.wa, 0.72), [hip[0] + b.hi + 9 + sway, -3], [hip[0] - b.hi - 9 + sway, -3]]);
            paint(p, s, top, { sh: 3 });
            for (const u of [-1, 1])
                stroke(p, [at(u * 3, 0.8), [hip[0] + u * 8 + sway, -6]], top[1], s);
            p.rect(hip[0] - b.hi - 9 + sway, -5, round((b.hi + 9) * 2) + 1, 2, trim[3]);
            paint(p, box(round(q.sh[0]) - 4, round(q.sh[1]) - 2, 9, 3), trim, { sh: 0, hi: 0 });
            paint(p, blob([at(-3, 0.06), at(3, 0.06), at(2, 0.4), at(0, 0.5), at(-2, 0.4)]), trim, { sh: 1, hi: 0 });
            break;
        }
        case 'band-uniform':
            p.line(...at(-b.sh + 1, 0.05), ...at(b.wa - 1, 0.95), WHITE);
            p.line(...at(b.sh - 1, 0.05), ...at(-b.wa + 1, 0.95), WHITE);
            for (const v of [0.2, 0.5, 0.8])
                p.rect(...at(0, v).map(round), 2, 1, GOLD[3]);
            for (const s of [-1, 1])
                p.rect(...at(s > 0 ? b.sh - 3 : -b.sh, 0).map(round), 4, 2, GOLD[2]);
            break;
    }
    if (look.build === 'expecting' && look.form === 'person')
        paint(p, ell(...at(1, 0.74).map(round), 8, 7), top, { sh: 3, hi: 1 });
    layer(p, q, d);
    if (d.has('shoulder-bag')) {
        stroke(p, [at(b.sh - 2, 0.02), at(-b.hi - 2, 0.9)], d.accent[1]);
        stroke(p, [at(b.sh - 3, 0.02), at(-b.hi - 3, 0.9)], d.accent[2]);
        paint(p, box(round(hip[0] - b.hi) - 10, round(hip[1] - 4), 10, 10), d.accent, { sh: 2, hi: 1 });
        p.rect(hip[0] - b.hi - 9, hip[1] - 1, 8, 1, d.accent[1]);
    }
    if (d.has('baby-carrier')) {
        for (const s of [-1, 1])
            p.line(...at(s * (b.sh - 3), 0), ...at(s * 5, 0.5), d.accent[1]);
        const [x, y] = at(0, 0.38).map(round);
        paint(p, blob([[x - 7, y + 2], [x + 7, y + 2], [x + 7, y + 10], [x + 3, y + 14], [x - 3, y + 14], [x - 7, y + 10]]), d.accent, { sh: 2, hi: 1 });
        paint(p, ell(x, y, 5, 4.6), d.skin, { sh: 1, hi: 0 });
        for (const s of [-1, 1])
            p.rect(x + s * 2 - 1, y + 1, 2, 1, INK);
        p.rect(x - 2, y - 5, 4, 1, d.hair[1]);
    }
    if (d.has('scarf')) {
        paint(p, box(round(q.sh[0]) - 7, round(q.sh[1]) - 2, 15, 5), d.accent, { sh: 1 });
        paint(p, box(round(q.sh[0]) + 2, round(q.sh[1]) + 2, 5, 11), d.accent, { sh: 1 });
    }
    if (d.has('choker')) {
        p.rect(round(q.sh[0]) - 4, round(q.sh[1]), 9, 2, INK);
        p.rect(round(q.sh[0]), round(q.sh[1]) + 1, 2, 2, d.accent[3]);
    }
    if (d.has('chain')) {
        stroke(p, [at(-4, 0), at(0, 0.5), at(4, 0)], GOLD[3]);
        p.rect(...at(0, 0.26).map(round), 2, 2, GOLD[4]);
    }
    if (d.has('backpack'))
        for (const s of [-1, 1])
            p.line(...at(s * (b.sh - 3), 0), ...at(s * (b.sh - 3), 0.6), trim[1]);
}
function pattern(p, q, d, body) {
    const c = d.trim[2];
    const inside = (x, y) => body.has(x, y) && body.has(x + 1, y) && body.has(x - 1, y) && body.has(x, y + 1);
    const each = (f, a = 1) => {
        for (let y = body.y; y < body.y + body.h; y++)
            for (let x = body.x; x < body.x + body.w; x++)
                if (inside(x, y) && f(x - round(q.sh[0]), y - body.y))
                    p.set(x, y, c, a);
    };
    const badge = (rows) => {
        const [x, y] = q.at(0, 0.5).map(round);
        dots(p, x - (rows[0].length >> 1), y - (rows.length >> 1), rows, { a: d.trim[3] });
    };
    switch (d.look.pattern === 'plain' && d.look.outfit === 'flannel' ? 'check' : d.look.pattern) {
        case 'stripes':
            return each((_, y) => y % 5 >= 3);
        case 'check':
            return each((x, y) => (x + 60) % 5 === 0 || y % 5 === 0, 0.7);
        case 'dots':
            return each((x, y) => (y % 6 === 2 && (x + 60) % 6 === 0) || (y % 6 === 5 && (x + 60) % 6 === 3));
        case 'sequins':
            each((x, y) => (x + y + 60) % 3 === 0, 0.8);
            for (let y = body.y + 1; y < body.y + body.h; y += 4)
                for (let x = body.x + ((y >> 2) & 1) * 3; x < body.x + body.w; x += 6)
                    if (inside(x, y))
                        p.set(x, y, WHITE);
            return;
        case 'colour-block':
            return each((_, y) => y > body.h * 0.55);
        case 'star':
            return badge(['...a...', '..aaa..', 'aaaaaaa', '.aaaaa.', '.aa.aa.', '.a...a.']);
        case 'bolt':
            return badge(['...aa', '..aa.', '.aaaa', '..aa.', '.aa..', '.a...']);
        case 'heart':
            return badge(['.a.a.', 'aaaaa', 'aaaaa', '.aaa.', '..a..']);
    }
}
function layer(p, q, d) {
    const { at, b, hip } = q;
    const kind = d.look.layer;
    const r = d.layer;
    if (kind === 'none')
        return;
    if (kind === 'waist-tie') {
        paint(p, box(round(hip[0] - b.hi - 1), round(hip[1] - 4), round(b.hi * 2 + 3), 4), r, { sh: 1 });
        paint(p, poly([[hip[0] - 3, hip[1] - 1], [hip[0] + 1, hip[1] - 1], [hip[0] - 3, hip[1] + 8], [hip[0] - 8, hip[1] + 6]]), r, { sh: 1 });
        return;
    }
    const len = kind === 'long-coat' ? 1.45 : kind === 'vest' ? 0.95 : 1.08;
    for (const s of [-1, 1]) {
        paint(p, poly([at(s * 3.5, -0.02), at(s * (b.sh - 0.5), 0), at(s * (b.sh + 1), 0.2), at(s * (b.wa + 1), 0.66), at(s * (b.hi + 1), len), at(s * 4.5, len), at(s * 4, 0.45)]), r, { sh: s > 0 ? 2 : 1 });
        if (kind === 'leather' || kind === 'long-coat' || kind === 'denim')
            paint(p, poly([at(s * 3, 0), at(s * 7, 0.06), at(s * 4, 0.34)]), [r[0], r[2], r[3], r[3], r[4]], { sh: 0, hi: 0 });
        if (kind === 'varsity')
            p.rect(...at(s > 0 ? 4.5 : -b.hi, len - 0.12).map(round), round(b.hi - 4), 2, WHITE);
        if (kind === 'cardigan' && s > 0)
            for (const v of [0.5, 0.72, 0.94])
                p.set(...at(5, v), WHITE);
    }
}
function arms(p, q, d, hands) {
    const { at, b } = q;
    const { look } = d;
    const layered = !['none', 'waist-tie', 'vest'].includes(look.layer);
    const short = !layered && ['tee', 'band-tee', 'crop-top', 'dress', 'overalls', 'polo', 'off-shoulder'].includes(look.outfit);
    const bare = !layered && look.outfit === 'tank';
    const from = !layered && look.outfit === 'off-shoulder' ? 0.55 : 0;
    const r = layered ? (look.layer === 'varsity' ? ramp(WHITE) : d.layer) : look.outfit === 'overalls' ? d.trim : d.top;
    const wide = look.outfit === 'kimono' || look.outfit === 'robe' ? 1.6 : ['hoodie', 'puffer', 'sweater', 'spacesuit', 'shearling'].includes(look.outfit) || layered ? 0.7 : 0;
    for (const k of [0, 1]) {
        const s = k ? 1 : -1;
        const a = at(s * (b.sh - 1), 0.14);
        const z = hands[k];
        // One soft curve, the elbow hanging out and down.
        const e = [(a[0] + z[0]) / 2 + s * 2.5, max(a[1], z[1]) * 0.35 + ((a[1] + z[1]) / 2) * 0.65 + 2.5];
        paint(p, limb([a, e, z], [b.arm * 0.9, b.arm * 0.85, b.arm * 0.8]), d.skin, { sh: 1, hi: 0 });
        if (!bare) {
            const cuff = short ? [a[0] + (e[0] - a[0]) * 0.7, a[1] + (e[1] - a[1]) * 0.7] : [e[0] + (z[0] - e[0]) * 0.72, e[1] + (z[1] - e[1]) * 0.72];
            paint(p, short ? limb([[a[0] + (cuff[0] - a[0]) * from, a[1] + (cuff[1] - a[1]) * from], cuff], [b.arm + 0.7 + from, b.arm + 0.7 + from]) : limb([a, e, cuff], [b.arm + wide * 0.6, b.arm + wide * 0.6, b.arm * 0.9 + wide]), r, { sh: 1, hi: 0 });
            if (look.outfit === 'tracksuit' && !layered)
                stroke(p, [a, e, cuff], WHITE);
        }
        paint(p, ell(round(z[0]), round(z[1]), 2.4), d.skin, { sh: 0, hi: 0 });
    }
}
// --- head ----------------------------------------------------------------------------
const RX = 16;
const RY = 14;
const headShape = (x, y) => blob([[x, y - RY], [x + 11, y - 12], [x + RX, y - 2], [x + 15, y + 6], [x + 10, y + 12], [x, y + RY], [x - 10, y + 12], [x - 15, y + 6], [x - RX, y - 2], [x - 11, y - 12]]);
function head(p, q, d, f, mood, instrument) {
    const [x, y] = q.head;
    const { skin } = d;
    p.rect(round(q.sh[0]) - 2, y + 11, 5, max(2, round(q.sh[1]) - y - 10), skin[1]);
    for (const s of [-1, 1])
        paint(p, ell(x + s * RX, y + 3, 2.6), skin, { sh: 0, hi: 0 });
    if (d.has('earrings'))
        for (const s of [-1, 1])
            p.rect(x + s * (RX + 1) - 1, y + 7, 2, 3, GOLD[3]);
    const shape = headShape(x, y);
    paint(p, shape, skin, { sh: 2, hi: 0 });
    // Cheeks.
    const blush = mix(skin[2], [230, 84, 96], 0.34);
    for (const s of [-1, 1])
        flat(p, ell(x + s * 10, y + 7, 2, 1), blush);
    // Eyes: simple ovals with a glint; they glance to a side.
    const look = f.look ?? 0;
    for (const s of [-1, 1]) {
        const ex = x + s * 6 + look * 2 - 1;
        if (f.blink || d.has('closed-eyes'))
            p.rect(ex - 1, y + 4, 5, 1, INK);
        else if (mood === 'low') {
            p.rect(ex - 1, y + 2, 4, 1, INK);
            p.rect(ex, y + 3, 3, 3, INK);
            p.set(ex, y + 3, WHITE);
        }
        else {
            p.rect(ex, y, 3, 6, INK);
            p.rect(ex, y + 1, 1, 2, WHITE);
            if (mood === 'bright')
                p.line(ex - 1, y - 4, ex + 2, y - 5, mix(d.hair[1], INK, 0.3));
        }
    }
    // Mouth.
    const m = [120, 34, 52];
    const mx = x + look;
    if (instrument === 'microphone' && q.size > 0) {
        flat(p, ell(mx, y + 9, 2, q.hit > 0.4 || q.off > 0.4 ? 2 : 1), m);
    }
    else if (mood === 'bright') {
        p.rect(mx - 3, y + 8, 7, 1, m);
        p.rect(mx - 2, y + 9, 5, 1, [226, 96, 104]);
        p.rect(mx - 1, y + 10, 3, 1, m);
    }
    else if (mood === 'low') {
        p.rect(mx - 1, y + 9, 3, 1, m);
        p.set(mx - 2, y + 10, m);
        p.set(mx + 2, y + 10, m);
    }
    else {
        p.rect(mx - 1, y + 10, 3, 1, m);
        p.set(mx + 2, y + 9, m);
    }
    if (d.has('freckles'))
        for (const [a, b] of [[-9, 5], [-7, 6], [7, 6], [9, 5]])
            p.set(x + a, y + b, skin[1]);
    if (d.has('face-paint')) {
        p.rect(x - 12, y + 6, 4, 1, d.accent[3]);
        p.rect(x - 11, y + 8, 4, 1, d.trim[3]);
        p.rect(x + 9, y + 6, 4, 1, d.accent[3]);
        p.rect(x + 8, y + 8, 4, 1, d.trim[3]);
    }
    const fh = d.look.facialHair;
    const hr = d.hair;
    if (fh === 'stubble')
        for (let i = -9; i <= 9; i++)
            for (let j = 9; j <= 13; j++)
                if ((i + j) % 2 === 0 && shape.has(x + i, y + j) && j > 12 - abs(i) * 0.3)
                    p.set(x + i, y + j, hr[1], 0.5);
    if (fh === 'beard') {
        paint(p, shape.and((a, b) => b > y + 7 + (abs(a - x) < 5 ? 4 : 0) - max(0, abs(a - x) - 9) * 0.6), hr, { sh: 2, hi: 0 });
        p.rect(x - 5, y + 7, 11, 1, hr[2]);
    }
    if (fh === 'moustache')
        paint(p, blob([[x, y + 7], [x + 5, y + 7], [x + 6, y + 9], [x, y + 8.5], [x - 6, y + 9], [x - 5, y + 7]]), hr, { sh: 0, hi: 0 });
    if (fh === 'goatee')
        paint(p, ell(x, y + 13, 3, 2), hr, { sh: 1, hi: 0 });
    hairFront(p, q, d);
    glasses(p, x + look, y, d);
    hats(p, x, y, d);
}
function glasses(p, x, y, d) {
    const frame = (fill, col, round_) => {
        for (const s of [-1, 1]) {
            const e = round_ ? ell(x + s * 7, y + 3, 5) : box(x + s * 7 - 5, y - 1, 11, 8);
            if (fill)
                flat(p, e, fill);
            for (let j = e.y; j < e.y + e.h; j++)
                for (let i = e.x; i < e.x + e.w; i++)
                    if (e.has(i, j) && !(e.has(i - 1, j) && e.has(i + 1, j) && e.has(i, j - 1) && e.has(i, j + 1)))
                        p.set(i, j, col);
            if (fill)
                p.line(x + s * 7 - 3, y + 3, x + s * 7 - 1, y + 1, WHITE);
        }
        p.rect(x - 1, y + 2, 3, 1, col);
    };
    if (d.has('glasses'))
        frame(null, INK, false);
    if (d.has('round-glasses'))
        frame(null, GOLD[1], true);
    if (d.has('sunglasses'))
        frame(mix(d.accent[1], INK, 0.35), INK, false);
    if (d.has('visor')) {
        const v = d.look.colours.accent ? d.accent : ramp('#b06bff');
        paint(p, blob([[x - 17, y - 3], [x, y - 5], [x + 17, y - 3], [x + 16, y + 6], [x + 5, y + 7], [x, y + 5], [x - 5, y + 7], [x - 16, y + 6]]), v, { sh: 2, hi: 1 });
        p.rect(x - 11, y - 1, 9, 1, v[4]);
        p.rect(x - 12, y + 1, 4, 1, v[4]);
        p.rect(x + 6, y - 1, 4, 1, v[3]);
    }
    if (d.has('heart-glasses'))
        for (const s of [-1, 1]) {
            dots(p, x + s * 7 - 4, y - 1, ['.aa.aa.', 'aabaaaa', 'aaaaaaa', 'aaaaaaa', '.aaaaa.', '..aaa..', '...a...'], { a: hex('#e8436a'), b: WHITE });
            p.rect(x - 1, y + 2, 3, 1, hex('#a82a4c'));
        }
}
/** Head-relative points: hair was designed on a 13×13 head. */
const on = (x, y) => (pts) => pts.map(([a, b]) => [x + a * 1.25, y + b * 1.1]);
function hairBack(p, q, d) {
    const [x, y] = q.head;
    const H = on(x, y);
    const r = d.hair;
    const lag = -q.sway * (q.size > 1 ? 1.4 : 0.7);
    const tip = d.hair2 ?? r;
    switch (d.look.hair) {
        case 'afro':
            paint(p, blob(H([[0, -21], [12, -18], [18, -8], [18, 3], [12, 10], [-12, 10], [-18, 3], [-18, -8], [-12, -18]])), r, { sh: 4, hi: 2 });
            break;
        case 'long':
        case 'wavy': {
            const w = d.look.hair === 'wavy' ? 3 : 0;
            const s = blob(H([[0, -14], [13, -9], [16, 4], [14, 13], [15 + w + lag, 24], [8 + lag, 28], [-8 + lag, 28], [-15 - w + lag, 24], [-14, 13], [-16, 4], [-13, -9]]));
            paint(p, s, r, { sh: 3 });
            if (d.hair2)
                paint(p, s.and((_, b) => b > y + 21), tip, { sh: 2, hi: 0 });
            break;
        }
        case 'bob':
            paint(p, blob(H([[0, -15], [13, -11], [17, 0], [16, 12], [9, 14], [-9, 14], [-16, 12], [-17, 0], [-13, -11]])), r, { sh: 3, hi: 0 });
            break;
        case 'mullet':
            paint(p, blob(H([[-11, 0], [11, 0], [13, 14], [8 + lag, 20], [-8 + lag, 20], [-13, 14]])), tip, { sh: 2 });
            break;
        case 'ponytail': {
            const s = limb(H([[-9, -12], [-18, -9], [-20 + lag, 6], [-16 + lag * 2, 16]]), [3, 5, 4.5, 1.5]);
            paint(p, s, tip, { sh: 2 });
            break;
        }
        case 'pigtails':
            for (const s of [-1, 1])
                paint(p, limb(H([[s * 12, -4], [s * 19, 2], [s * 18 + lag, 16]]), [3, 4.6, 1.8]), tip, { sh: 2 });
            break;
        case 'braids':
            for (const s of [-1, 1]) {
                paint(p, limb(H([[s * 13, 0], [s * 15 + lag, 24]]), [2.8, 2.2]), r, { sh: 1 });
                for (let j = 6; j < 24; j += 4)
                    p.rect(x + s * 18 - 3, y + j, 5, 1, r[0]);
                p.rect(round(x + s * 18.5 - 2 + lag), y + 24, 4, 2, d.accent[3]);
            }
            break;
        case 'locs':
            for (let k = -3; k <= 3; k++)
                paint(p, limb(H([[k * 4.6, -4], [k * 4.8 + lag, 18 + (k & 1) * 3]]), [2.7, 2.2]), k % 2 && d.hair2 ? tip : r, { sh: 1, hi: 0 });
            break;
        case 'space-buns':
            for (const s of [-1, 1])
                paint(p, ell(round(x + s * 13), y - 15, 6.5), tip, { sh: 2, hi: 1 });
            break;
        case 'bun':
            paint(p, ell(x, y - 18, 6.5, 6), tip, { sh: 2, hi: 1 });
            break;
    }
}
function hairFront(p, q, d) {
    const [x, y] = q.head;
    const H = on(x, y);
    const r = d.hair;
    const tip = d.hair2 ?? r;
    const shape = headShape(x, y);
    const lag = -q.sway * (q.size > 1 ? 1 : 0.5);
    const cap = (pts, c = r) => {
        const s = blob(H(pts));
        paint(p, s, c, { sh: 2, hi: 2 });
        return s;
    };
    const sides = (c, to = 0) => paint(p, shape.and((a, b) => b < y + to && (abs(a - x) > 11 || b < y - 8)), c, { sh: 0, hi: 0, line: false });
    const fringe = [[-13, 3], [-14, -6], [-9, -14], [0, -16], [9, -14], [14, -6], [13, 3], [11, -3], [6, -7], [0, -5], [-6, -6], [-11, -2]];
    switch (d.look.hair) {
        case 'bald':
            p.rect(x - 7, y - 10, 5, 1, d.skin[4]);
            break;
        case 'buzz':
            paint(p, shape.and((a, b) => b < y - 5 || (abs(a - x) > 12 && b < y)), ramp(mix(r[2], d.skin[2], 0.3)), { sh: 0, hi: 0, line: false });
            break;
        case 'fade':
            sides(ramp(mix(r[2], d.skin[2], 0.45)), 2);
            cap([[-11, -7], [-12, -13], [-5, -17], [5, -17], [12, -13], [11, -7], [0, -8]]);
            break;
        case 'afro':
            cap([[-14, 1], [-15, -8], [-8, -15], [0, -17], [8, -15], [15, -8], [14, 1], [11, -5], [0, -8], [-11, -5]]);
            break;
        case 'mohawk':
            sides(ramp(mix(r[2], d.skin[2], 0.5)), 0);
            paint(p, poly(H([[-5, -7], [-7, -15], [-5 + lag, -23], [-1, -19], [1 + lag, -26], [4, -19], [7 + lag, -22], [7, -13], [5, -7]])), tip, { sh: 2, hi: 2 });
            break;
        case 'spiky':
            sides(tip, 1);
            paint(p, poly(H([[-13, -1], [-17, -9], [-12, -11], [-14 + lag, -20], [-6, -16], [-3 + lag, -24], [3, -17], [9 + lag, -22], [11, -14], [17, -13], [14, -5], [13, -1], [8, -6], [3, -3], [-2, -7], [-8, -3]])), r, { sh: 2, hi: 2 });
            break;
        case 'curly': {
            const s = [[-12, -6], [-9, -12], [-3, -15], [4, -15], [10, -12], [13, -6], [-13, 0], [13, 0], [-5, -9], [2, -10], [8, -8]].map(([a, b]) => ell(round(x + a * 1.25), round(y + b * 1.1), 5)).reduce((m, n) => m.or(n));
            paint(p, s, r, { sh: 2, hi: 2 });
            for (const [a, b] of [[-9, -10], [-1, -14], [7, -11], [-13, -3], [12, -4]])
                p.rect(round(x + a * 1.2), y + b, 3, 1, r[1]);
            break;
        }
        case 'swept':
            sides(ramp(r[1]), 2);
            cap([[-13, 0], [-15, -8], [-8, -17], [4, -20], [15, -15], [17, -8], [13, -4], [8, -8], [0, -7], [-9, -6]], tip);
            break;
        case 'bob':
            cap([[-16, 12], [-17, 0], [-12, -13], [0, -17], [12, -13], [17, 0], [16, 12], [12, 9], [11, -3], [0, -4], [-11, -3], [-12, 9]]);
            break;
        case 'long':
        case 'wavy':
            cap([[-14, 9], [-15, -5], [-10, -14], [0, -17], [10, -14], [15, -5], [14, 9], [12, 0], [7, -7], [-2, -12], [-7, -6], [-12, 0]]);
            break;
        case 'short':
            sides(r, 1);
            cap([[-13, -2], [-14, -9], [-8, -16], [3, -17], [12, -13], [14, -5], [12, -3], [7, -8], [0, -6], [-7, -8]]);
            break;
        case 'mullet':
            cap([[-13, 2], [-15, -7], [-8, -16], [2, -18], [11, -14], [14, -6], [13, 2], [9, -6], [4, -4], [0, -8], [-5, -4], [-9, -7]]);
            break;
        default:
            cap(fringe);
    }
}
function hats(p, x, y, d) {
    const { has, accent: a, trim } = d;
    const cap = (pts, r = a) => paint(p, blob(on(x, y)(pts)), r, { sh: 3, hi: 2 });
    if (has('beanie')) {
        cap([[-14, -5], [-13, -15], [-5, -21], [5, -21], [13, -15], [14, -5]]);
        paint(p, box(x - 18, y - 10, 37, 6), a, { sh: 1 });
        paint(p, ell(x, y - 24, 3), trim, { sh: 1 });
    }
    if (has('cap')) {
        cap([[-14, -5], [-13, -14], [-5, -19], [6, -19], [13, -14], [14, -5]]);
        paint(p, blob([[x + 4, y - 7], [x + 18, y - 8], [x + 26, y - 5], [x + 18, y - 3], [x + 4, y - 4]]), trim, { sh: 1 });
    }
    if (has('bucket-hat')) {
        cap([[-11, -7], [-10, -18], [10, -18], [11, -7]]);
        paint(p, poly([[x - 14, y - 10], [x + 14, y - 10], [x + 21, y - 3], [x - 21, y - 3]]), a, { sh: 2 });
    }
    if (has('cowboy-hat')) {
        const r = ramp('#9a6840');
        cap([[-10, -8], [-10, -21], [-3, -23], [0, -20], [3, -23], [10, -21], [10, -8]], r);
        p.rect(x - 12, y - 12, 25, 3, a[2]);
        paint(p, blob([[x - 27, y - 13], [x - 16, y - 8], [x + 16, y - 8], [x + 27, y - 13], [x + 16, y - 4], [x - 16, y - 4]]), r, { sh: 1 });
    }
    if (has('straw-hat')) {
        const r = ramp('#c9a66b');
        cap([[-10, -8], [-10, -17], [-5, -21], [5, -21], [10, -17], [10, -8]], r);
        p.rect(x - 12, y - 13, 25, 3, a[1]);
        paint(p, blob([[x - 29, y - 8], [x - 14, y - 12], [x + 14, y - 12], [x + 29, y - 8], [x + 14, y - 5], [x - 14, y - 5]]), r, { sh: 1 });
        for (let i = -24; i < 26; i += 5)
            p.set(x + i, y - 8, r[1]);
    }
    if (has('goggles')) {
        paint(p, box(x - 17, y - 13, 35, 5), ramp('#8f97b3'), { sh: 1, hi: 0 });
        for (const s of [-1, 1]) {
            paint(p, ell(x + s * 7, y - 11, 6, 4.4), ramp('#8f97b3'), { sh: 1, hi: 0 });
            flat(p, ell(x + s * 7, y - 11, 4, 2.6), [57, 224, 255]);
            p.rect(x + s * 7 - 2, y - 13, 2, 1, WHITE);
        }
    }
    if (has('hair-comb')) {
        p.rect(x - 7, y - 16, 15, 2, GOLD[3]);
        for (let i = -6; i < 8; i += 3)
            p.rect(x + i, y - 18, 1, 2, GOLD[4]);
    }
    if (has('hair-clip')) {
        p.rect(x + 9, y - 10, 5, 2, GOLD[4]);
        p.rect(x + 11, y - 12, 2, 6, GOLD[3]);
    }
    if (has('trilby')) {
        cap([[-10, -8], [-9, -19], [-2, -20], [1, -18], [9, -20], [10, -8]], trim);
        p.rect(x - 12, y - 12, 25, 3, a[2]);
        paint(p, blob([[x - 21, y - 6], [x - 12, y - 9], [x + 12, y - 9], [x + 21, y - 7], [x + 14, y - 5], [x - 14, y - 4]]), trim, { sh: 1 });
    }
    if (has('beret')) {
        paint(p, blob([[x - 19, y - 10], [x - 12, y - 21], [x + 8, y - 22], [x + 21, y - 14], [x + 14, y - 8], [x - 12, y - 7]]), a, { sh: 3, hi: 2 });
        p.rect(x - 1, y - 24, 2, 3, a[1]);
    }
    if (has('headband'))
        paint(p, box(x - 16, y - 9, 33, 5), a, { sh: 1 });
    if (has('bandana')) {
        paint(p, box(x - 16, y - 10, 33, 6), a, { sh: 1 });
        for (let i = -13; i < 16; i += 5)
            p.set(x + i, y - 8, WHITE);
        paint(p, poly([[x + 15, y - 8], [x + 23, y - 12], [x + 22, y - 3]]), a, { sh: 1 });
    }
    if (has('cat-ears'))
        for (const s of [-1, 1]) {
            paint(p, poly([[x + s * 6, y - 14], [x + s * 15, y - 9], [x + s * 14, y - 23]]), ramp(BLACK), { sh: 1, hi: 0 });
            paint(p, poly([[x + s * 9, y - 14], [x + s * 13, y - 12], [x + s * 13, y - 18]]), ramp('#ec8fb0'), { sh: 0, hi: 0, line: false });
        }
    if (has('flower-crown'))
        for (let k = -3; k <= 3; k++) {
            const fx = x + k * 5;
            const fy = y - 11 - round(3 - abs(k));
            paint(p, ell(fx, fy, 2.6), ramp(['#f2a7c3', '#f7e27a', '#ffffff'][(k + 3) % 3]), { sh: 0, hi: 0 });
            p.set(fx, fy, GOLD[2]);
        }
    if (has('bow')) {
        for (const s of [-1, 1])
            paint(p, poly([[x + 10, y - 14], [x + 10 + s * 8, y - 20], [x + 10 + s * 8, y - 9]]), a, { sh: 1 });
        p.rect(x + 9, y - 16, 3, 4, a[4]);
    }
    if (has('star-clips'))
        for (const [i, j] of [[-13, -7], [-8, -11]])
            dots(p, x + i - 2, y + j - 2, ['..a..', 'aaaaa', '.aaa.', '.a.a.'], { a: hex('#ffe26b') });
    if (has('headphones')) {
        const top = y - (d.look.hair === 'afro' ? 24 : 18);
        for (let k = 0; k <= 44; k++) {
            const t = Math.PI + (k / 44) * Math.PI;
            p.rect(x + Math.cos(t) * 18 - 1, y + 1 + Math.sin(t) * (y + 1 - top), 2, 2, INK);
        }
        for (const s of [-1, 1])
            paint(p, blob([[x + s * 15, y - 4], [x + s * 21, y - 3], [x + s * 21, y + 8], [x + s * 15, y + 9]]), a, { sh: 1, hi: 1 });
    }
}
/** Poses drawn, by what they show: those lately used, and those from before that (dropped when `kept` next fills up). */
let kept = new Map();
let older = new Map();
const MAX_KEPT = 1200;
const moves = new WeakMap();
const ids = new WeakMap();
let nextId = 1;
const idOf = (o) => {
    let v = ids.get(o);
    if (!v)
        ids.set(o, (v = nextId++));
    return v;
};
/** A student in one pose, lit; drawn the first time it's asked for. */
export function figureFrame(c, pal, f, light) {
    let move = moves.get(c);
    if (!move)
        moves.set(c, (move = moveOf(c)));
    // What this one's move doesn't use mustn't make for more poses: only a
    // step lifts a foot, and one who only bobs or nods has their hair and hems
    // swing with their hands.
    const lift = move === 'step' ? f.lift : 0;
    const over = move === 'bob' || move === 'nod' ? f.stroke : f.sway;
    const key = `${idOf(c)}|${idOf(pal)}|${f.walk ? `w${f.stride ?? 0}` : `${f.dip},${over},${f.stroke},${lift}`}|${f.size}|${f.blink ? 1 : 0}|${f.look ?? 0}|${f.walk ?? 0}|${light ? idOf(light) : 0}`;
    let p = kept.get(key);
    if (!p) {
        p = older.get(key);
        if (!p) {
            p = drawFigure(c, pal, { ...f, sway: over, lift });
            if (light)
                lightFigure(p, light.ambient, light.rim);
        }
        if (kept.size >= MAX_KEPT) {
            older = kept;
            kept = new Map();
        }
        kept.set(key, p);
    }
    return p;
}
export const GAZE_W = 150;
export const GAZE_H = 118;
/** The ground under them, in that canvas. */
export const GAZE_X = 70;
export const GAZE_Y = 112;
/** A student sitting on the ground, leaning back on a hand with a knee up. (Drawn in their colours; the hill has them dark.) */
export function gazingFigure(c, pal, g) {
    const p = new Px(GAZE_W, GAZE_H);
    p.ox = GAZE_X;
    p.oy = GAZE_Y;
    const d = dressOf(c, pal);
    if (c.look.form === 'baby')
        return drawBaby(p, c, d, STILL);
    if (c.look.form === 'chair') {
        chair(p, d);
        return p;
    }
    const up = pose(c, STILL);
    const { b } = up;
    const torsoLong = up.hip[1] - up.sh[1];
    const legLong = -up.hip[1] + 4;
    const hip = [0, -b.leg - 1];
    const sh = [-torsoLong * 0.5, hip[1] - torsoLong * 0.92 + g.breath];
    const at = (u, v) => [sh[0] + (hip[0] - sh[0]) * v + u * 0.9, sh[1] + (hip[1] - sh[1]) * v + u * 0.12];
    const q = { ...up, hip, sh, head: [round(sh[0] - 1 + g.turn * 2), round(sh[1] - 14 + (g.turn ? 0 : 1))], at };
    const bare = ['skirt', 'shorts'].includes(d.look.bottom) && !WHOLE.has(d.look.outfit);
    const cloth = bare ? d.skin : d.bottom;
    hairBack(p, q, d);
    // The arm behind them, holding them up.
    const back = at(-b.sh + 1.5, 0.12);
    paint(p, limb([back, [back[0] - 5, back[1] / 2], [back[0] - 7, -1]], [b.arm, b.arm, b.arm - 0.4]), d.top, { sh: 1, hi: 0 });
    // One leg stretched out, the other with its knee up.
    const foot = [legLong * 1.5 + 13, -2];
    paint(p, limb([hip, [foot[0] * 0.55, -b.leg - 1], foot], [b.leg + 0.6, b.leg, b.leg * 0.8]), cloth, { sh: 1, hi: 0 });
    paint(p, ell(round(foot[0]) + 2, -4, 3, 4), d.shoes, { sh: 1, hi: 0 });
    const knee = [legLong * 0.62 + 5, -legLong * 0.85 - 5];
    const near = [legLong * 0.95 + 9, -2];
    paint(p, limb([hip, knee, near], [b.leg + 0.6, b.leg, b.leg * 0.8]), cloth, { sh: 1, hi: 0 });
    paint(p, ell(round(near[0]) + 3, -2, 5, 2), d.shoes, { sh: 1, hi: 0 });
    if (LONG.has(d.look.outfit) || (d.look.bottom === 'skirt' && !WHOLE.has(d.look.outfit)))
        paint(p, blob([at(-b.hi, 0.8), at(b.hi, 0.7), [knee[0] + 2, knee[1] + 1], [knee[0] - 1, -4], [-b.hi - 3, 0]]), LONG.has(d.look.outfit) ? d.top : d.bottom, { sh: 2, hi: 0 });
    const s = torsoShape(q, ['puffer', 'hoodie', 'sweater', 'spacesuit', 'shearling'].includes(d.look.outfit) ? 1 : 0);
    paint(p, s, d.top, { sh: 2, hi: 0 });
    head(p, q, d, { ...STILL, look: g.turn }, poseOf(c.moods), 'none');
    // The other arm: over the knee, or pointing something out.
    const front = at(b.sh - 2, 0.14);
    if (g.point) {
        const far = Math.hypot(g.point[0] - front[0], g.point[1] - front[1]) || 1;
        const to = (k) => [front[0] + ((g.point[0] - front[0]) / far) * k, front[1] + ((g.point[1] - front[1]) / far) * k];
        paint(p, limb([front, to(14), to(27)], [b.arm, b.arm - 0.3, b.arm - 0.8]), d.top, { sh: 1, hi: 0 });
        paint(p, limb([to(27), to(34)], [1.2, 0.7]), d.skin, { sh: 0, hi: 0 });
    }
    else
        paint(p, limb([front, [knee[0] * 0.55, front[1] + 9], [knee[0] + 3, knee[1] - 1]], [b.arm, b.arm - 0.2, b.arm - 0.5]), d.top, { sh: 1, hi: 0 });
    return p;
}
/** What they play, by itself, as they'd hold it; its canvas is a figure's. */
export function instrumentAlone(c, pal) {
    const p = new Px(FIG_W, FIG_H);
    p.ox = FIG_X;
    p.oy = FIG_Y;
    if (c.instrument === 'none')
        return p;
    const inst = drawInstrument(c.instrument, pose(c, STILL), dressOf(c, pal));
    inst.back?.(p);
    inst.front(p);
    inst.over?.(p);
    return p;
}
