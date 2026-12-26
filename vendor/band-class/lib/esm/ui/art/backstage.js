/**
 * Band Class art — behind the walls of the ball machine's hall. They're
 * folding panels, with the six simple machines on them; and once in a while
 * they fold open, and it turns out that the machine goes on back there, all
 * through the building: little rooms, one after another, where little people
 * in overalls see to it that the blue balls keep coming. (After the old
 * picture of a wall of blue balls that never ends.)
 */
import { Px, hex, mix, sprite } from '../pixel';
import { dots, speck, tone } from './canvas';
import { INK, box, ell, glowAt, mod, paint, ramp } from './stage';
import { tones } from './land';
const { abs, atan2, cos, floor, hypot, max, min, round, sin, PI } = Math;
const FOLDS = 4;
const CLOTH = tones('#2f6f78', '#c8653c', '#d8a03a', '#4a5a8a', '#8a3a44', '#3f7a58', '#c8653c', '#2f6f78');
/** The panels, shut: on each, one of the machines that all others are made of. */
export function panels(p, w) {
    const wide = w.w / FOLDS;
    p.rect(w.x - 3, w.y - 3, w.w + 6, w.h + 6, hex('#4a4650'));
    for (let k = 0; k < FOLDS; k++) {
        const x = w.x + k * wide;
        const which = (w.x > 240 ? 4 : 0) + k;
        const r = ramp(CLOTH[which]);
        for (let j = 0; j < w.h; j++)
            for (let i = 0; i < wide; i++)
                p.set(x + i, w.y + j, i < 1 ? r[3] : i > wide - 2 ? r[0] : tone([r[1], mix(r[1], r[2], 0.6), r[2], mix(r[2], r[3], 0.5)], 0.5 + (speck(x + i, w.y + j, 431) - 0.5) * 0.14 - (i / wide) * 0.16, x + i, w.y + j));
        drawn(p, which, x + wide / 2, w.y + w.h / 2, hex('#f4ecd8'));
        p.rect(x + wide - 1, w.y + 16, 1, 4, hex('#d8c08a'));
        p.rect(x + wide - 1, w.y + w.h - 20, 1, 4, hex('#d8c08a'));
    }
}
/** Lever, wheel, pulley, slope, wedge, screw; and a ball at both ends. */
function drawn(p, k, x, y, c) {
    const ring = (cx, cy, r) => {
        for (let a = 0; a < 2 * PI; a += 0.6 / r)
            p.set(cx + cos(a) * r, cy + sin(a) * r, c);
    };
    const line = (a, b) => {
        p.line(x + a[0], y + a[1], x + b[0], y + b[1], c);
        p.line(x + a[0], y + a[1] + 1, x + b[0], y + b[1] + 1, c);
    };
    if (k === 0) {
        line([-14, 6], [14, -6]);
        line([0, 1], [-6, 14]);
        line([0, 1], [6, 14]);
        line([-6, 14], [6, 14]);
        ring(x - 11, y - 1, 4);
    }
    else if (k === 1) {
        for (const r of [13, 12, 3])
            ring(x, y, r);
        for (let a = 0; a < 6; a++)
            p.line(x + cos(a * PI / 3) * 3, y + sin(a * PI / 3) * 3, x + cos(a * PI / 3) * 12, y + sin(a * PI / 3) * 12, c);
    }
    else if (k === 2) {
        ring(x, y - 10, 7);
        ring(x, y - 10, 1.5);
        line([0, -26], [0, -17]);
        line([-7, -10], [-7, 18]);
        line([7, -10], [7, 6]);
        p.rect(x + 3, y + 7, 9, 8, c);
    }
    else if (k === 3 || k === 7) {
        const d = k === 3 ? 1 : -1;
        line([-14 * d, -8], [14 * d, 12]);
        line([-14 * d, 12], [14 * d, 12]);
        line([-14 * d, -8], [-14 * d, 12]);
        ring(x - 3 * d, y - 6, 5);
    }
    else if (k === 4) {
        line([-8, -16], [8, -16]);
        line([-8, -16], [0, 10]);
        line([8, -16], [0, 10]);
        for (const e of [-1, 1])
            line([e * 4, 14], [e * 13, 18]);
    }
    else if (k === 5) {
        line([0, -20], [0, 20]);
        for (let j = -16; j < 16; j += 6)
            line([-8, j], [8, j + 4]);
    }
    else {
        for (const [i, j] of [[-8, 8], [0, 8], [8, 8], [-4, 1], [4, 1], [0, -6]])
            ring(x + i, y + j, 3.6);
    }
}
// --- the rooms behind --------------------------------------------------------------------------
/** One room of them, and how many there are across. */
const [CW, CH, ACROSS] = [52, 42, 3];
/** Where the balls go: in at the top left, along, down at the far end, and back underneath. */
const LONG = 156 + 42 + 156;
function along(s) {
    if (s < 150)
        return [s, 31];
    if (s < 192)
        return [150, 31 + (s - 150)];
    return [150 - (s - 192), 73];
}
const WORKER = ['.cccc.', '.csss.', '..sss.', '.oooo.', 'soooos', '.oooo.', '.oooo.', '.o..o.', '.o..o.', '.k..k.'];
const HANDS_UP = ['.cccc.', 'scsss.', 's.ssss', '.oooos', '.oooo.', '.oooo.', '.oooo.', '.o..o.', '.o..o.', '.k..k.'];
function worker(p, x, y, up, k, flip = false) {
    dots(p, round(x) - 3, round(y) - 10, up ? HANDS_UP : WORKER, { c: hex(k % 2 ? '#e8b83a' : '#d8483f'), s: hex(['#e8b48c', '#8d5636', '#c98f68'][k % 3]), o: hex('#3f74c0'), k: INK }, flip);
}
const kept = [null, null];
/** What doesn't move back there. */
function cells(which) {
    const was = kept[which];
    if (was)
        return was;
    const p = new Px(CW * ACROSS, CH * 2);
    const WALLS = ['#f4ead2', '#d8e8e4', '#f6dcc4', '#e0dcf0', '#f8f0c8', '#dcecd4'];
    for (let n = 0; n < 6; n++) {
        const [x, y] = [(n % 3) * CW, floor(n / 3) * CH];
        const col = hex(WALLS[(n + which * 2) % 6]);
        for (let j = 0; j < CH; j++)
            for (let i = 0; i < CW; i++)
                p.set(x + i, y + j, mix(col, INK, (speck(i, j, 441) > 0.9 ? 0.05 : 0) + (j < 4 ? 0.16 : 0) + (i < 3 ? 0.1 : 0)));
        // Pipes, a lamp, and a line for the balls to go along.
        p.rect(x, y + 1, CW, 5, hex('#9ab4c8'));
        p.rect(x, y + 2, CW, 3, hex('#d8ecf4'));
        for (let i = 10; i < CW; i += 17)
            p.rect(x + i, y + 1, 2, 5, hex('#6a7c90'));
        // What they stand on, over the line; a ladder up to it; a dial, a box of switches, a way out for the steam.
        p.rect(x, y + 24, CW, 2, hex('#a8643c'));
        p.rect(x, y + 24, CW, 1, hex('#e0a868'));
        for (const i of [6, 45])
            p.rect(x + i, y + 26, 1, 8, hex('#8a6444'));
        const kind = (n + which) % 3;
        if (kind === 0) {
            paint(p, ell(x + 44, y + 13, 4), ramp('#e8e0d0'), { sh: 0, hi: 0 });
            p.line(x + 44, y + 13, x + 46, y + 11, hex('#d0342c'));
            p.rect(x + 43, y + 17, 2, 7, hex('#c8743c'));
        }
        else if (kind === 1) {
            p.rect(x + 43, y + 10, 7, 9, hex('#4a5668'));
            for (let i = 0; i < 6; i++)
                p.set(x + 44 + (i % 3) * 2, y + 12 + floor(i / 3) * 3, hex(['#ff5a4a', '#5ade7a', '#ffd84a'][(i + n) % 3]));
            p.rect(x + 46, y + 19, 1, 5, INK);
        }
        else {
            p.rect(x + 45, y + 6, 3, 18, hex('#c8743c'));
            p.rect(x + 45, y + 6, 1, 18, hex('#f0a868'));
            for (const j of [9, 17])
                p.rect(x + 44, y + j, 5, 2, hex('#8a4a28'));
        }
        p.rect(x, y + 34, CW, 2, hex('#5a6a80'));
        p.rect(x, y + 34, CW, 1, hex('#a0b4c8'));
        for (let i = 3; i < CW; i += 8)
            p.rect(x + i, y + 36, 2, 4, hex('#4a5668'));
        p.rect(x, y + CH - 2, CW, 2, hex('#6a5a50'));
        p.rect(x, y, 1, CH, hex('#4a4650'));
    }
    // Holes in the walls between, for them to go through; the shaft at the end.
    for (let n = 1; n < 3; n++)
        for (const j of [27, 69])
            p.rect(n * CW - 1, j, 3, 7, INK);
    p.rect(145, 26, 11, 52, hex('#c8d8e4'));
    p.rect(145, 26, 1, 52, hex('#5a6a80'));
    p.rect(155, 26, 1, 52, hex('#5a6a80'));
    return (kept[which] = p);
}
/** Behind wall `which`, opened by `u` (0..1), `s` seconds after it was found out. */
export function backstage(p, m, w, u, s, which) {
    const back = cells(which);
    const mid = w.x + w.w / 2;
    const half = (w.w / 2 - 9) * u;
    const shows = (x) => abs(x - mid) < half;
    const [x0, x1] = [Math.ceil(mid - half), floor(mid + half)];
    // What's there.
    for (let y = 0; y < back.h; y++)
        for (let x = x0; x <= x1; x++) {
            const i = (y * back.w + x - w.x) * 4;
            p.set(x, w.y + y, [back.data[i], back.data[i + 1], back.data[i + 2]]);
        }
    const at = (n) => [w.x + (n % 3) * CW, w.y + floor(n / 3) * CH];
    const clip = (x, half) => shows(x - half) && shows(x + half);
    const c = m.clock;
    const busy = [
        // Turning a wheel; hammering; carrying a crate; running in a wheel; painting them blue; asleep.
        (x, y) => {
            const a = c * 3;
            gear(p, x + 14, y + 19, 8, a, hex('#e8a03a'));
            gear(p, x + 27, y + 25, 5, -a * 1.6, hex('#8a9ab0'));
            worker(p, x + 40, y + 33, sin(a) > 0, 0);
        },
        (x, y) => {
            const f = mod(c * 1.6, 1);
            worker(p, x + 17, y + 33, f < 0.6, 1);
            const a = f < 0.6 ? -1.9 : -1.9 + (f - 0.6) * 5;
            p.line(x + 21, y + 26, x + 21 + cos(a) * 7, y + 26 + sin(a) * 7, hex('#8a6444'));
            p.rect(x + 20 + cos(a) * 7, y + 24 + sin(a) * 7, 4, 3, hex('#5a6478'));
            p.rect(x + 27, y + 27, 8, 7, hex('#8a94a4'));
            if (f > 0.9 || f < 0.12)
                for (let q = 0; q < 5; q++)
                    p.set(x + 28 + q * 2, y + 25 - (q % 3) * 2, [255, 230, 120]);
        },
        (x, y) => {
            const go = 14 + 12 * sin(c * 0.8);
            for (const e of [0, 1])
                worker(p, x + go - 6 + e * 14, y + 33, false, e + 1, e === 0);
            p.rect(x + go - 3, y + 24, 8, 6, hex('#b87a44'));
            p.rect(x + go - 3, y + 24, 8, 1, hex('#e0a868'));
        },
        (x, y) => {
            for (let a = 0; a < 2 * PI; a += 0.08)
                p.set(x + 22 + cos(a) * 12, y + 21 + sin(a) * 12, hex('#5a6478'));
            for (let k = 0; k < 6; k++)
                p.line(x + 22, y + 21, x + 22 + cos(k * PI / 3 - c * 4) * 12, y + 21 + sin(k * PI / 3 - c * 4) * 12, hex('#a0b0c4'));
            worker(p, x + 22, y + 32, mod(c * 5, 2) < 1, 4, true);
        },
        (x, y) => {
            p.rect(x + 8, y + 26, 9, 8, hex('#c8ccd4'));
            p.rect(x + 9, y + 26, 7, 2, hex('#2f62f0'));
            const d = mod(c * 0.9, 1);
            worker(p, x + 23, y + 33, d > 0.5, 5);
            p.line(x + 19, y + 28, x + 13 + d * 3, y + 24 - 4 * sin(d * PI), hex('#8a6444'));
            p.rect(x + 12 + d * 3, y + 23 - 4 * sin(d * PI), 3, 2, hex('#2f62f0'));
        },
        (x, y) => {
            p.rect(x + 12, y + 29, 18, 4, hex('#a8643c'));
            p.rect(x + 12, y + 28, 12, 2, hex('#3f74c0'));
            p.rect(x + 25, y + 26, 4, 3, hex('#e8b48c'));
            p.rect(x + 27, y + 25, 3, 3, hex('#e8b83a'));
            for (const e of [0, 0.5]) {
                const f = mod(c * 0.4 + e, 1);
                p.text(x + 27 + f * 6, y + 20 - f * 10, 'Z', hex('#4a5a8a'), 1 - f);
            }
        },
    ];
    for (let n = 0; n < 6; n++) {
        const [x, y] = at(n);
        if (clip(x + CW / 2, CW / 2 - 16))
            busy[(n + which * 4) % 6](x, y - 9);
    }
    // Small ones, blown along the glass pipes.
    for (const row of [0, 1])
        for (let k = 0; k < 9; k++) {
            const x = w.x + mod((row ? 1 : -1) * c * 46 + k * 17.4, 156);
            if (shows(x + 2) && shows(x))
                p.rect(x, w.y + row * CH + 2, 3, 3, hex(k % 3 ? '#2f62f0' : '#6a94ff'));
        }
    // And the balls go on, the same way round as they do out there.
    for (let k = 0; k < 17; k++) {
        const [x, y] = along(mod(k * (LONG / 17) + c * 22, LONG));
        if (!shows(w.x + x))
            continue;
        sprite(p, w.x + x, w.y + y, [4, 4, 4], (q, a, b) => paint(q, ell(a, b, 3), ramp('#2f62f0'), { sh: 1, hi: 1, line: false }), (i) => shows(i));
    }
    // The panels, folded up at either side.
    for (const e of [-1, 1]) {
        const edge = mid + e * half;
        const room = w.w / 2 - half;
        for (let k = 0; k < 2; k++)
            for (let i = 0; i < room / 2; i++) {
                const v = i / (room / 2);
                const col = CLOTH[(w.x > 240 ? 4 : 0) + (e < 0 ? 1 - k : 2 + k)];
                p.rect(round(edge + e * (k * (room / 2) + i)), w.y, 1, w.h, mix(mix(col, INK, 0.1 + 0.4 * u * (k % 2 ? v : 1 - v)), [255, 255, 255], i < 1 ? 0.2 : 0));
            }
    }
    glowAt(p, mid, w.y + w.h / 2, w.w * 0.62, w.h * 0.9, [255, 240, 200], 0.22 * u * max(0, 1 - s / 3) + 0.06 * u);
    void min;
}
function gear(p, x, y, r, a, col) {
    const s = ramp(col);
    for (let j = -r - 2; j <= r + 2; j++)
        for (let i = -r - 2; i <= r + 2; i++) {
            const d = hypot(i, j);
            if (d < r || (d < r + 2 && mod(((atan2(j, i) - a) / (2 * PI)) * 9, 1) < 0.5))
                p.set(x + i, y + j, d < 1.6 ? s[0] : d > r - 1 ? s[1] : i + j < 0 ? s[3] : s[2]);
        }
}
void box;
