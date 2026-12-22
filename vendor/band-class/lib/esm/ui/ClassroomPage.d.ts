/**
 * Band Class — the classroom: every student in the band room, their names and
 * months under them. Things on its walls answer a touch (art/classroom.ts). With sound on, where the cursor (or a finger) is sets
 * whose songs are heard; click (on a touch screen, tap twice) for a page. Edit mode adds the title fields and the era bar.
 */
export declare function JobStatusLine(): import("react").JSX.Element | null;
export declare function WriteButton({ ids, label }: {
    ids?: string[];
    label?: string;
}): import("react").JSX.Element | null;
/** Asks the LLM for everyone's look again, from the whole wardrobe. Stories stay as they are, and so do looks the user chose. */
export declare function RestyleButton(): import("react").JSX.Element | null;
export default function ClassroomPage(): import("react").JSX.Element;
