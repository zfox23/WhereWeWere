/**
 * Band Class — the class's journal: what one's students have said to each
 * other, in their rooms and at Band Camp, and to other people's characters
 * there. It's its person's own copy: what was said at a camp stays in it when
 * the camp has closed. Shapes the server sends; no server code here.
 */
/** How they're found in a class's own journal. */
export const ownKey = (memberId) => `:${memberId}`;
