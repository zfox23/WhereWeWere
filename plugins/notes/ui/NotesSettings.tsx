/**
 * Settings > Notes: the tag manager and the text-file, audio-file and
 * LinkedIn-export importers.
 */

import { useState } from 'react';
import { NotesImportSection } from './NotesImportSection';
import { AudioImportSection } from './AudioImportSection';
import { LinkedInImportSection } from './LinkedInImportSection';
import { TagManager } from './TagManager';

export function NotesSettings() {
  // An import can create tags: refresh the manager afterwards.
  const [refreshKey, setRefreshKey] = useState(0);
  return (
    <div className="space-y-6">
      <TagManager refreshKey={refreshKey} />
      <NotesImportSection onImported={() => setRefreshKey((k) => k + 1)} />
      <AudioImportSection onImported={() => setRefreshKey((k) => k + 1)} />
      <LinkedInImportSection onImported={() => setRefreshKey((k) => k + 1)} />
    </div>
  );
}
