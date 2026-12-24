/**
 * Band Class — looking about the Search Constellation: where one's looking
 * and how closely, and what's under a finger. Pure.
 */
import { SKY } from '../../core';
/** The closest one can look, against the whole sky. */
export const CLOSEST = 48;
/** The whole sky, or as much as covers the picture: the top of it at the top. */
export function homeCam(box, x = SKY.w / 2) {
    const z = Math.max(box.w / SKY.w, box.h / SKY.h);
    return held({ x, y: box.h / z / 2, z }, box);
}
const clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));
/** How far past the sky's ends one can look (in its units): the land goes on that far, too. */
export const BEYOND = 90;
/** Not past the ends of the sky, nor under the land; with that out of the way, down to what it hid. */
export function held(c, box) {
    const least = Math.max(box.w / SKY.w, box.h / SKY.h);
    const z = clamp(c.z, least, least * CLOSEST);
    const [hw, hh] = [box.w / z / 2, box.h / z / 2];
    const lowest = hh + Math.max(0, SKY.h + hh * 0.45 - hh * 2) * sunk({ ...c, z }, box);
    return { z, x: clamp(c.x, hw - BEYOND, SKY.w + BEYOND - hw), y: clamp(c.y, hh - BEYOND, lowest) };
}
export const toSky = (c, box, px, py) => [c.x + (px - box.w / 2) / c.z, c.y + (py - box.h / 2) / c.z];
export const toScreen = (c, box, x, y) => [(x - c.x) * c.z + box.w / 2, (y - c.y) * c.z + box.h / 2];
/** `by` times as close, with what's at (px, py) staying there. */
export function zoomed(c, box, by, px, py) {
    const [x, y] = toSky(c, box, px, py);
    const { z } = held({ ...c, z: c.z * by }, box);
    return held({ z, x: x - (px - box.w / 2) / z, y: y - (py - box.h / 2) / z }, box);
}
/** How far the hill has sunk out of the way, 0 to 1. */
export function sunk(c, box) {
    const t = clamp((Math.log2(c.z / Math.max(box.w / SKY.w, box.h / SKY.h)) - 0.2) / 1.3, 0, 1);
    return t * t * (3 - 2 * t);
}
/** Some of the way from one view to another, `u` 0 to 1: closing in (or drawing back) evenly. */
export function between(a, b, u) {
    const e = u * u * (3 - 2 * u);
    const z = a.z * (b.z / a.z) ** e;
    // What's in the middle moves as the zoom does, so that it neither rushes nor swings wide.
    const k = Math.abs(b.z - a.z) < a.z * 0.01 ? e : (1 / a.z - 1 / z) / (1 / a.z - 1 / b.z);
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z };
}
// --- when ----------------------------------------------------------------------------------
export const DAY = 86_400_000;
export const LEAST_SPAN = 7 * DAY;
/** A stretch that's within `all`, and at least a week. */
export function fitSpan(s, all) {
    const long = Math.min(all.to - all.from, Math.max(LEAST_SPAN, s.to - s.from));
    const from = clamp(s.from, all.from, all.to - long);
    return { from, to: from + long };
}
/** Moving one end past the other, or too near it, stops short of it. */
export function pullSpan(s, end, at, all) {
    const least = Math.min(LEAST_SPAN, all.to - all.from);
    return end === 'from' ? { ...s, from: clamp(at, all.from, s.to - least) } : { ...s, to: clamp(at, s.from + least, all.to) };
}
