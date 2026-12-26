/** Band Class art — every room there is, and a student's own: the room, their props, weather and light. */
import type { Character } from '../../core/state';
import type { Palette } from './figure';
import { type Frame, type Room, type RoomArt, type Thing, type Time, type Visit } from './stage';
export declare const ROOMS: Record<string, RoomArt>;
export declare function roomFor(c: Character, pal: Palette, seed: number, frame?: Frame, visit?: Visit, time?: Time, things?: readonly Thing[]): Room;
