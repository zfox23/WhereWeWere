/** Band Camp — a character's card, and the drawer: who's here, whom one brings, and the journal. */
import { type ReactNode } from 'react';
import { type CampCharacter, type CampPerson, type CampView, type Talk } from '../core';
export declare function CampCard({ camp, who, person, mine, actions, onClose }: {
    camp: CampView;
    who: CampCharacter;
    person: CampPerson | null;
    mine: CampCharacter | null;
    actions: ReactNode;
    onClose: () => void;
}): import("react").JSX.Element;
export type DrawerTab = 'people' | 'bring' | 'journal';
export declare function CampDrawer({ tab, camp, here, talks, onChanged, onDone }: {
    tab: DrawerTab;
    camp: CampView;
    here: string[];
    talks: Talk[];
    onChanged: () => Promise<void>;
    onDone: () => void;
}): import("react").JSX.Element;
