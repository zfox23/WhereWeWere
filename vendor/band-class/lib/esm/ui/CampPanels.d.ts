/** Band Camp — a character's card, and the drawer: who's here, whom one brings, and the journal (Journal.tsx). */
import { type ReactNode } from 'react';
import { type CampCharacter, type CampOpinions, type CampPerson, type CampView, type Talk } from '../core';
import { type Drawn } from './Journal';
export declare function CampCard({ camp, who, person, mine, opinions, actions, onClose }: {
    camp: CampView;
    who: CampCharacter;
    person: CampPerson | null;
    mine: CampCharacter | null;
    opinions: CampOpinions;
    actions: ReactNode;
    onClose: () => void;
}): import("react").JSX.Element;
export type DrawerTab = 'people' | 'bring' | 'opinions' | 'journal';
export declare function CampDrawer({ tab, camp, cast, here, talks, opinions, walking, onAsked, onChanged, onDone }: {
    tab: DrawerTab;
    camp: CampView;
    cast: readonly Drawn[];
    here: string[];
    talks: Talk[];
    opinions: CampOpinions; /** Whom one is walking. */
    walking: string | null;
    onAsked: (o: CampOpinions) => void;
    onChanged: () => Promise<void>;
    onDone: () => void;
}): import("react").JSX.Element;
