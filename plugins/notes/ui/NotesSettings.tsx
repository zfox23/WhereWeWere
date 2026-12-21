/**
 * Settings > Notes: the tag manager. (The importers live in Data › Import ›
 * Notes.)
 */

import { TagManager } from './TagManager';

export function NotesSettings() {
  return (
    <div className="space-y-6">
      <TagManager refreshKey={0} />
    </div>
  );
}
