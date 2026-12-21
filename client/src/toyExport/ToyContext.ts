/**
 * The Data Toy whose page is showing (set by the app's toy routes and by an
 * exported file's runtime), for the Export button.
 */

import { createContext, useContext } from 'react';
import type { PluginToy } from 'wwp-shared';

export const ToyContext = createContext<PluginToy | null>(null);

export const useToy = (): PluginToy | null => useContext(ToyContext);
