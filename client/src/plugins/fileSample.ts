/**
 * Helpers for importers' `detect` (see PluginImporter): reading CSV headers,
 * archive entries and magic numbers from a FileSample.
 */

import type { FileSample } from 'wwp-shared';


/** The first line of a text sample, trimmed (for CSV headers). */
export function firstLine(sample: FileSample): string {
  const end = sample.text.search(/\r?\n/);
  return (end >= 0 ? sample.text.slice(0, end) : sample.text).trim();
}

/** CSV header cells, lower-cased and unquoted. */
export function csvHeader(sample: FileSample): string[] {
  return firstLine(sample)
    .split(/[,;\t]/)
    .map((c) => c.trim().replace(/^"(.*)"$/, '$1').trim().toLowerCase());
}

/** True when every name is a header cell. */
export function hasColumns(sample: FileSample, ...names: string[]): boolean {
  const header = csvHeader(sample);
  return names.every((n) => header.includes(n.toLowerCase()));
}

/** True when an archive has an entry whose path matches. */
export function hasEntry(sample: FileSample, pattern: RegExp): boolean {
  return !!sample.entries?.some((e) => pattern.test(e));
}

/** True when the file starts with these bytes (as latin1 text). */
export function startsWithBytes(sample: FileSample, magic: string): boolean {
  if (sample.head.length < magic.length) return false;
  for (let i = 0; i < magic.length; i++) {
    if (sample.head[i] !== magic.charCodeAt(i)) return false;
  }
  return true;
}

/** The first bytes as latin1 text, for searching binary files. */
export function headAsLatin1(sample: FileSample): string {
  return new TextDecoder('latin1').decode(sample.head);
}

/** Base name of an archive entry path. */
export const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** The text, from its first non-space character (to tell JSON arrays from objects). */
export const trimmedText = (sample: FileSample) => sample.text.trimStart();
