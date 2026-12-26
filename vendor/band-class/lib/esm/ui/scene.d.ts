/**
 * Band Class — the pictures that are painted off the page: a student's room,
 * the classroom, a camp. Each is painted once for a setting (and a room, at
 * each time of day it's needed); then come frames of it, whole or in layers.
 * Pure: it runs in a worker (room.worker.ts), or on the page (painter.ts).
 */
import { type Piece, type Time, type Touchable } from './art/stage';
import { type Frameful, type Setting, type Shot } from './shot';
export * from './shot';
/** Some of a picture's layers. `slots`: all of those that come and go, there now. */
export interface LayerSet {
    time: string;
    pieces: Piece[];
    slots: string[];
    /** How strongly those that are rays of light show now, 0 to 1. */
    rays?: number;
    /** The layers that stay as they are, which come once. */
    still: boolean;
}
export interface Layerful {
    sets: LayerSet[];
    touch: Touchable[];
    secrets?: (readonly string[])[];
}
interface Show {
    /** Paint it for a time of day, ahead of being asked for it. */
    ready: (time: Time) => void;
    shoot: (shot: Shot) => Frameful;
    /** `rays`: with the sun's rays, unless another is seeing to them, or they aren't wanted. `shadows`: with those. `every`: nothing's put off, however long it takes: it's for a film, not to keep up. */
    layers: (shot: Shot, o: {
        both: boolean;
        close: boolean;
        rays?: boolean;
        shadows?: boolean;
        every?: boolean;
    }) => Layerful;
    /** Only the rays, by one who does nothing else from now on: those that have changed. */
    rays?: (shot: Shot) => {
        time: string;
        pieces: Piece[];
    }[];
    /** Find out what's in the light's way at a time of day, ahead of being asked for its rays. */
    light?: (time: Time) => void;
    /** Send the still layers again: whoever had them hasn't any more. */
    forget: () => void;
}
export type Scene = Show;
export declare const sceneFor: (s: Setting) => Scene;
