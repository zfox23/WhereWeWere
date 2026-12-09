import { useState, type ReactNode } from 'react';
import { Calendar, Check, ChevronDown, Loader2, Plus, Trash2, Users, X } from 'lucide-react';
import type { MediaCheckIn } from './types';
import type { MediaSubtype } from '../../../client/src/types';
import ScorePicker from '../../../client/src/components/ScorePicker';
import CompanionChipInput from '../../../client/src/components/CompanionChipInput';
import { CompanionPhoto } from '../../../client/src/components/CompanionName';
import { MarkdownNote } from '../../../client/src/components/checkin-card/MarkdownNote';
import { TIMEZONE_IDS, isValidTimezoneId } from '../../../client/src/utils/timezones';
import { findExactOption } from '../../../client/src/components/filters/filterUtils';
import { isSubmitHotkey } from '../../../client/src/hooks/useSubmitHotkey';
import {
  CHECKIN_TYPE_LABELS, formatCheckinDate, formatTimePlayed, isoToDatetimeValue, datetimeValueToIso,
} from '../utils/media';

/** Partial update accepted by PUT /checkins/:id. */
export type CheckinPatch = Partial<{
  season_number: number | null;
  episode_number: number | null;
  episode_title: string | null;
  checkin_type: MediaCheckIn['checkin_type'];
  rating: number | null;
  notes: string | null;
  checked_in_at: string;
  timezone: string;
  time_played_minutes: number | null;
  companions: string[];
}>;

interface MediaCheckinCardProps {
  checkin: MediaCheckIn;
  subtype: MediaSubtype;
  highlighted?: boolean;
  /** Home URL filtered to this check-in's day. */
  homeUrl: string;
  /** Persist a partial change; rejects with an Error on failure. */
  onUpdate: (patch: CheckinPatch) => Promise<void>;
  /** Delete the check-in; rejects with an Error on failure. */
  onDelete: () => Promise<void>;
}

type OpenField = 'delete' | 'date' | 'episode' | 'time' | 'companions' | 'notes' | null;

const TYPE_PILL: Record<MediaCheckIn['checkin_type'], string> = {
  completed: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  dropped: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  in_progress: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  started: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
};

const ghostBtn =
  'inline-flex items-center gap-1 px-2 py-1 rounded-full border border-dashed border-gray-300 dark:border-gray-600 ' +
  'text-xs text-gray-500 dark:text-gray-400 hover:border-primary-400 hover:text-primary-600 dark:hover:text-primary-400';

const iconBtn =
  'p-1.5 text-gray-300 hover:text-primary-500 dark:text-gray-600 dark:hover:text-primary-400';

/**
 * One media check-in as a card. Every field is edited in place: tap the stars
 * to rate, the status pill to change it, a chip's ✕ to remove a companion.
 * Date, episode, time played, companions and notes open a small inline editor
 * under the card's summary. Simple changes save immediately.
 */
export default function MediaCheckinCard({
  checkin: c, subtype, highlighted, homeUrl, onUpdate, onDelete,
}: MediaCheckinCardProps) {
  const [open, setOpen] = useState<OpenField>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (patch: CheckinPatch, close = true): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await onUpdate(patch);
      if (close) setOpen(null);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const toggle = (field: Exclude<OpenField, null>) => {
    setError(null);
    setOpen((cur) => (cur === field ? null : field));
  };

  const companions = c.companions ?? [];
  const hasEpisode = subtype === 'tv_show' && (c.season_number != null || !!c.episode_title);
  const timePlayed = subtype === 'game' ? formatTimePlayed(c.time_played_minutes) : null;

  return (
    <li
      id={`checkin-${c.id}`}
      className={`px-4 py-3 transition-colors ${highlighted ? 'bg-primary-50 dark:bg-primary-900/30' : ''}`}
    >
      {/* Header: date, status, actions */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => toggle('date')}
          className="text-sm font-medium text-gray-800 dark:text-gray-200 hover:text-primary-600 dark:hover:text-primary-400 text-left"
          title="Change date & time"
        >
          {formatCheckinDate(c.checked_in_at, c.checkin_timezone)}
        </button>
        <label className="relative inline-flex items-center">
          <span className="sr-only">Check-in type</span>
          <select
            value={c.checkin_type}
            disabled={busy}
            onChange={(e) => void save({ checkin_type: e.target.value as MediaCheckIn['checkin_type'] }, false)}
            className={`appearance-none cursor-pointer pl-2 pr-6 py-0.5 rounded-full text-xs font-medium border-0 focus:ring-2 focus:ring-primary-300 ${TYPE_PILL[c.checkin_type]}`}
          >
            {(['completed', 'in_progress', 'started', 'dropped'] as const).map((t) => (
              <option key={t} value={t}>{CHECKIN_TYPE_LABELS[t]}</option>
            ))}
          </select>
          <ChevronDown size={12} className="pointer-events-none absolute right-1.5 opacity-70" />
        </label>
        {busy && <Loader2 size={14} className="animate-spin text-gray-400" />}
        <div className="ml-auto flex items-center gap-0.5">
          <a href={homeUrl} target="_blank" rel="noreferrer" title="Open Home filtered to this date" className={iconBtn}>
            <Calendar size={14} />
          </a>
          <button
            type="button"
            onClick={() => toggle('delete')}
            className="p-1.5 text-gray-300 hover:text-red-500 dark:text-gray-600 dark:hover:text-red-400"
            title="Delete check-in"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      {open === 'delete' && (
        <div className="mt-2 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/40 flex flex-col gap-2 sm:flex-row sm:items-center">
          <p className="text-sm text-gray-700 dark:text-gray-200">Delete this check-in? This cannot be undone.</p>
          <div className="flex items-center gap-2 sm:ml-auto justify-end">
            <button type="button" onClick={() => setOpen(null)} disabled={busy} className="btn-secondary text-xs px-3 py-1.5">
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await onDelete();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to delete');
                  setBusy(false);
                }
              }}
              className="btn-danger text-xs px-3 py-1.5"
            >
              {busy ? <Loader2 size={12} className="animate-spin mr-1" /> : <Trash2 size={12} className="mr-1" />}
              Delete
            </button>
          </div>
        </div>
      )}
      {open === 'date' && (
        <DateEditor checkin={c} busy={busy} onCancel={() => setOpen(null)} onSave={(p) => void save(p)} />
      )}

      {/* Score, episode, time played */}
      <div className="mt-1.5 flex items-center gap-x-4 gap-y-1.5 flex-wrap">
        <ScorePicker
          value={c.rating ?? 0}
          onChange={(v) => void save({ rating: v > 0 ? v : null }, false)}
          disabled={busy}
          size={20}
          hideLabel
        />
        {hasEpisode && (
          <button
            type="button"
            onClick={() => toggle('episode')}
            className="text-sm text-gray-600 dark:text-gray-400 hover:text-primary-600 dark:hover:text-primary-400 text-left"
            title="Edit episode"
          >
            {c.season_number != null && `S${c.season_number} E${c.episode_number ?? '?'}`}
            {c.season_number != null && c.episode_title && ' · '}
            {c.episode_title}
          </button>
        )}
        {timePlayed && (
          <button
            type="button"
            onClick={() => toggle('time')}
            className="text-sm text-gray-600 dark:text-gray-400 hover:text-primary-600 dark:hover:text-primary-400"
            title="Edit time played"
          >
            {timePlayed} played
          </button>
        )}
      </div>
      {open === 'episode' && (
        <EpisodeEditor checkin={c} busy={busy} onCancel={() => setOpen(null)} onSave={(p) => void save(p)} />
      )}
      {open === 'time' && (
        <TimeEditor checkin={c} busy={busy} onCancel={() => setOpen(null)} onSave={(p) => void save(p)} />
      )}

      {/* Companions */}
      {open === 'companions' ? (
        <div className="mt-2 flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <CompanionChipInput
              value={companions}
              disabled={busy}
              onChange={(names) => void save({ companions: names }, false)}
              at={c.checked_in_at}
            />
          </div>
          <button type="button" onClick={() => setOpen(null)} className="btn-secondary text-xs px-2 py-1.5">
            Done
          </button>
        </div>
      ) : companions.length > 0 && (
        <div className="mt-2 flex items-center gap-1.5 flex-wrap">
          <Users size={13} className="text-gray-400" />
          {companions.map((name) => (
            <span
              key={name}
              className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-full border text-xs bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 border-primary-200 dark:border-primary-700"
            >
              <CompanionPhoto name={name} size={14} />
              {name}
              <button
                type="button"
                disabled={busy}
                onClick={() => void save({ companions: companions.filter((n) => n !== name) }, false)}
                className="p-0.5 rounded-full hover:bg-primary-100 dark:hover:bg-primary-800/50"
                aria-label={`Remove ${name}`}
              >
                <X size={11} />
              </button>
            </span>
          ))}
          <button type="button" onClick={() => toggle('companions')} className={ghostBtn} aria-label="Add companion">
            <Plus size={11} />
          </button>
        </div>
      )}

      {/* Notes */}
      {open === 'notes' ? (
        <NotesEditor checkin={c} busy={busy} onCancel={() => setOpen(null)} onSave={(p) => void save(p)} />
      ) : c.notes && (
        <button
          type="button"
          onClick={() => toggle('notes')}
          className="group mt-2 block w-full text-left text-sm text-gray-700 dark:text-gray-300"
          title="Edit notes"
        >
          <MarkdownNote note={c.notes} />
        </button>
      )}

      {/* Add affordances for empty fields */}
      {open == null && (
        <AddRow>
          {companions.length === 0 && (
            <button type="button" onClick={() => toggle('companions')} className={ghostBtn}>
              <Plus size={11} /> with…
            </button>
          )}
          {subtype === 'tv_show' && !hasEpisode && (
            <button type="button" onClick={() => toggle('episode')} className={ghostBtn}>
              <Plus size={11} /> episode
            </button>
          )}
          {subtype === 'game' && !timePlayed && (
            <button type="button" onClick={() => toggle('time')} className={ghostBtn}>
              <Plus size={11} /> time played
            </button>
          )}
          {!c.notes && (
            <button type="button" onClick={() => toggle('notes')} className={ghostBtn}>
              <Plus size={11} /> note
            </button>
          )}
        </AddRow>
      )}

      {error && <p className="text-xs text-red-500 dark:text-red-400 mt-1.5">{error}</p>}
    </li>
  );
}

/** Renders its children in a wrapping row, or nothing when there are none. */
function AddRow({ children }: { children: ReactNode[] }) {
  if (!children.some(Boolean)) return null;
  return <div className="mt-2 flex items-center gap-1.5 flex-wrap">{children}</div>;
}

interface EditorProps {
  checkin: MediaCheckIn;
  busy: boolean;
  onCancel: () => void;
  onSave: (patch: CheckinPatch) => void;
}

function EditorActions({ busy, onCancel, onSave, extra }: {
  busy: boolean; onCancel: () => void; onSave: () => void; extra?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 mt-2">
      {extra}
      <div className="ml-auto flex items-center gap-2">
        <button type="button" onClick={onCancel} className="btn-secondary text-xs px-3 py-1.5">Cancel</button>
        <button type="button" onClick={onSave} disabled={busy} className="btn-primary text-xs px-3 py-1.5">
          {busy ? <Loader2 size={12} className="animate-spin mr-1" /> : <Check size={12} className="mr-1" />}
          Save
        </button>
      </div>
    </div>
  );
}

const editorBox = 'mt-2 p-3 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700/60';

function DateEditor({ checkin: c, busy, onCancel, onSave }: EditorProps) {
  const originalTz = c.checkin_timezone || 'UTC';
  const originalValue = isoToDatetimeValue(c.checked_in_at, c.checkin_timezone);
  const [datetime, setDatetime] = useState(originalValue);
  const [tzInput, setTzInput] = useState(originalTz);
  const [err, setErr] = useState<string | null>(null);

  const needle = tzInput.trim().toLowerCase();
  const tzOptions = (needle ? TIMEZONE_IDS.filter((tz) => tz.toLowerCase().includes(needle)) : TIMEZONE_IDS).slice(0, 30);
  const tzMatch = findExactOption(tzInput, TIMEZONE_IDS);
  const listId = `checkin-tz-${c.id}`;

  const submit = () => {
    const tz = tzMatch ?? '';
    if (!isValidTimezoneId(tz)) {
      setErr('Enter a valid time zone (e.g. America/New_York).');
      return;
    }
    // The input is minute-precision: only resend the instant when it changed,
    // so an untouched value keeps its stored seconds.
    if (datetime === originalValue && tz === originalTz) {
      onCancel();
      return;
    }
    const iso = datetimeValueToIso(datetime, tz);
    if (!iso) {
      setErr('Invalid date & time.');
      return;
    }
    onSave({ checked_in_at: iso, timezone: tz });
  };

  return (
    <div className={editorBox}>
      <div className="grid gap-2 sm:grid-cols-2">
        <input
          type="datetime-local"
          value={datetime}
          onChange={(e) => setDatetime(e.target.value)}
          className="input text-sm"
          aria-label="Date & time"
        />
        <input
          type="text"
          list={listId}
          value={tzInput}
          onChange={(e) => setTzInput(e.target.value)}
          placeholder="Time zone (e.g. America/New_York)"
          aria-label="Time zone"
          className={`input text-sm ${tzInput.trim() && !tzMatch ? 'border-red-400 focus:ring-red-300' : ''}`}
        />
        <datalist id={listId}>
          {tzOptions.map((tz) => <option key={tz} value={tz} />)}
        </datalist>
      </div>
      {err && <p className="text-xs text-red-500 dark:text-red-400 mt-1">{err}</p>}
      <EditorActions busy={busy} onCancel={onCancel} onSave={submit} />
    </div>
  );
}

function EpisodeEditor({ checkin: c, busy, onCancel, onSave }: EditorProps) {
  const [season, setSeason] = useState(c.season_number != null ? String(c.season_number) : '');
  const [episode, setEpisode] = useState(c.episode_number != null ? String(c.episode_number) : '');
  const [title, setTitle] = useState(c.episode_title || '');
  const positive = (s: string) => {
    const n = parseInt(s, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  return (
    <div className={editorBox}>
      <div className="flex items-center gap-2">
        <input type="number" min={1} inputMode="numeric" value={season} onChange={(e) => setSeason(e.target.value)}
          placeholder="Season" aria-label="Season" className="input text-sm w-24" />
        <input type="number" min={1} inputMode="numeric" value={episode} onChange={(e) => setEpisode(e.target.value)}
          placeholder="Episode" aria-label="Episode" className="input text-sm w-24" />
      </div>
      <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
        placeholder="Episode title" aria-label="Episode title" className="input text-sm mt-2" />
      <EditorActions
        busy={busy}
        onCancel={onCancel}
        onSave={() => onSave({
          season_number: positive(season),
          episode_number: positive(episode),
          episode_title: title.trim() || null,
        })}
      />
    </div>
  );
}

function TimeEditor({ checkin: c, busy, onCancel, onSave }: EditorProps) {
  const mins = c.time_played_minutes;
  const [hours, setHours] = useState(mins != null ? String(Math.floor(mins / 60)) : '');
  const [minutes, setMinutes] = useState(mins != null ? String(mins % 60) : '');
  const submit = () => {
    const h = parseInt(hours, 10);
    const m = parseInt(minutes, 10);
    const total = (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
    onSave({ time_played_minutes: total > 0 ? total : null });
  };
  return (
    <div className={editorBox}>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-1.5">Total time played at this check-in</p>
      <div className="flex items-center gap-1.5">
        <input type="number" min={0} inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value)}
          placeholder="0" aria-label="Hours" className="input text-sm w-20" />
        <span className="text-sm text-gray-400">h</span>
        <input type="number" min={0} max={59} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)}
          placeholder="0" aria-label="Minutes" className="input text-sm w-20" />
        <span className="text-sm text-gray-400">m</span>
      </div>
      <EditorActions busy={busy} onCancel={onCancel} onSave={submit} />
    </div>
  );
}

function NotesEditor({ checkin: c, busy, onCancel, onSave }: EditorProps) {
  const [notes, setNotes] = useState(c.notes || '');
  const submit = () => onSave({ notes: notes.trim() || null });
  return (
    <div className={editorBox}>
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        onKeyDown={(e) => {
          if (isSubmitHotkey(e)) {
            e.preventDefault();
            submit();
          }
        }}
        rows={4}
        autoFocus
        placeholder="Notes (Markdown)…"
        aria-label="Notes"
        className="input text-sm resize-y min-h-[88px]"
      />
      <EditorActions
        busy={busy}
        onCancel={onCancel}
        onSave={submit}
        extra={c.notes ? (
          <button type="button" onClick={() => onSave({ notes: null })} disabled={busy}
            className="text-xs text-gray-400 hover:text-red-500">
            Clear
          </button>
        ) : undefined}
      />
    </div>
  );
}
