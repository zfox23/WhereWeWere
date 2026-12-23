import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — the sound control (a speaker to turn sound on and off, and a
 * volume slider beside it, in one small pill), shared by
 * the classroom and a student's page. Sound that was on last time is "armed":
 * the first click anywhere starts it. Once started in this visit, a page
 * starts it at once, so going from the classroom to a student keeps playing.
 * The M key turns it on and off.
 */
import { useEffect, useRef, useState } from 'react';
import { Volume1, Volume2, VolumeX } from 'lucide-react';
import { getVolume, onSoundRequest, onVolume, rememberSound, setSoundLive, setVolume, soundLive, soundWanted } from './audio';
export function SoundControl({ engine, onChange, listeningLabel = 'Listening · mute' }) {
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
            engine.start();
            setSoundLive(true);
            turn(true);
            setArmed(false);
        };
        document.addEventListener('pointerdown', start, { once: true });
        return () => document.removeEventListener('pointerdown', start);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [armed, engine]);
    const toggle = (e) => {
        e?.stopPropagation();
        // (Waiting for the first click isn't being on: this may be that click.)
        if (on) {
            engine.stop();
            setSoundLive(false);
            rememberSound(false);
            turn(false);
        }
        else
            startSound();
    };
    const startSound = () => {
        engine.start();
        setSoundLive(true);
        rememberSound(true);
        setArmed(false);
        turn(true);
    };
    // A play button pressed with the sound off turns it on (the engine already knows where to start).
    const onRef = useRef(on);
    onRef.current = on;
    useEffect(() => onSoundRequest(() => {
        if (!onRef.current)
            startRef.current();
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
            toggleRef.current();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);
    const pct = Math.round(volume * 100);
    const Icon = !on ? VolumeX : volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
    // One pill: the speaker turns sound on and off; the slider beside it sets the volume, for when it's off, too.
    return (_jsxs("div", { className: `flex h-10 items-center gap-2 rounded-full border bg-black/60 pl-1 pr-3 text-xs shadow-lg sm:h-12 sm:gap-2.5 sm:pl-1.5 sm:pr-4 sm:text-sm backdrop-blur-sm transition-opacity duration-300 ${on ? 'border-amber-300/70 text-amber-200 opacity-60 hover:opacity-100 active:opacity-100 [&:has(:focus-visible)]:opacity-100' : 'border-white/30 text-stone-100'}`, onPointerDown: (e) => e.stopPropagation(), title: `Volume ${pct}% · M to ${on ? 'mute' : 'listen'}`, children: [_jsxs("button", { type: "button", onClick: toggle, "aria-pressed": on, "aria-label": on ? listeningLabel : armed ? 'Click anywhere to listen' : 'Click to listen', "aria-keyshortcuts": "M", className: `flex h-8 items-center gap-1.5 rounded-full px-2 font-semibold sm:h-9 sm:px-2.5 ${on ? 'hover:bg-amber-300/15' : 'bg-white/10 hover:bg-white/20'}`, children: [_jsx(Icon, { className: "h-[18px] w-[18px] sm:h-[22px] sm:w-[22px]" }), !on && _jsx("span", { children: "Listen" })] }), _jsx("input", { type: "range", min: 0, max: 100, step: 1, value: pct, onChange: (e) => setVolume(Number(e.target.value) / 100), "aria-label": "Volume", "aria-valuetext": `${pct}%`, className: `h-1.5 w-16 cursor-pointer sm:h-2 accent-amber-300 transition-opacity sm:w-28 ${on ? '' : 'opacity-60 hover:opacity-100 focus-visible:opacity-100'}` }), _jsxs("span", { className: "sr-only", children: [pct, "%"] })] }));
}
