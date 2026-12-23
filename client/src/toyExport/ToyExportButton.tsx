/**
 * Export: saves the whole toy as one static HTML file (to put on GitHub
 * Pages or anywhere else). Shown on a toy's landing page only, never in an
 * exported file. The file opens on that landing page.
 */

import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Download, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { buildExportHtml, exportFileName } from './html';
import { isToyExport } from './mode';
import { recordToy } from './snapshot';
import { useToy } from './ToyContext';

const RUNTIME = `${import.meta.env.BASE_URL}toy-export/`;

async function runtimeFile(name: string): Promise<string> {
  const res = await fetch(`${RUNTIME}${name}`, { cache: 'no-cache' });
  const type = res.headers.get('Content-Type') ?? '';
  // A missing file comes back as the app's HTML page.
  if (!res.ok || type.includes('text/html')) throw new Error('The export runtime is missing from this build');
  return res.text();
}

function download(html: string, name: string) {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function ToyExportButton({ className = '', iconSize = 14 }: { className?: string; iconSize?: number }) {
  const toy = useToy();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!toy || isToyExport() || pathname.replace(/\/+$/, '') !== toy.path) return null;

  const run = async () => {
    setBusy('Starting…');
    setError(null);
    try {
      const [bundle, js, css] = await Promise.all([
        recordToy(toy, (m) => setBusy(m)),
        runtimeFile('runtime.js'),
        runtimeFile('runtime.css'),
      ]);
      setBusy('Saving…');
      download(buildExportHtml({ bundle, js, css }), exportFileName(toy.title, user?.username, bundle.exportedAt));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <button
      type="button"
      onClick={run}
      disabled={!!busy}
      title={error ?? 'Save this whole toy as one HTML file you can put online, e.g. on GitHub Pages'}
      className={`flex items-center gap-1.5 ${className}`}
    >
      {busy ? <Loader2 size={iconSize} className="animate-spin" /> : <Download size={iconSize} />}
      {busy ? `Exporting · ${busy}` : error ? 'Export failed · retry' : 'Export'}
    </button>
  );
}
