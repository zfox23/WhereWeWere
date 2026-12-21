/**
 * A ready-to-paste request for adding an importer for files nothing
 * recognized, naming the repo's two skills: import-data-export (a new data
 * type in an existing plugin) and create-checkin-plugin (a new check-in type).
 */

import type { FileSample } from 'wwp-shared';

const MAX_LINES = 20;
const MAX_LINE = 300;
const MAX_ENTRIES = 40;

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

function describe(sample: FileSample): string {
  const lines = [`File: ${sample.path} (${sample.type || 'unknown type'}, ${formatBytes(sample.size)})`];
  if (sample.entries) {
    lines.push(`Archive contents (${sample.entries.length > MAX_ENTRIES ? `first ${MAX_ENTRIES} of ${sample.entries.length}` : sample.entries.length}):`);
    lines.push(...sample.entries.slice(0, MAX_ENTRIES).map((e) => `  ${e}`));
  } else if (sample.text) {
    const first = sample.text.split(/\r?\n/).slice(0, MAX_LINES)
      .map((l) => (l.length > MAX_LINE ? `${l.slice(0, MAX_LINE)}…` : l));
    lines.push('First lines:', '```', ...first, '```');
  } else {
    lines.push('Binary file (no readable text at the start).');
  }
  return lines.join('\n');
}

export function unsupportedPrompt(samples: FileSample[]): string {
  return [
    `Add support for importing ${samples.length === 1 ? 'this file' : 'these files'} into WhereWeWere's Data page.`,
    'Use the import-data-export skill to add it as a new data type to an existing plugin, '
      + 'or the create-checkin-plugin skill if it needs a new check-in type. '
      + 'Register the importer (with accept, formats and detect) so files like this are recognized when dropped on Data.',
    '',
    ...samples.map(describe).join('\n\n').split('\n'),
  ].join('\n');
}
