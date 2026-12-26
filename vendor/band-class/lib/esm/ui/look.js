/**
 * Band Class — looking around a student's room: where the cursor is, how far
 * a finger has dragged, or how the phone is tilted says how far along to
 * look, and the view glides there. The student strolls after it, so they're
 * always in the picture. All in art px; pure, but for `useTilt`.
 */
import { useEffect, useRef } from 'react';
import { STAND } from './art/stage';
import { fitArt } from './fit';
/** How far it swings to each side: a quarter of what can be seen, and no more than this (px). */
const SWING = 0.25;
const MOST = 165;
/** `freeW`: how much of the picture's width (CSS px, from its left) is clear. */
export function outlook(fit, freeW, rise = 0) {
    const clear = Math.min(fit.w, freeW / fit.scale);
    const reach = Math.round(Math.min(MOST, clear * SWING));
    return {
        view: { w: fit.w, h: fit.h, ox: fit.ox, oy: fit.oy },
        world: { w: fit.w + reach * 2, h: fit.h + rise, ox: fit.ox + reach, oy: fit.oy + rise, reach, ...(rise ? { rise } : {}) },
        free: { from: -fit.ox, to: clear - fit.ox },
        reach,
        ...(rise ? { rise } : {}),
    };
}
/** How much of a room with something to look up at there is to see, all at once: as wide to its height as a screen, a whole number of times into a 4K one. Null: it's no taller than the rest. */
export const wholeOf = (rise) => (rise ? { w: Math.round(((306 + rise) * 16) / 9), h: 306 + rise, ox: 240, oy: 14 + rise } : null);
/** All of it in a box, with nowhere to look but there. */
export function wholeOutlook(whole, boxW, boxH, free, dpr) {
    const f = fitArt(whole.w, whole.h, boxW, boxH, free, dpr, 0.5);
    const fit = { ...f, ox: f.ox + whole.ox, oy: f.oy + whole.oy };
    const view = { w: fit.w, h: fit.h, ox: fit.ox, oy: fit.oy };
    const clear = Math.min(fit.w, (free ? free.x + free.w : boxW) / fit.scale);
    return { fit, out: { view, world: { ...view, reach: 0 }, free: { from: -fit.ox, to: clear - fit.ox }, reach: 0 } };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Where the cursor looks to: `x` across the clear part (0..1). Near the middle, straight ahead; at its edges, as far as there is. */
export function cursorLooks(x, reach) {
    const u = clamp(x * 2 - 1, -1, 1);
    const v = Math.max(0, Math.abs(u) - 0.1) / 0.85;
    return Math.sign(u) * Math.min(1, v) ** 1.3 * reach;
}
/** How far up it looks (0..1), with the cursor `y` down the picture (0..1): not at all from the middle down, and all the way near the top. */
export const cursorRises = (y) => {
    const u = clamp((0.56 - y) / 0.48, 0, 1);
    return u * u * (3 - 2 * u);
};
/** The most a tilted phone moves the view, of how far there is to look: just enough to feel that there's depth in it. */
const LEAN = 0.1;
/** How far a phone turned by `degrees` from how it's being held moves the view: hardly, and less and less. */
export const tiltLooks = (degrees, reach) => Math.tanh(degrees / 20) * LEAN * reach;
/** From `now` toward `to`, `dt` seconds on. */
export const glide = (now, to, dt, slow = 0.16) => (Math.abs(to - now) < 0.3 ? to : now + (to - now) * (1 - Math.exp(-dt / slow)));
/** Room for them at the picture's edge. */
export const ELBOW = 44;
/** Where the student is, with the view `pan` px along: at home if that's in the picture, else as near to it as is. */
export function strollTo(o, pan, was) {
    const [from, to] = [o.free.from + pan + ELBOW, o.free.to + pan - ELBOW];
    const x = from > to ? (from + to) / 2 : clamp(STAND[0], from, to);
    const along = x - STAND[0];
    const d = along - was;
    return { along, walk: Math.abs(d) < 0.35 ? 0 : d > 0 ? 1 : -1, stride: Math.floor(Math.abs(x) * 0.32) };
}
export const viewOf = (o, pan, lift = 0) => ({ ...o.view, pan: Math.round(clamp(pan, -o.reach, o.reach)), ...(o.rise ? { lift: Math.round(clamp(lift, 0, o.rise)) } : {}) });
/** However it's held for a while is straight ahead: how soon it gets used to it (ms). */
const USED_TO = 6000;
/** Somebody who said no to an iPhone's question isn't asked again. */
const SAID_NO = 'wwp.band.tilt.no';
const saidNo = (say) => {
    try {
        if (say)
            localStorage.setItem(SAID_NO, '1');
        return localStorage.getItem(SAID_NO) === '1';
    }
    catch {
        return !!say;
    }
};
/**
 * The view leans a little as the phone is tilted: by itself, wherever there's
 * a touch screen and the browser trusts the address with its sensors, unless
 * they've asked for less motion. `onTilt` is told how far it's turned, left or
 * right, from how it's being held. An iPhone wants to be asked, and only from
 * a tap, so there it starts with the first one on the page.
 */
export function useTilt(onTilt) {
    const tell = useRef(onTilt);
    tell.current = onTilt;
    useEffect(() => {
        if (!window.isSecureContext || !('DeviceOrientationEvent' in window) || !window.matchMedia?.('(pointer: coarse)').matches)
            return;
        const less = window.matchMedia('(prefers-reduced-motion: reduce)');
        const ask = window.DeviceOrientationEvent.requestPermission;
        let allowed = !ask;
        let held = null;
        let last = 0;
        const turned = (e) => {
            if (e.gamma === null || e.beta === null)
                return;
            // Held sideways, left and right are the phone's other axis.
            const angle = window.screen?.orientation?.angle ?? 0;
            const t = angle === 90 ? e.beta : angle === 270 ? -e.beta : e.gamma;
            const now = performance.now();
            // (Turned round, or put down and picked up: start again from there.)
            if (held === null || Math.abs(t - held) > 60)
                held = t;
            else
                held += (t - held) * (1 - Math.exp(-(now - last) / USED_TO));
            last = now;
            tell.current(t - held);
        };
        const listen = () => {
            window.removeEventListener('deviceorientation', turned);
            held = null;
            tell.current(0);
            if (allowed && !less.matches)
                window.addEventListener('deviceorientation', turned);
        };
        const tapped = () => {
            if (less.matches)
                return;
            document.removeEventListener('click', tapped);
            ask.call(window.DeviceOrientationEvent).then((answer) => {
                if (answer !== 'granted')
                    return void saidNo(true);
                allowed = true;
                listen();
            }, () => { });
        };
        if (ask && !saidNo())
            document.addEventListener('click', tapped);
        listen();
        less.addEventListener?.('change', listen);
        return () => {
            allowed = false;
            document.removeEventListener('click', tapped);
            window.removeEventListener('deviceorientation', turned);
            less.removeEventListener?.('change', listen);
        };
    }, []);
}
