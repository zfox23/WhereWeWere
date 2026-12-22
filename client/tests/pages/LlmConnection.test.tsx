import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { llm, type LlmConfig, type LlmConfigsState } from '../../src/api/client';
import { LlmConnection } from '../../src/pages/data/LlmConnection';

const HOME: LlmConfig = {
  id: 'home', name: 'Home', provider: 'openai_compatible', api_url: 'http://llm.lan:8000/v1', api_key: null, model: 'qwen4',
  reasoning_level: 'medium', context_window: 262144, max_output_tokens: null, image_support: true, is_default: true,
};
const CLAUDE: LlmConfig = {
  ...HOME, id: 'claude', name: 'Claude', provider: 'anthropic', api_url: null, api_key: '••••1234', model: 'claude-opus-5-5',
  reasoning_level: null, image_support: false, is_default: false,
};
const state = (patch: Partial<LlmConfigsState> = {}): LlmConfigsState => ({
  configs: [HOME, CLAUDE],
  routes: {},
  features: [{ id: 'postcards', label: 'Postcards' }, { id: 'band_class', label: 'Band Class' }],
  providers: [
    { id: 'openai_compatible', label: 'OpenAI-compatible server', cloud: false, reasoning_levels: ['none', 'low', 'medium'], default_context_window: 262144, embeddings: true },
    { id: 'anthropic', label: 'Anthropic', cloud: true, reasoning_levels: ['low', 'medium', 'high'], default_context_window: 200000, embeddings: false },
  ],
  ...patch,
});

afterEach(cleanup);

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(llm, 'configs').mockResolvedValue(state());
});

it('routes a feature, changes the default, and says where a removed one\'s features go', async () => {
  const user = userEvent.setup();
  const setRoute = vi.spyOn(llm, 'setRoute').mockResolvedValue(state({ routes: { postcards: 'claude' } }));
  const setDefault = vi.spyOn(llm, 'setDefaultConfig').mockResolvedValue(state());
  const remove = vi.spyOn(llm, 'deleteConfig').mockResolvedValue(state({ configs: [HOME] }));
  render(<LlmConnection />);

  await user.selectOptions(await screen.findByLabelText('Postcards'), 'Claude');
  expect(setRoute).toHaveBeenCalledWith('postcards', 'claude');
  await waitFor(() => expect(screen.getByLabelText('Postcards')).toHaveValue('claude'));
  expect(screen.getByLabelText('Band Class')).toHaveDisplayValue('Default (Home)');

  await user.click(screen.getByRole('button', { name: 'Set default' }));
  expect(setDefault).toHaveBeenCalledWith('claude');
  await user.selectOptions(screen.getByLabelText('Postcards'), 'Claude');

  expect(screen.getByRole('button', { name: 'Remove Home' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Remove Claude' }));
  expect(await screen.findByText(/Postcards will go to Home/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Remove' }));
  expect(remove).toHaveBeenCalledWith('claude');
});

it('adds a cloud provider: warns, lists its models, and fills in what it knows', async () => {
  const user = userEvent.setup();
  const models = vi.spyOn(llm, 'models').mockResolvedValue({
    models: [{ id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', context_window: 1000000, max_output_tokens: 128000, image_support: true, reasoning_levels: ['low'] }],
  });
  const create = vi.spyOn(llm, 'createConfig').mockResolvedValue(state());
  render(<LlmConnection />);

  await user.click(await screen.findByRole('button', { name: /Add configuration/ }));
  await user.selectOptions(screen.getByLabelText('Provider'), 'Anthropic');
  const form = screen.getByLabelText('Provider').closest('form')!;
  expect(within(form).getByText(/send your data to Anthropic/)).toBeInTheDocument();
  expect(models).not.toHaveBeenCalled();
  await user.type(within(form).getByLabelText('API key'), 'sk-1');
  await user.tab();
  expect(models).toHaveBeenCalledWith({ config_id: undefined, provider: 'anthropic', api_url: null, api_key: 'sk-1' });
  await waitFor(() => expect(within(form).getByLabelText('Context window (tokens)')).toHaveValue(1000000));
  await user.click(within(form).getByRole('button', { name: 'Save' }));
  expect(create).toHaveBeenCalledWith({
    provider: 'anthropic', name: '', api_url: null, api_key: 'sk-1', model: 'claude-haiku-5-5', reasoning_level: null,
    context_window: 1000000, max_output_tokens: 128000, image_support: false,
  });
});

it('edits one without its key, and says when its models can\'t be loaded', async () => {
  const user = userEvent.setup();
  vi.spyOn(llm, 'models').mockRejectedValue(new Error('invalid x-api-key'));
  const update = vi.spyOn(llm, 'updateConfig').mockResolvedValue(state());
  render(<LlmConnection />);
  await user.click(await screen.findByRole('button', { name: 'Edit Claude' }));
  expect(await screen.findByText(/invalid x-api-key/)).toBeInTheDocument();
  expect(screen.getByLabelText('API key')).toHaveValue('Saved, ends in 1234');
  await user.selectOptions(screen.getByLabelText('Reasoning'), 'high');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(update).toHaveBeenCalledWith('claude', expect.objectContaining({ api_key: '••••1234', reasoning_level: 'high', model: 'claude-opus-5-5' }));
});
