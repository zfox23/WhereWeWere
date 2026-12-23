/** Band Class — paints a student's room off the main thread (see scene.ts, painter.ts). */
import type { Time } from './art/stage';
import { Scene, type Setting, type Shot } from './scene';
/** Paint a room at these times of day; or a frame of the last one painted. */
export type ToRoom = {
    do: 'set';
    n: number;
    setting: Setting;
    times: Time[];
} | {
    do: 'shoot';
    n: number;
    shot: Shot;
};
export type FromRoom = {
    did: 'set';
    n: number;
} | {
    did: 'shoot';
    n: number;
    w: number;
    h: number;
    data: Uint8ClampedArray<ArrayBuffer>;
    touch: ReturnType<Scene['shoot']>['touch'];
};
