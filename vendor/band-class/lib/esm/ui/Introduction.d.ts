/**
 * Band Class — a class introducing itself to whoever's new, as they look
 * around: one thing at a time, with quiet in between, and never in the way.
 * What comes when is decided in core/intro.ts; here it's shown, and what they
 * do is noted.
 */
/** Time to take in a page before anyone says anything, and between one thing and the next (ms). */
export declare const SETTLE = 1600;
export declare const QUIET = 7000;
/** The hello waits this long for somebody to turn the sound on: it's half of what there is here (ms). */
export declare const PATIENT = 45000;
/** As a student's page has it (StudentPage.tsx). */
export declare const WIDE = 900;
export declare const PANEL_W = 420;
/** `member`: whose page it is, if it's somebody's. */
export declare function Introduction({ member }: {
    member: string | null;
}): import("react").JSX.Element;
/** At Band Camp in an exported copy: only the owner's note, since the students there are none the wiser. */
export declare function CampIntroduction(): import("react").JSX.Element;
