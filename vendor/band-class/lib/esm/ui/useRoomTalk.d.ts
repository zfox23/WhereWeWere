/**
 * Band Class — what's being said in the room on a student's page. The words
 * are written by the server (server/journal.ts), whoever's looking; when some
 * come while one's there, they're said, a line at a time.
 */
export interface Speech {
    member: string;
    name: string;
    /** "…": they're finding the words. */
    text: string;
}
/** `there`: who's in the room `place`, by member. `on`: it's one's own class. */
export declare function useRoomTalk(on: boolean, place: string, there: readonly string[]): {
    speech: Speech | null;
    writing: boolean;
    talking: boolean;
    asking: boolean;
    error: string | null;
    start: () => Promise<void>;
};
