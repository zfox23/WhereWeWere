import { useState, useEffect } from 'react';
import { Link2, Sparkles, Check, AlertCircle, Loader2 } from 'lucide-react';
import { settings } from '../../api/client';
import { allClientPlugins } from '../../plugins/registry';

interface IntegrationsTabProps {
  initialDawarichUrl: string;
  initialDawarichApiKey: string;
  initialImmichUrl: string;
  initialImmichApiKey: string;
  initialLlmApiUrl: string;
  initialLlmModel: string;
  initialLlmReasoningLevel: string;
  initialLlmContextWindow: string;
  initialLlmImageSupport: boolean;
  onSaved?: (patch: Record<string, unknown>) => void;
}

export function IntegrationsTab({
  initialDawarichUrl,
  initialDawarichApiKey,
  initialImmichUrl,
  initialImmichApiKey,
  initialLlmApiUrl,
  initialLlmModel,
  initialLlmReasoningLevel,
  initialLlmContextWindow,
  initialLlmImageSupport,
  onSaved,
}: IntegrationsTabProps) {
  const [dawarichUrl, setDawarichUrl] = useState(initialDawarichUrl);
  const [dawarichApiKey, setDawarichApiKey] = useState(initialDawarichApiKey);
  const [immichUrl, setImmichUrl] = useState(initialImmichUrl);
  const [immichApiKey, setImmichApiKey] = useState(initialImmichApiKey);
  const [llmApiUrl, setLlmApiUrl] = useState(initialLlmApiUrl);
  const [llmModel, setLlmModel] = useState(initialLlmModel);
  const [llmReasoningLevel, setLlmReasoningLevel] = useState(initialLlmReasoningLevel);
  const [llmContextWindow, setLlmContextWindow] = useState(initialLlmContextWindow);
  const [llmImageSupport, setLlmImageSupport] = useState(initialLlmImageSupport);
  const [integrationSaving, setIntegrationSaving] = useState(false);
  const [integrationMsg, setIntegrationMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const saveIntegrations = async () => {
    setIntegrationSaving(true);
    setIntegrationMsg(null);
    try {
      const contextWindowNum = parseInt(llmContextWindow, 10);
      const payload = {
        dawarich_url: dawarichUrl || null,
        dawarich_api_key: dawarichApiKey || null,
        immich_url: immichUrl || null,
        immich_api_key: immichApiKey || null,
        llm_api_url: llmApiUrl || null,
        llm_model: llmModel || null,
        llm_reasoning_level: llmReasoningLevel || null,
        llm_context_window: Number.isFinite(contextWindowNum) && contextWindowNum > 0 ? contextWindowNum : null,
        llm_image_support: llmImageSupport,
      };
      await settings.update(payload);
      onSaved?.(payload);
      setIntegrationMsg({ type: 'success', text: 'Integration settings saved.' });
    } catch (err) {
      setIntegrationMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save.' });
    } finally {
      setIntegrationSaving(false);
    }
  };

  return (
    <div className="bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
        <Link2 size={20} className="text-gray-600 dark:text-gray-400" />
        Integrations
      </h2>

      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Dawarich</h3>
          <div className="space-y-2">
            <div>
              <label className="block text-xs text-gray-500 mb-1">URL</label>
              <input
                type="url"
                value={dawarichUrl}
                onChange={(e) => setDawarichUrl(e.target.value)}
                className="input"
                placeholder="https://dawarich.example.com"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">API Key</label>
              <input
                type="password"
                value={dawarichApiKey}
                onChange={(e) => setDawarichApiKey(e.target.value)}
                className="input"
                placeholder="Enter API key"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-gray-100 dark:border-gray-800 pt-4">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Immich</h3>
          <div className="space-y-2">
            <div>
              <label className="block text-xs text-gray-500 mb-1">URL</label>
              <input
                type="url"
                value={immichUrl}
                onChange={(e) => setImmichUrl(e.target.value)}
                className="input"
                placeholder="https://immich.example.com"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">API Key</label>
              <input
                type="password"
                value={immichApiKey}
                onChange={(e) => setImmichApiKey(e.target.value)}
                className="input"
                placeholder="Enter API key"
              />
            </div>
            <ImmichPermissionsHelp />
          </div>
        </div>

        <div className="border-t border-gray-100 dark:border-gray-800 pt-4">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1.5">
            <Sparkles size={14} className="text-purple-500" />
            Life Summary (LLM)
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
            Connect to an OpenAI-compatible LLM (e.g. llama.cpp's llama-server on your LLM machine) for life summaries, day narratives and forecasts.
            For the LLM machine's start.sh: URL <code>http://&lt;llm-machine&gt;:8000/v1</code>, model <code>qwen4</code>. See docs/llm.md.
          </p>
          <div className="space-y-2">
            <div>
              <label className="block text-xs text-gray-500 mb-1">OpenAI-Compatible API URL</label>
              <input
                type="url"
                value={llmApiUrl}
                onChange={(e) => setLlmApiUrl(e.target.value)}
                className="input"
                placeholder="http://llm-machine.lan:8000/v1"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Model Name</label>
              <input
                type="text"
                value={llmModel}
                onChange={(e) => setLlmModel(e.target.value)}
                className="input"
                placeholder="qwen4"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Reasoning Level</label>
                <input
                  type="text"
                  value={llmReasoningLevel}
                  onChange={(e) => setLlmReasoningLevel(e.target.value)}
                  className="input"
                  placeholder="medium"
                />
                <p className="text-[11px] text-gray-400 mt-0.5">low / medium / high, or <code>none</code> to turn Qwen's thinking off</p>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Context Window (tokens)</label>
                <input
                  type="number"
                  value={llmContextWindow}
                  onChange={(e) => setLlmContextWindow(e.target.value)}
                  className="input"
                  min={1000}
                  step={1000}
                  placeholder="1048576"
                />
                <p className="text-[11px] text-gray-400 mt-0.5">Match the server's context (start.sh CTX)</p>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={llmImageSupport}
                onChange={(e) => setLlmImageSupport(e.target.checked)}
                className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
              />
              Image support (send Immich photos from the selected period to the LLM; needs a vision-capable server; the LLM machine's start.sh has vision on unless it prints "Vision: OFF" or runs with VISION=0)
            </label>
          </div>
        </div>

        {/* Integration sections contributed by check-in plugins. */}
        {allClientPlugins().map((plugin) => {
          const Section = plugin.client.integrationsSettings;
          return Section ? <Section key={plugin.id} /> : null;
        })}
      </div>

      {integrationMsg && (
        <div className={`flex items-center gap-2 text-sm ${integrationMsg.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>
          {integrationMsg.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />}
          {integrationMsg.text}
        </div>
      )}
      <button onClick={saveIntegrations} disabled={integrationSaving} className="btn-primary">
        {integrationSaving ? <Loader2 size={16} className="animate-spin mr-2" /> : null}
        Save Integrations
      </button>
    </div>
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
