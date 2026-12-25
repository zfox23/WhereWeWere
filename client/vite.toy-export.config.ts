/**
 * The runtime of Data Toys exported as one file (src/toyExport/runtime/main.tsx;
 * for folders see vite.toy-site.config.ts): one
 * script and one stylesheet with every asset inlined, which the Export
 * button copies into the HTML file it saves. Built after the app, into
 * dist/toy-export/ (`npm run build`).
 */

import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Fontsource ships every script's subset (Cyrillic, Greek, Vietnamese…) in
 * WOFF2 and WOFF. Inlined, that would be megabytes of fonts no one sees:
 * keep the Latin subsets as WOFF2 (every browser that runs the toys reads it).
 */
export function latinFontsOnly(): Plugin {
  return {
    name: 'toy-export-latin-fonts',
    enforce: 'pre',
    transform(code, id) {
      if (!/@fontsource\/[^/]+\/[^/]*\.css$/.test(id.split('?')[0])) return null;
      return code
        .replace(/\/\*[^*]*\*\/\s*@font-face\s*{[^}]*}/g, (block) => (/-latin(-ext)?-\d+-(normal|italic)\.woff2/.test(block) ? block : ''))
        .replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, '');
    },
  };
}

/**
 * Band Class's Search Constellation is its owner's alone: an exported copy
 * has no page for it (the package sees to that), and here none of its code,
 * nor its name, goes into the file either.
 */
export function withoutSearchConstellation(): Plugin {
  // (Its name becomes a file's, in a folder export.)
  const NOTHING = '\0left-out';
  return {
    name: 'toy-export-without-search-constellation',
    enforce: 'pre',
    resolveId: (id, from) => (/(^|\/)SkyPage(\.js)?$/.test(id) && from?.includes('band-class') ? NOTHING : null),
    load: (id) => (id === NOTHING ? 'export default () => null;' : null),
    transform: (code, id) => (/band-class\/lib\/esm\/ui\/ClassroomPage\.js$/.test(id.split('?')[0]) ? code.replaceAll('Search Constellation', '') : null),
  };
}

export default defineConfig({
  resolve: {
    alias: {
      'wwp-shared': path.resolve(here, '../shared/src'),
    },
  },
  plugins: [react(), latinFontsOnly(), withoutSearchConstellation()],
  define: {
    // Library builds leave process.env alone; React reads it.
    'process.env.NODE_ENV': JSON.stringify('production'),
    'import.meta.env.VITE_TOY_EXPORT': 'true',
  },
  publicDir: false,
  build: {
    outDir: 'dist/toy-export',
    emptyOutDir: true,
    // Fonts and images go inside the script and stylesheet.
    assetsInlineLimit: () => true,
    cssCodeSplit: false,
    sourcemap: false,
    lib: {
      entry: path.resolve(here, 'src/toyExport/runtime/main.tsx'),
      formats: ['iife'],
      name: 'WhereWeWereToy',
      fileName: () => 'runtime.js',
      cssFileName: 'runtime',
    },
  },
});
