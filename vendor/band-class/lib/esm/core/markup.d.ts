/**
 * Band Class — the little markup in a story: *italic*, **bold**,
 * [[Nova|seat-6]] (another member, by id), [[words||a note about them]],
 * paragraphs, and "- " lists. Kept as text, so it can be typed, searched and
 * given to an LLM; read into pieces here, so nothing in it is ever HTML.
 */
export type Inline = {
    kind: 'text';
    text: string;
} | {
    kind: 'i' | 'b';
    children: Inline[];
} | {
    kind: 'member';
    text: string;
    id: string;
} | {
    kind: 'tip';
    text: string;
    tip: string;
};
export type Block = {
    kind: 'p';
    children: Inline[];
} | {
    kind: 'ul';
    items: Inline[][];
};
export declare function inline(text: string): Inline[];
export declare function blocks(text: string): Block[];
/** The words alone, for an LLM or a label. */
export declare const plainText: (text: string) => string;
/**
 * Other members' names in a text that doesn't link them, linked: whole names,
 * then first names nobody shares. Each once, so a page isn't all underlines.
 */
export declare function linkNames(text: string, others: {
    id: string;
    name: string;
}[]): string;
