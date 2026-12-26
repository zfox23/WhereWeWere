/** Band Class — paints pictures off the main thread (see scene.ts, painter.ts). */
import type { Time, Touchable } from './art/stage';
import { type Setting, type Shot } from './scene';
import { type Sheet } from './stack';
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
}
/** `bitmaps`: hand the layers over as bitmaps, where they've been found to come out right; else as pixels. */
 | {
    do: 'layers';
    n: number;
    shot: Shot;
    both: boolean;
    close: boolean;
    rays: boolean;
    shadows: boolean;
    every?: boolean;
    bitmaps: boolean;
}
/** Only the sun's rays, those that have changed; and get ready for that at these times of day. From one who's asked for nothing else until there's a new picture. */
 | {
    do: 'rays';
    n: number;
    shot: Shot;
    bitmaps: boolean;
} | {
    do: 'light';
    times: Time[];
} | {
    do: 'probe';
    n: number;
} | {
    do: 'forget';
};
export interface Sheets {
    time: string;
    still: boolean;
    slots: string[];
    rays?: number;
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
    secrets?: (readonly string[])[];
} | {
    did: 'rays';
    n: number;
    of: number;
    sets: {
        time: string;
        sheets: Sheet[];
    }[];
} | {
    did: 'failed';
    n: number;
}
/** One see-through pixel (PROBE in stack.ts) as a bitmap, to see how the page shows it. */
 | {
    did: 'probe';
    n: number;
    bmp: ImageBitmap | null;
}
/** `of`: the `set` it was painted from. (A new one may have begun since the page last heard.) */
 | {
    did: 'layers';
    n: number;
    of: number;
    sets: Sheets[];
    touch: Touchable[];
    secrets?: (readonly string[])[];
    ms: number;
};
