/**
 * Band Class art — a student: a big head on a small body, drawn with few,
 * bold shapes so they read at a glance against the detailed rooms. They move
 * simply: bob, lean, step or nod, each student in their own way, some leading
 * with the left and some with the right, all landing on the same beat (see
 * dance.ts). A move goes in a couple of dozen poses, each drawn once and kept
 * (figureFrame).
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
/** The music as a figure feels it: where they are in each part of their move (in quarters of it), and how big it is. */
export interface Feel {
    /** 1 lowest (on the beat), 0 up between beats. */
    dip: number;
    /** Which side their weight's on: -1 to 1, furthest over on the beat. */
    sway: number;
    /** What their hands do: from 1 on one beat to -1 on the next. */
    stroke: number;
    /** The foot that's off the ground, to land on the coming beat. */
    lift: -1 | 0 | 1;
    /** 0: idling, 1: a gentle move, 2: a big one. */
    size: 0 | 1 | 2;
    blink?: boolean;
    /** Looking to the viewer's left (-1), ahead, or right (1). */
    look?: -1 | 0 | 1;
    /** Walking to the viewer's left (-1) or right (1). */
    walk?: -1 | 0 | 1;
    /** Walking: 0..7, where they are in their stride. */
    stride?: number;
}
/** Standing still. */
export declare const STILL: Feel;
/**
 * Where a figure is in its dance. `t`: beats so far; `energy`: 0..1, or null
 * when nothing (with a beat) plays; `seed`: whose dance it is (always the same
 * for one student); `pace`: beats from side to side.
 */
export declare function feelOf(t: number, energy: number | null, clock: number, seed: number, look?: -1 | 0 | 1, pace?: 1 | 2): Feel;
/** A student's own number for `feelOf`: the same in the classroom, their room and the camp, so they lead with the same side. */
export declare function seedOf(c: Character): number;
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
    /** 1 as one hand lands on its beat, 0 with it up; the other hand's is `off`. */
    hit: number;
    off: number;
    /** -1 or 1: which hand the nearest beat is for; 0 idling. */
    side: number;
    /** From 1 on one beat, by way of 0, to -1 on the next: for whatever goes to and fro as they play. */
    stroke: number;
    /** Which side their weight's on, -1 to 1. */
    sway: number;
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
/** How somebody sits, looking up. */
export interface Gaze {
    /** Breathing: 0 or 1 px. */
    breath: number;
    /** Which way their head is turned: -1 the viewer's left, 1 right. */
    turn: -1 | 0 | 1;
    /** What they're pointing at, from them (y up is negative), or null. */
    point: Pt | null;
}
export declare const GAZE_W = 150;
export declare const GAZE_H = 118;
/** The ground under them, in that canvas. */
export declare const GAZE_X = 70;
export declare const GAZE_Y = 112;
/** A student sitting on the ground, leaning back on a hand with a knee up. (Drawn in their colours; the hill has them dark.) */
export declare function gazingFigure(c: Character, pal: Palette, g: Gaze): Px;
/** What they play, by itself, as they'd hold it; its canvas is a figure's. */
export declare function instrumentAlone(c: Character, pal: Palette): Px;
