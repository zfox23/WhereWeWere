/**
 * Band Class art — what a student brings to any room: their props, the
 * weather, their lighting, and something for their instrument. Added to a
 * room before its light is worked out, so lamps light it and props sit in it.
 */
import type { Character } from '../../core/state';
import { type Ctx, type Thing } from './stage';
/** `things`: objects put in it by hand, wherever they were wanted. */
export declare function dressRoom(c: Ctx, who: Character, things?: readonly Thing[]): void;
