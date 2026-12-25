import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — the sound control (a speaker to turn sound on and off, and a
 * volume slider beside it, in one small pill), shared by
 * the classroom and a student's page. Sound that was on last time is "armed":
 * the first click anywhere starts it. Once started in this visit, a page
 * starts it at once, so going from the classroom to a student keeps playing.
 * The M key turns it on and off. Until it's been on once, on this device, the
 * button pulses: there's a lot to hear, and nobody would know.
 *
 * While it's on it's only the speaker; the slider slides out under a mouse or
 * for the keyboard. With a finger, a tap brings the slider out, another on the
 * speaker mutes, and it goes in again by itself.
 */
import { useEffect, useRef, useState } from 'react';
import { Volume1, Volume2, VolumeX } from 'lucide-react';
import { getVolume, onSoundRequest, onVolume, rememberSound, setSoundLive, setVolume, soundLive, soundTried, soundWanted } from './audio';
import { AMBER } from './theme';
import { track } from './track';
/** How long the slider stays out after a finger last touched it (ms). */
const STAYS = 3000;
/** Something swelling out from behind a button and fading, over and over. (By itself, so that a host's styles needn't know of it.) */
function Pulse() {
    const ref = useRef(null);
    const still = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    useEffect(() => {
        if (still)
            return;
        const swell = ref.current?.animate?.([{ opacity: 1, transform: 'scale(0.4)' }, { opacity: 0, transform: 'scale(1)' }], { duration: 3000, easing: 'ease-out', iterations: Infinity });
        return () => swell?.cancel();
    }, [still]);
    // Behind the button (-z-10, in the control's own layers), and further out than it all round. For somebody who'd rather nothing moved, a ring.
    return _jsx("span", { ref: ref, "aria-hidden": true, "data-pulse": true, className: `pointer-events-none absolute -z-10 rounded-full ${still ? '-inset-1.5 border-2 border-white/80' : '-inset-6 bg-white opacity-0'}` });
}
/** Whether the slider is out, by what brings it out; and what the control has to listen for. */
function useOpen() {
    const root = useRef(null);
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const [dragging, setDragging] = useState(false);
    /** Brought out by a finger; counts its touches, each of which keeps it out a while longer. */
    const [touched, setTouched] = useState(0);
    const open = hovered || focused || dragging || touched > 0;
    useEffect(() => {
        if (!touched || dragging)
            return;
        const timer = setTimeout(() => setTouched(0), STAYS);
        const away = (e) => {
            if (!root.current?.contains(e.target))
                setTouched(0);
        };
        document.addEventListener('pointerdown', away, true);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('pointerdown', away, true);
        };
    }, [touched, dragging]);
    // The slider can be dragged with the mouse well outside the control.
    useEffect(() => {
        if (!dragging)
            return;
        const done = () => setDragging(false);
        window.addEventListener('pointerup', done, true);
        window.addEventListener('pointercancel', done, true);
        return () => {
            window.removeEventListener('pointerup', done, true);
            window.removeEventListener('pointercancel', done, true);
        };
    }, [dragging]);
    return {
        open,
        touch: () => setTouched((n) => n + 1),
        drag: () => setDragging(true),
        on: {
            ref: root,
            onPointerEnter: (e) => e.pointerType === 'mouse' && setHovered(true),
            onPointerLeave: () => setHovered(false),
            onFocus: (e) => setFocused(e.target.matches(':focus-visible')),
            onBlur: () => setFocused(false),
        },
    };
}
export function SoundControl({ engine, onChange, listeningLabel = 'Listening · mute', grows = 'right' }) {
    const [on, setOn] = useState(false);
    const [armed, setArmed] = useState(false);
    const [volume, setVol] = useState(getVolume());
    useEffect(() => onVolume(setVol), []);
    const turn = (next) => {
        setOn(next);
        onChange?.(next);
    };
    // Carry on, or wait for the first click, as last time.
    useEffect(() => {
        if (!soundWanted())
            return;
        if (soundLive()) {
            engine.start();
            turn(true);
        }
        else
            setArmed(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [engine]);
    useEffect(() => {
        if (!armed)
            return;
        const start = () => {
            track('Sound on', { by: 'first click' });
            engine.start();
            setSoundLive(true);
            turn(true);
            setArmed(false);
        };
        document.addEventListener('pointerdown', start, { once: true });
        return () => document.removeEventListener('pointerdown', start);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [armed, engine]);
    const toggle = (by, e) => {
        e?.stopPropagation();
        // (Waiting for the first click isn't being on: this may be that click.)
        if (on) {
            track('Sound off', { by });
            engine.stop();
            setSoundLive(false);
            rememberSound(false);
            turn(false);
        }
        else
            startSound(by);
    };
    const startSound = (by) => {
        track('Sound on', { by });
        engine.start();
        setSoundLive(true);
        rememberSound(true);
        setArmed(false);
        turn(true);
    };
    // A play button pressed with the sound off turns it on (the engine already knows where to start).
    const onRef = useRef(on);
    onRef.current = on;
    useEffect(() => onSoundRequest((by) => {
        if (!onRef.current)
            startRef.current(by);
    }), []);
    // "m" mutes and unmutes (not while typing, nor with a modifier held).
    const toggleRef = useRef(toggle);
    toggleRef.current = toggle;
    const startRef = useRef(startSound);
    startRef.current = startSound;
    useEffect(() => {
        const onKey = (e) => {
            if (e.key !== 'm' && e.key !== 'M')
                return;
            if (e.ctrlKey || e.metaKey || e.altKey || e.repeat)
                return;
            const t = e.target;
            if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))
                return;
            e.preventDefault();
            toggleRef.current('M key');
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);
    const { open, touch, drag, on: listeners } = useOpen();
    /** With sound on, a finger that finds only the speaker brings the slider out, and doesn't mute. */
    const opens = useRef(false);
    const slider = !on || open;
    const inviting = !on && !soundTried();
    const pct = Math.round(volume * 100);
    const Icon = !on ? VolumeX : volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
    // One pill: the speaker turns sound on and off; the slider beside it sets the volume, for when it's off, too.
    return (_jsxs("div", { ...listeners, className: `isolate flex h-10 items-center rounded-full border bg-black/60 px-1 text-xs shadow-lg sm:h-12 sm:px-1.5 sm:text-sm backdrop-blur-sm transition-opacity duration-300 ${grows === 'left' ? 'flex-row-reverse' : ''} ${on ? `border-amber-300/70 text-amber-200 ${open ? '' : 'opacity-60'}` : 'border-white/30 text-stone-100'}`, onPointerDown: (e) => e.stopPropagation(), title: `Volume ${pct}% · M to ${on ? 'mute' : 'listen'}`, children: [_jsxs("span", { className: "relative flex", children: [inviting && _jsx(Pulse, {}), _jsxs("button", { type: "button", onPointerDown: (e) => void (opens.current = e.pointerType !== 'mouse' && on && !open), onClick: (e) => {
                            if (opens.current)
                                touch();
                            else
                                toggle('button', e);
                            opens.current = false;
                        }, "aria-pressed": on, "aria-label": on ? listeningLabel : armed ? 'Click anywhere to listen' : 'Click to listen', "aria-keyshortcuts": "M", className: `flex h-8 items-center gap-1.5 rounded-full px-2 font-semibold sm:h-9 sm:px-2.5 ${on ? 'hover:bg-amber-300/15' : inviting ? 'text-stone-900 hover:brightness-110' : 'bg-white/10 hover:bg-white/20'}`, style: inviting ? { background: AMBER } : undefined, children: [_jsx(Icon, { className: "h-[18px] w-[18px] sm:h-[22px] sm:w-[22px]" }), !on && _jsx("span", { children: "Listen" })] })] }), _jsx("div", { className: `flex h-8 items-center overflow-hidden transition-[width,opacity] duration-300 motion-reduce:transition-none ${slider ? 'w-[84px] sm:w-[138px]' : 'w-0 opacity-0'}`, children: _jsx("input", { type: "range", min: 0, max: 100, step: 1, value: pct, onPointerDown: (e) => {
                        if (e.pointerType !== 'mouse')
                            touch();
                        drag();
                    }, onChange: (e) => setVolume(Number(e.target.value) / 100), "aria-label": "Volume", "aria-valuetext": `${pct}%`, className: `mx-2.5 h-1.5 w-16 shrink-0 cursor-pointer sm:mx-[13px] sm:h-2 accent-amber-300 transition-opacity sm:w-28 ${on ? '' : 'opacity-60 hover:opacity-100 focus-visible:opacity-100'}` }) }), _jsxs("span", { className: "sr-only", children: [pct, "%"] })] }));
}
