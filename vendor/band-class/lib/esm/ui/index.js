/**
 * Band Class for a browser. The host app calls configureBand() once, then
 * shows <BandClass /> at its base path (`<base>/*`) and <OpenClass /> at the
 * page links open (`…/:token/*`).
 */
export { BandClass, OpenClass } from './BandToy';
export { configureBand } from './host';
export { snapshotBand } from './snapshot';
