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
import { type Exhibit, type ExhibitKind } from './margin';
import type { BandMember } from './types';
/** `voice`: a bubble the guide says, which goes by itself; or a note signed by the owner, which comes open and stays until it's folded up. */
export declare const INTRO_MOMENTS: readonly [{
    readonly id: 'hello';
    readonly voice: 'guide';
    readonly label: 'Hello';
    readonly when: 'When someone arrives';
    readonly ask: 'Someone’s at the door and we’re all still tuning up. What do I say so they come in and turn the sound on?';
}, {
    readonly id: 'secret';
    readonly voice: 'owner';
    readonly label: 'The secret';
    readonly when: 'At the second student they open, or when they reveal the data';
    readonly ask: 'They keep asking what we are. What are we, really? What did you let somebody read to make us, and who wrote our stories down?';
}, {
    readonly id: 'flicker';
    readonly voice: 'guide';
    readonly label: 'A strange feeling';
    readonly when: 'Once they’ve read the secret';
    readonly ask: 'I had the strangest feeling just now, as if I nearly knew something. What was it?';
}, {
    readonly id: 'want';
    readonly voice: 'owner';
    readonly label: 'A class of their own';
    readonly when: 'A little after the secret, at their third student';
    readonly ask: 'They’ve met us, and now they want a class of their own. What do you tell them?';
}, {
    readonly id: 'camp';
    readonly voice: 'owner';
    readonly label: 'Band Camp';
    readonly when: 'When they get to Band Camp (in an exported copy)';
    readonly ask: 'Some of the people here aren’t yours. Whose are they, and why are they here with us?';
}];
export type IntroMoment = (typeof INTRO_MOMENTS)[number]['id'];
export declare const momentOf: (id: IntroMoment) => {
    readonly id: 'hello';
    readonly voice: 'guide';
    readonly label: 'Hello';
    readonly when: 'When someone arrives';
    readonly ask: 'Someone’s at the door and we’re all still tuning up. What do I say so they come in and turn the sound on?';
} | {
    readonly id: 'secret';
    readonly voice: 'owner';
    readonly label: 'The secret';
    readonly when: 'At the second student they open, or when they reveal the data';
    readonly ask: 'They keep asking what we are. What are we, really? What did you let somebody read to make us, and who wrote our stories down?';
} | {
    readonly id: 'flicker';
    readonly voice: 'guide';
    readonly label: 'A strange feeling';
    readonly when: 'Once they’ve read the secret';
    readonly ask: 'I had the strangest feeling just now, as if I nearly knew something. What was it?';
} | {
    readonly id: 'want';
    readonly voice: 'owner';
    readonly label: 'A class of their own';
    readonly when: 'A little after the secret, at their third student';
    readonly ask: 'They’ve met us, and now they want a class of their own. What do you tell them?';
} | {
    readonly id: 'camp';
    readonly voice: 'owner';
    readonly label: 'Band Camp';
    readonly when: 'When they get to Band Camp (in an exported copy)';
    readonly ask: 'Some of the people here aren’t yours. Whose are they, and why are they here with us?';
};
/** What's asked of the owner, so that there's something to answer. Never shown to anyone else. */
export interface IntroAsk {
    /** Who's asking. */
    by: string;
    ask: string;
    /** What they've found in their box. */
    thing: Exhibit | null;
}
/** What a student holds up as they say their line: a real thing, in the words its owner lets people see. */
export interface IntroFind extends Exhibit {
    /** Kept to its owner. */
    hidden: boolean;
}
export interface Intro {
    /** Whether anybody's shown it. */
    on: boolean;
    /** The owner's words. An empty one doesn't come up. */
    lines: Record<IntroMoment, string>;
    /** What each student says of the thing in their box, by member id. */
    puzzles: Record<string, string>;
    /** What each is talking about, by member id. A line without one is said empty-handed. */
    finds: Record<string, IntroFind>;
    contact: {
        /** Where "Let's talk" goes. `{message}` in it becomes the message. */
        url: string;
        label: string;
        /** `{service}` in it becomes where they listen to music. */
        message: string;
    };
    asks: {
        moments: Partial<Record<IntroMoment, IntroAsk>>;
        puzzles: Record<string, IntroAsk>;
    };
    /** When the questions were last written by the LLM. */
    asked_at: string | null;
}
export declare const INTRO: {
    bubble: number;
    note: number;
    ask: number;
    url: number;
    label: number;
    message: number;
    puzzles: number;
};
/** Longer than this and a bubble's gone before it's read. */
export declare const BUBBLE_IDEAL = 140;
/** How many students are puzzled in front of one newcomer. */
export declare const PUZZLED = 3;
export declare const noIntro: () => Intro;
/** An address somebody may be sent to; '' for anything else. */
export declare function cleanLink(v: unknown): string;
export declare function sanitizeIntro(v: unknown): Intro | null;
/** An intro with these changes: only the lines, puzzles and parts of the contact that are said. */
export declare function changedIntro(now: Intro | null, patch: Record<string, unknown>): Intro;
/** Anything at all to show. */
export declare const hasIntro: (i: Intro | null) => i is Intro;
/** The intro for somebody who's shown these members: what's said, and nothing of how it came to be. */
export declare function introFor(i: Intro | null, members: ReadonlySet<string>): Intro | null;
/** What's held up in front of others: only with something to say about it, and never what's kept back. */
export declare const shownFinds: (i: Intro, members?: ReadonlySet<string>) => Intro['finds'];
/** A thing as a stranger would find it: what's said of it to its owner is said to nobody. */
export declare function foundAs({ kind, title, detail, art_id, album }: Exhibit): IntroFind;
/** "found this in an old journal": another for each student, and each visit (`seed`). */
export declare function foundLine(kind: ExhibitKind, member: string, seed: number): string;
/** Whoever shows newcomers around: the newest student there is, once they're somebody. */
export declare function guideOf<M extends Pick<BandMember, 'id' | 'kind' | 'to'> & {
    character: {
        name: string;
    };
}>(members: readonly M[]): M | null;
/** `{plays}`, `{hours}`, `{years}`, `{students}` and `{since}` in somebody's words, as they are now. */
export declare function filledIn(text: string, members: readonly Pick<BandMember, 'kind' | 'from' | 'to' | 'stats'>[]): string;
export declare const INSERTS: string[];
/**
 * Whether something a student says seems to give the secret away. Only ever
 * pointed out: the words are the owner's.
 */
export declare function givesAway(text: string, owner: string | null): boolean;
/** What one newcomer has seen and done, kept on their device. */
export interface IntroProgress {
    /** Students they've opened, in order. */
    met: string[];
    /** Those of them who were puzzled. */
    puzzled: string[];
    /** Moments that have come up. */
    shown: IntroMoment[];
    /** Notes they've unfolded, and notes they've put away for good. */
    read: IntroMoment[];
    closed: IntroMoment[];
    revealed: boolean;
    /** How long they've been looking around (s). */
    spent: number;
    /** `spent`, when the secret was unfolded. */
    told: number | null;
}
export declare const newcomer: () => IntroProgress;
export declare function sanitizeProgress(v: unknown): IntroProgress;
/** Someone who keeps to the classroom, or to one student, is told the essentials anyway, after this long (s). */
export declare const PATIENCE: {
    secret: number;
    want: number;
};
export interface IntroPlace {
    page: 'class' | 'student' | 'camp';
    /** Whose page. */
    member?: string;
}
export type IntroShow = {
    kind: 'moment';
    id: IntroMoment;
} | {
    kind: 'puzzle';
    member: string;
};
/** The next thing for them to see where they are, if there's any. */
export declare function momentFor(i: Intro, p: IntroProgress, at: IntroPlace): IntroShow | null;
/** How long a bubble stays, by how much there is to read (ms). */
export declare const bubbleFor: (text: string) => number;
/** Where people listen to music, and how each gives them their history. */
export declare const MUSIC_SERVICES: readonly [{
    readonly id: 'spotify';
    readonly name: 'Spotify';
    readonly how: 'On spotify.com, go to Account › Account privacy › Download your data, and tick “Extended streaming history”. Confirm it in the email they send. It can take up to 30 days, so ask today.';
    readonly url: 'https://www.spotify.com/account/privacy/';
}, {
    readonly id: 'apple';
    readonly name: 'Apple Music';
    readonly how: 'Sign in at privacy.apple.com, choose “Request a copy of your data”, and tick “Apple Media Services information”. It usually takes about a week.';
    readonly url: 'https://privacy.apple.com/';
}, {
    readonly id: 'youtube';
    readonly name: 'YouTube Music';
    readonly how: 'At takeout.google.com, tick only “YouTube and YouTube Music”, keep only the history, and choose JSON as its format. It takes from a few hours to a few days.';
    readonly url: 'https://takeout.google.com/';
}, {
    readonly id: 'lastfm';
    readonly name: 'Last.fm';
    readonly how: 'There’s no button for it, but free tools can save your scrobbles as a CSV file with just your username.';
    readonly url: 'https://www.last.fm/';
}, {
    readonly id: 'amazon';
    readonly name: 'Amazon Music';
    readonly how: 'Search Amazon’s help for “Request My Data”, and choose Amazon Music, or all your data. It can take up to a month.';
    readonly url: null;
}, {
    readonly id: 'deezer';
    readonly name: 'Deezer';
    readonly how: 'On deezer.com, go to Account settings › My information › My personal data, and ask for your data.';
    readonly url: 'https://support.deezer.com/hc/en-gb/articles/17652312506653-How-to-Request-your-data';
}, {
    readonly id: 'tidal';
    readonly name: 'Tidal';
    readonly how: 'There’s no button for it: write to Tidal’s support, and ask for a copy of your personal data with your streaming history.';
    readonly url: 'https://support.tidal.com/';
}];
/** Where "Let's talk" goes; with where they listen, if they've said. */
export declare function contactLink({ url, message }: Intro['contact'], service?: string): string;
