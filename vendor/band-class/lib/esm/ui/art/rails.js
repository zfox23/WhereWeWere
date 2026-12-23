/**
 * Band Class art — roller coasters that run as real ones do. A track is a
 * line through some points; a train is let go along it, pulled by gravity
 * down whatever slope lies under the whole of its length, slowed by friction
 * and the air, and helped only where a coaster is: by a chain, a launch or
 * brakes. The run is worked out once, a frame at a time, and played back by
 * the clock, so trains keep their own time whatever the music does.
 *
 * Everything's in px and seconds; `scale` is a ride's px to the metre, from
 * its real height, so a taller one falls for longer, as it should.
 */
const { hypot, max, min, floor, cos, sin, PI, sqrt } = Math;
/** A smooth line through `pts`. */
export function trackThrough(pts) {
    const fine = [];
    const at = [];
    for (let k = 0; k < pts.length - 1; k++) {
        const [a, b, c, d] = [pts[max(0, k - 1)], pts[k], pts[k + 1], pts[min(pts.length - 1, k + 2)]];
        at.push(fine.length);
        const n = Math.ceil(hypot(c[0] - b[0], c[1] - b[1]) * 3) + 2;
        // (Tangents no longer than the span they're for, or points close together make it bulge.)
        const span = hypot(c[0] - b[0], c[1] - b[1]);
        const tangent = (p, q) => {
            const l = hypot(q[0] - p[0], q[1] - p[1]) || 1;
            const k1 = min(l / 2, span) / l;
            return [(q[0] - p[0]) * k1, (q[1] - p[1]) * k1];
        };
        const [m0, m1] = [tangent(a, c), tangent(b, d)];
        for (let i = 0; i < n; i++) {
            const t = i / n;
            const [t2, t3] = [t * t, t * t * t];
            const h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, -2 * t3 + 3 * t2, t3 - t2];
            fine.push([h[0] * b[0] + h[1] * m0[0] + h[2] * c[0] + h[3] * m1[0], h[0] * b[1] + h[1] * m0[1] + h[2] * c[1] + h[3] * m1[1]]);
        }
    }
    at.push(fine.length);
    fine.push(pts[pts.length - 1]);
    const run = [0];
    for (let i = 1; i < fine.length; i++)
        run.push(run[i - 1] + hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
    const length = floor(run[run.length - 1]);
    const x = new Float32Array(length + 1);
    const y = new Float32Array(length + 1);
    for (let s = 0, i = 0; s <= length; s++) {
        while (i < run.length - 2 && run[i + 1] < s)
            i++;
        const f = min(1, (s - run[i]) / (run[i + 1] - run[i] || 1));
        x[s] = fine[i][0] + (fine[i + 1][0] - fine[i][0]) * f;
        y[s] = fine[i][1] + (fine[i + 1][1] - fine[i][1]) * f;
    }
    return { x, y, length, marks: at.map((i) => min(length, run[i])) };
}
/** Round a loop from its foot at (x, y) and back to `on` px further along. `dir`: 1 going into it to the right. */
export function loopOf(x, y, r, dir, on = 6) {
    // Tighter at the top than the bottom, as they are.
    return Array.from({ length: 9 }, (_, k) => {
        const a = (k / 8) * PI * 2;
        const tight = 0.78 + 0.22 * cos(a);
        return [x + dir * (sin(a) * r * tight + (k / 8) * on), y - (1 - cos(a)) * r];
    });
}
/** Somewhere `s` px along (between points, smoothly), and which way it goes there. */
export function along(t, s) {
    const q = max(0, min(t.length - 0.001, s));
    const i = floor(q);
    const f = q - i;
    const j = min(t.length, i + 1);
    const [a, b] = [max(0, i - 2), min(t.length, i + 3)];
    const l = hypot(t.x[b] - t.x[a], t.y[b] - t.y[a]) || 1;
    return { x: t.x[i] + (t.x[j] - t.x[i]) * f, y: t.y[i] + (t.y[j] - t.y[i]) * f, dx: (t.x[b] - t.x[a]) / l, dy: (t.y[b] - t.y[a]) / l };
}
/** Frames a second a run is kept at. */
const KEPT = 30;
const STEPS = 8;
/** Let a train go. */
export function runOf({ track, scale, zones, train, wait }) {
    const g = 9.81 * scale;
    // Rolling, and the air: about what a well-kept coaster loses.
    const roll = 0.014 * g;
    const air = 0.0011 / scale;
    const half = train / 2;
    const end = track.length - half;
    const height = (q) => along(track, q).y;
    const s = [];
    const v = [];
    let [q, u] = [half, 0];
    let whole = true;
    for (let k = 0; k < wait * KEPT; k++) {
        s.push(q);
        v.push(0);
    }
    const dt = 1 / KEPT / STEPS;
    for (let k = 0; q < end && k < 240 * KEPT * STEPS; k++) {
        if (k % STEPS === 0) {
            s.push(q);
            v.push(u);
        }
        // Gravity on the whole train is what its nose and tail differ by in height.
        const pull = (g * (height(q + half) - height(q - half))) / train;
        let a = pull - (u > 0 ? roll + air * u * u : 0);
        const z = zones.find((o) => q >= o.from && q < o.to);
        if (z?.kind === 'chain' && u + a * dt < z.v) {
            // (Caught by the chain gently, not all at once.)
            u = min(z.v, u + g * 0.5 * dt);
            a = 0;
        }
        else if (z?.kind === 'launch' && u < z.v)
            a += z.a;
        else if (z?.kind === 'brake' && u > z.v)
            a -= min((z.a ?? 0.6) * g, (u - z.v) / dt + max(0, a));
        else if (z?.kind === 'brake' && u < z.v) {
            u = z.v;
            a = 0;
        }
        u += a * dt;
        if (u < 0.12 * sqrt(g) && !z)
            whole = false;
        // Whatever happens it's never left out there.
        u = max(u, 2);
        q += u * dt;
    }
    s.push(end);
    v.push(0);
    return { s: Float32Array.from(s), v: Float32Array.from(v), time: s.length / KEPT, whole };
}
/** Where a train is `clock` seconds on, `after` seconds behind the first. */
export function trainAt(r, clock, after = 0) {
    const t = (((clock - after) % r.time) + r.time) % r.time;
    const i = min(r.s.length - 1, floor(t * KEPT));
    const j = min(r.s.length - 1, i + 1);
    const f = min(1, t * KEPT - i);
    return { s: r.s[i] + (r.s[j] - r.s[i]) * f, v: r.v[i] + (r.v[j] - r.v[i]) * f };
}
