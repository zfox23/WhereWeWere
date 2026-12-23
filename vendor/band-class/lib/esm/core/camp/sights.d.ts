/**
 * Band Camp — what there is to see at a moment, besides the camp itself: in
 * the sky, on the lake and over the grass. Never all of it at once. Each day
 * has its own few of everything there is; they take turns, a quarter of an
 * hour or so each, and never all change together.
 *
 * It's worked out from the camp's seed, the clock and the hour's light, so
 * whoever looks in at the same moment (by the same light) sees the same.
 */
type Hour = 'dawn' | 'day' | 'dusk' | 'night';
type Place = 'clouds' | 'sky' | 'low';
export declare const SIGHTS: {
    readonly puffs: {
        readonly place: 'clouds';
        readonly hours: readonly Hour[];
    };
    readonly wisps: {
        readonly place: 'clouds';
        readonly hours: readonly Hour[];
    };
    readonly towers: {
        readonly place: 'clouds';
        readonly hours: readonly Hour[];
    };
    readonly rows: {
        readonly place: 'clouds';
        readonly hours: readonly Hour[];
    };
    readonly clear: {
        readonly place: 'clouds';
        readonly hours: readonly Hour[];
    };
    readonly balloons: {
        readonly place: 'sky';
        readonly hours: readonly Hour[];
    };
    readonly jet: {
        readonly place: 'sky';
        readonly hours: readonly Hour[];
    };
    readonly biplane: {
        readonly place: 'sky';
        readonly hours: readonly ["day"];
    };
    readonly geese: {
        readonly place: 'sky';
        readonly hours: readonly Hour[];
    };
    readonly gulls: {
        readonly place: 'sky';
        readonly hours: readonly Hour[];
    };
    readonly starlings: {
        readonly place: 'sky';
        readonly hours: readonly ["dawn", "dusk"];
    };
    readonly kites: {
        readonly place: 'sky';
        readonly hours: readonly ["day"];
    };
    readonly rainbow: {
        readonly place: 'sky';
        readonly hours: readonly ["dawn", "day"];
    };
    readonly airship: {
        readonly place: 'sky';
        readonly hours: readonly ["day", "dusk", "night"];
    };
    readonly lanterns: {
        readonly place: 'sky';
        readonly hours: readonly Hour[];
    };
    readonly drones: {
        readonly place: 'sky';
        readonly hours: readonly Hour[];
    };
    readonly beams: {
        readonly place: 'sky';
        readonly hours: readonly Hour[];
    };
    readonly constellations: {
        readonly place: 'sky';
        readonly hours: readonly ["night"];
    };
    readonly aurora: {
        readonly place: 'sky';
        readonly hours: readonly ["night"];
    };
    readonly meteors: {
        readonly place: 'sky';
        readonly hours: readonly ["night"];
    };
    readonly saucer: {
        readonly place: 'sky';
        readonly hours: readonly ["night"];
        readonly rare: 4;
    };
    readonly regatta: {
        readonly place: 'low';
        readonly hours: readonly ["dawn", "day"];
    };
    readonly swans: {
        readonly place: 'low';
        readonly hours: readonly Hour[];
    };
    readonly mist: {
        readonly place: 'low';
        readonly hours: readonly ["dawn"];
    };
    readonly butterflies: {
        readonly place: 'low';
        readonly hours: readonly ["dawn", "day"];
    };
    readonly bubbles: {
        readonly place: 'low';
        readonly hours: readonly ["day", "dusk"];
    };
    readonly village: {
        readonly place: 'low';
        readonly hours: readonly Hour[];
    };
    readonly floats: {
        readonly place: 'low';
        readonly hours: readonly Hour[];
    };
    readonly garlands: {
        readonly place: 'low';
        readonly hours: readonly Hour[];
    };
    readonly pathlights: {
        readonly place: 'low';
        readonly hours: readonly Hour[];
    };
};
export type SightId = keyof typeof SIGHTS;
export interface Sight {
    id: SightId;
    /** Seconds since it came, and until it goes. */
    age: number;
    left: number;
    /** Its own, this time: where it is, and which way it goes. */
    seed: number;
}
/** Those of a kind that are about on a day, by this light, in the day's order. */
export declare function castOf(seed: number, day: number, place: Place, hour: Hour): SightId[];
/** What's to be seen at time `t` (ms). */
export declare function sightsAt(seed: number, t: number, hour: Hour): Sight[];
export {};
