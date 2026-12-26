import { jsx as _jsx } from "react/jsx-runtime";
/**
 * Band Class wallpapers — a room by itself, all over the screen, painted as it
 * is on the pages (Picture.tsx) and moving to whatever the desktop's playing.
 * What's in it can be touched there too.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sizeIn } from '../../core/catalog';
import { TIMES, easeHours, lightAt, musicOf, newVisit, touch } from '../art/stage';
import { cycled, inside, personBox, presentIn, wallOf } from '../arrange';
import { Crowd } from '../crowd';
import { devicePixelRatio } from '../fit';
import { viewOf } from '../look';
import { Painter } from '../painter';
import { Picture } from '../Picture';
import { heardOf } from '../shot';
import { hoursAt, settingOf, wallFit } from './scene';
function useScreen() {
    const now = () => ({ w: window.innerWidth, h: window.innerHeight, dpr: devicePixelRatio() });
    const [size, setSize] = useState(now);
    useEffect(() => {
        const on = () => setSize(now());
        window.addEventListener('resize', on);
        return () => window.removeEventListener('resize', on);
    }, []);
    return size;
}
export function Wallpaper({ scene, ear, wishes }) {
    const { w, h, dpr } = useScreen();
    const { scale, out } = useMemo(() => wallFit(w, h, dpr, scene.frame, wallOf(scene.kit)), [w, h, dpr, scene]);
    const visit = useMemo(() => ({ ...newVisit(), flipped: { ...scene.flipped } }), [scene]);
    const [rev, setRev] = useState(0);
    const painter = useRef(null);
    useEffect(() => {
        const p = (painter.current = new Painter());
        return () => p.end();
    }, []);
    const hour = useRef(null);
    const at = useRef(null);
    /** How far the day has gone by itself; touching the sun or the moon moves it on, too. */
    const later = useRef(0);
    const cycling = wishes.cycles > 0;
    useEffect(() => void (later.current = 0), [wishes.time, cycling]);
    const wanted = useCallback(() => ((wishes.time === 'arranged' ? scene.hour : wishes.time === 'clock' ? hoursAt(new Date()) : wishes.time) + later.current) % TIMES.length, [scene, wishes]);
    const first = useRef(true);
    useEffect(() => {
        void painter.current?.set(settingOf(scene, out, visit.flipped), hour.current ?? wanted(), first.current);
        first.current = false;
        // (Which hour it's at only matters for where to begin.)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scene, out, visit, rev]);
    const crowd = useMemo(() => {
        const c = new Crowd();
        c.be(scene.kit, scene.cast.filter((p) => !p.at).map((p) => p.key), null, sizeIn(scene.kit));
        return c;
    }, [scene]);
    const pinned = useMemo(() => scene.cast.flatMap((p) => (p.at ? [[p.key, p.at]] : [])), [scene]);
    const star = useRef(null);
    const zones = useRef([]);
    const scenes = useMemo(() => ({
        painter,
        look: (still, t) => {
            const dt = at.current === null ? 0 : Math.min(0.25, Math.max(0, t - at.current));
            at.current = t;
            // (Counted up, so that another pace doesn't jump, and a wallpaper that was paused goes on from where it was.)
            if (wishes.time !== 'clock')
                later.current += cycled(wishes.cycles, dt);
            hour.current = still || hour.current === null ? wanted() : easeHours(hour.current, wanted(), dt);
            crowd.step(out, 0, dt, true);
            const { from, to, k } = lightAt(TIMES[0], hour.current);
            return { camera: { ox: out.view.ox, oy: out.view.oy, pan: 0, scale }, from, to: k > 0 ? to : null, k };
        },
        shot: () => {
            const t = performance.now() / 1000;
            const m = musicOf(ear.now(t), t, visit.poked, visit.flow);
            return { kind: 'room', hour: hour.current ?? wanted(), music: heardOf(m), poked: { ...visit.poked }, who: presentIn(crowd.here, pinned, star.current), view: viewOf(out, 0) };
        },
        touch: (z) => void (zones.current = z),
    }), [out, scale, crowd, pinned, ear, visit, wishes, wanted]);
    const onClick = (e) => {
        const [x, y] = [e.clientX / scale - out.view.ox, e.clientY / scale - out.view.oy];
        const t = performance.now() / 1000;
        const who = [...pinned].reverse().find(([, p]) => inside(personBox(p, scene.kit), x, y))?.[0] ?? crowd.at(x, y)?.id;
        if (who) {
            star.current = who;
            visit.poked.student = t;
            return;
        }
        const z = zones.current.filter((q) => inside(q, x, y)).sort((a, b) => a.w * a.h - b.w * b.h)[0];
        if (!z)
            return;
        if (z.kind === 'sky') {
            visit.poked[z.id] = t;
            later.current += 1;
            return;
        }
        touch(visit, z, 'day', t);
        if (z.kind === 'flip')
            setRev((v) => v + 1);
    };
    const { view } = out;
    return _jsx(Picture, { width: view.w, height: view.h, scenes: scenes, label: scene.title, onClick: onClick, style: { position: 'absolute', left: 0, top: 0, width: view.w * scale, height: view.h * scale } });
}
