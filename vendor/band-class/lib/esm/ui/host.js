/**
 * What Band Class's pages need from the app they're in. The app calls
 * `configureBand` once, before showing any of them (WhereWeWere:
 * plugins/music/ui/bandHost.tsx).
 */
let current = null;
export function configureBand(host) {
    current = host;
}
export function bandHost() {
    if (!current)
        throw new Error('Band Class: call configureBand() first');
    return current;
}
/** An exported copy: a page on its own, for reading. (False before there's a host.) */
export const isExported = () => !!current?.exported();
/** Whether there are workers to be had here. */
export const hasWorkers = () => typeof Worker !== 'undefined' && (current?.exported()?.workers ?? !isExported());
