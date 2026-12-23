/**
 * Band Class — choosing a student's look and room by hand (edit mode). Lists
 * come from the catalog with the user's own labels; a choice becomes the
 * user's, so a redraft keeps it.
 */
import { type CatalogOverrides } from '../core/state';
import type { Character, CharacterPatch } from './api';
/** `taken`: the rooms others in the class have, and who. (Not the time of day: that's the clock's.) */
export declare function Pickers({ character, catalog, taken, onPatch }: {
    character: Character;
    catalog: CatalogOverrides;
    taken: ReadonlyMap<string, string>;
    onPatch: (p: CharacterPatch) => void;
}): import("react").JSX.Element;
