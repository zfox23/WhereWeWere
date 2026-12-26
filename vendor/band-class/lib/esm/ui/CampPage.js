import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Camp — at a camp. The scene fills the window and is wider than it:
 * drag to look along it, or walk one of your characters (tap where they
 * should go) and it follows them. One song plays for the whole camp, from
 * the speakers on the stage.
 * Tap a character for their card, what you have in common, and to talk.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookText, Eye, Footprints, MessageCircle, Users, UsersRound, X } from 'lucide-react';
import { LINE_MS } from '../core/people';
import { CAMP_H, CAMP_W, spotById } from '../core/camp/ground';
import { SONG_MS, TURN_MS, turnAt } from '../core/camp/jam';
import { sightsAt } from '../core/camp/sights';
import { besides, canTalk, everyoneAt, gatherings } from '../core/camp/wander';
import { hourOf } from './art/classroom';
import { BODY_H, BODY_W } from './art/figure';
import { musicOf, newVisit, touch as touchThing } from './art/stage';
import { campApi } from './api';
import { CampAudio, unheard } from './campAudio';
import { CampCard, CampDrawer } from './CampPanels';
import { devicePixelRatio, useBoxSize } from './fit';
import { firstName } from './format';
import { bandHost, isExported } from './host';
import { CampIntroduction } from './Introduction';
import { campNote } from './introStore';
import { Painter } from './painter';
import { Picture } from './Picture';
import { heardOf } from './shot';
import { MAIN_BUTTON, PILL } from './Plain';
import { SoundControl } from './SoundControl';
import { AMBER, STORY } from './theme';
import { SOMEONE_ELSES, UNRECORDED, track, useTrackOnce } from './track';
import { useCamp } from './useCamp';
/** The least of the camp shown across, in art px, however narrow the window. */
const LEAST_W = 250;
/** A drag, rather than a tap (CSS px). */
const DRAG = 8;
/** How long one's character keeps trying to walk up to someone who's on the move. */
const CHASE_MS = 45_000;
const visits = new Map();
const visitOf = (id) => {
    let v = visits.get(id);
    if (!v)
        visits.set(id, (v = newVisit()));
    return v;
};
const activeKey = (id) => `band.camp.${id}.walking`;
export default function CampPage() {
    const { campId = '' } = useParams();
    const { base, usePageTitle } = bandHost();
    const camp = useCamp(campId);
    const { view, cast, keys, now, steers, here, talks, opinions, walk } = camp;
    // A copy of it: to walk round, look at and listen to.
    const copy = isExported();
    usePageTitle(view?.name ?? 'Band Camp');
    const trackOnce = useTrackOnce(campId);
    const people = useMemo(() => new Map((view?.people ?? []).map((p) => [p.id, p])), [view]);
    const mine = useMemo(() => cast.filter((c) => c.card.person_id === view?.me), [cast, view]);
    // Whom one is walking (remembered, for next time).
    const [active, setActiveState] = useState(() => {
        try {
            return localStorage.getItem(activeKey(campId));
        }
        catch {
            return null;
        }
    });
    const walker = mine.find((c) => c.card.key === active) ?? mine[0] ?? null;
    const walkerKey = walker?.card.key ?? null;
    const setActive = (key) => {
        setActiveState(key);
        following.current = true;
        try {
            localStorage.setItem(activeKey(campId), key);
        }
        catch {
            /* private mode */
        }
    };
    const [chosen, setChosen] = useState(null);
    const [hovered, setHovered] = useState(null);
    const [drawer, setDrawer] = useState(null);
    const [note, setNote] = useState(null);
    const [heard, setHeard] = useState(null);
    const [listening, setListening] = useState(false);
    useEffect(() => {
        if (!note)
            return;
        const t = setTimeout(() => setNote(null), 6000);
        return () => clearTimeout(t);
    }, [note]);
    // Nobody brought yet: that comes first.
    const asked = useRef(false);
    useEffect(() => {
        if (!view || asked.current)
            return;
        asked.current = true;
        if (!isExported() && !view.characters.some((c) => c.person_id === view.me))
            setDrawer('bring');
    }, [view]);
    // --- the picture --------------------------------------------------------------------
    const [boxRef, box] = useBoxSize();
    const { scale, w, h } = useMemo(() => {
        if (!box || !box.w || !box.h)
            return { scale: 2, w: 480, h: CAMP_H };
        const dpr = devicePixelRatio();
        let s = Math.min(box.h / CAMP_H, box.w / LEAST_W);
        // Never wider than the camp; whole device pixels where it can be.
        s = Math.max(s, box.w / CAMP_W);
        if (s * dpr >= 2 && Math.floor(s * dpr) / dpr >= box.w / CAMP_W)
            s = Math.floor(s * dpr) / dpr;
        return { scale: s, w: Math.min(CAMP_W, Math.ceil(box.w / s)), h: Math.max(CAMP_H, Math.ceil(box.h / s)) };
    }, [box]);
    const visit = visitOf(campId);
    const [rev, setRev] = useState(0);
    const [hour, setHour] = useState(() => hourOf(new Date()));
    useEffect(() => {
        const t = setInterval(() => setHour(hourOf(new Date())), 60_000);
        return () => clearInterval(t);
    }, []);
    const lit = visit.time ?? hour;
    /** How much sky there is over the camp as it's laid out. */
    const top = Math.max(0, Math.round(h) - CAMP_H);
    // It's painted off the page, and again when something's been switched, or someone comes or goes.
    const painter = useRef(null);
    useEffect(() => {
        const p = (painter.current = new Painter());
        return () => p.end();
    }, []);
    const paintedFor = useRef(0);
    useEffect(() => {
        void painter.current?.set({ kind: 'camp', hour: lit, h, flipped: { ...visit.flipped }, cast: cast.map(({ card, character, palette }) => ({ key: card.key, character, palette })) }, 0, paintedFor.current !== h);
        paintedFor.current = h;
    }, [h, lit, rev, visit, cast]);
    const things = useRef([]);
    // --- the sound ----------------------------------------------------------------------
    const audio = useMemo(() => new CampAudio(now), [now]);
    useEffect(() => () => audio.destroy(), [audio]);
    const cam = useRef(Math.round(CAMP_W / 4));
    const following = useRef(true);
    const everyone = useRef(new Map());
    const turn = useRef(null);
    /** What the camp is playing. A song that has begun is played out, whoever comes or goes, unless its player does. */
    const players = useMemo(() => cast.map((c) => ({ key: c.card.key, mood: c.card.mood, songs: c.card.songs.filter((s) => s.preview).map((s) => s.song_key) })), [cast]);
    const turnNow = useCallback((t) => {
        const held = turn.current;
        if (held && t >= held.from && t < held.from + TURN_MS && players.some((p) => p.key === held.player))
            return held;
        return (turn.current = view ? turnAt(view.seed, players, t) : null);
    }, [view, players]);
    const nextTurn = useMemo(() => {
        let of = null;
        let next = null;
        return (now) => {
            if (now !== of) {
                of = now;
                next = now && view ? turnAt(view.seed, players, now.from + TURN_MS) : null;
            }
            return next;
        };
    }, [view, players]);
    // --- a frame --------------------------------------------------------------------------
    const labels = useRef(new Map());
    const bubble = useRef(null);
    const [speech, setSpeech] = useState(null);
    const speechRef = useRef(speech);
    speechRef.current = speech;
    const walkerRef = useRef(walkerKey);
    walkerRef.current = walkerKey;
    const pick = useRef({ hovered: null, chosen: null });
    pick.current = { hovered, chosen };
    const lastLook = useRef(null);
    /** Whether whoever's being walked has been found: the first time, one's there at once. */
    const arrived = useRef(false);
    /** Everyone's places at this moment, and where one's looking: gliding after them, as often as the screen refreshes. */
    const look = useCallback((still, clock) => {
        const t = now();
        const dt = lastLook.current === null ? 0 : Math.min(0.25, clock - lastLook.current);
        lastLook.current = clock;
        const at = view ? everyoneAt(view.seed, keys, t, steers.current) : new Map();
        everyone.current = at;
        // Where one's looking: after whoever's being walked, or where it was dragged to.
        const me = walkerRef.current ? at.get(walkerRef.current) : undefined;
        if (me && following.current) {
            const goal = me.x - w / 2;
            cam.current += still || !arrived.current ? goal - cam.current : (goal - cam.current) * (1 - Math.exp(-dt * 2.3));
            arrived.current = true;
        }
        cam.current = Math.max(0, Math.min(CAMP_W - w, cam.current));
        const x0 = cam.current;
        // Names, and what's being said, go with them.
        for (const [key, el] of labels.current) {
            const p = at.get(key);
            if (p)
                el.style.transform = `translate(-50%, 0) translate(${(p.x - x0) * scale}px, ${(p.y + 5 + top) * scale}px)`;
        }
        const said = speechRef.current && at.get(speechRef.current.key);
        if (said && bubble.current) {
            const half = Math.min(130, (w * scale) / 2 - 8);
            const x = Math.max(half + 8, Math.min(w * scale - half - 8, (said.x - x0) * scale));
            bubble.current.style.transform = `translate(-50%, -100%) translate(${x}px, ${Math.max(150, (said.y - BODY_H - 8 + top) * scale)}px)`;
        }
        return { camera: { ox: 0, oy: 0, pan: x0, scale }, from: 'all', to: null, k: 0 };
    }, [view, keys, now, steers, w, scale, top]);
    const shot = useCallback((still) => {
        const t = now();
        const clock = performance.now() / 1000;
        const at = everyone.current;
        const x0 = Math.round(cam.current);
        const spotOf = new Map([...gatherings(at)].flatMap(([spot, there]) => there.map((k) => [k, spot])));
        const playing = turnNow(t);
        // One hears it from the middle of what one sees, so that it always sounds from where it looks to be.
        const ear = { x: x0 + w / 2, y: 250 };
        const me = walkerRef.current ? at.get(walkerRef.current) : undefined;
        const said = speechRef.current && speechRef.current.text !== '…' ? at.get(speechRef.current.key) : undefined;
        const seen = !!said && said.x >= x0 && said.x <= x0 + w;
        audio.set(playing, nextTurn(playing), seen, ear);
        audio.setAround({
            time: lit,
            fire: !visit.flipped.campfire,
            crowd: [...spotOf.values()].filter((s) => s === 'stage').length,
            talking: seen && said && speechRef.current ? { key: speechRef.current.key, text: speechRef.current.text, x: said.x, y: said.y } : null,
            walker: me ? { x: me.x, y: me.y, walking: me.dir !== 0 } : null,
        });
        const quiet = musicOf(null, still ? 0 : clock, visit.poked);
        // Between songs, everyone takes a breath.
        const song = !still && playing && t < playing.from + SONG_MS ? (audio.hearing() ?? unheard(playing, t)) : null;
        const music = song ? musicOf(song, clock) : quiet;
        const campers = cast.flatMap(({ card }) => {
            const where = at.get(card.key);
            if (!where)
                return [];
            const spot = spotOf.get(card.key);
            const middle = spot ? spotById(spot).at[0] : where.x;
            return [{
                    key: card.key,
                    where,
                    music: heardOf(spot ? music : quiet),
                    look: Math.abs(middle - where.x) < 20 ? 0 : middle < where.x ? -1 : 1,
                    playing: !!song && playing?.player === card.key,
                }];
        });
        const place = still ? quiet : musicOf(song, clock, visit.poked, visit.flow);
        return {
            kind: 'camp',
            sights: view ? sightsAt(view.seed, t, lit) : [],
            music: heardOf(place),
            poked: { ...visit.poked },
            x0,
            w,
            campers,
            hovered: pick.current.hovered ?? pick.current.chosen,
            mine: walkerRef.current && steers.current.get(walkerRef.current)?.until === null ? walkerRef.current : null,
        };
    }, [view, lit, cast, now, audio, w, turnNow, nextTurn, visit]);
    const scenes = useMemo(() => ({ painter, look, shot, touch: (z) => void (things.current = z) }), [look, shot]);
    // What's heard, in words; and whose line it is, in a conversation being told.
    const songs = useMemo(() => new Map(cast.flatMap((c) => c.card.songs.map((s) => [s.song_key, s]))), [cast]);
    useEffect(() => {
        const timer = setInterval(() => {
            const on = audio.playing ? turn.current : null;
            const song = on && songs.get(on.song);
            const who = on && cast.find((c) => c.card.key === on.player);
            setHeard((h0) => {
                if (!song || !who)
                    return null;
                const next = { title: song.title, artist: song.artists.join(', '), whose: who.card.name ? firstName(who.card.name) : 'someone' };
                return h0 && h0.title === next.title && h0.whose === next.whose ? h0 : next;
            });
            const t = now();
            const talk = talks.find((x) => x.status === 'writing' || (x.told_at !== null && t - x.told_at < x.lines.length * LINE_MS));
            let next = null;
            if (talk?.status === 'writing') {
                const by = Math.floor(t / 1600) % 2 ? talk.a : talk.b;
                next = { ...by, text: '…' };
            }
            else if (talk) {
                const line = talk.lines[Math.max(0, Math.floor((t - talk.told_at) / LINE_MS))];
                if (line)
                    next = { ...talk[line.by], text: line.text };
            }
            setSpeech((s) => (s?.key === next?.key && s?.text === next?.text ? s : next));
        }, 250);
        return () => clearInterval(timer);
    }, [audio, songs, cast, talks, now]);
    // --- walking ----------------------------------------------------------------------------
    const chase = useRef(null);
    const walkTo = useCallback((x, y) => {
        const me = cast.find((c) => c.card.key === walkerRef.current);
        if (!me)
            return;
        following.current = true;
        walk(me.card.member_id, x, y).then((s) => steers.current.set(me.card.key, s), (e) => setNote(e.message));
    }, [walk, cast, steers]);
    const release = () => {
        track('Let them wander');
        chase.current = null;
        void camp.release().catch(() => { });
    };
    const [walkingUp, setWalkingUp] = useState(false);
    const startTalk = useCallback((mineKey, other) => {
        setWalkingUp(false);
        campApi.talk(campId, mineKey, other).then(() => setChosen(null), (e) => setNote(e.message));
    }, [campId]);
    /** Walk up to them (as often as it takes), then get talking. */
    const talkTo = (other) => {
        if (!walkerKey)
            return;
        chase.current = { mine: walkerKey, other, since: Date.now(), last: 0 };
        setWalkingUp(true);
    };
    useEffect(() => {
        const timer = setInterval(() => {
            const c = chase.current;
            if (!c)
                return setWalkingUp(false);
            const [me, them] = [everyone.current.get(c.mine), everyone.current.get(c.other)];
            if (!me || !them || c.mine !== walkerRef.current || Date.now() - c.since > CHASE_MS) {
                chase.current = null;
                if (me && them)
                    setNote('They’re hard to catch up with. Try again when they’ve stopped.');
                return;
            }
            if (canTalk(me, them) && me.dir === 0 && them.dir === 0) {
                chase.current = null;
                startTalk(c.mine, c.other);
            }
            else if (Date.now() - c.last > 1800 && (me.dir === 0 || them.dir !== 0)) {
                c.last = Date.now();
                walkTo(...besides(them, me));
            }
        }, 300);
        return () => clearInterval(timer);
    }, [startTalk, walkTo]);
    // --- pointer ------------------------------------------------------------------------------
    const drag = useRef(null);
    const toArt = (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        return { x: cam.current + ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h - top };
    };
    const camperAt = (x, y) => {
        let best = null;
        let front = -Infinity;
        for (const [key, p] of everyone.current)
            if (Math.abs(x - p.x) < BODY_W / 2 && y < p.y + 4 && y > p.y - BODY_H && p.y > front)
                [best, front] = [key, p.y];
        return best;
    };
    const thingAt = (x, y) => things.current.filter((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h).sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? null;
    if (camp.over || (camp.error && !view))
        return (_jsxs("div", { className: "mx-auto max-w-lg space-y-4 px-6 py-24 text-center", children: [_jsx("p", { style: { fontFamily: STORY }, children: camp.over ? 'You’re not at this camp any more.' : camp.error }), _jsx(Link, { to: `${base}/camp`, className: "underline", style: { color: AMBER }, children: "Your camps" })] }));
    if (!view)
        return _jsx("p", { className: "p-10 text-center text-stone-500", children: "Down the track to the lake\u2026" });
    /** For their owner to know of: other people's go unnamed. */
    const calledFor = (key) => {
        const c = cast.find((x) => x.card.key === key)?.card;
        return c?.person_id === view.me ? c.name || 'No name yet' : SOMEONE_ELSES;
    };
    const tap = (key) => {
        track('Character tapped', { character: calledFor(key) });
        setChosen(key);
    };
    const walkAs = (key) => {
        if (key !== walkerKey)
            track('Character chosen to walk', { character: calledFor(key) });
        setActive(key);
    };
    const chosenOne = cast.find((c) => c.card.key === chosen) ?? null;
    const openTab = (tab) => {
        if (tab === 'journal' && drawer !== tab)
            track('Journal opened');
        setDrawer(tab);
    };
    const steered = walkerKey ? steers.current.get(walkerKey)?.until === null : false;
    const writing = talks.some((t) => t.status === 'writing');
    const all = [
        { id: 'people', label: `${here.length || 1} here`, icon: _jsx(Users, { size: 14 }) },
        { id: 'bring', label: 'Your characters', icon: _jsx(UsersRound, { size: 14 }) },
        { id: 'opinions', label: 'Who’s who', icon: _jsx(Eye, { size: 14 }) },
        { id: 'journal', label: 'Journal', icon: _jsx(BookText, { size: 14 }) },
    ];
    const tabs = copy ? all.filter((t) => t.id === 'journal' && talks.length > 0) : all;
    return (_jsxs("div", { className: "relative overflow-hidden", style: { height: 'calc(100dvh - var(--toy-top))', background: '#101542' }, children: [_jsx("div", { ref: boxRef, "aria-hidden": true, className: "pointer-events-none invisible absolute inset-0" }), _jsx(Picture, { width: w, height: h, scenes: scenes, label: `${view.name}: ${cast.length} character${cast.length === 1 ? '' : 's'} by a lake`, className: "absolute bottom-0 left-0 select-none", style: { width: w * scale, height: h * scale, touchAction: 'none', cursor: hovered ? 'pointer' : 'default' }, onPointerDown: (e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    drag.current = { x: e.clientX, cam: cam.current, moved: false };
                }, onPointerMove: (e) => {
                    const d = drag.current;
                    if (d && e.buttons) {
                        if (Math.abs(e.clientX - d.x) > DRAG)
                            d.moved = true;
                        if (d.moved) {
                            following.current = false;
                            trackOnce('Looked around', { room: 'Band Camp' });
                            cam.current = d.cam - (e.clientX - d.x) / scale;
                        }
                        return;
                    }
                    const pt = toArt(e);
                    setHovered(camperAt(pt.x, pt.y));
                }, onPointerLeave: () => setHovered(null), onClick: (e) => {
                    const moved = drag.current?.moved;
                    drag.current = null;
                    if (moved)
                        return;
                    const pt = toArt(e);
                    const who = camperAt(pt.x, pt.y);
                    if (who) {
                        tap(who);
                        return;
                    }
                    const thing = thingAt(pt.x, pt.y);
                    if (thing) {
                        track('Object touched', { object: thing.id, room: 'Band Camp' });
                        touchThing(visit, thing, lit, performance.now() / 1000);
                        if (thing.kind !== 'poke')
                            setRev((v) => v + 1);
                        return;
                    }
                    setChosen(null);
                    chase.current = null;
                    if (walker) {
                        trackOnce('Walked a character', { character: calledFor(walker.card.key) });
                        walkTo(pt.x, pt.y);
                    }
                } }), _jsxs("div", { className: "pointer-events-none absolute inset-0 overflow-hidden", children: [cast.map(({ card }) => (_jsx("button", { type: "button", ref: (el) => {
                            if (el)
                                labels.current.set(card.key, el);
                            else
                                labels.current.delete(card.key);
                        }, onClick: () => tap(card.key), onFocus: () => setHovered(card.key), onBlur: () => setHovered(null), "aria-label": `${card.name || 'A student with no name yet'}, ${people.get(card.person_id)?.name ?? 'someone'}’s`, className: `${UNRECORDED} pointer-events-auto absolute left-0 top-0 max-w-[96px] truncate rounded px-1 text-[11px] font-semibold leading-tight text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 [text-shadow:0_1px_2px_rgba(10,8,26,0.95),0_0_4px_rgba(10,8,26,0.8)]`, style: { color: card.person_id === view.me ? '#ffe9ae' : undefined }, children: card.name ? firstName(card.name) : '?' }, card.key))), speech && (_jsx("div", { ref: bubble, "aria-hidden": true, className: `${UNRECORDED} absolute left-0 top-0 z-10 w-max max-w-[260px] rounded-xl bg-[#fbf3df] px-3 py-2 text-[13px] leading-snug text-[#3b3226] shadow-lg`, style: { fontFamily: STORY, transform: 'translate(-9999px, 0)' }, children: speech.text }))] }), _jsx("p", { className: `sr-only ${UNRECORDED}`, "aria-live": "polite", children: speech && speech.text !== '…' ? `${speech.name}: ${speech.text}` : '' }), _jsxs("header", { className: "absolute inset-x-0 top-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 bg-black/50 px-4 py-2 backdrop-blur-sm sm:px-6", children: [_jsx(Link, { to: copy ? base : `${base}/camp`, "aria-label": copy ? 'The classroom' : 'Your camps', onClick: () => copy && track('Classroom opened', { from: 'Band Camp' }), className: "text-stone-300 hover:text-white", children: _jsx(ArrowLeft, { size: 16 }) }), _jsx("h1", { className: "min-w-0 flex-1 truncate text-base font-semibold text-stone-50", children: view.name }), _jsx(SoundControl, { engine: audio, onChange: setListening, grows: "left" }), _jsx("div", { className: "flex gap-2", children: tabs.map((t) => (_jsxs("button", { type: "button", className: PILL, "aria-pressed": drawer === t.id, "aria-label": t.label, onClick: () => openTab(drawer === t.id ? null : t.id), children: [t.icon, " ", _jsx("span", { className: "hidden sm:inline", children: t.label })] }, t.id))) }), copy && (_jsxs("p", { className: "basis-full text-xs leading-snug text-stone-300", style: { fontFamily: STORY }, children: [!campNote() && 'Band Camp is where characters from different people’s lives in music meet. ', mine.length > 0 && 'Tap the ground to walk one of them about, or', " ", mine.length > 0 ? 'tap' : 'Tap', " anyone to see who they are."] }))] }), _jsxs("div", { className: "pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-3 pb-3", children: [note && (_jsx("p", { role: "alert", className: "pointer-events-auto rounded bg-black/75 px-3 py-1.5 text-center text-xs text-amber-100", children: note })), listening && heard && (_jsxs("p", { className: `${UNRECORDED} max-w-full truncate rounded bg-black/55 px-3 py-1 text-xs text-stone-200`, children: ["\u266A ", heard.title, " \u00B7 ", heard.artist, " ", _jsxs("span", { className: "text-stone-400", children: ["(", heard.whose, "\u2019s)"] })] })), mine.length > 0 && (_jsxs("div", { className: "pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full bg-black/55 p-1.5", role: "group", "aria-label": "Whom you\u2019re walking", children: [mine.map(({ card }) => (_jsx("button", { type: "button", "aria-pressed": card.key === walkerKey, onClick: () => walkAs(card.key), className: `shrink-0 rounded-full px-3 py-1 text-xs ${card.key === walkerKey ? 'bg-amber-300 font-semibold text-stone-900' : 'text-stone-200 hover:bg-white/10'}`, children: card.name ? firstName(card.name) : 'No name yet' }, card.key))), steered && (_jsxs("button", { type: "button", onClick: release, title: "Back to wandering by themselves", className: "flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs text-stone-300 hover:bg-white/10", children: [_jsx(Footprints, { size: 13 }), " Let them wander"] }))] }))] }), copy && _jsx(CampIntroduction, {}), chosenOne && (_jsx(CampCard, { camp: view, who: chosenOne.card, person: people.get(chosenOne.card.person_id) ?? null, mine: walker?.card ?? null, opinions: opinions, onClose: () => {
                    setChosen(null);
                    chase.current = null;
                }, actions: _jsxs(_Fragment, { children: [chosenOne.card.person_id === view.me && (_jsxs("button", { type: "button", className: MAIN_BUTTON, disabled: chosen === walkerKey, onClick: () => walkAs(chosenOne.card.key), children: [_jsx(Footprints, { size: 14 }), " ", chosen === walkerKey ? 'You’re walking them' : 'Walk them'] })), walker && view.can_talk && chosen !== walkerKey && (_jsxs("button", { type: "button", className: MAIN_BUTTON, disabled: writing || walkingUp, onClick: () => talkTo(chosenOne.card.key), children: [_jsx(MessageCircle, { size: 14 }), " ", walkingUp ? 'Walking over…' : writing ? 'Somebody’s talking' : `Talk, as ${walker.card.name ? firstName(walker.card.name) : 'yours'}`] }))] }) })), drawer && (_jsxs("aside", { className: `${UNRECORDED} absolute bottom-0 right-0 top-0 z-30 flex w-full max-w-[430px] flex-col border-l border-white/10 bg-[#15131b]/95 backdrop-blur-md`, "aria-label": tabs.find((t) => t.id === drawer)?.label, children: [_jsxs("div", { className: "flex items-center gap-2 border-b border-white/10 px-3 py-2", children: [_jsx("div", { className: "flex min-w-0 flex-1 items-center gap-1 overflow-x-auto", children: tabs.map((t) => (_jsxs("button", { type: "button", "aria-pressed": drawer === t.id, onClick: () => openTab(t.id), className: `flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${drawer === t.id ? 'bg-white/15 text-white' : 'text-stone-400 hover:text-white'}`, children: [t.icon, " ", t.label] }, t.id))) }), _jsx("button", { type: "button", onClick: () => setDrawer(null), "aria-label": "Close", className: "p-1 text-stone-400 hover:text-white", children: _jsx(X, { size: 16 }) })] }), _jsx("div", { className: "flex-1 overflow-y-auto px-4 py-4", children: _jsx(CampDrawer, { tab: drawer, camp: view, cast: cast, here: here, talks: talks, opinions: opinions, walking: walkerKey, onAsked: camp.setOpinions, onChanged: camp.reload, onDone: () => setDrawer(null) }) })] }))] }));
}
