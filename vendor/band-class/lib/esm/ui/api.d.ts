/**
 * Band Class — asking the server. Paths are the band router's (server/*Routes.ts).
 */
import type { Answer, BandGuest, BandSegment, BandView, CampOpinions, CampSummary, CampView, CatalogOverrides, Character, CharacterField, ClassFile, Common, GuestNote, Intro, JournalEntry, JournalNow, JournalPage, OpenLink, Opinion, PeopleView, PickCandidates, ShareId, Steer, Talk } from '../core';
export type { BandView, BandMember, BandStats, BandSong, PickCandidates } from '../core/types';
export type { BandGuest, BandSegment, CatalogOverrides, Character, CharacterField } from '../core/state';
export type { JobStatus } from './host';
export type GuestInput = Pick<BandGuest, 'from' | 'to' | 'songs' | 'artists'>;
export interface CharacterPatch {
    name?: string;
    title?: string;
    instrument?: string;
    look?: Partial<Character['look']>;
    scene?: Partial<Character['scene']>;
    moods?: [string, number][];
    sections?: Partial<Character['sections']>;
    note?: string;
    details?: [string, string][];
    blurb?: string;
    highlights?: string[];
    data?: string;
    /** What's left taped in the margin, and its words. */
    captions?: {
        id: string;
        text: string;
    }[];
    headings?: Character['headings'];
    /** The rooms they go to; and one they're kept in or sent to (null: let go). */
    rounds?: Partial<Pick<Character['rounds'], 'haunts' | 'held'>>;
}
/** What's to change of the introduction. */
export interface IntroPatch {
    on?: boolean;
    lines?: Partial<Intro['lines']>;
    puzzles?: Record<string, string>;
    finds?: Intro['finds'];
    contact?: Partial<Intro['contact']>;
}
export interface DraftRequest {
    ids?: string[];
    fields?: CharacterField[];
    force?: boolean;
    onlyNew?: boolean;
    /** Start over: everything goes, but the margin notes. */
    fresh?: boolean;
    /** Only the rooms they go to. */
    rooms?: boolean;
    /** Only the questions the one in `ids` would ask. */
    interview?: boolean;
    /** Only what the class would ask whoever writes its introduction. */
    intro?: boolean;
}
export declare const bandApi: {
    get: () => Promise<BandView>;
    setTitle: (body: {
        title?: string | null;
        subtitle?: string | null;
        cast_only?: boolean;
        open_notes?: boolean;
        open_journal?: boolean;
    }) => Promise<{
        title: string | null;
        subtitle: string | null;
        cast_only: boolean;
        open_notes: boolean;
        open_journal: boolean;
    }>;
    setIntro: (patch: IntroPatch) => Promise<Intro>;
    file: () => Promise<ClassFile>;
    openFile: (file: unknown, replace?: boolean) => Promise<BandView>;
    addJunior: (era: string) => Promise<{
        id: string;
        view: BandView;
    }>;
    setEra: (id: string, era: string) => Promise<BandView>;
    removeCast: (id: string) => Promise<BandView>;
    setSegments: (segments: BandSegment[]) => Promise<BandView>;
    resetSegments: () => Promise<BandView>;
    patchCharacter: (id: string, patch: CharacterPatch) => Promise<Character>;
    saveAnswers: (id: string, interview: string, answers: Answer[]) => Promise<Character>;
    closeInterview: (id: string, interview: string, answers: Answer[], lines: {
        q: number;
        text: string;
    }[]) => Promise<Character>;
    reroll: (id: string, song_key: string) => Promise<BandView>;
    rerollAll: (id: string) => Promise<BandView>;
    draft: (body: DraftRequest) => Promise<{
        job: {
            id: string;
        };
    }>;
    pick: (from: string, to: string, q?: string) => Promise<PickCandidates>;
    addGuest: (guest: GuestInput) => Promise<{
        id: string;
        view: BandView;
    }>;
    patchGuest: (id: string, guest: Partial<GuestInput>) => Promise<BandView>;
    deleteGuest: (id: string) => Promise<BandView>;
    setCatalog: (catalog: CatalogOverrides) => Promise<{
        catalog: CatalogOverrides;
    }>;
    job: (id: string) => Promise<import("./host").JobStatus>;
    cancelJob: (id: string) => Promise<unknown>;
    visit: (personId: string) => Promise<BandView>;
    open: (token: string) => Promise<BandView>;
    people: () => Promise<PeopleView>;
    setSharing: (on: boolean) => Promise<PeopleView>;
    invite: (username: string) => Promise<PeopleView>;
    answerInvite: (id: string, accept: boolean) => Promise<PeopleView>;
    endInvite: (id: string) => Promise<PeopleView>;
    setLink: (link: Pick<OpenLink, 'members' | 'stories' | 'notes'>) => Promise<OpenLink>;
    dropLink: () => Promise<void>;
    notes: (personId: string) => Promise<GuestNote[]>;
    leaveNote: (personId: string, text: string, memberId: string | null) => Promise<GuestNote[]>;
    removeNote: (personId: string, id: string) => Promise<GuestNote[]>;
};
export declare const journalApi: {
    /** `person`: somebody else's, who shares it. */
    page: (o?: {
        person?: string;
        who?: string;
        where?: string;
        before?: string;
    }) => Promise<JournalPage>;
    seen: () => Promise<void>;
    now: () => Promise<JournalNow>;
    talk: (place: string) => Promise<JournalEntry>;
    remove: (id: string) => Promise<void>;
};
export declare const campApi: {
    list: () => Promise<CampSummary[]>;
    create: (name: string) => Promise<{
        id: string;
    }>;
    get: (id: string) => Promise<CampView>;
    rename: (id: string, name: string) => Promise<void>;
    close: (id: string) => Promise<void>;
    invite: (id: string, username: string) => Promise<void>;
    leave: (id: string, personId: string) => Promise<void>;
    answer: (id: string, accept: boolean) => Promise<void>;
    bring: (id: string, characters: {
        member_id: string;
        shares: ShareId[];
    }[]) => Promise<void>;
    walk: (id: string, memberId: string, x: number, y: number) => Promise<Steer>;
    release: (id: string) => Promise<void>;
    common: (id: string, a: string, b: string) => Promise<Common>;
    talks: (id: string) => Promise<Talk[]>;
    talk: (id: string, mine: string, other: string) => Promise<Omit<Talk, "removable">>;
    opinions: (id: string) => Promise<CampOpinions>;
    askOpinions: (id: string) => Promise<CampOpinions>;
    opinionHistory: (id: string, by: string, of: string) => Promise<Opinion[]>;
    removeOpinion: (id: string, opinion: string) => Promise<void>;
    removeTalk: (id: string, talk: string) => Promise<void>;
};
