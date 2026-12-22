/**
 * Band Class — choosing a student's look and room by hand (edit mode). Lists
 * come from the catalog with the user's own labels; a choice becomes the
 * user's, so a redraft keeps it.
 */
import { type CatalogOverrides } from '../core/state';
import type { Character, CharacterPatch } from './api';
export declare function Pickers({ character, catalog, onPatch }: {
    character: Character;
    catalog: CatalogOverrides;
    onPatch: (p: CharacterPatch) => void;
}): import("react").JSX.Element;
