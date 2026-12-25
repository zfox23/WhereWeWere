/**
 * Band Class — the introduction somebody gives their class: a few words, all
 * their own, that turn up as a newcomer looks around. Nothing stands in the
 * way of looking around, and nothing is said twice.
 *
 * There are two voices. The students know nothing of the secret: that they're
 * all one person. The newest of them is the guide; and each may be puzzled by
 * something they've found in a box of a stranger's things (`puzzles`). The
 * owner's own notes tell the truth. Which comes when: momentFor.
 */
import { sanitizeExhibit } from './margin';
import { cleanText, hashString, isSegmentId } from './state';
/** `voice`: a bubble the guide says, which goes by itself; or a note signed by the owner, which comes open and stays until it's folded up. */
export const INTRO_MOMENTS = [
    { id: 'hello', voice: 'guide', label: 'Hello', when: 'When someone arrives', ask: 'Someone’s at the door and we’re all still tuning up. What do I say so they come in and turn the sound on?' },
    { id: 'secret', voice: 'owner', label: 'The secret', when: 'At the second student they open, or when they reveal the data', ask: 'They keep asking what we are. What are we, really? What did you let somebody read to make us, and who wrote our stories down?' },
    { id: 'flicker', voice: 'guide', label: 'A strange feeling', when: 'Once they’ve read the secret', ask: 'I had the strangest feeling just now, as if I nearly knew something. What was it?' },
    { id: 'want', voice: 'owner', label: 'A class of their own', when: 'A little after the secret, at their third student', ask: 'They’ve met us, and now they want a class of their own. What do you tell them?' },
    { id: 'camp', voice: 'owner', label: 'Band Camp', when: 'When they get to Band Camp (in an exported copy)', ask: 'Some of the people here aren’t yours. Whose are they, and why are they here with us?' },
];
export const momentOf = (id) => INTRO_MOMENTS.find((m) => m.id === id);
export const INTRO = { bubble: 280, note: 1500, ask: 400, url: 500, label: 40, message: 500, puzzles: 160 };
/** Longer than this and a bubble's gone before it's read. */
export const BUBBLE_IDEAL = 140;
/** How many students are puzzled in front of one newcomer. */
export const PUZZLED = 3;
export const noIntro = () => ({
    on: true,
    lines: { hello: '', secret: '', flicker: '', want: '', camp: '' },
    puzzles: {},
    finds: {},
    contact: { url: '', label: '', message: '' },
    asks: { moments: {}, puzzles: {} },
    asked_at: null,
});
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
/** An address somebody may be sent to; '' for anything else. */
export function cleanLink(v) {
    const t = cleanText(v, INTRO.url);
    if (!t)
        return '';
    try {
        // (Braces are only spoken for once there's a message to put in.)
        const u = new URL(t.replaceAll('{message}', 'x'));
        return ['https:', 'http:', 'mailto:', 'sms:'].includes(u.protocol) ? t : '';
    }
    catch {
        return '';
    }
}
function sanitizeAsk(v) {
    const r = obj(v);
    const ask = cleanText(r.ask, INTRO.ask);
    return ask && isSegmentId(r.by) ? { by: r.by, ask, thing: sanitizeExhibit(r.thing) } : null;
}
export function sanitizeIntro(v) {
    if (!v || typeof v !== 'object')
        return null;
    const r = v;
    const out = noIntro();
    out.on = r.on !== false;
    for (const m of INTRO_MOMENTS) {
        out.lines[m.id] = cleanText(obj(r.lines)[m.id], m.voice === 'guide' ? INTRO.bubble : INTRO.note, m.voice === 'owner');
        const ask = sanitizeAsk(obj(obj(r.asks).moments)[m.id]);
        if (ask)
            out.asks.moments[m.id] = ask;
    }
    for (const [id, text] of Object.entries(obj(r.puzzles)).slice(0, INTRO.puzzles)) {
        const line = cleanText(text, INTRO.bubble);
        if (isSegmentId(id) && line)
            out.puzzles[id] = line;
    }
    for (const [id, f] of Object.entries(obj(r.finds)).slice(0, INTRO.puzzles)) {
        const thing = sanitizeExhibit(f);
        if (isSegmentId(id) && thing)
            out.finds[id] = { ...thing, hidden: obj(f).hidden === true };
    }
    for (const [id, a] of Object.entries(obj(obj(r.asks).puzzles)).slice(0, INTRO.puzzles)) {
        const ask = sanitizeAsk(a);
        if (isSegmentId(id) && ask)
            out.asks.puzzles[id] = ask;
    }
    const c = obj(r.contact);
    out.contact = { url: cleanLink(c.url), label: cleanText(c.label, INTRO.label), message: cleanText(c.message, INTRO.message, true) };
    out.asked_at = typeof r.asked_at === 'string' && !Number.isNaN(Date.parse(r.asked_at)) ? r.asked_at : null;
    return out;
}
/** An intro with these changes: only the lines, puzzles and parts of the contact that are said. */
export function changedIntro(now, patch) {
    const i = now ?? noIntro();
    return sanitizeIntro({
        ...i,
        ...(typeof patch.on === 'boolean' ? { on: patch.on } : {}),
        lines: { ...i.lines, ...obj(patch.lines) },
        puzzles: { ...i.puzzles, ...obj(patch.puzzles) },
        finds: { ...i.finds, ...obj(patch.finds) },
        contact: { ...i.contact, ...obj(patch.contact) },
    });
}
/** Anything at all to show. */
export const hasIntro = (i) => !!i && (Object.values(i.lines).some(Boolean) || Object.keys(i.puzzles).length > 0);
/** The intro for somebody who's shown these members: what's said, and nothing of how it came to be. */
export function introFor(i, members) {
    if (!i?.on || !hasIntro(i))
        return null;
    return { ...noIntro(), lines: i.lines, contact: i.contact, puzzles: Object.fromEntries(Object.entries(i.puzzles).filter(([id]) => members.has(id))), finds: shownFinds(i, members) };
}
/** What's held up in front of others: only with something to say about it, and never what's kept back. */
export const shownFinds = (i, members) => Object.fromEntries(Object.entries(i.finds ?? {}).filter(([id, f]) => !f.hidden && !!i.puzzles[id] && (!members || members.has(id))));
/** A thing as a stranger would find it: what's said of it to its owner is said to nobody. */
export function foundAs({ kind, title, detail, art_id, album }) {
    const plain = detail.replace(/^You wrote at /, 'At ').replace(/^You wrote,? ?/, '');
    return { kind, title, detail: /\byour?\b/i.test(plain) ? '' : plain, ...(art_id ? { art_id } : {}), ...(album ? { album } : {}), hidden: false };
}
/** How a student came by it. They have a box of a stranger's things, and none of these says any more than that. */
const FOUND = {
    quote: ['found this in an old journal', 'found this on a page torn from a notebook', 'found this folded up very small', 'keeps rereading this'],
    song: ['can’t stop playing this', 'found this on a scratched CD', 'found this on an old mixtape', 'has had this stuck in their head all day'],
    album: ['found this at the bottom of the box', 'has worn this one out', 'found this with the case cracked'],
    artist: ['found a ticket stub for this', 'found this name on a worn-out T-shirt', 'found this name all over a mixtape'],
    place: ['found this circled on an old map', 'found a receipt from here', 'found a matchbook from here'],
    trip: ['found a postcard from here', 'found an old boarding pass', 'found this route drawn on a map'],
    event: ['found this in an old calendar', 'found this written on a ticket', 'found this circled in a diary'],
    media: ['found this with the corners worn', 'found this lent out and never given back', 'found this at the bottom of the box'],
    person: ['found this name on the back of a photo', 'found this name in an address book', 'found this name at the end of a letter'],
    activity: ['found this in an old logbook', 'found a page of tally marks for this', 'found this pinned to a training plan'],
    habit: ['worked this out from the scribbles', 'found this in the margins of a planner', 'found this on a sticky note'],
    season: ['found this month torn off a calendar', 'found this on a stack of old photos'],
};
/** "found this in an old journal": another for each student, and each visit (`seed`). */
export function foundLine(kind, member, seed) {
    const lines = FOUND[kind];
    return lines[(hashString(member) + (seed >>> 0)) % lines.length];
}
/** Whoever shows newcomers around: the newest student there is, once they're somebody. */
export function guideOf(members) {
    const newest = (list) => [...list].sort((a, b) => (a.to < b.to ? 1 : a.to > b.to ? -1 : 0))[0] ?? null;
    const eras = members.filter((m) => m.kind === 'era');
    return newest(eras.filter((m) => m.character.name)) ?? newest(eras) ?? members[0] ?? null;
}
/** `{plays}`, `{hours}`, `{years}`, `{students}` and `{since}` in somebody's words, as they are now. */
export function filledIn(text, members) {
    if (!text.includes('{'))
        return text;
    const eras = members.filter((m) => m.kind === 'era' || m.kind === 'interlude');
    const from = eras.map((m) => m.from).filter(Boolean).sort()[0];
    const to = eras.map((m) => m.to).filter(Boolean).sort().at(-1);
    const sum = (k) => Math.round(eras.reduce((n, m) => n + m.stats[k], 0)).toLocaleString('en-US');
    const values = {
        plays: sum('plays'),
        hours: sum('hours'),
        students: String(members.filter((m) => m.kind === 'era').length),
        since: from?.slice(0, 4) ?? '',
        years: from && to ? String(Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / (365.25 * 86_400_000)))) : '',
    };
    return text.replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all);
}
export const INSERTS = ['{plays}', '{hours}', '{years}', '{students}', '{since}'];
/**
 * Whether something a student says seems to give the secret away. Only ever
 * pointed out: the words are the owner's.
 */
export function givesAway(text, owner) {
    const name = owner?.trim().split(/\s+/)[0]?.replace(/[^\p{L}\p{N}'’-]/gu, '');
    const who = ['you', 'him', 'her', 'them', 'me', 'us', 'one person', 'the same person', ...(name ? [name] : [])].join('|');
    return [
        new RegExp(`\\b(version|part|piece|chapter|side|era)s? of (${who})\\b`, 'i'),
        new RegExp(`\\b(we|we['’]re|we are|I['’]?m|I am) (all )?(really |just |actually )?(${['one person', 'the same person', ...(name ? [name] : [])].join('|')})\\b`, 'i'),
        /\bmade (me|us) (out of|from|up)\b/i,
        /\b(an? )?(AI|LLM|language model)\b/,
        /\bfictional\b|\bnot real\b|\byour data\b|\b(his|her|their) data\b/i,
    ].some((r) => r.test(text));
}
export const newcomer = () => ({ met: [], puzzled: [], shown: [], read: [], closed: [], revealed: false, spent: 0, told: null });
export function sanitizeProgress(v) {
    const r = obj(v);
    const ids = (x) => (Array.isArray(x) ? x.filter((i) => typeof i === 'string').slice(0, 300) : []);
    const moments = (x) => ids(x).filter((i) => INTRO_MOMENTS.some((m) => m.id === i));
    const seconds = (x) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
    return { met: ids(r.met), puzzled: ids(r.puzzled), shown: moments(r.shown), read: moments(r.read), closed: moments(r.closed), revealed: r.revealed === true, spent: seconds(r.spent), told: r.told === null || r.told === undefined ? null : seconds(r.told) };
}
/** Someone who keeps to the classroom, or to one student, is told the essentials anyway, after this long (s). */
export const PATIENCE = { secret: 150, want: 270 };
/** From reading the secret to being offered a class, for someone who's stopped meeting students (s). */
const THINK = 45;
/** The next thing for them to see where they are, if there's any. */
export function momentFor(i, p, at) {
    const due = (id) => !!i.lines[id] && !p.shown.includes(id);
    const show = (id) => ({ kind: 'moment', id });
    if (at.page === 'camp')
        return due('camp') ? show('camp') : null;
    if (due('hello'))
        return show('hello');
    if (at.member && i.puzzles[at.member] && !p.puzzled.includes(at.member) && p.puzzled.length < PUZZLED)
        return { kind: 'puzzle', member: at.member };
    if (due('secret') && (p.met.length >= 2 || p.revealed || p.spent >= PATIENCE.secret))
        return show('secret');
    const told = p.read.includes('secret') || !i.lines.secret;
    if (due('flicker') && i.lines.secret && told)
        return show('flicker');
    if (due('want')) {
        const ready = told && (p.met.length >= 3 || (p.told !== null && p.spent - p.told >= THINK));
        if (ready || p.spent >= PATIENCE.want)
            return show('want');
    }
    return null;
}
/** How long a bubble stays, by how much there is to read (ms). */
export const bubbleFor = (text) => Math.max(5000, Math.min(15_000, 2500 + text.split(/\s+/).length * 380));
// --- a class of their own ------------------------------------------------------------------
/** Where people listen to music, and how each gives them their history. */
export const MUSIC_SERVICES = [
    { id: 'spotify', name: 'Spotify', how: 'On spotify.com, go to Account › Account privacy › Download your data, and tick “Extended streaming history”. Confirm it in the email they send. It can take up to 30 days, so ask today.', url: 'https://www.spotify.com/account/privacy/' },
    { id: 'apple', name: 'Apple Music', how: 'Sign in at privacy.apple.com, choose “Request a copy of your data”, and tick “Apple Media Services information”. It usually takes about a week.', url: 'https://privacy.apple.com/' },
    { id: 'youtube', name: 'YouTube Music', how: 'At takeout.google.com, tick only “YouTube and YouTube Music”, keep only the history, and choose JSON as its format. It takes from a few hours to a few days.', url: 'https://takeout.google.com/' },
    { id: 'lastfm', name: 'Last.fm', how: 'There’s no button for it, but free tools can save your scrobbles as a CSV file with just your username.', url: 'https://www.last.fm/' },
    { id: 'amazon', name: 'Amazon Music', how: 'Search Amazon’s help for “Request My Data”, and choose Amazon Music, or all your data. It can take up to a month.', url: null },
    { id: 'deezer', name: 'Deezer', how: 'On deezer.com, go to Account settings › My information › My personal data, and ask for your data.', url: 'https://support.deezer.com/hc/en-gb/articles/17652312506653-How-to-Request-your-data' },
    { id: 'tidal', name: 'Tidal', how: 'There’s no button for it: write to Tidal’s support, and ask for a copy of your personal data with your streaming history.', url: 'https://support.tidal.com/' },
];
/** Where "Let's talk" goes; with where they listen, if they've said. */
export function contactLink({ url, message }, service) {
    const text = message.replace(/\{service\}\s?/g, service ? `${service} ` : '').replace(/[ \t]{2,}/g, ' ').trim();
    return url.replaceAll('{message}', encodeURIComponent(text));
}
