/** Band Class art — the snowy cabin: firelight against blue snow; a sunbeam by day, an aurora by night. */
import { hex, mix, rng } from '../pixel';
import { bayer } from './canvas';
import { swing } from './dance';
import { curtain } from './lights';
import { distance, within, leaning, INK, blob, boards, box, ell, flat, glowAt, limb, mod, motes, moved, paint, plant, poly, ramp, shadow, sunbeam } from './stage';
import { glints } from './homes';
import { hang } from './prints';
import { HOURS, curtains, dog, sky, steam, window_ } from './scenery';
const LOOK = {
    dawn: { sky: ['#6f6fb5', '#c08bb8', '#f7b3a6', '#ffdcae'], mtn: '#8d86b8', snow: '#dcd0ea', pine: '#4a5a7c', amb: [138, 118, 144], fig: [226, 204, 214], rim: [255, 196, 176], rimA: 0.5, side: -1, win: [255, 190, 180], winA: 0.9, fire: 0.35, lamp: 0 },
    day: { sky: ['#5fa8e6', '#9ccdf0', '#dff1f8'], mtn: '#8fb0d2', snow: '#f4f8fc', pine: '#3f6f60', amb: [186, 164, 148], fig: [250, 240, 228], rim: [255, 248, 226], rimA: 0.5, side: -1, win: [255, 246, 214], winA: 1.1, fire: 0.45, lamp: 0 },
    dusk: { sky: ['#3a2f72', '#90468e', '#ee7f6a', '#ffc879'], mtn: '#6f4d86', snow: '#c79ab8', pine: '#33375e', amb: [118, 84, 92], fig: [232, 196, 180], rim: [255, 160, 90], rimA: 0.6, side: 1, win: [255, 140, 80], winA: 0.95, fire: 0.8, lamp: 0.9 },
    night: { sky: ['#060a24', '#0e1a44', '#1b2f66', '#2f4a86'], mtn: '#26356a', snow: '#6f86c4', pine: '#131d42', amb: [74, 58, 78], fig: [220, 180, 162], rim: [255, 146, 66], rimA: 0.75, side: 1, win: [110, 140, 230], winA: 0.4, fire: 1, lamp: 1 },
};
/** How far along the big window and what's by it are painted, and the fireplace and what's by that. */
const BY_WINDOW = -100;
const BY_FIRE = 24;
/** The big window's glass. */
const WX = 44;
const WY = 48;
const WW = 142;
const WH = 104;
/** The fireplace's mouth. */
const FX = 344;
const FY = 146;
const FW = 72;
const FH = 72;
export function cabin(c) {
    const { bg, fg, L, R, T, B, time, pal } = c;
    const k = LOOK[time];
    const dark = time === 'night' || time === 'dusk';
    c.ambient = k.amb;
    c.figure = { ambient: k.fig, rim: { col: k.rim, a: k.rimA, side: k.side } };
    c.floor = [[134, 288], [356, 290], [-124, 292], [592, 290]];
    c.wall = [[152, 56], [276, 112], [600, 56]];
    c.beyond = 150;
    // --- outside ---
    moved(c, BY_WINDOW, () => {
        // (Past both windows, and on. `moved` leaves the sun's way across alone.)
        const x0 = -262;
        const x1 = 342;
        sky(c, x0, WY - 4, x1 - x0, 84, { r: 7, clouds: 0, stars: 0, arc: { x0: -75, x1: 105, hz: 128, top: 64 }, hour: { ...HOURS[time], sky: k.sky } });
        const r = rng(c.seed + 2);
        if (time === 'night')
            for (let i = 0; i < 196; i++)
                bg.set(x0 + r() * (x1 - x0), WY + r() * 50, [230, 232, 255], 0.4 + r() * 0.6);
        const range = (base, amp, col, cap, sd) => {
            for (let x = x0; x < x1; x++) {
                const h = amp * (0.55 + 0.3 * Math.sin(x * 0.045 + sd) + 0.2 * Math.abs(Math.sin(x * 0.11 + sd * 2)) + 0.05 * Math.sin(x * 0.6));
                const y = Math.round(base - h);
                const rise = Math.sin((x + 3) * 0.045 + sd) - Math.sin(x * 0.045 + sd) > 0;
                for (let j = y; j < WY + WH + 4; j++) {
                    const snow = j - y < 5 + 6 * Math.abs(Math.sin(x * 0.37 + sd)) + (h / amp) * 6;
                    bg.set(x, j, snow ? (rise === k.side < 0 ? cap : mix(cap, col, 0.4)) : rise === k.side < 0 ? ramp(col)[3] : col);
                }
            }
        };
        range(130, 56, hex(k.mtn), hex(k.snow), 1.2);
        range(142, 30, mix(hex(k.mtn), hex(k.pine), 0.4), mix(hex(k.snow), hex(k.mtn), 0.2), 4.1);
        bg.rect(x0, 134, x1 - x0, 30, hex(k.snow));
        // Sun breaks through a storm over the ridge.
        if (time !== 'night')
            for (let q = 0; q < 5; q++)
                for (let y = WY - 4; y < 118; y++)
                    for (let i = 0; i < 7 + (y - WY) * 0.08; i++)
                        if (bayer(Math.round(100 + q * 15 + i - (y - WY) * 0.35), y) < 0.34 * (1 - (y - WY) / 90))
                            bg.set(100 + q * 15 + i - (y - WY) * 0.35, y, [255, 250, 226], 0.5);
        for (let x = x0; x < x1; x++)
            for (let y = 134; y < 154; y++)
                if (Math.sin(x * 0.07 + y * 0.6) > 0.55 && bayer(x, y) > 0.4)
                    bg.set(x, y, mix(hex(k.snow), hex(k.mtn), 0.45));
        if (time === 'night')
            within(c, (p, m) => 
            // The aurora, as much of it as the window shows, behind the trees: it plays along.
            curtain(p, m, Math.max(x0, c.from - BY_WINDOW), Math.min(x1, c.to - BY_WINDOW), {
                foot: (x) => 88 + 7 * Math.sin(x * 0.05 + m.clock * 0.3) + 4 * Math.sin(x * 0.13 - m.clock * 0.5), tall: 50, a: 0.85, wide: 9, seed: 1,
            }));
        distance(c, 0.05);
        const pine = (x, y, h) => {
            const g = ramp(k.pine);
            for (let t = 0; t < 4; t++) {
                const yy = y - h + (t * h) / 4.6;
                const w = (h * (0.18 + t * 0.09));
                paint(bg, poly([[x, yy - h * 0.12], [x + w, yy + h * 0.24], [x - w, yy + h * 0.24]]), g, { sh: 2, hi: 0, line: false });
                bg.line(x, yy - h * 0.12, x - w * 0.8, yy + h * 0.2, hex(k.snow));
                bg.line(x + 1, yy - h * 0.12, x - w * 0.8 + 1, yy + h * 0.2, hex(k.snow), 0.7);
            }
            bg.rect(x - 1, y - h * 0.08, 2, h * 0.08, hex('#5a3a32'));
        };
        for (const [x, y, h] of [[-34, 138, 24], [-10, 144, 40], [12, 139, 28], [28, 150, 54], [52, 140, 30], [66, 146, 42], [176, 144, 40], [160, 139, 26], [186, 150, 52], [214, 141, 34], [232, 148, 46], [-150, 142, 40], [-128, 138, 26], [-106, 146, 48], [-60, 140, 30], [-252, 146, 46], [-226, 140, 30], [-200, 149, 52], [-176, 139, 26], [254, 140, 28], [274, 150, 54], [298, 142, 36], [324, 147, 46]])
            pine(x, y, h);
        // A neighbour's cabin, lit when it's dark.
        paint(bg, box(106, 126, 22, 12), ramp(mix(hex('#7a4a3a'), hex(k.mtn), 0.3)), { sh: 2 });
        paint(bg, poly([[102, 127], [117, 116], [132, 127]]), ramp(k.snow), { sh: 2, hi: 0 });
        bg.rect(110, 130, 4, 4, dark ? hex('#ffd27a') : INK);
        bg.rect(119, 130, 4, 4, dark ? hex('#ffd27a') : INK);
        if (time === 'dawn') {
            // A deer at the edge of the trees.
            const d = ramp('#a06a4a');
            paint(bg, ell(82, 141, 5, 3), d, { sh: 1 });
            for (const q of [78, 80, 84, 86])
                bg.rect(q, 143, 1, 6, d[1]);
            paint(bg, limb([[86, 140], [89, 134]], [1.4, 1.2]), d, { sh: 0, line: false });
            bg.rect(88, 132, 4, 2, d[2]);
            for (const [a, b] of [[88, 131], [87, 130], [87, 129], [89, 130], [91, 130], [92, 129], [90, 131]])
                bg.set(a, b, d[0]);
        }
        c.liveBg.push((p, m) => {
            if (time === 'day') {
                const u = mod(m.clock * 0.024 + 0.6, 1);
                const x = x0 + u * (x1 - x0);
                const y = 138 + 6 * Math.sin(u * 9) + Math.sin(u * 50) * 1.5;
                p.rect(x, y - 6, 3, 4, hex('#d83034'));
                p.rect(x, y - 9, 3, 3, hex('#e9c2a2'));
                p.rect(x, y - 10, 3, 1, pal.accent);
                p.line(x - 4, y - 1, x + 6, y, INK);
                p.rect(x, y - 2, 1, 2, INK);
                p.rect(x + 2, y - 2, 1, 2, INK);
            }
            // Snow, thicker as the song builds (flakes fade in, not blink).
            const n = time === 'day' ? 105 : 150 + 150 * m.energy;
            for (let q = 0; q < n; q++) {
                const y = WY - 4 + mod(q * 29.3 + m.clock * (9 + (q % 4) * 4), WH + 8);
                const x = x0 + mod(q * 41.7, x1 - x0) + Math.sin(m.clock * 0.7 + q) * 7;
                p.rect(x, y, q % 5 ? 1 : 2, q % 5 ? 1 : 2, [250, 250, 255], 0.9 * Math.min(1, n - q));
            }
        });
        distance(c, 0.2);
        // (Just outside: it goes by nearly as the window does.)
        c.rate = 0.85;
        c.liveBg.push((p, m) => {
            // By the little window: a feeder for the birds, and now and then one at it.
            const [x, y] = [-44, 82];
            const post = ramp(mix(hex('#8a5a3c'), hex(k.mtn), 0.25));
            p.line(x, WY, x, y - 12, INK);
            paint(p, poly([[x - 12, y - 4], [x, y - 13], [x + 12, y - 4]]), ramp(k.snow), { sh: 1, hi: 0 });
            for (const q of [-7, 6])
                p.rect(x + q, y - 4, 2, 11, post[1]);
            paint(p, box(x - 11, y + 7, 23, 4), post, { sh: 1, hi: 1 });
            p.rect(x - 5, y + 2, 11, 5, hex('#d9a94e'));
            if (time === 'night')
                return;
            for (const [q, every] of [[0, 11], [1, 17]]) {
                const s = mod(m.clock + q * 6, every);
                if (s > 6)
                    continue;
                const side = q ? 1 : -1;
                const off = s < 0.8 ? 1 - s / 0.8 : s > 5.4 ? (s - 5.4) / 0.6 : 0;
                const [a, b] = [Math.round(x + side * (8 + off * 60)), Math.round(y + 3 - off * 26)];
                const peck = !off && mod(m.t * 2, 2) < 0.6 ? 1 : 0;
                paint(p, ell(a, b, 4, 3), ramp('#c8b8a8'), { sh: 1, hi: 0 });
                p.rect(a - side * 3 - 1, b - 4 + peck, 4, 3, INK);
                p.rect(a - side * 3 - 1, b - 2 + peck, 4, 1, [248, 246, 242]);
                p.rect(a + side * 4 - 1, b - 1, 4, 1, hex('#5a5a6a'));
                if (off)
                    p.line(a, b - 1, a + side * 3, b - 6 + (mod(Math.floor(m.clock * 14), 2) ? 6 : 0), hex('#5a5a6a'));
            }
        });
    });
    // --- the walls: logs, with chinking between ---
    const wood = ramp('#a86a3e');
    const LOG = 15;
    const hole = (x, y) => x >= WX + BY_WINDOW && x < WX + BY_WINDOW + WW && y >= WY && y < WY + WH;
    for (let y = Math.floor(T / LOG) * LOG; y < 214; y += LOG) {
        const n = y / LOG;
        for (let j = 0; j < LOG && y + j < 214; j++) {
            for (let x = L; x < R; x++) {
                if (hole(x, y + j))
                    continue;
                const grain = Math.sin(x * 0.05 + n * 5 + Math.sin(x * 0.017 + n) * 3) * 1.4;
                let col = j < 1 ? wood[0] : j < 3 ? wood[3] : j < 4 ? wood[4] : j < 10 ? wood[2] : j < 13 ? wood[1] : hex('#d6c2a4');
                if (j === 13)
                    col = mix(wood[1], wood[0], 0.6);
                if (j > 3 && j < 12 && Math.abs(j - 7 - grain) < 0.6 && (x + n * 31) % 90 > 26)
                    col = mix(col, wood[1], 0.7);
                fg.set(x, y + j, j === 3 && (x * 7 + n * 13) % 11 > 6 ? wood[3] : col);
            }
        }
        // Knots, and joints where logs meet.
        for (let q = 0; q < 6; q++) {
            const x = Math.round(L + mod(q * 113 + n * 67, R - L));
            if (hole(x, y + 7) || hole(x + 4, y + 7))
                continue;
            paint(fg, ell(x, y + 7, 3, 2), [wood[0], wood[1], mix(wood[1], wood[0], 0.4), wood[2], wood[3]], { sh: 0, hi: 0 });
        }
    }
    // Roof beams.
    if (T < 8)
        fg.rect(L, T, R - L, 10 - T, wood[1]);
    paint(fg, box(L - 2, 0, R - L + 4, 13), ramp('#6e4330'), { sh: 4, hi: 2 });
    for (let x = 40 - Math.ceil((40 - L) / 100) * 100; x < R; x += 100) {
        paint(fg, box(x, Math.min(T, 0), 14, 30 - Math.min(T, 0)), ramp('#7d4d34'), { sh: 4, hi: 2 });
        paint(fg, poly([[x, 28], [x + 14, 28], [x + 7, 36]]), ramp('#7d4d34'), { sh: 2 });
    }
    // --- the window ---
    moved(c, BY_WINDOW, () => {
        const fr = ramp('#7d4d34');
        for (const [x, y, w, h] of [[WX - 7, WY - 7, WW + 14, 8], [WX - 7, WY + WH - 1, WW + 14, 8], [WX - 7, WY - 7, 8, WH + 14], [WX + WW - 1, WY - 7, 8, WH + 14]])
            paint(fg, box(x, y, w, h), fr, { sh: 2, hi: 1 });
        for (const x of [WX + 46, WX + 93])
            paint(fg, box(x, WY, 4, WH), fr, { sh: 1, hi: 1 });
        paint(fg, box(WX, WY + 50, WW, 4), fr, { sh: 1, hi: 1 });
        paint(fg, box(WX - 13, WY + WH + 5, WW + 26, 7), ramp('#8f5a3c'), { sh: 2, hi: 1 });
        // Frost in the corners and snow on the bars.
        for (const cx of [WX, WX + 50, WX + 97])
            for (const cy of [WY + 49, WY + WH - 2])
                for (let x = 0; x < 43; x++)
                    fg.rect(cx + x, cy - Math.round(1.6 + 1.2 * Math.sin(x * 0.3 + cx) + (x < 6 ? (6 - x) * 0.6 : 0)), 1, 4, hex('#eef4fc'));
        // Needles of frost, growing in from the edges of each pane.
        const nd = rng(c.seed + 88);
        for (const cx of [WX, WX + 50, WX + 97])
            for (const cy of [WY, WY + 54])
                for (let q = 0; q < 26; q++) {
                    const [a, b] = nd() > 0.5 ? [cx + nd() * 43, cy + (nd() > 0.5 ? 0 : 47)] : [cx + (nd() > 0.5 ? 0 : 43), cy + nd() * 47];
                    const g = Math.atan2(cy + 24 - b, cx + 22 - a) + (nd() - 0.5) * 1.6;
                    const len = 3 + nd() * 8;
                    for (let i = 0; i < len; i++) {
                        const [px, py] = [a + Math.cos(g) * i, b + Math.sin(g) * i];
                        if (px > cx && px < cx + 44 && py > cy && py < cy + 48)
                            fg.set(px, py, hex('#e8f2fc'), 1);
                    }
                }
        // Curtains in the student's colour, and the sky beyond them.
        curtains(c, 'curtains', WX, WY, WW, WH, pal.primary);
        c.touch.push({ id: 'sky', kind: 'sky', x: WX + 20, y: WY, w: WW - 40, h: 60 });
        // On the sill: a mug, a cactus, a snow globe.
        paint(fg, box(82, 147, 9, 10), ramp(pal.accent), { sh: 2 });
        fg.rect(91, 149, 3, 1, ramp(pal.accent)[1]);
        fg.rect(93, 150, 1, 4, ramp(pal.accent)[1]);
        fg.rect(91, 154, 3, 1, ramp(pal.accent)[1]);
        paint(fg, blob([[118, 150], [118, 138], [122, 134], [126, 138], [126, 150]]), ramp('#5a9a58'), { sh: 2 });
        for (const [x, y] of [[120, 139], [123, 142], [121, 146], [124, 147]])
            fg.set(x, y, [240, 240, 210]);
        paint(fg, poly([[116, 149], [128, 149], [126, 157], [118, 157]]), ramp('#d9774a'), { sh: 2 });
        paint(fg, ell(150, 148, 7), ramp('#bcd8ea'), { sh: 3, hi: 2 });
        fg.rect(147, 148, 6, 4, hex('#4f8a5a'));
        paint(fg, box(144, 153, 13, 4), ramp('#5a3a30'), { sh: 1 });
        // Frost on the panes, the snow globe and the needles outside glint with the highs.
        const ice = [];
        for (const cx of [WX, WX + 50, WX + 97])
            for (const cy of [WY, WY + 54])
                ice.push([cx + 3, cy + 4], [cx + 38, cy + 9], [cx + 8, cy + 42], [cx + 34, cy + 44], [cx + 21, cy + 3]);
        ice.push([147, 144], [152, 149], [84, 148]);
        c.live.push((p, m) => {
            steam(p, 86, 144, m, time === 'night' ? 0.25 : 0.45);
            glints(p, m, ice, [220, 240, 255]);
        });
    });
    // --- between: skis, pictures; and a shelf, along past the fire ---
    for (const [a, b, col] of [[212, 236, pal.accent], [236, 212, pal.secondary]]) {
        paint(fg, limb([[a, 34], [b, 128]], [2.1, 2.1]), ramp(col), { sh: 1, hi: 1 });
        fg.rect((a + b) / 2 - 2, 84, 5, 6, INK);
    }
    hang(fg, 258, 40, 'kirkjufell', hex('#d9a94e'));
    hang(fg, 258, 78, 'titmouse', hex('#7d4d34'));
    moved(c, 330, () => {
        // Bookshelf, with records.
        const sh = ramp('#7d4d34');
        paint(fg, box(196, 146, 100, 70), sh, { sh: 3, hi: 1 });
        for (const y of [150, 183])
            fg.rect(200, y, 92, 29, hex('#3f2830'));
        const bk = rng(c.seed + 40);
        const cols = ['#b8433a', '#3f6f8a', '#d9a13f', '#5a8a5c', '#7a4f8f', '#d8cbb0', '#8a5a3c'];
        for (const y of [179, 212]) {
            for (let x = 201; x < 288;) {
                const w = 3 + Math.floor(bk() * 4);
                const h = 16 + Math.floor(bk() * 9);
                if (bk() > 0.1 && x + w < 291) {
                    const col = ramp(bk() > 0.2 ? cols[Math.floor(bk() * cols.length)] : pal.primary);
                    fg.rect(x, y - h, w, h, col[2]);
                    fg.rect(x, y - h, 1, h, col[3]);
                    fg.rect(x + w - 1, y - h, 1, h, col[1]);
                    fg.rect(x + 1, y - h + 3, Math.max(1, w - 2), 1, col[4]);
                }
                x += w;
            }
        }
        // A record player on top.
        paint(fg, box(204, 137, 34, 10), ramp('#8f4f36'), { sh: 2 });
        fg.rect(204, 143, 34, 1, hex('#e3ab3a'));
        paint(fg, poly([[204, 137], [208, 114], [240, 114], [238, 137]]), ramp('#5d3a34'), { sh: 2 });
        fg.rect(210, 117, 26, 17, hex('#7d5044'));
        c.live.push((p, m) => {
            paint(p, ell(219, 136, 12, 3), ramp('#3a3346'), { sh: 0, hi: 0 });
            const a = m.t * Math.PI * 0.5;
            p.set(219 + Math.cos(a) * 9, 136 + Math.sin(a) * 2, [200, 196, 220]);
            p.set(219 - Math.cos(a) * 9, 136 - Math.sin(a) * 2, [150, 146, 170]);
            p.rect(217, 136, 4, 1, pal.accent);
            p.line(234, 131, 226, 135, hex('#c9c2ce'));
            // It's playing this: a small warm light in its lid, with the middle of the song.
            glowAt(p, 224, 126, 30, 20, [255, 206, 140], 0.6 * m.mids);
        });
        plant(fg, 276, 147, 22, hex('#e0d3bd'), hex('#4f8f5a'), 4);
    });
    // --- the fireplace ---
    const lit = c.is('fire');
    moved(c, BY_FIRE, () => {
        c.touch.push({ id: 'fire', kind: 'flip', x: FX, y: FY, w: FW, h: FH });
        const st = ramp('#8b8390');
        const stone = rng(77);
        const chimney = (x, y) => (y < 122 ? x >= 338 && x < 422 : x >= 318 && x < 442);
        for (let y = T; y < 218; y++)
            for (let x = 318; x < 442; x++)
                if (chimney(x, y))
                    fg.set(x, y, mix(st[0], st[1], 0.4));
        for (let y = Math.floor(T / 13) * 13, row = 0; y < 218; y += 13, row++) {
            for (let x = 316 - (row % 2) * 9; x < 444;) {
                const w = 13 + Math.floor(stone() * 11);
                const s0 = blob([[x + 1, y + 3], [x + 4, y + 1], [x + w - 3, y + 1], [x + w - 1, y + 4], [x + w - 1, y + 9], [x + w - 4, y + 12], [x + 4, y + 12], [x + 1, y + 9]], 3).and((a, b) => chimney(a, b));
                const tone = stone();
                paint(fg, s0, ramp(mix(hex('#8b8390'), tone > 0.66 ? hex('#a08a80') : tone > 0.33 ? hex('#74748c') : hex('#96909c'), 0.8)), { sh: 3, hi: 1 });
                x += w;
            }
        }
        paint(fg, box(310, 112, 140, 11), ramp('#7d4d34'), { sh: 4, hi: 2 });
        // The mouth, black with soot.
        const mouth = poly([[FX, FY + FH], [FX, FY + 14], [FX + 10, FY + 3], [FX + 24, FY], [FX + FW - 24, FY], [FX + FW - 10, FY + 3], [FX + FW, FY + 14], [FX + FW, FY + FH]]);
        flat(fg, mouth, hex('#1c141c'));
        for (let q = 0; q <= 14; q++) {
            const a = Math.PI + (q / 14) * Math.PI;
            paint(fg, ell(Math.round(FX + FW / 2 + Math.cos(a) * (FW / 2 + 4)), Math.round(FY + 16 + Math.sin(a) * 20), 4), ramp(q % 2 ? '#9a919e' : '#7e7788'), { sh: 2 });
        }
        paint(fg, box(306, 214, 148, 9), ramp('#77707f'), { sh: 3, hi: 2 });
        // On the mantel: a clock, candles, a photo, pine branches.
        paint(fg, blob([[370, 112], [368, 98], [380, 88], [392, 98], [390, 112]]), ramp('#8f5a3c'), { sh: 3 });
        flat(fg, ell(380, 101, 7), [248, 242, 226]);
        fg.line(380, 101, 380, 96, INK);
        fg.line(380, 101, 383, 103, INK);
        for (const [x, h] of [[322, 14], [331, 9], [430, 12]]) {
            paint(fg, box(x, 112 - h, 5, h), ramp('#efe3cc'), { sh: 1 });
            fg.rect(x - 1, 111, 7, 1, hex('#e3ab3a'));
        }
        paint(fg, box(402, 96, 17, 16), ramp('#d9a94e'), { sh: 1 });
        fg.rect(405, 99, 11, 10, pal.accent);
        for (let x = 312; x < 450; x += 4)
            if ((x < 366 || x > 394)) {
                fg.line(x, 113, x + 3, 117 + (x % 3), hex('#3f7a55'));
                fg.line(x + 2, 113, x - 1, 118 + (x % 2), hex('#2f5f4a'));
                if (x % 5 === 0)
                    fg.rect(x, 117, 2, 2, hex('#d8344e'));
            }
        if (new Date().getMonth() === 11)
            for (const [x, col] of [[326, pal.primary], [350, pal.secondary], [408, pal.accent]]) {
                const s = ramp(col);
                paint(fg, poly([[x, 122], [x + 10, 122], [x + 10, 134], [x + 16, 138], [x + 14, 143], [x + 2, 142]]), s, { sh: 2 });
                paint(fg, box(x - 1, 120, 12, 5), ramp('#f4efe6'), { sh: 1 });
            }
        c.live.push((p, m) => {
            if (lit)
                fire(p, m, k.fire);
            else
                embers(p, m);
            // Candles.
            if (k.lamp)
                for (const [x, y] of [[324, 95], [333, 100], [432, 97]])
                    flame(p, x, y, m.clock + x, 4 + Math.round(2 * m.mids));
            // Brass and glass along the mantel.
            glowAt(p, 380, 102, 46, 26, [255, 200, 130], (k.lamp ? 0.4 : 0.3) * m.mids);
            glints(p, m, [[376, 97], [385, 104], [404, 98], [417, 109], [323, 111], [332, 111], [432, 111], [326, 203], [337, 207]], [255, 226, 170]);
        });
    });
    // --- floor and furniture ---
    boards(c, 214, 140, hex('#8f5636'), 15);
    fg.rect(L, 212, 306 + BY_FIRE - L, 4, ramp('#7d4d34')[1]);
    fg.rect(454 + BY_FIRE, 212, Math.max(0, R - 454 - BY_FIRE), 4, ramp('#7d4d34')[1]);
    // A woven rug, in the student's colours.
    const rug = ell(240, 279, 118, 17);
    const bands = [pal.primary, pal.accent, pal.secondary, pal.primary, hex('#efe3cc'), pal.primary];
    for (let y = 262; y <= 296; y++)
        for (let x = 120; x <= 360; x++)
            if (rug.has(x, y)) {
                const d = Math.sqrt(((x - 240) / 118) ** 2 + ((y - 279) / 17) ** 2);
                const b = Math.min(5, Math.floor(d * 6));
                fg.set(x, y, mix(bands[5 - b], INK, (x + y) % 3 === 0 ? 0.18 : 0.06));
            }
    for (let a = 0; a < 90; a++) {
        const g = (a / 90) * Math.PI * 2;
        fg.set(240 + Math.cos(g) * 120, 279 + Math.sin(g) * 18, hex('#efe3cc'));
    }
    moved(c, BY_WINDOW, () => {
        // The armchair, with a checked blanket.
        const ac = ramp('#5f7f5c');
        paint(fg, blob([[30, 262], [28, 206], [40, 186], [84, 186], [96, 206], [94, 262]]), ac, { sh: 6, hi: 2 });
        for (const x of [46, 62, 78])
            for (const y of [200, 214])
                fg.rect(x, y, 2, 2, ac[0]);
        paint(fg, blob([[36, 246], [36, 232], [90, 232], [90, 246], [88, 254], [38, 254]]), ac, { sh: 4, hi: 2 });
        for (const x of [16, 88])
            paint(fg, blob([[x, 270], [x, 226], [x + 6, 218], [x + 16, 218], [x + 22, 226], [x + 22, 270]]), ac, { sh: 4, hi: 2 });
        for (const x of [22, 98])
            fg.rect(x, 270, 7, 6, INK);
        const bl = poly([[62, 184], [92, 186], [98, 224], [94, 244], [68, 246], [64, 214]]);
        const b1 = ramp('#c8483f');
        paint(fg, bl, b1, { sh: 3, hi: 1 });
        for (let y = 184; y < 247; y++)
            for (let x = 62; x < 99; x++)
                if (bl.has(x, y) && bl.has(x + 1, y) && bl.has(x - 1, y)) {
                    if (x % 8 < 2)
                        fg.set(x, y, hex('#e9d9b8'), 0.55);
                    if (y % 8 < 2)
                        fg.set(x, y, hex('#2f2a45'), 0.55);
                }
        for (let x = 69; x < 95; x += 3)
            fg.rect(x, 246, 1, 4, hex('#e9d9b8'));
        // Side table: a lamp, a book left open.
        paint(fg, box(118, 226, 40, 5), ramp('#a9683a'), { sh: 1 });
        for (const x of [121, 151])
            paint(fg, box(x, 231, 4, 30), ramp('#7d4d34'), { sh: 1 });
        paint(fg, limb([[130, 226], [130, 208]], [2.5, 1.5]), ramp(pal.secondary), { sh: 1 });
        paint(fg, poly([[121, 208], [139, 208], [135, 192], [125, 192]]), ramp('#e9cf9a'), { sh: 3 });
        paint(fg, poly([[140, 225], [147, 222], [155, 225], [155, 227], [140, 227]]), ramp('#f4efe6'), { sh: 1, hi: 0 });
        c.touch.push({ id: 'table-lamp', kind: 'flip', x: 118, y: 190, w: 24, h: 36 });
        if (c.is('table-lamp', k.lamp > 0)) {
            c.lights.push({ x: 130, y: 205, rx: 110, ry: 84, col: [255, 190, 104], a: 1.1 });
            c.emit.push((p) => flat(p, poly([[122, 207], [138, 207], [134, 193], [126, 193]]), hex('#ffe9ae')));
            c.live.push((p, m) => glowAt(p, 130, 202, 34, 30, [255, 190, 110], 0.26 + 0.34 * m.mids));
        }
    });
    moved(c, BY_FIRE, () => {
        // A kettle on the hearth, boots drying, pokers on a stand.
        paint(fg, blob([[322, 214], [320, 206], [325, 200], [335, 200], [340, 206], [338, 214]]), ramp('#4f6f8a'), { sh: 2, hi: 2 });
        fg.line(323, 201, 330, 194, INK);
        fg.line(330, 194, 337, 201, INK);
        fg.line(340, 206, 345, 202, hex('#4f6f8a'));
        for (const x of [426, 436])
            paint(fg, blob([[x, 222], [x, 208], [x + 6, 208], [x + 7, 216], [x + 11, 219], [x + 11, 222]]), ramp(pal.secondary), { sh: 2 });
    });
    // Herbs and a string of onions hung from the beam.
    for (const [x, col] of [[160, '#6f9a55'], [172, '#8a6aa0'], [184, '#7fa35f']]) {
        fg.line(x, 13, x, 20, INK);
        for (let q = -3; q <= 3; q++)
            fg.line(x, 20, x + q * 1.4, 33 - Math.abs(q), hex(col));
    }
    for (let q = 0; q < 5; q++)
        paint(fg, ell(476 + (q % 2) * 3, 20 + q * 6, 3), ramp('#d9a35a'), { sh: 1, hi: 1 });
    moved(c, BY_FIRE, () => {
        // Log basket.
        paint(fg, box(452, 194, 26, 28), ramp('#a9793f'), { sh: 4 });
        for (let y = 198; y < 220; y += 4)
            for (let x = 454; x < 477; x += 4)
                fg.rect(x + ((y >> 2) & 1) * 2, y, 2, 2, ramp('#a9793f')[1]);
        for (const [x, y] of [[457, 192], [466, 189], [474, 193], [462, 184]]) {
            paint(fg, ell(x, y, 5), ramp('#8f5a3c'), { sh: 1 });
            flat(fg, ell(x, y, 3), hex('#e0b684'));
            fg.set(x, y, hex('#a9683a'));
        }
    });
    // --- light ---
    c.lights.push({ x: 116 + BY_WINDOW, y: 140, rx: 200, ry: 170, col: k.win, a: k.winA });
    const fx = FX + FW / 2 + BY_FIRE;
    c.lights.push({ x: fx, y: FY + 50, rx: 210, ry: 130, col: [255, 138, 50], a: 1.5 * k.fire * (lit ? 1 : 0.15) });
    c.lights.push({ x: fx, y: 262, rx: 150, ry: 44, col: [255, 150, 60], a: 0.9 * k.fire * (lit ? 1 : 0.1) });
    if (dark)
        c.lights.push({ x: fx, y: 96, rx: 100, ry: 46, col: [255, 190, 110], a: 0.7 });
    if (time === 'day' || time === 'dusk' || time === 'dawn')
        moved(c, BY_WINDOW, () => {
            // Sun through the panes, onto the floor.
            const light = sunbeam(c, () => ({ x: WX + 1, w: WW - 2, y: WY + 4, foot: [WX - 4 + leaning(c, 102), WX + WW + 4 + leaning(c, 102)], end: 292, fade: 0.45 }), k.win, { curtain: 'curtains' });
            c.live.push((p, m) => {
                light(p, time === 'day' ? 0.3 : 0.24);
                motes(p, 110, 90, 170, 170, 26, m.clock, [255, 246, 214], 0.6 + 0.3 * m.highs, 4);
                if (m.highs > 0.05)
                    motes(p, 90, 80, 200, 190, 44, m.clock * 0.8 + 40, [255, 252, 236], Math.min(1, 1.3 * m.highs), 5);
            });
        });
    // A lantern on a hook, by the beam.
    const lx = 306;
    const lantern = c.is('lantern', k.lamp > 0);
    c.touch.push({ id: 'lantern', kind: 'flip', x: lx - 9, y: 46, w: 18, h: 26 });
    if (lantern)
        c.lights.push({ x: lx, y: 66, rx: 80, ry: 70, col: [255, 190, 100], a: 0.7 });
    c.live.push((p, m) => {
        const s = Math.round((m.on ? swing(m.t, 2) : Math.sin(m.clock)) * (1 + 5 * m.bass));
        p.line(lx, 30, lx + s, 52, INK);
        paint(p, box(lx - 6 + s, 54, 13, 16), ramp(mix(hex('#4c4058'), k.amb, 0.2)), { sh: 1 });
        p.rect(lx - 4 + s, 56, 9, 12, lantern ? hex('#ffd98a') : hex('#8fa0b4'));
        paint(p, poly([[lx - 7 + s, 55], [lx + s, 49], [lx + 7 + s, 55]]), ramp('#4c4058'), { sh: 1 });
        if (lantern) {
            flame(p, lx + s, 66, m.clock, 5);
            glowAt(p, lx + s, 62, 38, 34, [255, 190, 100], 0.36 + 0.34 * m.mids);
        }
    });
    // --- the dog, by the fire ---
    dog(c, 'cabin-dog', 412 + BY_FIRE, 250, hex('#c98a4a'), pal.accent);
    // --- further left: the kitchen, under a little window with a feeder outside it ---
    const tint = (v) => v.map((q, i) => (q * k.fig[i]) / 255);
    window_(c, -206, 58, 58, 60, hex('#7d4d34'));
    for (let x = 0; x < 58; x++)
        fg.rect(-206 + x, 116 - Math.round(1.4 + 1.2 * Math.sin(x * 0.3) + (x < 8 ? (8 - x) * 0.5 : 0)), 1, 4, hex('#eef4fc'));
    for (const [x, h] of [[-203, 7], [-197, 11], [-190, 6], [-171, 5], [-164, 9], [-157, 12], [-152, 6]])
        for (let j = 0; j < h; j++)
            fg.rect(x, 58 + j, j < h / 2 ? 2 : 1, 1, hex('#dceaf8'));
    c.lights.push({ x: -177, y: 110, rx: 100, ry: 90, col: k.win, a: k.winA * 0.6 });
    const oak = ramp('#8f5636');
    shadow(fg, -166, 226, 62, 0.26);
    paint(fg, box(-228, 172, 124, 54), oak, { sh: 4, hi: 1 });
    for (const x of [-222, -182, -142]) {
        paint(fg, box(x, 180, 34, 40), ramp('#a9683a'), { sh: 1, hi: 1 });
        fg.rect(x + (x < -200 ? 28 : 4), 197, 2, 6, INK);
    }
    paint(fg, box(-232, 166, 132, 8), ramp('#c08a54'), { sh: 2, hi: 2 });
    // A basin and its pump, bread on a board, jars.
    paint(fg, poly([[-200, 153], [-154, 153], [-160, 167], [-194, 167]]), ramp('#e8ecf0'), { sh: 3, hi: 1 });
    fg.rect(-200, 153, 47, 2, ramp(pal.primary)[2]);
    paint(fg, limb([[-207, 166], [-207, 138], [-198, 132], [-190, 136], [-189, 142]], [2, 2, 2, 2, 1.6]), ramp('#5a5468'), { sh: 1, hi: 1 });
    fg.line(-207, 138, -218, 146, INK);
    c.live.push((p, m) => {
        const a = mod(m.clock * 0.7, 1);
        p.rect(-190, 143 + a * a * 12, 2, 2, [210, 236, 252], 0.9);
    });
    paint(fg, box(-148, 163, 26, 3), ramp('#7d4d34'), { sh: 1, hi: 0 });
    paint(fg, blob([[-146, 163], [-146, 155], [-140, 151], [-130, 151], [-124, 155], [-124, 163]]), ramp('#c98a4a'), { sh: 3, hi: 1 });
    for (const x of [-141, -136, -131])
        fg.line(x, 152, x + 3, 157, hex('#f0d0a0'));
    for (const [x, col] of [[-117, '#a8343c'], [-108, '#d9a13f']]) {
        paint(fg, box(x - 4, 152, 9, 14), ramp(col), { sh: 2, hi: 1 });
        paint(fg, box(x - 4, 149, 9, 4), ramp('#c9c2ce'), { sh: 1, hi: 0 });
    }
    // Copper pans on a rail, that ring when they're touched.
    paint(fg, box(-138, 76, 50, 4), ramp('#5a4a44'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'pans', kind: 'poke', x: -140, y: 74, w: 54, h: 48 });
    c.live.push((p, m) => {
        const s = m.since('pans');
        for (const [q, r] of [8, 6, 5].entries()) {
            const x = -128 + q * 16;
            const a = (s < 3 ? Math.sin(s * 11 - q * 0.9) * 0.5 * (1 - s / 3) : 0) + (m.on ? swing(m.t + q) * 0.12 * m.mids : 0);
            const [ex, ey] = [x + Math.sin(a) * (17 + r), 79 + Math.cos(a) * (17 + r)];
            paint(p, limb([[x, 79], [x + Math.sin(a) * 18, 79 + Math.cos(a) * 18]], [1.2, 1.2]), ramp(tint(hex('#5a4a44'))), { sh: 0, hi: 0 });
            paint(p, ell(Math.round(ex), Math.round(ey), r), ramp(tint(hex('#d87a4a'))), { sh: 3, hi: 2 });
            p.rect(ex - r * 0.4, ey - r * 0.5, 2, 2, [255, 226, 190], 0.8);
            glowAt(p, ex, ey, r + 7, r + 7, [255, 170, 110], 0.5 * m.mids);
        }
    });
    // --- further right: snowshoes, and the door: touch it and the weather gets in ---
    for (const s of [-1, 1]) {
        const x = 554 + s * 9;
        paint(fg, blob([[x - 6, 72], [x, 60], [x + 6, 72], [x + 5, 92], [x + 1, 108], [x - 1, 108], [x - 5, 92]]), ramp('#a9793f'), { sh: 1, hi: 1 });
        const web = blob([[x - 4, 73], [x, 64], [x + 4, 73], [x + 3, 91], [x, 98], [x - 3, 91]]);
        for (let y = 62; y < 100; y++)
            for (let i = -6; i < 7; i++)
                if (web.has(x + i, y))
                    fg.set(x + i, y, mod(i + y, 4) === 0 || mod(i - y, 4) === 0 ? hex('#e8d8b4') : wood[0]);
        fg.rect(x - 4, 82, 9, 2, pal.accent);
    }
    const jamb = ramp('#6e4330');
    const leaf = ramp('#9a5c3a');
    paint(fg, box(646, 84, 62, 134), jamb, { sh: 2, hi: 1 });
    paint(fg, box(652, 90, 50, 128), leaf, { sh: 2, hi: 1 });
    for (const x of [662, 672, 682, 692])
        fg.rect(x, 91, 1, 126, leaf[0]);
    for (const y of [100, 196])
        paint(fg, box(652, y, 50, 7), jamb, { sh: 1, hi: 1 });
    paint(fg, box(664, 112, 26, 26), jamb, { sh: 1, hi: 1 });
    for (const [x, y] of [[667, 115], [678, 115], [667, 126], [678, 126]])
        c.emit.push((p) => p.rect(x, y, 9, 9, mix(hex(k.sky[k.sky.length - 1]), hex(k.snow), 0.4)));
    fg.rect(656, 160, 3, 10, INK);
    // A wreath of fir, and a mat to stamp on.
    for (let q = 0; q < 40; q++) {
        const a = q * 0.157;
        fg.line(677 + Math.cos(a) * 9, 156 + Math.sin(a) * 9, 677 + Math.cos(a + 0.4) * 13, 156 + Math.sin(a + 0.4) * 13, hex(q % 2 ? '#3f7a55' : '#2f5f4a'));
        if (q % 8 === 0)
            fg.rect(676 + Math.cos(a) * 11, 155 + Math.sin(a) * 11, 3, 3, hex('#d8344e'));
    }
    paint(fg, poly([[646, 222], [708, 222], [714, 232], [640, 232]]), ramp('#8a7a5a'), { sh: 1, hi: 1 });
    for (let x = 648; x < 708; x += 4)
        fg.rect(x, 225, 2, 4, hex('#6a5a44'));
    c.touch.push({ id: 'door', kind: 'poke', x: 646, y: 84, w: 62, h: 134 });
    c.live.push((p, m) => {
        const s = m.since('door');
        if (s > 3.6)
            return;
        const open = Math.min(1, s / 0.3, (3.6 - s) / 0.4);
        const wide = Math.round(46 * open);
        // It swings in on the right; outside there's snow, and trees.
        for (let y = 91; y < 217; y++) {
            const v = (y - 91) / 126;
            const col = v < 0.62 ? mix(hex(k.sky[0]), hex(k.sky[k.sky.length - 1]), v / 0.62) : hex(k.snow);
            p.rect(653, y, wide, 1, col);
        }
        for (const [x, h] of [[664, 52], [686, 70]])
            for (let j = 0; j < h; j++) {
                const w = (j / h) * h * 0.24 * (0.7 + 0.3 * mod(j / 9, 1));
                const a = Math.max(653, x - w);
                p.rect(a, 172 - h + j, Math.max(0, Math.min(653 + wide, x + w) - a), 1, mod(j, 9) < 2 ? hex(k.snow) : hex(k.pine));
            }
        paint(p, poly([[653 + wide, 91], [702, 91], [702, 217], [653 + wide, 217 + 7 * open]]), ramp(tint(hex('#7a4630'))), { sh: 2, hi: 1 });
        for (let q = 0; q < 60; q++) {
            const a = mod(s * (0.7 + (q % 5) * 0.12) + q * 0.173, 1);
            if (s - a < 0.1 || s - a > 3)
                continue;
            p.rect(690 - a * (70 + (q % 7) * 14), 110 + ((q * 37) % 90) + a * a * 50 + Math.sin(a * 9 + q) * 5, q % 4 ? 1 : 2, q % 4 ? 1 : 2, [250, 252, 255], 1 - a * a);
        }
    });
    // Close to us: a stack of logs, and the back of a rocking chair.
    // (Only where there's room to look around: in a small picture they'd be in the way.)
    if (!c.reach)
        return;
    const el = c.edge.l;
    for (const [x, y, q] of [[8, 8, 13], [34, 9, 12], [58, 7, 10], [20, 29, 12], [45, 27, 11], [31, 47, 10]]) {
        paint(c.close, ell(el + x, B - y, q), ramp('#8f5a3c'), { sh: 4, hi: 1 });
        paint(c.close, ell(el + x - 1, B - y - 1, q - 3), ramp('#d8ac78'), { sh: 1, hi: 0, line: false });
        paint(c.close, ell(el + x - 1, B - y - 1, q - 7), ramp('#b98450'), { sh: 0, hi: 0, line: false });
    }
    const rc = c.edge.r - 38;
    const rk = ramp('#a9683a');
    for (const x of [-16, -8, 0, 8, 16])
        paint(c.close, limb([[rc + x, B + 6], [rc + x * 1.1, B - 54]], [1.5, 1.3]), rk, { sh: 1, hi: 0 });
    for (const x of [-26, 26])
        paint(c.close, limb([[rc + x * 0.9, B + 6], [rc + x, B - 66]], [2.6, 2.6]), rk, { sh: 2, hi: 1 });
    paint(c.close, blob([[rc - 28, B - 50], [rc - 26, B - 64], [rc, B - 70], [rc + 26, B - 64], [rc + 28, B - 50], [rc, B - 54]]), rk, { sh: 3, hi: 2 });
}
function flame(p, x, y, clock, h) {
    const w = Math.sin(clock * 9) * 0.8;
    p.rect(x - 1, y - h + 2, 3, h - 1, [255, 160, 60]);
    p.rect(x + w, y - h, 1, h, [255, 236, 150]);
    glowAt(p, x, y - 2, 13, 12, [255, 180, 90], 0.55);
}
/** The fire put out: a glow in the ash, and a thread of smoke. */
function embers(p, m) {
    const bx = FX + FW / 2;
    const by = FY + FH - 6;
    const lg = ramp('#3f2a28');
    paint(p, limb([[bx - 24, by], [bx + 22, by - 4]], [4.5, 4.5]), lg, { sh: 2 });
    paint(p, limb([[bx - 20, by - 5], [bx + 25, by]], [4.5, 4.5]), lg, { sh: 2 });
    for (let q = 0; q < 12; q++)
        p.set(bx - 22 + ((q * 17) % 44), by - 2 + (q % 4), [200, 80, 40], 0.4 + 0.4 * Math.sin(m.clock * 1.5 + q));
    steam(p, bx, by - 8, m, 0.25);
}
/** The fire: heat rising through a small grid. Its body is the bass's, taller the more there is; its sparks are the highs'. */
function fire(p, m, size) {
    const bx = FX + FW / 2;
    const by = FY + FH - 6;
    // Logs and embers.
    const lg = ramp('#6a3b2c');
    paint(p, limb([[bx - 24, by], [bx + 22, by - 4]], [4.5, 4.5]), lg, { sh: 2 });
    paint(p, limb([[bx - 20, by - 5], [bx + 25, by]], [4.5, 4.5]), lg, { sh: 2 });
    const heat = size * (0.55 + (m.on ? 0.12 * m.energy + 0.42 * m.bass + 0.16 * m.pulse * m.bass : 0.15));
    const step = Math.floor(m.clock * 12);
    const cols = [[150, 34, 30], [226, 74, 30], [255, 140, 40], [255, 206, 84], [255, 246, 190]];
    for (let i = -27; i <= 27; i++) {
        const lick = 0.55 + 0.25 * Math.sin(i * 0.42 + m.clock * 5) + 0.2 * Math.sin(i * 0.95 - m.clock * 8.3) + 0.14 * Math.sin(i * 2.1 + step);
        const h = Math.max(0, 56 * heat * lick * Math.cos((i / 27) * 1.35));
        for (let j = 0; j < h; j++) {
            const q = 1 - j / h;
            const c = q * 1.15 * Math.cos((i / 27) * 1.1) + 0.12 * Math.sin(i * 0.8 + j * 0.3 - m.clock * 9);
            const lvl = Math.max(0, Math.min(4, Math.floor(c * 5 + (bayer(bx + i, j + step) - 0.5) * 0.8)));
            if (FY + 3 < by - 4 - j)
                p.set(bx + i, by - 4 - j, cols[lvl]);
        }
    }
    for (let q = 0; q < 14; q++)
        p.set(bx - 24 + ((q * 17) % 48), by - 3 + (q % 5), (q + step) % 3 ? [255, 120, 40] : [255, 220, 120]);
    // (They fade in and out, as many as the highs are strong.)
    for (let q = 0; q < 34; q++) {
        const a = mod(m.clock * (0.5 + (q % 5) * 0.07) + q * 0.37, 1);
        const v = Math.min(1, Math.max(0, 3 + 32 * m.highs - q));
        if (v)
            p.rect(bx - 22 + ((q * 13) % 45) + Math.sin(a * 7 + q) * 5, by - 14 - a * 48, q % 4 ? 1 : 2, 1, a < 0.4 ? [255, 236, 170] : [255, 180, 90], v * (1 - a));
    }
    glowAt(p, bx, by - 14, 98, 66, [255, 120, 40], 0.42 * heat + 0.08 + 0.05 * m.pulse);
    // And its light comes and goes on the boards before it.
    glowAt(p, bx, by + 18, 110, 22, [255, 140, 60], 0.12 + 0.4 * m.bass);
}
