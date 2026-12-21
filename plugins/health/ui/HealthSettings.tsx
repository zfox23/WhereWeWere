/**
 * Data › Connections › Health Connect: connecting the phone (HealthConnection).
 * Settings > Health keeps the fallback timezone (HealthSettings).
 *
 * The Life Dashboard app (Android) reads Health Connect, where Samsung Health
 * puts the Galaxy Watch's data, and POSTs it to the webhook URL below.
 */

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, HeartPulse, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { CopyField } from '../../music/ui/CopyField';
import { plugins } from '../../../client/src/plugins/api';
import { health, type HealthStatus } from './api';

const CARD =
  'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4';

/** The Life Dashboard settings this plugin expects. */
const APP_SETTINGS: [string, string][] = [
  ['Health → Webhooks → URL', 'The webhook URL above'],
  ['HMAC signing secret', 'The signing secret above'],
  ['What to send', 'Steps, distance, active & total calories, floors, heart rate, oxygen saturation, weight, body fat, lean mass, bone mass, body water, BMR, VO₂ max, exercise, sleep'],
  ['Data resolution: heart rate', '1 minute'],
  ['Data resolution: steps, distance, calories, floors', '15 minutes'],
  ['More → Advanced → Record metadata in payload', 'On (puts records on the right local day)'],
  ['Daily totals in payload', 'On (the default)'],
  ['Schedule', 'Every 15 minutes'],
  ['Backfill', 'All data, once, after the first successful sync'],
];

function timeAgo(iso: string): string {
  const seconds = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (seconds < 90) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 90) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 36) return `${hours} hours ago`;
  return `${Math.round(hours / 24)} days ago`;
}

function ConnectionSection() {
  const [url, setUrl] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [status, setStatus] = useState<HealthStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    health.status().then(setStatus).catch(() => setStatus(null));
  }, []);

  useEffect(() => {
    health.webhookUrl().then(setUrl).catch(() => setUrl(null));
    health.secret().then((r) => setSecret(r.secret)).catch(() => setSecret(null));
    load();
  }, [load]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const regenerate = () => run(async () => {
    if (secret && !window.confirm('Replace the signing secret? Life Dashboard needs the new one before it can deliver again.')) return;
    setSecret((await health.regenerateSecret()).secret);
    load();
  });

  const remove = () => run(async () => {
    if (!window.confirm('Remove the signing secret? Unsigned payloads will then be accepted (the URL alone protects them).')) return;
    await health.removeSecret();
    setSecret(null);
    load();
  });

  const retry = () => run(async () => {
    await health.retry();
    load();
  });

  const last = status?.last;
  const counts = last?.counts ? Object.entries(last.counts).filter(([k]) => k !== 'skipped') : [];

  return (
    <div className={CARD}>
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
        <HeartPulse size={20} className="text-teal-500" />
        Health Connect (Life Dashboard)
      </h2>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Your watch's data goes to Samsung Health on your phone, which shares it with Android Health Connect.
        The Life Dashboard app (free on GitHub and F-Droid) reads Health Connect and sends it here every 15 minutes.
        Add a webhook on its Health tab with this URL and signing secret.
      </p>

      <CopyField label="Webhook URL" value={url ?? 'Loading…'} />
      <p className="text-xs text-gray-500 dark:text-gray-400">
        This URL is personal: it contains your webhook token, so regenerating that token in Settings → Account changes it
        (and Sleep as Android's URL too).
      </p>

      {secret ? (
        <CopyField label="HMAC signing secret" value={secret} />
      ) : (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          No signing secret yet: anything sent to the URL is accepted. Create one and enter it in the app, so only your phone can send data.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={regenerate} disabled={busy} className="btn-secondary inline-flex items-center gap-1.5 text-xs">
          <RefreshCw size={13} className={busy ? 'animate-spin' : ''} />
          {secret ? 'Regenerate secret' : 'Create signing secret'}
        </button>
        {secret && (
          <button type="button" onClick={remove} disabled={busy} className="btn-secondary inline-flex items-center gap-1.5 text-xs">
            <Trash2 size={13} /> Remove secret
          </button>
        )}
      </div>

      <div className="rounded-xl bg-gray-50 dark:bg-gray-800/60 p-3 text-xs text-gray-600 dark:text-gray-300 space-y-1">
        {!status ? (
          <span>Loading status…</span>
        ) : !last ? (
          <span>Nothing received yet. Tap <strong>Send test</strong> on the webhook's page in the app.</span>
        ) : (
          <>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 size={13} className="text-green-500" />
              Last {last.is_test ? 'test ping' : 'sync'} received {timeAgo(last.received_at)}
              {status.pending > 0 && ` · ${status.pending} waiting to be processed`}
            </div>
            {counts.length > 0 && (
              <div className="text-gray-500 dark:text-gray-400">
                {counts.map(([k, v]) => `${v.toLocaleString()} ${k.replace(/_/g, ' ')}`).join(' · ')}
              </div>
            )}
            <div className="text-gray-500 dark:text-gray-400">{status.payloads.toLocaleString()} payloads in the last 30 days</div>
          </>
        )}
        {status && status.failed > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-red-600 dark:text-red-400">
            <AlertCircle size={13} />
            {status.failed} payload{status.failed === 1 ? '' : 's'} failed{status.last_error ? `: ${status.last_error}` : ''}
            <button type="button" onClick={retry} disabled={busy} className="underline">Retry</button>
          </div>
        )}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

function AppSetupSection() {
  return (
    <div className={CARD}>
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Setting up the phone</h2>
      <ol className="list-decimal pl-5 space-y-1 text-xs text-gray-600 dark:text-gray-300">
        <li>In Samsung Health: Settings → Health Connect, and allow it to share everything.</li>
        <li>
          For sleep stages: in Sleep as Android, Settings → Services → Health Connect, turn it on. Its nights then add deep,
          light and REM sleep to your sleep entries here.
        </li>
        <li>Install Life Dashboard (Play Store, F-Droid or GitHub) and grant its Health Connect permissions.</li>
        <li>Set the phone's battery usage for Life Dashboard to <em>Unrestricted</em>, or Samsung stops its scheduled syncs.</li>
        <li>Enter these settings in Life Dashboard:</li>
      </ol>
      <table className="w-full text-xs">
        <tbody>
          {APP_SETTINGS.map(([setting, value]) => (
            <tr key={setting} className="border-t border-gray-100 dark:border-gray-800 align-top">
              <td className="py-1.5 pr-3 font-medium text-gray-700 dark:text-gray-200">{setting}</td>
              <td className="py-1.5 text-gray-600 dark:text-gray-400">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Behind a reverse proxy, allow request bodies of at least 10 MB on this path (a backfill sends large payloads).
      </p>
    </div>
  );
}

function TimezoneSection() {
  const [timezone, setTimezone] = useState('UTC');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    plugins.settings
      .get('health')
      .then((s) => {
        if (typeof s.timezone === 'string' && s.timezone) setTimezone(s.timezone);
      })
      .catch(() => {});
  }, []);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await plugins.settings.set('health', { timezone });
      setMessage({ type: 'success', text: 'Saved.' });
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={CARD}>
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Timezones</h2>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Health data takes the timezone of your latest check-in at or before it (or the offset the watch recorded, when they
        disagree). This fallback is used before your first check-in.
      </p>
      <div className="max-w-xs">
        <label className="block text-xs text-gray-500 mb-1" htmlFor="health-tz">Fallback timezone</label>
        <input id="health-tz" type="text" value={timezone} onChange={(e) => setTimezone(e.target.value)} className="input" placeholder="e.g. America/Chicago" />
        {browserTimezone && browserTimezone !== timezone && (
          <button type="button" onClick={() => setTimezone(browserTimezone)} className="mt-1 text-xs text-primary-600 hover:underline">
            Use this device's timezone ({browserTimezone})
          </button>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={save} disabled={saving} className="btn-primary">
          {saving ? <Loader2 size={16} className="animate-spin" /> : 'Save'}
        </button>
        {message && <span className={`text-xs ${message.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>{message.text}</span>}
      </div>
    </div>
  );
}

/** Data › Connections › Health Connect (self-contained, no props). */
export function HealthConnection() {
  return (
    <>
      <ConnectionSection />
      <AppSetupSection />
    </>
  );
}

/** Settings > Health (self-contained, no props). */
export function HealthSettings() {
  return <TimezoneSection />;
}
