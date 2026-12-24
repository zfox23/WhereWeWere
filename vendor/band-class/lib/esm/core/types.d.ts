/**
 * Band Class — the shapes the server sends the client. No server code here,
 * so the client build can import it.
 */
import type { Person } from './people';
import type { CastMember, BandGuest, BandSegment, BandState, Character } from './state';
export interface BandSong {
    song_key: string;
    title: string;
    artists: string[];
    album: string | null;
    /** The album's identity for its page (/music/album?ref=), when the play named one. */
    album_ref?: string | null;
    plays: number;
    /** Album art (GET /api/v1/music/albums/:id/art). */
    art_id: string | null;
    /** A preview was found (GET /api/v1/music/previews/audio?song_key=). */
    preview: boolean;
    /** Looked up before (with or without a find). */
    looked_up: boolean;
}
export interface BandStats {
    plays: number;
    hours: number;
    songs: number;
    artists: number;
    days: number;
    first_play: string | null;
    last_play: string | null;
    busiest_day: {
        date: string;
        plays: number;
    } | null;
    /** 0–23, the hour most played in (local time). */
    peak_hour: number | null;
    top_songs: BandSong[];
    top_artists: {
        name: string;
        plays: number;
    }[];
    top_albums: {
        title: string;
        artist: string;
        plays: number;
        art_id: string | null;
        album_ref?: string | null;
    }[];
    genres: {
        name: string;
        plays: number;
    }[];
    /** Artists first heard in this span. */
    new_artists: {
        name: string;
        plays: number;
    }[];
}
/** One student, interlude or guest as the class shows it. */
export interface BandMember {
    id: string;
    kind: 'era' | 'interlude' | 'guest' | 'junior';
    /** YYYY-MM-DD, inclusive. Both empty for someone with no era. */
    from: string;
    to: string;
    stats: BandStats;
    character: Character;
    /** The listening behind them written up, for what the character doesn't say itself. */
    auto?: WriteUp;
    /** For a guest: what defines them. */
    guest?: BandGuest;
    /** For someone put in by hand: their era in words. */
    cast?: Pick<CastMember, 'era'>;
}
/** The listening behind someone, in words (with the stories' markup). */
export interface WriteUp {
    /** Three things to know, for their card. */
    highlights: string[];
    /** All of it, as a list. */
    data: string;
}
export interface BandView {
    /** Who is looking: the owner; someone they invited; or anyone with the link. */
    access: 'owner' | 'visitor' | 'link';
    /** Whose class it is (for the owner too). Null through a link that doesn't say. */
    owner: Person | null;
    /** Whether stories came along (a link may leave them out). */
    stories: boolean;
    /** Members a link leaves out. */
    others: number;
    state: BandState;
    /** "Room <year of first play>". */
    default_title: string;
    first_month: string | null;
    last_month: string | null;
    /** What detection would choose now (for "re-detect"). */
    detected: BandSegment[];
    /** Whether the segments are the user's own (else detected). */
    custom_segments: boolean;
    members: BandMember[];
    llm_configured: boolean;
    /** A draft job in progress, if any. */
    draft_job_id: string | null;
    /** They have a Search Constellation to go to (core/sky.ts). Only ever said to the owner, and never in an exported copy. */
    constellation?: boolean;
}
/** Songs and artists to make a guest from. */
export interface PickCandidates {
    songs: {
        song_key: string;
        title: string;
        artist: string;
        plays: number;
    }[];
    artists: {
        name: string;
        plays: number;
    }[];
}
