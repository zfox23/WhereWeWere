/**
 * Band Class art — behind the walls of the ball machine's hall. They're
 * folding panels, with the six simple machines on them; and once in a while
 * they fold open, and it turns out that the machine goes on back there, all
 * through the building: little rooms, one after another, where little people
 * in overalls see to it that the blue balls keep coming. (After the old
 * picture of a wall of blue balls that never ends.)
 */
import { Px } from '../pixel';
import { type Music } from './stage';
export interface Wall {
    x: number;
    y: number;
    w: number;
    h: number;
}
/** The panels, shut: on each, one of the machines that all others are made of. */
export declare function panels(p: Px, w: Wall): void;
/** Behind wall `which`, opened by `u` (0..1), `s` seconds after it was found out. */
export declare function backstage(p: Px, m: Music, w: Wall, u: number, s: number, which: number): void;
