/** Band Class — paints pictures off the main thread (see scene.ts, painter.ts). */
import type { Time, Touchable } from './art/stage';
import { type Setting, type Shot } from './scene';
import type { Sheet } from './stack';
/** Paint a picture (a room, at these times of day); or a frame of the last one painted, whole or in layers. */
export type ToRoom = {
    do: 'set';
    n: number;
    setting: Setting;
    times: Time[];
} | {
    do: 'shoot';
    n: number;
    shot: Shot;
} | {
    do: 'layers';
    n: number;
    shot: Shot;
    both: boolean;
    close: boolean;
} | {
    do: 'forget';
};
export interface Sheets {
    time: string;
    still: boolean;
    slots: string[];
    sheets: Sheet[];
}
export type FromRoom = {
    did: 'set';
    n: number;
} | {
    did: 'shoot';
    n: number;
    w: number;
    h: number;
    data: Uint8ClampedArray<ArrayBuffer>;
    touch: Touchable[];
} | {
    did: 'failed';
    n: number;
} | {
    did: 'layers';
    n: number;
    sets: Sheets[];
    touch: Touchable[];
    ms: number;
};
