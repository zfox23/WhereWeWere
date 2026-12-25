/**
 * The runtime of a toy exported as one HTML file (see ../ToyExportButton.tsx).
 * Built on its own by client/vite.toy-export.config.ts into one script and
 * one stylesheet, which the Export button inlines into the file.
 */

import { bundle } from './boot';
import { start } from './start';

start(bundle);
