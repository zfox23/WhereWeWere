/**
 * Data › Connections › Calendars: the user's live calendars (secret ICS addresses).
 * Add, rename, recolour, choose where each shows (Home's Upcoming strip /
 * My Future), sync now, remove.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, ChevronDown, Loader2, Plus, RefreshCw, Trash2, Users } from 'lucide-react';
import { jobs, sharing, type OutgoingShare } from '../../../client/src/api/client';
import { calendarApi, type CalendarSource, type SourceInput } from './api';
import { relativeTime } from './format';

const CARD =
  'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4';
const INPUT =
  'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100';
const POLL_MS = 1500;
const COLORS = ['#0ea5e9', '#22c55e', '#f97316', '#a855f7', '#ef4444', '#eab308', '#14b8a6', '#ec4899', '#64748b'];

type Msg = { type: 'success' | 'error'; text: string } | null;

function Message({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p
      className={`flex items-start gap-1.5 text-xs ${msg.type === 'error' ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'}`}
      role="status"
    >
      {msg.type === 'error' ? <AlertCircle size={14} className="mt-px shrink-0" /> : <Check size={14} className="mt-px shrink-0" />}
      {msg.text}
    </p>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-200">
      <input type="checkbox" className="mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        <span className="block text-xs text-gray-500 dark:text-gray-400">{hint}</span>
      </span>
    </label>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Colour">
      {COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          onClick={() => onChange(c)}
          className={`h-6 w-6 rounded-full ring-offset-2 dark:ring-offset-gray-900 ${value === c ? 'ring-2 ring-gray-500' : ''}`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  );
}

interface FormState {
  name: string;
  url: string;
  color: string;
  show_on_timeline: boolean;
  use_in_forecast: boolean;
  emails: string;
}

const EMPTY_FORM: FormState = { name: '', url: '', color: COLORS[0], show_on_timeline: true, use_in_forecast: true, emails: '' };

function emailsOf(text: string): string[] {
  return text.split(/[,\s]+/).map((e) => e.trim()).filter(Boolean);
}

function SourceForm({
  initial,
  editing,
  busy,
  onSubmit,
  onCancel,
}: {
  initial: FormState;
  editing: boolean;
  busy: boolean;
  onSubmit: (form: FormState) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(initial);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(form);
      }}
    >
      <label className="block space-y-1">
        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
          {editing ? 'New secret address (leave empty to keep the current one)' : 'Secret address (iCal / .ics)'}
        </span>
        <input
          className={`${INPUT} font-mono`}
          value={form.url}
          onChange={(e) => set('url', e.target.value)}
          placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
          required={!editing}
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">Name</span>
        <input
          className={INPUT}
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          placeholder={editing ? '' : "Leave empty to use the calendar's own name"}
          maxLength={100}
          required={editing}
        />
      </label>
      <div className="space-y-1">
        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">Colour</span>
        <ColorPicker value={form.color} onChange={(c) => set('color', c)} />
      </div>
      <Toggle
        label="Show on Home and Day Summary"
        hint="Upcoming events on Home, past ones on each day's summary. Also what people you share Calendar with can see."
        checked={form.show_on_timeline}
        onChange={(v) => set('show_on_timeline', v)}
      />
      <Toggle
        label="Use in My Future and AI summaries"
        hint="Sent to your own LLM (Data › LLM) for forecasts, life summaries and day narratives."
        checked={form.use_in_forecast}
        onChange={(v) => set('use_in_forecast', v)}
      />
      <label className="block space-y-1">
        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">Your email on this calendar (optional)</span>
        <input
          className={INPUT}
          value={form.emails}
          onChange={(e) => set('emails', e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
        />
        <span className="block text-xs text-gray-500 dark:text-gray-400">Invitations you declined are left out.</span>
      </label>
      <div className="flex gap-2">
        <button type="submit" className="btn-primary text-sm" disabled={busy}>
          {busy ? <Loader2 size={14} className="mr-1.5 animate-spin" /> : null}
          {editing ? 'Save' : 'Add calendar'}
        </button>
        <button type="button" className="btn-secondary text-sm" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function sharedWith(shares: OutgoingShare[]): string[] {
  return shares
    .filter((s) => s.all_types || s.checkin_types.includes('calendar'))
    .map((s) => s.grantee.display_name || s.grantee.username);
}

export function CalendarSettings() {
  const [sources, setSources] = useState<CalendarSource[] | null>(null);
  const [shares, setShares] = useState<OutgoingShare[]>([]);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSources(await calendarApi.sources());
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Could not load your calendars.' });
      setSources([]);
    }
  }, []);

  useEffect(() => {
    refresh();
    sharing
      .list()
      .then((r) => setShares(r.outgoing))
      .catch(() => {});
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [refresh]);

  const poll = (jobId: string) => {
    timer.current = setTimeout(async () => {
      try {
        const job = await jobs.get(jobId);
        if (job.status === 'pending' || job.status === 'running') {
          poll(jobId);
          return;
        }
        setSyncing(null);
        if (job.status === 'failed') setMsg({ type: 'error', text: job.error || 'The sync failed.' });
        else if (typeof job?.progress?.message === 'string') setMsg({ type: 'success', text: job.progress.message });
        refresh();
      } catch {
        setSyncing(null);
      }
    }, POLL_MS);
  };

  const sync = async (id: string) => {
    setMsg(null);
    setSyncing(id);
    try {
      const { job_id } = await calendarApi.syncSource(id);
      poll(job_id);
    } catch (err: any) {
      if (err?.status === 409) {
        setMsg({ type: 'error', text: 'A sync is already running.' });
      } else {
        setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Could not start the sync.' });
      }
      setSyncing(null);
    }
  };

  const add = async (form: FormState) => {
    setBusy(true);
    setMsg(null);
    try {
      const input: SourceInput = {
        url: form.url,
        color: form.color,
        show_on_timeline: form.show_on_timeline,
        use_in_forecast: form.use_in_forecast,
        self_emails: emailsOf(form.emails),
      };
      if (form.name.trim()) input.name = form.name.trim();
      const created = await calendarApi.addSource(input);
      setAdding(false);
      setMsg({ type: 'success', text: `Added ${created.name} (${created.event_count.toLocaleString()} events).` });
      refresh();
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Could not add the calendar.' });
    } finally {
      setBusy(false);
    }
  };

  const save = async (source: CalendarSource, form: FormState) => {
    setBusy(true);
    setMsg(null);
    try {
      const input: SourceInput = {
        name: form.name.trim(),
        color: form.color,
        show_on_timeline: form.show_on_timeline,
        use_in_forecast: form.use_in_forecast,
        self_emails: emailsOf(form.emails),
      };
      if (form.url.trim()) input.url = form.url.trim();
      await calendarApi.updateSource(source.id, input);
      setEditingId(null);
      refresh();
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Could not save the calendar.' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setBusy(true);
    try {
      await calendarApi.deleteSource(id);
      setConfirmDeleteId(null);
      refresh();
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Could not remove the calendar.' });
    } finally {
      setBusy(false);
    }
  };

  const sharedNames = sharedWith(shares);

  return (
    <div className={CARD}>
      <div>
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Calendars</h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Subscribe to your calendars by their secret iCal address. WhereWeWere re-reads them about every 45 minutes.
        </p>
      </div>

      <button
        type="button"
        onClick={() => setHelpOpen((v) => !v)}
        aria-expanded={helpOpen}
        className="flex items-center gap-1 text-xs font-medium text-primary-600 dark:text-primary-400"
      >
        Where do I find the secret address?
        <ChevronDown size={14} className={`transition-transform ${helpOpen ? 'rotate-180' : ''}`} />
      </button>
      {helpOpen && (
        <ul className="list-disc space-y-1 pl-5 text-xs text-gray-600 dark:text-gray-400">
          <li>
            <strong>Google Calendar</strong> (on a computer): Settings → pick the calendar under "Settings for my calendars" →
            Integrate calendar → <em>Secret address in iCal format</em>.
          </li>
          <li>
            <strong>Outlook.com / Microsoft 365</strong>: Settings → Calendar → Shared calendars → Publish a calendar → Can view all
            details → copy the ICS link.
          </li>
          <li>
            <strong>iCloud</strong>: Calendar app → share the calendar → turn on Public Calendar → copy the webcal:// link.
          </li>
          <li>Anyone with the address can read the calendar, so WhereWeWere never shows it again after you save it.</li>
          <li>Event locations are looked up on your geocoder (Photon) to tell whether you went.</li>
        </ul>
      )}

      {sharedNames.length > 0 && (
        <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
          <Users size={14} className="mt-px shrink-0" />
          Calendars shown on Home are shared with {sharedNames.join(', ')} (Settings › Sharing).
        </p>
      )}

      <Message msg={msg} />

      {sources === null ? (
        <Loader2 className="animate-spin text-primary-600" size={20} />
      ) : (
        <ul className="space-y-3">
          {sources.map((source) => (
            <li key={source.id} className="rounded-xl border border-gray-200/70 p-3 dark:border-gray-700/60">
              {editingId === source.id ? (
                <SourceForm
                  editing
                  busy={busy}
                  initial={{
                    name: source.name,
                    url: '',
                    color: source.color,
                    show_on_timeline: source.show_on_timeline,
                    use_in_forecast: source.use_in_forecast,
                    emails: source.self_emails.join(', '),
                  }}
                  onSubmit={(form) => save(source, form)}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: source.color }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900 dark:text-gray-100">{source.name}</span>
                    <button
                      type="button"
                      onClick={() => sync(source.id)}
                      disabled={syncing !== null}
                      className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50 dark:hover:bg-gray-800"
                      aria-label={`Sync ${source.name} now`}
                      title="Sync now"
                    >
                      <RefreshCw size={15} className={syncing === source.id ? 'animate-spin' : ''} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(source.id)}
                      className="rounded-lg px-2 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(source.id)}
                      className="rounded-lg p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20"
                      aria-label={`Remove ${source.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  {source.url_masked ? (
                    <p className="truncate font-mono text-xs text-gray-400 dark:text-gray-500">{source.url_masked}</p>
                  ) : (
                    <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                      <AlertCircle size={14} className="mt-px shrink-0" />
                      Restored from a backup, which leaves out its secret address. Edit it and paste the address to sync again.
                    </p>
                  )}
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {source.event_count.toLocaleString()} events · synced {relativeTime(source.last_synced_at)}
                    {!source.show_on_timeline && ' · hidden from Home'}
                    {!source.use_in_forecast && ' · not used by AI'}
                  </p>
                  {source.last_error && (
                    <p className="flex items-start gap-1.5 text-xs text-red-600 dark:text-red-400">
                      <AlertCircle size={14} className="mt-px shrink-0" />
                      {source.last_error}
                    </p>
                  )}
                  {confirmDeleteId === source.id && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800 dark:bg-red-900/20 dark:text-red-300">
                      <span className="flex-1">Remove {source.name} and its events?</span>
                      <button
                        type="button"
                        onClick={() => remove(source.id)}
                        disabled={busy}
                        className="rounded-md bg-red-600 px-2.5 py-1 font-medium text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-md px-2.5 py-1 font-medium hover:bg-red-100 dark:hover:bg-red-900/40"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <div className="rounded-xl border border-gray-200/70 p-3 dark:border-gray-700/60">
          <SourceForm editing={false} busy={busy} initial={EMPTY_FORM} onSubmit={add} onCancel={() => setAdding(false)} />
        </div>
      ) : (
        <button type="button" className="btn-secondary text-sm" onClick={() => setAdding(true)}>
          <Plus size={14} className="mr-1.5" />
          Add a calendar
        </button>
      )}
    </div>
  );
}
