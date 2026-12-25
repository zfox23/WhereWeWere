/**
 * Band Class — how far each newcomer has got with a class's introduction
 * (core/intro.ts), kept on their device, one record for each class; and
 * whether its owner is writing it just now.
 */
import { type Intro, type IntroProgress } from '../core/intro';
import type { BandView } from './api';
import type { ClassSource } from './useBand';
/** Where an exported copy keeps what's said at Band Camp, which has no class to ask. */
export declare const EXPORT_CAMP_NOTE_KEY = "music.band.campNote";
/** Which class it is, as far as this device is concerned. */
export declare const introKey: (source: ClassSource) => string;
export declare const introProgress: (key: string) => IntroProgress;
/** (`quietly`: nothing that's showing depends on it.) */
export declare function noteIntro(key: string, change: Partial<IntroProgress>, quietly?: boolean): void;
/** As if they'd never been here. For the owner, whose own class says nothing to them otherwise, this is also what begins it. */
export declare const beginIntro: (key: string) => void;
/** For tests: as if just opened. */
export declare const forgetIntro: () => void;
/** This class's introduction, when it's to be shown to whoever's looking; and how far they've got. */
export declare function useIntro(view: BandView | null, source: ClassSource): {
    key: string;
    intro: Intro | null;
    progress: IntroProgress;
};
/** In an exported copy: what its owner says at Band Camp, and who they are. */
export declare function campNote(): {
    text: string;
    by: string;
} | null;
export declare const writeIntro: (on: boolean) => void;
export declare const useWritingIntro: () => boolean;
