/**
 * Band Class art — what a student brings to any room: their props, the
 * weather, their lighting, and something for their instrument. Added to a
 * room before its light is worked out, so lamps light it and props sit in it.
 */
import { WALL_PROPS, modifierGroupOf } from '../../core/catalog';
import { Px, hex, mix, rng } from '../pixel';
import { bayer, vivid } from './canvas';
import { PLAIN, isBoard, standBoard } from './boards';
import { dip } from './dance';
import { INK, asBigAs, blob, box, ell, flat, glowAt, limb, mod, over, paint, plant, poly, ramp, shadow, wire } from './stage';
import { bigText, cat, dog, isDark, lamp, steam } from './scenery';
/** `things`: objects put in it by hand, wherever they were wanted. */
export function dressRoom(c, who, things = []) {
    const mods = who.scene.modifiers;
    const pick = (g) => mods.find((m) => modifierGroupOf(m) === g);
    c.live.push((p) => over(p, c.near));
    let floor = 0;
    let wall = 0;
    for (const id of mods.filter((m) => modifierGroupOf(m) === 'props')) {
        if (id === 'string-lights')
            stringLights(c);
        else if (WALL_PROPS.has(id)) {
            // Outdoors there's no wall to hang things on: they stand on an easel.
            if (c.wall.length)
                onWall(c, id, ...c.wall[wall++ % c.wall.length]);
            else if (floor < c.floor.length) {
                const [x, y] = c.floor[floor++];
                onEasel(c, id, x, y);
            }
        }
        else if (floor < c.floor.length) {
            const [x, y] = c.floor[floor++];
            asBigAs(c, x, y, () => onFloor(c, id, x, y));
        }
    }
    asBigAs(c, c.gear[0], c.gear[1], () => gear(c, who.instrument));
    for (const t of things)
        put(c, t, who.scene.kit);
    lighting(c, pick('light') ?? 'natural');
    weather(c, pick('weather') ?? 'clear');
}
function onEasel(c, id, x, y) {
    asBigAs(c, x, y, () => {
        for (const s of [-1, 1])
            paint(c.near, limb([[x, y - 46], [x + s * 13, y]], [1.2, 1.2]), ramp('#a9744a'), { sh: 0 });
        onWall(c, id, x, y - 54, c.near);
    });
}
/** Where the ground's deep in snow: skis are stuck in it. */
const SNOWY = new Set(['tahoe']);
/** Room for the largest of them, about its foot. */
const [PUT_W, PUT_H, PUT_UP] = [260, 190, 140];
/**
 * An object put somewhere by hand: a picture of its own, with what moves on it,
 * so that whoever stands behind it is behind it (see `Placed`). What hangs on
 * a wall is part of the wall.
 */
function put(c, { id, finish, ...at }, kit) {
    const [x, y] = [Math.round(at.x), Math.round(at.y)];
    if (id === 'string-lights')
        return stringLights(c);
    const hung = WALL_PROPS.has(id);
    if (hung && !c.outdoors)
        return onWall(c, id, x, y);
    const { near } = c;
    const px = new Px(PUT_W, PUT_H);
    [px.ox, px.oy] = [PUT_W / 2 - x, PUT_UP - y];
    const [live, emit] = [c.live.length, c.emitNear.length];
    c.near = px;
    if (isBoard(id)) {
        shadow(px, x, y, Math.round(11 * c.size), 0.28);
        standBoard(px, id, x, y, c.size, finish ?? PLAIN, c.outdoors && SNOWY.has(kit) ? 0.08 : 0);
    }
    else if (hung)
        onEasel(c, id, x, y);
    else
        asBigAs(c, x, y, () => onFloor(c, id, x, y));
    c.near = near;
    c.placed.push({ foot: y, px, live: c.live.splice(live), emit: c.emitNear.splice(emit) });
    // On the ground, it throws a shadow like the rest.
    const { ground, fg } = c;
    if (!ground?.at[(Math.round(y) + fg.oy) * fg.w + Math.round(x) + fg.ox])
        return;
    const [x0, y0] = [Math.round(fg.ox - px.ox), Math.round(fg.oy - px.oy)];
    ground.uprights.push({ x: x0, y: y0, w: PUT_W, h: PUT_UP + 1, foot: y0 + PUT_UP, solid: (i, j) => i >= x0 && j >= y0 && i < x0 + PUT_W && j < y0 + PUT_H && px.data[((j - y0) * PUT_W + i - x0) * 4 + 3] > 200 });
}
function stringLights(c) {
    const y = Math.max(c.T, 0) + 8;
    const bulbs = [];
    for (let x = Math.floor(c.L / 96) * 96; x < c.R; x += 96)
        bulbs.push(...wire(c.fg, [x, y], [x + 96, y], 9, 12));
    const cols = [hex('#ffd884'), vivid(c.pal.accent, 0.72), hex('#ffd884'), vivid(c.pal.primary, 0.72)];
    const on = c.is('string-lights');
    c.touch.push({ id: 'string-lights', kind: 'flip', x: c.L, y: y - 5, w: c.R - c.L, h: 20 });
    c.live.push((p, m) => {
        bulbs.forEach(([x, by], q) => {
            const a = !on ? 0 : !m.on ? 0.8 : mod(q + Math.floor(m.t), 2) ? 0.5 + 0.5 * m.highs : 0.5 + 0.5 * m.pulse;
            p.rect(x - 1, by, 3, 3, mix([130, 120, 136], cols[q % 4], a));
            if (a > 0.1)
                glowAt(p, x, by + 1, 10, 10, cols[q % 4], 0.5 * a);
        });
    });
}
function onWall(c, id, x, y, fg = c.fg) {
    const { pal } = c;
    if (id === 'poster') {
        const a = ramp(pal.primary);
        c.touch.push({ id: 'poster', kind: 'poke', x: x - 17, y, w: 34, h: 46 });
        paint(fg, box(x - 17, y, 34, 46), a, { sh: 0, hi: 0 });
        fg.rect(x - 14, y + 3, 28, 28, a[1]);
        paint(fg, ell(x, y + 17, 11), ramp(pal.accent), { sh: 4, hi: 2 });
        flat(fg, ell(x, y + 17, 3), a[0]);
        bigText(fg, x - 8, y + 34, 'LIVE', [250, 244, 230], 1);
        fg.rect(x - 12, y + 41, 24, 1, [250, 244, 230], 0.7);
        for (const s of [-15, 13])
            fg.rect(x + s, y + 1, 2, 2, hex('#f0d35c'));
    }
    else if (id === 'map') {
        paint(fg, box(x - 25, y, 50, 34), ramp('#ead9b0'), { sh: 1, hi: 1 });
        for (const [a, b, w, h] of [[-17, 9, 8, 6], [-10, 21, 5, 6], [2, 8, 9, 5], [6, 16, 6, 9], [16, 22, 4, 4]])
            paint(fg, ell(x + a, y + b, w >> 1, h >> 1), ramp('#8fb58a'), { sh: 1, line: false });
        const pins = [[-16, 10], [-3, 16], [4, 9], [14, 21]];
        pins.forEach(([a, b], k) => {
            if (k)
                fg.line(x + pins[k - 1][0], y + pins[k - 1][1], x + a, y + b, hex('#c8323a'));
            fg.rect(x + a - 1, y + b - 2, 3, 3, pal.accent);
        });
    }
    else {
        const on = c.is('neon-sign');
        const col = vivid(pal.accent, 0.65);
        paint(fg, box(x - 27, y, 54, 22), ramp('#2c2438'), { sh: 1, hi: 0 });
        c.touch.push({ id: 'neon-sign', kind: 'flip', x: x - 27, y, w: 54, h: 22 });
        if (on)
            c.lights.push({ x, y: y + 12, rx: 90, ry: 60, col, a: 0.6 });
        c.live.push((p, m) => {
            const a = !on ? 0.15 : m.on ? 0.7 + 0.3 * m.pulse : mod(m.clock, 7) < 0.15 ? 0.3 : 0.9;
            bigText(p, x - 22, y + 4, 'PLAY', mix([70, 56, 84], col, a), 3);
            if (on)
                glowAt(p, x, y + 11, 56, 30, col, 0.35 * a + 0.15 * m.highs);
        });
    }
}
function onFloor(c, id, x, y) {
    const { near: fg, pal } = c;
    const pr = ramp(pal.primary);
    const se = ramp(pal.secondary);
    const ac = ramp(pal.accent);
    const wood = ramp('#b07a4a');
    const poke = (w, h) => c.touch.push({ id, kind: 'poke', x: x - w / 2, y: y - h, w, h });
    const sh = (r) => shadow(fg, x, y, r, 0.28);
    switch (id) {
        case 'plant':
            sh(12);
            plant(fg, x, y, 34, pal.secondary, hex('#4f9a5a'), 5);
            break;
        case 'records': {
            sh(17);
            paint(fg, box(x - 16, y - 19, 33, 19), wood, { sh: 3, hi: 1 });
            [pr, ac, ramp('#34303f'), se, ramp('#e8dcc4'), pr].forEach((r, k) => paint(fg, box(x - 14 + k * 5, y - 25 - (k % 3) * 2, 5, 11), r, { sh: 1, hi: 0 }));
            paint(fg, box(x - 16, y - 13, 33, 13), wood, { sh: 2, hi: 1 });
            fg.rect(x - 5, y - 9, 10, 3, wood[0]);
            break;
        }
        case 'cat':
            cat(c, 'cat', x, y, hex('#4a4458'), x < 240 ? 1 : -1, 'front');
            break;
        case 'dog':
            dog(c, 'dog', x, y, hex('#c98a4a'), pal.accent);
            break;
        case 'lamp':
            lamp(c, 'lamp', x, y, 'floor', mix(pal.secondary, [240, 220, 180], 0.4), { on: c.time !== 'day' || !c.outdoors, near: true });
            break;
        case 'telescope':
            for (const s of [-1, 0, 1])
                paint(fg, limb([[x, y - 28], [x + s * 11, y - (s ? 0 : 3)]], [1.3, 1.1]), wood, { sh: 0 });
            paint(fg, limb([[x - 15, y - 25], [x + 16, y - 43]], [2.6, 4]), ramp('#cfd4e0'), { sh: 2, hi: 1 });
            paint(fg, limb([[x + 13, y - 41], [x + 18, y - 44]], [4.6, 4.6]), ac, { sh: 1 });
            break;
        case 'books':
            sh(13);
            [pr, ac, se, ramp('#7a4a3a'), pr].forEach((r, k) => {
                const o = (k * 5) % 4;
                paint(fg, box(x - 12 + o, y - 5 - k * 5, 22, 5), r, { sh: 1, hi: 1 });
                fg.rect(x + 6 + o, y - 4 - k * 5, 3, 3, [240, 234, 220]);
            });
            break;
        case 'coffee':
            paint(fg, poly([[x - 11, y - 14], [x + 11, y - 14], [x + 9, y], [x - 9, y]]), wood, { sh: 2, hi: 1 });
            paint(fg, box(x - 5, y - 24, 10, 10), ramp('#f4efe6'), { sh: 2 });
            fg.rect(x + 5, y - 22, 3, 1, [214, 206, 200]);
            fg.rect(x + 7, y - 21, 1, 4, [214, 206, 200]);
            fg.rect(x - 4, y - 20, 8, 2, pal.accent);
            c.live.push((p, m) => steam(p, x, y - 26, m, 0.45));
            break;
        case 'suitcase':
            sh(17);
            paint(fg, box(x - 5, y - 31, 11, 6), ramp('#5a4038'), { sh: 1, hi: 0 });
            paint(fg, box(x - 17, y - 26, 34, 26), ac, { sh: 4, hi: 2 });
            for (const u of [-11, 8])
                fg.rect(x + u, y - 25, 3, 24, ac[1]);
            dots3(fg, x - 4, y - 18, pal.secondary);
            fg.rect(x + 1, y - 10, 5, 4, pal.primary);
            break;
        case 'bicycle': {
            sh(26);
            for (const s of [-1, 1]) {
                const w = ell(x + s * 17, y - 11, 11);
                for (let j = w.y; j < w.y + w.h; j++)
                    for (let i = w.x; i < w.x + w.w; i++)
                        if (w.has(i, j) && ((i - x - s * 17) ** 2 + (j - y + 11) ** 2 > 82))
                            fg.set(i, j, INK);
                for (let k = 0; k < 6; k++)
                    fg.line(x + s * 17, y - 11, x + s * 17 + Math.cos(k * 1.05) * 9, y - 11 + Math.sin(k * 1.05) * 9, [170, 170, 186], 0.7);
            }
            const f = [[-17, -11, -6, -27], [-6, -27, 11, -27], [11, -27, 0, -11], [0, -11, -17, -11], [0, -11, -7, -29], [11, -30, 17, -11]];
            for (const [a, b, d, e] of f)
                paint(fg, limb([[x + a, y + b], [x + d, y + e]], [1.3, 1.3]), pr, { sh: 0, hi: 0 });
            paint(fg, box(x - 12, y - 33, 11, 3), ramp('#3a3040'), { sh: 1 });
            fg.line(x + 11, y - 30, x + 17, y - 34, INK);
            paint(fg, box(x + 13, y - 32, 12, 8), wood, { sh: 1 });
            break;
        }
        case 'skateboard':
            paint(fg, blob([[x - 20, y - 10], [x - 15, y - 7], [x + 15, y - 7], [x + 20, y - 10], [x + 17, y - 4], [x - 17, y - 4]]), ac, { sh: 1, hi: 1 });
            for (const s of [-11, 9])
                paint(fg, ell(x + s, y - 2, 2), ramp('#f0e7da'), { sh: 1 });
            break;
        case 'candles': {
            const hs = [16, 10, 13];
            hs.forEach((h, k) => paint(fg, box(x - 12 + k * 9, y - h, 6, h), ramp(k === 1 ? mix(pal.accent, [255, 255, 255], 0.3) : '#f0e6d2'), { sh: 2 }));
            const on = c.is('candles');
            c.touch.push({ id: 'candles', kind: 'flip', x: x - 15, y: y - 26, w: 32, h: 28 });
            if (on) {
                c.lights.push({ x, y: y - 18, rx: 74, ry: 50, col: [255, 176, 90], a: 0.8 });
                c.live.push((p, m) => {
                    hs.forEach((h, k) => {
                        const w = Math.sin(m.clock * 9 + k * 2) * 0.8;
                        p.rect(x - 10 + k * 9, y - h - 4, 2, 4, [255, 160, 60]);
                        p.rect(x - 10 + k * 9 + w, y - h - 6 - (m.pulse > 0.4 ? 1 : 0), 1, 3, [255, 236, 150]);
                    });
                    glowAt(p, x, y - 18, 32, 26, [255, 180, 90], 0.45 + 0.2 * m.pulse);
                });
            }
            break;
        }
        case 'radio':
            sh(17);
            fg.line(x + 11, y - 21, x + 19, y - 38, [180, 180, 196]);
            paint(fg, blob([[x - 17, y], [x - 17, y - 18], [x - 13, y - 22], [x + 13, y - 22], [x + 17, y - 18], [x + 17, y]]), se, { sh: 3, hi: 2 });
            paint(fg, ell(x - 7, y - 10, 7), ramp('#3a3448'), { sh: 1, hi: 0 });
            fg.rect(x + 3, y - 18, 11, 5, hex('#f4e3b0'));
            for (const u of [4, 10])
                paint(fg, ell(x + u, y - 6, 2), ramp('#e8dcc4'), { sh: 0 });
            poke(36, 24);
            c.live.push((p, m) => {
                flat(p, ell(x - 7, y - 10, 2 + Math.round(3 * m.bass)), hex('#6a6080'));
                p.rect(x + 4 + Math.round(4 + 4 * Math.sin(m.since('radio') < 2 ? m.clock * 8 : 1)), y - 18, 1, 5, hex('#c8323a'));
            });
            break;
        case 'camera':
            for (const s of [-1, 1])
                paint(fg, limb([[x, y - 24], [x + s * 9, y]], [1.1, 1.1]), ramp('#5a5068'), { sh: 0 });
            paint(fg, box(x - 10, y - 36, 21, 13), ramp('#3a3448'), { sh: 2, hi: 1 });
            paint(fg, box(x - 5, y - 40, 9, 5), ramp('#4a4460'), { sh: 1 });
            paint(fg, ell(x, y - 29, 5), ramp('#8fa6c4'), { sh: 2, hi: 1 });
            poke(26, 42);
            c.front.push((p, m) => {
                const s = m.since('camera');
                if (s < 0.35)
                    glowAt(p, x, y - 34, 90, 70, [255, 255, 255], 0.8 * (1 - s / 0.35));
            });
            break;
        case 'cassettes':
            sh(13);
            [pr, ramp('#34303f'), ac, se].forEach((r, k) => {
                const o = (k * 3) % 5;
                paint(fg, box(x - 12 + o, y - 7 - k * 7, 22, 7), r, { sh: 1, hi: 1 });
                fg.rect(x - 8 + o, y - 5 - k * 7, 14, 3, [244, 238, 224]);
                fg.rect(x - 6 + o, y - 4 - k * 7, 2, 1, INK);
                fg.rect(x + 1 + o, y - 4 - k * 7, 2, 1, INK);
            });
            break;
        case 'turntable':
            sh(20);
            paint(fg, box(x - 19, y - 20, 39, 20), wood, { sh: 3, hi: 1 });
            fg.rect(x - 14, y - 14, 13, 11, wood[1]);
            fg.rect(x + 2, y - 14, 13, 11, wood[1]);
            paint(fg, box(x - 18, y - 28, 37, 8), ramp('#4a4460'), { sh: 1, hi: 1 });
            poke(40, 32);
            c.live.push((p, m) => {
                const s = m.since('turntable') < 1.2 ? Math.sin(m.clock * 24) * 2 : m.t * Math.PI * 0.5;
                paint(p, ell(x - 4, y - 28, 11, 3), ramp('#2a2434'), { sh: 0, hi: 1 });
                p.rect(x - 6, y - 28, 5, 1, pal.accent);
                p.set(x - 4 + Math.cos(s) * 8, y - 28 + Math.sin(s) * 2, [220, 216, 236]);
                p.line(x + 13, y - 33, x + 5, y - 29, [200, 200, 214]);
            });
            break;
        case 'flowers':
            paint(fg, blob([[x - 6, y], [x - 8, y - 10], [x - 4, y - 17], [x + 4, y - 17], [x + 8, y - 10], [x + 6, y]]), ramp('#a9c4d8'), { sh: 2, hi: 1 });
            for (let k = 0; k < 7; k++) {
                const a = -Math.PI * (0.15 + 0.7 * (k / 6));
                const fx = x + Math.cos(a) * 15;
                const fy = y - 20 + Math.sin(a) * 15;
                fg.line(x, y - 16, fx, fy, hex('#4a8a4a'));
                paint(fg, ell(Math.round(fx), Math.round(fy), 3), ramp([pal.accent, hex('#f2a7c3'), hex('#fff1a8'), pal.primary][k % 4]), { sh: 1, hi: 1 });
                fg.set(fx, fy, hex('#e3ab3a'));
            }
            break;
        case 'balloons':
            poke(44, 80);
            c.live.push((p, m) => {
                const s = m.since('balloons');
                [ac, se, pr].forEach((r, k) => {
                    const bx = x - 13 + k * 13 + Math.round(Math.sin(m.clock + k) * 1.5);
                    const by = y - 58 - (k % 2) * 11 - (m.on && mod(m.near + k, 2) ? 4 * dip(m.t) : 0) - (s < 1 ? Math.round(10 * Math.sin(s * Math.PI)) : 0);
                    p.line(bx, by + 10, x, y - 4, [214, 208, 220]);
                    const q = ramp(r[2].map((v, i) => (v * c.figure.ambient[i]) / 255));
                    paint(p, ell(bx, by, 8, 10), q, { sh: 3, hi: 2 });
                    p.rect(bx - 1, by + 10, 3, 2, q[1]);
                });
                p.rect(x - 3, y - 5, 7, 5, pal.accent);
            });
            break;
    }
}
function dots3(p, x, y, col) {
    p.rect(x, y - 1, 3, 5, col);
    p.rect(x - 1, y, 5, 3, col);
}
/** Something beside them for their instrument. */
function gear(c, instrument) {
    const { near: fg, pal } = c;
    const [x, y] = c.gear;
    if (['electric-guitar', 'bass', 'keytar', 'synth', 'turntables', 'microphone'].includes(instrument)) {
        shadow(fg, x, y, 18, 0.28);
        paint(fg, box(x - 16, y - 30, 33, 30), ramp('#3b3448'), { sh: 3, hi: 1 });
        fg.rect(x - 13, y - 22, 27, 19, hex('#231d30'));
        fg.rect(x - 13, y - 28, 27, 4, pal.accent);
        for (let q = 0; q < 5; q++)
            fg.rect(x - 11 + q * 5, y - 27, 2, 2, INK);
        for (let i = Math.min(x - 16, 262); i < x - 16; i++)
            fg.set(i, y + 3 + 2 * Math.sin(i * 0.3), INK);
        c.live.push((p, m) => {
            flat(p, ell(x, y - 13, 8), hex('#38304a'));
            flat(p, ell(x, y - 13, 3 + Math.round(3 * m.bass)), hex('#5a5078'));
            p.rect(x + 11, y - 27, 2, 2, m.on && m.pulse > 0.2 ? [255, 90, 80] : [120, 50, 50]);
        });
    }
    else if (['violin', 'cello', 'flute', 'clarinet', 'trumpet', 'trombone', 'saxophone', 'harp', 'accordion', 'baton'].includes(instrument)) {
        for (const s of [-1, 0, 1])
            paint(fg, limb([[x, y - 8], [x + s * 9, y]], [1, 1]), ramp('#4c4458'), { sh: 0 });
        fg.rect(x, y - 40, 1, 34, hex('#4c4458'));
        paint(fg, poly([[x - 13, y - 56], [x + 13, y - 56], [x + 14, y - 38], [x - 14, y - 38]]), ramp('#4c4458'), { sh: 1 });
        fg.rect(x - 11, y - 55, 10, 15, [248, 242, 230]);
        fg.rect(x + 1, y - 55, 10, 15, [240, 232, 218]);
        for (let k = 0; k < 4; k++)
            for (const u of [-10, 2])
                fg.rect(x + u, y - 53 + k * 3, 8, 1, [120, 110, 130]);
    }
    else if (['acoustic-guitar', 'ukulele', 'banjo'].includes(instrument)) {
        paint(fg, blob([[x - 11, y], [x - 12, y - 12], [x - 7, y - 20], [x - 5, y - 44], [x + 5, y - 44], [x + 7, y - 20], [x + 12, y - 12], [x + 11, y]]), ramp(mix(pal.primary, [40, 30, 44], 0.5)), { sh: 3, hi: 2 });
        fg.rect(x - 3, y - 24, 6, 3, hex('#c9a04a'));
    }
}
// --- light and weather ------------------------------------------------------------
function lighting(c, id) {
    const mul = (v, k) => [Math.min(330, v[0] * k[0]), Math.min(330, v[1] * k[1]), Math.min(330, v[2] * k[2])];
    const fig = (k) => (c.figure = { ambient: mul(c.figure.ambient, k).map((v) => Math.min(255, v)), rim: c.figure.rim });
    switch (id) {
        case 'warm':
            c.ambient = mul(c.ambient, [1.02, 0.93, 0.8]);
            fig([1, 0.95, 0.86]);
            c.lights.push({ x: 240, y: 190, rx: 260, ry: 150, col: [255, 186, 96], a: 0.35 });
            break;
        case 'neon':
            c.ambient = mul(c.ambient, [0.78, 0.72, 0.92]);
            fig([0.92, 0.84, 1]);
            c.figure = { ...c.figure, rim: { col: [255, 70, 190], a: 0.75, side: 1 } };
            c.lights.push({ x: c.L + 40, y: 170, rx: 270, ry: 210, col: [40, 210, 255], a: 0.6 }, { x: c.R - 40, y: 170, rx: 270, ry: 210, col: [255, 50, 170], a: 0.6 });
            break;
        case 'candle':
            c.ambient = mul(c.ambient, [0.72, 0.6, 0.52]);
            fig([0.98, 0.86, 0.74]);
            c.lights.push({ x: 240, y: 250, rx: 230, ry: 130, col: [255, 160, 70], a: 0.75 });
            break;
        case 'cool':
            c.ambient = mul(c.ambient, [0.74, 0.86, 1.06]);
            fig([0.84, 0.92, 1]);
            c.figure = { ...c.figure, rim: { col: [150, 200, 255], a: 0.6, side: c.figure.rim.side } };
            break;
    }
}
/** Weather in the air: all over outdoors; indoors, only behind the glass. */
function weather(c, id) {
    if (id === 'clear')
        return;
    if (c.dark)
        return;
    const W = c.R - c.L;
    const H = c.B - c.T;
    // (Twice as thick behind glass, where only a window-full of it shows.)
    const many = (n) => Math.round((n * W * H * (c.outdoors ? 1 : 2.2)) / (480 * 300));
    const where = c.outdoors ? c.front : c.liveBg;
    const night = isDark(c.time);
    switch (id) {
        case 'rain': {
            c.ambient = c.outdoors ? [c.ambient[0] * 0.82, c.ambient[1] * 0.88, c.ambient[2] * 0.96] : c.ambient;
            const n = many(170);
            where.push((p, m) => {
                const k = m.clock + 0.4 * m.ran.energy;
                for (let i = 0; i < n; i++) {
                    const y = c.T + mod(i * 71.3 + k * 330 * (1 + (i % 3) * 0.2), H);
                    const x = c.L + mod(i * 47.9 - k * 60, W);
                    p.line(x, y, x - 2, y + 7, [176, 200, 236], 0.5);
                    // Splashes on the ground.
                    if (c.outdoors && i % 5 === 0) {
                        const a = mod(k * 3 + i * 0.37, 1);
                        const sy = 226 + ((i * 29) % Math.max(1, c.B - 230));
                        const sx = c.L + ((i * 83) % W);
                        p.rect(sx - a * 3, sy, 1, 1, [210, 226, 250], 1 - a);
                        p.rect(sx + a * 3, sy, 1, 1, [210, 226, 250], 1 - a);
                    }
                }
            });
            break;
        }
        case 'snow': {
            const n = many(130);
            where.push((p, m) => {
                for (let i = 0; i < n; i++) {
                    const y = c.T + mod(i * 61.7 + m.clock * (13 + (i % 4) * 6), H);
                    const x = c.L + mod(i * 43.3, W) + Math.sin(m.clock * 0.8 + i) * 9;
                    const s = i % 6 === 0 ? 2 : 1;
                    p.rect(x, y, s, s, [250, 250, 255], 0.95);
                }
            });
            break;
        }
        case 'fog':
            where.push((p, m) => {
                for (let y = Math.max(c.T, 60); y < Math.min(c.B, 292); y++) {
                    for (let x = c.L; x < c.R; x++) {
                        const h = 0.5 + 0.28 * Math.sin(x * 0.014 + m.clock * 0.3 + y * 0.03) + 0.22 * Math.sin(x * 0.037 - m.clock * 0.45 + y * 0.09);
                        if (h * (1 - Math.abs(y - 190) / 150) * 0.85 > bayer(x, y))
                            p.set(x, y, night ? [120, 126, 176] : [232, 234, 242], 0.3);
                    }
                }
            });
            break;
        case 'fireflies':
            where.push((p, m) => {
                for (let i = 0; i < many(34); i++) {
                    const a = Math.sin(m.clock * 1.4 + i * 2.1);
                    if (a < 0)
                        continue;
                    const x = c.L + mod(i * 57.1, W) + Math.sin(m.clock * 0.6 + i) * 16;
                    const y = c.outdoors ? 130 + mod(i * 37.9, 150) + Math.cos(m.clock * 0.5 + i) * 12 : 40 + mod(i * 37.9, 110) + Math.cos(m.clock * 0.5 + i) * 12;
                    p.rect(x, y, 2, 1, [236, 255, 140], a);
                    if (i % 2 === 0)
                        glowAt(p, x, y, 7, 7, [220, 255, 120], 0.5 * a * (0.6 + 0.4 * m.highs));
                }
            });
            break;
        case 'petals':
        case 'leaves': {
            const cols = id === 'petals' ? [hex('#f7b6cf'), hex('#fbd3e2'), hex('#ee92b6')] : [hex('#d9822b'), hex('#b5452a'), hex('#e3b23c')];
            where.push((p, m) => {
                for (let i = 0; i < many(44); i++) {
                    const y = c.T + mod(i * 67.7 + m.clock * (15 + (i % 3) * 7), H);
                    const x = c.L + mod(i * 51.9 + m.clock * 11, W) + Math.sin(m.clock * 1.6 + i) * 11;
                    const turn = Math.floor(m.clock * 4 + i) % 3;
                    const col = cols[i % 3].map((v, q) => (v * Math.min(255, c.figure.ambient[q] + 20)) / 255);
                    p.rect(x, y, turn === 0 ? 3 : 2, turn === 1 ? 3 : turn === 0 ? 1 : 2, col);
                }
            });
            break;
        }
        case 'shooting-stars':
            c.liveBg.push((p, m) => {
                for (let k = 0; k < 3; k++) {
                    const a = mod(m.clock * 0.35 + k * 0.41, 1);
                    if (a > 0.35)
                        continue;
                    const r = rng(Math.floor(m.clock * 0.35 + k * 0.41) * 17 + k);
                    const sx = c.L + r() * W;
                    const sy = c.T + r() * 70;
                    const q = a / 0.35;
                    for (let j = 0; j < 26; j++)
                        p.set(sx + q * 130 - j, sy + q * 52 - j * 0.4, [255, 252, 226], (1 - j / 26) * (1 - q * 0.6));
                }
            });
            break;
    }
}
