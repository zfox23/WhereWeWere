/** Band Camp — what's sent as it happens. */
import type { Talk } from '../people';
import type { Steer } from './wander';
export type LiveEvent = 
/** First on joining, and again after a dropped connection. */
{
    type: 'hello';
    now: number;
    here: string[];
    steers: Record<string, Steer>;
}
/** Whose browsers are open here now. */
 | {
    type: 'here';
    here: string[];
} | {
    type: 'steer';
    key: string;
    steer: Steer;
}
/** Who's there, or what's said about them, changed: load it again. */
 | {
    type: 'changed';
}
/** `id` gone from the journal, or one new or finished. */
 | {
    type: 'talk';
    talk: Omit<Talk, 'removable'>;
} | {
    type: 'untalk';
    id: string;
}
/** What they make of each other changed, or is being written: load it again. */
 | {
    type: 'opinions';
}
/** No longer at this camp (left, removed, or it closed). */
 | {
    type: 'bye';
};
