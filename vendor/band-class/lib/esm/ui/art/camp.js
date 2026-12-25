/**
 * Band Class art — Band Camp: a lakeside camp four rooms wide, painted to
 * match where people can walk (core/camp/ground.ts). Cabins at one end, the
 * woods at the other; between them a campfire, canoes on the shore, a jetty,
 * a picnic table and a little stage under bulbs.
 *
 * The still parts are painted once for the hour; each frame shows the part
 * of it in view, with whoever is there drawn in among the things that stand
 * on the ground, nearest last. What's far off hardly moves as one looks along
 * the camp: the sky, the hills and the far shore are layers of their own, and
 * the lake goes by faster the nearer it is. The clouds, and what else comes and goes over
 * the camp, are in campsights.ts.
 */
import { CAMP_H, CAMP_W, FIRE, JETTY, SHORE, SPEAKERS, SPOTS, STAGE, TABLE } from '../../core/camp/ground';
import { Px, hex, mix, rng } from '../pixel';
import { bayer, lightFigure, noise, speck, tone } from './canvas';
import { outlineOf } from './classroom';
import { FIG_X, FIG_Y, feelOf, figureFrame, seedOf } from './figure';
import { HOURS, cat, daylight, hills, isDark, pine, ripples, sky, steam, tree, water } from './scenery';
import { AIR_RATE, CLOUD_RATE, FAR_SHORE, HILLS_RATE, HORIZON, SKY_RATE, anySights, drawSights, lakeRate } from './campsights';
import { swing } from './dance';
import { layGround } from './heavens';
import { airspace, blocker, layRays, lightAir, raysOf } from './rays';
import { tinter } from './land';
import { INK, RAY_PAN, RAY_SPARE, blob, box, buildRoom, byRows, glimmer, over, through, ell, flat, glowAt, limb, mod, motes, paint, passing, poly, ramp, shadow, wire } from './stage';
/** What's `rate` far off is drawn this much along from where it was painted. */
const slip = (look, rate) => (1 - rate) * (look.mid - CAMP_W / 2);
const PAL = { primary: hex('#c8553d'), secondary: hex('#f2c46d'), accent: hex('#3f8f8a') };
/** The little waves at the water's edge. */
export const FOAM = [244, 250, 255];
/** The grass's edge along the water. */
const shoreAt = (x) => SHORE - 12 + Math.sin(x * 0.021) * 3 + Math.sin(x * 0.057 + 1) * 2;
export function buildCamp(time, h, visit) {
    const top = Math.max(0, Math.round(h) - CAMP_H);
    const things = [];
    const far = [];
    const look = { mid: CAMP_W / 2, w: CAMP_W };
    let hour = HOURS[time];
    const room = buildRoom((c) => void (hour = paintCamp(c, things, far, look)), time, PAL, 5, { w: CAMP_W, h: CAMP_H + top, ox: 0, oy: top }, visit);
    things.sort((a, b) => a.y - b.y);
    return { time, top, ctx: room.c, things, touch: room.c.touch, far, look, sights: { time, dark: isDark(time), hour, top, light: tinter(room.c), strips: new Map() }, air: null, rays: null };
}
/** Where the sun or moon is. (Near the middle: the sky hardly moves, so it's to be seen from everywhere, however narrow the window.) */
const sunAt = (time) => [time === 'dawn' ? 566 : 714, time === 'day' ? 30 : time === 'night' ? 26 : 92];
function paintCamp(c, things, farOff, look) {
    const { bg, fg, L, R, T, B, time } = c;
    const h = daylight(c);
    const dark = isDark(time);
    c.outdoors = true;
    c.fixed = true;
    const [sunX, sunY] = sunAt(time);
    // --- sky, far hills, and the lake -------------------------------------------------
    sky(c, L, T, R - L, HORIZON - T + 4, { sun: [sunX, sunY], r: 14, clouds: 0, hour: h });
    const r = rng(71);
    let before = new Uint32Array(bg.data.buffer).slice();
    /** What's been painted since the last is a layer of its own. */
    const layer = (slot, rate, all = false) => {
        const now = new Uint32Array(bg.data.buffer).slice();
        const px = new Px(bg.w, HORIZON - T + 3);
        const d = new Uint32Array(px.data.buffer);
        for (let i = 0; i < d.length; i++)
            if (all || now[i] !== before[i])
                d[i] = now[i];
        farOff.push({ slot, px: byRows(px), rate });
        before = now;
    };
    layer('sky', SKY_RATE, true);
    hills(bg, L, R, 92, HORIZON + 4, 22, mix(hex(h.far), hex(h.sky[h.sky.length - 1]), 0.25), 2.2, h.side, -0.35);
    hills(bg, L, R, 104, HORIZON + 4, 13, hex(h.far), 5.1, h.side, -0.2);
    layer('hills', HILLS_RATE);
    // The far shore's trees, darker, and upside down in the water.
    const lit = (v, a = 1) => mix(hex(h.far), hex(v).map((q, i) => (q * h.amb[i]) / 255), a);
    const wood = lit('#3f7358', 0.7);
    for (let x = L - 4; x < R + 6; x += 7)
        pine(bg, x + r() * 5, HORIZON + 1, 11 + noise(x / 60, 1, 3) * 20, x % 3 ? wood : mix(wood, hex(h.far), 0.25));
    layer('trees', FAR_SHORE);
    const far = mix(hex(h.sky[h.sky.length - 1]), hex(h.sky[1]), 0.35);
    const near = mix(hex(h.sky[0]), hex('#1f5a72'), time === 'day' ? 0.35 : 0.3);
    water(bg, L, R - L, HORIZON, SHORE + 8, near, far);
    for (let x = L; x < R; x++)
        for (let j = 0; j < 26; j++) {
            const v = noise((x + Math.sin(j * 1.3) * 2) / 60, 1, 3);
            if (j < 2 || (j < 5 + v * 16 && bayer(x, j) < 0.7 - j * 0.02))
                bg.set(x + Math.round(Math.sin(j * 0.9) * 1.4), HORIZON + 1 + j, mix(wood, near, 0.35), 0.8);
        }
    const foam = mix(near, [255, 255, 255], time === 'night' ? 0.2 : 0.4);
    /** Draw what's on the lake at `y`, as far along as that is. */
    const out = (p, y, draw) => {
        const d = Math.round(slip(look, lakeRate(y)));
        p.ox += d;
        draw();
        p.ox -= d;
    };
    c.liveBg.push((p, m) => {
        for (let k = 0; k < 6; k++) {
            const [a, b] = [HORIZON + 6 + (k * (SHORE - HORIZON - 6)) / 6, HORIZON + 6 + ((k + 1) * (SHORE - HORIZON - 6)) / 6];
            out(p, (a + b) / 2, () => ripples(p, L, R - L, a - 3, b, m, foam));
        }
        // The sun's way across the water is always right under it.
        ripples(p, 0, 0, HORIZON + 6, SHORE, m, foam, { x: sunX + slip(look, SKY_RATE), col: h.sun });
    });
    // Something jumps, now and then or when the lake's touched.
    c.touch.push({ id: 'fish', kind: 'poke', x: 660, y: 140, w: 90, h: 40 });
    c.liveBg.push((p, m) => {
        const s = passing(m, 'fish', 23, 2.4, 6);
        if (s === Infinity)
            return;
        const [x, y] = [704 + Math.round(slip(look, lakeRate(162))), 162];
        if (s < 0.8) {
            const a = (s / 0.8) * Math.PI;
            paint(p, blob([[x - 16 + s * 34, y - Math.sin(a) * 18], [x - 11 + s * 34, y - Math.sin(a) * 18 - 3], [x - 5 + s * 34, y - Math.sin(a) * 18], [x - 11 + s * 34, y - Math.sin(a) * 18 + 3]]), ramp(mix(hex('#c9d8dc'), near, 0.25)), { sh: 1, hi: 1 });
        }
        for (const x0 of [x - 14, x + 14]) {
            const age = s - (x0 < x ? 0 : 0.8);
            if (age < 0)
                continue;
            for (let q = 0; q < 26; q++) {
                const a = (q / 26) * Math.PI * 2;
                p.set(x0 + Math.cos(a) * (3 + age * 14), y + Math.sin(a) * (1 + age * 3), [240, 248, 255], Math.max(0, 0.7 - age * 0.45));
            }
        }
    });
    // A little boat, far out, its lamp lit after dark.
    c.liveBg.push((p, m) => {
        const x = 120 + mod(m.clock * 1.6 + 400, 1500) - 100 + Math.round(slip(look, lakeRate(134)));
        const y = 134 + Math.sin(m.clock * 0.8) * 0.8;
        paint(p, poly([[x - 11, y - 1], [x + 12, y - 1], [x + 7, y + 4], [x - 8, y + 4]]), ramp(lit('#8a4a3a')), { sh: 1, hi: 0 });
        p.line(x, y - 2, x, y - 20, INK);
        paint(p, poly([[x + 1, y - 20], [x + 12, y - 4], [x + 1, y - 4]]), ramp(lit('#f3ead8')), { sh: 1, hi: 0 });
        if (dark) {
            p.rect(x - 7, y - 4, 2, 2, [255, 214, 130]);
            glowAt(p, x - 6, y - 3, 12, 9, [255, 200, 110], 0.7);
        }
    });
    // --- the ground: sand at the water, grass, and trodden earth between the spots -------
    const grass = ['#3f6b3f', '#4f8048', '#5f9450', '#74a85a'].map(hex);
    const sand = ['#b48f68', '#cda87a', '#dfc193', '#ecd5ab'].map(hex);
    const earth = ['#8a6748', '#a07a55', '#b48d64', '#c49f75'].map(hex);
    const trodden = (x, y) => {
        // A path along the camp, and worn patches where people gather.
        let d = Math.abs(y - (250 + Math.sin(x * 0.011) * 12)) / 13;
        for (const s of SPOTS)
            d = Math.min(d, Math.hypot((x - s.at[0]) / 72, (y - s.at[1] - 6) / 30) * 1.15);
        return d + (noise(x / 14, y / 7, 8) - 0.5) * 0.7;
    };
    for (let x = L; x < R; x++) {
        const edge = shoreAt(x);
        for (let y = Math.floor(edge); y < B; y++) {
            const v = 0.35 + noise(x / 22, y / 8, 12) * 0.45 + (speck(x, y, 2) - 0.5) * 0.25;
            const d = y - edge;
            const beach = d < 9 + noise(x / 30, 2, 4) * 7;
            const cols = beach ? sand : trodden(x, y) < 1 ? earth : grass;
            fg.set(x, y, d < 1.5 ? mix(cols[1], near, 0.45) : tone(cols, v, x, y));
        }
    }
    // (For the sun's rays to know what stands on it.)
    c.ground = layGround(fg, HORIZON, shoreAt);
    // Tufts and flowers, off the beaten ground.
    for (let i = 0; i < 520; i++) {
        const x = Math.round(L + r() * (R - L));
        const y = Math.round(SHORE + 6 + r() * (B - SHORE - 8));
        if (trodden(x, y) < 1.15)
            continue;
        if (i % 6 === 0) {
            fg.rect(x, y - 3, 1, 3, grass[0]);
            fg.rect(x - 1, y - 4, 2, 2, hex(['#f2e6ef', '#f7d86a', '#e58aa8', '#b8a2e6'][i % 4]));
        }
        else
            for (const q of [-2, 0, 2])
                fg.line(x + q * 0.6, y, x + q, y - 3 - (i % 3), i % 2 ? grass[3] : grass[0]);
    }
    // Little waves along the sand (they go by with the ground, not the lake), and behind whatever stands there.
    const clear = (x, y) => !fg.data[((y + fg.oy) * fg.w + x + fg.ox) * 4 + 3];
    c.live.push((p, m) => {
        for (let x = L; x < R; x++) {
            const w = Math.sin(m.clock * 0.9 + x * 0.05) * 1.2 + Math.sin(x * 0.13 + m.clock * 0.4) * 0.8;
            const y = Math.round(shoreAt(x) - 3 + w);
            if ((x + Math.floor(m.clock * 3)) % 5 && clear(x, y))
                p.set(x, y, FOAM, 0.5);
        }
    });
    cabins(c, dark);
    jetty(c, dark);
    canoes(c);
    stage(c, dark);
    woods(c);
    campfire(c, things, dark);
    table(c, things);
    signpost(c, things);
    flagpole(c);
    cat(c, 'camp-cat', 214, 214, hex('#e0934a'), 1);
    if (time === 'night' || time === 'dusk')
        c.front.push((p, m) => {
            // Fireflies, brighter with the music.
            for (let k = 0; k < 46; k++) {
                const x = L + mod(k * 83.7 + Math.sin(m.clock * 0.3 + k) * 18, R - L);
                const y = 206 + mod(k * 37.1, 78) + Math.sin(m.clock * 0.6 + k * 2) * 7;
                const a = Math.max(0, Math.sin(m.clock * (0.8 + (k % 5) * 0.13) + k * 1.9)) * (0.5 + 0.5 * m.energy);
                if (a < 0.25)
                    continue;
                p.set(x, y, [236, 255, 150], a);
                glowAt(p, x, y, 5, 4, [210, 255, 120], 0.35 * a);
            }
        });
    else
        c.front.push((p, m) => motes(p, L, 200, R - L, 80, 50, m.clock, [255, 250, 214], 0.5, 2));
    return h;
}
/** A lamp's light, on what's painted and round it. */
function lampLight(c, x, y, on, rx = 90, ry = 60, a = 0.9) {
    if (!on)
        return;
    c.lights.push({ x, y: y + 14, rx, ry, col: [255, 188, 104], a });
    c.live.push((p) => glowAt(p, x, y, 20, 16, [255, 196, 112], 0.6));
}
function cabins(c, dark) {
    const { fg } = c;
    tree(fg, 12, 196, 74, hex('#4f8a55'), undefined, 3);
    tree(fg, 252, 192, 58, hex('#5a9455'), undefined, 5);
    const hut = (x, w, roof, id, no) => {
        const y = 202;
        const wall = ramp('#a06a45');
        const wh = 40;
        paint(fg, box(x, y - wh, w, wh), wall, { sh: 5, hi: 2 });
        for (let j = 5; j < wh; j += 6) {
            fg.rect(x + 1, y - wh + j, w - 2, 1, wall[0]);
            fg.rect(x + 1, y - wh + j + 1, w - 2, 1, wall[3]);
        }
        const rf = ramp(roof);
        const gable = poly([[x - 9, y - wh + 2], [x + w / 2, y - wh - 30], [x + w + 9, y - wh + 2]]);
        paint(fg, gable, rf, { sh: 6, hi: 2 });
        for (let j = 0; j < 30; j += 5)
            for (let i = -(w / 2) - 8; i < w / 2 + 8; i += 7)
                if (gable.has(Math.round(x + w / 2 + i + (j % 2) * 3), y - wh - 28 + j))
                    fg.rect(x + w / 2 + i + (j % 2) * 3, y - wh - 28 + j, 1, 4, rf[1]);
        paint(fg, limb([[x - 9, y - wh + 2], [x + w / 2, y - wh - 30], [x + w + 9, y - wh + 2]], [2, 2, 2]), ramp('#6e4330'), { sh: 1, hi: 1 });
        fg.text(Math.round(x + w / 2) - 1, y - wh - 14, no, hex('#f4e6c8'));
        // The door, and a window with somebody's lamp in it.
        paint(fg, box(x + 9, y - 27, 17, 27), ramp('#6e4330'), { sh: 2, hi: 1 });
        fg.rect(x + 22, y - 14, 2, 2, hex('#e3ab3a'));
        const on = c.is(id, dark);
        c.touch.push({ id, kind: 'flip', x: x + w - 28, y: y - 32, w: 22, h: 20 });
        paint(fg, box(x + w - 27, y - 31, 19, 17), ramp('#f0dfc0'), { sh: 1, hi: 0 });
        const glass = on ? hex('#ffd98a') : hex('#54718c');
        c.emit.push((p) => {
            p.rect(x + w - 25, y - 29, 15, 13, glass);
            p.rect(x + w - 18, y - 29, 1, 13, hex('#f0dfc0'));
            p.rect(x + w - 25, y - 23, 15, 1, hex('#f0dfc0'));
        });
        lampLight(c, x + w - 18, y - 22, on, 74, 54, 0.8);
        // A step up to it.
        paint(fg, box(x + 5, y - 2, 25, 6), ramp('#8f5a3c'), { sh: 1, hi: 1 });
        return y;
    };
    hut(22, 78, '#3f7f7a', 'cabin-1', '1');
    hut(132, 84, '#c8553d', 'cabin-2', '2');
    // Washing between them, in everybody's colours.
    const line = wire(fg, [102, 168], [131, 168], 5, 7);
    line.forEach(([x, y], i) => paint(fg, box(x - 2, y, 5, 7), ramp(['#f2c46d', '#7fc4c0', '#e58aa8', '#f3ead8'][i % 4]), { sh: 1, hi: 0 }));
}
function jetty(c, dark) {
    const { fg } = c;
    const { x, y, w } = JETTY;
    const wood = ramp('#a9794f');
    const end = SHORE + 8;
    // Narrower the farther out: [left, width] at a height.
    const at = (j) => {
        const inset = Math.round(((end - j) / (end - y)) * 7);
        return [x + inset, w - inset * 2];
    };
    for (const py of [y + 6, y + 30])
        for (const s of [0, 1]) {
            const [px, pw] = at(py);
            paint(fg, box(s ? px + pw - 4 : px, py, 4, 12), ramp('#6e4a36'), { sh: 1, hi: 0 });
        }
    for (let j = y, n = 0; j < end; n++) {
        const tall = 3 + Math.round(((j - y) / (end - y)) * 3);
        const [px, pw] = at(j);
        fg.rect(px, j, pw, tall, mix(wood[2], wood[1], ((n * 7) % 5) / 6));
        fg.rect(px, j, pw, 1, wood[3]);
        fg.rect(px, j + tall, pw, 1, wood[0]);
        for (const q of [3, pw - 5])
            fg.set(px + q, j + 1, wood[0]);
        j += tall + 1;
    }
    // Posts at its end: a lantern on one, rope on the other.
    for (const px of [x + 4, x + w - 9])
        paint(fg, box(px, y - 14, 5, 20), ramp('#7d5640'), { sh: 1, hi: 1 });
    paint(fg, ell(x + w - 6, y - 6, 4, 3), ramp('#d8c49a'), { sh: 1, hi: 1 });
    const on = c.is('jetty-lamp', dark);
    c.touch.push({ id: 'jetty-lamp', kind: 'flip', x: x - 1, y: y - 30, w: 15, h: 20 });
    paint(fg, box(x + 2, y - 25, 9, 11), ramp('#3f4552'), { sh: 1, hi: 1 });
    c.emit.push((p) => p.rect(x + 4, y - 23, 5, 7, on ? hex('#ffe09a') : hex('#8fa0b4')));
    lampLight(c, x + 6, y - 20, on);
}
function canoes(c) {
    const { fg } = c;
    const canoe = (x, y, col) => {
        const k = ramp(col);
        paint(fg, blob([[x - 40, y - 9], [x - 28, y - 3], [x + 28, y - 3], [x + 40, y - 9], [x + 30, y + 5], [x, y + 8], [x - 30, y + 5]]), k, { sh: 4, hi: 2 });
        paint(fg, blob([[x - 34, y - 6], [x, y - 2], [x + 34, y - 6], [x + 24, y], [x, y + 2], [x - 24, y]]), [INK, k[0], k[0], k[1], k[1]], { sh: 1, hi: 0 });
        for (const i of [-14, 12])
            fg.rect(x + i, y - 3, 3, 4, hex('#d8b487'));
        fg.line(x - 26, y + 3, x + 26, y + 3, hex('#f4e6c8'));
    };
    canoe(436, 197, '#c8553d');
    canoe(496, 200, '#3f8f8a');
    paint(fg, limb([[468, 204], [476, 170]], [1.2, 1.2]), ramp('#c49a68'), { sh: 0, hi: 0 });
    paint(fg, ell(476, 167, 3, 6), ramp('#c49a68'), { sh: 1, hi: 1 });
}
function stage(c, dark) {
    const { fg } = c;
    const { x, y, w, h } = STAGE;
    const wood = ramp('#9a6844');
    // A shell of boards behind, painted with a sunrise.
    const back = blob([[x + 8, y], [x + 8, y - 48], [x + 30, y - 74], [x + w / 2, y - 84], [x + w - 30, y - 74], [x + w - 8, y - 48], [x + w - 8, y]]);
    paint(fg, back, ramp('#7a5a8c'), { sh: 5, hi: 2 });
    const cx = x + w / 2;
    for (let q = 0; q < 9; q++) {
        const a = Math.PI * (1.06 + q * 0.11);
        const ray = poly([[cx, y - 8], [cx + Math.cos(a) * 100, y - 8 + Math.sin(a) * 78], [cx + Math.cos(a + 0.09) * 100, y - 8 + Math.sin(a + 0.09) * 78]]).and((i, j) => back.has(i, j) && back.has(i - 3, j) && back.has(i + 3, j) && back.has(i, j - 3));
        flat(fg, ray, hex(q % 2 ? '#e58a5f' : '#f2c46d'));
    }
    paint(fg, ell(cx, y - 8, 24, 18).and((_, j) => j < y - 2), ramp('#ffe0a0'), { sh: 0, hi: 0 });
    // The boards one stands on.
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            const b = Math.floor((i - w / 2) / (9 + j * 0.12));
            fg.set(x + i, y - 2 + j, j < 1 ? wood[3] : mod(i - w / 2, 9 + j * 0.12) < 1 ? wood[0] : mix(wood[2], wood[1], (mod(b * 5, 4) / 4) * 0.6));
        }
    paint(fg, box(x - 2, y + h - 2, w + 4, 7), ramp('#7d5640'), { sh: 2, hi: 1 });
    // Amps, a drum riser's worth of clutter, and a microphone.
    for (const { x: mid } of SPEAKERS) {
        const ax = mid - 11;
        paint(fg, box(ax, y - 26, 22, 26), ramp('#3f3a4c'), { sh: 2, hi: 1 });
        flat(fg, ell(ax + 11, y - 12, 8), hex('#5a5468'));
        flat(fg, ell(ax + 11, y - 12, 3), INK);
        for (let q = 0; q < 4; q++)
            fg.rect(ax + 4 + q * 4, y - 23, 2, 2, hex('#e3ab3a'));
    }
    fg.line(cx, y, cx, y - 34, INK);
    paint(fg, ell(cx, y - 36, 3), ramp('#9aa0ae'), { sh: 1, hi: 1 });
    // Bulbs on poles over whoever comes to listen.
    const poles = [[x - 26, y + 34], [x + w + 26, y + 34]];
    for (const [px, py] of poles)
        paint(fg, limb([[px, py], [px, py - 92]], [2, 1.6]), ramp('#7d5640'), { sh: 1, hi: 1 });
    const on = c.is('bulbs', dark);
    c.touch.push({ id: 'bulbs', kind: 'flip', x: x - 26, y: y - 62, w: w + 52, h: 22 });
    const cols = [hex('#ffd884'), hex('#ff9f8a'), hex('#9fe6d6')];
    c.live.push((p, m) => {
        const bulbs = [...wire(p, [poles[0][0], poles[0][1] - 90], [cx, y - 82], 14, 13), ...wire(p, [cx, y - 82], [poles[1][0], poles[1][1] - 90], 14, 13)];
        bulbs.forEach(([bx, by], q) => {
            const a = on ? (m.on ? (mod(q + Math.floor(m.t), 2) ? 0.55 + 0.45 * m.highs : 0.6 + 0.4 * m.pulse) : 0.8) : 0.15;
            p.rect(bx - 1, by, 3, 3, mix(hex('#9a8f8c'), cols[q % 3], a));
            if (on)
                glowAt(p, bx, by + 1, 9, 8, cols[q % 3], 0.45 * a);
        });
    });
    if (on)
        c.lights.push({ x: cx, y: y - 6, rx: 150, ry: 90, col: [255, 200, 130], a: 0.9 });
}
function woods(c) {
    const { fg } = c;
    const g = hex('#2f6a50');
    for (const [x, y, s] of [[1126, 192, 66], [1150, 196, 88], [1262, 194, 100], [1184, 194, 74], [1228, 198, 92], [1206, 190, 104], [1276, 204, 78]])
        pine(fg, x, y, s, x % 4 ? g : mix(g, hex('#4f8a5a'), 0.35));
    // A swing in the nearest, and mushrooms at its foot.
    paint(fg, limb([[1240, 200], [1238, 150], [1212, 146]], [4, 3, 2]), ramp('#6e4a36'), { sh: 1, hi: 1 });
    c.live.push((p, m) => {
        const s = (m.on ? swing(m.t, 4) : Math.sin(m.clock * 0.8)) * (2 + 4 * m.energy);
        for (const q of [-6, 6])
            p.line(1216 + q, 147, 1216 + q + s, 186, hex('#d8c49a'));
        p.rect(1207 + s, 186, 19, 3, hex('#8f5a3c'));
    });
    for (const [x, y] of [[1252, 206], [1259, 209], [1246, 210]]) {
        fg.rect(x, y - 3, 2, 4, hex('#f4e6c8'));
        paint(fg, ell(x, y - 5, 4, 2), ramp('#c8483f'), { sh: 1, hi: 1 });
    }
}
/** Paint something that stands by itself, lit by the hour, once; then only place it. */
function standing(c, things, x, y, r, h, art, lit = 1) {
    const p = new Px(r * 2 + 1, h + 14);
    p.ox = r - x;
    p.oy = h - y;
    art(p);
    const amb = c.figure.ambient.map((v) => Math.min(255, v * lit));
    lightFigure(p, amb);
    things.push({ x, y, r, draw: (to) => to.blit(p, x - r, y - h) });
}
function campfire(c, things, dark) {
    const [x, y] = FIRE;
    const on = c.is('campfire');
    c.touch.push({ id: 'campfire', kind: 'flip', x: x - 20, y: y - 34, w: 40, h: 42 });
    // Logs to sit on, left and right, that people stand among.
    for (const [lx, ly] of [[x - 56, y + 2], [x + 58, y + 2]])
        standing(c, things, lx, ly, 26, 14, (p) => {
            paint(p, limb([[lx - 18, ly - 5], [lx + 18, ly - 5]], [5.5, 5.5]), ramp('#8a5f43'), { sh: 3, hi: 1 });
            flat(p, ell(lx + (lx < x ? 18 : -18), ly - 5, 4, 5), hex('#d9b98a'));
            p.rect(lx + (lx < x ? 17 : -19), ly - 6, 2, 2, hex('#a9793f'));
        });
    standing(c, things, x, y + 9, 30, 26, (p) => {
        for (let q = 0; q < 13; q++) {
            const a = (q / 13) * Math.PI * 2;
            paint(p, ell(Math.round(x + Math.cos(a) * 21), Math.round(y + Math.sin(a) * 7), 4, 3), ramp(q % 2 ? '#8b8794' : '#74707f'), { sh: 2, hi: 1 });
        }
        paint(p, limb([[x - 14, y + 2], [x + 12, y - 4]], [3.5, 3.5]), ramp('#5f3a2c'), { sh: 1 });
        paint(p, limb([[x - 12, y - 4], [x + 14, y + 2]], [3.5, 3.5]), ramp('#6e4433'), { sh: 1 });
    });
    things.push({
        x, y: y + 9.5, r: 90,
        draw: (p, m) => {
            if (!on)
                return steam(p, x, y - 6, m, 0.3);
            const heat = 0.75 + (m.on ? 0.3 * m.energy + 0.25 * m.pulse * m.bass : 0.05);
            const step = Math.floor(m.clock * 12);
            const cols = [[190, 48, 30], [232, 88, 34], [255, 148, 44], [255, 210, 92], [255, 248, 200]];
            for (let i = -13; i <= 13; i++) {
                const lick = 0.6 + 0.25 * Math.sin(i * 0.5 + m.clock * 5) + 0.22 * Math.sin(i * 1.1 - m.clock * 8.3);
                const tall = Math.max(0, 34 * heat * lick * Math.cos((i / 13) * 1.4));
                for (let j = 0; j < tall; j++) {
                    const v = (1 - j / tall) * 1.15 * Math.cos((i / 13) * 1.1);
                    p.set(x + i, y - 2 - j, cols[Math.max(0, Math.min(4, Math.floor(v * 5 + (bayer(x + i, j + step) - 0.5) * 0.9)))]);
                }
            }
            for (let q = 0; q < 9; q++) {
                const a = mod(m.clock * 0.6 + q * 0.37, 1);
                if (q < 3 + 7 * m.energy)
                    p.set(x - 9 + ((q * 13) % 19) + Math.sin(a * 7 + q) * 5, y - 24 - a * 52, [255, 206, 110], 1 - a);
            }
            glowAt(p, x, y - 10, dark ? 96 : 40, dark ? 62 : 28, [255, 130, 50], (dark ? 0.5 : 0.25) * heat);
        },
    });
    if (on)
        c.lights.push({ x, y: y + 4, rx: 200, ry: 70, col: [255, 146, 62], a: dark ? 1.7 : 0.3 });
}
function table(c, things) {
    const { x, y, rx } = TABLE;
    standing(c, things, x, y + 9, rx + 8, 46, (p) => {
        const w = ramp('#b07c50');
        for (const s of [-1, 1]) {
            paint(p, limb([[x + s * 26, y - 14], [x + s * 32, y + 8]], [2, 2]), w, { sh: 1 });
            paint(p, limb([[x + s * 26, y - 14], [x + s * 18, y + 8]], [2, 2]), w, { sh: 1 });
        }
        paint(p, box(x - 40, y - 4, 81, 4), w, { sh: 1, hi: 1 });
        paint(p, poly([[x - 36, y - 21], [x + 36, y - 21], [x + 40, y - 14], [x - 40, y - 14]]), w, { sh: 2, hi: 1 });
        p.rect(x - 40, y - 14, 81, 2, w[1]);
        // A checked cloth, a jug, a pie somebody's been at, and a radio.
        const cloth = poly([[x - 16, y - 21], [x + 18, y - 21], [x + 20, y - 12], [x - 18, y - 12]]);
        for (let j = cloth.y; j < cloth.y + cloth.h; j++)
            for (let i = cloth.x; i < cloth.x + cloth.w; i++)
                if (cloth.has(i, j))
                    p.set(i, j, (Math.floor(i / 4) + Math.floor(j / 3)) % 2 ? hex('#d8483f') : hex('#f7efe0'));
        paint(p, blob([[x - 8, y - 18], [x - 9, y - 30], [x - 2, y - 30], [x - 1, y - 18]]), ramp('#e8b45a'), { sh: 2, hi: 1 });
        paint(p, ell(x + 9, y - 19, 7, 3), ramp('#c98a4a'), { sh: 1, hi: 1 });
        p.rect(x + 9, y - 21, 6, 2, hex('#7a2f3f'));
        paint(p, box(x + 22, y - 31, 14, 11), ramp('#3f8f8a'), { sh: 1, hi: 1 });
        flat(p, ell(x + 27, y - 25, 3), hex('#f4e6c8'));
        p.line(x + 34, y - 32, x + 40, y - 42, hex('#c9c2ce'));
    });
}
function signpost(c, things) {
    const [x, y] = [646, 216];
    standing(c, things, x, y, 30, 58, (p) => {
        paint(p, limb([[x, y], [x, y - 52]], [2.2, 2]), ramp('#7d5640'), { sh: 1, hi: 1 });
        const arrow = (yy, d, col, s) => {
            paint(p, poly([[x - d * 18, yy], [x + d * 16, yy], [x + d * 24, yy + 5], [x + d * 16, yy + 10], [x - d * 18, yy + 10]]), ramp(col), { sh: 1, hi: 1 });
            p.text(x - (s.length * 4 - 1) / 2, yy + 3, s, hex('#fff6e0'));
        };
        arrow(y - 48, -1, '#c8553d', 'FIRE');
        arrow(y - 35, 1, '#3f7f7a', 'STAGE');
        arrow(y - 22, -1, '#7a5a8c', 'LAKE');
    });
}
function flagpole(c) {
    const { fg } = c;
    paint(fg, limb([[870, 206], [870, 112]], [1.8, 1.4]), ramp('#d8d2c4'), { sh: 1, hi: 0 });
    flat(fg, ell(870, 111, 2), hex('#e3ab3a'));
    const amb = c.figure.ambient;
    const cols = ['#c8553d', '#f2c46d', '#3f8f8a'].map((v) => hex(v).map((q, i) => (q * amb[i]) / 255));
    c.live.push((p, m) => {
        for (let i = 0; i < 34; i++) {
            const s = Math.sin(i * 0.28 - m.clock * 3) * (i / 34) * 3;
            for (let j = 0; j < 18; j++)
                p.set(872 + i, 116 + j + s, cols[Math.floor(j / 6)]);
        }
    });
}
/** Copy the part of `src` in view onto `p`; what's see-through in it stays as it was. */
function windowed(p, src, x0) {
    const a = new Uint32Array(p.data.buffer);
    const b = new Uint32Array(src.data.buffer);
    for (let y = 0; y < Math.min(p.h, src.h); y++) {
        const from = y * src.w + x0;
        for (let x = 0; x < p.w; x++) {
            const v = b[from + x];
            if (v >>> 24 === 255)
                a[y * p.w + x] = v;
        }
    }
}
/** The lake as it was painted, each row as far along as it is far off. */
function layLake(p, bg, x0, look) {
    const a = new Uint32Array(p.data.buffer);
    const b = new Uint32Array(bg.data.buffer);
    for (let y = HORIZON + p.oy; y < Math.min(p.h, bg.h, SHORE + 12 + p.oy); y++) {
        const from = Math.max(0, Math.min(bg.w - p.w, x0 - Math.round(slip(look, lakeRate(y - p.oy)))));
        a.set(b.subarray(y * bg.w + from, y * bg.w + from + p.w), y * p.w);
    }
}
/** Someone's stride: a step about every 7 px. */
const strideOf = (w) => Math.floor(mod(w.x * 0.32 + w.y * 0.32, 8)) & 7;
/** The lake, and what's on it, from the horizon down. */
function drawLake(p, camp, x0, m, o) {
    const { ctx: c } = camp;
    p.ox = -x0;
    p.oy = camp.top;
    layLake(p, c.bg, x0, camp.look);
    for (const d of c.liveBg)
        d(p, m);
    drawSights(p, m, camp.sights, o.sights ?? [], 'lake', x0, camp.look);
}
/** The ground and everyone on it; and what's in the air over them. */
function drawNear(p, camp, x0, campers, m, o) {
    const { ctx: c } = camp;
    const sights = o.sights ?? [];
    const w = p.w;
    p.ox = -x0;
    p.oy = camp.top;
    windowed(p, c.fg, x0);
    if (camp.rays)
        through(p, camp.rays.ground, glimmer(m));
    for (const d of c.live)
        d(p, m);
    drawSights(p, m, camp.sights, sights, 'ground', x0, camp.look);
    const seen = (x, r) => x + r >= x0 && x - r < x0 + w;
    const order = [
        ...camp.things.filter((t) => seen(t.x, t.r)).map((t) => ({ y: t.y, draw: () => t.draw(p, m) })),
        ...campers.filter((k) => seen(k.where.x, 60)).map((k) => ({ y: k.where.y, draw: () => drawCamper(p, c, k, o) })),
    ];
    for (const t of order.sort((a, b) => a.y - b.y))
        t.draw();
    for (const d of c.front)
        d(p, m);
    drawSights(p, m, camp.sights, sights, 'front', x0, camp.look);
}
/** What's in the sky, by how far off: behind the hills, all of it. */
const SKIES = [['far', CLOUD_RATE], ['air', AIR_RATE]];
/** What's in the sky, on see-through pictures of its own, with `spare` px at the sides of the view. */
function skies(camp, w, x0, spare, m, sights) {
    return SKIES.flatMap(([which, rate], k) => {
        if (!anySights(sights, which))
            return [];
        const left = Math.round(x0 - slip(camp.look, rate)) - spare;
        const p = new Px(w + spare * 2, HORIZON + camp.top);
        p.glass = true;
        [p.ox, p.oy] = [-left, camp.top];
        drawSights(p, m, camp.sights, sights, which, left, camp.look);
        return [{ which, rate, k, left, px: p }];
    });
}
/** Work out the sun's rays from here (rays.ts), if they're not as they were: they change as we look along, and as clouds and balloons pass. */
function shine(camp, w, x0, m, o, up) {
    const sights = o.sights ?? [];
    const key = `${Math.round(x0 / RAY_PAN)}|${w}|${Math.floor(m.clock / 1.5)}|${sights.filter((s) => anySights([s], 'far') || anySights([s], 'air')).map((s) => `${s.id}${s.seed}:${Math.round(s.age / 1.5)}`).join()}`;
    const was = camp.rays;
    if (was && was.w === w && (was.key === key || o.hold))
        return;
    const { ctx: c, look, far, time, top } = camp;
    const { fg } = c;
    // (The sky and what's in it is the first layer; the lake and the ground lie before the last.)
    const air = (camp.air ??= airspace({ fg, ground: c.ground, open: new Uint8Array(fg.w * fg.h), hz: HORIZON, layers: far.slice(1).map(({ px, rate }) => {
            const q = Px.of(px.w, px.h, px.data);
            q.oy = top;
            return { px: q, rate };
        }) }));
    const [x, y] = sunAt(time);
    const sun = { x: x + slip(look, SKY_RATE), y };
    const light = raysOf({ kind: time === 'night' ? 'moon' : 'sun', ...sun, high: (HORIZON - y) / 100, a: 1, lean: 0, seen: 1 });
    const zs = [1 / CLOUD_RATE, ...air.layers.map((l) => l.z)];
    const parts = [...zs.map((z, k) => [zs[k + 1] ?? 0, z]), ...air.things.map((t) => [0, t.z])];
    const from = x0 - RAY_SPARE;
    const [wide, h] = [w + RAY_SPARE * 2, CAMP_H + top];
    // (After dark what's up there gives light, more than it's in the way of any.)
    const aloft = time === 'night' ? [] : (up ?? skies(camp, w, x0, RAY_SPARE, m, sights));
    const lit = lightAir({
        sun, x: from, y: -top, w: wide, h, haze: air.haze, parts, ground: air.ground,
        blockers: [
            ...aloft.map(({ px, rate }) => ({ b: blocker(px, 1 / rate, 255, (i) => px.data[i * 4 + 3] * 0.85), slid: -slip(look, rate) })),
            ...air.layers.map((b, k) => ({ b, slid: -slip(look, far[k + 1].rate) })),
            ...air.things.map((b) => ({ b, slid: 0 })),
        ],
    });
    const picture = (rows, field, pick) => {
        const px = new Px(wide, rows);
        px.glass = true;
        layRays(px, lit, 0, 0, light, field, pick);
        return px;
    };
    const ground = picture(h, null, (px, py) => {
        const [gx, gy] = [px + from, py];
        const what = gx >= 0 && gx < fg.w ? air.on[gy * fg.w + gx] : 0;
        return what > 1 ? lit.parts[zs.length + what - 2] : what || gy >= HORIZON + top ? lit.ground : null;
    });
    [ground.ox, ground.oy] = [-from, top];
    camp.rays = { key, w, ground, far: far.map(({ rate }, k) => ({ px: picture(HORIZON + top, lit.parts[k]), left: Math.round(x0 - slip(look, rate)) - RAY_SPARE })) };
}
/**
 * One frame of the camp: `w` art px of it from `x0`. `m`: what's heard, for
 * the place itself; each camper dances to their own gathering's.
 */
export function drawCamp(camp, w, x0, campers, m, o = {}) {
    Object.assign(camp.look, o.look ?? { mid: x0 + w / 2, w });
    shine(camp, w, x0, m, o);
    const p = new Px(w, CAMP_H + camp.top);
    const lay = ({ px, rate }) => {
        p.ox = -Math.round(x0 - slip(camp.look, rate));
        p.oy = 0;
        over(p, px);
    };
    lay(camp.far[0]);
    p.oy = camp.top;
    for (const [which, rate] of SKIES) {
        const left = Math.round(x0 - slip(camp.look, rate));
        p.ox = -left;
        drawSights(p, m, camp.sights, o.sights ?? [], which, left, camp.look);
    }
    /** The rays before one of the layers. */
    const lit = (k) => {
        const { px, left } = camp.rays.far[k];
        p.ox = -Math.round(x0 - slip(camp.look, camp.far[k].rate));
        p.oy = 0;
        px.ox = -left;
        through(p, px, glimmer(m));
    };
    lit(0);
    camp.far.slice(1).forEach((f, k) => {
        lay(f);
        lit(k + 1);
    });
    drawLake(p, camp, x0, m, o);
    drawNear(p, camp, x0, campers, m, o);
    return p;
}
/** A layer that slides at `rate`, for a view `w` wide: where its left is when the view's at the camp's left end. */
const berth = (rate, w) => -(1 - rate) * (CAMP_W / 2 - w / 2);
/** What never moves of itself, in pieces to be slid along (stage.ts, `Piece`). */
export const farPieces = (camp, w) => camp.far.map(({ slot, px, rate }, k) => ({ slot, z: k ? 4 + k * 2 : 0, x: berth(rate, w), y: 0, slide: rate, px }));
/** How deep each strip of the lake is (px). */
const STRIP = 6;
/** What moves: the sky's, and all that's near, each on a see-through picture with `spare` px at its sides. */
export function campPieces(camp, w, x0, spare, campers, m, o) {
    Object.assign(camp.look, { mid: x0 + w / 2, w });
    const h = CAMP_H + camp.top;
    const out = [];
    const up = skies(camp, w, x0, spare, m, o.sights ?? []);
    for (const { which, rate, k, left, px } of up)
        out.push({ slot: which, z: 2 + k * 2, x: left + berth(rate, w), y: 0, slide: rate, px });
    shine(camp, w, x0, m, o, up);
    camp.rays.far.forEach(({ px, left }, k) => {
        const { rate } = camp.far[k];
        out.push({ slot: `ray-${k}`, z: 5 + k * 2, x: left + berth(rate, w), y: 0, slide: rate, px });
    });
    const from = Math.max(0, x0 - spare);
    const wide = Math.min(CAMP_W, x0 + w + spare) - from;
    // The lake in strips, each going by as fast as it's far off: until the next painting they're slid along by the page, and all
    // of a piece the water, the boats and what's reflected would go with the ground, and then jump back.
    const lake = new Px(wide, SHORE + 12 + camp.top);
    lake.glass = true;
    drawLake(lake, camp, from, m, o);
    if (camp.rays)
        through(lake, camp.rays.ground, glimmer(m));
    let y = 0;
    for (let k = 0; y < lake.h; k++) {
        // (What stands up from the far shore's water goes with that.)
        const end = Math.min(lake.h, HORIZON + camp.top + (k + 1) * STRIP);
        const slide = lakeRate((k ? y + end : 2 * end - STRIP) / 2 - camp.top);
        const px = Px.of(wide, end - y, lake.data.slice(y * wide * 4, end * wide * 4));
        // (It's right where it was painted for; from there it goes at its own pace.)
        out.push({ slot: `lake${k}`, z: 14, x: from - x0 * (1 - slide), y, slide, px });
        y = end;
    }
    const p = new Px(wide, h);
    p.glass = true;
    drawNear(p, camp, from, campers, m, o);
    out.push({ slot: 'all', z: 20, x: from, y: 0, slide: 1, px: p });
    return out;
}
/** What can be touched, where it is from here. */
export const campTouch = (camp) => camp.touch.map((z) => (z.id === 'sky' ? { ...z, x: z.x + slip(camp.look, SKY_RATE) } : z.id === 'fish' ? { ...z, x: z.x + slip(camp.look, lakeRate(162)) } : z));
function drawCamper(p, c, k, o) {
    const x = Math.round(k.where.x);
    const y = Math.round(k.where.y);
    const walking = k.where.dir !== 0;
    const m = k.music;
    if (k.key === o.mine)
        for (let q = 0; q < 40; q++) {
            // A ring on the ground round whoever's being walked.
            const a = (q / 40) * Math.PI * 2;
            if ((q + Math.floor(m.clock * 4)) % 4)
                p.rect(x + Math.cos(a) * 25, y + Math.sin(a) * 6, 2, 1, [255, 226, 140], 0.9);
        }
    shadow(p, x, y, 18, 0.3);
    const feel = walking
        ? { ...feelOf(m.t, null, m.clock, seedOf(k.character), k.where.dir), stride: strideOf(k.where), walk: k.where.dir }
        : feelOf(m.t, m.on ? m.energy : null, m.clock, seedOf(k.character), k.look ?? 0, m.pace);
    const fig = figureFrame(k.character, k.palette, feel, c.figure);
    if (k.key === o.hovered) {
        glowAt(p, x, y - 40, 44, 50, [255, 236, 160], 0.5);
        p.blit(outlineOf(fig), x - FIG_X, y - FIG_Y);
    }
    p.blit(fig, x - FIG_X, y - FIG_Y);
    if (k.playing && !walking)
        for (let q = 0; q < 3; q++) {
            // Notes rise from whoever's song it is.
            const a = mod(m.clock * 0.45 + q / 3, 1);
            const nx = Math.round(x + 18 + Math.sin(a * 6 + q * 2) * 5);
            const ny = Math.round(y - 66 - a * 24);
            const col = [255, 238, 176];
            p.rect(nx, ny - 6, 1, 7, col, 1 - a);
            p.rect(nx - 2, ny, 3, 2, col, 1 - a);
            if (q % 2)
                p.rect(nx + 1, ny - 6, 2, 1, col, 1 - a);
        }
}
