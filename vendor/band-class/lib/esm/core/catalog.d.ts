/**
 * Band Class (a Data Toy) — everything a student can be made of: the scene
 * kits their room is built from, the modifiers on top, instruments, outfits,
 * hair and accessories. Pure data, shared by the server (the LLM chooses
 * from these ids) and the client (the pixel renderer draws them; pickers list
 * them).
 *
 * Each item has a `hint`, the LLM's guide for when it fits. The user can
 * switch items off (so the LLM won't pick them) and rewrite labels and hints
 * (see CatalogOverrides in state.ts).
 */
export interface CatalogItem {
    id: string;
    label: string;
    /** When it fits: read by the LLM. */
    hint: string;
}
export interface KitItem extends CatalogItem {
    indoor: boolean;
}
export declare const KITS: KitItem[];
export interface ModifierGroup {
    id: 'time' | 'weather' | 'light' | 'props';
    label: string;
    /** How many of the group a scene may have. */
    max: number;
    items: CatalogItem[];
}
export declare const MODIFIER_GROUPS: ModifierGroup[];
export declare const MODIFIERS: (CatalogItem & {
    group: ModifierGroup['id'];
})[];
export declare const INSTRUMENTS: CatalogItem[];
export declare const OUTFITS: CatalogItem[];
/** Body types: any student may have any of them. */
export declare const BUILDS: CatalogItem[];
export declare const HEIGHTS: CatalogItem[];
export declare const BOTTOMS: CatalogItem[];
export declare const SHOES: CatalogItem[];
/** Worn open over the outfit. */
export declare const LAYERS: CatalogItem[];
/** On the main garment. */
export declare const PATTERNS: CatalogItem[];
export declare const FACIAL_HAIR: CatalogItem[];
/** Designs every instrument comes in. */
export declare const INSTRUMENT_MODELS: CatalogItem[];
export declare const INSTRUMENT_FINISHES: (CatalogItem & {
    hex: string | null;
})[];
export declare const HAIR_STYLES: CatalogItem[];
export declare const HAIR_COLORS: (CatalogItem & {
    hex: string;
})[];
export declare const ACCESSORIES: CatalogItem[];
/** More accessories on top of the first one. */
export declare const MAX_EXTRAS = 2;
/** Extra accessories that exist, aren't repeated, and don't share a place with `first` or each other. */
export declare function cleanExtras(ids: unknown, first: string): string[];
/** Skin tones, light to deep. */
export declare const SKIN_TONES: string[];
/** The sections of a student's story, in page order. */
export declare const STORY_SECTIONS: readonly [{
    readonly id: 'who';
    readonly label: 'Who they are in class';
}, {
    readonly id: 'life';
    readonly label: 'Their life outside class';
}, {
    readonly id: 'music';
    readonly label: 'Why this music';
}, {
    readonly id: 'ending';
    readonly label: 'How their chapter ends';
}];
export type StorySectionId = (typeof STORY_SECTIONS)[number]['id'];
export type CatalogKind = 'kits' | 'modifiers' | 'instruments' | 'outfits' | 'hair' | 'hairColors' | 'accessories' | 'builds' | 'heights' | 'bottoms' | 'shoes' | 'layers' | 'patterns' | 'facialHair' | 'models' | 'finishes';
export declare const CATALOG: Record<CatalogKind, CatalogItem[]>;
/** The parts of a look that are one choice from a list, and which list. */
export declare const LOOK_KINDS: {
    readonly outfit: 'outfits';
    readonly hair: 'hair';
    readonly hairColor: 'hairColors';
    readonly accessory: 'accessories';
    readonly build: 'builds';
    readonly height: 'heights';
    readonly bottom: 'bottoms';
    readonly shoes: 'shoes';
    readonly layer: 'layers';
    readonly pattern: 'patterns';
    readonly facialHair: 'facialHair';
    readonly model: 'models';
    readonly finish: 'finishes';
};
export type LookPart = keyof typeof LOOK_KINDS;
export declare function inCatalog(kind: CatalogKind, id: unknown): id is string;
export declare function modifierGroupOf(id: string): ModifierGroup['id'] | null;
/** Keep the modifiers that exist, at most `max` per group (first wins). */
export declare function cleanModifiers(ids: unknown): string[];
