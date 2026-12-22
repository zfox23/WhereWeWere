/**
 * Band Class art — a student: a big head on a small body, drawn with few,
 * bold shapes so they read at a glance against the detailed rooms. They move
 * simply, eight poses over two beats: bob, lean, step or nod, each student
 * in their own way, all landing on the same beat. Because there are so few
 * poses, each is drawn once and kept (figureFrame).
 *
 * Coordinates are from the point between the feet: x to the viewer's right,
 * y down (so up is negative).
 */
import { poseOf, type Mood } from '../../core/mood';
import type { Character, CharacterLook } from '../../core/state';
import { Px, type RGB } from '../pixel';
import { type Pt, type Ramp } from './canvas';
export interface Palette {
    /** Outfit. */
    primary: RGB;
    /** Trim, layers. */
    secondary: RGB;
    /** Instruments, hats and small things. */
    accent: RGB;
}
export declare const FIG_W = 104;
export declare const FIG_H = 100;
/** The point between the feet, in the figure's canvas. */
export declare const FIG_X = 50;
export declare const FIG_Y = 95;
/** How much of the canvas a student usually fills, for spacing and hit boxes. */
export declare const BODY_W = 58;
export declare const BODY_H = 76;
export { poseOf, type Mood };
export type Move = 'bob' | 'lean' | 'step' | 'nod' | 'twist';
/** How a student dances: from what they play, and their mood. */
export declare function moveOf(c: Character): Move;
/** The music as a figure feels it: poses in steps of a quarter beat, three sizes of move. */
export interface Feel {
    /** 0..7: quarter beats through a pair of beats. */
    step: number;
    /** 0: idling, 1: a gentle move, 2: a big one. */
    size: 0 | 1 | 2;
    blink?: boolean;
    /** Looking to the viewer's left (-1), ahead, or right (1). */
    look?: -1 | 0 | 1;
    /** Walking to the viewer's left (-1) or right (1): `step` is then where they are in their stride. */
    walk?: -1 | 0 | 1;
}
/** Where a figure is in its dance. `t`: beats so far; `energy`: 0..1, or null when nothing (with a beat) plays. */
export declare function feelOf(t: number, energy: number | null, clock: number, seed: number, look?: -1 | 0 | 1): Feel;
declare const BUILDS: Record<string, {
    sh: number;
    wa: number;
    hi: number;
    arm: number;
    leg: number;
}>;
export interface Pose {
    hip: Pt;
    sh: Pt;
    head: Pt;
    feet: [Pt, Pt];
    b: (typeof BUILDS)[string];
    /** 1 on a beat, falling to 0 before the next; the other hand's is `off`. */
    hit: number;
    off: number;
    /** -1 or 1: which side this beat is on; 0 idling. */
    side: number;
    size: number;
    /** A point on the torso: `u` px across, `v` 0 (shoulders) to 1 (hips). */
    at: (u: number, v: number) => Pt;
}
/** Colours for everything they wear. */
export interface Dress {
    look: CharacterLook;
    skin: Ramp;
    hair: Ramp;
    hair2: Ramp | null;
    top: Ramp;
    trim: Ramp;
    layer: Ramp;
    bottom: Ramp;
    shoes: Ramp;
    accent: Ramp;
    /** The instrument's finish. */
    finish: Ramp;
    has: (id: string) => boolean;
}
/** Draw a student in one pose. */
export declare function drawFigure(c: Character, pal: Palette, f: Feel): Px;
export declare function rattle(p: Px, at: Pt, d: Dress): void;
export interface FigureLight {
    ambient: RGB;
    rim: {
        col: RGB;
        a: number;
        side: -1 | 1;
    };
}
/** A student in one pose, lit; drawn the first time it's asked for. */
export declare function figureFrame(c: Character, pal: Palette, f: Feel, light?: FigureLight): Px;
