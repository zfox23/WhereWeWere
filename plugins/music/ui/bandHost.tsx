/**
 * WhereWeWere as the app Band Class's pages run in (the server's half is
 * ../services/bandHost.ts): where they live, how they ask the server, the
 * frame round them, and the pages their songs, artists and days link to.
 * Loaded with the toy, so the rest of the app doesn't carry it.
 */

import { BandClass, OpenClass, configureBand, snapshotBand, type ShellProps } from 'band-class/ui';
import type { ToySnapshotContext } from 'wwp-shared';
import { jobs, request } from '../../../client/src/api/client';
import { ToyExportButton } from '../../../client/src/toyExport/ToyExportButton';
import { download, runtimeFile } from '../../../client/src/toyExport/files';
import { ToyShell } from '../../../client/src/toyExport/ToyShell';
import { isToyExport, isToySite, toyAssetUrl, toyExportExtra } from '../../../client/src/toyExport/mode';
import { zip } from '../../../client/src/toyExport/zip';
import { usePageTitle } from '../../../client/src/utils/pageTitle';
import { albumArtUrl, previewAudioUrl } from './api';
import { albumPath, artistPath, genrePath, songPath } from './links';

const API = '/api/v1';
/** What `request` and an export's records want: the path under /api/v1. */
const underApi = (address: string) => (address.startsWith(`${API}/`) ? address.slice(API.length) : address);

/** A page a link opens has no app header over it, and its own way to scroll. */
function Shell({ bare, credit, className = '', style, children }: ShellProps) {
  if (!bare) {
    return (
      <ToyShell className={className} style={style} credit={credit}>
        {children}
      </ToyShell>
    );
  }
  return (
    <div className={`fixed inset-0 overflow-y-auto ${className}`} style={{ ...style, ['--toy-top' as string]: '0px' }}>
      {children}
    </div>
  );
}

configureBand({
  base: '/toys/band',
  openPage: (token) => `/room/${encodeURIComponent(token)}`,
  url: (path) => `${API}/music/band${path}`,
  openUrl: (path) => `${API}/music/band-open${path}`,
  request: (address, init) => request(underApi(address), init),
  artUrl: albumArtUrl,
  previewUrl: previewAudioUrl,
  fileUrl: toyAssetUrl,
  job: (id) => jobs.get(id),
  cancelJob: (id) => jobs.cancel(id),
  Shell,
  ExportButton: ToyExportButton,
  usePageTitle,
  wallpaper: {
    code: async () => new Uint8Array(await (await runtimeFile('wallpaper/wallpaper.js')).arrayBuffer()),
    save: (files, name) => download(zip(files), name),
  },
  links: {
    song: songPath,
    artist: artistPath,
    genre: genrePath,
    album: (albumRef, artId) => (albumRef != null || artId ? albumPath({ albumRef, artId }) : null),
    day: (date) => `/summary/${date}`,
    span: { to: (from, to) => `/?from=${from}&to=${to}`, label: 'Open these months in Home' },
  },
  eyebrow: 'Data Toys · Band Class',
  setUp: { llm: '/data?tab=connection:llm', embeddings: '/data?tab=connection:embeddings', searches: '/data?tab=import:google_activity', music: '/settings?tab=plugin:music', musicLabel: 'Settings › Music' },
  signIn: { to: '/toys/band/people', label: 'Sign in' },
  exported: () => (isToyExport() ? { extra: (key) => toyExportExtra(key), workers: isToySite() } : null),
});

/** Save the class for an export. */
export const snapshot = (ctx: ToySnapshotContext) =>
  snapshotBand({
    get: (address) => ctx.get(underApi(address)),
    respond: (address, body) => ctx.respond(underApi(address), body),
    asset: ctx.asset,
    alias: ctx.alias,
    extra: ctx.extra,
    progress: ctx.progress,
    others: ctx.choice('others'),
    picture: ctx.picture,
  });

export { OpenClass };
export default BandClass;
