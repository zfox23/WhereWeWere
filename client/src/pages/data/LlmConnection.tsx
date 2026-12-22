/**
 * Data › Connections › LLM: the LLMs the user has set up (their own servers,
 * Anthropic, Google, OpenAI), which one is the default, and which features go
 * to another one instead.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, Check, Cloud, Loader2, Pencil, Plus, RefreshCw, Server, Sparkles, Trash2 } from 'lucide-react';
import { isMaskedSecret } from 'wwp-shared';
import {
  llm,
  type LlmConfig,
  type LlmConfigInput,
  type LlmConfigsState,
  type LlmModelInfo,
  type LlmProviderInfo,
} from '../../api/client';
import { SecretInput } from '../../components/SecretInput';

const CARD =
  'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4';
const HINT = 'mt-0.5 text-[11px] text-gray-500 dark:text-gray-400';

/** The model list's last choice. */
const TYPE_A_NAME = '__type__';

const KEY_PAGES: Partial<Record<LlmProviderInfo['id'], string>> = {
  anthropic: 'https://platform.claude.com/settings/keys',
  google: 'https://aistudio.google.com/api-keys',
  openai: 'https://platform.openai.com/api-keys',
};

const messageOf = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-1.5 text-xs text-red-600 dark:text-red-400">
      <AlertCircle size={14} className="mt-px shrink-0" />
      {children}
    </p>
  );
}

function Labelled({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs text-gray-500 dark:text-gray-400">{label}</label>
      {children}
      {hint && <p className={HINT}>{hint}</p>}
    </div>
  );
}

interface FormState {
  provider: LlmProviderInfo['id'];
  name: string;
  api_url: string;
  api_key: string;
  model: string;
  reasoning_level: string;
  context_window: string;
  max_output_tokens: string;
  image_support: boolean;
}

function formOf(config: LlmConfig | null, provider: LlmProviderInfo): FormState {
  if (!config) {
    return {
      provider: provider.id,
      name: '',
      api_url: '',
      api_key: '',
      model: '',
      reasoning_level: provider.cloud ? '' : 'medium',
      context_window: String(provider.default_context_window),
      max_output_tokens: '',
      image_support: false,
    };
  }
  return {
    provider: config.provider,
    name: config.name,
    api_url: config.api_url ?? '',
    api_key: config.api_key ?? '',
    model: config.model,
    reasoning_level: config.reasoning_level ?? '',
    context_window: String(config.context_window),
    max_output_tokens: config.max_output_tokens ? String(config.max_output_tokens) : '',
    image_support: config.image_support,
  };
}

function ConfigForm({ config, providers, onSaved, onCancel }: {
  config: LlmConfig | null;
  providers: LlmProviderInfo[];
  onSaved: (state: LlmConfigsState) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<FormState>(() => formOf(config, providers.find((p) => p.id === config?.provider) ?? providers[0]));
  const [models, setModels] = useState<LlmModelInfo[] | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The address and key the list was last asked for with. */
  const askedFor = useRef('');

  const provider = providers.find((p) => p.id === form.provider) ?? providers[0];
  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));
  const uid = config?.id ?? 'new';
  const canLoad = provider.cloud ? form.api_key !== '' : form.api_url.trim() !== '';

  /** What's known about a model fills in the rest of the form. */
  const pickModel = (id: string, list: LlmModelInfo[] | null) => {
    const info = list?.find((m) => m.id === id);
    setForm((f) => ({
      ...f,
      model: id,
      ...(info
        ? {
            context_window: info.context_window ? String(info.context_window) : f.context_window,
            max_output_tokens: info.max_output_tokens ? String(info.max_output_tokens) : '',
            reasoning_level: info.reasoning_levels && !info.reasoning_levels.includes(f.reasoning_level) ? '' : f.reasoning_level,
            // Photos leaving the network stay the user's choice.
            image_support: info.image_support === false ? false : f.image_support || (!provider.cloud && info.image_support === true),
          }
        : {}),
    }));
  };

  const loadModels = async (force: boolean) => {
    const key = JSON.stringify([form.provider, form.api_url.trim(), form.api_key]);
    if (!canLoad || (!force && askedFor.current === key)) return;
    askedFor.current = key;
    setLoadingModels(true);
    setModelsError(null);
    try {
      const { models: list } = await llm.models({
        config_id: config?.id,
        provider: form.provider,
        api_url: provider.cloud ? null : form.api_url.trim(),
        api_key: form.api_key,
      });
      if (askedFor.current !== key) return;
      setModels(list);
      if (!form.model && list.length === 1) pickModel(list[0].id, list);
    } catch (err) {
      if (askedFor.current !== key) return;
      setModels(null);
      setModelsError(messageOf(err, 'Could not load the models.'));
    } finally {
      if (askedFor.current === key) setLoadingModels(false);
    }
  };

  useEffect(() => {
    if (config) void loadModels(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeProvider = (id: string) => {
    const next = providers.find((p) => p.id === id);
    if (!next) return;
    askedFor.current = '';
    setModels(null);
    setModelsError(null);
    setLoadingModels(false);
    setTyping(false);
    // Nothing of one service applies to another, its key least of all.
    setForm((f) => ({ ...formOf(null, next), name: f.name }));
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const input: LlmConfigInput = {
      provider: form.provider,
      name: form.name.trim(),
      api_url: provider.cloud ? null : form.api_url.trim(),
      api_key: form.api_key,
      model: form.model.trim(),
      reasoning_level: form.reasoning_level || null,
      context_window: form.context_window ? Number(form.context_window) : null,
      max_output_tokens: form.max_output_tokens ? Number(form.max_output_tokens) : null,
      image_support: form.image_support,
    };
    try {
      onSaved(await (config ? llm.updateConfig(config.id, input) : llm.createConfig(input)));
    } catch (err) {
      setError(messageOf(err, 'Could not save it.'));
      setSaving(false);
    }
  };

  const chosen = models?.find((m) => m.id === form.model);
  const listed = Boolean(models?.length) && !typing && (form.model === '' || Boolean(chosen));
  const levels = chosen?.reasoning_levels ?? provider.reasoning_levels;
  const noImages = chosen?.image_support === false;

  return (
    <form
      className="space-y-3 rounded-xl border border-gray-200 bg-white/70 p-4 dark:border-gray-700 dark:bg-gray-900/40"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Labelled id={`llm-provider-${uid}`} label="Provider">
        <select id={`llm-provider-${uid}`} value={form.provider} onChange={(e) => changeProvider(e.target.value)} className="input">
          {providers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </Labelled>

      {provider.cloud && (
        <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-900/20 dark:text-amber-200">
          <Cloud size={14} className="mt-px shrink-0" />
          <span>
            Features that use this send your data to {provider.label}: notes, moods, places, health and whatever else they draw on.
            Photos are only sent with image support on.
          </span>
        </p>
      )}

      {/* The list loads once the address and key are in. */}
      <div className="space-y-3" onBlur={() => void loadModels(false)}>
        {!provider.cloud && (
          <Labelled id={`llm-url-${uid}`} label="API URL" hint="Usually ends in /v1.">
            <input
              id={`llm-url-${uid}`}
              type="url"
              value={form.api_url}
              onChange={(e) => set({ api_url: e.target.value })}
              className="input"
              placeholder="http://llm-machine.lan:8000/v1"
              required
            />
          </Labelled>
        )}
        <Labelled
          id={`llm-key-${uid}`}
          label={provider.cloud ? 'API key' : 'API key (if the server needs one)'}
          hint={
            KEY_PAGES[form.provider] ? (
              <>
                Get a key at{' '}
                <a href={KEY_PAGES[form.provider]} target="_blank" rel="noreferrer" className="underline">
                  {new URL(KEY_PAGES[form.provider]!).host}
                </a>
                .
              </>
            ) : isMaskedSecret(form.api_key) ? 'The saved key is forgotten if you point this at another server.' : undefined
          }
        >
          <SecretInput id={`llm-key-${uid}`} value={form.api_key} onChange={(v) => set({ api_key: v })} />
        </Labelled>
      </div>

      <div>
        <label htmlFor={`llm-model-${uid}`} className="mb-1 block text-xs text-gray-500 dark:text-gray-400">Model</label>
        <div className="flex items-center gap-2">
          {listed ? (
            <select
              id={`llm-model-${uid}`}
              value={form.model}
              onChange={(e) => (e.target.value === TYPE_A_NAME ? setTyping(true) : pickModel(e.target.value, models))}
              className="input min-w-0 flex-1"
            >
              <option value="" disabled>Choose a model</option>
              {models!.map((m) => (
                <option key={m.id} value={m.id}>{m.name === m.id ? m.id : `${m.name} (${m.id})`}</option>
              ))}
              <option value={TYPE_A_NAME}>Type a name…</option>
            </select>
          ) : (
            <input
              id={`llm-model-${uid}`}
              type="text"
              value={form.model}
              onChange={(e) => set({ model: e.target.value })}
              className="input min-w-0 flex-1"
              placeholder={provider.cloud ? 'Model ID' : 'qwen4'}
              autoComplete="off"
              spellCheck={false}
            />
          )}
          {typing && models?.length ? (
            <button type="button" onClick={() => { setTyping(false); if (!chosen) set({ model: '' }); }} className="btn-secondary shrink-0 text-xs">
              Show list
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void loadModels(true)}
              disabled={!canLoad || loadingModels}
              className="btn-secondary shrink-0 text-xs"
              title="Check the connection and load its models"
            >
              {loadingModels ? <Loader2 size={13} className="mr-1 animate-spin" /> : <RefreshCw size={13} className="mr-1" />}
              Load models
            </button>
          )}
        </div>
        {modelsError ? (
          <div className="mt-1"><ErrorText>Couldn’t load its models: {modelsError}</ErrorText></div>
        ) : models && !loadingModels ? (
          <p role="status" className={`${HINT} flex items-center gap-1`}>
            <Check size={12} className="text-green-600" />
            Connected: {models.length} model{models.length === 1 ? '' : 's'}
          </p>
        ) : null}
      </div>

      <Labelled id={`llm-name-${uid}`} label="Name">
        <input
          id={`llm-name-${uid}`}
          type="text"
          value={form.name}
          onChange={(e) => set({ name: e.target.value })}
          className="input"
          placeholder={form.model || 'What to call it'}
          maxLength={100}
        />
      </Labelled>

      <div className="grid gap-3 sm:grid-cols-3">
        <Labelled
          id={`llm-reasoning-${uid}`}
          label="Reasoning"
          hint={form.provider === 'openai_compatible' ? '“none” turns Qwen’s thinking off.' : undefined}
        >
          <select id={`llm-reasoning-${uid}`} value={form.reasoning_level} onChange={(e) => set({ reasoning_level: e.target.value })} className="input">
            <option value="">Model’s default</option>
            {[...new Set([...levels, ...(form.reasoning_level ? [form.reasoning_level] : [])])].map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </Labelled>
        <Labelled
          id={`llm-context-${uid}`}
          label="Context window (tokens)"
          hint={form.provider === 'openai_compatible' ? 'Match the server’s (start.sh CTX).' : form.provider === 'openai' ? 'OpenAI doesn’t report it: see the model’s page.' : undefined}
        >
          <input
            id={`llm-context-${uid}`}
            type="number"
            min={1}
            value={form.context_window}
            onChange={(e) => set({ context_window: e.target.value })}
            className="input"
            placeholder={String(provider.default_context_window)}
          />
        </Labelled>
        <Labelled id={`llm-output-${uid}`} label="Longest reply (tokens)" hint="Optional: the model’s own limit.">
          <input
            id={`llm-output-${uid}`}
            type="number"
            min={1}
            value={form.max_output_tokens}
            onChange={(e) => set({ max_output_tokens: e.target.value })}
            className="input"
          />
        </Labelled>
      </div>

      <label className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-300">
        <input
          type="checkbox"
          checked={form.image_support && !noImages}
          disabled={noImages}
          onChange={(e) => set({ image_support: e.target.checked })}
          className="mt-0.5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
        />
        <span>
          Image support: send Immich photos too, where a feature uses them
          {noImages ? ' (this model doesn’t take images)' : provider.cloud ? '' : ' (needs a server started with vision)'}
        </span>
      </label>

      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving || !form.model.trim()} className="btn-primary">
          {saving && <Loader2 size={16} className="mr-2 animate-spin" />}
          Save
        </button>
        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
      </div>
    </form>
  );
}

function Badge({ tone, children }: { tone: 'primary' | 'amber' | 'red'; children: ReactNode }) {
  const tones = {
    primary: 'bg-primary-100 text-primary-800 dark:bg-primary-900/40 dark:text-primary-200',
    amber: 'bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200',
    red: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-200',
  };
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>{children}</span>;
}

export function LlmConnection() {
  const [state, setState] = useState<LlmConfigsState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** A configuration's id, or 'new'. */
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    llm.configs().then(setState).catch((err) => setLoadError(messageOf(err, 'unknown error')));
  }, []);

  const run = async (action: () => Promise<LlmConfigsState>) => {
    setBusy(true);
    setError(null);
    try {
      setState(await action());
      setConfirming(null);
    } catch (err) {
      setError(messageOf(err, 'That didn’t work.'));
    } finally {
      setBusy(false);
    }
  };

  const saved = (next: LlmConfigsState) => {
    setState(next);
    setEditing(null);
    setError(null);
  };

  const defaultConfig = state?.configs.find((c) => c.is_default);

  return (
    <div className={CARD}>
      <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900 dark:text-gray-100">
        <Sparkles size={20} className="text-purple-500" />
        LLM
      </h2>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        The language models that write your summaries, postcards, forecasts and Data Toys. Add your own server (llama.cpp, vLLM) or
        a cloud provider. The default writes everything you don’t send to another one below.
      </p>

      {!state ? (
        loadError
          ? <p className="text-sm text-red-600">Could not load your LLM setup ({loadError}). Reload the page to edit it.</p>
          : <Loader2 className="animate-spin text-primary-600" size={24} />
      ) : (
        <>
          <ul className="space-y-2">
            {state.configs.map((config) => {
              const provider = state.providers.find((p) => p.id === config.provider);
              if (editing === config.id) {
                return (
                  <li key={config.id}>
                    <ConfigForm config={config} providers={state.providers} onSaved={saved} onCancel={() => setEditing(null)} />
                  </li>
                );
              }
              const onlyOne = state.configs.length === 1;
              const routed = state.features.filter((f) => state.routes[f.id] === config.id).map((f) => f.label);
              return (
                <li key={config.id} className="space-y-2 rounded-xl border border-gray-200 p-3 dark:border-gray-700">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <div className="min-w-0 flex-1 basis-48">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {provider?.cloud ? <Cloud size={15} className="text-amber-600" /> : <Server size={15} className="text-emerald-600" />}
                        <span className="break-words text-sm font-medium text-gray-900 dark:text-gray-100">{config.name}</span>
                        {config.is_default && <Badge tone="primary">Default</Badge>}
                        {provider?.cloud && <Badge tone="amber">Data leaves your network</Badge>}
                        {provider?.cloud && !config.api_key && <Badge tone="red">Needs its API key</Badge>}
                      </div>
                      <p className="mt-0.5 break-words text-xs text-gray-500 dark:text-gray-400">
                        {provider?.label ?? config.provider} · {config.model}
                        {config.api_url ? ` · ${config.api_url}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {!config.is_default && (
                        <button type="button" disabled={busy} onClick={() => void run(() => llm.setDefaultConfig(config.id))} className="btn-secondary text-xs">
                          Set default
                        </button>
                      )}
                      <button type="button" onClick={() => { setEditing(config.id); setConfirming(null); }} aria-label={`Edit ${config.name}`} className="btn-secondary px-2">
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirming(config.id)}
                        disabled={config.is_default && !onlyOne}
                        title={config.is_default && !onlyOne ? 'Set another one as the default first' : undefined}
                        aria-label={`Remove ${config.name}`}
                        className="btn-secondary px-2 disabled:opacity-40"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  {confirming === config.id && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800 dark:bg-red-900/20 dark:text-red-300">
                      <span className="flex-1 basis-48">
                        Remove {config.name}{config.api_key ? ' and its API key' : ''}?
                        {routed.length > 0 && defaultConfig && ` ${routed.join(', ')} will go to ${defaultConfig.name}.`}
                      </span>
                      <button type="button" disabled={busy} onClick={() => void run(() => llm.deleteConfig(config.id))} className="rounded-md bg-red-600 px-2.5 py-1 font-medium text-white hover:bg-red-700">
                        Remove
                      </button>
                      <button type="button" onClick={() => setConfirming(null)} className="rounded-md px-2.5 py-1 hover:bg-red-100 dark:hover:bg-red-900/40">
                        Keep
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {editing === 'new' ? (
            <ConfigForm config={null} providers={state.providers} onSaved={saved} onCancel={() => setEditing(null)} />
          ) : (
            <button type="button" onClick={() => setEditing('new')} className="btn-secondary">
              <Plus size={16} className="mr-1.5" />
              Add configuration
            </button>
          )}

          {error && <ErrorText>{error}</ErrorText>}

          {defaultConfig && (
            <section className="space-y-2 border-t border-gray-200 pt-4 dark:border-gray-700">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Who writes what</h3>
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {state.features.map((feature) => (
                  <div key={feature.id} className="flex items-center justify-between gap-3 py-1.5">
                    <label htmlFor={`llm-route-${feature.id}`} className="text-sm text-gray-700 dark:text-gray-200">{feature.label}</label>
                    <select
                      id={`llm-route-${feature.id}`}
                      value={state.routes[feature.id] ?? ''}
                      disabled={busy}
                      onChange={(e) => void run(() => llm.setRoute(feature.id, e.target.value || null))}
                      className="input w-1/2 max-w-64"
                    >
                      <option value="">Default ({defaultConfig.name})</option>
                      {state.configs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
