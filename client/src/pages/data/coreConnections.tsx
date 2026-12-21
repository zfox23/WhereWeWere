/**
 * Connections that belong to the app rather than a check-in plugin:
 * Dawarich (location history), Immich (photos) and the LLM. Each saves only
 * its own fields of the user's settings (the endpoint takes partial updates).
 */

import { useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, Check, Image, Loader2, MapPinned, Sparkles } from 'lucide-react';
import type { ConnectionStatus, PluginConnection } from 'wwp-shared';
import { settings } from '../../api/client';
import type { UserSettings } from '../../types';

const CARD =
  'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4';

type Msg = { type: 'success' | 'error'; text: string } | null;

/** Loads the user's settings once, and saves a patch of them. */
function useUserSettings() {
  const [data, setData] = useState<UserSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  useEffect(() => {
    settings.get().then(setData).catch((err) => setError(err instanceof Error ? err.message : 'Failed to load settings'));
  }, []);

  const save = async (patch: Partial<UserSettings>) => {
    setSaving(true);
    setMsg(null);
    try {
      await settings.update(patch);
      setData((prev) => (prev ? { ...prev, ...patch } : prev));
      setMsg({ type: 'success', text: 'Saved.' });
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save.' });
    } finally {
      setSaving(false);
    }
  };

  return { data, error, saving, msg, save };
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

function SaveRow({ saving, msg, onSave }: { saving: boolean; msg: Msg; onSave: () => void }) {
  return (
    <>
      {msg && (
        <div className={`flex items-center gap-2 text-sm ${msg.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>
          {msg.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />}
          {msg.text}
        </div>
      )}
      <button type="button" onClick={onSave} disabled={saving} className="btn-primary">
        {saving ? <Loader2 size={16} className="animate-spin mr-2" /> : null}
        Save
      </button>
    </>
  );
}

function Loading({ error }: { error: string | null }) {
  return error
    ? <p className="text-sm text-red-600">Could not load your settings ({error}). Reload the page to edit them.</p>
    : <Loader2 className="animate-spin text-primary-600" size={24} />;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs text-gray-500 mb-1">{label}</span>
      {children}
    </label>
  );
}

function UrlAndKeyForm({ initialUrl, initialKey, urlPlaceholder, saving, msg, onSave, children }: {
  initialUrl: string;
  initialKey: string;
  urlPlaceholder: string;
  saving: boolean;
  msg: Msg;
  onSave: (url: string, key: string) => void;
  children?: ReactNode;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [key, setKey] = useState(initialKey);
  return (
    <>
      <div className="space-y-2">
        <Field label="URL">
          <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} className="input" placeholder={urlPlaceholder} />
        </Field>
        <Field label="API Key">
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} className="input" placeholder="Enter API key" />
        </Field>
        {children}
      </div>
      <SaveRow saving={saving} msg={msg} onSave={() => onSave(url, key)} />
    </>
  );
}

export function DawarichConnection() {
  const { data, error, saving, msg, save } = useUserSettings();
  return (
    <Card icon={<MapPinned size={20} className="text-emerald-600" />} title="Dawarich">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Your self-hosted Dawarich server, for location history.
      </p>
      {data ? (
        <UrlAndKeyForm
          initialUrl={data.dawarich_url || ''}
          initialKey={data.dawarich_api_key || ''}
          urlPlaceholder="https://dawarich.example.com"
          saving={saving}
          msg={msg}
          onSave={(url, key) => save({ dawarich_url: url || null, dawarich_api_key: key || null })}
        />
      ) : <Loading error={error} />}
    </Card>
  );
}

export function ImmichConnection() {
  const { data, error, saving, msg, save } = useUserSettings();
  return (
    <Card icon={<Image size={20} className="text-sky-500" />} title="Immich">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Your Immich photo library: photos around each check-in and day, postcards, wallpapers, and faces.
      </p>
      {data ? (
        <UrlAndKeyForm
          initialUrl={data.immich_url || ''}
          initialKey={data.immich_api_key || ''}
          urlPlaceholder="https://immich.example.com"
          saving={saving}
          msg={msg}
          onSave={(url, key) => save({ immich_url: url || null, immich_api_key: key || null })}
        >
          <ImmichPermissionsHelp />
        </UrlAndKeyForm>
      ) : <Loading error={error} />}
    </Card>
  );
}

function LlmForm({ data, saving, msg, onSave }: {
  data: UserSettings;
  saving: boolean;
  msg: Msg;
  onSave: (patch: Partial<UserSettings>) => void;
}) {
  const [apiUrl, setApiUrl] = useState(data.llm_api_url || '');
  const [model, setModel] = useState(data.llm_model || '');
  const [reasoning, setReasoning] = useState(data.llm_reasoning_level || 'medium');
  const [contextWindow, setContextWindow] = useState(data.llm_context_window ? String(data.llm_context_window) : '262144');
  const [imageSupport, setImageSupport] = useState(data.llm_image_support !== false);

  const submit = () => {
    const contextWindowNum = parseInt(contextWindow, 10);
    onSave({
      llm_api_url: apiUrl || null,
      llm_model: model || null,
      llm_reasoning_level: reasoning || null,
      llm_context_window: Number.isFinite(contextWindowNum) && contextWindowNum > 0 ? contextWindowNum : null,
      llm_image_support: imageSupport,
    });
  };

  return (
    <>
      <div className="space-y-2">
        <Field label="OpenAI-Compatible API URL">
          <input type="url" value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} className="input" placeholder="http://llm-machine.lan:8000/v1" />
        </Field>
        <Field label="Model Name">
          <input type="text" value={model} onChange={(e) => setModel(e.target.value)} className="input" placeholder="qwen4" />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Field label="Reasoning Level">
              <input type="text" value={reasoning} onChange={(e) => setReasoning(e.target.value)} className="input" placeholder="medium" />
            </Field>
            <p className="text-[11px] text-gray-400 mt-0.5">low / medium / high, or <code>none</code> to turn Qwen's thinking off</p>
          </div>
          <div>
            <Field label="Context Window (tokens)">
              <input
                type="number"
                value={contextWindow}
                onChange={(e) => setContextWindow(e.target.value)}
                className="input"
                min={1000}
                step={1000}
                placeholder="262144"
              />
            </Field>
            <p className="text-[11px] text-gray-400 mt-0.5">Match the server's context (start.sh CTX)</p>
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={imageSupport}
            onChange={(e) => setImageSupport(e.target.checked)}
            className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
          />
          Image support (send Immich photos from the selected period to the LLM; needs a vision-capable server; the LLM machine's start.sh has vision on unless it prints "Vision: OFF" or runs with VISION=0)
        </label>
      </div>
      <SaveRow saving={saving} msg={msg} onSave={submit} />
    </>
  );
}

export function LlmConnection() {
  const { data, error, saving, msg, save } = useUserSettings();
  return (
    <Card icon={<Sparkles size={20} className="text-purple-500" />} title="LLM">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Connect to an OpenAI-compatible LLM (e.g. llama.cpp's llama-server on your LLM machine) for life summaries, day narratives and forecasts.
        For the LLM machine's start.sh: URL <code>http://&lt;llm-machine&gt;:8000/v1</code>, model <code>qwen4</code>. See docs/llm.md.
      </p>
      {data ? <LlmForm data={data} saving={saving} msg={msg} onSave={save} /> : <Loading error={error} />}
    </Card>
  );
}

// API key permissions WhereWeWere needs, matched to the Immich endpoints the
// server calls (server/src/routes/immich.ts, server/src/routes/llm.ts).
const IMMICH_PERMISSIONS: { name: string; required: boolean; reason: string }[] = [
  {
    name: 'asset.read',
    required: true,
    reason:
      'Finds the photos taken around each check-in and on each day (metadata search), picks postcard images with smart search, and reads photo locations to tell when you were together with people you share with.',
  },
  {
    name: 'asset.view',
    required: true,
    reason:
      'Loads thumbnails and previews for photo strips, day summaries, the 3D timeline, wallpapers, and images sent to the LLM.',
  },
  {
    name: 'person.read',
    required: false,
    reason:
      'Shows a companion’s Immich face photo next to their name. Without it, names just show without a photo.',
  },
];

function ImmichPermissionsHelp() {
  return (
    <details className="group text-xs text-gray-600 dark:text-gray-400">
      <summary className="cursor-pointer select-none text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
        Help: which API key permissions to grant
      </summary>
      <div className="mt-2 space-y-2 pl-3 border-l-2 border-gray-100 dark:border-gray-800">
        <p>
          In Immich, go to <span className="font-medium">Account Settings → API Keys → New API Key</span> and grant these
          permissions. WhereWeWere only reads from your library; it never uploads, edits, or deletes anything.
        </p>
        <ul className="space-y-1.5">
          {IMMICH_PERMISSIONS.map((p) => (
            <li key={p.name}>
              <code className="font-mono text-gray-800 dark:text-gray-200">{p.name}</code>{' '}
              <span
                className={
                  p.required
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-gray-400 dark:text-gray-500'
                }
              >
                ({p.required ? 'required' : 'optional'})
              </span>
              <span className="block">{p.reason}</span>
            </li>
          ))}
        </ul>
        <p>
          Every other permission can stay off. Postcard image picking also needs Immich’s machine learning (Smart Search)
          to be enabled on the server; without it, postcards use a random sample of photos from the period instead.
        </p>
      </div>
    </details>
  );
}

// Statuses asked for together share one settings request.
let settingsRequest: Promise<UserSettings> | null = null;
function cachedSettings(): Promise<UserSettings> {
  if (!settingsRequest) {
    settingsRequest = settings.get();
    settingsRequest.finally(() => { settingsRequest = null; }).catch(() => {});
  }
  return settingsRequest;
}

const configured = (...values: (string | null | undefined)[]): ConnectionStatus =>
  values.every((v) => typeof v === 'string' && v.trim() !== '') ? 'connected' : 'off';

export const CORE_CONNECTIONS: PluginConnection[] = [
  {
    id: 'dawarich',
    title: 'Dawarich',
    icon: MapPinned,
    keywords: ['Location history', 'API key'],
    component: DawarichConnection,
    status: async () => { const s = await cachedSettings(); return configured(s.dawarich_url, s.dawarich_api_key); },
  },
  {
    id: 'immich',
    title: 'Immich',
    icon: Image,
    keywords: ['Photos', 'API key', 'Permissions'],
    component: ImmichConnection,
    status: async () => { const s = await cachedSettings(); return configured(s.immich_url, s.immich_api_key); },
  },
  {
    id: 'llm',
    title: 'LLM',
    icon: Sparkles,
    keywords: ['AI', 'Life Summary', 'Model', 'OpenAI', 'llama.cpp', 'Reasoning level', 'Context window', 'Image support'],
    component: LlmConnection,
    status: async () => { const s = await cachedSettings(); return configured(s.llm_api_url); },
  },
];
