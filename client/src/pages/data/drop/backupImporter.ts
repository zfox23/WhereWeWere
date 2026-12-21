/**
 * Restoring a WhereWeWere backup, as a drop target (Data › Manage › Backup &
 * Restore): a v2 .zip with backup.json at its root, or a legacy .json, both
 * marked "format": "wherewewere-backup" (server/src/services/backupArchive.ts).
 */

import type { FileSample } from 'wwp-shared';
import type { ImporterInfo } from './routing';

export const backupImporter: ImporterInfo = {
  id: 'backup',
  title: 'WhereWeWere backup',
  accept: '.zip,.json,application/json,application/zip',
  formats: 'A backup this app downloaded (Data › Manage › Backup & Restore): the .zip, or a legacy .json. Restoring asks first.',
  detect: (file: FileSample) => {
    if (file.entries) return file.extension === 'zip' && file.entries.includes('backup.json');
    return file.extension === 'json' && /"format"\s*:\s*"wherewewere-backup"/.test(file.text);
  },
};
