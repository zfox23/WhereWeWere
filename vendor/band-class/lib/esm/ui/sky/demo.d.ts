/**
 * Band Class — a Search Constellation that's nobody's: for whoever hasn't one
 * of their own, and for anybody looking at somebody else's class. Every
 * search in it is made up here, the same for everyone. Nothing about whoever's
 * class it is goes into it, not even whether they've a sky of their own.
 */
import { type Remark, type SkyView, type StarView } from '../../core';
/** The sky itself: worked out once, and always the same. */
export declare function demoSky(): SkyView;
export declare const demoRemarks: () => Remark[];
/** One of its stars, as the real ones are told of. */
export declare function demoStar(id: string): StarView;
