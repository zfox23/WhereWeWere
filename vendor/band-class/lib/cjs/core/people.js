"use strict";
/**
 * Band Class — the people in it: invites into a classroom, its guestbook,
 * the link anyone can open, and camps. Shapes the server sends; no server
 * code here.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_CAMP_NAME = exports.MAX_NOTE = exports.MAX_CAMP_PEOPLE = exports.MAX_BROUGHT = exports.LINE_MS = exports.cleanShares = exports.SHARES = void 0;
// --- camp ------------------------------------------------------------------------
/**
 * What a character may draw on in conversation, and in what they make of
 * others (core/opinions.ts), beyond their card. Each is
 * ticked by their person, for each character at each camp; all off at first.
 * Hard subjects and margin notes are left out whatever is ticked.
 */
exports.SHARES = [
    { id: 'story', label: 'Their story may come up', hint: 'With their familiar, sidekick, room and the line that sums them up.' },
    { id: 'universe', label: 'Their place in your universe', hint: 'Where they live, what they do, and how they’re tied to their classmates. Never their secret.' },
    { id: 'essence', label: 'What the era felt like', hint: 'As the LLM summed it up for their story, with nothing real named.' },
    { id: 'listening', label: 'Listening habits', hint: 'New favourites, who they stopped playing, and the hour they play most.' },
    { id: 'media', label: 'Books, films and games', hint: 'Real titles from the era: finished, or liked.' },
    { id: 'activities', label: 'Activities', hint: 'Running, swimming and so on: how much, and whether it was new. Never where.' },
    { id: 'travels', label: 'Trips and cities, in disguise', hint: 'Your own LLM first turns each into a place in an invented world. Only that is passed on.' },
];
const cleanShares = (raw) => (Array.isArray(raw) ? exports.SHARES.map((s) => s.id).filter((id) => raw.includes(id)) : []);
exports.cleanShares = cleanShares;
/** How long each line of a conversation stays up (ms). */
exports.LINE_MS = 5_000;
/** The most characters one person brings to a camp. */
exports.MAX_BROUGHT = 5;
exports.MAX_CAMP_PEOPLE = 8;
exports.MAX_NOTE = 280;
exports.MAX_CAMP_NAME = 60;
