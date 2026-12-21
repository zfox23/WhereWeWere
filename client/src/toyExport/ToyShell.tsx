/**
 * The frame of a Data Toy's page: it fills the window below the app header
 * (all of it in an exported file, which has no header) and scrolls on its
 * own. The CSS variable --toy-top is the header's height, for full-height
 * sections: `calc(100vh - var(--toy-top))`. An exported file adds its
 * "made with" line at the end, with the toy's own credit after it.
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
      className={`fixed inset-x-0 bottom-0 overflow-y-auto ${exported ? 'top-0' : 'top-14'} ${className}`}
      style={{ ...style, ['--toy-top' as string]: exported ? '0px' : '3.5rem' }}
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
