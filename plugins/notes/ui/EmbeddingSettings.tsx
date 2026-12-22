/**
 * Data › Connections › Note embeddings: the OpenAI-compatible embedding
 * endpoint the notes similarity analysis uses (stored in this plugin's
 * settings): the server of an LLM configuration (Data › LLM), or its own.
 */

import { useEffect, useState } from 'react';
import { AlertCircle, Check, Waypoints } from 'lucide-react';
import { plugins } from '../../../client/src/plugins/api';
import { llm, type LlmConfigsState } from '../../../client/src/api/client';
import { SecretInput, savedSecret } from '../../../client/src/components/SecretInput';

const MODEL_EXAMPLES: Record<string, string> = { google: 'gemini-embedding-001', openai: 'text-embedding-3-small' };

export function EmbeddingSettings() {
  /** An LLM configuration's id; '' = the address and key below. */
  const [configId, setConfigId] = useState('');
  const [llms, setLlms] = useState<LlmConfigsState | null>(null);
  const [url, setUrl] = useState('');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  // Saving before the stored values arrive would overwrite them with blanks.
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    llm.configs().then(setLlms).catch(() => setLlms(null));
    plugins.settings
      .get('notes')
      .then((s) => {
        setConfigId(typeof s.embedding_llm_config_id === 'string' ? s.embedding_llm_config_id : '');
        setUrl(typeof s.embedding_api_url === 'string' ? s.embedding_api_url : '');
        setModel(typeof s.embedding_model === 'string' ? s.embedding_model : '');
        setApiKey(typeof s.embedding_api_key === 'string' ? s.embedding_api_key : '');
        setLoaded(true);
      })
      .catch((err) => setMsg({ type: 'error', text: `Could not load the embedding settings (${err instanceof Error ? err.message : 'unknown error'}).` }));
  }, []);

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const saved = await plugins.settings.set('notes', {
        embedding_llm_config_id: configId || null,
        embedding_api_url: configId ? null : url.trim().replace(/\/+$/, '') || null,
        embedding_model: model.trim() || null,
        embedding_api_key: apiKey.trim() || null,
      });
      setApiKey(savedSecret(saved, 'embedding_api_key', apiKey));
      setMsg({ type: 'success', text: model.trim() ? 'Saved. Run the analysis from Profile > Notes.' : 'Saved. Add a model name to enable note similarity.' });
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save.' });
    } finally {
      setSaving(false);
    }
  };

  const chosen = llms?.configs.find((c) => c.id === configId);
  const gone = configId !== '' && llms !== null && !chosen;

  const inputClass = 'w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm';

  return (
    <div className="space-y-3 pt-4 border-t border-gray-200 dark:border-gray-700">
      <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
        <Waypoints size={16} className="text-violet-500" /> Note similarity (embeddings)
      </h3>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        An OpenAI-compatible <code>/embeddings</code> endpoint, e.g. vLLM serving an embedding model such as
        {' '}<code>BAAI/bge-m3</code> or <code>nomic-ai/nomic-embed-text-v1.5</code>. Your notes&rsquo; text is sent there. Which LLM is your default doesn&rsquo;t
        change this.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="embed-server" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Server</label>
          <select
            id="embed-server"
            value={gone ? 'gone' : configId}
            onChange={(e) => {
              setConfigId(e.target.value);
              // A key belongs to the server it was entered for.
              setApiKey('');
            }}
            className={inputClass}
          >
            {gone && <option value="gone" disabled>Removed from Data › LLM: choose another</option>}
            {configId && !llms && <option value={configId}>An LLM configuration</option>}
            <option value="">Its own address</option>
            {llms?.configs.map((c) => {
              const provider = llms.providers.find((p) => p.id === c.provider);
              return (
                <option key={c.id} value={c.id} disabled={!provider?.embeddings}>
                  {c.name}{provider?.embeddings ? '' : ` (${provider?.label ?? 'it'} has no embeddings)`}
                </option>
              );
            })}
          </select>
        </div>
        {!configId && <div>
          <label htmlFor="embed-url" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Embedding API URL</label>
          <input id="embed-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://vllm-embed:8001/v1" className={inputClass} />
        </div>}
        <div>
          <label htmlFor="embed-model" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Embedding model</label>
          <input id="embed-model" type="text" value={model} onChange={(e) => setModel(e.target.value)} placeholder={(chosen && MODEL_EXAMPLES[chosen.provider]) || 'BAAI/bge-m3'} className={inputClass} />
        </div>
        {!configId && <div className="sm:col-span-2">
          <label htmlFor="embed-key" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">API key (optional)</label>
          <SecretInput id="embed-key" value={apiKey} onChange={setApiKey} className={inputClass} />
        </div>}
      </div>
      <button
        type="button"
        onClick={save}
        disabled={!loaded || saving}
        className="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 disabled:opacity-50"
      >
        {saving ? 'Saving...' : 'Save embedding settings'}
      </button>
      {msg && (
        <div className={`flex items-center gap-2 text-sm ${msg.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>
          {msg.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />}
          {msg.text}
        </div>
      )}
    </div>
  );
}
