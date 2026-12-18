/**
 * Note check-in page (create + edit via ?edit=<id>): a title and markdown
 * editor, then one Attach button (audio files are transcribed, anything else
 * is attached as is) and a Record button, then compact rows for people, tags
 * and the date/time in its time zone. Everything typed is kept as a local
 * draft and restored automatically, with an undo.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, Loader2, Mic, Paperclip, Pencil, Plus, Tag, Trash2, Users, X } from 'lucide-react';
import type { CheckInFormProps } from 'wwp-shared';
import { isValidTimeZone } from 'wwp-shared';
import CompanionChipInput from '../../../client/src/components/CompanionChipInput';
import { CompanionPhoto } from '../../../client/src/components/CompanionName';
import { useAuth } from '../../../client/src/contexts/AuthContext';
import { OwnerDot } from '../../../client/src/sharing/OwnerDot';
import { personName } from '../../../client/src/sharing/people';
import { useTogetherAt } from '../../../client/src/sharing/useTogetherAt';
import { deviceTimezone } from '../../../client/src/utils/slugify';
import { utcToZonedLocalValue, zonedLocalToIso } from '../../../client/src/utils/zoned';
import { usePageTitle } from '../../../client/src/utils/pageTitle';
import { MAX_TITLE_LENGTH } from '../manifest';
import { notes, tagChipStyle, type NoteFile, type NoteInput } from './api';
import { ChipField } from './ChipField';
import { NoteFilesField } from './NoteFiles';
import { MarkdownEditor } from './MarkdownEditor';
import { TagDot } from './TagChip';
import TagChipInput, { useNoteTags } from './TagChipInput';
import { TimezoneInput } from './TimezoneInput';
import { AudioSection } from './audio/AudioSection';
import { audioMimeForFile, importAudioFile } from './audio/importFile';
import { deleteRecording, listRecordings, updateRecording } from './audio/recordingStore';
import { processUploads } from './audio/uploadQueue';
import { clearDraft, draftKey, loadDraft, sameContent, saveDraft, type DraftContent, type NoteDraft } from './noteDraft';
import { useSubmitHotkey } from '../../../client/src/hooks/useSubmitHotkey';

const labelClass = 'block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5';
const toolBtn = 'inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50';
const NEW_TAG_COLOR = '#9ca3af';

/** Everything the form holds that a draft keeps (files and audio live elsewhere). */
interface Fields {
  title: string;
  body: string;
  tags: string[];
  companions: string[];
  dateTime: string;
  timezone: string;
  /** The date/time or zone was changed by hand. */
  whenTouched: boolean;
}

interface Loaded extends Fields {
  iso: string;
}

function draftTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function clockTime(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** A video keeps its sound to itself: only real audio files go to transcription. */
function isAudioAttachment(file: File): boolean {
  return !file.type.startsWith('video/') && audioMimeForFile(file) !== null;
}

/** "Today 8:14 PM", "Yesterday 9:02 AM", "Sat, Oct 14 8:00 PM", with the year when it isn't this one. */
export function whenLabel(dateTime: string, timezone: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(dateTime);
  if (!m) return 'Pick a date and time';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  const zone = isValidTimeZone(timezone.trim()) ? timezone.trim() : deviceTimezone();
  const today = utcToZonedLocalValue(new Date().toISOString(), zone).slice(0, 10);
  const t = /^(\d{4})-(\d{2})-(\d{2})/.exec(today);
  const yesterday = t ? new Date(Date.UTC(+t[1], +t[2] - 1, +t[3] - 1)).toISOString().slice(0, 10) : '';
  const day = dateTime.slice(0, 10);
  const time = d.toLocaleTimeString(undefined, { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' });
  if (day === today) return `Today ${time}`;
  if (day === yesterday) return `Yesterday ${time}`;
  const date = d.toLocaleDateString(undefined, {
    timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: day.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
  });
  return `${date} ${time}`;
}

function defaultDateTime(dateParam: string | null): string {
  return dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
    ? `${dateParam}T20:00`
    : utcToZonedLocalValue(new Date().toISOString(), deviceTimezone());
}

/** A blank new note. A date picked from the calendar counts as chosen, so a draft keeps it. */
function blankFields(dateParam: string | null): Fields {
  const dateTime = defaultDateTime(dateParam);
  return { title: '', body: '', tags: [], companions: [], dateTime, timezone: deviceTimezone(), whenTouched: dateTime.startsWith(`${dateParam}T`) };
}

/** The fields with a draft laid over them. */
function withDraft(base: Fields, d: NoteDraft): Fields {
  return {
    ...base,
    title: d.title,
    body: d.body,
    tags: d.tags,
    companions: d.companions,
    ...(d.when ? { dateTime: d.when.dateTime, timezone: d.when.timezone, whenTouched: true } : {}),
  };
}

/** What a draft keeps: the date/time only when it was changed from the note's own. */
function draftContent(f: Fields, loaded: Loaded | null): DraftContent {
  const sameWhen = loaded ? f.dateTime === loaded.dateTime && f.timezone === loaded.timezone : !f.whenTouched;
  return {
    title: f.title,
    body: f.body,
    tags: f.tags,
    companions: f.companions,
    when: f.whenTouched && !sameWhen ? { dateTime: f.dateTime, timezone: f.timezone } : null,
  };
}

export default function NoteCheckIn({ editId = null, dateParam = null, onCreated }: CheckInFormProps) {
  const navigate = useNavigate();
  usePageTitle(editId ? 'Edit Note' : 'New Note');
  const key = useMemo(() => draftKey(editId), [editId]);
  const { user } = useAuth();

  // Audio: recordings (on this device) chosen for this note, audio the note
  // already has, and whether a recording is running right now.
  const [localAudio, setLocalAudio] = useState<string[]>([]);
  const [serverAudioCount, setServerAudioCount] = useState(0);
  const [recordingLive, setRecordingLive] = useState(false);
  const [recorderOpen, setRecorderOpen] = useState(false);
  // Audio files being copied to this device before they count as part of the note.
  const [importing, setImporting] = useState(0);
  const onServerCount = useCallback((n: number) => setServerAudioCount(n), []);
  const onRecordingChange = useCallback((live: boolean) => setRecordingLive(live), []);

  // Files: what the note has (edit mode), which of those to remove, and new ones to attach on save.
  const [existingFiles, setExistingFiles] = useState<NoteFile[]>([]);
  const [removedFiles, setRemovedFiles] = useState<Set<string>>(new Set());
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);
  // A new note saved whose files then failed to upload: saving again updates it instead of creating another.
  const savedId = useRef<string | null>(editId);
  const toggleRemoveFile = useCallback((id: string) => {
    setRemovedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // A new note starts from any leftover draft straight away (read before the
  // first autosave can overwrite it); edit mode lays it over the loaded note.
  const [initial] = useState(() => {
    const blank = blankFields(dateParam);
    const draft = editId ? null : loadDraft(key);
    return { blank, draft, fields: draft ? withDraft(blank, draft) : blank };
  });
  const [fields, setFields] = useState<Fields>(initial.fields);
  const { title, body, tags, companions, dateTime, timezone } = fields;
  const set = useCallback(<K extends keyof Fields>(k: K, v: Fields[K]) => setFields((f) => ({ ...f, [k]: v })), []);
  const setWhen = (patch: Partial<Pick<Fields, 'dateTime' | 'timezone'>>) => setFields((f) => ({ ...f, ...patch, whenTouched: true }));
  const [whenOpen, setWhenOpen] = useState(false);

  // As loaded in edit mode: an untouched date/time keeps its exact instant.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // A draft that was restored, and what the form held before it, for Undo.
  const [restored, setRestored] = useState<{ savedAt: number; previous: Fields } | null>(
    () => (initial.draft ? { savedAt: initial.draft.savedAt, previous: initial.blank } : null),
  );
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const lastSaved = useRef<DraftContent | null>(initial.draft);

  const [loading, setLoading] = useState(Boolean(editId));
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Autosave only starts once the stored note (and any draft) is settled.
  const ready = useRef(!editId);

  const allTags = useNoteTags();
  const tagColor = useMemo(() => {
    const byKey = new Map((allTags ?? []).map((t) => [t.name.toLowerCase(), t.color]));
    return (name: string) => byKey.get(name.toLowerCase()) ?? NEW_TAG_COLOR;
  }, [allTags]);

  // Edit mode: load the note, then restore a draft that differs from it.
  useEffect(() => {
    if (!editId) return;
    notes.get(editId)
      .then((row) => {
        const tz = row.checkin_timezone && isValidTimeZone(row.checkin_timezone) ? row.checkin_timezone : deviceTimezone();
        const base: Fields = {
          title: row.title ?? '',
          body: row.body,
          tags: row.tags.map((t) => t.name),
          companions: row.companions,
          dateTime: utcToZonedLocalValue(row.checked_in_at, tz),
          timezone: tz,
          whenTouched: false,
        };
        const stored: Loaded = { ...base, iso: row.checked_in_at };
        setExistingFiles(row.files ?? []);
        setLoaded(stored);
        const draft = loadDraft(key);
        if (draft && !sameContent(draft, draftContent(base, stored))) {
          setFields(withDraft(base, draft));
          setRestored({ savedAt: draft.savedAt, previous: base });
          lastSaved.current = draft;
        } else {
          if (draft) clearDraft(key);
          setFields(base);
        }
        ready.current = true;
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load the note'))
      .finally(() => setLoading(false));
  }, [editId, key]);

  // Autosave (debounced).
  useEffect(() => {
    if (!ready.current) return;
    const timer = setTimeout(() => {
      const content = draftContent(fields, loaded);
      if (loaded && sameContent(content, draftContent(loaded, loaded))) {
        clearDraft(key);
        lastSaved.current = null;
        setDraftSavedAt(null);
        return;
      }
      if (lastSaved.current && sameContent(content, lastSaved.current)) return;
      const at = saveDraft(key, content);
      lastSaved.current = at ? content : null;
      setDraftSavedAt(at);
    }, 500);
    return () => clearTimeout(timer);
  }, [fields, key, loaded]);

  const undoRestore = () => {
    if (!restored) return;
    clearDraft(key);
    lastSaved.current = null;
    setDraftSavedAt(null);
    setFields(restored.previous);
    setRestored(null);
  };

  // Attach: audio goes to transcription (stored on this device first, then
  // uploaded in the background); anything else is attached on save.
  const attach = async (files: File[]) => {
    if (files.length === 0) return;
    setError(null);
    const plain: File[] = [];
    const audio: File[] = [];
    for (const f of files) (user && isAudioAttachment(f) ? audio : plain).push(f);
    if (plain.length > 0) setPendingFiles((prev) => [...prev, ...plain]);
    if (!user) return;
    for (const file of audio) {
      setImporting((n) => n + 1);
      try {
        const meta = await importAudioFile(user.id, file);
        setLocalAudio((prev) => (prev.includes(meta.id) ? prev : [...prev, meta.id]));
        void processUploads(user.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : `Could not add ${file.name}.`);
      } finally {
        setImporting((n) => n - 1);
      }
    }
  };

  const buildInput = (): NoteInput | null => {
    const tz = timezone.trim();
    if (!isValidTimeZone(tz)) {
      setWhenOpen(true);
      setError('Pick a valid time zone (e.g. America/Chicago).');
      return null;
    }
    if (recordingLive) {
      setError('Stop the recording before saving.');
      return null;
    }
    if (importing > 0) {
      setError('Wait for the audio to finish adding.');
      return null;
    }
    const fileCount = existingFiles.length - removedFiles.size + pendingFiles.length;
    if (!title.trim() && !body.trim() && localAudio.length === 0 && serverAudioCount === 0 && fileCount === 0) {
      setError('Write something, attach a file, record audio, or at least give the note a title.');
      return null;
    }
    const unchanged = loaded && loaded.dateTime === dateTime && loaded.timezone === tz;
    const iso = unchanged ? loaded.iso : zonedLocalToIso(dateTime, tz);
    if (!iso) {
      setWhenOpen(true);
      setError('Pick a valid date and time.');
      return null;
    }
    return { title: title.trim() || null, body, checked_in_at: iso, checkin_timezone: tz, tags, companions };
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    const input = buildInput();
    if (!input) return;
    setSaving(true);
    try {
      // Audio that already has a server-side id is attached with the note itself
      // (atomically); the rest attaches by itself when its upload finishes, so
      // saving never waits on an upload.
      const chosen = user ? (await listRecordings(user.id)).filter((m) => localAudio.includes(m.id)) : [];
      const audioIds = chosen.flatMap((m) => (m.serverId ? [m.serverId] : []));
      if (audioIds.length > 0) input.audio_ids = audioIds;
      if (chosen.some((m) => !m.serverId)) input.pending_audio = true;
      if (pendingFiles.length > 0) input.pending_files = true;
      const saved = savedId.current ? await notes.update(savedId.current, input) : await notes.create(input);
      const id = saved.id;
      savedId.current = id;
      for (const m of chosen) {
        // Recordings fully uploaded and attached are done with; the others keep their local
        // audio and are attached to this note once the upload completes.
        if (m.state === 'uploaded' && m.serverId) await deleteRecording(m.id).catch(() => {});
        else await updateRecording(m.id, { noteId: id }).catch(() => {});
      }
      if (user) void processUploads(user.id);
      // New files first, so removing the last old one never leaves the note empty in between.
      try {
        if (pendingFiles.length > 0) {
          const added = await notes.uploadFiles(id, pendingFiles);
          setExistingFiles((prev) => [...prev, ...added]);
          setPendingFiles([]);
        }
        for (const fileId of removedFiles) {
          await notes.removeFile(fileId);
          setExistingFiles((prev) => prev.filter((f) => f.id !== fileId));
          setRemovedFiles((prev) => {
            const next = new Set(prev);
            next.delete(fileId);
            return next;
          });
        }
      } catch (err) {
        setError(`The note is saved, but its files weren't updated: ${err instanceof Error ? err.message : 'upload failed'}. Save again to retry.`);
        setSaving(false);
        return;
      }
      clearDraft(key);
      if (editId) navigate(`/notes/${editId}`);
      else onCreated(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!editId) return;
    setDeleting(true);
    setError(null);
    try {
      await notes.remove(editId);
      clearDraft(key);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete');
      setDeleting(false);
    }
  };

  const formRef = useRef<HTMLFormElement>(null);
  useSubmitHotkey(() => formRef.current?.requestSubmit(), !saving);

  // People who share with you and were with you then, offered as one-tap chips.
  const at = useMemo(() => {
    try {
      return zonedLocalToIso(dateTime, timezone.trim());
    } catch {
      return null;
    }
  }, [dateTime, timezone]);
  const together = useTogetherAt(at);
  const taken = new Set(companions.map((c) => c.trim().toLowerCase()));
  const offers = together.filter((p) => !taken.has(personName(p.owner).toLowerCase()));

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="animate-spin text-primary-600" size={32} />
      </div>
    );
  }

  const tzValid = isValidTimeZone(timezone.trim());
  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes('Files');

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{editId ? 'Edit note' : 'New note'}</h1>
        {draftSavedAt && <span className="text-xs text-gray-400" role="status">Draft saved {clockTime(draftSavedAt)}</span>}
      </div>

      {restored && (
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-gray-500 dark:text-gray-400">
          <span>Restored your draft from {draftTime(restored.savedAt)}</span>
          <span aria-hidden>·</span>
          <button type="button" onClick={undoRestore} className="font-medium text-primary-600 dark:text-primary-400 hover:underline">Undo</button>
          <button type="button" onClick={() => setRestored(null)} aria-label="Dismiss" className="ml-auto rounded p-0.5 hover:text-gray-700 dark:hover:text-gray-200">
            <X size={12} />
          </button>
        </p>
      )}

      <form
        ref={formRef}
        onSubmit={submit}
        onDragOver={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setDragging(false);
          void attach(Array.from(e.dataTransfer.files));
        }}
        className={`bg-white/60 dark:bg-gray-900/60 rounded-2xl border shadow-sm shadow-black/3 p-4 sm:p-5 space-y-4 ${
          dragging ? 'border-primary-400 ring-2 ring-primary-400/40' : 'border-white/40 dark:border-gray-700/40'
        }`}
      >
        <div className="space-y-2">
          <input
            type="text"
            value={title}
            onChange={(e) => set('title', e.target.value)}
            maxLength={MAX_TITLE_LENGTH}
            placeholder="Title"
            aria-label="Title"
            className="w-full border-0 bg-transparent p-0 text-xl font-semibold text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 shadow-none focus:outline-none focus:ring-0"
          />
          <label htmlFor="note-body" className="sr-only">Note</label>
          <MarkdownEditor id="note-body" value={body} onChange={(v) => set('body', v)} placeholder="Write in Markdown…" />
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => fileInput.current?.click()} className={toolBtn}>
              {importing > 0 ? <Loader2 size={15} className="animate-spin" /> : <Paperclip size={15} />} Attach
            </button>
            <input
              ref={fileInput}
              type="file"
              multiple
              className="sr-only"
              tabIndex={-1}
              aria-label="Attach files"
              onChange={(e) => {
                const chosen = Array.from(e.target.files ?? []);
                e.target.value = '';
                void attach(chosen);
              }}
            />
            {user && !recorderOpen && !recordingLive && (
              <button type="button" onClick={() => setRecorderOpen(true)} className={toolBtn}>
                <Mic size={15} /> Record
              </button>
            )}
            <span className="hidden sm:inline text-xs text-gray-400">or drop files here · audio is transcribed</span>
          </div>

          {user && (
            <AudioSection
              userId={user.id}
              editId={editId}
              localIds={localAudio}
              onLocalIdsChange={setLocalAudio}
              onServerCount={onServerCount}
              onRecordingChange={onRecordingChange}
              recorderOpen={recorderOpen}
              onCloseRecorder={() => setRecorderOpen(false)}
            />
          )}

          <NoteFilesField
            existing={existingFiles}
            removed={removedFiles}
            onToggleRemove={toggleRemoveFile}
            pending={pendingFiles}
            onPendingChange={setPendingFiles}
          />
        </div>

        <div className="space-y-3 border-t border-gray-100 dark:border-gray-800 pt-4">
          <ChipField
            icon={<Users size={16} />}
            addLabel="Add people"
            value={companions}
            onChange={(v) => set('companions', v)}
            chip={(name) => ({ icon: <CompanionPhoto name={name} size={14} /> })}
            editor={<CompanionChipInput value={companions} onChange={(v) => set('companions', v)} at={at} />}
            extra={offers.map((p) => {
              const name = personName(p.owner);
              return (
                <button
                  key={p.owner.id}
                  type="button"
                  onClick={() => set('companions', [...companions, name])}
                  title={p.place ? `You were together then, near ${p.place}` : 'You were together then'}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-gray-300 dark:border-gray-600 py-0.5 pl-0.5 pr-2 text-xs font-medium text-gray-600 dark:text-gray-300 hover:border-primary-400"
                >
                  <OwnerDot person={p.owner} size={16} />
                  <Plus size={12} />
                  {name}
                </button>
              );
            })}
          />

          <ChipField
            icon={<Tag size={16} />}
            addLabel="Add tags"
            value={tags}
            onChange={(v) => set('tags', v)}
            chip={(name) => ({ icon: <TagDot color={tagColor(name)} />, style: tagChipStyle(tagColor(name)) })}
            editor={<TagChipInput value={tags} onChange={(v) => set('tags', v)} tags={allTags} />}
          />

          {!whenOpen ? (
            <div className="flex items-center gap-2.5">
              <span className="shrink-0 text-gray-400"><Clock size={16} /></span>
              <button
                type="button"
                onClick={() => setWhenOpen(true)}
                aria-expanded={false}
                aria-label={`Date and time: ${whenLabel(dateTime, timezone)}, ${timezone}. Change`}
                className="group inline-flex min-w-0 flex-wrap items-center gap-x-1.5 text-left text-sm text-gray-700 dark:text-gray-200"
              >
                <span>{whenLabel(dateTime, timezone)}</span>
                <span className="text-gray-400" aria-hidden>·</span>
                <span className={tzValid ? 'text-gray-500 dark:text-gray-400' : 'text-red-600 dark:text-red-400'}>{timezone || 'No time zone'}</span>
                <Pencil size={12} className="text-gray-400 group-hover:text-primary-500" />
              </button>
            </div>
          ) : (
            <div className="flex items-start gap-2.5">
              <span className="mt-8 shrink-0 text-gray-400"><Clock size={16} /></span>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="note-when" className={labelClass}>Date &amp; Time</label>
                    <input
                      id="note-when"
                      type="datetime-local"
                      value={dateTime}
                      onChange={(e) => setWhen({ dateTime: e.target.value })}
                      className="input"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="note-tz" className={labelClass}>Time zone</label>
                    <TimezoneInput id="note-tz" value={timezone} onChange={(v) => setWhen({ timezone: v })} />
                    {timezone !== deviceTimezone() && tzValid && (
                      <button
                        type="button"
                        onClick={() => setWhen({ timezone: deviceTimezone() })}
                        className="text-[11px] text-primary-600 dark:text-primary-400 hover:underline mt-1"
                      >
                        Use this device's zone ({deviceTimezone()})
                      </button>
                    )}
                  </div>
                </div>
                <button type="button" onClick={() => setWhenOpen(false)} className="text-xs font-medium text-primary-600 dark:text-primary-400 hover:underline">
                  Done
                </button>
              </div>
            </div>
          )}
        </div>

        {error && <div className="text-sm text-red-600 dark:text-red-400">{error}</div>}

        <div className="flex items-center justify-end gap-3">
          {editId && (
            <button
              type="button"
              onClick={() => setConfirmDelete((c) => !c)}
              disabled={deleting}
              aria-expanded={confirmDelete}
              className="mr-auto inline-flex items-center gap-2 rounded-lg border border-red-300 dark:border-red-800 px-4 py-2 text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-50"
            >
              <Trash2 size={16} />
              Delete
            </button>
          )}
          <button type="submit" disabled={saving} className="btn-primary inline-flex items-center gap-2">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
            {editId ? 'Save changes' : 'Save note'}
          </button>
        </div>

        {editId && confirmDelete && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/40 flex flex-col gap-2 sm:flex-row sm:items-center">
            <p className="text-sm text-gray-700 dark:text-gray-200">Delete this note? This cannot be undone.</p>
            <div className="flex items-center gap-2 sm:ml-auto justify-end">
              <button type="button" onClick={() => setConfirmDelete(false)} disabled={deleting} className="btn-secondary text-xs px-3 py-1.5">
                Cancel
              </button>
              <button type="button" onClick={() => void remove()} disabled={deleting} className="btn-danger text-xs px-3 py-1.5">
                {deleting ? <Loader2 size={12} className="animate-spin mr-1" /> : <Trash2 size={12} className="mr-1" />}
                Delete note
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
