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
    /** Only ever a person's own choice: the LLM isn't offered it. */
    own?: boolean;
}
/** What sort of place a room is: how the lists of rooms are divided up, in this order. */
export declare const KIT_CATEGORIES: readonly [{
    readonly id: 'home';
    readonly label: 'Home & hangouts';
}, {
    readonly id: 'music';
    readonly label: 'Stages & studios';
}, {
    readonly id: 'cities';
    readonly label: 'Cities';
}, {
    readonly id: 'nature';
    readonly label: 'Mountains, woods & wild places';
}, {
    readonly id: 'water';
    readonly label: 'By the water';
}, {
    readonly id: 'old';
    readonly label: 'Old & grand places';
}, {
    readonly id: 'days';
    readonly label: 'Days & nights out';
}, {
    readonly id: 'travel';
    readonly label: 'On the move';
}, {
    readonly id: 'scifi';
    readonly label: 'Science Fiction';
}];
export type KitCategory = (typeof KIT_CATEGORIES)[number]['id'];
export interface KitItem extends CatalogItem {
    category: KitCategory;
    indoor: boolean;
    /** How big people are in it, against how big they're drawn (1 unless said): smaller, in a place with a lot to see near and far. */
    size?: number;
    /** How much more of it there is over the top of the picture, to look up at (art px; none unless said). Zoomed out, all of it shows. */
    rise?: number;
}
export declare const KITS: KitItem[];
/** How big people are in a room (see `KitItem.size`). */
export declare const sizeIn: (kit: string) => number;
/** How far up there is to look in a room (see `KitItem.rise`). */
export declare const riseIn: (kit: string) => number;
/** Props that hang on a wall; where there's none, out of doors, they stand on an easel (but for the lights, which go right across). */
export declare const WALL_PROPS: ReadonlySet<string>;
/** Rooms by category, each category's by name (as they're called now: people rename them), so one is quick to find. */
export declare function kitsByCategory<T extends {
    id: string;
    label: string;
}>(kits: readonly T[]): {
    id: KitCategory;
    label: string;
    kits: T[];
}[];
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
export declare const MAX_EXTRAS = 4;
/** Extra accessories that exist, aren't repeated, and don't share a place with `first` or each other. */
export declare function cleanExtras(ids: unknown, first: string): string[];
/** Skin tones, light to deep. */
export declare const SKIN_TONES: string[];
/** Parts of a look that can be given a colour of their own, instead of one from the album art. */
export declare const COLOUR_PARTS: readonly [{
    readonly id: 'hair';
    readonly label: 'Hair';
}, {
    readonly id: 'hair2';
    readonly label: 'Hair, second';
}, {
    readonly id: 'top';
    readonly label: 'Outfit';
}, {
    readonly id: 'trim';
    readonly label: 'Trim';
}, {
    readonly id: 'layer';
    readonly label: 'Worn over it';
}, {
    readonly id: 'bottom';
    readonly label: 'Trousers or skirt';
}, {
    readonly id: 'shoes';
    readonly label: 'Shoes';
}, {
    readonly id: 'accent';
    readonly label: 'Accessories';
}, {
    readonly id: 'instrument';
    readonly label: 'Instrument';
}];
export type ColourPart = (typeof COLOUR_PARTS)[number]['id'];
/** What kind of figure stands there. */
export declare const FORMS: readonly ['person', 'child', 'baby', 'chair'];
export type Form = (typeof FORMS)[number];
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
