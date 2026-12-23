"use strict";
/**
 * Band Camp — the lie of the land, in art pixels: where one can walk, and
 * the spots people gather at. The picture (ui/art/camp.ts) is painted to
 * match it.
 *
 * The lake is along the back; the shore runs the width of the camp, with a
 * jetty out over the water.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.spotById = exports.SPOTS = exports.SPEAKERS = exports.STAGE = exports.TABLE = exports.FIRE = exports.JETTY = exports.EDGE = exports.NEAR = exports.SHORE = exports.CAMP_H = exports.CAMP_W = void 0;
exports.walkable = walkable;
exports.spotAt = spotAt;
exports.nearestStanding = nearestStanding;
exports.wayBetween = wayBetween;
exports.wayLength = wayLength;
exports.alongWay = alongWay;
exports.CAMP_W = 1280;
exports.CAMP_H = 300;
/** Where the ground begins and ends, down the picture (the feet of whoever stands there). */
exports.SHORE = 200;
exports.NEAR = 290;
exports.EDGE = 26;
/** The jetty's deck. */
exports.JETTY = { x: 548, y: 150, w: 44 };
exports.FIRE = [330, 244];
exports.TABLE = { x: 770, y: 246, rx: 40, ry: 9 };
exports.STAGE = { x: 940, y: 206, w: 170, h: 24 };
/** The two speakers on it, left and right: where the camp's music comes from. */
exports.SPEAKERS = [{ x: exports.STAGE.x + 23, y: exports.STAGE.y }, { x: exports.STAGE.x + exports.STAGE.w - 23, y: exports.STAGE.y }];
/** Things one walks round. */
const BLOCKS = [
    { x: exports.FIRE[0], y: exports.FIRE[1], rx: 26, ry: 11 },
    { x: exports.TABLE.x, y: exports.TABLE.y, rx: exports.TABLE.rx, ry: exports.TABLE.ry },
];
function walkable(x, y) {
    const onLand = x >= exports.EDGE && x <= exports.CAMP_W - exports.EDGE && y >= exports.SHORE && y <= exports.NEAR;
    const onJetty = x >= exports.JETTY.x + 6 && x <= exports.JETTY.x + exports.JETTY.w - 6 && y >= exports.JETTY.y + 6 && y <= exports.SHORE;
    if (!onLand && !onJetty)
        return false;
    return BLOCKS.every((b) => ((x - b.x) / b.rx) ** 2 + ((y - b.y) / b.ry) ** 2 > 1);
}
exports.SPOTS = [
    { id: 'fire', label: 'the campfire', at: [330, 244], places: [[268, 238], [392, 238], [296, 272], [364, 272], [240, 262], [392, 264], [330, 284], [240, 232]] },
    { id: 'stage', label: 'the little stage', at: [1025, 224], places: [[1000, 218], [1050, 218], [975, 252], [1075, 252], [1025, 264], [1100, 222], [940, 270], [1088, 280]] },
    { id: 'jetty', label: 'the jetty', at: [570, 208], places: [[570, 172], [570, 206], [530, 214], [612, 214], [556, 240], [600, 244], [534, 246], [640, 238]] },
    { id: 'table', label: 'the picnic table', at: [770, 246], places: [[716, 240], [824, 240], [742, 270], [798, 270], [770, 226], [690, 266], [850, 266], [770, 286]] },
    { id: 'cabins', label: 'the cabins', at: [122, 222], places: [[96, 214], [148, 216], [70, 244], [122, 248], [174, 246], [48, 218], [96, 276], [156, 278]] },
    { id: 'woods', label: 'the edge of the woods', at: [1190, 240], places: [[1170, 226], [1218, 230], [1154, 258], [1202, 264], [1238, 256], [1180, 286], [1226, 286], [1146, 228]] },
    { id: 'canoes', label: 'the canoes', at: [466, 226], places: [[446, 214], [484, 218], [434, 244], [474, 252], [510, 258], [446, 280], [492, 284], [416, 218]] },
];
const spotById = (id) => exports.SPOTS.find((s) => s.id === id);
exports.spotById = spotById;
/** How near a spot counts as being there. */
const REACH = 104;
/** The spot someone standing here is at, if any. */
function spotAt(x, y) {
    let best = null;
    let d = REACH;
    for (const s of exports.SPOTS) {
        // Depth counts for more: the ground is seen at an angle.
        const at = Math.hypot(x - s.at[0], (y - s.at[1]) * 1.3);
        if (at < d)
            [best, d] = [s, at];
    }
    return best;
}
// --- finding the way -------------------------------------------------------------
const CELL = 8;
const COLS = Math.ceil(exports.CAMP_W / CELL);
const ROWS = Math.ceil(exports.CAMP_H / CELL);
const mid = (c, r) => [c * CELL + CELL / 2, r * CELL + CELL / 2];
let open = null;
function openCells() {
    if (!open) {
        open = new Uint8Array(COLS * ROWS);
        for (let r = 0; r < ROWS; r++)
            for (let c = 0; c < COLS; c++)
                if (walkable(...mid(c, r)))
                    open[r * COLS + c] = 1;
    }
    return open;
}
/** Can one walk straight from a to b? */
function clear(a, b) {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
    for (let i = 0; i <= n; i++)
        if (!walkable(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n))
            return false;
    return true;
}
/** The nearest place to (x, y) where one can stand. */
function nearestStanding(x, y) {
    if (walkable(x, y))
        return [Math.round(x), Math.round(y)];
    const cells = openCells();
    let best = exports.SPOTS[0].places[0];
    let d = Infinity;
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
            if (!cells[r * COLS + c])
                continue;
            const p = mid(c, r);
            const at = (p[0] - x) ** 2 + (p[1] - y) ** 2;
            if (at < d)
                [best, d] = [p, at];
        }
    return best;
}
const kept = new Map();
/** A way from a to b round what's in between: its corners, a first and b last. */
function wayBetween(from, to) {
    const a = nearestStanding(...from);
    const b = nearestStanding(...to);
    if (clear(a, b))
        return [a, b];
    const key = `${a}|${b}`;
    const known = kept.get(key);
    if (known)
        return known;
    const cells = openCells();
    const cellOf = (p) => {
        // The open cell nearest a point that's between cells.
        let best = 0;
        let d = Infinity;
        const c0 = Math.floor(p[0] / CELL);
        const r0 = Math.floor(p[1] / CELL);
        for (let r = Math.max(0, r0 - 2); r <= Math.min(ROWS - 1, r0 + 2); r++)
            for (let c = Math.max(0, c0 - 2); c <= Math.min(COLS - 1, c0 + 2); c++) {
                if (!cells[r * COLS + c])
                    continue;
                const [x, y] = mid(c, r);
                const at = (x - p[0]) ** 2 + (y - p[1]) ** 2;
                if (at < d)
                    [best, d] = [r * COLS + c, at];
            }
        return best;
    };
    const start = cellOf(a);
    const goal = cellOf(b);
    // Breadth first from the goal: every step costs the same, so the first way found is a shortest.
    const next = new Int32Array(COLS * ROWS).fill(-1);
    next[goal] = goal;
    const queue = [goal];
    for (let i = 0; i < queue.length && next[start] < 0; i++) {
        const at = queue[i];
        const r = Math.floor(at / COLS);
        const c = at % COLS;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            const cc = c + dc;
            const rr = r + dr;
            const k = rr * COLS + cc;
            if (cc < 0 || rr < 0 || cc >= COLS || rr >= ROWS || !cells[k] || next[k] >= 0)
                continue;
            next[k] = at;
            queue.push(k);
        }
    }
    const steps = [a];
    if (next[start] >= 0)
        for (let at = start; at !== goal; at = next[at])
            steps.push(mid(at % COLS, Math.floor(at / COLS)));
    steps.push(b);
    // Cut the corners that needn't be walked to.
    const way = [a];
    for (let i = 0; i < steps.length - 1;) {
        let j = steps.length - 1;
        while (j > i + 1 && !clear(steps[i], steps[j]))
            j--;
        way.push(steps[j]);
        i = j;
    }
    if (kept.size > 600)
        kept.clear();
    kept.set(key, way);
    return way;
}
function wayLength(way) {
    let sum = 0;
    for (let i = 1; i < way.length; i++)
        sum += Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]);
    return sum;
}
/** Where one is after `d` along a way, and which way one is heading (0 when standing). */
function alongWay(way, d) {
    for (let i = 1; i < way.length; i++) {
        const [ax, ay] = way[i - 1];
        const [bx, by] = way[i];
        const len = Math.hypot(bx - ax, by - ay);
        if (d < len)
            return { x: ax + ((bx - ax) * d) / len, y: ay + ((by - ay) * d) / len, dir: bx < ax ? -1 : 1 };
        d -= len;
    }
    const [x, y] = way[way.length - 1];
    return { x, y, dir: 0 };
}
