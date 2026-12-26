/**
 * Band Class — the people in it: invites into a classroom, its guestbook,
 * the link anyone can open, and camps. Shapes the server sends; no server
 * code here.
 */
// --- camp ------------------------------------------------------------------------
/**
 * What a character may draw on in conversation, and in what they make of
 * others (core/opinions.ts), beyond their card. Each is
 * ticked by their person, for each character at each camp; all off at first.
 * Hard subjects and margin notes are left out whatever is ticked.
 */
export const SHARES = [
    { id: 'story', label: 'Their story may come up', hint: 'With their familiar, sidekick, room and the line that sums them up.' },
    { id: 'universe', label: 'Their place in your universe', hint: 'Where they live, what they do, and how they’re tied to their classmates. Never their secret.' },
    { id: 'essence', label: 'What the era felt like', hint: 'As the LLM summed it up for their story, with nothing real named.' },
    { id: 'listening', label: 'Listening habits', hint: 'New favourites, who they stopped playing, and the hour they play most.' },
    { id: 'media', label: 'Books, films and games', hint: 'Real titles from the era: finished, or liked.' },
    { id: 'activities', label: 'Activities', hint: 'Running, swimming and so on: how much, and whether it was new. Never where.' },
    { id: 'travels', label: 'Trips and cities, in disguise', hint: 'Your own LLM first turns each into a place in an invented world. Only that is passed on.' },
];
export const cleanShares = (raw) => (Array.isArray(raw) ? SHARES.map((s) => s.id).filter((id) => raw.includes(id)) : []);
/** How long each line of a conversation stays up (ms). */
export const LINE_MS = 5_000;
/** The most characters one person brings to a camp. */
export const MAX_BROUGHT = 5;
export const MAX_CAMP_PEOPLE = 8;
export const MAX_NOTE = 280;
export const MAX_CAMP_NAME = 60;
