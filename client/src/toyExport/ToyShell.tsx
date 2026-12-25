/**
 * The frame of a Data Toy's page: it fills the window (Layout leaves out the
 * app's header) and scrolls on its own. The CSS variable --toy-top is the
 * height of whatever is above it, for full-height sections:
 * `calc(100vh - var(--toy-top))`; there's nothing now. An exported file adds
 * its "made with" line at the end, with the toy's own credit after it.
 */

import { isToyExport, toyExportedAt } from './mode';

interface Props {
  className?: string;
  style?: React.CSSProperties;
  /** Appended to an exported file's "made with" line, e.g. what inspired the toy. */
  credit?: React.ReactNode;
  children: React.ReactNode;
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function ToyShell({ className = '', style, credit, children }: Props) {
  const exported = isToyExport();
  const at = toyExportedAt();
  return (
    <div
      className={`fixed inset-0 overflow-y-auto ${className}`}
      style={{ ...style, ['--toy-top' as string]: '0px' }}
    >
      {children}
      {exported && (
        <p className="px-6 pb-6 pt-2 text-center font-sans text-[11px] opacity-50">
          made with{' '}
          <a href="https://github.com/zfox23/WhereWeWere" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            WhereWeWere
          </a>
          {at ? ` · exported ${fmtDate(at)}` : ''}
          {credit && <> · {credit}</>}
        </p>
      )}
    </div>
  );
}
