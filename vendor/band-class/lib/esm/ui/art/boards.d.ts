/**
 * Band Class art — skis and snowboards to stand about in a room, each with a
 * design of its own in four colours of its own. A design says which of the
 * colours goes where, by how far across it is (-1 to 1) and how far down (0, its
 * tip, to 1), so it's as good at any size.
 */
import { type Px } from '../pixel';
export type BoardKind = 'skis' | 'snowboard';
export declare const BOARDS: readonly {
    id: BoardKind;
    label: string;
}[];
export declare const isBoard: (id: string) => id is BoardKind;
/** Which of its four colours, at a place on it: 0 the ground, 1 and 2 what's on it, 3 the edge. `one`: which ski. */
type Design = (u: number, v: number, one: number) => 0 | 1 | 2;
export declare const SKINS: readonly {
    id: string;
    label: string;
    at: Design;
}[];
export type Colours = readonly [string, string, string, string];
export interface Finish {
    skin: string;
    colours: Colours;
}
export declare const PARTS: readonly ['Base', 'Second', 'Accent', 'Edge'];
/** For one that hasn't been given any. */
export declare const PLAIN: Finish;
export declare const isColours: (v: unknown) => v is Colours;
export declare const isSkin: (v: unknown) => v is string;
/** Another design than this one. */
export declare const anotherSkin: (not?: string, rand?: () => number) => string;
/** Four colours that go together, and can be told apart: a pale, deep or bright ground, two others well away from it, and an edge. */
export declare function anotherPalette(rand?: () => number): Colours;
/** How much room one takes up, where people are full size: across, and up. */
export declare const BOARD_SIZE: Record<BoardKind, readonly [number, number]>;
/** Stand it at (x, y), `z` times full size, leaning a little to the right. `deep`: how much of it is down in the snow. */
export declare function standBoard(p: Px, kind: BoardKind, x: number, y: number, z: number, { skin, colours }: Finish, deep?: number): void;
export {};
