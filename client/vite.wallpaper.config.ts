/**
 * The runtime of Band Class wallpapers (src/toyExport/runtime/wallpaper.ts):
 * one plain script, for the "Export to Wallpaper Engine" button to put in its
 * ZIP. Built after the app, into dist/toy-export/wallpaper/ (`npm run build`).
 */

import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  define: {
    // Library builds leave process.env alone; React reads it.
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  publicDir: false,
  build: {
    outDir: 'dist/toy-export/wallpaper',
    emptyOutDir: true,
    sourcemap: false,
    lib: {
      entry: path.resolve(here, 'src/toyExport/runtime/wallpaper.ts'),
      formats: ['iife'],
      name: 'BandClassWallpaper',
      fileName: () => 'wallpaper.js',
    },
  },
});
