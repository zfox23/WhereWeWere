/**
 * The runtime of an exported Data Toy: the toy's own page, running from the
 * recorded bundle embedded in the HTML file (see ../ToyExportButton.tsx).
 * Built on its own by client/vite.toy-export.config.ts into one script and
 * one stylesheet, which the Export button inlines into the file.
 *
 * Routing uses the URL hash (…/band-class.html#/toys/band/<student>), so any
 * static host serves every page of the toy from the one file.
 */

import { bundle } from './boot';
import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { PluginToy } from 'wwp-shared';
import '@fontsource/lato/400.css';
import '@fontsource/lato/400-italic.css';
import '@fontsource/lato/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '../../index.css';
import { ToyContext } from '../ToyContext';

// Every plugin's toys (plugins/<id>/toys.tsx); each toy's page loads lazily.
const modules = import.meta.glob<{ toys: PluginToy[] }>('../../../../plugins/*/toys.tsx', { eager: true });
const toy = Object.values(modules)
  .flatMap((m) => m.toys)
  .find((t) => t.id === bundle.toy);

const root = createRoot(document.getElementById('root')!);
if (!toy) {
  root.render(<p style={{ padding: 40, fontFamily: 'sans-serif' }}>This file holds a toy ({bundle.toy}) this version can't show.</p>);
} else {
  const Page = toy.page;
  root.render(
    <StrictMode>
      <HashRouter>
        <ToyContext.Provider value={toy}>
          <Suspense fallback={null}>
            <Routes>
              <Route path={`${toy.path}/*`} element={<Page />} />
              <Route path="*" element={<Navigate to={toy.path} replace />} />
            </Routes>
          </Suspense>
        </ToyContext.Provider>
      </HashRouter>
    </StrictMode>,
  );
}
