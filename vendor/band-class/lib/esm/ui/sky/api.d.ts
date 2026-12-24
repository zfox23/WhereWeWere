/** Band Class — asking for the Search Constellation. */
import type { SkyGroup, SkyView, StarView } from '../../core';
export declare const skyApi: {
    get: () => Promise<SkyView>;
    draw: (fresh: boolean) => Promise<{
        job: {
            id: string;
        };
    }>;
    group: (id: string, patch: Partial<Pick<SkyGroup, 'name' | 'colour' | 'hidden'>>) => Promise<SkyGroup>;
    star: (id: string) => Promise<StarView>;
    deleteStar: (id: string, pages: boolean) => Promise<void>;
};
