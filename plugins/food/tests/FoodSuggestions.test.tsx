import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FoodSuggestions from '../ui/FoodSuggestions';
import { filterRecipes } from '../ui/RecipePicker';

const apiMocks = vi.hoisted(() => ({
  mealieStatus: vi.fn(),
  suggest: vi.fn(),
  suggestStatus: vi.fn(),
}));

vi.mock('../ui/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../ui/api')>()),
  food: {
    mealieStatus: apiMocks.mealieStatus,
    suggest: apiMocks.suggest,
    suggestStatus: apiMocks.suggestStatus,
  },
}));

const RESULT = {
  suggestions: [
    { meal_type: 'breakfast', kind: 'recipe', recipe_id: 'r2', recipe_slug: 'oats', title: 'Overnight Oats', reason: 'Easy.' },
    { meal_type: 'dinner', kind: 'recipe', recipe_id: 'r1', recipe_slug: 'soup', title: 'Black Bean Soup', reason: 'Warming.' },
  ],
  bonus: [
    { meal_type: 'dinner', kind: 'bonus', recipe_id: null, recipe_slug: null, title: 'Miso mushroom risotto', reason: 'Something new.' },
  ],
  library_size: 12,
};

function renderIt() {
  return render(<MemoryRouter><FoodSuggestions /></MemoryRouter>);
}

describe('FoodSuggestions', () => {
  beforeEach(() => {
    apiMocks.mealieStatus.mockResolvedValue({
      configured: true, reachable: true, base_url: 'https://mealie.mydomain.io', group_slug: 'home', create_recipe_url: 'x',
    });
    apiMocks.suggest.mockResolvedValue({ task_id: 't1' });
    apiMocks.suggestStatus.mockResolvedValue({ status: 'done', result: RESULT });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('describes each stop of the comfort-variety slider', () => {
    renderIt();
    const slider = screen.getByLabelText('Comfort or variety?');
    expect(screen.getByText(/Mix reliable favorites/)).toBeTruthy();
    fireEvent.change(slider, { target: { value: '0' } });
    expect(screen.getByText(/Repeats are welcome/).textContent).not.toMatch(/brand-new/);
    fireEvent.change(slider, { target: { value: '2' } });
    expect(screen.getByText(/Something different: rarely or never-made.*Plus 2 brand-new dishes per meal/)).toBeTruthy();
  });

  it('sends the chosen meals, count and variety, then lists results by meal with new dishes apart', async () => {
    const user = userEvent.setup();
    renderIt();

    await user.click(screen.getByRole('button', { name: 'All' }));
    const count = screen.getByLabelText(/How many per meal/);
    await user.clear(count);
    await user.type(count, '3');
    fireEvent.change(screen.getByLabelText('Comfort or variety?'), { target: { value: '2' } });
    await user.click(screen.getByRole('button', { name: /Suggest/ }));

    await waitFor(() => expect(screen.getByText('Miso mushroom risotto')).toBeTruthy(), { timeout: 4000 });
    expect(apiMocks.suggest).toHaveBeenCalledWith(expect.objectContaining({
      meal_types: ['breakfast', 'lunch', 'dinner', 'snack'],
      count: 3,
      variety: 'adventurous',
    }));
    expect(apiMocks.suggest.mock.calls[0][0].today).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(['Breakfast', 'Dinner']);
    expect(screen.getByText(/Something new \(not in Mealie\)/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Black Bean Soup/ }).getAttribute('href'))
      .toBe('https://mealie.mydomain.io/g/home/r/soup');
    expect(screen.queryByText(/meal plan/i)).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('surfaces server errors', async () => {
    apiMocks.suggestStatus.mockResolvedValue({ status: 'error', error: 'Set up the LLM integration first.' });
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByRole('button', { name: /Suggest/ }));
    await waitFor(() => expect(screen.getByText(/Set up the LLM integration first/)).toBeTruthy(), { timeout: 4000 });
  });
});

describe('filterRecipes', () => {
  const recipes = [
    { id: '1', slug: 'a', name: 'Crème Brûlée', description: null, tags: ['dessert'], categories: [], total_time: null, rating: null, has_image: false },
    { id: '2', slug: 'b', name: 'Chicken Curry', description: null, tags: ['quick'], categories: ['Dinner'], total_time: null, rating: null, has_image: false },
  ];

  it('matches every term across name, tags and categories, ignoring accents', () => {
    expect(filterRecipes(recipes, 'creme').map((r) => r.id)).toEqual(['1']);
    expect(filterRecipes(recipes, 'quick dinner').map((r) => r.id)).toEqual(['2']);
    expect(filterRecipes(recipes, '  ')).toHaveLength(2);
  });
});
