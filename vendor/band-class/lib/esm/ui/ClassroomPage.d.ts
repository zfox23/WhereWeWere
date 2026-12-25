/**
 * Band Class — the classroom: every student in the band room, their names and
 * months under them. Things on its walls answer a touch (art/classroom.ts).
 * A click or a tap on somebody opens their page. With sound on, whoever's
 * nearest to the cursor (on a touch screen, to where a finger has dragged the
 * listening spot) is heard; between two, their songs fade into each other.
 */
export declare function JobStatusLine(): import("react").JSX.Element | null;
/** `onDone`: it's a row of a menu, which can shut. */
export declare function WriteButton({ ids, label, onDone }: {
    ids?: string[];
    label?: string;
    onDone?: () => void;
}): import("react").JSX.Element | null;
/** Asks the LLM for everyone's look again, from the whole wardrobe. Stories stay as they are, and so do looks the user chose. */
export declare function RestyleButton(): import("react").JSX.Element | null;
export default function ClassroomPage(): import("react").JSX.Element;
