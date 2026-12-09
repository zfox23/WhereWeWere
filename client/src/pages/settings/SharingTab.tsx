import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Image as ImageIcon, Layers, Loader2, Pencil, Share2, Trash2, UserPlus, Users } from 'lucide-react';
import { sharing, type IncomingShare, type OutgoingShare, type ShareInput } from '../../api/client';
import { allClientPlugins } from '../../plugins/registry';
import { ToggleRow } from '../../components/ToggleRow';
import { OwnerDot } from '../../sharing/OwnerDot';
import { personName } from '../../sharing/people';
import { setIncomingShares } from '../../sharing/useIncomingShares';

const SECTION_CLASS =
  'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4';
const HEADING_CLASS = 'text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2';
const HINT_CLASS = 'text-sm text-gray-500 dark:text-gray-400';
const BUTTON_CLASS =
  'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50';
const PRIMARY_BUTTON = `${BUTTON_CLASS} bg-primary-600 text-white hover:bg-primary-700`;
const QUIET_BUTTON = `${BUTTON_CLASS} text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800`;
const DANGER_BUTTON = `${BUTTON_CLASS} text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40`;

type Message = { type: 'success' | 'error'; text: string } | null;

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

function StatusMessage({ message }: { message: Message }) {
  if (!message) return null;
  return (
    <div
      role={message.type === 'error' ? 'alert' : 'status'}
      className={`flex items-center gap-2 text-sm ${message.type === 'success' ? 'text-green-600' : 'text-red-600'}`}
    >
      {message.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />}
      {message.text}
    </div>
  );
}

const TYPES = allClientPlugins().map((p) => ({ id: p.id, title: p.strings.title, icon: p.client.icon }));
const titleOf = (id: string) => TYPES.find((t) => t.id === id)?.title ?? id;

/** "Mood, Music and photos", "All data", ... */
export function describeShare(share: ShareInput): string {
  const parts = share.all_types ? ['All check-ins'] : share.checkin_types.map(titleOf);
  if (share.share_immich) parts.push('Immich photos');
  if (share.share_location_history) parts.push('location history');
  if (parts.length === 0) return 'Nothing';
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** What to share: All data, or chosen check-in types, plus Immich photos and location history. */
function ShareChoices({
  value,
  onChange,
  immichConfigured,
}: {
  value: ShareInput;
  onChange: (next: ShareInput) => void;
  immichConfigured: boolean;
}) {
  const toggleType = (id: string, on: boolean) => {
    const set = new Set(value.checkin_types);
    if (on) set.add(id);
    else set.delete(id);
    onChange({ ...value, checkin_types: [...set] });
  };
  return (
    <div className="space-y-3">
      <ToggleRow
        label="All data"
        description="Every kind of check-in, including kinds added later, your Immich photos and your location history (you can leave those two out below)."
        checked={value.all_types}
        onChange={(on) =>
          onChange(
            on
              ? { all_types: true, checkin_types: [], share_immich: immichConfigured, share_location_history: true }
              : { ...value, all_types: false },
          )
        }
      />
      <fieldset className="space-y-2" disabled={value.all_types}>
        <legend className={`text-sm font-semibold text-gray-800 dark:text-gray-200 ${value.all_types ? 'opacity-60' : ''}`}>
          Check-ins
        </legend>
        <div className={`grid grid-cols-2 sm:grid-cols-3 gap-2 ${value.all_types ? 'opacity-60' : ''}`}>
          {TYPES.map((t) => {
            const Icon = t.icon as React.ElementType<{ size?: number; className?: string }>;
            const checked = value.all_types || value.checkin_types.includes(t.id);
            return (
              <label
                key={t.id}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${
                  checked
                    ? 'border-primary-300 bg-primary-50 text-primary-800 dark:border-primary-700 dark:bg-primary-950/40 dark:text-primary-200'
                    : 'border-gray-200 text-gray-700 dark:border-gray-700 dark:text-gray-300'
                } ${value.all_types ? 'cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={checked}
                  onChange={(e) => toggleType(t.id, e.target.checked)}
                />
                {Icon && <Icon size={16} className="shrink-0" />}
                <span className="truncate">{t.title}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <ToggleRow
        label="Immich photos"
        description={
          immichConfigured
            ? 'Photos from your Immich library, fetched by this server with your key. They never see your key.'
            : 'Set up Immich in Integrations first; until then there are no photos to share.'
        }
        checked={value.share_immich}
        onChange={(on) => onChange({ ...value, share_immich: on })}
      />
      <ToggleRow
        label="Location history"
        description="Your imported Google Timeline history, used only to work out when you were together. They see distances and times, never where you were."
        checked={value.share_location_history}
        onChange={(on) => onChange({ ...value, share_location_history: on })}
      />
    </div>
  );
}

const EMPTY: ShareInput = { all_types: false, checkin_types: [], share_immich: false, share_location_history: false };
const isEmpty = (v: ShareInput) =>
  !v.all_types && v.checkin_types.length === 0 && !v.share_immich && !v.share_location_history;

function NewShareForm({ immichConfigured, onShared }: { immichConfigured: boolean; onShared: () => Promise<void> }) {
  const [username, setUsername] = useState('');
  const [choice, setChoice] = useState<ShareInput>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await sharing.share(username.trim(), choice);
      await onShared();
      setMessage({ type: 'success', text: `Shared with ${username.trim()}. It shows up in their Settings > Sharing straight away.` });
      setUsername('');
      setChoice(EMPTY);
    } catch (err) {
      setMessage({ type: 'error', text: errorText(err, 'Could not share.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="share-username" className="block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1">
          Their username
        </label>
        <input
          id="share-username"
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="e.g. alex"
          className="w-full max-w-xs rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
        />
        <p className={`${HINT_CLASS} mt-1`}>Usernames aren't listed anywhere, so ask them for theirs.</p>
      </div>
      <ShareChoices value={choice} onChange={setChoice} immichConfigured={immichConfigured} />
      <div className="flex items-center gap-3 flex-wrap">
        <button type="submit" className={PRIMARY_BUTTON} disabled={busy || !username.trim() || isEmpty(choice)}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Share2 size={16} />}
          Share
        </button>
        <StatusMessage message={message} />
      </div>
    </form>
  );
}

function OutgoingRow({
  share,
  immichConfigured,
  onChanged,
}: {
  share: OutgoingShare;
  immichConfigured: boolean;
  onChanged: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState<ShareInput>(share);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await sharing.update(share.id, choice);
      await onChanged();
      setEditing(false);
    } catch (err) {
      setMessage({ type: 'error', text: errorText(err, 'Could not save.') });
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await sharing.revoke(share.id);
      await onChanged();
    } catch (err) {
      setMessage({ type: 'error', text: errorText(err, 'Could not stop sharing.') });
      setBusy(false);
    }
  };

  return (
    <li className="py-3 space-y-3">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {personName(share.grantee)}
            <span className="ml-1.5 font-normal text-gray-500 dark:text-gray-400">@{share.grantee.username}</span>
          </div>
          <div className={HINT_CLASS}>{describeShare(share)}</div>
          <div className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
            {!share.active
              ? 'Their account is disabled, so nothing is shared right now.'
              : share.grantee_showing
                ? 'They are showing it on their timelines.'
                : "They haven't switched it on yet."}
          </div>
        </div>
        {!editing && !confirming && (
          <div className="flex items-center gap-1">
            <button type="button" className={QUIET_BUTTON} onClick={() => { setChoice(share); setEditing(true); }}>
              <Pencil size={14} /> Change
            </button>
            <button type="button" className={DANGER_BUTTON} onClick={() => setConfirming(true)}>
              <Trash2 size={14} /> Stop sharing
            </button>
          </div>
        )}
      </div>
      {confirming && (
        <div className="flex items-center gap-2 flex-wrap rounded-xl bg-red-50 dark:bg-red-950/30 px-3 py-2 text-sm text-red-800 dark:text-red-200">
          <span>Stop sharing with {personName(share.grantee)}? Their view of your data goes away at once.</span>
          <button type="button" className={`${BUTTON_CLASS} bg-red-600 text-white hover:bg-red-700`} disabled={busy} onClick={revoke}>
            {busy && <Loader2 size={14} className="animate-spin" />} Stop sharing
          </button>
          <button type="button" className={QUIET_BUTTON} disabled={busy} onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </div>
      )}
      {editing && (
        <div className="space-y-3 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
          <ShareChoices value={choice} onChange={setChoice} immichConfigured={immichConfigured} />
          <div className="flex items-center gap-2">
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || isEmpty(choice)} onClick={save}>
              {busy && <Loader2 size={14} className="animate-spin" />} Save
            </button>
            <button type="button" className={QUIET_BUTTON} disabled={busy} onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <StatusMessage message={message} />
    </li>
  );
}

function IncomingRow({ share, onChanged }: { share: IncomingShare; onChanged: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const name = personName(share.owner);
  const sharesCheckins = share.all_types || share.checkin_types.length > 0;

  const setView = async (prefs: { show_checkins?: boolean; show_photos?: boolean }) => {
    setBusy(true);
    setMessage(null);
    try {
      await sharing.setView(share.id, prefs);
      await onChanged();
    } catch (err) {
      setMessage({ type: 'error', text: errorText(err, 'Could not save.') });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await sharing.remove(share.id);
      await onChanged();
    } catch (err) {
      setMessage({ type: 'error', text: errorText(err, 'Could not remove.') });
      setBusy(false);
    }
  };

  return (
    <li className="py-3 space-y-3">
      <div className="flex items-start gap-3">
        <OwnerDot person={share.owner} size={28} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {name}
            <span className="ml-1.5 font-normal text-gray-500 dark:text-gray-400">@{share.owner.username}</span>
          </div>
          <div className={HINT_CLASS}>Shares {describeShare(share).toLowerCase()} with you.</div>
        </div>
      </div>
      <div className="space-y-3 pl-10">
        {sharesCheckins && (
          <ToggleRow
            label="Show their check-ins"
            description="On your Home timeline (and as their own track in 3D). You can also switch this in the timeline's filters."
            checked={share.show_checkins}
            disabled={busy}
            onChange={(on) => setView({ show_checkins: on })}
          />
        )}
        {share.share_immich && (
          <ToggleRow
            label="Show their photos"
            description="Their Immich photos, under their check-ins and alongside yours."
            checked={share.show_photos}
            disabled={busy}
            onChange={(on) => setView({ show_photos: on })}
          />
        )}
        {confirming ? (
          <div className="flex items-center gap-2 flex-wrap rounded-xl bg-red-50 dark:bg-red-950/30 px-3 py-2 text-sm text-red-800 dark:text-red-200">
            <span>Remove what {name} shares? They would have to share again to undo it.</span>
            <button type="button" className={`${BUTTON_CLASS} bg-red-600 text-white hover:bg-red-700`} disabled={busy} onClick={remove}>
              {busy && <Loader2 size={14} className="animate-spin" />} Remove
            </button>
            <button type="button" className={QUIET_BUTTON} disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button type="button" className={DANGER_BUTTON} onClick={() => setConfirming(true)}>
            <Trash2 size={14} /> Remove
          </button>
        )}
        <StatusMessage message={message} />
      </div>
    </li>
  );
}

export function SharingTab({ immichConfigured }: { immichConfigured: boolean }) {
  const [data, setData] = useState<{ outgoing: OutgoingShare[]; incoming: IncomingShare[] } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const next = await sharing.list();
    setData(next);
    setIncomingShares(next.incoming);
  }, []);

  useEffect(() => {
    reload().catch((err) => setLoadError(errorText(err, 'Could not load sharing.')));
  }, [reload]);

  const sortedIncoming = useMemo(() => data?.incoming ?? [], [data]);

  return (
    <div className="space-y-6">
      <section className={SECTION_CLASS}>
        <h2 className={HEADING_CLASS}>
          <UserPlus size={20} /> Share with someone
        </h2>
        <p className={HINT_CLASS}>
          Let another account on this WhereWeWere see some of your data. They see what you choose, in full and
          read-only (including notes on those check-ins), from all of your history, until you stop sharing. Sharing is
          one way: to see theirs, they share with you.
        </p>
        <NewShareForm immichConfigured={immichConfigured} onShared={reload} />
      </section>

      <section className={SECTION_CLASS}>
        <h2 className={HEADING_CLASS}>
          <Layers size={20} /> You share with
        </h2>
        {loadError && <StatusMessage message={{ type: 'error', text: loadError }} />}
        {!data && !loadError && <Loader2 size={20} className="animate-spin text-primary-600" />}
        {data && data.outgoing.length === 0 && <p className={HINT_CLASS}>Nobody yet.</p>}
        {data && data.outgoing.length > 0 && (
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {data.outgoing.map((s) => (
              <OutgoingRow key={`${s.id}:${s.updated_at}`} share={s} immichConfigured={immichConfigured} onChanged={reload} />
            ))}
          </ul>
        )}
      </section>

      <section className={SECTION_CLASS}>
        <h2 className={HEADING_CLASS}>
          <Users size={20} /> Shared with you
        </h2>
        {data && sortedIncoming.length === 0 && (
          <p className={HINT_CLASS}>
            Nobody has shared with you yet. When someone does, they appear here, switched off until you turn them on.
          </p>
        )}
        {data && sortedIncoming.length > 0 && (
          <>
            <p className={`${HINT_CLASS} flex items-center gap-1.5`}>
              <ImageIcon size={14} className="shrink-0" />
              Their check-ins and photos carry a small dot with their initial.
            </p>
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {sortedIncoming.map((s) => (
                <IncomingRow key={s.id} share={s} onChanged={reload} />
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
