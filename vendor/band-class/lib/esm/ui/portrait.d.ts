/**
 * Band Class — a picture of the whole class at their desks, for what shows a
 * preview of a link (an exported copy's): 1200 × 630, as those like it.
 */
import type { BandView } from './api';
import { type ClassStudent } from './art/classroom';
import { type Setting, type Shot } from './shot';
/** Everyone with a place in the room, as they sit there (ClassroomPage.tsx). */
export declare function posed(view: BandView, students: ClassStudent[]): {
    setting: Setting;
    shot: Shot;
};
export declare function classPicture(view: BandView): Promise<Blob | null>;
