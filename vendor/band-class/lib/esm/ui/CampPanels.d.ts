/** Band Camp — a character's card, and the drawer: who's here, whom one brings, and the journal (Journal.tsx). */
import { type ReactNode } from 'react';
import { type CampCharacter, type CampPerson, type CampView, type Talk } from '../core';
import { type Drawn } from './Journal';
export declare function CampCard({ camp, who, person, mine, actions, onClose }: {
    camp: CampView;
    who: CampCharacter;
    person: CampPerson | null;
    mine: CampCharacter | null;
    actions: ReactNode;
    onClose: () => void;
}): import("react").JSX.Element;
export type DrawerTab = 'people' | 'bring' | 'journal';
export declare function CampDrawer({ tab, camp, cast, here, talks, onChanged, onDone }: {
    tab: DrawerTab;
    camp: CampView;
    cast: readonly Drawn[];
    here: string[];
    talks: Talk[];
    onChanged: () => Promise<void>;
    onDone: () => void;
}): import("react").JSX.Element;
