/**
 * Band Class wallpapers — hearing whatever's playing on the desktop, from the
 * little that Wallpaper Engine tells a wallpaper: how loud each of 64 bands is
 * on the left and on the right, low to high, about 30 times a second (and
 * nothing at all while it isn't listening). Pure: it's told the time.
 *
 * Nobody says how loud the desktop is turned up, so each part is measured
 * against the most there's been of it lately. The beat is found as it is in a
 * song's preview (beat.ts), but over the last ten seconds, again and again;
 * the beat that's danced to is nudged toward it, never back, so nobody jerks.
 */
import type { Hearing } from '../tempo';
export declare const BANDS = 64;
export declare class DesktopEar {
    /** How strongly the room answers (1: as it does to a song of the class). */
    strength: number;
    /** Dance this much sooner (s), for sound that comes early or late (less than none: later). */
    lead: number;
    private told;
    private loudAt;
    private was;
    /** Bass, middle and highs: as last told, as shown, and the most there's been lately. */
    private parts;
    /** The same, without the jitter from one time it's told to the next. */
    private steady;
    private shown;
    private tops;
    private topAll;
    private slow;
    private hi;
    private lo;
    private energy;
    private amount;
    /** How much came on at each moment: in all, and what marks the beat. */
    private env;
    private marks;
    /** The number of the newest moment, and of the first since there was quiet. */
    private head;
    private first;
    private looked;
    private bpm;
    private found;
    private phase;
    /** A moment there was a beat, by the best guess so far (s). */
    private beatAt;
    private rival;
    private last;
    get tempo(): number | null;
    /** What Wallpaper Engine says, at `t` (s): left's bands, then right's. */
    hear(heard: ArrayLike<number>, t: number): void;
    private forget;
    /** (They don't come evenly: each is shared by the two moments it's between.) */
    private note;
    /** The last seconds, oldest first, smoothed a little; it ends at moment `head - 1`. */
    private lately;
    private look;
    /** What's heard at `t` (s), to be asked each frame. Null: nothing's playing. */
    now(t: number): Hearing | null;
}
