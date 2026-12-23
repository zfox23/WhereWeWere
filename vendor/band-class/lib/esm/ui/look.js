/**
 * Band Class — looking around a student's room: where the cursor is, how far
 * a finger has dragged, or how the phone is tilted says how far along to
 * look, and the view glides there. The student strolls after it, so they're
 * always in the picture. All in art px; pure, but for `useTilt`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { STAND } from './art/stage';
/** How far it swings to each side: a quarter of what can be seen, and no more than this (px). */
const SWING = 0.25;
const MOST = 165;
/** `freeW`: how much of the picture's width (CSS px, from its left) is clear. */
export function outlook(fit, freeW) {
    const clear = Math.min(fit.w, freeW / fit.scale);
    const reach = Math.round(Math.min(MOST, clear * SWING));
    return {
        view: { w: fit.w, h: fit.h, ox: fit.ox, oy: fit.oy },
        world: { w: fit.w + reach * 2, h: fit.h, ox: fit.ox + reach, oy: fit.oy, reach },
        free: { from: -fit.ox, to: clear - fit.ox },
        reach,
    };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Where the cursor looks to: `x` across the clear part (0..1). Near the middle, straight ahead; at its edges, as far as there is. */
export function cursorLooks(x, reach) {
    const u = clamp(x * 2 - 1, -1, 1);
    const v = Math.max(0, Math.abs(u) - 0.1) / 0.85;
    return Math.sign(u) * Math.min(1, v) ** 1.3 * reach;
}
/** How far a phone turned by `degrees` from how it was held looks. */
export const tiltLooks = (degrees, reach) => clamp(Math.max(0, Math.abs(degrees) - 1.5) / 22, 0, 1) * Math.sign(degrees) * reach;
/** From `now` toward `to`, `dt` seconds on. */
export const glide = (now, to, dt, slow = 0.16) => (Math.abs(to - now) < 0.3 ? to : now + (to - now) * (1 - Math.exp(-dt / slow)));
/** Room for them at the picture's edge. */
const ELBOW = 44;
/** Where the student is, with the view `pan` px along: at home if that's in the picture, else as near to it as is. */
export function strollTo(o, pan, was) {
    const [from, to] = [o.free.from + pan + ELBOW, o.free.to + pan - ELBOW];
    const x = from > to ? (from + to) / 2 : clamp(STAND[0], from, to);
    const along = x - STAND[0];
    const d = along - was;
    return { along, walk: Math.abs(d) < 0.35 ? 0 : d > 0 ? 1 : -1, stride: Math.floor(Math.abs(x) * 0.32) };
}
export const viewOf = (o, pan) => ({ ...o.view, pan: Math.round(clamp(pan, -o.reach, o.reach)) });
/**
 * Looking around by tilting the phone. `can`: whether it's worth offering (a
 * touch screen, on an address the browser trusts with its sensors).
 * `degrees`: how far it's turned, left or right, since it was switched on.
 */
export function useTilt(onTilt) {
    const [on, setOn] = useState(false);
    const [can] = useState(() => typeof window !== 'undefined' && !!window.isSecureContext && 'DeviceOrientationEvent' in window && !!window.matchMedia?.('(pointer: coarse)').matches);
    const tell = useRef(onTilt);
    tell.current = onTilt;
    useEffect(() => {
        if (!on)
            return;
        let start = null;
        const turned = (e) => {
            if (e.gamma === null || e.beta === null)
                return;
            // Held sideways, left and right are the phone's other axis.
            const angle = window.screen?.orientation?.angle ?? 0;
            const t = angle === 90 ? e.beta : angle === 270 ? -e.beta : e.gamma;
            start ??= t;
            tell.current(t - start);
        };
        window.addEventListener('deviceorientation', turned);
        return () => {
            window.removeEventListener('deviceorientation', turned);
            tell.current(0);
        };
    }, [on]);
    /** Has to be called from a tap: an iPhone asks the user first. */
    const toggle = useCallback(async () => {
        if (on)
            return setOn(false);
        const ask = window.DeviceOrientationEvent.requestPermission;
        try {
            if (ask && (await ask.call(window.DeviceOrientationEvent)) !== 'granted')
                return;
        }
        catch {
            return;
        }
        setOn(true);
    }, [on]);
    return { can, on, toggle };
}
