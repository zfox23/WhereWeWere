/**
 * The runtime of Data Toys exported as a folder (src/toyExport/runtime/site.tsx):
 * scripts, workers, styles and fonts as files of their own, and files.json,
 * which says what they are and which are wanted first (SiteRuntime in
 * src/toyExport/site.ts). The Export button packs them into its ZIP. Built
 * last, into dist/toy-export/site/ (`npm run build`).
 */

import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { latinFontsOnly, withoutSearchConstellation } from './vite.toy-export.config';

const here = path.dirname(fileURLToPath(import.meta.url));

interface Chunk {
  type: 'chunk';
  fileName: string;
  isEntry: boolean;
  facadeModuleId: string | null;
  imports: string[];
  dynamicImports: string[];
  viteMetadata?: { importedCss: Set<string> };
}

/** Writes files.json. */
export function siteFiles(): Plugin {
  return {
    name: 'toy-site-files',
    enforce: 'post',
    generateBundle(_, out) {
      const all = out as unknown as Record<string, Chunk | { type: 'asset'; fileName: string }>;
      const chunks = Object.values(all).filter((c): c is Chunk => c.type === 'chunk');
      /** These, and everything they can't start without. */
      const needs = (names: string[]) => {
        const seen = new Set<string>();
        const visit = (name: string) => {
          const c = all[name];
          if (seen.has(name) || c?.type !== 'chunk') return;
          seen.add(name);
          c.imports.forEach(visit);
        };
        names.forEach(visit);
        const css = new Set([...seen].flatMap((n) => [...((all[n] as Chunk).viteMetadata?.importedCss ?? [])]));
        return { css: [...css], js: [...seen] };
      };
      const entry = chunks.find((c) => c.isEntry && c.facadeModuleId?.endsWith('site.tsx'));
      if (!entry) throw new Error('The toy site has no entry');
      const first = needs([entry.fileName, ...entry.dynamicImports]);
      const byPlugin = new Map<string, string[]>();
      for (const c of chunks) {
        const plugin = /\/plugins\/([^/]+)\//.exec(c.facadeModuleId ?? '')?.[1];
        if (plugin) byPlugin.set(plugin, [...(byPlugin.get(plugin) ?? []), c.fileName]);
      }
      this.emitFile({
        type: 'asset',
        fileName: 'files.json',
        source: JSON.stringify({ files: Object.keys(all).sort(), entry: entry.fileName, ...first, plugins: Object.fromEntries([...byPlugin].map(([id, names]) => [id, needs(names)])) }),
      });
    },
  };
}

export default defineConfig({
  // It may be put in any folder.
  base: './',
  resolve: {
    alias: {
      'wwp-shared': path.resolve(here, '../shared/src'),
    },
  },
  plugins: [react(), latinFontsOnly(), withoutSearchConstellation(), siteFiles()],
  define: {
    'import.meta.env.VITE_TOY_EXPORT': 'true',
  },
  publicDir: false,
  worker: { format: 'es' },
  build: {
    outDir: 'dist/toy-export/site',
    emptyOutDir: true,
    assetsDir: 'app',
    sourcemap: false,
    rollupOptions: { input: path.resolve(here, 'src/toyExport/runtime/site.tsx') },
  },
});
