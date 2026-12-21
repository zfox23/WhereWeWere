/**
 * Data › Connections › Strava: the user's own Strava API app (Client ID and
 * Secret), signing in with it, and the activity sync that turns GPS
 * activities (a watch's walks and rides, via Samsung Health) into tracks.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, LogIn, RefreshCw, Trash2 } from 'lucide-react';
import { jobs } from '../../../client/src/api/client';
import { CopyField } from '../../music/ui/CopyField';
import { strava, type StravaStatus } from './api';

const CARD =
  'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4';
const INPUT =
  'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-mono text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100';
const JOB_TYPE = 'strava-sync';
const POLL_MS = 1500;

type Msg = { type: 'success' | 'error'; text: string } | null;

/** Read (and clear) the outcome the sign-in redirect left in the URL. */
function takeSignInOutcome(): Msg {
  const url = new URL(window.location.href);
  const ok = url.searchParams.get('strava');
  const error = url.searchParams.get('strava_error');
  if (!ok && !error) return null;
  url.searchParams.delete('strava');
  url.searchParams.delete('strava_error');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  return error ? { type: 'error', text: error } : { type: 'success', text: 'Strava is connected. Importing your activities…' };
}

function Message({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p className={`flex items-start gap-1.5 text-xs ${msg.type === 'error' ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'}`} role="status">
      {msg.type === 'error' ? <AlertCircle size={14} className="mt-px shrink-0" /> : <Check size={14} className="mt-px shrink-0" />}
      {msg.text}
    </p>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function StravaSettings() {
  const [status, setStatus] = useState<StravaStatus | null>(null);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    try {
      setStatus(await strava.status());
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Could not load the Strava status.' });
    }
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const poll = (jobId: string) => {
    timer.current = setTimeout(async () => {
      try {
        const job = await jobs.get(jobId);
        if (typeof job?.progress?.message === 'string') setSyncMessage(job.progress.message);
        if (job.status === 'pending' || job.status === 'running') {
          poll(jobId);
          return;
        }
        if (job.status === 'failed') setMsg({ type: 'error', text: job.error || 'Strava sync failed.' });
        else if (job.status === 'completed' && typeof job?.progress?.message === 'string') {
          setMsg({ type: 'success', text: job.progress.message });
        }
      } catch {
        // fall through to finish
      }
      setSyncing(false);
      setSyncMessage(null);
      void refresh();
    }, POLL_MS);
  };

  const syncNow = async () => {
    setSyncing(true);
    setMsg(null);
    setSyncMessage('Starting the sync…');
    try {
      poll((await jobs.start(JOB_TYPE)).id);
    } catch (err) {
      setSyncing(false);
      setSyncMessage(null);
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Could not start the sync.' });
    }
  };

  // Load the status; back from Strava's sign-in page, report it and sync right away when it worked.
  useEffect(() => {
    const outcome = takeSignInOutcome();
    void refresh();
    if (!outcome) return;
    setMsg(outcome);
    if (outcome.type === 'success') void syncNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (action: () => Promise<unknown>, success: string | null) => {
    setBusy(true);
    setMsg(null);
    try {
      await action();
      if (success) setMsg({ type: 'success', text: success });
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Something went wrong.' });
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      setStatus(await strava.saveCredentials(clientId, clientSecret));
      setClientSecret('');
      setEditing(false);
    }, 'Strava app saved. Now connect your account.');

  const connect = () =>
    run(async () => {
      window.location.href = (await strava.authorize()).url;
    }, null);

  const disconnect = () => {
    if (!window.confirm('Disconnect your Strava account? Imported tracks stay; new activities stop arriving.')) return;
    void run(async () => {
      await strava.disconnect();
      await refresh();
    }, 'Disconnected from Strava.');
  };

  const remove = () => {
    if (!window.confirm('Remove Strava? This forgets your app and signs you out. Imported tracks stay.')) return;
    void run(async () => {
      await strava.remove();
      setEditing(false);
      await refresh();
    }, 'Strava removed.');
  };

  if (!status) {
    return (
      <div className={CARD}>
        <Loader2 size={20} className="animate-spin text-primary-600" />
      </div>
    );
  }

  const redirectUri = `${window.location.origin}${status.callback_path}`;
  const callbackDomain = window.location.hostname;
  const showForm = !status.configured || editing;
  const { counts } = status;

  return (
    <div className={CARD}>
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
        <span className="inline-block h-5 w-5 rounded-full bg-orange-500" aria-hidden />
        Strava
      </h2>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Imports your Strava activities that have GPS as tracks: walks, runs and rides your watch records reach Strava through
        Samsung Health (Samsung Health → Settings → Connected services → Strava). A Health workout a track covers leaves the
        timeline, so nothing shows twice.
      </p>

      {showForm && (
        <div className="space-y-3">
          <ol className="list-decimal space-y-1 pl-5 text-xs text-gray-600 dark:text-gray-300">
            <li>
              Create an API app at{' '}
              <a href="https://www.strava.com/settings/api" target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline">
                strava.com/settings/api
              </a>
              . Any name, category and website will do.
            </li>
            <li>Set its Authorization Callback Domain to:</li>
          </ol>
          <CopyField label="Authorization Callback Domain" value={callbackDomain} />
          <ol start={3} className="list-decimal space-y-1 pl-5 text-xs text-gray-600 dark:text-gray-300">
            <li>Paste the app's Client ID and Client Secret here.</li>
          </ol>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-gray-500">
              Client ID
              <input className={`${INPUT} mt-1`} value={clientId} onChange={(e) => setClientId(e.target.value)} autoComplete="off" spellCheck={false} inputMode="numeric" />
            </label>
            <label className="block text-xs text-gray-500">
              Client Secret
              <input
                className={`${INPUT} mt-1`}
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} disabled={busy || !clientId.trim() || !clientSecret.trim()} className="btn-primary text-xs">
              {busy ? <Loader2 size={13} className="animate-spin" /> : 'Save Strava app'}
            </button>
            {editing && (
              <button type="button" onClick={() => setEditing(false)} className="btn-secondary text-xs">
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {status.configured && !editing && (
        <div className="space-y-3">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            App <code className="font-mono">{status.client_id}</code>
            {' · '}
            {status.connected ? (
              <span className="text-green-700 dark:text-green-400">Connected as {status.athlete_name ?? 'your athlete'}</span>
            ) : (
              'Not connected'
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {!status.connected && (
              <button type="button" onClick={connect} disabled={busy} className="btn-primary inline-flex items-center gap-1.5 text-xs">
                <LogIn size={13} />
                Connect Strava
              </button>
            )}
            {status.connected && (
              <button type="button" onClick={syncNow} disabled={syncing || busy} className="btn-secondary inline-flex items-center gap-1.5 text-xs">
                <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
                Sync now
              </button>
            )}
            {status.connected && (
              <button type="button" onClick={disconnect} disabled={busy || syncing} className="btn-secondary text-xs">
                Disconnect
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setClientId(status.client_id ?? '');
                setClientSecret('');
                setEditing(true);
              }}
              disabled={busy || syncing}
              className="btn-secondary text-xs"
            >
              Change app
            </button>
            <button type="button" onClick={remove} disabled={busy || syncing} className="btn-secondary inline-flex items-center gap-1.5 text-xs text-red-600">
              <Trash2 size={13} />
              Remove
            </button>
          </div>
          {!status.connected && <CopyField label="Authorization Callback Domain (must be in your Strava app)" value={callbackDomain} />}
          {!status.connected && (
            <p className="text-[11px] text-gray-400 dark:text-gray-500">
              Strava sends you back to <code className="font-mono">{redirectUri}</code>.
            </p>
          )}
          {syncing && syncMessage && (
            <p className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300">
              <Loader2 size={13} className="animate-spin" />
              {syncMessage}
            </p>
          )}
          {!syncing && status.last_synced_at && (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {plural(counts.imported, 'track')} imported
              {counts.duplicate > 0 && `, ${counts.duplicate.toLocaleString()} already uploaded`}
              {counts.no_gps > 0 && `, ${plural(counts.no_gps, 'activity', 'activities')} without GPS skipped`}
              {counts.failed > 0 && `, ${counts.failed.toLocaleString()} unreadable`}
              . Last synced {new Date(status.last_synced_at).toLocaleString()}; syncs hourly.
              {counts.pending > 0 && (
                <>
                  {' '}
                  {plural(counts.pending, 'activity', 'activities')} still to import
                  {status.rate_limited_until
                    ? `; Strava's rate limit resets ${new Date(status.rate_limited_until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, then it continues on its own.`
                    : '; continuing on its own.'}
                </>
              )}
            </p>
          )}
          {!syncing && status.last_error && (
            <p className="flex items-start gap-1.5 text-xs text-red-600 dark:text-red-400">
              <AlertCircle size={14} className="mt-px shrink-0" />
              Last sync: {status.last_error}
            </p>
          )}
        </div>
      )}

      <Message msg={msg} />
    </div>
  );
}
