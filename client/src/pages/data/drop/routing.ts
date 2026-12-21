/**
 * Which importer reads each dropped file, and the queue of imports to work
 * through. Targets are every plugin importer (Data › Import) plus restoring
 * a WhereWeWere backup (Data › Manage › Backup & Restore).
 */

import type { FileSample, PluginImporter } from 'wwp-shared';
import { importPlugins } from '../dataNav';
import { sampleFile } from './sampleFile';
import type { DroppedEntry } from './collectDropped';
import { backupImporter } from './backupImporter';

export type ImporterInfo = Pick<PluginImporter, 'id' | 'title' | 'accept' | 'formats' | 'detect' | 'multiple'>;

export interface DropTarget {
  /** e.g. 'google_activity/flights', 'manage/backup'. */
  key: string;
  /** The Data tab it opens, e.g. 'import:google_activity'. */
  tab: string;
  /** Where it lives, e.g. 'Google Activity'. */
  section: string;
  importer: ImporterInfo;
}

export function allDropTargets(): DropTarget[] {
  const fromPlugins = importPlugins().flatMap((p) => (p.client.importers ?? []).map((importer) => ({
    key: `${p.id}/${importer.id}`,
    tab: `import:${p.id}`,
    section: p.strings.title,
    importer,
  })));
  return [...fromPlugins, { key: 'manage/backup', tab: 'manage:backup', section: 'Backup & Restore', importer: backupImporter }];
}

export const targetLabel = (t: DropTarget) => `${t.section} › ${t.importer.title}`;

export interface FileMatch {
  entry: DroppedEntry;
  sample: FileSample;
  targets: DropTarget[];
}

function detects(target: DropTarget, sample: FileSample): boolean {
  try {
    return target.importer.detect(sample);
  } catch (err) {
    console.warn(`Importer ${target.key} failed to inspect ${sample.name}:`, err);
    return false;
  }
}

/** Samples each file and asks every importer whether it's theirs. */
export async function matchFiles(entries: DroppedEntry[], targets = allDropTargets()): Promise<FileMatch[]> {
  const out: FileMatch[] = [];
  for (const entry of entries) {
    const sample = await sampleFile(entry.file, entry.path);
    out.push({ entry, sample, targets: targets.filter((t) => detects(t, sample)) });
  }
  return out;
}

export interface QueueJob {
  id: string;
  target: DropTarget;
  files: File[];
}

let jobSeq = 0;

/**
 * One job per file and importer, except importers that take several files
 * (`multiple`), which get one job with all of theirs. In drop order.
 */
export function buildQueue(chosen: { file: File; targets: DropTarget[] }[]): QueueJob[] {
  const jobs: QueueJob[] = [];
  const grouped = new Map<string, QueueJob>();
  for (const { file, targets } of chosen) {
    for (const target of targets) {
      if (target.importer.multiple) {
        const existing = grouped.get(target.key);
        if (existing) { existing.files.push(file); continue; }
        const job = { id: `job-${++jobSeq}`, target, files: [file] };
        grouped.set(target.key, job);
        jobs.push(job);
      } else {
        jobs.push({ id: `job-${++jobSeq}`, target, files: [file] });
      }
    }
  }
  return jobs;
}
