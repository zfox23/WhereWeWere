/**
 * For importer sections (PluginImporter.component): hands files dropped on
 * the Data page to `take` once per drop, as if picked with the section's own
 * input. Guarded so a re-run effect (React StrictMode) doesn't take, and so
 * upload, the same drop twice.
 */

import { useEffect, useRef } from 'react';

export function useDroppedFiles(files: File[] | undefined, take: (files: File[]) => void): void {
  const handled = useRef<File[] | undefined>(undefined);
  const takeRef = useRef(take);
  takeRef.current = take;
  useEffect(() => {
    if (!files?.length || handled.current === files) return;
    handled.current = files;
    takeRef.current(files);
  }, [files]);
}
