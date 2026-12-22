/**
 * Band Camp — who has a camp open now, who's being walked where, and telling
 * everyone there what happens (server-sent events: it goes through any proxy
 * and signs in like every other request).
 *
 * Kept in this process: a second server would need the hub to be shared.
 */
import type { Response } from 'express';
import type { LiveEvent, Steer } from '../core';
export declare class CampHub {
    private rooms;
    private room;
    here(campId: string): string[];
    steers(campId: string): Map<string, Steer>;
    send(campId: string, e: LiveEvent): void;
    join(campId: string, personId: string, res: Response): void;
    steer(campId: string, key: string, steer: Steer): void;
    /** The characters someone was walking (all but `except`) go back to wandering. */
    letGo(campId: string, personId: string, except?: string): void;
    /** Close the camp for someone (or everyone). */
    dismiss(campId: string, personId?: string): void;
    private tidy;
}
