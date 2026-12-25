/**
 * Export: saves the whole toy to put online. Most toys are one static HTML
 * file (html.ts), saved straight away; one with a lot in it is a ZIP of a
 * folder (site.ts), after a few questions (ExportDialog). Shown on a toy's
 * landing page only, never in an exported copy, which opens on that page.
 */

import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Download, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ExportDialog, type ExportAnswers } from './ExportDialog';
import { buildExportHtml, exportFileName } from './html';
import { isToyExport } from './mode';
import { SiteFiles, buildSiteZip, type SiteRuntime } from './site';
import { recordToy } from './snapshot';
import { useToy } from './ToyContext';
import type { ZipEntry } from './zip';

const RUNTIME = `${import.meta.env.BASE_URL}toy-export/`;

async function runtimeFile(name: string): Promise<Response> {
  const res = await fetch(`${RUNTIME}${name}`, { cache: 'no-cache' });
  const type = res.headers.get('Content-Type') ?? '';
  // A missing file comes back as the app's HTML page.
  if (!res.ok || type.includes('text/html')) throw new Error('The export runtime is missing from this build');
  return res;
}
const runtimeText = async (name: string) => (await runtimeFile(name)).text();

/** The site's own code: what it is, and all of its files. */
async function siteCode(): Promise<{ runtime: SiteRuntime; code: ZipEntry[] }> {
  const runtime = (await (await runtimeFile('site/files.json')).json()) as SiteRuntime;
  const code = await Promise.all(runtime.files.map(async (path) => ({ path, bytes: new Uint8Array(await (await runtimeFile(`site/${path}`)).arrayBuffer()) })));
  return { runtime, code };
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** `onBusy`: told what it's doing, for a page where the button itself is out of sight by then. */
export function ToyExportButton({ className = '', iconSize = 14, onBusy }: { className?: string; iconSize?: number; onBusy?: (what: string | null) => void }) {
  const toy = useToy();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const tell = useRef(onBusy);
  tell.current = onBusy;
  const told = busy ? `Exporting · ${busy}` : error ? `Export failed: ${error}` : null;
  useEffect(() => tell.current?.(told), [told]);
  if (!toy || isToyExport() || pathname.replace(/\/+$/, '') !== toy.path) return null;
  const folder = toy.exportAs === 'folder';

  const run = async (save: () => Promise<void>) => {
    setBusy('Starting…');
    setError(null);
    try {
      await save();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setBusy(null);
    }
  };

  const saveFile = async () => {
    const [bundle, js, css] = await Promise.all([recordToy(toy, setBusy), runtimeText('runtime.js'), runtimeText('runtime.css')]);
    setBusy('Saving…');
    download(new Blob([buildExportHtml({ bundle, js, css })], { type: 'text/html' }), exportFileName(toy.title, user?.username, bundle.exportedAt));
  };

  const saveFolder = async ({ choices, ...about }: ExportAnswers) => {
    const media = new SiteFiles();
    let picture: { arrayBuffer(): Promise<ArrayBuffer> } | null = null;
    const [bundle, { runtime, code }] = await Promise.all([
      recordToy(toy, setBusy, undefined, { choices, keep: (bytes, type) => media.add(bytes, type), onPicture: (png) => void (picture = png) }),
      siteCode(),
    ]);
    setBusy('Saving…');
    const png = picture as { arrayBuffer(): Promise<ArrayBuffer> } | null;
    download(
      buildSiteZip({ bundle, media, code, runtime, about, plugin: (toy as { pluginId?: string }).pluginId, picture: png && new Uint8Array(await png.arrayBuffer()) }),
      exportFileName(toy.title, user?.username, bundle.exportedAt, 'zip'),
    );
  };

  return (
    <>
      <button
        type="button"
        onClick={() => (folder ? setAsking(true) : void run(saveFile))}
        disabled={!!busy}
        title={error ?? (folder ? 'Save this whole toy as a folder you can put on a web server' : 'Save this whole toy as one HTML file you can put online, e.g. on GitHub Pages')}
        className={`flex items-center gap-1.5 ${className}`}
      >
        {busy ? <Loader2 size={iconSize} className="animate-spin" /> : <Download size={iconSize} />}
        {busy ? `Exporting · ${busy}` : error ? 'Export failed · retry' : 'Export'}
      </button>
      {asking && (
        <ExportDialog
          toy={toy}
          onClose={() => setAsking(false)}
          onExport={(answers) => {
            setAsking(false);
            void run(() => saveFolder(answers));
          }}
        />
      )}
    </>
  );
}
