/** Band Class art — cities: a roof in Queens, the rink in the park, Times Square, a street of red lanterns, a castle in its moat. */
import { type RGB } from '../pixel';
import { type Ctx, type Time } from './stage';
import { type CityLook } from './land';
export declare const CITY: Record<Time, CityLook>;
export declare const DECK: Record<Time, readonly [string, string, string]>;
export declare const low: (t: Time) => t is "dawn" | "dusk";
/** What the towers that play are lit in: the student's colours, or an old meter's. */
export declare const showLights: (pal: Ctx['pal']) => [RGB, RGB, RGB][];
export declare function rooftop(c: Ctx): void;
export declare function rink(c: Ctx): void;
export declare function square(c: Ctx): void;
export declare function lanterns(c: Ctx): void;
export declare function castle(c: Ctx): void;
