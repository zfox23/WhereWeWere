/**
 * Band Camp — what the characters at a camp make of each other. Always one's
 * of another: how Wren sees Otis isn't how Otis sees Wren. They guess at what
 * the other likes, from what anyone at camp can see and hear of them, and the
 * other says how near that is. Opinions change when two have talked; what they
 * were before is kept. Shapes the server sends; no server code here.
 */
export const NO_OPINIONS = { opinions: [], missing: 0, unanswered: 0, calls: 0, asking: null, error: null };
/** How many others somebody is asked about at once, and how many answer at once. */
export const OTHERS_AT_ONCE = 10;
export const ANSWER_AT_ONCE = 5;
/** The requests it takes: `missing` and `unanswered`, as pairs of character keys. */
export function callsFor(missing, unanswered) {
    const about = new Map();
    for (const { by } of missing)
        about.set(by, (about.get(by) ?? 0) + 1);
    const answering = new Set([...missing, ...unanswered].map((p) => p.of)).size;
    return [...about.values()].reduce((n, others) => n + Math.ceil(others / OTHERS_AT_ONCE), 0) + Math.ceil(answering / ANSWER_AT_ONCE);
}
