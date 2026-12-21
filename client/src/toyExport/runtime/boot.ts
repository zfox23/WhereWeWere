/**
 * First thing an exported toy runs: unpack the recorded toy and answer
 * fetch() from it, before any toy module loads (main.tsx imports this first).
 */

import { installToyExport } from '../install';

export const bundle = installToyExport();
