import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — the Search Constellation: a hill at night, one of the class
 * sitting on it, and over them everything its person has ever searched for,
 * a star each. Drag to look about, scroll or pinch to look closer, and pick
 * a star to be told what it was. The strip along the bottom says which
 * stretch of time is lit.
 *
 * It's its owner's alone. Visitors, whoever has a link or an exported copy,
 * and an owner with no searches here, get one that's made up (sky/demo.ts),
 * and are told so. Theirs is never asked for, nor hinted at.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CircleHelp, Home, List, Loader2, Minus, Plus, Search, X } from 'lucide-react';
import { SKY } from '../core';
import { fallbackPalette } from './palette';
import { GAZE_Y } from './art/figure';
import { Gazer, HEAD_UP, paintHill } from './art/hilltop';
import { devicePixelRatio, useBoxSize } from './fit';
import { firstName, playlistOf } from './format';
import { useGraphics } from './graphics';
import { bandHost } from './host';
import { PILL } from './Plain';
import { SoundControl } from './SoundControl';
import { AMBER, STORY } from './theme';
import { homeOf, useBandContext } from './useBand';
import { track } from './track';
import { demoRemarks, demoSky, demoStar } from './sky/demo';
import { skyApi } from './sky/api';
import { around, captions, fieldOf, finding, glowOf, groupUnder, starUnder, tally, within } from './sky/field';
import { AboutDemo, FirstTime, GroupsPanel, StarPanel } from './sky/Panels';
import { SkyPicture } from './sky/picture';
import { HillSound } from './sky/sound';
import { TimeStrip, dayName } from './sky/TimeStrip';
import { BEYOND, between, fitSpan, held, homeCam, sunk, toScreen, zoomed } from './sky/view';
/** How strongly the clouds glow, at most. */
const GLOW = 0.42;
const NAMES = 24;
/** Playing goes through all of it in about this long (s). */
const PLAY_S = 90;
const LAST = 'wwp.band.sky.last';
const calm = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** Somebody to sit with: not whoever it was last time. */
export function companionFrom(members, last, r = Math.random()) {
    const named = members.filter((m) => m.character.name.trim());
    const all = named.length ? named : members;
    const others = all.filter((m) => m.id !== last);
    const from = others.length ? others : all;
    return from[Math.floor(r * from.length)] ?? null;
}
/** The sky's data, and the job that draws it. */
function useSky(demo) {
    const [view, setView] = useState(demo ? demoSky : null);
    const [error, setError] = useState(null);
    const [job, setJob] = useState(null);
    const jobId = useRef(null);
    const reload = useCallback(async () => {
        if (demo)
            return;
        try {
            const v = await skyApi.get();
            setView(v);
            if (v.job_id && !jobId.current) {
                jobId.current = v.job_id;
                setJob({ id: v.job_id, status: 'running', progress: null });
            }
        }
        catch (e) {
            setError(e.message);
        }
    }, [demo]);
    useEffect(() => void reload(), [reload]);
    useEffect(() => {
        const timer = setInterval(async () => {
            if (!jobId.current)
                return;
            try {
                const j = await bandHost().job(jobId.current);
                setJob(j);
                if (['pending', 'running'].includes(j.status))
                    return;
                jobId.current = null;
                setJob(null);
                if (j.status === 'failed')
                    setError(j.error ?? 'The sky couldn’t be drawn.');
                await reload();
            }
            catch {
                /* try again */
            }
        }, 2000);
        return () => clearInterval(timer);
    }, [reload]);
    const draw = useCallback(async (fresh) => {
        setError(null);
        try {
            const { job: started } = await skyApi.draw(fresh);
            jobId.current = started.id;
            setJob({ id: started.id, status: 'pending', progress: { message: 'Starting…' } });
        }
        catch (e) {
            setError(e.message);
        }
    }, []);
    const stop = useCallback(() => {
        if (jobId.current)
            bandHost().cancelJob(jobId.current).catch(() => { });
    }, []);
    return { view, setView, error, setError, job, draw, stop, reload };
}
export default function SkyPage() {
    const band = useBandContext();
    bandHost().usePageTitle('Search Constellation');
    if (band.readOnly)
        return _jsx(Hill, { demo: true });
    if (!band.view)
        return _jsx("p", { className: "p-10 text-center text-stone-500", children: band.error ?? 'Waiting for dark…' });
    return _jsx(Hill, { demo: !band.view.constellation }, String(!!band.view.constellation));
}
/** `demo`: a made-up sky, to be looked at. */
function Hill({ demo = false }) {
    const { view: band, palettes, error: bandError, source, readOnly } = useBandContext();
    const [about, setAbout] = useState(demo);
    const { view, setView, error, setError, job, draw, stop, reload } = useSky(demo);
    const { level } = useGraphics();
    const [boxRef, box] = useBoxSize();
    // --- who's here ---------------------------------------------------------------------
    const [who, setWho] = useState(null);
    useEffect(() => {
        if (who || !band)
            return;
        let last = null;
        try {
            last = localStorage.getItem(LAST);
        }
        catch {
            /* private mode */
        }
        const m = companionFrom(band.members, last);
        if (!m)
            return;
        setWho(m.id);
        try {
            localStorage.setItem(LAST, m.id);
        }
        catch {
            /* private mode */
        }
    }, [band, who]);
    const companion = band?.members.find((m) => m.id === who) ?? null;
    const palette = who ? (palettes.get(who) ?? fallbackPalette(who)) : null;
    const gazer = useMemo(() => (companion && palette ? new Gazer(companion.character, palette) : null), [companion, palette]);
    const sound = useMemo(() => new HillSound(), []);
    useEffect(() => () => sound.destroy(), [sound]);
    // Their whole playlist, one song crossfading into the next, as on their own page.
    const { seed } = useBandContext();
    const songs = companion ? playlistOf(companion, seed).join('\n') : '';
    useEffect(() => sound.song.setSongs(songs ? songs.split('\n') : []), [sound, songs]);
    // --- what's in the sky ----------------------------------------------------------------
    const field = useMemo(() => (view?.sky && view.stars ? fieldOf(view.sky, view.stars) : null), [view]);
    const [span, setSpan] = useState(null);
    const when = useMemo(() => (field ? fitSpan(span ?? field.span, field.span) : { from: 0, to: 1 }), [field, span]);
    const glow = useMemo(() => (field ? glowOf(field, when) : []), [field, when]);
    const [first, end] = useMemo(() => (field ? within(field, when) : [0, 0]), [field, when]);
    const [ask, setAsk] = useState('');
    const hits = useMemo(() => (field ? finding(field, ask) : null), [field, ask]);
    const inTime = useMemo(() => hits?.list.filter((i) => i >= first && i < end) ?? [], [hits, first, end]);
    const [chosen, setChosen] = useState(null);
    const chosenAt = field && chosen ? field.stars.id.indexOf(chosen) : -1;
    const [drawer, setDrawer] = useState(false);
    const [hovered, setHovered] = useState(-1);
    const [over, setOver] = useState(-1);
    const bars = useMemo(() => (field ? tally(field, 200) : []), [field]);
    const sizes = useMemo(() => new Map(view?.sky?.groups.map((g, i) => [g.id, field?.sizes[i] ?? 0])), [view, field]);
    // --- looking about ----------------------------------------------------------------------
    const cam = useRef(null);
    /** On the way somewhere. */
    const trip = useRef(null);
    /** Still sliding after a drag (sky units a second). */
    const drift = useRef([0, 0]);
    /** Closing in after the wheel: how much further, and round which point. */
    const wheel = useRef({ left: 0, x: 0, y: 0 });
    const boxNow = useRef(box);
    boxNow.current = box;
    const go = useCallback((to, ms = 1100) => {
        const b = boxNow.current;
        if (!b || !cam.current)
            return;
        drift.current = [0, 0];
        wheel.current.left = 0;
        const end = held(to, b);
        if (calm())
            cam.current = end;
        else
            trip.current = { from: cam.current, to: end, at: performance.now(), ms };
    }, []);
    const goHome = useCallback(() => boxNow.current && go(homeCam(boxNow.current)), [go]);
    const nudge = useCallback((by) => {
        const b = boxNow.current;
        if (b && cam.current)
            go(zoomed(cam.current, b, by, b.w / 2, b.h / 2), 260);
    }, [go]);
    const goToGroup = useCallback((id) => {
        const b = boxNow.current;
        const g = view?.sky?.groups.find((x) => x.id === id);
        if (b && g)
            go({ x: g.x, y: g.y, z: Math.min(b.w, b.h) / (g.r * 2.3) });
    }, [view, go]);
    const goToStar = useCallback((i) => {
        const b = boxNow.current;
        if (!field || !b || !cam.current || i < 0)
            return;
        setChosen(field.stars.id[i]);
        setDrawer(false);
        setAbout(false);
        const at = field.stars.at[i];
        // One from another time: that time, then, with as much round it as was shown.
        setSpan((s) => (s && (at < s.from || at > s.to) ? fitSpan({ from: at - (s.to - s.from) / 2, to: at + (s.to - s.from) / 2 }, field.span) : s));
        const z = Math.max(cam.current.z, homeCam(b).z * 9);
        // Clear of the panel, at the side or below.
        const wide = b.w >= 640;
        go({ x: field.at[i * 2] + (wide ? 180 / z : 0), y: field.at[i * 2 + 1] + (wide ? 0 : (b.h * 0.28) / z), z });
    }, [field, go]);
    // --- drawing it -------------------------------------------------------------------------
    const [canvas, setCanvas] = useState(null);
    const [picture, setPicture] = useState(undefined);
    useEffect(() => {
        if (!canvas)
            return;
        const make = () => setPicture(SkyPicture.on(canvas));
        const lost = (e) => {
            // (So that it's given back.)
            e.preventDefault();
            setPicture(undefined);
        };
        make();
        canvas.addEventListener('webglcontextlost', lost);
        canvas.addEventListener('webglcontextrestored', make);
        return () => {
            canvas.removeEventListener('webglcontextlost', lost);
            canvas.removeEventListener('webglcontextrestored', make);
        };
    }, [canvas]);
    useEffect(() => {
        if (!picture)
            return;
        picture.setClouds(field?.clouds ?? []);
        picture.setStars(field?.drawn ?? { n: 0, data: new Float32Array(0), epoch: 0 });
    }, [picture, field]);
    useEffect(() => picture?.setFound(hits?.found ?? null), [picture, field, hits]);
    const land = useRef(null);
    const [stripRef, strip] = useBoxSize();
    /** The land, all along under the sky, for a picture of this size: `s` CSS px to one of its own with all the sky in view. */
    const ground = useMemo(() => {
        if (!box || !box.w || !box.h)
            return null;
        // Small under all that sky. The rock only just clears the strip along the bottom, once that's there.
        const s = Math.max(1, Math.round(box.h / 840));
        const up = Math.round((strip?.h ? strip.h + 16 * s : Math.max(56, box.h * 0.08)) / s);
        const base = homeCam(box).z;
        const [w, h] = [Math.ceil(((SKY.w + BEYOND * 2) * base) / s), up + GAZE_Y + 6];
        // Whoever's here is a little left of the middle of what one sees first.
        const x = SKY.w / 2 + ((box.w < 700 ? 0.36 : 0.31) - 0.5) * (box.w / base);
        return { s, w, h, base, foot: box.h / base, hill: paintHill(w, h, { x: ((x + BEYOND) * base) / s, up }) };
    }, [box, strip?.h]);
    // --- what they say ------------------------------------------------------------------------
    const [remark, setRemark] = useState(null);
    const lines = useMemo(() => {
        const said = demo ? { name: companion?.character.name, lines: demoRemarks() } : who ? view?.sky?.remarks[who] : undefined;
        if (!companion || !said || said.name !== companion?.character.name)
            return [];
        const at = new Map(view.sky.groups.map((g, i) => [g.id, i]));
        return said.lines.map((l) => ({ text: l.text, group: l.group ? (at.get(l.group) ?? -1) : -1 }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view, who, companion?.character.name, demo]);
    const interest = useRef(-1);
    interest.current = hovered >= 0 ? hovered : chosenAt >= 0 && field ? field.group[chosenAt] : -1;
    useEffect(() => {
        if (!lines.length)
            return;
        const left = new Set(lines.keys());
        let quietUntil = Date.now() + 6000;
        let shown;
        const timer = setInterval(() => {
            const now = Date.now();
            // Sooner, when one's looking at something they've a thing to say about.
            const about = [...left].find((i) => lines[i].group >= 0 && lines[i].group === interest.current);
            const c = cam.current;
            const b = boxNow.current;
            if (now < quietUntil - (about === undefined ? 0 : 20_000) || !c || !b || sunk(c, b) > 0.5 || document.hidden)
                return;
            const pick = about ?? [...left][Math.floor(Math.random() * left.size)];
            left.delete(pick);
            if (!left.size)
                for (const i of lines.keys())
                    left.add(i);
            const stays = 3500 + lines[pick].text.length * 65;
            setRemark(lines[pick]);
            clearTimeout(shown);
            shown = setTimeout(() => setRemark(null), stays);
            quietUntil = now + stays + 28_000 + Math.random() * 20_000;
        }, 1000);
        return () => {
            clearInterval(timer);
            clearTimeout(shown);
            setRemark(null);
        };
    }, [lines]);
    // --- playing through time --------------------------------------------------------------------
    const [playing, setPlaying] = useState(false);
    const togglePlay = () => {
        if (!field)
            return;
        if (!playing) {
            const long = field.span.to - field.span.from;
            // From all of it, or from the end: a window from the beginning.
            const size = when.to - when.from >= long * 0.95 ? long / 24 : when.to - when.from;
            if (when.to >= field.span.to)
                setSpan(fitSpan({ from: field.span.from, to: field.span.from + size }, field.span));
        }
        setPlaying(!playing);
    };
    useEffect(() => {
        if (!playing || !field)
            return;
        const long = field.span.to - field.span.from;
        let last = performance.now();
        // (Ten times a second is as often as anything else on the page needs to hear of it.)
        const timer = setInterval(() => {
            const now = performance.now();
            const by = ((now - last) / 1000 / PLAY_S) * long;
            last = now;
            setSpan((s) => {
                const at = s ?? field.span;
                return fitSpan({ from: at.from + by, to: at.to + by }, field.span);
            });
        }, 100);
        return () => clearInterval(timer);
    }, [playing, field]);
    useEffect(() => {
        if (playing && field && when.to >= field.span.to)
            setPlaying(false);
    }, [playing, field, when]);
    // --- a frame ----------------------------------------------------------------------------------
    const names = useRef(new Map());
    const words = useRef([]);
    const ring = useRef(null);
    const bubble = useRef(null);
    const tip = useRef(null);
    /** How each cloud and its lines glow just now, on their way to how they should. */
    const lights = useRef([[], []]);
    const groups = view?.sky?.groups;
    const now = useRef({ when, glow, hits, hovered, over, chosenAt, remark, lit: end - first, playing });
    now.current = { when, glow, hits, hovered, over, chosenAt, remark, lit: end - first, playing };
    useEffect(() => {
        if (!box || !box.w || !box.h)
            return;
        const wasHome = !cam.current;
        cam.current = wasHome ? homeCam(box) : held(cam.current, box);
    }, [box]);
    useEffect(() => {
        if (!canvas || !box || !ground)
            return;
        const base = homeCam(box).z;
        let ratio = level === 'low' || level === 'basic' ? 1 : Math.min(2, devicePixelRatio());
        let slow = 0;
        const [shines, inks] = lights.current;
        while (shines.length < glow.length)
            shines.push(0), inks.push(0);
        let pose = '';
        let captioned = 0;
        let captionsFor = [];
        let before = performance.now();
        let frame = 0;
        const still = calm();
        const began = before;
        const g2 = land.current?.getContext('2d') ?? null;
        const tick = (t) => {
            frame = requestAnimationFrame(tick);
            const dt = Math.min(0.1, (t - before) / 1000);
            before = t;
            const n = now.current;
            // Too much for it: fewer pixels, for good.
            slow = dt > 0.024 ? slow + 1 : Math.max(0, slow - 0.5);
            if (slow > 50 && ratio > 1) {
                ratio = Math.max(1, ratio * 0.7);
                slow = 0;
            }
            const [W, H] = [Math.round(box.w * ratio), Math.round(box.h * ratio)];
            if (canvas.width !== W || canvas.height !== H) {
                canvas.width = W;
                canvas.height = H;
            }
            // Where one's looking.
            let c = cam.current ?? homeCam(box);
            const on = trip.current;
            if (on) {
                const u = Math.min(1, (t - on.at) / on.ms);
                c = between(on.from, on.to, Math.max(0, u));
                if (u >= 1)
                    trip.current = null;
            }
            else {
                const w = wheel.current;
                if (Math.abs(w.left) > 0.001) {
                    const part = w.left * (1 - Math.exp(-dt * 14));
                    w.left -= part;
                    c = zoomed(c, box, Math.exp(part), w.x, w.y);
                }
                const d = drift.current;
                if (Math.hypot(...d) * c.z > 4) {
                    c = held({ ...c, x: c.x + d[0] * dt, y: c.y + d[1] * dt }, box);
                    drift.current = [d[0] * Math.exp(-dt * 4.5), d[1] * Math.exp(-dt * 4.5)];
                }
            }
            cam.current = c;
            const down = sunk(c, box);
            const { hill, s } = ground;
            // It's a part of the scene: it goes by and comes closer with the sky, and sinks away besides.
            const k = c.z / ground.base;
            const [left, foot] = toScreen(c, box, -BEYOND, ground.foot);
            const top = foot - ground.h * s * k * (1 - down);
            const seat = [left + hill.seat[0] * s * k, top + hill.seat[1] * s * k];
            // The sky.
            const speaks = n.remark?.group ?? -1;
            const ease = 1 - Math.exp(-dt * 5);
            n.glow.forEach((v, i) => {
                const looked = i === n.hovered || i === speaks;
                shines[i] += (v * GLOW * (looked ? 1.35 : 1) - shines[i]) * ease;
                inks[i] += ((looked ? 0.75 : 0.05 + 0.2 * v) * (n.hits ? 0.4 : 1) - inks[i]) * ease;
            });
            const clock = still ? 0 : (t - began) / 1000;
            picture?.draw({
                cam: c, box, close: c.z / base, sunk: down, land: [ground.foot, box.h / ground.base], from: n.when.from, to: n.when.to, clock, asked: !!n.hits, lit: n.hits ? 400 : n.lit, glow: shines, lines: inks,
            });
            // The hill, when anything on it has moved.
            if (g2 && land.current) {
                const about = n.hovered >= 0 ? n.hovered : speaks;
                const at = about >= 0 && groups?.[about] ? toScreen(c, box, groups[about].x, groups[about].y) : null;
                const from = [seat[0], seat[1] - HEAD_UP * s * k * 0.6];
                // They look about by themselves, too: now one way, now the other.
                const idle = [0, 1, 0, 0, -1, 1, 0, 1][Math.floor(clock / 7) % 8];
                const turn = at ? (at[0] < from[0] - 30 ? -1 : at[0] > from[0] + 30 ? 1 : 0) : idle;
                const beat = still ? null : sound.song.groove();
                const breath = beat ? (beat.phase % 1 < 0.35 ? 1 : 0) : Math.sin(clock * 1.5) > 0 ? 0 : 1;
                const point = speaks >= 0 && at && at[1] < from[1] ? [(at[0] - from[0]) / s, (at[1] - from[1]) / s] : null;
                const key = `${turn}|${still ? 0 : breath}|${point ? Math.round(Math.atan2(point[1], point[0]) * 4) : ''}`;
                if (key !== pose) {
                    pose = key;
                    const px = gazer ? gazer.on(hill, { breath: still ? 0 : breath, turn, point }) : hill.px;
                    g2.putImageData(new ImageData(px.data, px.w, px.h), 0, 0);
                }
                land.current.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) scale(${k.toFixed(4)})`;
                land.current.style.visibility = down >= 1 ? 'hidden' : 'visible';
            }
            // What's written over it.
            const place = (el, x, y, a) => {
                if (!el)
                    return;
                el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
                el.style.opacity = a.toFixed(2);
                el.style.visibility = a < 0.03 ? 'hidden' : 'visible';
            };
            const near = c.z / base;
            groups?.forEach((g, i) => {
                if (g.hidden)
                    return;
                const [x, y] = toScreen(c, box, g.x, g.y + g.r * 0.62);
                const looked = i === n.hovered || i === speaks;
                const behind = y > seat[1] - 6 && down < 0.5 ? 0.25 : 1;
                place(names.current.get(i), x, Math.min(y, box.h), (looked ? 1 : 0.35 + 0.4 * (n.glow[i] ?? 0)) * behind * Math.max(looked ? 0.6 : 0, Math.min(1, 1.6 - near / 9)) * (n.hits ? 0.55 : 1));
            });
            if (field) {
                if (near > 5.5 || (n.hits && near > 2)) {
                    // Chosen again now and then, not as they glide.
                    if (t - captioned > (trip.current ? 400 : 180)) {
                        captioned = t;
                        captionsFor = captions(field, c, box, n.when, n.hits?.found ?? null, box.w < 640 ? 12 : NAMES, 64, box.h - 110);
                        words.current.forEach((el, k) => {
                            const i = captionsFor[k];
                            if (el && i !== undefined && el.textContent !== field.stars.text[i])
                                el.textContent = field.stars.text[i];
                        });
                    }
                }
                else
                    captionsFor = [];
                const strong = n.hits ? 0.95 : Math.min(0.85, (near - 5.5) / 3);
                words.current.forEach((el, k) => {
                    const i = captionsFor[k];
                    if (i === undefined || i === n.over || i === n.chosenAt)
                        return place(el, 0, 0, 0);
                    const [x, y] = toScreen(c, box, field.at[i * 2], field.at[i * 2 + 1]);
                    place(el, x + 9, y - 8, strong);
                });
                const spot = (i) => (i >= 0 ? toScreen(c, box, field.at[i * 2], field.at[i * 2 + 1]) : [0, 0]);
                const [rx, ry] = spot(n.chosenAt);
                place(ring.current, rx, ry, n.chosenAt >= 0 ? 1 : 0);
                const [tx, ty] = spot(n.over);
                place(tip.current, Math.min(tx + 14, box.w - (tip.current?.offsetWidth ?? 0) - 8), Math.max(8, ty - 40), n.over >= 0 ? 1 : 0);
            }
            const wide = bubble.current?.offsetWidth ?? 0;
            place(bubble.current, Math.max(8, Math.min(box.w - wide - 8, seat[0] - wide * 0.35)), seat[1] - HEAD_UP * s * k - (bubble.current?.offsetHeight ?? 0) - 14, n.remark ? 1 - down * 2 : 0);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [canvas, picture, field, groups, box, ground, gazer, sound, level, glow.length]);
    // --- fingers and mice ---------------------------------------------------------------------------
    const layer = useRef(null);
    const downs = useRef(new Map());
    const press = useRef(null);
    const local = (e) => {
        const r = layer.current.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top];
    };
    const pick = (x, y, touch) => (field && box && cam.current ? starUnder(field, cam.current, box, x, y, touch ? 22 : 11, when, hits?.found ?? null) : -1);
    const onDown = (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0)
            return;
        layer.current?.setPointerCapture?.(e.pointerId);
        const [x, y] = local(e);
        downs.current.set(e.pointerId, { x, y });
        trip.current = null;
        drift.current = [0, 0];
        press.current = { x, y, moved: downs.current.size > 1, last: e.timeStamp, v: [0, 0] };
    };
    const onMove = (e) => {
        if (!box || !cam.current)
            return;
        const [x, y] = local(e);
        const was = downs.current.get(e.pointerId);
        if (!was) {
            if (e.pointerType !== 'mouse')
                return;
            const i = pick(x, y, false);
            setOver(i);
            setHovered(i >= 0 && field ? field.group[i] : view?.sky ? groupUnder(view.sky, cam.current, box, x, y) : -1);
            return;
        }
        const p = press.current;
        if (!p.moved && Math.hypot(x - p.x, y - p.y) < 6)
            return;
        if (!p.moved) {
            p.moved = true;
            setOver(-1);
        }
        const c = cam.current;
        if (downs.current.size === 2) {
            // Two fingers: closer by how they part, and along with the point between them.
            const other = [...downs.current].find(([id]) => id !== e.pointerId)[1];
            const [a, b] = [Math.hypot(was.x - other.x, was.y - other.y) || 1, Math.hypot(x - other.x, y - other.y) || 1];
            const mid = [(x + other.x) / 2, (y + other.y) / 2];
            const next = zoomed(c, box, b / a, mid[0], mid[1]);
            cam.current = held({ ...next, x: next.x - (x - was.x) / 2 / next.z, y: next.y - (y - was.y) / 2 / next.z }, box);
        }
        else {
            const [dx, dy] = [(was.x - x) / c.z, (was.y - y) / c.z];
            cam.current = held({ ...c, x: c.x + dx, y: c.y + dy }, box);
            const dt = Math.max(0.004, (e.timeStamp - p.last) / 1000);
            p.v = [p.v[0] * 0.6 + (dx / dt) * 0.4, p.v[1] * 0.6 + (dy / dt) * 0.4];
            p.last = e.timeStamp;
        }
        downs.current.set(e.pointerId, { x, y });
    };
    const onUp = (e) => {
        if (!downs.current.delete(e.pointerId))
            return;
        const p = press.current;
        if (!p || downs.current.size)
            return;
        press.current = null;
        if (p.moved) {
            if (!calm() && e.type === 'pointerup' && e.timeStamp - p.last < 60)
                drift.current = p.v;
            return;
        }
        if (e.type !== 'pointerup')
            return;
        const [x, y] = local(e);
        const i = pick(x, y, e.pointerType !== 'mouse');
        if (i >= 0) {
            setChosen(field.stars.id[i]);
            setDrawer(false);
            setAbout(false);
            if (demo)
                track('Example star opened');
            // Not under the panel that opens.
            if (box && cam.current) {
                const [hidX, hidY] = box.w >= 640 ? [Math.max(0, x - (box.w - 400)), 0] : [0, Math.max(0, y - box.h * 0.32)];
                if (hidX || hidY)
                    go({ ...cam.current, x: cam.current.x + hidX / cam.current.z, y: cam.current.y + hidY / cam.current.z }, 500);
            }
        }
        else {
            setChosen(null);
            if (e.pointerType !== 'mouse' && view?.sky && cam.current && box)
                setHovered(groupUnder(view.sky, cam.current, box, x, y));
        }
    };
    // (React's own wheel handler can't keep the page from scrolling.)
    useEffect(() => {
        const el = layer.current;
        if (!el)
            return;
        const onWheel = (e) => {
            e.preventDefault();
            trip.current = null;
            const r = el.getBoundingClientRect();
            const by = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 0.01 : 0.0022);
            const w = wheel.current;
            wheel.current = { left: Math.max(-2, Math.min(2, w.left - by)), x: e.clientX - r.left, y: e.clientY - r.top };
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, []);
    const onKey = (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey)
            return;
        if (e.key === 'Escape') {
            setChosen(null);
            setDrawer(false);
            setAsk('');
            return;
        }
        if (e.target !== layer.current || !cam.current || !box)
            return;
        const step = 0.18 * (box.w / cam.current.z);
        const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (way)
            go({ ...cam.current, x: cam.current.x + way[0] * step, y: cam.current.y + way[1] * step }, 260);
        else if (e.key === '+' || e.key === '=')
            nudge(1.6);
        else if (e.key === '-')
            nudge(1 / 1.6);
        else if (e.key === '0')
            goHome();
        else
            return;
        e.preventDefault();
    };
    // --- changes --------------------------------------------------------------------------------------
    const patchGroup = async (id, patch) => {
        try {
            const g = await skyApi.group(id, patch);
            // Stars that go or come back have to be fetched; a name or a colour is only a name or a colour.
            if ('hidden' in patch)
                await reload();
            else
                setView((v) => (v?.sky ? { ...v, sky: { ...v.sky, groups: v.sky.groups.map((x) => (x.id === id ? g : x)) } } : v));
        }
        catch (e) {
            setError(e.message);
        }
    };
    const busy = !!job;
    const lead = companion ? firstName(companion.character.name) || 'Somebody' : null;
    const finds = inTime.length ? [...inTime].reverse().slice(0, 8) : [];
    return (_jsxs("div", { ref: boxRef, className: "relative overflow-hidden text-stone-200", style: { height: 'calc(100dvh - var(--toy-top))', background: '#080a12' }, onKeyDown: onKey, children: [_jsx("canvas", { ref: setCanvas, "aria-hidden": true, className: "absolute inset-0 h-full w-full" }), ground && (_jsx("canvas", { ref: land, width: ground.w, height: ground.h, "aria-hidden": true, className: "absolute left-0 top-0 max-w-none origin-top-left", style: { width: ground.w * ground.s, height: ground.h * ground.s, visibility: 'hidden', imageRendering: 'pixelated', willChange: 'transform' } }, `${ground.w}x${ground.h}`)), _jsx("div", { ref: layer, role: "application", "aria-label": `The night sky${lead ? `, with ${lead} beside you` : ''}. Arrow keys look about, plus and minus look closer or further, 0 shows all of it. Use Find to get to a star.`, tabIndex: 0, className: `absolute inset-0 touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300/40 ${over >= 0 ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`, onPointerDown: onDown, onPointerMove: onMove, onPointerUp: onUp, onPointerCancel: onUp, onPointerLeave: (e) => {
                    if (e.pointerType !== 'mouse' || downs.current.size)
                        return;
                    setOver(-1);
                    setHovered(-1);
                } }), _jsxs("div", { className: "pointer-events-none absolute inset-0 overflow-hidden", "aria-hidden": true, children: [groups?.map((g, i) => !g.hidden && (_jsx("span", { ref: (el) => void (el ? names.current.set(i, el) : names.current.delete(i)), className: "absolute left-0 top-0", style: { visibility: 'hidden' }, children: _jsx("span", { className: "block -translate-x-1/2 whitespace-nowrap text-[11px] tracking-[0.14em] text-stone-100", style: { textShadow: '0 0 6px #000, 0 0 2px #000' }, children: g.name }) }, g.id))), Array.from({ length: NAMES }, (_, k) => (_jsx("span", { ref: (el) => void (words.current[k] = el), className: "absolute left-0 top-0 max-w-[220px] truncate text-[11px] text-stone-200", style: { visibility: 'hidden', textShadow: '0 0 4px #000, 0 0 2px #000' } }, k))), _jsx("div", { ref: ring, className: "absolute left-0 top-0", style: { visibility: 'hidden' }, children: _jsx("div", { className: "h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border", style: { borderColor: AMBER, boxShadow: `0 0 10px ${AMBER}66` } }) }), _jsx("div", { ref: tip, className: "absolute left-0 top-0 max-w-[280px] rounded-lg bg-black/75 px-2.5 py-1 text-xs", style: { visibility: 'hidden' }, children: over >= 0 && field && (_jsxs(_Fragment, { children: [_jsx("span", { className: "line-clamp-2 break-words text-stone-50", children: field.stars.text[over] }), _jsx("span", { className: "text-stone-400", children: dayName(field.stars.at[over]) })] })) })] }), _jsx("div", { ref: bubble, role: "status", className: "pointer-events-none absolute left-0 top-0 z-10 w-max max-w-[260px] rounded-xl bg-[#fbf3df] px-3 py-2 text-[13px] leading-snug text-[#3b3226] shadow-lg", style: { fontFamily: STORY, visibility: 'hidden' }, children: remark && (_jsxs(_Fragment, { children: [_jsxs("span", { className: "sr-only", children: [lead, " says: "] }), remark.text] })) }), _jsxs("header", { className: "pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start gap-2 p-3 sm:px-5", children: [_jsxs("div", { className: "mr-auto space-y-0.5", style: { textShadow: '0 0 8px #000' }, children: [_jsxs(Link, { to: homeOf(source), className: "pointer-events-auto inline-flex items-center gap-1 text-xs text-stone-300 hover:text-white", children: [_jsx(ArrowLeft, { size: 13 }), " Classroom"] }), _jsx("h1", { className: "text-lg font-semibold text-stone-50", children: "Search Constellation" }), lead && _jsxs("p", { className: "text-xs text-stone-400", children: ["with ", lead] }), demo && (_jsxs("button", { type: "button", onClick: () => setAbout(!about), "aria-expanded": about, className: "pointer-events-auto mt-1 flex items-center gap-1.5 rounded-full border border-amber-300/50 bg-black/50 px-2.5 py-1 text-xs text-amber-100 hover:text-white", children: [_jsx(CircleHelp, { size: 13 }), " An example \u00B7 what is this?"] }))] }), field && (_jsxs("div", { className: "pointer-events-auto relative order-last w-full sm:order-none sm:w-60", children: [_jsx(Search, { size: 13, className: "absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" }), _jsx("input", { value: ask, onChange: (e) => setAsk(e.target.value), onKeyDown: (e) => {
                                    if (e.key === 'Enter' && field && box && inTime.length)
                                        go(around(field, inTime, box));
                                }, placeholder: "Find in the sky", "aria-label": "Find in the sky", className: "h-9 w-full rounded-full border border-white/10 bg-black/50 pl-8 pr-8 text-xs text-stone-100 backdrop-blur-sm focus:border-amber-300/60 focus:outline-none" }), ask && (_jsx("button", { type: "button", onClick: () => setAsk(''), "aria-label": "Stop finding", className: "absolute right-2 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-white", children: _jsx(X, { size: 13 }) })), hits && (_jsxs("div", { className: "absolute inset-x-0 top-full mt-1 rounded-xl border border-white/10 bg-[#0f1118]/90 p-1.5 text-xs backdrop-blur-md", children: [_jsx("p", { className: "px-2 py-1 text-stone-400", role: "status", children: hits.list.length === 0 ? 'Nothing by those words' : inTime.length === hits.list.length ? `${inTime.length.toLocaleString('en-US')} lit up` : `${inTime.length.toLocaleString('en-US')} in this time, ${hits.list.length.toLocaleString('en-US')} in all` }), !inTime.length && hits.list.length > 0 && (_jsx("button", { type: "button", onClick: () => setSpan(null), className: "block px-2 py-1 underline", style: { color: AMBER }, children: "Show all of time" })), _jsx("ul", { className: "max-h-48 overflow-y-auto", children: finds.map((i) => (_jsx("li", { children: _jsxs("button", { type: "button", onClick: () => goToStar(i), className: "flex w-full items-baseline gap-2 rounded px-2 py-1 text-left hover:bg-white/10", children: [_jsx("span", { className: "min-w-0 flex-1 truncate", children: field.stars.text[i] }), _jsx("span", { className: "shrink-0 text-[10px] text-stone-500", children: dayName(field.stars.at[i]) })] }) }, field.stars.id[i]))) })] }))] })), _jsxs("div", { className: "pointer-events-auto flex items-center gap-2", children: [field && (_jsxs("button", { type: "button", onClick: () => { setDrawer(!drawer); setChosen(null); setAbout(false); }, "aria-expanded": drawer, "aria-label": "Constellations", className: `${PILL} h-9 bg-black/50`, children: [_jsx(List, { size: 14 }), " ", _jsx("span", { className: "hidden md:inline", children: "Constellations" })] })), _jsx(SoundControl, { engine: sound, grows: "left" })] })] }), _jsxs("div", { className: "absolute inset-x-0 top-28 z-20 mx-auto flex w-fit max-w-[92%] flex-col items-center gap-2 empty:hidden sm:top-16", children: [(error ?? bandError) && (_jsxs("p", { role: "alert", className: "flex items-start gap-2 rounded-xl bg-[#2a1216]/90 px-3 py-2 text-xs text-red-200", children: [error ?? bandError, _jsx("button", { type: "button", onClick: () => setError(null), "aria-label": "Dismiss", children: _jsx(X, { size: 13 }) })] })), job && (_jsxs("p", { role: "status", className: "flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-xs text-stone-300", children: [_jsx(Loader2, { size: 13, className: "animate-spin" }), " ", job.progress?.message ?? 'Drawing the sky…', _jsx("button", { type: "button", onClick: stop, className: "underline hover:text-white", children: "Stop" })] })), !job && !!view?.waiting && field && (_jsxs("p", { className: "flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-xs text-stone-300", children: [view.waiting.toLocaleString('en-US'), " new ", view.waiting === 1 ? 'star isn’t' : 'stars aren’t', " in the sky yet.", _jsxs("button", { type: "button", onClick: () => draw(false), className: "underline", style: { color: AMBER }, children: ["Add ", view.waiting === 1 ? 'it' : 'them'] })] })), picture === null && _jsx("p", { className: "rounded-xl bg-black/70 px-3 py-2 text-xs text-stone-200", children: "This browser can\u2019t draw the sky (it needs WebGL). Find still works." })] }), view && !view.sky && !job && _jsx(FirstTime, { view: view, busy: busy, onDraw: () => draw(false) }), !view && !error && _jsx(Loader2, { size: 20, className: "absolute left-1/2 top-1/3 animate-spin text-stone-400", "aria-label": "Loading" }), demo && about && _jsx(AboutDemo, { own: !readOnly, onClose: () => setAbout(false) }), field && (_jsxs(_Fragment, { children: [_jsx("div", { className: "absolute bottom-28 left-3 z-20 flex flex-col gap-1.5 sm:left-5", children: [['Closer', Plus, () => nudge(1.8)], ['Further', Minus, () => nudge(1 / 1.8)], ['The whole sky', Home, goHome]].map(([label, Icon, on]) => (_jsx("button", { type: "button", onClick: on, "aria-label": label, title: label, className: "flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-black/50 text-stone-300 backdrop-blur-sm hover:text-white", children: _jsx(Icon, { size: 15 }) }, label))) }), _jsx("div", { ref: stripRef, className: "absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/70 to-transparent px-4 pb-2 pt-3 sm:px-6", children: _jsx(TimeStrip, { span: when, all: field.span, bars: bars, shown: end - first, playing: playing, onPlay: togglePlay, onChange: (s) => {
                                setPlaying(false);
                                setSpan(s);
                            } }) })] })), chosen && field && chosenAt >= 0 && groups && (_jsx(StarPanel, { told: demo ? demoStar : undefined, id: chosen, text: field.stars.text[chosenAt], groups: groups, onClose: () => setChosen(null), onOther: (id) => goToStar(field.stars.id.indexOf(id)), onGroup: goToGroup, onDeleted: () => {
                    setChosen(null);
                    void reload();
                } })), drawer && view?.sky && _jsx(GroupsPanel, { view: view, sizes: sizes, busy: busy, onClose: () => setDrawer(false), onGo: goToGroup, onPatch: demo ? undefined : patchGroup, onRedraw: demo ? undefined : () => { setDrawer(false); void draw(true); } })] }));
}
