---
name: import-data-export
description: Build an importer that turns a third-party data export (a .zip or CSV/JSON/HTML files from LinkedIn, Facebook, Instagram, X, Google Takeout, a journaling app...) into WhereWeWere check-ins, usually Notes. Use when the user shares a sample export or asks to "import my <service> data", "upload my <service> archive", or to add another importer like the LinkedIn one.
---

# Importing a data export into WhereWeWere

The LinkedIn importer is the reference implementation. Read it before writing anything:

| Piece | File |
|---|---|
| Pure planner (parse → rows) | `plugins/notes/services/linkedin.ts` |
| Preview + import routes | `plugins/notes/linkedinImportRoutes.ts` (registered in `plugins/notes/server.ts`) |
| Settings UI | `plugins/notes/ui/LinkedInImportSection.tsx` (added in `NotesSettings.tsx`) |
| Tests | `plugins/notes/tests/linkedin.test.ts`, `plugins/notes/tests/LinkedInImportSection.test.tsx`, `plugins/notes/tests/integration/notes-files.integration.test.ts` |

Reusable building blocks (use them; don't re-create them):
- `server/src/services/importArchive.ts`: `listArchive`, `findByName`, `decodeArchiveText`, `ArchiveError`. Skips `__MACOSX/` and `._*`, finds files by basename at any depth (exports are often re-zipped inside an extra folder), and caps entry size.
- `server/src/services/htmlToMarkdown.ts`: HTML → CommonMark (articles, blog posts), `parseHtml`/`findElement`/`textContent` for picking fields out of exported pages, `safeUrl` for links.
- `server/src/plugins/uploads.ts`: `createImportUpload`. Always use it: it keeps the signed-in user's context and decodes file names as UTF-8.
- `server/src/services/timezoneAnchors.ts`: `loadTimezoneAnchors` + `timezoneAt(anchors, instant, fallback)` to pick each item's display zone.
- `plugins/notes/services/notesRepo.ts`: `withTransaction`, `resolveTags`, `addTagsToNotes`, `normalizeTagNames`, `normalizeBody`, `firstLine`.
- `plugins/notes/services/noteFiles.ts`: `attachFileToNote` (attach the original export to a note).

## 1. Discover before coding

1. Extract the sample into a fresh scratchpad folder (never into the repo, and never commit the user's export; it is personal data). List every file with its line count, then print each file's header and first rows.
2. For each file, note: what it is, the timestamp column and its **exact format and zone** (formats vary file to file within one export; look for `UTC`/`GMT` suffixes and confirm with the user), quoting quirks, and whether it holds the user's own words.
3. Map files to check-in types. Most text content fits Notes. Location needs a venue, media needs a known media type; don't force a fit.
4. Present recommendations (recommended / possible with trade-offs / skip) and **let the user choose before changing code**. Also ask: the tag, the titles, what to do with content-free rows, whether to keep the original archive as a note.

## 2. Build it

**Planner (pure, unit-testable)** in `plugins/<plugin>/services/<source>.ts`:
- Files in, rows out. Each row carries `index, kind, source_file, title, body, excerpt, checked_in_at (UTC ISO), timezone, local_date, tz_source ('history' | 'fallback'), source_ref, duplicate ('imported' | 'batch' | null), selected_default, error`.
- Keep the row order deterministic (files in a fixed order, entries sorted). The import re-plans the re-uploaded file and trusts the preview's indexes.
- A row that can't be imported (no valid date, too long) stays in the list with `error` set and unticked. A row with no content (a repost, a placeholder) is counted and left out.

**De-duplication across repeated exports.** Users re-import fresh exports periodically. Give every note a `source_ref` (column on `note_checkins`, migration 091) of the form `<source>:<kind>:<stable id>`: the item's permalink when there is one, else an md5 of its identifying text. In the plan, load the user's existing refs with `source_ref LIKE '<source>:%'` and mark matches `duplicate: 'imported'` (unticked). `source_ref` is already part of the notes backup.

**Routes.** Stateless preview → import: the client uploads the same file twice. Wrap multer in a `runUpload` that turns `LIMIT_FILE_SIZE` into a clear 400 (the import router's shared handler says "5 MB"). Turn `ArchiveError`/`InputError` into 400s. Insert everything in one `withTransaction`. If you stored a file and the transaction fails, delete the stored copy (`deleteStoredNoteFile`). Set `source = 'import'`, `source_filename = '<Source> export: <file>'`.

**Keeping the original.** Offer a checkbox (unchecked by default) that creates a note dated now, titled `<Source> data export (<export date>)`, whose body summarizes what was and wasn't imported, with the uploaded archive attached via `attachFileToNote`. Allow it with zero items ticked. The preview reports `existing_archive_note_id` (same SHA-256 already attached) so the user isn't surprised by a second copy.

**UI.** Register the section as an importer in the owning plugin's `client.tsx` (`importers: [{ id, title, keywords, component, accept, formats, detect, multiple? }]`), so it shows under Data › Import › <plugin> (Notes imports → Data › Import › Note) and a matching file dropped on the Data page is routed to it. Keywords should name the source, the file names and the file types (`zip`, `csv`), which the Data page search matches. `accept` is the file input's accept string; `formats` is one sentence naming the app, the export and the file, shown in Data's "What can I import?" list; `detect(sample)` returns true for this export only. Base it on the sample the user shared: archive entry names (`hasEntry(sample, /…/)`, `sample.entries` lists a .zip/.tar/.tgz's paths), CSV columns (`hasColumns`) or JSON keys in `sample.text` (its first 64 KB), all from `client/src/plugins/fileSample.ts`. The component takes `{ files, onImported }`: pass `files` through `useDroppedFiles(files, take)` into the same code the file input runs (preselect and preview, never import blindly), and call `onImported()` after a successful import. Add a detection case to `client/tests/pages/dataDrop.test.ts`. Copy `LinkedInImportSection`: file + fallback-zone inputs, chips (counts, selected, zoned from history, fallback, already imported, left out), a table with per-row checkboxes and flags, one tag text input defaulting to `Imported from <Source>` (empty = no tag), the archive checkbox, and a result linking to the archive note.

## 3. Gotchas this codebase has already hit

- **Notes render plain CommonMark (react-markdown, no GFM).** Bare URLs aren't linked, so write `<https://...>` or `[text](url)`. Single newlines collapse into spaces, so use hard breaks (`"  \n"`) for line breaks inside a paragraph and blank lines between paragraphs.
- **Exports' CSV quoting is often non-standard.** LinkedIn wraps every line of a post in its own quotes (`para "\n""\n"next`). Parse with `csv-parse/sync` (`relax_column_count`, `relax_quotes`, `bom`), then clean the field (see `cleanLinkedInText`) and only unwrap when every line follows the pattern.
- **Timestamps:** store the UTC instant and pick the display zone with `timezoneAt`. Write one parser that accepts every format the export uses and validates the calendar date (see `parseLinkedInDate`). Test each format.
- **Signed media URLs in exports expire within days.** Link to them, but don't promise they'll keep working.
- **Sample exports may be "stripped for privacy"**: rows with a placeholder in the first column and nothing else. Skip them quietly rather than reporting errors.
- **Anything new stored must survive backup/restore.** Rows ride in the plugin's `backupExport`/`backupImport`; files ride in `backupFiles` (an index + the originals, SHA-256 checked on restore; see `plugins/notes/services/fileBackup.ts`). Start-over (`deleteUserData`) must remove them too.

## 4. Test it

- Unit (`npm test`, server vitest picks up `plugins/**/tests/*.test.ts`): every date format, the text clean-up, each file's items, ordering, zones, duplicate marking, the archive note body.
- Integration (`npm run test:integration`; it TRUNCATEs the database named in `TEST_DATABASE_URL`, never `DATABASE_URL`): build a **synthetic** export with `new ZipArchive()` from `archiver` (nested folder + `__MACOSX` junk included), then preview → import (with tag and archive) → re-preview shows everything as `imported` → backup round-trip → bad uploads (non-zip, broken zip, wrong export) are 400s and write nothing.
- Client: mock the plugin's `ui/api` import helpers; cover preview, unticking, tag edit, the archive checkbox, and the archive-only path.
- Finally run the parser against the user's real sample from the scratchpad (a tiny `tsx` script run from `server/`) and read the produced bodies. Tests with synthetic data won't catch every quirk of a real export.
