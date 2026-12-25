/**
 * An exported Data Toy: the toy's own page, running from its recorded bundle
 * (which has been installed before this is loaded: some toys read it as they
 * load).
 *
 * Routing uses the URL hash (…/band-class/#/toys/band/<student>), so any
 * static host serves every page of the toy from the one address.
 */

import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { PluginToy } from 'wwp-shared';
import type { ToyExportBundle } from '../mode';
import '@fontsource/lato/400.css';
import '@fontsource/lato/400-italic.css';
import '@fontsource/lato/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '../../index.css';
import { ToyContext } from '../ToyContext';

// Every plugin's toys (plugins/<id>/toys.tsx); each toy's page loads lazily.
const modules = import.meta.glob<{ toys: PluginToy[] }>('../../../../plugins/*/toys.tsx', { eager: true });

export function start(bundle: ToyExportBundle) {
  const toy = Object.values(modules)
    .flatMap((m) => m.toys)
    .find((t) => t.id === bundle.toy);

  const root = createRoot(document.getElementById('root')!);
  if (!toy) {
    root.render(<p style={{ padding: 40, fontFamily: 'sans-serif' }}>This file holds a toy ({bundle.toy}) this version can&rsquo;t show.</p>);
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
}
