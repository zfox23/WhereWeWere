/**
 * The runtime of a toy exported as a folder of files (../site.ts), built by
 * client/vite.toy-site.config.ts. What was recorded is fetched first; the
 * toys' code is only loaded once it's there.
 */

import { installToySite } from '../install';

installToySite()
  .then(async (bundle) => (await import('./start')).start(bundle))
  .catch((e: unknown) => {
    const p = document.createElement('p');
    p.textContent = e instanceof Error ? e.message : 'This page couldn’t be opened.';
    document.getElementById('root')!.replaceChildren(p);
    console.error(e);
  });
