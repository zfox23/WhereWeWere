/**
 * Media's connections under Data › Connections: the Plex webhook, and the
 * TMDB, IGDB and Hardcover API keys used to search for media when checking
 * in. All values live in this plugin's settings store (`plugin_settings`,
 * plugin_id = 'media'); each connection saves only its own keys.
 */

import { useState, useEffect, type ReactNode } from 'react';
import { Check, Copy, Tv, Film, Gamepad2, BookOpen } from 'lucide-react';
import type { ConnectionStatus } from 'wwp-shared';
import { plugins } from '../../../client/src/plugins/api';
import { SecretInput } from '../../../client/src/components/SecretInput';
import { plexWebhook } from './api';
import { copyText } from '../../../client/src/utils/clipboard';

interface MediaPluginSettings {
  plex_usernames?: string | null;
  tmdb_api_key?: string | null;
  hardcover_api_key?: string | null;
  igdb_client_id?: string | null;
  igdb_client_secret?: string | null;
}

type Msg = { type: 'success' | 'error'; text: string } | null;

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4';

/** Loads the media plugin settings once, and saves a patch of them. */
function useMediaSettings(onLoad: (s: MediaPluginSettings) => void) {
  // Saving before the current values arrive would overwrite stored API keys with blanks.
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  useEffect(() => {
    plugins.settings
      .get('media')
      .then((s) => {
        onLoad(s as unknown as MediaPluginSettings);
        setLoaded(true);
      })
      .catch((err) => {
        setMsg({
          type: 'error',
          text: `Could not load media settings (${err instanceof Error ? err.message : 'unknown error'}). Reload to edit them.`,
        });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (patch: MediaPluginSettings) => {
    setSaving(true);
    setMsg(null);
    try {
      const saved = await plugins.settings.set('media', patch as Record<string, unknown>);
      // Keys come back masked.
      onLoad({ ...patch, ...(saved as MediaPluginSettings | undefined) });
      setMsg({ type: 'success', text: 'Saved.' });
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save.' });
    } finally {
      setSaving(false);
    }
  };

  return { loaded, saving, msg, save };
}

function Card({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className={CARD}>
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
        {icon}
        {title}
      </h2>
      {children}
    </div>
  );
}

function SaveRow({ msg, saving, loaded, onSave }: { msg: Msg; saving: boolean; loaded: boolean; onSave: () => void }) {
  return (
    <>
      {msg && (
        <div className={`flex items-center gap-2 text-sm ${msg.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>
          {msg.type === 'success' ? <Check size={16} /> : null}
          {msg.text}
        </div>
      )}
      <button type="button" onClick={onSave} disabled={saving || !loaded} className="btn-primary">
        {saving ? 'Saving…' : 'Save'}
      </button>
    </>
  );
}

export function PlexConnection() {
  const [plexUsernames, setPlexUsernames] = useState('');
  const { loaded, saving, msg, save } = useMediaSettings((s) => setPlexUsernames(s.plex_usernames ?? ''));
  const [plexEventCount, setPlexEventCount] = useState<number | null>(null);
  const [plexCopied, setPlexCopied] = useState(false);
  // The URL carries this user's secret webhook token, so it is only shown once the token loads.
  const [webhookToken, setWebhookToken] = useState<string | null>(null);
  const [webhookTokenError, setWebhookTokenError] = useState(false);
  const plexWebhookUrl = webhookToken
    ? `${window.location.origin}/api/v1/webhook/plex/${webhookToken}`
    : null;

  useEffect(() => {
    plexWebhook.token()
      .then((data) => setWebhookToken(data.token))
      .catch(() => setWebhookTokenError(true));
    plexWebhook.stats()
      .then((data) => setPlexEventCount(data.count))
      .catch(() => setPlexEventCount(null));
  }, []);

  const handlePlexCopy = () => {
    if (!plexWebhookUrl) return;
    copyText(plexWebhookUrl).then((ok) => {
      if (!ok) return;
      setPlexCopied(true);
      setTimeout(() => setPlexCopied(false), 2000);
    });
  };

  return (
    <Card icon={<Tv size={20} className="text-purple-600 dark:text-purple-400" />} title="Plex">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Automatically track movies and TV shows you watch on your Plex server via{' '}
        <a href="https://support.plex.tv/articles/115002267687-webhooks/" target="_blank" rel="noreferrer" className="underline hover:text-gray-700 dark:hover:text-gray-200">Plex Webhooks</a>
        {' '}(a Plex Pass feature).
      </p>
      <div className="space-y-3">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Track only these Plex users</label>
          <input
            type="text"
            value={plexUsernames}
            onChange={(e) => setPlexUsernames(e.target.value)}
            className="input"
            placeholder="e.g. zach, steve"
          />
          <p className="text-[11px] text-gray-400 mt-1">
            Comma-separated Plex usernames. Leave empty to track media watched by anyone.
          </p>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">
            Webhook URL — add this under{' '}
            <a href="https://app.plex.tv/desktop/#!/settings/webhooks" target="_blank" rel="noreferrer" className="underline hover:text-gray-700 dark:hover:text-gray-200">Plex Webhooks Settings</a>
          </label>
          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 truncate rounded-lg bg-gray-100 dark:bg-gray-800 px-3 py-2 text-xs font-mono text-gray-800 dark:text-gray-200">
              {plexWebhookUrl ?? (webhookTokenError ? 'Could not load your webhook URL' : 'Loading…')}
            </code>
            <button
              type="button"
              onClick={handlePlexCopy}
              disabled={!plexWebhookUrl}
              title={plexCopied ? 'Copied!' : 'Copy URL'}
              className="shrink-0 flex items-center gap-1 rounded-lg bg-gray-100 dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
            >
              {plexCopied ? <Check size={13} className="text-green-500" /> : <Copy size={13} />}
              {plexCopied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            This URL is private to your account: anyone who has it can add media to your history.
            Regenerating your webhook token in Account settings changes it, and Plex must then be given the new URL.
          </p>
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            {plexEventCount === null
              ? 'Loading webhook stats…'
              : `${plexEventCount} Webhook Event${plexEventCount === 1 ? '' : 's'} Received`}
          </p>
        </div>
      </div>
      {/* Send the raw string for plex_usernames: an empty string clears the filter server-side. */}
      <SaveRow msg={msg} saving={saving} loaded={loaded} onSave={() => save({ plex_usernames: plexUsernames })} />
    </Card>
  );
}

const MEDIA_DB_INTRO = 'Used to search for media when you create a media check-in.';

export function TmdbConnection() {
  const [key, setKey] = useState('');
  const { loaded, saving, msg, save } = useMediaSettings((s) => setKey(s.tmdb_api_key ?? ''));
  return (
    <Card icon={<Film size={20} className="text-red-500" />} title="TMDB">
      <p className="text-xs text-gray-500 dark:text-gray-400">The Movie Database: movies & TV shows. {MEDIA_DB_INTRO}</p>
      <div>
        <SecretInput value={key} onChange={setKey} placeholder="TMDB API key" label="TMDB API key" />
        <p className="text-[11px] text-gray-400 mt-1">
          Get a key at <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer" className="underline hover:text-gray-600">themoviedb.org</a>
        </p>
      </div>
      <SaveRow msg={msg} saving={saving} loaded={loaded} onSave={() => save({ tmdb_api_key: key || null })} />
    </Card>
  );
}

export function IgdbConnection() {
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const { loaded, saving, msg, save } = useMediaSettings((s) => {
    setClientId(s.igdb_client_id ?? '');
    setClientSecret(s.igdb_client_secret ?? '');
  });
  return (
    <Card icon={<Gamepad2 size={20} className="text-indigo-500" />} title="IGDB">
      <p className="text-xs text-gray-500 dark:text-gray-400">The Internet Game Database: video games. {MEDIA_DB_INTRO}</p>
      <div>
        <div className="grid gap-2 sm:grid-cols-2">
          <input type="text" value={clientId} onChange={(e) => setClientId(e.target.value)} className="input" placeholder="Twitch Client ID" aria-label="Twitch Client ID" />
          <SecretInput value={clientSecret} onChange={setClientSecret} placeholder="Twitch Client Secret" label="Twitch Client Secret" />
        </div>
        <p className="text-[11px] text-gray-400 mt-1">
          Create a free application at{' '}
          <a href="https://dev.twitch.tv/console/apps" target="_blank" rel="noreferrer" className="underline hover:text-gray-600">dev.twitch.tv/console</a>{' '}
          and use its Client ID / Client Secret (no redirect URL needed).
        </p>
      </div>
      <SaveRow
        msg={msg}
        saving={saving}
        loaded={loaded}
        onSave={() => save({ igdb_client_id: clientId || null, igdb_client_secret: clientSecret || null })}
      />
    </Card>
  );
}

export function HardcoverConnection() {
  const [key, setKey] = useState('');
  const { loaded, saving, msg, save } = useMediaSettings((s) => setKey(s.hardcover_api_key ?? ''));
  return (
    <Card icon={<BookOpen size={20} className="text-amber-600" />} title="Hardcover">
      <p className="text-xs text-gray-500 dark:text-gray-400">Books. {MEDIA_DB_INTRO}</p>
      <div>
        <SecretInput value={key} onChange={setKey} placeholder="Hardcover API key" label="Hardcover API key" />
        <p className="text-[11px] text-gray-400 mt-1">
          Get a key at <a href="https://hardcover.app/settings/api" target="_blank" rel="noreferrer" className="underline hover:text-gray-600">hardcover.app</a>
        </p>
      </div>
      <SaveRow msg={msg} saving={saving} loaded={loaded} onSave={() => save({ hardcover_api_key: key || null })} />
    </Card>
  );
}

// Statuses asked for together share one settings request.
let settingsRequest: Promise<MediaPluginSettings> | null = null;
function cachedMediaSettings(): Promise<MediaPluginSettings> {
  if (!settingsRequest) {
    settingsRequest = plugins.settings.get('media') as Promise<MediaPluginSettings>;
    settingsRequest.finally(() => { settingsRequest = null; }).catch(() => {});
  }
  return settingsRequest;
}

/** 'connected' when every named key has a value. */
export async function mediaKeysStatus(...keys: (keyof MediaPluginSettings)[]): Promise<ConnectionStatus> {
  const s = await cachedMediaSettings();
  return keys.every((k) => typeof s[k] === 'string' && (s[k] as string).trim() !== '') ? 'connected' : 'off';
}
